// Payment methods (F6, circle-only sharing) and settling up (F4 actions, F8
// settlement rows) DTOs shared by the API and the app. Masked views never carry
// the full account number; RevealedPaymentMethod is returned only after
// step-up to the owner or a member of a circle the method is shared with.
import { z } from 'zod';
import { PublicProfile } from './auth.ts';
import { PaymentMethodKind, RegistryKind } from './accounts.ts';
import { ObligationStatus, SettlementMethod } from './bills.ts';
import { Id, IsoDateTime, NonNegativeAmountMinor, normalizePhone, AmountMinor } from './common.ts';

// ---------------------------------------------------------------------------
// Payment methods
// ---------------------------------------------------------------------------

/** Bank account numbers: digits only after removing spaces, dots and dashes (5 to 20 digits unless the registry says otherwise). */
export function normalizeAccountNumber(input: string): string {
  return input.replace(/[\s.\-]/g, '');
}

export const BANK_ACCOUNT_MIN_DIGITS = 5;
export const BANK_ACCOUNT_MAX_DIGITS = 20;

/**
 * E-wallet identifier: an Indonesian phone number (stored as "08…") or an
 * account ID (letters, digits, dot, underscore, dash).
 */
export function normalizeEwalletId(input: string): string | null {
  const trimmed = input.trim();
  const phone = normalizePhone(trimmed);
  if (phone?.startsWith('+62')) return '0' + phone.slice(3);
  // Looks like an Indonesian phone number but is not a valid one.
  if (/^(\+62|62|0|8)\d*$/.test(trimmed.replace(/[\s-]/g, ''))) return null;
  if (/^[A-Za-z0-9._-]{3,40}$/.test(trimmed)) return trimmed;
  return null;
}

const HolderName = z.string().trim().min(2).max(80);
const Label = z.string().trim().max(40);

export const PaymentMethodCreate = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('bank_account'),
    registryEntryId: Id,
    accountNumber: z.string().trim().min(1).max(40),
    holderName: HolderName,
    label: Label.optional(),
    circleIds: z.array(Id).max(50).optional(),
  }),
  z.object({
    kind: z.literal('ewallet'),
    registryEntryId: Id,
    /** Phone number or account ID. */
    accountNumber: z.string().trim().min(1).max(40),
    holderName: HolderName,
    label: Label.optional(),
    circleIds: z.array(Id).max(50).optional(),
  }),
  z.object({
    kind: z.literal('qris_image'),
    /** POST /v1/files purpose "qris" (JPEG or PNG). */
    qrisFileId: Id,
    holderName: HolderName.optional(),
    label: Label.optional(),
    circleIds: z.array(Id).max(50).optional(),
  }),
]);
export type PaymentMethodCreate = z.infer<typeof PaymentMethodCreate>;

