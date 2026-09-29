// Money in integer minor units plus a currency code (SPEC §5, ADR-007).
// IDR is stored in sen (exponent 2): Rp 1 = 100 minor units. MVP deviation
// from ADR-006: amounts are JavaScript safe integers (|n| < 2^53, about
// Rp 90 trillion), not bigint, so they travel through JSON as plain numbers.
// Intermediate products that could overflow are computed in bigint.

export type CurrencyCode = string;

export interface Money {
  amountMinor: number;
  currency: CurrencyCode;
}

/** ISO 4217 exponents for the currencies Finly knows. IDR is 2 (sen). */
export const CURRENCY_EXPONENT: Readonly<Record<string, number>> = { IDR: 2 };

export const DEFAULT_CURRENCY = 'IDR';

/** Minor units in one IDR rupiah. */
export const SEN_PER_RUPIAH = 100;

/** Rounding units allowed for split allocation, in IDR minor units (Rp 1, 100, 500, 1.000). */
export const ROUNDING_UNITS_MINOR = [100, 10_000, 50_000, 100_000] as const;
export type RoundingUnitMinor = (typeof ROUNDING_UNITS_MINOR)[number];

export class MoneyError extends Error {
  override name = 'MoneyError';
}

export function exponentOf(currency: CurrencyCode): number {
  const exp = CURRENCY_EXPONENT[currency];
  if (exp === undefined) throw new MoneyError(`unsupported currency ${currency}`);
  return exp;
}

/** Minor units in one major unit of the currency (100 for IDR). */
export function minorPerMajor(currency: CurrencyCode): number {
  return 10 ** exponentOf(currency);
}

export function isMinor(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value);
}

export function assertMinor(value: number, what = 'amount'): number {
  if (!Number.isSafeInteger(value)) throw new MoneyError(`${what} must be a safe integer in minor units`);
  return value;
}

/** Whole rupiah to sen. `rupiah(50_000)` is 5_000_000. */
export function rupiah(whole: number): number {
  if (!Number.isSafeInteger(whole)) throw new MoneyError('rupiah() takes whole rupiah');
  return assertMinor(whole * SEN_PER_RUPIAH);
}

/** True when an IDR amount is a whole number of rupiah (bills and user input). */
export function isWholeRupiah(amountMinor: number): boolean {
  return amountMinor % SEN_PER_RUPIAH === 0;
}

export function sumMinor(values: Iterable<number>): number {
  let total = 0n;
  for (const v of values) total += BigInt(assertMinor(v));
  return fromBig(total);
}

export function fromBig(value: bigint): number {
  if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new MoneyError('amount out of safe integer range');
  }
  return Number(value);
}

export function money(amountMinor: number, currency: CurrencyCode = DEFAULT_CURRENCY): Money {
  return { amountMinor: assertMinor(amountMinor), currency };
}

export function addMoney(a: Money, b: Money): Money {
  if (a.currency !== b.currency) throw new MoneyError('currency mismatch');
  return money(sumMinor([a.amountMinor, b.amountMinor]), a.currency);
}

function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export interface FormatOptions {
  /** Show the sen part when it is non-zero (captured amounts). Default true. */
  showSen?: boolean;
  /** Prefix positive numbers with "+". */
  plusSign?: boolean;
  /** Omit the "Rp " prefix. */
  noSymbol?: boolean;
}

/**
 * Formats IDR minor units as id-ID: 125_000_000 -> "Rp 1.250.000".
 * Sen are shown ("Rp 1.250.000,50") only when non-zero and showSen is not false.
 * Negative amounts render as "-Rp 1.250.000".
 */
export function formatRupiah(amountMinor: number, options: FormatOptions = {}): string {
  assertMinor(amountMinor);
  const negative = amountMinor < 0;
  const abs = Math.abs(amountMinor);
  const whole = Math.floor(abs / SEN_PER_RUPIAH);
  const sen = abs % SEN_PER_RUPIAH;
  let text = groupThousands(String(whole));
  if (sen !== 0 && options.showSen !== false) text += ',' + String(sen).padStart(2, '0');
  const symbol = options.noSymbol ? '' : 'Rp ';
  const sign = negative ? '-' : options.plusSign && abs > 0 ? '+' : '';
  return `${sign}${symbol}${text}`;
}

