// Ledger service: persists EntryDrafts from @finly/domain posting builders.
// postEntry resolves symbolic accounts (creating receivable, payable, category
// and opening-balance accounts on first use), asserts the balance, and is
// idempotent per (owner, idempotencyKey). The database also checks balance at
// commit and rejects edits of posted lines (packages/db/src/sql.ts).
import { categories, counterparties, journalEntries, journalLines, ledgerAccounts, users } from '@finly/db';
import {
  assertBalanced,
  CATEGORY,
  reversalEntry,
  type AccountRef,
  type CounterpartyRef,
  type EntryDraft,
  type JournalSource,
  type LineDraft,
} from '@finly/domain';
import type { LedgerSubtype, LedgerType } from '@finly/validation';
import { and, eq, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { inTx, type DbOrTx, type Tx } from './db.ts';
import { errors } from './errors.ts';

export type CategoryRow = typeof categories.$inferSelect;
export type LedgerAccountRow = typeof ledgerAccounts.$inferSelect;

/** A default (owner NULL) or the user's own category, by id or code. */
export async function findCategory(tx: DbOrTx, ownerUserId: string, ref: { categoryId?: string | null; categoryCode?: string | null }): Promise<CategoryRow> {
  const ownerFilter = or(isNull(categories.ownerUserId), eq(categories.ownerUserId, ownerUserId));
  const where = ref.categoryId
    ? and(eq(categories.id, ref.categoryId), ownerFilter)
    : and(eq(categories.code, ref.categoryCode ?? CATEGORY.lainnya), ownerFilter);
  const rows = await tx.select().from(categories).where(where);
  // Prefer the user's own category over a default with the same code.
  const row = rows.find((r) => r.ownerUserId === ownerUserId) ?? rows[0];
  if (!row) throw errors.unprocessable('category_not_found');
  return row;
}

function categoryLedgerType(category: CategoryRow): LedgerType {
  if (category.kind === 'expense') return 'expense';
  if (category.kind === 'income') return 'income';
  if (category.code === CATEGORY.penyesuaianSaldo) return 'equity';
  throw errors.unprocessable('category_not_postable');
}

export async function ensureCategoryAccount(tx: DbOrTx, ownerUserId: string, category: CategoryRow, currency: string): Promise<string> {
  const [existing] = await tx
    .select({ id: ledgerAccounts.id })
    .from(ledgerAccounts)
    .where(
      and(eq(ledgerAccounts.ownerUserId, ownerUserId), eq(ledgerAccounts.subtype, 'category'), eq(ledgerAccounts.categoryId, category.id), eq(ledgerAccounts.currency, currency)),
    )
    .limit(1);
  if (existing) return existing.id;
  const [row] = await tx
    .insert(ledgerAccounts)
    .values({ ownerUserId, type: categoryLedgerType(category), subtype: 'category', categoryId: category.id, currency, isSystem: true })
    .returning({ id: ledgerAccounts.id });
  if (!row) throw new Error('account insert failed');
  return row.id;
}

/** The owner's counterparty row for a Finly user or a bill guest (created on first use). */
export async function ensureCounterparty(tx: DbOrTx, ownerUserId: string, ref: CounterpartyRef): Promise<string> {
  if ('userId' in ref) {
    if (ref.userId === ownerUserId) throw errors.unprocessable('counterparty_is_self');
    const [existing] = await tx
      .select({ id: counterparties.id })
      .from(counterparties)
      .where(and(eq(counterparties.ownerUserId, ownerUserId), eq(counterparties.linkedUserId, ref.userId)))
      .limit(1);
    if (existing) return existing.id;
    let name = ref.name ?? null;
    if (!name) {
      const [u] = await tx.select({ displayName: users.displayName, username: users.username }).from(users).where(eq(users.id, ref.userId)).limit(1);
      if (!u) throw errors.unprocessable('counterparty_not_found');
      name = u.displayName ?? u.username ?? 'Teman';
    }
    const [row] = await tx
      .insert(counterparties)
      .values({ ownerUserId, kind: 'user', linkedUserId: ref.userId, nameSnapshot: name })
      .returning({ id: counterparties.id });
    if (!row) throw new Error('counterparty insert failed');
    return row.id;
  }
  const [existing] = await tx
    .select({ id: counterparties.id })
    .from(counterparties)
    .where(and(eq(counterparties.ownerUserId, ownerUserId), eq(counterparties.billParticipantId, ref.guestParticipantId)))
    .limit(1);
  if (existing) return existing.id;
  const [row] = await tx
    .insert(counterparties)
    .values({ ownerUserId, kind: 'guest', billParticipantId: ref.guestParticipantId, nameSnapshot: ref.name })
    .returning({ id: counterparties.id });
  if (!row) throw new Error('counterparty insert failed');
  return row.id;
}

async function ensureCounterpartyAccount(tx: DbOrTx, ownerUserId: string, subtype: 'receivable' | 'payable', ref: CounterpartyRef, currency: string): Promise<string> {
  const counterpartyId = await ensureCounterparty(tx, ownerUserId, ref);
  const [existing] = await tx
    .select({ id: ledgerAccounts.id })
    .from(ledgerAccounts)
    .where(
      and(
        eq(ledgerAccounts.ownerUserId, ownerUserId),
        eq(ledgerAccounts.subtype, subtype),
        eq(ledgerAccounts.counterpartyId, counterpartyId),
        eq(ledgerAccounts.currency, currency),
      ),
    )
    .limit(1);
  if (existing) return existing.id;
  const [row] = await tx
    .insert(ledgerAccounts)
    .values({ ownerUserId, type: subtype === 'receivable' ? 'asset' : 'liability', subtype, counterpartyId, currency, isSystem: true })
    .returning({ id: ledgerAccounts.id });
  if (!row) throw new Error('account insert failed');
  return row.id;
}

export async function ensureOpeningBalanceAccount(tx: DbOrTx, ownerUserId: string, currency: string): Promise<string> {
  const [existing] = await tx
    .select({ id: ledgerAccounts.id })
    .from(ledgerAccounts)
    .where(and(eq(ledgerAccounts.ownerUserId, ownerUserId), eq(ledgerAccounts.subtype, 'opening_balance'), eq(ledgerAccounts.currency, currency)))
    .limit(1);
  if (existing) return existing.id;
  const [row] = await tx
    .insert(ledgerAccounts)
    .values({ ownerUserId, type: 'equity', subtype: 'opening_balance', currency, isSystem: true })
    .returning({ id: ledgerAccounts.id });
  if (!row) throw new Error('account insert failed');
  return row.id;
}

/** Resolves a symbolic account to the owner's ledger account id. */
export async function resolveAccountRef(tx: DbOrTx, ownerUserId: string, ref: AccountRef, currency: string): Promise<string> {
  switch (ref.kind) {
    case 'account': {
      const [row] = await tx
        .select({ id: ledgerAccounts.id, currency: ledgerAccounts.currency })
        .from(ledgerAccounts)
        .where(and(eq(ledgerAccounts.id, ref.accountId), eq(ledgerAccounts.ownerUserId, ownerUserId)))
        .limit(1);
      if (!row) throw errors.unprocessable('account_not_found');
      if (row.currency !== currency) throw errors.unprocessable('currency_mismatch');
      return row.id;
    }
    case 'category':
      return ensureCategoryAccount(tx, ownerUserId, await findCategory(tx, ownerUserId, ref), currency);
    case 'balance_adjustment':
      return ensureCategoryAccount(tx, ownerUserId, await findCategory(tx, ownerUserId, { categoryCode: CATEGORY.penyesuaianSaldo }), currency);
    case 'receivable':
      return ensureCounterpartyAccount(tx, ownerUserId, 'receivable', ref.counterparty, currency);
    case 'payable':
      return ensureCounterpartyAccount(tx, ownerUserId, 'payable', ref.counterparty, currency);
    case 'opening_balance':
      return ensureOpeningBalanceAccount(tx, ownerUserId, currency);
  }
}

export interface PostResult {
  entryId: string;
  /** false when an entry with the same idempotency key already existed. */
  created: boolean;
}

/**
 * Persists a balanced entry for one user. Pass the business event's
 * transaction (`tx`) so every entry of one event commits together; a plain
 * `db` gets its own transaction.
 */
export async function postEntry(executor: DbOrTx | undefined, draft: EntryDraft): Promise<PostResult> {
  assertBalanced(draft.lines);
  return inTx(executor, async (tx) => {
    const [existing] = await tx
      .select({ id: journalEntries.id })
      .from(journalEntries)
      .where(and(eq(journalEntries.ownerUserId, draft.ownerUserId), eq(journalEntries.idempotencyKey, draft.idempotencyKey)))
      .limit(1);
    if (existing) return { entryId: existing.id, created: false };

    const resolved: { accountId: string; amountMinor: number; currency: string }[] = [];
    let categoryId: string | null = null;
    for (const line of draft.lines) {
      const accountId = await resolveAccountRef(tx, draft.ownerUserId, line.account, line.currency);
      resolved.push({ accountId, amountMinor: line.amountMinor, currency: line.currency });
      if (!categoryId && line.account.kind === 'category') {
        const [acct] = await tx.select({ categoryId: ledgerAccounts.categoryId }).from(ledgerAccounts).where(eq(ledgerAccounts.id, accountId)).limit(1);
        categoryId = acct?.categoryId ?? null;
      }
    }
    const status = draft.status ?? 'posted';
    const now = new Date();
    const links = draft.links ?? {};
    const [entry] = await tx
      .insert(journalEntries)
      .values({
        ownerUserId: draft.ownerUserId,
        kind: draft.kind,
        status,
        source: draft.source,
        occurredAt: new Date(draft.occurredAt),
        postedAt: status === 'posted' ? now : null,
        description: draft.description,
        note: draft.note ?? null,
        merchant: draft.merchant ?? null,
        categoryId,
        billId: links.billId ?? null,
        settlementId: links.settlementId ?? null,
        obligationId: links.obligationId ?? null,
        debtSimplificationId: links.debtSimplificationId ?? null,
        reversesEntryId: links.reversesEntryId ?? null,
        adjustsEntryId: links.adjustsEntryId ?? null,
        refundOfEntryId: links.refundOfEntryId ?? null,
        idempotencyKey: draft.idempotencyKey,
        createdByUserId: draft.createdByUserId ?? null,
      })
      .returning({ id: journalEntries.id });
    if (!entry) throw new Error('entry insert failed');
    await tx.insert(journalLines).values(
      resolved.map((l) => ({ journalEntryId: entry.id, ownerUserId: draft.ownerUserId, ledgerAccountId: l.accountId, amountMinor: l.amountMinor, currency: l.currency })),
    );
    if (links.reversesEntryId) {
      await tx
        .update(journalEntries)
        .set({ status: 'void', voidedAt: now, voidReason: 'reversed' })
        .where(and(eq(journalEntries.id, links.reversesEntryId), eq(journalEntries.ownerUserId, draft.ownerUserId)));
    }
    return { entryId: entry.id, created: true };
  });
}

/** Posts several entries (one business event, possibly several users) in one transaction. */
export async function postEntries(executor: DbOrTx | undefined, drafts: readonly EntryDraft[]): Promise<PostResult[]> {
  return inTx(executor, async (tx) => {
    const results: PostResult[] = [];
    for (const draft of drafts) results.push(await postEntry(tx, draft));
    return results;
  });
}

/** An entry's lines as account-id references (input for reversalEntry/diffLines). */
export async function entryLines(tx: DbOrTx, entryId: string): Promise<LineDraft[]> {
  const rows = await tx.select().from(journalLines).where(eq(journalLines.journalEntryId, entryId));
  return rows.map((r) => ({ account: { kind: 'account', accountId: r.ledgerAccountId }, amountMinor: r.amountMinor, currency: r.currency }));
}

/**
 * Reverses a posted entry (delete, void): a reversal copying occurred_at, and
 * the original becomes void. A pending_review entry is voided without a
 * reversal because it never counted.
 */
export async function reverseEntry(
  executor: DbOrTx | undefined,
  ownerUserId: string,
  entryId: string,
  options: { description?: string; source?: JournalSource; voidReason?: 'ignored' | 'superseded' } = {},
): Promise<PostResult | null> {
  return inTx(executor, async (tx: Tx) => {
    const [entry] = await tx
      .select()
      .from(journalEntries)
      .where(and(eq(journalEntries.id, entryId), eq(journalEntries.ownerUserId, ownerUserId)))
      .limit(1);
    if (!entry) throw errors.notFound('entry_not_found');
    if (entry.status === 'void') return null;
    if (entry.status === 'pending_review') {
      await tx
        .update(journalEntries)
        .set({ status: 'void', voidedAt: new Date(), voidReason: options.voidReason ?? 'ignored' })
        .where(eq(journalEntries.id, entryId));
      return null;
    }
    const draft = reversalEntry(
      {
        id: entry.id,
        ownerUserId,
        occurredAt: entry.occurredAt.toISOString(),
        description: entry.description,
        source: entry.source,
        lines: await entryLines(tx, entry.id),
        links: { billId: entry.billId, settlementId: entry.settlementId, obligationId: entry.obligationId },
      },
      { ...(options.description ? { description: options.description } : {}), ...(options.source ? { source: options.source } : {}) },
    );
    return postEntry(tx, draft);
  });
}

/** Balance of one account: the sum of its posted lines (debit positive). */
export async function accountBalance(tx: DbOrTx, accountId: string): Promise<number> {
  const [row] = await tx
    .select({ sum: sql<string | null>`coalesce(sum(${journalLines.amountMinor}), 0)` })
    .from(journalLines)
    .innerJoin(journalEntries, eq(journalEntries.id, journalLines.journalEntryId))
    .where(and(eq(journalLines.ledgerAccountId, accountId), isNotNull(journalEntries.postedAt)));
  return Number(row?.sum ?? 0);
}

/**
 * Balances of all of a user's accounts: lines of entries that were posted. A
 * reversed (void) entry still counts because its posted reversal cancels it;
 * pending_review entries (and ignored ones) never count.
 */
export async function accountBalances(tx: DbOrTx, ownerUserId: string): Promise<Map<string, number>> {
  const rows = await tx
    .select({ accountId: journalLines.ledgerAccountId, sum: sql<string>`sum(${journalLines.amountMinor})` })
    .from(journalLines)
    .innerJoin(journalEntries, eq(journalEntries.id, journalLines.journalEntryId))
    .where(and(eq(journalLines.ownerUserId, ownerUserId), isNotNull(journalEntries.postedAt)))
    .groupBy(journalLines.ledgerAccountId);
  return new Map(rows.map((r) => [r.accountId, Number(r.sum)]));
}

export interface CounterpartyBalance {
  counterpartyId: string;
  linkedUserId: string | null;
  name: string;
  /** Receivable (owed to me) positive; payable (I owe) negative. */
  receivableMinor: number;
  payableMinor: number;
}

/** Piutang and Utang per counterparty from receivable and payable accounts. */
export async function counterpartyBalances(tx: DbOrTx, ownerUserId: string): Promise<CounterpartyBalance[]> {
  const accounts = await tx
    .select({ id: ledgerAccounts.id, subtype: ledgerAccounts.subtype, counterpartyId: ledgerAccounts.counterpartyId })
    .from(ledgerAccounts)
    .where(and(eq(ledgerAccounts.ownerUserId, ownerUserId), inArray(ledgerAccounts.subtype, ['receivable', 'payable'] satisfies LedgerSubtype[])));
  if (accounts.length === 0) return [];
  const balances = await accountBalances(tx, ownerUserId);
  const people = await tx.select().from(counterparties).where(eq(counterparties.ownerUserId, ownerUserId));
  const byId = new Map(people.map((p) => [p.id, p]));
  const out = new Map<string, CounterpartyBalance>();
  for (const a of accounts) {
    if (!a.counterpartyId) continue;
    const person = byId.get(a.counterpartyId);
    const row = out.get(a.counterpartyId) ?? {
      counterpartyId: a.counterpartyId,
      linkedUserId: person?.linkedUserId ?? null,
      name: person?.nameSnapshot ?? '',
      receivableMinor: 0,
      payableMinor: 0,
    };
    const bal = balances.get(a.id) ?? 0;
    if (a.subtype === 'receivable') row.receivableMinor += bal;
    else row.payableMinor += -bal;
    out.set(a.counterpartyId, row);
  }
  return [...out.values()].filter((r) => r.receivableMinor !== 0 || r.payableMinor !== 0);
}
