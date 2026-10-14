import { describe, expect, it } from 'vitest';

import { CAPTURE_CHANNEL, captureChannelOf, captureMarkerOf } from './capture-marker';
import { formatCoordinates, mapSeed, mapsUrl, parseCoordinates, seededRandom } from './location/geo';
import { calendarWeeks, dayNumber, monthDays, monthRange, previousDay, recentMonths, shiftMonth, weekdayMondayFirst } from './month';
import { lighten, monogramText, paletteIndex, withAlpha } from './visuals';

describe('months and calendars', () => {
  it('shifts across years and lists recent months newest first', (): void => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(recentMonths('2026-02', 3)).toEqual(['2026-02', '2026-01', '2025-12']);
  });

  it('knows the days of a month, including leap years', (): void => {
    expect(monthDays('2026-02')).toHaveLength(28);
    expect(monthDays('2028-02')).toHaveLength(29);
    expect(monthRange('2026-10')).toEqual({ from: '2026-10-01', to: '2026-10-31' });
    expect(dayNumber('2026-10-07')).toBe(7);
    expect(previousDay('2026-03-01')).toBe('2026-02-28');
  });

  it('lays a month out in Monday-first weeks', (): void => {
    expect(weekdayMondayFirst('2026-10-12')).toBe(0);
    expect(weekdayMondayFirst('2026-10-18')).toBe(6);
    const weeks = calendarWeeks('2026-10');
    expect(weeks[0]).toEqual([null, null, null, '2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04']);
    expect(weeks.every((w): boolean => w.length === 7)).toBe(true);
    expect(weeks.flat().filter(Boolean)).toHaveLength(31);
  });
});

describe('colours and monograms', () => {
  it('adds an alpha channel and lightens toward white', (): void => {
    expect(withAlpha('#E4572E', 0.16)).toBe('#E4572E29');
    expect(lighten('#000000', 0.5)).toBe('#808080');
    expect(lighten('#2E86AB', 0)).toBe('#2E86AB');
    expect(withAlpha('not-a-colour', 0.5)).toBe('not-a-colour');
  });

  it('keeps short acronyms and otherwise uses one initial, skipping "Bank"', (): void => {
    expect(monogramText('BCA')).toBe('BCA');
    expect(monogramText('OVO')).toBe('OVO');
    expect(monogramText('Bank Mandiri')).toBe('M');
    expect(monogramText('GoPay')).toBe('G');
    expect(monogramText('dompet tunai')).toBe('D');
  });

  it('picks a stable palette slot', (): void => {
    expect(paletteIndex('BCA', 8)).toBe(paletteIndex('BCA', 8));
    expect(paletteIndex('BCA', 8)).toBeGreaterThanOrEqual(0);
    expect(paletteIndex('BCA', 8)).toBeLessThan(8);
  });
});

describe('payment location', () => {
  it('reads typed coordinates with a comma, a semicolon or a space', (): void => {
    expect(parseCoordinates('-6.1950, 106.8227')).toEqual({ latitude: -6.195, longitude: 106.8227 });
    expect(parseCoordinates('-6,1950; 106,8227')).toEqual({ latitude: -6.195, longitude: 106.8227 });
    expect(parseCoordinates('-6.2 106.8')).toEqual({ latitude: -6.2, longitude: 106.8 });
    expect(parseCoordinates('95, 10')).toBeNull();
    expect(parseCoordinates('Jakarta')).toBeNull();
  });

  it('shows 4 decimals and links to the public map page', (): void => {
    expect(formatCoordinates({ latitude: -6.195, longitude: 106.8227 })).toBe('-6.1950, 106.8227');
    expect(mapsUrl({ latitude: -6.195, longitude: 106.8227 })).toBe('https://www.openstreetmap.org/?mlat=-6.195000&mlon=106.822700#map=17/-6.195000/106.822700');
  });

  it('draws the same preview for the same place', (): void => {
    const seed = mapSeed({ latitude: -6.195, longitude: 106.8227 });
    expect(seed).toBe(mapSeed({ latitude: -6.195, longitude: 106.8227 }));
    const a = seededRandom(seed);
    const b = seededRandom(seed);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
});

describe('capture marker', () => {
  it('marks notification and email postings only', (): void => {
    expect(captureChannelOf('android_notification')).toBe(CAPTURE_CHANNEL.NOTIFICATION);
    expect(captureChannelOf('email')).toBe(CAPTURE_CHANNEL.EMAIL);
    expect(captureChannelOf('manual')).toBeNull();
    expect(captureChannelOf('import')).toBeNull();
  });

  it('calls a posting automatic only when an auto-confirm rule recorded it', (): void => {
    expect(captureMarkerOf({ source: 'android_notification', autoConfirmed: true })).toEqual({ channel: CAPTURE_CHANNEL.NOTIFICATION, automatic: true });
    expect(captureMarkerOf({ source: 'email', autoConfirmed: false })).toEqual({ channel: CAPTURE_CHANNEL.EMAIL, automatic: false });
    expect(captureMarkerOf({ source: 'manual', autoConfirmed: false })).toBeNull();
  });
});
