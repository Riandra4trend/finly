// Circles (F7): circles, members, invites, debt simplifications.
import type { CircleRole, CircleMemberStatus, CircleSettings, CircleType } from '@finly/validation';
import { DEFAULT_CIRCLE_SETTINGS } from '@finly/validation';
import { boolean, index, integer, jsonb, pgTable, primaryKey, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { createdAt, pk, ts, updatedAt, version } from './_columns.ts';
import { users } from './identity.ts';

export const circles = pgTable(
  'circles',
  {
    id: pk(),
    name: text('name').notNull(),
    emoji: text('emoji'),
    photoFileId: uuid('photo_file_id'),
    type: text('type').$type<CircleType>().notNull().default('friends'),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => users.id),
    /** Validated with CircleSettings from @finly/validation. */
    settings: jsonb('settings').$type<CircleSettings>().notNull().default(DEFAULT_CIRCLE_SETTINGS),
    /** Join requests through links need approval. */
    requiresApproval: boolean('requires_approval').notNull().default(false),
    isDemo: boolean('is_demo').notNull().default(false),
    version: version(),
    archivedAt: ts('archived_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('circles_owner_idx').on(t.ownerId)],
);

export const circleMembers = pgTable(
  'circle_members',
  {
    circleId: uuid('circle_id')
      .notNull()
      .references(() => circles.id),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    role: text('role').$type<CircleRole>().notNull().default('member'),
    /** "left" members stay visible as "Sudah keluar" on open bills (F7). */
    status: text('status').$type<CircleMemberStatus>().notNull().default('active'),
    invitedBy: uuid('invited_by').references(() => users.id),
    joinedAt: ts('joined_at'),
    leftAt: ts('left_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [primaryKey({ columns: [t.circleId, t.userId] }), index('circle_members_user_idx').on(t.userId, t.status)],
);

export const circleInvites = pgTable(
  'circle_invites',
  {
    id: pk(),
    circleId: uuid('circle_id')
      .notNull()
      .references(() => circles.id),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    /** SHA-256 of the 256-bit bearer token used in /i/<token>. */
    tokenHash: text('token_hash').notNull(),
    expiresAt: ts('expires_at'),
    maxUses: integer('max_uses'),
    uses: integer('uses').notNull().default(0),
    requiresApproval: boolean('requires_approval').notNull().default(false),
    revokedAt: ts('revoked_at'),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('circle_invites_token_key').on(t.tokenHash), index('circle_invites_circle_idx').on(t.circleId)],
);

export interface SimplificationTransfer {
  fromUserId: string;
  toUserId: string;
  amountMinor: number;
}

export const debtSimplifications = pgTable('debt_simplifications', {
  id: pk(),
  circleId: uuid('circle_id')
    .notNull()
    .references(() => circles.id),
  currency: text('currency').notNull().default('IDR'),
  createdBy: uuid('created_by')
    .notNull()
    .references(() => users.id),
  before: jsonb('before').$type<SimplificationTransfer[]>().notNull(),
  after: jsonb('after').$type<SimplificationTransfer[]>().notNull(),
  appliedAt: ts('applied_at'),
  createdAt: createdAt(),
});
