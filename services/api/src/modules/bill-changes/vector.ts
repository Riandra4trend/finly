// A user's "bill posting vector" (DATA_MODEL 5.2 row 7): per account, the sum
// of the lines of that user's counted bill entries (publish rows 1, 2, 10 and
// earlier row 7 adjustments, with their reversals), excluding settlement,
// forgiveness and simplification entries. Edits post the difference between
// the vector the new version implies and this one.
import { journalEntries, journalLines } from '@finly/db';
import {
  mergeLines,
  type AccountRef,
  type CounterpartyRef,
  type LineDraft,
} from '@finly/domain';
import { and, asc, eq, inArray, isNotNull, isNull, ne } from 'drizzle-orm';
import type { DbOrTx } from '../../core/db.ts';
import { resolveAccountRef } from '../../core/ledger.ts';

export type EntryRow = typeof journalEntries.$inferSelect;

/** The user's entries that make up the bill vector (posted or reversed; reversals included). */
export async function billVectorEntries(tx: DbOrTx, userId: string, billId: string): Promise<EntryRow[]> {
  return tx
    .select()
    .from(journalEntries)
    .where(
      and(
        eq(journalEntries.ownerUserId, userId),
        eq(journalEntries.billId, billId),
        eq(journalEntries.source, 'split_bill'),
        isNotNull(journalEntries.postedAt),
        isNull(journalEntries.obligationId),
        isNull(journalEntries.settlementId),
        isNull(journalEntries.debtSimplificationId),
        ne(journalEntries.kind, 'reclassification'),
      ),
    )
    .orderBy(asc(journalEntries.createdAt));
}

/** Entries of the vector that still count and can be reversed (not void, not themselves reversals). */
export function reversibleEntries(entries: readonly EntryRow[]): EntryRow[] {
  return entries.filter((e) => e.status === 'posted' && e.kind !== 'reversal');
}

/** The vector as merged account-id lines. */
export async function vectorOf(tx: DbOrTx, entries: readonly EntryRow[]): Promise<LineDraft[]> {
  if (entries.length === 0) return [];
  const rows = await tx
    .select({ accountId: journalLines.ledgerAccountId, amountMinor: journalLines.amountMinor, currency: journalLines.currency })
    .from(journalLines)
    .where(inArray(journalLines.journalEntryId, entries.map((e) => e.id)));
  return mergeLines(rows.map((r) => ({ account: { kind: 'account', accountId: r.accountId }, amountMinor: r.amountMinor, currency: r.currency })));
}

/** Resolves symbolic lines to the user's account ids (creating accounts on first use) and merges them. */
export async function resolveLines(tx: DbOrTx, userId: string, lines: readonly LineDraft[]): Promise<LineDraft[]> {
  const out: LineDraft[] = [];
  for (const l of lines) {
    const accountId = await resolveAccountRef(tx, userId, l.account, l.currency);
    out.push({ account: { kind: 'account', accountId }, amountMinor: l.amountMinor, currency: l.currency });
  }
  return mergeLines(out);
}

export interface VectorObligation {
  debtorParticipantId: string | null;
  debtorUserId: string | null;
  creditorParticipantId: string | null;
  creditorUserId: string | null;
  amountMinor: number;
}

export interface VectorInput {
  /** The user's participant id on the bill (null: not a participant any more). */
  participantId: string | null;
  currency: string;
  /** Own expense S + D + r (0 when not a participant). */
  expenseMinor: number;
  expenseAccount: AccountRef;
  /** Payer with a paying account: the amount credited P = A + r. */
  paid: { accountId: string; amountMinor: number } | null;
  /** Every obligation of the bill that still carries value (open, disputed, paid, forgiven, simplified), plus virtual guest refunds. */
  obligations: readonly VectorObligation[];
  counterpartyOf: (participantId: string | null, userId: string | null) => CounterpartyRef | null;
}

/**
 * The symbolic vector the current version implies for one user: Dr expense,
 * Cr paying account, Dr Rcv[debtor] per obligation owed to them, Cr
 * Pay[creditor] per obligation they owe. Balanced by construction when the
 * obligations net to the user's plan position.
 */
export function targetVector(input: VectorInput): LineDraft[] {
  const cur = input.currency;
  const lines: LineDraft[] = [];
  if (input.expenseMinor !== 0) lines.push({ account: input.expenseAccount, amountMinor: input.expenseMinor, currency: cur });
  if (input.paid && input.paid.amountMinor !== 0) lines.push({ account: { kind: 'account', accountId: input.paid.accountId }, amountMinor: -input.paid.amountMinor, currency: cur });
  if (input.participantId) {
    for (const o of input.obligations) {
      if (o.amountMinor === 0) continue;
      if (o.creditorParticipantId === input.participantId) {
        const debtor = input.counterpartyOf(o.debtorParticipantId, o.debtorUserId);
        if (debtor) lines.push({ account: { kind: 'receivable', counterparty: debtor }, amountMinor: o.amountMinor, currency: cur });
      } else if (o.debtorParticipantId === input.participantId) {
        const creditor = input.counterpartyOf(o.creditorParticipantId, o.creditorUserId);
        if (creditor) lines.push({ account: { kind: 'payable', counterparty: creditor }, amountMinor: -o.amountMinor, currency: cur });
      }
    }
  }
  return lines;
}
