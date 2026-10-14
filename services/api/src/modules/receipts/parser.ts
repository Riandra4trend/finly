// Rule-based parser for Indonesian receipts (F3 processing). Input: OCR lines
// top to bottom (text, box, confidence). Output: a ParsedReceipt validated with
// zod. Handles item lines such as "Nasi Goreng 35.000", "2 x 25.000 50.000"
// (name on the line above), "2 Kopi Susu Rp50.000,00", "Rendang 2 28,000
// 56,000", line discounts, subtotal, service, PB1/PBJT, PPN, diskon,
// pembulatan and total/grand total; number formats "35.000", "35,000",
// "Rp35.000,00", "35.000,-". Tax and service rates are read from the receipt,
// never assumed. OCR text is untrusted: it only pre-fills a draft the user
// reviews, and nothing here logs it.
import { parseRupiah, SEN_PER_RUPIAH, type ChargeKind } from '@finly/domain';
import { ParsedReceipt, type BBox, type ParsedReceiptCharge, type ParsedReceiptDiscount, type ParsedReceiptItem } from '@finly/validation';

export interface ReceiptLineInput {
  text: string;
  bbox: BBox | null;
  /** 0..1 */
  confidence: number;
}

export interface ParseReceiptOptions {
  /** Offset of the receipt's local time from UTC in minutes (WIB = 420). */
  utcOffsetMinutes?: number;
  /** "Now" for date plausibility checks. */
  now?: Date;
}

type Kind =
  | 'subtotal'
  | 'total'
  | 'total_weak'
  | 'rounding'
  | 'service'
  | 'tax_pb1'
  | 'tax_ppn'
  | 'tax_generic'
  | 'discount'
  | 'packaging'
  | 'delivery'
  | 'tip'
  | 'change'
  | 'payment'
  | 'dpp'
  | 'count'
  | 'meta';

interface Line {
  index: number;
  text: string;
  /** Text before the trailing amounts. */
  head: string;
  /** Trailing amounts in minor units, left to right. */
  amounts: number[];
  kind: Kind | null;
  rateBps: number | null;
  confidence: number;
  bbox: BBox | null;
}

// Order matters: the first match wins.
const KEYWORDS: [Kind, RegExp][] = [
  ['count', /\b(total|jumlah|jml)\s*(item|items|qty|barang|pcs|kuantitas|produk)\b|\bqty\s*total\b/],
  ['subtotal', /\bsub\s*-?\s*tot(al)?\b|\bsub\s*jumlah\b/],
  ['dpp', /\bdpp\b|\bdasar\s*pengenaan\b/],
  ['rounding', /\b(pembulatan|rounding|round\s*off|pmbltn|pembulat)\b/],
  ['service', /\b(service|servis|svc|srv|sc|layanan)\b/],
  ['tax_pb1', /\b(pb1|pbjt|pajak\s*(restoran|resto|daerah)|resto\s*tax|restaurant\s*tax)\b/],
  ['tax_ppn', /\b(ppn|vat)\b/],
  ['tax_generic', /\b(tax|pajak|pjk)\b/],
  ['discount', /\b(diskon|discount|disc|potongan|promo|voucher)\b/],
  ['total', /\b(grand\s*total|total|ttl|jumlah\s*(bayar|tagihan)|amount\s*due)\b/],
  ['total_weak', /\b(jumlah|jml)\b/],
  ['packaging', /\b(packaging|kemasan|bungkus|packing|take\s*away\s*(fee|charge))\b/],
  ['delivery', /\b(ongkir|ongkos\s*kirim|delivery|pengiriman)\b/],
  ['tip', /\b(tip|tips)\b/],
  ['change', /\b(kembali|kembalian|change)\b/],
  ['payment', /\b(tunai|cash|bayar|dibayar|payment|debit|kredit|credit|kartu|card|qris|gopay|ovo|dana|shopeepay|linkaja|edc|transfer|visa|mastercard)\b/],
  [
    'meta',
    /\b(tgl|tanggal|date|jam|time|waktu|pukul|kasir|cashier|operator|meja|table|npwp|telp|telepon|tel|phone|hp|whatsapp|pax|tamu|guest|terima\s*kasih|thank|alamat|jl|jln|jalan|kota|poin|point|saldo|nota|invoice|receipt|trx|transaksi|order|antrian|queue)\b/,
  ],
];

