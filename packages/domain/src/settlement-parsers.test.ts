// Critical parser tests for the settlement stream: QRIS (EMVCo) validation,
// transfer-proof pre-fill and name matching. Payloads and texts are DEMO data.
import { describe, expect, it } from 'vitest';
import { nameSimilarity } from './names.ts';
import { parseTransferProof } from './proof.ts';
import { crc16CcittFalse, parseEmvTlv, validateQrisPayload } from './qris.ts';

function tlv(id: string, value: string): string {
  return id + String(value.length).padStart(2, '0') + value;
}

/** A DEMO EMVCo payload with a correct CRC (not a real merchant). */
function demoPayload(extra: { currency?: string; country?: string } = {}): string {
  const body =
    tlv('00', '01') +
    tlv('01', '11') +
    tlv('26', tlv('00', 'ID.DEMO.WWW') + tlv('01', '9360000000000000')) +
    tlv('52', '5814') +
    tlv('53', extra.currency ?? '360') +
    tlv('58', extra.country ?? 'ID') +
    tlv('59', 'WARUNG DEMO') +
    tlv('60', 'JAKARTA') +
    '6304';
  return body + crc16CcittFalse(body);
}

describe('QRIS validation (EMVCo level)', () => {
  it('computes CRC-16/CCITT-FALSE with the standard check value', () => {
    expect(crc16CcittFalse('123456789')).toBe('29B1');
  });

  it('accepts a well-formed payload and reads the merchant name', () => {
    const result = validateQrisPayload(demoPayload());
    expect(result.issues).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.merchantName).toBe('WARUNG DEMO');
    expect(result.isDynamic).toBe(false);
  });

  it('rejects a payload whose content was modified (CRC mismatch)', () => {
    const tampered = demoPayload().replace('WARUNG DEMO', 'WARUNG DEMX');
    expect(validateQrisPayload(tampered).issues).toContain('crc_mismatch');
  });

  it('accepts a lowercase CRC value', () => {
    const p = demoPayload();
    expect(validateQrisPayload(p.slice(0, -4) + p.slice(-4).toLowerCase()).ok).toBe(true);
  });

  it('rejects a foreign currency, malformed TLV, and CRC not last', () => {
    expect(validateQrisPayload(demoPayload({ currency: '840' })).issues).toContain('invalid_currency');
    expect(validateQrisPayload('000201010').issues).toContain('malformed_tlv');
    const p = demoPayload();
    expect(validateQrisPayload(p + tlv('99', 'X')).issues).toContain('crc_not_last');
    expect(validateQrisPayload('hello world').ok).toBe(false);
    expect(parseEmvTlv('0002')).toBeNull();
    expect(parseEmvTlv('0000')).toEqual([{ id: '00', length: 0, value: '' }]);
  });

  it('accepts a minimal personal code without merchant tags (warnings only)', () => {
    const body = tlv('00', '01') + tlv('01', '11') + tlv('53', '360') + tlv('58', 'ID') + '6304';
    const r = validateQrisPayload(body + crc16CcittFalse(body));
    expect(r.ok).toBe(true);
    expect(r.warnings).toContain('missing_merchant_account');
  });
});

describe('transfer proof pre-fill (DEMO text)', () => {
  const text = ['DEMO Bukti Transfer', 'Transfer Berhasil', '29 Sep 2026 14:05:12 WIB', 'Nominal Rp 44.275', 'Biaya Admin Rp 0', 'No. Ref: DEMO12345678', 'Ke BUDI SANTOSO'].join('\n');

  it('reads the amount, time and reference', () => {
    const r = parseTransferProof(text);
    expect(r.amountMinor).toBe(4_427_500);
    expect(r.occurredAt).toBe('2026-09-29T07:05:12.000Z');
    expect(r.reference).toBe('DEMO12345678');
  });

  it('prefers the expected amount when it appears', () => {
    const r = parseTransferProof('DEMO\nTotal Rp 50.000\nRp 44.275', { expectedMinor: 4_427_500 });
    expect(r.amountMinor).toBe(4_427_500);
  });

  it('returns nulls when nothing is readable', () => {
    expect(parseTransferProof('lorem ipsum')).toEqual({ amountMinor: null, occurredAt: null, reference: null });
  });

  it('reads numeric dates in day-month order', () => {
    expect(parseTransferProof('DEMO 05/10/2026 09:30').occurredAt).toBe('2026-10-05T02:30:00.000Z');
  });
});

describe('name similarity', () => {
  it('matches a display name inside a bank holder name', () => {
    expect(nameSimilarity('Budi', 'BUDI SANTOSO')).toBeGreaterThanOrEqual(0.8);
    expect(nameSimilarity('Sdr BUDI SANTOSO', 'Budi Santoso')).toBe(1);
    expect(nameSimilarity('CITRA LESTARI', 'Citra L')).toBeGreaterThan(0.6);
  });

  it('does not match different people', () => {
    expect(nameSimilarity('Budi', 'Andi Wijaya')).toBeLessThan(0.6);
    expect(nameSimilarity('Dewi', 'Citra')).toBeLessThan(0.6);
  });
});
