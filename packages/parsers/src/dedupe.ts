// Dedupe (F1 item 6): a fingerprint of user, direction, amount, currency,
// account hint, reference and a 10-minute bucket, plus fuzzy matching within
// 15 minutes across channels. The server recomputes both; the phone uses them
// to skip reposted notifications before upload.
import type { Direction } from '@finly/validation';

export const DEDUPE_BUCKET_MS = 10 * 60_000;
export const FUZZY_WINDOW_MS = 15 * 60_000;
/** A repost on the same channel without a reference must carry (almost) the same time. */
export const REPOST_WINDOW_MS = 2 * 60_000;

export interface DedupeFields {
  direction: Direction;
  amountMinor: number;
  currency: string;
  occurredAt: string | Date;
  accountHint?: string | null;
  reference?: string | null;
  channel?: string | null;
  sourceCode?: string | null;
}

const ms = (v: string | Date) => (typeof v === 'string' ? Date.parse(v) : v.getTime());
const norm = (v: string | null | undefined) => (v ?? '').trim().toUpperCase();

export function captureFingerprint(userId: string, c: DedupeFields): string {
  const bucket = Math.floor(ms(c.occurredAt) / DEDUPE_BUCKET_MS);
  return [userId, c.direction, c.currency, c.amountMinor, norm(c.accountHint), norm(c.reference), bucket].join('|');
}

/** Both empty, or equal: a missing value never contradicts. */
function compatible(a: string | null | undefined, b: string | null | undefined): boolean {
  return !norm(a) || !norm(b) || norm(a) === norm(b);
}

/**
 * Whether two captures describe the same money movement. Across channels:
 * same direction, amount and currency within 15 minutes, with compatible
 * account hints and references. On the same channel (a reposted or updated
 * notification): equal references, or no references and almost the same time
 * from the same source, so two genuine equal payments minutes apart stay apart.
 */
export function isSameTransaction(a: DedupeFields, b: DedupeFields): boolean {
  if (a.direction !== b.direction || a.amountMinor !== b.amountMinor || a.currency !== b.currency) return false;
  const gap = Math.abs(ms(a.occurredAt) - ms(b.occurredAt));
  if (gap > FUZZY_WINDOW_MS) return false;
  if (!compatible(a.accountHint, b.accountHint) || !compatible(a.reference, b.reference)) return false;
  const sameChannel = Boolean(a.channel) && a.channel === b.channel;
  if (!sameChannel) return true;
  if (norm(a.reference) && norm(b.reference)) return true;
  return norm(a.sourceCode) === norm(b.sourceCode) && gap <= REPOST_WINDOW_MS;
}
