// Platform services: idempotency, step-up guard, files, notifications, realtime rooms.
import type { AddressInfo } from 'node:net';
import { circleMembers, circles } from '@finly/db';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { io as connect, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp, type TestUser } from '../test/helpers.ts';
import { activity } from './activity.ts';
import { issueStepUpToken, requireStepUp } from './auth.ts';
import { decryptAccountNumber, encryptAccountNumber } from './crypto.ts';
import { db } from './db.ts';
import { notify } from './notify.ts';

let t: TestApp;
let andi: TestUser;
let budi: TestUser;
let baseUrl: string;

beforeAll(async () => {
  t = await createTestApp({ realtime: true });
  andi = await t.createUser({ displayName: 'Andi' });
  budi = await t.createUser({ displayName: 'Budi' });
  await t.app.listen({ port: 0, host: '127.0.0.1' });
  baseUrl = `http://127.0.0.1:${(t.app.server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  await t.close();
});

describe('idempotency', () => {
  it('replays the first response for the same key and rejects a different body', async () => {
    const headers = { ...andi.headers, 'idempotency-key': 'test-key-0001' };
    const first = await t.app.inject({ method: 'PUT', url: '/v1/notification-preferences', headers, payload: { category: 'bill', inApp: true, push: false } });
    expect(first.statusCode).toBe(200);
    const second = await t.app.inject({ method: 'PUT', url: '/v1/notification-preferences', headers, payload: { category: 'bill', inApp: true, push: false } });
    expect(second.statusCode).toBe(200);
    expect(second.headers['idempotent-replayed']).toBe('true');
    expect(second.json()).toEqual(first.json());
    const different = await t.app.inject({ method: 'PUT', url: '/v1/notification-preferences', headers, payload: { category: 'bill', inApp: false, push: false } });
    expect(different.statusCode).toBe(422);
    expect(different.json().code).toBe('idempotency_key_reused');
  });
});

describe('guards and errors', () => {
  it('requires a fresh step-up token bound to the session', async () => {
    const run = async (headers: Record<string, string>, userId = andi.id, sessionId = andi.sessionId) => {
      const request = { auth: { userId, sessionId, deviceId: null }, headers } as unknown as FastifyRequest;
      return requireStepUp(request, {} as FastifyReply);
    };
    await expect(run({})).rejects.toMatchObject({ status: 403, code: 'step_up_required' });
    const { stepUpToken } = await issueStepUpToken(andi.id, andi.sessionId);
    await expect(run({ 'x-step-up-token': stepUpToken })).resolves.toBeUndefined();
    await expect(run({ 'x-step-up-token': stepUpToken }, budi.id, budi.sessionId)).rejects.toMatchObject({ code: 'step_up_required' });
    const other = await issueStepUpToken(andi.id, budi.sessionId);
    await expect(run({ 'x-step-up-token': other.stepUpToken })).rejects.toMatchObject({ code: 'step_up_required' });
  });

  it('answers unknown routes and missing auth with problem+json', async () => {
    const missing = await t.app.inject({ method: 'GET', url: '/v1/nope' });
    expect(missing.statusCode).toBe(404);
    expect(missing.json()).toMatchObject({ type: '/problems/route_not_found', status: 404, code: 'route_not_found' });
    const unauth = await t.app.inject({ method: 'GET', url: '/v1/me' });
    expect(unauth.statusCode).toBe(401);
    expect(unauth.headers['content-type']).toContain('application/problem+json');
  });

  it('turns a PGlite transaction deadlock into a clear error', async () => {
    await expect(
      db.transaction(async () => {
        await db.select().from(circles).limit(1);
      }),
    ).rejects.toThrow(/inside db.transaction/);
    await expect(
      db.transaction(async (tx) => {
        await notify([andi.id], { type: 'test.tx', title: 'x', body: 'y' });
        return tx;
      }),
    ).rejects.toThrow(/inside db.transaction/);
    await db.transaction(async (tx) => {
      await notify([andi.id], { type: 'test.tx', title: 'x', body: 'y' }, { tx });
    });
  });

  it('encrypts account numbers bound to the payment method id', () => {
    const enc = encryptAccountNumber('pm-1', '1234567890');
    expect(enc).not.toContain('1234567890');
    expect(decryptAccountNumber('pm-1', enc)).toBe('1234567890');
    expect(() => decryptAccountNumber('pm-2', enc)).toThrow();
  });
});

describe('files', () => {
  it('uploads, lists metadata to the owner only, and serves signed URLs', async () => {
    const boundary = '----finlytest';
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
    const body = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="purpose"\r\n\r\nreceipt\r\n`),
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="struk.png"\r\nContent-Type: image/png\r\n\r\n`),
      png,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    const res = await t.app.inject({
      method: 'POST',
      url: '/v1/files',
      headers: { ...andi.headers, 'content-type': `multipart/form-data; boundary=${boundary}` },
      payload: body,
    });
    expect(res.statusCode).toBe(201);
    const file = res.json();
    expect(file).toMatchObject({ purpose: 'receipt', mime: 'image/png', sizeBytes: png.length });
    expect((await t.app.inject({ method: 'GET', url: `/v1/files/${file.id}`, headers: budi.headers })).statusCode).toBe(404);
    const download = await fetch(file.url.replace(t.config.PUBLIC_API_URL, baseUrl));
    expect(download.status).toBe(200);
    expect(Buffer.from(await download.arrayBuffer())).toEqual(png);
    const forged = await fetch(`${baseUrl}/v1/files/${file.id}/content?exp=${Math.floor(Date.now() / 1000) + 60}&sig=forged`);
    expect(forged.status).toBe(403);
  });
});

describe('notifications and realtime', () => {
  function client(user: TestUser): Promise<Socket> {
    return new Promise((resolve, reject) => {
      const socket = connect(baseUrl, { path: '/socket.io', auth: { token: user.accessToken }, transports: ['websocket'], forceNew: true });
      socket.on('connect', () => resolve(socket));
      socket.on('connect_error', reject);
    });
  }

  it('rejects sockets without a valid token', async () => {
    await expect(client({ ...andi, accessToken: 'bad' })).rejects.toThrow('unauthenticated');
  });

  it('delivers notifications to user rooms and activity only to circle members', async () => {
    const [circle] = await t.database.db.insert(circles).values({ name: 'DEMO', ownerId: andi.id }).returning();
    if (!circle) throw new Error('no circle');
    await t.database.db.insert(circleMembers).values({ circleId: circle.id, userId: andi.id, role: 'owner', status: 'active' });

    const a = await client(andi);
    const b = await client(budi);
    try {
      const joinA = await a.emitWithAck('subscribe', { room: `circle:${circle.id}` });
      const joinB = await b.emitWithAck('subscribe', { room: `circle:${circle.id}` });
      expect(joinA).toEqual({ ok: true });
      expect(joinB).toEqual({ ok: false, error: 'forbidden' });

      const gotNotification = new Promise((resolve) => b.once('notification:new', resolve));
      const gotActivity = new Promise((resolve) => a.once('activity:new', resolve));
      let budiSawActivity = false;
      b.on('activity:new', () => {
        budiSawActivity = true;
      });
      await notify([budi.id], { type: 'bill.published', title: 'Tagihan baru', body: 'Andi menambahkan tagihan', data: { billId: 'x' } });
      await activity(circle.id, { type: 'member.joined', actorId: andi.id });
      expect(await gotNotification).toMatchObject({ type: 'bill.published', title: 'Tagihan baru' });
      expect(await gotActivity).toMatchObject({ type: 'member.joined', circleId: circle.id });
      expect(budiSawActivity).toBe(false);

      const list = await t.app.inject({ method: 'GET', url: '/v1/notifications', headers: budi.headers });
      expect(list.json()).toMatchObject({ unreadCount: 1, items: [expect.objectContaining({ type: 'bill.published' })] });
      const id = list.json().items[0].id;
      expect((await t.app.inject({ method: 'POST', url: `/v1/notifications/${id}/read`, headers: andi.headers })).statusCode).toBe(404);
      expect((await t.app.inject({ method: 'POST', url: `/v1/notifications/${id}/read`, headers: budi.headers })).statusCode).toBe(200);
      expect((await t.app.inject({ method: 'GET', url: '/v1/notifications', headers: budi.headers })).json().unreadCount).toBe(0);
    } finally {
      a.close();
      b.close();
    }
  });
});
