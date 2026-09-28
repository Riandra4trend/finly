// Settlement actions (F4 payer and participant actions) with their F8 ledger
// postings. Every action runs in one transaction; notifications, the circle
// feed and realtime hints are sent after commit.
//
// Participant marks paid     row 3  participantPaysEntry (debtor)
// Payer confirms             row 4  paymentReceivedEntry (creditor); row 4a pending entry for the debtor when not marked
// Payer rejects a mark              debtor's row-3 entry reversed
// Traktir                    row 5  traktirPayerEntry (creditor) + row 6 traktirParticipantEntry (debtor, "Ditraktir <name>")
import {
  billDisputes,
  billEvents,
  billItems,
  captureCandidates,
  captureLinks,
  files,
  journalEntries,
  journalLines,
  ledgerAccounts,
  obligationNudges,
  obligations,
  settlements,
  users,
} from '@finly/db';
import {
  isQuietHours,
  participantConfirmedEntry,
  participantPaysEntry,
  paymentReceivedEntry,
  traktirParticipantEntry,
  traktirPayerEntry,
  type AccountRef,
} from '@finly/domain';
import type {
  AcknowledgePaymentInput,
  ConfirmReceivedInput,
  DisputeInput,
  MarkPaidInput,
  ObligationStatus,
  ReceiveCashInput,
  RejectMarkInput,
  SettlementMethod,
} from '@finly/validation';
import { REALTIME_EVENTS } from '@finly/validation';
import { and, desc, eq, like, ne } from 'drizzle-orm';
import { activity } from '../../core/activity.ts';
import { db, type Tx } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { postEntry, reverseEntry } from '../../core/ledger.ts';
import { notify } from '../../core/notify.ts';
import { visiblePaymentMethods } from '../../core/payment-visibility.ts';
import { emitToBill, emitToUser, invalidate } from '../../core/realtime.ts';
import {
  NUDGE_INTERVAL_MS,
  circleIdOf,
  debtorRef,
  displayName,
  entryByKey,
  loadBill,
  loadForParty,
  openDisputes,
  resolveMoneyAccount,
  settleBillIfDone,
  type BillRow,
  type ObligationRow,
} from './lib.ts';

interface Effects {
  notifications: { userIds: string[]; type: string; title: string; body: string }[];
  activities: { type: string; actorId: string; data: Record<string, unknown> }[];
  billSettled: boolean;
}

function emptyEffects(): Effects {
  return { notifications: [], activities: [], billSettled: false };
}

async function lockedParty(tx: Tx, viewerId: string, obligationId: string, expected: 'debtor' | 'creditor') {
  const { ob, role } = await loadForParty(viewerId, obligationId, tx);
  if (role !== expected) throw errors.forbidden(expected === 'creditor' ? 'creditor_only' : 'debtor_only');
  const bill = await loadBill(ob.billId, tx);
  return { ob, bill };
}

function requireStatus(ob: ObligationRow, allowed: readonly ObligationStatus[]): void {
  if (!allowed.includes(ob.status)) throw errors.conflict('obligation_status_conflict');
}

async function setStatus(tx: Tx, ob: ObligationRow, status: ObligationStatus): Promise<void> {
  await tx.update(obligations).set({ status, version: ob.version + 1 }).where(eq(obligations.id, ob.id));
}

async function billEvent(tx: Tx, ob: ObligationRow, type: string, actorId: string, data: Record<string, unknown> = {}): Promise<void> {
  if (ob.billId) await tx.insert(billEvents).values({ billId: ob.billId, type, actorId, data: { obligationId: ob.id, ...data } });
}

function billTitle(bill: BillRow | null): string {
  return bill ? `"${bill.title}"` : 'utang di circle';
}

