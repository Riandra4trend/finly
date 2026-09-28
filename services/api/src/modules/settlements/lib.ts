// Obligation loading, authorization and the pay-sheet read model (F4, F5
// "other methods", F6 masked methods, F8 settlement rows).
import {
  billDisputes,
  billItems,
  billParticipants,
  bills,
  billShares,
  captureCandidates,
  circles,
  journalEntries,
  ledgerAccounts,
  obligationNudges,
  obligations,
  settlements,
  users,
} from '@finly/db';
import type { CounterpartyRef } from '@finly/domain';
import type { ObligationDetail, ObligationStatus, SettlementMethod } from '@finly/validation';
import { and, asc, desc, eq, inArray, isNull, notInArray, sql } from 'drizzle-orm';
import { db, type DbOrTx } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { signedFileUrl } from '../../core/files.ts';
import { visiblePaymentMethods } from '../../core/payment-visibility.ts';
import { publicProfiles } from '../../core/users.ts';
import { acknowledgedVersions, changedRecently } from '../payment-methods/lib.ts';

export type ObligationRow = typeof obligations.$inferSelect;
export type BillRow = typeof bills.$inferSelect;
export type SettlementRow = typeof settlements.$inferSelect;

/** "Ingatkan" at most once per 12 hours per obligation (F4). */
export const NUDGE_INTERVAL_MS = 12 * 3_600_000;

/** Ledger subtypes a person pays from or receives into. */
export const MONEY_SUBTYPES = ['bank', 'ewallet', 'cash', 'credit_card', 'paylater', 'emoney_card'] as const;

export type Role = 'debtor' | 'creditor';

/** Loads an obligation the viewer is a party to; 404 otherwise (never reveals existence). */
export async function loadForParty(viewerId: string, obligationId: string, executor: DbOrTx = db): Promise<{ ob: ObligationRow; role: Role }> {
  const [ob] = await executor.select().from(obligations).where(eq(obligations.id, obligationId)).limit(1);
  if (!ob) throw errors.notFound('obligation_not_found');
  if (ob.creditorUserId === viewerId) return { ob, role: 'creditor' };
  if (ob.debtorUserId === viewerId) return { ob, role: 'debtor' };
  throw errors.notFound('obligation_not_found');
}

export async function loadBill(billId: string | null, executor: DbOrTx = db): Promise<BillRow | null> {
  if (!billId) return null;
  const [bill] = await executor.select().from(bills).where(eq(bills.id, billId)).limit(1);
  return bill ?? null;
}

export async function displayName(userId: string, executor: DbOrTx = db): Promise<string> {
  const [u] = await executor.select({ displayName: users.displayName, username: users.username }).from(users).where(eq(users.id, userId)).limit(1);
  return u?.displayName ?? u?.username ?? 'Teman';
}

export async function guestName(participantId: string | null, executor: DbOrTx = db): Promise<string> {
  if (!participantId) return 'Tamu';
  const [p] = await executor.select({ guestName: billParticipants.guestName }).from(billParticipants).where(eq(billParticipants.id, participantId)).limit(1);
  return p?.guestName ?? 'Tamu';
}

/** The debtor as a counterparty in the creditor's books (matches the bill-publish receivable). */
export async function debtorRef(ob: ObligationRow, executor: DbOrTx = db): Promise<CounterpartyRef> {
  if (ob.debtorUserId) return { userId: ob.debtorUserId, name: await displayName(ob.debtorUserId, executor) };
  if (!ob.debtorParticipantId) throw errors.unprocessable('obligation_has_no_debtor');
  return { guestParticipantId: ob.debtorParticipantId, name: await guestName(ob.debtorParticipantId, executor) };
}

export async function circleIdOf(ob: ObligationRow, bill: BillRow | null): Promise<string | null> {
  return ob.circleId ?? bill?.circleId ?? null;
}

