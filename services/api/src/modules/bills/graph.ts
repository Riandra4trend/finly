// Loading a bill with its children, mapping it to the split engine, and the
// BillDetail read model. Other streams (settlement, lifecycle, receipts) may
// import loadBillGraph / graphToDraft / splitOfGraph from here.
import {
  billCharges,
  billDiscounts,
  billItems,
  billParticipants,
  billPayers,
  bills,
  billShares,
  circles,
  itemAssignments,
  ledgerAccounts,
  obligations,
} from '@finly/db';
import { computeSplit, type ParticipantShare, type SplitResult } from '@finly/domain';
import { billDraftToSplitInput, type BillDetail, type BillDraftInput, type ObligationView, type RoundingUnit } from '@finly/validation';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { canAccessBill } from '../../core/access.ts';
import { db, type DbOrTx } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { signedFileUrl } from '../../core/files.ts';
import { publicProfiles } from '../../core/users.ts';
import { openGuestPhone } from '../guests/phone.ts';
import { findDuplicates } from './queries.ts';

export type BillRow = typeof bills.$inferSelect;
export type ParticipantRow = typeof billParticipants.$inferSelect;
export type ItemRow = typeof billItems.$inferSelect;
export type PayerRow = typeof billPayers.$inferSelect;
export type ObligationRow = typeof obligations.$inferSelect;

export interface BillGraph {
  bill: BillRow;
  items: ItemRow[];
  charges: (typeof billCharges.$inferSelect)[];
  discounts: (typeof billDiscounts.$inferSelect)[];
  participants: ParticipantRow[];
  assignments: (typeof itemAssignments.$inferSelect)[];
  payers: PayerRow[];
}

export async function loadBillGraph(executor: DbOrTx, billId: string): Promise<BillGraph | null> {
  const [bill] = await executor.select().from(bills).where(eq(bills.id, billId)).limit(1);
  if (!bill) return null;
  const [items, charges, discounts, participants, assignments, payers] = [
    await executor.select().from(billItems).where(eq(billItems.billId, billId)).orderBy(asc(billItems.position)),
    await executor.select().from(billCharges).where(eq(billCharges.billId, billId)).orderBy(asc(billCharges.position)),
    await executor.select().from(billDiscounts).where(eq(billDiscounts.billId, billId)).orderBy(asc(billDiscounts.position)),
    await executor.select().from(billParticipants).where(eq(billParticipants.billId, billId)).orderBy(asc(billParticipants.position)),
    await executor.select().from(itemAssignments).where(eq(itemAssignments.billId, billId)),
    await executor.select().from(billPayers).where(eq(billPayers.billId, billId)),
  ];
  return { bill, items, charges, discounts, participants, assignments, payers };
}

/** The draft as the split engine and BillDraftInput see it. */
export function graphToDraft(g: BillGraph): BillDraftInput {
  const byItem = new Map<string, { participantId: string; weight: number }[]>();
  for (const a of g.assignments) {
    const list = byItem.get(a.itemId) ?? [];
    list.push({ participantId: a.participantId, weight: a.weight });
    byItem.set(a.itemId, list);
  }
  const participantOrder = new Map(g.participants.map((p, i) => [p.id, i]));
  for (const list of byItem.values()) list.sort((a, b) => (participantOrder.get(a.participantId) ?? 0) - (participantOrder.get(b.participantId) ?? 0));
  const { bill } = g;
  return {
    expectedVersion: bill.version,
    title: bill.title,
    merchant: bill.merchant,
    occurredAt: bill.occurredAt.toISOString(),
    currency: 'IDR',
    circleId: bill.circleId,
    categoryCode: bill.categoryCode,
    splitMode: bill.splitMode,
    roundingUnitMinor: bill.roundingUnitMinor as RoundingUnit,
    printedTotalMinor: bill.printedTotalMinor,
    acceptDifference: bill.isDifferenceAccepted,
    splitRemainderEqually: bill.splitRemainderEqually,
    selfClaim: bill.selfClaim,
    receiptFileId: bill.receiptFileId,
    fromTransactionId: bill.sourceEntryId,
    note: bill.note,
    items: g.items.map((i) => ({
      id: i.id,
      name: i.name,
      qty: i.qty,
      unitPriceMinor: i.unitPriceMinor,
      lineTotalMinor: i.lineTotalMinor,
      discountMinor: i.discountMinor,
      taxInclusive: i.taxInclusive,
      bbox: i.bbox,
      assignments: byItem.get(i.id) ?? [],
    })),
    charges: g.charges.map((c) => ({ id: c.id, kind: c.kind, label: c.label, rateBps: c.rateBps, amountMinor: c.amountMinor, base: c.base })),
    discounts: g.discounts.map((d) => ({ id: d.id, label: d.label, amountMinor: d.amountMinor, rateBps: d.rateBps })),
    participants: g.participants
      .filter((p) => p.status === 'active')
      .map((p) => ({
        id: p.id,
        userId: p.userId,
        guestName: p.guestName,
        guestPhone: p.guestPhone,
        weight: p.weight,
        customAmountMinor: p.customAmountMinor,
        percentageBps: p.percentageBps,
      })),
    payers: g.payers.map((p) => ({ participantId: p.participantId, amountPaidMinor: p.amountPaidMinor, ledgerAccountId: p.ledgerAccountId })),
  };
}

