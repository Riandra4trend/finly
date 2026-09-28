// Local calendar helpers (ADR-011). Instants are UTC; days and hours are
// computed in the user's IANA timezone through Intl.

export const DEFAULT_TIMEZONE = 'Asia/Jakarta';
export const SUPPORTED_TIMEZONES = ['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura'] as const;

function parts(instant: Date, timeZone: string): Record<string, string> {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const out: Record<string, string> = {};
  for (const p of fmt.formatToParts(instant)) out[p.type] = p.value;
  return out;
}

/** Local date "YYYY-MM-DD" of an instant in a timezone. */
export function localDay(instant: Date | string, timeZone: string = DEFAULT_TIMEZONE): string {
  const p = parts(new Date(instant), timeZone);
  return `${p['year']}-${p['month']}-${p['day']}`;
}

/** Local hour 0-23 of an instant in a timezone. */
export function localHour(instant: Date | string, timeZone: string = DEFAULT_TIMEZONE): number {
  return Number(parts(new Date(instant), timeZone)['hour']);
}

/** Quiet hours for reminders and nudges (F4: 21:00 to 08:00 local time). */
export function isQuietHours(instant: Date | string, timeZone: string = DEFAULT_TIMEZONE, startHour = 21, endHour = 8): boolean {
  const h = localHour(instant, timeZone);
  return startHour > endHour ? h >= startHour || h < endHour : h >= startHour && h < endHour;
}

/** Whole days between two instants (b - a), floor. */
export function daysBetween(a: Date | string, b: Date | string): number {
  return Math.floor((new Date(b).getTime() - new Date(a).getTime()) / 86_400_000);
}
