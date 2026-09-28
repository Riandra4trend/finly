import { otpChallenges, sessions } from '@finly/db';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp } from '../../test/helpers.ts';

let t: TestApp;
let phoneSeq = 0;

beforeAll(async () => {
  t = await createTestApp();
});
afterAll(async () => {
  await t.close();
});

const device = { installationId: 'install-vitest-0001', platform: 'android', name: 'Pixel DEMO' };

function newPhone(): string {
  phoneSeq += 1;
  return `0812${String(90000000 + phoneSeq)}`;
}

async function request(destination: string, ip = '10.0.0.1') {
  return t.app.inject({ method: 'POST', url: '/v1/auth/otp/request', payload: { channel: 'phone', destination }, remoteAddress: ip });
}

async function verify(requestId: string, code: string) {
  return t.app.inject({ method: 'POST', url: '/v1/auth/otp/verify', payload: { requestId, code, device } });
}

/** Moves every challenge of a destination back in time. */
async function age(destinationE164: string, seconds: number) {
  const rows = await t.database.db.select().from(otpChallenges).where(eq(otpChallenges.destination, destinationE164));
  for (const r of rows) {
    await t.database.db
      .update(otpChallenges)
      .set({ createdAt: new Date(r.createdAt.getTime() - seconds * 1000) })
      .where(eq(otpChallenges.id, r.id));
  }
}

const e164 = (local: string) => `+62${local.slice(1)}`;

describe('OTP sign-in', () => {
  it('issues a dev code, signs in, creates the user and a session', async () => {
    const phone = newPhone();
    const res = await request(phone);
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.devCode).toBe('123456');
    expect(new Date(body.expiresAt).getTime() - Date.now()).toBeGreaterThan(4 * 60_000);
    expect(new Date(body.resendAvailableAt).getTime() - Date.now()).toBeGreaterThan(25_000);

    const ok = await verify(body.requestId, body.devCode);
    expect(ok.statusCode).toBe(200);
    const auth = ok.json();
    expect(auth.user).toMatchObject({ displayName: null, username: null, locale: 'id', timezone: 'Asia/Jakarta', onboardingCompleted: false });

    const me = await t.app.inject({ method: 'GET', url: '/v1/me', headers: { authorization: `Bearer ${auth.accessToken}` } });
    expect(me.statusCode).toBe(200);
    expect(me.json().phone).toBe(e164(phone));

    // The code cannot be used twice.
    expect((await verify(body.requestId, body.devCode)).json().code).toBe('otp_invalid');
  });

  it('locks a challenge after 5 wrong codes', async () => {
    const res = (await request(newPhone())).json();
    for (let i = 1; i <= 4; i++) {
      const bad = await verify(res.requestId, '000000');
      expect(bad.statusCode).toBe(400);
      expect(bad.json().code).toBe('otp_invalid');
    }
    const fifth = await verify(res.requestId, '000000');
    expect(fifth.statusCode).toBe(429);
    expect(fifth.json().code).toBe('otp_attempts_exceeded');
    const correct = await verify(res.requestId, res.devCode);
    expect(correct.statusCode).toBe(429);
  });

  it('rejects an expired code', async () => {
    const res = (await request(newPhone())).json();
    await t.database.db.update(otpChallenges).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(otpChallenges.id, res.requestId));
    const out = await verify(res.requestId, res.devCode);
    expect(out.statusCode).toBe(400);
    expect(out.json().code).toBe('otp_expired');
  });

  it('applies the resend backoff: 30 s, 60 s, then 5 min', async () => {
    const phone = newPhone();
    expect((await request(phone)).statusCode).toBe(200);
    const tooSoon = await request(phone);
    expect(tooSoon.statusCode).toBe(429);
    expect(tooSoon.json().code).toBe('otp_resend_too_soon');
    expect(Number(tooSoon.headers['retry-after'])).toBeGreaterThan(25);

    await age(e164(phone), 31);
    expect((await request(phone)).statusCode).toBe(200);
    await age(e164(phone), 31);
    expect((await request(phone)).statusCode).toBe(429);
    await age(e164(phone), 30);
    expect((await request(phone)).statusCode).toBe(200);
    await age(e164(phone), 61);
    expect((await request(phone)).statusCode).toBe(429);
    await age(e164(phone), 240);
    expect((await request(phone)).statusCode).toBe(200);
  });

  it('limits requests per destination per day and per IP per hour', async () => {
    const phone = newPhone();
    for (let i = 0; i < 10; i++) {
      await age(e164(phone), 3_601); // outside the backoff window, inside the day
      expect((await request(phone, '10.0.0.2')).statusCode).toBe(200);
    }
    await age(e164(phone), 3_601);
    const limited = await request(phone, '10.0.0.2');
    expect(limited.statusCode).toBe(429);
    expect(limited.json().code).toBe('otp_daily_limit');

    const ip = '10.9.9.9';
    for (let i = 0; i < 30; i++) expect((await request(newPhone(), ip)).statusCode).toBe(200);
    const ipLimited = await request(newPhone(), ip);
    expect(ipLimited.statusCode).toBe(429);
    expect(ipLimited.json().code).toBe('otp_ip_limit');
  });

  it('rejects invalid destinations with problem details', async () => {
    const res = await t.app.inject({ method: 'POST', url: '/v1/auth/otp/request', payload: { channel: 'phone', destination: 'abc' } });
    expect(res.statusCode).toBe(400);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.json()).toMatchObject({ status: 400, code: 'validation_failed' });
  });
});

describe('sessions', () => {
  it('rotates refresh tokens, rejects reuse after the grace window, and logs out', async () => {
    const phone = newPhone();
    const req = (await request(phone)).json();
    const auth = (await verify(req.requestId, req.devCode)).json();

    const r1 = await t.app.inject({ method: 'POST', url: '/v1/auth/refresh', payload: { refreshToken: auth.refreshToken } });
    expect(r1.statusCode).toBe(200);
    const next = r1.json();
    expect(next.refreshToken).not.toBe(auth.refreshToken);

    // Concurrent reuse inside the grace window: 409, session stays valid.
    const race = await t.app.inject({ method: 'POST', url: '/v1/auth/refresh', payload: { refreshToken: auth.refreshToken } });
    expect(race.statusCode).toBe(409);

    // Reuse after the grace window revokes the session.
    const all = await t.database.db.select().from(sessions);
    for (const s of all) await t.database.db.update(sessions).set({ lastUsedAt: new Date(Date.now() - 120_000) }).where(eq(sessions.id, s.id));
    const reuse = await t.app.inject({ method: 'POST', url: '/v1/auth/refresh', payload: { refreshToken: auth.refreshToken } });
    expect(reuse.statusCode).toBe(401);
    expect(reuse.json().code).toBe('refresh_token_reused');
    const me = await t.app.inject({ method: 'GET', url: '/v1/me', headers: { authorization: `Bearer ${next.accessToken}` } });
    expect(me.statusCode).toBe(401);

    // Logout revokes the current session.
    const req2 = (await request(newPhone())).json();
    const auth2 = (await verify(req2.requestId, req2.devCode)).json();
    const headers = { authorization: `Bearer ${auth2.accessToken}` };
    expect((await t.app.inject({ method: 'POST', url: '/v1/auth/logout', headers })).statusCode).toBe(200);
    expect((await t.app.inject({ method: 'GET', url: '/v1/me', headers })).statusCode).toBe(401);
  });
});
