// QRIS validation at the EMVCo level only (VERIFIED_FACTS qris-payload-validation,
// qris-no-modification). The QRIS-specific tag layout is not public, so this
// checks what EMVCo QRCPS-MPM defines: TLV structure, the payload format
// indicator first, the CRC-16/CCITT-FALSE in tag 63 last, and currency and
// country when present. Personal (QRIS TUNTAS) codes pass as long as the EMVCo
// structure holds. The payload is never modified.

export interface EmvTag {
  id: string;
  length: number;
  value: string;
}

export type QrisIssue =
  | 'empty'
  | 'too_long'
  | 'malformed_tlv'
  | 'missing_format_indicator'
  | 'missing_crc'
  | 'crc_not_last'
  | 'crc_mismatch'
  | 'invalid_currency'
  | 'invalid_country';

export type QrisWarning = 'missing_merchant_account' | 'missing_currency' | 'missing_country' | 'missing_merchant_name';

export interface QrisValidation {
  ok: boolean;
  issues: QrisIssue[];
  warnings: QrisWarning[];
  tags: EmvTag[];
  /** Tag 59, when present (shown to the owner to confirm the right code was uploaded). */
  merchantName: string | null;
  merchantCity: string | null;
  /** Tag 01 "12": dynamic (one-time) code; "11" or absent: static. */
  isDynamic: boolean;
  /** Tag 54, when the code carries a fixed amount (as text, exactly as printed). */
  amount: string | null;
}

/** Per-transaction QRIS limit (VERIFIED_FACTS C3): warn when a share exceeds it. */
export const QRIS_MAX_TRANSACTION_MINOR = 10_000_000 * 100;

const MAX_PAYLOAD = 512;

/** Parses EMVCo TLV ("ID" 2 digits, "LL" 2 digits, value). Returns null when malformed. */
export function parseEmvTlv(payload: string): EmvTag[] | null {
  const tags: EmvTag[] = [];
  let i = 0;
  while (i < payload.length) {
    const id = payload.slice(i, i + 2);
    const len = payload.slice(i + 2, i + 4);
    if (!/^\d{2}$/.test(id) || !/^\d{2}$/.test(len)) return null;
    const length = Number(len);
    const value = payload.slice(i + 4, i + 4 + length);
    if (value.length !== length) return null;
    tags.push({ id, length, value });
    i += 4 + length;
  }
  return tags;
}

function utf8Bytes(input: string): number[] {
  const out: number[] = [];
  for (const ch of input) {
    const cp = ch.codePointAt(0) ?? 0;
    if (cp < 0x80) out.push(cp);
    else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    else out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
  }
  return out;
}

/** CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF) as 4 uppercase hex characters. */
export function crc16CcittFalse(input: string): string {
  let crc = 0xffff;
  for (const byte of utf8Bytes(input)) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** Validates a decoded QR payload as an EMVCo merchant-presented code (QRIS). */
export function validateQrisPayload(payload: string): QrisValidation {
  const result: QrisValidation = { ok: false, issues: [], warnings: [], tags: [], merchantName: null, merchantCity: null, isDynamic: false, amount: null };
  if (!payload) {
    result.issues.push('empty');
    return result;
  }
  if (payload.length > MAX_PAYLOAD) {
    result.issues.push('too_long');
    return result;
  }
  const tags = parseEmvTlv(payload);
  if (!tags || tags.length === 0) {
    result.issues.push('malformed_tlv');
    return result;
  }
  result.tags = tags;
  const first = tags[0];
  if (!first || first.id !== '00' || first.value !== '01') result.issues.push('missing_format_indicator');

  const crcIndex = tags.findIndex((t) => t.id === '63');
  if (crcIndex === -1) {
    result.issues.push('missing_crc');
  } else if (crcIndex !== tags.length - 1) {
    result.issues.push('crc_not_last');
  } else {
    const crcTag = tags[crcIndex];
    // Covers every data object plus the CRC's own ID and length ("6304").
    const covered = payload.slice(0, payload.length - 4);
    if (!crcTag || crcTag.length !== 4 || !covered.endsWith('6304') || crcTag.value.toUpperCase() !== crc16CcittFalse(covered)) {
      result.issues.push('crc_mismatch');
    }
  }

  const byId = (id: string) => tags.find((t) => t.id === id)?.value ?? null;
  const currency = byId('53');
  if (currency === null) result.warnings.push('missing_currency');
  else if (currency !== '360') result.issues.push('invalid_currency');
  const country = byId('58');
  if (country === null) result.warnings.push('missing_country');
  else if (country.toUpperCase() !== 'ID') result.issues.push('invalid_country');
  if (!tags.some((t) => Number(t.id) >= 2 && Number(t.id) <= 51)) result.warnings.push('missing_merchant_account');

  result.merchantName = byId('59');
  if (!result.merchantName) result.warnings.push('missing_merchant_name');
  result.merchantCity = byId('60');
  result.isDynamic = byId('01') === '12';
  result.amount = byId('54');
  result.ok = result.issues.length === 0;
  return result;
}
