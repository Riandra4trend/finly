// Normalizers for Indonesian bank and e-wallet text (F1 item 2): amounts,
// dates with Indonesian month names, direction words and account hints.
// Pure functions without I/O, so they run in React Native and on Node.
import { parseRupiah } from '@finly/domain';
import type { CaptureChannelType, Direction } from '@finly/validation';

/** Collapses whitespace (including non-breaking spaces) to single spaces. */
export function normalizeSpace(text: string): string {
  return text.replace(/[\u00a0\u2007\u202f\t\r\n]+/g, ' ').replace(/ {2,}/g, ' ').trim();
}

// ---------------------------------------------------------------------------
// Amounts
// ---------------------------------------------------------------------------

/**
 * Parses an amount into IDR minor units (sen): "Rp1.250.000,00", "Rp. 1.250.000",
 * "IDR 1,250,000.00", "Rp 50rb", "1,5jt", "Rp 50.000,-". Returns null for
 * anything that is not a positive, exactly readable amount.
 */
export function normalizeAmount(text: string | null | undefined): number | null {
  if (!text) return null;
  let s = normalizeSpace(text).replace(/^(rp|idr)\s*\.?\s*:?\s*/i, '');
  for (let attempt = 0; attempt < 2; attempt++) {
    const value = parseRupiah(s);
    if (value !== null && value > 0 && Number.isSafeInteger(value)) return value;
    // A sentence-final "." or "," ("Rp 125.000.") is punctuation, not a separator.
    if (!/[.,]$/.test(s)) break;
    s = s.slice(0, -1);
  }
  return null;
}

// ---------------------------------------------------------------------------
// Dates and times
// ---------------------------------------------------------------------------

/** Indonesian and English month names and abbreviations (Mei, Agu/Agt, Okt, Des, ...). */
export const MONTHS: Readonly<Record<string, number>> = {
  jan: 1, januari: 1, january: 1,
  feb: 2, peb: 2, februari: 2, pebruari: 2, february: 2,
  mar: 3, maret: 3, march: 3,
  apr: 4, april: 4,
  mei: 5, may: 5,
  jun: 6, juni: 6, june: 6,
  jul: 7, juli: 7, july: 7,
  agu: 8, agt: 8, ags: 8, agus: 8, agust: 8, agustus: 8, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  okt: 10, oktober: 10, oct: 10, october: 10,
  nov: 11, nop: 11, november: 11, nopember: 11,
  des: 12, desember: 12, dec: 12, december: 12,
};

/** Indonesia has no daylight saving: fixed UTC offsets in hours. */
const ZONE_OFFSETS: Readonly<Record<string, number>> = {
  WIB: 7,
  WITA: 8,
  WIT: 9,
  'Asia/Jakarta': 7,
  'Asia/Makassar': 8,
  'Asia/Jayapura': 9,
};

export function zoneOffsetHours(zone: string | null | undefined): number {
  return (zone ? ZONE_OFFSETS[zone] : undefined) ?? 7;
}

export interface DateContext {
  /** When the capture arrived (ISO 8601); resolves missing years and dates. */
  receivedAt: string;
  /** The user's timezone (default Asia/Jakarta). */
  timeZone?: string | null;
}

interface DayParts {
  year: number | null;
  month: number;
  day: number;
}

const MONTH_WORD = '([A-Za-z]{3,9})';

/** Reads a calendar day: 28/09/2026, 28-09-26, 2026-09-28, 28 Sep 2026, 28-Okt-2026, 5 Des. */
export function parseDayText(text: string): DayParts | null {
  const s = normalizeSpace(text);
  let m = /\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/.exec(s);
  if (m) return validDay(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/.exec(s);
  if (m) {
    const y = Number(m[3]);
    return validDay(m[3]?.length === 2 ? 2000 + y : y, Number(m[2]), Number(m[1]));
  }
  m = new RegExp(`\\b(\\d{1,2})[ \\-/.]?${MONTH_WORD}\\.?(?:[ \\-/.,]+(\\d{2,4}))?\\b`).exec(s);
  if (m) {
    const month = MONTHS[(m[2] ?? '').toLowerCase()];
    if (!month) return null;
    const y = m[3] ? Number(m[3]) : null;
    return validDay(y !== null && m[3]?.length === 2 ? 2000 + y : y, month, Number(m[1]));
  }
  return null;
}

function validDay(year: number | null, month: number, day: number): DayParts | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  if (year !== null && (year < 2000 || year > 2100)) return null;
  return { year, month, day };
}

