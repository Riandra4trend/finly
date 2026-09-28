// Largest-remainder allocation with a rounding unit (ADR-006).
//
// Every share starts at its exact proportional value floored to the unit. The
// leftover is handed out one unit at a time to the largest fractional
// remainders; ties go to the lower index (the caller passes participants in
// position order, then id). A leftover smaller than one unit (a total that is
// not a multiple of the unit) goes to the next share in the same order.
// Guarantees: shares sum exactly to the total, the result is deterministic, and
// each share differs from its exact proportional value by less than one unit.

import { fromBig, MoneyError } from './money.ts';

export function allocateBig(total: bigint, weights: readonly bigint[], unit: bigint = 1n): bigint[] {
  if (unit <= 0n) throw new MoneyError('allocation unit must be positive');
  if (weights.length === 0) {
    if (total === 0n) return [];
    throw new MoneyError('cannot allocate to nobody');
  }
  if (weights.some((w) => w < 0n)) throw new MoneyError('weights must be non-negative');
  const weightSum = weights.reduce((a, b) => a + b, 0n);
  if (weightSum === 0n) {
    if (total === 0n) return weights.map(() => 0n);
    throw new MoneyError('weights sum to zero');
  }
  if (total < 0n) return allocateBig(-total, weights, unit).map((v) => -v);

  const step = unit * weightSum;
  const shares = weights.map((w) => ((total * w) / step) * unit);
  const remainders = weights.map((w, i) => total * w - (shares[i] ?? 0n) * weightSum);
  let leftover = total - shares.reduce((a, b) => a + b, 0n);
  const order = weights
    .map((_, i) => i)
    .sort((a, b) => {
      const ra = remainders[a] ?? 0n;
      const rb = remainders[b] ?? 0n;
      if (ra !== rb) return ra > rb ? -1 : 1;
      return a - b;
    });
  for (const i of order) {
    if (leftover <= 0n) break;
    const give = leftover < unit ? leftover : unit;
    shares[i] = (shares[i] ?? 0n) + give;
    leftover -= give;
  }
  return shares;
}

/**
 * allocateLargestRemainder(total, weights, unit) over safe-integer minor units.
 * Weights may be numbers or bigints (for example rational numerators on a
 * common denominator).
 */
export function allocateLargestRemainder(
  totalMinor: number,
  weights: readonly (number | bigint)[],
  unitMinor = 1,
): number[] {
  if (!Number.isSafeInteger(totalMinor)) throw new MoneyError('total must be a safe integer');
  if (!Number.isSafeInteger(unitMinor)) throw new MoneyError('unit must be a safe integer');
  const w = weights.map((x) => {
    if (typeof x === 'number' && !Number.isSafeInteger(x)) throw new MoneyError('weights must be integers');
    return BigInt(x);
  });
  return allocateBig(BigInt(totalMinor), w, BigInt(unitMinor)).map(fromBig);
}

/** Equal split: allocateLargestRemainder with weight 1 each. */
export function splitEqually(totalMinor: number, count: number, unitMinor = 1): number[] {
  return allocateLargestRemainder(totalMinor, Array.from({ length: count }, () => 1), unitMinor);
}
