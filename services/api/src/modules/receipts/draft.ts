// Parsed receipt → review draft (the bill draft's item, charge and discount
// shapes in whole rupiah, with client-style ids), the ids the review marks
// "Cek lagi" because the parser was unsure, and where each entry was read on
// the image (for the overlay).
import { newId, TAX_CHARGE_KINDS } from '@finly/domain';
import {
  receiptDraftTotals,
  toWholeRupiah,
  type BBox,
  type BillChargeInput,
  type BillDiscountInput,
  type ParsedReceipt,
  type ReceiptDraft,
} from '@finly/validation';
import { LOW_CONFIDENCE_THRESHOLD } from './parser.ts';

export interface DraftFromParsed {
  draft: ReceiptDraft;
  lowConfidenceIds: string[];
  /** Box on the image by draft entry id, plus "subtotal" and "total". */
  regions: Record<string, BBox>;
}

export function draftFromParsed(parsed: ParsedReceipt): DraftFromParsed {
  const low: string[] = [];
  const regions: Record<string, BBox> = {};
  const track = (id: string, source: { confidence: number; bbox: BBox | null }) => {
    if (source.confidence < LOW_CONFIDENCE_THRESHOLD) low.push(id);
    if (source.bbox) regions[id] = source.bbox;
  };

  const items = parsed.items.map((item) => {
    const id = newId();
    track(id, item);
    const unit = toWholeRupiah(item.unitPriceMinor);
    const line = toWholeRupiah(item.lineTotalMinor);
    const discount = item.discountMinor ? toWholeRupiah(item.discountMinor) : 0;
    return {
      id,
      name: item.name,
      qty: item.qty,
      unitPriceMinor: unit,
      lineTotalMinor: line !== unit * item.qty ? line : null,
      discountMinor: discount > 0 ? discount : null,
      taxInclusive: parsed.taxInclusive,
      bbox: item.bbox,
      assignments: [],
    };
  });

  const subtotal = items.reduce((a, i) => a + (i.lineTotalMinor ?? i.qty * i.unitPriceMinor) - (i.discountMinor ?? 0), 0);
  const discounts: BillDiscountInput[] = [];
  for (const d of parsed.discounts) {
    const amount = toWholeRupiah(d.amountMinor);
    if (amount <= 0) continue;
    const id = newId();
    track(id, d);
    discounts.push({ id, label: d.label, amountMinor: amount, rateBps: null });
  }
  const discountTotal = discounts.reduce((a, d) => a + (d.amountMinor ?? 0), 0);
  const service = parsed.charges.filter((c) => c.kind === 'service').reduce((a, c) => a + toWholeRupiah(c.amountMinor), 0);

  const charges: BillChargeInput[] = [];
  for (const c of parsed.charges) {
    const amount = toWholeRupiah(c.kind === 'rounding' ? c.amountMinor : Math.abs(c.amountMinor));
    if (amount === 0 && c.rateBps == null) continue;
    const id = newId();
    track(id, c);
    // A tax printed on subtotal + service ("PB1 10%" after "Service 5%") keeps that base.
    let base: BillChargeInput['base'] = 'subtotal';
    if (TAX_CHARGE_KINDS.has(c.kind) && c.rateBps != null && service > 0) {
      const onSubtotal = Math.abs(((subtotal - discountTotal) * c.rateBps) / 10_000 - amount);
      const onService = Math.abs(((subtotal - discountTotal + service) * c.rateBps) / 10_000 - amount);
      if (onService < onSubtotal) base = 'subtotal_service';
    }
    charges.push({ id, kind: c.kind, label: c.label, rateBps: c.kind === 'rounding' ? null : c.rateBps, amountMinor: amount === 0 ? null : amount, base });
  }

  if (parsed.subtotal?.bbox) regions.subtotal = parsed.subtotal.bbox;
  if (parsed.total?.bbox) regions.total = parsed.total.bbox;
  const total = parsed.total ? toWholeRupiah(parsed.total.amountMinor) : null;
  return {
    draft: {
      merchant: parsed.merchant?.value ?? null,
      occurredAt: parsed.occurredAt?.value ?? null,
      printedTotalMinor: total != null && total > 0 ? total : null,
      items,
      charges,
      discounts,
    },
    lowConfidenceIds: low,
    regions,
  };
}

/** The parse has items and a printed total, and its review draft adds up to that total ("Cocok dengan total struk"). */
export function receiptReconciles(parsed: ParsedReceipt): boolean {
  if (!parsed.total || parsed.items.length === 0) return false;
  return receiptDraftTotals(draftFromParsed(parsed).draft).matches === true;
}