interface TimeParts {
  hour: number;
  minute: number;
  second: number;
  zone: string | null;
}

/** Reads a time of day: 19:42, 19:42:10, 19.42 WIB, 07:42 PM. */
export function parseTimeText(text: string): TimeParts | null {
  const m = /\b(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?\s*(am|pm)?\s*(WIB|WITA|WIT)?\b/i.exec(normalizeSpace(text));
  if (!m) return null;
  let hour = Number(m[1]);
  const minute = Number(m[2]);
  const second = m[3] ? Number(m[3]) : 0;
  const ampm = m[4]?.toLowerCase();
  if (ampm === 'pm' && hour < 12) hour += 12;
  if (ampm === 'am' && hour === 12) hour = 0;
  if (hour > 23 || minute > 59 || second > 59) return null;
  return { hour, minute, second, zone: m[5]?.toUpperCase() ?? null };
}

function localDate(instant: Date, offsetHours: number): { year: number; month: number; day: number } {
  const shifted = new Date(instant.getTime() + offsetHours * 3_600_000);
  return { year: shifted.getUTCFullYear(), month: shifted.getUTCMonth() + 1, day: shifted.getUTCDate() };
}

/**
 * Combines optional date and time text into an ISO instant. A missing year is
 * the received year (or the previous one when that would be in the future); a
 * missing date is the received day (or the previous day for a later time).
 * Returns null when neither part can be read.
 */
export function normalizeDateTime(dateText: string | null | undefined, timeText: string | null | undefined, ctx: DateContext): string | null {
  const received = new Date(ctx.receivedAt);
  if (Number.isNaN(received.getTime())) return null;
  const day = dateText ? parseDayText(dateText) : null;
  const time = parseTimeText(timeText ?? '') ?? (dateText ? parseTimeText(dateText) : null);
  if (!day && !time) return null;
  const offset = time?.zone ? zoneOffsetHours(time.zone) : zoneOffsetHours(ctx.timeZone);
  const today = localDate(received, offset);
  const build = (y: number, mo: number, d: number) =>
    new Date(Date.UTC(y, mo - 1, d, (time?.hour ?? 12) - offset, time?.minute ?? 0, time?.second ?? 0));
  const slack = 10 * 60_000;
  let result: Date;
  if (day) {
    result = build(day.year ?? today.year, day.month, day.day);
    if (day.year === null && result.getTime() > received.getTime() + slack) result = build(today.year - 1, day.month, day.day);
    // An impossible date (31 Feb) rolls over in Date.UTC: reject it.
    const check = localDate(result, offset);
    if (check.month !== day.month || check.day !== day.day) return null;
  } else {
    result = build(today.year, today.month, today.day);
    if (result.getTime() > received.getTime() + slack) result = new Date(result.getTime() - 86_400_000);
  }
  return result.toISOString();
}

// ---------------------------------------------------------------------------
// Direction words
// ---------------------------------------------------------------------------

export interface DirectionGuess {
  direction: Direction;
  channelType: CaptureChannelType | null;
  confidence: number;
}

interface DirectionRule {
  re: RegExp;
  direction: Direction | 'topup';
  channelType: CaptureChannelType | null;
  confidence: number;
}

// Ordered from most to least specific; the first rule that matches wins.
const DIRECTION_RULES: readonly DirectionRule[] = [
  { re: /\b(dana|uang|saldo)\s+masuk\b/i, direction: 'in', channelType: 'transfer', confidence: 0.95 },
  { re: /\btransfer\s+(masuk\s+)?dari\b|\bkiriman\s+(uang\s+)?dari\b/i, direction: 'in', channelType: 'transfer', confidence: 0.92 },
  { re: /\b(kamu|anda)\s+(telah\s+)?(menerima|terima)\b|\b(menerima|terima)\s+(transfer|dana|uang|kiriman)\b|\bincoming\s+transfer\b/i, direction: 'in', channelType: 'transfer', confidence: 0.9 },
  { re: /\b(cashback|refund|pengembalian\s+dana)\b/i, direction: 'in', channelType: 'other', confidence: 0.8 },
  { re: /\btop[\s-]?up\b|\bisi\s+saldo\b/i, direction: 'topup', channelType: 'topup', confidence: 0.85 },
  { re: /\bqris\b/i, direction: 'out', channelType: 'qris', confidence: 0.9 },
  { re: /\btarik\s+tunai\b/i, direction: 'out', channelType: 'debit_card', confidence: 0.85 },
  { re: /\bkartu\s+kredit\b|\bcredit\s+card\b/i, direction: 'out', channelType: 'other', confidence: 0.8 },
  { re: /\bvirtual\s+account\b/i, direction: 'out', channelType: 'virtual_account', confidence: 0.85 },
  { re: /\btransfer\s+(keluar\s+)?(ke|kepada)\b|\bkirim\s+(uang|dana)\b|\bmengirim\b/i, direction: 'out', channelType: 'transfer', confidence: 0.9 },
  { re: /\b(pembayaran|bayar|membayar|pembelian|belanja|payment)\b/i, direction: 'out', channelType: 'bill_payment', confidence: 0.85 },
  { re: /\bbiaya\s+(admin|administrasi|bulanan|layanan|transfer)\b|\badmin\s+fee\b|\bpotongan\s+admin\b/i, direction: 'out', channelType: 'fee', confidence: 0.8 },
  { re: /\b(debit|debet|db)\b/i, direction: 'out', channelType: null, confidence: 0.8 },
  { re: /\b(kredit|cr)\b/i, direction: 'in', channelType: null, confidence: 0.8 },
];

/**
 * Guesses the direction from Indonesian direction words: Debit/Kredit, Transfer
 * ke/dari, Dana masuk, Pembayaran, Top Up, QRIS. A top-up is money in for an
 * e-wallet source and money out of a bank.
 */
export function detectDirection(text: string, sourceKind?: 'bank' | 'ewallet' | null): DirectionGuess | null {
  const s = normalizeSpace(text);
  for (const rule of DIRECTION_RULES) {
    if (!rule.re.test(s)) continue;
    if (rule.direction === 'topup') {
      return { direction: sourceKind === 'ewallet' ? 'in' : 'out', channelType: 'topup', confidence: sourceKind ? rule.confidence : 0.6 };
    }
    return { direction: rule.direction, channelType: rule.channelType, confidence: rule.confidence };
  }
  return null;
}

/** Maps one direction word captured by a template ("Debit", "CR", "Dana masuk") to a direction. */
export function normalizeDirectionWord(word: string | null | undefined, map?: Readonly<Record<string, Direction>>): Direction | null {
  if (!word) return null;
  const key = normalizeSpace(word).toLowerCase();
  if (map) {
    for (const [k, v] of Object.entries(map)) if (k.toLowerCase() === key) return v;
  }
  return detectDirection(key)?.direction ?? null;
}

// ---------------------------------------------------------------------------
// Account hints, names and references
// ---------------------------------------------------------------------------

/** "xxxx1234", "****1234", "1234567890", "0812-****-5678" -> the last 4 digits. */
export function normalizeAccountHint(text: string | null | undefined): string | null {
  if (!text) return null;
  const digits = text.replace(/\D/g, '');
  if (digits.length < 3) return null;
  return digits.slice(-4);
}

/** Trims punctuation around a name or merchant and collapses spaces. */
export function cleanName(text: string | null | undefined): string | null {
  if (!text) return null;
  const s = normalizeSpace(text)
    .replace(/^[\s:,.\-–]+|[\s:,.\-–]+$/g, '')
    .slice(0, 120);
  return s.length >= 2 ? s : null;
}

export function cleanReference(text: string | null | undefined): string | null {
  if (!text) return null;
  const s = text.replace(/[^A-Za-z0-9-]/g, '').slice(0, 64);
  return s.length >= 4 ? s.toUpperCase() : null;
}
