import { describe, expect, it } from 'vitest';
import { copyableRupiah, formatRupiah, parseRupiah, rupiah, sumMinor } from './money.ts';

describe('parseRupiah', () => {
  it.each([
    ['50rb', rupiah(50_000)],
    ['50 ribu', rupiah(50_000)],
    ['25k', rupiah(25_000)],
    ['1,2jt', rupiah(1_200_000)],
    ['1.5jt', rupiah(1_500_000)],
    ['2 juta', rupiah(2_000_000)],
    ['Rp 1.250.000', rupiah(1_250_000)],
    ['Rp1.250.000,00', rupiah(1_250_000)],
    ['Rp1.250.000,50', 125_000_050],
    ['IDR 1,250,000.00', rupiah(1_250_000)],
    ['1250000', rupiah(1_250_000)],
    ['Rp 50.000,-', rupiah(50_000)],
    ['50.000', rupiah(50_000)],
    ['-25.000', -rupiah(25_000)],
    ['0,5', 50],
    ['Rp 44.275', rupiah(44_275)],
  ])('parses %s', (text, sen) => {
    expect(parseRupiah(text)).toBe(sen);
  });

  it.each(['', 'abc', '1.2.3', '12,', 'Rp', '1..000', '1.00.000', '12a', '1,2,3jt'])('rejects %s', (text) => {
    expect(parseRupiah(text)).toBeNull();
  });
});

describe('formatRupiah', () => {
  it('formats whole rupiah in id-ID without decimals', () => {
    expect(formatRupiah(rupiah(1_250_000))).toBe('Rp 1.250.000');
    expect(formatRupiah(0)).toBe('Rp 0');
    expect(formatRupiah(rupiah(999))).toBe('Rp 999');
    expect(formatRupiah(-rupiah(44_275))).toBe('-Rp 44.275');
  });

  it('shows sen only when non-zero', () => {
    expect(formatRupiah(125_000_050)).toBe('Rp 1.250.000,50');
    expect(formatRupiah(125_000_050, { showSen: false })).toBe('Rp 1.250.000');
  });

  it('copies plain digits', () => {
    expect(copyableRupiah(rupiah(44_275))).toBe('44275');
  });
});

describe('sumMinor', () => {
  it('refuses unsafe results', () => {
    expect(() => sumMinor([Number.MAX_SAFE_INTEGER, 1])).toThrow();
    expect(() => sumMinor([0.5])).toThrow();
    expect(sumMinor([1, 2, 3])).toBe(6);
  });
});
