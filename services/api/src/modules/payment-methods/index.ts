// Payment methods (F6, circle-only sharing in the MVP; F5 registry use).
// Bank accounts, e-wallets and QRIS images; add, edit and archive need step-up
// and are refused during the 24-hour security lock. Other viewers only ever get
// masked values through core/payment-visibility.ts; the full number is
// returned by the reveal route (step-up) to the owner or a member of a circle
// the method is shared with.
import { circleMembers, circles, paymentMethodAcknowledgements, paymentMethodChangeLogs, paymentMethodCircleShares, paymentMethods } from '@finly/db';
import { newId } from '@finly/domain';
import {
  CirclePaymentMethods,
  Id,
  IdParams,
  MyPaymentMethod,
  MyPaymentMethodList,
  PaymentMethodAudience,
  PaymentMethodCreate,
  PaymentMethodDefaultInput,
  PaymentMethodOrderInput,
  PaymentMethodSharesInput,
  PaymentMethodUpdate,
  PaymentMethodView,
  RevealedPaymentMethod,
} from '@finly/validation';
import { and, asc, eq, inArray, isNull, max, ne } from 'drizzle-orm';
import { z } from 'zod';
import { assertCircleMember, isBlockedEitherWay } from '../../core/access.ts';
import { activity } from '../../core/activity.ts';
import { authOf, requireAuth, requireStepUp } from '../../core/auth.ts';
import { blindIndex, encryptAccountNumber, encryptField } from '../../core/crypto.ts';
import { db } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { signedFileUrl } from '../../core/files.ts';
import { defineModule } from '../../core/module.ts';
import { canRevealPaymentMethod, revealPaymentMethod, visiblePaymentMethods } from '../../core/payment-visibility.ts';
import { publicProfiles } from '../../core/users.ts';
import {
  acknowledgedVersions,
  activeShareCircles,
  assertNotLocked,
  assertOwnerCircles,
  broadcastMethodChange,
  changedRecently,
  checkAccountNumber,
  circleMemberIds,
  debtorsOf,
  decodeQrisFile,
  loadOwnMethod,
  loadRegistry,
  myMethods,
  notifyDetailsChanged,
  setShares,
} from './lib.ts';

const Ok = z.object({ ok: z.literal(true) });
const ListQuery = z.object({ includeArchived: z.enum(['true', 'false']).optional() });
const RevealQuery = z.object({ context: z.string().max(80).optional() });
const AckBody = z.object({ version: z.number().int().min(1) });
const UserMethodsQuery = z.object({ circleId: Id.optional() });

async function ownerName(userId: string): Promise<string> {
  return (await publicProfiles([userId])).get(userId)?.displayName ?? 'Seseorang';
}

async function oneMethod(userId: string, id: string): Promise<MyPaymentMethod> {
  const row = await loadOwnMethod(userId, id);
  const [view] = await myMethods(userId, [row]);
  if (!view) throw errors.notFound('payment_method_not_found');
  return view;
}

