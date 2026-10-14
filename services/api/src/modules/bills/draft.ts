// Drafts: create (manual, in a circle, or "Split tagihan ini" from a
// transaction), replace the whole draft (autosave, receipts), self-claim, delete.
import {
  billCharges,
  billDiscounts,
  billEvents,
  billItems,
  billParticipants,
  billPayers,
  bills,
  billVersions,
  circleMembers,
  circles,
  files,
  itemAssignments,
  journalEntries,
  journalLines,
  ledgerAccounts,
  receiptExtractions,
} from '@finly/db';
import { newId, SEN_PER_RUPIAH } from '@finly/domain';
import { CircleSettings, type BillClaimInput, type BillCreateInput, type BillCreated, type BillDraftInput, type TProblemCode } from '@finly/validation';
import { and, eq, inArray, lt, sql } from 'drizzle-orm';
import { areFriends, circleRole, isBlockedEitherWay } from '../../core/access.ts';
import { db, type DbOrTx, type Tx } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { findCategory } from '../../core/ledger.ts';
import { notify } from '../../core/notify.ts';
import { emitToBill } from '../../core/realtime.ts';
import { sealGuestPhone } from '../guests/phone.ts';
import { loadBillGraph, splitOfGraph, type BillRow } from './graph.ts';
import { billsFromEntry, PAYING_SUBTYPES } from './queries.ts';

/** Circle membership and the circle's "who can create bills" setting. */
async function assertCanCreateInCircle(tx: DbOrTx, userId: string, circleId: string): Promise<CircleSettings> {
  const role = await circleRole(userId, circleId, tx);
  if (!role) throw errors.notFound('circle_not_found');
  const [circle] = await tx.select({ settings: circles.settings, archivedAt: circles.archivedAt }).from(circles).where(eq(circles.id, circleId)).limit(1);
  if (!circle || circle.archivedAt) throw errors.notFound('circle_not_found');
  const parsed = CircleSettings.safeParse(circle.settings ?? {});
  const settings = parsed.success ? parsed.data : CircleSettings.parse({});
  if (settings.whoCanCreateBills === 'admins' && role === 'member') throw errors.forbidden('circle_bills_admins_only');
  return settings;
}

/** One of the user's own paying accounts (bank, e-wallet, cash, card…), never a system account. */
export async function assertPayingAccount(tx: DbOrTx, userId: string, accountId: string): Promise<void> {
  const [row] = await tx
    .select({ id: ledgerAccounts.id })
    .from(ledgerAccounts)
    .where(
      and(
        eq(ledgerAccounts.id, accountId),
        eq(ledgerAccounts.ownerUserId, userId),
        eq(ledgerAccounts.isSystem, false),
        inArray(ledgerAccounts.subtype, [...PAYING_SUBTYPES]),
      ),
    )
    .limit(1);
  if (!row) throw errors.unprocessable('account_not_found');
}

async function assertOwnFile(tx: DbOrTx, userId: string, fileId: string): Promise<void> {
  const [file] = await tx.select({ ownerUserId: files.ownerUserId, deletedAt: files.deletedAt }).from(files).where(eq(files.id, fileId)).limit(1);
  if (!file || file.ownerUserId !== userId || file.deletedAt) throw errors.unprocessable('file_not_found');
}

export interface SourcePayment {
  entryId: string;
  status: string;
  accountId: string;
  /** Exact amount that left the account (may carry sen). */
  amountMinor: number;
  occurredAt: Date;
  description: string;
  merchant: string | null;
}

/** The payment behind "Split tagihan ini": the user's own entry and the paying account it credited. */
export async function loadSourcePayment(tx: DbOrTx, userId: string, entryId: string): Promise<SourcePayment> {
  const [entry] = await tx
    .select()
    .from(journalEntries)
    .where(and(eq(journalEntries.id, entryId), eq(journalEntries.ownerUserId, userId)))
    .limit(1);
  if (!entry || entry.status === 'void') throw errors.notFound('transaction_not_found');
  if (entry.billId || entry.source === 'split_bill' || entry.source === 'settlement') throw errors.unprocessable('transaction_not_splittable');
  const lines = await tx
    .select({ amountMinor: journalLines.amountMinor, accountId: ledgerAccounts.id, subtype: ledgerAccounts.subtype })
    .from(journalLines)
    .innerJoin(ledgerAccounts, eq(ledgerAccounts.id, journalLines.ledgerAccountId))
    .where(and(eq(journalLines.journalEntryId, entryId), lt(journalLines.amountMinor, 0)));
  const paying = lines.find((l) => (PAYING_SUBTYPES as readonly string[]).includes(l.subtype));
  if (!paying) throw errors.unprocessable('transaction_not_splittable');
  return {
    entryId,
    status: entry.status,
    accountId: paying.accountId,
    amountMinor: -paying.amountMinor,
    occurredAt: entry.occurredAt,
    description: entry.description,
    merchant: entry.merchant,
  };
}

