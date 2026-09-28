// Critical capture tests (docs/MVP.md): the same transaction arriving by
// notification and by email yields exactly one entry; an own-account transfer
// is never spending; replays never duplicate; the allowlist and paused
// channels are enforced before anything is stored; auto-confirm never touches
// unverified captures; undo reverses the posting.
import { captureCandidates, captureEvents, captureLinks, categories, journalEntries, journalLines, ledgerAccounts } from '@finly/db';
import { newId, rupiah } from '@finly/domain';
import { DEMO_FIXTURES, DEMO_SOURCES, DEMO_TEMPLATES, parseCapture, renderDemoText, toCandidateInput, type RegistrySource } from '@finly/parsers';
import type { AccountView, CandidateConfirmResult, CandidatePage, CandidateView, CaptureBatchResult, CaptureCandidateInputRaw } from '@finly/validation';
import { and, eq, isNotNull, ne, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp, type TestUser } from '../../test/helpers.ts';
import { ensureDemoSources } from './lib.ts';

let t: TestApp;
let andi: TestUser;
let bca: AccountView;
let gopay: AccountView;

const sources: RegistrySource[] = DEMO_SOURCES.map((s) => ({ ...s, androidPackages: [], emailSenderDomains: [], verified: false, isDemo: true, enabled: true }));

async function call<T>(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, payload?: unknown, user: TestUser = andi, expected?: number): Promise<T> {
  const res = await t.app.inject({ method, url, headers: user.headers, ...(payload !== undefined ? { payload: payload as object } : {}) });
  if (expected !== undefined) expect(res.statusCode, res.body).toBe(expected);
  else expect(res.statusCode, res.body).toBeLessThan(300);
  return res.json() as T;
}

/** Parses a DEMO fixture as the phone would and returns the batch item. */
function capture(fixtureId: string, at: Date, overrides: Partial<CaptureCandidateInputRaw> = {}): CaptureCandidateInputRaw {
  const f = DEMO_FIXTURES.find((x) => x.id === fixtureId);
  if (!f) throw new Error(fixtureId);
  const text = renderDemoText(f.text, at);
  const out = parseCapture({ text, title: f.title, channel: f.channel, sourceCode: f.sourceCode, receivedAt: at.toISOString() }, { sources, templates: [...DEMO_TEMPLATES] });
  if (out.status !== 'parsed') throw new Error(`not parsed: ${fixtureId}`);
  return { ...toCandidateInput(out.parsed, { clientId: newId(), channel: f.channel, receivedAt: at.toISOString(), sourceCode: f.sourceCode }), ...overrides };
}

async function batch(...candidates: CaptureCandidateInputRaw[]): Promise<CaptureBatchResult['results']> {
  return (await call<CaptureBatchResult>('POST', '/v1/captures:batch', { candidates })).results;
}

async function entriesFor(candidateIds: string[]): Promise<string[]> {
  const rows = await t.database.db
    .select({ entryId: captureLinks.journalEntryId })
    .from(captureLinks)
    .innerJoin(journalEntries, eq(journalEntries.id, captureLinks.journalEntryId))
    .where(and(sql`${captureLinks.captureCandidateId} in ${candidateIds}`, eq(journalEntries.status, 'posted')));
  return [...new Set(rows.map((r) => r.entryId))];
}

async function balance(id: string): Promise<number> {
  return (await call<AccountView>('GET', `/v1/accounts/${id}`)).balanceMinor;
}

/** Sum of an entry's lines on category accounts other than bank fees (spending or income). */
async function nonFeeCategoryAmount(entryId: string): Promise<number> {
  const [row] = await t.database.db
    .select({ sum: sql<string>`coalesce(sum(abs(${journalLines.amountMinor})), 0)` })
    .from(journalLines)
    .innerJoin(ledgerAccounts, eq(ledgerAccounts.id, journalLines.ledgerAccountId))
    .innerJoin(categories, eq(categories.id, ledgerAccounts.categoryId))
    .where(and(eq(journalLines.journalEntryId, entryId), eq(ledgerAccounts.subtype, 'category'), ne(categories.code, 'biaya_bank_admin')));
  return Number(row?.sum ?? 0);
}

