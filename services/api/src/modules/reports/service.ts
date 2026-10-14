import { allocateLargestRemainder } from '@finly/domain';
import {
  BASIS_POINTS,
  REPORT_KIND,
  type CategoryView,
  type TMonthReport,
  type TMonthReportCategory,
  type TMonthReportDay,
  type TReportKind,
} from '@finly/validation';

import { db } from '../../core/db.ts';
import { loadBooks } from '../transactions/service.ts';
import { localDay } from '../transactions/time.ts';
import { categoryTotals, flowLines, transactionInstants } from './aggregate.ts';
import { currentMonthKey, reportPeriods, type TReportPeriods } from './period.ts';

const CURRENCY = 'IDR';
const PERCENT = 100;

const topLevel = (categories: Map<string, CategoryView>, id: string): CategoryView | undefined => {
  const category = categories.get(id);
  if (!category?.parentId) return category;
  return categories.get(category.parentId) ?? category;
};

const rollUp = (categories: Map<string, CategoryView>, totals: Map<string, number>): Map<string, number> => {
  const rolled = new Map<string, number>();
  for (const [id, amount] of totals) {
    const top = topLevel(categories, id);
    if (top) rolled.set(top.id, (rolled.get(top.id) ?? 0) + amount);
  }
  return rolled;
};

const changePct = (current: number, previous: number): number | null => (previous > 0 ? Math.round(((current - previous) / previous) * PERCENT) : null);

const ranked = (categories: Map<string, CategoryView>, current: Map<string, number>, previous: Map<string, number>): TMonthReportCategory[] => {
  const rows = [...current.entries()].filter(([, amount]): boolean => amount > 0).sort((a, b): number => b[1] - a[1]);
  const shares = rows.length ? allocateLargestRemainder(BASIS_POINTS, rows.map(([, amount]): number => amount)) : [];
  return rows.flatMap(([id, amount], i): TMonthReportCategory[] => {
    const c = categories.get(id);
    if (!c) return [];
    const before = previous.get(id) ?? 0;
    return [
      {
        category: { id: c.id, code: c.code, kind: c.kind, nameId: c.nameId, nameEn: c.nameEn, icon: c.icon, color: c.color },
        amountMinor: amount,
        shareBp: shares[i] ?? 0,
        previousMinor: before,
        changePct: changePct(amount, before),
      },
    ];
  });
};

const sum = (totals: Map<string, number>): number => [...totals.values()].reduce((total, amount): number => total + amount, 0);

const daySums = async (userId: string, tz: string, periods: TReportPeriods): Promise<TMonthReportDay[]> => {
  const days = new Map(periods.days.map((day): [string, TMonthReportDay] => [day, { day, incomeMinor: 0, expenseMinor: 0, count: 0 }]));
  for (const line of await flowLines(db, userId, periods.current)) {
    const entry = days.get(localDay(line.occurredAt, tz));
    if (!entry) continue;
    if (line.kind === REPORT_KIND.INCOME) entry.incomeMinor += line.amountMinor;
    else entry.expenseMinor += line.amountMinor;
  }
  for (const at of await transactionInstants(db, userId, periods.current)) {
    const entry = days.get(localDay(at, tz));
    if (entry) entry.count += 1;
  }
  return [...days.values()];
};

type TKindTotals = { now: Map<string, number>; before: Map<string, number> };

const kindTotals = async (userId: string, kind: TReportKind, periods: TReportPeriods): Promise<TKindTotals> => ({
  now: await categoryTotals(db, userId, kind, periods.current),
  before: await categoryTotals(db, userId, kind, periods.previous),
});

export const monthReport = async (userId: string, month: string | undefined, now: Date = new Date()): Promise<TMonthReport> => {
  const books = await loadBooks(db, userId);
  const periods = reportPeriods(month ?? currentMonthKey(now, books.timezone), books.timezone, now);
  const expense = await kindTotals(userId, REPORT_KIND.EXPENSE, periods);
  const income = await kindTotals(userId, REPORT_KIND.INCOME, periods);
  return {
    month: periods.key,
    currency: CURRENCY,
    comparison: periods.comparison,
    incomeMinor: sum(income.now),
    expenseMinor: sum(expense.now),
    previousIncomeMinor: sum(income.before),
    previousExpenseMinor: sum(expense.before),
    days: await daySums(userId, books.timezone, periods),
    expense: ranked(books.categories, rollUp(books.categories, expense.now), rollUp(books.categories, expense.before)),
    income: ranked(books.categories, rollUp(books.categories, income.now), rollUp(books.categories, income.before)),
  };
};