export async function createBill(userId: string, input: BillCreateInput): Promise<BillCreated> {
  return db.transaction(async (tx) => {
    let settings: CircleSettings | null = null;
    if (input.circleId) settings = await assertCanCreateInCircle(tx, userId, input.circleId);
    if (input.receiptFileId) await assertOwnFile(tx, userId, input.receiptFileId);

    let source: SourcePayment | null = null;
    if (input.fromTransactionId) {
      // Tapping "Split tagihan ini" twice opens the same draft instead of splitting twice.
      const existing = (await billsFromEntry(tx, input.fromTransactionId)).find((b) => b.creatorId === userId);
      if (existing) return { id: existing.id, version: existing.version };
      source = await loadSourcePayment(tx, userId, input.fromTransactionId);
    }

    const billId = newId();
    const creatorParticipantId = newId();
    const whole = source ? source.amountMinor - (source.amountMinor % SEN_PER_RUPIAH) : 0;
    if (source && whole <= 0) throw errors.unprocessable('transaction_not_splittable');
    const title = input.title ?? source?.merchant ?? source?.description ?? 'Patungan';

    await tx.insert(bills).values({
      id: billId,
      circleId: input.circleId ?? null,
      creatorId: userId,
      title: title.slice(0, 120),
      merchant: source?.merchant ?? null,
      occurredAt: source?.occurredAt ?? new Date(),
      status: 'draft',
      splitMode: source ? 'equal' : (settings?.defaultSplitMode ?? 'by_item'),
      roundingUnitMinor: settings?.roundingUnit ?? 100,
      printedTotalMinor: source ? whole : null,
      totalMinor: whole,
      selfClaim: input.selfClaim ?? settings?.selfClaimDefault ?? false,
      receiptFileId: input.receiptFileId ?? null,
      sourceEntryId: source?.entryId ?? null,
    });

    const participantUserIds = [userId];
    if (input.circleId) {
      const members = await tx
        .select({ userId: circleMembers.userId })
        .from(circleMembers)
        .where(and(eq(circleMembers.circleId, input.circleId), eq(circleMembers.status, 'active')));
      for (const m of members) if (!participantUserIds.includes(m.userId)) participantUserIds.push(m.userId);
    }
    await tx.insert(billParticipants).values(
      participantUserIds.map((uid, position) => ({ id: uid === userId ? creatorParticipantId : newId(), billId, position, userId: uid })),
    );
    if (source) {
      const itemId = newId();
      await tx.insert(billItems).values({ id: itemId, billId, position: 0, name: title.slice(0, 120), qty: 1, unitPriceMinor: whole });
      await tx.insert(billPayers).values({
        billId,
        participantId: creatorParticipantId,
        amountPaidMinor: whole,
        ledgerAccountId: source.accountId,
        capturedPrincipalMinor: source.amountMinor,
      });
    }
    await tx.insert(billEvents).values({ billId, type: 'created', actorId: userId, data: { fromTransaction: Boolean(source) } });
    return { id: billId, version: 1 };
  });
}

async function lockDraftForCreator(tx: Tx, userId: string, billId: string): Promise<BillRow> {
  const [bill] = await tx.select().from(bills).where(eq(bills.id, billId)).limit(1);
  if (!bill) throw errors.notFound('bill_not_found');
  if (bill.creatorId !== userId) {
    const [p] = await tx
      .select({ id: billParticipants.id })
      .from(billParticipants)
      .where(and(eq(billParticipants.billId, billId), eq(billParticipants.userId, userId)))
      .limit(1);
    if (p && (bill.status !== 'draft' || bill.selfClaim)) throw errors.forbidden('only_creator_can_edit');
    throw errors.notFound('bill_not_found');
  }
  if (bill.status !== 'draft') throw errors.conflict('bill_not_draft');
  return bill;
}