/** After commit: notifications, circle feed, realtime hints (never account numbers or captured text). */
async function publish(ob: ObligationRow, bill: BillRow | null, status: ObligationStatus, effects: Effects): Promise<void> {
  const route = `/settle/${ob.id}`;
  for (const n of effects.notifications) {
    await notify(n.userIds, { type: n.type, title: n.title, body: n.body, data: { obligationId: ob.id, billId: ob.billId, route } });
  }
  const circleId = await circleIdOf(ob, bill);
  if (circleId) {
    for (const a of effects.activities) {
      await activity(circleId, { type: a.type, actorId: a.actorId, data: { obligationId: ob.id, billId: ob.billId, billTitle: bill?.title ?? null, ...a.data } });
    }
    if (effects.billSettled && bill) await activity(circleId, { type: 'bill.settled', actorId: null, data: { billId: bill.id, title: bill.title } });
  }
  const parties = [ob.creditorUserId, ...(ob.debtorUserId ? [ob.debtorUserId] : [])];
  const payload = { obligationId: ob.id, billId: ob.billId, status };
  for (const userId of parties) emitToUser(userId, REALTIME_EVENTS.obligationUpdated, payload);
  if (ob.billId) emitToBill(ob.billId, REALTIME_EVENTS.obligationUpdated, payload);
  const keys: string[][] = [['obligations', ob.id], ['obligations'], ['bills'], ['bills-summary'], ['settlement-matches']];
  if (ob.billId) keys.push(['bills', ob.billId]);
  invalidate({ userIds: parties, circleId, billId: ob.billId }, keys);
}

// ---------------------------------------------------------------------------
// Participant (debtor) actions
// ---------------------------------------------------------------------------

/** "Tandai sudah bayar": row 3 in the debtor's books; waits for the payer's confirmation. */
export async function markPaid(userId: string, obligationId: string, input: MarkPaidInput): Promise<void> {
  const effects = emptyEffects();
  const { ob, bill } = await db.transaction(async (tx) => {
    const { ob, bill } = await lockedParty(tx, userId, obligationId, 'debtor');
    requireStatus(ob, ['open', 'disputed']);
    const occurredAt = input.occurredAt ? new Date(input.occurredAt) : new Date();
    if (occurredAt.getTime() > Date.now() + 5 * 60_000) throw errors.unprocessable('occurred_at_in_future');

    let destination = null;
    if (input.paymentMethodId) {
      const visible = await visiblePaymentMethods(userId, ob.creditorUserId, {}, tx);
      const m = visible.find((x) => x.id === input.paymentMethodId);
      if (!m) throw errors.unprocessable('invalid_payment_method');
      destination = { paymentMethodId: m.id, kind: m.kind, providerName: m.providerName, last4: m.last4, holderName: m.holderName };
    }
    if (input.proofFileId) {
      const [file] = await tx.select({ owner: files.ownerUserId, purpose: files.purpose }).from(files).where(eq(files.id, input.proofFileId)).limit(1);
      if (!file || file.owner !== userId || file.purpose !== 'proof') throw errors.unprocessable('invalid_proof_file');
    }
    const sourceAccountId = await resolveMoneyAccount(tx, userId, input.sourceAccountId, input.method, { create: true });
    const [settlement] = await tx
      .insert(settlements)
      .values({
        obligationId: ob.id,
        amountMinor: ob.amountMinor,
        currency: ob.currency,
        method: input.method,
        destination,
        proofFileId: input.proofFileId ?? null,
        status: 'marked',
        occurredAt,
        markedBy: userId,
        markedAt: new Date(),
        note: input.note ?? null,
        reference: input.reference ?? null,
        feeMinor: input.feeMinor ?? 0,
        sourceAccountId,
      })
      .returning();
    if (!settlement || !sourceAccountId) throw new Error('settlement insert failed');
    const creditorName = await displayName(ob.creditorUserId, tx);
    await postEntry(
      tx,
      participantPaysEntry({
        userId,
        creditor: { userId: ob.creditorUserId, name: creditorName },
        sourceAccountId,
        amountMinor: ob.amountMinor,
        feeMinor: input.feeMinor ?? 0,
        currency: ob.currency,
        settlementId: settlement.id,
        obligationId: ob.id,
        billId: ob.billId,
        occurredAt: occurredAt.toISOString(),
        description: `Bayar ke ${creditorName}${bill ? ` · ${bill.title}` : ''}`,
      }),
    );
    await setStatus(tx, ob, 'marked_paid');
    await billEvent(tx, ob, 'settlement.marked', userId, { settlementId: settlement.id, method: input.method });
    const me = await displayName(userId, tx);
    effects.notifications.push({
      userIds: [ob.creditorUserId],
      type: 'settlement.marked',
      title: `${me} sudah bayar`,
      body: `${me} menandai sudah bayar untuk ${billTitle(bill)}. Konfirmasi kalau uangnya sudah masuk.`,
    });
    effects.activities.push({ type: 'settlement.marked', actorId: userId, data: { amountMinor: ob.amountMinor } });
    return { ob, bill };
  });
  await publish(ob, bill, 'marked_paid', effects);
}

