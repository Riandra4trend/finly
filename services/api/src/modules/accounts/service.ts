// Accounts (F10): every user-facing type, opening balances against the
// opening-balance account, "Update saldo" adjustments, and the Beranda summary.
// Balances are never stored: they are sums of posted journal lines.
import { journalEntries, journalLines, ledgerAccounts, registryEntries } from '@finly/db';
import { balanceAdjustmentEntry, newId, openingBalanceEntry } from '@finly/domain';
import {
  LIABILITY_SUBTYPES,
  type AccountCreateInput,
  type AccountSubtype,
  type AccountUpdateInput,
  type AccountView,
  type BalanceAdjustmentInput,
  type MoneySummary,
} from '@finly/validation';
import { and, asc, desc, eq, gte, isNotNull, lt, sql } from 'drizzle-orm';
import type { z } from 'zod';
import { db, type DbOrTx } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { accountBalances, postEntry } from '../../core/ledger.ts';
import { categoryMap } from '../categories/service.ts';
import { loadBooks, USER_SUBTYPES } from '../transactions/service.ts';
import { monthBounds } from '../transactions/time.ts';
import { netWorthAt } from './net-worth.ts';

type AccountRow = typeof ledgerAccounts.$inferSelect;
type RegistryRow = typeof registryEntries.$inferSelect;
export type CreateAccount = z.output<typeof AccountCreateInput>;
export type UpdateAccount = z.output<typeof AccountUpdateInput>;
export type AdjustBalance = z.output<typeof BalanceAdjustmentInput>;

const CURRENCY = 'IDR';
const WEEK_MS = 7 * 86_400_000;

export const isLiability = (subtype: string): boolean => LIABILITY_SUBTYPES.has(subtype as AccountSubtype);

function toView(a: AccountRow, ledgerBalance: number, registry: RegistryRow | undefined): AccountView {
  const liability = isLiability(a.subtype);
  const balance = liability ? -ledgerBalance : ledgerBalance;
  return {
    id: a.id,
    type: liability ? 'liability' : 'asset',
    subtype: a.subtype as AccountSubtype,
    name: a.name ?? '',
    currency: a.currency,
    registry: registry ? { id: registry.id, code: registry.code, kind: registry.kind, name: registry.name, shortName: registry.shortName } : null,
    accountHint: a.accountHint,
    balanceMinor: balance,
    ledgerBalanceMinor: ledgerBalance,
    creditLimitMinor: a.creditLimitMinor,
    availableCreditMinor: liability && a.creditLimitMinor !== null ? a.creditLimitMinor - balance : null,
    statementDay: a.statementDay,
    dueDay: a.dueDay,
    color: a.color,
    purpose: a.purpose,
    sortOrder: a.sortOrder,
    isArchived: a.archivedAt !== null,
    version: a.version,
    createdAt: a.createdAt.toISOString(),
  };
}

async function registryMap(executor: DbOrTx): Promise<Map<string, RegistryRow>> {
  const rows = await executor.select().from(registryEntries);
  return new Map(rows.map((r) => [r.id, r]));
}

async function userAccountRows(executor: DbOrTx, userId: string): Promise<AccountRow[]> {
  const rows = await executor
    .select()
    .from(ledgerAccounts)
    .where(and(eq(ledgerAccounts.ownerUserId, userId), eq(ledgerAccounts.isSystem, false)))
    .orderBy(asc(ledgerAccounts.sortOrder), asc(ledgerAccounts.createdAt));
  return rows.filter((r) => USER_SUBTYPES.has(r.subtype));
}

export async function listAccounts(executor: DbOrTx, userId: string, options: { includeArchived?: boolean } = {}): Promise<AccountView[]> {
  const rows = await userAccountRows(executor, userId);
  const balances = await accountBalances(executor, userId);
  const registry = await registryMap(executor);
  return rows
    .filter((r) => options.includeArchived || r.archivedAt === null)
    .map((r) => toView(r, balances.get(r.id) ?? 0, r.registryEntryId ? registry.get(r.registryEntryId) : undefined));
}

