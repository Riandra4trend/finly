// Publishing (F3 step 8, F8 rows 1, 2 and 10): shares, obligations from the
// settlement plan, one balanced ledger entry per Finly user in the same
// transaction, notifications and the circle feed card.
//
// A payer who has not chosen a paying account gets no entry until they do
// (DATA_MODEL 5.2 row 1): PUT /v1/bills/:id/paying-account posts it later.
// "Split tagihan ini" converts the source entry (reverse and repost) so the
// payment is never counted twice (F8).
import { billEvents, billPayers, bills, billShares, billVersions, obligations } from '@finly/db';
import {
  billPublishedEntry,
  billSettlementPlan,
  CATEGORY,
  findDefaultCategory,
  SEN_PER_RUPIAH,
  type BillRef,
  type CounterpartyRef,
  type CounterpartyAmount,
  type EntryDraft,
  type ParticipantShare,
} from '@finly/domain';
import type { BillPublishInput } from '@finly/validation';
import { and, eq, ne } from 'drizzle-orm';
import { activity } from '../../core/activity.ts';
import { db, type DbOrTx } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { postEntries, postEntry, reverseEntry } from '../../core/ledger.ts';
import { notify } from '../../core/notify.ts';
import { emitToBill, emitToCircle, invalidate } from '../../core/realtime.ts';
import { publicProfiles } from '../../core/users.ts';
import { assertPayingAccount, loadSourcePayment, type SourcePayment } from './draft.ts';
import { graphToDraft, loadBillGraph, payableTarget, splitOfGraph, type BillGraph, type BillRow, type ObligationRow, type ParticipantRow, type PayerRow } from './graph.ts';

export const BILL_QUERY_KEYS = (billId: string): string[][] => [['bills'], ['bills', billId], ['bills-summary']];

function counterpartyOf(p: ParticipantRow, names: Map<string, string>): CounterpartyRef {
  if (p.userId) return { userId: p.userId, name: names.get(p.userId) ?? null };
  return { guestParticipantId: p.id, name: p.guestName ?? 'Tamu' };
}

function billRef(bill: BillRow, categoryCode: string): BillRef {
  return {
    id: bill.id,
    version: bill.publishedVersion,
    occurredAt: bill.occurredAt.toISOString(),
    title: bill.title,
    currency: bill.currency,
    merchant: bill.merchant,
    categoryCode,
  };
}

interface EntryPlanInput {
  bill: BillRow;
  participants: ParticipantRow[];
  payers: PayerRow[];
  shares: { participantId: string; totalMinor: number }[];
  obligations: Pick<ObligationRow, 'debtorParticipantId' | 'creditorParticipantId' | 'amountMinor'>[];
  payerDifference: Map<string, number>;
  names: Map<string, string>;
  /** "Split tagihan ini": the converted payment of the creator. */
  source: SourcePayment | null;
}

/**
 * The publish entry of one Finly user (null when there is nothing to post or
 * the user is a payer still choosing a paying account). Payer: expense S+D+r,
 * credit the paying account A+r, receivables and payables per obligation.
 * Participant: expense S, payable to each creditor.
 */
