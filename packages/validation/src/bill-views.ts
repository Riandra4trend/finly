// Response and request shapes of the bills module (F3, F4 views, F8 publish),
// shared by the API and the app. Request bodies for drafts are in bills.ts
// (BillDraftInput); this file adds the read models and the small action bodies.
import { CHARGE_BASES, CHARGE_KINDS } from '@finly/domain';
import { z } from 'zod';
import { BBox, Id, IsoDate, IsoDateTime } from './common.ts';
import { BillStatus, ObligationKind, ObligationStatus, RoundingUnit, SplitMode } from './bills.ts';

const Profile = z.object({
  id: Id,
  displayName: z.string(),
  username: z.string().nullable(),
  avatarUrl: z.string().nullable(),
});

/** POST /v1/bills: an empty draft, optionally in a circle or from a transaction ("Split tagihan ini"). */
export const BillCreateInput = z.object({
  circleId: Id.nullish(),
  title: z.string().trim().min(1).max(120).nullish(),
  /** Journal entry id of the payment to split (pre-fills amount and paying account). */
  fromTransactionId: Id.nullish(),
  receiptFileId: Id.nullish(),
  selfClaim: z.boolean().nullish(),
});
export type BillCreateInput = z.infer<typeof BillCreateInput>;

export const BillCreated = z.object({ id: Id, version: z.number().int() });
export type BillCreated = z.infer<typeof BillCreated>;

export const BillPublishInput = z.object({
  expectedVersion: z.number().int().min(0),
  /** Optional due date shown to participants. */
  dueOn: IsoDate.nullish(),
});
export type BillPublishInput = z.infer<typeof BillPublishInput>;

/** Self-claim: a member taps their own item (or the creator assigns someone). */
export const BillClaimInput = z.object({
  itemId: Id,
  claimed: z.boolean(),
  /** Defaults to the caller's own participant; only the creator may claim for others. */
  participantId: Id.nullish(),
});
export type BillClaimInput = z.infer<typeof BillClaimInput>;

export const BillClaimResult = z.object({ billId: Id, version: z.number().int() });

export const PayingAccountInput = z.object({ ledgerAccountId: Id });

export const BillParticipantView = z.object({
  id: Id,
  userId: Id.nullable(),
  displayName: z.string(),
  username: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  isGuest: z.boolean(),
  /** Only the creator sees a guest's phone number. */
  guestPhone: z.string().nullable(),
  weight: z.number().int(),
  customAmountMinor: z.number().int().nullable(),
  percentageBps: z.number().int().nullable(),
  status: z.enum(['active', 'declined', 'removed']),
});
export type BillParticipantView = z.infer<typeof BillParticipantView>;

export const BillItemView = z.object({
  id: Id,
  name: z.string(),
  qty: z.number().int(),
  unitPriceMinor: z.number().int(),
  lineTotalMinor: z.number().int().nullable(),
  discountMinor: z.number().int().nullable(),
  taxInclusive: z.boolean(),
  bbox: BBox.nullable(),
  assignments: z.array(z.object({ participantId: Id, weight: z.number().int() })),
});
export type BillItemView = z.infer<typeof BillItemView>;

export const BillChargeView = z.object({
  id: Id,
  kind: z.enum(CHARGE_KINDS),
  label: z.string().nullable(),
  rateBps: z.number().int().nullable(),
  amountMinor: z.number().int().nullable(),
  base: z.enum(CHARGE_BASES),
});
export type BillChargeView = z.infer<typeof BillChargeView>;

export const BillDiscountView = z.object({
  id: Id,
  label: z.string().nullable(),
  amountMinor: z.number().int().nullable(),
  rateBps: z.number().int().nullable(),
});
export type BillDiscountView = z.infer<typeof BillDiscountView>;

export const BillPayerView = z.object({
  participantId: Id,
  amountPaidMinor: z.number().int(),
  /** Only the payer themself sees their paying account. */
  ledgerAccountId: Id.nullable(),
  accountName: z.string().nullable(),
  /** Published and this payer has not chosen a paying account yet (their entry waits). */
  accountPending: z.boolean(),
});
export type BillPayerView = z.infer<typeof BillPayerView>;

export const ShareView = z.object({
  participantId: Id,
  itemsSubtotalMinor: z.number().int(),
  discountMinor: z.number().int(),
  chargesMinor: z.number().int(),
  charges: z.array(z.object({ chargeId: z.string(), kind: z.enum(CHARGE_KINDS), label: z.string().nullable(), amountMinor: z.number().int() })),
  items: z.array(
    z.object({ itemId: z.string(), name: z.string(), amountMinor: z.number().int(), weight: z.number().int(), totalWeight: z.number().int() }),
  ),
  roundingMinor: z.number().int(),
  totalMinor: z.number().int(),
});
export type ShareView = z.infer<typeof ShareView>;

export const SplitIssueView = z.object({
  code: z.string(),
  blocking: z.boolean(),
  itemIds: z.array(z.string()).optional(),
  participantIds: z.array(z.string()).optional(),
  differenceMinor: z.number().int().optional(),
});
export type SplitIssueView = z.infer<typeof SplitIssueView>;

