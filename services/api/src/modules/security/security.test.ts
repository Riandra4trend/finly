// Critical identity tests (F9): contact change with step-up and the 24-hour
// lock, OTP limits per installation, and new-device alerts and approval.
import { notifications, otpChallenges, securityEvents, securityLocks, users } from '@finly/db';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { isSecurityLocked } from '../../core/security-lock.ts';
import { createTestApp, type TestApp } from '../../test/helpers.ts';

let t: TestApp;
let seq = 0;

beforeAll(async () => {
  t = await createTestApp();
});
afterAll(async () => {
  await t.close();
});

function newPhone(): string {
  seq += 1;
  return `0813${String(70000000 + seq)}`;
}

describe('contact change and the 24-hour lock', () => {
  it('needs step-up, verifies the new number by OTP, alerts the old channel and locks for 24 hours', async () => {
    const user = await t.createUser({ phone: '+6281355500001' });
    const newNumber = newPhone();

    const noStepUp = await t.app.inject({ method: 'POST', url: '/v1/me/contact-change', headers: user.headers, payload: { channel: 'phone', destination: newNumber } });
    expect(noStepUp.statusCode).toBe(403);
    expect(noStepUp.json().code).toBe('step_up_required');

    const headers = await t.stepUpHeaders(user);
    const started = await t.app.inject({ method: 'POST', url: '/v1/me/contact-change', headers, payload: { channel: 'phone', destination: newNumber } });
    expect(started.statusCode).toBe(200);
    const { requestId, devCode } = started.json();

    // A contact-change code is not a sign-in code.
    const asSignIn = await t.app.inject({
      method: 'POST',
      url: '/v1/auth/otp/verify',
      payload: { requestId, code: devCode, device: { installationId: 'install-contact-1', platform: 'web', name: 'x' } },
    });
    expect(asSignIn.json().code).toBe('otp_invalid');

    expect(await isSecurityLocked(user.id)).toBe(false);
    const wrong = await t.app.inject({ method: 'POST', url: '/v1/me/contact-change/verify', headers: user.headers, payload: { requestId, code: '000000' } });
    expect(wrong.json()).toMatchObject({ code: 'otp_invalid', attemptsRemaining: 4 });

    const verified = await t.app.inject({ method: 'POST', url: '/v1/me/contact-change/verify', headers: user.headers, payload: { requestId, code: devCode } });
    expect(verified.statusCode).toBe(200);
    const lockedUntil = new Date(verified.json().lockedUntil).getTime();
    expect(lockedUntil - Date.now()).toBeGreaterThan(23.9 * 3_600_000);

    const [row] = await t.database.db.select({ phone: users.phone }).from(users).where(eq(users.id, user.id));
    expect(row?.phone).toBe(`+62${newNumber.slice(1)}`);
    expect(await isSecurityLocked(user.id)).toBe(true);
    const status = await t.app.inject({ method: 'GET', url: '/v1/me/security-lock', headers: user.headers });
    expect(status.json()).toMatchObject({ locked: true, reason: 'contact_change' });

    const events = await t.database.db.select({ type: securityEvents.type }).from(securityEvents).where(eq(securityEvents.userId, user.id));
    expect(events.map((e) => e.type)).toEqual(expect.arrayContaining(['contact.changed', 'contact.old_channel_alerted']));
    const alerts = await t.database.db
      .select()
      .from(notifications)
      .where(and(eq(notifications.userId, user.id), eq(notifications.type, 'security.contact_changed')));
    expect(alerts).toHaveLength(1);
    expect(alerts[0]?.body).not.toContain(newNumber.slice(1));

    // The code cannot be replayed, and the lock ends after 24 hours.
    const replay = await t.app.inject({ method: 'POST', url: '/v1/me/contact-change/verify', headers: user.headers, payload: { requestId, code: devCode } });
    expect(replay.json().code).toBe('otp_invalid');
    await t.database.db.update(securityLocks).set({ lockedUntil: new Date(Date.now() - 1000) }).where(eq(securityLocks.userId, user.id));
    expect(await isSecurityLocked(user.id)).toBe(false);
  });

  it('refuses a number that belongs to another account', async () => {
    const taken = '+6281355500009';
    await t.createUser({ phone: taken });
    const user = await t.createUser();
    const res = await t.app.inject({ method: 'POST', url: '/v1/me/contact-change', headers: await t.stepUpHeaders(user), payload: { channel: 'phone', destination: '081355500009' } });
    expect(res.statusCode).toBe(409);
    expect(res.json().code).toBe('contact_taken');
  });
});