/** "Ajukan koreksi": dispute a line with a comment (payer and bill creator are told). */
export async function dispute(userId: string, obligationId: string, input: DisputeInput): Promise<void> {
  const effects = emptyEffects();
  const { ob, bill } = await db.transaction(async (tx) => {
    const { ob, bill } = await lockedParty(tx, userId, obligationId, 'debtor');
    requireStatus(ob, ['open']);
    if (!bill) throw errors.unprocessable('dispute_needs_bill');
    if (input.itemId) {
      const [item] = await tx.select({ id: billItems.id }).from(billItems).where(and(eq(billItems.id, input.itemId), eq(billItems.billId, bill.id))).limit(1);
      if (!item) throw errors.unprocessable('invalid_item');
    }
    await tx.insert(billDisputes).values({
      billId: bill.id,
      obligationId: ob.id,
      participantId: ob.debtorParticipantId,
      itemId: input.itemId ?? null,
      comment: input.comment,
      createdBy: userId,
    });
    await setStatus(tx, ob, 'disputed');
    await billEvent(tx, ob, 'obligation.disputed', userId, { itemId: input.itemId ?? null });
    const me = await displayName(userId, tx);
    effects.notifications.push({
      userIds: [...new Set([ob.creditorUserId, bill.creatorId])].filter((id) => id !== userId),
      type: 'obligation.disputed',
      title: `${me} mengajukan koreksi`,
      body: `Untuk ${billTitle(bill)}. Cek komentarnya dan ubah bagiannya kalau perlu.`,
    });
    effects.activities.push({ type: 'obligation.disputed', actorId: userId, data: {} });
    return { ob, bill };
  });
  await publish(ob, bill, 'disputed', effects);
}

/** "Minta info pembayaran": no shared method; asks the payer to share one (at most once per 12 hours). */
export async function requestPaymentInfo(userId: string, obligationId: string): Promise<void> {
  const effects = emptyEffects();
  const { ob, bill } = await db.transaction(async (tx) => {
    const { ob, bill } = await lockedParty(tx, userId, obligationId, 'debtor');
    requireStatus(ob, ['open', 'disputed']);
    const [last] = await tx
      .select({ createdAt: obligationNudges.createdAt })
      .from(obligationNudges)
      .where(and(eq(obligationNudges.obligationId, ob.id), eq(obligationNudges.kind, 'payment_info_request')))
      .orderBy(desc(obligationNudges.createdAt))
      .limit(1);
    if (last && Date.now() - last.createdAt.getTime() < NUDGE_INTERVAL_MS) {
      throw errors.tooMany('payment_info_request_too_soon', Math.ceil((last.createdAt.getTime() + NUDGE_INTERVAL_MS - Date.now()) / 1000));
    }
    await tx.insert(obligationNudges).values({ obligationId: ob.id, sentBy: userId, kind: 'payment_info_request' });
    const me = await displayName(userId, tx);
    effects.notifications.push({
      userIds: [ob.creditorUserId],
      type: 'obligation.payment_info_requested',
      title: `${me} minta info pembayaran`,
      body: `${me} mau bayar ${billTitle(bill)}, tapi belum ada rekening yang kamu bagikan ke circle ini.`,
    });
    return { ob, bill };
  });
  for (const n of effects.notifications) {
    await notify(n.userIds, { type: n.type, title: n.title, body: n.body, data: { obligationId: ob.id, billId: ob.billId, route: '/payment-methods' } });
  }
  invalidate({ userIds: [userId] }, [['obligations', ob.id]]);
  void bill;
}

