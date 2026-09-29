// Friends, circles, invites, contact discovery and push tokens (F2 friends, F7).
// Shared by the API (social stream modules) and the app.
import { z } from 'zod';
import { PublicProfile } from './auth.ts';
import { CircleMemberStatus, CircleRole, CircleSettings, CircleSettingsPatch, CircleType } from './circles.ts';
import { Id, IsoDateTime, Username } from './common.ts';
import { ActivityItem } from './notifications.ts';

// ---- privacy ------------------------------------------------------------------------

/** F2 privacy: who can find me and who can add me to circles (default friends only). */
export const SocialPrivacy = z.object({
  findableByPhone: z.boolean(),
  findableByUsername: z.boolean(),
  circleInvitePolicy: z.enum(['friends', 'anyone']),
});
export type SocialPrivacy = z.infer<typeof SocialPrivacy>;
export const SocialPrivacyPatch = SocialPrivacy.partial();
export type SocialPrivacyPatch = z.infer<typeof SocialPrivacyPatch>;

// ---- users and friends --------------------------------------------------------------

export const Relationship = z.enum(['self', 'none', 'friend', 'request_sent', 'request_received', 'blocked']);
export type Relationship = z.infer<typeof Relationship>;

/** Another user as seen by the viewer (never phone, email or balances). */
export const UserCard = PublicProfile.extend({ relationship: Relationship });
export type UserCard = z.infer<typeof UserCard>;

export const UsernameParams = z.object({ username: Username });
export const UserIdParams = z.object({ userId: Id });

export const FriendItem = z.object({ user: PublicProfile, since: IsoDateTime });
export type FriendItem = z.infer<typeof FriendItem>;
export const FriendList = z.object({ items: z.array(FriendItem) });
export type FriendList = z.infer<typeof FriendList>;

export const FriendRequestItem = z.object({
  id: Id,
  direction: z.enum(['incoming', 'outgoing']),
  user: PublicProfile,
  createdAt: IsoDateTime,
});
export type FriendRequestItem = z.infer<typeof FriendRequestItem>;
export const FriendRequestList = z.object({ incoming: z.array(FriendRequestItem), outgoing: z.array(FriendRequestItem) });
export type FriendRequestList = z.infer<typeof FriendRequestList>;

/** POST /v1/friend-requests: by user id (from a profile, circle or contact match) or by username. */
export const FriendRequestCreate = z.union([z.object({ userId: Id }), z.object({ username: Username })]);
export type FriendRequestCreate = z.infer<typeof FriendRequestCreate>;

/** "pending" after sending; "accepted" when the other user had already asked (or a friend link was used). */
export const FriendRequestResult = z.object({
  id: Id,
  status: z.enum(['pending', 'accepted']),
  user: PublicProfile,
});
export type FriendRequestResult = z.infer<typeof FriendRequestResult>;

/** "Add me" link and QR code: the token is returned once. */
export const FriendLinkCreated = z.object({ token: z.string(), url: z.string(), deepLink: z.string(), expiresAt: IsoDateTime });
export type FriendLinkCreated = z.infer<typeof FriendLinkCreated>;

export const TokenInput = z.object({ token: z.string().trim().min(16).max(200) });
export type TokenInput = z.infer<typeof TokenInput>;

export const FriendLinkPreview = z.object({ user: UserCard });
export type FriendLinkPreview = z.infer<typeof FriendLinkPreview>;

// ---- blocks and reports -------------------------------------------------------------

export const BlockCreate = z.object({ userId: Id });
export const BlockItem = z.object({ user: PublicProfile, createdAt: IsoDateTime });
export type BlockItem = z.infer<typeof BlockItem>;
export const BlockList = z.object({ items: z.array(BlockItem) });
export type BlockList = z.infer<typeof BlockList>;