/** PATCH: changing accountNumber or holderName creates a new version (72-hour warning). */
export const PaymentMethodUpdate = z
  .object({
    label: Label.nullable().optional(),
    holderName: HolderName.optional(),
    accountNumber: z.string().trim().min(1).max(40).optional(),
    registryEntryId: Id.optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'empty_update');
export type PaymentMethodUpdate = z.infer<typeof PaymentMethodUpdate>;

export const PaymentMethodSharesInput = z.object({ circleIds: z.array(Id).max(50) });
export type PaymentMethodSharesInput = z.infer<typeof PaymentMethodSharesInput>;

export const PaymentMethodOrderInput = z.object({ ids: z.array(Id).min(1).max(100) });
export type PaymentMethodOrderInput = z.infer<typeof PaymentMethodOrderInput>;

export const PaymentMethodDefaultInput = z.object({ circleId: Id, isDefault: z.boolean() });
export type PaymentMethodDefaultInput = z.infer<typeof PaymentMethodDefaultInput>;

export const PaymentMethodRevealInput = z.object({
  /** Where the reveal happened, for the audit log (for example "obligation:<id>"). */
  context: z.string().max(80).optional(),
});

/** What any viewer may see (masked for everyone but the owner). */
export const PaymentMethodView = z.object({
  id: Id,
  ownerUserId: Id,
  kind: PaymentMethodKind,
  providerCode: z.string().nullable(),
  providerName: z.string().nullable(),
  label: z.string().nullable(),
  /** Full for the owner, initials ("B. S.") for others. */
  holderName: z.string().nullable(),
  last4: z.string().nullable(),
  /** "BCA •••• 4821" */
  masked: z.string(),
  version: z.number().int(),
  detailsChangedAt: IsoDateTime.nullable(),
  sharedInCircleIds: z.array(Id),
  isDefault: z.boolean(),
});
export type PaymentMethodView = z.infer<typeof PaymentMethodView>;

export const PaymentMethodShare = z.object({
  circleId: Id,
  circleName: z.string(),
  isDefault: z.boolean(),
  memberCount: z.number().int(),
});
export type PaymentMethodShare = z.infer<typeof PaymentMethodShare>;

/** The owner's own method (GET /v1/payment-methods, GET /v1/payment-methods/:id). */
export const MyPaymentMethod = PaymentMethodView.extend({
  sortOrder: z.number().int(),
  archivedAt: IsoDateTime.nullable(),
  createdAt: IsoDateTime,
  registryEntryId: Id.nullable(),
  providerKind: RegistryKind.nullable(),
  qrisMerchantName: z.string().nullable(),
  shares: z.array(PaymentMethodShare),
});
export type MyPaymentMethod = z.infer<typeof MyPaymentMethod>;

export const MyPaymentMethodList = z.object({ items: z.array(MyPaymentMethod) });
export type MyPaymentMethodList = z.infer<typeof MyPaymentMethodList>;

/** POST /v1/payment-methods/:id/reveal (step-up). */
export const RevealedPaymentMethod = PaymentMethodView.extend({
  accountNumber: z.string().nullable(),
  /** Signed, expiring URL of the original QRIS image (never re-rendered or modified). */
  qrisImageUrl: z.string().nullable(),
});
export type RevealedPaymentMethod = z.infer<typeof RevealedPaymentMethod>;

/** "Siapa yang bisa lihat" (GET /v1/payment-methods/:id/audience). */
export const PaymentMethodAudience = z.object({
  methodId: Id,
  visibility: z.enum(['private', 'circles']),
  circles: z.array(
    z.object({
      circleId: Id,
      circleName: z.string(),
      emoji: z.string().nullable(),
      shared: z.boolean(),
      isDefault: z.boolean(),
      members: z.array(PublicProfile),
    }),
  ),
});
export type PaymentMethodAudience = z.infer<typeof PaymentMethodAudience>;

/** GET /v1/circles/:id/payment-methods: which of my methods this circle sees, and what others share here (masked). */
export const CirclePaymentMethods = z.object({
  circleId: Id,
  mine: z.array(MyPaymentMethod.extend({ sharedHere: z.boolean(), defaultHere: z.boolean() })),
  others: z.array(z.object({ owner: PublicProfile, methods: z.array(PaymentMethodView) })),
});
export type CirclePaymentMethods = z.infer<typeof CirclePaymentMethods>;

// ---------------------------------------------------------------------------
// Obligations and settlements
// ---------------------------------------------------------------------------

export const SettlementStatus = z.enum(['marked', 'confirmed', 'rejected']);
export type SettlementStatus = z.infer<typeof SettlementStatus>;

export const LedgerAccountOption = z.object({ id: Id, name: z.string(), subtype: z.string() });
export type LedgerAccountOption = z.infer<typeof LedgerAccountOption>;

export const SettlementView = z.object({
  id: Id,
  method: SettlementMethod,
  status: SettlementStatus,
  amountMinor: AmountMinor,
  feeMinor: AmountMinor,
  currency: z.string(),
  occurredAt: IsoDateTime,
  markedAt: IsoDateTime.nullable(),
  confirmedAt: IsoDateTime.nullable(),
  rejectedAt: IsoDateTime.nullable(),
  reference: z.string().nullable(),
  note: z.string().nullable(),
  /** Signed URL of the proof screenshot (debtor and creditor only). */
  proofUrl: z.string().nullable(),
  /** Masked snapshot of where the money went. */
  destination: z.object({ kind: z.string().nullable(), providerName: z.string().nullable(), last4: z.string().nullable() }).nullable(),
});
export type SettlementView = z.infer<typeof SettlementView>;

export const DisputeView = z.object({
  id: Id,
  comment: z.string(),
  itemName: z.string().nullable(),
  status: z.enum(['open', 'resolved', 'rejected']),
  createdBy: Id,
  createdAt: IsoDateTime,
});
export type DisputeView = z.infer<typeof DisputeView>;

export const ShareLine = z.object({ itemId: Id.nullable(), name: z.string(), amountMinor: AmountMinor });

export const ObligationDetail = z.object({
  id: Id,
  status: ObligationStatus,
  amountMinor: AmountMinor,
  currency: z.string(),
  dueOn: z.string().nullable(),
  createdAt: IsoDateTime,
  /** The viewer's role on this obligation. */
  role: z.enum(['debtor', 'creditor']),
  bill: z
    .object({
      id: Id,
      title: z.string(),
      occurredAt: IsoDateTime,
      circleId: Id.nullable(),
      circleName: z.string().nullable(),
      receiptUrl: z.string().nullable(),
      creatorId: Id,
    })
    .nullable(),
  debtor: z.object({ userId: Id.nullable(), displayName: z.string(), username: z.string().nullable(), avatarUrl: z.string().nullable(), isGuest: z.boolean() }),
  creditor: PublicProfile,
  /** The debtor's share of the bill ("kenapa segini?"): item lines plus charges, discounts and rounding. */
  share: z
    .object({
      items: z.array(ShareLine),
      itemsSubtotalMinor: AmountMinor,
      discountMinor: AmountMinor,
      chargesMinor: AmountMinor,
      roundingMinor: AmountMinor,
      totalMinor: AmountMinor,
    })
    .nullable(),
  /** Bill items the debtor may dispute (id and name). */
  items: z.array(z.object({ id: Id, name: z.string() })),
  /** The creditor's methods shared with the bill's circle (masked until revealed with step-up). */
  methods: z.array(PaymentMethodView),
  /** Methods changed in the last 72 hours; the debtor must acknowledge before copying. */
  changeWarnings: z.array(z.object({ paymentMethodId: Id, version: z.number().int(), changedAt: IsoDateTime, acknowledged: z.boolean() })),
  settlements: z.array(SettlementView),
  disputes: z.array(DisputeView),
  lastNudgedAt: IsoDateTime.nullable(),
  nextNudgeAt: IsoDateTime.nullable(),
  paymentInfoRequestedAt: IsoDateTime.nullable(),
  /** Debtor: the payer confirmed before you marked it; choose the account you paid from. */
  needsSourceAccount: z.boolean(),
  /** Creditor: a captured incoming transfer that fits ("Sepertinya Budi sudah transfer …"). */
  matchSuggestion: z
    .object({ captureCandidateId: Id, amountMinor: AmountMinor, occurredAt: IsoDateTime, accountName: z.string().nullable(), accountId: Id.nullable() })
    .nullable(),
  /** The viewer's own asset accounts (source or receiving account pickers). */
  myAccounts: z.array(LedgerAccountOption),
  actions: z.object({
    markPaid: z.boolean(),
    dispute: z.boolean(),
    requestPaymentInfo: z.boolean(),
    acknowledgePayment: z.boolean(),
    confirm: z.boolean(),
    cash: z.boolean(),
    traktir: z.boolean(),
    nudge: z.boolean(),
    rejectMark: z.boolean(),
    rejectDispute: z.boolean(),
    edit: z.boolean(),
  }),
});
export type ObligationDetail = z.infer<typeof ObligationDetail>;

export const MarkPaidInput = z.object({
  method: SettlementMethod,
  /** The creditor's payment method the money went to (snapshot is masked). */
  paymentMethodId: Id.optional(),
  /** The debtor's own ledger account the money left from. */
  sourceAccountId: Id.optional(),
  feeMinor: NonNegativeAmountMinor.optional(),
  occurredAt: IsoDateTime.optional(),
  reference: z.string().trim().max(64).optional(),
  note: z.string().trim().max(280).optional(),
  /** POST /v1/files purpose "proof". */
  proofFileId: Id.optional(),
});
export type MarkPaidInput = z.infer<typeof MarkPaidInput>;

export const ConfirmReceivedInput = z.object({
  receivingAccountId: Id.optional(),
  /** Confirming from an auto-match links the captured credit instead of counting it again. */
  captureCandidateId: Id.optional(),
});
export type ConfirmReceivedInput = z.infer<typeof ConfirmReceivedInput>;

export const ReceiveCashInput = z.object({ receivingAccountId: Id.optional() });
export type ReceiveCashInput = z.infer<typeof ReceiveCashInput>;

export const RejectMarkInput = z.object({ note: z.string().trim().max(280).optional() });
export type RejectMarkInput = z.infer<typeof RejectMarkInput>;

export const DisputeInput = z.object({ itemId: Id.optional(), comment: z.string().trim().min(1).max(500) });
export type DisputeInput = z.infer<typeof DisputeInput>;

/** Without an account, a "Tunai" cash account is used (created when missing). */
export const AcknowledgePaymentInput = z.object({ sourceAccountId: Id.optional() });
export type AcknowledgePaymentInput = z.infer<typeof AcknowledgePaymentInput>;

/** Beranda banner: captured incoming credits that fit an open obligation. */
export const SettlementMatchList = z.object({
  items: z.array(
    z.object({
      captureCandidateId: Id,
      obligationId: Id,
      debtorName: z.string(),
      amountMinor: AmountMinor,
      accountName: z.string().nullable(),
      occurredAt: IsoDateTime,
    }),
  ),
});
export type SettlementMatchList = z.infer<typeof SettlementMatchList>;
