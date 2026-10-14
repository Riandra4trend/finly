// Security settings, the 24-hour lock and phone/email change (F9).
//   GET/PATCH /v1/me/settings                 Mode privasi and auto-lock time
//   GET  /v1/me/security-lock                 is the 24-hour lock active?
//   POST /v1/me/contact-change                (step-up) send a code to the new phone or email
//   POST /v1/me/contact-change/verify         verify it: switch, alert the old channel, lock 24 h
import { devices, userSettings, users, type UserPrivacy, DEFAULT_PRIVACY } from '@finly/db';
import {
  ContactChangeResult,
  ContactChangeVerifyInput,
  DEFAULT_AUTO_LOCK_SECONDS,
  OtpRequestInput,
  OtpRequestResult,
  SecurityLockStatus,
  SecuritySettings,
  SecuritySettingsPatch,
} from '@finly/validation';
import { and, eq, ne } from 'drizzle-orm';
import { authOf, requireAuth, requireStepUp } from '../../core/auth.ts';
import { clientIp } from '../../core/client-ip.ts';
import { blindIndex } from '../../core/crypto.ts';
import { db, type DbOrTx } from '../../core/db.ts';
import { errors, isUniqueViolation } from '../../core/errors.ts';
import { defineModule } from '../../core/module.ts';
import { notify } from '../../core/notify.ts';
import { checkOtpChallenge, issueOtpChallenge, markOtpConsumed, otpProvider } from '../../core/otp.ts';
import { activeSecurityLock, startSecurityLock } from '../../core/security-lock.ts';
import { installationIdOf } from '../auth/index.ts';
import { securityEvent } from '../devices/lib.ts';

const AUTO_LOCK_KEY = 'security.autoLockSeconds';

async function loadSettings(userId: string, executor: DbOrTx = db): Promise<SecuritySettings> {
  const [user] = await executor.select({ privacy: users.privacy }).from(users).where(eq(users.id, userId)).limit(1);
  if (!user) throw errors.notFound('user_not_found');
  const [autoLock] = await executor
    .select({ value: userSettings.value })
    .from(userSettings)
    .where(and(eq(userSettings.userId, userId), eq(userSettings.key, AUTO_LOCK_KEY)))
    .limit(1);
  return {
    privacyMode: user.privacy?.privacyMode === true,
    autoLockSeconds: typeof autoLock?.value === 'number' ? autoLock.value : DEFAULT_AUTO_LOCK_SECONDS,
  };
}

async function destinationTaken(channel: 'phone' | 'email', destination: string, exceptUserId: string): Promise<boolean> {
  const column = channel === 'phone' ? users.phone : users.email;
  const [row] = await db.select({ id: users.id }).from(users).where(and(eq(column, destination), ne(users.id, exceptUserId))).limit(1);
  return Boolean(row);
}

export default defineModule({
  name: 'security',
  routes(app) {
    app.get('/v1/me/settings', { preHandler: requireAuth, schema: { response: { 200: SecuritySettings } } }, async (request) => {
      const { userId, deviceId } = authOf(request);
      // The app reads its settings at start: a cheap "last active" signal for the device list.
      if (deviceId) await db.update(devices).set({ lastSeenAt: new Date() }).where(eq(devices.id, deviceId));
      return loadSettings(userId);
    });

    app.patch('/v1/me/settings', { preHandler: requireAuth, schema: { body: SecuritySettingsPatch, response: { 200: SecuritySettings } } }, async (request) => {
      const { userId } = authOf(request);
      const { privacyMode, autoLockSeconds } = request.body;
      return db.transaction(async (tx) => {
        if (privacyMode !== undefined) {
          const [row] = await tx.select({ privacy: users.privacy }).from(users).where(eq(users.id, userId)).limit(1);
          if (!row) throw errors.notFound('user_not_found');
          const merged: UserPrivacy = { ...DEFAULT_PRIVACY, ...row.privacy, privacyMode };
          await tx.update(users).set({ privacy: merged }).where(eq(users.id, userId));
        }
        if (autoLockSeconds !== undefined) {
          await tx
            .insert(userSettings)
            .values({ userId, key: AUTO_LOCK_KEY, value: autoLockSeconds })
            .onConflictDoUpdate({ target: [userSettings.userId, userSettings.key], set: { value: autoLockSeconds, updatedAt: new Date() } });
        }
        return loadSettings(userId, tx);
      });
    });

    app.get('/v1/me/security-lock', { preHandler: requireAuth, schema: { response: { 200: SecurityLockStatus } } }, async (request) => {
      const lock = await activeSecurityLock(authOf(request).userId);
      return lock ? { locked: true, lockedUntil: lock.lockedUntil.toISOString(), reason: lock.reason } : { locked: false, lockedUntil: null, reason: null };
    });

    app.post(
      '/v1/me/contact-change',
      { preHandler: [requireAuth, requireStepUp], schema: { body: OtpRequestInput, response: { 200: OtpRequestResult } } },
      async (request) => {
        const { userId } = authOf(request);
        const { channel, destination } = request.body;
        const [me] = await db.select({ phone: users.phone, email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
        if (!me) throw errors.notFound('user_not_found');
        if ((channel === 'phone' ? me.phone : me.email) === destination) throw errors.conflict('contact_unchanged');
        if (await destinationTaken(channel, destination, userId)) throw errors.conflict('contact_taken');
        return issueOtpChallenge({ channel, destination, ip: clientIp(request), installationId: installationIdOf(request), purpose: 'contact_change', userId });
      },
    );

    app.post(
      '/v1/me/contact-change/verify',
      { preHandler: requireAuth, schema: { body: ContactChangeVerifyInput, response: { 200: ContactChangeResult } } },
      async (request) => {
        const { userId, deviceId } = authOf(request);
        const challenge = await checkOtpChallenge(request.body.requestId, request.body.code, { purpose: 'contact_change', userId });
        const channel = challenge.channel;
        const [me] = await db.select({ phone: users.phone, email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
        if (!me) throw errors.notFound('user_not_found');
        const oldValue = channel === 'phone' ? me.phone : me.email;

        let lockedUntil: Date;
        try {
          lockedUntil = await db.transaction(async (tx) => {
            if (!(await markOtpConsumed(tx, challenge.id))) throw errors.badRequest('otp_invalid');
            await tx
              .update(users)
              .set(
                channel === 'phone'
                  ? { phone: challenge.destination, phoneBlindIndex: blindIndex(challenge.destination, 'phone') }
                  : { email: challenge.destination },
              )
              .where(eq(users.id, userId));
            await securityEvent(tx, userId, 'contact.changed', { deviceId, data: { channel } });
            return startSecurityLock(tx, userId, 'contact_change');
          });
        } catch (error) {
          if (isUniqueViolation(error)) throw errors.conflict('contact_taken');
          throw error;
        }

        // Tell the old channel (a SIM-swap or account-takeover warning), without the new value.
        if (oldValue) {
          await otpProvider().alert(channel, oldValue, 'contact_changed');
          await securityEvent(db, userId, 'contact.old_channel_alerted', { deviceId, data: { channel } });
        }
        await notify([userId], {
          type: 'security.contact_changed',
          title: channel === 'phone' ? 'Nomor HP diganti' : 'Email diganti',
          body: 'Demi keamanan, perubahan metode pembayaran dan ekspor data dikunci selama 24 jam. Kalau bukan kamu, segera hubungi bantuan Finly.',
          data: { route: '/security' },
        });
        return { channel, lockedUntil: lockedUntil.toISOString() };
      },
    );
  },
});
