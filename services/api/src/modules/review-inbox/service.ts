// Review Inbox (F1 items 8-9): views grouped by day with confidence, confirm
// with edits (posting through the ledger, or linking to a bill payment or an
// existing entry so money is never counted twice), ignore, merge, bulk
// confirm, undo, auto-confirm rules, and learning from corrections (account
// mappings and category rules update immediately).
import {
  accountMappings,
  autoConfirmRules,
  billParticipants,
  billPayers,
  captureCandidates,
  captureEvents,
  captureLinks,
  categories,
  categoryRules,
  dedupeGroups,
  journalEntries,
  ledgerAccounts,
  users,
  type CandidateSuggestion,
} from '@finly/db';
import { CATEGORY, expenseEntry, incomeEntry, localDay, newId, transferEntry, type EntryDraft } from '@finly/domain';
import { AUTO_CONFIRM_MIN_CONFIDENCE } from '@finly/parsers';
import type {
  AutoConfirmRuleOffer,
  BulkConfirmResult,
  CandidateConfirmInput,
  CandidateConfirmResult,
  CandidateListQuery,
  CandidatePage,
  CandidateSuggestionView,
  CandidateView,
  ConfidenceLevel,
  ReviewSummary,
} from '@finly/validation';
import { CandidateConfirmInput as ConfirmSchema } from '@finly/validation';
import { and, count, desc, eq, gte, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import { normalizeMerchant, predictCategory } from '../../core/categorize.ts';
import { db, type DbOrTx, type Tx } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { accountBalance, findCategory, postEntry } from '../../core/ledger.ts';
import { decodeCursor, encodeCursor } from '../../core/pagination.ts';
import { invalidate } from '../../core/realtime.ts';
import { AUTO_CONFIRM_CHANNELS, CAPTURE_KEYS, captureAccounts, displayName, JOURNAL_SOURCE_OF_CHANNEL, loadSources, sourceName } from '../captures/lib.ts';
import { pairAmounts } from '../captures/enrich.ts';
import { deleteTransaction } from '../transactions/service.ts';

type Row = typeof captureCandidates.$inferSelect;
type ConfirmInput = ReturnType<typeof ConfirmSchema.parse>;

const KEYS = [...CAPTURE_KEYS, ['transactions'], ['accounts'], ['money'], ['bills']];

// ---------------------------------------------------------------------------
// Views
// ---------------------------------------------------------------------------

export function confidenceLevel(row: Pick<Row, 'confidence' | 'ledgerAccountId' | 'accountSource' | 'txType' | 'transferAccountId' | 'categoryId' | 'suggestion'>): ConfidenceLevel {
  const c = row.confidence;
  const core = Math.min(c.amount ?? 0, c.direction ?? 0);
  if (core < 0.8 || (c.overall ?? 1) < 0.6) return 'low';
  if (!row.ledgerAccountId || row.accountSource === 'guess') return 'medium';
  if (row.txType === 'transfer' && !row.transferAccountId) return 'medium';
  if (row.txType !== 'transfer' && (c.category ?? 0) < 0.5) return 'medium';
  if (row.suggestion) return 'medium';
  return 'high';
}

function titleOf(row: Row, source: string | null): string {
  return row.merchant ?? displayName(row.counterpartyName) ?? source ?? (row.direction === 'in' ? 'Uang masuk' : 'Uang keluar');
}

function transferTitle(r: Row, accounts: Map<string, { name: string }>): string | null {
  if (r.txType !== 'transfer' || !r.transferAccountId) return null;
  const other = accounts.get(r.transferAccountId)?.name;
  if (!other) return null;
  return r.direction === 'out' ? `Transfer ke ${other}` : `Transfer dari ${other}`;
}

async function buildViews(executor: DbOrTx, userId: string, rows: readonly Row[]): Promise<CandidateView[]> {
  if (rows.length === 0) return [];
  const sources = await loadSources(executor);
  const [user] = await executor.select({ timezone: users.timezone }).from(users).where(eq(users.id, userId)).limit(1);
  const tz = user?.timezone ?? 'Asia/Jakarta';

  const accountIds = [...new Set(rows.flatMap((r) => [r.ledgerAccountId, r.transferAccountId]).filter((v): v is string => Boolean(v)))];
  const accounts = accountIds.length
    ? await executor
        .select({ id: ledgerAccounts.id, name: ledgerAccounts.name, subtype: ledgerAccounts.subtype })
        .from(ledgerAccounts)
        .where(and(eq(ledgerAccounts.ownerUserId, userId), inArray(ledgerAccounts.id, accountIds)))
    : [];
  const accountById = new Map(accounts.map((a) => [a.id, { id: a.id, name: a.name ?? '', subtype: a.subtype }]));

  const categoryIds = [...new Set(rows.map((r) => r.categoryId).filter((v): v is string => Boolean(v)))];
  const cats = categoryIds.length ? await executor.select().from(categories).where(inArray(categories.id, categoryIds)) : [];
  const categoryById = new Map(cats.map((c) => [c.id, { id: c.id, code: c.code, nameId: c.nameId, nameEn: c.nameEn, icon: c.icon, color: c.color }]));

  // Provenance: every candidate of the same dedupe group, with its event.
  const groupIds = [...new Set(rows.map((r) => r.dedupeGroupId).filter((v): v is string => Boolean(v)))];
  const members = groupIds.length
    ? await executor
        .select({ c: captureCandidates, rawEnc: captureEvents.rawEnc, rawExpiresAt: captureEvents.rawExpiresAt, receivedAt: captureEvents.receivedAt, parserId: captureEvents.parserId })
        .from(captureCandidates)
        .leftJoin(captureEvents, eq(captureEvents.id, captureCandidates.captureEventId))
        .where(and(eq(captureCandidates.userId, userId), inArray(captureCandidates.dedupeGroupId, groupIds)))
        .orderBy(captureCandidates.createdAt)
    : [];
  const now = Date.now();

  // Settlement suggestions name the debtor.
  const debtorIds = rows.map((r) => (r.suggestion?.type === 'settlement_match' ? (r.suggestion.debtorUserId as string | null) : null)).filter((v): v is string => Boolean(v));
  const debtors = debtorIds.length ? await executor.select({ id: users.id, displayName: users.displayName }).from(users).where(inArray(users.id, debtorIds)) : [];
  const debtorName = new Map(debtors.map((d) => [d.id, d.displayName]));

  // Undo is possible while the posted entry is untouched (not settled through the settlement flow).
  const entryIds = [...new Set(rows.map((r) => r.journalEntryId).filter((v): v is string => Boolean(v)))];
  const entries = entryIds.length
    ? await executor.select({ id: journalEntries.id, status: journalEntries.status, source: journalEntries.source }).from(journalEntries).where(inArray(journalEntries.id, entryIds))
    : [];
  const entryById = new Map(entries.map((e) => [e.id, e]));

  return rows.map((r) => {
    const name = sourceName(sources, r.sourceCode);
    const s = r.suggestion;
    const suggestion: CandidateSuggestionView | null = s
      ? {
          type: s.type,
          confidence: typeof s.confidence === 'number' ? s.confidence : 0.5,
          pairCandidateId: (s.pairCandidateId as string | null | undefined) ?? null,
          billId: (s.billId as string | null | undefined) ?? null,
          billTitle: (s.billTitle as string | null | undefined) ?? null,
          obligationId: (s.obligationId as string | null | undefined) ?? null,
          debtorName: s.debtorUserId ? (debtorName.get(s.debtorUserId as string) ?? null) : null,
          entryId: (s.entryId as string | null | undefined) ?? null,
          entryDescription: (s.entryDescription as string | null | undefined) ?? null,
        }
      : null;
    const entry = r.journalEntryId ? entryById.get(r.journalEntryId) : undefined;
    const canUndo =
      r.status === 'ignored' ||
      r.status === 'merged' ||
      (r.status === 'confirmed' && Boolean(entry) && entry?.status === 'posted' && entry?.source !== 'settlement');
    return {
      id: r.id,
      status: r.status,
      channel: r.channel,
      sourceCode: r.sourceCode,
      sourceName: name,
      direction: r.direction,
      amountMinor: r.amountMinor,
      currency: r.currency,
      occurredAt: r.occurredAt.toISOString(),
      localDay: localDay(r.occurredAt, tz),
      title: transferTitle(r, accountById) ?? titleOf(r, name),
      accountHint: r.accountHint,
      account: r.ledgerAccountId ? (accountById.get(r.ledgerAccountId) ?? null) : null,
      accountSource: r.accountSource,
      counterpartyName: r.counterpartyName,
      merchant: r.merchant,
      channelType: r.channelType,
      reference: r.reference,
      balanceAfterMinor: r.balanceAfterMinor,
      feeMinor: r.feeMinor,
      txType: r.txType ?? (r.direction === 'in' ? 'income' : 'expense'),
      transferAccount: r.transferAccountId ? (accountById.get(r.transferAccountId) ?? null) : null,
      category: r.categoryId ? (categoryById.get(r.categoryId) ?? null) : null,
      confidence: r.confidence,
      confidenceLevel: confidenceLevel(r),
      suggestion,
      verified: r.verified,
      autoConfirmed: Boolean(r.autoConfirmRuleId),
      journalEntryId: r.journalEntryId,
      reviewedAt: r.reviewedAt?.toISOString() ?? null,
      canUndo,
      provenance: members
        .filter((m) => m.c.dedupeGroupId === r.dedupeGroupId)
        .map((m) => ({
          candidateId: m.c.id,
          captureEventId: m.c.captureEventId,
          channel: m.c.channel,
          sourceCode: m.c.sourceCode,
          sourceName: sourceName(sources, m.c.sourceCode),
          receivedAt: (m.receivedAt ?? m.c.createdAt).toISOString(),
          verified: m.c.verified,
          parserId: m.parserId ?? null,
          hasRaw: Boolean(m.rawEnc) && (!m.rawExpiresAt || m.rawExpiresAt.getTime() > now),
        })),
    };
  });
}

async function loadOwned(executor: DbOrTx, userId: string, id: string): Promise<Row> {
  const [row] = await executor
    .select()
    .from(captureCandidates)
    .where(and(eq(captureCandidates.id, id), eq(captureCandidates.userId, userId)))
    .limit(1);
  if (!row) throw errors.notFound('capture_candidate_not_found');
  return row;
}

export async function getCandidate(userId: string, id: string): Promise<CandidateView> {
  const [view] = await buildViews(db, userId, [await loadOwned(db, userId, id)]);
  if (!view) throw errors.notFound('capture_candidate_not_found');
  return view;
}

async function pendingCount(userId: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(captureCandidates)
    .where(and(eq(captureCandidates.userId, userId), eq(captureCandidates.status, 'pending')));
  return Number(row?.n ?? 0);
}

export async function listCandidates(userId: string, q: CandidateListQuery): Promise<CandidatePage> {
  const cursor = decodeCursor(q.cursor);
  const statuses = q.status === 'pending' ? (['pending'] as const) : q.status === 'reviewed' ? (['confirmed', 'ignored'] as const) : (['pending', 'confirmed', 'ignored'] as const);
  // Pending: by occurrence; reviewed: most recently reviewed first (for undo).
  const timeCol = q.status === 'reviewed' ? sql`coalesce(${captureCandidates.reviewedAt}, ${captureCandidates.occurredAt})` : sql`${captureCandidates.occurredAt}`;
  const conditions = [eq(captureCandidates.userId, userId), inArray(captureCandidates.status, [...statuses])];
  if (cursor) conditions.push(sql`(${timeCol}, ${captureCandidates.id}) < (${new Date(cursor.t)}, ${cursor.id})`);
  const rows = await db
    .select()
    .from(captureCandidates)
    .where(and(...conditions))
    .orderBy(desc(timeCol), desc(captureCandidates.id))
    .limit(q.limit + 1);
  const page = rows.slice(0, q.limit);
  const last = page[page.length - 1];
  const next = rows.length > q.limit && last ? encodeCursor(q.status === 'reviewed' ? (last.reviewedAt ?? last.occurredAt) : last.occurredAt, last.id) : null;
  return { items: await buildViews(db, userId, page), nextCursor: next, pendingCount: await pendingCount(userId) };
}

export async function reviewSummary(userId: string): Promise<ReviewSummary> {
  const pending = await db
    .select()
    .from(captureCandidates)
    .where(and(eq(captureCandidates.userId, userId), eq(captureCandidates.status, 'pending')));
  const since = new Date(Date.now() - 24 * 3_600_000);
  const [auto] = await db
    .select({ n: count() })
    .from(captureCandidates)
    .where(and(eq(captureCandidates.userId, userId), eq(captureCandidates.status, 'confirmed'), gte(captureCandidates.reviewedAt, since), sql`${captureCandidates.autoConfirmRuleId} IS NOT NULL`));
  return {
    pendingCount: pending.length,
    lowConfidenceCount: pending.filter((r) => confidenceLevel(r) === 'low').length,
    needsAccountCount: pending.filter((r) => !r.ledgerAccountId).length,
    autoConfirmedToday: Number(auto?.n ?? 0),
  };
}

// ---------------------------------------------------------------------------
// Learning
// ---------------------------------------------------------------------------

/**
 * Remembers source + hint -> account and applies it to the other pending
 * captures of that source that had no account or only a guess (ask once).
 */
export async function rememberMapping(tx: DbOrTx, userId: string, sourceCode: string | null, accountHint: string | null, accountId: string): Promise<void> {
  if (!sourceCode) return;
  const hint = accountHint ?? '';
  await tx
    .insert(accountMappings)
    .values({ userId, sourceCode, accountHint: hint, ledgerAccountId: accountId })
    .onConflictDoUpdate({ target: [accountMappings.userId, accountMappings.sourceCode, accountMappings.accountHint], set: { ledgerAccountId: accountId } });
  await tx
    .update(captureCandidates)
    .set({ ledgerAccountId: accountId, accountSource: 'mapping' })
    .where(
      and(
        eq(captureCandidates.userId, userId),
        eq(captureCandidates.status, 'pending'),
        eq(captureCandidates.sourceCode, sourceCode),
        hint ? eq(captureCandidates.accountHint, hint) : sql`true`,
        or(isNull(captureCandidates.ledgerAccountId), eq(captureCandidates.accountSource, 'guess')),
      ),
    );
}

async function upsertRule(tx: Tx, userId: string, rule: { matchField: 'merchant' | 'counterparty'; pattern: string; direction: 'in' | 'out' | null; categoryId: string; isTransfer: boolean }): Promise<void> {
  const [existing] = await tx
    .select({ id: categoryRules.id })
    .from(categoryRules)
    .where(
      and(
        eq(categoryRules.userId, userId),
        eq(categoryRules.matchField, rule.matchField),
        eq(categoryRules.pattern, rule.pattern),
        eq(categoryRules.isTransfer, rule.isTransfer),
        rule.direction ? or(eq(categoryRules.direction, rule.direction), isNull(categoryRules.direction)) : sql`true`,
      ),
    )
    .limit(1);
  if (existing) await tx.update(categoryRules).set({ categoryId: rule.categoryId, direction: rule.direction, updatedAt: new Date() }).where(eq(categoryRules.id, existing.id));
  else await tx.insert(categoryRules).values({ userId, ...rule });
}

/** Rp 50.000 steps above the largest confirmed amount. */
function suggestedCap(maxMinor: number): number {
  const step = 5_000_000;
  return Math.max(step, Math.ceil(maxMinor / step) * step);
}

async function ruleOffer(userId: string, row: Row): Promise<AutoConfirmRuleOffer | null> {
  if (!row.sourceCode || !row.verified || !AUTO_CONFIRM_CHANNELS.has(row.channel) || row.txType === 'transfer') return null;
  const [rule] = await db
    .select({ id: autoConfirmRules.id })
    .from(autoConfirmRules)
    .where(and(eq(autoConfirmRules.userId, userId), eq(autoConfirmRules.sourceCode, row.sourceCode)))
    .limit(1);
  if (rule) return null;
  const since = new Date(Date.now() - 60 * 86_400_000);
  const confirmed = await db
    .select({ amountMinor: captureCandidates.amountMinor })
    .from(captureCandidates)
    .where(
      and(
        eq(captureCandidates.userId, userId),
        eq(captureCandidates.sourceCode, row.sourceCode),
        eq(captureCandidates.direction, row.direction),
        eq(captureCandidates.status, 'confirmed'),
        eq(captureCandidates.txType, row.direction === 'in' ? 'income' : 'expense'),
        gte(captureCandidates.reviewedAt, since),
      ),
    );
  if (confirmed.length < 3) return null;
  const sources = await loadSources();
  return {
    sourceCode: row.sourceCode,
    sourceName: sourceName(sources, row.sourceCode) ?? row.sourceCode,
    direction: row.direction,
    maxAmountMinor: suggestedCap(Math.max(...confirmed.map((c) => c.amountMinor))),
  };
}

// ---------------------------------------------------------------------------
// Confirm, link, ignore, merge, undo
// ---------------------------------------------------------------------------

/** Each confirm of a candidate posts under a new key (an undone confirm's entry stays void). */
async function attemptNumber(executor: DbOrTx, userId: string, candidateId: string): Promise<number> {
  const [row] = await executor
    .select({ n: count() })
    .from(journalEntries)
    .where(and(eq(journalEntries.ownerUserId, userId), sql`${journalEntries.idempotencyKey} like ${`capture.confirmed:${candidateId}:%`}`));
  return Number(row?.n ?? 0) + 1;
}

/** Marks a pending candidate confirmed by linking it to an entry that already counts the money. */
async function linkCandidate(userId: string, row: Row, entryId: string, accountId: string | null, remember: boolean): Promise<CandidateConfirmResult> {
  await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(captureCandidates)
      .set({ status: 'confirmed', journalEntryId: entryId, reviewedAt: new Date(), ledgerAccountId: accountId ?? row.ledgerAccountId })
      .where(and(eq(captureCandidates.id, row.id), eq(captureCandidates.status, 'pending')))
      .returning({ id: captureCandidates.id });
    if (!updated) throw errors.conflict('candidate_not_pending');
    await tx.insert(captureLinks).values({ journalEntryId: entryId, captureCandidateId: row.id, linkKind: 'matched' });
    if (row.dedupeGroupId) {
      await tx
        .update(captureCandidates)
        .set({ journalEntryId: entryId })
        .where(and(eq(captureCandidates.dedupeGroupId, row.dedupeGroupId), eq(captureCandidates.status, 'merged')));
    }
    const acct = accountId ?? row.ledgerAccountId;
    if (remember && acct) await rememberMapping(tx, userId, row.sourceCode, row.accountHint, acct);
  });
  invalidate({ userIds: [userId] }, KEYS);
  return { candidate: await getCandidate(userId, row.id), entryId, ruleOffer: null, categoryRuleCreated: false, balanceCheck: null };
}

