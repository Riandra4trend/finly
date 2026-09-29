// Liveness and a dev-only info route.
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { config } from '../../core/context.ts';
import { db } from '../../core/db.ts';
import { defineModule } from '../../core/module.ts';

export default defineModule({
  name: 'health',
  routes(app) {
    app.get('/health', { schema: { response: { 200: z.object({ ok: z.boolean(), env: z.string() }) } } }, async () => {
      await db.execute(sql`select 1`);
      return { ok: true, env: config().NODE_ENV };
    });
  },
});
