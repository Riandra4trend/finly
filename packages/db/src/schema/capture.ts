// Automatic capture (F1): sources, events, candidates, dedupe, links, mappings,
// rules, channel state, inbound email addresses and statement imports.
import type { CaptureCandidateStatus, CaptureChannel, CaptureChannelType, Direction } from '@finly/validation';
import { sql } from 'drizzle-orm';
import { boolean, index, jsonb, pgTable, primaryKey, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { createdAt, minor, pk, ts, updatedAt } from './_columns.ts';
import { files } from './files.ts';
import { users } from './identity.ts';
import { ledgerAccounts } from './ledger.ts';
import { registryEntries } from './payments.ts';

/**
 * Source registry: banks and e-wallets whose notifications or emails Finly reads.
 * Only verified identifiers (docs/research/VERIFIED_FACTS.md) go in
 * androidPackages and emailSenderDomains; everything else stays empty and the
 * source stays disabled for that channel.
 */
export const captureSources = pgTable(
  'capture_sources',
  {
    id: pk(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    kind: text('kind').$type<'bank' | 'ewallet'>().notNull(),
    registryEntryId: uuid('registry_entry_id').references(() => registryEntries.id),
    androidPackages: text('android_packages')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    emailSenderDomains: text('email_sender_domains')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /** Fact ids that verify the identifiers above. */
    verifiedBy: text('verified_by')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    enabled: boolean('enabled').notNull().default(true),
    /** Synthetic DEMO source (development and tests only; never in production). */
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('capture_sources_code_key').on(t.code)],
);

export const captureEvents = pgTable(
  'capture_events',
  {
    id: pk(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    channel: text('channel').$type<CaptureChannel>().notNull(),
    sourceCode: text('source_code'),
    sourcePackage: text('source_package'),
    /** Client id of the candidate that carried this event (idempotency). */
    clientId: uuid('client_id'),
    receivedAt: ts('received_at').notNull(),
    /** Raw text or email, encrypted (crypto.encryptField); deleted after rawExpiresAt. */
    rawEnc: text('raw_enc'),
    rawExpiresAt: ts('raw_expires_at'),
    parserId: text('parser_id'),
    parserVersion: text('parser_version'),
    status: text('status').$type<'accepted' | 'parsed' | 'unparsed' | 'dropped'>().notNull().default('accepted'),
    fileId: uuid('file_id').references(() => files.id),
    createdAt: createdAt(),
  },
  (t) => [
    index('capture_events_user_idx').on(t.userId, t.receivedAt),
    uniqueIndex('capture_events_client_key')
      .on(t.userId, t.clientId)
      .where(sql`${t.clientId} IS NOT NULL`),
  ],
);

export const dedupeGroups = pgTable(
  'dedupe_groups',
  {
    id: pk(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    fingerprint: text('fingerprint').notNull(),
    primaryCandidateId: uuid('primary_candidate_id'),
    createdAt: createdAt(),
  },
  (t) => [index('dedupe_groups_fp_idx').on(t.userId, t.fingerprint)],
);

/** Suggestions attached during enrichment (transfer pair, bill link, settlement match). */
export interface CandidateSuggestion {
  type: 'own_transfer' | 'bill_payment' | 'settlement_match' | 'existing_entry' | 'balance_mismatch';
  [key: string]: unknown;
}

export const captureCandidates = pgTable(
  'capture_candidates',
  {
    id: pk(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    captureEventId: uuid('capture_event_id').references(() => captureEvents.id),
    dedupeGroupId: uuid('dedupe_group_id').references(() => dedupeGroups.id),
    clientId: uuid('client_id'),
    channel: text('channel').$type<CaptureChannel>().notNull(),
    sourceCode: text('source_code'),
    direction: text('direction').$type<Direction>().notNull(),
    amountMinor: minor('amount_minor').notNull(),
    currency: text('currency').notNull().default('IDR'),
    occurredAt: ts('occurred_at').notNull(),
    accountHint: text('account_hint'),
    counterpartyName: text('counterparty_name'),
    merchant: text('merchant'),
    channelType: text('channel_type').$type<CaptureChannelType>(),
    reference: text('reference'),
    balanceAfterMinor: minor('balance_after_minor'),
    feeMinor: minor('fee_minor'),
    confidence: jsonb('confidence').$type<Record<string, number>>().notNull().default({}),
    fingerprint: text('fingerprint').notNull(),
    status: text('status').$type<CaptureCandidateStatus>().notNull().default('pending'),
    /** Mapped account (account mapping) and predicted category. */
    ledgerAccountId: uuid('ledger_account_id').references(() => ledgerAccounts.id),
    categoryId: uuid('category_id'),
    /** Entry created or matched on confirm. */
    journalEntryId: uuid('journal_entry_id'),
    suggestion: jsonb('suggestion').$type<CandidateSuggestion>(),
    /** Unverified sources (for example email without DKIM) are never auto-confirmed. */
    verified: boolean('verified').notNull().default(true),
    reviewedAt: ts('reviewed_at'),
    /** Proposed (or, once confirmed, posted) transaction type. */
    txType: text('tx_type').$type<'expense' | 'income' | 'transfer'>(),
    /** The other account of an own-account transfer (to for money out, from for money in). */
    transferAccountId: uuid('transfer_account_id'),
    /** The matching opposite-direction capture of an own-account transfer. */
    pairCandidateId: uuid('pair_candidate_id'),
    /** How ledgerAccountId was chosen: a remembered mapping, a guess, or the user. */
    accountSource: text('account_source').$type<'mapping' | 'guess' | 'user'>(),
    /** Category predicted at intake (learning compares it with the confirmed one). */
    predictedCategoryId: uuid('predicted_category_id'),
    /** Set when an auto-confirm rule confirmed it. */
    autoConfirmRuleId: uuid('auto_confirm_rule_id'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('capture_candidates_user_status_idx').on(t.userId, t.status, t.occurredAt),
    index('capture_candidates_fp_idx').on(t.userId, t.fingerprint),
    uniqueIndex('capture_candidates_client_key')
      .on(t.userId, t.clientId)
      .where(sql`${t.clientId} IS NOT NULL`),
  ],
);

export const captureLinks = pgTable(
  'capture_links',
  {
    id: pk(),
    journalEntryId: uuid('journal_entry_id').notNull(),
    captureCandidateId: uuid('capture_candidate_id')
      .notNull()
      .references(() => captureCandidates.id),
    linkKind: text('link_kind').$type<'created' | 'matched' | 'converted'>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('capture_links_entry_idx').on(t.journalEntryId), index('capture_links_candidate_idx').on(t.captureCandidateId)],
);

/** Source + account hint -> the user's ledger account ("ask once, then remember"). */
export const accountMappings = pgTable(
  'account_mappings',
  {
    id: pk(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    sourceCode: text('source_code').notNull(),
    accountHint: text('account_hint').notNull().default(''),
    ledgerAccountId: uuid('ledger_account_id')
      .notNull()
      .references(() => ledgerAccounts.id),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('account_mappings_key').on(t.userId, t.sourceCode, t.accountHint)],
);

/** "Always confirm GoPay under Rp 100.000" (F1 item 8). */
export const autoConfirmRules = pgTable(
  'auto_confirm_rules',
  {
    id: pk(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    sourceCode: text('source_code'),
    direction: text('direction').$type<Direction>(),
    maxAmountMinor: minor('max_amount_minor'),
    categoryId: uuid('category_id'),
    enabled: boolean('enabled').notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('auto_confirm_rules_user_idx').on(t.userId)],
);

/** Per-channel pause/resume and health ("last captured") for the transparency screen. */
export const captureChannelStates = pgTable(
  'capture_channel_states',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    channel: text('channel').$type<CaptureChannel>().notNull(),
    paused: boolean('paused').notNull().default(false),
    lastEventAt: ts('last_event_at'),
    lastHealthAt: ts('last_health_at'),
    health: jsonb('health').$type<Record<string, unknown>>().notNull().default({}),
    updatedAt: updatedAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.channel] })],
);

/** Per-user random forwarding address (rotatable). */
export const inboundAddresses = pgTable(
  'inbound_addresses',
  {
    id: pk(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    /** Lowercase base32 local part. */
    localPart: text('local_part').notNull(),
    createdAt: createdAt(),
    revokedAt: ts('revoked_at'),
  },
  (t) => [uniqueIndex('inbound_addresses_local_key').on(t.localPart), index('inbound_addresses_user_idx').on(t.userId)],
);

/** Gmail/Outlook forwarding confirmation detected in the inbound mail (F1 email forwarding). */
export const emailForwardingSetups = pgTable(
  'email_forwarding_setups',
  {
    id: pk(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    provider: text('provider').$type<'gmail' | 'outlook' | 'other'>().notNull(),
    confirmationCode: text('confirmation_code'),
    confirmationLink: text('confirmation_link'),
    status: text('status').$type<'pending' | 'confirmed'>().notNull().default('pending'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('email_forwarding_user_idx').on(t.userId)],
);

export const importJobs = pgTable(
  'import_jobs',
  {
    id: pk(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    fileId: uuid('file_id').references(() => files.id),
    format: text('format').$type<'csv' | 'pdf'>().notNull(),
    status: text('status').$type<'uploaded' | 'previewed' | 'imported' | 'failed' | 'cancelled'>().notNull().default('uploaded'),
    ledgerAccountId: uuid('ledger_account_id').references(() => ledgerAccounts.id),
    sourceCode: text('source_code'),
    preview: jsonb('preview').$type<Record<string, unknown>>(),
    stats: jsonb('stats').$type<Record<string, unknown>>(),
    error: text('error'),
    completedAt: ts('completed_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('import_jobs_user_idx').on(t.userId, t.createdAt)],
);
