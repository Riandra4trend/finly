// Capture channels (F1 channels, F9 step 6, F10 balance check): email
// forwarding, Android notification capture setup and health, e-statement
// imports and "Saldo tidak cocok" balance checks. Shared by API and app.
import { z } from 'zod';
import { AmountMinor, Id, IsoDate, IsoDateTime, PositiveAmountMinor } from './common.ts';
import { CaptureBatchResultItem, CaptureChannel, Direction } from './captures.ts';

// ---------------------------------------------------------------------------
// Email forwarding
// ---------------------------------------------------------------------------

export const InboundEmailStatus = z.enum(['parsed', 'unparsed', 'ingest_failed']);
export type InboundEmailStatus = z.infer<typeof InboundEmailStatus>;

export const InboundEmailItem = z.object({
  id: Id,
  receivedAt: IsoDateTime,
  senderDomain: z.string(),
  sourceCode: z.string().nullable(),
  sourceName: z.string().nullable(),
  /** DKIM (or ARC-sealed DKIM) passed for the sender; unverified mail is never auto-confirmed. */
  verified: z.boolean(),
  status: InboundEmailStatus,
  candidates: z.number().int(),
  rawAvailable: z.boolean(),
});
export type InboundEmailItem = z.infer<typeof InboundEmailItem>;

export const EmailSender = z.object({ sourceCode: z.string(), name: z.string(), domains: z.array(z.string()), isDemo: z.boolean() });
export type EmailSender = z.infer<typeof EmailSender>;

/** GET /v1/capture/email */
export const EmailForwardingView = z.object({
  address: z.string(),
  createdAt: IsoDateTime,
  recent: z.array(InboundEmailItem),
  /** Registry sources with verified (or DEMO) sender domains; mail from anything else is dropped. */
  allowedSenders: z.array(EmailSender),
  retentionDays: z.number().int(),
  /** Gmail forwarding-confirmation detection (flag, off until its sender is verified). */
  confirmationDetection: z.boolean(),
  /** Development upload of .eml files is available. */
  devUpload: z.boolean(),
});
export type EmailForwardingView = z.infer<typeof EmailForwardingView>;

/** GET /v1/capture/email/confirmation */
export const ForwardingConfirmation = z.object({
  provider: z.enum(['gmail', 'outlook', 'other']),
  code: z.string().nullable(),
  /** Only when its host is on the configured allowlist. */
  link: z.string().nullable(),
  detectedAt: IsoDateTime,
  expiresAt: IsoDateTime,
});
export type ForwardingConfirmation = z.infer<typeof ForwardingConfirmation>;

export const InboundEmailOutcome = z.object({
  outcome: z.enum(['accepted', 'duplicate', 'confirmation', 'dropped']),
  reason: z.string().optional(),
  emailId: Id.optional(),
  verified: z.boolean().optional(),
  status: InboundEmailStatus.optional(),
  results: z.array(CaptureBatchResultItem).optional(),
});
export type InboundEmailOutcome = z.infer<typeof InboundEmailOutcome>;

/** POST /v1/capture/email/dev-inbound (development): a raw .eml delivered to the caller's own address. */
export const DevInboundEmailInput = z.object({ raw: z.string().min(1).max(1_000_000) });
export type DevInboundEmailInput = z.infer<typeof DevInboundEmailInput>;

// ---------------------------------------------------------------------------
// Android notification capture
// ---------------------------------------------------------------------------

/** Version of the prominent-disclosure text the user agreed to (bump when the text changes). */
export const NOTIFICATION_CAPTURE_CONSENT_VERSION = '2026-09-29';

export const CaptureConsentInput = z.object({ version: z.string().trim().min(1).max(20) });
export type CaptureConsentInput = z.infer<typeof CaptureConsentInput>;

export const CaptureConsentView = z.object({ purpose: z.string(), version: z.string(), grantedAt: IsoDateTime });
export type CaptureConsentView = z.infer<typeof CaptureConsentView>;

/** PUT /v1/capture/android/health: what the device knows about its listener. */
export const AndroidHealthInput = z.object({
  installationId: z.string().trim().min(8).max(100),
  accessGranted: z.boolean(),
  listenerConnected: z.boolean(),
  /** Low-RAM device on Android 10 or lower: the system never binds the listener. */
  unsupported: z.boolean().default(false),
  brand: z.string().trim().max(40).nullish(),
  sdkInt: z.number().int().min(1).max(100).nullish(),
  lastNotificationAt: IsoDateTime.nullish(),
  lastSelfTestAt: IsoDateTime.nullish(),
  lastSyncAt: IsoDateTime.nullish(),
});
export type AndroidHealthInput = z.infer<typeof AndroidHealthInput>;

