// Balance check (F10): when a captured event carries the balance after the
// transaction, compare it with the ledger at that moment. The expected ledger
// balance includes captures still waiting in the Review Inbox for that account
// (they will be posted when confirmed), so a mismatch means money the books
// cannot explain. "Sesuaikan" posts a balance adjustment (kind adjustment,
// category Penyesuaian saldo); balances never change silently.
import { accountMappings, balanceCheckResolutions, captureCandidates, users } from '@finly/db';
import { balanceAdjustmentEntry } from '@finly/domain';
import type { BalanceCheckItem } from '@finly/validation';
import { and, desc, eq, inArray, isNotNull, isNull, lte, gte } from 'drizzle-orm';
import { db, type DbOrTx } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { postEntry } from '../../core/ledger.ts';
import { importClosing } from '../imports/service.ts';
import { dayEnd } from '../transactions/time.ts';
import { isLiabilityAccount, ledgerBalanceAt, ownUserAccount, userFacing, type LedgerAccountRow } from './ledger.ts';

type CandidateRow = typeof captureCandidates.$inferSelect;

/** How far back captured balances are checked. */
const LOOKBACK_DAYS = 45;

/** The account a candidate belongs to: the mapped account, else the source + hint mapping. */
async function accountOf(executor: DbOrTx, c: CandidateRow): Promise<string | null> {
  if (c.ledgerAccountId) return c.ledgerAccountId;
  if (!c.sourceCode) return null;
  const [row] = await executor
    .select({ id: accountMappings.ledgerAccountId })
    .from(accountMappings)
    .where(and(eq(accountMappings.userId, c.userId), eq(accountMappings.sourceCode, c.sourceCode), eq(accountMappings.accountHint, c.accountHint ?? '')))
    .limit(1);
  return row?.id ?? null;
}

const effect = (c: Pick<CandidateRow, 'direction' | 'amountMinor' | 'feeMinor'>) => (c.direction === 'in' ? c.amountMinor : -(c.amountMinor + (c.feeMinor ?? 0)));

/** Expected ledger sum at the candidate's time: posted lines plus pending captures of the account up to then. */
async function expectedLedger(executor: DbOrTx, userId: string, accountId: string, at: Date): Promise<number> {
  let sum = await ledgerBalanceAt(executor, accountId, at);
  const pending = await executor
    .select()
    .from(captureCandidates)
    .where(
      and(
        eq(captureCandidates.userId, userId),
        eq(captureCandidates.status, 'pending'),
        isNull(captureCandidates.journalEntryId),
        lte(captureCandidates.occurredAt, at),
        gte(captureCandidates.occurredAt, new Date(at.getTime() - LOOKBACK_DAYS * 86_400_000)),
      ),
    );
  for (const p of pending) {
    if ((await accountOf(executor, p)) === accountId) sum += effect(p);
  }
  return sum;
}

async function checkCandidate(executor: DbOrTx, c: CandidateRow, account: LedgerAccountRow): Promise<BalanceCheckItem | null> {
  if (c.balanceAfterMinor === null || isLiabilityAccount(account)) return null;
  const ledger = userFacing(account, await expectedLedger(executor, c.userId, account.id, c.occurredAt));
  const difference = c.balanceAfterMinor - ledger;
  return {
    subjectId: c.id,
    subjectKind: 'candidate',
    accountId: account.id,
    accountName: account.name ?? '',
    channel: c.channel,
    occurredAt: c.occurredAt.toISOString(),
    reportedBalanceMinor: c.balanceAfterMinor,
    ledgerBalanceMinor: ledger,
    differenceMinor: difference,
  };
}

/** Open mismatches: for each account, its latest captured balance-after that disagrees with the books. */
export async function listBalanceChecks(userId: string): Promise<BalanceCheckItem[]> {
  const since = new Date(Date.now() - LOOKBACK_DAYS * 86_400_000);
  const rows = await db
    .select()
    .from(captureCandidates)
    .where(
      and(
        eq(captureCandidates.userId, userId),
        isNotNull(captureCandidates.balanceAfterMinor),
        inArray(captureCandidates.status, ['pending', 'confirmed']),
        gte(captureCandidates.occurredAt, since),
      ),
    )
    .orderBy(desc(captureCandidates.occurredAt))
    .limit(200);
  if (rows.length === 0) return [];
  const resolved = new Set(
    (
      await db
        .select({ subjectId: balanceCheckResolutions.subjectId })
        .from(balanceCheckResolutions)
        .where(and(eq(balanceCheckResolutions.userId, userId), eq(balanceCheckResolutions.subjectKind, 'candidate')))
    ).map((r) => r.subjectId),
  );
  const seenAccounts = new Set<string>();
  const items: BalanceCheckItem[] = [];
  for (const c of rows) {
    const accountId = await accountOf(db, c);
    if (!accountId || seenAccounts.has(accountId)) continue;
    seenAccounts.add(accountId);
    // Only the latest balance of an account matters; a resolved one hides older ones too.
    if (resolved.has(c.id)) continue;
    const account = await ownUserAccount(db, userId, accountId);
    if (!account || account.archivedAt) continue;
    const item = await checkCandidate(db, c, account);
    if (item && item.differenceMinor !== 0) items.push(item);
  }
  return items;
}

