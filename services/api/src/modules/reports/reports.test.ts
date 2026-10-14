// Month report: totals per kind, subcategories rolled into their parent,
// refunds and deletions netted, shares summing to 100%, the change against
// last month to the same moment (running month) or whole (past month), and
// one calendar entry per transaction the list shows.
import { newId } from '@finly/domain';
import type { AccountView, CategoryView, TMonthReport, TMonthReportCategory, TransactionDetail } from '@finly/validation';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createTestApp, type TestApp, type TestUser } from '../../test/helpers.ts';
import { monthReport } from './service.ts';

let t: TestApp;
let andi: TestUser;
const cat: Record<string, string> = {};
const acct: Record<string, string> = {};
const RP = 100;

const call = async <T>(method: 'GET' | 'POST' | 'DELETE', url: string, payload?: object, expected?: number): Promise<T> => {
  const res = await t.app.inject({ method, url, headers: andi.headers, ...(payload ? { payload } : {}) });
  if (expected !== undefined) expect(res.statusCode, res.body).toBe(expected);
  else expect(res.statusCode, res.body).toBeLessThan(300);
  return res.json() as T;
};

const wib = (local: string): string => new Date(`${local}+07:00`).toISOString();

const record = async (body: Record<string, unknown>): Promise<TransactionDetail> =>
  call<TransactionDetail>('POST', '/v1/transactions', { id: newId(), accountId: acct.bca, ...body }, 201);

const expense = (code: string, rupiah: number, local: string): Promise<TransactionDetail> =>
  record({ type: 'expense', categoryId: cat[code], amountMinor: rupiah * RP, occurredAt: wib(local) });

const income = (code: string, rupiah: number, local: string): Promise<TransactionDetail> =>
  record({ type: 'income', categoryId: cat[code], amountMinor: rupiah * RP, occurredAt: wib(local) });

const byCode = (rows: TMonthReportCategory[], code: string): TMonthReportCategory | undefined => rows.find((r): boolean => r.category.code === code);

beforeAll(async () => {
  t = await createTestApp();
  andi = await t.createUser({ displayName: 'Andi' });
  for (const c of (await call<{ items: CategoryView[] }>('GET', '/v1/categories')).items) cat[c.code] = c.id;
  const opening = { openingBalanceAt: wib('2026-07-01T08:00:00') };
  acct.bca = (await call<AccountView>('POST', '/v1/accounts', { subtype: 'bank', name: 'BCA', openingBalanceMinor: 20_000_000 * RP, ...opening }, 201)).id;
  acct.gopay = (await call<AccountView>('POST', '/v1/accounts', { subtype: 'ewallet', name: 'GoPay', ...opening }, 201)).id;

  await expense('makan_di_luar', 100_000, '2026-08-05T10:00:00');
  await expense('kopi_jajan', 50_000, '2026-08-20T10:00:00');
  await income('gaji', 5_000_000, '2026-08-10T09:00:00');

  await expense('makan_di_luar', 150_000, '2026-09-02T09:00:00');
  await expense('kopi_jajan', 30_000, '2026-09-02T12:00:00');
  const shop = await expense('belanja_online', 500_000, '2026-09-03T15:00:00');
  await call('POST', `/v1/transactions/${shop.id}/refunds`, { id: newId(), amountMinor: 100_000 * RP, occurredAt: wib('2026-09-04T10:00:00') }, 201);
  await income('gaji', 6_000_000, '2026-09-05T09:00:00');
  await income('bonus', 1_000_000, '2026-09-05T11:00:00');
  await record({ type: 'transfer', toAccountId: acct.gopay, amountMinor: 200_000 * RP, feeMinor: 2_500 * RP, occurredAt: wib('2026-09-06T08:00:00') });
  const mistake = await expense('kopi_jajan', 75_000, '2026-09-07T08:00:00');
  await call('DELETE', `/v1/transactions/${mistake.id}`);
  await expense('listrik', 300_000, '2026-09-20T19:00:00');
}, 60_000);

afterAll(async () => {
  await t.close();
});

describe('month report', () => {
  const now = new Date(wib('2026-09-15T10:00:00'));

  it('totals the month by kind and rolls subcategories into their parent', async () => {
    const report = await monthReport(andi.id, '2026-09', now);
    expect(report.expenseMinor).toBe(882_500 * RP);
    expect(report.incomeMinor).toBe(7_000_000 * RP);
    expect(report.expense.map((r): string => r.category.code)).toEqual(['belanja', 'tagihan_utilitas', 'makan_minum', 'biaya_bank_admin']);
    expect(byCode(report.expense, 'belanja')?.amountMinor, 'refund nets the purchase').toBe(400_000 * RP);
    expect(byCode(report.expense, 'makan_minum')?.amountMinor).toBe(180_000 * RP);
    expect(report.income.map((r): string => r.category.code)).toEqual(['gaji', 'bonus']);
    expect(report.expense.reduce((s, r): number => s + r.shareBp, 0)).toBe(10_000);
    expect(byCode(report.expense, 'belanja')?.shareBp).toBe(4533);
  });

  it('compares a running month with last month up to the same moment', async () => {
    const report = await monthReport(andi.id, '2026-09', now);
    expect(report.comparison).toBe('to_date');
    expect(report.previousExpenseMinor, 'only 5 Aug falls before 15 Aug 10:00').toBe(100_000 * RP);
    expect(byCode(report.expense, 'makan_minum')).toMatchObject({ previousMinor: 100_000 * RP, changePct: 80 });
    expect(byCode(report.expense, 'belanja')?.changePct).toBeNull();
    expect(byCode(report.income, 'gaji')?.changePct).toBe(20);
  });

  it('compares a past month with the whole month before it', async () => {
    const report = await monthReport(andi.id, '2026-08', now);
    expect(report.comparison).toBe('full_month');
    expect(report.expenseMinor).toBe(150_000 * RP);
    expect(byCode(report.expense, 'makan_minum')?.changePct).toBeNull();
  });

  it('gives every day of the month with its sums and one count per listed transaction', async () => {
    const report: TMonthReport = await monthReport(andi.id, '2026-09', now);
    expect(report.days).toHaveLength(30);
    const day = (d: string): TMonthReport['days'][number] | undefined => report.days.find((x): boolean => x.day === d);
    expect(day('2026-09-02')).toMatchObject({ expenseMinor: 180_000 * RP, count: 2 });
    expect(day('2026-09-04')).toMatchObject({ expenseMinor: -100_000 * RP, count: 1 });
    expect(day('2026-09-05')).toMatchObject({ incomeMinor: 7_000_000 * RP, count: 2 });
    expect(day('2026-09-06')).toMatchObject({ expenseMinor: 2_500 * RP, count: 1 });
    expect(day('2026-09-07'), 'a deleted transaction leaves nothing').toMatchObject({ expenseMinor: 0, count: 0 });
    expect(day('2026-09-20')?.count).toBe(1);
  });

  it('serves the report and refuses a malformed month', async () => {
    const report = await call<TMonthReport>('GET', '/v1/reports/month?month=2026-09');
    expect(report.month).toBe('2026-09');
    expect(report.expense[0]?.category.code).toBe('belanja');
    await call('GET', '/v1/reports/month?month=2026-13', undefined, 400);
    const other = await t.createUser({ displayName: 'Budi' });
    const res = await t.app.inject({ method: 'GET', url: '/v1/reports/month?month=2026-09', headers: other.headers });
    expect(res.json<TMonthReport>().expenseMinor, 'another user sees only their own books').toBe(0);
  });
});
