// Critical identity tests (F9): PIN lockout thresholds, step-up with PIN and
// biometrics, and requireStepUp rejecting missing, stale and foreign tokens.
import { pinCredentials, sessions } from '@finly/db';
import { isWeakPin } from '@finly/validation';
import { eq } from 'drizzle-orm';
import { SignJWT } from 'jose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp, type TestUser } from '../../test/helpers.ts';
import { PIN_RULES, pinDelaySeconds } from './service.ts';

let t: TestApp;

beforeAll(async () => {
  t = await createTestApp();
});
afterAll(async () => {
  await t.close();
});

const PIN = '135790';
const WRONG = '246801';

async function setPin(user: TestUser, pin = PIN) {
  return t.app.inject({ method: 'PUT', url: '/v1/me/pin', headers: user.headers, payload: { pin } });
}

async function unlock(user: TestUser, pin: string) {
  return t.app.inject({ method: 'POST', url: '/v1/me/pin/verify', headers: user.headers, payload: { pin } });
}

async function stepUp(user: TestUser, body: Record<string, string>) {
  return t.app.inject({ method: 'POST', url: '/v1/auth/step-up', headers: user.headers, payload: body });
}

/** Lets the current PIN delay run out without waiting. */
async function expireDelay(userId: string) {
  await t.database.db.update(pinCredentials).set({ lockedUntil: new Date(Date.now() - 1000) }).where(eq(pinCredentials.userId, userId));
}

describe('PIN rules', () => {
  it('delays from the 5th wrong PIN, growing, and requires a full sign-in at the 10th', () => {
    expect([1, 2, 3, 4].map(pinDelaySeconds)).toEqual([0, 0, 0, 0]);
    expect([5, 6, 7, 8, 9].map(pinDelaySeconds)).toEqual([30, 60, 300, 900, 3600]);
    expect(PIN_RULES.maxAttempts).toBe(10);
  });

  it('rejects guessable PINs when setting one', async () => {
    expect(['000000', '111111', '123456', '987654', '012345'].every(isWeakPin)).toBe(true);
    expect(['135790', '246801', '120594'].some(isWeakPin)).toBe(false);
    const user = await t.createUser();
    const weak = await setPin(user, '123456');
    expect(weak.statusCode).toBe(400);
    expect(weak.json().code).toBe('validation_failed');
  });
});

