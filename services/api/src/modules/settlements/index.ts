// Settling up (F4 payer and participant actions, F5 "other methods" without
// Flip, F8 settlement postings). Only the two parties of an obligation can read
// or act on it; everyone else gets 404. The payer's methods are included
// masked, through core/payment-visibility.ts.
import {
  AcknowledgePaymentInput,
  ConfirmReceivedInput,
  DisputeInput,
  IdParams,
  MarkPaidInput,
  ObligationDetail,
  ReceiveCashInput,
  RejectMarkInput,
  SettlementMatchList,
} from '@finly/validation';
import { and, eq, inArray } from 'drizzle-orm';
import { obligations } from '@finly/db';
import { z } from 'zod';
import { authOf, requireAuth } from '../../core/auth.ts';
import { db } from '../../core/db.ts';
import { defineModule } from '../../core/module.ts';
import { acknowledgePayment, confirmReceived, dispute, markPaid, nudge, receiveCash, rejectDispute, rejectMark, requestPaymentInfo, traktir } from './actions.ts';
import { debtorRef, matchedCandidates, obligationDetail } from './lib.ts';

const NudgeResult = z.object({ sentAt: z.string(), nextAllowedAt: z.string() });
const EmptyBody = z.object({}).optional();

export default defineModule({
  name: 'settlements',
  routes(app) {
    const detail = { preHandler: requireAuth, schema: { params: IdParams, response: { 200: ObligationDetail } } };

    app.get('/v1/obligations/:id', detail, async (request) => obligationDetail(authOf(request).userId, request.params.id));

    // Participant actions.
    app.post('/v1/obligations/:id/mark-paid', { ...detail, schema: { ...detail.schema, body: MarkPaidInput } }, async (request) => {
      const { userId } = authOf(request);
      await markPaid(userId, request.params.id, request.body);
      return obligationDetail(userId, request.params.id);
    });
    app.post('/v1/obligations/:id/dispute', { ...detail, schema: { ...detail.schema, body: DisputeInput } }, async (request) => {
      const { userId } = authOf(request);
      await dispute(userId, request.params.id, request.body);
      return obligationDetail(userId, request.params.id);
    });
    app.post('/v1/obligations/:id/request-payment-info', { ...detail, schema: { ...detail.schema, body: EmptyBody } }, async (request) => {
      const { userId } = authOf(request);
      await requestPaymentInfo(userId, request.params.id);
      return obligationDetail(userId, request.params.id);
    });
    app.post('/v1/obligations/:id/acknowledge-payment', { ...detail, schema: { ...detail.schema, body: AcknowledgePaymentInput } }, async (request) => {
      const { userId } = authOf(request);
      await acknowledgePayment(userId, request.params.id, request.body);
      return obligationDetail(userId, request.params.id);
    });

    // Payer actions.
    app.post('/v1/obligations/:id/confirm', { ...detail, schema: { ...detail.schema, body: ConfirmReceivedInput.optional() } }, async (request) => {
      const { userId } = authOf(request);
      await confirmReceived(userId, request.params.id, request.body ?? {});
      return obligationDetail(userId, request.params.id);
    });
    app.post('/v1/obligations/:id/cash', { ...detail, schema: { ...detail.schema, body: ReceiveCashInput.optional() } }, async (request) => {
      const { userId } = authOf(request);
      await receiveCash(userId, request.params.id, request.body ?? {});
      return obligationDetail(userId, request.params.id);
    });
    app.post('/v1/obligations/:id/reject-mark', { ...detail, schema: { ...detail.schema, body: RejectMarkInput.optional() } }, async (request) => {
      const { userId } = authOf(request);
      await rejectMark(userId, request.params.id, request.body ?? {});
      return obligationDetail(userId, request.params.id);
    });
    app.post('/v1/obligations/:id/traktir', { ...detail, schema: { ...detail.schema, body: EmptyBody } }, async (request) => {
      const { userId } = authOf(request);
      await traktir(userId, request.params.id);
      return obligationDetail(userId, request.params.id);
    });
    app.post('/v1/obligations/:id/reject-dispute', { ...detail, schema: { ...detail.schema, body: EmptyBody } }, async (request) => {
      const { userId } = authOf(request);
      await rejectDispute(userId, request.params.id);
      return obligationDetail(userId, request.params.id);
    });
    app.post(
      '/v1/obligations/:id/nudge',
      { preHandler: requireAuth, schema: { params: IdParams, body: EmptyBody, response: { 200: NudgeResult } } },
      async (request) => nudge(authOf(request).userId, request.params.id),
    );

    // Beranda banner: "Sepertinya Budi sudah transfer Rp 44.275 ke BCA kamu. Konfirmasi?"
    app.get('/v1/settlement-matches', { preHandler: requireAuth, schema: { response: { 200: SettlementMatchList } } }, async (request) => {
      const { userId } = authOf(request);
      const candidates = await matchedCandidates(userId, null);
      const ids = [...new Set(candidates.map((c) => (typeof c.suggestion?.obligationId === 'string' ? c.suggestion.obligationId : null)).filter((x): x is string => Boolean(x)))];
      if (ids.length === 0) return { items: [] };
      const open = await db
        .select()
        .from(obligations)
        .where(and(inArray(obligations.id, ids), eq(obligations.creditorUserId, userId), inArray(obligations.status, ['open', 'marked_paid'])));
      const byId = new Map(open.map((o) => [o.id, o]));
      const items: SettlementMatchList['items'] = [];
      for (const c of candidates) {
        const ob = typeof c.suggestion?.obligationId === 'string' ? byId.get(c.suggestion.obligationId) : undefined;
        if (!ob || ob.amountMinor !== c.amountMinor) continue;
        const debtor = await debtorRef(ob);
        items.push({ captureCandidateId: c.id, obligationId: ob.id, debtorName: debtor.name ?? 'Teman', amountMinor: c.amountMinor, accountName: c.accountName, occurredAt: c.occurredAt.toISOString() });
      }
      return { items };
    });
  },
});