export default defineModule({
  name: 'payment-methods',
  routes(app) {
    app.get('/v1/payment-methods', { preHandler: requireAuth, schema: { querystring: ListQuery, response: { 200: MyPaymentMethodList } } }, async (request) => {
      const { userId } = authOf(request);
      const includeArchived = request.query.includeArchived === 'true';
      const rows = await db
        .select()
        .from(paymentMethods)
        .where(includeArchived ? eq(paymentMethods.ownerUserId, userId) : and(eq(paymentMethods.ownerUserId, userId), isNull(paymentMethods.archivedAt)))
        .orderBy(asc(paymentMethods.sortOrder), asc(paymentMethods.createdAt));
      return { items: await myMethods(userId, rows) };
    });

    app.post(
      '/v1/payment-methods',
      { preHandler: [requireAuth, requireStepUp], schema: { body: PaymentMethodCreate, response: { 201: MyPaymentMethod } } },
      async (request, reply) => {
        const { userId } = authOf(request);
        const input = request.body;
        await assertNotLocked(userId);
        const circleIds = [...new Set(input.circleIds ?? [])];
        await assertOwnerCircles(userId, circleIds);
        const id = newId();
        let values: Partial<typeof paymentMethods.$inferInsert>;
        if (input.kind === 'qris_image') {
          const { payload, merchantName } = await decodeQrisFile(userId, input.qrisFileId);
          values = {
            qrisFileId: input.qrisFileId,
            qrisPayloadEnc: encryptField(payload, `payment_method_qris:${id}`),
            qrisMerchantName: merchantName,
            holderName: input.holderName ?? merchantName,
          };
        } else {
          const provider = await loadRegistry(input.registryEntryId, input.kind);
          const number = checkAccountNumber(input.kind, provider, input.accountNumber);
          const index = blindIndex(number, 'account_number');
          const [duplicate] = await db
            .select({ id: paymentMethods.id })
            .from(paymentMethods)
            .where(
              and(
                eq(paymentMethods.ownerUserId, userId),
                eq(paymentMethods.accountNumberBlindIndex, index),
                eq(paymentMethods.registryEntryId, provider.id),
                isNull(paymentMethods.archivedAt),
              ),
            )
            .limit(1);
          if (duplicate) throw errors.conflict('payment_method_duplicate');
          values = {
            registryEntryId: provider.id,
            holderName: input.holderName,
            accountNumberEnc: encryptAccountNumber(id, number),
            accountNumberBlindIndex: index,
            accountLast4: number.slice(-4),
          };
        }
        const [top] = await db.select({ n: max(paymentMethods.sortOrder) }).from(paymentMethods).where(eq(paymentMethods.ownerUserId, userId));
        const row = await db.transaction(async (tx) => {
          const [inserted] = await tx
            .insert(paymentMethods)
            .values({ id, ownerUserId: userId, kind: input.kind, label: input.label ?? null, sortOrder: (top?.n ?? -1) + 1, ...values })
            .returning();
          if (!inserted) throw new Error('payment method insert failed');
          await setShares(tx, inserted, circleIds);
          for (const circleId of circleIds) await activity(circleId, { type: 'payment_method.shared', actorId: userId, data: {} }, { tx });
          return inserted;
        });
        broadcastMethodChange(userId, circleIds);
        reply.code(201);
        return oneMethod(userId, row.id);
      },
    );

    app.get('/v1/payment-methods/:id', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: MyPaymentMethod } } }, async (request) => {
      return oneMethod(authOf(request).userId, request.params.id);
    });

    app.patch(
      '/v1/payment-methods/:id',
      { preHandler: [requireAuth, requireStepUp], schema: { params: IdParams, body: PaymentMethodUpdate, response: { 200: MyPaymentMethod } } },
      async (request) => {
        const { userId } = authOf(request);
        const input = request.body;
        const row = await loadOwnMethod(userId, request.params.id);
        if (row.archivedAt) throw errors.conflict('payment_method_archived');
        await assertNotLocked(userId);
        const set: Partial<typeof paymentMethods.$inferInsert> = {};
        const changed: string[] = [];
        if (input.label !== undefined) set.label = input.label;
        if (input.holderName !== undefined && input.holderName !== row.holderName) {
          set.holderName = input.holderName;
          changed.push('holder_name');
        }
        if (row.kind === 'qris_image') {
          if (input.accountNumber !== undefined || input.registryEntryId !== undefined) throw errors.unprocessable('qris_details_immutable');
        } else if (input.accountNumber !== undefined || input.registryEntryId !== undefined) {
          const provider = await loadRegistry(input.registryEntryId ?? row.registryEntryId ?? '', row.kind);
          if (provider.id !== row.registryEntryId) {
            set.registryEntryId = provider.id;
            changed.push('provider');
          }
          if (input.accountNumber !== undefined) {
            const number = checkAccountNumber(row.kind, provider, input.accountNumber);
            const index = blindIndex(number, 'account_number');
            if (index !== row.accountNumberBlindIndex) {
              const [duplicate] = await db
                .select({ id: paymentMethods.id })
                .from(paymentMethods)
                .where(
                  and(
                    eq(paymentMethods.ownerUserId, userId),
                    eq(paymentMethods.accountNumberBlindIndex, index),
                    eq(paymentMethods.registryEntryId, provider.id),
                    isNull(paymentMethods.archivedAt),
                    ne(paymentMethods.id, row.id),
                  ),
                )
                .limit(1);
              if (duplicate) throw errors.conflict('payment_method_duplicate');
              set.accountNumberEnc = encryptAccountNumber(row.id, number);
              set.accountNumberBlindIndex = index;
              set.accountLast4 = number.slice(-4);
              changed.push('account_number');
            }
          }
        }
        const detailsChanged = changed.length > 0;
        if (detailsChanged) {
          set.version = row.version + 1;
          set.detailsChangedAt = new Date();
        }
        if (Object.keys(set).length > 0) {
          await db.transaction(async (tx) => {
            await tx.update(paymentMethods).set(set).where(eq(paymentMethods.id, row.id));
            if (detailsChanged) await tx.insert(paymentMethodChangeLogs).values({ paymentMethodId: row.id, version: row.version + 1, changedFields: changed, changedBy: userId });
          });
        }
        const circleIds = await activeShareCircles(row.id);
        if (detailsChanged) {
          const [updated] = await db.select().from(paymentMethods).where(eq(paymentMethods.id, row.id)).limit(1);
          const affected = updated ? await notifyDetailsChanged(userId, await ownerName(userId), updated) : [];
          for (const circleId of circleIds) await activity(circleId, { type: 'payment_method.changed', actorId: userId, data: { ownerUserId: userId } });
          broadcastMethodChange(userId, circleIds, affected);
        } else {
          broadcastMethodChange(userId, circleIds);
        }
        return oneMethod(userId, row.id);
      },
    );

    app.post(
      '/v1/payment-methods/:id/archive',
      { preHandler: [requireAuth, requireStepUp], schema: { params: IdParams, response: { 200: MyPaymentMethod } } },
      async (request) => {
        const { userId } = authOf(request);
        const row = await loadOwnMethod(userId, request.params.id);
        await assertNotLocked(userId);
        const circleIds = await activeShareCircles(row.id);
        if (!row.archivedAt) {
          await db.transaction(async (tx) => {
            await tx.update(paymentMethods).set({ archivedAt: new Date() }).where(eq(paymentMethods.id, row.id));
            await setShares(tx, row, []);
          });
        }
        broadcastMethodChange(userId, circleIds, await debtorsOf(userId));
        return oneMethod(userId, row.id);
      },
    );

    app.put('/v1/payment-methods/order', { preHandler: requireAuth, schema: { body: PaymentMethodOrderInput, response: { 200: MyPaymentMethodList } } }, async (request) => {
      const { userId } = authOf(request);
      const ids = [...new Set(request.body.ids)];
      const own = await db
        .select({ id: paymentMethods.id })
        .from(paymentMethods)
        .where(and(eq(paymentMethods.ownerUserId, userId), inArray(paymentMethods.id, ids)));
      if (own.length !== ids.length) throw errors.notFound('payment_method_not_found');
      await db.transaction(async (tx) => {
        for (const [i, id] of ids.entries()) await tx.update(paymentMethods).set({ sortOrder: i }).where(eq(paymentMethods.id, id));
      });
      const rows = await db
        .select()
        .from(paymentMethods)
        .where(and(eq(paymentMethods.ownerUserId, userId), isNull(paymentMethods.archivedAt)))
        .orderBy(asc(paymentMethods.sortOrder), asc(paymentMethods.createdAt));
      broadcastMethodChange(userId, []);
      return { items: await myMethods(userId, rows) };
    });

    // Sharing: adding circles needs step-up (more people can see it); revoking never waits.
    app.put(
      '/v1/payment-methods/:id/shares',
      { preHandler: requireAuth, schema: { params: IdParams, body: PaymentMethodSharesInput, response: { 200: MyPaymentMethod } } },
      async (request, reply) => {
        const { userId } = authOf(request);
        const row = await loadOwnMethod(userId, request.params.id);
        if (row.archivedAt) throw errors.conflict('payment_method_archived');
        const wanted = [...new Set(request.body.circleIds)];
        const before = await activeShareCircles(row.id);
        const adding = wanted.filter((c) => !before.includes(c));
        if (adding.length > 0) {
          await requireStepUp(request, reply);
          await assertNotLocked(userId);
          await assertOwnerCircles(userId, adding);
        }
        const { added, removed } = await db.transaction(async (tx) => {
          const result = await setShares(tx, row, wanted);
          for (const circleId of result.added) await activity(circleId, { type: 'payment_method.shared', actorId: userId, data: {} }, { tx });
          for (const circleId of result.removed) await activity(circleId, { type: 'payment_method.unshared', actorId: userId, data: {} }, { tx });
          return result;
        });
        broadcastMethodChange(userId, [...added, ...removed], await debtorsOf(userId));
        return oneMethod(userId, row.id);
      },
    );

    app.put(
      '/v1/payment-methods/:id/default',
      { preHandler: requireAuth, schema: { params: IdParams, body: PaymentMethodDefaultInput, response: { 200: MyPaymentMethod } } },
      async (request) => {
        const { userId } = authOf(request);
        const row = await loadOwnMethod(userId, request.params.id);
        const { circleId, isDefault } = request.body;
        const [share] = await db
          .select()
          .from(paymentMethodCircleShares)
          .where(and(eq(paymentMethodCircleShares.paymentMethodId, row.id), eq(paymentMethodCircleShares.circleId, circleId), isNull(paymentMethodCircleShares.revokedAt)))
          .limit(1);
        if (!share) throw errors.unprocessable('payment_method_not_shared');
        await db.transaction(async (tx) => {
          if (isDefault) {
            const mine = await tx.select({ id: paymentMethods.id }).from(paymentMethods).where(eq(paymentMethods.ownerUserId, userId));
            await tx
              .update(paymentMethodCircleShares)
              .set({ isDefault: false })
              .where(
                and(
                  eq(paymentMethodCircleShares.circleId, circleId),
                  inArray(paymentMethodCircleShares.paymentMethodId, mine.map((m) => m.id)),
                  isNull(paymentMethodCircleShares.revokedAt),
                ),
              );
          }
          await tx.update(paymentMethodCircleShares).set({ isDefault }).where(eq(paymentMethodCircleShares.id, share.id));
        });
        broadcastMethodChange(userId, [circleId]);
        return oneMethod(userId, row.id);
      },
    );

    // "Siapa yang bisa lihat": every circle I am in, whether this method is shared there, and who is in it.
    app.get('/v1/payment-methods/:id/audience', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: PaymentMethodAudience } } }, async (request) => {
      const { userId } = authOf(request);
      const row = await loadOwnMethod(userId, request.params.id);
      const mine = await db
        .select({ id: circles.id, name: circles.name, emoji: circles.emoji })
        .from(circleMembers)
        .innerJoin(circles, eq(circles.id, circleMembers.circleId))
        .where(and(eq(circleMembers.userId, userId), eq(circleMembers.status, 'active'), isNull(circles.archivedAt)))
        .orderBy(asc(circles.name));
      const shares = row.archivedAt
        ? []
        : await db
            .select({ circleId: paymentMethodCircleShares.circleId, isDefault: paymentMethodCircleShares.isDefault })
            .from(paymentMethodCircleShares)
            .where(and(eq(paymentMethodCircleShares.paymentMethodId, row.id), isNull(paymentMethodCircleShares.revokedAt)));
      const shareBy = new Map(shares.map((s) => [s.circleId, s]));
      const result: PaymentMethodAudience['circles'] = [];
      for (const c of mine) {
        const share = shareBy.get(c.id);
        const memberIds: string[] = [];
        if (share) {
          for (const memberId of await circleMemberIds(c.id)) {
            if (memberId !== userId && !(await isBlockedEitherWay(userId, memberId))) memberIds.push(memberId);
          }
        }
        const profiles = await publicProfiles(memberIds);
        result.push({
          circleId: c.id,
          circleName: c.name,
          emoji: c.emoji,
          shared: Boolean(share),
          isDefault: share?.isDefault ?? false,
          members: memberIds.map((m) => profiles.get(m)).filter((p): p is NonNullable<typeof p> => Boolean(p)),
        });
      }
      return { methodId: row.id, visibility: shares.length > 0 ? ('circles' as const) : ('private' as const), circles: result };
    });

    // Full details after step-up, for the owner or a member of a circle the method is shared with.
    app.post(
      '/v1/payment-methods/:id/reveal',
      { preHandler: [requireAuth, requireStepUp], schema: { params: IdParams, querystring: RevealQuery, response: { 200: RevealedPaymentMethod } } },
      async (request) => {
        const { userId } = authOf(request);
        const { id } = request.params;
        const [row] = await db.select().from(paymentMethods).where(eq(paymentMethods.id, id)).limit(1);
        if (!row || !(await canRevealPaymentMethod(userId, id))) throw errors.notFound('payment_method_not_found');
        if (row.ownerUserId !== userId && changedRecently(row.detailsChangedAt)) {
          const acks = await acknowledgedVersions(userId, [id]);
          if (!acks.has(`${id}:${row.version}`)) throw errors.conflict('payment_method_change_unacknowledged');
        }
        const revealed = await revealPaymentMethod(userId, id, request.query.context ?? null);
        return { ...revealed, qrisImageUrl: row.qrisFileId ? signedFileUrl(row.qrisFileId, 600) : null };
      },
    );

    // "Rekening pembayar berubah": the viewer saw the new details.
    app.post(
      '/v1/payment-methods/:id/acknowledge',
      { preHandler: requireAuth, schema: { params: IdParams, body: AckBody, response: { 200: Ok } } },
      async (request) => {
        const { userId } = authOf(request);
        const { id } = request.params;
        if (!(await canRevealPaymentMethod(userId, id))) throw errors.notFound('payment_method_not_found');
        await db.insert(paymentMethodAcknowledgements).values({ userId, paymentMethodId: id, version: request.body.version }).onConflictDoNothing();
        return { ok: true as const };
      },
    );

    // Circle tab: which of my methods this circle can see, and the masked methods others share here.
    app.get('/v1/circles/:id/payment-methods', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: CirclePaymentMethods } } }, async (request) => {
      const { userId } = authOf(request);
      const circleId = request.params.id;
      await assertCircleMember(userId, circleId);
      const rows = await db
        .select()
        .from(paymentMethods)
        .where(and(eq(paymentMethods.ownerUserId, userId), isNull(paymentMethods.archivedAt)))
        .orderBy(asc(paymentMethods.sortOrder), asc(paymentMethods.createdAt));
      const mine = (await myMethods(userId, rows)).map((m) => {
        const share = m.shares.find((s) => s.circleId === circleId);
        return { ...m, sharedHere: Boolean(share), defaultHere: share?.isDefault ?? false };
      });
      const others: CirclePaymentMethods['others'] = [];
      const memberIds = (await circleMemberIds(circleId)).filter((m) => m !== userId);
      const profiles = await publicProfiles(memberIds);
      for (const memberId of memberIds) {
        const methods = await visiblePaymentMethods(userId, memberId, { circleId });
        const owner = profiles.get(memberId);
        if (methods.length > 0 && owner) others.push({ owner, methods });
      }
      return { circleId, mine, others };
    });

    // Another user's methods as the viewer may see them (masked; empty unless shared with a common circle).
    app.get(
      '/v1/users/:id/payment-methods',
      { preHandler: requireAuth, schema: { params: IdParams, querystring: UserMethodsQuery, response: { 200: z.object({ items: z.array(PaymentMethodView) }) } } },
      async (request) => {
        const { userId } = authOf(request);
        return { items: await visiblePaymentMethods(userId, request.params.id, { circleId: request.query.circleId ?? null }) };
      },
    );
  },
});
