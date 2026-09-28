// Critical tests (F3): the receipt parser on the DEMO receipts (items,
// charges, total), amount formats, and the reconciliation arithmetic of the
// review draft. Pure: no database, no OCR.
import { receiptDraftTotals, ReceiptDraft } from '@finly/validation';
import { describe, expect, it } from 'vitest';
import { draftFromParsed } from './draft.ts';
import { DEMO_RECEIPTS } from './fixtures/demo-receipts.ts';
import { parseAmountToken, parseReceipt, type ReceiptLineInput } from './parser.ts';

const NOW = new Date('2026-09-28T12:00:00+07:00');

function asLines(texts: readonly string[], confidence = 0.95): ReceiptLineInput[] {
  return texts.map((text, i) => ({ text, bbox: { x: 10, y: 10 + i * 40, w: 500, h: 30 }, confidence }));
}

describe('parseAmountToken', () => {
  it.each([
    ['35.000', 3_500_000],
    ['35,000', 3_500_000],
    ['Rp35.000,00', 3_500_000],
    ['Rp35.000', 3_500_000],
    ['35.000,-', 3_500_000],
    ['1.250.000', 125_000_000],
    ['35000', 3_500_000],
    ['-5.000', -500_000],
    ['(5.000)', -500_000],
    ['-Rp10.300,00', -1_030_000],
    ['=5..000', -500_000],
    ['-Rpl0.300,00', -1_030_000],
    ['3S.OOO'.replace('S', '5'), 3_500_000],
    ['120', 12_000],
  ])('%s → %i sen', (token, expected) => {
    expect(parseAmountToken(token)).toBe(expected);
  });

  it.each(['12/09/2026', '19:30', '000123', '4', '12', '600ml', '0812345678', '01.234.567.8-901.000', '5%'])('%s is not money', (token) => {
    expect(parseAmountToken(token)).toBeNull();
  });
});

describe('parseReceipt on the DEMO receipts', () => {
  for (const receipt of DEMO_RECEIPTS) {
    it(receipt.id, () => {
      const parsed = parseReceipt(asLines(receipt.lines), { now: NOW });
      const e = receipt.expected;
      expect(parsed.merchant?.value).toBe(e.merchant);
      expect(parsed.occurredAt?.value).toBe(e.occurredAt);
      expect(parsed.items.map((i) => ({ name: i.name, qty: i.qty, unitPriceMinor: i.unitPriceMinor, lineTotalMinor: i.lineTotalMinor, ...(i.discountMinor ? { discountMinor: i.discountMinor } : {}) }))).toEqual(e.items);
      expect(parsed.subtotal?.amountMinor ?? null).toBe(e.subtotalMinor);
      expect(parsed.charges.map((c) => ({ kind: c.kind, rateBps: c.rateBps, amountMinor: c.amountMinor }))).toEqual(e.charges);
      expect(parsed.discounts.map((d) => d.amountMinor)).toEqual(e.discountsMinor);
      expect(parsed.total?.amountMinor).toBe(e.totalMinor);
      expect(parsed.taxInclusive).toBe(e.taxInclusive);
      // Every item points at its lines (for the review overlay).
      for (const item of parsed.items) {
        expect(item.lineIndexes.length).toBeGreaterThan(0);
        expect(item.bbox).not.toBeNull();
      }
    });
  }

  it('the review draft of every DEMO receipt reconciles with its printed total', () => {
    for (const receipt of DEMO_RECEIPTS) {
      const { draft, lowConfidenceIds } = draftFromParsed(parseReceipt(asLines(receipt.lines), { now: NOW }));
      expect(ReceiptDraft.safeParse(draft).success).toBe(true);
      const totals = receiptDraftTotals(draft);
      expect(totals.printedTotalMinor, receipt.id).toBe(receipt.expected.totalMinor);
      expect(totals.computedTotalMinor, receipt.id).toBe(receipt.expected.totalMinor);
      expect(totals.matches, receipt.id).toBe(true);
      expect(lowConfidenceIds, receipt.id).toEqual([]);
    }
  });

  it('keeps PB1 on subtotal + service as the charge base', () => {
    const warung = DEMO_RECEIPTS.find((r) => r.id === 'demo-warung');
    const { draft } = draftFromParsed(parseReceipt(asLines(warung?.lines ?? []), { now: NOW }));
    expect(draft.charges.find((c) => c.kind === 'tax_pb1')?.base).toBe('subtotal_service');
    expect(draft.charges.find((c) => c.kind === 'service')?.base).toBe('subtotal');
  });

  it('marks tax-inclusive items and adds no tax charge', () => {
    const toko = DEMO_RECEIPTS.find((r) => r.id === 'demo-toko');
    const { draft } = draftFromParsed(parseReceipt(asLines(toko?.lines ?? []), { now: NOW }));
    expect(draft.items.every((i) => i.taxInclusive)).toBe(true);
    expect(draft.charges).toEqual([]);
  });
});

