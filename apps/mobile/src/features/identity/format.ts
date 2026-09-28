// Small formatting helpers for identity screens.
import type { TFunction } from '@finly/i18n';

/** "30 detik", "5 menit", "1 jam" for a wait until `until`. */
export function waitText(t: TFunction, until: number, now = Date.now()): string {
  const seconds = Math.max(1, Math.ceil((until - now) / 1000));
  if (seconds < 60) return t('identity:time.seconds', { count: seconds });
  if (seconds < 3600) return t('identity:time.minutes', { count: Math.ceil(seconds / 60) });
  return t('identity:time.hours', { count: Math.ceil(seconds / 3600) });
}

/** Local date and time, for example "29 Sep 2026 14.05". */
export function formatDateTime(iso: string | null | undefined, locale: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
  } catch {
    return date.toISOString().slice(0, 16).replace('T', ' ');
  }
}

/** "baru saja", "5 menit lalu", "kemarin"-style relative time, falling back to the date. */
export function relativeTime(iso: string | null | undefined, locale: string, now = Date.now()): string {
  if (!iso) return '';
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const diff = Math.round((then - now) / 1000);
  try {
    const rtf = new Intl.RelativeTimeFormat(locale === 'en' ? 'en' : 'id', { numeric: 'auto' });
    const abs = Math.abs(diff);
    if (abs < 60) return rtf.format(diff, 'second');
    if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
    if (abs < 86_400) return rtf.format(Math.round(diff / 3600), 'hour');
    if (abs < 30 * 86_400) return rtf.format(Math.round(diff / 86_400), 'day');
  } catch {
    // Older engines without RelativeTimeFormat: fall through to the date.
  }
  return formatDateTime(iso, locale);
}
