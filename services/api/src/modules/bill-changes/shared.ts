// Helpers shared by edits, voids and declines.
import { billParticipants, obligations } from '@finly/db';
import { CATEGORY, findDefaultCategory, type CounterpartyRef } from '@finly/domain';
import { and, eq } from 'drizzle-orm';
import type { DbOrTx } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { invalidate } from '../../core/realtime.ts';
import { publicProfiles } from '../../core/users.ts';
import type { BillRow, ObligationRow, ParticipantRow } from '../bills/graph.ts';
import { announce } from '../bills/publish.ts';

/** Display names of the bill's Finly users. */
export async function namesOf(executor: DbOrTx, participants: readonly ParticipantRow[]): Promise<Map<string, string>> {
  const profiles = await publicProfiles(
    participants.flatMap((p) => (p.userId ? [p.userId] : [])),
    executor,
  );
  return new Map([...profiles.values()].map((p) => [p.id, p.displayName]));
}

export function counterpartyResolver(participants: readonly ParticipantRow[], names: Map<string, string>) {
  const byId = new Map(participants.map((p) => [p.id, p]));
  return (participantId: string | null, userId: string | null): CounterpartyRef | null => {
    if (userId) return { userId, name: names.get(userId) ?? null };
    if (!participantId) return null;
    const p = byId.get(participantId);
    if (!p) return null;
    if (p.userId) return { userId: p.userId, name: names.get(p.userId) ?? null };
    return { guestParticipantId: p.id, name: p.guestName ?? 'Tamu' };
  };
}

/** The bill category for the creator; participants fall back to "Lainnya" for a custom category they do not have. */
export function categoryFor(userId: string, bill: Pick<BillRow, 'creatorId' | 'categoryCode'>): string {
  return userId === bill.creatorId || findDefaultCategory(bill.categoryCode) ? bill.categoryCode : CATEGORY.lainnya;
}

/** 404 for strangers, 403 for participants who are not the creator. */
export async function assertCreator(executor: DbOrTx, userId: string, bill: BillRow): Promise<void> {
  if (bill.creatorId === userId) return;
  const [p] = await executor
    .select({ id: billParticipants.id })
    .from(billParticipants)
    .where(and(eq(billParticipants.billId, bill.id), eq(billParticipants.userId, userId)))
    .limit(1);
  if (p && bill.status !== 'draft') throw errors.forbidden('only_creator_can_change');
  throw errors.notFound('bill_not_found');
}

/** Outstanding for the Saldo tab and the bill: open or disputed (not yet paid). */
export const OUTSTANDING = new Set<ObligationRow['status']>(['open', 'disputed']);

/** Obligations whose value still stands after an edit (paid, forgiven, or moved into circle balances). */
export function isLocked(o: ObligationRow): boolean {
  return o.status === 'marked_paid' || o.status === 'confirmed' || o.status === 'forgiven' || (o.status === 'cancelled' && o.cancelReason === 'simplified');
}

export async function billObligations(executor: DbOrTx, billId: string): Promise<ObligationRow[]> {
  return executor.select().from(obligations).where(eq(obligations.billId, billId));
}

export const circleBalanceKeys = (circleId: string): string[][] => [
  ['circles', circleId, 'balances'],
  ['circles', circleId, 'simplify'],
  ['circles', circleId, 'settle-all'],
  ['circles', circleId, 'stats'],
];

/** Realtime after a lifecycle change: the bill room, participants' lists, and the circle's balances. */
export function announceChange(billId: string, version: number, userIds: readonly string[], circleId: string | null): void {
  announce(billId, version, userIds, circleId);
  invalidate({ userIds }, [['bills', billId, 'lifecycle'], ['bills', billId, 'guests']]);
  if (circleId) invalidate({ circleId }, circleBalanceKeys(circleId));
}
