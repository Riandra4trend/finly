import { CHARGE_BASES, CHARGE_KINDS, SPLIT_MODES, type SplitInput } from '@finly/domain';
import { z } from 'zod';
import { BBox, Currency, Id, IsoDateTime, Phone, WholeRupiahMinor } from './common.ts';

export const SplitMode = z.enum(SPLIT_MODES);
export type SplitMode = z.infer<typeof SplitMode>;
export const ChargeKind = z.enum(CHARGE_KINDS);
export const ChargeBase = z.enum(CHARGE_BASES);

/** Allocation units in IDR minor units: Rp 1, Rp 100, Rp 500, Rp 1.000 (SPEC §5). */
export const RoundingUnit = z.union([z.literal(100), z.literal(10_000), z.literal(50_000), z.literal(100_000)]);
export type RoundingUnit = z.infer<typeof RoundingUnit>;

export const BILL_LIMITS = { items: 200, participants: 50, charges: 20, discounts: 20 } as const;

export const BillStatus = z.enum(['draft', 'published', 'settled', 'void']);
export type BillStatus = z.infer<typeof BillStatus>;

export const ObligationStatus = z.enum(['open', 'marked_paid', 'confirmed', 'disputed', 'forgiven', 'cancelled']);
export type ObligationStatus = z.infer<typeof ObligationStatus>;

export const ObligationKind = z.enum(['bill_share', 'bill_adjustment', 'simplified']);
export type ObligationKind = z.infer<typeof ObligationKind>;

export const SettlementMethod = z.enum(['bank_transfer', 'ewallet', 'qris', 'cash', 'other']);
export type SettlementMethod = z.infer<typeof SettlementMethod>;

export const ItemAssignmentInput = z.object({
  participantId: Id,
  weight: z.number().int().min(1).max(100).default(1),
});

export const BillItemInput = z.object({
  /** Client-generated id (ADR-005) so assignments can reference it. */
  id: Id,
  name: z.string().trim().min(1).max(120),
  qty: z.number().int().min(1).max(999).default(1),
  unitPriceMinor: WholeRupiahMinor.refine((v) => v >= 0, 'amount_must_not_be_negative'),
  /** Printed line total when it differs from qty x unit price. */
  lineTotalMinor: WholeRupiahMinor.nullish(),
  /** Line discount as a positive amount. */
  discountMinor: WholeRupiahMinor.refine((v) => v >= 0, 'amount_must_not_be_negative').nullish(),
  taxInclusive: z.boolean().default(false),
  /** Region on the receipt image (normalized 0..1 or pixels, as the OCR reported it). */
  bbox: BBox.nullish(),
  assignments: z.array(ItemAssignmentInput).max(BILL_LIMITS.participants).default([]),
});
export type BillItemInput = z.infer<typeof BillItemInput>;

export const BillChargeInput = z
  .object({
    id: Id,
    kind: ChargeKind,
    label: z.string().trim().max(60).nullish(),
    rateBps: z.number().int().min(0).max(10_000).nullish(),
    /** Printed amount; wins over the rate. Negative only for kind "rounding" (pembulatan). */
    amountMinor: WholeRupiahMinor.nullish(),
    base: ChargeBase.default('subtotal'),
  })
  .refine((c) => c.rateBps != null || c.amountMinor != null, 'charge_needs_rate_or_amount')
  .refine((c) => c.amountMinor == null || c.amountMinor >= 0 || c.kind === 'rounding', 'amount_must_not_be_negative');
export type BillChargeInput = z.infer<typeof BillChargeInput>;

export const BillDiscountInput = z
  .object({
    id: Id,
    label: z.string().trim().max(60).nullish(),
    amountMinor: WholeRupiahMinor.refine((v) => v >= 0, 'amount_must_not_be_negative').nullish(),
    rateBps: z.number().int().min(0).max(10_000).nullish(),
  })
  .refine((d) => d.rateBps != null || d.amountMinor != null, 'discount_needs_rate_or_amount');
export type BillDiscountInput = z.infer<typeof BillDiscountInput>;

