// Transactions on the user's double-entry books (F10, F11).
//
// A "transaction" is a root journal entry (not a reversal, not an adjustment
// of another entry) plus the posted entries that adjust it (recategorizations,
// bill edits, traktir). Its effective lines are the sum of those lines; the
// type, amount and accounts shown in the UI are derived from them, so entries
// posted by other streams (bills, settlements, captures) render the same way.
//
// Posted lines are never changed. Edits of amount, account, date or type
// reverse the transaction (and its adjustments) and post a new version that
// supersedes it; a category change posts a reclassification; notes, tags,
// merchant and attachment are annotations edited in place. Delete posts
// reversals. Refunds credit the purchase's category and are never income.
import {
  captureCandidates,
  captureLinks,
  captureSources,
  counterparties,
  journalEntries,
  journalLines,
  ledgerAccounts,
  registryEntries,
  users,
} from '@finly/db';
import {
  CATEGORY,
  expenseEntry,
  incomeEntry,
  recategorizeEntry,
  refundEntry,
  transferEntry,
  type EntryDraft,
  type JournalSource,
} from '@finly/domain';
import {
  AccountSubtype,
  type BulkEditInput,
  type BulkEditResult,
  type CategoryView,
  type DayTotal,
  type ManualTransactionType,
  type RefundCreateInput,
  type SimilarTransactions,
  type TransactionCreateInput,
  type TransactionDetail,
  type TransactionEditInput,
  type TransactionListQuery,
  type TransactionMeta,
  type TransactionPage,
  type TransactionType,
  type TransactionView,
} from '@finly/validation';
import type { z } from 'zod';
import { and, arrayOverlaps, desc, eq, gte, ilike, inArray, isNotNull, isNull, lt, ne, or, sql, type SQL } from 'drizzle-orm';
import { containsWords, normalizeMerchant, predictCategory } from '../../core/categorize.ts';
import { db, type DbOrTx, type Tx } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { getFile, signedFileUrl } from '../../core/files.ts';
import { postEntry, reverseEntry } from '../../core/ledger.ts';
import { decodeCursor, encodeCursor } from '../../core/pagination.ts';
import { categoryMap, withChildren } from '../categories/service.ts';
import { autoConfirmedEntries } from './auto-confirmed.ts';
import { locationColumns, locationColumnsOf, locationOf } from './location.ts';
import { dayEnd, dayStart, localDay } from './time.ts';

export type EntryRow = typeof journalEntries.$inferSelect;
export type AccountRow = typeof ledgerAccounts.$inferSelect;
export type ListQuery = z.output<typeof TransactionListQuery>;
export type CreateInput = z.output<typeof TransactionCreateInput>;
export type EditInput = z.output<typeof TransactionEditInput>;
export type RefundInput = z.output<typeof RefundCreateInput>;
export type BulkInput = z.output<typeof BulkEditInput>;

/** User-facing account subtypes (bank, e-wallet, cash, cards, paylater, e-money, investment, loan). */
export const USER_SUBTYPES: ReadonlySet<string> = new Set(AccountSubtype.options);
const MANAGED_SOURCES: ReadonlySet<string> = new Set(['split_bill', 'settlement']);
const CURRENCY = 'IDR';

// ---------------------------------------------------------------------------
// Books: one user's accounts, categories and counterparties for a request
// ---------------------------------------------------------------------------

export interface Books {
  userId: string;
  timezone: string;
  accounts: Map<string, AccountRow>;
  categories: Map<string, CategoryView>;
  counterpartyNames: Map<string, string>;
}

export async function loadBooks(executor: DbOrTx, userId: string): Promise<Books> {
  const [user] = await executor.select({ timezone: users.timezone }).from(users).where(eq(users.id, userId)).limit(1);
  const accounts = await executor.select().from(ledgerAccounts).where(eq(ledgerAccounts.ownerUserId, userId));
  const people = await executor
    .select({ id: counterparties.id, name: counterparties.nameSnapshot })
    .from(counterparties)
    .where(eq(counterparties.ownerUserId, userId));
  return {
    userId,
    timezone: user?.timezone ?? 'Asia/Jakarta',
    accounts: new Map(accounts.map((a) => [a.id, a])),
    categories: await categoryMap(executor, userId),
    counterpartyNames: new Map(people.map((p) => [p.id, p.name])),
  };
}

export function categoryByCode(books: Books, code: string): CategoryView {
  for (const c of books.categories.values()) if (c.code === code && c.isDefault) return c;
  throw new Error(`default category ${code} is missing`);
}

/** A user-facing account of this user (not a system account); archived ones only when allowed. */
export function userAccount(books: Books, id: string, options: { allowArchived?: boolean } = {}): AccountRow {
  const a = books.accounts.get(id);
  if (!a || a.isSystem || !USER_SUBTYPES.has(a.subtype)) throw errors.unprocessable('account_not_found');
  if (a.archivedAt && !options.allowArchived) throw errors.unprocessable('account_archived');
  return a;
}

function pickableCategory(books: Books, id: string, kind: 'expense' | 'income'): CategoryView {
  const c = books.categories.get(id);
  if (!c || c.kind !== kind) throw errors.unprocessable('category_not_pickable');
  return c;
}

const kindOfType = (type: ManualTransactionType): 'expense' | 'income' | null => (type === 'expense' ? 'expense' : type === 'income' ? 'income' : null);

// ---------------------------------------------------------------------------
// Effective lines and derived views
// ---------------------------------------------------------------------------

type LineMap = Map<string, number>;

interface Effective {
  lines: Map<string, LineMap>;
  /** Roots with at least one posted adjustment or reclassification. */
  adjusted: Set<string>;
}

