// In-browser stand-in for the identity endpoints (F9) used by mockApi.ts when
// E2E_REAL_API is not set: onboarding state, username check, PIN, settings,
// devices and the registry/accounts calls the first-run flow makes. DEMO data.
import type { Request, Route } from '@playwright/test';

/** The PIN the mocked API accepts for unlock and step-up (see mockApi.ts). */
export const MOCK_PIN = '135790';

type Json = (route: Route, status: number, body: unknown) => Promise<void>;

interface MockUser {
  onboardingCompleted: boolean;
  hasPin?: boolean;
  [key: string]: unknown;
}

const WEAK = /^(\d)\1{5}$|^(012345|123456|234567|345678|456789|987654|876543|765432|654321|543210)$/;

export function createIdentityMock(user: MockUser, json: Json) {
  const onboarding = {
    step: 'language',
    goals: [] as string[],
    completedSteps: [] as string[],
    ageConfirmed: false,
    completedAt: null as string | null,
  };
  const settings = { privacyMode: false, autoLockSeconds: 60 };
  let pin: string | null = null;
  let failed = 0;
  const problem = (route: Route, status: number, code: string, extra: Record<string, unknown> = {}) =>
    route.fulfill({
      status,
      headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/problem+json' },
      body: JSON.stringify({ type: `/problems/${code}`, title: code, status, code, ...extra }),
    });

  /** Returns true when the request was answered. */
  return async function handle(route: Route, request: Request, path: string, method: string): Promise<boolean> {
    const body = () => (request.postDataJSON() ?? {}) as Record<string, unknown>;

    if (path === '/v1/me/onboarding' && method === 'GET') return json(route, 200, onboarding).then(() => true);
    if (path === '/v1/me/onboarding' && method === 'PUT') {
      const input = body();
      if (input['ageConfirmed'] === true) onboarding.ageConfirmed = true;
      if (Array.isArray(input['goals'])) onboarding.goals = input['goals'] as string[];
      const complete = input['completeStep'];
      if (typeof complete === 'string' && !onboarding.completedSteps.includes(complete)) onboarding.completedSteps.push(complete);
      if (typeof input['step'] === 'string') onboarding.step = input['step'];
      if (onboarding.step === 'done' || complete === 'done') {
        onboarding.completedAt = new Date().toISOString();
        user.onboardingCompleted = true;
      }
      await json(route, 200, onboarding);
      return true;
    }
    const username = /^\/v1\/usernames\/([^/]+)\/availability$/.exec(path);
    if (username && method === 'GET') {
      const name = decodeURIComponent(username[1] ?? '').toLowerCase();
      const result =
        name === 'admin' ? { username: name, available: false, reason: 'reserved' } : name === 'dipakai' ? { username: name, available: false, reason: 'taken' } : { username: name, available: true };
      await json(route, 200, result);
      return true;
    }
    if (path === '/v1/me/pin' && method === 'GET') {
      await json(route, 200, { hasPin: pin !== null, failedAttempts: failed, lockedUntil: null, maxAttempts: 10 });
      return true;
    }
    if (path === '/v1/me/pin' && method === 'PUT') {
      const next = String(body()['pin'] ?? '');
      if (WEAK.test(next)) {
        await problem(route, 400, 'validation_failed');
        return true;
      }
      pin = next;
      failed = 0;
      user.hasPin = true;
      await json(route, 200, { ok: true, stepUpToken: 'demo-step-up', expiresAt: new Date(Date.now() + 300_000).toISOString() });
      return true;
    }
    if (path === '/v1/me/pin/verify' && method === 'POST') {
      if (String(body()['pin'] ?? '') === (pin ?? MOCK_PIN)) {
        failed = 0;
        await json(route, 200, { ok: true });
      } else {
        failed += 1;
        await problem(route, 400, 'pin_invalid', { attemptsRemaining: 10 - failed });
      }
      return true;
    }
    if (path === '/v1/me/settings' && method === 'GET') return json(route, 200, settings).then(() => true);
    if (path === '/v1/me/settings' && method === 'PATCH') {
      Object.assign(settings, body());
      await json(route, 200, settings);
      return true;
    }
    if (path === '/v1/me/security-lock') return json(route, 200, { locked: false, lockedUntil: null, reason: null }).then(() => true);
    if (path === '/v1/auth/providers') return json(route, 200, { google: false, apple: false }).then(() => true);
    if (path === '/v1/devices' && method === 'GET') {
      const now = new Date().toISOString();
      await json(route, 200, {
        items: [{ id: '01900000-0000-7000-8000-000000000001', name: 'Chrome (web)', platform: 'web', current: true, approved: true, signedIn: true, biometricsEnabled: false, lastActiveAt: now, createdAt: now }],
      });
      return true;
    }
    if (path === '/v1/me/identities') return json(route, 200, { items: [{ id: 'phone', provider: 'phone', label: '+6281234567890', isPrivateRelay: false, createdAt: null, removable: false }] }).then(() => true);
    if (path === '/v1/registry/banks') {
      await json(route, 200, {
        items: [
          { id: '01900000-0000-7000-8000-0000000000b1', code: 'bca', kind: 'bank', name: 'Bank DEMO Satu', shortName: 'DEMO1', aliases: [] },
          { id: '01900000-0000-7000-8000-0000000000e1', code: 'gopay', kind: 'ewallet', name: 'Dompet DEMO', shortName: 'DOMPET', aliases: [] },
        ],
      });
      return true;
    }
    if (path === '/v1/accounts' && method === 'GET') return json(route, 200, { items: [] }).then(() => true);
    if (path === '/v1/accounts' && method === 'POST') {
      const input = body();
      await json(route, 201, { id: '01900000-0000-7000-8000-00000000a001', name: input['name'], subtype: input['subtype'], balanceMinor: input['openingBalanceMinor'] ?? 0 });
      return true;
    }
    return false;
  };
}
