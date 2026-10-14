// End to end on the DEMO payment emails through the webhook and the real
// capture pipeline: a DKIM-verified QRIS email is recorded automatically by
// the user's rule, the notification of the same payment then merges into it
// without a second entry, an unverified copy is never auto-confirmed, and the
// DEMO e-wallet's emailed receipts flow the same way.
import { generateKeyPairSync } from 'node:crypto';
import { newId, rupiah } from '@finly/domain';
import { DEMO_FIXTURES, DEMO_SOURCES, DEMO_TEMPLATES, parseCapture, renderDemoText, toCandidateInput, type RegistrySource } from '@finly/parsers';
import type { AccountView, CandidateView, CaptureBatchResult, CategoryView, TransactionDetail } from '@finly/validation';
import { dkimSign } from 'mailauth';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createTestApp, type TestApp, type TestUser } from '../../test/helpers.ts';
import { ensureDemoSources } from '../captures/lib.ts';
import { setDnsResolverForTest } from './authenticate.ts';
import { demoMail } from './fixtures.ts';
import { resetServerRegistryCache } from './registry.ts';
import { setChannelSettingsForTest } from './settings.ts';

const SECRET = 'test-inbound-secret-demo-payments';
const BANK = 'demo-bank.example';
const WALLET = 'demo-ewallet.example';
const keys = Object.fromEntries(
  [BANK, WALLET].map((domain): [string, { privateKey: string; txt: string }] => {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    return [domain, { privateKey: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(), txt: `v=DKIM1; k=rsa; p=${publicKey.export({ type: 'spki', format: 'der' }).toString('base64')}` }];
  }),
);

let t: TestApp;
let andi: TestUser;
let address = '';
let bank: AccountView;
let wallet: AccountView;
const cat: Record<string, string> = {};

const call = async <T>(method: 'GET' | 'POST' | 'PUT', url: string, payload?: object): Promise<T> => {
  const res = await t.app.inject({ method, url, headers: andi.headers, ...(payload ? { payload } : {}) });
  expect(res.statusCode, res.body).toBeLessThan(300);
  return res.json() as T;
};

const fixtureText = (id: string, at: Date, reference: string): string => {
  const f = DEMO_FIXTURES.find((x): boolean => x.id === id);
  if (!f) throw new Error(id);
  return renderDemoText(f.text, at).replace(/D[MW][A-Z]\d{8}/, reference);
};

const mail = async (id: string, at: Date, reference: string, domain: string, signed: boolean): Promise<string> => {
  const raw = demoMail({ to: address, from: `notifikasi@${domain}`, body: fixtureText(id, at, reference).replace(/\n/g, '\r\n'), messageId: `${reference}.${signed}`, date: at });
  if (!signed) return raw;
  const key = { signingDomain: domain, selector: 'sel', privateKey: keys[domain]?.privateKey ?? '' };
  const result = await dkimSign(raw, { ...key, signatureData: [key] });
  return result.signatures + raw;
};

const deliver = async (raw: string): Promise<CandidateView> => {
  const res = await t.app.inject({ method: 'POST', url: '/webhooks/inbound-email', headers: { 'content-type': 'message/rfc822', 'x-finly-inbound-secret': SECRET }, payload: raw });
  expect(res.json()).toMatchObject({ outcome: 'accepted', status: 'parsed' });
  return call<CandidateView>('GET', `/v1/capture-candidates/${res.json().results[0].candidateId as string}`);
};

const balanceOf = async (account: AccountView): Promise<number> => (await call<AccountView>('GET', `/v1/accounts/${account.id}`)).balanceMinor;