describe('PIN lockout', () => {
  it('counts wrong PINs, locks with increasing delays, and signs everything out at 10', async () => {
    const user = await t.createUser();
    const set = await setPin(user);
    expect(set.statusCode).toBe(200);
    expect(set.json().stepUpToken).toBeTruthy();
    expect((await t.app.inject({ method: 'GET', url: '/v1/me/pin', headers: user.headers })).json()).toMatchObject({ hasPin: true, failedAttempts: 0 });

    // A correct PIN resets the count.
    expect((await unlock(user, WRONG)).statusCode).toBe(400);
    expect((await unlock(user, PIN)).statusCode).toBe(200);
    expect((await t.app.inject({ method: 'GET', url: '/v1/me/pin', headers: user.headers })).json().failedAttempts).toBe(0);

    for (let n = 1; n <= 4; n++) {
      const res = await unlock(user, WRONG);
      expect(res.statusCode).toBe(400);
      expect(res.json()).toMatchObject({ code: 'pin_invalid', attemptsRemaining: 10 - n });
    }

    const fifth = await unlock(user, WRONG);
    expect(fifth.statusCode).toBe(429);
    expect(fifth.json()).toMatchObject({ code: 'pin_locked', attemptsRemaining: 5 });
    expect(Number(fifth.headers['retry-after'])).toBe(30);

    // While locked even the right PIN is refused, and the attempt does not count.
    const locked = await unlock(user, PIN);
    expect(locked.statusCode).toBe(429);
    expect((await t.app.inject({ method: 'GET', url: '/v1/me/pin', headers: user.headers })).json().failedAttempts).toBe(5);
    // Step-up shares the same lockout.
    expect((await stepUp(user, { pin: PIN })).statusCode).toBe(429);

    const expected = [60, 300, 900, 3600];
    for (const [i, delay] of expected.entries()) {
      await expireDelay(user.id);
      const res = await unlock(user, WRONG);
      expect(res.statusCode).toBe(429);
      expect(Number(res.headers['retry-after'])).toBe(delay);
      expect(res.json().attemptsRemaining).toBe(10 - (6 + i));
    }

    await expireDelay(user.id);
    const tenth = await unlock(user, WRONG);
    expect(tenth.statusCode).toBe(401);
    expect(tenth.json().code).toBe('full_sign_in_required');

    // Every session is revoked; the counter starts over for the next full sign-in.
    expect((await t.app.inject({ method: 'GET', url: '/v1/me', headers: user.headers })).statusCode).toBe(401);
    const [session] = await t.database.db.select().from(sessions).where(eq(sessions.id, user.sessionId));
    expect(session?.revokeReason).toBe('pin_failures');
    const [cred] = await t.database.db.select().from(pinCredentials).where(eq(pinCredentials.userId, user.id));
    expect(cred).toMatchObject({ failedAttempts: 0, lockedUntil: null });
  });

  it('changes the PIN only with the current PIN, unless right after a full sign-in', async () => {
    const user = await t.createUser();
    expect((await setPin(user)).statusCode).toBe(200);
    // Fresh session (just signed in): a reset without the old PIN is allowed ("Lupa PIN").
    expect((await setPin(user, '864209')).statusCode).toBe(200);

    await t.database.db.update(sessions).set({ createdAt: new Date(Date.now() - 3_600_000) }).where(eq(sessions.id, user.sessionId));
    const noCurrent = await setPin(user, '975318');
    expect(noCurrent.statusCode).toBe(403);
    expect(noCurrent.json().code).toBe('current_pin_required');
    const wrongCurrent = await t.app.inject({ method: 'PUT', url: '/v1/me/pin', headers: user.headers, payload: { pin: '975318', currentPin: WRONG } });
    expect(wrongCurrent.json().code).toBe('pin_invalid');
    const ok = await t.app.inject({ method: 'PUT', url: '/v1/me/pin', headers: user.headers, payload: { pin: '975318', currentPin: '864209' } });
    expect(ok.statusCode).toBe(200);
    expect((await unlock(user, '975318')).statusCode).toBe(200);
  });
});

describe('step-up', () => {
  it('issues a token for the right PIN and requireStepUp rejects missing, stale and foreign tokens', async () => {
    const user = await t.createUser();
    const other = await t.createUser();
    await setPin(user);

    expect((await stepUp(user, { pin: WRONG })).json().code).toBe('pin_invalid');
    const good = await stepUp(user, { pin: PIN });
    expect(good.statusCode).toBe(200);
    const { stepUpToken, expiresAt } = good.json();
    expect(new Date(expiresAt).getTime() - Date.now()).toBeLessThanOrEqual(300_000);

    const enroll = (headers: Record<string, string>) => t.app.inject({ method: 'POST', url: '/v1/me/biometrics', headers });

    const missing = await enroll(user.headers);
    expect(missing.statusCode).toBe(403);
    expect(missing.json().code).toBe('step_up_required');

    // Six minutes old: beyond the 5-minute window.
    const stale = await new SignJWT({ typ: 'step_up', sid: user.sessionId })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(user.id)
      .setIssuedAt(Math.floor(Date.now() / 1000) - 360)
      .setExpirationTime(Math.floor(Date.now() / 1000) + 60)
      .sign(new TextEncoder().encode(t.config.FINLY_JWT_SECRET));
    expect((await enroll({ ...user.headers, 'x-step-up-token': stale })).json().code).toBe('step_up_required');

    // Another user's session cannot use it.
    expect((await enroll({ ...other.headers, 'x-step-up-token': stepUpToken })).json().code).toBe('step_up_required');

    const ok = await enroll({ ...user.headers, 'x-step-up-token': stepUpToken });
    expect(ok.statusCode).toBe(200);
    const { biometricSecret } = ok.json();

    // Biometric step-up with the device-bound secret; a wrong secret fails.
    expect((await stepUp(user, { biometricSecret })).statusCode).toBe(200);
    const wrong = await stepUp(user, { biometricSecret: 'x'.repeat(43) });
    expect(wrong.statusCode).toBe(400);
    expect(wrong.json().code).toBe('biometric_invalid');
  });
});
