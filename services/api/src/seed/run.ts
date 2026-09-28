// `pnpm seed` runs every seed step against the dev database (stop `pnpm dev`
// first). `pnpm --filter @finly/api db:reset` wipes the dev database and files, then seeds.
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { loadConfig } from '../config.ts';
import { consoleLogger } from '../core/context.ts';
import { acquireDbLock, initContext, openDevDatabase, pgliteDir, runSeeds } from '../runtime.ts';

const config = loadConfig();
const release = acquireDbLock(config);
try {
  if (process.argv.includes('--reset')) {
    consoleLogger.info(`Resetting ${pgliteDir(config)} and stored files`);
    rmSync(pgliteDir(config), { recursive: true, force: true });
    rmSync(join(config.FINLY_DATA_DIR, 'files'), { recursive: true, force: true });
  }
  const database = await openDevDatabase(config, consoleLogger);
  initContext(config, database, consoleLogger);
  await runSeeds(consoleLogger);
  await database.close();
  consoleLogger.info('Seed complete. DEMO sign-in: phone 081100000001 (Andi), ...02 (Budi), ...03 (Citra), ...04 (Dewi); OTP ' + config.DEV_OTP_CODE + '; PIN 123456.');
} finally {
  release();
}
