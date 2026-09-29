// Statement reconciliation (F1 e-statement import): each statement row is
// matched one-to-one against what the books already know for that account,
// so an import fills gaps without duplicates:
//   - a posted, non-void entry with the same signed amount on the account
//     within 2 local days  -> "existing" (skipped);
//   - a pending capture candidate mapped to the account with the same amount
//     and direction within 2 days -> "pending_capture" (skipped; confirm it
//     in the Review Inbox, which then covers the row);
//   - otherwise -> "new" (created on commit).
// Re-importing the same statement therefore creates nothing: the first
// import's entries are "existing" the second time.
import { captureCandidates, journalEntries, journalLines } from '@finly/db';
import { localDay } from '@finly/domain';
import type { ImportRowMatch } from '@finly/validation';
import { and, eq, gte, isNotNull, isNull, lt, ne, sql } from 'drizzle-orm';
import type { DbOrTx } from '../../core/db.ts';
import { dayEnd, dayStart } from '../transactions/time.ts';
import type { StatementRow } from './statement.ts';

export const MATCH_WINDOW_DAYS = 2;

export interface ReconciledRow extends StatementRow {
  match: ImportRowMatch;
  matchedEntryId: string | null;
  matchedCandidateId: string | null;
}

function dayNumber(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1) / 86_400_000;
}

export async function reconcileRows(
  executor: DbOrTx,
  input: { userId: string; accountId: string; timeZone: string; rows: readonly StatementRow[] },
): Promise<ReconciledRow[]> {
  const valid = input.rows.filter((r) => r.date && r.amountMinor && r.direction);
  if (valid.length === 0) return input.rows.map((r) => ({ ...r, match: 'invalid', matchedEntryId: null, matchedCandidateId: null }));
  const days = valid.map((r) => r.date!).sort();
  const from = dayStart(days[0]!, input.timeZone);
  const to = dayEnd(days[days.length - 1]!, input.timeZone);
  const windowFrom = new Date(from.getTime() - MATCH_WINDOW_DAYS * 86_400_000);
  const windowTo = new Date(to.getTime() + MATCH_WINDOW_DAYS * 86_400_000);

  // Net effect of each posted, non-void, non-reversal entry on the account.
  const entries = await executor
    .select({ id: journalEntries.id, occurredAt: journalEntries.occurredAt, amount: sql<string>`sum(${journalLines.amountMinor})` })
    .from(journalLines)
    .innerJoin(journalEntries, eq(journalEntries.id, journalLines.journalEntryId))
    .where(
      and(
        eq(journalLines.ledgerAccountId, input.accountId),
        eq(journalEntries.ownerUserId, input.userId),
        isNotNull(journalEntries.postedAt),
        isNull(journalEntries.voidedAt),
        ne(journalEntries.kind, 'reversal'),
        gte(journalEntries.occurredAt, windowFrom),
        lt(journalEntries.occurredAt, windowTo),
      ),
    )
    .groupBy(journalEntries.id, journalEntries.occurredAt);
  const pool = entries.map((e) => ({ id: e.id, amount: Number(e.amount), day: dayNumber(localDay(e.occurredAt, input.timeZone)), used: false }));

  const candidates = await executor
    .select({ id: captureCandidates.id, occurredAt: captureCandidates.occurredAt, amountMinor: captureCandidates.amountMinor, direction: captureCandidates.direction })
    .from(captureCandidates)
    .where(
      and(
        eq(captureCandidates.userId, input.userId),
        eq(captureCandidates.ledgerAccountId, input.accountId),
        eq(captureCandidates.status, 'pending'),
        gte(captureCandidates.occurredAt, windowFrom),
        lt(captureCandidates.occurredAt, windowTo),
      ),
    );
  const pending = candidates.map((c) => ({ ...c, day: dayNumber(localDay(c.occurredAt, input.timeZone)), used: false }));

  return input.rows.map((row) => {
    if (!row.date || !row.amountMinor || !row.direction) return { ...row, match: 'invalid' as const, matchedEntryId: null, matchedCandidateId: null };
    const day = dayNumber(row.date);
    const signed = row.direction === 'in' ? row.amountMinor : -row.amountMinor;
    const entry = pool
      .filter((e) => !e.used && e.amount === signed && Math.abs(e.day - day) <= MATCH_WINDOW_DAYS)
      .sort((a, b) => Math.abs(a.day - day) - Math.abs(b.day - day))[0];
    if (entry) {
      entry.used = true;
      return { ...row, match: 'existing' as const, matchedEntryId: entry.id, matchedCandidateId: null };
    }
    const candidate = pending
      .filter((c) => !c.used && c.amountMinor === row.amountMinor && c.direction === row.direction && Math.abs(c.day - day) <= MATCH_WINDOW_DAYS)
      .sort((a, b) => Math.abs(a.day - day) - Math.abs(b.day - day))[0];
    if (candidate) {
      candidate.used = true;
      return { ...row, match: 'pending_capture' as const, matchedEntryId: null, matchedCandidateId: candidate.id };
    }
    return { ...row, match: 'new' as const, matchedEntryId: null, matchedCandidateId: null };
  });
}
