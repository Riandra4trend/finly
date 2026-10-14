import { describe, expect, it } from 'vitest';
import { pgErrorCode, scrubText, serializeError } from './log.ts';

const PHONE = '+6281234567890';
const EMAIL = 'andi@example.com';
const QUERY = 'insert into "users" ("phone", "email") values ($1, $2)';

const drizzleError = (): Error => {
  const cause = Object.assign(new Error('duplicate key value violates unique constraint "users_phone_key"'), {
    code: '23505',
    detail: `Key (phone)=(${PHONE}) already exists.`,
  });
  return Object.assign(new Error(`Failed query: ${QUERY}\nparams: ${PHONE},${EMAIL}`), { query: QUERY, params: [PHONE, EMAIL], cause });
};

describe('scrubText', () => {
  it.each([
    ['postgres://finly:s3cret@db.internal:5432/finly', 'postgres://[redacted]@db.internal:5432/finly'],
    ['GET /v1/files/1/content?exp=1760000000&sig=abcdef0123', 'GET /v1/files/1/content?exp=[number]&sig=[redacted]'],
    ['/webhooks/inbound-email?token=dev-only-inbound-webhook-secret', '/webhooks/inbound-email?token=[redacted]'],
    ['Bearer eyJhbGciOi.eyJzdWIi.c2lnbmF0dXJl', 'Bearer [token]'],
    ['token eyJhbGciOi.eyJzdWIi.c2lnbmF0dXJl expired', 'token [token] expired'],
    [`contact ${EMAIL} now`, 'contact [email] now'],
    [`call 0812-3456-7890 or ${PHONE}`, 'call [phone] or [phone]'],
    ['dial +14155550100', 'dial [phone]'],
    ['paid Rp 150.000 today', 'paid Rp [amount] today'],
    ['account 1234567890123 rejected', 'account [number] rejected'],
    ['ExponentPushToken[abc123] is not registered', '[token] is not registered'],
  ])('masks %s', (input, expected) => {
    expect(scrubText(input)).toBe(expected);
  });

  it('keeps ids, Postgres codes, dates and short numbers readable', () => {
    const text = 'scan 01a0eaeb-38c0-74f4-a002-3b056e5e8e2e failed with 23505 at 2026-10-12T19:20:33Z on port 4000';
    expect(scrubText(text)).toBe(text);
  });
});

describe('serializeError', () => {
  it('keeps the name, codes and stack frames but never the query parameters', () => {
    const serialized = serializeError(drizzleError());
    expect(serialized).toMatchObject({ name: 'Error', pgCode: '23505', message: `Failed query: ${QUERY}` });
    expect(serialized.stack?.[0]).toMatch(/^at /);
    expect(serialized.cause).toMatchObject({ name: 'Error', code: '23505' });
    const text = JSON.stringify(serialized);
    expect(text).not.toContain('6281234567890');
    expect(text).not.toContain(EMAIL);
    expect(text).not.toContain('params');
    expect(text).not.toContain('Key (phone)');
  });

  it('keeps the code of an application or system error', () => {
    const appError = Object.assign(new Error('409 version_conflict'), { name: 'AppError', code: 'version_conflict' });
    expect(serializeError(appError)).toMatchObject({ name: 'AppError', code: 'version_conflict' });
    expect(serializeError(Object.assign(new Error('connect refused'), { code: 'ECONNREFUSED' }))).toMatchObject({ code: 'ECONNREFUSED' });
  });

  it('serializes values that are not errors and is stable when applied twice', () => {
    expect(serializeError(`boom for ${EMAIL}`)).toEqual({ name: 'NonError', message: 'boom for [email]' });
    const once = serializeError(drizzleError());
    expect(serializeError(once)).toEqual(once);
  });

  it('finds the Postgres code through wrapped causes', () => {
    expect(pgErrorCode(drizzleError())).toBe('23505');
    expect(pgErrorCode(new Error('plain'))).toBeUndefined();
  });
});