/** Row 4a follow-up: the payer confirmed first; the debtor names the account they paid from. */
export async function acknowledgePayment(userId: string, obligationId: string, input: AcknowledgePaymentInput): Promise<void> {
  const { ob, bill } = await db.transaction(async (tx) => {
    const { ob, bill } = await lockedParty(tx, userId, obligationId, 'debtor');
    const confirmed = await tx.select().from(settlements).where(and(eq(settlements.obligationId, ob.id), eq(settlements.status, 'confirmed')));
    const target = [];
    for (const s of confirmed) {
      if (!s.markedAt && !(await entryByKey(tx, userId, `settlement.marked:${s.id}:1:${userId}`))) target.push(s);
    }
    const s = target[0];
    if (!s) throw errors.conflict('nothing_to_acknowledge');
    const sourceAccountId = await resolveMoneyAccount(tx, userId, input.sourceAccountId, s.method, { create: false });
    if (!sourceAccountId) throw errors.unprocessable('invalid_account');
    const pending = await entryByKey(tx, userId, `settlement.confirmed:${s.id}:1:${userId}`);
    if (pending && pending.status !== 'void') await reverseEntry(tx, userId, pending.id, { voidReason: 'superseded' });
    const creditorName = await displayName(ob.creditorUserId, tx);
    await postEntry(
      tx,
      participantPaysEntry({
        userId,
        creditor: { userId: ob.creditorUserId, name: creditorName },
        sourceAccountId,
        amountMinor: s.amountMinor,
        currency: s.currency,
        settlementId: s.id,
        obligationId: ob.id,
        billId: ob.billId,
        occurredAt: s.occurredAt.toISOString(),
        description: `Bayar ke ${creditorName}${bill ? ` · ${bill.title}` : ''}`,
      }),
    );
    await tx.update(settlements).set({ sourceAccountId }).where(eq(settlements.id, s.id));
    return { ob, bill };
  });
  invalidate({ userIds: [userId] }, [['obligations', ob.id]]);
  void bill;
}

// ---------------------------------------------------------------------------
// Payer (creditor) actions
// ---------------------------------------------------------------------------

/** The debtor's pending row-4a entry (only when they have a money account to guess). */
async function postDebtorPending(tx: Tx, ob: ObligationRow, bill: BillRow | null, settlementId: string, method: SettlementMethod, occurredAt: Date): Promise<void> {
  if (!ob.debtorUserId) return;
  const guess = await resolveMoneyAccount(tx, ob.debtorUserId, undefined, method, { create: false });
  if (!guess) return;
  const creditorName = await displayName(ob.creditorUserId, tx);
  await postEntry(
    tx,
    participantConfirmedEntry({
      userId: ob.debtorUserId,
      creditor: { userId: ob.creditorUserId, name: creditorName },
      sourceAccountId: guess,
      amountMinor: ob.amountMinor,
      currency: ob.currency,
      settlementId,
      obligationId: ob.id,
      billId: ob.billId,
      occurredAt: occurredAt.toISOString(),
    }),
  );
  void bill;
}