async function linkToBill(userId: string, row: Row, billId: string, input: ConfirmInput): Promise<CandidateConfirmResult> {
  if (row.direction !== 'out') throw errors.unprocessable('bill_link_needs_debit');
  const [payer] = await db
    .select({ id: billPayers.id })
    .from(billPayers)
    .innerJoin(billParticipants, eq(billParticipants.id, billPayers.participantId))
    .where(and(eq(billPayers.billId, billId), eq(billParticipants.userId, userId)))
    .limit(1);
  if (!payer) throw errors.notFound('bill_not_found');
  const [entry] = await db
    .select({ id: journalEntries.id })
    .from(journalEntries)
    .where(
      and(
        eq(journalEntries.ownerUserId, userId),
        eq(journalEntries.billId, billId),
        eq(journalEntries.source, 'split_bill'),
        eq(journalEntries.kind, 'standard'),
        eq(journalEntries.status, 'posted'),
      ),
    )
    .orderBy(journalEntries.createdAt)
    .limit(1);
  if (!entry) throw errors.unprocessable('bill_not_published');
  return linkCandidate(userId, row, entry.id, input.accountId ?? null, input.rememberAccount);
}

async function linkToEntry(userId: string, row: Row, entryId: string, input: ConfirmInput): Promise<CandidateConfirmResult> {
  const [entry] = await db
    .select({ id: journalEntries.id, status: journalEntries.status })
    .from(journalEntries)
    .where(and(eq(journalEntries.id, entryId), eq(journalEntries.ownerUserId, userId)))
    .limit(1);
  if (!entry) throw errors.notFound('transaction_not_found');
  if (entry.status !== 'posted') throw errors.unprocessable('transaction_not_posted');
  return linkCandidate(userId, row, entry.id, input.accountId ?? null, input.rememberAccount);
}

