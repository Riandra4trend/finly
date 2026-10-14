// Receipt scanning (F3 capture, processing and review; receipts stream).
// Photos are uploaded with POST /v1/receipts/photos, processed by an async
// scan job (a hosted vision model when the operator configured one, else OCR
// with tesseract.js and rule-based parsing), reviewed as a ReceiptDraft and
// written to the bill with PUT /v1/bills/:id/draft.
// OCR, parser and model output is untrusted data: it is validated with these
// schemas before use and only pre-fills fields the user reviews.
import { computeSplit, SEN_PER_RUPIAH } from '@finly/domain';
import { z } from 'zod';
import { BILL_LIMITS, BillChargeInput, BillDiscountInput, BillItemInput, ChargeKind } from './bills.ts';
import { AmountMinor, BBox, Id, IsoDateTime, WholeRupiahMinor } from './common.ts';

/** Photos per scan (long receipts are photographed top to bottom). */
export const RECEIPT_MAX_PAGES = 5;

export const ReceiptQualityIssue = z.enum(['too_small', 'blurry', 'too_dark']);
export type ReceiptQualityIssue = z.infer<typeof ReceiptQualityIssue>;

export const ReceiptQuality = z.object({
  ok: z.boolean(),
  issues: z.array(ReceiptQualityIssue),
  /** Laplacian variance of the greyscale image at 800 px wide (higher is sharper). */
  sharpness: z.number(),
  /** Mean grey level 0..255. */
  brightness: z.number(),
});
export type ReceiptQuality = z.infer<typeof ReceiptQuality>;

/** Another scan of the same photo (same sha256) by the same user. */
export const ReceiptDuplicate = z.object({
  scanId: Id,
  billId: Id.nullable(),
  billTitle: z.string().nullable(),
  createdAt: IsoDateTime,
});
export type ReceiptDuplicate = z.infer<typeof ReceiptDuplicate>;

/** POST /v1/receipts/photos (multipart field "image") response. */
export const ReceiptPhoto = z.object({
  fileId: Id,
  width: z.number().int(),
  height: z.number().int(),
  url: z.string(),
  quality: ReceiptQuality,
  duplicates: z.array(ReceiptDuplicate),
});
export type ReceiptPhoto = z.infer<typeof ReceiptPhoto>;

export const ReceiptScanStatus = z.enum(['queued', 'processing', 'done', 'failed', 'cancelled']);
export type ReceiptScanStatus = z.infer<typeof ReceiptScanStatus>;

/** POST /v1/receipts/scans: start processing the uploaded photos (top to bottom) for a draft bill. */
export const ReceiptScanCreateInput = z.object({
  billId: Id,
  fileIds: z.array(Id).min(1).max(RECEIPT_MAX_PAGES),
  /** Send an in-app notification when processing ends (offline-queued captures). */
  notifyWhenDone: z.boolean().default(false),
});
export type ReceiptScanCreateInput = z.infer<typeof ReceiptScanCreateInput>;

/** Hosted vision-model providers that can read receipt photos (RECEIPT_AI_PROVIDER). */
export const ReceiptAiProvider = z.enum(['gemini', 'anthropic', 'openai-compatible']);
export type ReceiptAiProvider = z.infer<typeof ReceiptAiProvider>;

/**
 * GET /v1/receipts/engine: how scans are read. "ai" sends the photos to the
 * named provider (the app tells the user before uploading); "ocr" reads them
 * on the server. Never carries keys, URLs or model names.
 */
export const ReceiptEngineInfo = z.object({
  mode: z.enum(['ai', 'ocr']),
  provider: ReceiptAiProvider.nullable(),
});
export type ReceiptEngineInfo = z.infer<typeof ReceiptEngineInfo>;

// ---------------------------------------------------------------------------
// Parser output (rules, the optional LLM provider, or the vision model). Amounts in minor units.

const Confidence = z.number().min(0).max(1);
const NonNegative = AmountMinor.refine((v) => v >= 0, 'amount_must_not_be_negative');
/** Where a parsed field came from: OCR line indexes and their union box. */
const Source = {
  confidence: Confidence,
  lineIndexes: z.array(z.number().int().min(0)).max(20),
  bbox: BBox.nullable(),
};

