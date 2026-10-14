import { journalEntries, journalLines, ledgerAccounts } from '@finly/db';
import type { LedgerSubtype } from '@finly/validation';
import { and, eq, inArray, isNotNull, isNull, lte, sql } from 'drizzle-orm';

import type { DbOrTx } from '../../core/db.ts';
import { USER_SUBTYPES } from '../transactions/service.ts';

export const netWorthAt = async (executor: DbOrTx, userId: string, at: Date): Promise<number> => {
  const [row] = await executor
    .select({ total: sql<string>`coalesce(sum(${journalLines.amountMinor}), 0)` })
    .from(journalLines)
    .innerJoin(journalEntries, eq(journalEntries.id, journalLines.journalEntryId))
    .innerJoin(ledgerAccounts, eq(ledgerAccounts.id, journalLines.ledgerAccountId))
    .where(
      and(
        eq(journalLines.ownerUserId, userId),
        eq(ledgerAccounts.isSystem, false),
        isNull(ledgerAccounts.archivedAt),
        inArray(ledgerAccounts.subtype, [...USER_SUBTYPES] as LedgerSubtype[]),
        isNotNull(journalEntries.postedAt),
        lte(journalEntries.occurredAt, at),
      ),
    );
  return Number(row?.total ?? 0);
};
