// Money display and input parsing for the UI.
// TODO(replace with @finly/domain): once packages/domain exports its money
// formatter and shorthand parser, re-export them here and delete these copies.
//
// Amounts are integers in ISO 4217 minor units; IDR is stored in sen
// (ADR-007: Rp 1 = 100). Display is id-ID: "Rp 1.250.000", with ",50" only when
// the sen part is non-zero. User input is whole rupiah.

export type MinorAmount = number | bigint | string;

const EXPONENT: Record<string, number> = { IDR: 2, USD: 2, SGD: 2, MYR: 2, JPY: 0 };
const SYMBOL: Record<string, string> = { IDR: 'Rp', USD: 'US$', SGD: 'S$', MYR: 'RM', JPY: '¥' };

export function currencyExponent(currency: string): number {
  return EXPONENT[currency] ?? 2;
}

function toBigInt(value: MinorAmount): bigint {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) throw new RangeError('Money amounts must be safe integers in minor units');
    return BigInt(value);
  }
  if (!/^-?\d+$/.test(value.trim())) throw new RangeError('Money amounts must be integer strings in minor units');
  return BigInt(value.trim());
}

function group(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export interface FormatMoneyOptions {
  /** 'auto' shows "-" for negatives; 'always' also shows "+"; 'never' shows neither. */
  sign?: 'auto' | 'always' | 'never';
  /** Omit the currency symbol ("1.250.000"). */
  bare?: boolean;
}

/** Formats minor units: formatMoney(125000000) === "Rp 1.250.000". */
export function formatMoney(minor: MinorAmount, currency = 'IDR', options: FormatMoneyOptions = {}): string {
  const value = toBigInt(minor);
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const exp = currencyExponent(currency);
  const scale = 10n ** BigInt(exp);
  const whole = abs / scale;
  const fraction = abs % scale;
  let text = group(whole.toString());
  if (exp > 0 && fraction !== 0n) text += ',' + fraction.toString().padStart(exp, '0');
  if (!options.bare) text = `${SYMBOL[currency] ?? currency} ${text}`;
  const sign = options.sign ?? 'auto';
  if (sign !== 'never' && negative) text = `-${text}`;
  else if (sign === 'always' && value > 0n) text = `+${text}`;
  return text;
}

/** Whole rupiah (or other major units) to minor units. */
export function toMinor(major: number, currency = 'IDR'): number {
  return Math.round(major * 10 ** currencyExponent(currency));
}

/** Minor units to a plain digit string of whole major units, for "Salin jumlah". */
export function toMajorDigits(minor: MinorAmount, currency = 'IDR'): string {
  const value = toBigInt(minor);
  return (value / 10n ** BigInt(currencyExponent(currency))).toString();
}

const SUFFIXES: [RegExp, number][] = [
  [/(jt|juta)$/, 1_000_000],
  [/(rb|ribu|k)$/, 1_000],
];

/**
 * Parses what a person types as a whole-rupiah amount and returns minor units,
 * or null when it is not an amount.
 * "50rb" → 5_000_000 (Rp 50.000), "1,2jt" → 120_000_000, "1.250.000" → 125_000_000,
 * "25000" → 2_500_000.
 */
export function parseMoneyInput(input: string, currency = 'IDR'): number | null {
  let text = input.toLowerCase().replace(/\s+/g, '').replace(/^rp\.?/, '');
  if (!text) return null;
  let multiplier = 1;
  for (const [pattern, factor] of SUFFIXES) {
    if (pattern.test(text)) {
      multiplier = factor;
      text = text.replace(pattern, '');
      break;
    }
  }
  let major: number;
  if (multiplier > 1) {
    // "1,2jt" or "1.5jt": one decimal separator allowed before the suffix.
    if (!/^\d+([.,]\d+)?$/.test(text)) return null;
    major = Math.round(Number(text.replace(',', '.')) * multiplier);
  } else {
    // Dots group thousands ("1.250.000"); no fractions in user input.
    if (!/^\d{1,3}(\.\d{3})*$|^\d+$/.test(text)) return null;
    major = Number(text.replace(/\./g, ''));
  }
  if (!Number.isSafeInteger(major) || major <= 0) return major === 0 ? 0 : null;
  const minor = toMinor(major, currency);
  return Number.isSafeInteger(minor) ? minor : null;
}