function description(row: Row, txType: string, merchant: string | null, toAccountName: string | null): string {
  if (txType === 'transfer') return toAccountName ? `Transfer ke ${toAccountName}` : 'Transfer antar akun';
  if (merchant) return merchant;
  const person = displayName(row.counterpartyName);
  if (person) return row.direction === 'in' ? `Dari ${person}` : `Ke ${person}`;
  return row.direction === 'in' ? 'Pemasukan' : 'Pengeluaran';
}

export interface ConfirmOptions {
  /** Set when an auto-confirm rule confirms (no learning, no rule offer). */
  autoRuleId?: string;
}

export async function confirmCandidate(userId: string, id: string, rawInput: CandidateConfirmInput, options: ConfirmOptions = {}): Promise<CandidateConfirmResult> {
  const input = ConfirmSchema.parse(rawInput);
  const row = await loadOwned(db, userId, id);
  if (row.status !== 'pending') throw errors.conflict('candidate_not_pending');
  if (input.linkBillId) return linkToBill(userId, row, input.linkBillId, input);
  if (input.linkEntryId) return linkToEntry(userId, row, input.linkEntryId, input);

  const accounts = new Map((await captureAccounts(db, userId)).map((a) => [a.id, a]));
  const direction = input.direction ?? row.direction;
  const defaultType = direction === 'in' ? 'income' : 'expense';
  const txType = input.txType ?? (input.direction && input.direction !== row.direction ? defaultType : (row.txType ?? defaultType));
  if (txType === 'income' && direction !== 'in') throw errors.unprocessable('income_needs_money_in');
  if (txType === 'expense' && direction !== 'out') throw errors.unprocessable('expense_needs_money_out');
  const accountId = input.accountId ?? row.ledgerAccountId;
  if (!accountId) throw errors.unprocessable('account_required');
  const account = accounts.get(accountId);
  if (!account) throw errors.unprocessable('account_not_found');
  const amountMinor = input.amountMinor ?? row.amountMinor;
  const occurredAt = input.occurredAt ?? row.occurredAt.toISOString();
  const merchant = input.merchant !== undefined ? input.merchant || null : row.merchant;
  const feeMinor = input.feeMinor ?? row.feeMinor ?? 0;
  const source = JOURNAL_SOURCE_OF_CHANNEL[row.channel];
  const idempotencyKey = `capture.confirmed:${row.id}:${await attemptNumber(db, userId, row.id)}:${userId}`;

  let counterId: string | null = null;
  let pair: Row | null = null;
  let categoryId: string | null = null;
  let draft: EntryDraft;
  // A transfer has no merchant: its description names the accounts.
  const base = { userId, currency: row.currency, occurredAt, idempotencyKey, source, merchant: txType === 'transfer' ? null : merchant, note: input.note ?? null };
  if (txType === 'transfer') {
    counterId = input.transferAccountId !== undefined ? input.transferAccountId : row.transferAccountId;
    if (!counterId) throw errors.unprocessable('transfer_account_required');
    if (counterId === accountId) throw errors.unprocessable('transfer_needs_two_accounts');
    const counter = accounts.get(counterId);
    if (!counter) throw errors.unprocessable('account_not_found');
    if (row.pairCandidateId) {
      const [p] = await db.select().from(captureCandidates).where(and(eq(captureCandidates.id, row.pairCandidateId), eq(captureCandidates.userId, userId))).limit(1);
      pair = p?.status === 'pending' ? p : null;
    }
    const fromId = direction === 'out' ? accountId : counterId;
    const toId = direction === 'out' ? counterId : accountId;
    const toName = (direction === 'out' ? counter.name : account.name) ?? null;
    let amounts = { amountMinor, feeMinor: direction === 'out' ? feeMinor : 0 };
    if (pair) {
      const self = { amountMinor, feeMinor };
      amounts = direction === 'out' ? pairAmounts(self, pair) : pairAmounts(pair, self);
    }
    draft = transferEntry({ ...base, description: description(row, txType, merchant, toName), fromAccountId: fromId, toAccountId: toId, ...amounts });
  } else {
    const wanted = input.categoryId !== undefined ? input.categoryId : row.categoryId;
    const kind = txType === 'income' ? 'income' : 'expense';
    if (wanted) {
      const category = await findCategory(db, userId, { categoryId: wanted });
      if (category.kind !== kind) throw errors.unprocessable('category_kind_mismatch');
      categoryId = category.id;
    } else {
      categoryId = (await predictCategory({ userId, merchant: merchant ?? row.counterpartyName, amount: amountMinor, direction, isPersonTransfer: !merchant })).categoryId;
    }
    const d = description(row, txType, merchant, null);
    draft =
      txType === 'expense'
        ? expenseEntry({ ...base, description: d, accountId, amountMinor, feeMinor, category: { categoryId } })
        : incomeEntry({ ...base, description: d, accountId, amountMinor, category: { categoryId } });
  }

  const transferCategory = txType === 'transfer' ? (await findCategory(db, userId, { categoryCode: CATEGORY.transferAntarAkun })).id : null;
  const learnCategory = !options.autoRuleId && txType !== 'transfer' && input.categoryId && input.categoryId !== row.predictedCategoryId;
  const merchantKey = normalizeMerchant(merchant ?? row.counterpartyName);
  const now = new Date();

  const entryId = await db.transaction(async (tx) => {
    const [claimed] = await tx
      .update(captureCandidates)
      .set({ status: 'confirmed', reviewedAt: now })
      .where(and(eq(captureCandidates.id, row.id), eq(captureCandidates.status, 'pending')))
      .returning({ id: captureCandidates.id });
    if (!claimed) throw errors.conflict('candidate_not_pending');
    const posted = await postEntry(tx, { ...draft, createdByUserId: userId });
    await tx
      .update(journalEntries)
      .set({ categoryId: transferCategory ?? categoryId, note: input.note ?? null })
      .where(eq(journalEntries.id, posted.entryId));
    await tx.insert(captureLinks).values({ journalEntryId: posted.entryId, captureCandidateId: row.id, linkKind: 'created' });
    await tx
      .update(captureCandidates)
      .set({
        journalEntryId: posted.entryId,
        direction,
        amountMinor,
        occurredAt: new Date(occurredAt),
        merchant,
        feeMinor: row.feeMinor === null && feeMinor === 0 ? null : feeMinor,
        txType,
        ledgerAccountId: accountId,
        transferAccountId: counterId,
        categoryId,
        accountSource: input.accountId && input.accountId !== row.ledgerAccountId ? 'user' : row.accountSource,
        autoConfirmRuleId: options.autoRuleId ?? null,
      })
      .where(eq(captureCandidates.id, row.id));
    if (row.dedupeGroupId) {
      await tx
        .update(captureCandidates)
        .set({ journalEntryId: posted.entryId })
        .where(and(eq(captureCandidates.dedupeGroupId, row.dedupeGroupId), eq(captureCandidates.status, 'merged')));
    }
    if (pair && counterId) {
      // The other half of the same transfer: confirmed by the same entry.
      await tx
        .update(captureCandidates)
        .set({ status: 'confirmed', reviewedAt: now, journalEntryId: posted.entryId, txType: 'transfer', ledgerAccountId: counterId, transferAccountId: accountId, categoryId: null })
        .where(and(eq(captureCandidates.id, pair.id), eq(captureCandidates.status, 'pending')));
      await tx.insert(captureLinks).values({ journalEntryId: posted.entryId, captureCandidateId: pair.id, linkKind: 'matched' });
      if (input.rememberAccount) await rememberMapping(tx, userId, pair.sourceCode, pair.accountHint, counterId);
    }
    // Learning: remember the account; corrections become rules immediately.
    if (input.rememberAccount && !options.autoRuleId) await rememberMapping(tx, userId, row.sourceCode, row.accountHint, accountId);
    if (learnCategory && categoryId && merchantKey.length >= 2) {
      await upsertRule(tx, userId, { matchField: 'merchant', pattern: merchantKey, direction, categoryId, isTransfer: false });
    }
    if (!options.autoRuleId && txType === 'transfer' && row.txType !== 'transfer' && row.counterpartyName && transferCategory) {
      const pattern = normalizeMerchant(row.counterpartyName);
      if (pattern.length >= 2) await upsertRule(tx, userId, { matchField: 'counterparty', pattern, direction: null, categoryId: transferCategory, isTransfer: true });
    }
    return posted.entryId;
  });
  invalidate({ userIds: [userId] }, KEYS);

  let balanceCheck: CandidateConfirmResult['balanceCheck'] = null;
  if (row.balanceAfterMinor !== null && account.type === 'asset') {
    const book = await accountBalance(db, accountId);
    if (book !== row.balanceAfterMinor) {
      balanceCheck = { accountId, accountName: account.name ?? '', capturedBalanceMinor: row.balanceAfterMinor, bookBalanceMinor: book };
    }
  }
  const updated = await loadOwned(db, userId, row.id);
  return {
    candidate: (await buildViews(db, userId, [updated]))[0] as CandidateView,
    entryId,
    ruleOffer: options.autoRuleId ? null : await ruleOffer(userId, updated),
    categoryRuleCreated: Boolean(learnCategory && categoryId && merchantKey.length >= 2),
    balanceCheck,
  };
}

