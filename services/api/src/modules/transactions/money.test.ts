// Critical money tests (F10, F11): balances are sums of posted lines, a
// transfer is never spending, a refund nets its purchase to zero in category
// totals, edits and deletes post reversals (posted lines never change), retries
// never duplicate, and category prediction follows rules, history, directory.
import { categories, journalEntries, journalLines, ledgerAccounts } from '@finly/db';
import { newId, rupiah } from '@finly/domain';
import type { AccountView, MoneySummary, TransactionDetail, TransactionPage } from '@finly/validation';
import { and, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { predictCategory } from '../../core/categorize.ts';
import moneySeed from '../../seed/money.ts';
import { createTestApp, type TestApp, type TestUser } from '../../test/helpers.ts';
import { spendByCategory } from '../accounts/service.ts';

let t: TestApp;
let andi: TestUser;
const acct: Record<string, string> = {};
const cat: Record<string, string> = {};

async function call<T>(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: unknown, user: TestUser = andi, expected?: number): Promise<T> {
  const res = await t.app.inject({ method, url, headers: user.headers, ...(payload !== undefined ? { payload: payload as object } : {}) });
  if (expected !== undefined) expect(res.statusCode, res.body).toBe(expected);
  else expect(res.statusCode, res.body).toBeLessThan(300);
  return res.json() as T;
}

async function createAccount(body: object): Promise<AccountView> {
  return call<AccountView>('POST', '/v1/accounts', body, andi, 201);
}

async function createTx(body: Record<string, unknown>): Promise<TransactionDetail> {
  return call<TransactionDetail>('POST', '/v1/transactions', { id: newId(), occurredAt: new Date().toISOString(), ...body }, andi, 201);
}

/** Every user-facing account's reported balance equals the sum of its posted lines; every entry balances. */
async function assertLedgerInvariants(): Promise<void> {
  const { items } = await call<{ items: AccountView[] }>('GET', '/v1/accounts?includeArchived=true');
  for (const a of items) {
    const [row] = await t.database.db
      .select({ sum: sql<string>`coalesce(sum(${journalLines.amountMinor}), 0)` })
      .from(journalLines)
      .innerJoin(journalEntries, eq(journalEntries.id, journalLines.journalEntryId))
      .where(and(eq(journalLines.ledgerAccountId, a.id), isNotNull(journalEntries.postedAt)));
    expect(a.ledgerBalanceMinor).toBe(Number(row?.sum ?? 0));
    expect(a.balanceMinor).toBe(a.type === 'liability' ? -a.ledgerBalanceMinor : a.ledgerBalanceMinor);
  }
  const unbalanced = await t.database.db
    .select({ entryId: journalLines.journalEntryId, sum: sql<string>`sum(${journalLines.amountMinor})` })
    .from(journalLines)
    .groupBy(journalLines.journalEntryId)
    .having(sql`sum(${journalLines.amountMinor}) <> 0`);
  expect(unbalanced).toEqual([]);
}

async function balanceOf(id: string): Promise<number> {
  return (await call<AccountView>('GET', `/v1/accounts/${id}`)).balanceMinor;
}

async function summary(): Promise<MoneySummary> {
  return call<MoneySummary>('GET', '/v1/money/summary');
}

async function categorySpend(categoryId: string): Promise<number> {
  const rows = await spendByCategory(t.database.db, andi.id, new Date(0), new Date(Date.now() + 86_400_000));
  return rows.find((r) => r.categoryId === categoryId)?.spendMinor ?? 0;
}

beforeAll(async () => {
  t = await createTestApp();
  await moneySeed.run();
  andi = await t.createUser({ displayName: 'Andi' });
  const rows = await t.database.db.select({ id: categories.id, code: categories.code }).from(categories).where(isNull(categories.ownerUserId));
  for (const r of rows) cat[r.code] = r.id;
});
afterAll(async () => {
  await t.close();
});

describe('accounts', () => {
  it('opening balances post against the opening-balance account, never income', async () => {
    const bca = await createAccount({ subtype: 'bank', name: 'BCA', openingBalanceMinor: rupiah(5_000_000) });
    const gopay = await createAccount({ subtype: 'ewallet', name: 'GoPay', openingBalanceMinor: rupiah(500_000) });
    const card = await createAccount({ subtype: 'credit_card', name: 'Kartu', openingBalanceMinor: rupiah(1_000_000), creditLimitMinor: rupiah(10_000_000), statementDay: 20, dueDay: 5 });
    acct.bca = bca.id;
    acct.gopay = gopay.id;
    acct.card = card.id;
    expect(bca.balanceMinor).toBe(rupiah(5_000_000));
    expect(card.type).toBe('liability');
    expect(card.balanceMinor).toBe(rupiah(1_000_000));
    expect(card.ledgerBalanceMinor).toBe(-rupiah(1_000_000));
    expect(card.availableCreditMinor).toBe(rupiah(9_000_000));
    const s = await summary();
    expect(s.month.incomeMinor).toBe(0);
    expect(s.month.spendMinor).toBe(0);
    expect(s.netWorthMinor).toBe(rupiah(4_500_000));
    const opening = await t.database.db.select().from(ledgerAccounts).where(and(eq(ledgerAccounts.ownerUserId, andi.id), eq(ledgerAccounts.subtype, 'opening_balance')));
    expect(opening).toHaveLength(1);
    await assertLedgerInvariants();
  });

  it('"Update saldo" posts an adjustment to the stated balance', async () => {
    const res = await call<{ account: AccountView; entryId: string | null; deltaMinor: number }>(
      'POST',
      `/v1/accounts/${acct.gopay}/balance-adjustments`,
      { actualBalanceMinor: rupiah(480_000) },
      andi,
      201,
    );
    expect(res.deltaMinor).toBe(-rupiah(20_000));
    expect(res.account.balanceMinor).toBe(rupiah(480_000));
    expect(res.entryId).toBeTruthy();
    const same = await call<{ entryId: string | null }>('POST', `/v1/accounts/${acct.gopay}/balance-adjustments`, { actualBalanceMinor: rupiah(480_000) }, andi, 201);
    expect(same.entryId).toBeNull();
    // An adjustment is neither spending nor income.
    const s = await summary();
    expect(s.month.spendMinor).toBe(0);
    expect(s.month.incomeMinor).toBe(0);
    await assertLedgerInvariants();
  });
});

describe('transactions', () => {
  it('an expense lowers the balance and counts as spending; a retry with the same id is not duplicated', async () => {
    const id = newId();
    const body = { id, type: 'expense', amountMinor: rupiah(50_000), accountId: acct.bca, categoryId: cat.makan_di_luar, occurredAt: new Date().toISOString(), merchant: 'Warung DEMO', tags: ['#Kantor'] };
    const first = await call<TransactionDetail>('POST', '/v1/transactions', body, andi, 201);
    const again = await call<TransactionDetail>('POST', '/v1/transactions', body, andi, 201);
    expect(again.id).toBe(first.id);
    expect(first.type).toBe('expense');
    expect(first.amountMinor).toBe(rupiah(50_000));
    expect(first.tags).toEqual(['kantor']);
    expect(first.category?.code).toBe('makan_di_luar');
    expect(await balanceOf(acct.bca!)).toBe(rupiah(4_950_000));
    expect((await summary()).month.spendMinor).toBe(rupiah(50_000));
    await assertLedgerInvariants();
  });

  it('a transfer between own accounts is never spending (only its fee is)', async () => {
    const before = (await summary()).month.spendMinor;
    const tx = await createTx({ type: 'transfer', amountMinor: rupiah(200_000), accountId: acct.bca, toAccountId: acct.gopay, feeMinor: rupiah(2_500) });
    expect(tx.type).toBe('transfer');
    expect(tx.amountMinor).toBe(rupiah(200_000));
    expect(tx.feeMinor).toBe(rupiah(2_500));
    expect(tx.category?.code).toBe('transfer_antar_akun');
    expect((await summary()).month.spendMinor - before).toBe(rupiah(2_500));
    expect(await balanceOf(acct.gopay!)).toBe(rupiah(680_000));
    // Card repayment from a bank account is a transfer: the debt falls, spending does not change.
    const repay = await createTx({ type: 'transfer', amountMinor: rupiah(400_000), accountId: acct.bca, toAccountId: acct.card });
    expect(repay.type).toBe('transfer');
    expect(await balanceOf(acct.card!)).toBe(rupiah(600_000));
    expect((await summary()).month.spendMinor - before).toBe(rupiah(2_500));
    await assertLedgerInvariants();
  });

  it('a credit-card purchase increases the liability and counts as spending', async () => {
    const before = (await summary()).month.spendMinor;
    await createTx({ type: 'expense', amountMinor: rupiah(300_000), accountId: acct.card, categoryId: cat.elektronik });
    expect(await balanceOf(acct.card!)).toBe(rupiah(900_000));
    expect((await summary()).month.spendMinor - before).toBe(rupiah(300_000));
    await assertLedgerInvariants();
  });

  it('income counts as income, not spending', async () => {
    const s0 = await summary();
    await createTx({ type: 'income', amountMinor: rupiah(8_000_000), accountId: acct.bca, categoryId: cat.gaji });
    const s1 = await summary();
    expect(s1.month.incomeMinor - s0.month.incomeMinor).toBe(rupiah(8_000_000));
    expect(s1.month.spendMinor).toBe(s0.month.spendMinor);
  });

  it('a refund and its purchase net to zero in category totals and never count as income', async () => {
    const purchase = await createTx({ type: 'expense', amountMinor: rupiah(350_000), accountId: acct.bca, merchant: 'Tokopedia' });
    expect(purchase.category?.code).toBe('belanja_online'); // directory prediction
    const incomeBefore = (await summary()).month.incomeMinor;
    const r1 = await call<TransactionDetail>('POST', `/v1/transactions/${purchase.id}/refunds`, { id: newId(), amountMinor: rupiah(100_000) }, andi, 201);
    expect(r1.type).toBe('refund');
    expect(r1.badges).toContain('refund');
    expect(await categorySpend(cat.belanja_online!)).toBe(rupiah(250_000));
    await call('POST', `/v1/transactions/${purchase.id}/refunds`, { id: newId(), amountMinor: rupiah(300_000) }, andi, 422);
    await call('POST', `/v1/transactions/${purchase.id}/refunds`, { id: newId(), amountMinor: rupiah(250_000) }, andi, 201);
    expect(await categorySpend(cat.belanja_online!)).toBe(0);
    expect((await summary()).month.incomeMinor).toBe(incomeBefore);
    const detail = await call<TransactionDetail>('GET', `/v1/transactions/${purchase.id}`);
    expect(detail.refundableMinor).toBe(0);
    expect(detail.badges).toContain('refunded');
    // A purchase with refunds cannot be deleted; recategorizing moves its refunds too.
    await call('DELETE', `/v1/transactions/${purchase.id}`, undefined, andi, 409);
    await call<TransactionDetail>('PATCH', `/v1/transactions/${purchase.id}`, { categoryId: cat.elektronik });
    expect(await categorySpend(cat.belanja_online!)).toBe(0);
    await assertLedgerInvariants();
  });

  it('editing the amount reverses the old version and posts a new one; posted lines never change', async () => {
    const original = await createTx({ type: 'expense', amountMinor: rupiah(40_000), accountId: acct.gopay, categoryId: cat.ojol, merchant: 'Gojek', note: 'pagi' });
    const linesBefore = await t.database.db.select().from(journalLines).where(eq(journalLines.journalEntryId, original.id));
    const balanceBefore = await balanceOf(acct.gopay!);
    const edited = await call<TransactionDetail>('PATCH', `/v1/transactions/${original.id}`, { amountMinor: rupiah(45_000) });
    expect(edited.id).not.toBe(original.id);
    expect(edited.amountMinor).toBe(rupiah(45_000));
    expect(edited.note).toBe('pagi');
    expect(edited.badges).toContain('edited');
    expect(edited.history.map((h) => h.action)).toEqual(['created', 'edited']);
    expect(await balanceOf(acct.gopay!)).toBe(balanceBefore - rupiah(5_000));

    const [old] = await t.database.db.select().from(journalEntries).where(eq(journalEntries.id, original.id));
    expect(old?.status).toBe('void');
    expect(old?.voidReason).toBe('superseded');
    const [reversal] = await t.database.db.select().from(journalEntries).where(eq(journalEntries.reversesEntryId, original.id));
    expect(reversal?.kind).toBe('reversal');
    const reversalLines = await t.database.db.select().from(journalLines).where(eq(journalLines.journalEntryId, reversal!.id));
    expect(reversalLines.map((l) => l.amountMinor).sort()).toEqual(linesBefore.map((l) => -l.amountMinor).sort());
    const linesAfter = await t.database.db.select().from(journalLines).where(eq(journalLines.journalEntryId, original.id));
    expect(linesAfter).toEqual(linesBefore);

    const oldDetail = await call<TransactionDetail>('GET', `/v1/transactions/${original.id}`);
    expect(oldDetail.supersededById).toBe(edited.id);
    // The database refuses to change posted lines.
    await expect(t.database.db.update(journalLines).set({ amountMinor: 1 }).where(eq(journalLines.journalEntryId, edited.id))).rejects.toThrow();
    await assertLedgerInvariants();
  });

  it('recategorizing posts a reclassification and moves the spending between categories', async () => {
    const tx = await createTx({ type: 'expense', amountMinor: rupiah(60_000), accountId: acct.bca, categoryId: cat.lainnya, merchant: 'Kedai Kopi DEMO' });
    const kopiBefore = await categorySpend(cat.kopi_jajan!);
    const lainnyaBefore = await categorySpend(cat.lainnya!);
    const updated = await call<TransactionDetail>('PATCH', `/v1/transactions/${tx.id}`, { categoryId: cat.kopi_jajan });
    expect(updated.id).toBe(tx.id);
    expect(updated.category?.code).toBe('kopi_jajan');
    expect(updated.history.map((h) => h.action)).toEqual(['created', 'recategorized']);
    expect((await categorySpend(cat.kopi_jajan!)) - kopiBefore).toBe(rupiah(60_000));
    expect(lainnyaBefore - (await categorySpend(cat.lainnya!))).toBe(rupiah(60_000));
    await assertLedgerInvariants();
  });

  it('delete posts a reversal and restores the balance; the list hides it', async () => {
    const before = await balanceOf(acct.bca!);
    const tx = await createTx({ type: 'expense', amountMinor: rupiah(75_000), accountId: acct.bca, categoryId: cat.makan_di_luar, description: 'Hapus saya DEMO' });
    expect(await balanceOf(acct.bca!)).toBe(before - rupiah(75_000));
    const res = await call<{ ok: true; reversedEntryIds: string[] }>('DELETE', `/v1/transactions/${tx.id}`);
    expect(res.reversedEntryIds).toHaveLength(1);
    expect(await balanceOf(acct.bca!)).toBe(before);
    const page = await call<TransactionPage>('GET', '/v1/transactions?q=Hapus%20saya');
    expect(page.items).toHaveLength(0);
    await call('DELETE', `/v1/transactions/${tx.id}`, undefined, andi, 409);
    await assertLedgerInvariants();
  });

  it('lists by day with totals and filters by type, account, tag, amount and text', async () => {
    const page = await call<TransactionPage>('GET', '/v1/transactions?limit=100');
    expect(page.items.length).toBeGreaterThan(5);
    const today = page.dayTotals[0];
    expect(today).toBeTruthy();
    const todaysSpend = page.items.filter((i) => i.day === today!.day).reduce((s, i) => s + (i.type === 'expense' ? i.amountMinor : 0), 0);
    expect(today!.spendMinor).toBeGreaterThan(0);
    expect(todaysSpend).toBeGreaterThan(0);
    const transfers = await call<TransactionPage>('GET', '/v1/transactions?type=transfer');
    expect(transfers.items.every((i) => i.type === 'transfer')).toBe(true);
    expect(transfers.items).toHaveLength(2);
    const card = await call<TransactionPage>(`GET`, `/v1/transactions?accountId=${acct.card}`);
    expect(card.items.every((i) => i.account?.id === acct.card || i.toAccount?.id === acct.card)).toBe(true);
    const tagged = await call<TransactionPage>('GET', '/v1/transactions?tag=kantor');
    expect(tagged.items).toHaveLength(1);
    const big = await call<TransactionPage>('GET', `/v1/transactions?minAmountMinor=${rupiah(1_000_000)}`);
    expect(big.items.every((i) => i.amountMinor >= rupiah(1_000_000))).toBe(true);
    const paged = await call<TransactionPage>('GET', '/v1/transactions?limit=2');
    expect(paged.items).toHaveLength(2);
    expect(paged.nextCursor).toBeTruthy();
    const next = await call<TransactionPage>('GET', `/v1/transactions?limit=2&cursor=${paged.nextCursor}`);
    expect(next.items[0]?.id).not.toBe(paged.items[1]?.id);
  });

  it('another user cannot read or change my transactions or accounts', async () => {
    const budi = await t.createUser({ displayName: 'Budi' });
    const mine = await createTx({ type: 'expense', amountMinor: rupiah(10_000), accountId: acct.bca, categoryId: cat.lainnya });
    await call('GET', `/v1/transactions/${mine.id}`, undefined, budi, 404);
    await call('DELETE', `/v1/transactions/${mine.id}`, undefined, budi, 404);
    await call('GET', `/v1/accounts/${acct.bca}`, undefined, budi, 404);
    await call('POST', '/v1/transactions', { id: newId(), type: 'expense', amountMinor: rupiah(1_000), accountId: acct.bca, occurredAt: new Date().toISOString() }, budi, 422);
  });
});

describe('categories and prediction', () => {
  it('predicts from the user rule, then history, then the directory, then Lainnya', async () => {
    const out = (merchant: string, extra: object = {}) => predictCategory({ userId: andi.id, merchant, direction: 'out', ...extra });
    expect((await out('INDOMARET PT - JKT')).source).toBe('directory');
    expect((await out('INDOMARET PT - JKT')).categoryCode).toBe('belanja_dapur');
    expect((await out('Budi Santoso')).source).toBe('default');
    // A person transfer never uses the global directory.
    expect((await out('Grab', { isPersonTransfer: true })).source).toBe('default');
    // History: Gojek was edited above to ojol.
    const history = await out('GOJEK');
    expect(history.source).toBe('history');
    expect(history.categoryCode).toBe('ojol');
    // A rule wins over everything and can re-apply to similar past transactions.
    const created = await call<{ rule: { pattern: string }; appliedCount: number }>(
      'POST',
      '/v1/category-rules',
      { merchant: 'Gojek', categoryId: cat.transportasi_umum, applyToSimilar: true },
      andi,
      201,
    );
    expect(created.rule.pattern).toBe('gojek');
    expect(created.appliedCount).toBe(1);
    const rule = await out('Gojek Indonesia');
    expect(rule.source).toBe('rule');
    expect(rule.categoryCode).toBe('transportasi_umum');
    await assertLedgerInvariants();
  });

  it('system categories are never pickable; defaults can be renamed and archived per user', async () => {
    await call('POST', '/v1/transactions', { id: newId(), type: 'expense', amountMinor: rupiah(1_000), accountId: acct.bca, categoryId: cat.utang_piutang, occurredAt: new Date().toISOString() }, andi, 422);
    await call('POST', `/v1/categories/${cat.transfer_antar_akun}/archive`, undefined, andi, 409);
    await call('POST', `/v1/categories/${cat.lainnya}/archive`, undefined, andi, 409);
    await call('PATCH', `/v1/categories/${cat.hewan_peliharaan}`, { nameId: 'Kucing', color: '#123456' });
    await call('POST', `/v1/categories/${cat.pajak}/archive`);
    const mine = await call<{ items: { id: string; nameId: string; isArchived: boolean }[] }>('GET', '/v1/categories');
    expect(mine.items.find((c) => c.id === cat.hewan_peliharaan)?.nameId).toBe('Kucing');
    expect(mine.items.find((c) => c.id === cat.pajak)).toBeUndefined();
    const budi = await t.createUser({ displayName: 'Budi 2' });
    const theirs = await call<{ items: { id: string; nameId: string }[] }>('GET', '/v1/categories', undefined, budi);
    expect(theirs.items.find((c) => c.id === cat.hewan_peliharaan)?.nameId).toBe('Hewan Peliharaan');
    expect(theirs.items.find((c) => c.id === cat.pajak)).toBeTruthy();
    const created = await call<{ id: string; kind: string; parentId: string | null }>('POST', '/v1/categories', { kind: 'expense', nameId: 'Kopi susu', parentId: cat.makan_minum, icon: 'coffee', color: '#aa5500' }, andi, 201);
    expect(created.parentId).toBe(cat.makan_minum);
  });
});