async function receive(
  userId: string,
  obligationId: string,
  options: { method: 'cash' | 'confirm'; receivingAccountId?: string | undefined; captureCandidateId?: string | undefined },
): Promise<void> {
  const effects = emptyEffects();
  const { ob, bill } = await db.transaction(async (tx) => {
    const { ob, bill } = await lockedParty(tx, userId, obligationId, 'creditor');
    requireStatus(ob, options.method === 'cash' ? ['open', 'disputed'] : ['open', 'marked_paid']);

    let candidate: typeof captureCandidates.$inferSelect | undefined;
    if (options.captureCandidateId) {
      [candidate] = await tx.select().from(captureCandidates).where(eq(captureCandidates.id, options.captureCandidateId)).limit(1);
      if (!candidate || candidate.userId !== userId || candidate.status !== 'pending' || candidate.direction !== 'in' || candidate.amountMinor !== ob.amountMinor) {
        throw errors.unprocessable('invalid_capture_candidate');
      }
    }
    const [marked] = await tx
      .select()
      .from(settlements)
      .where(and(eq(settlements.obligationId, ob.id), eq(settlements.status, 'marked')))
      .orderBy(desc(settlements.createdAt))
      .limit(1);
    const method: SettlementMethod = options.method === 'cash' ? 'cash' : (marked?.method ?? 'bank_transfer');
    const receivingAccountId = await resolveMoneyAccount(tx, userId, options.receivingAccountId ?? candidate?.ledgerAccountId ?? undefined, method, { create: true });
    if (!receivingAccountId) throw new Error('no receiving account');
    const now = new Date();
    const occurredAt = candidate?.occurredAt ?? marked?.occurredAt ?? now;

    let settlementId: string;
    if (marked && options.method === 'confirm') {
      await tx
        .update(settlements)
        .set({ status: 'confirmed', confirmedBy: userId, confirmedAt: now, receivingAccountId, matchedCaptureCandidateId: candidate?.id ?? null })
        .where(eq(settlements.id, marked.id));
      settlementId = marked.id;
    } else {
      const [created] = await tx
        .insert(settlements)
        .values({
          obligationId: ob.id,
          amountMinor: ob.amountMinor,
          currency: ob.currency,
          method,
          status: 'confirmed',
          occurredAt,
          confirmedBy: userId,
          confirmedAt: now,
          receivingAccountId,
          matchedCaptureCandidateId: candidate?.id ?? null,
        })
        .returning({ id: settlements.id });
      if (!created) throw new Error('settlement insert failed');
      settlementId = created.id;
      await postDebtorPending(tx, ob, bill, settlementId, method, occurredAt);
    }
    const debtor = await debtorRef(ob, tx);
    const posted = await postEntry(
      tx,
      paymentReceivedEntry({
        userId,
        debtor,
        receivingAccountId,
        amountMinor: ob.amountMinor,
        currency: ob.currency,
        settlementId,
        obligationId: ob.id,
        billId: ob.billId,
        occurredAt: occurredAt.toISOString(),
        description: `${method === 'cash' ? 'Terima tunai dari' : 'Diterima dari'} ${debtor.name ?? 'teman'}${bill ? ` · ${bill.title}` : ''}`,
      }),
    );
    if (candidate) {
      // The captured credit is this settlement, never income: link it instead of posting it again.
      await tx.update(captureCandidates).set({ status: 'confirmed', journalEntryId: posted.entryId, reviewedAt: now }).where(eq(captureCandidates.id, candidate.id));
      await tx.insert(captureLinks).values({ journalEntryId: posted.entryId, captureCandidateId: candidate.id, linkKind: 'matched' });
    }
    for (const d of await openDisputes(tx, ob.id)) {
      await tx.update(billDisputes).set({ status: 'resolved', resolvedBy: userId, resolvedAt: now }).where(eq(billDisputes.id, d.id));
    }
    await setStatus(tx, ob, 'confirmed');
    await billEvent(tx, ob, 'settlement.confirmed', userId, { settlementId, method });
    effects.billSettled = await settleBillIfDone(tx, ob.billId);
    const me = await displayName(userId, tx);
    if (ob.debtorUserId) {
      effects.notifications.push({
        userIds: [ob.debtorUserId],
        type: 'settlement.confirmed',
        title: method === 'cash' ? `${me} menerima tunai` : `${me} sudah konfirmasi`,
        body: marked
          ? `Pembayaranmu untuk ${billTitle(bill)} sudah diterima. Lunas!`
          : `${me} mencatat pembayaranmu untuk ${billTitle(bill)} sudah diterima. Pilih akun yang kamu pakai bayar.`,
      });
    }
    effects.activities.push({ type: 'settlement.confirmed', actorId: userId, data: { amountMinor: ob.amountMinor, method } });
    return { ob, bill };
  });
  await publish(ob, bill, 'confirmed', effects);
}

/** "Konfirmasi diterima" (also from an auto-match banner). */
export function confirmReceived(userId: string, obligationId: string, input: ConfirmReceivedInput): Promise<void> {
  return receive(userId, obligationId, { method: 'confirm', receivingAccountId: input.receivingAccountId, captureCandidateId: input.captureCandidateId });
}

/** "Terima tunai". */
export function receiveCash(userId: string, obligationId: string, input: ReceiveCashInput): Promise<void> {
  return receive(userId, obligationId, { method: 'cash', receivingAccountId: input.receivingAccountId });
}

