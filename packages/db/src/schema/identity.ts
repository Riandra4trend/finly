// Identity: users, devices, sessions, OTP, PIN, security locks, consents, onboarding (F9).
import { sql } from 'drizzle-orm';
import { boolean, index, integer, jsonb, pgTable, primaryKey, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { createdAt, pk, ts, updatedAt } from './_columns.ts';

export interface UserPrivacy {
  findableByPhone: boolean;
  findableByUsername: boolean;
  /** Who can add me to circles (F2 default: friends only). */
  circleInvitePolicy: 'friends' | 'anyone';
  /** "Mode privasi": hide amounts until tapped. */
  privacyMode: boolean;
}

export const DEFAULT_PRIVACY: UserPrivacy = {
  findableByPhone: true,
  findableByUsername: true,
  circleInvitePolicy: 'friends',
  privacyMode: false,
};

export const users = pgTable(
  'users',
  {
    id: pk(),
    displayName: text('display_name'),
    /** Lowercase, unique, checked live (F9 step 2). */
    username: text('username'),
    /** E.164, unique. Contact data of the user themself; never returned to other users. */
    phone: text('phone'),
    /** Keyed hash of the phone for contact discovery (crypto.blindIndex). */
    phoneBlindIndex: text('phone_blind_index'),
    email: text('email'),
    locale: text('locale').$type<'id' | 'en'>().notNull().default('id'),
    timezone: text('timezone').$type<'Asia/Jakarta' | 'Asia/Makassar' | 'Asia/Jayapura'>().notNull().default('Asia/Jakarta'),
    avatarFileId: uuid('avatar_file_id'),
    onboardingCompleted: boolean('onboarding_completed').notNull().default(false),
    privacy: jsonb('privacy').$type<UserPrivacy>().notNull().default(DEFAULT_PRIVACY),
    /** Seeded DEMO account. */
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: ts('deleted_at'),
  },
  (t) => [
    uniqueIndex('users_username_key').on(t.username),
    uniqueIndex('users_phone_key').on(t.phone),
    uniqueIndex('users_email_key').on(t.email),
    index('users_phone_blind_index_idx').on(t.phoneBlindIndex),
  ],
);

export const devices = pgTable(
  'devices',
  {
    id: pk(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    installationId: text('installation_id').notNull(),
    platform: text('platform').$type<'ios' | 'android' | 'web'>().notNull(),
    name: text('name').notNull(),
    /** Push token (Expo/FCM/APNs/Web Push); optional in the MVP. */
    pushToken: text('push_token'),
    lastSeenAt: ts('last_seen_at'),
    createdAt: createdAt(),
    revokedAt: ts('revoked_at'),
    /** Set for a user's first device, or when another signed-in device approved it with step-up (F9). */
    approvedAt: ts('approved_at'),
    /** SHA-256 of the device-bound secret that biometrics release on this device (step-up with biometrics). */
    biometricKeyHash: text('biometric_key_hash'),
  },
  (t) => [uniqueIndex('devices_user_installation_key').on(t.userId, t.installationId)],
);

export const sessions = pgTable(
  'sessions',
  {
    id: pk(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    deviceId: uuid('device_id').references(() => devices.id),
    /** SHA-256 of the current refresh token. */
    refreshTokenHash: text('refresh_token_hash').notNull(),
    /** SHA-256 of the previous refresh token, to detect reuse after rotation. */
    previousRefreshTokenHash: text('previous_refresh_token_hash'),
    expiresAt: ts('expires_at').notNull(),
    lastUsedAt: ts('last_used_at'),
    createdAt: createdAt(),
    revokedAt: ts('revoked_at'),
    revokeReason: text('revoke_reason'),
  },
  (t) => [uniqueIndex('sessions_refresh_hash_key').on(t.refreshTokenHash), index('sessions_user_idx').on(t.userId)],
);

export const otpChallenges = pgTable(
  'otp_challenges',
  {
    id: pk(),
    channel: text('channel').$type<'phone' | 'email'>().notNull(),
    /** Normalized destination (E.164 or lowercase email). */
    destination: text('destination').notNull(),
    codeHash: text('code_hash').notNull(),
    attempts: integer('attempts').notNull().default(0),
    expiresAt: ts('expires_at').notNull(),
    consumedAt: ts('consumed_at'),
    /** Set when too many wrong codes were entered. */
    lockedAt: ts('locked_at'),
    ip: text('ip'),
    installationId: text('installation_id'),
    createdAt: createdAt(),
    /** 'sign_in' (default) or 'contact_change' (verifying a new phone or email for userId). */
    purpose: text('purpose').$type<'sign_in' | 'contact_change'>().notNull().default('sign_in'),
    /** The signed-in user who asked for a contact-change code. */
    userId: uuid('user_id'),
  },
  (t) => [
    index('otp_destination_idx').on(t.destination, t.createdAt),
    index('otp_ip_idx').on(t.ip, t.createdAt),
    index('otp_installation_idx').on(t.installationId, t.createdAt),
  ],
);

export const pinCredentials = pgTable('pin_credentials', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id),
  /** scrypt hash "salt:hash" (never the PIN). */
  pinHash: text('pin_hash').notNull(),
  failedAttempts: integer('failed_attempts').notNull().default(0),
  lockedUntil: ts('locked_until'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** 24-hour lock of payment-method changes and data export after a contact change (F9). */
export const securityLocks = pgTable(
  'security_locks',
  {
    id: pk(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    reason: text('reason').notNull(),
    lockedUntil: ts('locked_until').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('security_locks_user_idx').on(t.userId, t.lockedUntil)],
);

export const consentRecords = pgTable(
  'consent_records',
  {
    id: pk(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    /** For example "notification_capture", "email_forwarding", "contact_discovery", "terms". */
    purpose: text('purpose').notNull(),
    version: text('version').notNull(),
    grantedAt: ts('granted_at').notNull().defaultNow(),
    withdrawnAt: ts('withdrawn_at'),
  },
  (t) => [index('consent_user_purpose_idx').on(t.userId, t.purpose)],
);

/** Resumable first-run flow (F9). */
export const onboardingStates = pgTable('onboarding_states', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id),
  step: text('step').notNull().default('profile'),
  goals: text('goals')
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  data: jsonb('data').$type<Record<string, unknown>>().notNull().default({}),
  completedAt: ts('completed_at'),
  updatedAt: updatedAt(),
});

export const userSettings = pgTable(
  'user_settings',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    key: text('key').notNull(),
    value: jsonb('value').$type<unknown>().notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.key] })],
);

/** Linked sign-in identities besides phone and email: Sign in with Google or Apple (F9). */
export const userIdentities = pgTable(
  'user_identities',
  {
    id: pk(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    provider: text('provider').$type<'google' | 'apple'>().notNull(),
    /** The provider's stable subject ("sub" claim). */
    subject: text('subject').notNull(),
    /** Email from the identity token (may be an Apple private relay address). */
    email: text('email'),
    isPrivateRelay: boolean('is_private_relay').notNull().default(false),
    createdAt: createdAt(),
    lastUsedAt: ts('last_used_at'),
  },
  (t) => [uniqueIndex('user_identities_provider_subject_key').on(t.provider, t.subject), index('user_identities_user_idx').on(t.userId)],
);

/** Security audit trail (F9): ids and event types only, never PINs, codes, contact values or amounts. */
export const securityEvents = pgTable(
  'security_events',
  {
    id: pk(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    /** For example "pin.set", "pin.too_many_failures", "device.new", "device.revoked", "contact.changed". */
    type: text('type').notNull(),
    deviceId: uuid('device_id'),
    data: jsonb('data').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [index('security_events_user_idx').on(t.userId, t.createdAt)],
);
