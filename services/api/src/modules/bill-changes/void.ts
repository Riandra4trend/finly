// Voiding a published bill (F8 "Bill voided", DATA_MODEL 5.2 row 8).
//
// Everyone's counted bill entries (publish, edits, forgiveness) are reversed;
// settlement entries stay because that money moved. Open and disputed
// obligations are cancelled. A payment already marked or confirmed becomes a
// refund obligation from the payer back to the participant, and both sides
// reclassify the settled amount (payer: Dr Rcv[d], Cr Pay[d]; participant:
// Dr Rcv[p], Cr Pay[p]). Each payer keeps the payment to the merchant as their
// own expense, because that money left their account.
import { billEvents, bills, guestAccessTokens, journalEntries, journalLines, obligations } from '@finly/db';
import { categoryRef, mergeLines, reclassificationEntry, type EntryDraft, type LineDraft } from '@finly/domain';
import type { BillChangeResult, BillVoidInput } from '@finly/validation';
import { and, eq, inArray, isNull, ne } from 'drizzle-orm';
import { activity } from '../../core/activity.ts';
import { db, type Tx } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { postEntry, reverseEntry } from '../../core/ledger.ts';
import { notify } from '../../core/notify.ts';
import { loadBillGraph } from '../bills/graph.ts';
import { announceChange, assertCreator, billObligations, categoryFor, counterpartyResolver, namesOf } from './shared.ts';

interface VoidOutcome extends BillChangeResult {
  userIds: string[];
  circleId: string | null;
}

export async function voidBill(userId: string, billId: string, input: BillVoidInput): Promise<BillChangeResult> {
  const outcome = await db.transaction((tx) => applyVoid(tx, userId, billId, input));
  announceChange(billId, outcome.version, outcome.userIds, outcome.circleId);
  return { billId, version: outcome.version, publishedVersion: outcome.publishedVersion, status: outcome.status };
}

