// Pure review-draft operations: list upserts, merge/split lines (the bill
// editor's rules), tax-inclusive toggle, and a new item from an OCR line the
// parser did not use.
import { parseRupiah, SEN_PER_RUPIAH } from '@finly/domain';
import type { BBox, BillItemInput, ReceiptDraft } from '@finly/validation';

import { emptyItem, mergeWithNext, splitLine, type Draft } from '@/features/bills/draft';

export function upsertById<T extends { id: string }>(list: readonly T[], entry: T): T[] {
  return list.some((x) => x.id === entry.id) ? list.map((x) => (x.id === entry.id ? entry : x)) : [...list, entry];
}

export function removeById<T extends { id: string }>(list: readonly T[], id: string): T[] {
  return list.filter((x) => x.id !== id);
}

/** Runs one of the bill editor's item operations on the review's items. */
function onItems(draft: ReceiptDraft, fn: (d: Draft) => Draft): ReceiptDraft {
  return { ...draft, items: fn({ items: draft.items } as Draft).items };
}

export const mergeItemWithNext = (draft: ReceiptDraft, itemId: string) => onItems(draft, (d) => mergeWithNext(d, itemId));
export const splitItem = (draft: ReceiptDraft, itemId: string) => onItems(draft, (d) => splitLine(d, itemId));

export function setTaxInclusive(draft: ReceiptDraft, value: boolean): ReceiptDraft {
  return { ...draft, items: draft.items.map((i) => ({ ...i, taxInclusive: value })) };
}

/** "Es Teh Manis 6.000" → an item named "Es Teh Manis" at Rp 6.000 (0 when no price is readable). */
export function itemFromLine(text: string, bbox: BBox): BillItemInput {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  const match = /^(.*?)\s*((?:rp\.?\s*)?\d[\d.,]*)\s*$/i.exec(cleaned);
  const amount = match?.[2] ? parseRupiah(match[2]) : null;
  const price = amount != null && amount > 0 ? Math.round(amount / SEN_PER_RUPIAH) * SEN_PER_RUPIAH : 0;
  const name = (price > 0 && match?.[1] ? match[1] : cleaned).replace(/[\s.:*#-]+$/, '').slice(0, 120);
  return { ...emptyItem(), name, unitPriceMinor: price, bbox };
}
