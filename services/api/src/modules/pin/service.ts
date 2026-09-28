// Server-side PIN verification with lockout (F9 "App lock and sensitive
// actions"): wrong PINs 1-4 only count; from the 5th the PIN is locked for an
// increasing delay; the 10th signs every session out and requires a full
// sign-in (OTP). A correct PIN resets the count. Used by unlock, step-up and PIN change.
import { devices, pinCredentials } from '@finly/db';
import { eq, sql } from 'drizzle-orm';
import { revokeAllSessions } from '../../core/auth.ts';
import { verifyPin } from '../../core/crypto.ts';
import { db } from '../../core/db.ts';
import { AppError, errors } from '../../core/errors.ts';
import { securityEvent } from '../devices/lib.ts';

export const PIN_RULES = {
  /** Wrong PINs in a row before delays start (the 5th wrong PIN is the first delayed one). */
  delayFrom: 5,
  /** Wrong PINs in a row that require a full sign-in. */
  maxAttempts: 10,
  /** Lock after the 5th, 6th, 7th, 8th and 9th wrong PIN. */
  delaysSeconds: [30, 60, 300, 900, 3600],
} as const;

/** Seconds the PIN stays locked after `failed` wrong PINs in a row (0 = no delay). */
export function pinDelaySeconds(failed: number): number {
  if (failed < PIN_RULES.delayFrom) return 0;
  const list = PIN_RULES.delaysSeconds;
  return list[Math.min(failed - PIN_RULES.delayFrom, list.length - 1)] ?? 0;
}

function lockedError(lockedUntil: Date, failed: number): AppError {
  const retryAfterSeconds = Math.max(1, Math.ceil((lockedUntil.getTime() - Date.now()) / 1000));
  return new AppError(429, 'pin_locked', undefined, {
    retryAfterSeconds,
    extra: { lockedUntil: lockedUntil.toISOString(), attemptsRemaining: Math.max(0, PIN_RULES.maxAttempts - failed) },
  });
}

export async function pinCredential(userId: string) {
  const [row] = await db.select().from(pinCredentials).where(eq(pinCredentials.userId, userId)).limit(1);
  return row ?? null;
}

/**
 * Throws unless `pin` is the user's PIN: 409 pin_not_set, 429 pin_locked
 * (Retry-After, lockedUntil), 400 pin_invalid (attemptsRemaining), or
 * 401 full_sign_in_required after the 10th wrong PIN (every session revoked).
 */
export async function verifyUserPin(userId: string, pin: string): Promise<void> {
  const cred = await pinCredential(userId);
  if (!cred) throw errors.conflict('pin_not_set');
  if (cred.lockedUntil && cred.lockedUntil.getTime() > Date.now()) throw lockedError(cred.lockedUntil, cred.failedAttempts);

  if (await verifyPin(pin, cred.pinHash)) {
    if (cred.failedAttempts > 0 || cred.lockedUntil) {
      await db.update(pinCredentials).set({ failedAttempts: 0, lockedUntil: null }).where(eq(pinCredentials.userId, userId));
    }
    return;
  }

  const [row] = await db
    .update(pinCredentials)
    .set({ failedAttempts: sql`${pinCredentials.failedAttempts} + 1` })
    .where(eq(pinCredentials.userId, userId))
    .returning({ failedAttempts: pinCredentials.failedAttempts });
  const failed = row?.failedAttempts ?? cred.failedAttempts + 1;

  if (failed >= PIN_RULES.maxAttempts) {
    await db.transaction(async (tx) => {
      await revokeAllSessions(tx, userId, 'pin_failures');
      await tx.update(pinCredentials).set({ failedAttempts: 0, lockedUntil: null }).where(eq(pinCredentials.userId, userId));
      await tx.update(devices).set({ biometricKeyHash: null }).where(eq(devices.userId, userId));
      await securityEvent(tx, userId, 'pin.too_many_failures');
    });
    throw errors.unauthorized('full_sign_in_required');
  }

  const delay = pinDelaySeconds(failed);
  if (delay > 0) {
    const lockedUntil = new Date(Date.now() + delay * 1000);
    await db.update(pinCredentials).set({ lockedUntil }).where(eq(pinCredentials.userId, userId));
    throw lockedError(lockedUntil, failed);
  }
  throw new AppError(400, 'pin_invalid', undefined, { extra: { attemptsRemaining: PIN_RULES.maxAttempts - failed } });
}
