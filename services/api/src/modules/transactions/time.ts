// Local-day and month bounds for the supported Indonesian timezones. They
// have fixed offsets (no daylight saving), so plain arithmetic is exact.
import { DEFAULT_TIMEZONE, localDay } from '@finly/domain';

const OFFSET_MINUTES: Record<string, number> = {
  'Asia/Jakarta': 7 * 60,
  'Asia/Makassar': 8 * 60,
  'Asia/Jayapura': 9 * 60,
};

function offsetMs(tz: string): number {
  return (OFFSET_MINUTES[tz] ?? OFFSET_MINUTES[DEFAULT_TIMEZONE] ?? 420) * 60_000;
}

/** The UTC instant at which local day "YYYY-MM-DD" starts. */
export function dayStart(day: string, tz: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1) - offsetMs(tz));
}

/** The UTC instant at which the day after local day "YYYY-MM-DD" starts. */
export function dayEnd(day: string, tz: string): Date {
  return new Date(dayStart(day, tz).getTime() + 86_400_000);
}

/** Local month bounds: [start of month, start of next month). `delta` shifts months. */
export function monthBounds(instant: Date, tz: string, delta = 0): { key: string; start: Date; end: Date } {
  const [y, m] = localDay(instant, tz).split('-').map(Number);
  const first = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1 + delta, 1));
  const next = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 1));
  const key = `${first.getUTCFullYear()}-${String(first.getUTCMonth() + 1).padStart(2, '0')}`;
  return { key, start: new Date(first.getTime() - offsetMs(tz)), end: new Date(next.getTime() - offsetMs(tz)) };
}

export { localDay };