/** Applies the user's auto-confirm rules to a new candidate (never unverified or uncertain ones). */
export async function tryAutoConfirm(userId: string, id: string): Promise<boolean> {
  const row = await loadOwned(db, userId, id);
  if (row.status !== 'pending' || !row.verified || !row.sourceCode || !AUTO_CONFIRM_CHANNELS.has(row.channel)) return false;
  if (row.accountSource !== 'mapping' || !row.ledgerAccountId || row.suggestion || row.txType === 'transfer') return false;
  if (Math.min(row.confidence.amount ?? 0, row.confidence.direction ?? 0) < AUTO_CONFIRM_MIN_CONFIDENCE) return false;
  // F11: a low-confidence category prediction stays in the Review Inbox.
  if ((row.confidence.category ?? 0) < 0.5) return false;
  const rules = await db
    .select()
    .from(autoConfirmRules)
    .where(and(eq(autoConfirmRules.userId, userId), eq(autoConfirmRules.sourceCode, row.sourceCode), eq(autoConfirmRules.enabled, true)));
  const rule = rules.find((r) => (!r.direction || r.direction === row.direction) && (r.maxAmountMinor === null || row.amountMinor <= r.maxAmountMinor));
  if (!rule) return false;
  await confirmCandidate(userId, id, { rememberAccount: false }, { autoRuleId: rule.id });
  return true;
}

