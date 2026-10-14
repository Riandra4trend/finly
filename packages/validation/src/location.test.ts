import { describe, expect, it } from 'vitest';

import { LOCATION_ISSUE, roundCoordinate, TransactionLocationInput } from './location.ts';
import { MonthKey, MonthReportQuery } from './reports.ts';

const issues = (value: unknown): string[] => {
  const result = TransactionLocationInput.safeParse(value);
  return result.success ? [] : result.error.issues.map((issue): string => issue.message);
};

describe('TransactionLocationInput', () => {
  it('accepts a device location with coordinates and a place typed by hand without them', () => {
    expect(issues({ latitude: -6.195, longitude: 106.8227, source: 'device' })).toEqual([]);
    expect(issues({ name: 'Warung Bu Sri', address: 'Jl. Contoh No. 1', source: 'manual' })).toEqual([]);
  });

  it('trims the name and address', () => {
    const parsed = TransactionLocationInput.parse({ name: '  Kopi Senja  ', address: ' Jl. Contoh ', source: 'manual' });
    expect(parsed.name).toBe('Kopi Senja');
    expect(parsed.address).toBe('Jl. Contoh');
  });

  it('refuses half a coordinate pair, an empty place and a device location without coordinates', () => {
    expect(issues({ latitude: -6.2, source: 'manual', name: 'X' })).toContain(LOCATION_ISSUE.COORDINATES_INCOMPLETE);
    expect(issues({ name: '   ', source: 'manual' })).toContain(LOCATION_ISSUE.EMPTY);
    expect(issues({ name: 'Rumah', source: 'device' })).toContain(LOCATION_ISSUE.DEVICE_NEEDS_COORDINATES);
  });

  it('refuses coordinates outside the globe and over-long text', () => {
    expect(issues({ latitude: 91, longitude: 10, source: 'manual' }).length).toBeGreaterThan(0);
    expect(issues({ latitude: 10, longitude: -181, source: 'manual' }).length).toBeGreaterThan(0);
    expect(issues({ name: 'x'.repeat(81), source: 'manual' }).length).toBeGreaterThan(0);
  });

  it('rounds coordinates to 6 decimals', () => {
    expect(roundCoordinate(-6.19501234)).toBe(-6.195012);
    expect(roundCoordinate(106.82270049)).toBe(106.8227);
  });
});

describe('MonthKey', () => {
  it('accepts YYYY-MM only', () => {
    expect(MonthKey.safeParse('2026-10').success).toBe(true);
    expect(MonthKey.safeParse('2026-13').success).toBe(false);
    expect(MonthKey.safeParse('2026-1').success).toBe(false);
    expect(MonthReportQuery.parse({})).toEqual({});
  });
});
