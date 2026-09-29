// The 24-hour security lock after a phone or email change (F9 "Sessions and
// recovery"; identity stream). While a row in security_locks has locked_until
// in the future, payment-method changes and data export answer 423 security_locked.
import { securityLocks } from '@finly/db';
import { and, desc, eq, gt } from 'drizzle-orm';
import { db, type DbOrTx } from './db.ts';

export const SECURITY_LOCK_HOURS = 24;

/** The active lock with the latest end, or null. */
export async function activeSecurityLock(userId: string, executor: DbOrTx = db): Promise<{ lockedUntil: Date; reason: string } | null> {
  const [row] = await executor
    .select({ lockedUntil: securityLocks.lockedUntil, reason: securityLocks.reason })
    .from(securityLocks)
    .where(and(eq(securityLocks.userId, userId), gt(securityLocks.lockedUntil, new Date())))
    .orderBy(desc(securityLocks.lockedUntil))
    .limit(1);
  return row ?? null;
}

export async function isSecurityLocked(userId: string): Promise<boolean> {
  return (await activeSecurityLock(userId)) !== null;
}

/** Starts (or extends) the 24-hour lock. */
export async function startSecurityLock(executor: DbOrTx, userId: string, reason: string): Promise<Date> {
  const lockedUntil = new Date(Date.now() + SECURITY_LOCK_HOURS * 3_600_000);
  await executor.insert(securityLocks).values({ userId, reason, lockedUntil });
  return lockedUntil;
}