const CHARGE_KINDS_BY_LINE: Partial<Record<Kind, ChargeKind>> = {
  service: 'service',
  tax_pb1: 'tax_pb1',
  tax_ppn: 'tax_ppn',
  tax_generic: 'tax_pb1',
  packaging: 'packaging',
  delivery: 'delivery',
  tip: 'tip',
  rounding: 'rounding',
};

const TAX_INCLUSIVE_RE =
  /\b(sudah\s+)?(termasuk|incl\.?|include[sd]?|including|inclusive)\s*(pajak|ppn|pb1|pbjt|tax|vat)\b|\b(pajak|ppn|pb1|pbjt|tax|vat)\s*(sudah\s+)?(termasuk|incl\.?|include[sd]?|inclusive)\b/;

/** A formatted amount: "35.000", "1.250.000", "35,000", "35.000,00", or plain digits (3+) such as "35000" or "120". */
const AMOUNT_RE = /^(?:\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|[1-9]\d{2,}(?:[.,]\d{1,2})?)$/;
/** Largest item or charge amount accepted (Rp 100 juta). */
const MAX_AMOUNT = 100_000_000 * SEN_PER_RUPIAH;
const LOW_CONFIDENCE = 0.6;

/** OCR confusions inside number-looking tokens: O→0, l/I/|→1. */
function fixDigits(token: string): string {
  if (!/\d/.test(token) || !/^[\dOoIl|.,]+$/.test(token)) return token;
  return token.replace(/[Oo]/g, '0').replace(/[Il|]/g, '1');
}

/** Parses one amount token ("Rp35.000,00", "-120", "(5.000)", "35.000,-"); null when it is not money. */
export function parseAmountToken(raw: string): number | null {
  // "=225" / "~225": OCR often reads a minus sign as "=" or "~".
  let s = raw.trim().replace(/^[=~](?=(rp)?\d)/i, '-');
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  if (s.startsWith('-')) {
    negative = !negative;
    s = s.slice(1);
  }
  s = s.replace(/^(rp\.?|idr)/i, '');
  if (s.startsWith('-')) {
    negative = !negative;
    s = s.slice(1);
  }
  // "35.000,-" suffix; "5..000" (a doubled separator is an OCR slip).
  s = s.replace(/(,-|\.-|-)$/, '').replace(/([.,])\1+/g, '$1');
  s = fixDigits(s);
  if (!AMOUNT_RE.test(s)) return null;
  const value = parseRupiah(s);
  if (value == null || !Number.isSafeInteger(value)) return null;
  return negative ? -value : value;
}