export function splitOfGraph(g: BillGraph): SplitResult {
  return computeSplit(billDraftToSplitInput(graphToDraft(g)));
}

/** What a payer must have paid in total: the computed total, or the printed total when the difference was accepted. */
export function payableTarget(split: SplitResult, acceptDifference: boolean): number {
  return acceptDifference && split.printedTotalMinor != null ? split.printedTotalMinor : split.totalMinor;
}

/** 404 unless the viewer may see the bill. Drafts are visible to the creator, and to participants in self-claim mode. */
export async function assertCanViewBill(userId: string, bill: BillRow, executor: DbOrTx = db): Promise<void> {
  if (bill.creatorId === userId) return;
  if (bill.status === 'draft') {
    if (!bill.selfClaim) throw errors.notFound('bill_not_found');
    const [p] = await executor
      .select({ id: billParticipants.id })
      .from(billParticipants)
      .where(and(eq(billParticipants.billId, bill.id), eq(billParticipants.userId, userId)))
      .limit(1);
    if (!p) throw errors.notFound('bill_not_found');
    return;
  }
  if (!(await canAccessBill(userId, bill.id, executor))) throw errors.notFound('bill_not_found');
}

export function toObligationView(o: ObligationRow): ObligationView {
  return {
    id: o.id,
    kind: o.kind,
    debtorParticipantId: o.debtorParticipantId,
    debtorUserId: o.debtorUserId,
    creditorUserId: o.creditorUserId,
    creditorParticipantId: o.creditorParticipantId,
    amountMinor: o.amountMinor,
    currency: o.currency,
    status: o.status,
    dueOn: o.dueOn,
    updatedAt: o.updatedAt.toISOString(),
  };
}

function toSplitView(split: SplitResult): BillDetail['split'] {
  return {
    ok: split.ok,
    issues: split.issues.map((i) => ({
      code: i.code,
      blocking: i.blocking,
      ...(i.itemIds ? { itemIds: i.itemIds } : {}),
      ...(i.participantIds ? { participantIds: i.participantIds } : {}),
      ...(i.differenceMinor !== undefined ? { differenceMinor: i.differenceMinor } : {}),
    })),
    itemsSubtotalMinor: split.itemsSubtotalMinor,
    discountTotalMinor: split.discountTotalMinor,
    chargesTotalMinor: split.chargesTotalMinor,
    charges: split.charges,
    totalMinor: split.totalMinor,
    printedTotalMinor: split.printedTotalMinor,
    differenceMinor: split.differenceMinor,
    shares: split.shares,
  };
}

