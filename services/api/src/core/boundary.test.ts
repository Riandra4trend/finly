import { idempotencyKeys } from '@finly/db';
import { PROBLEM_CODE } from '@finly/validation';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createTestApp, type TestApp, type TestUser } from '../test/helpers.ts';
import { captureLogs } from '../test/log-capture.ts';
import { sha256Hex } from './crypto.ts';
import { LOG_LEVEL, NODE_ENV } from './env.ts';
import { createLogger, LOG_EVENT } from './logger.ts';
import { APP_VERSION } from './version.ts';

const ROUTE = { BOOM: '/test/boom', ECHO: '/test/echo', PREFERENCES: '/v1/notification-preferences' } as const;
const SECRET_PHONE = '+6281234567890';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const EchoBody = z.object({
  name: z.string().min(2),
  amount: z.number().int().refine((value) => value % 100 === 0, 'not_whole_rupiah'),
});

const logs = captureLogs();
let t: TestApp;
let andi: TestUser;

beforeAll(async () => {
  t = await createTestApp({
    logger: createLogger({ NODE_ENV: NODE_ENV.TEST, LOG_LEVEL: LOG_LEVEL.INFO }, logs.stream),
    routes: (app) => {
      app.get(ROUTE.BOOM, async () => {
        throw Object.assign(new Error(`Failed query: select 1\nparams: ${SECRET_PHONE}`), { cause: Object.assign(new Error('terminating connection'), { code: '57P01' }) });
      });
      app.post(ROUTE.ECHO, { schema: { body: EchoBody } }, async (request) => request.body);
    },
  });
  andi = await t.createUser({ displayName: 'Andi' });
});
afterAll(async () => {
  await t.close();
});

describe('problem envelope', () => {
  it('answers an unexpected error with internal_error and the request id, and logs the cause without parameters', async () => {
    const res = await t.app.inject({ method: 'GET', url: ROUTE.BOOM });
    expect(res.statusCode).toBe(500);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.json()).toEqual({ type: '/problems/internal_error', title: 'Internal Server Error', status: 500, code: PROBLEM_CODE.INTERNAL_ERROR, traceId: res.headers['x-request-id'] });
    const logged = logs.lines().find((line) => line['msg'] === 'unhandled_error');
    expect(logged).toMatchObject({ reqId: res.headers['x-request-id'], err: { message: 'Failed query: select 1', pgCode: '57P01' } });
    expect(logs.text()).not.toContain('6281234567890');
  });

  it('uses the Cloudflare ray id or a valid client request id, else generates one', async () => {
    const fromRay = await t.app.inject({ method: 'GET', url: '/v1/nope', headers: { 'cf-ray': '8f1d2c3b4a5e6f70-SIN', 'x-request-id': 'client-request-0001' } });
    expect(fromRay.headers['x-request-id']).toBe('8f1d2c3b4a5e6f70-SIN');
    expect(fromRay.json()).toMatchObject({ code: PROBLEM_CODE.ROUTE_NOT_FOUND, traceId: '8f1d2c3b4a5e6f70-SIN' });
    const fromClient = await t.app.inject({ method: 'GET', url: '/v1/nope', headers: { 'x-request-id': 'client-request-0001' } });
    expect(fromClient.headers['x-request-id']).toBe('client-request-0001');
    const generated = await t.app.inject({ method: 'GET', url: '/v1/nope', headers: { 'x-request-id': 'bad id!' } });
    expect(generated.headers['x-request-id']).toMatch(UUID);
    expect(generated.headers['x-robots-tag']).toBe('noindex, nofollow');
  });

  it('maps the framework errors to stable codes', async () => {
    const malformed = await t.app.inject({ method: 'POST', url: ROUTE.ECHO, headers: { 'content-type': 'application/json' }, payload: '{"name":' });
    expect([malformed.statusCode, malformed.json().code]).toEqual([400, PROBLEM_CODE.BAD_REQUEST]);
    const xml = await t.app.inject({ method: 'POST', url: ROUTE.ECHO, headers: { 'content-type': 'application/xml' }, payload: '<a/>' });
    expect([xml.statusCode, xml.json().code]).toEqual([415, PROBLEM_CODE.UNSUPPORTED_MEDIA_TYPE]);
    const large = await t.app.inject({ method: 'POST', url: ROUTE.ECHO, payload: { name: 'x'.repeat(3 * 1024 * 1024), amount: 100 } });
    expect([large.statusCode, large.json().code]).toEqual([413, PROBLEM_CODE.PAYLOAD_TOO_LARGE]);
    const unauthenticated = await t.app.inject({ method: 'GET', url: '/v1/me' });
    expect([unauthenticated.statusCode, unauthenticated.json().code]).toEqual([401, PROBLEM_CODE.UNAUTHENTICATED]);
  });

  it('lists validation errors by field with a code and a message', async () => {
    const res = await t.app.inject({ method: 'POST', url: ROUTE.ECHO, payload: { name: 'a', amount: 150 } });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({
      code: PROBLEM_CODE.VALIDATION_FAILED,
      errors: [
        { path: 'name', code: 'too_small', message: expect.any(String) },
        { path: 'amount', code: 'not_whole_rupiah', message: 'not_whole_rupiah' },
      ],
    });
  });

  it('answers a retry of a request still running with request_in_progress and Retry-After', async () => {
    const payload = { category: 'bill', inApp: true, push: false };
    const key = 'in-progress-key-0001';
    const requestHash = sha256Hex(`PUT ${ROUTE.PREFERENCES}\n${JSON.stringify(payload)}`);
    await t.database.db.insert(idempotencyKeys).values({ scope: andi.id, key, method: 'PUT', path: ROUTE.PREFERENCES, requestHash });
    const res = await t.app.inject({ method: 'PUT', url: ROUTE.PREFERENCES, headers: { ...andi.headers, 'idempotency-key': key }, payload });
    expect(res.statusCode).toBe(409);
    expect(res.json().code).toBe(PROBLEM_CODE.REQUEST_IN_PROGRESS);
    expect(res.headers['retry-after']).toBe('1');
  });
});

describe('health and request logs', () => {
  it('reports the status and version without the environment, and keeps health checks out of the logs', async () => {
    const res = await t.app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok', version: APP_VERSION });
    const completed = logs.lines().filter((line) => line['msg'] === LOG_EVENT.REQUEST_COMPLETED);
    expect(completed.some((line) => (line['req'] as { route?: string }).route === '/health')).toBe(false);
  });

  it('writes one request_completed line with the route pattern and never the raw URL', async () => {
    await t.app.inject({ method: 'GET', url: '/v1/me?token=secret-in-query', headers: andi.headers });
    const line = logs.lines().findLast((entry) => entry['msg'] === LOG_EVENT.REQUEST_COMPLETED);
    expect(line).toMatchObject({ req: { method: 'GET', route: '/v1/me' }, res: { statusCode: 200 }, responseTime: expect.any(Number) });
    expect(logs.text()).not.toContain('secret-in-query');
  });
});
