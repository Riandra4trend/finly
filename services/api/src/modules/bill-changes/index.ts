// Bill lifecycle after publishing (F3 step 9, F8 "Bill edited", "Bill voided",
// "Bukan tagihanku"): edits as new versions with adjustment entries and
// adjustment obligations, voids with reversals and refunds, declines, and the
// lifecycle read model the bill screen uses.
import { BillChangeResult, BillDeclineInput, BillEditInput, BillLifecycle, BillVoidInput, IdParams } from '@finly/validation';
import { authOf, requireAuth } from '../../core/auth.ts';
import { defineModule } from '../../core/module.ts';
import { declineBill } from './decline.ts';
import { editBill } from './edit.ts';
import { billLifecycle } from './queries.ts';
import { voidBill } from './void.ts';

export default defineModule({
  name: 'bill-changes',
  routes(app) {
    app.get('/v1/bills/:id/lifecycle', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: BillLifecycle } } }, async (request) =>
      billLifecycle(authOf(request).userId, request.params.id),
    );

    app.post('/v1/bills/:id/edit', { preHandler: requireAuth, schema: { params: IdParams, body: BillEditInput, response: { 200: BillChangeResult } } }, async (request) =>
      editBill(authOf(request).userId, request.params.id, request.body),
    );

    app.post('/v1/bills/:id/void', { preHandler: requireAuth, schema: { params: IdParams, body: BillVoidInput, response: { 200: BillChangeResult } } }, async (request) =>
      voidBill(authOf(request).userId, request.params.id, request.body),
    );

    app.post('/v1/bills/:id/decline', { preHandler: requireAuth, schema: { params: IdParams, body: BillDeclineInput, response: { 200: BillChangeResult } } }, async (request) =>
      declineBill(authOf(request).userId, request.params.id, request.body),
    );
  },
});