/** The BillDetail read model for one viewer (authorize with assertCanViewBill first). */
export async function billDetail(viewerId: string, billId: string, executor: DbOrTx = db): Promise<BillDetail> {
  const g = await loadBillGraph(executor, billId);
  if (!g) throw errors.notFound('bill_not_found');
  await assertCanViewBill(viewerId, g.bill, executor);
  const { bill } = g;

  let split = splitOfGraph(g);
  if (bill.status !== 'draft' && bill.publishedVersion > 0) {
    // Published: show the stored shares of the published version (what obligations were made from).
    const stored = await executor
      .select()
      .from(billShares)
      .where(and(eq(billShares.billId, bill.id), eq(billShares.version, bill.publishedVersion)));
    if (stored.length > 0) {
      const byId = new Map(stored.map((s) => [s.participantId, s.breakdown as ParticipantShare]));
      split = { ...split, shares: g.participants.map((p) => byId.get(p.id)).filter((s): s is ParticipantShare => Boolean(s)) };
    }
  }

  const obligationRows = await executor.select().from(obligations).where(eq(obligations.billId, bill.id)).orderBy(asc(obligations.createdAt));
  const userIds = [bill.creatorId, ...g.participants.map((p) => p.userId).filter((id): id is string => Boolean(id))];
  const profiles = await publicProfiles(userIds, executor);
  const [circle] = bill.circleId
    ? await executor.select({ id: circles.id, name: circles.name, emoji: circles.emoji }).from(circles).where(eq(circles.id, bill.circleId)).limit(1)
    : [];

  const me = g.participants.find((p) => p.userId === viewerId) ?? null;
  const myPayer = me ? g.payers.find((p) => p.participantId === me.id) : undefined;
  const accountIds = myPayer?.ledgerAccountId ? [myPayer.ledgerAccountId] : [];
  const accountNames = accountIds.length
    ? new Map(
        (await executor.select({ id: ledgerAccounts.id, name: ledgerAccounts.name, subtype: ledgerAccounts.subtype }).from(ledgerAccounts).where(inArray(ledgerAccounts.id, accountIds))).map(
          (a) => [a.id, a.name ?? a.subtype],
        ),
      )
    : new Map<string, string>();

  const creator = profiles.get(bill.creatorId) ?? { id: bill.creatorId, displayName: 'Pengguna Finly', username: null, avatarUrl: null };
  const isCreator = viewerId === bill.creatorId;
  return {
    id: bill.id,
    circleId: bill.circleId,
    circle: circle ? { id: circle.id, name: circle.name, emoji: circle.emoji } : null,
    creatorId: bill.creatorId,
    creator,
    title: bill.title,
    merchant: bill.merchant,
    occurredAt: bill.occurredAt.toISOString(),
    currency: bill.currency,
    status: bill.status,
    version: bill.version,
    publishedVersion: bill.publishedVersion,
    splitMode: bill.splitMode,
    roundingUnitMinor: bill.roundingUnitMinor as RoundingUnit,
    categoryCode: bill.categoryCode,
    printedTotalMinor: bill.printedTotalMinor,
    totalMinor: bill.status === 'draft' ? split.totalMinor : bill.totalMinor,
    acceptDifference: bill.isDifferenceAccepted,
    splitRemainderEqually: bill.splitRemainderEqually,
    selfClaim: bill.selfClaim,
    receiptFileId: bill.receiptFileId,
    receiptUrl: bill.receiptFileId ? signedFileUrl(bill.receiptFileId, 3600) : null,
    fromTransactionId: isCreator ? bill.sourceEntryId : null,
    note: bill.note,
    dueOn: bill.dueOn,
    publishedAt: bill.publishedAt?.toISOString() ?? null,
    createdAt: bill.createdAt.toISOString(),
    updatedAt: bill.updatedAt.toISOString(),
    items: g.items.map((i) => ({
      id: i.id,
      name: i.name,
      qty: i.qty,
      unitPriceMinor: i.unitPriceMinor,
      lineTotalMinor: i.lineTotalMinor,
      discountMinor: i.discountMinor,
      taxInclusive: i.taxInclusive,
      bbox: i.bbox,
      assignments: g.assignments.filter((a) => a.itemId === i.id).map((a) => ({ participantId: a.participantId, weight: a.weight })),
    })),
    charges: g.charges.map((c) => ({ id: c.id, kind: c.kind, label: c.label, rateBps: c.rateBps, amountMinor: c.amountMinor, base: c.base })),
    discounts: g.discounts.map((d) => ({ id: d.id, label: d.label, amountMinor: d.amountMinor, rateBps: d.rateBps })),
    participants: g.participants.map((p) => {
      const profile = p.userId ? profiles.get(p.userId) : undefined;
      return {
        id: p.id,
        userId: p.userId,
        displayName: profile?.displayName ?? p.guestName ?? 'Tamu',
        username: profile?.username ?? null,
        avatarUrl: profile?.avatarUrl ?? null,
        isGuest: p.userId === null,
        guestPhone: isCreator ? openGuestPhone(p.guestPhone) : null,
        weight: p.weight,
        customAmountMinor: p.customAmountMinor,
        percentageBps: p.percentageBps,
        status: p.status,
      };
    }),
    payers: g.payers.map((p) => {
      const own = me !== null && p.participantId === me.id;
      return {
        participantId: p.participantId,
        amountPaidMinor: p.amountPaidMinor,
        ledgerAccountId: own ? p.ledgerAccountId : null,
        accountName: own && p.ledgerAccountId ? (accountNames.get(p.ledgerAccountId) ?? null) : null,
        accountPending: bill.status !== 'draft' && p.ledgerAccountId === null,
      };
    }),
    split: toSplitView(split),
    obligations: obligationRows.map(toObligationView),
    me: {
      participantId: me?.id ?? null,
      isCreator,
      isPayer: Boolean(myPayer),
      isParticipant: Boolean(me),
    },
    duplicates: bill.status === 'draft' && isCreator ? await findDuplicates(executor, bill) : [],
  };
}
