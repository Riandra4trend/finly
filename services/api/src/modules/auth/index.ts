// Sign-in with a one-time code (F9): request, verify, refresh, logout.
import { otpChallenges, users } from '@finly/db';
import { AuthResult, OtpRequestInput, OtpRequestResult, OtpVerifyInput, RefreshInput, RefreshResult } from '@finly/validation';
import { and, count, desc, eq, gt, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { authOf, createSession, requireAuth, revokeSession, rotateRefreshToken } from '../../core/auth.ts';
import { blindIndex, hashToken, safeEqual } from '../../core/crypto.ts';
import { db } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { defineModule } from '../../core/module.ts';
import { newOtpCode, nextBackoffSeconds, OTP_RULES, otpProvider } from '../../core/otp.ts';
import { toAuthUser } from '../me/index.ts';

function codeHash(challengeId: string, code: string): string {
  return hashToken(`${challengeId}:${code}`);
}

export default defineModule({
  name: 'auth',
  routes(app) {
    app.post(
      '/v1/auth/otp/request',
      { schema: { body: OtpRequestInput, response: { 200: OtpRequestResult } } },
      async (request) => {
        const { channel, destination } = request.body;
        const now = Date.now();
        const ip = request.ip;

        const [ipCount] = await db
          .select({ n: count() })
          .from(otpChallenges)
          .where(and(eq(otpChallenges.ip, ip), gt(otpChallenges.createdAt, new Date(now - 3_600_000))));
        if ((ipCount?.n ?? 0) >= OTP_RULES.maxPerIpPerHour) throw errors.tooMany('otp_ip_limit', 3600);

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
          .values({ channel, destination, codeHash: 'pending', expiresAt, ip })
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
      },
    );

    app.post('/v1/auth/otp/verify', { schema: { body: OtpVerifyInput, response: { 200: AuthResult } } }, async (request) => {
      const { requestId, code, device } = request.body;
      const [challenge] = await db.select().from(otpChallenges).where(eq(otpChallenges.id, requestId)).limit(1);
      if (!challenge || challenge.consumedAt) throw errors.badRequest('otp_invalid');
      if (challenge.lockedAt || challenge.attempts >= OTP_RULES.maxAttempts) throw errors.tooMany('otp_attempts_exceeded');
      if (challenge.expiresAt.getTime() < Date.now()) throw errors.badRequest('otp_expired');
      if (!safeEqual(challenge.codeHash, codeHash(challenge.id, code))) {
        const attempts = challenge.attempts + 1;
        await db
          .update(otpChallenges)
          .set({ attempts, ...(attempts >= OTP_RULES.maxAttempts ? { lockedAt: new Date() } : {}) })
          .where(eq(otpChallenges.id, challenge.id));
        if (attempts >= OTP_RULES.maxAttempts) throw errors.tooMany('otp_attempts_exceeded');
        throw errors.badRequest('otp_invalid');
      }

      return db.transaction(async (tx) => {
        const consumed = await tx
          .update(otpChallenges)
          .set({ consumedAt: new Date(), installationId: device.installationId })
          .where(and(eq(otpChallenges.id, challenge.id), isNull(otpChallenges.consumedAt)))
          .returning({ id: otpChallenges.id });
        if (consumed.length === 0) throw errors.badRequest('otp_invalid');
        const byDestination = challenge.channel === 'phone' ? eq(users.phone, challenge.destination) : eq(users.email, challenge.destination);
        let [user] = await tx.select().from(users).where(byDestination).limit(1);
        if (user?.deletedAt) throw errors.forbidden('account_deleted');
        if (!user) {
          [user] = await tx
            .insert(users)
            .values(
              challenge.channel === 'phone'
                ? { phone: challenge.destination, phoneBlindIndex: blindIndex(challenge.destination, 'phone') }
                : { email: challenge.destination },
            )
            .returning();
        }
        if (!user) throw new Error('user insert failed');
        const session = await createSession(tx, user.id, device);
        return { accessToken: session.accessToken, refreshToken: session.refreshToken, user: toAuthUser(user) };
      });
    });

    app.post('/v1/auth/refresh', { schema: { body: RefreshInput, response: { 200: RefreshResult } } }, async (request) => {
      return rotateRefreshToken(request.body.refreshToken);
    });

    app.post('/v1/auth/logout', { preHandler: requireAuth, schema: { response: { 200: z.object({ ok: z.literal(true) }) } } }, async (request) => {
      await revokeSession(authOf(request).sessionId);
      return { ok: true as const };
    });
  },
});
