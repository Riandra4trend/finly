// A tiny in-browser stand-in for the Finly API (auth contract only), used when
// E2E_REAL_API is not set. DEMO data.
import type { Page, Route } from '@playwright/test';

import { createIdentityMock } from './identityMock';

export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000';
export const useRealApi = process.env.E2E_REAL_API === '1';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
};

export async function mockApi(page: Page) {
  const user = {
    id: 'demo-user-1',
    displayName: null as string | null,
    username: null as string | null,
    locale: 'id',
    timezone: 'Asia/Jakarta',
    onboardingCompleted: false,
    hasPin: undefined as boolean | undefined,
  };
  const json = (route: Route, status: number, body: unknown) =>
    route.fulfill({ status, headers: { ...CORS, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  const identity = createIdentityMock(user, json);

  await page.route(`${API_URL}/**`, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    if (path.startsWith('/socket.io')) return route.abort();
    if (await identity(route, request, path, method)) return;
    if (method === 'POST' && path === '/v1/auth/otp/request') {
      const now = Date.now();
      return json(route, 200, {
        requestId: 'demo-otp-1',
        expiresAt: new Date(now + 300_000).toISOString(),
        resendAvailableAt: new Date(now + 30_000).toISOString(),
        devCode: '246810',
      });
    }
    if (method === 'POST' && path === '/v1/auth/otp/verify') {
      const body = request.postDataJSON() as { code?: string; device?: { installationId?: string } };
      if (body.code !== '246810') {
        return route.fulfill({
          status: 422,
          headers: { ...CORS, 'Content-Type': 'application/problem+json' },
          body: JSON.stringify({ type: 'about:blank', title: 'Invalid code', status: 422, code: 'otp_invalid', attemptsRemaining: 4 }),
        });
      }
      if (!body.device?.installationId) return json(route, 422, { status: 422, code: 'validation_failed', title: 'Bad device' });
      return json(route, 200, { accessToken: 'demo-access', refreshToken: 'demo-refresh', user });
    }
    if (path === '/v1/me' && method === 'GET') return json(route, 200, user);
    if (path === '/v1/me' && method === 'PATCH') {
      Object.assign(user, request.postDataJSON() as object);
      return json(route, 200, user);
    }
    if (path === '/v1/auth/logout') return route.fulfill({ status: 204, headers: CORS });
    if (method === 'POST' && path === '/v1/auth/step-up') {
      const { pin } = request.postDataJSON() as { pin?: string };
      if (pin !== '135790') {
        return route.fulfill({
          status: 403,
          headers: { ...CORS, 'Content-Type': 'application/problem+json' },
          body: JSON.stringify({ type: 'about:blank', title: 'Wrong PIN', status: 403, code: 'forbidden' }),
        });
      }
      return json(route, 200, { stepUpToken: 'demo-step-up', expiresAt: new Date(Date.now() + 300_000).toISOString() });
    }
    return route.fulfill({
      status: 404,
      headers: { ...CORS, 'Content-Type': 'application/problem+json' },
      body: JSON.stringify({ type: 'about:blank', title: 'Not found', status: 404, code: 'not_found' }),
    });
  });
}
