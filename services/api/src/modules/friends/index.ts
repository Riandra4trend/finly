// Friends (F2, no chat): requests, username lookup, "add me" links and QR
// codes, remove, block, report and the privacy settings (who can find me, who
// can add me to circles). Blocked users cannot find or see the blocker, send
// requests or add the blocker to circles.
import { abuseReports, blocks, friendInviteLinks, friendships, friendshipPairKey, users } from '@finly/db';
import {
  AbuseReportCreate,
  BlockCreate,
  BlockList,
  FriendLinkCreated,
  FriendLinkPreview,
  FriendList,
  FriendRequestCreate,
  FriendRequestList,
  FriendRequestResult,
  IdParams,
  SocialPrivacy,
  SocialPrivacyPatch,
  TokenInput,
  UserCard,
  UserIdParams,
  UsernameParams,
} from '@finly/validation';
import { and, eq, gt, isNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { isBlockedEitherWay } from '../../core/access.ts';
import { authOf, requireAuth } from '../../core/auth.ts';
import { hashToken, randomToken } from '../../core/crypto.ts';
import { db, type DbOrTx } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { defineModule } from '../../core/module.ts';
import { notify } from '../../core/notify.ts';
import { invalidate } from '../../core/realtime.ts';
import { publicProfiles, toPublicProfile } from '../../core/users.ts';
import {
  activeUser,
  appUrl,
  deepLink,
  friendshipOf,
  fullPrivacy,
  rateLimit,
  relationshipOf,
  shareActiveCircle,
  socialPrivacy,
  type FriendshipRow,
} from './lib.ts';

const Ok = z.object({ ok: z.literal(true) });
const FRIEND_LINK_TTL_MS = 7 * 86_400_000;
const FRIEND_KEYS = [['friends'], ['friend-requests']];

type UserRow = typeof users.$inferSelect;

async function card(viewerId: string, user: UserRow, executor: DbOrTx = db): Promise<UserCard> {
  return { ...toPublicProfile(user), relationship: await relationshipOf(viewerId, user.id, executor) };
}

async function profileOf(userId: string, executor: DbOrTx = db) {
  const p = (await publicProfiles([userId], executor)).get(userId);
  if (!p) throw errors.notFound('user_not_found');
  return p;
}

/** Marks the pair as friends (insert or update the one row per pair). */
async function makeFriends(tx: DbOrTx, requesterId: string, addresseeId: string): Promise<FriendshipRow> {
  const now = new Date();
  const [row] = await tx
    .insert(friendships)
    .values({ requesterId, addresseeId, pairKey: friendshipPairKey(requesterId, addresseeId), status: 'accepted', respondedAt: now })
    .onConflictDoUpdate({ target: friendships.pairKey, set: { status: 'accepted', respondedAt: now, updatedAt: now } })
    .returning();
  if (!row) throw new Error('friendship upsert failed');
  return row;
}

/** Sends a request from `me` to `target`, or accepts theirs when they already asked. */
async function sendRequest(me: string, target: UserRow): Promise<z.infer<typeof FriendRequestResult>> {
  if (target.id === me) throw errors.badRequest('cannot_friend_self');
  if (await isBlockedEitherWay(me, target.id)) throw errors.notFound('user_not_found');
  rateLimit(`friend-request:${me}`, 50, 86_400_000);
  const existing = await friendshipOf(me, target.id);
  const profile = toPublicProfile(target);
  if (existing?.status === 'accepted') throw errors.conflict('already_friends');
  if (existing?.status === 'pending' && existing.requesterId === me) return { id: existing.id, status: 'pending', user: profile };
  const meProfile = await profileOf(me);
  if (existing?.status === 'pending' && existing.requesterId === target.id) {
    const row = await db.transaction(async (tx) => {
      const r = await makeFriends(tx, target.id, me);
      await notify(
        [target.id],
        { type: 'friend.accepted', title: 'Permintaan diterima', body: `${meProfile.displayName} sekarang temanmu.`, data: { route: `/friends/${me}`, userId: me } },
        { tx },
      );
      return r;
    });
    invalidate({ userIds: [me, target.id] }, FRIEND_KEYS);
    return { id: row.id, status: 'accepted', user: profile };
  }
  const now = new Date();
  const row = await db.transaction(async (tx) => {
    const [r] = await tx
      .insert(friendships)
      .values({ requesterId: me, addresseeId: target.id, pairKey: friendshipPairKey(me, target.id), status: 'pending' })
      .onConflictDoUpdate({
        target: friendships.pairKey,
        set: { requesterId: me, addresseeId: target.id, status: 'pending', respondedAt: null, createdAt: now, updatedAt: now },
      })
      .returning();
    if (!r) throw new Error('friend request upsert failed');
    await notify(
      [target.id],
      { type: 'friend.request', title: 'Permintaan pertemanan', body: `${meProfile.displayName} ingin berteman denganmu di Finly.`, data: { route: '/friends', userId: me } },
      { tx },
    );
    return r;
  });
  invalidate({ userIds: [me, target.id] }, FRIEND_KEYS);
  return { id: row.id, status: 'pending', user: profile };
}

async function loadFriendLink(token: string, viewerId: string) {
  const [link] = await db
    .select()
    .from(friendInviteLinks)
    .where(and(eq(friendInviteLinks.tokenHash, hashToken(token)), isNull(friendInviteLinks.revokedAt), gt(friendInviteLinks.expiresAt, new Date())))
    .limit(1);
  if (!link) throw errors.notFound('friend_link_invalid');
  const owner = await activeUser(link.userId);
  if (!owner || (await isBlockedEitherWay(viewerId, owner.id))) throw errors.notFound('friend_link_invalid');
  return { link, owner };
}

export default defineModule({
  name: 'friends',
  routes(app) {
    // ---- friends ----------------------------------------------------------------------
    app.get('/v1/friends', { preHandler: requireAuth, schema: { response: { 200: FriendList } } }, async (request) => {
      const { userId } = authOf(request);
      const rows = await db
        .select()
        .from(friendships)
        .where(and(eq(friendships.status, 'accepted'), or(eq(friendships.requesterId, userId), eq(friendships.addresseeId, userId))));
      const otherIds = rows.map((r) => (r.requesterId === userId ? r.addresseeId : r.requesterId));
      const profiles = await publicProfiles(otherIds);
      const items = rows
        .map((r) => {
          const other = r.requesterId === userId ? r.addresseeId : r.requesterId;
          const user = profiles.get(other);
          return user ? { user, since: (r.respondedAt ?? r.updatedAt).toISOString() } : null;
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
        .sort((a, b) => a.user.displayName.localeCompare(b.user.displayName, 'id') || a.user.id.localeCompare(b.user.id));
      return { items };
    });

    app.delete('/v1/friends/:userId', { preHandler: requireAuth, schema: { params: UserIdParams, response: { 200: Ok } } }, async (request) => {
      const { userId } = authOf(request);
      const other = request.params.userId;
      const updated = await db
        .update(friendships)
        .set({ status: 'removed', updatedAt: new Date() })
        .where(and(eq(friendships.pairKey, friendshipPairKey(userId, other)), eq(friendships.status, 'accepted')))
        .returning({ id: friendships.id });
      if (updated.length === 0) throw errors.notFound('friend_not_found');
      invalidate({ userIds: [userId, other] }, FRIEND_KEYS);
      return { ok: true as const };
    });

    // ---- requests ---------------------------------------------------------------------
    app.get('/v1/friend-requests', { preHandler: requireAuth, schema: { response: { 200: FriendRequestList } } }, async (request) => {
      const { userId } = authOf(request);
      const rows = await db
        .select()
        .from(friendships)
        .where(and(eq(friendships.status, 'pending'), or(eq(friendships.requesterId, userId), eq(friendships.addresseeId, userId))));
      const profiles = await publicProfiles(rows.map((r) => (r.requesterId === userId ? r.addresseeId : r.requesterId)));
      const incoming: z.infer<typeof FriendRequestList>['incoming'] = [];
      const outgoing: z.infer<typeof FriendRequestList>['outgoing'] = [];
      for (const r of rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())) {
        const outgoingRow = r.requesterId === userId;
        const user = profiles.get(outgoingRow ? r.addresseeId : r.requesterId);
        if (!user) continue;
        const item = { id: r.id, direction: outgoingRow ? ('outgoing' as const) : ('incoming' as const), user, createdAt: r.createdAt.toISOString() };
        (outgoingRow ? outgoing : incoming).push(item);
      }
      return { incoming, outgoing };
    });

    app.post(
      '/v1/friend-requests',
      { preHandler: requireAuth, schema: { body: FriendRequestCreate, response: { 200: FriendRequestResult, 201: FriendRequestResult } } },
      async (request, reply) => {
        const { userId } = authOf(request);
        const body = request.body;
        let target: UserRow | null;
        if ('username' in body) {
          const [row] = await db
            .select()
            .from(users)
            .where(and(eq(users.username, body.username), isNull(users.deletedAt)))
            .limit(1);
          target = row ?? null;
          // Not findable by username: only when they are already related.
          if (target && target.id !== userId && !fullPrivacy(target.privacy).findableByUsername) {
            const f = await friendshipOf(userId, target.id);
            if (!f || f.status !== 'pending') target = null;
          }
        } else {
          target = await activeUser(body.userId);
        }
        if (!target) throw errors.notFound('user_not_found');
        const result = await sendRequest(userId, target);
        return reply.status(result.status === 'pending' ? 201 : 200).send(result);
      },
    );

    app.post('/v1/friend-requests/:id/accept', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: FriendRequestResult } } }, async (request) => {
      const { userId } = authOf(request);
      const [row] = await db.select().from(friendships).where(eq(friendships.id, request.params.id)).limit(1);
      if (!row || row.status !== 'pending' || row.addresseeId !== userId) throw errors.notFound('friend_request_not_found');
      if (await isBlockedEitherWay(userId, row.requesterId)) throw errors.notFound('friend_request_not_found');
      const me = await profileOf(userId);
      await db.transaction(async (tx) => {
        await tx.update(friendships).set({ status: 'accepted', respondedAt: new Date(), updatedAt: new Date() }).where(eq(friendships.id, row.id));
        await notify(
          [row.requesterId],
          { type: 'friend.accepted', title: 'Permintaan diterima', body: `${me.displayName} sekarang temanmu.`, data: { route: `/friends/${userId}`, userId } },
          { tx },
        );
      });
      invalidate({ userIds: [userId, row.requesterId] }, FRIEND_KEYS);
      return { id: row.id, status: 'accepted' as const, user: await profileOf(row.requesterId) };
    });

    app.post('/v1/friend-requests/:id/decline', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: Ok } } }, async (request) => {
      const { userId } = authOf(request);
      const updated = await db
        .update(friendships)
        .set({ status: 'declined', respondedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(friendships.id, request.params.id), eq(friendships.addresseeId, userId), eq(friendships.status, 'pending')))
        .returning({ requesterId: friendships.requesterId });
      if (updated.length === 0) throw errors.notFound('friend_request_not_found');
      // The requester is not told about a decline (it just stays unanswered for them until refreshed).
      invalidate({ userIds: [userId, ...updated.map((u) => u.requesterId)] }, FRIEND_KEYS);
      return { ok: true as const };
    });

    app.post('/v1/friend-requests/:id/cancel', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: Ok } } }, async (request) => {
      const { userId } = authOf(request);
      const updated = await db
        .update(friendships)
        .set({ status: 'cancelled', updatedAt: new Date() })
        .where(and(eq(friendships.id, request.params.id), eq(friendships.requesterId, userId), eq(friendships.status, 'pending')))
        .returning({ addresseeId: friendships.addresseeId });
      if (updated.length === 0) throw errors.notFound('friend_request_not_found');
      invalidate({ userIds: [userId, ...updated.map((u) => u.addresseeId)] }, FRIEND_KEYS);
      return { ok: true as const };
    });

    // ---- user lookup --------------------------------------------------------------------
    app.get('/v1/users/by-username/:username', { preHandler: requireAuth, schema: { params: UsernameParams, response: { 200: UserCard } } }, async (request) => {
      const { userId } = authOf(request);
      rateLimit(`username-lookup:${userId}`, 60, 60_000);
      const [target] = await db
        .select()
        .from(users)
        .where(and(eq(users.username, request.params.username), isNull(users.deletedAt)))
        .limit(1);
      if (!target) throw errors.notFound('user_not_found');
      if (target.id === userId) return card(userId, target);
      if (await isBlockedEitherWay(userId, target.id)) throw errors.notFound('user_not_found');
      const c = await card(userId, target);
      if (!fullPrivacy(target.privacy).findableByUsername && c.relationship === 'none') throw errors.notFound('user_not_found');
      return c;
    });

    app.get('/v1/users/:userId', { preHandler: requireAuth, schema: { params: UserIdParams, response: { 200: UserCard } } }, async (request) => {
      const { userId } = authOf(request);
      const target = await activeUser(request.params.userId);
      if (!target) throw errors.notFound('user_not_found');
      if (target.id === userId) return card(userId, target);
      // A user who blocked the viewer is invisible to them; the blocker still sees whom they blocked.
      const [theyBlockedMe] = await db
        .select({ id: blocks.id })
        .from(blocks)
        .where(and(eq(blocks.blockerId, target.id), eq(blocks.blockedId, userId)))
        .limit(1);
      if (theyBlockedMe) throw errors.notFound('user_not_found');
      const c = await card(userId, target);
      if (c.relationship === 'none' && !fullPrivacy(target.privacy).findableByUsername && !(await shareActiveCircle(userId, target.id))) {
        throw errors.notFound('user_not_found');
      }
      return c;
    });

    // ---- "add me" links and QR codes ---------------------------------------------------
    app.post('/v1/friend-links', { preHandler: requireAuth, schema: { response: { 201: FriendLinkCreated } } }, async (request, reply) => {
      const { userId } = authOf(request);
      rateLimit(`friend-link:${userId}`, 30, 3_600_000);
      const token = randomToken();
      const expiresAt = new Date(Date.now() + FRIEND_LINK_TTL_MS);
      await db.insert(friendInviteLinks).values({ userId, tokenHash: hashToken(token), expiresAt });
      const path = `/friends/add?code=${token}`;
      return reply.status(201).send({ token, url: appUrl(path), deepLink: deepLink(path), expiresAt: expiresAt.toISOString() });
    });

    app.post('/v1/friend-links/revoke-all', { preHandler: requireAuth, schema: { response: { 200: Ok } } }, async (request) => {
      const { userId } = authOf(request);
      await db
        .update(friendInviteLinks)
        .set({ revokedAt: new Date() })
        .where(and(eq(friendInviteLinks.userId, userId), isNull(friendInviteLinks.revokedAt)));
      return { ok: true as const };
    });

    app.post('/v1/friend-links/preview', { preHandler: requireAuth, schema: { body: TokenInput, response: { 200: FriendLinkPreview } } }, async (request) => {
      const { userId } = authOf(request);
      rateLimit(`friend-link-preview:${userId}`, 60, 60_000);
      const { owner } = await loadFriendLink(request.body.token, userId);
      return { user: await card(userId, owner) };
    });

    app.post('/v1/friend-links/redeem', { preHandler: requireAuth, schema: { body: TokenInput, response: { 200: FriendRequestResult } } }, async (request) => {
      const { userId } = authOf(request);
      rateLimit(`friend-link-redeem:${userId}`, 30, 60_000);
      const { link, owner } = await loadFriendLink(request.body.token, userId);
      if (owner.id === userId) throw errors.badRequest('cannot_friend_self');
      const existing = await friendshipOf(userId, owner.id);
      if (existing?.status === 'accepted') return { id: existing.id, status: 'accepted' as const, user: toPublicProfile(owner) };
      const me = await profileOf(userId);
      // Both agreed: the owner by sharing the link or QR code, the viewer by using it.
      const row = await db.transaction(async (tx) => {
        const r = await makeFriends(tx, owner.id, userId);
        await tx
          .update(friendInviteLinks)
          .set({ uses: sql`${friendInviteLinks.uses} + 1` })
          .where(eq(friendInviteLinks.id, link.id));
        await notify(
          [owner.id],
          { type: 'friend.accepted', title: 'Teman baru', body: `${me.displayName} menambahkanmu sebagai teman lewat kode QR atau link.`, data: { route: `/friends/${userId}`, userId } },
          { tx },
        );
        return r;
      });
      invalidate({ userIds: [userId, owner.id] }, FRIEND_KEYS);
      return { id: row.id, status: 'accepted' as const, user: toPublicProfile(owner) };
    });

    // ---- blocks and reports -----------------------------------------------------------
    app.get('/v1/blocks', { preHandler: requireAuth, schema: { response: { 200: BlockList } } }, async (request) => {
      const { userId } = authOf(request);
      const rows = await db.select().from(blocks).where(eq(blocks.blockerId, userId));
      const profiles = await publicProfiles(rows.map((r) => r.blockedId));
      return {
        items: rows
          .map((r) => {
            const user = profiles.get(r.blockedId);
            return user ? { user, createdAt: r.createdAt.toISOString() } : null;
          })
          .filter((x): x is NonNullable<typeof x> => x !== null),
      };
    });

    app.post('/v1/blocks', { preHandler: requireAuth, schema: { body: BlockCreate, response: { 200: Ok } } }, async (request) => {
      const { userId } = authOf(request);
      const other = request.body.userId;
      if (other === userId) throw errors.badRequest('cannot_block_self');
      if (!(await activeUser(other))) throw errors.notFound('user_not_found');
      await blockUser(userId, other);
      return { ok: true as const };
    });

    app.delete('/v1/blocks/:userId', { preHandler: requireAuth, schema: { params: UserIdParams, response: { 200: Ok } } }, async (request) => {
      const { userId } = authOf(request);
      await db.delete(blocks).where(and(eq(blocks.blockerId, userId), eq(blocks.blockedId, request.params.userId)));
      invalidate({ userIds: [userId] }, [['blocks'], ['users', request.params.userId]]);
      return { ok: true as const };
    });

    app.post('/v1/abuse-reports', { preHandler: requireAuth, schema: { body: AbuseReportCreate, response: { 201: z.object({ id: z.string() }) } } }, async (request, reply) => {
      const { userId } = authOf(request);
      rateLimit(`abuse-report:${userId}`, 20, 86_400_000);
      const body = request.body;
      if (body.targetType === 'user') {
        if (body.targetId === userId) throw errors.badRequest('cannot_report_self');
        if (!(await activeUser(body.targetId))) throw errors.notFound('user_not_found');
      }
      const [row] = await db
        .insert(abuseReports)
        .values({ reporterId: userId, targetType: body.targetType, targetId: body.targetId, reason: body.reason, detail: body.detail ?? null })
        .returning({ id: abuseReports.id });
      if (!row) throw new Error('report insert failed');
      if (body.block && body.targetType === 'user') await blockUser(userId, body.targetId);
      request.log.info({ reportId: row.id, targetType: body.targetType }, 'abuse_report_created');
      return reply.status(201).send({ id: row.id });
    });

    // ---- privacy ------------------------------------------------------------------------
    app.get('/v1/social/privacy', { preHandler: requireAuth, schema: { response: { 200: SocialPrivacy } } }, async (request) => {
      const user = await activeUser(authOf(request).userId);
      if (!user) throw errors.notFound('user_not_found');
      return socialPrivacy(user.privacy);
    });

    app.patch('/v1/social/privacy', { preHandler: requireAuth, schema: { body: SocialPrivacyPatch, response: { 200: SocialPrivacy } } }, async (request) => {
      const { userId } = authOf(request);
      const patch = Object.fromEntries(Object.entries(request.body).filter(([, v]) => v !== undefined));
      const next = await db.transaction(async (tx) => {
        const [row] = await tx.select({ privacy: users.privacy }).from(users).where(eq(users.id, userId)).limit(1);
        if (!row) throw errors.notFound('user_not_found');
        const merged = { ...fullPrivacy(row.privacy), ...patch };
        await tx.update(users).set({ privacy: merged }).where(eq(users.id, userId));
        return merged;
      });
      return socialPrivacy(next);
    });
  },
});

/** Block: ends the friendship and any pending request between the two (the blocked user is not told). */
export async function blockUser(blockerId: string, blockedId: string): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.insert(blocks).values({ blockerId, blockedId }).onConflictDoNothing();
    await tx
      .update(friendships)
      .set({ status: sql`case when ${friendships.status} = 'accepted' then 'removed' else 'cancelled' end`, updatedAt: new Date() })
      .where(and(eq(friendships.pairKey, friendshipPairKey(blockerId, blockedId)), or(eq(friendships.status, 'accepted'), eq(friendships.status, 'pending'))));
  });
  invalidate({ userIds: [blockerId] }, [...FRIEND_KEYS, ['blocks']]);
  invalidate({ userIds: [blockedId] }, FRIEND_KEYS);
}
