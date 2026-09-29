// Database access for route modules, jobs and seeds.
//
//   import { db } from '../../core/db.ts';
//   const rows = await db.select().from(users);
//   await db.transaction(async (tx) => { ...use tx only... });
//
// PGlite is a single connection: inside a transaction callback use `tx` for
// every query (and pass it to core services). Touching `db` there would wait
// for the transaction forever; this module throws a clear error instead.
import { AsyncLocalStorage } from 'node:async_hooks';
import { isTransaction, type Db, type DbOrTx, type Tx } from '@finly/db';
import { getContext } from './context.ts';

const insideTransaction = new AsyncLocalStorage<true>();

function realDb(): Db {
  return getContext().database.db;
}

function runTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return realDb().transaction((tx) => insideTransaction.run(true, () => fn(tx)));
}

/** The current database (a live proxy, so it is safe to import at module load). */
export const db: Db = new Proxy({} as Db, {
  get(_target, property) {
    if (insideTransaction.getStore()) {
      throw new Error(
        `db.${String(property)} was used inside db.transaction(): use the transaction's tx (and pass { tx } to core services). PGlite has one connection, so this would deadlock.`,
      );
    }
    if (property === 'transaction') return runTransaction;
    const target = realDb() as unknown as Record<PropertyKey, unknown>;
    const value = target[property];
    return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(target) : value;
  },
});

/** Runs fn in the given transaction, or opens one on the database. */
export async function inTx<T>(executor: DbOrTx | undefined, fn: (tx: Tx) => Promise<T>): Promise<T> {
  if (executor && isTransaction(executor)) return fn(executor);
  if (insideTransaction.getStore()) {
    throw new Error('inTx() without the open transaction: pass the tx you are in (PGlite would deadlock).');
  }
  return runTransaction(fn);
}

export type { Db, DbOrTx, Tx };
