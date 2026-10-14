// SYNTHETIC DEMO data: nothing here describes a real person, account or payment.
import { journalEntries, ledgerAccounts, registryEntries, users } from '@finly/db';
import { expenseEntry, incomeEntry, openingBalanceEntry, rupiah } from '@finly/domain';
import { and, eq, isNull } from 'drizzle-orm';

import { db } from '../core/db.ts';
import { postEntry } from '../core/ledger.ts';
import { defineSeed } from '../core/module.ts';
import { demoAllowed } from '../modules/captures/lib.ts';
import { locationColumns } from '../modules/transactions/location.ts';
import { seedDemoCaptures, type TDemoAccount } from './demo-month-captures.ts';
import { DEMO_MONTH, DEMO_PURPOSES, DEMO_SAVINGS, localInstant } from './demo-month-data.ts';

const DAY_MS = 86_400_000;

const fillPurposes = async (): Promise<void> => {
  for (const [username, labels] of Object.entries(DEMO_PURPOSES)) {
    const [user] = await db.select({ id: users.id }).from(users).where(eq(users.username, username)).limit(1);
    if (!user) continue;
    for (const [name, purpose] of Object.entries(labels)) {
      await db
        .update(ledgerAccounts)
        .set({ purpose })
        .where(and(eq(ledgerAccounts.ownerUserId, user.id), eq(ledgerAccounts.name, name), isNull(ledgerAccounts.purpose)));
    }
  }
};

const ensureSavings = async (userId: string, accounts: TDemoAccount[]): Promise<void> => {
  if (accounts.some((a): boolean => a.name === DEMO_SAVINGS.name)) return;
  const [registry] = await db.select({ id: registryEntries.id }).from(registryEntries).where(eq(registryEntries.code, DEMO_SAVINGS.registryCode)).limit(1);
  await db.transaction(async (tx) => {
    const [account] = await tx
      .insert(ledgerAccounts)
      .values({ ownerUserId: userId, type: 'asset', subtype: 'bank', name: DEMO_SAVINGS.name, purpose: DEMO_SAVINGS.purpose, registryEntryId: registry?.id ?? null, sortOrder: 1 })
      .returning({ id: ledgerAccounts.id, name: ledgerAccounts.name });
    if (!account) return;
    accounts.push(account);
    const occurredAt = new Date(Date.now() - 45 * DAY_MS).toISOString();
    const opening = openingBalanceEntry({ userId, currency: 'IDR', occurredAt, accountId: account.id, balanceMinor: rupiah(DEMO_SAVINGS.openingRupiah), isLiability: false });
    if (opening) await postEntry(tx, opening);
  });
};

const postMonth = async (userId: string, accounts: TDemoAccount[]): Promise<void> => {
  const now = Date.now();
  const accountId = (name: string): string | undefined => accounts.find((a): boolean => a.name === name)?.id;
  await db.transaction(async (tx) => {
    for (const item of DEMO_MONTH) {
      const id = accountId(item.account);
      if (!id) continue;
      const base = {
        userId,
        currency: 'IDR',
        occurredAt: localInstant(item.daysAgo, item.time, now).toISOString(),
        idempotencyKey: `demo.month:${item.key}:${userId}`,
        source: 'manual' as const,
        merchant: item.merchant,
        description: item.merchant,
        accountId: id,
        amountMinor: rupiah(item.amount),
        category: { categoryCode: item.category },
      };
      const result = await postEntry(tx, item.type === 'income' ? incomeEntry(base) : expenseEntry(base));
      if (result.created && item.location) {
        await tx.update(journalEntries).set(locationColumns(item.location)).where(eq(journalEntries.id, result.entryId));
      }
    }
  });
};

export default defineSeed({
  name: 'demo-month',
  async run() {
    await fillPurposes();
    const [andi] = await db.select({ id: users.id }).from(users).where(and(eq(users.username, 'andi'), eq(users.isDemo, true))).limit(1);
    if (!andi) return;
    const accounts: TDemoAccount[] = await db
      .select({ id: ledgerAccounts.id, name: ledgerAccounts.name })
      .from(ledgerAccounts)
      .where(and(eq(ledgerAccounts.ownerUserId, andi.id), eq(ledgerAccounts.isSystem, false)));
    await ensureSavings(andi.id, accounts);
    await postMonth(andi.id, accounts);
    if (demoAllowed()) await seedDemoCaptures(andi.id, accounts);
  },
});
