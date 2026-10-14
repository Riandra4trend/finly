// Sign-in with a one-time code (F9): request, verify, refresh, logout.
// The OTP limits (per destination, installation and IP, resend backoff,
// attempts, expiry) live in core/otp.ts.
import { users } from '@finly/db';
import { AuthResult, OtpRequestInput, OtpRequestResult, OtpVerifyInput, RefreshInput, RefreshResult } from '@finly/validation';
import { eq } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import { authOf, createSession, requireAuth, revokeSession, rotateRefreshToken } from '../../core/auth.ts';
import { clientIp } from '../../core/client-ip.ts';
import { blindIndex } from '../../core/crypto.ts';
import { db } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { defineModule } from '../../core/module.ts';
import { checkOtpChallenge, issueOtpChallenge, markOtpConsumed } from '../../core/otp.ts';
import { afterSignIn, isKnownDevice } from '../devices/lib.ts';
import { toAuthUser } from '../me/index.ts';

const InstallationHeader = z.string().trim().min(8).max(128);

/** The app sends its installation id as X-Installation-Id so OTP requests can be limited per device. */
export function installationIdOf(request: FastifyRequest): string | null {
  const raw = request.headers['x-installation-id'];
  const parsed = InstallationHeader.safeParse(Array.isArray(raw) ? raw[0] : raw);
  return parsed.success ? parsed.data : null;
}

export default defineModule({
  name: 'auth',
  routes(app) {
    app.post(
      '/v1/auth/otp/request',
      { schema: { body: OtpRequestInput, response: { 200: OtpRequestResult } } },
      async (request) => {
        const { channel, destination } = request.body;
        return issueOtpChallenge({ channel, destination, ip: clientIp(request), installationId: installationIdOf(request), purpose: 'sign_in' });
      },
    );

    app.post('/v1/auth/otp/verify', { schema: { body: OtpVerifyInput, response: { 200: AuthResult } } }, async (request) => {
      const { requestId, code, device } = request.body;
      const challenge = await checkOtpChallenge(requestId, code, { purpose: 'sign_in' });

      const signedIn = await db.transaction(async (tx) => {
        if (!(await markOtpConsumed(tx, challenge.id, device.installationId))) throw errors.badRequest('otp_invalid');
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
        const known = await isKnownDevice(tx, user.id, device.installationId);
        const session = await createSession(tx, user.id, device);
        return { known, session, result: { accessToken: session.accessToken, refreshToken: session.refreshToken, user: toAuthUser(user) } };
      });
      await afterSignIn(signedIn.result.user.id, signedIn.session.deviceId, signedIn.known);
      return signedIn.result;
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
