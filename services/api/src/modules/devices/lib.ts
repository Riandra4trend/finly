// Device bookkeeping shared by the sign-in routes (OTP and Google/Apple):
// the first device is approved automatically, later new devices trigger an
// in-app alert ("Perangkat baru masuk") on the account (F9 "Sessions and recovery").
import { devices, securityEvents } from '@finly/db';
import { and, eq, isNotNull, isNull, ne } from 'drizzle-orm';
import { db, type DbOrTx } from '../../core/db.ts';
import { notify } from '../../core/notify.ts';

const PLATFORM_LABEL: Record<'ios' | 'android' | 'web', string> = { ios: 'iPhone/iPad', android: 'Android', web: 'browser web' };

/** True when this installation is already a signed-in-capable device of the user. */
export async function isKnownDevice(tx: DbOrTx, userId: string, installationId: string): Promise<boolean> {
  const [row] = await tx
    .select({ id: devices.id })
    .from(devices)
    .where(and(eq(devices.userId, userId), eq(devices.installationId, installationId), isNull(devices.revokedAt)))
    .limit(1);
  return Boolean(row);
}

export async function securityEvent(
  tx: DbOrTx,
  userId: string,
  type: string,
  options: { deviceId?: string | null; data?: Record<string, unknown> } = {},
): Promise<void> {
  await tx.insert(securityEvents).values({ userId, type, deviceId: options.deviceId ?? null, data: options.data ?? {} });
}

/**
 * Call after a successful sign-in (outside the sign-in transaction). Approves
 * the user's first device; for any other new device, records the event and
 * alerts the account.
 */
export async function afterSignIn(userId: string, deviceId: string, wasKnown: boolean): Promise<void> {
  const [device] = await db.select().from(devices).where(eq(devices.id, deviceId)).limit(1);
  if (!device) return;
  const [otherApproved] = await db
    .select({ id: devices.id })
    .from(devices)
    .where(and(eq(devices.userId, userId), ne(devices.id, deviceId), isNull(devices.revokedAt), isNotNull(devices.approvedAt)))
    .limit(1);
  if (!otherApproved) {
    if (!device.approvedAt) await db.update(devices).set({ approvedAt: new Date() }).where(eq(devices.id, deviceId));
    return;
  }
  if (wasKnown) return;
  await securityEvent(db, userId, 'device.new', { deviceId, data: { platform: device.platform } });
  await notify([userId], {
    type: 'security.new_device',
    title: 'Perangkat baru masuk',
    body: `Akun Finly kamu baru saja dipakai masuk dari ${PLATFORM_LABEL[device.platform]}. Bukan kamu? Keluarkan perangkat itu di Akun > Keamanan > Perangkat.`,
    data: { deviceId, route: '/security/devices' },
  });
}
