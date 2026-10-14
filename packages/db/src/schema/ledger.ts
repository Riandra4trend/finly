// Accounts, categories and the double-entry ledger (SPEC §5, F10, F11; DATA_MODEL 3.4-3.5).
// Balances are never stored: they are sums of posted journal lines.
import type { CategoryKind, EntryKind, EntryStatus, JournalSource } from '@finly/domain';
import type { LedgerSubtype, LedgerType } from '@finly/validation';
import { sql } from 'drizzle-orm';
import { boolean, doublePrecision, index, integer, pgTable, smallint, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { createdAt, minor, pk, ts, updatedAt, version } from './_columns.ts';
import { users } from './identity.ts';

export const categories = pgTable(
  'categories',
  {
    id: pk(),
    /** NULL for the default categories every user shares; set for a user's own categories. */
    ownerUserId: uuid('owner_user_id').references(() => users.id),
    /** Stable code for defaults (for example "makan_di_luar"); user categories get a generated code. */
    code: text('code').notNull(),
    kind: text('kind').$type<CategoryKind>().notNull(),
    nameId: text('name_id').notNull(),
    nameEn: text('name_en').notNull(),
    parentId: uuid('parent_id'),
    icon: text('icon').notNull().default('dots'),
    color: text('color').notNull().default('#9E9E9E'),
    sortOrder: integer('sort_order').notNull().default(0),
    archivedAt: ts('archived_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('categories_default_code_key')
      .on(t.code)
      .where(sql`${t.ownerUserId} IS NULL`),
    uniqueIndex('categories_owner_code_key')
      .on(t.ownerUserId, t.code)
      .where(sql`${t.ownerUserId} IS NOT NULL`),
  ],
);

/** A person in one user's books: a Finly user, a bill guest, or a named person. */
export const counterparties = pgTable(
  'counterparties',
  {
    id: pk(),
    ownerUserId: uuid('owner_user_id')
      .notNull()
      .references(() => users.id),
    kind: text('kind').$type<'user' | 'guest' | 'named'>().notNull(),
    linkedUserId: uuid('linked_user_id').references(() => users.id),
    billParticipantId: uuid('bill_participant_id'),
    nameSnapshot: text('name_snapshot').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('counterparties_owner_user_key')
      .on(t.ownerUserId, t.linkedUserId)
      .where(sql`${t.linkedUserId} IS NOT NULL`),
    uniqueIndex('counterparties_owner_guest_key')
      .on(t.ownerUserId, t.billParticipantId)
      .where(sql`${t.billParticipantId} IS NOT NULL`),
  ],
);

export const ledgerAccounts = pgTable(
  'ledger_accounts',
  {
    id: pk(),
    ownerUserId: uuid('owner_user_id')
      .notNull()
      .references(() => users.id),
    type: text('type').$type<LedgerType>().notNull(),
    subtype: text('subtype').$type<LedgerSubtype>().notNull(),
    /** User-facing name; NULL for system accounts (derived from the counterparty or category). */
    name: text('name'),
    currency: text('currency').notNull().default('IDR'),
    /** Bank or e-wallet from the registry. */
    registryEntryId: uuid('registry_entry_id'),
    /** For example the last 4 digits, used by capture account mapping. */
    accountHint: text('account_hint'),
    counterpartyId: uuid('counterparty_id').references(() => counterparties.id),
    categoryId: uuid('category_id').references(() => categories.id),
    creditLimitMinor: minor('credit_limit_minor'),
    statementDay: smallint('statement_day'),
    dueDay: smallint('due_day'),
    /** Accounts the posting code creates (receivable, payable, category, opening balance). */
    isSystem: boolean('is_system').notNull().default(false),
    color: text('color'),
    icon: text('icon'),
    /** The user's label for what the account is for ("Rekening Utama", "Tabungan"). */
    purpose: text('purpose'),
    sortOrder: integer('sort_order').notNull().default(0),
    version: version(),
    archivedAt: ts('archived_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('ledger_accounts_owner_idx').on(t.ownerUserId, t.subtype),
    uniqueIndex('ledger_accounts_counterparty_key')
      .on(t.ownerUserId, t.subtype, t.counterpartyId, t.currency)
      .where(sql`${t.subtype} IN ('receivable', 'payable')`),
    uniqueIndex('ledger_accounts_category_key')
      .on(t.ownerUserId, t.categoryId, t.currency)
      .where(sql`${t.subtype} = 'category'`),
    uniqueIndex('ledger_accounts_opening_key')
      .on(t.ownerUserId, t.currency)
      .where(sql`${t.subtype} = 'opening_balance'`),
  ],
);

export const journalEntries = pgTable(
  'journal_entries',
  {
    id: pk(),
    ownerUserId: uuid('owner_user_id')
      .notNull()
      .references(() => users.id),
    kind: text('kind').$type<EntryKind>().notNull().default('standard'),
    status: text('status').$type<EntryStatus>().notNull(),
    source: text('source').$type<JournalSource>().notNull(),
    occurredAt: ts('occurred_at').notNull(),
    postedAt: ts('posted_at'),
    voidedAt: ts('voided_at'),
    voidReason: text('void_reason').$type<'reversed' | 'ignored' | 'superseded'>(),
    description: text('description').notNull(),
    /** Annotation columns (may change after posting, ADR-058). */
    note: text('note'),
    merchant: text('merchant'),
    /** Display category of the entry (the category line's category), for lists and filters. */
    categoryId: uuid('category_id'),
    tags: text('tags')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    attachmentFileId: uuid('attachment_file_id'),
    /** Optional payment location (annotation, ADR-079): device coordinates with permission, or a place typed by hand. */
    locationLat: doublePrecision('location_lat'),
    locationLng: doublePrecision('location_lng'),
    locationName: text('location_name'),
    locationAddress: text('location_address'),
    locationSource: text('location_source').$type<'device' | 'manual'>(),
    billId: uuid('bill_id'),
    settlementId: uuid('settlement_id'),
    obligationId: uuid('obligation_id'),
    debtSimplificationId: uuid('debt_simplification_id'),
    reversesEntryId: uuid('reverses_entry_id'),
    adjustsEntryId: uuid('adjusts_entry_id'),
    supersedesEntryId: uuid('supersedes_entry_id'),
    refundOfEntryId: uuid('refund_of_entry_id'),
    /** Client key for user-created entries; `<event>:<source id>:<version>:<user id>` for server postings. */
    idempotencyKey: text('idempotency_key').notNull(),
    createdByUserId: uuid('created_by_user_id'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('journal_entries_idempotency_key').on(t.ownerUserId, t.idempotencyKey),
    uniqueIndex('journal_entries_reverses_key')
      .on(t.reversesEntryId)
      .where(sql`${t.reversesEntryId} IS NOT NULL`),
    index('journal_entries_owner_time_idx').on(t.ownerUserId, t.occurredAt),
    index('journal_entries_owner_status_idx').on(t.ownerUserId, t.status),
    index('journal_entries_bill_idx').on(t.billId),
    index('journal_entries_settlement_idx').on(t.settlementId),
  ],
);

/** Insert-only; a trigger rejects UPDATE and DELETE, and a deferred trigger checks balance per entry. */
export const journalLines = pgTable(
  'journal_lines',
  {
    id: pk(),
    journalEntryId: uuid('journal_entry_id')
      .notNull()
      .references(() => journalEntries.id),
    ownerUserId: uuid('owner_user_id').notNull(),
    ledgerAccountId: uuid('ledger_account_id')
      .notNull()
      .references(() => ledgerAccounts.id),
    /** Debit positive, credit negative, never zero. */
    amountMinor: minor('amount_minor').notNull(),
    currency: text('currency').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('journal_lines_entry_idx').on(t.journalEntryId), index('journal_lines_account_idx').on(t.ledgerAccountId)],
);

/** User rules from corrections (F11): "Selalu kategorikan [merchant] sebagai [kategori]". */
export const categoryRules = pgTable(
  'category_rules',
  {
    id: pk(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    matchField: text('match_field').$type<'merchant' | 'description' | 'counterparty'>().notNull(),
    /** Normalized lowercase text to match (contains). */
    pattern: text('pattern').notNull(),
    direction: text('direction').$type<'out' | 'in'>(),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => categories.id),
    /** Treat matches as own-account transfers instead of spending. */
    isTransfer: boolean('is_transfer').notNull().default(false),
    hits: integer('hits').notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('category_rules_user_idx').on(t.userId)],
);

/** Global merchant directory: raw spellings of one merchant to a normalized name and default category. */
export const merchants = pgTable(
  'merchants',
  {
    id: pk(),
    name: text('name').notNull(),
    normalized: text('normalized').notNull(),
    aliases: text('aliases')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    defaultCategoryCode: text('default_category_code'),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('merchants_normalized_key').on(t.normalized)],
);

/**
 * A user's edits of a default category (F11: defaults are editable): display
 * name, icon, colour, order, or archived. Default rows stay shared; user
 * categories are edited in place.
 */
export const categoryOverrides = pgTable(
  'category_overrides',
  {
    id: pk(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => categories.id),
    nameId: text('name_id'),
    nameEn: text('name_en'),
    icon: text('icon'),
    color: text('color'),
    sortOrder: integer('sort_order'),
    archivedAt: ts('archived_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex('category_overrides_user_category_key').on(t.userId, t.categoryId)],
);
