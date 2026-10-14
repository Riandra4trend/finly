// End to end on the DEMO payment notifications, as the phone sends them after
// parsing: QRIS is auto-confirmed once a rule and a confident category exist;
// a transfer to a person waits above the rule's limit and is recorded
// automatically within it once its category was learned; incoming money waits
// without a rule for it; e-wallet payments land on the mapped e-wallet; and
// every entry says whether a rule recorded it (the "Otomatis" marker reads it).
import { newId, rupiah } from '@finly/domain';
import { DEMO_FIXTURES, DEMO_SOURCES, DEMO_TEMPLATES, parseCapture, renderDemoText, toCandidateInput, type RegistrySource } from '@finly/parsers';
import type { AccountView, CandidateView, CaptureBatchResult, CaptureCandidateInputRaw, CategoryView, TransactionDetail, TransactionPage } from '@finly/validation';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createTestApp, type TestApp, type TestUser } from '../../test/helpers.ts';
import { ensureDemoSources } from './lib.ts';

let t: TestApp;
let andi: TestUser;
let bank: AccountView;
let wallet: AccountView;
const cat: Record<string, string> = {};
const sources: RegistrySource[] = DEMO_SOURCES.map((s): RegistrySource => ({ ...s, androidPackages: [], emailSenderDomains: [], verified: false, isDemo: true, enabled: true }));

const call = async <T>(method: 'GET' | 'POST' | 'PUT' | 'PATCH', url: string, payload?: object, expected?: number): Promise<T> => {
  const res = await t.app.inject({ method, url, headers: andi.headers, ...(payload ? { payload } : {}) });
  if (expected !== undefined) expect(res.statusCode, res.body).toBe(expected);
  else expect(res.statusCode, res.body).toBeLessThan(300);
  return res.json() as T;
};

const capture = (fixtureId: string, at: Date, reference?: string): CaptureCandidateInputRaw => {
  const f = DEMO_FIXTURES.find((x): boolean => x.id === fixtureId);
  if (!f) throw new Error(fixtureId);
  const out = parseCapture({ text: renderDemoText(f.text, at), title: f.title, channel: f.channel, sourceCode: f.sourceCode, receivedAt: at.toISOString() }, { sources, templates: [...DEMO_TEMPLATES] });
  if (out.status !== 'parsed' || out.parsed.method !== 'template') throw new Error(`not parsed by a template: ${fixtureId}`);
  const item = toCandidateInput(out.parsed, { clientId: newId(), channel: f.channel, receivedAt: at.toISOString(), sourceCode: f.sourceCode });
  return reference ? { ...item, reference } : item;
};

const send = async (item: CaptureCandidateInputRaw): Promise<CandidateView> => {
  const [result] = (await call<CaptureBatchResult>('POST', '/v1/captures:batch', { candidates: [item] })).results;
  expect(result?.status).toBe('created');
  return call<CandidateView>('GET', `/v1/capture-candidates/${result?.candidateId}`);
};

const minutesAgo = (n: number): Date => new Date(Date.now() - n * 60_000);

const confirmedEntry = async (candidate: CandidateView, body: object = {}): Promise<TransactionDetail> => {
  const result = await call<{ entryId: string | null }>('POST', `/v1/capture-candidates/${candidate.id}/confirm`, body);
  return call<TransactionDetail>('GET', `/v1/transactions/${result.entryId}`);
};

beforeAll(async () => {
  t = await createTestApp();
  await ensureDemoSources(t.database.db);
  andi = await t.createUser({ displayName: 'Andi' });
  for (const c of (await call<{ items: CategoryView[] }>('GET', '/v1/categories')).items) cat[c.code] = c.id;
  bank = await call<AccountView>('POST', '/v1/accounts', { subtype: 'bank', name: 'Bank DEMO', openingBalanceMinor: rupiah(10_000_000) }, 201);
  wallet = await call<AccountView>('POST', '/v1/accounts', { subtype: 'ewallet', name: 'Dompet DEMO', openingBalanceMinor: rupiah(1_000_000) }, 201);
  await call('PUT', '/v1/account-mappings', { sourceCode: 'demo_bank', accountHint: '', ledgerAccountId: bank.id });
  await call('PUT', '/v1/account-mappings', { sourceCode: 'demo_ewallet', accountHint: '', ledgerAccountId: wallet.id });
}, 60_000);

afterAll(async () => {
  await t.close();
});