async function effectiveLines(executor: DbOrTx, userId: string, rootIds: readonly string[]): Promise<Effective> {
  const lines = new Map<string, LineMap>();
  const adjusted = new Set<string>();
  if (rootIds.length === 0) return { lines, adjusted };
  const ids = [...rootIds];
  const idSet = new Set(ids);
  const rows = await executor
    .select({ entryId: journalEntries.id, adjusts: journalEntries.adjustsEntryId, accountId: journalLines.ledgerAccountId, amount: journalLines.amountMinor })
    .from(journalLines)
    .innerJoin(journalEntries, eq(journalEntries.id, journalLines.journalEntryId))
    .where(
      and(
        eq(journalLines.ownerUserId, userId),
        or(inArray(journalEntries.id, ids), and(inArray(journalEntries.adjustsEntryId, ids), eq(journalEntries.status, 'posted'))),
      ),
    );
  for (const r of rows) {
    const root = idSet.has(r.entryId) ? r.entryId : r.adjusts;
    if (!root) continue;
    if (root !== r.entryId) adjusted.add(root);
    const map = lines.get(root) ?? new Map<string, number>();
    map.set(r.accountId, (map.get(r.accountId) ?? 0) + r.amount);
    lines.set(root, map);
  }
  return { lines, adjusted };
}

export interface Computed {
  view: TransactionView;
  /** Signed spending (expense lines) and income of the transaction, for totals. */
  spend: number;
  income: number;
  lines: LineMap;
}

function accountRef(a: AccountRow | undefined) {
  return a ? { id: a.id, name: a.name ?? '', subtype: a.subtype } : null;
}

function categoryRef(c: CategoryView | undefined) {
  return c ? { id: c.id, code: c.code, kind: c.kind, nameId: c.nameId, nameEn: c.nameEn, icon: c.icon, color: c.color } : null;
}

export function computeView(e: EntryRow, lines: LineMap, books: Books, flags: { refunded: boolean; adjusted: boolean; autoConfirmed: boolean }): Computed {
  let spend = 0;
  let income = 0;
  let ownIn = 0;
  let ownOut = 0;
  let hasOpening = false;
  let hasAdjust = false;
  let hasDebt = false;
  const incoming: { a: AccountRow; amount: number }[] = [];
  const outgoing: { a: AccountRow; amount: number }[] = [];
  for (const [accountId, amount] of lines) {
    const a = books.accounts.get(accountId);
    if (!a || amount === 0) continue;
    if (a.type === 'expense') spend += amount;
    else if (a.type === 'income') income -= amount;
    if (!a.isSystem && USER_SUBTYPES.has(a.subtype)) {
      if (amount > 0) {
        ownIn += amount;
        incoming.push({ a, amount });
      } else {
        ownOut -= amount;
        outgoing.push({ a, amount: -amount });
      }
    }
    if (a.subtype === 'opening_balance') hasOpening = true;
    if (a.subtype === 'category' && a.type === 'equity') hasAdjust = true;
    if (a.subtype === 'receivable' || a.subtype === 'payable') hasDebt = true;
  }
  incoming.sort((x, y) => y.amount - x.amount);
  outgoing.sort((x, y) => y.amount - x.amount);

  let type: TransactionType;
  if (e.refundOfEntryId) type = 'refund';
  else if (hasOpening) type = 'opening_balance';
  else if (hasAdjust) type = 'adjustment';
  else if (e.source === 'settlement') type = 'settlement';
  else if (e.source === 'split_bill') type = 'bill';
  else if (income !== 0) type = 'income';
  else if (ownIn > 0 && ownOut > 0 && !hasDebt) type = 'transfer';
  else if (spend !== 0) type = 'expense';
  else type = 'other';

  const net = ownIn - ownOut;
  let amount: number;
  let direction: 'out' | 'in' | 'neutral';
  switch (type) {
    case 'expense':
    case 'bill':
      amount = Math.abs(spend);
      direction = spend >= 0 ? 'out' : 'in';
      break;
    case 'refund':
      amount = Math.abs(spend) || ownIn;
      direction = 'in';
      break;
    case 'income':
      amount = Math.abs(income);
      direction = income >= 0 ? 'in' : 'out';
      break;
    case 'transfer':
      amount = ownIn;
      direction = 'neutral';
      break;
    default:
      amount = Math.abs(net);
      direction = net > 0 ? 'in' : net < 0 ? 'out' : 'neutral';
  }

  let account: AccountRow | undefined;
  let toAccount: AccountRow | undefined;
  if (type === 'transfer') {
    account = outgoing[0]?.a;
    toAccount = incoming[0]?.a;
  } else if (direction === 'in') {
    account = incoming[0]?.a ?? outgoing[0]?.a;
  } else {
    account = outgoing[0]?.a ?? incoming[0]?.a;
  }

  const managed = MANAGED_SOURCES.has(e.source);
  const editable = e.status === 'posted' && !managed && (type === 'expense' || type === 'income' || type === 'transfer');
  const deletable =
    (e.status === 'posted' || e.status === 'pending_review') && !managed && (editable || type === 'refund' || type === 'adjustment' || type === 'other');
  const badges: TransactionView['badges'] = [];
  if (type === 'refund') badges.push('refund');
  if (flags.refunded) badges.push('refunded');
  if (e.billId) badges.push('split_bill');
  if (e.supersedesEntryId || flags.adjusted) badges.push('edited');
  if (e.status === 'pending_review') badges.push('pending_review');

  const view: TransactionView = {
    id: e.id,
    type,
    status: e.status,
    source: e.source,
    autoConfirmed: flags.autoConfirmed,
    occurredAt: e.occurredAt.toISOString(),
    day: localDay(e.occurredAt, books.timezone),
    description: e.description,
    merchant: e.merchant,
    note: e.note,
    amountMinor: amount,
    direction,
    currency: CURRENCY,
    feeMinor: type === 'transfer' ? Math.max(0, ownOut - ownIn) : 0,
    account: accountRef(account),
    toAccount: accountRef(toAccount),
    category: categoryRef(e.categoryId ? books.categories.get(e.categoryId) : undefined),
    tags: e.tags,
    badges,
    links: { billId: e.billId, settlementId: e.settlementId, obligationId: e.obligationId, refundOfEntryId: e.refundOfEntryId },
    attachmentFileId: e.attachmentFileId,
    location: locationOf(e),
    editable,
    deletable,
  };
  return { view, spend, income, lines };
}