export async function bulkConfirm(userId: string, ids: readonly string[]): Promise<BulkConfirmResult> {
  const results: BulkConfirmResult['results'] = [];
  for (const id of [...new Set(ids)]) {
    try {
      const r = await confirmCandidate(userId, id, {});
      results.push({ id, ok: true, code: null, entryId: r.entryId });
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (!code) throw err;
      results.push({ id, ok: false, code, entryId: null });
    }
  }
  return { results };
}

export async function ignoreCandidate(userId: string, id: string): Promise<CandidateView> {
  const row = await loadOwned(db, userId, id);
  if (row.status !== 'pending') throw errors.conflict('candidate_not_pending');
  await db.transaction(async (tx) => {
    await tx.update(captureCandidates).set({ status: 'ignored', reviewedAt: new Date() }).where(eq(captureCandidates.id, row.id));
    // A paired transfer half no longer has a partner.
    if (row.pairCandidateId) {
      await tx
        .update(captureCandidates)
        .set({ pairCandidateId: null, suggestion: null })
        .where(and(eq(captureCandidates.id, row.pairCandidateId), eq(captureCandidates.status, 'pending')));
    }
  });
  invalidate({ userIds: [userId] }, KEYS);
  return getCandidate(userId, id);
}

/** Merges a candidate into another as one transaction with both provenance records (F1 item 6). */
export async function mergeCandidate(userId: string, id: string, intoId: string): Promise<CandidateView> {
  if (id === intoId) throw errors.unprocessable('cannot_merge_into_itself');
  const row = await loadOwned(db, userId, id);
  const into = await loadOwned(db, userId, intoId);
  if (row.status !== 'pending') throw errors.conflict('candidate_not_pending');
  if (into.status === 'merged' || into.status === 'ignored') throw errors.conflict('merge_target_not_active');
  if (row.direction !== into.direction || row.currency !== into.currency) throw errors.unprocessable('merge_needs_same_direction');
  await db.transaction(async (tx) => {
    await tx
      .update(captureCandidates)
      .set({ status: 'merged', dedupeGroupId: into.dedupeGroupId, journalEntryId: into.journalEntryId, reviewedAt: new Date(), pairCandidateId: null })
      .where(eq(captureCandidates.id, row.id));
    // Candidates merged earlier into `row` follow it.
    if (row.dedupeGroupId) {
      await tx
        .update(captureCandidates)
        .set({ dedupeGroupId: into.dedupeGroupId, journalEntryId: into.journalEntryId })
        .where(and(eq(captureCandidates.dedupeGroupId, row.dedupeGroupId), eq(captureCandidates.status, 'merged')));
    }
    if (into.status === 'pending') {
      const patch: Partial<Row> = {};
      if (!into.reference && row.reference) patch.reference = row.reference;
      if (!into.accountHint && row.accountHint) patch.accountHint = row.accountHint;
      if (!into.counterpartyName && row.counterpartyName) patch.counterpartyName = row.counterpartyName;
      if (!into.merchant && row.merchant) patch.merchant = row.merchant;
      if (!into.ledgerAccountId && row.ledgerAccountId) Object.assign(patch, { ledgerAccountId: row.ledgerAccountId, accountSource: row.accountSource });
      if (row.verified && !into.verified) patch.verified = true;
      if (Object.keys(patch).length) await tx.update(captureCandidates).set(patch).where(eq(captureCandidates.id, into.id));
    }
  });
  invalidate({ userIds: [userId] }, KEYS);
  return getCandidate(userId, intoId);
}