describe('parseReceipt heuristics', () => {
  it('reads "Total" before "Grand Total" as the subtotal, "PBL" as PB1, and the rounding sign from the total', () => {
    const parsed = parseReceipt(
      asLines(['Mie Goreng 20.000', 'Total 20.000', 'PBL 10% 2.000', 'Pembulatan 100', 'Grand Total 21.900', 'Tunai 50.000']),
      { now: NOW },
    );
    expect(parsed.items).toHaveLength(1);
    expect(parsed.subtotal?.amountMinor).toBe(2_000_000);
    expect(parsed.charges.map((c) => [c.kind, c.label, c.amountMinor])).toEqual([
      ['tax_pb1', 'PB1', 200_000],
      ['rounding', 'Pembulatan', -10_000],
    ]);
    expect(parsed.total?.amountMinor).toBe(2_190_000);
  });

  it('repairs an OCR slip in a charge printed with its rate when that makes the total add up, and flags it', () => {
    const parsed = parseReceipt(
      asLines(['Nasi Goreng 95.000', 'Subtotal 95.000', 'Service 5% 4.750', 'PB1 10% 9.915', 'Pembulatan =225', 'TOTAL 109.500']),
      { now: NOW },
    );
    expect(parsed.charges.map((c) => [c.kind, c.amountMinor])).toEqual([
      ['service', 475_000],
      ['tax_pb1', 997_500],
      ['rounding', -22_500],
    ]);
    const { lowConfidenceIds, draft } = draftFromParsed(parsed);
    expect(lowConfidenceIds).toEqual([draft.charges[1]?.id]);
    expect(receiptDraftTotals(draft).matches).toBe(true);
  });

  it('skips OCR-garbled DEMO banners when looking for the merchant', () => {
    expect(parseReceipt(asLines(['* kk  DEMO  * kk', 'WARUNG NUSANTARA DEMO', 'Bakso 15.000', 'Total 15.000'])).merchant?.value).toBe('Warung Nusantara Demo');
  });

  it('treats a "Promo" item name as an item and "Diskon" under an item as its line discount', () => {
    const parsed = parseReceipt(asLines(['Paket Promo Hemat 25.000', 'Diskon 5.000', 'Total 20.000']), { now: NOW });
    expect(parsed.items).toEqual([expect.objectContaining({ name: 'Paket Promo Hemat', lineTotalMinor: 2_500_000, discountMinor: 500_000 })]);
    expect(parsed.total?.amountMinor).toBe(2_000_000);
  });

  it('computes a charge printed only as a rate', () => {
    const parsed = parseReceipt(asLines(['Sate Ayam 50.000', 'Subtotal 50.000', 'Service 10%', 'Total 55.000']), { now: NOW });
    expect(parsed.charges).toEqual([expect.objectContaining({ kind: 'service', rateBps: 1000, amountMinor: 500_000 })]);
  });

  it('ignores payment and change lines after the total', () => {
    const parsed = parseReceipt(asLines(['Bakso 15.000', 'Total 15.000', 'Tunai 50.000', 'Kembali 35.000']), { now: NOW });
    expect(parsed.items).toHaveLength(1);
    expect(parsed.total?.amountMinor).toBe(1_500_000);
    expect(parsed.charges).toEqual([]);
  });

  it('marks items low confidence when they do not add up to the printed subtotal', () => {
    const parsed = parseReceipt(asLines(['Nasi Uduk 15.000', 'Subtotal 40.000', 'Total 40.000'], 0.7), { now: NOW });
    const { lowConfidenceIds, draft } = draftFromParsed(parsed);
    expect(lowConfidenceIds).toContain(draft.items[0]?.id);
    expect(receiptDraftTotals(draft)).toMatchObject({ computedTotalMinor: 1_500_000, printedTotalMinor: 4_000_000, differenceMinor: 2_500_000, matches: false });
  });

  it('never throws on noise', () => {
    expect(parseReceipt(asLines(['', '////', '12', 'Rp', '-', '9999999999999999999'])).items).toEqual([]);
  });
});

