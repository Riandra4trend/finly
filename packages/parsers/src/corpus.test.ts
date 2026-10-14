// The path from a real sample to a verified template: the redaction scan, the
// sample check (exercised on the DEMO formats, since no real sample exists
// yet), the check against the capture sources' verified identifiers, and the
// rules every verified template and sample must satisfy.
import { describe, expect, it } from 'vitest';

import {
  checkSample,
  CorpusSample,
  corpusRegistry,
  findUnredacted,
  SAMPLE_CONSENT,
  SAMPLE_PROBLEM,
  SOURCE_PROBLEM,
  sourceMismatches,
  type TCorpusSample,
  type TVerifiedSource,
} from './corpus.ts';
import { DEMO_FIXTURES, DEMO_SOURCES, DEMO_TEMPLATES, renderDemoText } from './demo.ts';
import { HEURISTIC_PARSER_ID } from './heuristic.ts';
import { VERIFIED_SAMPLES } from './samples.ts';
import { VERIFIED_TEMPLATES } from './verified.ts';

const NOW = new Date('2026-10-13T02:41:00.000Z');
const RP = 100;

const demoSample = (fixtureId: string, expected: TCorpusSample['expected']): TCorpusSample => {
  const fixture = DEMO_FIXTURES.find((f): boolean => f.id === fixtureId);
  if (!fixture) throw new Error(fixtureId);
  return CorpusSample.parse({
    id: `demo.${fixtureId}`,
    sourceCode: fixture.sourceCode,
    sourceKind: DEMO_SOURCES.find((s): boolean => s.code === fixture.sourceCode)?.kind ?? 'bank',
    channel: fixture.channel,
    title: fixture.title,
    text: renderDemoText(fixture.text, NOW),
    receivedAt: NOW.toISOString(),
    consent: { by: SAMPLE_CONSENT.OWNER, reference: 'DEMO' },
    expected,
  });
};

const DEMO_SAMPLES: readonly TCorpusSample[] = [
  demoSample('bank_qris', { parserId: 'demo_bank.qris', direction: 'out', amountMinor: 35_000 * RP, channelType: 'qris', merchant: 'KOPI SENJA DEMO', accountHint: '1234', occurredAt: '2026-10-13T09:41:00+07:00' }),
  demoSample('bank_qris_email', { parserId: 'demo_bank.email_qris', direction: 'out', amountMinor: 35_000 * RP, reference: 'DMQ24681357' }),
  demoSample('bank_transfer_out', { parserId: 'demo_bank.transfer_out', direction: 'out', amountMinor: 500_000 * RP, feeMinor: 2_500 * RP, counterpartyName: 'BUDI SANTOSO' }),
  demoSample('bank_transfer_in', { parserId: 'demo_bank.transfer_in', direction: 'in', amountMinor: 2_500_000 * RP, channelType: 'transfer' }),
  demoSample('wallet_payment', { parserId: 'demo_ewallet.payment', direction: 'out', amountMinor: 42_000 * RP, channelType: 'ewallet' }),
  demoSample('wallet_qris_email', { parserId: 'demo_ewallet.email_receipt', direction: 'out', amountMinor: 25_000 * RP, channelType: 'qris' }),
];

const demoRegistry = corpusRegistry(DEMO_SAMPLES, DEMO_TEMPLATES);

describe('redaction scan', (): void => {
  it('finds full account numbers, phone numbers and email addresses', (): void => {
    expect(findUnredacted('Transfer dari rek 1234567890 berhasil')).toEqual([SAMPLE_PROBLEM.UNREDACTED_NUMBER]);
    expect(findUnredacted('Kirim ke 0812-3456-789 berhasil')).toEqual([SAMPLE_PROBLEM.UNREDACTED_PHONE]);
    expect(findUnredacted('Dana dari +6281234567890')).toContain(SAMPLE_PROBLEM.UNREDACTED_PHONE);
    expect(findUnredacted('Dikirim ke budi.santoso@gmail.com')).toEqual([SAMPLE_PROBLEM.UNREDACTED_EMAIL]);
  });

  it('accepts masked numbers, amounts, dates, short references and example domains', (): void => {
    const text = 'Rek xxxx1234 ****5678: Rp1.250.000,00 (IDR 2,500,000.00) pada 13/10/2026 09:41 WIB. Ref DMQ24681357. Dari notifikasi@demo-bank.example';
    expect(findUnredacted(text)).toEqual([]);
  });

  it('finds account, card and virtual-account numbers grouped with spaces or hyphens', (): void => {
    for (const text of [
      'Transfer ke rek 0123-01-012345-50-1',
      'Rek Mandiri 123-00-1234567-8',
      'Kartu 4111 1111 1111 1111',
      'Rekening 1234 5678 90',
      'Bayar ke VA 8808 1234 5678 9012 berhasil',
    ]) {
      expect(findUnredacted(text), text).toEqual([SAMPLE_PROBLEM.UNREDACTED_NUMBER]);
    }
  });

  it('keeps amounts grouped with dots or commas, dates and times', (): void => {
    for (const text of ['Rp1.250.000,00', 'IDR 1,250,000.00', 'Rp 2.500.000 pada 13-10-2026 09:41:00 WIB', 'Tgl 2026-10-13 09.41', '13/10/26 21:05 Rp50.000']) {
      expect(findUnredacted(text), text).toEqual([]);
    }
  });

  it('reports a phone number once, not again as a long number', (): void => {
    expect(findUnredacted('Kirim ke 0812-3456-7890 berhasil')).toEqual([SAMPLE_PROBLEM.UNREDACTED_PHONE]);
  });

  it('skips long numbers the contributor replaced with made-up ones', (): void => {
    expect(findUnredacted('No. Ref 2026101300000001', ['2026101300000001'])).toEqual([]);
    expect(findUnredacted('No. Ref 2026101300000001')).toEqual([SAMPLE_PROBLEM.UNREDACTED_NUMBER]);
    expect(findUnredacted('VA 8808 1234 5678 9012', ['8808 1234 5678 9012'])).toEqual([]);
  });
});

