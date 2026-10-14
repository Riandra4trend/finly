// Payment-method helpers (F6): detail validation, QRIS decoding, owner views,
// change notices. Visibility for other viewers lives in core/payment-visibility.ts.
import {
  circleMembers,
  circles,
  files,
  obligations,
  paymentMethodAcknowledgements,
  paymentMethodCircleShares,
  paymentMethods,
  registryEntries,
} from '@finly/db';
import { validateQrisPayload } from '@finly/domain';
import {
  BANK_ACCOUNT_MAX_DIGITS,
  BANK_ACCOUNT_MIN_DIGITS,
  normalizeAccountNumber,
  normalizeEwalletId,
  type MyPaymentMethod,
  type PaymentMethodKind,
} from '@finly/validation';
import { and, count, eq, inArray, isNull } from 'drizzle-orm';
import jpeg from 'jpeg-js';
import jsQRModule from 'jsqr';
import { PNG } from 'pngjs';
import { log } from '../../core/context.ts';
import { db, type DbOrTx } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { readFileContent } from '../../core/files.ts';
import { serializeError } from '../../core/log.ts';
import { notify } from '../../core/notify.ts';
import { holderInitials, visiblePaymentMethods } from '../../core/payment-visibility.ts';
import { invalidate } from '../../core/realtime.ts';
import { isSecurityLocked } from '../../core/security-lock.ts';

// jsqr is CommonJS; under nodenext its default import is the module object.
type JsQR = typeof jsQRModule extends { default: infer F } ? F : typeof jsQRModule;
const jsQR = ((jsQRModule as { default?: unknown }).default ?? jsQRModule) as JsQR;

export type MethodRow = typeof paymentMethods.$inferSelect;
type RegistryRow = typeof registryEntries.$inferSelect;

/** Hours a changed method stays highlighted for people who owe its owner (F6). */
export const CHANGE_WARNING_HOURS = 72;

export async function assertNotLocked(userId: string): Promise<void> {
  if (await isSecurityLocked(userId)) throw errors.locked('security_locked');
}

export async function loadRegistry(id: string, kind: PaymentMethodKind, executor: DbOrTx = db): Promise<RegistryRow> {
  const [row] = await executor.select().from(registryEntries).where(eq(registryEntries.id, id)).limit(1);
  const expected = kind === 'bank_account' ? 'bank' : 'ewallet';
  if (!row || !row.active || row.kind !== expected) throw errors.unprocessable('invalid_provider');
  return row;
}

/** Normalizes and checks a bank account number or e-wallet id; throws 422 with a stable code. */
export function checkAccountNumber(kind: PaymentMethodKind, provider: RegistryRow, raw: string): string {
  if (kind === 'bank_account') {
    const n = normalizeAccountNumber(raw);
    const min = provider.accountNumberMinLength ?? BANK_ACCOUNT_MIN_DIGITS;
    const max = provider.accountNumberMaxLength ?? BANK_ACCOUNT_MAX_DIGITS;
    if (!/^\d+$/.test(n) || n.length < min || n.length > max) throw errors.unprocessable('invalid_account_number');
    return n;
  }
  const id = normalizeEwalletId(raw);
  if (!id) throw errors.unprocessable('invalid_ewallet_id');
  return id;
}

function decodePixels(mime: string, data: Buffer): { data: Uint8ClampedArray; width: number; height: number } {
  if (mime === 'image/png') {
    const png = PNG.sync.read(data);
    return { data: new Uint8ClampedArray(png.data.buffer, png.data.byteOffset, png.data.length), width: png.width, height: png.height };
  }
  if (mime === 'image/jpeg') {
    const img = jpeg.decode(data, { useTArray: true, formatAsRGBA: true, maxResolutionInMP: 40, maxMemoryUsageInMB: 256 });
    return { data: new Uint8ClampedArray(img.data.buffer, img.data.byteOffset, img.data.length), width: img.width, height: img.height };
  }
  throw errors.unprocessable('qris_unsupported_image');
}

/**
 * Reads the uploaded QRIS image (owner's file, purpose "qris"), decodes the QR
 * with jsQR and validates the EMVCo structure and CRC. Returns the payload
 * exactly as decoded.
 */
export async function decodeQrisFile(ownerUserId: string, fileId: string): Promise<{ payload: string; merchantName: string | null }> {
  const [file] = await db.select().from(files).where(and(eq(files.id, fileId), isNull(files.deletedAt))).limit(1);
  if (!file || file.ownerUserId !== ownerUserId || file.purpose !== 'qris') throw errors.unprocessable('invalid_qris_file');
  const { data } = await readFileContent(fileId);
  let payload: string | null = null;
  try {
    const pixels = decodePixels(file.mime, data);
    payload = jsQR(pixels.data, pixels.width, pixels.height, { inversionAttempts: 'attemptBoth' })?.data ?? null;
  } catch (error) {
    if (error instanceof Error && 'status' in error) throw error;
    log().warn({ fileId, mime: file.mime, err: serializeError(error) }, 'qris_decode_failed');
    throw errors.unprocessable('qris_unreadable');
  }
  if (!payload) throw errors.unprocessable('qris_unreadable');
  const result = validateQrisPayload(payload);
  if (!result.ok) throw errors.unprocessable('qris_invalid', result.issues.join(','));
  return { payload, merchantName: result.merchantName };
}

