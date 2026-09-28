// Capture channels (F1 channels, capture-channels stream): received forwarded
// emails, saved CSV column mappings for statement imports, and balance-check
// resolutions. The shared capture tables (sources, inbound addresses,
// forwarding setups, import jobs, channel states) live in capture.ts.
import { sql } from 'drizzle-orm';
import { boolean, index, integer, jsonb, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { createdAt, minor, pk, ts, updatedAt } from './_columns.ts';
import { inboundAddresses } from './capture.ts';
import { users } from './identity.ts';
import { ledgerAccounts } from './ledger.ts';

/** Mail authentication verdicts kept after parsing (no addresses, no content). */
export interface InboundEmailAuth {
  dkim: string;
  spf: string;
  arc: string;
  dmarc: string;
  /** Which check made the mail "verified" (for example "dkim:bank.demo.example"), or null. */
  verifiedBy: string | null;
}

/**
 * A forwarded email from an allowlisted sender domain, accepted for one user.
 * Mail to unknown addresses or from unknown domains is dropped before this
 * table (never stored or logged). The raw MIME is encrypted and purged after
 * rawExpiresAt (7 days by default) by the inbound-email-retention job.
 */
export const inboundEmails = pgTable(
  'inbound_emails',
  {
    id: pk(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    inboundAddressId: uuid('inbound_address_id').references(() => inboundAddresses.id),
    transport: text('transport').$type<'webhook' | 'ses' | 'dev_upload'>().notNull(),
    receivedAt: ts('received_at').notNull(),
    /** Domain of the From address (a registry sender domain). */
    senderDomain: text('sender_domain').notNull(),
    sourceCode: text('source_code'),
    /** DKIM (or ARC-sealed DKIM) passed for the sender domain. Unverified mail is never auto-confirmed. */
    verified: boolean('verified').notNull().default(false),
    auth: jsonb('auth').$type<InboundEmailAuth>().notNull(),
    status: text('status').$type<'parsed' | 'unparsed' | 'ingest_failed'>().notNull(),
    /** sha256 of the Message-ID header: a re-delivered message is processed once. */
    messageKey: text('message_key').notNull(),
    rawEnc: text('raw_enc'),
    rawExpiresAt: ts('raw_expires_at'),
    rawPurgedAt: ts('raw_purged_at'),
    /** Capture batch results for the candidates parsed from this mail ({ clientId, candidateId, status }). */
    results: jsonb('results').$type<{ clientId: string; candidateId: string | null; status: string }[]>().notNull().default([]),
    createdAt: createdAt(),
  },
  (t) => [
    index('inbound_emails_user_idx').on(t.userId, t.receivedAt),
    uniqueIndex('inbound_emails_message_key').on(t.userId, t.messageKey),
    index('inbound_emails_raw_expiry_idx')
      .on(t.rawExpiresAt)
      .where(sql`${t.rawEnc} IS NOT NULL`),
  ],
);

/** CSV column mapping of a statement import, saved per user and bank ("preset"). */
export interface ImportColumnMapping {
  /** Zero-based column indexes. */
  date: number;
  description: number | null;
  /** Either one signed amount column, or separate debit and credit columns. */
  amount: number | null;
  debit: number | null;
  credit: number | null;
  /** Optional column with "DB"/"CR" (or D/K) that gives the direction of `amount`. */
  directionColumn: number | null;
  balance: number | null;
  /** Date layout of the date column. */
  dateFormat: 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD' | 'DD-MM-YYYY' | 'DD MMM YYYY';
  /** Decimal separator used in amounts ("," for "1.250.000,00", "." for "1,250,000.00"). */
  decimalSeparator: ',' | '.';
  /** Rows to skip before the header or data (bank header lines). */
  skipRows: number;
  hasHeader: boolean;
}

export const importPresets = pgTable(
  'import_presets',
  {
    id: pk(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    name: text('name').notNull(),
    /** Registry code of the bank, when chosen (for example "bca"). */
    sourceCode: text('source_code'),
    delimiter: text('delimiter').notNull().default(','),
    mapping: jsonb('mapping').$type<ImportColumnMapping>().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex('import_presets_user_name_key').on(t.userId, t.name)],
);

/**
 * What the user did with a "Saldo tidak cocok" check of a captured balance-after:
 * posted a "Sesuaikan" adjustment, or dismissed it. Mismatches themselves are
 * computed on read from candidates and the ledger.
 */
export const balanceCheckResolutions = pgTable(
  'balance_check_resolutions',
  {
    id: pk(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    /** A capture candidate (or an import job id for a statement's closing balance). */
    subjectId: uuid('subject_id').notNull(),
    subjectKind: text('subject_kind').$type<'candidate' | 'import'>().notNull().default('candidate'),
    ledgerAccountId: uuid('ledger_account_id')
      .notNull()
      .references(() => ledgerAccounts.id),
    action: text('action').$type<'adjusted' | 'dismissed'>().notNull(),
    differenceMinor: minor('difference_minor').notNull(),
    journalEntryId: uuid('journal_entry_id'),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('balance_check_resolutions_subject_key').on(t.userId, t.subjectId)],
);

/** Android listener health reported by the device (one row per user and installation). */
export const androidCaptureDevices = pgTable(
  'android_capture_devices',
  {
    id: pk(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    installationId: text('installation_id').notNull(),
    accessGranted: boolean('access_granted').notNull().default(false),
    listenerConnected: boolean('listener_connected').notNull().default(false),
    /** Low-RAM device on Android 10 or lower: the listener cannot be bound (fact android-10-nls-lowram-rebind). */
    unsupported: boolean('unsupported').notNull().default(false),
    brand: text('brand'),
    sdkInt: integer('sdk_int'),
    lastNotificationAt: ts('last_notification_at'),
    lastSelfTestAt: ts('last_self_test_at'),
    lastSyncAt: ts('last_sync_at'),
    reportedAt: ts('reported_at').notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('android_capture_devices_key').on(t.userId, t.installationId)],
);