export const ParsedReceiptItem = z.object({
  name: z.string().trim().min(1).max(120),
  qty: z.number().int().min(1).max(999),
  unitPriceMinor: NonNegative,
  lineTotalMinor: NonNegative,
  /** Line discount as a positive amount. */
  discountMinor: NonNegative.nullable(),
  ...Source,
});
export type ParsedReceiptItem = z.infer<typeof ParsedReceiptItem>;

export const ParsedReceiptCharge = z.object({
  kind: ChargeKind,
  label: z.string().max(60).nullable(),
  rateBps: z.number().int().min(0).max(10_000).nullable(),
  /** Printed (or rate-computed) amount; negative only for "rounding". */
  amountMinor: AmountMinor,
  ...Source,
});
export type ParsedReceiptCharge = z.infer<typeof ParsedReceiptCharge>;

export const ParsedReceiptDiscount = z.object({
  label: z.string().max(60).nullable(),
  amountMinor: NonNegative,
  ...Source,
});
export type ParsedReceiptDiscount = z.infer<typeof ParsedReceiptDiscount>;

export const ParsedReceiptAmount = z.object({ amountMinor: AmountMinor, ...Source });
export type ParsedReceiptAmount = z.infer<typeof ParsedReceiptAmount>;

export const ParsedReceipt = z.object({
  merchant: z.object({ value: z.string().trim().min(1).max(120), ...Source }).nullable(),
  occurredAt: z.object({ value: IsoDateTime, ...Source }).nullable(),
  items: z.array(ParsedReceiptItem).max(BILL_LIMITS.items),
  charges: z.array(ParsedReceiptCharge).max(BILL_LIMITS.charges),
  discounts: z.array(ParsedReceiptDiscount).max(BILL_LIMITS.discounts),
  subtotal: ParsedReceiptAmount.nullable(),
  total: ParsedReceiptAmount.nullable(),
  /** "Harga sudah termasuk pajak": printed tax lines are informational. */
  taxInclusive: z.boolean(),
  /** rules (OCR + parser), llm (OCR text + the optional LLM), vision (the photos read by a vision model). */
  source: z.enum(['rules', 'llm', 'vision']),
});
export type ParsedReceipt = z.infer<typeof ParsedReceipt>;

// ---------------------------------------------------------------------------
// Review: the editable list, in the bill draft's own shapes (whole rupiah).

export const ReceiptDraft = z.object({
  merchant: z.string().trim().max(120).nullable(),
  occurredAt: IsoDateTime.nullable(),
  printedTotalMinor: WholeRupiahMinor.nullable(),
  items: z.array(BillItemInput).max(BILL_LIMITS.items),
  charges: z.array(BillChargeInput).max(BILL_LIMITS.charges),
  discounts: z.array(BillDiscountInput).max(BILL_LIMITS.discounts),
});
export type ReceiptDraft = z.infer<typeof ReceiptDraft>;
export type ReceiptDraftRaw = z.input<typeof ReceiptDraft>;

/** PUT /v1/receipts/scans/:id/draft: autosave of the review (the whole draft), optionally marking it applied. */
export const ReceiptDraftSaveInput = z.object({
  draft: ReceiptDraft,
  /** The client wrote this draft to the bill (PUT /v1/bills/:id/draft). */
  applied: z.boolean().default(false),
});
export type ReceiptDraftSaveInput = z.infer<typeof ReceiptDraftSaveInput>;

export const ReceiptTotals = z.object({
  itemsSubtotalMinor: AmountMinor,
  discountTotalMinor: AmountMinor,
  chargesTotalMinor: AmountMinor,
  computedTotalMinor: AmountMinor,
  printedTotalMinor: AmountMinor.nullable(),
  /** printed - computed; 0 without a printed total. */
  differenceMinor: AmountMinor,
  /** null when the printed total is unknown. */
  matches: z.boolean().nullable(),
  /** Each charge's amount (printed, or computed from its rate), by charge id. */
  chargeAmounts: z.record(z.string(), AmountMinor),
});
export type ReceiptTotals = z.infer<typeof ReceiptTotals>;

export const ReceiptLine = z.object({
  text: z.string().max(500),
  bbox: BBox,
  confidence: Confidence,
  /** The parser used this line for a field of the draft. */
  used: z.boolean(),
});
export type ReceiptLine = z.infer<typeof ReceiptLine>;