beforeAll(async () => {
  t = await createTestApp();
  await ensureDemoSources(t.database.db);
  andi = await t.createUser({ displayName: 'Andi' });
  bca = await call<AccountView>('POST', '/v1/accounts', { subtype: 'bank', name: 'BCA', openingBalanceMinor: rupiah(5_000_000) }, andi, 201);
  gopay = await call<AccountView>('POST', '/v1/accounts', { subtype: 'ewallet', name: 'GoPay', openingBalanceMinor: rupiah(500_000) }, andi, 201);
}, 60_000);

afterAll(async () => {
  await t?.close();
});

describe('dedupe across channels', () => {
  it('yields exactly one entry for a notification and an email of the same transaction', async () => {
    const at = new Date(Date.now() - 60 * 60_000);
    const [notif] = await batch(capture('bank_debit', at));
    expect(notif?.status).toBe('created');
    // The email arrives a few minutes later with the same reference.
    const [mail] = await batch(capture('bank_debit_email', at, { receivedAt: new Date(at.getTime() + 4 * 60_000).toISOString() }));
    expect(mail?.status).toBe('merged');
    expect(mail?.candidateId).toBe(notif?.candidateId);

    const page = await call<CandidatePage>('GET', '/v1/capture-candidates');
    const card = page.items.find((c) => c.id === notif?.candidateId);
    expect(page.items.filter((c) => c.amountMinor === rupiah(125_000))).toHaveLength(1);
    expect(card?.provenance.map((p) => p.channel).sort()).toEqual(['android_notification', 'email']);

    // Ask once: the account is chosen on confirm and remembered.
    const confirmed = await call<CandidateConfirmResult>('POST', `/v1/capture-candidates/${notif?.candidateId}/confirm`, { accountId: bca.id });
    expect(confirmed.candidate.status).toBe('confirmed');
    const ids = (await t.database.db.select({ id: captureCandidates.id }).from(captureCandidates).where(eq(captureCandidates.dedupeGroupId, mail?.dedupeGroupId ?? ''))).map((r) => r.id);
    expect(await entriesFor(ids)).toHaveLength(1);
    expect(await balance(bca.id)).toBe(rupiah(5_000_000 - 125_000));

    // A late third copy changes nothing.
    const [late] = await batch(capture('bank_debit_email', at, { receivedAt: new Date(at.getTime() + 9 * 60_000).toISOString() }));
    expect(late?.status).toBe('merged');
    expect(late?.candidateId).toBe(notif?.candidateId);
    expect(await balance(bca.id)).toBe(rupiah(5_000_000 - 125_000));
    const next = await call<CandidatePage>('GET', '/v1/capture-candidates');
    expect(next.items.some((c) => c.amountMinor === rupiah(125_000))).toBe(false);
  });

  it('auto-confirms by rule once, and the email copy never posts a second entry; email alone is never auto-confirmed', async () => {
    await call('POST', '/v1/auto-confirm-rules', { sourceCode: 'demo_bank', direction: 'out', maxAmountMinor: rupiah(200_000) }, andi, 201);
    const at = new Date(Date.now() - 30 * 60_000);
    const notif = capture('bank_debit', at);
    notif.reference = 'DMB00000002';
    const [r1] = await batch(notif);
    const view = await call<CandidateView>('GET', `/v1/capture-candidates/${r1?.candidateId}`);
    expect(view.status).toBe('confirmed');
    expect(view.autoConfirmed).toBe(true);
    const before = await balance(bca.id);

    const mail = capture('bank_debit_email', at, { reference: 'DMB00000002' });
    const [r2] = await batch(mail);
    expect(r2?.status).toBe('merged');
    expect(await balance(bca.id)).toBe(before);

    // A different transaction by email only: unverified, stays pending.
    const other = capture('bank_debit_email', new Date(Date.now() - 5 * 60_000), { reference: 'DMB00000003' });
    const [r3] = await batch(other);
    const pending = await call<CandidateView>('GET', `/v1/capture-candidates/${r3?.candidateId}`);
    expect(pending.status).toBe('pending');
    expect(pending.verified).toBe(false);
    await call('POST', `/v1/capture-candidates/${r3?.candidateId}/ignore`, {});
  });
});

