import { ApiError, NetworkError, toProblem } from '@finly/api-client';
import type { TFunction } from '@finly/i18n';
import { describe, expect, it, vi } from 'vitest';

import { errorMessage, errorReference } from './errors';

vi.mock('./i18n', () => ({ t: (key: string): string => key }));

const REQUEST_ID = 'req-1234abcd';
const TRANSLATED: readonly string[] = ['errors.bill_not_found', 'common:errors.unavailable', 'common:errors.internal_error'];

type TOptions = { defaultValue?: string };

const fakeT = ((key: string, options?: TOptions): string =>
  TRANSLATED.includes(key) ? `copy of ${key}` : (options?.defaultValue ?? key)) as unknown as TFunction;

const apiError = (status: number, body: unknown): ApiError => new ApiError(toProblem(status, body));

describe('errorMessage', () => {
  it('uses the translation of a known problem code', (): void => {
    expect(errorMessage(apiError(404, { code: 'bill_not_found' }), fakeT)).toBe('copy of errors.bill_not_found');
  });

  it('says a request was rejected, not "try again", for an unknown 4xx code', (): void => {
    expect(errorMessage(apiError(409, { code: 'brand_new_code' }), fakeT)).toBe('common:errors.request_rejected');
  });

  it('reports a gateway or proxy error page as the service being unavailable', (): void => {
    expect(errorMessage(apiError(502, '<html>Bad gateway</html>'), fakeT)).toBe('copy of common:errors.unavailable');
    expect(errorMessage(apiError(522, { code: 'something_else' }), fakeT)).toBe('copy of common:errors.unavailable');
  });

  it('tells offline apart from an unreachable server', (): void => {
    const error = new NetworkError(new TypeError('Failed to fetch'));
    vi.stubGlobal('navigator', { onLine: false });
    expect(errorMessage(error, fakeT)).toBe('common:errors.offline');
    vi.stubGlobal('navigator', { onLine: true });
    expect(errorMessage(error, fakeT)).toBe('common:errors.server_unreachable');
  });

  it('falls back to the generic message for a bug in the app', (): void => {
    expect(errorMessage(new TypeError('x is undefined'), fakeT)).toBe('common:errors.unknown');
  });
});

describe('errorReference', () => {
  it('offers the request id for server errors only', (): void => {
    expect(errorReference(apiError(500, { code: 'internal_error', traceId: REQUEST_ID }))).toBe(REQUEST_ID);
    expect(errorReference(apiError(404, { code: 'bill_not_found', traceId: REQUEST_ID }))).toBeUndefined();
    expect(errorReference(new NetworkError(new TypeError('Failed to fetch')))).toBeUndefined();
  });
});
