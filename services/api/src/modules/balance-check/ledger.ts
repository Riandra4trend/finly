// Ledger balance of one account at an instant, as the user reads it (money for
// assets, debt as a positive number for liabilities).
import { journalEntries, journalLines, ledgerAccounts } from '@finly/db';
import { LIABILITY_SUBTYPES, type AccountSubtype } from '@finly/validation';
import { and, eq, isNotNull, lte, sql } from 'drizzle-orm';
import type { DbOrTx } from '../../core/db.ts';

export type LedgerAccountRow = typeof ledgerAccounts.$inferSelect;

export const isLiabilityAccount = (account: Pick<LedgerAccountRow, 'subtype'>): boolean => LIABILITY_SUBTYPES.has(account.subtype as AccountSubtype);

/** Signed ledger sum of posted lines of entries that occurred at or before `at`. */
export async function ledgerBalanceAt(executor: DbOrTx, accountId: string, at: Date): Promise<number> {
  const [row] = await executor
    .select({ sum: sql<string | null>`coalesce(sum(${journalLines.amountMinor}), 0)` })
    .from(journalLines)
    .innerJoin(journalEntries, eq(journalEntries.id, journalLines.journalEntryId))
    .where(and(eq(journalLines.ledgerAccountId, accountId), isNotNull(journalEntries.postedAt), lte(journalEntries.occurredAt, at)));
  return Number(row?.sum ?? 0);
}

/** The user-facing balance (liabilities as positive debt) from a signed ledger sum. */
export function userFacing(account: Pick<LedgerAccountRow, 'subtype'>, ledgerSum: number): number {
  return isLiabilityAccount(account) ? -ledgerSum : ledgerSum;
}

/** A user's own open, user-facing account, or null. */
export async function ownUserAccount(executor: DbOrTx, userId: string, accountId: string): Promise<LedgerAccountRow | null> {
  const [row] = await executor
    .select()
    .from(ledgerAccounts)
    .where(and(eq(ledgerAccounts.id, accountId), eq(ledgerAccounts.ownerUserId, userId), eq(ledgerAccounts.isSystem, false)))
    .limit(1);
  return row ?? null;
}
