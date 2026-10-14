// DEMO payments by notification and by email: QRIS, outgoing and incoming
// transfers and e-wallet payments parse with their template (never the
// heuristic), with the fields the Review Inbox and the dedupe need. The
// notification and the email of one payment produce the same fingerprint.
import { describe, expect, it } from 'vitest';

import {
  captureFingerprint,
  DEMO_FIXTURES,
  DEMO_SOURCES,
  DEMO_TEMPLATES,
  isSameTransaction,
  parseCapture,
  renderDemoText,
  toCandidateInput,
  type DedupeFields,
  type ParsedCapture,
  type RegistrySource,
} from './index.ts';

const NOW = new Date('2026-10-13T02:41:00.000Z');
const RP = 100;
const sources: RegistrySource[] = DEMO_SOURCES.map((s): RegistrySource => ({ ...s, androidPackages: [], emailSenderDomains: [], verified: false, isDemo: true, enabled: true }));
const registry = { sources, templates: [...DEMO_TEMPLATES] };

const parse = (id: string): ParsedCapture => {
  const f = DEMO_FIXTURES.find((x): boolean => x.id === id);
  if (!f) throw new Error(`fixture ${id}`);
  const out = parseCapture({ text: renderDemoText(f.text, NOW), title: f.title, channel: f.channel, sourceCode: f.sourceCode, receivedAt: NOW.toISOString(), timeZone: 'Asia/Jakarta' }, registry);
  if (out.status !== 'parsed') throw new Error(`fixture ${id} did not parse`);
  return out.parsed;
};

const dedupeFields = (p: ParsedCapture, channel: string): DedupeFields => ({
  direction: p.direction,
  amountMinor: p.amountMinor,
  currency: p.currency,
  occurredAt: p.occurredAt ?? NOW.toISOString(),
  accountHint: p.accountHint,
  reference: p.reference,
  channel,
  sourceCode: 'demo_bank',
});

const EXPECTED: Readonly<Record<string, Partial<ParsedCapture>>> = {
  bank_qris: { parserId: 'demo_bank.qris', direction: 'out', amountMinor: 35_000 * RP, channelType: 'qris', merchant: 'KOPI SENJA DEMO', accountHint: '1234', reference: 'DMQ24681357' },
  bank_qris_email: { parserId: 'demo_bank.email_qris', direction: 'out', amountMinor: 35_000 * RP, channelType: 'qris', merchant: 'KOPI SENJA DEMO', reference: 'DMQ24681357' },
  bank_transfer_out: { parserId: 'demo_bank.transfer_out', direction: 'out', amountMinor: 500_000 * RP, feeMinor: 2_500 * RP, channelType: 'transfer', counterpartyName: 'BUDI SANTOSO' },
  bank_transfer_out_email: { parserId: 'demo_bank.email_transfer', direction: 'out', amountMinor: 500_000 * RP, feeMinor: 2_500 * RP, counterpartyName: 'BUDI SANTOSO' },
  bank_transfer_in: { parserId: 'demo_bank.transfer_in', direction: 'in', amountMinor: 2_500_000 * RP, channelType: 'transfer', counterpartyName: 'PT KLIEN DEMO' },
  bank_transfer_in_email: { parserId: 'demo_bank.email_transfer', direction: 'in', amountMinor: 2_500_000 * RP, counterpartyName: 'PT KLIEN DEMO', reference: 'DMI97531246' },
  wallet_payment: { parserId: 'demo_ewallet.payment', direction: 'out', amountMinor: 42_000 * RP, channelType: 'ewallet', merchant: 'RESTO PADANG DEMO' },
  wallet_transfer_out: { parserId: 'demo_ewallet.transfer_out', direction: 'out', amountMinor: 75_000 * RP, channelType: 'transfer', counterpartyName: 'CITRA LESTARI' },
  wallet_qris_email: { parserId: 'demo_ewallet.email_receipt', direction: 'out', amountMinor: 25_000 * RP, channelType: 'qris', merchant: 'WARUNG BU SRI', reference: 'DWQ11223344' },
};

describe('DEMO payment templates', () => {
  it.each(Object.keys(EXPECTED))('%s parses with its template', (id) => {
    const parsed = parse(id);
    expect(parsed.method).toBe('template');
    expect(parsed).toMatchObject(EXPECTED[id] ?? {});
    expect(parsed.occurredAt, 'the time in the text').toBe('2026-10-13T02:41:00.000Z');
    expect(Math.min(parsed.confidence.amount ?? 0, parsed.confidence.direction ?? 0)).toBeGreaterThanOrEqual(0.9);
  });

  it('every DEMO payment template is marked DEMO and belongs to a DEMO source', () => {
    const codes = new Set(DEMO_SOURCES.map((s): string => s.code));
    for (const template of DEMO_TEMPLATES) {
      expect(template.demo).toBe(true);
      expect(codes.has(template.sourceCode)).toBe(true);
    }
  });

  it('an email template never reads a notification and the other way round', () => {
    const textOf = (id: string): string => renderDemoText(DEMO_FIXTURES.find((x): boolean => x.id === id)?.text ?? '', NOW);
    const isEmailTemplate = (out: ReturnType<typeof parseCapture>): boolean => out.status === 'parsed' && out.parsed.parserId.startsWith('demo_bank.email');
    const asEmail = parseCapture({ text: textOf('bank_qris'), channel: 'email', sourceCode: 'demo_bank', receivedAt: NOW.toISOString() }, registry);
    const asNotification = parseCapture({ text: textOf('bank_qris_email'), channel: 'android_notification', sourceCode: 'demo_bank', receivedAt: NOW.toISOString() }, registry);
    expect(asEmail.status).toBe('parsed');
    expect(isEmailTemplate(asEmail), 'a notification text on the email channel').toBe(false);
    expect(asNotification.status).toBe('parsed');
    expect(isEmailTemplate(asNotification), 'an email text on the notification channel').toBe(false);
  });

  it('the notification and the email of one payment are the same transaction', () => {
    const userId = '0199a000-0000-7000-8000-0000000000aa';
    const pairs: [string, string][] = [
      ['bank_qris', 'bank_qris_email'],
      ['bank_transfer_out', 'bank_transfer_out_email'],
      ['bank_transfer_in', 'bank_transfer_in_email'],
    ];
    for (const [notification, email] of pairs) {
      const a = dedupeFields(parse(notification), 'android_notification');
      const b = dedupeFields(parse(email), 'email');
      expect(captureFingerprint(userId, a), `${notification} and ${email}`).toBe(captureFingerprint(userId, b));
      expect(isSameTransaction(a, b)).toBe(true);
    }
  });

  it('builds a valid batch item with the fee and reference', () => {
    const item = toCandidateInput(parse('bank_transfer_out'), { clientId: '0199a000-0000-7000-8000-0000000000bb', channel: 'android_notification', receivedAt: NOW.toISOString(), sourceCode: 'demo_bank' });
    expect(item).toMatchObject({ direction: 'out', amountMinor: 50_000_000, feeMinor: 250_000, channelType: 'transfer', reference: 'DMT13572468' });
  });
});
