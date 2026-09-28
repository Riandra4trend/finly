// Bill lifecycle, circle balances and guests (F3 step 9, F7, F8 edits and
// voids, F21): request bodies and read models shared by the API modules
// bill-changes, circle-balances and guests and the app's lifecycle feature.
import { z } from 'zod';
import { BillDraftInput, BillStatus, ObligationKind, ObligationStatus } from './bills.ts';
import { ShareView } from './bill-views.ts';
import { Id, IsoDate, IsoDateTime } from './common.ts';

const Reason = z.string().trim().min(3).max(200);

// ---------------------------------------------------------------------------
// Edits after publishing, voids, declines
// ---------------------------------------------------------------------------

/** POST /v1/bills/:id/edit: a new published version (F3 step 9). `draft.expectedVersion` is required. */
export const BillEditInput = z.object({
  reason: Reason,
  draft: BillDraftInput.extend({ expectedVersion: z.number().int().min(0) }),
  dueOn: IsoDate.nullish(),
});
export type BillEditInput = z.infer<typeof BillEditInput>;
export type BillEditInputRaw = z.input<typeof BillEditInput>;

/** POST /v1/bills/:id/void */
export const BillVoidInput = z.object({ reason: Reason });
export type BillVoidInput = z.infer<typeof BillVoidInput>;

/** POST /v1/bills/:id/decline ("Bukan tagihanku") */
export const BillDeclineInput = z.object({ reason: z.string().trim().max(200).nullish() });
export type BillDeclineInput = z.infer<typeof BillDeclineInput>;

export const BillChangeResult = z.object({ billId: Id, version: z.number().int(), publishedVersion: z.number().int(), status: BillStatus });
export type BillChangeResult = z.infer<typeof BillChangeResult>;

export const BillVersionView = z.object({
  version: z.number().int(),
  reason: z.string().nullable(),
  createdAt: IsoDateTime,
  createdByName: z.string().nullable(),
  totalMinor: z.number().int().nullable(),
});
export type BillVersionView = z.infer<typeof BillVersionView>;

/** GET /v1/bills/:id/lifecycle: what the viewer may do and what happened to the bill after publishing. */
export const BillLifecycle = z.object({
  billId: Id,
  status: BillStatus,
  version: z.number().int(),
  publishedVersion: z.number().int(),
  voidedAt: IsoDateTime.nullable(),
  voidReason: z.string().nullable(),
  canEdit: z.boolean(),
  canVoid: z.boolean(),
  canDecline: z.boolean(),
  /** The creator or a payer: may create guest links and see guests. */
  canManageGuests: z.boolean(),
  isPayer: z.boolean(),
  myParticipantStatus: z.enum(['active', 'declined', 'removed']).nullable(),
  declined: z.array(z.object({ participantId: Id, displayName: z.string(), declinedAt: IsoDateTime.nullable(), reason: z.string().nullable() })),
  /** "Sudah keluar": people who left the bill's circle and still have outstanding obligations on this bill. */
  leftMembers: z.array(z.object({ participantId: Id, userId: Id, displayName: z.string(), outstandingMinor: z.number().int() })),
  /** Obligations of this bill moved into circle balances by "Sederhanakan utang" or "Lunasi semua". */
  simplifiedObligationCount: z.number().int(),
  versions: z.array(BillVersionView),
});
export type BillLifecycle = z.infer<typeof BillLifecycle>;

// ---------------------------------------------------------------------------
// Guests (F21)
// ---------------------------------------------------------------------------

export const GuestLinkView = z.object({
  active: z.boolean(),
  expiresAt: IsoDateTime.nullable(),
  lastUsedAt: IsoDateTime.nullable(),
  createdAt: IsoDateTime,
});
export type GuestLinkView = z.infer<typeof GuestLinkView>;

export const GuestObligationView = z.object({
  id: Id,
  kind: ObligationKind,
  status: ObligationStatus,
  amountMinor: z.number().int(),
  creditorUserId: Id,
});

export const BillGuest = z.object({
  participantId: Id,
  name: z.string(),
  hasPhone: z.boolean(),
  shareMinor: z.number().int(),
  obligations: z.array(GuestObligationView),
  link: GuestLinkView.nullable(),
});
export type BillGuest = z.infer<typeof BillGuest>;

export const BillGuestList = z.object({ items: z.array(BillGuest) });
export type BillGuestList = z.infer<typeof BillGuestList>;

/** The raw token is returned once; only its hash is stored. */
export const GuestLinkCreated = z.object({ url: z.string(), token: z.string(), expiresAt: IsoDateTime });
export type GuestLinkCreated = z.infer<typeof GuestLinkCreated>;

export const GuestTokenParams = z.object({ token: z.string().min(20).max(128).regex(/^[A-Za-z0-9_-]+$/) });

export const GuestParticipantParams = z.object({ id: Id, participantId: Id });

/** A payment method as a guest may see it: masked only, holder initials. */
export const GuestPaymentMethod = z.object({
  kind: z.enum(['bank_account', 'ewallet', 'qris_image']),
  providerName: z.string().nullable(),
  masked: z.string(),
  holderName: z.string().nullable(),
});

/** GET /v1/guest/:token (public): the bill as one guest sees it, no sign-in. */
export const GuestBillView = z.object({
  bill: z.object({
    title: z.string(),
    merchant: z.string().nullable(),
    occurredAt: IsoDateTime,
    currency: z.string(),
    totalMinor: z.number().int(),
    status: BillStatus,
  }),
  guest: z.object({ name: z.string() }),
  share: ShareView.nullable(),
  obligations: z.array(
    z.object({
      id: Id,
      amountMinor: z.number().int(),
      status: ObligationStatus,
      creditor: z.object({ displayName: z.string() }),
      paymentMethods: z.array(GuestPaymentMethod),
    }),
  ),
  creatorName: z.string(),
  expiresAt: IsoDateTime.nullable(),
});
export type GuestBillView = z.infer<typeof GuestBillView>;

