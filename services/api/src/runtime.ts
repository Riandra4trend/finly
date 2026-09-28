// Opening the dev database with a single-process lock, and running seeds.
// PGlite is embedded: only one process may open the data directory at a time,
// so `pnpm seed` refuses to run while `pnpm dev` holds the lock.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openDatabase, users, type Database } from '@finly/db';
import { count } from 'drizzle-orm';
import type { Config } from './config.ts';
import { setContext, type Logger } from './core/context.ts';
import { seedSteps } from './seed/index.ts';

export function pgliteDir(config: Config): string {
  return join(config.FINLY_DATA_DIR, 'pglite');
}

function lockPath(config: Config): string {
  return join(config.FINLY_DATA_DIR, 'pglite.lock');
}

function processAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}

export function acquireDbLock(config: Config): () => void {
  mkdirSync(config.FINLY_DATA_DIR, { recursive: true });
  const path = lockPath(config);
  if (existsSync(path)) {
    const pid = Number(readFileSync(path, 'utf8'));
    if (pid && pid !== process.pid && processAlive(pid)) {
      throw new Error(`The dev database is in use by process ${pid} (stop "pnpm dev" first).`);
    }
  }
  writeFileSync(path, String(process.pid));
  return () => {
    try {
      if (existsSync(path) && Number(readFileSync(path, 'utf8')) === process.pid) rmSync(path);
    } catch {
      // ignore
    }
  };
}

export async function openDevDatabase(config: Config, log: Logger): Promise<Database> {
  return openDatabase({
    dataDir: pgliteDir(config),
    resetOnDestructiveChange: config.NODE_ENV !== 'production' && config.DB_RESET_ON_DESTRUCTIVE_CHANGE,
    log: (m) => log.info(m),
  });
}

/**
 * Runs every seed step in order. With `tolerateErrors` (dev start), a failing
 * step is logged and skipped so one broken step cannot stop the server.
 */
export async function runSeeds(log: Logger, options: { tolerateErrors?: boolean } = {}): Promise<void> {
  for (const step of seedSteps) {
    log.info(`seed: ${step.name}`);
    try {
      await step.run();
    } catch (error) {
      if (!options.tolerateErrors) throw error;
      log.error({ step: step.name, err: { name: (error as Error).name, message: (error as Error).message } }, 'seed_step_failed');
    }
  }
}

export async function isDatabaseEmpty(database: Database): Promise<boolean> {
  const [row] = await database.db.select({ n: count() }).from(users);
  return (row?.n ?? 0) === 0;
}

export function initContext(config: Config, database: Database, log: Logger): void {
  setContext({ config, database, log });
}
