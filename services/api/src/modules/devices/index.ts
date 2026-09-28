// Devices and sessions (F9 "Sessions and recovery"): the device list with
// last activity, remote sign-out, and approving a new device with step-up.
import { devices, sessions } from '@finly/db';
import { DeviceList, IdParams } from '@finly/validation';
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { authOf, requireAuth, requireStepUp } from '../../core/auth.ts';
import { db } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { defineModule } from '../../core/module.ts';
import { invalidate } from '../../core/realtime.ts';
import { securityEvent } from './lib.ts';

const Ok = z.object({ ok: z.literal(true) });

function latest(...dates: (Date | null | undefined)[]): Date | null {
  let best: Date | null = null;
  for (const d of dates) if (d && (!best || d.getTime() > best.getTime())) best = d;
  return best;
}

async function ownDevice(userId: string, id: string) {
  const [device] = await db
    .select()
    .from(devices)
    .where(and(eq(devices.id, id), eq(devices.userId, userId), isNull(devices.revokedAt)))
    .limit(1);
  if (!device) throw errors.notFound('device_not_found');
  return device;
}

export default defineModule({
  name: 'devices',
  routes(app) {
    app.get('/v1/devices', { preHandler: requireAuth, schema: { response: { 200: DeviceList } } }, async (request) => {
      const { userId, deviceId } = authOf(request);
      const rows = await db.select().from(devices).where(and(eq(devices.userId, userId), isNull(devices.revokedAt)));
      const sessionRows = await db
        .select({ deviceId: sessions.deviceId, createdAt: sessions.createdAt, lastUsedAt: sessions.lastUsedAt, revokedAt: sessions.revokedAt, expiresAt: sessions.expiresAt })
        .from(sessions)
        .where(eq(sessions.userId, userId));
      const now = Date.now();
      const items = rows.map((d) => {
        const own = sessionRows.filter((s) => s.deviceId === d.id);
        const active = own.filter((s) => !s.revokedAt && s.expiresAt.getTime() > now);
        const lastActive = latest(d.lastSeenAt, ...own.map((s) => s.lastUsedAt), ...own.map((s) => s.createdAt));
        return {
          id: d.id,
          name: d.name,
          platform: d.platform,
          current: d.id === deviceId,
          approved: Boolean(d.approvedAt),
          signedIn: active.length > 0,
          biometricsEnabled: Boolean(d.biometricKeyHash),
          lastActiveAt: lastActive ? lastActive.toISOString() : null,
          createdAt: d.createdAt.toISOString(),
        };
      });
      items.sort((a, b) => Number(b.current) - Number(a.current) || (b.lastActiveAt ?? '').localeCompare(a.lastActiveAt ?? ''));
      return { items };
    });

    // Remote sign-out: revokes every session of that device and forgets it.
    app.delete('/v1/devices/:id', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: Ok } } }, async (request) => {
      const { userId } = authOf(request);
      const device = await ownDevice(userId, request.params.id);
      await db.transaction(async (tx) => {
        await tx
          .update(sessions)
          .set({ revokedAt: new Date(), revokeReason: 'remote_sign_out' })
          .where(and(eq(sessions.deviceId, device.id), isNull(sessions.revokedAt)));
        await tx
          .update(devices)
          .set({ revokedAt: new Date(), approvedAt: null, biometricKeyHash: null, pushToken: null })
          .where(eq(devices.id, device.id));
        await securityEvent(tx, userId, 'device.revoked', { deviceId: device.id });
      });
      invalidate({ userIds: [userId] }, [['devices']]);
      return { ok: true as const };
    });

    // Approving a new device needs a fresh PIN or biometric step-up (F9).
    app.post(
      '/v1/devices/:id/approve',
      { preHandler: [requireAuth, requireStepUp], schema: { params: IdParams, response: { 200: Ok } } },
      async (request) => {
        const { userId, deviceId } = authOf(request);
        const device = await ownDevice(userId, request.params.id);
        if (device.id === deviceId) throw errors.forbidden('approve_from_other_device');
        const [approver] = deviceId ? await db.select({ approvedAt: devices.approvedAt }).from(devices).where(eq(devices.id, deviceId)).limit(1) : [];
        if (!approver?.approvedAt) throw errors.forbidden('device_not_trusted');
        if (!device.approvedAt) {
          await db.update(devices).set({ approvedAt: new Date() }).where(eq(devices.id, device.id));
          await securityEvent(db, userId, 'device.approved', { deviceId: device.id, data: { by: deviceId } });
        }
        invalidate({ userIds: [userId] }, [['devices']]);
        return { ok: true as const };
      },
    );
  },
});
