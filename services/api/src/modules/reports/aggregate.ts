import { journalEntries, journalLines, ledgerAccounts } from '@finly/db';
import { REPORT_KIND, type TReportKind } from '@finly/validation';
import { and, eq, gte, inArray, isNotNull, isNull, lt, notInArray, sql, type SQL } from 'drizzle-orm';

import type { DbOrTx } from '../../core/db.ts';
import type { TPeriod } from './period.ts';

export type TFlowLine = { occurredAt: Date; kind: TReportKind; amountMinor: number };

const LIST_HIDDEN_KINDS = ['reversal', 'reclassification'] as const;

const signOf = (kind: TReportKind): number => (kind === REPORT_KIND.EXPENSE ? 1 : -1);

const inPeriod = (period: TPeriod): SQL | undefined => and(isNotNull(journalEntries.postedAt), gte(journalEntries.occurredAt, period.start), lt(journalEntries.occurredAt, period.end));

/** Positive totals per category account of one kind within the period. */
export const categoryTotals = async (executor: DbOrTx, userId: string, kind: TReportKind, period: TPeriod): Promise<Map<string, number>> => {
  const rows = await executor
    .select({ categoryId: ledgerAccounts.categoryId, total: sql<string>`sum(${journalLines.amountMinor})` })
    .from(journalLines)
    .innerJoin(journalEntries, eq(journalEntries.id, journalLines.journalEntryId))
    .innerJoin(ledgerAccounts, eq(ledgerAccounts.id, journalLines.ledgerAccountId))
    .where(and(eq(journalLines.ownerUserId, userId), eq(ledgerAccounts.type, kind), inPeriod(period)))
    .groupBy(ledgerAccounts.categoryId);
  const totals = new Map<string, number>();
  for (const row of rows) if (row.categoryId) totals.set(row.categoryId, signOf(kind) * Number(row.total));
  return totals;
};

/** Spending and income lines with their instants, for the per-day sums. */
export const flowLines = async (executor: DbOrTx, userId: string, period: TPeriod): Promise<TFlowLine[]> => {
  const rows = await executor
    .select({ occurredAt: journalEntries.occurredAt, type: ledgerAccounts.type, amount: journalLines.amountMinor })
    .from(journalLines)
    .innerJoin(journalEntries, eq(journalEntries.id, journalLines.journalEntryId))
    .innerJoin(ledgerAccounts, eq(ledgerAccounts.id, journalLines.ledgerAccountId))
    .where(and(eq(journalLines.ownerUserId, userId), inArray(ledgerAccounts.type, [REPORT_KIND.EXPENSE, REPORT_KIND.INCOME]), inPeriod(period)));
  return rows.map((row): TFlowLine => {
    const kind = row.type === REPORT_KIND.INCOME ? REPORT_KIND.INCOME : REPORT_KIND.EXPENSE;
    return { occurredAt: row.occurredAt, kind, amountMinor: signOf(kind) * row.amount };
  });
};

/** The instants of the period's transactions, one per transaction as the list shows them. */
export const transactionInstants = async (executor: DbOrTx, userId: string, period: TPeriod): Promise<Date[]> => {
  const rows = await executor
    .select({ occurredAt: journalEntries.occurredAt })
    .from(journalEntries)
    .where(
      and(
        eq(journalEntries.ownerUserId, userId),
        notInArray(journalEntries.kind, [...LIST_HIDDEN_KINDS]),
        isNull(journalEntries.adjustsEntryId),
        eq(journalEntries.status, 'posted'),
        inPeriod(period),
      ),
    );
  return rows.map((row): Date => row.occurredAt);
};