describe('own-account transfers', () => {
  it('pairs a bank top-up debit with the e-wallet credit into one transfer, never spending', async () => {
    await call('PUT', '/v1/account-mappings', { sourceCode: 'demo_ewallet', accountHint: '', ledgerAccountId: gopay.id });
    const at = new Date(Date.now() - 20 * 60_000);
    const bcaBefore = await balance(bca.id);
    const gopayBefore = await balance(gopay.id);
    const [debit] = await batch(capture('bank_topup', at));
    const [credit] = await batch(capture('wallet_topup', new Date(at.getTime() + 60_000)));
    const view = await call<CandidateView>('GET', `/v1/capture-candidates/${credit?.candidateId}`);
    expect(view.txType).toBe('transfer');
    expect(view.suggestion?.type).toBe('own_transfer');
    expect(view.suggestion?.pairCandidateId).toBe(debit?.candidateId);

    const result = await call<CandidateConfirmResult>('POST', `/v1/capture-candidates/${debit?.candidateId}/confirm`, {});
    expect(result.candidate.txType).toBe('transfer');
    const partner = await call<CandidateView>('GET', `/v1/capture-candidates/${credit?.candidateId}`);
    expect(partner.status).toBe('confirmed');
    expect(partner.journalEntryId).toBe(result.entryId);
    expect(await entriesFor([debit?.candidateId ?? '', credit?.candidateId ?? ''])).toEqual([result.entryId]);

    // Rp 100.000 moved, Rp 1.000 fee; nothing else is spending or income.
    expect(await balance(bca.id)).toBe(bcaBefore - rupiah(101_000));
    expect(await balance(gopay.id)).toBe(gopayBefore + rupiah(100_000));
    expect(await nonFeeCategoryAmount(result.entryId ?? '')).toBe(0);
  });

  it('keeps the named e-wallet when the credit side has no account yet', async () => {
    const citra = await t.createUser({ displayName: 'Citra' });
    const bank = await call<AccountView>('POST', '/v1/accounts', { subtype: 'bank', name: 'Mandiri', openingBalanceMinor: rupiah(1_000_000) }, citra, 201);
    const wallet = await call<AccountView>('POST', '/v1/accounts', { subtype: 'ewallet', name: 'GoPay', openingBalanceMinor: 0 }, citra, 201);
    const at = new Date(Date.now() - 50 * 60_000);
    const [debit] = (await call<CaptureBatchResult>('POST', '/v1/captures:batch', { candidates: [capture('bank_topup', at)] }, citra)).results;
    const [credit] = (await call<CaptureBatchResult>('POST', '/v1/captures:batch', { candidates: [capture('wallet_topup', new Date(at.getTime() + 60_000))] }, citra)).results;
    const view = await call<CandidateView>('GET', `/v1/capture-candidates/${debit?.candidateId}`, undefined, citra);
    expect(view.suggestion?.pairCandidateId).toBe(credit?.candidateId);
    expect(view.transferAccount?.id).toBe(wallet.id);
    const result = await call<CandidateConfirmResult>('POST', `/v1/capture-candidates/${debit?.candidateId}/confirm`, { accountId: bank.id }, citra);
    expect(await nonFeeCategoryAmount(result.entryId ?? '')).toBe(0);
    expect((await call<AccountView>('GET', `/v1/accounts/${wallet.id}`, undefined, citra)).balanceMinor).toBe(rupiah(100_000));
    expect((await call<CandidateView>('GET', `/v1/capture-candidates/${credit?.candidateId}`, undefined, citra)).status).toBe('confirmed');
  });

  it('reads a lone bank top-up to a named e-wallet as a transfer to that account', async () => {
    const [debit] = await batch(capture('bank_topup', new Date(Date.now() - 3 * 3_600_000)));
    const view = await call<CandidateView>('GET', `/v1/capture-candidates/${debit?.candidateId}`);
    expect(view.txType).toBe('transfer');
    expect(view.transferAccount?.id).toBe(gopay.id);
    const result = await call<CandidateConfirmResult>('POST', `/v1/capture-candidates/${debit?.candidateId}/confirm`, {});
    expect(await nonFeeCategoryAmount(result.entryId ?? '')).toBe(0);
  });
});

