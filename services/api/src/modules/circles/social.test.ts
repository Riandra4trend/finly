// Critical social rules (F2, F7): blocked users cannot add the blocker to a
// circle (or reach them otherwise), circle adds follow the "who can add me"
// setting, invite expiry and maximum uses are enforced, and a circle with open
// obligations cannot be archived.
import { circleInvites, obligations, paymentMethodCircleShares, paymentMethods, users } from '@finly/db';
import { newId } from '@finly/domain';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { encryptAccountNumber } from '../../core/crypto.ts';
import { canRevealPaymentMethod, visiblePaymentMethods } from '../../core/payment-visibility.ts';
import { createTestApp, type TestApp, type TestUser } from '../../test/helpers.ts';
import { resetRateLimits } from '../friends/lib.ts';

let t: TestApp;

beforeAll(async () => {
  t = await createTestApp();
});
afterAll(async () => {
  await t.close();
});
beforeEach(() => {
  resetRateLimits();
});

async function call(user: TestUser, method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: unknown) {
  return t.app.inject({ method, url, headers: user.headers, ...(payload === undefined ? {} : { payload: payload as object }) });
}

async function befriend(a: TestUser, b: TestUser) {
  const req = await call(a, 'POST', '/v1/friend-requests', { userId: b.id });
  expect(req.statusCode).toBe(201);
  const accept = await call(b, 'POST', `/v1/friend-requests/${req.json().id}/accept`);
  expect(accept.statusCode).toBe(200);
}

async function createCircle(owner: TestUser, name = 'Kos DEMO') {
  const res = await call(owner, 'POST', '/v1/circles', { name, emoji: '🏠', type: 'household' });
  expect(res.statusCode).toBe(201);
  return res.json().id as string;
}

async function memberIds(viewer: TestUser, circleId: string): Promise<string[]> {
  const res = await call(viewer, 'GET', `/v1/circles/${circleId}/members`);
  expect(res.statusCode).toBe(200);
  return (res.json().items as { user: { id: string }; status: string }[]).filter((m) => m.status === 'active').map((m) => m.user.id);
}

async function createInvite(owner: TestUser, circleId: string, body: Record<string, unknown> = {}) {
  const res = await call(owner, 'POST', `/v1/circles/${circleId}/invites`, body);
  expect(res.statusCode).toBe(201);
  const created = res.json();
  expect(created.url).toContain(`/i/${created.token}`);
  return created as { token: string; invite: { id: string } };
}

