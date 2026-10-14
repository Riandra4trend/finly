// Edits after publishing (F3 step 9, F8 "Bill edited", DATA_MODEL 5.2 row 7).
//
// The creator sends the whole new draft with a reason. In one transaction:
// the bill's children are updated in place (participants are never deleted:
// people taken off the bill become "removed"), the split is recomputed, a new
// published version with its shares is stored, obligations are reconciled
// and every affected user's ledger gets one adjustment entry with the
// differences only.
//
// Obligations per pair of participants: the new settlement plan gives the
// target; obligations whose value already stands (marked paid, confirmed,
// forgiven, or moved into circle balances by simplification) keep their
// amount, and the rest of the target is carried by one open obligation
// (updated in place when possible, else superseded and reissued). When
// something already stands, the new obligation is a `bill_adjustment`, which
// may run from the payer back to the participant (a refund). A refund owed to
// a guest cannot be an obligation (guests have no account): it stays in the
// payer's books as a payable to that guest. The circle, currency, receipt and
// "Split tagihan ini" source never change after publishing.
import {
  billCharges,
  billDiscounts,
  billDisputes,
  billEvents,
  billItems,
  billParticipants,
  billPayers,
  bills,
  billShares,
  billVersions,
  itemAssignments,
  obligations,
} from '@finly/db';
import {
  billAdjustmentEntry,
  billSettlementPlan,
  categoryRef,
  SEN_PER_RUPIAH,
  type BillRef,
  type LineDraft,
  type ParticipantShare,
} from '@finly/domain';
import type { BillChangeResult, BillEditInput, TProblemCode } from '@finly/validation';
import { and, eq, inArray } from 'drizzle-orm';
import { areFriends, circleRole, isBlockedEitherWay } from '../../core/access.ts';
import { activity } from '../../core/activity.ts';
import { db, type Tx } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { findCategory, postEntry, reverseEntry } from '../../core/ledger.ts';
import { notify } from '../../core/notify.ts';
import { assertPayingAccount } from '../bills/draft.ts';
import { graphToDraft, loadBillGraph, payableTarget, splitOfGraph, type ObligationRow, type PayerRow } from '../bills/graph.ts';
import { sealGuestPhone } from '../guests/phone.ts';
import { announceChange, assertCreator, billObligations, categoryFor, counterpartyResolver, isLocked, namesOf } from './shared.ts';
import { billVectorEntries, resolveLines, reversibleEntries, targetVector, vectorOf, type VectorObligation } from './vector.ts';

function assertUnique(ids: readonly string[], code: TProblemCode): void {
  if (new Set(ids).size !== ids.length) throw errors.unprocessable(code);
}

function pairKey(x: string, y: string): { key: string; sign: 1 | -1 } {
  return x < y ? { key: `${x}|${y}`, sign: 1 } : { key: `${y}|${x}`, sign: -1 };
}

/** Sen of a captured payment that the creator absorbs (ADR-007), as at publish. */
function remainderOf(payer: PayerRow | undefined, isCreator: boolean): number {
  if (!payer || !isCreator || payer.capturedPrincipalMinor == null) return 0;
  const r = payer.capturedPrincipalMinor - payer.amountPaidMinor;
  return r > 0 && r < SEN_PER_RUPIAH ? r : 0;
}

interface EditOutcome extends BillChangeResult {
  userIds: string[];
  circleId: string | null;
}

export async function editBill(userId: string, billId: string, input: BillEditInput): Promise<BillChangeResult> {
  const outcome = await db.transaction((tx) => applyEdit(tx, userId, billId, input));
  announceChange(billId, outcome.version, outcome.userIds, outcome.circleId);
  return { billId: outcome.billId, version: outcome.version, publishedVersion: outcome.publishedVersion, status: outcome.status };
}