interface RefundRow {
  id: string;
  refundOf: string;
  amount: number;
  occurredAt: Date;
}

async function activeRefunds(executor: DbOrTx, userId: string, rootIds: readonly string[]): Promise<RefundRow[]> {
  if (rootIds.length === 0) return [];
  const rows = await executor
    .select({
      id: journalEntries.id,
      refundOf: journalEntries.refundOfEntryId,
      occurredAt: journalEntries.occurredAt,
      amount: sql<string>`sum(case when ${journalLines.amountMinor} > 0 then ${journalLines.amountMinor} else 0 end)`,
    })
    .from(journalEntries)
    .innerJoin(journalLines, eq(journalLines.journalEntryId, journalEntries.id))
    .where(and(eq(journalEntries.ownerUserId, userId), inArray(journalEntries.refundOfEntryId, [...rootIds]), eq(journalEntries.status, 'posted')))
    .groupBy(journalEntries.id);
  return rows.filter((r): r is typeof r & { refundOf: string } => r.refundOf !== null).map((r) => ({ id: r.id, refundOf: r.refundOf, amount: Number(r.amount), occurredAt: r.occurredAt }));
}

export async function buildViews(executor: DbOrTx, books: Books, rows: readonly EntryRow[]): Promise<Computed[]> {
  const ids = rows.map((r) => r.id);
  const { lines, adjusted } = await effectiveLines(executor, books.userId, ids);
  const refunded = new Set((await activeRefunds(executor, books.userId, ids)).map((r) => r.refundOf));
  const autoConfirmed = await autoConfirmedEntries(executor, books.userId, rows);
  return rows.map((r) =>
    computeView(r, lines.get(r.id) ?? new Map(), books, { refunded: refunded.has(r.id), adjusted: adjusted.has(r.id), autoConfirmed: autoConfirmed.has(r.id) }),
  );
}

// ---------------------------------------------------------------------------
// List
// ---------------------------------------------------------------------------

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}

function baseConditions(executor: DbOrTx, books: Books, q: ListQuery): SQL[] {
  const c: SQL[] = [
    eq(journalEntries.ownerUserId, books.userId),
    ne(journalEntries.kind, 'reversal'),
    ne(journalEntries.kind, 'reclassification'),
    isNull(journalEntries.adjustsEntryId),
    eq(journalEntries.status, q.status ?? 'posted'),
  ];
  if (q.from) c.push(gte(journalEntries.occurredAt, dayStart(q.from, books.timezone)));
  if (q.to) c.push(lt(journalEntries.occurredAt, dayEnd(q.to, books.timezone)));
  if (q.source?.length) c.push(inArray(journalEntries.source, q.source as JournalSource[]));
  if (q.tag?.length) c.push(arrayOverlaps(journalEntries.tags, q.tag));
  if (q.categoryId?.length) c.push(inArray(journalEntries.categoryId, withChildren(q.categoryId, books.categories)));
  if (q.billId) c.push(eq(journalEntries.billId, q.billId));
  if (q.q) {
    const like = `%${escapeLike(q.q)}%`;
    const text = or(ilike(journalEntries.description, like), ilike(journalEntries.merchant, like), ilike(journalEntries.note, like));
    if (text) c.push(text);
  }
  if (q.accountId?.length) {
    c.push(
      inArray(
        journalEntries.id,
        executor.select({ id: journalLines.journalEntryId }).from(journalLines).where(inArray(journalLines.ledgerAccountId, q.accountId)),
      ),
    );
  }
  return c;
}

function passesViewFilters(v: TransactionView, q: ListQuery): boolean {
  if (q.type?.length && !q.type.includes(v.type)) return false;
  if (q.minAmountMinor !== undefined && v.amountMinor < q.minAmountMinor) return false;
  if (q.maxAmountMinor !== undefined && v.amountMinor > q.maxAmountMinor) return false;
  return true;
}

export async function listTransactions(executor: DbOrTx, userId: string, q: ListQuery): Promise<TransactionPage> {
  const books = await loadBooks(executor, userId);
  const base = baseConditions(executor, books, q);
  const viewFiltered = Boolean(q.type?.length || q.minAmountMinor !== undefined || q.maxAmountMinor !== undefined);
  const batchSize = viewFiltered ? 100 : q.limit + 1;
  const items: Computed[] = [];
  let cursor = decodeCursor(q.cursor);
  let nextCursor: string | null = null;

  for (let round = 0; round < 20; round++) {
    const conditions = [...base];
    if (cursor) {
      const t = new Date(cursor.t);
      const after = or(lt(journalEntries.occurredAt, t), and(eq(journalEntries.occurredAt, t), lt(journalEntries.id, cursor.id)));
      if (after) conditions.push(after);
    }
    const rows = await executor
      .select()
      .from(journalEntries)
      .where(and(...conditions))
      .orderBy(desc(journalEntries.occurredAt), desc(journalEntries.id))
      .limit(batchSize);
    const views = await buildViews(executor, books, rows);
    let stoppedEarly = false;
    for (const [i, row] of rows.entries()) {
      const c = views[i];
      if (!c) continue;
      if (items.length === q.limit) {
        stoppedEarly = true;
        break;
      }
      cursor = { t: row.occurredAt.toISOString(), id: row.id };
      if (passesViewFilters(c.view, q)) items.push(c);
    }
    const exhausted = rows.length < batchSize;
    if (stoppedEarly || (items.length === q.limit && !exhausted)) {
      const last = items[items.length - 1];
      nextCursor = last ? encodeCursor(last.view.occurredAt, last.view.id) : null;
      break;
    }
    if (exhausted) break;
  }

  return { items: items.map((c) => c.view), nextCursor, dayTotals: await dayTotals(executor, books, q, items) };
}

