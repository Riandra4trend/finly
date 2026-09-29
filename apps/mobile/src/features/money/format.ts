// Display helpers for the money feature: category and account icons, names by
// locale, local dates and times (the user's timezone), tag normalization.
import type { AccountSubtype, CategoryView, TxCategoryRef } from '@finly/validation';

import type { IconName } from '@/ui';

/** Category icon codes (stored on categories) to Ionicons. */
export const CATEGORY_ICONS: Record<string, IconName> = {
  utensils: 'restaurant-outline',
  coffee: 'cafe-outline',
  basket: 'basket-outline',
  car: 'car-outline',
  bike: 'bicycle-outline',
  fuel: 'speedometer-outline',
  parking: 'navigate-outline',
  train: 'train-outline',
  bag: 'bag-handle-outline',
  cart: 'cart-outline',
  shirt: 'shirt-outline',
  device: 'laptop-outline',
  receipt: 'receipt-outline',
  bolt: 'flash-outline',
  droplet: 'water-outline',
  wifi: 'wifi-outline',
  phone: 'call-outline',
  home: 'home-outline',
  key: 'key-outline',
  heart: 'heart-outline',
  book: 'book-outline',
  film: 'film-outline',
  sparkles: 'sparkles-outline',
  users: 'people-outline',
  gift: 'gift-outline',
  'hand-heart': 'heart-circle-outline',
  bank: 'business-outline',
  landmark: 'library-outline',
  plane: 'airplane-outline',
  paw: 'paw-outline',
  dots: 'ellipsis-horizontal',
  briefcase: 'briefcase-outline',
  star: 'star-outline',
  store: 'storefront-outline',
  'trending-up': 'trending-up-outline',
  percent: 'pricetags-outline',
  swap: 'swap-horizontal-outline',
  scale: 'scale-outline',
  sliders: 'options-outline',
};

export const CATEGORY_ICON_CODES = Object.keys(CATEGORY_ICONS).filter((c) => !['swap', 'scale', 'sliders'].includes(c));

export const CATEGORY_COLORS = ['#E4572E', '#2E86AB', '#A23B72', '#F18F01', '#6A4C93', '#C73E1D', '#3B8EA5', '#8338EC', '#FF006E', '#FB5607', '#06A77D', '#5C6B73', '#118AB2', '#8D6346', '#9E9E9E'];

export function categoryIcon(code: string | null | undefined): IconName {
  return (code && CATEGORY_ICONS[code]) || 'ellipsis-horizontal';
}

export const ACCOUNT_ICONS: Record<AccountSubtype, IconName> = {
  bank: 'business-outline',
  ewallet: 'wallet-outline',
  cash: 'cash-outline',
  credit_card: 'card-outline',
  paylater: 'time-outline',
  emoney_card: 'id-card-outline',
  investment: 'trending-up-outline',
  loan: 'document-text-outline',
};

export const ACCOUNT_SUBTYPES: readonly AccountSubtype[] = ['bank', 'ewallet', 'cash', 'credit_card', 'paylater', 'emoney_card', 'investment', 'loan'];
export const LIABILITY_SUBTYPES: ReadonlySet<string> = new Set(['credit_card', 'paylater', 'loan']);

export function categoryName(c: Pick<CategoryView | TxCategoryRef, 'nameId' | 'nameEn'> | null | undefined, locale: string): string {
  if (!c) return '';
  return locale === 'en' ? c.nameEn : c.nameId;
}

const OFFSETS: Record<string, number> = { 'Asia/Jakarta': 7, 'Asia/Makassar': 8, 'Asia/Jayapura': 9 };

/** Hours east of UTC for the supported Indonesian timezones (no daylight saving). */
export function tzOffsetHours(tz: string | null | undefined): number {
  return OFFSETS[tz ?? ''] ?? 7;
}

/** Local wall-clock parts of an instant in the user's timezone. */
export function localParts(instant: Date | string, tz: string | null | undefined) {
  const d = new Date(new Date(instant).getTime() + tzOffsetHours(tz) * 3_600_000);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: d.getUTCHours(), minute: d.getUTCMinutes(), weekday: d.getUTCDay() };
}

/** "YYYY-MM-DD" of an instant in the user's timezone. */
export function localDayKey(instant: Date | string, tz: string | null | undefined): string {
  const p = localParts(instant, tz);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

/** The instant of a local wall-clock time. */
export function fromLocal(year: number, month: number, day: number, hour: number, minute: number, tz: string | null | undefined): Date {
  return new Date(Date.UTC(year, month - 1, day, hour, minute) - tzOffsetHours(tz) * 3_600_000);
}

export function addDays(day: string, delta: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + delta));
  return date.toISOString().slice(0, 10);
}

const MONTHS_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const DAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** "28 Sep 19:42" */
export function formatDateTime(instant: Date | string, tz: string | null | undefined, locale: string): string {
  const p = localParts(instant, tz);
  const months = locale === 'en' ? MONTHS_EN : MONTHS_ID;
  return `${p.day} ${months[p.month - 1]} ${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
}

export function formatTime(instant: Date | string, tz: string | null | undefined): string {
  const p = localParts(instant, tz);
  return `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
}

/** Day header: "Hari ini", "Kemarin" or "Senin, 28 Sep 2026". */
export function formatDayHeader(day: string, tz: string | null | undefined, locale: string, labels: { today: string; yesterday: string }): string {
  const today = localDayKey(new Date(), tz);
  if (day === today) return labels.today;
  if (day === addDays(today, -1)) return labels.yesterday;
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1));
  const days = locale === 'en' ? DAYS_EN : DAYS_ID;
  const months = locale === 'en' ? MONTHS_EN : MONTHS_ID;
  const year = y === Number(today.slice(0, 4)) ? '' : ` ${y}`;
  return `${days[date.getUTCDay()]}, ${d} ${months[(m ?? 1) - 1]}${year}`;
}

/** "bali2026" from "#Bali2026 "; null when not a valid tag. */
export function normalizeTag(input: string): string | null {
  const tag = input.trim().replace(/^#/, '').toLowerCase();
  return /^[\p{L}\p{N}_-]{1,32}$/u.test(tag) ? tag : null;
}
