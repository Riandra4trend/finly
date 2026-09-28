import { describe, expect, it } from 'vitest';

import { formatMoney, parseMoneyInput, toMajorDigits } from './money';

describe('formatMoney (IDR in sen, ADR-007)', () => {
  it('formats whole rupiah in id-ID style', () => {
    expect(formatMoney(125_000_000)).toBe('Rp 1.250.000');
    expect(formatMoney(0)).toBe('Rp 0');
    expect(formatMoney(100)).toBe('Rp 1');
    expect(formatMoney('5000000')).toBe('Rp 50.000');
    expect(formatMoney(123_456_789_000n)).toBe('Rp 1.234.567.890');
  });

  it('shows sen only when non-zero', () => {
    expect(formatMoney('12500050')).toBe('Rp 125.000,50');
    expect(formatMoney(12_500_005)).toBe('Rp 125.000,05');
  });

  it('handles signs', () => {
    expect(formatMoney(-5_000_000)).toBe('-Rp 50.000');
    expect(formatMoney(7_500_000, 'IDR', { sign: 'always' })).toBe('+Rp 75.000');
    expect(formatMoney(-7_500_000, 'IDR', { sign: 'never' })).toBe('Rp 75.000');
    expect(formatMoney(125_000_000, 'IDR', { bare: true })).toBe('1.250.000');
  });

  it('rejects non-integer amounts', () => {
    expect(() => formatMoney(1.5)).toThrow(RangeError);
    expect(() => formatMoney('12.5')).toThrow(RangeError);
    expect(() => formatMoney(2 ** 53)).toThrow(RangeError);
  });

  it('copies plain rupiah digits (rounded to whole rupiah by @finly/domain)', () => {
    expect(toMajorDigits(125_000_000)).toBe('1250000');
    expect(toMajorDigits(125_000_049)).toBe('1250000');
  });
});

describe('parseMoneyInput (F10 shorthand)', () => {
  it.each([
    ['50rb', 5_000_000],
    ['50 ribu', 5_000_000],
    ['50k', 5_000_000],
    ['1,2jt', 120_000_000],
    ['1.5jt', 150_000_000],
    ['2juta', 200_000_000],
    ['1.250.000', 125_000_000],
    ['25000', 2_500_000],
    ['Rp 10.000', 1_000_000],
    ['rp15.500', 1_550_000],
    ['0', 0],
  ])('%s → %i minor units', (input, expected) => {
    expect(parseMoneyInput(input)).toBe(expected);
  });

  it.each(['', 'abc', '1,2', '1.25', '12.34.567', 'rb', '1,2,3jt', '-5000'])('rejects %j', (input) => {
    expect(parseMoneyInput(input)).toBeNull();
  });
});
