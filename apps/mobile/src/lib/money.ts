// Money display and input parsing for the UI: a thin adapter over
// @finly/domain, which owns the formatter and the shorthand parser.
//
// Amounts are integers in ISO 4217 minor units; IDR is stored in sen
// (ADR-007: Rp 1 = 100). Display is id-ID: "Rp 1.250.000", with ",50" only when
// the sen part is non-zero. User input is whole rupiah.
import {
  copyableRupiah,
  exponentOf,
  formatMoney as formatDomainMoney,
  isWholeRupiah,
  parseRupiah,
} from '@finly/domain';

export type MinorAmount = number | bigint | string;

export function currencyExponent(currency: string): number {
  return exponentOf(currency);
}

/** Accepts the wire forms of a minor amount and returns a safe integer. */
function toNumber(value: MinorAmount): number {
  let n: number;
  if (typeof value === 'bigint') n = Number(value);
  else if (typeof value === 'number') n = value;
  else {
    if (!/^-?\d+$/.test(value.trim())) throw new RangeError('Money amounts must be integer strings in minor units');
    n = Number(value.trim());
  }
  if (!Number.isSafeInteger(n)) throw new RangeError('Money amounts must be safe integers in minor units');
  return n;
}

export interface FormatMoneyOptions {
  /** 'auto' shows "-" for negatives; 'always' also shows "+"; 'never' shows neither. */
  sign?: 'auto' | 'always' | 'never';
  /** Omit the currency symbol ("1.250.000"). */
  bare?: boolean;
}

/** Formats minor units: formatMoney(125000000) === "Rp 1.250.000". */
export function formatMoney(minor: MinorAmount, currency = 'IDR', options: FormatMoneyOptions = {}): string {
  const value = toNumber(minor);
  const sign = options.sign ?? 'auto';
  return formatDomainMoney(
    { amountMinor: sign === 'never' ? Math.abs(value) : value, currency },
    { plusSign: sign === 'always', noSymbol: options.bare === true },
  );
}

/** Whole rupiah (or other major units) to minor units. */
export function toMinor(major: number, currency = 'IDR'): number {
  return Math.round(major * 10 ** currencyExponent(currency));
}

/** Minor units to a plain digit string of whole rupiah, for "Salin jumlah". */
// IDR-only in the MVP: the currency argument is accepted for call-site symmetry.
export function toMajorDigits(minor: MinorAmount, _currency = 'IDR'): string {
  return copyableRupiah(toNumber(minor));
}

/**
 * Parses what a person types as a whole-rupiah amount and returns minor units,
 * or null when it is not a non-negative whole-rupiah amount.
 * "50rb" → 5_000_000 (Rp 50.000), "1,2jt" → 120_000_000, "1.250.000" → 125_000_000.
 */
export function parseMoneyInput(input: string, _currency = 'IDR'): number | null {
  const minor = parseRupiah(input);
  if (minor === null || minor < 0 || !isWholeRupiah(minor)) return null;
  return minor;
}