/** "Belum masuk": the payer did not receive a marked payment; the debtor's row-3 entry is reversed. */
export async function rejectMark(userId: string, obligationId: string, input: RejectMarkInput): Promise<void> {
  const effects = emptyEffects();
  const { ob, bill, status } = await db.transaction(async (tx) => {
    const { ob, bill } = await lockedParty(tx, userId, obligationId, 'creditor');
    requireStatus(ob, ['marked_paid']);
    const marked = await tx.select().from(settlements).where(and(eq(settlements.obligationId, ob.id), eq(settlements.status, 'marked')));
    const now = new Date();
    for (const s of marked) {
      await tx.update(settlements).set({ status: 'rejected', rejectedAt: now, note: input.note ?? s.note }).where(eq(settlements.id, s.id));
      if (ob.debtorUserId) {
        const entry = await entryByKey(tx, ob.debtorUserId, `settlement.marked:${s.id}:1:${ob.debtorUserId}`);
        if (entry && entry.status !== 'void') await reverseEntry(tx, ob.debtorUserId, entry.id, { description: 'Pembayaran belum diterima', source: 'settlement' });
      }
    }
    const disputes = await openDisputes(tx, ob.id);
    await setStatus(tx, ob, disputes.length > 0 ? 'disputed' : 'open');
    await billEvent(tx, ob, 'settlement.rejected', userId);
    const me = await displayName(userId, tx);
    if (ob.debtorUserId) {
      effects.notifications.push({
        userIds: [ob.debtorUserId],
        type: 'settlement.rejected',
        title: `${me} belum menerima pembayaranmu`,
        body: `Untuk ${billTitle(bill)}. Cek lagi transfermu atau hubungi ${me}.`,
      });
    }
    return { ob, bill, status: disputes.length > 0 ? ('disputed' as const) : ('open' as const) };
  });
  await publish(ob, bill, status, effects);
}

/** The account holding the debtor's share expense: the category line of their bill-published entry. */
async function shareExpenseAccount(tx: Tx, userId: string, bill: BillRow | null): Promise<{ account: AccountRef; entryId: string | null }> {
  if (bill) {
    const entries = await tx
      .select({ id: journalEntries.id })
      .from(journalEntries)
      .where(
        and(eq(journalEntries.ownerUserId, userId), eq(journalEntries.billId, bill.id), like(journalEntries.idempotencyKey, 'bill.published:%'), ne(journalEntries.status, 'void')),
      )
      .orderBy(desc(journalEntries.createdAt));
    for (const e of entries) {
      const lines = await tx
        .select({ accountId: journalLines.ledgerAccountId, amountMinor: journalLines.amountMinor, subtype: ledgerAccounts.subtype })
        .from(journalLines)
        .innerJoin(ledgerAccounts, eq(ledgerAccounts.id, journalLines.ledgerAccountId))
        .where(eq(journalLines.journalEntryId, e.id));
      const expense = lines.find((l) => l.subtype === 'category' && l.amountMinor > 0);
      if (expense) return { account: { kind: 'account', accountId: expense.accountId }, entryId: e.id };
    }
  }
  return { account: { kind: 'category', categoryCode: bill?.categoryCode ?? 'lainnya' }, entryId: null };
}

/** "Traktir": the payer forgives; rows 5 and 6 on both sides. */
export async function traktir(userId: string, obligationId: string): Promise<void> {
  const effects = emptyEffects();
  const { ob, bill } = await db.transaction(async (tx) => {
    const { ob, bill } = await lockedParty(tx, userId, obligationId, 'creditor');
    requireStatus(ob, ['open', 'disputed']);
    const now = new Date();
    const debtor = await debtorRef(ob, tx);
    await postEntry(
      tx,
      traktirPayerEntry({ userId, debtor, amountMinor: ob.amountMinor, currency: ob.currency, obligationId: ob.id, billId: ob.billId, occurredAt: now.toISOString() }),
    );
    const me = await displayName(userId, tx);
    if (ob.debtorUserId) {
      const share = await shareExpenseAccount(tx, ob.debtorUserId, bill);
      await postEntry(
        tx,
        traktirParticipantEntry({
          userId: ob.debtorUserId,
          creditor: { userId, name: me },
          creditorName: me,
          amountMinor: ob.amountMinor,
          currency: ob.currency,
          obligationId: ob.id,
          billId: ob.billId,
          billOccurredAt: (bill?.occurredAt ?? now).toISOString(),
          shareExpenseAccount: share.account,
          adjustsEntryId: share.entryId,
        }),
      );
    }
    for (const d of await openDisputes(tx, ob.id)) {
      await tx.update(billDisputes).set({ status: 'resolved', resolvedBy: userId, resolvedAt: now }).where(eq(billDisputes.id, d.id));
    }
    await setStatus(tx, ob, 'forgiven');
    await billEvent(tx, ob, 'obligation.forgiven', userId);
    effects.billSettled = await settleBillIfDone(tx, ob.billId);
    if (ob.debtorUserId) {
      effects.notifications.push({ userIds: [ob.debtorUserId], type: 'obligation.forgiven', title: `Kamu ditraktir ${me}!`, body: `Bagianmu di ${billTitle(bill)} tidak perlu dibayar.` });
    }
    effects.activities.push({ type: 'obligation.forgiven', actorId: userId, data: { debtorName: debtor.name ?? null } });
    return { ob, bill };
  });
  await publish(ob, bill, 'forgiven', effects);
}