export const BillParticipantInput = z
  .object({
    /** Client-generated participant id. */
    id: Id,
    /** A Finly user, or null for a guest. */
    userId: Id.nullish(),
    guestName: z.string().trim().min(1).max(60).nullish(),
    guestPhone: Phone.nullish(),
    /** Equal mode weight. */
    weight: z.number().int().min(1).max(100).default(1),
    customAmountMinor: WholeRupiahMinor.refine((v) => v >= 0, 'amount_must_not_be_negative').nullish(),
    percentageBps: z.number().int().min(0).max(10_000).nullish(),
  })
  .refine((p) => (p.userId != null) !== (p.guestName != null), 'participant_needs_user_or_guest_name');
export type BillParticipantInput = z.infer<typeof BillParticipantInput>;

export const BillPayerInput = z.object({
  participantId: Id,
  amountPaidMinor: WholeRupiahMinor.refine((v) => v > 0, 'amount_must_be_positive'),
  /** The payer's own paying account (ledger account id); only the payer may set it. */
  ledgerAccountId: Id.nullish(),
});
export type BillPayerInput = z.infer<typeof BillPayerInput>;

/**
 * PUT /v1/bills/:id/draft (bills stream implements; receipts calls it).
 * The whole draft is replaced; `expectedVersion` enables optimistic concurrency.
 */
export const BillDraftInput = z.object({
  expectedVersion: z.number().int().min(0).optional(),
  title: z.string().trim().min(1).max(120),
  merchant: z.string().trim().max(120).nullish(),
  occurredAt: IsoDateTime,
  currency: Currency.default('IDR'),
  circleId: Id.nullish(),
  categoryCode: z.string().trim().min(1).max(64).default('makan_di_luar'),
  splitMode: SplitMode.default('by_item'),
  roundingUnitMinor: RoundingUnit.default(100),
  printedTotalMinor: WholeRupiahMinor.nullish(),
  /** The creator accepts a difference between the computed and printed totals. */
  acceptDifference: z.boolean().default(false),
  /** "Bagi rata sisanya": unassigned items or unclaimed remainder split equally. */
  splitRemainderEqually: z.boolean().default(false),
  /** Members claim their own items in realtime. */
  selfClaim: z.boolean().default(false),
  receiptFileId: Id.nullish(),
  /** "Split tagihan ini" from a transaction (journal entry id). */
  fromTransactionId: Id.nullish(),
  note: z.string().trim().max(500).nullish(),
  items: z.array(BillItemInput).max(BILL_LIMITS.items).default([]),
  charges: z.array(BillChargeInput).max(BILL_LIMITS.charges).default([]),
  discounts: z.array(BillDiscountInput).max(BILL_LIMITS.discounts).default([]),
  participants: z.array(BillParticipantInput).max(BILL_LIMITS.participants).default([]),
  payers: z.array(BillPayerInput).max(BILL_LIMITS.participants).default([]),
});
export type BillDraftInput = z.infer<typeof BillDraftInput>;
/** The shape a client sends (defaults optional). */
export type BillDraftInputRaw = z.input<typeof BillDraftInput>;

/** Maps a validated draft to the domain split engine input. */
export function billDraftToSplitInput(draft: BillDraftInput): SplitInput {
  return {
    currency: draft.currency,
    mode: draft.splitMode,
    roundingUnitMinor: draft.roundingUnitMinor,
    splitRemainderEqually: draft.splitRemainderEqually,
    printedTotalMinor: draft.printedTotalMinor ?? null,
    participants: draft.participants.map((p) => ({
      id: p.id,
      weight: p.weight,
      customAmountMinor: p.customAmountMinor ?? null,
      percentageBps: p.percentageBps ?? null,
    })),
    items: draft.items.map((i) => ({
      id: i.id,
      name: i.name,
      qty: i.qty,
      unitPriceMinor: i.unitPriceMinor,
      lineTotalMinor: i.lineTotalMinor ?? null,
      discountMinor: i.discountMinor ?? null,
      taxInclusive: i.taxInclusive,
      assignments: i.assignments,
    })),
    charges: draft.charges.map((c) => ({
      id: c.id,
      kind: c.kind,
      label: c.label ?? null,
      rateBps: c.rateBps ?? null,
      amountMinor: c.amountMinor ?? null,
      base: c.base,
    })),
    discounts: draft.discounts.map((d) => ({ id: d.id, label: d.label ?? null, amountMinor: d.amountMinor ?? null, rateBps: d.rateBps ?? null })),
  };
}