async function applyVoid(tx: Tx, userId: string, billId: string, input: BillVoidInput): Promise<VoidOutcome> {
  const g = await loadBillGraph(tx, billId);
  if (!g) throw errors.notFound('bill_not_found');
  const { bill } = g;
  await assertCreator(tx, userId, bill);
  if (bill.status === 'draft') throw errors.conflict('bill_is_draft');
  if (bill.status === 'void') throw errors.conflict('bill_void');
  const now = new Date();
  const names = await namesOf(tx, g.participants);
  const counterpartyOf = counterpartyResolver(g.participants, names);
  const userIds = [...new Set(g.participants.flatMap((p) => (p.userId ? [p.userId] : [])))];
  const occurredAt = bill.occurredAt.toISOString();

  // 1. Reverse every counted bill entry; keep each payer's payment to the merchant.
  for (const uid of userIds) {
    const entries = await tx
      .select()
      .from(journalEntries)
      .where(
        and(
          eq(journalEntries.ownerUserId, uid),
          eq(journalEntries.billId, billId),
          eq(journalEntries.status, 'posted'),
          eq(journalEntries.source, 'split_bill'),
          isNull(journalEntries.settlementId),
          ne(journalEntries.kind, 'reversal'),
        ),
      );
    const participant = g.participants.find((p) => p.userId === uid);
    const payer = participant ? g.payers.find((p) => p.participantId === participant.id) : undefined;
    let kept = 0;
    if (payer?.ledgerAccountId && entries.length > 0) {
      const lines = await tx
        .select({ amountMinor: journalLines.amountMinor })
        .from(journalLines)
        .where(and(inArray(journalLines.journalEntryId, entries.map((e) => e.id)), eq(journalLines.ledgerAccountId, payer.ledgerAccountId)));
      kept = -lines.reduce((acc, l) => acc + l.amountMinor, 0);
    }
    for (const e of entries) await reverseEntry(tx, uid, e.id, { description: `Dibatalkan: ${bill.title}`.slice(0, 200) });
    if (payer?.ledgerAccountId && kept > 0) {
      const draft: EntryDraft = {
        ownerUserId: uid,
        kind: 'standard',
        status: 'posted',
        source: 'split_bill',
        occurredAt,
        description: `${bill.title} (tagihan dibatalkan)`.slice(0, 200),
        merchant: bill.merchant,
        categoryCode: categoryFor(uid, bill),
        idempotencyKey: `bill.voided:${payer.participantId}:${bill.publishedVersion}:${uid}`,
        createdByUserId: userId,
        links: { billId },
        lines: [
          { account: categoryRef({ categoryCode: categoryFor(uid, bill) }), amountMinor: kept, currency: bill.currency },
          { account: { kind: 'account', accountId: payer.ledgerAccountId }, amountMinor: -kept, currency: bill.currency },
        ],
      };
      await postEntry(tx, draft);
    }
  }

  // 2. Obligations: cancel what is unpaid, refund what was paid.
  const reclass = new Map<string, LineDraft[]>();
  const push = (uid: string, lines: LineDraft[]) => reclass.set(uid, [...(reclass.get(uid) ?? []), ...lines]);
  const refunds: { payerId: string; participantId: string; obligationId: string }[] = [];
  for (const o of await billObligations(tx, billId)) {
    if (o.status === 'open' || o.status === 'disputed') {
      await tx.update(obligations).set({ status: 'cancelled', cancelReason: 'voided', version: o.version + 1 }).where(eq(obligations.id, o.id));
      continue;
    }
    if (o.status !== 'marked_paid' && o.status !== 'confirmed') continue;
    const debtor = counterpartyOf(o.debtorParticipantId, o.debtorUserId);
    const creditor = counterpartyOf(o.creditorParticipantId, o.creditorUserId);
    if (!debtor || !creditor) continue;
    push(o.creditorUserId, [
      { account: { kind: 'receivable', counterparty: debtor }, amountMinor: o.amountMinor, currency: o.currency },
      { account: { kind: 'payable', counterparty: debtor }, amountMinor: -o.amountMinor, currency: o.currency },
    ]);
    if (!o.debtorUserId) continue; // a guest has no ledger and no account to be refunded through Finly
    push(o.debtorUserId, [
      { account: { kind: 'receivable', counterparty: creditor }, amountMinor: o.amountMinor, currency: o.currency },
      { account: { kind: 'payable', counterparty: creditor }, amountMinor: -o.amountMinor, currency: o.currency },
    ]);
    const [refund] = await tx
      .insert(obligations)
      .values({
        billId,
        circleId: bill.circleId,
        kind: 'bill_adjustment',
        debtorParticipantId: o.creditorParticipantId,
        debtorUserId: o.creditorUserId,
        creditorUserId: o.debtorUserId,
        creditorParticipantId: o.debtorParticipantId,
        amountMinor: o.amountMinor,
        currency: o.currency,
        status: 'open',
        billVersion: bill.publishedVersion,
      })
      .returning({ id: obligations.id });
    if (refund) refunds.push({ payerId: o.creditorUserId, participantId: o.debtorUserId, obligationId: refund.id });
  }
  for (const [uid, lines] of reclass) {
    const merged = mergeLines(lines);
    if (merged.length < 2) continue;
    await postEntry(
      tx,
      reclassificationEntry({
        userId: uid,
        lines: merged,
        occurredAt,
        description: `Pengembalian: ${bill.title}`.slice(0, 200),
        idempotencyKey: `bill.voided:${billId}:${bill.publishedVersion}:${uid}`,
        source: 'split_bill',
        links: { billId },
      }),
    );
  }

  // 3. The bill, guest links, history, notifications, feed.
  const [updated] = await tx
    .update(bills)
    .set({ status: 'void', voidedAt: now, voidReason: input.reason, version: bill.version + 1 })
    .where(eq(bills.id, billId))
    .returning({ version: bills.version });
  await tx
    .update(guestAccessTokens)
    .set({ revokedAt: now })
    .where(and(eq(guestAccessTokens.billId, billId), isNull(guestAccessTokens.revokedAt)));
  await tx.insert(billEvents).values({ billId, type: 'voided', actorId: userId, data: { reason: input.reason, refunds: refunds.length } });

  const creatorName = names.get(userId) ?? 'Teman';
  const others = userIds.filter((id) => id !== userId);
  if (others.length > 0) {
    await notify(
      others,
      {
        type: 'bill.voided',
        title: 'Tagihan dibatalkan',
        body: `${creatorName} membatalkan "${bill.title}". Alasan: ${input.reason}`.slice(0, 500),
        data: { billId, route: `/bills/${billId}` },
      },
      { tx },
    );
  }
  for (const r of refunds) {
    await notify(
      [r.payerId],
      {
        type: 'bill.refund_due',
        title: 'Kembalikan pembayaran',
        body: `"${bill.title}" dibatalkan setelah ${names.get(r.participantId) ?? 'teman'} bayar. Kembalikan uangnya.`,
        data: { billId, obligationId: r.obligationId, route: `/settle/${r.obligationId}` },
      },
      { tx },
    );
  }
  if (bill.circleId) {
    await activity(bill.circleId, { type: 'bill.voided', actorId: userId, data: { billId, title: bill.title, route: `/bills/${billId}` } }, { tx });
  }
  return { billId, version: updated?.version ?? bill.version + 1, publishedVersion: bill.publishedVersion, status: 'void', userIds, circleId: bill.circleId };
}
