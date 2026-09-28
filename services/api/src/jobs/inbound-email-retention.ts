// Inbound email housekeeping (capture-channels): deletes the encrypted raw
// MIME after its retention deadline (7 days by default, SPEC F1), deletes
// forwarding-confirmation codes after 24 hours, and retries forwarded mail
// whose candidates could not reach the capture pipeline.
import { inboundEmails } from '@finly/db';
import { and, isNotNull, lt } from 'drizzle-orm';
import { db } from '../core/db.ts';
import { defineJob } from '../core/module.ts';
import { purgeConfirmations } from '../modules/inbound-email/confirmation.ts';
import { retryFailedEmails } from '../modules/inbound-email/pipeline.ts';

export async function purgeExpiredRawEmails(now = new Date()): Promise<number> {
  const rows = await db
    .update(inboundEmails)
    .set({ rawEnc: null, rawPurgedAt: now })
    .where(and(isNotNull(inboundEmails.rawEnc), lt(inboundEmails.rawExpiresAt, now)))
    .returning({ id: inboundEmails.id });
  return rows.length;
}

export default defineJob({
  name: 'inbound-email-retention',
  everyMs: 15 * 60 * 1000,
  async run() {
    await purgeExpiredRawEmails();
    await purgeConfirmations();
    await retryFailedEmails();
  },
});