export const ReceiptScan = z.object({
  id: Id,
  billId: Id.nullable(),
  status: ReceiptScanStatus,
  /** 0..100 */
  progress: z.number().int().min(0).max(100),
  /** Error code when failed (never OCR text). */
  error: z.string().nullable(),
  pageCount: z.number().int(),
  /** The normalized (stitched) receipt image; OCR boxes are in its pixels. */
  image: z.object({ fileId: Id, url: z.string(), width: z.number().int(), height: z.number().int() }).nullable(),
  lines: z.array(ReceiptLine),
  /** The review draft: the user's saved edits, or the parser's suggestion. */
  draft: ReceiptDraft.nullable(),
  /** Draft item and charge ids whose values the parser was unsure about. */
  lowConfidenceIds: z.array(z.string()),
  /** Where each draft item, charge and discount (by id), the subtotal and the total ("subtotal", "total") were read on the image. */
  regions: z.record(z.string(), BBox),
  totals: ReceiptTotals.nullable(),
  duplicates: z.array(ReceiptDuplicate),
  source: z.enum(['rules', 'llm', 'vision']).nullable(),
  notifyWhenDone: z.boolean(),
  appliedAt: IsoDateTime.nullable(),
  createdAt: IsoDateTime,
  finishedAt: IsoDateTime.nullable(),
});
export type ReceiptScan = z.infer<typeof ReceiptScan>;

export const ReceiptScanSummary = z.object({
  id: Id,
  billId: Id.nullable(),
  billTitle: z.string().nullable(),
  status: ReceiptScanStatus,
  progress: z.number().int().min(0).max(100),
  appliedAt: IsoDateTime.nullable(),
  createdAt: IsoDateTime,
});
export type ReceiptScanSummary = z.infer<typeof ReceiptScanSummary>;

/** GET /v1/receipts/scans?billId= (a bill's scans) or ?active=true (processing, or done and not applied, last 7 days). */
export const ReceiptScanListQuery = z.object({
  billId: Id.optional(),
  active: z.enum(['true', 'false']).optional(),
});
export const ReceiptScanList = z.object({ items: z.array(ReceiptScanSummary) });
export type ReceiptScanList = z.infer<typeof ReceiptScanList>;

// ---------------------------------------------------------------------------
// Reconciliation arithmetic (the "Cocok dengan total struk" / "Selisih Rp 1.200" badge).

/** Rounds minor units to whole rupiah (bill amounts are whole rupiah, ADR-007). */
export function toWholeRupiah(minor: number): number {
  return Math.round(minor / SEN_PER_RUPIAH) * SEN_PER_RUPIAH;
}

/**
 * Totals of a review draft with the bill split engine (so the badge agrees
 * with the bill editor): items minus discounts plus charges (rates computed on
 * their base, printed amounts win, rounding may be negative) against the
 * printed total.
 */
export function receiptDraftTotals(draft: Pick<ReceiptDraft, 'items' | 'charges' | 'discounts' | 'printedTotalMinor'>): ReceiptTotals {
  const result = computeSplit({
    currency: 'IDR',
    mode: 'equal',
    roundingUnitMinor: SEN_PER_RUPIAH,
    participants: [{ id: 'receipt', weight: 1 }],
    items: draft.items.map((i) => ({
      id: i.id,
      name: i.name,
      qty: i.qty,
      unitPriceMinor: i.unitPriceMinor,
      lineTotalMinor: i.lineTotalMinor ?? null,
      discountMinor: i.discountMinor ?? null,
      taxInclusive: i.taxInclusive,
      assignments: [],
    })),
    charges: draft.charges.map((c) => ({ id: c.id, kind: c.kind, label: c.label ?? null, rateBps: c.rateBps ?? null, amountMinor: c.amountMinor ?? null, base: c.base })),
    discounts: draft.discounts.map((d) => ({ id: d.id, label: d.label ?? null, amountMinor: d.amountMinor ?? null, rateBps: d.rateBps ?? null })),
    printedTotalMinor: draft.printedTotalMinor ?? null,
  });
  const printed = draft.printedTotalMinor ?? null;
  return {
    itemsSubtotalMinor: result.itemsSubtotalMinor,
    discountTotalMinor: result.discountTotalMinor,
    chargesTotalMinor: result.chargesTotalMinor,
    computedTotalMinor: result.totalMinor,
    printedTotalMinor: printed,
    differenceMinor: printed == null ? 0 : printed - result.totalMinor,
    matches: printed == null ? null : printed === result.totalMinor,
    chargeAmounts: Object.fromEntries(result.charges.map((c) => [c.id, c.amountMinor])),
  };
}
