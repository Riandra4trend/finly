// Review Inbox, capture rules and transparency DTOs (F1 items 7-10; capture-core).
import { z } from 'zod';
import { AmountMinor, Id, IsoDate, IsoDateTime, NonNegativeAmountMinor, PositiveAmountMinor } from './common.ts';
import { CaptureCandidateStatus, CaptureChannel, CaptureChannelType, Direction } from './captures.ts';

export const CaptureTxType = z.enum(['expense', 'income', 'transfer']);
export type CaptureTxType = z.infer<typeof CaptureTxType>;

/** high: template match with a known account; medium: needs a look; low: heuristic or missing fields. */
export const ConfidenceLevel = z.enum(['high', 'medium', 'low']);
export type ConfidenceLevel = z.infer<typeof ConfidenceLevel>;

export const CaptureSuggestionType = z.enum(['own_transfer', 'bill_payment', 'settlement_match', 'existing_entry', 'balance_mismatch']);
export type CaptureSuggestionType = z.infer<typeof CaptureSuggestionType>;

export const CandidateSuggestionView = z.object({
  type: CaptureSuggestionType,
  confidence: z.number().min(0).max(1),
  pairCandidateId: Id.nullable().optional(),
  billId: Id.nullable().optional(),
  billTitle: z.string().nullable().optional(),
  obligationId: Id.nullable().optional(),
  debtorName: z.string().nullable().optional(),
  entryId: Id.nullable().optional(),
  entryDescription: z.string().nullable().optional(),
});
export type CandidateSuggestionView = z.infer<typeof CandidateSuggestionView>;

export const CaptureAccountRef = z.object({ id: Id, name: z.string(), subtype: z.string() });

export const CaptureCategoryRef = z.object({
  id: Id,
  code: z.string(),
  nameId: z.string(),
  nameEn: z.string(),
  icon: z.string().nullable(),
  color: z.string().nullable(),
});

/** One provenance record: a channel that reported this transaction. */
export const CandidateProvenance = z.object({
  candidateId: Id,
  captureEventId: Id.nullable(),
  channel: CaptureChannel,
  sourceCode: z.string().nullable(),
  sourceName: z.string().nullable(),
  receivedAt: IsoDateTime,
  verified: z.boolean(),
  parserId: z.string().nullable(),
  hasRaw: z.boolean(),
});

export const CandidateView = z.object({
  id: Id,
  status: CaptureCandidateStatus,
  channel: CaptureChannel,
  sourceCode: z.string().nullable(),
  sourceName: z.string().nullable(),
  direction: Direction,
  amountMinor: AmountMinor,
  currency: z.string(),
  occurredAt: IsoDateTime,
  /** Local day in the user's timezone (Review Inbox groups by it). */
  localDay: IsoDate,
  /** Display title: merchant, counterparty or source. */
  title: z.string(),
  accountHint: z.string().nullable(),
  account: CaptureAccountRef.nullable(),
  accountSource: z.enum(['mapping', 'guess', 'user']).nullable(),
  counterpartyName: z.string().nullable(),
  merchant: z.string().nullable(),
  channelType: CaptureChannelType.nullable(),
  reference: z.string().nullable(),
  balanceAfterMinor: AmountMinor.nullable(),
  feeMinor: AmountMinor.nullable(),
  txType: CaptureTxType,
  transferAccount: CaptureAccountRef.nullable(),
  category: CaptureCategoryRef.nullable(),
  confidence: z.record(z.string(), z.number()),
  confidenceLevel: ConfidenceLevel,
  suggestion: CandidateSuggestionView.nullable(),
  verified: z.boolean(),
  autoConfirmed: z.boolean(),
  journalEntryId: Id.nullable(),
  reviewedAt: IsoDateTime.nullable(),
  canUndo: z.boolean(),
  provenance: z.array(CandidateProvenance),
});
export type CandidateView = z.infer<typeof CandidateView>;

