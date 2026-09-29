// Critical tests (docs/MVP.md): normalizers and DEMO templates on DEMO
// fixtures, the heuristic extractor, and dedupe fingerprints.
import { describe, expect, it } from 'vitest';
import {
  captureFingerprint,
  DEMO_FIXTURES,
  DEMO_SOURCES,
  DEMO_TEMPLATES,
  detectDirection,
  extractHeuristic,
  isSameTransaction,
  normalizeAccountHint,
  normalizeAmount,
  normalizeDateTime,
  ParserTemplate,
  parseCapture,
  renderDemoText,
  toCandidateInput,
  type RegistrySource,
} from './index.ts';

// 2026-09-28 19:42:00 WIB
const NOW = new Date('2026-09-28T12:42:00.000Z');
const received = NOW.toISOString();

const sources: RegistrySource[] = [
  ...DEMO_SOURCES.map((s) => ({ ...s, androidPackages: [], emailSenderDomains: [], verified: false, isDemo: true, enabled: true })),
  { code: 'gopay', name: 'GoPay', kind: 'ewallet', androidPackages: ['com.gojek.gopay'], emailSenderDomains: [], verified: true, isDemo: false, enabled: true },
];
const registry = { sources, templates: [...DEMO_TEMPLATES] };

function fixture(id: string) {
  const f = DEMO_FIXTURES.find((x) => x.id === id);
  if (!f) throw new Error(id);
  return { ...f, text: renderDemoText(f.text, NOW) };
}

describe('normalizeAmount', () => {
  it.each([
    ['Rp1.250.000,00', 125_000_000],
    ['Rp 1.250.000', 125_000_000],
    ['Rp. 1.250.000,50', 125_000_050],
    ['IDR 1,250,000.00', 125_000_000],
    ['IDR 1,250,000', 125_000_000],
    ['Rp 50rb', 5_000_000],
    ['Rp 1,5jt', 150_000_000],
    ['Rp 50.000,-', 5_000_000],
    ['125.000.', 12_500_000],
    ['44.275', 4_427_500],
  ])('%s -> %i sen', (text, sen) => {
    expect(normalizeAmount(text)).toBe(sen);
  });

  it.each(['', 'Rp', 'abc', '0', 'Rp 1.25.000', '-5.000'])('rejects %j', (text) => {
    expect(normalizeAmount(text)).toBeNull();
  });
});

describe('normalizeDateTime', () => {
  const ctx = { receivedAt: received, timeZone: 'Asia/Jakarta' };
  it.each([
    ['28/09/2026', '19:42', '2026-09-28T12:42:00.000Z'],
    ['28-09-26', '19.42', '2026-09-28T12:42:00.000Z'],
    ['2026-09-28', '19:42:10', '2026-09-28T12:42:10.000Z'],
    ['28 Sep 2026', '19:42 WIB', '2026-09-28T12:42:00.000Z'],
    ['28 Sept 2026', '20:42 WITA', '2026-09-28T12:42:00.000Z'],
    ['5 Mei 2026', '08:00', '2026-05-05T01:00:00.000Z'],
    ['17 Agt 2026', '10:00', '2026-08-17T03:00:00.000Z'],
    ['17 Agu 2026', '10:00', '2026-08-17T03:00:00.000Z'],
    ['1 Okt 2025', '10:00', '2025-10-01T03:00:00.000Z'],
    ['24-Des-2025', '10:00', '2025-12-24T03:00:00.000Z'],
  ])('%s %s', (date, time, iso) => {
    expect(normalizeDateTime(date, time, ctx)).toBe(iso);
  });

  it('uses the previous year for a yearless date in the future', () => {
    expect(normalizeDateTime('24 Des', '10:00', ctx)).toBe('2025-12-24T03:00:00.000Z');
  });

  it('uses the received day for a time only, or the day before for a later time', () => {
    expect(normalizeDateTime(null, '08:15', ctx)).toBe('2026-09-28T01:15:00.000Z');
    expect(normalizeDateTime(null, '23:50', ctx)).toBe('2026-09-27T16:50:00.000Z');
  });

  it('rejects impossible dates', () => {
    expect(normalizeDateTime('31/02/2026', '10:00', ctx)).toBeNull();
    expect(normalizeDateTime(null, null, ctx)).toBeNull();
  });
});

