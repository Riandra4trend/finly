import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { rupiah } from './money.ts';
import { billSettlementPlan, netsFromTransfers, pairwiseNet, planTransfers, simplifyDebts, type Transfer } from './settle.ts';

describe('billSettlementPlan', () => {
  it('single payer: everyone owes the payer their share', () => {
    const plan = billSettlementPlan(
      [
        { participantId: 'andi', totalMinor: rupiah(49_665) },
        { participantId: 'budi', totalMinor: rupiah(49_665) },
        { participantId: 'citra', totalMinor: rupiah(72_765) },
      ],
      [{ participantId: 'andi', amountPaidMinor: rupiah(172_095) }],
    );
    expect(plan.differenceMinor).toBe(0);
    expect(plan.obligations).toEqual([
      { fromId: 'citra', toId: 'andi', amountMinor: rupiah(72_765) },
      { fromId: 'budi', toId: 'andi', amountMinor: rupiah(49_665) },
    ]);
  });

  it('multi payer: obligations come from nets', () => {
    const plan = billSettlementPlan(
      [
        { participantId: 'a', totalMinor: rupiah(100_000) },
        { participantId: 'b', totalMinor: rupiah(100_000) },
        { participantId: 'c', totalMinor: rupiah(100_000) },
      ],
      [
        { participantId: 'a', amountPaidMinor: rupiah(200_000) },
        { participantId: 'b', amountPaidMinor: rupiah(100_000) },
      ],
    );
    expect(plan.obligations).toEqual([{ fromId: 'c', toId: 'a', amountMinor: rupiah(100_000) }]);
  });

  it('an accepted difference stays with the payers in proportion to what they paid', () => {
    const plan = billSettlementPlan(
      [
        { participantId: 'a', totalMinor: rupiah(50_000) },
        { participantId: 'b', totalMinor: rupiah(50_000) },
      ],
      [{ participantId: 'a', amountPaidMinor: rupiah(101_000) }],
    );
    expect(plan.differenceMinor).toBe(rupiah(1_000));
    expect(plan.payerDifference.get('a')).toBe(rupiah(1_000));
    expect(plan.obligations).toEqual([{ fromId: 'b', toId: 'a', amountMinor: rupiah(50_000) }]);
  });
});

describe('simplifyDebts', () => {
  it('collapses a chain', () => {
    const res = simplifyDebts([
      { fromId: 'a', toId: 'b', amountMinor: 100 },
      { fromId: 'b', toId: 'c', amountMinor: 100 },
    ]);
    expect(res.after).toEqual([{ fromId: 'a', toId: 'c', amountMinor: 100 }]);
    expect(res.improves).toBe(true);
  });

  it('pairwise netting keeps one transfer per pair', () => {
    expect(
      pairwiseNet([
        { fromId: 'a', toId: 'b', amountMinor: 300 },
        { fromId: 'b', toId: 'a', amountMinor: 100 },
      ]),
    ).toEqual([{ fromId: 'a', toId: 'b', amountMinor: 200 }]);
  });

  it('property: preserves every net, the total owed never grows, at most n - 1 transfers, deterministic', () => {
    const members = ['m0', 'm1', 'm2', 'm3', 'm4', 'm5', 'm6'];
    const transfer = fc
      .record({ from: fc.constantFrom(...members), to: fc.constantFrom(...members), amount: fc.integer({ min: 1, max: 5_000_000 }) })
      .filter((t) => t.from !== t.to)
      .map((t): Transfer => ({ fromId: t.from, toId: t.to, amountMinor: t.amount * 100 }));
    fc.assert(
      fc.property(fc.array(transfer, { maxLength: 30 }), (obligations) => {
        const res = simplifyDebts(obligations);
        expect(netsFromTransfers(res.after)).toEqual(netsFromTransfers(obligations));
        const nonZero = [...res.nets.values()].filter((v) => v !== 0).length;
        expect(res.after.length).toBeLessThanOrEqual(Math.max(0, nonZero - 1));
        const owedBefore = [...res.nets.values()].filter((v) => v > 0).reduce((a, b) => a + b, 0);
        expect(res.after.reduce((a, t) => a + t.amountMinor, 0)).toBe(owedBefore);
        expect(res.after.every((t) => t.amountMinor > 0)).toBe(true);
        expect(simplifyDebts(obligations).after).toEqual(res.after);
      }),
      { numRuns: 500 },
    );
  });

  it('refuses nets that do not sum to zero', () => {
    expect(() => planTransfers(new Map([['a', 1]]))).toThrow();
  });
});