/** Totals for every day on the page, over all transactions of that day matching the filters. */
async function dayTotals(executor: DbOrTx, books: Books, q: ListQuery, page: Computed[]): Promise<DayTotal[]> {
  if (page.length === 0) return [];
  const days = [...new Set(page.map((c) => c.view.day))].sort();
  const first = days[0];
  const last = days[days.length - 1];
  if (!first || !last) return [];
  const conditions = baseConditions(executor, books, q);
  conditions.push(gte(journalEntries.occurredAt, dayStart(first, books.timezone)), lt(journalEntries.occurredAt, dayEnd(last, books.timezone)));
  const rows = await executor.select().from(journalEntries).where(and(...conditions)).limit(2000);
  const computed = await buildViews(executor, books, rows);
  const totals = new Map<string, DayTotal>(days.map((d) => [d, { day: d, spendMinor: 0, incomeMinor: 0 }]));
  for (const c of computed) {
    const t = totals.get(c.view.day);
    if (!t || !passesViewFilters(c.view, q)) continue;
    t.spendMinor += c.spend;
    t.incomeMinor += c.income;
  }
  return [...totals.values()].sort((a, b) => b.day.localeCompare(a.day));
}

// ---------------------------------------------------------------------------
// Detail
// ---------------------------------------------------------------------------

async function loadEntry(executor: DbOrTx, userId: string, id: string): Promise<EntryRow> {
  const [row] = await executor
    .select()
    .from(journalEntries)
    .where(and(eq(journalEntries.id, id), eq(journalEntries.ownerUserId, userId)))
    .limit(1);
  if (!row) throw errors.notFound('transaction_not_found');
  return row;
}

/** The root a transaction id refers to (reversals and adjustments resolve to what they change). */
export async function loadRoot(executor: DbOrTx, userId: string, id: string): Promise<EntryRow> {
  let row = await loadEntry(executor, userId, id);
  for (let i = 0; i < 3; i++) {
    const next = row.reversesEntryId ?? row.adjustsEntryId;
    if (!next || next === row.id) break;
    row = await loadEntry(executor, userId, next);
  }
  return row;
}

const CHANNEL_OF_SOURCE: Record<string, string> = {
  android_notification: 'android_notification',
  email: 'email',
  ios_share: 'ios_share',
  android_share: 'android_share',
  web_upload: 'web_upload',
  shortcut: 'shortcut',
  receipt: 'receipt',
  import: 'import',
};

export async function transactionDetail(executor: DbOrTx, userId: string, id: string): Promise<TransactionDetail> {
  const books = await loadBooks(executor, userId);
  const root = await loadRoot(executor, userId, id);
  const [computed] = await buildViews(executor, books, [root]);
  if (!computed) throw errors.notFound('transaction_not_found');

  // Earlier versions of this transaction (edits supersede).
  const chain: EntryRow[] = [root];
  for (let cur = root; cur.supersedesEntryId && chain.length < 50; ) {
    const prev = await loadEntry(executor, userId, cur.supersedesEntryId);
    chain.push(prev);
    cur = prev;
  }
  const chainIds = chain.map((c) => c.id);
  const related = await executor
    .select()
    .from(journalEntries)
    .where(
      and(
        eq(journalEntries.ownerUserId, userId),
        or(inArray(journalEntries.adjustsEntryId, chainIds), inArray(journalEntries.reversesEntryId, chainIds), inArray(journalEntries.refundOfEntryId, chainIds)),
      ),
    );

  const history: TransactionDetail['history'] = [];
  const oldest = chain[chain.length - 1];
  for (const c of chain) {
    history.push({ entryId: c.id, kind: c.kind, action: c.id === oldest?.id ? 'created' : 'edited', description: c.description, createdAt: c.createdAt.toISOString() });
  }
  for (const r of related) {
    if (r.refundOfEntryId) {
      history.push({ entryId: r.id, kind: r.kind, action: 'refunded', description: r.description, createdAt: r.createdAt.toISOString() });
    } else if (r.adjustsEntryId) {
      history.push({
        entryId: r.id,
        kind: r.kind,
        action: r.kind === 'reclassification' ? 'recategorized' : 'adjusted',
        description: r.description,
        createdAt: r.createdAt.toISOString(),
      });
    } else if (r.reversesEntryId === root.id && root.voidReason === 'reversed') {
      history.push({ entryId: r.id, kind: r.kind, action: 'reversed', description: r.description, createdAt: r.createdAt.toISOString() });
    }
  }
  history.sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  // Provenance: the capture that created or matched any version, else manual entry.
  const [capture] = await executor
    .select({
      channel: captureCandidates.channel,
      sourceCode: captureCandidates.sourceCode,
      occurredAt: captureCandidates.occurredAt,
      autoConfirmRuleId: captureCandidates.autoConfirmRuleId,
    })
    .from(captureLinks)
    .innerJoin(captureCandidates, eq(captureCandidates.id, captureLinks.captureCandidateId))
    .where(and(inArray(captureLinks.journalEntryId, chainIds), eq(captureCandidates.userId, userId)))
    .limit(1);
  let provenance: TransactionDetail['provenance'];
  if (capture) {
    provenance = {
      channel: capture.channel,
      sourceName: await sourceName(executor, capture.sourceCode),
      at: capture.occurredAt.toISOString(),
      autoConfirmed: capture.autoConfirmRuleId !== null,
    };
  } else {
    const first = oldest ?? root;
    provenance = { channel: CHANNEL_OF_SOURCE[first.source] ?? first.source, sourceName: null, at: first.createdAt.toISOString() };
  }

  // Lines with readable names.
  const lines: TransactionDetail['lines'] = [];
  for (const [accountId, amount] of computed.lines) {
    if (amount === 0) continue;
    const a = books.accounts.get(accountId);
    if (!a) continue;
    if (USER_SUBTYPES.has(a.subtype) && !a.isSystem) lines.push({ accountId, kind: 'account', name: a.name ?? '', amountMinor: amount });
    else if (a.subtype === 'category') {
      const c = a.categoryId ? books.categories.get(a.categoryId) : undefined;
      lines.push({ accountId, kind: 'category', name: c?.nameId ?? '', amountMinor: amount });
    } else if (a.subtype === 'receivable' || a.subtype === 'payable') {
      lines.push({ accountId, kind: a.subtype, name: (a.counterpartyId && books.counterpartyNames.get(a.counterpartyId)) || '', amountMinor: amount });
    } else if (a.subtype === 'opening_balance') lines.push({ accountId, kind: 'opening_balance', name: 'Saldo awal', amountMinor: amount });
    else lines.push({ accountId, kind: 'other', name: a.name ?? '', amountMinor: amount });
  }

  const refunds = (await activeRefunds(executor, userId, [root.id])).map((r) => ({ id: r.id, amountMinor: r.amount, occurredAt: r.occurredAt.toISOString() }));
  const refunded = refunds.reduce((s, r) => s + r.amountMinor, 0);
  const [successor] = await executor
    .select({ id: journalEntries.id })
    .from(journalEntries)
    .where(and(eq(journalEntries.ownerUserId, userId), eq(journalEntries.supersedesEntryId, root.id)))
    .limit(1);

  let attachmentUrl: string | null = null;
  if (root.attachmentFileId) {
    const file = await getFile(root.attachmentFileId, executor);
    if (file && file.ownerUserId === userId && !file.deletedAt) attachmentUrl = signedFileUrl(file.id);
  }

  return {
    ...computed.view,
    lines,
    provenance,
    history,
    refunds,
    refundableMinor: computed.view.type === 'expense' && root.status === 'posted' ? Math.max(0, computed.view.amountMinor - refunded) : 0,
    supersededById: successor?.id ?? null,
    attachmentUrl,
  };
}