function normalizeText(text: string): string {
  return (
    text
      .replace(/[\u2013\u2014\u2212]/g, '-')
      .replace(/\s+/g, ' ')
      // "Rp 35.000" / "Rp. 35.000" / "IDR 35.000" → one token
      .replace(/\b(rp\.?|idr)\s+(?=[\d(-])/gi, 'Rp')
      // "- 120" / "- Rp 5.000" → one token
      .replace(/(^|\s)-\s+(?=(rp)?\d)/gi, '$1-')
      .trim()
  );
}

/** Lowercased head for keyword matching, with common OCR slips ("PBL", "P81") fixed. */
function keyText(head: string): string {
  return head
    .toLowerCase()
    .replace(/\bp[b8][\s.]?[1li|]\b/g, 'pb1')
    .replace(/\bp[b8]jt\b/g, 'pbjt')
    .replace(/[|]/g, 'l');
}

function classify(head: string): Kind | null {
  const k = keyText(head);
  for (const [kind, re] of KEYWORDS) if (re.test(k)) return kind;
  return null;
}

function readRate(head: string): number | null {
  const m = /(\d{1,2}(?:[.,]\d{1,2})?)\s*%/.exec(head);
  if (!m?.[1]) return null;
  const bps = Math.round(Number(m[1].replace(',', '.')) * 100);
  return bps > 0 && bps <= 10_000 ? bps : null;
}

function analyze(input: ReceiptLineInput, index: number): Line {
  const text = normalizeText(input.text);
  const tokens = text.split(' ').filter(Boolean);
  const amounts: number[] = [];
  let cut = tokens.length;
  while (cut > 0 && amounts.length < 3) {
    const value = parseAmountToken(tokens[cut - 1] ?? '');
    if (value == null) break;
    amounts.unshift(value);
    cut -= 1;
  }
  let head = tokens.slice(0, cut).join(' ').trim();
  let kind = classify(head);
  // Rounding may be tiny ("Pembulatan -55"): accept one or two digits there.
  const lastToken = tokens[tokens.length - 1] ?? '';
  const small = /^(-|\()?(rp)?-?(\d{1,2})\)?$/i.exec(lastToken);
  if (amounts.length === 0 && small?.[3] && tokens.length > 1) {
    const smallHead = tokens.slice(0, -1).join(' ');
    if (classify(smallHead) === 'rounding') {
      const negative = lastToken.includes('-') || lastToken.startsWith('(');
      amounts.push((negative ? -1 : 1) * Number(small[3]) * SEN_PER_RUPIAH);
      head = smallHead;
      kind = 'rounding';
    }
  }
  return {
    index,
    text,
    head,
    amounts,
    kind,
    rateBps: readRate(head),
    confidence: Math.max(0, Math.min(1, Number.isFinite(input.confidence) ? input.confidence : 0)),
    bbox: input.bbox,
  };
}

function letters(s: string): number {
  return (s.match(/[a-zA-Z]/g) ?? []).length;
}

/** "WARUNG NUSANTARA" → "Warung Nusantara"; mixed case stays as printed. */
function tidyName(raw: string): string {
  let s = raw
    .replace(/^[\s.:;*#=_~-]+/, '')
    .replace(/[\s.:;*#=_~@-]+$/, '')
    .replace(/\s+rp$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (s.length > 0 && s === s.toUpperCase() && letters(s) >= 3) {
    s = s.toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (_m, p: string, c: string) => p + c.toUpperCase());
  }
  return s.slice(0, 120);
}

function unionBox(lines: readonly Line[]): BBox | null {
  const boxes = lines.map((l) => l.bbox).filter((b): b is BBox => b !== null);
  if (boxes.length === 0) return null;
  const x0 = Math.min(...boxes.map((b) => b.x));
  const y0 = Math.min(...boxes.map((b) => b.y));
  const x1 = Math.max(...boxes.map((b) => b.x + b.w));
  const y1 = Math.max(...boxes.map((b) => b.y + b.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

function source(lines: readonly Line[], factor = 1) {
  const conf = lines.length ? Math.min(...lines.map((l) => l.confidence)) : 0;
  return { confidence: clamp01(conf * factor), lineIndexes: lines.map((l) => l.index), bbox: unionBox(lines) };
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, Math.round(n * 1000) / 1000));
}

const isItemAmount = (v: number) => v > 0 && v <= MAX_AMOUNT && v % SEN_PER_RUPIAH === 0;

interface ItemDraft {
  item: Omit<ParsedReceiptItem, 'confidence' | 'lineIndexes' | 'bbox'>;
  lines: Line[];
  factor: number;
}

interface ChargeDraft {
  charge: Omit<ParsedReceiptCharge, 'confidence' | 'lineIndexes' | 'bbox'>;
  lines: Line[];
  /** The amount was printed (otherwise computed from the printed rate). */
  printed: boolean;
  /** The amount was replaced by rate x base to make the receipt add up (review it). */
  repaired?: boolean;
}

const DISCOUNT_START_RE = /^\W*(diskon|discount|disc|potongan|voucher|promo)\b/;

/** "Service 5%" → "Service"; "PBL (10%)" → "PB1". */
function chargeLabel(head: string): string | null {
  const label = tidyName(head.replace(/\(?\d{1,2}(?:[.,]\d{1,2})?\s*%\)?/, '').replace(/\bp[b8][\s.]?[1li|]\b/gi, 'PB1'));
  return label ? label.slice(0, 60) : null;
}

/** Item from a line's head and amounts; `pending` is a name-only line above. */
function itemFromLine(line: Line, pending: Line | null): { draft: ItemDraft | null; usedPending: boolean } {
  const h = line.head;
  const [a0, a1] = line.amounts;
  if (a0 == null || line.amounts.some((a) => !isItemAmount(a))) return { draft: null, usedPending: false };
  const two = line.amounts.length >= 2 && a1 != null;

  const make = (name: string, qty: number, unit: number | null, total: number | null, lines: Line[], factor: number): ItemDraft | null => {
    const clean = tidyName(name);
    if (letters(clean) < 2 || qty < 1 || qty > 999) return null;
    let unitMinor = unit;
    let totalMinor = total;
    let f = factor;
    if (unitMinor == null && totalMinor != null) {
      unitMinor = totalMinor % qty === 0 && (totalMinor / qty) % SEN_PER_RUPIAH === 0 ? totalMinor / qty : Math.round(totalMinor / qty);
    }
    if (totalMinor == null && unitMinor != null) totalMinor = unitMinor * qty;
    if (unitMinor == null || totalMinor == null) return null;
    if (unitMinor * qty !== totalMinor) f *= 0.7;
    return { item: { name: clean, qty, unitPriceMinor: unitMinor, lineTotalMinor: totalMinor, discountMinor: null }, lines, factor: f };
  };

  // "2 x 25.000 50.000" / "2 @ 25.000" (name on the line above).
  let m = /^(\d{1,3})\s*[x×*@]$/i.exec(h) ?? /^[x×*@]\s*(\d{1,3})$/i.exec(h);
  if (m?.[1]) {
    const qty = Number(m[1]);
    const name = pending ? pending.head : '';
    const lines = pending ? [pending, line] : [line];
    const draft = two ? make(name, qty, a0, a1 ?? null, lines, 1) : make(name, qty, a0, null, lines, 0.9);
    return { draft, usedPending: pending !== null && draft !== null };
  }
  // "Es Teh 2 x 6.000 12.000" / "Es Teh 2x 6.000"
  m = /^(.*[a-zA-Z].*?)\s+(\d{1,3})\s*[x×*@]$/i.exec(h);
  if (m?.[1] && m[2]) {
    const qty = Number(m[2]);
    return { draft: two ? make(m[1], qty, a0, a1 ?? null, [line], 1) : make(m[1], qty, a0, null, [line], 0.9), usedPending: false };
  }
  // "Es Teh x2 12.000"
  m = /^(.*[a-zA-Z].*?)\s+[x×](\d{1,3})$/i.exec(h);
  if (m?.[1] && m[2]) {
    const qty = Number(m[2]);
    return { draft: two ? make(m[1], qty, a0, a1 ?? null, [line], 1) : make(m[1], qty, null, a0, [line], 0.9), usedPending: false };
  }
  // "2 Kopi Susu 50.000" / "2 Kopi Susu 25.000 50.000"
  m = /^(\d{1,3})\s+(.*[a-zA-Z].*)$/.exec(h);
  if (m?.[1] && m[2] && Number(m[1]) >= 1) {
    const qty = Number(m[1]);
    return { draft: two ? make(m[2], qty, a0, a1 ?? null, [line], 1) : make(m[2], qty, null, a0, [line], 0.9), usedPending: false };
  }
  // Columns "Rendang 2 28,000 56,000" (two amounts only: a lone number may be part of the name).
  m = /^(.*[a-zA-Z].*?)\s+(\d{1,3})$/.exec(h);
  if (m?.[1] && m[2] && two) {
    return { draft: make(m[1], Number(m[2]), a0, a1 ?? null, [line], 1), usedPending: false };
  }
  // "Nasi Goreng 35.000" / "Nasi Goreng 35.000 70.000" (unit and total without a qty).
  if (letters(h) >= 2) {
    if (two && a1 != null && a0 > 0 && a1 % a0 === 0 && a1 / a0 >= 1 && a1 / a0 <= 999) {
      return { draft: make(h, a1 / a0, a0, a1, [line], 0.9), usedPending: false };
    }
    const total = line.amounts[line.amounts.length - 1] ?? a0;
    return { draft: make(h, 1, total, total, [line], 0.9), usedPending: false };
  }
  // A price alone under a name-only line.
  if (!h && pending && line.amounts.length === 1) {
    const draft = make(pending.head, 1, a0, a0, [pending, line], 0.85);
    return { draft, usedPending: draft !== null };
  }
  return { draft: null, usedPending: false };
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, agt: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, des: 12, dec: 12,
};

function findDate(lines: readonly Line[], opts: ParseReceiptOptions): { value: string; line: Line } | null {
  const now = opts.now ?? new Date();
  const offset = opts.utcOffsetMinutes ?? 420;
  for (const line of lines) {
    const t = line.text.toLowerCase();
    let y: number | undefined;
    let mo: number | undefined;
    let d: number | undefined;
    let m = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(t);
    if (m) [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (!m) {
      m = /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/.exec(t);
      if (m) [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3]!.length === 2 ? `20${m[3]}` : m[3])];
    }
    if (!m) {
      m = /\b(\d{1,2})[\s-]+([a-z]{3})[a-z]*\.?[\s-]+(\d{4})\b/.exec(t);
      if (m && MONTHS[m[2] ?? ''] !== undefined) [d, mo, y] = [Number(m[1]), MONTHS[m[2] ?? ''], Number(m[3])];
      else m = null;
    }
    if (!m || !y || !mo || !d || mo < 1 || mo > 12 || d < 1 || d > 31) continue;
    const time = /\b([01]?\d|2[0-3])[:.]([0-5]\d)(?:[:.][0-5]\d)?\b/.exec(t.slice((m.index ?? 0) + m[0].length));
    const hh = time ? Number(time[1]) : 12;
    const mm = time ? Number(time[2]) : 0;
    const utc = Date.UTC(y, mo - 1, d, hh, mm) - offset * 60_000;
    const check = new Date(utc + offset * 60_000);
    if (check.getUTCDate() !== d || check.getUTCMonth() !== mo - 1) continue;
    if (utc > now.getTime() + 24 * 3600_000 || utc < now.getTime() - 2 * 365 * 24 * 3600_000) continue;
    const sign = offset >= 0 ? '+' : '-';
    const abs = Math.abs(offset);
    const pad = (n: number) => String(n).padStart(2, '0');
    const value = `${y}-${pad(mo)}-${pad(d)}T${pad(hh)}:${pad(mm)}:00${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
    return { value, line };
  }
  return null;
}

function findMerchant(lines: readonly Line[], firstItemIndex: number): Line | null {
  const limit = Math.min(firstItemIndex < 0 ? lines.length : firstItemIndex, 8);
  for (const line of lines.slice(0, limit)) {
    const t = line.text;
    if (line.amounts.length > 0 || line.kind) continue;
    // DEMO banners ("*** DEMO ***"), separators, dates and phone numbers.
    const words = t.split(/[^a-zA-Z]+/).filter((w) => w.length >= 3 && w.toLowerCase() !== 'demo');
    if (words.length === 0) continue;
    if (/\d{2}[/.-]\d{2}[/.-]\d{2,4}|\d{6,}|www\.|@|\.com\b/i.test(t)) continue;
    return line;
  }
  return null;
}

/** Parses OCR lines of one receipt (top to bottom). Never throws. */
export function parseReceipt(input: readonly ReceiptLineInput[], opts: ParseReceiptOptions = {}): ParsedReceipt {
  const lines = input.map(analyze).filter((l) => /[a-zA-Z0-9]/.test(l.text));
  const taxInclusive = lines.some((l) => TAX_INCLUSIVE_RE.test(keyText(l.text)));

  // The items end at the first subtotal, total or charge line.
  const endKinds: Kind[] = ['subtotal', 'total', 'total_weak', 'service', 'tax_pb1', 'tax_ppn', 'tax_generic', 'rounding', 'dpp'];
  let itemsEnd = lines.findIndex((l) => l.kind !== null && endKinds.includes(l.kind) && l.amounts.length > 0);
  if (itemsEnd < 0) itemsEnd = lines.length;

  const items: ItemDraft[] = [];
  const billDiscounts: { discount: Omit<ParsedReceiptDiscount, 'confidence' | 'lineIndexes' | 'bbox'>; lines: Line[] }[] = [];
  const charges: ChargeDraft[] = [];
  let pending: Line | null = null;
  let firstItemIndex = -1;
  for (let i = 0; i < itemsEnd; i++) {
    const line = lines[i];
    if (!line) continue;
    if (line.amounts.length === 0) {
      // A name-only line (for "2 x 25.000 50.000" below it), unless it is a keyword or header line.
      pending = !line.kind && letters(line.head) >= 2 && !TAX_INCLUSIVE_RE.test(keyText(line.text)) ? line : null;
      continue;
    }
    const last = line.amounts[line.amounts.length - 1] ?? 0;
    const previous = items[items.length - 1];
    // "Paket Promo 25.000" is an item; "Diskon 5.000" or "Promo -5.000" is a discount.
    const discountLine = line.kind === 'discount' && (last < 0 || DISCOUNT_START_RE.test(keyText(line.head)));
    if (discountLine || (last < 0 && (!line.kind || line.kind === 'meta'))) {
      // A discount under an item is that item's line discount; otherwise a bill discount.
      if (previous && !previous.item.discountMinor && Math.abs(last) < previous.item.lineTotalMinor) {
        previous.item.discountMinor = Math.abs(last);
        previous.lines.push(line);
      } else {
        billDiscounts.push({ discount: { label: tidyName(line.head) || null, amountMinor: Math.abs(last) }, lines: [line] });
      }
      pending = null;
      continue;
    }
    const inlineCharge = line.kind ? CHARGE_KINDS_BY_LINE[line.kind] : undefined;
    if (inlineCharge && inlineCharge !== 'rounding' && last > 0) {
      // Packaging, delivery or tip printed among the items.
      charges.push({ charge: { kind: inlineCharge, label: chargeLabel(line.head), rateBps: line.rateBps, amountMinor: last }, lines: [line], printed: true });
      pending = null;
      continue;
    }
    // Header words ("Kasir", "Jam") only block small amounts: "Roti Selai Jam 18.000" is an item.
    const itemLike = !line.kind || (line.kind === 'meta' && last >= 500 * SEN_PER_RUPIAH) || (line.kind === 'discount' && last > 0);
    if (!itemLike) {
      pending = null;
      continue;
    }
    const { draft, usedPending } = itemFromLine(line, pending);
    if (draft) {
      items.push(draft);
      if (firstItemIndex < 0) firstItemIndex = usedPending && pending ? pending.index : line.index;
    }
    pending = null;
  }

  // Totals section: subtotal, charges, discounts, rounding, total. Payment lines end it.
  let subtotal: { amount: number; line: Line } | null = null;
  let total: { amount: number; line: Line; strong: boolean } | null = null;
  const isGrand = (l: Line) => l.kind === 'total' && /grand|bayar|tagihan|akhir/.test(keyText(l.head));
  // "Total 20.000 / PB1 2.000 / Grand Total 22.000": the first total is a subtotal.
  let grandIndex = -1;
  for (let i = itemsEnd; i < lines.length; i++) {
    const l = lines[i];
    if (l?.kind === 'payment' || l?.kind === 'change') break;
    if (l && isGrand(l) && l.amounts.length > 0) {
      grandIndex = i;
      break;
    }
  }
  for (let i = itemsEnd; i < lines.length; i++) {
    const line = lines[i];
    if (!line?.kind) continue;
    if (line.kind === 'payment' || line.kind === 'change') {
      if (total) break;
      continue;
    }
    const amount = line.amounts[line.amounts.length - 1];
    const beforeGrand = grandIndex >= 0 && i < grandIndex;
    if (line.kind === 'subtotal' || ((line.kind === 'total' || line.kind === 'total_weak') && beforeGrand)) {
      if (amount != null && amount > 0 && !total && !subtotal) subtotal = { amount, line };
      continue;
    }
    if (line.kind === 'total' || line.kind === 'total_weak') {
      if (amount == null || amount <= 0) continue;
      const strong = line.kind === 'total';
      // Prefer any total over "Jumlah".
      if (!total || (strong && !total.strong)) total = { amount, line, strong };
      continue;
    }
    // Lines after the total (the DPP/PPN summary of tax-inclusive receipts) are informational.
    if (total) continue;
    if (line.kind === 'discount') {
      if (amount != null && amount !== 0) billDiscounts.push({ discount: { label: tidyName(line.head) || null, amountMinor: Math.abs(amount) }, lines: [line] });
      continue;
    }
    const chargeKind = CHARGE_KINDS_BY_LINE[line.kind];
    if (!chargeKind) continue;
    if (amount == null && line.rateBps == null) continue;
    charges.push({
      charge: { kind: chargeKind, label: chargeLabel(line.head), rateBps: chargeKind === 'rounding' ? null : line.rateBps, amountMinor: amount ?? 0 },
      lines: [line],
      printed: amount != null,
    });
  }

  // Tax-inclusive receipts: printed tax lines are informational.
  const taxLines = charges.filter((c) => c.charge.kind === 'tax_pb1' || c.charge.kind === 'tax_ppn');
  let inclusive = taxInclusive;
  let kept = inclusive ? charges.filter((c) => !taxLines.includes(c)) : charges;

  // Reconciliation: amounts from rates, the rounding sign, and a tax-inclusive fallback.
  const itemsNet = items.reduce((a, d) => a + d.item.lineTotalMinor - (d.item.discountMinor ?? 0), 0);
  const base = subtotal?.amount ?? itemsNet;
  const discountTotal = billDiscounts.reduce((a, d) => a + d.discount.amountMinor, 0);
  const serviceTotal = () => kept.filter((c) => c.charge.kind === 'service').reduce((a, c) => a + c.charge.amountMinor, 0);
  for (const c of kept) {
    if (c.printed || c.charge.rateBps == null) continue;
    const isTax = c.charge.kind === 'tax_pb1' || c.charge.kind === 'tax_ppn';
    const chargeBase = base - discountTotal + (isTax ? serviceTotal() : 0);
    c.charge.amountMinor = Math.round((chargeBase * c.charge.rateBps) / 10_000 / SEN_PER_RUPIAH) * SEN_PER_RUPIAH;
  }
  const sumCharges = (list: typeof kept) => list.filter((c) => c.charge.kind !== 'rounding').reduce((a, c) => a + c.charge.amountMinor, 0);
  const roundings = kept.filter((c) => c.charge.kind === 'rounding');
  const fixRounding = (list: typeof kept): number => {
    let sum = base - discountTotal + sumCharges(list);
    for (const r of roundings) {
      const abs = Math.abs(r.charge.amountMinor);
      if (total && sum - abs === total.amount) r.charge.amountMinor = -abs;
      else if (total && sum + abs === total.amount) r.charge.amountMinor = abs;
      sum += r.charge.amountMinor;
    }
    return sum;
  };
  let computed = fixRounding(kept);
  if (total && computed !== total.amount && !inclusive && taxLines.length > 0) {
    const withoutTax = kept.filter((c) => !taxLines.includes(c));
    if (fixRounding(withoutTax) === total.amount) {
      inclusive = true;
      kept = withoutTax;
      computed = total.amount;
    } else {
      computed = fixRounding(kept);
    }
  }
  // An OCR slip in a charge printed with its rate ("PB1 10% 9.915" for 9.975):
  // when the rate on a plausible base makes the receipt add up exactly, use it
  // and mark the charge for review.
  if (total && computed !== total.amount) {
    const printedRoundings = roundings.map((r) => r.charge.amountMinor);
    for (const c of kept) {
      if (!c.printed || c.charge.rateBps == null || c.charge.kind === 'rounding') continue;
      const original = c.charge.amountMinor;
      const isTax = c.charge.kind === 'tax_pb1' || c.charge.kind === 'tax_ppn';
      const bases = [base - discountTotal, ...(isTax ? [base - discountTotal + serviceTotal()] : [])];
      for (const b of bases) {
        const candidate = Math.round((b * c.charge.rateBps) / 10_000 / SEN_PER_RUPIAH) * SEN_PER_RUPIAH;
        if (candidate === original) continue;
        c.charge.amountMinor = candidate;
        if (fixRounding(kept) === total.amount) break;
        c.charge.amountMinor = original;
      }
      if (c.charge.amountMinor !== original) {
        c.repaired = true;
        break;
      }
    }
    // Failed attempts may have flipped a rounding sign: go back to the printed one.
    if (!kept.some((c) => c.repaired)) roundings.forEach((r, i) => (r.charge.amountMinor = printedRoundings[i] ?? r.charge.amountMinor));
    computed = fixRounding(kept);
  }

  const reconciles = total !== null && computed === total.amount;
  const itemsMatchSubtotal = subtotal !== null && itemsNet === subtotal.amount;
  const itemBonus = subtotal ? (itemsMatchSubtotal ? 0.1 : -0.15) : reconciles ? 0.1 : total ? -0.15 : 0;
  const chargeBonus = reconciles ? 0.1 : total ? -0.1 : 0;

  const merchantLine = findMerchant(lines, firstItemIndex);
  const date = findDate(lines, opts);

  const candidate = {
    merchant: merchantLine ? { value: tidyName(merchantLine.text), ...source([merchantLine], 0.85) } : null,
    occurredAt: date ? { value: date.value, ...source([date.line], 0.9) } : null,
    items: items.slice(0, 200).map((d) => {
      const s = source(d.lines, d.factor);
      return { ...d.item, discountMinor: d.item.discountMinor ?? null, ...s, confidence: clamp01(s.confidence + itemBonus) };
    }),
    charges: kept.slice(0, 20).map((c) => {
      const s = source(c.lines, c.repaired ? 0.5 : c.printed ? 1 : 0.7);
      return { ...c.charge, ...s, confidence: clamp01(s.confidence + chargeBonus) };
    }),
    discounts: billDiscounts.slice(0, 20).map((d) => ({ ...d.discount, ...source(d.lines) })),
    subtotal: subtotal ? { amountMinor: subtotal.amount, ...source([subtotal.line], itemsMatchSubtotal ? 1 : 0.8) } : null,
    total: total ? { amountMinor: total.amount, ...source([total.line], reconciles ? 1 : 0.8) } : null,
    taxInclusive: inclusive,
    source: 'rules' as const,
  };
  const parsed = ParsedReceipt.safeParse(candidate);
  if (parsed.success) return parsed.data;
  return { merchant: null, occurredAt: null, items: [], charges: [], discounts: [], subtotal: null, total: null, taxInclusive: false, source: 'rules' };
}

/** Confidence below which the review marks a field "Cek lagi". */
export const LOW_CONFIDENCE_THRESHOLD = LOW_CONFIDENCE;
