// Social: friendships, blocks, abuse reports, friend invite links (F2 friends; chat is out of MVP scope).
import { index, integer, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { createdAt, pk, ts, updatedAt } from './_columns.ts';
import { users } from './identity.ts';

export type FriendshipStatus = 'pending' | 'accepted' | 'declined' | 'cancelled' | 'removed';

export const friendships = pgTable(
  'friendships',
  {
    id: pk(),
    requesterId: uuid('requester_id')
      .notNull()
      .references(() => users.id),
    addresseeId: uuid('addressee_id')
      .notNull()
      .references(() => users.id),
    /** The two user ids sorted and joined with ":"; one row per pair. */
    pairKey: text('pair_key').notNull(),
    status: text('status').$type<FriendshipStatus>().notNull().default('pending'),
    respondedAt: ts('responded_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('friendships_pair_key').on(t.pairKey),
    index('friendships_requester_idx').on(t.requesterId, t.status),
    index('friendships_addressee_idx').on(t.addresseeId, t.status),
  ],
);

export function friendshipPairKey(a: string, b: string): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

export const blocks = pgTable(
  'blocks',
  {
    id: pk(),
    blockerId: uuid('blocker_id')
      .notNull()
      .references(() => users.id),
    blockedId: uuid('blocked_id')
      .notNull()
      .references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('blocks_pair_key').on(t.blockerId, t.blockedId), index('blocks_blocked_idx').on(t.blockedId)],
);

export const abuseReports = pgTable('abuse_reports', {
  id: pk(),
  reporterId: uuid('reporter_id')
    .notNull()
    .references(() => users.id),
  targetType: text('target_type').$type<'user' | 'circle' | 'bill'>().notNull(),
  targetId: uuid('target_id').notNull(),
  reason: text('reason').notNull(),
  detail: text('detail'),
  status: text('status').$type<'open' | 'reviewed' | 'closed'>().notNull().default('open'),
  createdAt: createdAt(),
});

/** "Add me" links and QR codes (bearer token stored as a SHA-256 hash). */
export const friendInviteLinks = pgTable(
  'friend_invite_links',
  {
    id: pk(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    tokenHash: text('token_hash').notNull(),
    uses: integer('uses').notNull().default(0),
    expiresAt: ts('expires_at'),
    revokedAt: ts('revoked_at'),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('friend_invite_links_token_key').on(t.tokenHash)],
);