async function sourceName(executor: DbOrTx, code: string | null): Promise<string | null> {
  if (!code) return null;
  const [registry] = await executor.select({ name: registryEntries.shortName }).from(registryEntries).where(eq(registryEntries.code, code)).limit(1);
  if (registry) return registry.name;
  const [source] = await executor.select({ name: captureSources.name }).from(captureSources).where(eq(captureSources.code, code)).limit(1);
  return source?.name ?? code;
}

// ---------------------------------------------------------------------------
// Create
// ---------------------------------------------------------------------------

interface MoneyFields {
  type: ManualTransactionType;
  amountMinor: number;
  accountId: string;
  toAccountId: string | null;
  feeMinor: number;
  categoryId: string | null;
  occurredAt: string;
  description: string;
  merchant: string | null;
  note: string | null;
}

function buildDraft(userId: string, f: MoneyFields, idempotencyKey: string, source: JournalSource): EntryDraft {
  const base = { userId, currency: CURRENCY, occurredAt: f.occurredAt, description: f.description, idempotencyKey, source, merchant: f.merchant, note: f.note };
  switch (f.type) {
    case 'expense':
      return expenseEntry({ ...base, accountId: f.accountId, amountMinor: f.amountMinor, category: { categoryId: f.categoryId } });
    case 'income':
      return incomeEntry({ ...base, accountId: f.accountId, amountMinor: f.amountMinor, category: { categoryId: f.categoryId } });
    case 'transfer':
      if (!f.toAccountId) throw errors.unprocessable('transfer_needs_two_accounts');
      return transferEntry({ ...base, fromAccountId: f.accountId, toAccountId: f.toAccountId, amountMinor: f.amountMinor, feeMinor: f.feeMinor });
  }
}

async function assertOwnFile(executor: DbOrTx, userId: string, fileId: string): Promise<void> {
  const file = await getFile(fileId, executor);
  if (!file || file.ownerUserId !== userId || file.deletedAt) throw errors.unprocessable('attachment_not_found');
}

async function entryByKey(executor: DbOrTx, userId: string, key: string): Promise<string | null> {
  const [row] = await executor
    .select({ id: journalEntries.id })
    .from(journalEntries)
    .where(and(eq(journalEntries.ownerUserId, userId), eq(journalEntries.idempotencyKey, key)))
    .limit(1);
  return row?.id ?? null;
}

function defaultDescription(books: Books, f: Pick<MoneyFields, 'type' | 'categoryId' | 'merchant' | 'toAccountId'>): string {
  if (f.merchant) return f.merchant;
  if (f.type === 'transfer') {
    const to = f.toAccountId ? books.accounts.get(f.toAccountId) : undefined;
    return to?.name ? `Transfer ke ${to.name}` : 'Transfer';
  }
  const c = f.categoryId ? books.categories.get(f.categoryId) : undefined;
  return c?.nameId ?? (f.type === 'income' ? 'Pemasukan' : 'Pengeluaran');
}

/** Resolves the category for an expense or income: the chosen one, else the prediction. */
async function resolveCategory(books: Books, f: { type: ManualTransactionType; categoryId?: string | null; merchant?: string | null; description?: string | null; amountMinor: number }): Promise<string | null> {
  const kind = kindOfType(f.type);
  if (!kind) return null;
  if (f.categoryId) return pickableCategory(books, f.categoryId, kind).id;
  const prediction = await predictCategory({
    userId: books.userId,
    merchant: f.merchant ?? null,
    description: f.description ?? null,
    amount: f.amountMinor,
    direction: kind === 'income' ? 'in' : 'out',
  });
  return prediction.categoryId;
}

export async function createTransaction(userId: string, input: CreateInput): Promise<string> {
  const key = `manual:${input.id}`;
  const existing = await entryByKey(db, userId, key);
  if (existing) return existing;
  const books = await loadBooks(db, userId);
  userAccount(books, input.accountId);
  if (input.type === 'transfer' && input.toAccountId) userAccount(books, input.toAccountId);
  if (input.attachmentFileId) await assertOwnFile(db, userId, input.attachmentFileId);
  const categoryId = await resolveCategory(books, input);
  const merchant = input.merchant || null;
  const fields: MoneyFields = {
    type: input.type,
    amountMinor: input.amountMinor,
    accountId: input.accountId,
    toAccountId: input.type === 'transfer' ? (input.toAccountId ?? null) : null,
    feeMinor: input.type === 'transfer' ? (input.feeMinor ?? 0) : 0,
    categoryId,
    occurredAt: input.occurredAt,
    description: input.description || defaultDescription(books, { type: input.type, categoryId, merchant, toAccountId: input.toAccountId ?? null }),
    merchant,
    note: input.note || null,
  };
  const draft = buildDraft(userId, fields, key, 'manual');
  const transferCategory = categoryByCode(books, CATEGORY.transferAntarAkun).id;
  return db.transaction(async (tx) => {
    const result = await postEntry(tx, { ...draft, createdByUserId: userId });
    if (result.created) {
      await tx
        .update(journalEntries)
        .set({
          tags: input.tags,
          attachmentFileId: input.attachmentFileId ?? null,
          categoryId: input.type === 'transfer' ? transferCategory : categoryId,
          ...locationColumns(input.location),
        })
        .where(eq(journalEntries.id, result.entryId));
    }
    return result.entryId;
  });
}