describe('detectDirection', () => {
  it.each([
    ['Dana masuk Rp 50.000', 'in', 'transfer'],
    ['Transfer dari BUDI', 'in', 'transfer'],
    ['Transfer ke BUDI', 'out', 'transfer'],
    ['Pembayaran QRIS ke Warung', 'out', 'qris'],
    ['Pembayaran tagihan listrik', 'out', 'bill_payment'],
    ['Transaksi Debit', 'out', null],
    ['Transaksi Kredit', 'in', null],
    ['Transaksi kartu kredit di toko', 'out', 'other'],
  ])('%s', (text, direction, channelType) => {
    expect(detectDirection(text)).toMatchObject({ direction, channelType });
  });

  it('reads a top-up as money in for an e-wallet and money out of a bank', () => {
    expect(detectDirection('Top Up saldo berhasil', 'ewallet')?.direction).toBe('in');
    expect(detectDirection('Top Up GoPay berhasil', 'bank')?.direction).toBe('out');
  });
});

describe('normalizeAccountHint', () => {
  it.each([
    ['xxxx1234', '1234'],
    ['****5678', '5678'],
    ['1234567890', '7890'],
    ['0812-****-5678', '5678'],
    ['x1', null],
  ])('%s', (text, hint) => {
    expect(normalizeAccountHint(text)).toBe(hint);
  });
});

describe('DEMO templates', () => {
  it('validate against the template schema', () => {
    for (const t of DEMO_TEMPLATES) expect(ParserTemplate.safeParse(t).success).toBe(true);
    expect(DEMO_TEMPLATES.every((t) => t.demo)).toBe(true);
  });

  it('rejects a template with an invalid regex or without an amount group', () => {
    const base = { id: 'x', version: '1', sourceCode: 'demo_bank', channels: ['paste'] };
    expect(ParserTemplate.safeParse({ ...base, patterns: [{ regex: '(?<amount>[' }] }).success).toBe(false);
    expect(ParserTemplate.safeParse({ ...base, patterns: [{ regex: 'Rp (\\d+)' }] }).success).toBe(false);
  });

  it('reads a bank debit notification', () => {
    const f = fixture('bank_debit');
    const out = parseCapture({ text: f.text, title: f.title, channel: f.channel, sourceCode: f.sourceCode, receivedAt: received }, registry);
    expect(out.status).toBe('parsed');
    if (out.status !== 'parsed') return;
    expect(out.parsed).toMatchObject({
      method: 'template',
      parserId: 'demo_bank.notif',
      direction: 'out',
      amountMinor: 12_500_000,
      accountHint: '1234',
      counterpartyName: 'TOKO KOPI SENJA',
      reference: 'DMB12345678',
      balanceAfterMinor: 487_500_000,
      occurredAt: '2026-09-28T12:42:00.000Z',
    });
  });

  it('reads the same transaction from the email format', () => {
    const f = fixture('bank_debit_email');
    const out = parseCapture({ text: f.text, title: f.title, channel: f.channel, sourceCode: f.sourceCode, receivedAt: received }, registry);
    expect(out.status).toBe('parsed');
    if (out.status !== 'parsed') return;
    expect(out.parsed).toMatchObject({ parserId: 'demo_bank.email', direction: 'out', amountMinor: 12_500_000, accountHint: '1234', reference: 'DMB12345678' });
    expect(out.parsed.occurredAt).toBe('2026-09-28T12:42:00.000Z');
  });

  it.each([
    ['bank_credit', { direction: 'in', amountMinor: 4_427_500, counterpartyName: 'BUDI SANTOSO' }],
    ['bank_topup', { direction: 'out', amountMinor: 10_000_000, feeMinor: 100_000, channelType: 'topup', counterpartyName: 'GOPAY' }],
    ['wallet_topup', { direction: 'in', amountMinor: 10_000_000, channelType: 'topup', balanceAfterMinor: 35_000_000 }],
    ['wallet_qris', { direction: 'out', amountMinor: 2_500_000, channelType: 'qris', merchant: 'Warung Bu Sri' }],
    ['wallet_received', { direction: 'in', amountMinor: 5_000_000, counterpartyName: 'CITRA LESTARI' }],
  ] as const)('reads %s', (id, expected) => {
    const f = fixture(id);
    const out = parseCapture({ text: f.text, title: f.title, channel: f.channel, sourceCode: f.sourceCode, receivedAt: received }, registry);
    expect(out.status).toBe('parsed');
    if (out.status === 'parsed') expect(out.parsed).toMatchObject({ method: 'template', ...expected });
  });

  it('never applies a template of another source', () => {
    const f = fixture('bank_debit');
    const out = parseCapture({ text: f.text, channel: 'paste', sourceCode: 'demo_ewallet', receivedAt: received }, registry);
    expect(out.status === 'parsed' && out.parsed.method).toBe('heuristic');
  });
});