describe('blocks (F2)', () => {
  it('a blocked user cannot add the blocker to a circle, even when they were friends', async () => {
    const me = await t.createUser({ displayName: 'Citra DEMO' });
    const other = await t.createUser({ displayName: 'Eko DEMO' });
    await befriend(other, me);
    const circleId = await createCircle(other);

    const block = await call(me, 'POST', '/v1/blocks', { userId: other.id });
    expect(block.statusCode).toBe(200);

    const add = await call(other, 'POST', `/v1/circles/${circleId}/members`, { userIds: [me.id] });
    expect(add.statusCode).toBe(200);
    expect(add.json()).toEqual({ added: [], skipped: [{ userId: me.id, reason: 'not_allowed' }] });
    expect(await memberIds(other, circleId)).not.toContain(me.id);

    // Creating a circle with the blocker as a member skips them too.
    const created = await call(other, 'POST', '/v1/circles', { name: 'Trip DEMO', type: 'trip', memberIds: [me.id] });
    expect(created.statusCode).toBe(201);
    expect(created.json().skipped).toEqual([{ userId: me.id, reason: 'not_allowed' }]);

    // Even when the blocker allows anyone to add them.
    await call(me, 'PATCH', '/v1/social/privacy', { circleInvitePolicy: 'anyone' });
    const again = await call(other, 'POST', `/v1/circles/${circleId}/members`, { userIds: [me.id] });
    expect(again.json().skipped).toEqual([{ userId: me.id, reason: 'not_allowed' }]);

    // The blocked user can no longer find or befriend the blocker.
    const [meRow] = await t.database.db.select().from(users).where(eq(users.id, me.id));
    const lookup = await call(other, 'GET', `/v1/users/by-username/${meRow!.username}`);
    expect(lookup.statusCode).toBe(404);
    expect((await call(other, 'GET', `/v1/users/${me.id}`)).statusCode).toBe(404);
    expect((await call(other, 'POST', '/v1/friend-requests', { userId: me.id })).statusCode).toBe(404);
    const friends = await call(other, 'GET', '/v1/friends');
    expect(friends.json().items).toEqual([]);
  });

  it('the blocker cannot add the blocked user either, and unblocking restores friends-only adds', async () => {
    const me = await t.createUser();
    const other = await t.createUser();
    const circleId = await createCircle(me);
    await call(me, 'POST', '/v1/blocks', { userId: other.id });
    const add = await call(me, 'POST', `/v1/circles/${circleId}/members`, { userIds: [other.id] });
    expect(add.json().skipped).toEqual([{ userId: other.id, reason: 'not_allowed' }]);

    await call(me, 'DELETE', `/v1/blocks/${other.id}`);
    // Not friends: the default "friends only" setting still refuses.
    const notFriends = await call(me, 'POST', `/v1/circles/${circleId}/members`, { userIds: [other.id] });
    expect(notFriends.json().skipped).toEqual([{ userId: other.id, reason: 'not_allowed' }]);
    await befriend(me, other);
    const ok = await call(me, 'POST', `/v1/circles/${circleId}/members`, { userIds: [other.id] });
    expect(ok.json().added.map((p: { id: string }) => p.id)).toEqual([other.id]);
    expect(await memberIds(me, circleId)).toContain(other.id);
  });

  it('a blocked co-member no longer sees payment methods the blocker shared with the circle', async () => {
    const owner = await t.createUser();
    const member = await t.createUser();
    await befriend(owner, member);
    const circleId = await createCircle(owner);
    await call(owner, 'POST', `/v1/circles/${circleId}/members`, { userIds: [member.id] });
    const methodId = newId();
    await t.database.db.insert(paymentMethods).values({
      id: methodId,
      ownerUserId: owner.id,
      kind: 'bank_account',
      holderName: 'DEMO',
      accountNumberEnc: encryptAccountNumber(methodId, '1234567890'),
      accountLast4: '7890',
    });
    await t.database.db.insert(paymentMethodCircleShares).values({ paymentMethodId: methodId, circleId, sharedBy: owner.id });
    expect((await visiblePaymentMethods(member.id, owner.id)).map((m) => m.id)).toEqual([methodId]);

    await call(owner, 'POST', '/v1/blocks', { userId: member.id });
    expect(await visiblePaymentMethods(member.id, owner.id)).toEqual([]);
    expect(await canRevealPaymentMethod(member.id, methodId)).toBe(false);
  });

  it('a blocked user cannot join through an invite shared by the blocker', async () => {
    const owner = await t.createUser();
    const blocked = await t.createUser();
    const circleId = await createCircle(owner);
    const { token } = await createInvite(owner, circleId);
    await call(owner, 'POST', '/v1/blocks', { userId: blocked.id });
    const redeem = await call(blocked, 'POST', '/v1/circle-invites/redeem', { token });
    expect(redeem.statusCode).toBe(404);
    expect(await memberIds(owner, circleId)).not.toContain(blocked.id);
  });
});

