// Accounts (F10) and the Beranda money summary.
//   GET/POST /v1/accounts, GET/PATCH /v1/accounts/:id,
//   POST /v1/accounts/:id/archive | unarchive | balance-adjustments,
//   GET /v1/money/summary
import {
  AccountCreateInput,
  AccountList,
  AccountListQuery,
  AccountUpdateInput,
  AccountView,
  BalanceAdjustmentInput,
  IdParams,
  MoneySummary,
} from '@finly/validation';
import { z } from 'zod';
import { authOf, requireAuth } from '../../core/auth.ts';
import { db } from '../../core/db.ts';
import { defineModule } from '../../core/module.ts';
import { invalidate } from '../../core/realtime.ts';
import { MONEY_KEYS } from '../transactions/index.ts';
import { adjustBalance, createAccount, getAccount, listAccounts, moneySummary, setArchived, updateAccount } from './service.ts';

const AdjustmentResult = z.object({ account: AccountView, entryId: z.string().nullable(), deltaMinor: z.number().int() });

export default defineModule({
  name: 'accounts',
  routes(app) {
    app.get('/v1/accounts', { preHandler: requireAuth, schema: { querystring: AccountListQuery, response: { 200: AccountList } } }, async (request) => ({
      items: await listAccounts(db, authOf(request).userId, { includeArchived: request.query.includeArchived }),
    }));

    app.post('/v1/accounts', { preHandler: requireAuth, schema: { body: AccountCreateInput, response: { 201: AccountView } } }, async (request, reply) => {
      const { userId } = authOf(request);
      const id = await createAccount(userId, request.body);
      invalidate({ userIds: [userId] }, MONEY_KEYS);
      return reply.status(201).send(await getAccount(db, userId, id));
    });

    app.get('/v1/accounts/:id', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: AccountView } } }, async (request) =>
      getAccount(db, authOf(request).userId, request.params.id),
    );

    app.patch(
      '/v1/accounts/:id',
      { preHandler: requireAuth, schema: { params: IdParams, body: AccountUpdateInput, response: { 200: AccountView } } },
      async (request) => {
        const { userId } = authOf(request);
        await updateAccount(userId, request.params.id, request.body);
        invalidate({ userIds: [userId] }, MONEY_KEYS);
        return getAccount(db, userId, request.params.id);
      },
    );

    for (const [action, archived] of [
      ['archive', true],
      ['unarchive', false],
    ] as const) {
      app.post(`/v1/accounts/:id/${action}`, { preHandler: requireAuth, schema: { params: IdParams, response: { 200: AccountView } } }, async (request) => {
        const { userId } = authOf(request);
        await setArchived(userId, request.params.id, archived);
        invalidate({ userIds: [userId] }, MONEY_KEYS);
        return getAccount(db, userId, request.params.id);
      });
    }

    app.post(
      '/v1/accounts/:id/balance-adjustments',
      { preHandler: requireAuth, schema: { params: IdParams, body: BalanceAdjustmentInput, response: { 201: AdjustmentResult } } },
      async (request, reply) => {
        const { userId } = authOf(request);
        const result = await adjustBalance(userId, request.params.id, request.body);
        invalidate({ userIds: [userId] }, MONEY_KEYS);
        return reply.status(201).send({ account: await getAccount(db, userId, request.params.id), ...result });
      },
    );

    app.get('/v1/money/summary', { preHandler: requireAuth, schema: { response: { 200: MoneySummary } } }, async (request) =>
      moneySummary(authOf(request).userId),
    );
  },
});