describe('OTP limits per installation', () => {
  it('allows 10 codes per installation per hour across numbers', async () => {
    const headers = { 'x-installation-id': 'install-limit-test-01' };
    for (let i = 0; i < 10; i++) {
      const res = await t.app.inject({ method: 'POST', url: '/v1/auth/otp/request', headers, remoteAddress: `10.1.0.${i}`, payload: { channel: 'phone', destination: newPhone() } });
      expect(res.statusCode).toBe(200);
    }
    const limited = await t.app.inject({ method: 'POST', url: '/v1/auth/otp/request', headers, remoteAddress: '10.1.0.99', payload: { channel: 'phone', destination: newPhone() } });
    expect(limited.statusCode).toBe(429);
    expect(limited.json().code).toBe('otp_device_limit');
  });
});

describe('devices', () => {
  async function signIn(phone: string, installationId: string) {
    const req = (await t.app.inject({ method: 'POST', url: '/v1/auth/otp/request', remoteAddress: '10.2.0.1', payload: { channel: 'phone', destination: phone } })).json();
    const res = await t.app.inject({
      method: 'POST',
      url: '/v1/auth/otp/verify',
      payload: { requestId: req.requestId, code: req.devCode, device: { installationId, platform: 'android', name: 'Pixel DEMO' } },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    return { id: body.user.id as string, headers: { authorization: `Bearer ${body.accessToken}` } };
  }

  it('approves the first device, alerts on a new one, approves it with step-up and signs it out remotely', async () => {
    const phone = newPhone();
    const first = await signIn(phone, 'install-device-first-1');
    const newDeviceAlerts = () =>
      t.database.db.select().from(notifications).where(and(eq(notifications.userId, first.id), eq(notifications.type, 'security.new_device')));
    expect(await newDeviceAlerts()).toHaveLength(0);

    // Second device, after the resend backoff.
    await t.database.db.update(otpChallenges).set({ createdAt: new Date(Date.now() - 3_700_000) }).where(eq(otpChallenges.destination, `+62${phone.slice(1)}`));
    const second = await signIn(phone, 'install-device-second-1');
    expect(await newDeviceAlerts()).toHaveLength(1);

    const list = (await t.app.inject({ method: 'GET', url: '/v1/devices', headers: first.headers })).json().items as { id: string; current: boolean; approved: boolean; signedIn: boolean }[];
    expect(list).toHaveLength(2);
    const firstDevice = list.find((d) => d.current)!;
    const secondDevice = list.find((d) => !d.current)!;
    expect(firstDevice.approved).toBe(true);
    expect(secondDevice).toMatchObject({ approved: false, signedIn: true });

    // Approval needs step-up.
    const noStepUp = await t.app.inject({ method: 'POST', url: `/v1/devices/${secondDevice.id}/approve`, headers: first.headers });
    expect(noStepUp.json().code).toBe('step_up_required');
    await t.app.inject({ method: 'PUT', url: '/v1/me/pin', headers: first.headers, payload: { pin: '135790' } });
    const token = (await t.app.inject({ method: 'POST', url: '/v1/auth/step-up', headers: first.headers, payload: { pin: '135790' } })).json().stepUpToken;
    const approved = await t.app.inject({ method: 'POST', url: `/v1/devices/${secondDevice.id}/approve`, headers: { ...first.headers, 'x-step-up-token': token } });
    expect(approved.statusCode).toBe(200);

    // Remote sign-out ends the other device's session.
    expect((await t.app.inject({ method: 'GET', url: '/v1/me', headers: second.headers })).statusCode).toBe(200);
    expect((await t.app.inject({ method: 'DELETE', url: `/v1/devices/${secondDevice.id}`, headers: first.headers })).statusCode).toBe(200);
    expect((await t.app.inject({ method: 'GET', url: '/v1/me', headers: second.headers })).statusCode).toBe(401);
    const after = (await t.app.inject({ method: 'GET', url: '/v1/devices', headers: first.headers })).json().items;
    expect(after).toHaveLength(1);
  });
});