/** "Tolak koreksi": the payer keeps the share as it is; the obligation is open again. */
export async function rejectDispute(userId: string, obligationId: string): Promise<void> {
  const effects = emptyEffects();
  const { ob, bill } = await db.transaction(async (tx) => {
    const { ob, bill } = await lockedParty(tx, userId, obligationId, 'creditor');
    requireStatus(ob, ['disputed']);
    const now = new Date();
    for (const d of await openDisputes(tx, ob.id)) {
      await tx.update(billDisputes).set({ status: 'rejected', resolvedBy: userId, resolvedAt: now }).where(eq(billDisputes.id, d.id));
    }
    await setStatus(tx, ob, 'open');
    await billEvent(tx, ob, 'obligation.dispute_rejected', userId);
    const me = await displayName(userId, tx);
    if (ob.debtorUserId) {
      effects.notifications.push({ userIds: [ob.debtorUserId], type: 'obligation.dispute_rejected', title: `${me} menolak koreksimu`, body: `Bagianmu di ${billTitle(bill)} tetap sama.` });
    }
    return { ob, bill };
  });
  await publish(ob, bill, 'open', effects);
}

export interface NudgeResult {
  sentAt: string;
  nextAllowedAt: string;
}

/** "Ingatkan": at most once per 12 hours per obligation, never in the debtor's quiet hours (21:00-08:00). */
export async function nudge(userId: string, obligationId: string, kind: 'manual' | 'scheduled' = 'manual', now = new Date()): Promise<NudgeResult> {
  const { ob, bill } = await db.transaction(async (tx) => {
    const { ob, bill } = await lockedParty(tx, userId, obligationId, 'creditor');
    requireStatus(ob, ['open', 'disputed']);
    if (!ob.debtorUserId) throw errors.unprocessable('guest_cannot_be_nudged');
    if (ob.lastNudgedAt && now.getTime() - ob.lastNudgedAt.getTime() < NUDGE_INTERVAL_MS) {
      throw errors.tooMany('nudge_too_soon', Math.ceil((ob.lastNudgedAt.getTime() + NUDGE_INTERVAL_MS - now.getTime()) / 1000));
    }
    const [debtor] = await tx.select({ timezone: users.timezone }).from(users).where(eq(users.id, ob.debtorUserId)).limit(1);
    if (isQuietHours(now, debtor?.timezone ?? 'Asia/Jakarta')) throw errors.unprocessable('quiet_hours');
    await tx.insert(obligationNudges).values({ obligationId: ob.id, sentBy: userId, kind, createdAt: now });
    await tx.update(obligations).set({ lastNudgedAt: now }).where(eq(obligations.id, ob.id));
    return { ob, bill };
  });
  const me = await displayName(userId);
  await notify([ob.debtorUserId ?? ''], {
    type: 'obligation.nudge',
    title: `Pengingat dari ${me}`,
    body: `Jangan lupa bayar bagianmu untuk ${billTitle(bill)} ya.`,
    data: { obligationId: ob.id, billId: ob.billId, route: `/settle/${ob.id}` },
  });
  invalidate({ userIds: [userId] }, [['obligations', ob.id]]);
  return { sentAt: now.toISOString(), nextAllowedAt: new Date(now.getTime() + NUDGE_INTERVAL_MS).toISOString() };
}
