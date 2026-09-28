// Guests (F21): people without the app on a bill. The creator (or a payer)
// creates an unguessable, expiring link per guest; /g/<token> opens a public
// page without sign-in showing the bill, the guest's items and amount, the
// payer's name and masked payment details only. "Tandai sudah bayar" marks the
// guest's obligation paid and notifies the payer, who confirms it with the
// settlement actions. "Bagikan info rekening" hands the payer their own full
// details (after step-up) so the app can open the OS share sheet.
import {
  billEvents,
  billParticipants,
  bills,
  billShares,
  guestAccessTokens,
  obligations,
  paymentMethods,
  settlements,
} from '@finly/db';
import {
  BillGuestList,
  GuestBillView,
  GuestLinkCreated,
  GuestMarkPaidInput,
  GuestParticipantParams,
  GuestTokenParams,
  IdParams,
  REALTIME_EVENTS,
  SharePaymentInfo,
  type ShareView,
} from '@finly/validation';
import { and, asc, desc, eq, inArray, isNull, ne, or } from 'drizzle-orm';
import { z } from 'zod';
import { activity } from '../../core/activity.ts';
import { authOf, requireAuth, requireStepUp } from '../../core/auth.ts';
import { config } from '../../core/context.ts';
import { hashToken, randomToken } from '../../core/crypto.ts';
import { db, type DbOrTx } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { defineModule } from '../../core/module.ts';
import { notify } from '../../core/notify.ts';
import { holderInitials, revealPaymentMethod, visiblePaymentMethods } from '../../core/payment-visibility.ts';
import { emitToBill, invalidate } from '../../core/realtime.ts';
import { publicProfiles } from '../../core/users.ts';
import { assertCanViewBill, loadBillGraph, type BillRow } from '../bills/graph.ts';
import { openGuestPhone } from './phone.ts';

/** Guest link lifetime (GAP-017 leaves it open; MVP engineering default, docs/MVP-lifecycle.md). */
export const GUEST_LINK_TTL_DAYS = 30;

const Ok = z.object({ ok: z.literal(true) });

type TokenRow = typeof guestAccessTokens.$inferSelect;
type ParticipantRow = typeof billParticipants.$inferSelect;

/** Creator or a payer of a published (not void) bill; others get 404 (not a party) or 403 (a participant). */
async function assertCanManageGuests(userId: string, billId: string): Promise<{ bill: BillRow; participants: ParticipantRow[] }> {
  const g = await loadBillGraph(db, billId);
  if (!g) throw errors.notFound('bill_not_found');
  await assertCanViewBill(userId, g.bill);
  const me = g.participants.find((p) => p.userId === userId);
  const isPayer = Boolean(me && g.payers.some((p) => p.participantId === me.id));
  if (g.bill.creatorId !== userId && !isPayer) throw errors.forbidden('forbidden');
  return { bill: g.bill, participants: g.participants };
}

function guestUrl(token: string): string {
  return `${config().PUBLIC_APP_URL.replace(/\/$/, '')}/g/${token}`;
}

/** A usable token: not revoked, not expired, its guest still on the bill. */
async function loadToken(executor: DbOrTx, token: string): Promise<{ row: TokenRow; bill: BillRow; guest: ParticipantRow }> {
  const [row] = await executor.select().from(guestAccessTokens).where(eq(guestAccessTokens.tokenHash, hashToken(token))).limit(1);
  if (!row || row.revokedAt || !row.participantId) throw errors.notFound('guest_link_not_found');
  if (row.expiresAt && row.expiresAt.getTime() <= Date.now()) throw errors.gone('guest_link_expired');
  const [bill] = await executor.select().from(bills).where(eq(bills.id, row.billId)).limit(1);
  const [guest] = await executor.select().from(billParticipants).where(eq(billParticipants.id, row.participantId)).limit(1);
  if (!bill || !guest || guest.userId) throw errors.notFound('guest_link_not_found');
  return { row, bill, guest };
}

