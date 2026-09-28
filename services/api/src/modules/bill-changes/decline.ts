// "Bukan tagihanku" (F8 rule, DATA_MODEL 5.2 row 9): a participant who owes
// on a published bill declines it. The creator is notified first, then the
// participant's own bill entries are reversed and their obligations are
// cancelled (declined). The payer's receivable stays until the creator
// publishes a new version that reallocates the share (an edit).
import { billEvents, billParticipants, bills, obligations } from '@finly/db';
import type { BillChangeResult, BillDeclineInput } from '@finly/validation';
import { eq } from 'drizzle-orm';
import { activity } from '../../core/activity.ts';
import { db, type Tx } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { reverseEntry } from '../../core/ledger.ts';
import { notify } from '../../core/notify.ts';
import { loadBillGraph } from '../bills/graph.ts';
import { announceChange, billObligations, namesOf, OUTSTANDING } from './shared.ts';
import { billVectorEntries, reversibleEntries } from './vector.ts';

interface DeclineOutcome extends BillChangeResult {
  userIds: string[];
  circleId: string | null;
}

export async function declineBill(userId: string, billId: string, input: BillDeclineInput): Promise<BillChangeResult> {
  const outcome = await db.transaction((tx) => applyDecline(tx, userId, billId, input));
  announceChange(billId, outcome.version, outcome.userIds, outcome.circleId);
  return { billId, version: outcome.version, publishedVersion: outcome.publishedVersion, status: outcome.status };
}

async function applyDecline(tx: Tx, userId: string, billId: string, input: BillDeclineInput): Promise<DeclineOutcome> {
  const g = await loadBillGraph(tx, billId);
  if (!g) throw errors.notFound('bill_not_found');
  const { bill } = g;
  const me = g.participants.find((p) => p.userId === userId);
  if (!me) throw errors.notFound('bill_not_found');
  if (bill.status === 'draft') throw errors.conflict('bill_is_draft');
  if (bill.status === 'void') throw errors.conflict('bill_void');
  if (bill.creatorId === userId) throw errors.unprocessable('creator_cannot_decline');
  if (me.status !== 'active') throw errors.conflict('already_declined');
  if (g.payers.some((p) => p.participantId === me.id)) throw errors.unprocessable('payer_cannot_decline');
  const mine = (await billObligations(tx, billId)).filter((o) => o.debtorParticipantId === me.id && o.status !== 'cancelled');
  if (mine.some((o) => !OUTSTANDING.has(o.status))) throw errors.conflict('decline_after_payment');

  const names = await namesOf(tx, g.participants);
  const myName = names.get(userId) ?? 'Teman';
  const reason = input.reason?.trim() || null;
  // The creator hears about it before anything is voided.
  await notify(
    [bill.creatorId],
    {
      type: 'bill.declined',
      title: `${myName} menolak tagihan`,
      body: `"${bill.title}": bukan tagihanku.${reason ? ` Alasan: ${reason}` : ''} Ubah tagihan untuk membagi ulang.`.slice(0, 500),
      data: { billId, route: `/bills/${billId}/edit` },
    },
    { tx },
  );

  const now = new Date();
  for (const e of reversibleEntries(await billVectorEntries(tx, userId, billId))) {
    await reverseEntry(tx, userId, e.id, { description: `Bukan tagihanku: ${bill.title}`.slice(0, 200) });
  }
  for (const o of mine) {
    await tx.update(obligations).set({ status: 'cancelled', cancelReason: 'declined', version: o.version + 1 }).where(eq(obligations.id, o.id));
  }
  await tx.update(billParticipants).set({ status: 'declined', declinedAt: now }).where(eq(billParticipants.id, me.id));
  const [updated] = await tx
    .update(bills)
    .set({ version: bill.version + 1 })
    .where(eq(bills.id, billId))
    .returning({ version: bills.version });
  await tx.insert(billEvents).values({ billId, type: 'declined', actorId: userId, data: { participantId: me.id, reason } });
  if (bill.circleId) {
    await activity(bill.circleId, { type: 'bill.declined', actorId: userId, data: { billId, title: bill.title, route: `/bills/${billId}` } }, { tx });
  }
  const userIds = [...new Set(g.participants.flatMap((p) => (p.userId ? [p.userId] : [])))];
  return { billId, version: updated?.version ?? bill.version + 1, publishedVersion: bill.publishedVersion, status: bill.status, userIds, circleId: bill.circleId };
}
