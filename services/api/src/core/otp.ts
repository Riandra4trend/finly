// OTP delivery and rules (F9). The MVP only has the dev provider: every code is
// DEV_OTP_CODE and the request response carries it as devCode. A WhatsApp/SMS
// or email provider would implement OtpProvider (ADR-045) and never return the code.
//
// issueOtpChallenge / consumeOtpChallenge apply every rule (tested in
// modules/auth/auth.test.ts and modules/security/security.test.ts) for sign-in
// and for verifying a new phone or email (contact change).
import { otpChallenges } from '@finly/db';
import { and, count, desc, eq, gt, isNull } from 'drizzle-orm';
import { config } from './context.ts';
import { hashToken, randomDigits, safeEqual } from './crypto.ts';
import { db, type DbOrTx } from './db.ts';
import { AppError, errors } from './errors.ts';

export interface OtpProvider {
  name: string;
  /** True when the code may be returned to the client (dev only). */
  exposesCode: boolean;
  generateCode(): string;
  send(channel: 'phone' | 'email', destination: string, code: string): Promise<void>;
  /**
   * A security alert to a contact channel without a code, for example "your
   * phone number was changed" to the old number (F9). Never carries the new value.
   */
  alert(channel: 'phone' | 'email', destination: string, kind: 'contact_changed'): Promise<void>;
}

export const devOtpProvider: OtpProvider = {
  name: 'dev',
  exposesCode: true,
  generateCode: () => config().DEV_OTP_CODE,
  async send() {
    // Nothing leaves the machine; the code is returned as devCode.
  },
  async alert() {
    // Nothing leaves the machine; the security event row records that it was sent.
  },
};

export function otpProvider(): OtpProvider {
  return devOtpProvider;
}

/** OTP rules (F9): 6 digits, 5-minute expiry, 5 attempts, resend backoff 30 s, 60 s, then 5 min. */
export const OTP_RULES = {
  codeLength: 6,
  ttlSeconds: 5 * 60,
  maxAttempts: 5,
  /** Wait before the n-th resend (index = number of earlier requests in the window). */
  resendBackoffSeconds: [30, 60, 300],
  /** Window for counting earlier requests to one destination. */
  backoffWindowSeconds: 60 * 60,
  maxPerDestinationPerDay: 10,
  maxPerIpPerHour: 30,
  /** Per app installation (header X-Installation-Id), across destinations. */
  maxPerInstallationPerHour: 10,
} as const;

export function nextBackoffSeconds(earlierRequests: number): number {
  const list = OTP_RULES.resendBackoffSeconds;
  return list[Math.min(earlierRequests, list.length) - 1] ?? 0;
}

export function newOtpCode(): string {
  return otpProvider().generateCode() || randomDigits(OTP_RULES.codeLength);
}

function codeHash(challengeId: string, code: string): string {
  return hashToken(`${challengeId}:${code}`);
}

export type OtpPurpose = 'sign_in' | 'contact_change';

export interface IssueOtpInput {
  channel: 'phone' | 'email';
  destination: string;
  ip: string;
  installationId?: string | null;
  purpose?: OtpPurpose;
  userId?: string | null;
}

export interface IssuedOtp {
  requestId: string;
  expiresAt: string;
  resendAvailableAt: string;
  devCode?: string;
}

/**
 * Applies the limits (per IP, per destination per day, per installation per
 * hour, resend backoff per destination), stores a hashed code and sends it.
 */
