import { captureCandidates, captureLinks, journalEntries } from '@finly/db';
import { and, eq, inArray, isNotNull } from 'drizzle-orm';

import type { DbOrTx } from '../../core/db.ts';
import { AUTO_CONFIRM_CHANNELS } from '../captures/lib.ts';

type TVersion = { id: string; source: string; supersedesEntryId: string | null };

type TLink = [olderId: string, headId: string];

const MAX_VERSIONS = 50;

const AUTO_CONFIRM_SOURCES: ReadonlySet<string> = new Set(AUTO_CONFIRM_CHANNELS);

/** The entries an auto-confirm rule recorded, on that version or on an earlier one an edit superseded. */
export const autoConfirmedEntries = async (executor: DbOrTx, userId: string, rows: readonly TVersion[]): Promise<ReadonlySet<string>> => {
  const captured = rows.filter((r): boolean => AUTO_CONFIRM_SOURCES.has(r.source));
  if (captured.length === 0) return new Set();
  const headOf = new Map(captured.map((r): TLink => [r.id, r.id]));
  let older = captured.flatMap((r): TLink[] => (r.supersedesEntryId ? [[r.supersedesEntryId, r.id]] : []));
  for (let round = 0; older.length > 0 && round < MAX_VERSIONS; round += 1) {
    for (const [id, head] of older) headOf.set(id, head);
    const previous = await executor
      .select({ id: journalEntries.id, supersedesEntryId: journalEntries.supersedesEntryId })
      .from(journalEntries)
      .where(and(eq(journalEntries.ownerUserId, userId), inArray(journalEntries.id, older.map(([id]): string => id))));
    older = previous.flatMap((p): TLink[] => (p.supersedesEntryId && !headOf.has(p.supersedesEntryId) ? [[p.supersedesEntryId, headOf.get(p.id) ?? p.id]] : []));
  }
  const links = await executor
    .select({ entryId: captureLinks.journalEntryId })
    .from(captureLinks)
    .innerJoin(captureCandidates, eq(captureCandidates.id, captureLinks.captureCandidateId))
    .where(and(inArray(captureLinks.journalEntryId, [...headOf.keys()]), eq(captureCandidates.userId, userId), isNotNull(captureCandidates.autoConfirmRuleId)));
  return new Set(links.map((l): string | undefined => headOf.get(l.entryId)).filter((id): id is string => id !== undefined));
};