// ---------------------------------------------------------------------------
// Edit, recategorize, delete
// ---------------------------------------------------------------------------

/** Reverses a transaction and every posted adjustment of it; the root becomes void. */
async function reverseChain(tx: Tx, userId: string, rootId: string): Promise<string[]> {
  const adjustments = await tx
    .select({ id: journalEntries.id })
    .from(journalEntries)
    .where(and(eq(journalEntries.ownerUserId, userId), eq(journalEntries.adjustsEntryId, rootId), eq(journalEntries.status, 'posted')));
  const reversed: string[] = [];
  for (const a of adjustments) {
    const r = await reverseEntry(tx, userId, a.id);
    if (r) reversed.push(r.entryId);
  }
  const r = await reverseEntry(tx, userId, rootId);
  if (r) reversed.push(r.entryId);
  return reversed;
}

/** Moves a transaction's amount from its current category to another (reclassification, original date). */
async function recategorize(tx: Tx, books: Books, root: EntryRow, lines: LineMap, newCategoryId: string): Promise<boolean> {
  if (root.categoryId === newCategoryId) return false;
  let fromAccountId: string | null = null;
  for (const accountId of lines.keys()) {
    const a = books.accounts.get(accountId);
    if (a?.subtype === 'category' && a.categoryId === root.categoryId && (lines.get(accountId) ?? 0) !== 0) fromAccountId = accountId;
  }
  if (fromAccountId) {
    const held = lines.get(fromAccountId) ?? 0;
    const [count] = await tx
      .select({ n: sql<string>`count(*)` })
      .from(journalEntries)
      .where(and(eq(journalEntries.ownerUserId, books.userId), eq(journalEntries.adjustsEntryId, root.id), eq(journalEntries.kind, 'reclassification')));
    await postEntry(
      tx,
      recategorizeEntry({
        userId: books.userId,
        currency: CURRENCY,
        occurredAt: root.occurredAt.toISOString(),
        description: `Ubah kategori: ${root.description}`,
        idempotencyKey: `entry.recategorized:${root.id}:${Number(count?.n ?? 0) + 1}:${books.userId}`,
        source: root.source,
        from: { kind: 'account', accountId: fromAccountId },
        to: { kind: 'category', categoryId: newCategoryId },
        amountMinor: held,
        adjustsEntryId: root.id,
      }),
    );
  }
  await tx.update(journalEntries).set({ categoryId: newCategoryId }).where(eq(journalEntries.id, root.id));
  return true;
}

/** Refunds follow their purchase's category so both net to zero in category totals. */
async function recategorizeRefunds(tx: Tx, books: Books, purchaseId: string, newCategoryId: string): Promise<void> {
  const refunds = await tx
    .select()
    .from(journalEntries)
    .where(and(eq(journalEntries.ownerUserId, books.userId), eq(journalEntries.refundOfEntryId, purchaseId), eq(journalEntries.status, 'posted')));
  if (refunds.length === 0) return;
  const { lines } = await effectiveLines(
    tx,
    books.userId,
    refunds.map((r) => r.id),
  );
  for (const r of refunds) await recategorize(tx, books, r, lines.get(r.id) ?? new Map(), newCategoryId);
}

function sameInstant(a: string, b: string): boolean {
  return new Date(a).getTime() === new Date(b).getTime();
}

