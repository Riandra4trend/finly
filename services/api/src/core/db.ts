// Database access for route modules, jobs and seeds.
//
//   import { db } from '../../core/db.ts';
//   const rows = await db.select().from(users);
//   await db.transaction(async (tx) => { ...use tx only... });
//
// PGlite is a single connection: inside a transaction callback use `tx` for
// every query (and pass it to core services); touching `db` there deadlocks.
import { isTransaction, type Db, type DbOrTx, type Tx } from '@finly/db';
import { getContext } from './context.ts';

/** The current database (a live proxy, so it is safe to import at module load). */
export const db: Db = new Proxy({} as Db, {
  get(_target, property) {
    const target = getContext().database.db as unknown as Record<PropertyKey, unknown>;
    const value = target[property];
    return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(target) : value;
  },
});

/** Runs fn in the given transaction, or opens one on the database. */
export async function inTx<T>(executor: DbOrTx | undefined, fn: (tx: Tx) => Promise<T>): Promise<T> {
  if (executor && isTransaction(executor)) return fn(executor);
  return getContext().database.db.transaction(fn);
}

export type { Db, DbOrTx, Tx };
