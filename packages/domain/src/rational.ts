// Exact rationals over bigint for the split engine (ADR-033): no rounding
// happens until the final allocation.

export interface Rational {
  readonly n: bigint;
  readonly d: bigint; // always > 0
}

function gcd(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) [x, y] = [y, x % y];
  return x;
}

export function rat(n: bigint | number, d: bigint | number = 1n): Rational {
  let nn = BigInt(n);
  let dd = BigInt(d);
  if (dd === 0n) throw new RangeError('division by zero');
  if (dd < 0n) {
    nn = -nn;
    dd = -dd;
  }
  const g = gcd(nn, dd) || 1n;
  return { n: nn / g, d: dd / g };
}

export const ZERO: Rational = { n: 0n, d: 1n };
export const ONE: Rational = { n: 1n, d: 1n };

export const add = (a: Rational, b: Rational): Rational => rat(a.n * b.d + b.n * a.d, a.d * b.d);
export const sub = (a: Rational, b: Rational): Rational => rat(a.n * b.d - b.n * a.d, a.d * b.d);
export const mul = (a: Rational, b: Rational): Rational => rat(a.n * b.n, a.d * b.d);
export const div = (a: Rational, b: Rational): Rational => rat(a.n * b.d, a.d * b.n);
export const isZero = (a: Rational): boolean => a.n === 0n;
export const sign = (a: Rational): number => (a.n === 0n ? 0 : a.n > 0n ? 1 : -1);

export function sumRat(values: Iterable<Rational>): Rational {
  let acc = ZERO;
  for (const v of values) acc = add(acc, v);
  return acc;
}

/** Nearest integer, halves away from zero. */
export function roundHalfUp(a: Rational): bigint {
  const abs = a.n < 0n ? -a.n : a.n;
  const q = (2n * abs + a.d) / (2n * a.d);
  return a.n < 0n ? -q : q;
}

/** Converts rationals to integer weights over a common denominator. */
export function toCommonWeights(values: readonly Rational[]): bigint[] {
  let lcm = 1n;
  for (const v of values) lcm = (lcm / gcd(lcm, v.d)) * v.d;
  return values.map((v) => v.n * (lcm / v.d));
}

/** Approximate number for display only; never use for money arithmetic. */
export const toNumber = (a: Rational): number => Number(a.n) / Number(a.d);
