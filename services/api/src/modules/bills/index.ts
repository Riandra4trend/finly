// Bills module (F3, F4 views, F8 publish postings): drafts, split preview,
// participants and guests, payers, self-claim over Socket.IO, publish, my bills,
// and the Piutang/Utang summary. Voiding, edits after publishing, declines,
// disputes and guest pages belong to the bill lifecycle stream; settlement
// actions to the settlement stream.
import {
  BillClaimInput,
  BillClaimResult,
  BillContext,
  BillCreated,
  BillCreateInput,
  BillDetail,
  BillDraftInput,
  BillList,
  BillListQuery,
  BillPublishInput,
  DebtSummary,
  IdParams,
  PayingAccountInput,
  PROBLEM_CODE,
} from '@finly/validation';
import { z } from 'zod';
import { authOf, requireAuth } from '../../core/auth.ts';
import { log } from '../../core/context.ts';
import { AppError } from '../../core/errors.ts';
import { serializeError } from '../../core/log.ts';
import { defineModule } from '../../core/module.ts';
import { claimItem, createBill, deleteDraft, saveDraft } from './draft.ts';
import { billDetail } from './graph.ts';
import { publishBill, setPayingAccount } from './publish.ts';
import { billContext, debtSummary, listBills } from './queries.ts';

const Ok = z.object({ ok: z.literal(true) });

export default defineModule({
  name: 'bills',
  routes(app) {
    app.get('/v1/bills', { preHandler: requireAuth, schema: { querystring: BillListQuery, response: { 200: BillList } } }, async (request) =>
      listBills(authOf(request).userId, request.query),
    );

    app.get('/v1/bills/summary', { preHandler: requireAuth, schema: { response: { 200: DebtSummary } } }, async (request) =>
      debtSummary(authOf(request).userId),
    );

    app.get('/v1/bills/context', { preHandler: requireAuth, schema: { response: { 200: BillContext } } }, async (request) =>
      billContext(authOf(request).userId),
    );

    app.post('/v1/bills', { preHandler: requireAuth, schema: { body: BillCreateInput, response: { 201: BillCreated } } }, async (request, reply) => {
      const created = await createBill(authOf(request).userId, request.body);
      return reply.status(201).send(created);
    });

    app.get('/v1/bills/:id', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: BillDetail } } }, async (request) =>
      billDetail(authOf(request).userId, request.params.id),
    );

    app.put('/v1/bills/:id/draft', { preHandler: requireAuth, schema: { params: IdParams, body: BillDraftInput, response: { 200: BillDetail } } }, async (request) => {
      const { userId } = authOf(request);
      await saveDraft(userId, request.params.id, request.body);
      return billDetail(userId, request.params.id);
    });

    app.delete('/v1/bills/:id', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: Ok } } }, async (request) => {
      await deleteDraft(authOf(request).userId, request.params.id);
      return { ok: true as const };
    });

    app.post('/v1/bills/:id/claims', { preHandler: requireAuth, schema: { params: IdParams, body: BillClaimInput, response: { 200: BillClaimResult } } }, async (request) =>
      claimItem(authOf(request).userId, request.params.id, request.body),
    );

    app.post('/v1/bills/:id/publish', { preHandler: requireAuth, schema: { params: IdParams, body: BillPublishInput, response: { 200: BillDetail } } }, async (request) => {
      const { userId } = authOf(request);
      await publishBill(userId, request.params.id, request.body);
      return billDetail(userId, request.params.id);
    });

    app.put('/v1/bills/:id/paying-account', { preHandler: requireAuth, schema: { params: IdParams, body: PayingAccountInput, response: { 200: BillDetail } } }, async (request) => {
      const { userId } = authOf(request);
      await setPayingAccount(userId, request.params.id, request.body.ledgerAccountId);
      return billDetail(userId, request.params.id);
    });
  },

  socket(socket) {
    // Self-claim over Socket.IO: emit('bill:claim', { billId, itemId, claimed }, ack).
    // Authorized like the REST route (participant of a self-claim draft, or the creator).
    socket.on('bill:claim', async (payload: unknown, ack?: (res: { ok: boolean; version?: number; error?: string }) => void) => {
      const parsed = BillClaimInput.extend({ billId: z.uuid() }).safeParse(payload);
      if (!parsed.success) return ack?.({ ok: false, error: PROBLEM_CODE.VALIDATION_FAILED });
      const { billId, ...input } = parsed.data;
      try {
        const result = await claimItem(socket.data.auth.userId, billId, input);
        ack?.({ ok: true, version: result.version });
      } catch (error) {
        if (error instanceof AppError) return ack?.({ ok: false, error: error.code });
        log().error({ billId, err: serializeError(error) }, 'bill_claim_failed');
        ack?.({ ok: false, error: PROBLEM_CODE.INTERNAL_ERROR });
      }
    });
  },
});