export const CandidateListQuery = z.object({
  /** pending: the Review Inbox; reviewed: confirmed or ignored (undo); all. */
  status: z.enum(['pending', 'reviewed', 'all']).default('pending'),
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type CandidateListQuery = z.infer<typeof CandidateListQuery>;

export const CandidatePage = z.object({ items: z.array(CandidateView), nextCursor: z.string().nullable(), pendingCount: z.number().int() });
export type CandidatePage = z.infer<typeof CandidatePage>;

/** Beranda widget. */
export const ReviewSummary = z.object({
  pendingCount: z.number().int(),
  lowConfidenceCount: z.number().int(),
  needsAccountCount: z.number().int(),
  autoConfirmedToday: z.number().int(),
});
export type ReviewSummary = z.infer<typeof ReviewSummary>;

/** Confirm with optional edits (F1 item 8). Links replace posting (never counted twice). */
export const CandidateConfirmInput = z.object({
  txType: CaptureTxType.optional(),
  direction: Direction.optional(),
  amountMinor: PositiveAmountMinor.optional(),
  accountId: Id.optional(),
  /** The other account of a transfer. */
  transferAccountId: Id.nullable().optional(),
  categoryId: Id.nullable().optional(),
  merchant: z.string().trim().max(120).nullable().optional(),
  occurredAt: IsoDateTime.optional(),
  feeMinor: NonNegativeAmountMinor.optional(),
  note: z.string().trim().max(500).nullable().optional(),
  /** Remember source + account hint -> account (default true). */
  rememberAccount: z.boolean().default(true),
  /** Attach to this published bill as the payer's payment instead of posting. */
  linkBillId: Id.optional(),
  /** Attach to an existing posted transaction instead of posting. */
  linkEntryId: Id.optional(),
});
export type CandidateConfirmInput = z.input<typeof CandidateConfirmInput>;

export const AutoConfirmRuleOffer = z.object({
  sourceCode: z.string(),
  sourceName: z.string(),
  direction: Direction,
  maxAmountMinor: AmountMinor,
});
export type AutoConfirmRuleOffer = z.infer<typeof AutoConfirmRuleOffer>;

export const CandidateConfirmResult = z.object({
  candidate: CandidateView,
  entryId: Id.nullable(),
  /** "Selalu konfirmasi GoPay di bawah Rp 100.000?" */
  ruleOffer: AutoConfirmRuleOffer.nullable(),
  categoryRuleCreated: z.boolean(),
  /** The captured "saldo" differs from the books: offer "Sesuaikan". */
  balanceCheck: z
    .object({ accountId: Id, accountName: z.string(), capturedBalanceMinor: AmountMinor, bookBalanceMinor: AmountMinor })
    .nullable(),
});
export type CandidateConfirmResult = z.infer<typeof CandidateConfirmResult>;

export const BulkConfirmInput = z.object({ ids: z.array(Id).min(1).max(200) });
export const BulkConfirmResult = z.object({
  results: z.array(z.object({ id: Id, ok: z.boolean(), code: z.string().nullable(), entryId: Id.nullable() })),
});
export type BulkConfirmResult = z.infer<typeof BulkConfirmResult>;

export const CandidateMergeInput = z.object({ intoCandidateId: Id });

// ---------------------------------------------------------------------------
// Rules and mappings
// ---------------------------------------------------------------------------

export const AutoConfirmRuleView = z.object({
  id: Id,
  sourceCode: z.string(),
  sourceName: z.string(),
  direction: Direction.nullable(),
  maxAmountMinor: AmountMinor.nullable(),
  enabled: z.boolean(),
  createdAt: IsoDateTime,
});
export type AutoConfirmRuleView = z.infer<typeof AutoConfirmRuleView>;

export const AutoConfirmRuleCreateInput = z.object({
  sourceCode: z.string().trim().min(1).max(40),
  direction: Direction.nullable().default('out'),
  maxAmountMinor: PositiveAmountMinor.nullable(),
  enabled: z.boolean().default(true),
});
export type AutoConfirmRuleCreateInput = z.input<typeof AutoConfirmRuleCreateInput>;

export const AutoConfirmRuleUpdateInput = z.object({
  direction: Direction.nullable().optional(),
  maxAmountMinor: PositiveAmountMinor.nullable().optional(),
  enabled: z.boolean().optional(),
});
export type AutoConfirmRuleUpdateInput = z.input<typeof AutoConfirmRuleUpdateInput>;

export const AccountMappingView = z.object({
  id: Id,
  sourceCode: z.string(),
  sourceName: z.string(),
  accountHint: z.string(),
  account: CaptureAccountRef,
  createdAt: IsoDateTime,
});
export type AccountMappingView = z.infer<typeof AccountMappingView>;

export const AccountMappingUpsertInput = z.object({
  sourceCode: z.string().trim().min(1).max(40),
  accountHint: z.string().trim().max(32).default(''),
  ledgerAccountId: Id,
});
export type AccountMappingUpsertInput = z.input<typeof AccountMappingUpsertInput>;

// ---------------------------------------------------------------------------
// Transparency ("Yang kami baca") and channel state
// ---------------------------------------------------------------------------

/** Listener health reported by the phone (capture-channels writes it). */
export const ChannelHealthInput = z.object({
  permissionGranted: z.boolean(),
  listenerConnected: z.boolean(),
  lowRamDevice: z.boolean().optional(),
  manufacturer: z.string().trim().max(40).optional(),
});
export type ChannelHealthInput = z.infer<typeof ChannelHealthInput>;

export const CaptureChannelStateView = z.object({
  channel: CaptureChannel,
  paused: z.boolean(),
  lastEventAt: IsoDateTime.nullable(),
  events30d: z.number().int(),
  health: z
    .object({ permissionGranted: z.boolean(), listenerConnected: z.boolean(), lowRamDevice: z.boolean().optional(), reportedAt: IsoDateTime })
    .nullable(),
});
export type CaptureChannelStateView = z.infer<typeof CaptureChannelStateView>;

export const CaptureSourceUsage = z.object({
  code: z.string(),
  name: z.string(),
  kind: z.enum(['bank', 'ewallet']),
  isDemo: z.boolean(),
  verified: z.boolean(),
  androidPackages: z.array(z.string()),
  channels: z.array(CaptureChannel),
  lastEventAt: IsoDateTime.nullable(),
  events30d: z.number().int(),
});

export const CaptureTransparency = z.object({
  channels: z.array(CaptureChannelStateView),
  sources: z.array(CaptureSourceUsage),
  retention: z.object({ rawDays: z.number().int(), storedRawCount: z.number().int(), nextExpiryAt: IsoDateTime.nullable() }),
});
export type CaptureTransparency = z.infer<typeof CaptureTransparency>;

export const CaptureChannelUpdateInput = z.object({ paused: z.boolean() });
export const RawPurgeResult = z.object({ purged: z.number().int() });

/** Recent capture events (provenance), newest first. Never the raw text. */
export const CaptureEventView = z.object({
  id: Id,
  channel: CaptureChannel,
  sourceCode: z.string().nullable(),
  sourceName: z.string().nullable(),
  receivedAt: IsoDateTime,
  status: z.enum(['accepted', 'parsed', 'unparsed', 'dropped']),
  parserId: z.string().nullable(),
  hasRaw: z.boolean(),
  rawExpiresAt: IsoDateTime.nullable(),
  candidateId: Id.nullable(),
});
export const CaptureEventPage = z.object({ items: z.array(CaptureEventView), nextCursor: z.string().nullable() });
export type CaptureEventPage = z.infer<typeof CaptureEventPage>;

export const CaptureRawView = z.object({ id: Id, text: z.string(), expiresAt: IsoDateTime.nullable() });
export type CaptureRawView = z.infer<typeof CaptureRawView>;
