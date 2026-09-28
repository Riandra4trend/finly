// Generic extractor for formats no template knows (F1 item 4). It reads the
// amount, direction, last-4 account hint, counterparty, merchant, reference,
// balance and fee with keyword heuristics and always reports low confidence,
// so the result waits in the Review Inbox for the user.
import type { ParsedCapture, CaptureText } from './template.ts';
import {
  cleanName,
  cleanReference,
  detectDirection,
  normalizeAccountHint,
  normalizeAmount,
  normalizeDateTime,
  normalizeSpace,
} from './normalize.ts';

export const HEURISTIC_PARSER_ID = 'heuristic';
export const HEURISTIC_PARSER_VERSION = '1';

interface AmountToken {
  minor: number;
  index: number;
  role: 'main' | 'balance' | 'fee';
}

const AMOUNT_RE = /\b(?:rp|idr)\s*\.?\s*:?\s*(\d[\d.,]*(?:\s?(?:rb|ribu|jt|juta|k)\b)?)/gi;
const BARE_AMOUNT_RE = /\b(?:sebesar|nominal|jumlah|amount|senilai)\s*:?\s*(\d[\d.,]*(?:\s?(?:rb|ribu|jt|juta)\b)?)/gi;

function amountTokens(text: string): AmountToken[] {
  const tokens: AmountToken[] = [];
  for (const re of [AMOUNT_RE, BARE_AMOUNT_RE]) {
    re.lastIndex = 0;
    for (let m = re.exec(text); m; m = re.exec(text)) {
      const minor = normalizeAmount(m[1]);
      if (minor === null || tokens.some((t) => t.index === m?.index)) continue;
      const before = text.slice(Math.max(0, m.index - 24), m.index).toLowerCase();
      const role = /(saldo|sisa|balance|limit)[^.]*$/.test(before)
        ? 'balance'
        : /(biaya|fee|admin|charge)[^.]*$/.test(before)
          ? 'fee'
          : 'main';
      tokens.push({ minor, index: m.index, role });
    }
  }
  return tokens.sort((a, b) => a.index - b.index);
}

// A name runs until a delimiter word, an amount or punctuation.
const NAME_STOP = String.raw`(?=\s+(?:sebesar|senilai|rp|idr|pada|tanggal|tgl|melalui|via|dengan|berhasil|telah|sudah|ref|no\.?|di|ke|dari|untuk)\b|[.,;:|()]|$)`;
const NAME = String.raw`([A-Za-z][A-Za-z0-9&'./ -]{1,60}?)`;

function firstGroup(re: RegExp, text: string): string | null {
  return re.exec(text)?.[1] ?? null;
}

/** Heuristic extraction; null when no amount can be read at all. */
export function extractHeuristic(input: CaptureText): ParsedCapture | null {
  const text = normalizeSpace([input.title, input.text].filter(Boolean).join('. '));
  const tokens = amountTokens(text);
  const guess = detectDirection(text, input.sourceKind);
  // A fee-only notification ("Biaya administrasi bulanan Rp 12.500") has the fee as its amount.
  const feeOnly = guess?.channelType === 'fee' && !tokens.some((t) => t.role === 'main');
  const main = tokens.find((t) => t.role === 'main') ?? (feeOnly ? tokens.find((t) => t.role === 'fee') : undefined);
  if (!main) return null;
  const balance = tokens.find((t) => t.role === 'balance' && t.index > main.index);
  const fee = feeOnly ? undefined : tokens.find((t) => t.role === 'fee');

  const accountRaw =
    firstGroup(/\b(?:rek(?:ening)?|no\.?\s*rek|akun|kartu|card|acc(?:ount)?)\.?\s*(?:no\.?|nomor|anda|kamu)?\s*:?\s*([x*•.\d-]{4,24})/i, text) ??
    firstGroup(/[x*•]{2,}[\s-]?(\d{3,4})\b/i, text);
  const direction = guess?.direction ?? 'out';
  const counterparty =
    direction === 'in'
      ? firstGroup(new RegExp(String.raw`\b(?:dari|from|pengirim)\s*:?\s+${NAME}${NAME_STOP}`, 'i'), text)
      : firstGroup(new RegExp(String.raw`\b(?:ke|kepada|to|penerima|tujuan)\s*:?\s+${NAME}${NAME_STOP}`, 'i'), text);
  const merchant =
    direction === 'out' ? firstGroup(new RegExp(String.raw`\b(?:di|at|merchant)\s*:?\s+${NAME}${NAME_STOP}`, 'i'), text) : null;
  const reference = firstGroup(/\b(?:ref(?:erensi)?|no\.?\s*ref|id\s+transaksi|trx\s*id|kode\s+transaksi)\.?\s*(?:no\.?)?\s*[:#]?\s*([A-Za-z0-9-]{6,40})/i, text);
  const dateText = firstGroup(/\b(\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\d{4}-\d{2}-\d{2}|\d{1,2}[ -][A-Za-z]{3,9}\.?[ -]\d{2,4})\b/, text);
  const timeText = firstGroup(/\b(\d{1,2}[:.]\d{2}(?:[:.]\d{2})?(?:\s*(?:WIB|WITA|WIT))?)\b/i, text);
  const occurredAt = dateText || timeText ? normalizeDateTime(dateText, timeText, { receivedAt: input.receivedAt, timeZone: input.timeZone }) : null;

  const single = feeOnly || tokens.filter((t) => t.role === 'main').length === 1;
  const confidence: Record<string, number> = {
    amount: single ? 0.7 : 0.5,
    direction: guess ? Math.min(0.7, guess.confidence * 0.75) : 0.3,
  };
  confidence.overall = Math.min(confidence.amount ?? 0, confidence.direction ?? 0);
  if (occurredAt) confidence.occurredAt = 0.5;

  const counterpartyName = cleanName(counterparty);
  const merchantName = cleanName(merchant);
  return {
    direction,
    amountMinor: main.minor,
    currency: 'IDR',
    occurredAt,
    accountHint: normalizeAccountHint(accountRaw),
    counterpartyName: counterpartyName && !/^(rekening|akun|saldo)\b/i.test(counterpartyName) ? counterpartyName : null,
    merchant: merchantName,
    channelType: guess?.channelType ?? null,
    reference: cleanReference(reference),
    balanceAfterMinor: balance?.minor ?? null,
    feeMinor: fee?.minor ?? null,
    confidence,
    parserId: HEURISTIC_PARSER_ID,
    parserVersion: HEURISTIC_PARSER_VERSION,
    method: 'heuristic',
  };
}