function assertUnique(ids: readonly string[], code: TProblemCode): void {
  if (new Set(ids).size !== ids.length) throw errors.unprocessable(code);
}

/**
 * PUT /v1/bills/:id/draft: replaces the whole draft. The creator is always a
 * participant; other users must be circle members or friends of the creator.
 * Only a payer may set their own paying account, so other payers keep theirs.
 */
export async function saveDraft(userId: string, billId: string, input: BillDraftInput): Promise<{ version: number; selfClaimOpened: boolean; participantUserIds: string[] }> {
  const result = await db.transaction(async (tx) => {
    const bill = await lockDraftForCreator(tx, userId, billId);
    if (input.expectedVersion !== undefined && input.expectedVersion !== bill.version) {
      throw errors.conflict('version_conflict', undefined, { currentVersion: bill.version });
    }
    if (input.circleId && input.circleId !== bill.circleId) await assertCanCreateInCircle(tx, userId, input.circleId);
    if (input.receiptFileId && input.receiptFileId !== bill.receiptFileId) await assertOwnFile(tx, userId, input.receiptFileId);
    const category = await findCategory(tx, userId, { categoryCode: input.categoryCode });
    if (category.kind !== 'expense') throw errors.unprocessable('category_not_expense');

    let sourceEntryId = bill.sourceEntryId;
    if (input.fromTransactionId && input.fromTransactionId !== bill.sourceEntryId) {
      const others = (await billsFromEntry(tx, input.fromTransactionId)).filter((b) => b.id !== billId);
      if (others.length > 0) throw errors.conflict('transaction_already_split');
      sourceEntryId = (await loadSourcePayment(tx, userId, input.fromTransactionId)).entryId;
    }

    // Participants: unique ids and users, the creator always included. A draft
    // without participants (for example a receipt scan's items only) keeps the
    // current ones, so circle members preselected at creation are not lost.
    const participants =
      input.participants.length > 0
        ? [...input.participants]
        : (await tx.select().from(billParticipants).where(eq(billParticipants.billId, billId)).orderBy(billParticipants.position)).map((p) => ({
            id: p.id,
            userId: p.userId,
            guestName: p.guestName,
            guestPhone: p.guestPhone,
            weight: p.weight,
            customAmountMinor: p.customAmountMinor,
            percentageBps: p.percentageBps,
          }));
    if (!participants.some((p) => p.userId === userId)) {
      participants.unshift({ id: newId(), userId, guestName: null, guestPhone: null, weight: 1, customAmountMinor: null, percentageBps: null });
    }
    assertUnique(participants.map((p) => p.id), 'duplicate_participant');
    assertUnique(participants.flatMap((p) => (p.userId ? [p.userId] : [])), 'duplicate_participant');
    const circleId = input.circleId ?? null;
    for (const p of participants) {
      if (!p.userId || p.userId === userId) continue;
      const allowed = (circleId && (await circleRole(p.userId, circleId, tx))) || (await areFriends(userId, p.userId, tx));
      if (!allowed || (await isBlockedEitherWay(userId, p.userId, tx))) throw errors.unprocessable('participant_not_allowed');
    }
    const participantIds = new Set(participants.map((p) => p.id));
    const userParticipantIds = new Set(participants.filter((p) => p.userId).map((p) => p.id));

    assertUnique(input.items.map((i) => i.id), 'duplicate_item');
    assertUnique(input.charges.map((c) => c.id), 'duplicate_charge');
    assertUnique(input.discounts.map((d) => d.id), 'duplicate_discount');
    for (const item of input.items) {
      assertUnique(item.assignments.map((a) => a.participantId), 'duplicate_assignment');
      if (item.assignments.some((a) => !participantIds.has(a.participantId))) throw errors.unprocessable('unknown_participant');
    }

    // Payers: users only; the creator may set only their own paying account.
    assertUnique(input.payers.map((p) => p.participantId), 'duplicate_payer');
    const existingPayers = await tx.select().from(billPayers).where(eq(billPayers.billId, billId));
    const creatorParticipant = participants.find((p) => p.userId === userId);
    const payers = [];
    for (const p of input.payers) {
      if (!participantIds.has(p.participantId)) throw errors.unprocessable('unknown_participant');
      if (!userParticipantIds.has(p.participantId)) throw errors.unprocessable('guest_cannot_pay');
      const previous = existingPayers.find((e) => e.participantId === p.participantId);
      let ledgerAccountId: string | null;
      if (p.participantId === creatorParticipant?.id) {
        ledgerAccountId = p.ledgerAccountId ?? null;
        if (ledgerAccountId) await assertPayingAccount(tx, userId, ledgerAccountId);
      } else {
        ledgerAccountId = previous?.ledgerAccountId ?? null;
      }
      payers.push({
        billId,
        participantId: p.participantId,
        amountPaidMinor: p.amountPaidMinor,
        ledgerAccountId,
        capturedPrincipalMinor: previous?.capturedPrincipalMinor ?? null,
      });
    }

    // Replace the children.
    await tx.delete(itemAssignments).where(eq(itemAssignments.billId, billId));
    await tx.delete(billPayers).where(eq(billPayers.billId, billId));
    await tx.delete(billItems).where(eq(billItems.billId, billId));
    await tx.delete(billParticipants).where(eq(billParticipants.billId, billId));
    await tx.delete(billCharges).where(eq(billCharges.billId, billId));
    await tx.delete(billDiscounts).where(eq(billDiscounts.billId, billId));

    await tx.insert(billParticipants).values(
      participants.map((p, position) => ({
        id: p.id,
        billId,
        position,
        userId: p.userId ?? null,
        guestName: p.userId ? null : (p.guestName ?? null),
        guestPhone: p.userId ? null : sealGuestPhone(p.guestPhone),
        weight: p.weight,
        customAmountMinor: p.customAmountMinor ?? null,
        percentageBps: p.percentageBps ?? null,
      })),
    );
    if (input.items.length > 0) {
      await tx.insert(billItems).values(
        input.items.map((i, position) => ({
          id: i.id,
          billId,
          position,
          name: i.name,
          qty: i.qty,
          unitPriceMinor: i.unitPriceMinor,
          lineTotalMinor: i.lineTotalMinor ?? null,
          discountMinor: i.discountMinor ?? null,
          taxInclusive: i.taxInclusive,
          bbox: i.bbox ?? null,
        })),
      );
      const assignments = input.items.flatMap((i) => i.assignments.map((a) => ({ billId, itemId: i.id, participantId: a.participantId, weight: a.weight })));
      if (assignments.length > 0) await tx.insert(itemAssignments).values(assignments);
    }
    if (input.charges.length > 0) {
      await tx.insert(billCharges).values(
        input.charges.map((c, position) => ({
          id: c.id,
          billId,
          position,
          kind: c.kind,
          label: c.label ?? null,
          rateBps: c.rateBps ?? null,
          amountMinor: c.amountMinor ?? null,
          base: c.base,
        })),
      );
    }
    if (input.discounts.length > 0) {
      await tx.insert(billDiscounts).values(
        input.discounts.map((d, position) => ({ id: d.id, billId, position, label: d.label ?? null, amountMinor: d.amountMinor ?? null, rateBps: d.rateBps ?? null })),
      );
    }
    if (payers.length > 0) await tx.insert(billPayers).values(payers);

    await tx
      .update(bills)
      .set({
        title: input.title,
        merchant: input.merchant ?? null,
        occurredAt: new Date(input.occurredAt),
        currency: input.currency,
        circleId,
        categoryCode: input.categoryCode,
        splitMode: input.splitMode,
        roundingUnitMinor: input.roundingUnitMinor,
        printedTotalMinor: input.printedTotalMinor ?? null,
        isDifferenceAccepted: input.acceptDifference,
        splitRemainderEqually: input.splitRemainderEqually,
        selfClaim: input.selfClaim,
        receiptFileId: input.receiptFileId ?? null,
        sourceEntryId,
        note: input.note ?? null,
        version: bill.version + 1,
      })
      .where(eq(bills.id, billId));

    const graph = await loadBillGraph(tx, billId);
    if (!graph) throw errors.notFound('bill_not_found');
    const split = splitOfGraph(graph);
    await tx.update(bills).set({ totalMinor: split.totalMinor }).where(eq(bills.id, billId));

    const selfClaimOpened = input.selfClaim && !bill.selfClaim;
    const others = participants.flatMap((p) => (p.userId && p.userId !== userId ? [p.userId] : []));
    if (selfClaimOpened && others.length > 0) {
      await notify(
        others,
        {
          type: 'bill.claim_open',
          title: 'Pilih pesananmu',
          body: `Tandai item yang kamu pesan di "${input.title}".`,
          data: { billId, route: `/bills/${billId}` },
        },
        { tx },
      );
    }
    return { version: bill.version + 1, selfClaimOpened, participantUserIds: others };
  });
  emitToBill(billId, 'bill:updated', { billId, version: result.version });
  return result;
}

