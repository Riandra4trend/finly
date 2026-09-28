// Payment-method visibility (F6, ADR-036), MVP rule: sharing is per circle only.
//  - The owner sees and reveals all of their own methods.
//  - Another user sees a method masked, and may reveal it (after step-up at
//    the route), only when the method has an active share with a circle in
//    which both the viewer and the owner are active members.
// Every endpoint, socket event and notification that shows another user's
// method goes through these functions. Masked values never contain the number.
import { circleMembers, paymentMethodCircleShares, paymentMethodRevealLogs, paymentMethods, registryEntries } from '@finly/db';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { isBlockedEitherWay } from './access.ts';
import { decryptAccountNumber } from './crypto.ts';
import { db, type DbOrTx } from './db.ts';
import { errors } from './errors.ts';

export interface MaskedPaymentMethod {
  id: string;
  ownerUserId: string;
  kind: 'bank_account' | 'ewallet' | 'qris_image';
  providerCode: string | null;
  providerName: string | null;
  label: string | null;
  /** "A. D." for other viewers; the full name for the owner. */
  holderName: string | null;
  last4: string | null;
  /** "BCA •••• 4821" */
  masked: string;
  version: number;
  /** Set when the number or holder name changed (72-hour warning, F6). */
  detailsChangedAt: string | null;
  /** Circles (among those in scope) through which the viewer sees it. */
  sharedInCircleIds: string[];
  isDefault: boolean;
}

export interface RevealedPaymentMethod extends MaskedPaymentMethod {
  accountNumber: string | null;
  holderName: string | null;
}

type MethodRow = typeof paymentMethods.$inferSelect;

export function holderInitials(name: string | null): string | null {
  if (!name) return null;
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .map((part) => `${part[0]?.toUpperCase() ?? ''}.`)
      .join(' ') || null
  );
}

function mask(row: MethodRow, provider: { code: string; shortName: string } | undefined, viewerIsOwner: boolean, circles: string[], isDefault: boolean): MaskedPaymentMethod {
  const last4 = row.accountLast4 ?? null;
  const name = provider?.shortName ?? (row.kind === 'qris_image' ? 'QRIS' : 'Rekening');
  return {
    id: row.id,
    ownerUserId: row.ownerUserId,
    kind: row.kind,
    providerCode: provider?.code ?? null,
    providerName: provider?.shortName ?? null,
    label: row.label,
    holderName: viewerIsOwner ? row.holderName : holderInitials(row.holderName),
    last4,
    masked: last4 ? `${name} •••• ${last4}` : name,
    version: row.version,
    detailsChangedAt: row.detailsChangedAt?.toISOString() ?? null,
    sharedInCircleIds: circles,
    isDefault,
  };
}

async function providers(executor: DbOrTx, rows: MethodRow[]): Promise<Map<string, { code: string; shortName: string }>> {
  const ids = [...new Set(rows.map((r) => r.registryEntryId).filter((x): x is string => Boolean(x)))];
  if (ids.length === 0) return new Map();
  const list = await executor.select({ id: registryEntries.id, code: registryEntries.code, shortName: registryEntries.shortName }).from(registryEntries).where(inArray(registryEntries.id, ids));
  return new Map(list.map((p) => [p.id, { code: p.code, shortName: p.shortName }]));
}

/** Circles where both users are active members. */
async function sharedCircles(executor: DbOrTx, a: string, b: string): Promise<string[]> {
  // F2: nothing a user shares reaches someone they blocked or who blocked them.
  if (await isBlockedEitherWay(a, b, executor)) return [];
  const rows = await executor
    .select({ circleId: circleMembers.circleId, userId: circleMembers.userId })
    .from(circleMembers)
    .where(and(inArray(circleMembers.userId, [a, b]), eq(circleMembers.status, 'active')));
  const ofA = new Set(rows.filter((r) => r.userId === a).map((r) => r.circleId));
  return [...new Set(rows.filter((r) => r.userId === b && ofA.has(r.circleId)).map((r) => r.circleId))];
}

