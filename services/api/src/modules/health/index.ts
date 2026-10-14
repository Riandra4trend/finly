// Liveness: GET /health answers { status, version } once the database responds,
// and 503 unavailable otherwise. Healthchecks poll it, so its request lines are
// only logged at warn level and above.
import { PROBLEM_CODE } from '@finly/validation';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../core/db.ts';
import { sendProblem } from '../../core/errors.ts';
import { LOG_LEVEL } from '../../core/env.ts';
import { serializeError } from '../../core/log.ts';
import { defineModule } from '../../core/module.ts';
import { APP_VERSION } from '../../core/version.ts';

export const HEALTH_STATUS = { OK: 'ok' } as const;

const HealthResponse = z.object({ status: z.literal(HEALTH_STATUS.OK), version: z.string() });

export default defineModule({
  name: 'health',
  routes(app) {
    app.get('/health', { logLevel: LOG_LEVEL.WARN, schema: { response: { 200: HealthResponse } } }, async (request, reply) => {
      try {
        await db.execute(sql`select 1`);
      } catch (error) {
        request.log.error({ err: serializeError(error) }, 'health_check_failed');
        return sendProblem(reply, 503, PROBLEM_CODE.UNAVAILABLE);
      }
      return { status: HEALTH_STATUS.OK, version: APP_VERSION };
    });
  },
});