async function guestView(token: string): Promise<GuestBillView> {
  const { row, bill, guest } = await loadToken(db, token);
  await db.update(guestAccessTokens).set({ lastUsedAt: new Date() }).where(eq(guestAccessTokens.id, row.id));
  const [share] = guest.status === 'active'
    ? await db
        .select()
        .from(billShares)
        .where(and(eq(billShares.billId, bill.id), eq(billShares.version, bill.publishedVersion), eq(billShares.participantId, guest.id)))
        .limit(1)
    : [];
  const debts = await db
    .select()
    .from(obligations)
    .where(and(eq(obligations.debtorParticipantId, guest.id), ne(obligations.status, 'cancelled')))
    .orderBy(asc(obligations.createdAt));
  const profiles = await publicProfiles([bill.creatorId, ...debts.map((o) => o.creditorUserId)]);
  const methodsOf = new Map<string, GuestBillView['obligations'][number]['paymentMethods']>();
  for (const creditorId of new Set(debts.map((o) => o.creditorUserId))) {
    // Masked only, and only methods the payer shares with the bill's circle (none outside a circle).
    const methods = bill.circleId ? await visiblePaymentMethods(creditorId, creditorId, { circleId: bill.circleId }) : [];
    methodsOf.set(
      creditorId,
      methods.map((m) => ({ kind: m.kind, providerName: m.providerName, masked: m.masked, holderName: holderInitials(m.holderName) })),
    );
  }
  return {
    bill: {
      title: bill.title,
      merchant: bill.merchant,
      occurredAt: bill.occurredAt.toISOString(),
      currency: bill.currency,
      totalMinor: bill.totalMinor,
      status: bill.status,
    },
    guest: { name: guest.guestName ?? 'Tamu' },
    share: share ? (share.breakdown as ShareView) : null,
    obligations: debts.map((o) => ({
      id: o.id,
      amountMinor: o.amountMinor,
      status: o.status,
      creditor: { displayName: profiles.get(o.creditorUserId)?.displayName ?? 'Teman' },
      paymentMethods: methodsOf.get(o.creditorUserId) ?? [],
    })),
    creatorName: profiles.get(bill.creatorId)?.displayName ?? 'Teman',
    expiresAt: row.expiresAt?.toISOString() ?? null,
  };
}

async function guestMarkPaid(token: string, input: GuestMarkPaidInput): Promise<void> {
  const marked = await db.transaction(async (tx) => {
    const { bill, guest } = await loadToken(tx, token);
    if (bill.status === 'void') throw errors.conflict('bill_void');
    const open = await tx
      .select()
      .from(obligations)
      .where(
        and(
          eq(obligations.debtorParticipantId, guest.id),
          inArray(obligations.status, ['open', 'disputed']),
          input.obligationId ? eq(obligations.id, input.obligationId) : undefined,
        ),
      );
    const now = new Date();
    for (const o of open) {
      await tx.insert(settlements).values({
        obligationId: o.id,
        amountMinor: o.amountMinor,
        currency: o.currency,
        method: 'other',
        status: 'marked',
        occurredAt: now,
        markedAt: now,
        note: 'Ditandai oleh tamu',
      });
      await tx.update(obligations).set({ status: 'marked_paid', version: o.version + 1 }).where(eq(obligations.id, o.id));
      await tx.insert(billEvents).values({ billId: bill.id, type: 'guest.marked_paid', actorId: null, data: { obligationId: o.id, participantId: guest.id } });
      await notify(
        [o.creditorUserId],
        {
          type: 'settlement.marked',
          title: `${guest.guestName ?? 'Tamu'} (tamu) sudah bayar`,
          body: `"${bill.title}": cek rekeningmu, lalu konfirmasi kalau uangnya sudah masuk.`,
          data: { billId: bill.id, obligationId: o.id, route: `/settle/${o.id}` },
        },
        { tx },
      );
      if (bill.circleId) {
        await activity(
          bill.circleId,
          { type: 'settlement.marked', actorId: null, data: { billId: bill.id, billTitle: bill.title, obligationId: o.id, guestName: guest.guestName, route: `/bills/${bill.id}` } },
          { tx },
        );
      }
    }
    return { bill, obligations: open };
  });
  for (const o of marked.obligations) {
    emitToBill(marked.bill.id, REALTIME_EVENTS.obligationUpdated, { obligationId: o.id, billId: marked.bill.id, status: 'marked_paid' });
    invalidate({ userIds: [o.creditorUserId], circleId: marked.bill.circleId }, [['bills'], ['bills', marked.bill.id], ['bills-summary'], ['bills', marked.bill.id, 'guests']]);
  }
}

