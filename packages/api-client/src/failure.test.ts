import { describe, expect, it, vi } from 'vitest';

import { createApiClient } from './client.ts';
import { ApiError, NetworkError, toProblem, type Problem } from './errors.ts';
import { FAILURE_KIND, failureKind, isAbortError, isUnavailableStatus, requestIdOf, withRequestId } from './failure.ts';

const API_BASE = 'http://api.test';
const REQUEST_ID = '4f1c2a9e-7b1d-4c3e-9a55-0d2e6f7a8b90';
const RAY_ID = '8f1a2b3c4d5e6f70-SIN';

const apiError = (status: number, body: unknown = {}): ApiError => new ApiError(toProblem(status, body));

const stubConnection = (onLine: boolean): void => {
  vi.stubGlobal('navigator', { onLine });
};

describe('failureKind', () => {
  it('treats gateway and proxy statuses as the service being unavailable', (): void => {
    for (const status of [502, 503, 504, 521, 522, 530]) {
      expect(isUnavailableStatus(status)).toBe(true);
      expect(failureKind(apiError(status, '<html>Bad gateway</html>'))).toBe(FAILURE_KIND.UNAVAILABLE);
    }
  });

  it('separates server errors from rejected requests', (): void => {
    expect(failureKind(apiError(500, { code: 'internal_error' }))).toBe(FAILURE_KIND.SERVER);
    expect(failureKind(apiError(404, { code: 'something_new' }))).toBe(FAILURE_KIND.REJECTED);
    expect(failureKind(apiError(422, { code: 'validation_failed' }))).toBe(FAILURE_KIND.REJECTED);
  });

  it('tells offline apart from an unreachable server when the device reports its connection', (): void => {
    const error = new NetworkError(new TypeError('Failed to fetch'));
    stubConnection(false);
    expect(failureKind(error)).toBe(FAILURE_KIND.OFFLINE);
    stubConnection(true);
    expect(failureKind(error)).toBe(FAILURE_KIND.UNREACHABLE);
  });

  it('falls back to a generic network failure when the device cannot tell', (): void => {
    vi.stubGlobal('navigator', {});
    expect(failureKind(new NetworkError(new TypeError('Network request failed')))).toBe(FAILURE_KIND.NETWORK);
  });

  it('marks anything else as unknown', (): void => {
    expect(failureKind(new Error('boom'))).toBe(FAILURE_KIND.UNKNOWN);
    expect(failureKind('boom')).toBe(FAILURE_KIND.UNKNOWN);
  });
});

describe('isAbortError', () => {
  it('recognises an aborted request, also when wrapped in a NetworkError', (): void => {
    const abort = Object.assign(new Error('aborted'), { name: 'AbortError' });
    expect(isAbortError(abort)).toBe(true);
    expect(isAbortError(new NetworkError(abort))).toBe(true);
    expect(isAbortError(new NetworkError(new TypeError('Failed to fetch')))).toBe(false);
  });
});

describe('request ids', () => {
  const problem = (extra: Partial<Problem> = {}): Problem => ({ ...toProblem(500, { code: 'internal_error' }), ...extra });

  it('keeps the id from the body first', (): void => {
    const headers = new Headers({ 'x-request-id': 'header-id' });
    expect(withRequestId(problem({ requestId: REQUEST_ID }), headers).requestId).toBe(REQUEST_ID);
    expect(withRequestId(problem({ traceId: REQUEST_ID }), headers).requestId).toBe(REQUEST_ID);
  });

  it('falls back to the x-request-id header, then the Cloudflare ray id', (): void => {
    expect(withRequestId(problem(), new Headers({ 'x-request-id': REQUEST_ID, 'cf-ray': RAY_ID })).requestId).toBe(REQUEST_ID);
    expect(withRequestId(problem(), new Headers({ 'cf-ray': RAY_ID })).requestId).toBe(RAY_ID);
    expect(withRequestId(problem(), new Headers()).requestId).toBeUndefined();
  });

  it('reads the id of an ApiError and ignores other errors', (): void => {
    expect(requestIdOf(new ApiError(problem({ requestId: REQUEST_ID })))).toBe(REQUEST_ID);
    expect(requestIdOf(new NetworkError(new TypeError('Failed to fetch')))).toBeUndefined();
  });

  it('attaches the response header id to errors thrown by the client', async (): Promise<void> => {
    const fetch = vi.fn(
      async (): Promise<Response> =>
        new Response(JSON.stringify({ code: 'internal_error', status: 500 }), {
          status: 500,
          headers: { 'Content-Type': 'application/problem+json', 'x-request-id': REQUEST_ID },
        }),
    );
    const tokens = { get: (): null => null, set: (): void => undefined, clear: (): void => undefined };
    const api = createApiClient({ baseUrl: API_BASE, tokens, fetch });

    const error = await api.get('/v1/me', { auth: false }).catch((caught: unknown): unknown => caught);

    expect(requestIdOf(error)).toBe(REQUEST_ID);
  });
});
