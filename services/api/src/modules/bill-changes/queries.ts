// GET /v1/bills/:id/lifecycle: what the viewer may do with a published bill
// (edit, void, decline, manage guests), who declined, who left the circle
// with money still open ("Sudah keluar"), and the version history.
import { billEvents, billVersions, circleMembers } from '@finly/db';
import type { BillLifecycle } from '@finly/validation';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { db } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { publicProfiles } from '../../core/users.ts';
import { assertCanViewBill, loadBillGraph } from '../bills/graph.ts';
import { billObligations, OUTSTANDING } from './shared.ts';

export async function billLifecycle(viewerId: string, billId: string): Promise<BillLifecycle> {
  const g = await loadBillGraph(db, billId);
  if (!g) throw errors.notFound('bill_not_found');
  await assertCanViewBill(viewerId, g.bill);
  const { bill } = g;
  const me = g.participants.find((p) => p.userId === viewerId) ?? null;
  const isCreator = bill.creatorId === viewerId;
  const isPayer = Boolean(me && g.payers.some((p) => p.participantId === me.id));
  const published = bill.status === 'published' || bill.status === 'settled';
  const obs = await billObligations(db, billId);
  const myDebts = me ? obs.filter((o) => o.debtorParticipantId === me.id && o.status !== 'cancelled') : [];

  const userIds = g.participants.flatMap((p) => (p.userId ? [p.userId] : []));
  const versionRows = await db.select().from(billVersions).where(eq(billVersions.billId, billId)).orderBy(desc(billVersions.version));
  const profiles = await publicProfiles([...userIds, ...versionRows.flatMap((v) => (v.createdBy ? [v.createdBy] : []))]);
  const nameOf = (participantId: string) => {
    const p = g.participants.find((x) => x.id === participantId);
    if (!p) return 'Tamu';
    return p.userId ? (profiles.get(p.userId)?.displayName ?? 'Pengguna Finly') : (p.guestName ?? 'Tamu');
  };

  const declinedRows = g.participants.filter((p) => p.status === 'declined');
  const declineEvents = declinedRows.length
    ? await db
        .select()
        .from(billEvents)
        .where(and(eq(billEvents.billId, billId), eq(billEvents.type, 'declined')))
        .orderBy(desc(billEvents.createdAt))
    : [];

  // "Sudah keluar": left or removed from the circle, with outstanding obligations on this bill.
  let leftMembers: BillLifecycle['leftMembers'] = [];
  if (bill.circleId && userIds.length > 0) {
    const memberships = await db
      .select({ userId: circleMembers.userId, status: circleMembers.status })
      .from(circleMembers)
      .where(and(eq(circleMembers.circleId, bill.circleId), inArray(circleMembers.userId, userIds)));
    const left = new Set(memberships.filter((m) => m.status === 'left' || m.status === 'removed').map((m) => m.userId));
    leftMembers = g.participants
      .filter((p) => p.userId && left.has(p.userId))
      .map((p) => ({
        participantId: p.id,
        userId: p.userId as string,
        displayName: nameOf(p.id),
        outstandingMinor: obs
          .filter((o) => OUTSTANDING.has(o.status) && (o.debtorParticipantId === p.id || o.creditorParticipantId === p.id))
          .reduce((acc, o) => acc + o.amountMinor, 0),
      }))
      .filter((m) => m.outstandingMinor > 0);
  }

  return {
    billId,
    status: bill.status,
    version: bill.version,
    publishedVersion: bill.publishedVersion,
    voidedAt: bill.voidedAt?.toISOString() ?? null,
    voidReason: bill.voidReason,
    canEdit: isCreator && published,
    canVoid: isCreator && published,
    canDecline: !isCreator && published && me?.status === 'active' && !isPayer && myDebts.every((o) => OUTSTANDING.has(o.status)),
    canManageGuests: (isCreator || isPayer) && published,
    isPayer,
    myParticipantStatus: me?.status ?? null,
    declined: declinedRows.map((p) => {
      const event = declineEvents.find((e) => e.data.participantId === p.id);
      return {
        participantId: p.id,
        displayName: nameOf(p.id),
        declinedAt: p.declinedAt?.toISOString() ?? null,
        reason: typeof event?.data.reason === 'string' ? event.data.reason : null,
      };
    }),
    leftMembers,
    simplifiedObligationCount: obs.filter((o) => o.status === 'cancelled' && o.cancelReason === 'simplified').length,
    versions: versionRows.map((v) => ({
      version: v.version,
      reason: v.reason,
      createdAt: v.createdAt.toISOString(),
      createdByName: v.createdBy ? (profiles.get(v.createdBy)?.displayName ?? null) : null,
      totalMinor: typeof v.snapshot.totalMinor === 'number' ? v.snapshot.totalMinor : null,
    })),
  };
}