/** Undo a confirm (reverses the posting or removes the link), an ignore, or a merge. */
export async function undoCandidate(userId: string, id: string): Promise<CandidateView> {
  const row = await loadOwned(db, userId, id);
  if (row.status === 'pending') throw errors.conflict('nothing_to_undo');
  if (row.status === 'ignored') {
    await db.update(captureCandidates).set({ status: 'pending', reviewedAt: null }).where(and(eq(captureCandidates.id, row.id), eq(captureCandidates.status, 'ignored')));
  } else if (row.status === 'merged') {
    await db.transaction(async (tx) => {
      const groupId = newId();
      await tx.insert(dedupeGroups).values({ id: groupId, userId, fingerprint: row.fingerprint, primaryCandidateId: row.id });
      await tx
        .update(captureCandidates)
        .set({ status: 'pending', dedupeGroupId: groupId, journalEntryId: null, reviewedAt: null, txType: row.txType ?? (row.direction === 'in' ? 'income' : 'expense') })
        .where(eq(captureCandidates.id, row.id));
    });
  } else {
    const entryId = row.journalEntryId;
    if (!entryId) throw errors.conflict('undo_not_possible');
    const [entry] = await db.select().from(journalEntries).where(and(eq(journalEntries.id, entryId), eq(journalEntries.ownerUserId, userId))).limit(1);
    if (!entry || entry.status !== 'posted' || entry.source === 'settlement') throw errors.conflict('undo_not_possible');
    const [created] = await db
      .select({ id: captureLinks.id })
      .from(captureLinks)
      .where(and(eq(captureLinks.journalEntryId, entryId), eq(captureLinks.linkKind, 'created')))
      .limit(1);
    // A posting of this capture (or of its transfer partner) is reversed; a link is only removed.
    if (created) await deleteTransaction(userId, entryId);
    const linked = created ? await db.select({ candidateId: captureLinks.captureCandidateId }).from(captureLinks).where(eq(captureLinks.journalEntryId, entryId)) : [];
    const ids = [...new Set([row.id, ...linked.map((l) => l.candidateId)])];
    await db.transaction(async (tx) => {
      await tx.delete(captureLinks).where(and(eq(captureLinks.journalEntryId, entryId), inArray(captureLinks.captureCandidateId, ids)));
      await tx
        .update(captureCandidates)
        .set({ status: 'pending', journalEntryId: null, reviewedAt: null, autoConfirmRuleId: null })
        .where(and(eq(captureCandidates.userId, userId), inArray(captureCandidates.id, ids), eq(captureCandidates.status, 'confirmed')));
      await tx
        .update(captureCandidates)
        .set({ journalEntryId: null })
        .where(and(eq(captureCandidates.userId, userId), eq(captureCandidates.journalEntryId, entryId), eq(captureCandidates.status, 'merged')));
    });
  }
  invalidate({ userIds: [userId] }, KEYS);
  return getCandidate(userId, id);
}

/** Old ignored and confirmed candidates are kept; this only trims events past retention (job). */
export async function purgeExpiredRaw(): Promise<number> {
  const rows = await db
    .update(captureEvents)
    .set({ rawEnc: null })
    .where(and(sql`${captureEvents.rawEnc} IS NOT NULL`, lt(captureEvents.rawExpiresAt, new Date())))
    .returning({ id: captureEvents.id });
  return rows.length;
}
