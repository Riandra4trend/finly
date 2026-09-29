// PGlite runtime (MVP replacement for a PostgreSQL server): file-persisted in
// dev, in-memory for tests. PGlite is a single connection: inside
// db.transaction(async (tx) => ...) always use `tx`; a query on `db` inside the
// callback waits for the transaction to finish and deadlocks.
import { mkdirSync, rmSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import { bootstrapSchema } from './bootstrap.ts';
import * as schema from './schema/index.ts';

export type Schema = typeof schema;
export type Db = PgliteDatabase<Schema>;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
/** Either the database or an open transaction. */
export type DbOrTx = Db | Tx;

export interface Database {
  db: Db;
  pg: PGlite;
  /** null for in-memory databases. */
  dataDir: string | null;
  close(): Promise<void>;
}

export interface OpenOptions {
  /** Directory for a persistent database; omit or null for in-memory. */
  dataDir?: string | null;
  /**
   * When the schema lost a table or column since the database was created, the
   * dev database is wiped and recreated (true) or opening fails (false).
   */
  resetOnDestructiveChange?: boolean;
  log?: (message: string) => void;
}

export async function openDatabase(options: OpenOptions = {}): Promise<Database> {
  const dataDir = options.dataDir ?? null;
  const log = options.log ?? (() => {});
  const open = async (): Promise<Database> => {
    if (dataDir) mkdirSync(dataDir, { recursive: true });
    const pg = dataDir ? new PGlite(dataDir) : new PGlite();
    await pg.waitReady;
    const db = drizzle(pg, { schema });
    return { db, pg, dataDir, close: () => pg.close() };
  };
  let database = await open();
  const outcome = await bootstrapSchema(database.pg, log);
  if (outcome === 'reset-required') {
    if (!dataDir || !options.resetOnDestructiveChange) {
      await database.close();
      throw new Error('The schema removed tables or columns; reset the dev database (pnpm --filter @finly/api db:reset).');
    }
    log(`Schema removed tables or columns: recreating the dev database at ${dataDir}`);
    await database.close();
    rmSync(dataDir, { recursive: true, force: true });
    database = await open();
    const again = await bootstrapSchema(database.pg, log);
    if (again === 'reset-required') throw new Error('schema bootstrap failed after reset');
  }
  return database;
}

export function isTransaction(executor: DbOrTx): executor is Tx {
  return typeof (executor as { rollback?: unknown }).rollback === 'function';
}

export { schema };