/**
 * The owner's methods the viewer may see (masked), optionally limited to one
 * circle (for example the circle of a bill). Archived methods are excluded.
 */
export async function visiblePaymentMethods(viewerId: string, ownerUserId: string, scope: { circleId?: string | null } = {}, executor: DbOrTx = db): Promise<MaskedPaymentMethod[]> {
  const methods = await executor
    .select()
    .from(paymentMethods)
    .where(and(eq(paymentMethods.ownerUserId, ownerUserId), isNull(paymentMethods.archivedAt)))
    .orderBy(paymentMethods.sortOrder, paymentMethods.createdAt);
  if (methods.length === 0) return [];
  const provider = await providers(executor, methods);
  const shares = await executor
    .select({ methodId: paymentMethodCircleShares.paymentMethodId, circleId: paymentMethodCircleShares.circleId, isDefault: paymentMethodCircleShares.isDefault })
    .from(paymentMethodCircleShares)
    .where(and(inArray(paymentMethodCircleShares.paymentMethodId, methods.map((m) => m.id)), isNull(paymentMethodCircleShares.revokedAt)));

  if (viewerId === ownerUserId) {
    return methods
      .map((m) => {
        const own = shares.filter((s) => s.methodId === m.id && (!scope.circleId || s.circleId === scope.circleId));
        return mask(m, m.registryEntryId ? provider.get(m.registryEntryId) : undefined, true, own.map((s) => s.circleId), own.some((s) => s.isDefault));
      })
      .filter((m) => !scope.circleId || m.sharedInCircleIds.length > 0);
  }
  const common = new Set(await sharedCircles(executor, viewerId, ownerUserId));
  const out: MaskedPaymentMethod[] = [];
  for (const m of methods) {
    const via = shares.filter((s) => s.methodId === m.id && common.has(s.circleId) && (!scope.circleId || s.circleId === scope.circleId));
    if (via.length === 0) continue;
    out.push(mask(m, m.registryEntryId ? provider.get(m.registryEntryId) : undefined, false, via.map((s) => s.circleId), via.some((s) => s.isDefault)));
  }
  return out;
}

/** Whether the viewer may reveal the full number (the route must also require step-up). */
export async function canRevealPaymentMethod(viewerId: string, methodId: string, executor: DbOrTx = db): Promise<boolean> {
  const [method] = await executor.select({ ownerUserId: paymentMethods.ownerUserId, archivedAt: paymentMethods.archivedAt }).from(paymentMethods).where(eq(paymentMethods.id, methodId)).limit(1);
  if (!method || method.archivedAt) return false;
  if (method.ownerUserId === viewerId) return true;
  const visible = await visiblePaymentMethods(viewerId, method.ownerUserId, {}, executor);
  return visible.some((m) => m.id === methodId);
}

/**
 * Full details for an authorized viewer; 404 payment_method_not_found
 * otherwise (never reveals existence). Records the reveal (no number stored).
 * Call only from a route guarded by requireAuth + requireStepUp.
 */
export async function revealPaymentMethod(viewerId: string, methodId: string, context: string | null = null): Promise<RevealedPaymentMethod> {
  const [method] = await db.select().from(paymentMethods).where(eq(paymentMethods.id, methodId)).limit(1);
  if (!method || method.archivedAt) throw errors.notFound('payment_method_not_found');
  const visible = await visiblePaymentMethods(viewerId, method.ownerUserId);
  const masked = visible.find((m) => m.id === methodId);
  if (!masked) throw errors.notFound('payment_method_not_found');
  await db.insert(paymentMethodRevealLogs).values({ viewerId, paymentMethodId: methodId, context });
  return {
    ...masked,
    holderName: method.holderName,
    accountNumber: method.accountNumberEnc ? decryptAccountNumber(method.id, method.accountNumberEnc) : null,
  };
}
