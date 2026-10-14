import { ApiError, NetworkError, toProblem } from '@finly/api-client';
import { describe, expect, it } from 'vitest';

import { errorFields, LOG_LEVEL, parseLogLevel, REDACTED, scrubFields, scrubText, shouldLog } from './logRecord';

const REQUEST_ID = '4f1c2a9e-7b1d-4c3e-9a55-0d2e6f7a8b90';

describe('log levels', () => {
  it('reads LOG_LEVEL case-insensitively and falls back on anything else', (): void => {
    expect(parseLogLevel(' WARN ', LOG_LEVEL.INFO)).toBe(LOG_LEVEL.WARN);
    expect(parseLogLevel('verbose', LOG_LEVEL.INFO)).toBe(LOG_LEVEL.INFO);
    expect(parseLogLevel(undefined, LOG_LEVEL.DEBUG)).toBe(LOG_LEVEL.DEBUG);
  });

  it('drops lines below the threshold', (): void => {
    expect(shouldLog(LOG_LEVEL.DEBUG, LOG_LEVEL.INFO)).toBe(false);
    expect(shouldLog(LOG_LEVEL.INFO, LOG_LEVEL.INFO)).toBe(true);
    expect(shouldLog(LOG_LEVEL.ERROR, LOG_LEVEL.WARN)).toBe(true);
  });
});

describe('scrubText', () => {
  it('masks personal data', (): void => {
    expect(scrubText('sent to budi.santoso@example.co.id')).toBe('sent to [email]');
    expect(scrubText('call +62 812-3456-7890 or 081234567890')).toBe('call [number] or [number]');
    expect(scrubText('paid Rp 1.250.000 today')).toBe('paid [amount] today');
    expect(scrubText('account 1234567890 moved')).toBe('account [number] moved');
  });

  it('masks credentials in headers, tokens and URLs', (): void => {
    expect(scrubText('Authorization: Bearer abc.def-ghi')).toBe(`Authorization: Bearer ${REDACTED}`);
    expect(scrubText('jwt eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl')).toBe(`jwt ${REDACTED}`);
    expect(scrubText('postgres://finly:s3cret@db.internal:5432/app')).toBe(`postgres://${REDACTED}@db.internal:5432/app`);
    expect(scrubText('https://api.test/v1/files/x?exp=99&sig=abcdef')).toBe(`https://api.test/v1/files/x?exp=99&sig=${REDACTED}`);
  });

  it('leaves ordinary text alone', (): void => {
    expect(scrubText('registry entry failed to render')).toBe('registry entry failed to render');
  });
});

describe('scrubFields', () => {
  it('redacts secret field names whatever their value', (): void => {
    expect(scrubFields({ accessToken: 'abc', password: 'pw', pin: '123456', apiKey: 'k' })).toEqual({
      accessToken: REDACTED,
      password: REDACTED,
      pin: REDACTED,
      apiKey: REDACTED,
    });
  });

  it('keeps ids and code locations verbatim and scrubs free text', (): void => {
    const fields = scrubFields({ requestId: REQUEST_ID, frame: 'at Widget (app.js:1:1234567)', note: 'for 081234567890', status: 500 });
    expect(fields).toEqual({ requestId: REQUEST_ID, frame: 'at Widget (app.js:1:1234567)', note: 'for [number]', status: 500 });
  });
});

describe('errorFields', () => {
  it('describes an API error by code, status and request id, never by its message', (): void => {
    const error = new ApiError({ ...toProblem(500, { code: 'internal_error', detail: 'select * from users' }), requestId: REQUEST_ID });
    expect(errorFields(error)).toEqual({ errorName: 'ApiError', errorCode: 'internal_error', status: 500, failure: 'server', requestId: REQUEST_ID });
  });

  it('names the cause of a network failure', (): void => {
    expect(errorFields(new NetworkError(new TypeError('Failed to fetch')))).toMatchObject({ errorName: 'NetworkError', cause: 'TypeError' });
  });

  it('keeps the first stack frame of a crash but not its message', (): void => {
    const error = new TypeError('budi@example.com is not a function');
    error.stack = 'TypeError: budi@example.com is not a function\n    at HomeWidget (app.js:10:20)\n    at render (app.js:30:40)';
    expect(errorFields(error)).toEqual({ errorName: 'TypeError', frame: 'at HomeWidget (app.js:10:20)' });
  });
});