/** Circles where the owner is an active member (sharing targets). Throws 404 for any other circle. */
export async function assertOwnerCircles(userId: string, circleIds: readonly string[], executor: DbOrTx = db): Promise<void> {
  const unique = [...new Set(circleIds)];
  if (unique.length === 0) return;
  const rows = await executor
    .select({ circleId: circleMembers.circleId })
    .from(circleMembers)
    .innerJoin(circles, eq(circles.id, circleMembers.circleId))
    .where(and(eq(circleMembers.userId, userId), eq(circleMembers.status, 'active'), inArray(circleMembers.circleId, unique), isNull(circles.archivedAt)));
  if (rows.length !== unique.length) throw errors.notFound('circle_not_found');
}

/** Replaces the method's active circle shares with `circleIds` (revocations are immediate). Returns added and removed circle ids. */
export async function setShares(executor: DbOrTx, method: MethodRow, circleIds: readonly string[]): Promise<{ added: string[]; removed: string[] }> {
  const wanted = new Set(circleIds);
  const active = await executor
    .select()
    .from(paymentMethodCircleShares)
    .where(and(eq(paymentMethodCircleShares.paymentMethodId, method.id), isNull(paymentMethodCircleShares.revokedAt)));
  const current = new Set(active.map((s) => s.circleId));
  const removed = active.filter((s) => !wanted.has(s.circleId)).map((s) => s.circleId);
  const added = [...wanted].filter((c) => !current.has(c));
  if (removed.length > 0) {
    await executor
      .update(paymentMethodCircleShares)
      .set({ revokedAt: new Date(), isDefault: false })
      .where(
        and(eq(paymentMethodCircleShares.paymentMethodId, method.id), isNull(paymentMethodCircleShares.revokedAt), inArray(paymentMethodCircleShares.circleId, removed)),
      );
  }
  for (const circleId of added) {
    // The first method shared with a circle becomes its default.
    const [existingDefault] = await executor
      .select({ id: paymentMethodCircleShares.id })
      .from(paymentMethodCircleShares)
      .innerJoin(paymentMethods, eq(paymentMethods.id, paymentMethodCircleShares.paymentMethodId))
      .where(
        and(
          eq(paymentMethodCircleShares.circleId, circleId),
          eq(paymentMethods.ownerUserId, method.ownerUserId),
          isNull(paymentMethodCircleShares.revokedAt),
          eq(paymentMethodCircleShares.isDefault, true),
          isNull(paymentMethods.archivedAt),
        ),
      )
      .limit(1);
    await executor.insert(paymentMethodCircleShares).values({ paymentMethodId: method.id, circleId, sharedBy: method.ownerUserId, isDefault: !existingDefault });
  }
  return { added, removed };
}

/** The owner's own view of their methods (full holder name, masked number, shares). */
export async function myMethods(userId: string, rows: MethodRow[], executor: DbOrTx = db): Promise<MyPaymentMethod[]> {
  if (rows.length === 0) return [];
  const registryIds = [...new Set(rows.map((r) => r.registryEntryId).filter((x): x is string => Boolean(x)))];
  const registry = registryIds.length ? await executor.select().from(registryEntries).where(inArray(registryEntries.id, registryIds)) : [];
  const byRegistry = new Map(registry.map((r) => [r.id, r]));
  const shares = await executor
    .select({ methodId: paymentMethodCircleShares.paymentMethodId, circleId: paymentMethodCircleShares.circleId, isDefault: paymentMethodCircleShares.isDefault, circleName: circles.name })
    .from(paymentMethodCircleShares)
    .innerJoin(circles, eq(circles.id, paymentMethodCircleShares.circleId))
    .where(and(inArray(paymentMethodCircleShares.paymentMethodId, rows.map((r) => r.id)), isNull(paymentMethodCircleShares.revokedAt)));
  const circleIds = [...new Set(shares.map((s) => s.circleId))];
  const counts = circleIds.length
    ? await executor
        .select({ circleId: circleMembers.circleId, n: count() })
        .from(circleMembers)
        .where(and(inArray(circleMembers.circleId, circleIds), eq(circleMembers.status, 'active')))
        .groupBy(circleMembers.circleId)
    : [];
  const memberCount = new Map(counts.map((c) => [c.circleId, Number(c.n)]));
  return rows.map((r) => {
    const provider = r.registryEntryId ? byRegistry.get(r.registryEntryId) : undefined;
    const own = shares.filter((s) => s.methodId === r.id);
    const name = provider?.shortName ?? (r.kind === 'qris_image' ? 'QRIS' : 'Rekening');
    return {
      id: r.id,
      ownerUserId: r.ownerUserId,
      kind: r.kind,
      providerCode: provider?.code ?? null,
      providerName: provider?.shortName ?? null,
      providerKind: provider?.kind ?? null,
      registryEntryId: r.registryEntryId,
      label: r.label,
      holderName: userId === r.ownerUserId ? r.holderName : holderInitials(r.holderName),
      last4: r.accountLast4,
      masked: r.accountLast4 ? `${name} •••• ${r.accountLast4}` : name,
      version: r.version,
      detailsChangedAt: r.detailsChangedAt?.toISOString() ?? null,
      sharedInCircleIds: own.map((s) => s.circleId),
      isDefault: own.some((s) => s.isDefault),
      sortOrder: r.sortOrder,
      archivedAt: r.archivedAt?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
      qrisMerchantName: r.qrisMerchantName,
      shares: own.map((s) => ({ circleId: s.circleId, circleName: s.circleName, isDefault: s.isDefault, memberCount: memberCount.get(s.circleId) ?? 0 })),
    };
  });
}