/** Formats any supported currency; IDR uses formatRupiah. */
export function formatMoney(value: Money, options: FormatOptions = {}): string {
  if (value.currency === 'IDR') return formatRupiah(value.amountMinor, options);
  const exp = exponentOf(value.currency);
  const factor = 10 ** exp;
  const abs = Math.abs(value.amountMinor);
  const whole = groupThousands(String(Math.floor(abs / factor)));
  const frac = exp > 0 ? ',' + String(abs % factor).padStart(exp, '0') : '';
  return `${value.amountMinor < 0 ? '-' : ''}${value.currency} ${whole}${frac}`;
}

/** Plain rupiah digits for copying into a bank app (F5 Level 1): 4427500 -> "44275". */
export function copyableRupiah(amountMinor: number): string {
  return String(Math.round(amountMinor / SEN_PER_RUPIAH));
}

const MULTIPLIERS: ReadonlyArray<[RegExp, bigint]> = [
  [/(miliar|milyar|mlyr)$/, 1_000_000_000n],
  [/(juta|jt)$/, 1_000_000n],
  [/(ribu|rb|k)$/, 1_000n],
];

/**
 * Parses Indonesian amount text into IDR minor units (sen).
 * Accepts "50rb", "50 ribu", "1,2jt", "1.5jt", "Rp 1.250.000", "Rp1.250.000,00",
 * "IDR 1,250,000.00", "1250000", "Rp 50.000,-", "-25.000".
 * Returns null for anything it cannot read exactly.
 */
export function parseRupiah(input: string): number | null {
  let s = input.trim().toLowerCase().replace(/\s+/g, '');
  if (s === '') return null;
  let negative = false;
  if (s.startsWith('-')) {
    negative = true;
    s = s.slice(1);
  }
  s = s.replace(/^(rp\.?|idr)/, '');
  if (s.startsWith('-')) {
    negative = !negative;
    s = s.slice(1);
  }
  s = s.replace(/[,.]-$/, '');
  let multiplier = 1n;
  let hasSuffix = false;
  for (const [re, m] of MULTIPLIERS) {
    if (re.test(s)) {
      s = s.replace(re, '');
      multiplier = m;
      hasSuffix = true;
      break;
    }
  }
  if (!/^\d[\d.,]*$/.test(s) || /[.,]$/.test(s)) return null;

  let intPart = s;
  let fracPart = '';
  const dots = (s.match(/\./g) ?? []).length;
  const commas = (s.match(/,/g) ?? []).length;
  const lastDot = s.lastIndexOf('.');
  const lastComma = s.lastIndexOf(',');
  const splitAt = (idx: number): void => {
    intPart = s.slice(0, idx);
    fracPart = s.slice(idx + 1);
  };
  if (dots > 0 && commas > 0) {
    splitAt(Math.max(lastDot, lastComma));
  } else if (dots + commas === 1) {
    const idx = dots ? lastDot : lastComma;
    const after = s.length - idx - 1;
    // A single separator followed by exactly 3 digits is a thousands separator,
    // unless a suffix like "jt" makes it a decimal ("1,250jt").
    if (after === 3 && !hasSuffix) intPart = s;
    else splitAt(idx);
  } else if (dots + commas > 1) {
    // Several separators of one kind: all thousands separators.
    intPart = s;
  }
  // Thousands groups must be 3 digits.
  const groups = intPart.split(/[.,]/);
  if (groups.length > 1 && groups.slice(1).some((g) => g.length !== 3)) return null;
  if (groups.length > 1 && (groups[0] === '' || (groups[0] ?? '').length > 3)) return null;
  const intDigits = groups.join('');
  if (!/^\d+$/.test(intDigits) || (fracPart !== '' && !/^\d+$/.test(fracPart))) return null;

  // value = (int + frac / 10^len) * multiplier * 100 sen, which must be an integer.
  const scale = 10n ** BigInt(fracPart.length);
  const numerator = (BigInt(intDigits) * scale + BigInt(fracPart === '' ? '0' : fracPart)) * multiplier * 100n;
  if (numerator % scale !== 0n) return null;
  const sen = numerator / scale;
  if (sen > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  const result = Number(sen);
  return negative ? -result : result;
}