describe('circle invites (F7)', () => {
  it('previews without an account and joins with one', async () => {
    const owner = await t.createUser();
    const joiner = await t.createUser();
    const circleId = await createCircle(owner, 'Kantor DEMO');
    const { token } = await createInvite(owner, circleId, { maxUses: 5, expiresInHours: 24 });

    const preview = await t.app.inject({ method: 'POST', url: '/v1/circle-invites/preview', payload: { token } });
    expect(preview.statusCode).toBe(200);
    expect(preview.json()).toMatchObject({ circleId, circleName: 'Kantor DEMO', memberCount: 1, requiresApproval: false, alreadyMember: null });

    const redeem = await call(joiner, 'POST', '/v1/circle-invites/redeem', { token });
    expect(redeem.json()).toEqual({ status: 'joined', circleId, circleName: 'Kantor DEMO' });
    expect(await memberIds(owner, circleId)).toContain(joiner.id);
    // A second redeem by the same user does not use the invite again.
    const again = await call(joiner, 'POST', '/v1/circle-invites/redeem', { token });
    expect(again.json().status).toBe('already_member');
    const [row] = await t.database.db.select().from(circleInvites).where(eq(circleInvites.circleId, circleId));
    expect(row!.uses).toBe(1);
  });

  it('refuses an expired invite', async () => {
    const owner = await t.createUser();
    const joiner = await t.createUser();
    const circleId = await createCircle(owner);
    const { token, invite } = await createInvite(owner, circleId, { expiresInHours: 1 });
    await t.database.db
      .update(circleInvites)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(circleInvites.id, invite.id));

    const preview = await t.app.inject({ method: 'POST', url: '/v1/circle-invites/preview', payload: { token } });
    expect(preview.statusCode).toBe(410);
    expect(preview.json().code).toBe('invite_expired');
    const redeem = await call(joiner, 'POST', '/v1/circle-invites/redeem', { token });
    expect(redeem.statusCode).toBe(410);
    expect(redeem.json().code).toBe('invite_expired');
    expect(await memberIds(owner, circleId)).not.toContain(joiner.id);
  });

  it('enforces the maximum number of uses, also for concurrent joins', async () => {
    const owner = await t.createUser();
    const circleId = await createCircle(owner);
    const { token, invite } = await createInvite(owner, circleId, { maxUses: 2 });
    const joiners = await Promise.all([t.createUser(), t.createUser(), t.createUser(), t.createUser()]);

    const results = await Promise.all(joiners.map((j) => call(j, 'POST', '/v1/circle-invites/redeem', { token })));
    const statuses = results.map((r) => r.statusCode).sort();
    expect(statuses).toEqual([200, 200, 410, 410]);
    for (const r of results.filter((x) => x.statusCode === 410)) expect(r.json().code).toBe('invite_exhausted');

    const members = await memberIds(owner, circleId);
    expect(members).toHaveLength(3);
    const [row] = await t.database.db.select().from(circleInvites).where(eq(circleInvites.id, invite.id));
    expect(row!.uses).toBe(2);

    const list = await call(owner, 'GET', `/v1/circles/${circleId}/invites`);
    expect(list.json().items[0]).toMatchObject({ id: invite.id, uses: 2, maxUses: 2, status: 'exhausted' });
  });

  it('refuses a revoked invite and invites of other circles cannot be revoked by non-admins', async () => {
    const owner = await t.createUser();
    const member = await t.createUser();
    const joiner = await t.createUser();
    const circleId = await createCircle(owner);
    const first = await createInvite(owner, circleId);
    await call(member, 'POST', '/v1/circle-invites/redeem', { token: first.token });

    const denied = await call(member, 'POST', `/v1/circles/${circleId}/invites/${first.invite.id}/revoke`);
    expect(denied.statusCode).toBe(403);
    const revoke = await call(owner, 'POST', `/v1/circles/${circleId}/invites/${first.invite.id}/revoke`);
    expect(revoke.statusCode).toBe(200);
    const redeem = await call(joiner, 'POST', '/v1/circle-invites/redeem', { token: first.token });
    expect(redeem.statusCode).toBe(410);
    expect(redeem.json().code).toBe('invite_revoked');
  });

  it('holds joins for approval when the invite asks for it', async () => {
    const owner = await t.createUser();
    const joiner = await t.createUser();
    const circleId = await createCircle(owner);
    const { token } = await createInvite(owner, circleId, { requiresApproval: true });
    const redeem = await call(joiner, 'POST', '/v1/circle-invites/redeem', { token });
    expect(redeem.json().status).toBe('pending');
    expect(await memberIds(owner, circleId)).not.toContain(joiner.id);
    // A pending user cannot read the circle yet.
    expect((await call(joiner, 'GET', `/v1/circles/${circleId}`)).statusCode).toBe(404);

    const approve = await call(owner, 'POST', `/v1/circles/${circleId}/members/${joiner.id}/approve`);
    expect(approve.statusCode).toBe(200);
    expect(await memberIds(owner, circleId)).toContain(joiner.id);
  });
});

describe('archive (F7)', () => {
  it('is refused while the circle has open obligations', async () => {
    const owner = await t.createUser();
    const friend = await t.createUser();
    await befriend(owner, friend);
    const circleId = await createCircle(owner);
    await call(owner, 'POST', `/v1/circles/${circleId}/members`, { userIds: [friend.id] });
    const [obligation] = await t.database.db
      .insert(obligations)
      .values({ circleId, kind: 'bill_share', debtorUserId: friend.id, creditorUserId: owner.id, amountMinor: 5_000_000, currency: 'IDR', status: 'open' })
      .returning();

    const refused = await call(owner, 'POST', `/v1/circles/${circleId}/archive`);
    expect(refused.statusCode).toBe(409);
    expect(refused.json().code).toBe('circle_has_open_obligations');

    await t.database.db.update(obligations).set({ status: 'confirmed' }).where(eq(obligations.id, obligation!.id));
    const archived = await call(owner, 'POST', `/v1/circles/${circleId}/archive`);
    expect(archived.statusCode).toBe(200);
    expect(archived.json().isArchived).toBe(true);
  });
});
