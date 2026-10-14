// The redesign's schema change (account purpose, payment location) reaches
// an existing database as an additive migration: the bootstrap adds the new
// columns and keeps every row (docs/MVP.md 6.2).
import { newId } from '@finly/domain';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { bootstrapSchema } from './bootstrap.ts';
import type { Database } from './client.ts';
import { journalEntries, ledgerAccounts, users } from './schema/index.ts';
import { openTestDatabase } from './testing.ts';

const NEW_COLUMNS: Readonly<Record<string, readonly string[]>> = {
  journal_entries: ['location_lat', 'location_lng', 'location_name', 'location_address', 'location_source'],
  ledger_accounts: ['purpose'],
};

type TSnapshot = { tables: Record<string, { name: string; columns: Record<string, unknown> }> };

let database: Database;

const columnsOf = async (table: string): Promise<string[]> => {
  const result = await database.pg.query<{ column_name: string }>('SELECT column_name FROM information_schema.columns WHERE table_name = $1', [table]);
  return result.rows.map((row): string => row.column_name);
};

const rewindToPreviousSchema = async (): Promise<void> => {
  const stored = await database.pg.query<{ snapshot: TSnapshot }>('SELECT snapshot FROM _finly_schema WHERE id = 1');
  const snapshot = stored.rows[0]?.snapshot;
  if (!snapshot) throw new Error('no stored snapshot');
  for (const [table, columns] of Object.entries(NEW_COLUMNS)) {
    await database.pg.exec(`ALTER TABLE ${table} ${columns.map((c): string => `DROP COLUMN ${c}`).join(', ')}`);
    const entry = Object.values(snapshot.tables).find((t): boolean => t.name === table);
    for (const column of columns) delete entry?.columns[column];
  }
  await database.pg.query("UPDATE _finly_schema SET hash = 'before-redesign', snapshot = $1 WHERE id = 1", [JSON.stringify(snapshot)]);
};

beforeAll(async () => {
  database = await openTestDatabase();
}, 60_000);

afterAll(async () => {
  await database.close();
});

describe('additive migration for the redesign', () => {
  it('adds the purpose and location columns to an existing database and keeps its rows', async () => {
    const [user] = await database.db.insert(users).values({ displayName: 'DEMO migrasi' }).returning();
    if (!user) throw new Error('no user');
    const [account] = await database.db.insert(ledgerAccounts).values({ ownerUserId: user.id, type: 'asset', subtype: 'cash', name: 'Tunai' }).returning();
    const entryId = newId();
    await database.db.insert(journalEntries).values({
      id: entryId,
      ownerUserId: user.id,
      status: 'pending_review',
      source: 'manual',
      occurredAt: new Date(),
      description: 'Sebelum migrasi',
      idempotencyKey: 'migration-test',
    });

    await rewindToPreviousSchema();
    expect(await columnsOf('journal_entries')).not.toContain('location_lat');

    expect(await bootstrapSchema(database.pg)).toBe('migrated');
    for (const [table, columns] of Object.entries(NEW_COLUMNS)) expect(await columnsOf(table)).toEqual(expect.arrayContaining([...columns]));

    const [entry] = await database.db.select().from(journalEntries).where(eq(journalEntries.id, entryId));
    expect(entry?.description).toBe('Sebelum migrasi');
    expect(entry?.locationLat).toBeNull();
    const [kept] = await database.db.select().from(ledgerAccounts).where(eq(ledgerAccounts.id, account?.id ?? ''));
    expect(kept?.name).toBe('Tunai');
    expect(kept?.purpose).toBeNull();

    expect(await bootstrapSchema(database.pg)).toBe('unchanged');
  });
});