export function publishEntryFor(userId: string, input: EntryPlanInput): EntryDraft | null {
  const { bill } = input;
  const me = input.participants.find((p) => p.userId === userId);
  if (!me) return null;
  const payer = input.payers.find((p) => p.participantId === me.id);
  if (payer && !payer.ledgerAccountId) return null;
  const share = input.shares.find((s) => s.participantId === me.id)?.totalMinor ?? 0;
  const difference = input.payerDifference.get(me.id) ?? 0;
  // Sen of a captured payment (ADR-007): the payer alone absorbs at most 99 sen.
  let remainder = 0;
  if (payer && input.source && userId === bill.creatorId && payer.ledgerAccountId === input.source.accountId) {
    const r = input.source.amountMinor - payer.amountPaidMinor;
    if (r > 0 && r < SEN_PER_RUPIAH) remainder = r;
  }
  const byId = new Map(input.participants.map((p) => [p.id, p]));
  const receivables: CounterpartyAmount[] = [];
  const payables: CounterpartyAmount[] = [];
  for (const o of input.obligations) {
    if (o.creditorParticipantId === me.id && o.debtorParticipantId) {
      const debtor = byId.get(o.debtorParticipantId);
      if (debtor) receivables.push({ counterparty: counterpartyOf(debtor, input.names), amountMinor: o.amountMinor });
    } else if (o.debtorParticipantId === me.id && o.creditorParticipantId) {
      const creditor = byId.get(o.creditorParticipantId);
      if (creditor) payables.push({ counterparty: counterpartyOf(creditor, input.names), amountMinor: o.amountMinor });
    }
  }
  const expense = share + difference + remainder;
  if (expense === 0 && !payer && receivables.length === 0 && payables.length === 0) return null;
  // A participant's own category may not exist in another user's books: defaults only for them.
  const categoryCode = userId === bill.creatorId || findDefaultCategory(bill.categoryCode) ? bill.categoryCode : CATEGORY.lainnya;
  return billPublishedEntry({
    userId,
    bill: billRef(bill, categoryCode),
    expenseMinor: expense,
    paid: payer?.ledgerAccountId ? { accountId: payer.ledgerAccountId, amountMinor: payer.amountPaidMinor + remainder } : null,
    receivables,
    payables,
    createdByUserId: bill.creatorId,
  });
}

async function namesOf(executor: DbOrTx, participants: ParticipantRow[]): Promise<Map<string, string>> {
  const profiles = await publicProfiles(
    participants.flatMap((p) => (p.userId ? [p.userId] : [])),
    executor,
  );
  return new Map([...profiles.values()].map((p) => [p.id, p.displayName]));
}

export interface PublishResult {
  version: number;
  userIds: string[];
  circleId: string | null;
}

