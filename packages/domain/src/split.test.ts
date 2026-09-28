import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { rupiah } from './money.ts';
import { computeSplit, type SplitInput, type SplitItem } from './split.ts';

const A = 'andi';
const B = 'budi';
const C = 'citra';
const people = [{ id: A }, { id: B }, { id: C }];

const item = (id: string, qty: number, price: number, who: string[], extra: Partial<SplitItem> = {}): SplitItem => ({
  id,
  name: id,
  qty,
  unitPriceMinor: rupiah(price),
  assignments: who.map((participantId) => ({ participantId, weight: 1 })),
  ...extra,
});

// DEMO restaurant bill (synthetic): subtotal 149.000, service 5%, PB1 10% on subtotal + service.
const demo: SplitInput = {
  currency: 'IDR',
  mode: 'by_item',
  roundingUnitMinor: 100,
  participants: people,
  items: [item('nasi_goreng', 2, 35_000, [A, B]), item('es_teh', 3, 8_000, [A, B, C]), item('ayam_bakar', 1, 55_000, [C])],
  charges: [
    { id: 'svc', kind: 'service', rateBps: 500, base: 'subtotal' },
    { id: 'pb1', kind: 'tax_pb1', rateBps: 1000, base: 'subtotal_service' },
  ],
};

const totals = (res: ReturnType<typeof computeSplit>): number[] => res.shares.map((s) => s.totalMinor);

describe('computeSplit by item', () => {
  it('splits items, service and PB1 exactly', () => {
    const res = computeSplit(demo);
    expect(res.ok).toBe(true);
    expect(res.itemsSubtotalMinor).toBe(rupiah(149_000));
    expect(res.charges.map((c) => c.amountMinor)).toEqual([rupiah(7_450), rupiah(15_645)]);
    expect(res.totalMinor).toBe(rupiah(172_095));
    expect(totals(res)).toEqual([rupiah(49_665), rupiah(49_665), rupiah(72_765)]);
    const andi = res.shares[0];
    expect(andi?.itemsSubtotalMinor).toBe(rupiah(43_000));
    expect(andi?.charges.map((c) => c.amountMinor)).toEqual([rupiah(2_150), rupiah(4_515)]);
    expect(andi?.roundingMinor).toBe(0);
  });

  it('rounds to Rp 1.000 and still sums to the total', () => {
    const res = computeSplit({ ...demo, roundingUnitMinor: rupiah(1_000) });
    expect(totals(res)).toEqual([rupiah(50_000), rupiah(49_095), rupiah(73_000)]);
    expect(totals(res).reduce((a, b) => a + b, 0)).toBe(res.totalMinor);
    for (const s of res.shares) {
      expect(s.itemsSubtotalMinor - s.discountMinor + s.chargesMinor + s.roundingMinor).toBe(s.totalMinor);
    }
  });

  it('blocks unassigned items unless the remainder is split equally', () => {
    const input: SplitInput = { ...demo, items: [...demo.items, item('kerupuk', 1, 9_000, [])] };
    const blocked = computeSplit(input);
    expect(blocked.ok).toBe(false);
    expect(blocked.issues.find((i) => i.code === 'unassigned_items')?.itemIds).toEqual(['kerupuk']);
    const shared = computeSplit({ ...input, splitRemainderEqually: true });
    expect(shared.ok).toBe(true);
    expect(shared.shares[0]?.items.find((i) => i.itemId === 'kerupuk')?.amountMinor).toBe(rupiah(3_000));
  });

  it('skips tax on tax-inclusive lines', () => {
    const res = computeSplit({
      ...demo,
      items: [item('paket', 1, 100_000, [A], { taxInclusive: true }), item('jus', 1, 20_000, [B])],
      charges: [{ id: 'pb1', kind: 'tax_pb1', rateBps: 1000, base: 'subtotal' }],
      participants: [{ id: A }, { id: B }],
    });
    expect(res.charges[0]?.amountMinor).toBe(rupiah(2_000));
    expect(totals(res)).toEqual([rupiah(100_000), rupiah(22_000)]);
  });

  it('prorates bill discounts and line discounts', () => {
    const res = computeSplit({
      ...demo,
      items: [item('a', 1, 60_000, [A], { discountMinor: rupiah(10_000) }), item('b', 1, 50_000, [B])],
      participants: [{ id: A }, { id: B }],
      discounts: [{ id: 'promo', amountMinor: rupiah(20_000) }],
      charges: [],
    });
    expect(res.itemsSubtotalMinor).toBe(rupiah(100_000));
    expect(res.totalMinor).toBe(rupiah(80_000));
    expect(totals(res)).toEqual([rupiah(40_000), rupiah(40_000)]);
    expect(res.shares[0]?.discountMinor).toBe(rupiah(10_000));
  });

  it('keeps a printed amount over a rate and reports differences from the printed total', () => {
    const res = computeSplit({
      ...demo,
      charges: [{ id: 'svc', kind: 'service', rateBps: 500, amountMinor: rupiah(7_500), base: 'subtotal' }],
      printedTotalMinor: rupiah(160_000),
    });
    expect(res.totalMinor).toBe(rupiah(156_500));
    expect(res.differenceMinor).toBe(rupiah(3_500));
    expect(res.issues.some((i) => i.code === 'total_mismatch' && !i.blocking)).toBe(true);
  });

  it('flags a PB1 rate above 10% without changing it', () => {
    const res = computeSplit({ ...demo, charges: [{ id: 'pb1', kind: 'tax_pb1', rateBps: 1100, base: 'subtotal' }] });
    expect(res.issues.some((i) => i.code === 'pb1_rate_high')).toBe(true);
    expect(res.charges[0]?.amountMinor).toBe(rupiah(16_390));
  });
});