async function candidateCheck(userId: string, candidateId: string): Promise<{ item: BalanceCheckItem; account: LedgerAccountRow }> {
  const [c] = await db
    .select()
    .from(captureCandidates)
    .where(and(eq(captureCandidates.id, candidateId), eq(captureCandidates.userId, userId)))
    .limit(1);
  if (!c || c.balanceAfterMinor === null) throw errors.notFound('balance_check_not_found');
  const accountId = await accountOf(db, c);
  const account = accountId ? await ownUserAccount(db, userId, accountId) : null;
  if (!account) throw errors.notFound('balance_check_not_found');
  const item = await checkCandidate(db, c, account);
  if (!item) throw errors.notFound('balance_check_not_found');
  return { item, account };
}

async function importCheck(userId: string, importId: string): Promise<{ item: BalanceCheckItem; account: LedgerAccountRow; at: Date }> {
  const { view, closing } = await importClosing(userId, importId);
  const account = await ownUserAccount(db, userId, view.ledgerAccountId);
  if (!account) throw errors.notFound('balance_check_not_found');
  const [user] = await db.select({ timezone: users.timezone }).from(users).where(eq(users.id, userId)).limit(1);
  // The last instant of the statement day in the user's timezone.
  const at = new Date(dayEnd(closing.date, user?.timezone ?? 'Asia/Jakarta').getTime() - 1);
  return {
    account,
    at,
    item: {
      subjectId: importId,
      subjectKind: 'import',
      accountId: account.id,
      accountName: account.name ?? '',
      channel: 'import',
      occurredAt: at.toISOString(),
      reportedBalanceMinor: closing.statementMinor,
      ledgerBalanceMinor: closing.ledgerMinor,
      differenceMinor: closing.differenceMinor,
    },
  };
}

/** "Sesuaikan": posts the difference as a balance adjustment at the time of the reported balance. */
export async function adjustBalanceCheck(userId: string, kind: 'candidate' | 'import', id: string): Promise<{ entryId: string | null; differenceMinor: number }> {
  const check = kind === 'candidate' ? { ...(await candidateCheck(userId, id)), at: null as Date | null } : await importCheck(userId, id);
  const { item, account } = check;
  const at = check.at ?? new Date(item.occurredAt);
  const deltaLedger = isLiabilityAccount(account) ? -item.differenceMinor : item.differenceMinor;
  return db.transaction(async (tx) => {
    let entryId: string | null = null;
    const draft = balanceAdjustmentEntry({
      userId,
      currency: account.currency,
      occurredAt: at.toISOString(),
      description: 'Penyesuaian saldo (saldo tidak cocok)',
      idempotencyKey: `balance-check:${id}:1:${userId}`,
      accountId: account.id,
      deltaMinor: deltaLedger,
      source: 'system',
      note: null,
    });
    if (draft) {
      const result = await postEntry(tx, { ...draft, createdByUserId: userId });
      entryId = result.entryId;
    }
    await tx
      .insert(balanceCheckResolutions)
      .values({ userId, subjectId: id, subjectKind: kind, ledgerAccountId: account.id, action: 'adjusted', differenceMinor: item.differenceMinor, journalEntryId: entryId })
      .onConflictDoNothing();
    return { entryId, differenceMinor: item.differenceMinor };
  });
}

export async function dismissBalanceCheck(userId: string, kind: 'candidate' | 'import', id: string): Promise<{ entryId: null; differenceMinor: number }> {
  const { item, account } = kind === 'candidate' ? await candidateCheck(userId, id) : await importCheck(userId, id);
  await db
    .insert(balanceCheckResolutions)
    .values({ userId, subjectId: id, subjectKind: kind, ledgerAccountId: account.id, action: 'dismissed', differenceMinor: item.differenceMinor })
    .onConflictDoNothing();
  return { entryId: null, differenceMinor: item.differenceMinor };
}
