// Circle helpers shared by the circles and invites modules.
import { bills, circleMembers, circles, obligations } from '@finly/db';
import type { CircleDetail, CircleRole, CircleSummary } from '@finly/validation';
import { CircleSettings } from '@finly/validation';
import { and, count, eq, inArray, or } from 'drizzle-orm';
import { db, type DbOrTx } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { signedFileUrl } from '../../core/files.ts';
import { emitToCircle, invalidate } from '../../core/realtime.ts';

export type CircleRow = typeof circles.$inferSelect;

/** Obligation statuses that still need action (the circle cannot be archived while any exist). */
export const OPEN_OBLIGATION_STATUSES = ['open', 'marked_paid', 'disputed'] as const;

export function isAdminRole(role: CircleRole | null | undefined): boolean {
  return role === 'owner' || role === 'admin';
}

export async function loadCircle(circleId: string, executor: DbOrTx = db): Promise<CircleRow> {
  const [row] = await executor.select().from(circles).where(eq(circles.id, circleId)).limit(1);
  if (!row) throw errors.notFound('circle_not_found');
  return row;
}

export async function memberCounts(circleIds: readonly string[], executor: DbOrTx = db): Promise<Map<string, number>> {
  if (circleIds.length === 0) return new Map();
  const rows = await executor
    .select({ circleId: circleMembers.circleId, n: count() })
    .from(circleMembers)
    .where(and(inArray(circleMembers.circleId, [...circleIds]), eq(circleMembers.status, 'active')))
    .groupBy(circleMembers.circleId);
  return new Map(rows.map((r) => [r.circleId, r.n]));
}

/** Open obligations of a circle: those tagged with the circle, and those of the circle's bills. */
function openObligationWhere(circleId: string, executor: DbOrTx) {
  const circleBills = executor.select({ id: bills.id }).from(bills).where(eq(bills.circleId, circleId));
  return and(inArray(obligations.status, [...OPEN_OBLIGATION_STATUSES]), or(eq(obligations.circleId, circleId), inArray(obligations.billId, circleBills)));
}

export async function openObligationCount(circleId: string, executor: DbOrTx = db): Promise<number> {
  const [row] = await executor.select({ n: count() }).from(obligations).where(openObligationWhere(circleId, executor));
  return row?.n ?? 0;
}

/** Users (debtor or creditor) with open obligations in the circle. */
export async function usersWithOpenObligations(circleId: string, executor: DbOrTx = db): Promise<Set<string>> {
  const rows = await executor
    .select({ debtor: obligations.debtorUserId, creditor: obligations.creditorUserId })
    .from(obligations)
    .where(openObligationWhere(circleId, executor));
  const out = new Set<string>();
  for (const r of rows) {
    if (r.debtor) out.add(r.debtor);
    out.add(r.creditor);
  }
  return out;
}

export function toSummary(row: CircleRow, myRole: CircleRole, memberCount: number): CircleSummary {
  return {
    id: row.id,
    name: row.name,
    emoji: row.emoji,
    photoFileId: row.photoFileId,
    photoUrl: row.photoFileId ? signedFileUrl(row.photoFileId, 3600) : null,
    type: row.type,
    myRole,
    memberCount,
    requiresApproval: row.requiresApproval,
    settings: CircleSettings.parse(row.settings ?? {}),
    isArchived: row.archivedAt !== null,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function circleDetail(circleId: string, viewerRole: CircleRole, executor: DbOrTx = db): Promise<CircleDetail> {
  const row = await loadCircle(circleId, executor);
  const counts = await memberCounts([circleId], executor);
  const [pending] = await executor
    .select({ n: count() })
    .from(circleMembers)
    .where(and(eq(circleMembers.circleId, circleId), eq(circleMembers.status, 'pending')));
  return {
    ...toSummary(row, viewerRole, counts.get(circleId) ?? 0),
    ownerId: row.ownerId,
    pendingCount: isAdminRole(viewerRole) ? (pending?.n ?? 0) : 0,
    openObligationCount: await openObligationCount(circleId, executor),
  };
}

/** Active member ids of a circle. */
export async function activeMemberIds(circleId: string, executor: DbOrTx = db): Promise<string[]> {
  const rows = await executor
    .select({ userId: circleMembers.userId })
    .from(circleMembers)
    .where(and(eq(circleMembers.circleId, circleId), eq(circleMembers.status, 'active')));
  return rows.map((r) => r.userId);
}

export async function adminIds(circleId: string, executor: DbOrTx = db): Promise<string[]> {
  const rows = await executor
    .select({ userId: circleMembers.userId })
    .from(circleMembers)
    .where(and(eq(circleMembers.circleId, circleId), eq(circleMembers.status, 'active'), inArray(circleMembers.role, ['owner', 'admin'])));
  return rows.map((r) => r.userId);
}

/** Tells members and affected users to refetch circle data (call after the transaction commits). */
export function circleChanged(circleId: string, extraUserIds: readonly string[] = []): void {
  emitToCircle(circleId, 'circle:updated', { circleId });
  invalidate({ circleId, userIds: extraUserIds }, [['circles'], ['circles', circleId]]);
}

/** A circle that is archived accepts no membership changes or invites. */
export function assertNotArchived(row: CircleRow): void {
  if (row.archivedAt) throw errors.conflict('circle_archived');
}
