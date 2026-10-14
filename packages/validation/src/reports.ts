import { z } from 'zod';
import { AmountMinor, IsoDate } from './common.ts';
import { TxCategoryRef } from './money.ts';

export const REPORT_KIND = {
  EXPENSE: 'expense',
  INCOME: 'income',
} as const;

export const ReportKind = z.enum([REPORT_KIND.EXPENSE, REPORT_KIND.INCOME]);
export type TReportKind = z.infer<typeof ReportKind>;

export const REPORT_COMPARISON = {
  TO_DATE: 'to_date',
  FULL_MONTH: 'full_month',
} as const;

export const ReportComparison = z.enum([REPORT_COMPARISON.TO_DATE, REPORT_COMPARISON.FULL_MONTH]);
export type TReportComparison = z.infer<typeof ReportComparison>;

/** "YYYY-MM", a month in the user's timezone. */
export const MonthKey = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'invalid_month');

export const MonthReportQuery = z.object({ month: MonthKey.optional() });
export type TMonthReportQuery = z.infer<typeof MonthReportQuery>;

/** Basis points: 10000 is the whole of the month's total of that kind. */
export const BASIS_POINTS = 10_000;

export const MonthReportCategory = z.object({
  category: TxCategoryRef,
  amountMinor: AmountMinor,
  shareBp: z.number().int().min(0).max(BASIS_POINTS),
  previousMinor: AmountMinor,
  /** Whole percent against the comparison period; null when that period had nothing in this category. */
  changePct: z.number().int().nullable(),
});
export type TMonthReportCategory = z.infer<typeof MonthReportCategory>;

export const MonthReportDay = z.object({
  day: IsoDate,
  incomeMinor: AmountMinor,
  expenseMinor: AmountMinor,
  /** Transactions on that day (as the list shows them). */
  count: z.number().int().min(0),
});
export type TMonthReportDay = z.infer<typeof MonthReportDay>;

export const MonthReport = z.object({
  month: MonthKey,
  currency: z.string(),
  /** Last month to the same day while this month runs; the whole last month for a past month. */
  comparison: ReportComparison,
  incomeMinor: AmountMinor,
  expenseMinor: AmountMinor,
  previousIncomeMinor: AmountMinor,
  previousExpenseMinor: AmountMinor,
  days: z.array(MonthReportDay),
  expense: z.array(MonthReportCategory),
  income: z.array(MonthReportCategory),
});
export type TMonthReport = z.infer<typeof MonthReport>;