describe('intake rules', () => {
  it('replays a clientId without duplicating anything', async () => {
    const item = capture('wallet_qris', new Date(Date.now() - 2 * 3_600_000));
    const [first] = await batch(item);
    const [again] = await batch(item);
    expect(first?.status).toBe('created');
    expect(again).toMatchObject({ status: 'duplicate', candidateId: first?.candidateId });
    const rows = await t.database.db.select().from(captureCandidates).where(eq(captureCandidates.clientId, item.clientId));
    expect(rows).toHaveLength(1);
  });

  it('rejects packages outside the allowlist without storing anything', async () => {
    const item = capture('wallet_qris', new Date(), { sourceCode: null, sourcePackage: 'com.example.chat' });
    const [r] = await batch(item);
    expect(r).toMatchObject({ status: 'rejected', reason: 'package_not_allowed', candidateId: null });
    const events = await t.database.db.select().from(captureEvents).where(eq(captureEvents.clientId, item.clientId));
    expect(events).toHaveLength(0);
  });

  it('rejects captures of a paused channel', async () => {
    await call('PATCH', '/v1/capture-channels/paste', { paused: true });
    const [r] = await batch(capture('unknown_format', new Date()));
    expect(r).toMatchObject({ status: 'rejected', reason: 'channel_paused' });
    await call('PATCH', '/v1/capture-channels/paste', { paused: false });
  });

  it('keeps another user out of the Review Inbox', async () => {
    const budi = await t.createUser({ displayName: 'Budi' });
    const [r] = await batch(capture('wallet_received', new Date(Date.now() - 10 * 60_000)));
    await call('GET', `/v1/capture-candidates/${r?.candidateId}`, undefined, budi, 404);
    await call('POST', `/v1/capture-candidates/${r?.candidateId}/confirm`, { accountId: gopay.id }, budi, 404);
    const page = await call<CandidatePage>('GET', '/v1/capture-candidates', undefined, budi);
    expect(page.items).toHaveLength(0);
  });
});

describe('confirm, learn and undo', () => {
  it('posts on confirm, learns the category, and undo reverses the posting', async () => {
    const [r] = await batch(capture('unknown_format', new Date(Date.now() - 40 * 60_000)));
    const makan = await t.database.db.select().from(categories).where(eq(categories.code, 'makan_di_luar'));
    const before = await balance(gopay.id);
    const result = await call<CandidateConfirmResult>('POST', `/v1/capture-candidates/${r?.candidateId}/confirm`, { accountId: gopay.id, categoryId: makan[0]?.id });
    expect(result.categoryRuleCreated).toBe(true);
    expect(await balance(gopay.id)).toBe(before - rupiah(45_000));

    const undone = await call<CandidateView>('POST', `/v1/capture-candidates/${r?.candidateId}/undo`, {});
    expect(undone.status).toBe('pending');
    expect(await balance(gopay.id)).toBe(before);
    const [entry] = await t.database.db.select().from(journalEntries).where(eq(journalEntries.id, result.entryId ?? ''));
    expect(entry?.status).toBe('void');

    // Confirming again posts a new entry (the undone one stays void).
    const again2 = await call<CandidateConfirmResult>('POST', `/v1/capture-candidates/${r?.candidateId}/confirm`, { accountId: gopay.id });
    expect(again2.entryId).not.toBe(result.entryId);
    expect(await balance(gopay.id)).toBe(before - rupiah(45_000));
    await call('POST', `/v1/capture-candidates/${r?.candidateId}/undo`, {});
    expect(await balance(gopay.id)).toBe(before);

    // The learned rule predicts the category for the next capture of that merchant.
    const [again] = await batch(capture('unknown_format', new Date(Date.now() - 5 * 60_000)));
    const view = await call<CandidateView>('GET', `/v1/capture-candidates/${again?.candidateId}`);
    expect(view.category?.code).toBe('makan_di_luar');
  });

  it('keeps every journal entry balanced', async () => {
    const unbalanced = await t.database.db
      .select({ entryId: journalLines.journalEntryId })
      .from(journalLines)
      .innerJoin(journalEntries, eq(journalEntries.id, journalLines.journalEntryId))
      .where(isNotNull(journalEntries.postedAt))
      .groupBy(journalLines.journalEntryId)
      .having(sql`sum(${journalLines.amountMinor}) <> 0`);
    expect(unbalanced).toEqual([]);
  });
});