export const SplitView = z.object({
  ok: z.boolean(),
  issues: z.array(SplitIssueView),
  itemsSubtotalMinor: z.number().int(),
  discountTotalMinor: z.number().int(),
  chargesTotalMinor: z.number().int(),
  charges: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(CHARGE_KINDS),
      label: z.string().nullable(),
      rateBps: z.number().int().nullable(),
      baseMinor: z.number().int(),
      amountMinor: z.number().int(),
    }),
  ),
  totalMinor: z.number().int(),
  printedTotalMinor: z.number().int().nullable(),
  differenceMinor: z.number().int(),
  shares: z.array(ShareView),
});
export type SplitView = z.infer<typeof SplitView>;

export const ObligationView = z.object({
  id: Id,
  kind: ObligationKind,
  debtorParticipantId: Id.nullable(),
  debtorUserId: Id.nullable(),
  creditorUserId: Id,
  creditorParticipantId: Id.nullable(),
  amountMinor: z.number().int(),
  currency: z.string(),
  status: ObligationStatus,
  dueOn: IsoDate.nullable(),
  updatedAt: IsoDateTime,
});
export type ObligationView = z.infer<typeof ObligationView>;

export const DuplicateWarning = z.object({
  billId: Id,
  title: z.string(),
  occurredAt: IsoDateTime,
  reason: z.enum(['same_receipt', 'same_merchant_total_time']),
});
export type DuplicateWarning = z.infer<typeof DuplicateWarning>;

export const BillDetail = z.object({
  id: Id,
  circleId: Id.nullable(),
  circle: z.object({ id: Id, name: z.string(), emoji: z.string().nullable() }).nullable(),
  creatorId: Id,
  creator: Profile,
  title: z.string(),
  merchant: z.string().nullable(),
  occurredAt: IsoDateTime,
  currency: z.string(),
  status: BillStatus,
  version: z.number().int(),
  publishedVersion: z.number().int(),
  splitMode: SplitMode,
  roundingUnitMinor: RoundingUnit,
  categoryCode: z.string(),
  printedTotalMinor: z.number().int().nullable(),
  totalMinor: z.number().int(),
  acceptDifference: z.boolean(),
  splitRemainderEqually: z.boolean(),
  selfClaim: z.boolean(),
  receiptFileId: Id.nullable(),
  receiptUrl: z.string().nullable(),
  fromTransactionId: Id.nullable(),
  note: z.string().nullable(),
  dueOn: IsoDate.nullable(),
  publishedAt: IsoDateTime.nullable(),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
  items: z.array(BillItemView),
  charges: z.array(BillChargeView),
  discounts: z.array(BillDiscountView),
  participants: z.array(BillParticipantView),
  payers: z.array(BillPayerView),
  /** Draft: computed live; published: the stored shares of the published version. */
  split: SplitView,
  obligations: z.array(ObligationView),
  me: z.object({
    participantId: Id.nullable(),
    isCreator: z.boolean(),
    isPayer: z.boolean(),
    isParticipant: z.boolean(),
  }),
  duplicates: z.array(DuplicateWarning),
});
export type BillDetail = z.infer<typeof BillDetail>;

export const BillListView = z.enum(['active', 'draft', 'done', 'owed_to_me', 'i_owe', 'all']);
export type BillListView = z.infer<typeof BillListView>;

export const BillListQuery = z.object({
  view: BillListView.default('active'),
  circleId: Id.optional(),
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
export type BillListQuery = z.infer<typeof BillListQuery>;

export const BillSummary = z.object({
  id: Id,
  title: z.string(),
  merchant: z.string().nullable(),
  occurredAt: IsoDateTime,
  status: BillStatus,
  selfClaim: z.boolean(),
  totalMinor: z.number().int(),
  currency: z.string(),
  circleId: Id.nullable(),
  circleName: z.string().nullable(),
  creator: Profile,
  participantCount: z.number().int(),
  /** payer: paid the merchant; participant: owes a share; creator: made it without a share or payment; viewer: circle member only. */
  myRole: z.enum(['payer', 'participant', 'creator', 'viewer']),
  myShareMinor: z.number().int().nullable(),
  /** Outstanding amount others owe me on this bill (open, waiting confirmation, disputed). */
  owedToMeMinor: z.number().int(),
  /** Outstanding amount I still owe on this bill (open, disputed). */
  iOweMinor: z.number().int(),
  /** Settled obligations (confirmed or forgiven) out of all active ones. */
  settledCount: z.number().int(),
  obligationCount: z.number().int(),
  updatedAt: IsoDateTime,
});
export type BillSummary = z.infer<typeof BillSummary>;

export const BillList = z.object({ items: z.array(BillSummary), nextCursor: z.string().nullable() });
export type BillList = z.infer<typeof BillList>;

/** Piutang and Utang cards on Beranda: totals and counts of outstanding obligations. */
export const DebtSummary = z.object({
  receivable: z.object({ totalMinor: z.number().int(), count: z.number().int() }),
  payable: z.object({ totalMinor: z.number().int(), count: z.number().int() }),
});
export type DebtSummary = z.infer<typeof DebtSummary>;

/** People and accounts the bill editor can pick from. */
export const BillContext = z.object({
  me: Profile,
  circles: z.array(
    z.object({
      id: Id,
      name: z.string(),
      emoji: z.string().nullable(),
      role: z.enum(['owner', 'admin', 'member']),
      canCreateBills: z.boolean(),
      settings: z.object({
        defaultSplitMode: SplitMode,
        roundingUnit: RoundingUnit,
        selfClaimDefault: z.boolean(),
      }),
      members: z.array(Profile),
    }),
  ),
  friends: z.array(Profile),
  accounts: z.array(z.object({ id: Id, name: z.string(), subtype: z.string() })),
});
export type BillContext = z.infer<typeof BillContext>;
