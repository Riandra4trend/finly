import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { allocateLargestRemainder, splitEqually } from './allocate.ts';
import { ROUNDING_UNITS_MINOR, rupiah } from './money.ts';

describe('allocateLargestRemainder', () => {
  it('splits Rp 100.000 three ways at Rp 1', () => {
    expect(splitEqually(rupiah(100_000), 3, 100)).toEqual([3_333_400, 3_333_300, 3_333_300]);
  });

  it('breaks ties by position', () => {
    expect(allocateLargestRemainder(rupiah(10), [1, 1, 1], 100)).toEqual([400, 300, 300]);
    expect(allocateLargestRemainder(rupiah(11), [1, 1, 1], 100)).toEqual([400, 400, 300]);
  });

  it('gives the largest remainders the extra units', () => {
    // exact: 1/6, 2/6, 3/6 of Rp 1.000 at Rp 100 -> 166.67, 333.33, 500
    expect(allocateLargestRemainder(rupiah(1_000), [1, 2, 3], rupiah(100))).toEqual([rupiah(200), rupiah(300), rupiah(500)]);
  });

  it('hands a sub-unit residue to the next share in order', () => {
    // Rp 1.050 at Rp 500 over two equal shares -> 525 exact each.
    expect(allocateLargestRemainder(rupiah(1_050), [1, 1], rupiah(500))).toEqual([rupiah(550), rupiah(500)]);
  });

  it('never gives anything to a zero weight', () => {
    expect(allocateLargestRemainder(rupiah(999), [0, 1, 1], 100)).toEqual([0, rupiah(500), rupiah(499)]);
  });

  it('handles negative totals symmetrically', () => {
    expect(allocateLargestRemainder(-rupiah(10), [1, 1, 1], 100)).toEqual([-400, -300, -300]);
  });

  it('property: sums exactly, is deterministic, and stays within one unit of the exact share', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 10_000_000 }).map((x) => x * 100),
        fc.array(fc.integer({ min: 0, max: 1_000 }), { minLength: 1, maxLength: 50 }).filter((w) => w.some((x) => x > 0)),
        fc.constantFrom(...ROUNDING_UNITS_MINOR),
        (total, weights, unit) => {
          const shares = allocateLargestRemainder(total, weights, unit);
          expect(shares.reduce((a, b) => a + b, 0)).toBe(total);
          expect(allocateLargestRemainder(total, weights, unit)).toEqual(shares);
          const W = weights.reduce((a, b) => a + b, 0);
          shares.forEach((s, i) => {
            const exact = (total * (weights[i] ?? 0)) / W;
            expect(Math.abs(s - exact)).toBeLessThan(unit);
            if ((weights[i] ?? 0) === 0) expect(s).toBe(0);
          });
        },
      ),
      { numRuns: 500 },
    );
  });
});
