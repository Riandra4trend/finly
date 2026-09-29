// Social helpers shared by the friends, circles, invites and discovery modules:
// privacy settings, relationships, the circle-add rule and a small in-memory
// rate limiter (single API process in the MVP).
import { blocks, circleMembers, DEFAULT_PRIVACY, friendships, friendshipPairKey, users, type UserPrivacy } from '@finly/db';
import type { Relationship, SocialPrivacy } from '@finly/validation';
import { and, eq, inArray, isNull, or } from 'drizzle-orm';
import { isBlockedEitherWay } from '../../core/access.ts';
import { config } from '../../core/context.ts';
import { db, type DbOrTx } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';

export function fullPrivacy(value: Partial<UserPrivacy> | null | undefined): UserPrivacy {
  return { ...DEFAULT_PRIVACY, ...(value ?? {}) };
}

export function socialPrivacy(value: Partial<UserPrivacy> | null | undefined): SocialPrivacy {
  const p = fullPrivacy(value);
  return { findableByPhone: p.findableByPhone, findableByUsername: p.findableByUsername, circleInvitePolicy: p.circleInvitePolicy };
}

export async function privacyOf(userId: string, executor: DbOrTx = db): Promise<UserPrivacy> {
  const [row] = await executor.select({ privacy: users.privacy }).from(users).where(eq(users.id, userId)).limit(1);
  return fullPrivacy(row?.privacy);
}

/** Active (not deleted) user row, or null. */
export async function activeUser(userId: string, executor: DbOrTx = db) {
  const [row] = await executor
    .select()
    .from(users)
    .where(and(eq(users.id, userId), isNull(users.deletedAt)))
    .limit(1);
  return row ?? null;
}

export type FriendshipRow = typeof friendships.$inferSelect;

export async function friendshipOf(a: string, b: string, executor: DbOrTx = db): Promise<FriendshipRow | null> {
  const [row] = await executor.select().from(friendships).where(eq(friendships.pairKey, friendshipPairKey(a, b))).limit(1);
  return row ?? null;
}

export async function hasBlocked(blockerId: string, blockedId: string, executor: DbOrTx = db): Promise<boolean> {
  const [row] = await executor
    .select({ id: blocks.id })
    .from(blocks)
    .where(and(eq(blocks.blockerId, blockerId), eq(blocks.blockedId, blockedId)))
    .limit(1);
  return Boolean(row);
}

/** How `otherIds` relate to the viewer (one query per table, not per user). */
export async function relationships(viewerId: string, otherIds: readonly string[], executor: DbOrTx = db): Promise<Map<string, Relationship>> {
  const ids = [...new Set(otherIds)].filter((id) => id !== viewerId);
  const out = new Map<string, Relationship>();
  if (otherIds.includes(viewerId)) out.set(viewerId, 'self');
  if (ids.length === 0) return out;
  const blocked = await executor
    .select({ id: blocks.blockedId })
    .from(blocks)
    .where(and(eq(blocks.blockerId, viewerId), inArray(blocks.blockedId, ids)));
  const blockedSet = new Set(blocked.map((b) => b.id));
  const rows = await executor
    .select()
    .from(friendships)
    .where(inArray(friendships.pairKey, ids.map((id) => friendshipPairKey(viewerId, id))));
  const byPair = new Map(rows.map((r) => [r.pairKey, r]));
  for (const id of ids) {
    if (blockedSet.has(id)) {
      out.set(id, 'blocked');
      continue;
    }
    const f = byPair.get(friendshipPairKey(viewerId, id));
    if (f?.status === 'accepted') out.set(id, 'friend');
    else if (f?.status === 'pending') out.set(id, f.requesterId === viewerId ? 'request_sent' : 'request_received');
    else out.set(id, 'none');
  }
  return out;
}

export async function relationshipOf(viewerId: string, otherId: string, executor: DbOrTx = db): Promise<Relationship> {
  return (await relationships(viewerId, [otherId], executor)).get(otherId) ?? 'none';
}

/** True when the two users are active members of at least one common circle. */
export async function shareActiveCircle(a: string, b: string, executor: DbOrTx = db): Promise<boolean> {
  const mine = executor
    .select({ circleId: circleMembers.circleId })
    .from(circleMembers)
    .where(and(eq(circleMembers.userId, a), eq(circleMembers.status, 'active')));
  const [row] = await executor
    .select({ circleId: circleMembers.circleId })
    .from(circleMembers)
    .where(and(eq(circleMembers.userId, b), eq(circleMembers.status, 'active'), inArray(circleMembers.circleId, mine)))
    .limit(1);
  return Boolean(row);
}

/**
 * F2: may `actorId` add `targetId` to a circle directly? Never when either
 * blocked the other; otherwise per the target's "who can add me" setting
 * (default: friends only).
 */
export async function canAddToCircle(actorId: string, targetId: string, executor: DbOrTx = db): Promise<boolean> {
  if (actorId === targetId) return false;
  if (await isBlockedEitherWay(actorId, targetId, executor)) return false;
  const target = await activeUser(targetId, executor);
  if (!target) return false;
  const policy = fullPrivacy(target.privacy).circleInvitePolicy;
  if (policy === 'anyone') return true;
  const f = await friendshipOf(actorId, targetId, executor);
  return f?.status === 'accepted';
}

/** Ids of users the viewer blocked or who blocked the viewer. */
export async function blockedEitherWayIds(viewerId: string, executor: DbOrTx = db): Promise<Set<string>> {
  const rows = await executor
    .select({ blockerId: blocks.blockerId, blockedId: blocks.blockedId })
    .from(blocks)
    .where(or(eq(blocks.blockerId, viewerId), eq(blocks.blockedId, viewerId)));
  return new Set(rows.map((r) => (r.blockerId === viewerId ? r.blockedId : r.blockerId)));
}

// ---- links --------------------------------------------------------------------------

const APP_SCHEME = 'finly://';

export function appUrl(path: string): string {
  return `${config().PUBLIC_APP_URL.replace(/\/+$/, '')}${path}`;
}

export function deepLink(path: string): string {
  return `${APP_SCHEME}${path.replace(/^\/+/, '')}`;
}

// ---- rate limiting (in memory; one API process in the MVP) ---------------------------

interface Bucket {
  count: number;
  resetAt: number;
}
const buckets = new Map<string, Bucket>();

/** Counts `cost` against key within a fixed window; throws 429 rate_limited when over the limit. */
export function rateLimit(key: string, limit: number, windowMs: number, cost = 1): { remaining: number } {
  const now = Date.now();
  let bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + windowMs };
    buckets.set(key, bucket);
  }
  if (bucket.count + cost > limit) {
    throw errors.tooMany('rate_limited', Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)));
  }
  bucket.count += cost;
  if (buckets.size > 50_000) {
    for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
  }
  return { remaining: limit - bucket.count };
}

/** Remaining allowance without consuming it. */
export function rateRemaining(key: string, limit: number): number {
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= Date.now()) return limit;
  return Math.max(0, limit - bucket.count);
}

/** Test hook. */
export function resetRateLimits(): void {
  buckets.clear();
}