export async function loadOwnMethod(userId: string, id: string, executor: DbOrTx = db): Promise<MethodRow> {
  const [row] = await executor.select().from(paymentMethods).where(eq(paymentMethods.id, id)).limit(1);
  // 404 for methods of other users: never confirm that they exist.
  if (!row || row.ownerUserId !== userId) throw errors.notFound('payment_method_not_found');
  return row;
}

/** Active circles the method is shared with. */
export async function activeShareCircles(methodId: string, executor: DbOrTx = db): Promise<string[]> {
  const rows = await executor
    .select({ circleId: paymentMethodCircleShares.circleId })
    .from(paymentMethodCircleShares)
    .where(and(eq(paymentMethodCircleShares.paymentMethodId, methodId), isNull(paymentMethodCircleShares.revokedAt)));
  return rows.map((r) => r.circleId);
}

/** Users who currently owe the owner (open or disputed obligations). */
export async function debtorsOf(ownerUserId: string, executor: DbOrTx = db): Promise<string[]> {
  const rows = await executor
    .selectDistinct({ userId: obligations.debtorUserId })
    .from(obligations)
    .where(and(eq(obligations.creditorUserId, ownerUserId), inArray(obligations.status, ['open', 'disputed'])));
  return rows.map((r) => r.userId).filter((x): x is string => Boolean(x));
}

/**
 * After a method changed or its sharing changed: refetch hints for the owner,
 * the affected circles and the people who owe the owner. No details are sent.
 */
export function broadcastMethodChange(ownerUserId: string, circleIds: readonly string[], debtorIds: readonly string[] = []): void {
  invalidate({ userIds: [ownerUserId] }, [['payment-methods']]);
  for (const circleId of new Set(circleIds)) invalidate({ circleId }, [['circles', circleId, 'payment-methods']]);
  if (debtorIds.length) invalidate({ userIds: debtorIds }, [['obligations']]);
}

/** Notifies people who owe the owner and can see the method that its details changed (F6 "Rekening pembayar berubah"). */
export async function notifyDetailsChanged(ownerUserId: string, ownerName: string, method: MethodRow): Promise<string[]> {
  const debtors = await debtorsOf(ownerUserId);
  const affected: string[] = [];
  for (const debtorId of debtors) {
    const visible = await visiblePaymentMethods(debtorId, ownerUserId);
    if (visible.some((m) => m.id === method.id)) affected.push(debtorId);
  }
  if (affected.length > 0) {
    await notify(affected, {
      type: 'payment_method.changed',
      title: 'Rekening pembayar berubah',
      body: `${ownerName} mengubah rekening pembayarannya. Cek lagi sebelum transfer.`,
      data: { ownerUserId, paymentMethodId: method.id },
    });
  }
  return affected;
}

/** Whether the viewer acknowledged the method's current version. */
export async function acknowledgedVersions(viewerId: string, methodIds: readonly string[], executor: DbOrTx = db): Promise<Set<string>> {
  if (methodIds.length === 0) return new Set();
  const rows = await executor
    .select({ methodId: paymentMethodAcknowledgements.paymentMethodId, version: paymentMethodAcknowledgements.version })
    .from(paymentMethodAcknowledgements)
    .where(and(eq(paymentMethodAcknowledgements.userId, viewerId), inArray(paymentMethodAcknowledgements.paymentMethodId, [...methodIds])));
  return new Set(rows.map((r) => `${r.methodId}:${r.version}`));
}

export function changedRecently(detailsChangedAt: string | Date | null, now = Date.now()): boolean {
  if (!detailsChangedAt) return false;
  const t = typeof detailsChangedAt === 'string' ? Date.parse(detailsChangedAt) : detailsChangedAt.getTime();
  return now - t < CHANGE_WARNING_HOURS * 3_600_000;
}

/** Other members' methods shared with a circle, masked (for the circle tab). */
export async function circleMemberIds(circleId: string, executor: DbOrTx = db): Promise<string[]> {
  const rows = await executor
    .select({ userId: circleMembers.userId })
    .from(circleMembers)
    .where(and(eq(circleMembers.circleId, circleId), eq(circleMembers.status, 'active')));
  return rows.map((r) => r.userId);
}