describe('computeSplit other modes', () => {
  it('splits equally with the largest remainder', () => {
    const res = computeSplit({ ...demo, mode: 'equal', items: [item('total', 1, 100_000, [])], charges: [] });
    expect(totals(res)).toEqual([3_333_400, 3_333_300, 3_333_300]);
  });

  it('uses custom amounts and checks their sum', () => {
    const base = { ...demo, mode: 'custom' as const, items: [item('total', 1, 100_000, [])], charges: [] };
    const ok = computeSplit({
      ...base,
      participants: [
        { id: A, customAmountMinor: rupiah(50_000) },
        { id: B, customAmountMinor: rupiah(30_000) },
        { id: C, customAmountMinor: rupiah(20_000) },
      ],
    });
    expect(ok.ok).toBe(true);
    expect(totals(ok)).toEqual([rupiah(50_000), rupiah(30_000), rupiah(20_000)]);
    const bad = computeSplit({ ...base, participants: [{ id: A, customAmountMinor: rupiah(50_000) }, { id: B, customAmountMinor: rupiah(30_000) }] });
    expect(bad.ok).toBe(false);
    expect(bad.issues[0]).toMatchObject({ code: 'custom_sum_mismatch', differenceMinor: rupiah(20_000) });
    const rest = computeSplit({ ...base, splitRemainderEqually: true, participants: [{ id: A, customAmountMinor: rupiah(50_000) }, { id: B }, { id: C }] });
    expect(totals(rest)).toEqual([rupiah(50_000), rupiah(25_000), rupiah(25_000)]);
  });

  it('splits by percentage', () => {
    const res = computeSplit({
      ...demo,
      mode: 'percentage',
      participants: [
        { id: A, percentageBps: 5_000 },
        { id: B, percentageBps: 3_000 },
        { id: C, percentageBps: 2_000 },
      ],
    });
    expect(res.ok).toBe(true);
    // Exact 86.047,50 / 51.628,50 / 34.419: the spare Rp 1 goes to the first tie.
    expect(totals(res)).toEqual([8_604_800, 5_162_800, 3_441_900]);
  });
});

describe('computeSplit properties', () => {
  it('shares always sum exactly to the bill total and each breakdown sums to its share', () => {
    const ids = ['p0', 'p1', 'p2', 'p3', 'p4', 'p5'];
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 6 }),
        fc.array(
          fc.record({
            qty: fc.integer({ min: 1, max: 5 }),
            price: fc.integer({ min: 1, max: 500_000 }),
            who: fc.subarray(ids, { minLength: 1 }),
            taxInclusive: fc.boolean(),
            discount: fc.integer({ min: 0, max: 1_000 }),
          }),
          { minLength: 1, maxLength: 15 },
        ),
        fc.option(fc.integer({ min: 0, max: 1_500 }), { nil: null }),
        fc.option(fc.integer({ min: 0, max: 1_100 }), { nil: null }),
        fc.constantFrom(100, 10_000, 50_000, 100_000),
        (count, rows, svc, tax, unit) => {
          const participants = ids.slice(0, count).map((id) => ({ id }));
          const items = rows.map((row, i) =>
            item(`i${i}`, row.qty, row.price, row.who.filter((w) => participants.some((p) => p.id === w)), {
              taxInclusive: row.taxInclusive,
              discountMinor: rupiah(Math.min(row.discount, row.price * row.qty)),
            }),
          );
          const res = computeSplit({
            currency: 'IDR',
            mode: 'by_item',
            roundingUnitMinor: unit,
            participants,
            items,
            splitRemainderEqually: true,
            charges: [
              ...(svc != null ? [{ id: 's', kind: 'service' as const, rateBps: svc, base: 'subtotal' as const }] : []),
              ...(tax != null ? [{ id: 't', kind: 'tax_pb1' as const, rateBps: tax, base: 'subtotal_service' as const }] : []),
            ],
          });
          expect(res.ok).toBe(true);
          expect(res.shares.reduce((a, s) => a + s.totalMinor, 0)).toBe(res.totalMinor);
          for (const s of res.shares) {
            expect(s.itemsSubtotalMinor - s.discountMinor + s.chargesMinor + s.roundingMinor).toBe(s.totalMinor);
          }
          expect(res.shares.reduce((a, s) => a + s.itemsSubtotalMinor, 0)).toBe(res.itemsSubtotalMinor);
        },
      ),
      { numRuns: 300 },
    );
  });
});