export async function issueOtpChallenge(input: IssueOtpInput): Promise<IssuedOtp> {
  const { channel, destination, ip } = input;
  const installationId = input.installationId ?? null;
  const now = Date.now();

  const [ipCount] = await db
    .select({ n: count() })
    .from(otpChallenges)
    .where(and(eq(otpChallenges.ip, ip), gt(otpChallenges.createdAt, new Date(now - 3_600_000))));
  if ((ipCount?.n ?? 0) >= OTP_RULES.maxPerIpPerHour) throw errors.tooMany('otp_ip_limit', 3600);

  if (installationId) {
    const [deviceCount] = await db
      .select({ n: count() })
      .from(otpChallenges)
      .where(and(eq(otpChallenges.installationId, installationId), gt(otpChallenges.createdAt, new Date(now - 3_600_000))));
    if ((deviceCount?.n ?? 0) >= OTP_RULES.maxPerInstallationPerHour) throw errors.tooMany('otp_device_limit', 3600);
  }

  const [dayCount] = await db
    .select({ n: count() })
    .from(otpChallenges)
    .where(and(eq(otpChallenges.destination, destination), gt(otpChallenges.createdAt, new Date(now - 86_400_000))));
  if ((dayCount?.n ?? 0) >= OTP_RULES.maxPerDestinationPerDay) throw errors.tooMany('otp_daily_limit', 86_400);

  const recent = await db
    .select({ createdAt: otpChallenges.createdAt })
    .from(otpChallenges)
    .where(and(eq(otpChallenges.destination, destination), gt(otpChallenges.createdAt, new Date(now - OTP_RULES.backoffWindowSeconds * 1000))))
    .orderBy(desc(otpChallenges.createdAt));
  const last = recent[0];
  if (last) {
    const waitUntil = last.createdAt.getTime() + nextBackoffSeconds(recent.length) * 1000;
    if (waitUntil > now) throw errors.tooMany('otp_resend_too_soon', Math.ceil((waitUntil - now) / 1000));
  }

  const code = newOtpCode();
  const expiresAt = new Date(now + OTP_RULES.ttlSeconds * 1000);
  const [challenge] = await db
    .insert(otpChallenges)
    .values({
      channel,
      destination,
      codeHash: 'pending',
      expiresAt,
      ip,
      installationId,
      purpose: input.purpose ?? 'sign_in',
      userId: input.userId ?? null,
    })
    .returning({ id: otpChallenges.id });
  if (!challenge) throw new Error('otp insert failed');
  await db.update(otpChallenges).set({ codeHash: codeHash(challenge.id, code) }).where(eq(otpChallenges.id, challenge.id));
  const provider = otpProvider();
  await provider.send(channel, destination, code);
  const resendAvailableAt = new Date(now + nextBackoffSeconds(recent.length + 1) * 1000);
  return {
    requestId: challenge.id,
    expiresAt: expiresAt.toISOString(),
    resendAvailableAt: resendAvailableAt.toISOString(),
    ...(provider.exposesCode ? { devCode: code } : {}),
  };
}

export type OtpChallengeRow = typeof otpChallenges.$inferSelect;

/**
 * Checks a code against a challenge of the given purpose (and user, for a
 * contact change): 400 otp_invalid with attemptsRemaining, 400 otp_expired,
 * 429 otp_attempts_exceeded on the 5th wrong code. Does not consume it; call
 * markOtpConsumed inside the transaction that acts on it.
 */
export async function checkOtpChallenge(requestId: string, code: string, expect: { purpose: OtpPurpose; userId?: string }): Promise<OtpChallengeRow> {
  const [challenge] = await db.select().from(otpChallenges).where(eq(otpChallenges.id, requestId)).limit(1);
  if (!challenge || challenge.consumedAt || challenge.purpose !== expect.purpose) throw errors.badRequest('otp_invalid');
  if (expect.userId !== undefined && challenge.userId !== expect.userId) throw errors.badRequest('otp_invalid');
  if (challenge.lockedAt || challenge.attempts >= OTP_RULES.maxAttempts) throw errors.tooMany('otp_attempts_exceeded');
  if (challenge.expiresAt.getTime() < Date.now()) throw errors.badRequest('otp_expired');
  if (!safeEqual(challenge.codeHash, codeHash(challenge.id, code))) {
    const attempts = challenge.attempts + 1;
    await db
      .update(otpChallenges)
      .set({ attempts, ...(attempts >= OTP_RULES.maxAttempts ? { lockedAt: new Date() } : {}) })
      .where(eq(otpChallenges.id, challenge.id));
    if (attempts >= OTP_RULES.maxAttempts) throw errors.tooMany('otp_attempts_exceeded');
    throw new AppError(400, 'otp_invalid', undefined, { extra: { attemptsRemaining: OTP_RULES.maxAttempts - attempts } });
  }
  return challenge;
}

/** Marks the challenge used (once); false when a concurrent request already did. */
export async function markOtpConsumed(tx: DbOrTx, challengeId: string, installationId?: string): Promise<boolean> {
  const consumed = await tx
    .update(otpChallenges)
    .set({ consumedAt: new Date(), ...(installationId ? { installationId } : {}) })
    .where(and(eq(otpChallenges.id, challengeId), isNull(otpChallenges.consumedAt)))
    .returning({ id: otpChallenges.id });
  return consumed.length > 0;
}