async function ownAccount(executor: DbOrTx, userId: string, id: string): Promise<AccountRow> {
  const [row] = await executor
    .select()
    .from(ledgerAccounts)
    .where(and(eq(ledgerAccounts.id, id), eq(ledgerAccounts.ownerUserId, userId)))
    .limit(1);
  if (!row || row.isSystem || !USER_SUBTYPES.has(row.subtype)) throw errors.notFound('account_not_found');
  return row;
}

export async function getAccount(executor: DbOrTx, userId: string, id: string): Promise<AccountView> {
  const row = await ownAccount(executor, userId, id);
  const balances = await accountBalances(executor, userId);
  const registry = row.registryEntryId ? (await registryMap(executor)).get(row.registryEntryId) : undefined;
  return toView(row, balances.get(row.id) ?? 0, registry);
}

async function checkRegistry(executor: DbOrTx, registryEntryId: string | null | undefined, subtype: string): Promise<void> {
  if (!registryEntryId) return;
  const [entry] = await executor.select({ kind: registryEntries.kind }).from(registryEntries).where(eq(registryEntries.id, registryEntryId)).limit(1);
  if (!entry) throw errors.unprocessable('registry_entry_not_found');
  if ((subtype === 'bank' && entry.kind !== 'bank') || (subtype === 'ewallet' && entry.kind !== 'ewallet')) throw errors.unprocessable('registry_kind_mismatch');
}

export async function createAccount(userId: string, input: CreateAccount): Promise<string> {
  const id = input.id ?? newId();
  const [existing] = await db.select({ owner: ledgerAccounts.ownerUserId }).from(ledgerAccounts).where(eq(ledgerAccounts.id, id)).limit(1);
  if (existing) {
    if (existing.owner !== userId) throw errors.conflict('account_id_taken');
    return id;
  }
  await checkRegistry(db, input.registryEntryId, input.subtype);
  const liability = isLiability(input.subtype);
  const [last] = await db
    .select({ sortOrder: ledgerAccounts.sortOrder })
    .from(ledgerAccounts)
    .where(and(eq(ledgerAccounts.ownerUserId, userId), eq(ledgerAccounts.isSystem, false)))
    .orderBy(desc(ledgerAccounts.sortOrder))
    .limit(1);
  await db.transaction(async (tx) => {
    await tx.insert(ledgerAccounts).values({
      id,
      ownerUserId: userId,
      type: liability ? 'liability' : 'asset',
      subtype: input.subtype,
      name: input.name,
      currency: CURRENCY,
      registryEntryId: input.registryEntryId ?? null,
      accountHint: input.accountHint || null,
      creditLimitMinor: input.creditLimitMinor ?? null,
      statementDay: input.statementDay ?? null,
      dueDay: input.dueDay ?? null,
      color: input.color ?? null,
      purpose: input.purpose || null,
      sortOrder: (last?.sortOrder ?? -1) + 1,
    });
    const opening = openingBalanceEntry({
      userId,
      currency: CURRENCY,
      occurredAt: input.openingBalanceAt ?? new Date().toISOString(),
      accountId: id,
      balanceMinor: input.openingBalanceMinor,
      isLiability: liability,
    });
    if (opening) await postEntry(tx, { ...opening, createdByUserId: userId });
  });
  return id;
}