/** POST /v1/guest/:token/mark-paid ("Tandai sudah bayar"): one obligation, or every open one. */
export const GuestMarkPaidInput = z.object({ obligationId: Id.nullish() });
export type GuestMarkPaidInput = z.infer<typeof GuestMarkPaidInput>;

/** POST /v1/payment-info/share (step-up): the caller's own payment details for "Bagikan info rekening". */
export const SharePaymentInfo = z.object({
  items: z.array(
    z.object({
      id: Id,
      kind: z.enum(['bank_account', 'ewallet', 'qris_image']),
      providerName: z.string().nullable(),
      label: z.string().nullable(),
      accountNumber: z.string().nullable(),
      holderName: z.string().nullable(),
    }),
  ),
});
export type SharePaymentInfo = z.infer<typeof SharePaymentInfo>;

// ---------------------------------------------------------------------------
// Circle balances, simplification, "Lunasi semua", stats (F7)
// ---------------------------------------------------------------------------

export const BalancePartyKind = z.enum(['member', 'left', 'guest', 'outsider']);
export type BalancePartyKind = z.infer<typeof BalancePartyKind>;

export const BalanceParty = z.object({
  /** "user:<id>" or "guest:<participantId>". */
  key: z.string(),
  userId: Id.nullable(),
  participantId: Id.nullable(),
  displayName: z.string(),
  avatarUrl: z.string().nullable(),
  kind: BalancePartyKind,
  /** Owed to this party (positive) or owed by it (negative). */
  netMinor: z.number().int(),
  isMe: z.boolean(),
});
export type BalanceParty = z.infer<typeof BalanceParty>;

export const BalanceTransfer = z.object({ fromKey: z.string(), toKey: z.string(), amountMinor: z.number().int() });
export type BalanceTransfer = z.infer<typeof BalanceTransfer>;

export const CircleBalances = z.object({
  circleId: Id,
  currency: z.string(),
  parties: z.array(BalanceParty),
  /** Who owes whom: one netted transfer per pair of parties. */
  debts: z.array(BalanceTransfer.extend({ obligationCount: z.number().int() })),
  myNetMinor: z.number().int(),
  /** Outstanding (open or disputed) obligations; the nets are their sums. */
  openObligationCount: z.number().int(),
  openTotalMinor: z.number().int(),
  /** Marked paid, waiting for the payer's confirmation (not in the nets). */
  pendingConfirmationCount: z.number().int(),
  simplify: z.object({ enabled: z.boolean(), canApply: z.boolean(), improves: z.boolean(), beforeCount: z.number().int(), afterCount: z.number().int() }),
});
export type CircleBalances = z.infer<typeof CircleBalances>;

export const SimplifyPreview = z.object({
  circleId: Id,
  enabled: z.boolean(),
  canApply: z.boolean(),
  improves: z.boolean(),
  /** Pass back to apply; a changed set of obligations answers 409 balances_changed. */
  stateHash: z.string(),
  parties: z.array(BalanceParty),
  before: z.array(BalanceTransfer),
  after: z.array(BalanceTransfer),
  nets: z.array(z.object({ key: z.string(), beforeMinor: z.number().int(), afterMinor: z.number().int() })),
});
export type SimplifyPreview = z.infer<typeof SimplifyPreview>;

export const SimplifyApplyInput = z.object({ stateHash: z.string().min(1).max(128) });
export type SimplifyApplyInput = z.infer<typeof SimplifyApplyInput>;

export const SimplifyResult = z.object({ simplificationId: Id, cancelledCount: z.number().int(), createdCount: z.number().int() });
export type SimplifyResult = z.infer<typeof SimplifyResult>;

export const SettleAllItem = z.object({
  counterparty: z.object({ userId: Id, displayName: z.string(), avatarUrl: z.string().nullable(), kind: BalancePartyKind }),
  direction: z.enum(['pay', 'receive']),
  amountMinor: z.number().int(),
  obligationIds: z.array(Id),
  /** Set when one obligation already covers the pair (no consolidation needed). */
  obligationId: Id.nullable(),
});
export type SettleAllItem = z.infer<typeof SettleAllItem>;

export const SettleAll = z.object({ circleId: Id, items: z.array(SettleAllItem) });
export type SettleAll = z.infer<typeof SettleAll>;

export const SettleAllPrepareInput = z.object({ counterpartyUserId: Id });
export type SettleAllPrepareInput = z.infer<typeof SettleAllPrepareInput>;

/** The one obligation to open in the pay sheet, or settled = true when the pair netted to zero. */
export const SettleAllPrepared = z.object({ obligationId: Id.nullable(), settled: z.boolean() });
export type SettleAllPrepared = z.infer<typeof SettleAllPrepared>;

export const CircleStatsQuery = z.object({ month: z.string().regex(/^\d{4}-\d{2}$/).optional() });

export const CircleStats = z.object({
  circleId: Id,
  /** YYYY-MM in Asia/Jakarta. */
  month: z.string(),
  spentTogetherMinor: z.number().int(),
  billCount: z.number().int(),
  topPlaces: z.array(z.object({ name: z.string(), visits: z.number().int(), totalMinor: z.number().int() })),
});
export type CircleStats = z.infer<typeof CircleStats>;