describe('receiptDraftTotals (reconciliation arithmetic)', () => {
  const item = (id: string, unit: number, qty = 1, extra: Partial<ReceiptDraft['items'][number]> = {}) => ({
    id,
    name: id,
    qty,
    unitPriceMinor: unit,
    lineTotalMinor: null,
    discountMinor: null,
    taxInclusive: false,
    bbox: null,
    assignments: [],
    ...extra,
  });
  const base = { merchant: null, occurredAt: null };

  it('items - discounts + charges (rates on their base) + rounding', () => {
    const totals = receiptDraftTotals({
      ...base,
      printedTotalMinor: 12_000_000,
      items: [item('a', 5_000_000, 2)],
      discounts: [{ id: 'd', label: null, amountMinor: 1_000_000, rateBps: null }],
      charges: [
        { id: 's', kind: 'service', label: null, rateBps: 500, amountMinor: null, base: 'subtotal' },
        { id: 't', kind: 'tax_pb1', label: null, rateBps: 1000, amountMinor: null, base: 'subtotal_service' },
        { id: 'r', kind: 'rounding', label: null, rateBps: null, amountMinor: 4_500, base: 'subtotal' },
      ],
    });
    // 100.000 - 10.000 = 90.000; service 4.500; PB1 10% of 94.500 = 9.450; rounding +45 → 104.000 + ... see below
    expect(totals.itemsSubtotalMinor).toBe(10_000_000);
    expect(totals.discountTotalMinor).toBe(1_000_000);
    expect(totals.chargesTotalMinor).toBe(450_000 + 945_000 + 4_500);
    expect(totals.computedTotalMinor).toBe(10_000_000 - 1_000_000 + 450_000 + 945_000 + 4_500);
    expect(totals.differenceMinor).toBe(12_000_000 - totals.computedTotalMinor);
    expect(totals.matches).toBe(false);
  });

  it('printed line totals and line discounts win over qty x price; tax skips tax-inclusive lines', () => {
    const totals = receiptDraftTotals({
      ...base,
      printedTotalMinor: 5_400_000,
      items: [item('a', 2_000_000, 3, { lineTotalMinor: 5_000_000, discountMinor: 500_000 }), item('b', 1_000_000, 1, { taxInclusive: true })],
      discounts: [],
      charges: [{ id: 't', kind: 'tax_pb1', label: null, rateBps: 1000, amountMinor: null, base: 'subtotal' }],
    });
    // (50.000 - 5.000) + 10.000 = 55.000; tax 10% of the taxable 45.000 = 4.500 → 59.500
    expect(totals.computedTotalMinor).toBe(5_950_000);
    expect(totals.matches).toBe(false);
  });

  it('without a printed total there is no verdict and no difference', () => {
    const totals = receiptDraftTotals({ ...base, printedTotalMinor: null, items: [item('a', 1_000_000)], discounts: [], charges: [] });
    expect(totals).toMatchObject({ computedTotalMinor: 1_000_000, differenceMinor: 0, matches: null });
  });
});
