// Hourly housekeeping: expired idempotency keys and old OTP challenges.
import { otpChallenges } from '@finly/db';
import { lt } from 'drizzle-orm';
import { db } from '../core/db.ts';
import { purgeIdempotencyKeys } from '../core/idempotency.ts';
import { defineJob } from '../core/module.ts';

export default defineJob({
  name: 'cleanup',
  everyMs: 60 * 60 * 1000,
  async run() {
    await purgeIdempotencyKeys();
    // OTP challenges are kept 2 days for the per-destination daily limit.
    await db.delete(otpChallenges).where(lt(otpChallenges.createdAt, new Date(Date.now() - 2 * 86_400_000)));
  },
});