/** Applies an edit and returns the id of the current version (a new id when money fields changed). */
export async function editTransaction(userId: string, id: string, input: EditInput): Promise<string> {
  const books = await loadBooks(db, userId);
  const root = await loadRoot(db, userId, id);
  if (root.id !== id) throw errors.unprocessable('transaction_not_found');
  if (root.status === 'void') throw errors.conflict('transaction_changed');
  const [computed] = await buildViews(db, books, [root]);
  if (!computed) throw errors.notFound('transaction_not_found');
  const cur = computed.view;

  const wantsMoneyChange =
    input.type !== undefined ||
    input.amountMinor !== undefined ||
    input.accountId !== undefined ||
    input.toAccountId !== undefined ||
    input.feeMinor !== undefined ||
    input.occurredAt !== undefined ||
    input.categoryId !== undefined;
  if (wantsMoneyChange && !cur.editable) throw errors.conflict('transaction_not_editable');

  const type: ManualTransactionType = input.type ?? (cur.type as ManualTransactionType);
  const accountId = input.accountId ?? cur.account?.id;
  const kind = kindOfType(type);
  const merchant = input.merchant !== undefined ? input.merchant || null : root.merchant;
  const description = input.description !== undefined ? input.description || root.description : root.description;
  const note = input.note !== undefined ? input.note || null : root.note;

  let moneyChanged = false;
  let fields: MoneyFields | null = null;
  let categoryId: string | null = null;
  if (wantsMoneyChange) {
    if (!accountId) throw errors.unprocessable('account_not_found');
    const toAccountId = type === 'transfer' ? (input.toAccountId !== undefined ? (input.toAccountId ?? null) : (cur.toAccount?.id ?? null)) : null;
    const feeMinor = type === 'transfer' ? (input.feeMinor !== undefined ? (input.feeMinor ?? 0) : cur.feeMinor) : 0;
    if (type === 'transfer' && (!toAccountId || toAccountId === accountId)) throw errors.unprocessable('transfer_needs_two_accounts');
    const keepCategory = cur.category && cur.category.kind === kind ? cur.category.id : null;
    categoryId = kind ? await resolveCategory(books, { type, categoryId: input.categoryId ?? keepCategory, merchant, description, amountMinor: input.amountMinor ?? cur.amountMinor }) : null;
    fields = {
      type,
      amountMinor: input.amountMinor ?? cur.amountMinor,
      accountId,
      toAccountId,
      feeMinor,
      categoryId,
      occurredAt: input.occurredAt ?? cur.occurredAt,
      description,
      merchant,
      note,
    };
    moneyChanged =
      fields.type !== cur.type ||
      fields.amountMinor !== cur.amountMinor ||
      fields.accountId !== cur.account?.id ||
      (type === 'transfer' && (fields.toAccountId !== cur.toAccount?.id || fields.feeMinor !== cur.feeMinor)) ||
      !sameInstant(fields.occurredAt, cur.occurredAt);
    if (moneyChanged) {
      if (fields.accountId !== cur.account?.id) userAccount(books, fields.accountId);
      if (fields.toAccountId && fields.toAccountId !== cur.toAccount?.id) userAccount(books, fields.toAccountId);
    }
  }
  if (input.attachmentFileId) await assertOwnFile(db, userId, input.attachmentFileId);

  const refunds = await activeRefunds(db, userId, [root.id]);
  const refunded = refunds.reduce((s, r) => s + r.amount, 0);
  if (moneyChanged && fields && refunds.length > 0) {
    if (fields.type !== 'expense') throw errors.conflict('transaction_has_refunds');
    if (fields.amountMinor < refunded) throw errors.unprocessable('amount_below_refunds');
  }

  const annotations = {
    description,
    merchant,
    note,
    ...(input.tags !== undefined ? { tags: input.tags } : {}),
    ...(input.attachmentFileId !== undefined ? { attachmentFileId: input.attachmentFileId ?? null } : {}),
    ...(input.location !== undefined ? locationColumns(input.location) : locationColumnsOf(root)),
  };
  const transferCategory = categoryByCode(books, CATEGORY.transferAntarAkun).id;

  return db.transaction(async (tx) => {
    if (moneyChanged && fields) {
      await reverseChain(tx, userId, root.id);
      await tx.update(journalEntries).set({ voidReason: 'superseded' }).where(eq(journalEntries.id, root.id));
      const draft = buildDraft(userId, fields, `entry.edited:${root.id}:1:${userId}`, root.source);
      const next = await postEntry(tx, { ...draft, createdByUserId: userId });
      await tx
        .update(journalEntries)
        .set({
          ...annotations,
          tags: input.tags ?? root.tags,
          attachmentFileId: input.attachmentFileId !== undefined ? (input.attachmentFileId ?? null) : root.attachmentFileId,
          categoryId: fields.type === 'transfer' ? transferCategory : fields.categoryId,
          supersedesEntryId: root.id,
          billId: root.billId,
        })
        .where(eq(journalEntries.id, next.entryId));
      if (refunds.length > 0) {
        await tx.update(journalEntries).set({ refundOfEntryId: next.entryId }).where(and(eq(journalEntries.ownerUserId, userId), eq(journalEntries.refundOfEntryId, root.id)));
        if (fields.categoryId && fields.categoryId !== root.categoryId) await recategorizeRefunds(tx, books, next.entryId, fields.categoryId);
      }
      return next.entryId;
    }
    if (categoryId && kind && categoryId !== root.categoryId) {
      await recategorize(tx, books, root, computed.lines, categoryId);
      await recategorizeRefunds(tx, books, root.id, categoryId);
    }
    await tx.update(journalEntries).set(annotations).where(eq(journalEntries.id, root.id));
    return root.id;
  });
}

export async function deleteTransaction(userId: string, id: string): Promise<string[]> {
  const books = await loadBooks(db, userId);
  const root = await loadRoot(db, userId, id);
  if (root.id !== id) throw errors.unprocessable('transaction_not_found');
  if (root.status === 'void') throw errors.conflict('transaction_changed');
  const [computed] = await buildViews(db, books, [root]);
  if (!computed?.view.deletable) throw errors.conflict('transaction_not_deletable');
  if ((await activeRefunds(db, userId, [root.id])).length > 0) throw errors.conflict('transaction_has_refunds');
  return db.transaction((tx) => reverseChain(tx, userId, root.id));
}

// ---------------------------------------------------------------------------
// Refunds, similar transactions, bulk edit
// ---------------------------------------------------------------------------

export async function createRefund(userId: string, id: string, input: RefundInput): Promise<string> {
  const key = `manual:${input.id}`;
  const existing = await entryByKey(db, userId, key);
  if (existing) return existing;
  const books = await loadBooks(db, userId);
  const root = await loadRoot(db, userId, id);
  const [computed] = await buildViews(db, books, [root]);
  if (!computed || root.id !== id || root.status !== 'posted' || computed.view.type !== 'expense' || !root.categoryId) {
    throw errors.conflict('refund_not_allowed');
  }
  const refunded = (await activeRefunds(db, userId, [root.id])).reduce((s, r) => s + r.amount, 0);
  if (input.amountMinor > computed.view.amountMinor - refunded) throw errors.unprocessable('refund_exceeds_purchase');
  const accountId = input.accountId ?? computed.view.account?.id;
  if (!accountId) throw errors.unprocessable('account_not_found');
  userAccount(books, accountId);
  const draft = refundEntry({
    userId,
    currency: CURRENCY,
    occurredAt: input.occurredAt ?? new Date().toISOString(),
    description: `Refund: ${root.description}`,
    idempotencyKey: key,
    source: 'manual',
    merchant: root.merchant,
    note: input.note ?? null,
    accountId,
    amountMinor: input.amountMinor,
    category: { categoryId: root.categoryId },
    refundOfEntryId: root.id,
  });
  const result = await postEntry(db, { ...draft, createdByUserId: userId });
  return result.entryId;
}

