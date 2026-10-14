import { newId } from '@finly/domain';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Database } from './client.ts';
import { openTestDatabase } from './testing.ts';
import { defaultCategoryId, seedReferenceData } from './reference-data.ts';
import { captureSources, categories, journalEntries, journalLines, ledgerAccounts, users } from './schema/index.ts';

let database: Database;

beforeAll(async () => {
  database = await openTestDatabase();
  await seedReferenceData(database.db);
}, 60_000);

afterAll(async () => {
  await database.close();
});

async function makeUserWithAccounts() {
  const { db } = database;
  const [user] = await db.insert(users).values({ displayName: 'DEMO' }).returning();
  if (!user) throw new Error('no user');
  const catId = await defaultCategoryId(db, 'lainnya');
  const [cash] = await db.insert(ledgerAccounts).values({ ownerUserId: user.id, type: 'asset', subtype: 'cash', name: 'Tunai' }).returning();
  const [exp] = await db
    .insert(ledgerAccounts)
    .values({ ownerUserId: user.id, type: 'expense', subtype: 'category', categoryId: catId, isSystem: true })
    .returning();
  if (!cash || !exp) throw new Error('no accounts');
  return { user, cash, exp };
}

describe('database bootstrap and ledger invariants', () => {
  it('creates the schema and seeds reference data idempotently', async () => {
    await seedReferenceData(database.db);
    const cats = await database.db.select().from(categories);
    expect(cats.find((c) => c.code === 'makan_di_luar')?.parentId).toBe(cats.find((c) => c.code === 'makan_minum')?.id);
    expect(new Set(cats.map((c) => c.code)).size).toBe(cats.length);
    const sources = await database.db.select().from(captureSources).where(eq(captureSources.code, 'jago'));
    expect(sources[0]?.androidPackages).toEqual(['com.jago.digitalBanking']);
    expect(sources[0]?.emailSenderDomains).toEqual([]);
  });

  it('refreshes the verified identifiers of an existing source and keeps its switch', async () => {
    const { db } = database;
    await db.update(captureSources).set({ androidPackages: [], verifiedBy: [], emailSenderDomains: ['stale.example'], enabled: false }).where(eq(captureSources.code, 'dana'));
    await seedReferenceData(db);
    const [dana] = await db.select().from(captureSources).where(eq(captureSources.code, 'dana'));
    expect(dana).toMatchObject({ androidPackages: ['id.dana'], verifiedBy: ['pkg-dana'], emailSenderDomains: [], enabled: false });
  });

  it('accepts a balanced entry and rejects an unbalanced one at commit', async () => {
    const { db } = database;
    const { user, cash, exp } = await makeUserWithAccounts();
    const entryId = newId();
    await db.transaction(async (tx) => {
      await tx.insert(journalEntries).values({
        id: entryId,
        ownerUserId: user.id,
        status: 'posted',
        source: 'manual',
        occurredAt: new Date(),
        postedAt: new Date(),
        description: 'Kopi',
        idempotencyKey: 'k1',
      });
      await tx.insert(journalLines).values([
        { journalEntryId: entryId, ownerUserId: user.id, ledgerAccountId: exp.id, amountMinor: 2_500_000, currency: 'IDR' },
        { journalEntryId: entryId, ownerUserId: user.id, ledgerAccountId: cash.id, amountMinor: -2_500_000, currency: 'IDR' },
      ]);
    });
    const [balance] = await db
      .select({ sum: sql<string>`sum(${journalLines.amountMinor})` })
      .from(journalLines)
      .where(eq(journalLines.ledgerAccountId, cash.id));
    expect(Number(balance?.sum)).toBe(-2_500_000);

    const badId = newId();
    await expect(
      db.transaction(async (tx) => {
        await tx.insert(journalEntries).values({
          id: badId,
          ownerUserId: user.id,
          status: 'posted',
          source: 'manual',
          occurredAt: new Date(),
          postedAt: new Date(),
          description: 'Rusak',
          idempotencyKey: 'k2',
        });
        await tx.insert(journalLines).values([
          { journalEntryId: badId, ownerUserId: user.id, ledgerAccountId: exp.id, amountMinor: 100, currency: 'IDR' },
          { journalEntryId: badId, ownerUserId: user.id, ledgerAccountId: cash.id, amountMinor: -99, currency: 'IDR' },
        ]);
      }),
    ).rejects.toThrow();
    expect(await db.select().from(journalEntries).where(eq(journalEntries.id, badId))).toEqual([]);

    await expect(db.update(journalLines).set({ amountMinor: 1 }).where(eq(journalLines.journalEntryId, entryId))).rejects.toThrow();
    await expect(db.delete(journalLines).where(eq(journalLines.journalEntryId, entryId))).rejects.toThrow();
  });

  it('round-trips timestamps as Date objects', async () => {
    const [u] = await database.db.select().from(users).limit(1);
    expect(u?.createdAt).toBeInstanceOf(Date);
  });
});