async function applyEdit(tx: Tx, userId: string, billId: string, input: BillEditInput): Promise<EditOutcome> {
  const g = await loadBillGraph(tx, billId);
  if (!g) throw errors.notFound('bill_not_found');
  const { bill } = g;
  await assertCreator(tx, userId, bill);
  if (bill.status === 'draft') throw errors.conflict('bill_is_draft');
  if (bill.status === 'void') throw errors.conflict('bill_void');
  const draft = input.draft;
  if (draft.expectedVersion !== bill.version) throw errors.conflict('version_conflict', undefined, { currentVersion: bill.version });
  if (draft.currency !== bill.currency) throw errors.unprocessable('currency_change_not_allowed');
  const category = await findCategory(tx, userId, { categoryCode: draft.categoryCode });
  if (category.kind !== 'expense') throw errors.unprocessable('category_not_expense');

  // --- Participants: same identity for existing ids; a user already on the bill keeps their participant row.
  const existingById = new Map(g.participants.map((p) => [p.id, p]));
  const existingByUser = new Map(g.participants.filter((p) => p.userId).map((p) => [p.userId as string, p]));
  const remap = new Map<string, string>();
  for (const p of draft.participants) {
    const byUser = p.userId ? existingByUser.get(p.userId) : undefined;
    if (byUser && byUser.id !== p.id) remap.set(p.id, byUser.id);
  }
  const mapId = (id: string): string => remap.get(id) ?? id;
  const participants = draft.participants.map((p) => ({ ...p, id: mapId(p.id) }));
  if (!participants.some((p) => p.userId === userId)) throw errors.unprocessable('creator_must_participate');
  assertUnique(participants.map((p) => p.id), 'duplicate_participant');
  assertUnique(participants.flatMap((p) => (p.userId ? [p.userId] : [])), 'duplicate_participant');
  for (const p of participants) {
    const existing = existingById.get(p.id);
    if (existing && (existing.userId ?? null) !== (p.userId ?? null)) throw errors.unprocessable('participant_identity_changed');
  }
  const newIds = participants.filter((p) => !existingById.has(p.id)).map((p) => p.id);
  if (newIds.length > 0) {
    const taken = await tx.select({ id: billParticipants.id }).from(billParticipants).where(inArray(billParticipants.id, newIds)).limit(1);
    if (taken.length > 0) throw errors.unprocessable('duplicate_participant');
  }
  for (const p of participants) {
    if (!p.userId || p.userId === userId || existingByUser.has(p.userId)) continue;
    const allowed = (bill.circleId && (await circleRole(p.userId, bill.circleId, tx))) || (await areFriends(userId, p.userId, tx));
    if (!allowed || (await isBlockedEitherWay(userId, p.userId, tx))) throw errors.unprocessable('participant_not_allowed');
  }
  const participantIds = new Set(participants.map((p) => p.id));
  const userParticipantIds = new Set(participants.filter((p) => p.userId).map((p) => p.id));

  // --- Items, charges, discounts.
  const items = draft.items.map((i) => ({ ...i, assignments: i.assignments.map((a) => ({ ...a, participantId: mapId(a.participantId) })) }));
  assertUnique(items.map((i) => i.id), 'duplicate_item');
  assertUnique(draft.charges.map((c) => c.id), 'duplicate_charge');
  assertUnique(draft.discounts.map((d) => d.id), 'duplicate_discount');
  for (const item of items) {
    assertUnique(item.assignments.map((a) => a.participantId), 'duplicate_assignment');
    if (item.assignments.some((a) => !participantIds.has(a.participantId))) throw errors.unprocessable('unknown_participant');
  }
  const existingItemIds = new Set(g.items.map((i) => i.id));
  const newItemIds = items.filter((i) => !existingItemIds.has(i.id)).map((i) => i.id);
  if (newItemIds.length > 0) {
    const taken = await tx.select({ id: billItems.id }).from(billItems).where(inArray(billItems.id, newItemIds)).limit(1);
    if (taken.length > 0) throw errors.unprocessable('duplicate_item');
  }

  // --- Payers: users only; the creator sets their own paying account, other payers keep theirs.
  const payersInput = draft.payers.map((p) => ({ ...p, participantId: mapId(p.participantId) }));
  assertUnique(payersInput.map((p) => p.participantId), 'duplicate_payer');
  const creatorParticipant = participants.find((p) => p.userId === userId);
  const payerRows: (typeof billPayers.$inferInsert)[] = [];
  for (const p of payersInput) {
    if (!participantIds.has(p.participantId)) throw errors.unprocessable('unknown_participant');
    if (!userParticipantIds.has(p.participantId)) throw errors.unprocessable('guest_cannot_pay');
    const previous = g.payers.find((e) => e.participantId === p.participantId);
    let ledgerAccountId: string | null;
    if (p.participantId === creatorParticipant?.id) {
      ledgerAccountId = p.ledgerAccountId ?? previous?.ledgerAccountId ?? null;
      if (ledgerAccountId) await assertPayingAccount(tx, userId, ledgerAccountId);
    } else {
      ledgerAccountId = previous?.ledgerAccountId ?? null;
    }
    const sameAccount = previous && previous.ledgerAccountId === ledgerAccountId;
    payerRows.push({
      billId,
      participantId: p.participantId,
      amountPaidMinor: p.amountPaidMinor,
      ledgerAccountId,
      capturedPrincipalMinor: sameAccount ? previous.capturedPrincipalMinor : null,
    });
  }

  // --- Apply: participants in place.
  const now = new Date();
  for (const [position, p] of participants.entries()) {
    const values = {
      position,
      guestName: p.userId ? null : (p.guestName ?? null),
      guestPhone: p.userId ? null : sealGuestPhone(p.guestPhone),
      weight: p.weight,
      customAmountMinor: p.customAmountMinor ?? null,
      percentageBps: p.percentageBps ?? null,
      status: 'active' as const,
      declinedAt: null,
    };
    if (existingById.has(p.id)) await tx.update(billParticipants).set(values).where(eq(billParticipants.id, p.id));
    else await tx.insert(billParticipants).values({ id: p.id, billId, userId: p.userId ?? null, ...values });
  }
  // Positions must stay unique: people taken off the bill go after the active ones.
  let position = participants.length;
  for (const p of g.participants) {
    if (participantIds.has(p.id)) continue;
    await tx
      .update(billParticipants)
      .set({ position: position++, status: p.status === 'active' ? 'removed' : p.status })
      .where(eq(billParticipants.id, p.id));
  }

  // Items in place (disputes may point at a removed line).
  await tx.delete(itemAssignments).where(eq(itemAssignments.billId, billId));
  const keptItemIds = new Set(items.map((i) => i.id));
  const removedItemIds = g.items.filter((i) => !keptItemIds.has(i.id)).map((i) => i.id);
  if (removedItemIds.length > 0) {
    await tx.update(billDisputes).set({ itemId: null }).where(inArray(billDisputes.itemId, removedItemIds));
    await tx.delete(billItems).where(inArray(billItems.id, removedItemIds));
  }
  for (const [pos, i] of items.entries()) {
    const values = {
      position: pos,
      name: i.name,
      qty: i.qty,
      unitPriceMinor: i.unitPriceMinor,
      lineTotalMinor: i.lineTotalMinor ?? null,
      discountMinor: i.discountMinor ?? null,
      taxInclusive: i.taxInclusive,
      bbox: i.bbox ?? null,
    };
    if (existingItemIds.has(i.id)) await tx.update(billItems).set(values).where(eq(billItems.id, i.id));
    else await tx.insert(billItems).values({ id: i.id, billId, ...values });
  }
  const assignments = items.flatMap((i) => i.assignments.map((a) => ({ billId, itemId: i.id, participantId: a.participantId, weight: a.weight })));
  if (assignments.length > 0) await tx.insert(itemAssignments).values(assignments);

  await tx.delete(billCharges).where(eq(billCharges.billId, billId));
  await tx.delete(billDiscounts).where(eq(billDiscounts.billId, billId));
  if (draft.charges.length > 0) {
    await tx.insert(billCharges).values(
      draft.charges.map((c, pos) => ({
        billId,
        position: pos,
        kind: c.kind,
        label: c.label ?? null,
        rateBps: c.rateBps ?? null,
        amountMinor: c.amountMinor ?? null,
        base: c.base,
      })),
    );
  }
  if (draft.discounts.length > 0) {
    await tx.insert(billDiscounts).values(
      draft.discounts.map((d, pos) => ({ billId, position: pos, label: d.label ?? null, amountMinor: d.amountMinor ?? null, rateBps: d.rateBps ?? null })),
    );
  }
  await tx.delete(billPayers).where(eq(billPayers.billId, billId));
  if (payerRows.length > 0) await tx.insert(billPayers).values(payerRows);

  const occurredAt = new Date(draft.occurredAt);
  const dueOn = input.dueOn !== undefined ? input.dueOn : bill.dueOn;
  await tx
    .update(bills)
    .set({
      title: draft.title,
      merchant: draft.merchant ?? null,
      occurredAt,
      categoryCode: draft.categoryCode,
      splitMode: draft.splitMode,
      roundingUnitMinor: draft.roundingUnitMinor,
      printedTotalMinor: draft.printedTotalMinor ?? null,
      isDifferenceAccepted: draft.acceptDifference,
      splitRemainderEqually: draft.splitRemainderEqually,
      note: draft.note ?? null,
      dueOn: dueOn ?? null,
    })
    .where(eq(bills.id, billId));

  // --- Recompute and validate like publishing.
  const g2 = await loadBillGraph(tx, billId);
  if (!g2) throw errors.notFound('bill_not_found');
  const active = g2.participants.filter((p) => p.status === 'active');
  if (active.length < 2) throw errors.unprocessable('bill_needs_participants');
  const split = splitOfGraph(g2);
  const blocking = split.issues.filter((i) => i.blocking);
  if (blocking.length > 0) throw errors.unprocessable('split_not_ready', undefined, { issues: blocking.map((i) => i.code) });
  if (split.totalMinor <= 0) throw errors.unprocessable('bill_total_zero');
  if (split.differenceMinor !== 0 && !g2.bill.isDifferenceAccepted) throw errors.unprocessable('total_mismatch_not_accepted');
  const target = payableTarget(split, g2.bill.isDifferenceAccepted);
  let payers = g2.payers;
  if (payers.length === 0) {
    if (!creatorParticipant) throw errors.unprocessable('bill_needs_payer');
    const previous = g.payers.find((p) => p.participantId === creatorParticipant.id);
    const [row] = await tx
      .insert(billPayers)
      .values({ billId, participantId: creatorParticipant.id, amountPaidMinor: target, ledgerAccountId: previous?.ledgerAccountId ?? null })
      .returning();
    payers = row ? [row] : [];
  }
  const paid = payers.reduce((a, p) => a + p.amountPaidMinor, 0);
  if (paid !== target) throw errors.unprocessable('payers_sum_mismatch', undefined, { differenceMinor: target - paid });

  const newVersion = bill.publishedVersion + 1;
  await tx.insert(billShares).values(
    split.shares.map((s) => ({
      billId,
      version: newVersion,
      participantId: s.participantId,
      itemsSubtotalMinor: s.itemsSubtotalMinor,
      discountMinor: s.discountMinor,
      chargesMinor: s.chargesMinor,
      roundingMinor: s.roundingMinor,
      totalMinor: s.totalMinor,
      breakdown: s as ParticipantShare,
    })),
  );
  const shares = split.shares.map((s) => ({ participantId: s.participantId, totalMinor: s.totalMinor }));
  const plan = billSettlementPlan(
    shares,
    payers.map((p) => ({ participantId: p.participantId, amountPaidMinor: p.amountPaidMinor })),
  );

  // --- Obligations per pair.
  const byId = new Map(g2.participants.map((p) => [p.id, p]));
  const existing = await billObligations(tx, billId);
  const targetByPair = new Map<string, number>();
  for (const t of plan.obligations) {
    const { key, sign } = pairKey(t.fromId, t.toId);
    targetByPair.set(key, (targetByPair.get(key) ?? 0) + sign * t.amountMinor);
  }
  const lockedByPair = new Map<string, number>();
  const lockedCount = new Map<string, number>();
  const openByPair = new Map<string, ObligationRow[]>();
  const effective: VectorObligation[] = [];
  for (const o of existing) {
    if (!o.debtorParticipantId || !o.creditorParticipantId) continue;
    const { key, sign } = pairKey(o.debtorParticipantId, o.creditorParticipantId);
    if (isLocked(o)) {
      lockedByPair.set(key, (lockedByPair.get(key) ?? 0) + sign * o.amountMinor);
      lockedCount.set(key, (lockedCount.get(key) ?? 0) + 1);
      effective.push(o);
    } else if (o.status === 'open' || o.status === 'disputed') {
      openByPair.set(key, [...(openByPair.get(key) ?? []), o]);
    }
  }
  const supersede = async (rows: readonly ObligationRow[]) => {
    for (const o of rows) {
      await tx.update(obligations).set({ status: 'cancelled', cancelReason: 'superseded', version: o.version + 1 }).where(eq(obligations.id, o.id));
    }
  };
  const adjustmentDebtors: { userId: string; obligationId: string }[] = [];
  const obligationUsers = new Set<string>();
  const pairs = new Set([...targetByPair.keys(), ...lockedByPair.keys(), ...openByPair.keys()]);
  for (const key of [...pairs].sort()) {
    const [a, b] = key.split('|') as [string, string];
    const need = (targetByPair.get(key) ?? 0) - (lockedByPair.get(key) ?? 0);
    const open = openByPair.get(key) ?? [];
    if (need === 0) {
      await supersede(open);
      continue;
    }
    const fromId = need > 0 ? a : b;
    const toId = need > 0 ? b : a;
    const amount = Math.abs(need);
    const debtor = byId.get(fromId);
    const creditor = byId.get(toId);
    if (!debtor || !creditor) throw new Error('obligation references an unknown participant');
    if (!creditor.userId) {
      // A refund owed to a guest: kept as the payer's payable to that guest, no obligation row.
      await supersede(open);
      effective.push({ debtorParticipantId: fromId, debtorUserId: debtor.userId, creditorParticipantId: toId, creditorUserId: null, amountMinor: amount });
      continue;
    }
    const kind = (lockedCount.get(key) ?? 0) > 0 ? ('bill_adjustment' as const) : ('bill_share' as const);
    const same = open.find((o) => o.debtorParticipantId === fromId && o.creditorParticipantId === toId && o.kind === kind);
    if (debtor.userId) obligationUsers.add(debtor.userId);
    obligationUsers.add(creditor.userId);
    if (same) {
      await supersede(open.filter((o) => o.id !== same.id));
      const [updated] = await tx
        .update(obligations)
        .set({ amountMinor: amount, status: 'open', billVersion: newVersion, version: same.version + 1, dueOn: dueOn ?? same.dueOn, circleId: bill.circleId })
        .where(eq(obligations.id, same.id))
        .returning();
      if (updated) effective.push(updated);
      continue;
    }
    await supersede(open);
    const [created] = await tx
      .insert(obligations)
      .values({
        billId,
        circleId: bill.circleId,
        kind,
        debtorParticipantId: fromId,
        debtorUserId: debtor.userId,
        creditorUserId: creditor.userId,
        creditorParticipantId: toId,
        amountMinor: amount,
        currency: bill.currency,
        status: 'open',
        billVersion: newVersion,
        dueOn: dueOn ?? null,
      })
      .returning();
    if (!created) throw new Error('obligation insert failed');
    effective.push(created);
    if (kind === 'bill_adjustment' && debtor.userId) adjustmentDebtors.push({ userId: debtor.userId, obligationId: created.id });
  }

  // --- Ledger: one adjustment per affected user (differences only).
  const names = await namesOf(tx, g2.participants);
  const counterpartyOf = counterpartyResolver(g2.participants, names);
  const newBill = { ...g2.bill, publishedVersion: newVersion };
  const dateChanged = occurredAt.getTime() !== bill.occurredAt.getTime();
  const oldShares = await tx
    .select({ participantId: billShares.participantId, totalMinor: billShares.totalMinor })
    .from(billShares)
    .where(and(eq(billShares.billId, billId), eq(billShares.version, bill.publishedVersion)));
  const oldShareOf = new Map(oldShares.map((s) => [s.participantId, s.totalMinor]));
  const affected = new Set<string>(obligationUsers);
  const everyone = new Set<string>();
  for (const p of g2.participants) {
    if (!p.userId) continue;
    everyone.add(p.userId);
    const isActive = p.status === 'active';
    const newShare = isActive ? (split.shares.find((s) => s.participantId === p.id)?.totalMinor ?? 0) : 0;
    const before = existingById.get(p.id);
    const wasActive = before?.status === 'active';
    if (newShare !== (oldShareOf.get(p.id) ?? 0) || isActive !== wasActive) affected.add(p.userId);

    const payer = isActive ? payers.find((x) => x.participantId === p.id) : undefined;
    let entries = await billVectorEntries(tx, p.userId, billId);
    if (payer && !payer.ledgerAccountId && entries.length === 0) continue; // a payer whose entry still waits for an account
    if (dateChanged) {
      // A new date: reverse the old entries (dated as they were) and post the whole vector at the new date.
      for (const e of reversibleEntries(entries)) await reverseEntry(tx, p.userId, e.id, { description: `Tanggal diubah: ${g2.bill.title}`.slice(0, 200) });
      entries = await billVectorEntries(tx, p.userId, billId);
    }
    const before_ = await vectorOf(tx, entries);
    let after: LineDraft[] = [];
    if (!(payer && !payer.ledgerAccountId)) {
      const r = remainderOf(payer, p.userId === bill.creatorId);
      const code = categoryFor(p.userId, g2.bill);
      after = await resolveLines(
        tx,
        p.userId,
        targetVector({
          participantId: p.id,
          currency: bill.currency,
          expenseMinor: isActive ? newShare + (plan.payerDifference.get(p.id) ?? 0) + r : 0,
          expenseAccount: categoryRef({ categoryCode: code }),
          paid: payer?.ledgerAccountId ? { accountId: payer.ledgerAccountId, amountMinor: payer.amountPaidMinor + r } : null,
          obligations: effective,
          counterpartyOf,
        }),
      );
      const sum = after.reduce((acc, l) => acc + l.amountMinor, 0);
      if (sum !== 0) throw new Error('bill edit vector does not balance');
    }
    const ref: BillRef = {
      id: billId,
      version: newVersion,
      occurredAt: occurredAt.toISOString(),
      title: newBill.title,
      currency: bill.currency,
      merchant: newBill.merchant,
      categoryCode: categoryFor(p.userId, g2.bill),
    };
    const publishEntry = entries.find((e) => e.idempotencyKey.startsWith('bill.published:'));
    const adjustment = billAdjustmentEntry({ userId: p.userId, bill: ref, before: before_, after, adjustsEntryId: publishEntry?.id ?? null, createdByUserId: userId });
    if (adjustment) {
      await postEntry(tx, adjustment);
      affected.add(p.userId);
    }
  }

  // --- The bill row, version history, disputes, notifications, feed.
  const current = await billObligations(tx, billId);
  const outstanding = current.some((o) => o.status === 'open' || o.status === 'disputed' || o.status === 'marked_paid');
  const status = outstanding ? ('published' as const) : ('settled' as const);
  const [updated] = await tx
    .update(bills)
    .set({
      publishedVersion: newVersion,
      version: bill.version + 1,
      totalMinor: split.totalMinor,
      status,
      settledAt: status === 'settled' ? (bill.settledAt ?? now) : null,
    })
    .where(eq(bills.id, billId))
    .returning({ version: bills.version });
  await tx.insert(billVersions).values({
    billId,
    version: newVersion,
    snapshot: { draft: graphToDraft(g2), shares: split.shares, obligations: plan.obligations, totalMinor: split.totalMinor },
    reason: input.reason,
    createdBy: userId,
  });
  await tx.insert(billEvents).values({ billId, type: 'edited', actorId: userId, data: { version: newVersion, reason: input.reason } });
  await tx
    .update(billDisputes)
    .set({ status: 'resolved', resolvedBy: userId, resolvedAt: now })
    .where(and(eq(billDisputes.billId, billId), eq(billDisputes.status, 'open')));

  const creatorName = names.get(userId) ?? 'Teman';
  const others = [...affected].filter((id) => id !== userId);
  if (others.length > 0) {
    await notify(
      others,
      {
        type: 'bill.edited',
        title: 'Tagihan diubah',
        body: `${creatorName} mengubah "${g2.bill.title}". Alasan: ${input.reason}`.slice(0, 500),
        data: { billId, route: `/bills/${billId}` },
      },
      { tx },
    );
  }
  for (const a of adjustmentDebtors) {
    if (a.userId === userId) continue;
    await notify(
      [a.userId],
      {
        type: 'bill.adjustment',
        title: 'Ada selisih tagihan',
        body: `"${g2.bill.title}" diubah setelah kamu bayar. Cek selisihnya.`,
        data: { billId, obligationId: a.obligationId, route: `/settle/${a.obligationId}` },
      },
      { tx },
    );
  }
  if (bill.circleId) {
    await activity(
      bill.circleId,
      { type: 'bill.edited', actorId: userId, data: { billId, title: g2.bill.title, version: newVersion, totalMinor: split.totalMinor, currency: bill.currency, route: `/bills/${billId}` } },
      { tx },
    );
  }
  return {
    billId,
    version: updated?.version ?? bill.version + 1,
    publishedVersion: newVersion,
    status,
    userIds: [...everyone],
    circleId: bill.circleId,
  };
}