export default defineModule({
  name: 'guests',
  routes(app) {
    // The creator's (or a payer's) guest list with link and payment status.
    app.get('/v1/bills/:id/guests', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: BillGuestList } } }, async (request) => {
      const { userId } = authOf(request);
      const { bill, participants } = await assertCanManageGuests(userId, request.params.id);
      const guests = participants.filter((p) => !p.userId && p.status === 'active');
      if (guests.length === 0) return { items: [] };
      const ids = guests.map((g) => g.id);
      const [shares, debts, tokens] = [
        await db
          .select({ participantId: billShares.participantId, totalMinor: billShares.totalMinor })
          .from(billShares)
          .where(and(eq(billShares.billId, bill.id), eq(billShares.version, bill.publishedVersion), inArray(billShares.participantId, ids))),
        await db
          .select()
          .from(obligations)
          .where(and(inArray(obligations.debtorParticipantId, ids), ne(obligations.status, 'cancelled'))),
        await db
          .select()
          .from(guestAccessTokens)
          .where(and(eq(guestAccessTokens.billId, bill.id), inArray(guestAccessTokens.participantId, ids)))
          .orderBy(desc(guestAccessTokens.createdAt)),
      ];
      const now = Date.now();
      return {
        items: guests.map((g) => {
          const token = tokens.find((t) => t.participantId === g.id);
          return {
            participantId: g.id,
            name: g.guestName ?? 'Tamu',
            hasPhone: Boolean(openGuestPhone(g.guestPhone)),
            shareMinor: shares.find((s) => s.participantId === g.id)?.totalMinor ?? 0,
            obligations: debts
              .filter((o) => o.debtorParticipantId === g.id)
              .map((o) => ({ id: o.id, kind: o.kind, status: o.status, amountMinor: o.amountMinor, creditorUserId: o.creditorUserId })),
            link: token
              ? {
                  active: !token.revokedAt && (!token.expiresAt || token.expiresAt.getTime() > now),
                  expiresAt: token.expiresAt?.toISOString() ?? null,
                  lastUsedAt: token.lastUsedAt?.toISOString() ?? null,
                  createdAt: token.createdAt.toISOString(),
                }
              : null,
          };
        }),
      };
    });

    // A new link for one guest (older links of that guest stop working). The raw token is returned once.
    app.post(
      '/v1/bills/:id/guests/:participantId/link',
      { preHandler: requireAuth, schema: { params: GuestParticipantParams, response: { 201: GuestLinkCreated } } },
      async (request, reply) => {
        const { userId } = authOf(request);
        const { bill, participants } = await assertCanManageGuests(userId, request.params.id);
        if (bill.status !== 'published' && bill.status !== 'settled') throw errors.conflict('bill_not_published');
        const guest = participants.find((p) => p.id === request.params.participantId && !p.userId && p.status === 'active');
        if (!guest) throw errors.notFound('guest_not_found');
        const token = randomToken();
        const now = new Date();
        const expiresAt = new Date(now.getTime() + GUEST_LINK_TTL_DAYS * 86_400_000);
        await db.transaction(async (tx) => {
          await tx
            .update(guestAccessTokens)
            .set({ revokedAt: now })
            .where(and(eq(guestAccessTokens.participantId, guest.id), isNull(guestAccessTokens.revokedAt)));
          await tx.insert(guestAccessTokens).values({ billId: bill.id, participantId: guest.id, tokenHash: hashToken(token), createdBy: userId, expiresAt });
          await tx.insert(billEvents).values({ billId: bill.id, type: 'guest.link_created', actorId: userId, data: { participantId: guest.id } });
        });
        return reply.status(201).send({ url: guestUrl(token), token, expiresAt: expiresAt.toISOString() });
      },
    );

    app.delete(
      '/v1/bills/:id/guests/:participantId/link',
      { preHandler: requireAuth, schema: { params: GuestParticipantParams, response: { 200: Ok } } },
      async (request) => {
        const { userId } = authOf(request);
        const { bill } = await assertCanManageGuests(userId, request.params.id);
        await db
          .update(guestAccessTokens)
          .set({ revokedAt: new Date() })
          .where(and(eq(guestAccessTokens.billId, bill.id), eq(guestAccessTokens.participantId, request.params.participantId), isNull(guestAccessTokens.revokedAt)));
        return { ok: true as const };
      },
    );

    // Public: the token is the capability. Never returns account numbers, phone numbers or other people's shares.
    app.get('/v1/guest/:token', { schema: { params: GuestTokenParams, response: { 200: GuestBillView } } }, async (request) => guestView(request.params.token));

    app.post('/v1/guest/:token/mark-paid', { schema: { params: GuestTokenParams, body: GuestMarkPaidInput, response: { 200: GuestBillView } } }, async (request) => {
      await guestMarkPaid(request.params.token, request.body);
      return guestView(request.params.token);
    });

    // "Bagikan info rekening": the caller's own full details, after step-up, for the OS share sheet.
    app.post('/v1/payment-info/share', { preHandler: [requireAuth, requireStepUp], schema: { response: { 200: SharePaymentInfo } } }, async (request) => {
      const { userId } = authOf(request);
      const rows = await db
        .select({ id: paymentMethods.id })
        .from(paymentMethods)
        .where(and(eq(paymentMethods.ownerUserId, userId), isNull(paymentMethods.archivedAt), or(eq(paymentMethods.kind, 'bank_account'), eq(paymentMethods.kind, 'ewallet'))))
        .orderBy(asc(paymentMethods.sortOrder), asc(paymentMethods.createdAt));
      const items: SharePaymentInfo['items'] = [];
      for (const r of rows) {
        const m = await revealPaymentMethod(userId, r.id, 'share_own');
        items.push({ id: m.id, kind: m.kind, providerName: m.providerName, label: m.label, accountNumber: m.accountNumber, holderName: m.holderName });
      }
      return { items };
    });
  },
});