export const AndroidDeviceHealth = z.object({
  installationId: z.string(),
  accessGranted: z.boolean(),
  listenerConnected: z.boolean(),
  unsupported: z.boolean(),
  brand: z.string().nullable(),
  sdkInt: z.number().int().nullable(),
  lastNotificationAt: IsoDateTime.nullable(),
  lastSelfTestAt: IsoDateTime.nullable(),
  lastSyncAt: IsoDateTime.nullable(),
  reportedAt: IsoDateTime,
});
export type AndroidDeviceHealth = z.infer<typeof AndroidDeviceHealth>;

/** GET /v1/capture/android/status */
export const AndroidCaptureStatus = z.object({
  consent: CaptureConsentView.nullable(),
  devices: z.array(AndroidDeviceHealth),
  /** Latest candidate captured from a notification ("terakhir tertangkap"). */
  lastCapturedAt: IsoDateTime.nullable(),
  /** Consent given and the latest device report says access is revoked or the listener is not bound. */
  needsAttention: z.boolean(),
});
export type AndroidCaptureStatus = z.infer<typeof AndroidCaptureStatus>;

// ---------------------------------------------------------------------------
// E-statement import (CSV and PDF)
// ---------------------------------------------------------------------------

export const ImportFormat = z.enum(['csv', 'pdf']);
export type ImportFormat = z.infer<typeof ImportFormat>;

export const ImportDateFormat = z.enum(['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD', 'DD-MM-YYYY', 'DD MMM YYYY']);
export type ImportDateFormat = z.infer<typeof ImportDateFormat>;

const ColumnIndex = z.number().int().min(0).max(99);

export const ImportColumnMapping = z
  .object({
    date: ColumnIndex,
    description: ColumnIndex.nullable().default(null),
    amount: ColumnIndex.nullable().default(null),
    debit: ColumnIndex.nullable().default(null),
    credit: ColumnIndex.nullable().default(null),
    directionColumn: ColumnIndex.nullable().default(null),
    balance: ColumnIndex.nullable().default(null),
    dateFormat: ImportDateFormat.default('DD/MM/YYYY'),
    decimalSeparator: z.enum([',', '.']).default(','),
    skipRows: z.number().int().min(0).max(50).default(0),
    hasHeader: z.boolean().default(true),
  })
  .refine((m) => m.amount !== null || m.debit !== null || m.credit !== null, { message: 'mapping_needs_amount', path: ['amount'] });
export type ImportColumnMapping = z.infer<typeof ImportColumnMapping>;
export type ImportColumnMappingInput = z.input<typeof ImportColumnMapping>;

export const CsvDelimiter = z.enum([',', ';', '\t', '|']);
export type CsvDelimiter = z.infer<typeof CsvDelimiter>;

/** POST /v1/imports: the file is uploaded first with POST /v1/files (purpose "import"). */
export const ImportCreateInput = z.object({
  fileId: Id,
  ledgerAccountId: Id,
  sourceCode: z.string().trim().max(40).nullish(),
  presetId: Id.nullish(),
  /** PDF password: used in memory for this request only, never stored or logged. */
  password: z.string().max(128).nullish(),
});
export type ImportCreateInput = z.infer<typeof ImportCreateInput>;

/** PUT /v1/imports/:id/mapping (CSV) */
export const ImportMappingInput = z.object({
  delimiter: CsvDelimiter.optional(),
  mapping: ImportColumnMapping,
  /** Save this mapping as a preset for the next statement of this bank. */
  savePresetAs: z.string().trim().min(1).max(60).nullish(),
});
export type ImportMappingInput = z.input<typeof ImportMappingInput>;

export const ImportRowMatch = z.enum([
  /** Not in the books: will be created. */
  'new',
  /** Already recorded (same account, amount and direction within 2 days): skipped. */
  'existing',
  /** Waiting in the Review Inbox as a captured candidate: skipped (confirm it there). */
  'pending_capture',
  /** Row could not be read (date or amount). */
  'invalid',
]);
export type ImportRowMatch = z.infer<typeof ImportRowMatch>;

export const ImportRow = z.object({
  index: z.number().int(),
  date: IsoDate.nullable(),
  description: z.string(),
  amountMinor: PositiveAmountMinor.nullable(),
  direction: Direction.nullable(),
  balanceAfterMinor: AmountMinor.nullable(),
  match: ImportRowMatch,
  matchedEntryId: Id.nullable(),
  matchedCandidateId: Id.nullable(),
  /** Entry created by the import (after commit). */
  entryId: Id.nullable(),
});
export type ImportRow = z.infer<typeof ImportRow>;

