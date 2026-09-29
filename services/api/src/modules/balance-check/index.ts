// Balance check (F10): "Saldo tidak cocok" and the one-tap "Sesuaikan".
//   GET  /v1/balance-checks                          open mismatches (latest captured balance per account)
//   POST /v1/balance-checks/:kind/:id/adjust         posts the difference as a balance adjustment
//   POST /v1/balance-checks/:kind/:id/dismiss        hides it without changing the books
// :kind is "candidate" (a capture with a balance-after) or "import" (a statement's closing balance).
import { BalanceCheckList, BalanceCheckParams, BalanceCheckResolveResult } from '@finly/validation';
import { authOf, requireAuth } from '../../core/auth.ts';
import { defineModule } from '../../core/module.ts';
import { invalidate } from '../../core/realtime.ts';
import { adjustBalanceCheck, dismissBalanceCheck, listBalanceChecks } from './service.ts';

const KEYS = [['transactions'], ['accounts'], ['money'], ['balance-checks'], ['imports']];

export default defineModule({
  name: 'balance-check',
  routes(app) {
    app.get('/v1/balance-checks', { preHandler: requireAuth, schema: { response: { 200: BalanceCheckList } } }, async (request) => ({
      items: await listBalanceChecks(authOf(request).userId),
    }));

    app.post(
      '/v1/balance-checks/:kind/:id/adjust',
      { preHandler: requireAuth, schema: { params: BalanceCheckParams, response: { 200: BalanceCheckResolveResult } } },
      async (request) => {
        const { userId } = authOf(request);
        const result = await adjustBalanceCheck(userId, request.params.kind, request.params.id);
        invalidate({ userIds: [userId] }, KEYS);
        return result;
      },
    );

    app.post(
      '/v1/balance-checks/:kind/:id/dismiss',
      { preHandler: requireAuth, schema: { params: BalanceCheckParams, response: { 200: BalanceCheckResolveResult } } },
      async (request) => {
        const { userId } = authOf(request);
        const result = await dismissBalanceCheck(userId, request.params.kind, request.params.id);
        invalidate({ userIds: [userId] }, [['balance-checks'], ['imports']]);
        return result;
      },
    );
  },
});
