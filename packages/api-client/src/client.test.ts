import { describe, expect, it, vi } from 'vitest';

import { createApiClient, type Tokens } from './client.ts';
import { ApiError, NetworkError } from './errors.ts';

function memoryTokens(initial: Tokens | null) {
  let tokens = initial;
  return {
    get: () => tokens,
    set: vi.fn((t: Tokens) => {
      tokens = t;
    }),
    clear: vi.fn(() => {
      tokens = null;
    }),
  };
}

const json = (status: number, body: unknown, type = 'application/json') =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': type } });

describe('createApiClient', () => {
  it('refreshes once on 401 and retries with the same Idempotency-Key', async () => {
    const tokens = memoryTokens({ accessToken: 'old', refreshToken: 'r1' });
    const seen: { path: string; auth: string | null; key: string | null }[] = [];
    const fetch = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      const path = new URL(String(url)).pathname;
      seen.push({ path, auth: headers.get('Authorization'), key: headers.get('Idempotency-Key') });
      if (path === '/v1/auth/refresh') return json(200, { accessToken: 'new', refreshToken: 'r2' });
      if (headers.get('Authorization') === 'Bearer old') return json(401, { code: 'unauthenticated', status: 401 });
      return json(201, { ok: true });
    });
    const api = createApiClient({ baseUrl: 'http://api.test/', tokens, fetch });

    const [a, b] = await Promise.all([
      api.post<{ ok: boolean }>('/v1/things', { x: 1 }, { idempotencyKey: 'key-1' }),
      api.get<{ ok: boolean }>('/v1/things'),
    ]);

    expect(a).toEqual({ ok: true });
    expect(b).toEqual({ ok: true });
    expect(seen.filter((s) => s.path === '/v1/auth/refresh')).toHaveLength(1);
    expect(seen.filter((s) => s.key === 'key-1').map((s) => s.auth)).toEqual(['Bearer old', 'Bearer new']);
    expect(tokens.get()).toEqual({ accessToken: 'new', refreshToken: 'r2' });
  });

  it('waits for ready() before an authenticated request reads the tokens (app start, deep links)', async () => {
    const tokens = memoryTokens(null);
    let restore!: () => void;
    const ready = new Promise<void>((resolve) => {
      restore = () => {
        tokens.set({ accessToken: 'saved', refreshToken: 'r1' });
        resolve();
      };
    });
    const seen: (string | null)[] = [];
    const fetch = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      seen.push(`${new URL(String(url)).pathname} ${new Headers(init?.headers).get('Authorization')}`);
      return json(200, { ok: true });
    });
    const api = createApiClient({ baseUrl: 'http://api.test', tokens, fetch, ready: () => ready });

    const pending = api.get('/v1/accounts');
    await api.get('/v1/guest/token', { auth: false });
    expect(seen).toEqual(['/v1/guest/token null']);
    restore();
    await pending;
    expect(seen).toEqual(['/v1/guest/token null', '/v1/accounts Bearer saved']);
  });

  it('signs out when the refresh token is rejected', async () => {
    const tokens = memoryTokens({ accessToken: 'old', refreshToken: 'bad' });
    const onSignedOut = vi.fn();
    const fetch = vi.fn(async (url: RequestInfo | URL) =>
      String(url).endsWith('/v1/auth/refresh')
        ? json(401, { code: 'full_sign_in_required', status: 401 }, 'application/problem+json')
        : json(401, { code: 'unauthenticated', status: 401 }, 'application/problem+json'),
    );
    const api = createApiClient({ baseUrl: 'http://api.test', tokens, fetch, onSignedOut });

    await expect(api.get('/v1/me')).rejects.toMatchObject({ status: 401, code: 'unauthenticated' });
    expect(tokens.clear).toHaveBeenCalled();
    expect(onSignedOut).toHaveBeenCalledWith('full_sign_in_required');
  });

  it('turns problem+json into ApiError and failures into NetworkError', async () => {
    const tokens = memoryTokens(null);
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        json(422, { type: 'x', title: 'Invalid', status: 422, code: 'otp_invalid', attemptsRemaining: 3 }, 'application/problem+json'),
      )
      .mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const api = createApiClient({ baseUrl: 'http://api.test', tokens, fetch });

    const error = await api.post('/v1/auth/otp/verify', {}, { auth: false }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).problem.attemptsRemaining).toBe(3);
    await expect(api.get('/v1/me')).rejects.toBeInstanceOf(NetworkError);
  });

  it('sends step-up, If-Match and repeated query parameters', async () => {
    const fetch = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => new Response(null, { status: 204 }));
    const api = createApiClient({ baseUrl: 'http://api.test', tokens: memoryTokens({ accessToken: 'a', refreshToken: 'r' }), fetch });

    await api.put('/v1/bills/1/draft', { title: 'x' }, { stepUpToken: 'su', ifMatch: 3, query: { accountId: ['a', 'b'], empty: undefined } });

    const [url, init] = fetch.mock.calls[0]!;
    const headers = new Headers(init?.headers);
    expect(String(url)).toBe('http://api.test/v1/bills/1/draft?accountId=a&accountId=b');
    expect(headers.get('X-Step-Up-Token')).toBe('su');
    expect(headers.get('If-Match')).toBe('"3"');
    expect(headers.get('Authorization')).toBe('Bearer a');
  });
});