export const ReportReason = z.enum(['spam', 'harassment', 'fraud', 'impersonation', 'other']);
export type ReportReason = z.infer<typeof ReportReason>;
export const AbuseReportCreate = z.object({
  targetType: z.enum(['user', 'circle']),
  targetId: Id,
  reason: ReportReason,
  detail: z.string().trim().max(1000).optional(),
  /** Also block the reported user. */
  block: z.boolean().optional(),
});
export type AbuseReportCreate = z.infer<typeof AbuseReportCreate>;

// ---- contact discovery --------------------------------------------------------------

export const CONTACT_DISCOVERY_LIMITS = { perRequest: 20, perDay: 100 } as const;

/**
 * POST /v1/contact-discovery/matches. Numbers are normalized to E.164 on the
 * device; the server matches them with keyed hashes (HMAC) and never stores or
 * logs them (ADR-044).
 */
export const ContactMatchRequest = z.object({
  phones: z.array(z.string().trim().min(8).max(20)).min(1).max(CONTACT_DISCOVERY_LIMITS.perRequest),
});
export type ContactMatchRequest = z.infer<typeof ContactMatchRequest>;
export const ContactMatchResult = z.object({
  matches: z.array(z.object({ phone: z.string(), user: UserCard })),
  remainingToday: z.number().int(),
});
export type ContactMatchResult = z.infer<typeof ContactMatchResult>;
export const ContactDiscoveryStatus = z.object({ consented: z.boolean(), remainingToday: z.number().int() });
export type ContactDiscoveryStatus = z.infer<typeof ContactDiscoveryStatus>;

// ---- circles ------------------------------------------------------------------------

export const CircleName = z.string().trim().min(1).max(60);
export const CircleEmoji = z.string().trim().min(1).max(16);

export const CircleSummary = z.object({
  id: Id,
  name: z.string(),
  emoji: z.string().nullable(),
  photoFileId: Id.nullable(),
  photoUrl: z.string().nullable(),
  type: CircleType,
  myRole: CircleRole,
  memberCount: z.number().int(),
  requiresApproval: z.boolean(),
  settings: CircleSettings,
  isArchived: z.boolean(),
  version: z.number().int(),
  createdAt: IsoDateTime,
});
export type CircleSummary = z.infer<typeof CircleSummary>;
export const CircleList = z.object({ items: z.array(CircleSummary) });
export type CircleList = z.infer<typeof CircleList>;

export const CircleMemberItem = z.object({
  user: PublicProfile,
  role: CircleRole,
  status: CircleMemberStatus,
  joinedAt: IsoDateTime.nullable(),
  leftAt: IsoDateTime.nullable(),
  /** Members who left or were removed while obligations are still open ("Sudah keluar"). */
  hasOpenObligations: z.boolean(),
});
export type CircleMemberItem = z.infer<typeof CircleMemberItem>;
export const CircleMemberList = z.object({ items: z.array(CircleMemberItem) });
export type CircleMemberList = z.infer<typeof CircleMemberList>;

export const CircleDetail = CircleSummary.extend({
  ownerId: Id,
  pendingCount: z.number().int(),
  openObligationCount: z.number().int(),
});
export type CircleDetail = z.infer<typeof CircleDetail>;

export const CircleCreate = z.object({
  name: CircleName,
  emoji: CircleEmoji.nullable().optional(),
  photoFileId: Id.nullable().optional(),
  type: CircleType.default('friends'),
  settings: CircleSettingsPatch.optional(),
  requiresApproval: z.boolean().optional(),
  /** Friends to add directly (subject to their circle-add setting and blocks). */
  memberIds: z.array(Id).max(50).optional(),
});
export type CircleCreate = z.input<typeof CircleCreate>;

export const CircleUpdate = z.object({
  name: CircleName.optional(),
  emoji: CircleEmoji.nullable().optional(),
  photoFileId: Id.nullable().optional(),
  type: CircleType.optional(),
  requiresApproval: z.boolean().optional(),
  settings: CircleSettingsPatch.optional(),
  /** Optimistic concurrency: 409 version_conflict when stale. */
  expectedVersion: z.number().int().optional(),
});
export type CircleUpdate = z.infer<typeof CircleUpdate>;