describe('sample check', (): void => {
  it('passes a sample its template reads as expected (DEMO formats)', (): void => {
    for (const sample of DEMO_SAMPLES) expect(checkSample(sample, demoRegistry), sample.id).toEqual([]);
  });

  it('reports a field the template reads differently', (): void => {
    const sample = { ...DEMO_SAMPLES[0], expected: { ...DEMO_SAMPLES[0]?.expected, amountMinor: 36_000 * RP } } as TCorpusSample;
    expect(checkSample(sample, demoRegistry)).toEqual([{ problem: SAMPLE_PROBLEM.FIELD_MISMATCH, field: 'amountMinor' }]);
  });

  it('refuses a sample that only the low-confidence heuristic can read', (): void => {
    const sample = { ...DEMO_SAMPLES[0], text: 'Pembayaran Rp 35.000 ke toko berhasil' } as TCorpusSample;
    expect(checkSample(sample, demoRegistry)).toEqual([{ problem: SAMPLE_PROBLEM.WRONG_TEMPLATE, field: HEURISTIC_PARSER_ID }]);
  });

  it('refuses a sample that still carries a full account number', (): void => {
    const base = DEMO_SAMPLES[2] as TCorpusSample;
    const sample = { ...base, text: base.text.replace('xxxx1234', '1234567890') } as TCorpusSample;
    expect(checkSample(sample, demoRegistry).map((f): string => f.problem)).toContain(SAMPLE_PROBLEM.UNREDACTED_NUMBER);
  });
});

describe('source check', (): void => {
  const sources: readonly TVerifiedSource[] = [{ code: 'bank_a', androidPackages: ['id.bank.a'], emailSenderDomains: ['mail.bank-a.example'] }];
  const template = DEMO_TEMPLATES.find((t): boolean => t.id === 'demo_bank.qris');
  const notification = DEMO_SAMPLES[0] as TCorpusSample;
  const email = DEMO_SAMPLES[1] as TCorpusSample;

  it('accepts a template and samples that name their source and its verified package and sender domain', (): void => {
    const own = template ? [{ ...template, id: 'bank_a.qris', demo: false, sourceCode: 'bank_a', match: { ...template.match, packages: ['id.bank.a'] } }] : [];
    const samples = [
      { ...notification, sourceCode: 'bank_a', packageName: 'id.bank.a' },
      { ...email, sourceCode: 'bank_a', senderDomain: 'mail.bank-a.example' },
    ];
    expect(own).toHaveLength(1);
    expect(sourceMismatches(own, samples, sources)).toEqual([]);
  });

  it('reports a source code, package or sender domain that production would never match', (): void => {
    const wrong = template ? [{ ...template, id: 'bank.qris', demo: false, sourceCode: 'bank', match: { packages: ['id.bank.a'] } }] : [];
    const typo = template ? [{ ...template, id: 'bank_a.qris', demo: false, sourceCode: 'bank_a', match: { packages: ['id.bank.aa'] } }] : [];
    const samples = [
      { ...notification, id: 'bank_a.qris.notification.1', sourceCode: 'bank_a', packageName: null },
      { ...email, id: 'bank_a.qris.email.1', sourceCode: 'bank_a', senderDomain: 'bank-a.example' },
    ];
    expect(sourceMismatches([...wrong, ...typo], samples, sources)).toEqual([
      { id: 'bank.qris', problem: SOURCE_PROBLEM.UNKNOWN_SOURCE, value: 'bank' },
      { id: 'bank_a.qris', problem: SOURCE_PROBLEM.UNVERIFIED_PACKAGE, value: 'id.bank.aa' },
      { id: 'bank_a.qris.notification.1', problem: SOURCE_PROBLEM.UNVERIFIED_PACKAGE, value: null },
      { id: 'bank_a.qris.email.1', problem: SOURCE_PROBLEM.UNVERIFIED_SENDER, value: 'bank-a.example' },
    ]);
  });
});

describe('verified templates', (): void => {
  const demoCodes = new Set(DEMO_SOURCES.map((s): string => s.code));

  it('are real-source templates with consented samples behind each one', (): void => {
    for (const template of VERIFIED_TEMPLATES) {
      expect(template.demo, template.id).toBe(false);
      expect(demoCodes.has(template.sourceCode), template.id).toBe(false);
      expect(VERIFIED_SAMPLES.some((s): boolean => s.expected.parserId === template.id), `${template.id} has no sample`).toBe(true);
    }
  });

  it('read every sample as expected, and every sample is redacted', (): void => {
    const registry = corpusRegistry(VERIFIED_SAMPLES, VERIFIED_TEMPLATES);
    expect(new Set(VERIFIED_SAMPLES.map((s): string => s.id)).size).toBe(VERIFIED_SAMPLES.length);
    for (const sample of VERIFIED_SAMPLES) {
      expect(VERIFIED_TEMPLATES.some((t): boolean => t.id === sample.expected.parserId), `${sample.id} names an unknown template`).toBe(true);
      expect(checkSample(sample, registry), sample.id).toEqual([]);
    }
  });
});