export async function publishBill(userId: string, billId: string, input: BillPublishInput): Promise<PublishResult> {
  const result = await db.transaction(async (tx) => {
    const g = await loadBillGraph(tx, billId);
    if (!g) throw errors.notFound('bill_not_found');
    const { bill } = g;
    if (bill.creatorId !== userId) {
      if (g.participants.some((p) => p.userId === userId) && (bill.status !== 'draft' || bill.selfClaim)) throw errors.forbidden('only_creator_can_publish');
      throw errors.notFound('bill_not_found');
    }
    if (bill.status !== 'draft') throw errors.conflict('bill_not_draft');
    if (input.expectedVersion !== bill.version) throw errors.conflict('version_conflict', undefined, { currentVersion: bill.version });

    const participants = g.participants.filter((p) => p.status === 'active');
    if (participants.length < 2) throw errors.unprocessable('bill_needs_participants');
    const split = splitOfGraph(g);
    const blocking = split.issues.filter((i) => i.blocking);
    if (blocking.length > 0) throw errors.unprocessable('split_not_ready', undefined, { issues: blocking.map((i) => i.code) });
    if (split.totalMinor <= 0) throw errors.unprocessable('bill_total_zero');
    if (split.differenceMinor !== 0 && !bill.isDifferenceAccepted) throw errors.unprocessable('total_mismatch_not_accepted');
    const target = payableTarget(split, bill.isDifferenceAccepted);

    // Default payer: the creator paid everything.
    let payers = g.payers;
    if (payers.length === 0) {
      const creator = participants.find((p) => p.userId === userId);
      if (!creator) throw errors.unprocessable('bill_needs_payer');
      const [row] = await tx.insert(billPayers).values({ billId, participantId: creator.id, amountPaidMinor: target }).returning();
      payers = row ? [row] : [];
    }
    const paid = payers.reduce((a, p) => a + p.amountPaidMinor, 0);
    if (paid !== target) throw errors.unprocessable('payers_sum_mismatch', undefined, { differenceMinor: target - paid });

    let source: SourcePayment | null = null;
    if (bill.sourceEntryId) source = await loadSourcePayment(tx, userId, bill.sourceEntryId).catch(() => null);

    const publishedVersion = bill.publishedVersion + 1;
    const published: BillRow = { ...bill, publishedVersion, status: 'published', totalMinor: split.totalMinor };
    const shares = split.shares.map((s) => ({ participantId: s.participantId, totalMinor: s.totalMinor }));
    await tx.insert(billShares).values(
      split.shares.map((s) => ({
        billId,
        version: publishedVersion,
        participantId: s.participantId,
        itemsSubtotalMinor: s.itemsSubtotalMinor,
        discountMinor: s.discountMinor,
        chargesMinor: s.chargesMinor,
        roundingMinor: s.roundingMinor,
        totalMinor: s.totalMinor,
        breakdown: s as ParticipantShare,
      })),
    );

    const plan = billSettlementPlan(
      shares,
      payers.map((p) => ({ participantId: p.participantId, amountPaidMinor: p.amountPaidMinor })),
    );
    const byId = new Map(participants.map((p) => [p.id, p]));
    const obligationRows = plan.obligations.map((o) => {
      const debtor = byId.get(o.fromId);
      const creditor = byId.get(o.toId);
      if (!debtor || !creditor?.userId) throw new Error('settlement plan references an unknown participant');
      return {
        billId,
        circleId: bill.circleId,
        kind: 'bill_share' as const,
        debtorParticipantId: debtor.id,
        debtorUserId: debtor.userId,
        creditorUserId: creditor.userId,
        creditorParticipantId: creditor.id,
        amountMinor: o.amountMinor,
        currency: bill.currency,
        status: 'open' as const,
        billVersion: publishedVersion,
        dueOn: input.dueOn ?? null,
      };
    });
    if (obligationRows.length > 0) await tx.insert(obligations).values(obligationRows);

    // Convert the payment the bill was made from, then post everyone's entries.
    if (source) {
      await reverseEntry(tx, userId, source.entryId, { description: `Dipindah ke patungan: ${bill.title}`.slice(0, 200), source: 'split_bill', voidReason: 'superseded' });
    }
    const names = await namesOf(tx, participants);
    const userIds = [...new Set(participants.flatMap((p) => (p.userId ? [p.userId] : [])))];
    const drafts = userIds
      .map((uid) =>
        publishEntryFor(uid, {
          bill: published,
          participants,
          payers,
          shares,
          obligations: obligationRows,
          payerDifference: plan.payerDifference,
          names,
          source,
        }),
      )
      .filter((d): d is EntryDraft => d !== null);
    await postEntries(tx, drafts);

    const [updated] = await tx
      .update(bills)
      .set({
        status: 'published',
        publishedVersion,
        publishedAt: new Date(),
        totalMinor: split.totalMinor,
        dueOn: input.dueOn ?? null,
        version: bill.version + 1,
      })
      .where(eq(bills.id, billId))
      .returning({ version: bills.version });
    await tx.insert(billVersions).values({
      billId,
      version: publishedVersion,
      snapshot: { draft: graphToDraft(g), shares: split.shares, obligations: plan.obligations, totalMinor: split.totalMinor },
      reason: 'published',
      createdBy: userId,
    });
    await tx.insert(billEvents).values({ billId, type: 'published', actorId: userId, data: { version: publishedVersion } });

    const creatorName = names.get(userId) ?? 'Teman';
    const others = userIds.filter((id) => id !== userId);
    if (others.length > 0) {
      await notify(
        others,
        {
          type: 'bill.published',
          title: `Tagihan baru dari ${creatorName}`,
          body: `"${bill.title}": buka untuk lihat bagianmu.`,
          data: { billId, route: `/bills/${billId}` },
        },
        { tx },
      );
    }
    const waitingPayers = payers
      .filter((p) => !p.ledgerAccountId)
      .map((p) => byId.get(p.participantId)?.userId)
      .filter((id): id is string => Boolean(id) && id !== userId);
    if (waitingPayers.length > 0) {
      await notify(
        waitingPayers,
        {
          type: 'bill.paying_account_needed',
          title: 'Pilih akun pembayaran',
          body: `Kamu tercatat ikut membayar "${bill.title}". Pilih akun yang kamu pakai.`,
          data: { billId, route: `/bills/${billId}` },
        },
        { tx },
      );
    }
    if (bill.circleId) {
      await activity(
        bill.circleId,
        {
          type: 'bill.published',
          actorId: userId,
          data: { billId, title: bill.title, totalMinor: split.totalMinor, currency: bill.currency, participantCount: participants.length, status: 'published' },
        },
        { tx },
      );
    }
    return { version: updated?.version ?? bill.version + 1, userIds, circleId: bill.circleId };
  });
  announce(billId, result.version, result.userIds, result.circleId);
  return result;
}