export const SkippedMember = z.object({ userId: Id, reason: z.enum(['not_allowed', 'already_member', 'not_found']) });
export const CircleMembersAdd = z.object({ userIds: z.array(Id).min(1).max(50) });
export type CircleMembersAdd = z.infer<typeof CircleMembersAdd>;
export const CircleMembersAddResult = z.object({ added: z.array(PublicProfile), skipped: z.array(SkippedMember) });
export type CircleMembersAddResult = z.infer<typeof CircleMembersAddResult>;

export const CircleCreated = CircleDetail.extend({ skipped: z.array(SkippedMember) });
export type CircleCreated = z.infer<typeof CircleCreated>;

export const MemberRoleChange = z.object({ role: z.enum(['admin', 'member']) });
export const OwnershipTransfer = z.object({ userId: Id });
export const CircleMemberParams = z.object({ id: Id, userId: Id });

/** A feed row with the actor and, when data.userId is set, the member it is about. */
export const CircleActivityItem = ActivityItem.extend({ actor: PublicProfile.nullable(), subject: PublicProfile.nullable() });
export type CircleActivityItem = z.infer<typeof CircleActivityItem>;
export const CircleActivityPage = z.object({ items: z.array(CircleActivityItem), nextCursor: z.string().nullable() });
export type CircleActivityPage = z.infer<typeof CircleActivityPage>;

// ---- circle invites -----------------------------------------------------------------

export const INVITE_LIMITS = { maxExpiryHours: 720, defaultExpiryHours: 168, maxUses: 100 } as const;

export const CircleInviteCreate = z.object({
  expiresInHours: z.number().int().min(1).max(INVITE_LIMITS.maxExpiryHours).default(INVITE_LIMITS.defaultExpiryHours),
  maxUses: z.number().int().min(1).max(INVITE_LIMITS.maxUses).default(10),
  requiresApproval: z.boolean().default(false),
});
export type CircleInviteCreate = z.input<typeof CircleInviteCreate>;

export const CircleInviteItem = z.object({
  id: Id,
  createdBy: PublicProfile.nullable(),
  expiresAt: IsoDateTime.nullable(),
  maxUses: z.number().int().nullable(),
  uses: z.number().int(),
  requiresApproval: z.boolean(),
  revokedAt: IsoDateTime.nullable(),
  status: z.enum(['active', 'expired', 'exhausted', 'revoked']),
  createdAt: IsoDateTime,
});
export type CircleInviteItem = z.infer<typeof CircleInviteItem>;
export const CircleInviteList = z.object({ items: z.array(CircleInviteItem) });
export type CircleInviteList = z.infer<typeof CircleInviteList>;

/** The token is returned only here, once. */
export const CircleInviteCreated = z.object({ invite: CircleInviteItem, token: z.string(), url: z.string(), deepLink: z.string() });
export type CircleInviteCreated = z.infer<typeof CircleInviteCreated>;

export const CircleInvitePreview = z.object({
  circleId: Id,
  circleName: z.string(),
  emoji: z.string().nullable(),
  type: CircleType,
  memberCount: z.number().int(),
  requiresApproval: z.boolean(),
  /** Only when the caller is signed in. */
  alreadyMember: z.boolean().nullable(),
});
export type CircleInvitePreview = z.infer<typeof CircleInvitePreview>;

export const CircleInviteRedeemResult = z.object({
  status: z.enum(['joined', 'pending', 'already_member']),
  circleId: Id,
  circleName: z.string(),
});
export type CircleInviteRedeemResult = z.infer<typeof CircleInviteRedeemResult>;

// ---- push tokens --------------------------------------------------------------------

export const PushTokenInput = z.object({
  provider: z.literal('expo'),
  token: z
    .string()
    .trim()
    .regex(/^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\]$/, 'invalid_push_token'),
});
export type PushTokenInput = z.infer<typeof PushTokenInput>;
