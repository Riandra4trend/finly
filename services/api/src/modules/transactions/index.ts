// Transactions (F10): list with day totals and filters, manual entry,
// detail with provenance and history, edit and delete by reversal, refunds,
// similar transactions and bulk edit (F11), entry defaults.
import {
  BulkEditInput,
  BulkEditResult,
  DeleteTransactionResult,
  IdParams,
  RefundCreateInput,
  SimilarTransactions,
  TransactionCreateInput,
  TransactionDetail,
  TransactionEditInput,
  TransactionListQuery,
  TransactionMeta,
  TransactionPage,
} from '@finly/validation';
import { authOf, requireAuth } from '../../core/auth.ts';
import { db } from '../../core/db.ts';
import { defineModule } from '../../core/module.ts';
import { invalidate } from '../../core/realtime.ts';
import {
  bulkEdit,
  createRefund,
  createTransaction,
  deleteTransaction,
  editTransaction,
  listTransactions,
  similarTransactions,
  transactionDetail,
  transactionMeta,
} from './service.ts';

/** Query keys other devices of the same user refetch after a money change. */
export const MONEY_KEYS = [['transactions'], ['accounts'], ['money']];

function changed(userId: string): void {
  invalidate({ userIds: [userId] }, MONEY_KEYS);
}

export default defineModule({
  name: 'transactions',
  routes(app) {
    app.get(
      '/v1/transactions',
      { preHandler: requireAuth, schema: { querystring: TransactionListQuery, response: { 200: TransactionPage } } },
      async (request) => listTransactions(db, authOf(request).userId, request.query),
    );

    app.get('/v1/transactions/meta', { preHandler: requireAuth, schema: { response: { 200: TransactionMeta } } }, async (request) =>
      transactionMeta(authOf(request).userId),
    );

    app.post(
      '/v1/transactions',
      { preHandler: requireAuth, schema: { body: TransactionCreateInput, response: { 201: TransactionDetail } } },
      async (request, reply) => {
        const { userId } = authOf(request);
        const id = await createTransaction(userId, request.body);
        changed(userId);
        return reply.status(201).send(await transactionDetail(db, userId, id));
      },
    );

    app.post('/v1/transactions/bulk-edit', { preHandler: requireAuth, schema: { body: BulkEditInput, response: { 200: BulkEditResult } } }, async (request) => {
      const { userId } = authOf(request);
      const result = await bulkEdit(userId, request.body);
      changed(userId);
      return result;
    });

    app.get('/v1/transactions/:id', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: TransactionDetail } } }, async (request) =>
      transactionDetail(db, authOf(request).userId, request.params.id),
    );

    app.patch(
      '/v1/transactions/:id',
      { preHandler: requireAuth, schema: { params: IdParams, body: TransactionEditInput, response: { 200: TransactionDetail } } },
      async (request) => {
        const { userId } = authOf(request);
        const id = await editTransaction(userId, request.params.id, request.body);
        changed(userId);
        return transactionDetail(db, userId, id);
      },
    );

    app.delete(
      '/v1/transactions/:id',
      { preHandler: requireAuth, schema: { params: IdParams, response: { 200: DeleteTransactionResult } } },
      async (request) => {
        const { userId } = authOf(request);
        const reversedEntryIds = await deleteTransaction(userId, request.params.id);
        changed(userId);
        return { ok: true as const, reversedEntryIds };
      },
    );

    app.post(
      '/v1/transactions/:id/refunds',
      { preHandler: requireAuth, schema: { params: IdParams, body: RefundCreateInput, response: { 201: TransactionDetail } } },
      async (request, reply) => {
        const { userId } = authOf(request);
        const id = await createRefund(userId, request.params.id, request.body);
        changed(userId);
        return reply.status(201).send(await transactionDetail(db, userId, id));
      },
    );

    app.get(
      '/v1/transactions/:id/similar',
      { preHandler: requireAuth, schema: { params: IdParams, response: { 200: SimilarTransactions } } },
      async (request) => similarTransactions(authOf(request).userId, request.params.id),
    );
  },
});