/** The viewer's own money accounts (not archived, not system accounts). */
export async function moneyAccounts(userId: string, executor: DbOrTx = db): Promise<{ id: string; name: string; subtype: string }[]> {
  const rows = await executor
    .select({ id: ledgerAccounts.id, name: ledgerAccounts.name, subtype: ledgerAccounts.subtype })
    .from(ledgerAccounts)
    .where(
      and(
        eq(ledgerAccounts.ownerUserId, userId),
        inArray(ledgerAccounts.subtype, [...MONEY_SUBTYPES]),
        eq(ledgerAccounts.isSystem, false),
        isNull(ledgerAccounts.archivedAt),
      ),
    )
    .orderBy(asc(ledgerAccounts.sortOrder), asc(ledgerAccounts.createdAt));
  return rows.map((r) => ({ id: r.id, name: r.name ?? r.subtype, subtype: r.subtype }));
}

function preferredSubtype(method: SettlementMethod): string {
  if (method === 'cash') return 'cash';
  if (method === 'ewallet') return 'ewallet';
  return 'bank';
}

/**
 * Resolves the account a user paid from or received into: the given one (must
 * be their own money account), else the first of the preferred subtype, else
 * any money account, else a new "Tunai" cash account (only when `create`).
 */
export async function resolveMoneyAccount(
  tx: DbOrTx,
  userId: string,
  requested: string | undefined,
  method: SettlementMethod,
  options: { create: boolean },
): Promise<string | null> {
  const accounts = await moneyAccounts(userId, tx);
  if (requested) {
    if (!accounts.some((a) => a.id === requested)) throw errors.unprocessable('invalid_account');
    return requested;
  }
  const preferred = accounts.find((a) => a.subtype === preferredSubtype(method)) ?? accounts[0];
  if (preferred) return preferred.id;
  if (!options.create) return null;
  const [row] = await tx.insert(ledgerAccounts).values({ ownerUserId: userId, type: 'asset', subtype: 'cash', name: 'Tunai' }).returning({ id: ledgerAccounts.id });
  if (!row) throw new Error('account insert failed');
  return row.id;
}

/** Whether a journal entry with this idempotency key exists for the owner (and is not void). */
export async function entryByKey(tx: DbOrTx, ownerUserId: string, key: string): Promise<{ id: string; status: string } | null> {
  const [row] = await tx
    .select({ id: journalEntries.id, status: journalEntries.status })
    .from(journalEntries)
    .where(and(eq(journalEntries.ownerUserId, ownerUserId), eq(journalEntries.idempotencyKey, key)))
    .limit(1);
  return row ?? null;
}

/** Settles the bill when no obligation is outstanding any more. */
export async function settleBillIfDone(tx: DbOrTx, billId: string | null): Promise<boolean> {
  if (!billId) return false;
  const [open] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(obligations)
    .where(and(eq(obligations.billId, billId), notInArray(obligations.status, ['confirmed', 'forgiven', 'cancelled'] satisfies ObligationStatus[])));
  if ((open?.n ?? 0) > 0) return false;
  const now = new Date();
  const updated = await tx
    .update(bills)
    .set({ status: 'settled', settledAt: now })
    .where(and(eq(bills.id, billId), eq(bills.status, 'published')))
    .returning({ id: bills.id });
  return updated.length > 0;
}

/** The latest open dispute rows of an obligation. */
export async function openDisputes(tx: DbOrTx, obligationId: string) {
  return tx.select().from(billDisputes).where(and(eq(billDisputes.obligationId, obligationId), eq(billDisputes.status, 'open')));
}

/** Pending capture candidates of the creditor whose settlement-match suggestion points at this obligation. */
export async function matchedCandidates(creditorId: string, obligationId: string | null, executor: DbOrTx = db) {
  const conditions = [
    eq(captureCandidates.userId, creditorId),
    eq(captureCandidates.status, 'pending'),
    eq(captureCandidates.direction, 'in'),
    sql`${captureCandidates.suggestion}->>'type' = 'settlement_match'`,
  ];
  if (obligationId) conditions.push(sql`${captureCandidates.suggestion}->>'obligationId' = ${obligationId}`);
  return executor
    .select({
      id: captureCandidates.id,
      amountMinor: captureCandidates.amountMinor,
      occurredAt: captureCandidates.occurredAt,
      ledgerAccountId: captureCandidates.ledgerAccountId,
      suggestion: captureCandidates.suggestion,
      accountName: ledgerAccounts.name,
    })
    .from(captureCandidates)
    .leftJoin(ledgerAccounts, eq(ledgerAccounts.id, captureCandidates.ledgerAccountId))
    .where(and(...conditions))
    .orderBy(desc(captureCandidates.occurredAt));
}