/** Realtime: the bill room, the circle room (feed cards) and every participant's lists. */
export function announce(billId: string, version: number, userIds: readonly string[], circleId: string | null): void {
  emitToBill(billId, 'bill:updated', { billId, version });
  if (circleId) emitToCircle(circleId, 'bill:updated', { billId, version });
  invalidate({ userIds, circleId }, BILL_QUERY_KEYS(billId));
}

/**
 * A payer sets their own paying account. After publishing, their waiting
 * entry is posted (idempotent by its key).
 */
export async function setPayingAccount(userId: string, billId: string, ledgerAccountId: string): Promise<{ version: number; posted: boolean }> {
  const result = await db.transaction(async (tx) => {
    const g: BillGraph | null = await loadBillGraph(tx, billId);
    if (!g) throw errors.notFound('bill_not_found');
    const me = g.participants.find((p) => p.userId === userId);
    if (!me) throw errors.notFound('bill_not_found');
    const payer = g.payers.find((p) => p.participantId === me.id);
    if (!payer) throw errors.unprocessable('not_a_payer');
    if (g.bill.status === 'void') throw errors.conflict('bill_void');
    await assertPayingAccount(tx, userId, ledgerAccountId);
    if (payer.ledgerAccountId && g.bill.status !== 'draft' && payer.ledgerAccountId !== ledgerAccountId) {
      // The entry is already posted against the previous account; changing it is an edit of a posted entry.
      throw errors.conflict('paying_account_already_set');
    }
    await tx.update(billPayers).set({ ledgerAccountId }).where(eq(billPayers.id, payer.id));
    const [updated] = await tx
      .update(bills)
      .set({ version: g.bill.version + 1 })
      .where(eq(bills.id, billId))
      .returning({ version: bills.version });
    let posted = false;
    if (g.bill.status !== 'draft' && g.bill.publishedVersion > 0) {
      const stored = await tx
        .select()
        .from(billShares)
        .where(and(eq(billShares.billId, billId), eq(billShares.version, g.bill.publishedVersion)));
      const obs = await tx
        .select()
        .from(obligations)
        .where(and(eq(obligations.billId, billId), eq(obligations.billVersion, g.bill.publishedVersion), ne(obligations.kind, 'simplified')));
      const payers = g.payers.map((p) => (p.id === payer.id ? { ...p, ledgerAccountId } : p));
      const shares = stored.map((s) => ({ participantId: s.participantId, totalMinor: s.totalMinor }));
      const plan = billSettlementPlan(
        shares,
        payers.map((p) => ({ participantId: p.participantId, amountPaidMinor: p.amountPaidMinor })),
      );
      const participants = g.participants.filter((p) => p.status === 'active');
      const draft = publishEntryFor(userId, {
        bill: g.bill,
        participants,
        payers,
        shares,
        obligations: obs,
        payerDifference: plan.payerDifference,
        names: await namesOf(tx, participants),
        source: null,
      });
      if (draft) posted = (await postEntry(tx, draft)).created;
    }
    return { version: updated?.version ?? g.bill.version + 1, posted, circleId: g.bill.circleId };
  });
  emitToBill(billId, 'bill:updated', { billId, version: result.version });
  invalidate({ userIds: [userId] }, BILL_QUERY_KEYS(billId));
  return { version: result.version, posted: result.posted };
}