export const ImportStatus = z.enum(['uploaded', 'previewed', 'imported', 'failed', 'cancelled']);
export type ImportStatus = z.infer<typeof ImportStatus>;

export const ImportCounts = z.object({
  total: z.number().int(),
  new: z.number().int(),
  existing: z.number().int(),
  pendingCapture: z.number().int(),
  invalid: z.number().int(),
  created: z.number().int(),
});
export type ImportCounts = z.infer<typeof ImportCounts>;

export const ImportClosingBalance = z.object({
  /** Balance printed on the last statement row. */
  statementMinor: AmountMinor,
  /** Ledger balance at the end of that day (after the import, when committed; else as it would be). */
  ledgerMinor: AmountMinor,
  differenceMinor: AmountMinor,
  date: IsoDate,
});
export type ImportClosingBalance = z.infer<typeof ImportClosingBalance>;

export const ImportView = z.object({
  id: Id,
  status: ImportStatus,
  format: ImportFormat,
  ledgerAccountId: Id,
  accountName: z.string(),
  sourceCode: z.string().nullable(),
  fileName: z.string().nullable(),
  delimiter: CsvDelimiter.nullable(),
  /** CSV: header cells (or "Kolom 1"...) and the first raw rows for the mapping screen. */
  columns: z.array(z.string()),
  sampleRows: z.array(z.array(z.string())),
  mapping: ImportColumnMapping.nullable(),
  /** Mapping needed before a preview exists (CSV without a preset). */
  needsMapping: z.boolean(),
  rows: z.array(ImportRow),
  counts: ImportCounts,
  closingBalance: ImportClosingBalance.nullable(),
  error: z.string().nullable(),
  createdAt: IsoDateTime,
  completedAt: IsoDateTime.nullable(),
});
export type ImportView = z.infer<typeof ImportView>;

export const ImportListItem = z.object({
  id: Id,
  status: ImportStatus,
  format: ImportFormat,
  accountName: z.string(),
  counts: ImportCounts,
  createdAt: IsoDateTime,
});
export const ImportList = z.object({ items: z.array(ImportListItem) });
export type ImportList = z.infer<typeof ImportList>;

/** POST /v1/imports/:id/commit */
export const ImportCommitInput = z.object({
  /** Row indexes the user unticked in the preview. */
  excludeRows: z.array(z.number().int().min(0)).max(5000).default([]),
});
export type ImportCommitInput = z.input<typeof ImportCommitInput>;

export const ImportPresetView = z.object({
  id: Id,
  name: z.string(),
  sourceCode: z.string().nullable(),
  delimiter: CsvDelimiter,
  mapping: ImportColumnMapping,
  updatedAt: IsoDateTime,
});
export type ImportPresetView = z.infer<typeof ImportPresetView>;
export const ImportPresetList = z.object({ items: z.array(ImportPresetView) });
export type ImportPresetList = z.infer<typeof ImportPresetList>;

// ---------------------------------------------------------------------------
// Balance check (F10): captured balance-after vs the ledger
// ---------------------------------------------------------------------------

export const BalanceCheckItem = z.object({
  /** Capture candidate id (or import id for a statement's closing balance). */
  subjectId: Id,
  subjectKind: z.enum(['candidate', 'import']),
  accountId: Id,
  accountName: z.string(),
  channel: CaptureChannel.nullable(),
  occurredAt: IsoDateTime,
  /** Balance the bank reported after the transaction. */
  reportedBalanceMinor: AmountMinor,
  /** What Finly's books say at the same moment (including this transaction). */
  ledgerBalanceMinor: AmountMinor,
  /** reported - ledger: what "Sesuaikan" posts. */
  differenceMinor: AmountMinor,
});
export type BalanceCheckItem = z.infer<typeof BalanceCheckItem>;
export const BalanceCheckList = z.object({ items: z.array(BalanceCheckItem) });
export type BalanceCheckList = z.infer<typeof BalanceCheckList>;

export const BalanceCheckResolveResult = z.object({ entryId: Id.nullable(), differenceMinor: AmountMinor });
export type BalanceCheckResolveResult = z.infer<typeof BalanceCheckResolveResult>;

export const BalanceCheckParams = z.object({ kind: z.enum(['candidate', 'import']), id: Id });
