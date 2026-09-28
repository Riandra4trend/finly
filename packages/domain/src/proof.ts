// Transfer-proof pre-fill (F4 "Tandai sudah bayar": OCR pre-fills amount, time
// and reference). Generic heuristics over OCR text; no bank-specific formats
// (none are verified). OCR text is untrusted: the result only pre-fills a form
// the participant reviews.
import { parseRupiah } from './money.ts';

export interface TransferProof {
  amountMinor: number | null;
  /** ISO 8601 instant, when a date was found. */
  occurredAt: string | null;
  reference: string | null;
}

const MONTHS: Record<string, number> = {
  jan: 1, januari: 1, january: 1,
  feb: 2, februari: 2, february: 2, peb: 2,
  mar: 3, maret: 3, march: 3,
  apr: 4, april: 4,
  mei: 5, may: 5,
  jun: 6, juni: 6, june: 6,
  jul: 7, juli: 7, july: 7,
  agu: 8, agt: 8, ags: 8, agus: 8, agustus: 8, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  okt: 10, oct: 10, oktober: 10, october: 10,
  nov: 11, nop: 11, november: 11, nopember: 11,
  des: 12, dec: 12, desember: 12, december: 12,
};

const ZONE_OFFSET_HOURS: Record<string, number> = { wib: 7, wita: 8, wit: 9 };
const TZ_OFFSET_HOURS: Record<string, number> = { 'Asia/Jakarta': 7, 'Asia/Makassar': 8, 'Asia/Jayapura': 9 };

function findAmount(text: string, expectedMinor: number | undefined): number | null {
  const found: { minor: number; weighted: boolean }[] = [];
  for (const line of text.split(/\r?\n/)) {
    const weighted = /(total|nominal|jumlah|amount|transfer)/i.test(line);
    for (const m of line.matchAll(/(?:rp|idr)\.?\s*([0-9][0-9.,]*[0-9])/gi)) {
      const minor = parseRupiah(`Rp${m[1] ?? ''}`);
      if (minor !== null && minor > 0) found.push({ minor, weighted });
    }
  }
  if (found.length === 0) return null;
  if (expectedMinor !== undefined && found.some((f) => f.minor === expectedMinor)) return expectedMinor;
  const pool = found.some((f) => f.weighted) ? found.filter((f) => f.weighted) : found;
  return Math.max(...pool.map((f) => f.minor));
}

function findDate(text: string): { y: number; m: number; d: number } | null {
  const named = text.match(/\b(\d{1,2})[\s\-/.]+([a-z]{3,9})[\s\-/.,]+(\d{4})\b/i);
  if (named) {
    const month = MONTHS[(named[2] ?? '').toLowerCase()];
    if (month) return { y: Number(named[3]), m: month, d: Number(named[1]) };
  }
  const iso = text.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso) return { y: Number(iso[1]), m: Number(iso[2]), d: Number(iso[3]) };
  const numeric = text.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b/);
  if (numeric) {
    const y = Number(numeric[3]);
    return { y: y < 100 ? 2000 + y : y, m: Number(numeric[2]), d: Number(numeric[1]) };
  }
  return null;
}

function findTime(text: string): { h: number; min: number; s: number; zone: string | null } | null {
  const colon = text.match(/\b([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?\s*(wib|wita|wit)?\b/i);
  if (colon) return { h: Number(colon[1]), min: Number(colon[2]), s: Number(colon[3] ?? 0), zone: colon[4]?.toLowerCase() ?? null };
  const dotted = text.match(/\b([01]?\d|2[0-3])\.([0-5]\d)(?:\.([0-5]\d))?\s*(wib|wita|wit)\b/i);
  if (dotted) return { h: Number(dotted[1]), min: Number(dotted[2]), s: Number(dotted[3] ?? 0), zone: dotted[4]?.toLowerCase() ?? null };
  return null;
}

function findReference(text: string): string | null {
  const m = text.match(
    /(?:no\.?\s*ref(?:erensi)?|nomor\s*referensi|ref(?:erence)?(?:\s*(?:no|number)\.?)?|id\s*transaksi|transaction\s*id|no\.?\s*transaksi|kode\s*transaksi)\s*[:#.]?\s*([A-Z0-9][A-Z0-9-]{5,39})/i,
  );
  return m?.[1] ?? null;
}

/** Reads amount, time and reference from a transfer screenshot's OCR text. */
export function parseTransferProof(text: string, options: { expectedMinor?: number; timeZone?: string } = {}): TransferProof {
  const clean = text.slice(0, 20_000);
  const amountMinor = findAmount(clean, options.expectedMinor);
  const date = findDate(clean);
  const time = findTime(clean);
  let occurredAt: string | null = null;
  if (date && date.m >= 1 && date.m <= 12 && date.d >= 1 && date.d <= 31 && date.y >= 2000 && date.y <= 2100) {
    const offset = (time?.zone ? ZONE_OFFSET_HOURS[time.zone] : undefined) ?? TZ_OFFSET_HOURS[options.timeZone ?? 'Asia/Jakarta'] ?? 7;
    const utc = Date.UTC(date.y, date.m - 1, date.d, (time?.h ?? 12) - offset, time?.min ?? 0, time?.s ?? 0);
    if (!Number.isNaN(utc)) occurredAt = new Date(utc).toISOString();
  }
  return { amountMinor, occurredAt, reference: findReference(clean) };
}