async function sameMerchantRoots(executor: DbOrTx, userId: string, merchant: string, excludeId?: string): Promise<EntryRow[]> {
  const rows = await executor
    .select()
    .from(journalEntries)
    .where(
      and(
        eq(journalEntries.ownerUserId, userId),
        eq(journalEntries.status, 'posted'),
        eq(journalEntries.kind, 'standard'),
        isNull(journalEntries.adjustsEntryId),
        isNull(journalEntries.refundOfEntryId),
        isNotNull(journalEntries.merchant),
        excludeId ? ne(journalEntries.id, excludeId) : undefined,
      ),
    )
    .orderBy(desc(journalEntries.occurredAt))
    .limit(2000);
  return rows.filter((r) => containsWords(normalizeMerchant(r.merchant), merchant));
}

/** Past transactions with the same merchant in another category ("Terapkan juga ke N transaksi serupa?"). */
export async function similarTransactions(userId: string, id: string): Promise<SimilarTransactions> {
  const books = await loadBooks(db, userId);
  const root = await loadRoot(db, userId, id);
  const merchant = normalizeMerchant(root.merchant);
  if (!merchant || !root.categoryId) return { merchant: root.merchant, count: 0, entryIds: [] };
  const kind = books.categories.get(root.categoryId)?.kind;
  const rows = (await sameMerchantRoots(db, userId, merchant, root.id)).filter(
    (r) => normalizeMerchant(r.merchant) === merchant && r.categoryId !== root.categoryId && !MANAGED_SOURCES.has(r.source),
  );
  const views = await buildViews(db, books, rows);
  const ids = views.filter((v) => v.view.editable && v.view.category?.kind === kind).map((v) => v.view.id);
  return { merchant: root.merchant, count: ids.length, entryIds: ids.slice(0, 200) };
}

/** Recategorizes the user's editable transactions whose merchant contains the pattern. Returns how many changed. */
export async function applyCategoryToMerchant(tx: Tx, userId: string, pattern: string, categoryId: string): Promise<number> {
  const books = await loadBooks(tx, userId);
  const target = books.categories.get(categoryId);
  if (!target) return 0;
  const rows = (await sameMerchantRoots(tx, userId, pattern)).filter((r) => r.categoryId !== categoryId && !MANAGED_SOURCES.has(r.source));
  const views = await buildViews(tx, books, rows);
  let changed = 0;
  for (const [i, row] of rows.entries()) {
    const c = views[i];
    if (!c?.view.editable || c.view.category?.kind !== target.kind) continue;
    if (await recategorize(tx, books, row, c.lines, categoryId)) {
      await recategorizeRefunds(tx, books, row.id, categoryId);
      changed += 1;
    }
  }
  return changed;
}

export async function bulkEdit(userId: string, input: BulkInput): Promise<BulkEditResult> {
  const books = await loadBooks(db, userId);
  const results: BulkEditResult['results'] = [];
  const target = input.categoryId ? books.categories.get(input.categoryId) : undefined;
  if (input.categoryId && (!target || target.isSystem)) throw errors.unprocessable('category_not_pickable');
  for (const id of new Set(input.entryIds)) {
    const [row] = await db
      .select()
      .from(journalEntries)
      .where(and(eq(journalEntries.id, id), eq(journalEntries.ownerUserId, userId)))
      .limit(1);
    if (!row || row.status === 'void' || row.adjustsEntryId || row.kind === 'reversal') {
      results.push({ id, status: 'not_found' });
      continue;
    }
    const [c] = await buildViews(db, books, [row]);
    if (!c) {
      results.push({ id, status: 'not_found' });
      continue;
    }
    let changed = false;
    let skipped: string | null = null;
    await db.transaction(async (tx) => {
      if (target) {
        if (!c.view.editable) skipped = 'not_editable';
        else if (c.view.category?.kind !== target.kind) skipped = 'category_kind_mismatch';
        else if (await recategorize(tx, books, row, c.lines, target.id)) {
          await recategorizeRefunds(tx, books, row.id, target.id);
          changed = true;
        }
      }
      if (input.addTags?.length || input.removeTags?.length) {
        const tags = new Set(row.tags);
        for (const t of input.addTags ?? []) tags.add(t);
        for (const t of input.removeTags ?? []) tags.delete(t);
        const next = [...tags].slice(0, 10);
        if (next.join('\u0000') !== row.tags.join('\u0000')) {
          await tx.update(journalEntries).set({ tags: next }).where(eq(journalEntries.id, row.id));
          changed = true;
        }
      }
    });
    if (changed) results.push({ id, status: 'updated' });
    else if (skipped) results.push({ id, status: 'skipped', reason: skipped });
    else results.push({ id, status: 'unchanged' });
  }
  return { results };
}

// ---------------------------------------------------------------------------
// Entry defaults and tags
// ---------------------------------------------------------------------------

export async function transactionMeta(userId: string): Promise<TransactionMeta> {
  const books = await loadBooks(db, userId);
  const rows = await db
    .select()
    .from(journalEntries)
    .where(and(eq(journalEntries.ownerUserId, userId), ne(journalEntries.kind, 'reversal'), isNull(journalEntries.adjustsEntryId), inArray(journalEntries.source, ['manual'])))
    .orderBy(desc(journalEntries.createdAt))
    .limit(60);
  const views = await buildViews(db, books, rows);
  const usable = (id: string | undefined) => (id && books.accounts.get(id) && !books.accounts.get(id)?.archivedAt ? id : null);
  const firstOf = (type: TransactionType) => usable(views.find((v) => v.view.type === type)?.view.account?.id);
  const tagRows = await db
    .select({ tags: journalEntries.tags })
    .from(journalEntries)
    .where(and(eq(journalEntries.ownerUserId, userId), sql`cardinality(${journalEntries.tags}) > 0`))
    .orderBy(desc(journalEntries.createdAt))
    .limit(300);
  const tags: string[] = [];
  for (const r of tagRows) for (const t of r.tags) if (!tags.includes(t)) tags.push(t);
  const lastAny = views.map((v) => usable(v.view.account?.id)).find(Boolean) ?? null;
  return {
    lastAccountId: lastAny,
    lastAccountByType: { expense: firstOf('expense'), income: firstOf('income'), transfer: firstOf('transfer') },
    tags: tags.slice(0, 50),
  };
}