export async function updateAccount(userId: string, id: string, input: UpdateAccount): Promise<void> {
  const row = await ownAccount(db, userId, id);
  if (input.expectedVersion !== undefined && input.expectedVersion !== row.version) throw errors.conflict('version_conflict');
  if (input.registryEntryId !== undefined) await checkRegistry(db, input.registryEntryId, row.subtype);
  const set: Partial<typeof ledgerAccounts.$inferInsert> = { version: row.version + 1 };
  if (input.name !== undefined) set.name = input.name;
  if (input.registryEntryId !== undefined) set.registryEntryId = input.registryEntryId ?? null;
  if (input.accountHint !== undefined) set.accountHint = input.accountHint || null;
  if (input.creditLimitMinor !== undefined) set.creditLimitMinor = input.creditLimitMinor ?? null;
  if (input.statementDay !== undefined) set.statementDay = input.statementDay ?? null;
  if (input.dueDay !== undefined) set.dueDay = input.dueDay ?? null;
  if (input.color !== undefined) set.color = input.color ?? null;
  if (input.purpose !== undefined) set.purpose = input.purpose || null;
  if (input.sortOrder !== undefined) set.sortOrder = input.sortOrder;
  const updated = await db
    .update(ledgerAccounts)
    .set(set)
    .where(and(eq(ledgerAccounts.id, id), eq(ledgerAccounts.version, row.version)))
    .returning({ id: ledgerAccounts.id });
  if (updated.length === 0) throw errors.conflict('version_conflict');
}

export async function setArchived(userId: string, id: string, archived: boolean): Promise<void> {
  const row = await ownAccount(db, userId, id);
  await db
    .update(ledgerAccounts)
    .set({ archivedAt: archived ? (row.archivedAt ?? new Date()) : null, version: row.version + 1 })
    .where(eq(ledgerAccounts.id, id));
}

/**
 * "Update saldo" / "Sesuaikan": posts a Penyesuaian saldo adjustment so the
 * balance equals what the user sees in their bank app. Never a silent change.
 * Returns null when the balance already matches.
 */
export async function adjustBalance(userId: string, id: string, input: AdjustBalance): Promise<{ entryId: string | null; deltaMinor: number }> {
  const row = await ownAccount(db, userId, id);
  if (row.archivedAt) throw errors.unprocessable('account_archived');
  return db.transaction(async (tx) => {
    const balances = await accountBalances(tx, userId);
    const current = balances.get(id) ?? 0;
    const target = isLiability(row.subtype) ? -input.actualBalanceMinor : input.actualBalanceMinor;
    const delta = target - current;
    const draft = balanceAdjustmentEntry({
      userId,
      currency: CURRENCY,
      occurredAt: input.occurredAt ?? new Date().toISOString(),
      description: 'Penyesuaian saldo',
      idempotencyKey: `account.adjust:${id}:${newId()}`,
      accountId: id,
      deltaMinor: delta,
      note: input.note ?? null,
    });
    if (!draft) return { entryId: null, deltaMinor: 0 };
    const result = await postEntry(tx, { ...draft, createdByUserId: userId });
    return { entryId: result.entryId, deltaMinor: delta };
  });
}

/** Posted spending (expense lines, net of refunds) and income between two instants. */
async function spendAndIncome(executor: DbOrTx, userId: string, start: Date, end: Date): Promise<{ spend: number; income: number }> {
  const [row] = await executor
    .select({
      spend: sql<string>`coalesce(sum(case when ${ledgerAccounts.type} = 'expense' then ${journalLines.amountMinor} else 0 end), 0)`,
      income: sql<string>`coalesce(sum(case when ${ledgerAccounts.type} = 'income' then -${journalLines.amountMinor} else 0 end), 0)`,
    })
    .from(journalLines)
    .innerJoin(journalEntries, eq(journalEntries.id, journalLines.journalEntryId))
    .innerJoin(ledgerAccounts, eq(ledgerAccounts.id, journalLines.ledgerAccountId))
    .where(and(eq(journalLines.ownerUserId, userId), isNotNull(journalEntries.postedAt), gte(journalEntries.occurredAt, start), lt(journalEntries.occurredAt, end)));
  return { spend: Number(row?.spend ?? 0), income: Number(row?.income ?? 0) };
}