/**
 * Self-claim: toggles one participant's assignment on one item as a single
 * row insert or delete, so concurrent claims never overwrite each other; each
 * claim bumps the bill version (the creator's stale whole-draft saves then get
 * 409 version_conflict and rebase).
 */
export async function claimItem(userId: string, billId: string, input: BillClaimInput): Promise<{ billId: string; version: number }> {
  const version = await db.transaction(async (tx) => {
    const [bill] = await tx.select().from(bills).where(eq(bills.id, billId)).limit(1);
    if (!bill) throw errors.notFound('bill_not_found');
    const participants = await tx.select().from(billParticipants).where(eq(billParticipants.billId, billId));
    const mine = participants.find((p) => p.userId === userId && p.status === 'active');
    const isCreator = bill.creatorId === userId;
    if (!isCreator && !mine) throw errors.notFound('bill_not_found');
    if (bill.status !== 'draft') throw errors.conflict('bill_not_draft');
    if (!isCreator && !bill.selfClaim) throw errors.conflict('self_claim_off');
    const targetId = input.participantId ?? mine?.id;
    if (!targetId) throw errors.unprocessable('unknown_participant');
    if (!isCreator && targetId !== mine?.id) throw errors.forbidden('forbidden');
    if (!participants.some((p) => p.id === targetId)) throw errors.unprocessable('unknown_participant');
    const [item] = await tx
      .select({ id: billItems.id })
      .from(billItems)
      .where(and(eq(billItems.id, input.itemId), eq(billItems.billId, billId)))
      .limit(1);
    if (!item) throw errors.notFound('item_not_found');

    if (input.claimed) {
      await tx.insert(itemAssignments).values({ billId, itemId: input.itemId, participantId: targetId, weight: 1 }).onConflictDoNothing();
    } else {
      await tx.delete(itemAssignments).where(and(eq(itemAssignments.itemId, input.itemId), eq(itemAssignments.participantId, targetId)));
    }
    const [updated] = await tx
      .update(bills)
      .set({ version: sql`${bills.version} + 1` })
      .where(eq(bills.id, billId))
      .returning({ version: bills.version });
    return updated?.version ?? bill.version + 1;
  });
  emitToBill(billId, 'bill:updated', { billId, version });
  return { billId, version };
}

/** Deletes a draft and its children (published bills are voided by the lifecycle flow instead). */
export async function deleteDraft(userId: string, billId: string): Promise<void> {
  await db.transaction(async (tx) => {
    await lockDraftForCreator(tx, userId, billId);
    await tx.delete(itemAssignments).where(eq(itemAssignments.billId, billId));
    await tx.delete(billPayers).where(eq(billPayers.billId, billId));
    await tx.delete(billItems).where(eq(billItems.billId, billId));
    await tx.delete(billParticipants).where(eq(billParticipants.billId, billId));
    await tx.delete(billCharges).where(eq(billCharges.billId, billId));
    await tx.delete(billDiscounts).where(eq(billDiscounts.billId, billId));
    await tx.delete(billEvents).where(eq(billEvents.billId, billId));
    await tx.delete(billVersions).where(eq(billVersions.billId, billId));
    await tx.update(receiptExtractions).set({ billId: null }).where(eq(receiptExtractions.billId, billId));
    await tx.delete(bills).where(eq(bills.id, billId));
  });
  emitToBill(billId, 'bill:updated', { billId, version: -1 });
}