describe('allowlist', () => {
  it('drops notifications from packages outside the allowlist', () => {
    expect(parseCapture({ text: 'Rp 50.000 masuk', channel: 'android_notification', packageName: 'com.example.chat', receivedAt: received }, registry)).toEqual({
      status: 'dropped',
      reason: 'package_not_allowed',
    });
  });

  it('maps an allowlisted package to its source', () => {
    const out = parseCapture({ text: 'Pembayaran Rp 20.000 berhasil', channel: 'android_notification', packageName: 'com.gojek.gopay', receivedAt: received }, registry);
    expect(out.status === 'parsed' && out.source?.code).toBe('gopay');
  });
});

describe('heuristic extractor', () => {
  it('reads an unknown format with low confidence', () => {
    const f = fixture('unknown_format');
    const parsed = extractHeuristic({ text: f.text, channel: 'paste', receivedAt: received });
    expect(parsed).toMatchObject({ method: 'heuristic', direction: 'out', amountMinor: 4_500_000, balanceAfterMinor: 120_000_000 });
    expect(parsed?.counterpartyName).toBe('Bakmi Jaya');
    expect(parsed?.occurredAt).toBe('2026-09-28T12:42:00.000Z');
    expect(parsed?.confidence.overall).toBeLessThan(0.8);
  });

  it('finds the account hint, reference and fee', () => {
    const parsed = extractHeuristic({
      text: 'Transfer dari ANDI ke rek ****4821 sebesar Rp 250.000 berhasil. Biaya admin Rp 2.500. No. Ref: TRX20260928AB',
      channel: 'paste',
      receivedAt: received,
    });
    expect(parsed).toMatchObject({ direction: 'in', amountMinor: 25_000_000, accountHint: '4821', feeMinor: 250_000, reference: 'TRX20260928AB', counterpartyName: 'ANDI' });
  });

  it('reads a fee-only notification as a fee', () => {
    const parsed = extractHeuristic({ text: 'Biaya administrasi bulanan Rp 12.500 telah didebet dari rekening xxxx4821', channel: 'paste', receivedAt: received });
    expect(parsed).toMatchObject({ direction: 'out', channelType: 'fee', amountMinor: 1_250_000, feeMinor: null, accountHint: '4821' });
  });

  it('returns nothing without an amount', () => {
    expect(extractHeuristic({ text: 'Selamat datang di aplikasi', channel: 'paste', receivedAt: received })).toBeNull();
  });
});

describe('dedupe', () => {
  const user = '0190a000-0000-7000-8000-000000000001';
  const parse = (id: string) => {
    const f = fixture(id);
    const out = parseCapture({ text: f.text, channel: f.channel, sourceCode: f.sourceCode, receivedAt: received }, registry);
    if (out.status !== 'parsed') throw new Error('not parsed');
    return { ...toCandidateInput(out.parsed, { clientId: user, channel: f.channel, receivedAt: received, sourceCode: f.sourceCode }), occurredAt: out.parsed.occurredAt ?? received };
  };

  it('gives the notification and the email of one transaction the same fingerprint and matches them', () => {
    const a = parse('bank_debit');
    const b = parse('bank_debit_email');
    const fa = { ...a, currency: 'IDR', channel: a.channel };
    const fb = { ...b, currency: 'IDR', channel: b.channel };
    expect(captureFingerprint(user, fa)).toBe(captureFingerprint(user, fb));
    expect(isSameTransaction(fa, fb)).toBe(true);
  });

  const base = { direction: 'out' as const, amountMinor: 2_500_000, currency: 'IDR', occurredAt: '2026-09-28T05:30:00.000Z', channel: 'android_notification', sourceCode: 'demo_ewallet' };

  it('matches a repost on the same channel, but not an equal payment minutes later', () => {
    expect(isSameTransaction(base, { ...base, occurredAt: '2026-09-28T05:30:40.000Z' })).toBe(true);
    expect(isSameTransaction(base, { ...base, occurredAt: '2026-09-28T05:36:00.000Z' })).toBe(false);
  });

  it('matches across channels within 15 minutes only, with compatible hints and references', () => {
    expect(isSameTransaction(base, { ...base, channel: 'email', occurredAt: '2026-09-28T05:44:00.000Z' })).toBe(true);
    expect(isSameTransaction(base, { ...base, channel: 'email', occurredAt: '2026-09-28T05:46:00.000Z' })).toBe(false);
    expect(isSameTransaction({ ...base, accountHint: '1234' }, { ...base, channel: 'email', accountHint: '9999' })).toBe(false);
    expect(isSameTransaction({ ...base, reference: 'A1B2C3' }, { ...base, channel: 'email', reference: 'Z9Y8X7' })).toBe(false);
    expect(isSameTransaction(base, { ...base, channel: 'email', direction: 'in' })).toBe(false);
  });
});
