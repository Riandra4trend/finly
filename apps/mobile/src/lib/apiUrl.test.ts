import { describe, expect, it } from 'vitest';

import { API_URL_ISSUE, checkApiUrl, DEV_API_URL, isSecureApiUrl } from './apiUrl';

const PRODUCTION_API = 'https://finly-api.weaveward.com';

describe('checkApiUrl', () => {
  it('uses the local API in development when nothing is set', (): void => {
    expect(checkApiUrl(undefined, false)).toEqual({ url: DEV_API_URL, issue: null });
    expect(checkApiUrl('  ', false)).toEqual({ url: DEV_API_URL, issue: null });
  });

  it('refuses a release build without an API URL instead of calling localhost', (): void => {
    expect(checkApiUrl(undefined, true)).toEqual({ url: '', issue: API_URL_ISSUE.MISSING });
  });

  it('refuses plain http to a remote host in a release build', (): void => {
    expect(checkApiUrl('http://finly-api.weaveward.com', true)).toEqual({ url: '', issue: API_URL_ISSUE.INSECURE });
    expect(checkApiUrl('http://192.168.1.20:4000', false)).toEqual({ url: 'http://192.168.1.20:4000', issue: null });
  });

  it('allows loopback http for a local release test', (): void => {
    expect(checkApiUrl('http://localhost:4000', true).issue).toBeNull();
    expect(checkApiUrl('http://127.0.0.1:4000', true).issue).toBeNull();
  });

  it('rejects values that are not http(s) URLs', (): void => {
    expect(checkApiUrl('finly-api.weaveward.com', true).issue).toBe(API_URL_ISSUE.INVALID);
    expect(checkApiUrl('ftp://finly-api.weaveward.com', false).issue).toBe(API_URL_ISSUE.INVALID);
  });

  it('accepts https and drops trailing slashes', (): void => {
    expect(checkApiUrl(`${PRODUCTION_API}//`, true)).toEqual({ url: PRODUCTION_API, issue: null });
    expect(isSecureApiUrl(PRODUCTION_API)).toBe(true);
    expect(isSecureApiUrl(DEV_API_URL)).toBe(false);
  });
});