beforeAll(async () => {
  t = await createTestApp();
  setChannelSettingsForTest({ webhookSecret: SECRET });
  setDnsResolverForTest(async (name, type) => {
    const domain = name.toLowerCase().replace(/^sel\._domainkey\./, '');
    const record = type === 'TXT' ? keys[domain]?.txt : undefined;
    if (!record) throw Object.assign(new Error('not found'), { code: 'ENOTFOUND' });
    return [[record]];
  });
  await ensureDemoSources(t.database.db);
  resetServerRegistryCache();
  andi = await t.createUser({ displayName: 'Andi' });
  for (const c of (await call<{ items: CategoryView[] }>('GET', '/v1/categories')).items) cat[c.code] = c.id;
  address = (await call<{ address: string }>('GET', '/v1/capture/email')).address;
  bank = await call<AccountView>('POST', '/v1/accounts', { subtype: 'bank', name: 'Bank DEMO', openingBalanceMinor: rupiah(5_000_000) });
  wallet = await call<AccountView>('POST', '/v1/accounts', { subtype: 'ewallet', name: 'Dompet DEMO', openingBalanceMinor: rupiah(500_000) });
  for (const [sourceCode, account] of [['demo_bank', bank], ['demo_ewallet', wallet]] as const) {
    await call('PUT', '/v1/account-mappings', { sourceCode, accountHint: '', ledgerAccountId: account.id });
    await call('POST', '/v1/auto-confirm-rules', { sourceCode, direction: 'out', maxAmountMinor: rupiah(100_000) });
  }
  await call('POST', '/v1/category-rules', { merchant: 'Kopi Senja Demo', categoryId: cat.kopi_jajan });
  await call('POST', '/v1/category-rules', { merchant: 'Warung Bu Sri', categoryId: cat.makan_di_luar });
}, 60_000);

afterAll(async () => {
  setDnsResolverForTest(null);
  setChannelSettingsForTest({});
  await t.close();
});

describe('DEMO payment emails', () => {
  it('records a verified QRIS email automatically, and its notification merges without a second entry', async () => {
    const at = new Date(Date.now() - 40 * 60_000);
    const before = await balanceOf(bank);
    const viaEmail = await deliver(await mail('bank_qris_email', at, 'DMQ55500001', BANK, true));
    expect(viaEmail).toMatchObject({ channel: 'email', verified: true, status: 'confirmed', autoConfirmed: true, channelType: 'qris' });
    const entry = await call<TransactionDetail>('GET', `/v1/transactions/${viaEmail.journalEntryId}`);
    expect(entry).toMatchObject({ source: 'email', amountMinor: rupiah(35_000) });
    expect(entry.provenance).toMatchObject({ channel: 'email', autoConfirmed: true });

    const sources: RegistrySource[] = DEMO_SOURCES.map((s): RegistrySource => ({ ...s, androidPackages: [], emailSenderDomains: [], verified: false, isDemo: true, enabled: true }));
    const parsed = parseCapture({ text: fixtureText('bank_qris', at, 'DMQ55500001'), channel: 'android_notification', sourceCode: 'demo_bank', receivedAt: at.toISOString() }, { sources, templates: [...DEMO_TEMPLATES] });
    if (parsed.status !== 'parsed') throw new Error('notification did not parse');
    const item = toCandidateInput(parsed.parsed, { clientId: newId(), channel: 'android_notification', receivedAt: new Date(at.getTime() + 60_000).toISOString(), sourceCode: 'demo_bank' });
    const [merged] = (await call<CaptureBatchResult>('POST', '/v1/captures:batch', { candidates: [item] })).results;
    expect(merged).toMatchObject({ status: 'merged', candidateId: viaEmail.id });
    expect(await balanceOf(bank)).toBe(before - rupiah(35_000));
  });

  it('never auto-confirms an unverified copy, even with a rule', async () => {
    const unsigned = await deliver(await mail('bank_qris_email', new Date(Date.now() - 20 * 60_000), 'DMQ55500002', BANK, false));
    expect(unsigned).toMatchObject({ verified: false, status: 'pending', autoConfirmed: false });
  });

  it('keeps an incoming transfer email for review and reads an e-wallet receipt by email', async () => {
    const incoming = await deliver(await mail('bank_transfer_in_email', new Date(Date.now() - 15 * 60_000), 'DMI55500003', BANK, true));
    expect(incoming).toMatchObject({ verified: true, status: 'pending', direction: 'in', txType: 'income', amountMinor: rupiah(2_500_000) });
    const before = await balanceOf(wallet);
    const receipt = await deliver(await mail('wallet_qris_email', new Date(Date.now() - 10 * 60_000), 'DWQ55500004', WALLET, true));
    expect(receipt).toMatchObject({ sourceCode: 'demo_ewallet', verified: true, status: 'confirmed', channelType: 'qris' });
    expect(await balanceOf(wallet)).toBe(before - rupiah(25_000));
  });
});