describe('DEMO QRIS notifications', () => {
  it('a QRIS payment waits for review until a rule exists, then is recorded automatically', async () => {
    const first = await send(capture('bank_qris', minutesAgo(90), 'DMQ00000001'));
    expect(first).toMatchObject({ status: 'pending', txType: 'expense', channelType: 'qris', verified: true, amountMinor: rupiah(35_000) });
    expect(first.account?.id).toBe(bank.id);
    const entry = await confirmedEntry(first, { categoryId: cat.kopi_jajan });
    expect(entry).toMatchObject({ source: 'android_notification', type: 'expense', amountMinor: rupiah(35_000), autoConfirmed: false });
    expect(entry.provenance).toMatchObject({ channel: 'android_notification', autoConfirmed: false });

    await call('POST', '/v1/category-rules', { merchant: first.merchant ?? 'Kopi Senja Demo', categoryId: cat.kopi_jajan }, 201);
    await call('POST', '/v1/auto-confirm-rules', { sourceCode: 'demo_bank', direction: 'out', maxAmountMinor: rupiah(100_000) }, 201);
    const second = await send(capture('bank_qris', minutesAgo(30), 'DMQ00000002'));
    expect(second.status).toBe('confirmed');
    expect(second.autoConfirmed).toBe(true);
    const auto = await call<TransactionDetail>('GET', `/v1/transactions/${second.journalEntryId}`);
    expect(auto.autoConfirmed).toBe(true);
    expect(auto.provenance).toMatchObject({ channel: 'android_notification', autoConfirmed: true });
    expect(auto.category?.code).toBe('kopi_jajan');
    const listed = await call<TransactionPage>('GET', '/v1/transactions?source=android_notification');
    expect(listed.items.find((tx): boolean => tx.id === auto.id)?.autoConfirmed, 'the list says a rule recorded it').toBe(true);
    expect(listed.items.find((tx): boolean => tx.id === entry.id)?.autoConfirmed, 'and that the first one was reviewed').toBe(false);

    const edited = await call<TransactionDetail>('PATCH', `/v1/transactions/${auto.id}`, { amountMinor: rupiah(36_000) });
    expect(edited.id, 'a money edit posts a new version').not.toBe(auto.id);
    expect(edited.autoConfirmed, 'the new version still says a rule recorded it').toBe(true);
  });
});

describe('DEMO transfers and e-wallet payments', () => {
  it('a transfer to a person above the limit of the rule waits for review, and its fee posts as a bank fee', async () => {
    const before = (await call<AccountView>('GET', `/v1/accounts/${bank.id}`)).balanceMinor;
    const transfer = await send(capture('bank_transfer_out', minutesAgo(20)));
    expect(transfer).toMatchObject({ status: 'pending', txType: 'expense', channelType: 'transfer', counterpartyName: 'BUDI SANTOSO', feeMinor: rupiah(2_500) });
    const entry = await confirmedEntry(transfer, { categoryId: cat.keluarga });
    expect(entry.lines.some((line): boolean => line.kind === 'category' && line.amountMinor === rupiah(2_500)), 'the fee is its own bank-fee line').toBe(true);
    expect(entry.category?.code).toBe('keluarga');
    expect((await call<AccountView>('GET', `/v1/accounts/${bank.id}`)).balanceMinor).toBe(before - rupiah(502_500));
  });

  it('a transfer to the same person within the limit is recorded automatically, as its category was learned', async () => {
    const small = await send({ ...capture('bank_transfer_out', minutesAgo(18), 'DMT00000018'), amountMinor: rupiah(60_000) });
    expect(small).toMatchObject({ status: 'confirmed', autoConfirmed: true, counterpartyName: 'BUDI SANTOSO' });
    const entry = await call<TransactionDetail>('GET', `/v1/transactions/${small.journalEntryId}`);
    expect(entry).toMatchObject({ type: 'expense', amountMinor: rupiah(60_000 + 2_500), autoConfirmed: true });
    expect(entry.category?.code).toBe('keluarga');
  });

  it('incoming money waits for review, as the rule covers money out only, and becomes income', async () => {
    const incoming = await send(capture('bank_transfer_in', minutesAgo(15)));
    expect(incoming).toMatchObject({ status: 'pending', direction: 'in', txType: 'income', counterpartyName: 'PT KLIEN DEMO' });
    const entry = await confirmedEntry(incoming, { categoryId: cat.usaha_freelance });
    expect(entry).toMatchObject({ type: 'income', direction: 'in', amountMinor: rupiah(2_500_000), source: 'android_notification' });
  });

  it('e-wallet payments and transfers land on the mapped e-wallet', async () => {
    const before = (await call<AccountView>('GET', `/v1/accounts/${wallet.id}`)).balanceMinor;
    const payment = await send(capture('wallet_payment', minutesAgo(12)));
    expect(payment).toMatchObject({ channelType: 'ewallet', txType: 'expense' });
    expect(payment.account?.id).toBe(wallet.id);
    await confirmedEntry(payment, { categoryId: cat.makan_di_luar });
    const sent = await send(capture('wallet_transfer_out', minutesAgo(10)));
    expect(sent).toMatchObject({ status: 'pending', channelType: 'transfer', counterpartyName: 'CITRA LESTARI' });
    await confirmedEntry(sent, { categoryId: cat.sosial_traktiran });
    expect((await call<AccountView>('GET', `/v1/accounts/${wallet.id}`)).balanceMinor).toBe(before - rupiah(42_000 + 75_000));
  });
});
