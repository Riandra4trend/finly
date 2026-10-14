import { MonthReport, MonthReportQuery } from '@finly/validation';

import { authOf, requireAuth } from '../../core/auth.ts';
import { defineModule } from '../../core/module.ts';
import { monthReport } from './service.ts';

export default defineModule({
  name: 'reports',
  routes(app) {
    app.get(
      '/v1/reports/month',
      { preHandler: requireAuth, schema: { querystring: MonthReportQuery, response: { 200: MonthReport } } },
      async (request) => monthReport(authOf(request).userId, request.query.month),
    );
  },
});