/** Spending per category account between two instants, largest first. */
export async function spendByCategory(executor: DbOrTx, userId: string, start: Date, end: Date): Promise<{ categoryId: string; spendMinor: number }[]> {
  const rows = await executor
    .select({ categoryId: ledgerAccounts.categoryId, spend: sql<string>`sum(${journalLines.amountMinor})` })
    .from(journalLines)
    .innerJoin(journalEntries, eq(journalEntries.id, journalLines.journalEntryId))
    .innerJoin(ledgerAccounts, eq(ledgerAccounts.id, journalLines.ledgerAccountId))
    .where(
      and(
        eq(journalLines.ownerUserId, userId),
        eq(ledgerAccounts.type, 'expense'),
        isNotNull(journalEntries.postedAt),
        gte(journalEntries.occurredAt, start),
        lt(journalEntries.occurredAt, end),
      ),
    )
    .groupBy(ledgerAccounts.categoryId);
  return rows
    .filter((r): r is { categoryId: string; spend: string } => r.categoryId !== null)
    .map((r) => ({ categoryId: r.categoryId, spendMinor: Number(r.spend) }))
    .filter((r) => r.spendMinor !== 0)
    .sort((a, b) => b.spendMinor - a.spendMinor);
}

export async function moneySummary(userId: string, now: Date = new Date()): Promise<MoneySummary> {
  const books = await loadBooks(db, userId);
  const accounts = await listAccounts(db, userId);
  const byType = new Map<AccountSubtype, { subtype: AccountSubtype; type: 'asset' | 'liability'; totalMinor: number; count: number }>();
  let assets = 0;
  let liabilities = 0;
  for (const a of accounts) {
    if (a.type === 'liability') liabilities += a.balanceMinor;
    else assets += a.balanceMinor;
    const t = byType.get(a.subtype) ?? { subtype: a.subtype, type: a.type, totalMinor: 0, count: 0 };
    t.totalMinor += a.balanceMinor;
    t.count += 1;
    byType.set(a.subtype, t);
  }

  const tz = books.timezone;
  const thisMonth = monthBounds(now, tz);
  const lastMonth = monthBounds(now, tz, -1);
  const elapsed = now.getTime() - thisMonth.start.getTime();
  const lastToDateEnd = new Date(Math.min(lastMonth.start.getTime() + elapsed, lastMonth.end.getTime()));
  const current = await spendAndIncome(db, userId, thisMonth.start, thisMonth.end);
  const previous = await spendAndIncome(db, userId, lastMonth.start, lastMonth.end);
  const previousToDate = await spendAndIncome(db, userId, lastMonth.start, lastToDateEnd);
  const categories = await categoryMap(db, userId);
  const top = (await spendByCategory(db, userId, thisMonth.start, thisMonth.end))
    .filter((r) => r.spendMinor > 0)
    .slice(0, 3)
    .flatMap((r) => {
      const c = categories.get(r.categoryId);
      return c ? [{ category: { id: c.id, code: c.code, kind: c.kind, nameId: c.nameId, nameEn: c.nameEn, icon: c.icon, color: c.color }, spendMinor: r.spendMinor }] : [];
    });

  const weekAgo = await netWorthAt(db, userId, new Date(now.getTime() - WEEK_MS));
  return {
    currency: CURRENCY,
    assetsMinor: assets,
    liabilitiesMinor: liabilities,
    netWorthMinor: assets - liabilities,
    weekChangeMinor: assets - liabilities - weekAgo,
    byType: [...byType.values()],
    month: {
      month: thisMonth.key,
      spendMinor: current.spend,
      incomeMinor: current.income,
      lastMonthSpendMinor: previous.spend,
      lastMonthToDateSpendMinor: previousToDate.spend,
      changePct: previousToDate.spend > 0 ? Math.round(((current.spend - previousToDate.spend) / previousToDate.spend) * 1000) / 10 : null,
    },
    topCategories: top,
  };
}