/** The pay-sheet / payer-actions read model for one party of an obligation. */
export async function obligationDetail(viewerId: string, obligationId: string): Promise<ObligationDetail> {
  const { ob, role } = await loadForParty(viewerId, obligationId);
  const bill = await loadBill(ob.billId);
  const circleId = await circleIdOf(ob, bill);
  const [circle] = circleId ? await db.select({ name: circles.name }).from(circles).where(eq(circles.id, circleId)).limit(1) : [];

  const profileIds = [ob.creditorUserId, ...(ob.debtorUserId ? [ob.debtorUserId] : [])];
  const profiles = await publicProfiles(profileIds);
  const creditor = profiles.get(ob.creditorUserId) ?? { id: ob.creditorUserId, displayName: 'Teman', username: null, avatarUrl: null };
  const debtorProfile = ob.debtorUserId ? profiles.get(ob.debtorUserId) : undefined;
  const debtor = debtorProfile
    ? { userId: debtorProfile.id, displayName: debtorProfile.displayName, username: debtorProfile.username, avatarUrl: debtorProfile.avatarUrl, isGuest: false }
    : { userId: null, displayName: await guestName(ob.debtorParticipantId), username: null, avatarUrl: null, isGuest: true };

  // The debtor's share of the published version ("kenapa segini?").
  let share: ObligationDetail['share'] = null;
  if (bill && ob.debtorParticipantId) {
    const version = ob.billVersion ?? bill.publishedVersion;
    const [row] = await db
      .select()
      .from(billShares)
      .where(and(eq(billShares.billId, bill.id), eq(billShares.participantId, ob.debtorParticipantId), eq(billShares.version, version)))
      .limit(1);
    if (row) {
      share = {
        items: (row.breakdown.items ?? []).map((i) => ({ itemId: i.itemId, name: i.name, amountMinor: i.amountMinor })),
        itemsSubtotalMinor: row.itemsSubtotalMinor,
        discountMinor: row.discountMinor,
        chargesMinor: row.chargesMinor,
        roundingMinor: row.roundingMinor,
        totalMinor: row.totalMinor,
      };
    }
  }
  const items = bill ? await db.select({ id: billItems.id, name: billItems.name }).from(billItems).where(eq(billItems.billId, bill.id)).orderBy(asc(billItems.position)) : [];

  // The creditor's methods shared with the bill's circle; the debtor sees them masked.
  const methods = circleId ? await visiblePaymentMethods(viewerId, ob.creditorUserId, { circleId }) : [];
  const recent = methods.filter((m) => changedRecently(m.detailsChangedAt));
  const acks = role === 'debtor' ? await acknowledgedVersions(viewerId, recent.map((m) => m.id)) : new Set<string>();
  const changeWarnings =
    role === 'debtor'
      ? recent.map((m) => ({ paymentMethodId: m.id, version: m.version, changedAt: m.detailsChangedAt ?? new Date().toISOString(), acknowledged: acks.has(`${m.id}:${m.version}`) }))
      : [];

  const settlementRows = await db.select().from(settlements).where(eq(settlements.obligationId, ob.id)).orderBy(asc(settlements.createdAt));
  const disputes = await db
    .select({ d: billDisputes, itemName: billItems.name })
    .from(billDisputes)
    .leftJoin(billItems, eq(billItems.id, billDisputes.itemId))
    .where(eq(billDisputes.obligationId, ob.id))
    .orderBy(asc(billDisputes.createdAt));
  const [infoRequest] = await db
    .select({ createdAt: obligationNudges.createdAt })
    .from(obligationNudges)
    .where(and(eq(obligationNudges.obligationId, ob.id), eq(obligationNudges.kind, 'payment_info_request')))
    .orderBy(desc(obligationNudges.createdAt))
    .limit(1);

  // Row 4a: the payer confirmed before the debtor marked it; the debtor picks the source account.
  let needsSourceAccount = false;
  if (role === 'debtor' && ob.status === 'confirmed') {
    for (const s of settlementRows.filter((x) => x.status === 'confirmed' && !x.markedAt)) {
      if (!(await entryByKey(db, viewerId, `settlement.marked:${s.id}:1:${viewerId}`))) needsSourceAccount = true;
    }
  }

  let matchSuggestion: ObligationDetail['matchSuggestion'] = null;
  if (role === 'creditor' && (ob.status === 'open' || ob.status === 'marked_paid')) {
    const [m] = await matchedCandidates(viewerId, ob.id);
    if (m) matchSuggestion = { captureCandidateId: m.id, amountMinor: m.amountMinor, occurredAt: m.occurredAt.toISOString(), accountName: m.accountName, accountId: m.ledgerAccountId };
  }

  const now = Date.now();
  const nextNudge = ob.lastNudgedAt ? ob.lastNudgedAt.getTime() + NUDGE_INTERVAL_MS : null;
  const open = ob.status === 'open' || ob.status === 'disputed';
  const isDebtor = role === 'debtor';
  const isCreditor = role === 'creditor';

  return {
    id: ob.id,
    status: ob.status,
    amountMinor: ob.amountMinor,
    currency: ob.currency,
    dueOn: ob.dueOn ?? bill?.dueOn ?? null,
    createdAt: ob.createdAt.toISOString(),
    role,
    bill: bill
      ? {
          id: bill.id,
          title: bill.title,
          occurredAt: bill.occurredAt.toISOString(),
          circleId: bill.circleId,
          circleName: circle?.name ?? null,
          receiptUrl: bill.receiptFileId ? signedFileUrl(bill.receiptFileId, 600) : null,
          creatorId: bill.creatorId,
        }
      : null,
    debtor,
    creditor,
    share,
    items,
    methods,
    changeWarnings,
    settlements: settlementRows.map((s) => ({
      id: s.id,
      method: s.method,
      status: s.status,
      amountMinor: s.amountMinor,
      feeMinor: s.feeMinor,
      currency: s.currency,
      occurredAt: s.occurredAt.toISOString(),
      markedAt: s.markedAt?.toISOString() ?? null,
      confirmedAt: s.confirmedAt?.toISOString() ?? null,
      rejectedAt: s.rejectedAt?.toISOString() ?? null,
      reference: s.reference,
      note: s.note,
      proofUrl: s.proofFileId ? signedFileUrl(s.proofFileId, 600) : null,
      destination: s.destination ? { kind: s.destination.kind, providerName: s.destination.providerName, last4: s.destination.last4 } : null,
    })),
    disputes: disputes.map(({ d, itemName }) => ({ id: d.id, comment: d.comment, itemName, status: d.status, createdBy: d.createdBy, createdAt: d.createdAt.toISOString() })),
    lastNudgedAt: ob.lastNudgedAt?.toISOString() ?? null,
    nextNudgeAt: nextNudge && nextNudge > now ? new Date(nextNudge).toISOString() : null,
    paymentInfoRequestedAt: infoRequest?.createdAt.toISOString() ?? null,
    needsSourceAccount,
    matchSuggestion,
    myAccounts: await moneyAccounts(viewerId),
    actions: {
      markPaid: isDebtor && open,
      dispute: isDebtor && ob.status === 'open' && Boolean(bill),
      requestPaymentInfo: isDebtor && open && methods.length === 0,
      acknowledgePayment: needsSourceAccount,
      confirm: isCreditor && (ob.status === 'open' || ob.status === 'marked_paid'),
      cash: isCreditor && open,
      traktir: isCreditor && open,
      nudge: isCreditor && open && Boolean(ob.debtorUserId) && !(nextNudge && nextNudge > now),
      rejectMark: isCreditor && ob.status === 'marked_paid',
      rejectDispute: isCreditor && ob.status === 'disputed',
      edit: Boolean(bill && bill.creatorId === viewerId && bill.status === 'published' && ob.status !== 'confirmed' && ob.status !== 'forgiven'),
    },
  };
}
