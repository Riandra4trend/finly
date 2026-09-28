// PIN, app unlock, step-up and biometric enrolment (F9 "App lock and sensitive actions").
//   GET  /v1/me/pin               PIN status (set? locked until?)
//   PUT  /v1/me/pin               set the first PIN, change it with the current one,
//                                 or reset it right after a fresh sign-in ("Lupa PIN")
//   POST /v1/me/pin/verify        unlock the app with the PIN (counts toward the lockout)
//   POST /v1/auth/step-up         PIN or biometric secret → 5-minute step-up token
//   POST /v1/me/biometrics        (step-up) device-bound secret for biometric step-up
//   DELETE /v1/me/biometrics      turn biometric step-up off on this device
import { devices, pinCredentials, sessions } from '@finly/db';
import { BiometricEnrollResult, PinSetInput, PinSetResult, PinStatus, PinVerifyInput, StepUpRequest, StepUpResult } from '@finly/validation';
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { authOf, issueStepUpToken, requireAuth, requireStepUp } from '../../core/auth.ts';
import { hashPin, hashToken, randomToken, safeEqual } from '../../core/crypto.ts';
import { db } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { defineModule } from '../../core/module.ts';
import { notify } from '../../core/notify.ts';
import { securityEvent } from '../devices/lib.ts';
import { PIN_RULES, pinCredential, verifyUserPin } from './service.ts';

/** A PIN may be reset without the old one only this soon after a full (OTP) sign-in. */
const FRESH_SIGN_IN_MS = 10 * 60_000;

const Ok = z.object({ ok: z.literal(true) });

async function touchDevice(deviceId: string | null): Promise<void> {
  if (deviceId) await db.update(devices).set({ lastSeenAt: new Date() }).where(eq(devices.id, deviceId));
}

export default defineModule({
  name: 'pin',
  routes(app) {
    app.get('/v1/me/pin', { preHandler: requireAuth, schema: { response: { 200: PinStatus } } }, async (request) => {
      const cred = await pinCredential(authOf(request).userId);
      const locked = cred?.lockedUntil && cred.lockedUntil.getTime() > Date.now() ? cred.lockedUntil.toISOString() : null;
      return { hasPin: Boolean(cred), failedAttempts: cred?.failedAttempts ?? 0, lockedUntil: locked, maxAttempts: PIN_RULES.maxAttempts };
    });

    app.put('/v1/me/pin', { preHandler: requireAuth, schema: { body: PinSetInput, response: { 200: PinSetResult } } }, async (request) => {
      const { userId, sessionId, deviceId } = authOf(request);
      const { pin, currentPin } = request.body;
      const existing = await pinCredential(userId);
      if (existing) {
        if (currentPin) {
          await verifyUserPin(userId, currentPin);
        } else {
          const [session] = await db.select({ createdAt: sessions.createdAt }).from(sessions).where(eq(sessions.id, sessionId)).limit(1);
          const fresh = session && Date.now() - session.createdAt.getTime() <= FRESH_SIGN_IN_MS;
          if (!fresh) throw errors.forbidden('current_pin_required');
        }
      }
      const pinHash = await hashPin(pin);
      await db.transaction(async (tx) => {
        if (existing) {
          await tx.update(pinCredentials).set({ pinHash, failedAttempts: 0, lockedUntil: null }).where(eq(pinCredentials.userId, userId));
          // Biometric secrets were approved with the old PIN: enrol again.
          await tx.update(devices).set({ biometricKeyHash: null }).where(eq(devices.userId, userId));
        } else {
          await tx.insert(pinCredentials).values({ userId, pinHash });
        }
        await securityEvent(tx, userId, existing ? 'pin.changed' : 'pin.set', { deviceId });
      });
      if (existing) {
        await notify([userId], {
          type: 'security.pin_changed',
          title: 'PIN Finly diubah',
          body: 'PIN aplikasi kamu baru saja diubah. Kalau bukan kamu, segera keluarkan perangkat lain di Akun > Keamanan.',
          data: { route: '/security' },
        });
      }
      return { ok: true as const, ...(await issueStepUpToken(userId, sessionId)) };
    });

    app.post('/v1/me/pin/verify', { preHandler: requireAuth, schema: { body: PinVerifyInput, response: { 200: Ok } } }, async (request) => {
      const { userId, deviceId } = authOf(request);
      await verifyUserPin(userId, request.body.pin);
      await touchDevice(deviceId);
      return { ok: true as const };
    });

    app.post('/v1/auth/step-up', { preHandler: requireAuth, schema: { body: StepUpRequest, response: { 200: StepUpResult } } }, async (request) => {
      const { userId, sessionId, deviceId } = authOf(request);
      const body = request.body;
      if ('pin' in body) {
        await verifyUserPin(userId, body.pin);
      } else {
        if (!deviceId) throw errors.badRequest('biometric_invalid');
        const [device] = await db
          .select({ hash: devices.biometricKeyHash })
          .from(devices)
          .where(and(eq(devices.id, deviceId), eq(devices.userId, userId), isNull(devices.revokedAt)))
          .limit(1);
        if (!device?.hash || !safeEqual(device.hash, hashToken(body.biometricSecret))) throw errors.badRequest('biometric_invalid');
        // A locked PIN also blocks biometric step-up, so biometrics cannot bypass the lockout.
        const cred = await pinCredential(userId);
        if (cred?.lockedUntil && cred.lockedUntil.getTime() > Date.now()) throw errors.tooMany('pin_locked');
      }
      await touchDevice(deviceId);
      return issueStepUpToken(userId, sessionId);
    });

    app.post(
      '/v1/me/biometrics',
      { preHandler: [requireAuth, requireStepUp], schema: { response: { 200: BiometricEnrollResult } } },
      async (request) => {
        const { userId, deviceId } = authOf(request);
        if (!deviceId) throw errors.conflict('device_required');
        const secret = randomToken();
        await db.update(devices).set({ biometricKeyHash: hashToken(secret) }).where(and(eq(devices.id, deviceId), eq(devices.userId, userId)));
        await securityEvent(db, userId, 'biometrics.enabled', { deviceId });
        return { deviceId, biometricSecret: secret };
      },
    );

    app.delete('/v1/me/biometrics', { preHandler: requireAuth, schema: { response: { 200: Ok } } }, async (request) => {
      const { userId, deviceId } = authOf(request);
      if (deviceId) {
        await db.update(devices).set({ biometricKeyHash: null }).where(and(eq(devices.id, deviceId), eq(devices.userId, userId)));
        await securityEvent(db, userId, 'biometrics.disabled', { deviceId });
      }
      return { ok: true as const };
    });
  },
});
