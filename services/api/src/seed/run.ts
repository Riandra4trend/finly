// `pnpm seed` runs every seed step against the dev database (stop `pnpm dev`
// first). `pnpm --filter @finly/api db:reset` wipes the dev database and files, then seeds.
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { loadConfig } from '../config.ts';
import { NODE_ENV } from '../core/env.ts';
import { createLogger, LOG_EVENT } from '../core/logger.ts';
import { acquireDbLock, initContext, openDevDatabase, pgliteDir, runSeeds } from '../runtime.ts';

const config = loadConfig();
const logger = createLogger(config);
const release = acquireDbLock(config);
try {
  if (process.argv.includes('--reset')) {
    logger.info({ dataDir: config.FINLY_DATA_DIR }, LOG_EVENT.SEED_RESET);
    rmSync(pgliteDir(config), { recursive: true, force: true });
    rmSync(join(config.FINLY_DATA_DIR, 'files'), { recursive: true, force: true });
  }
  const database = await openDevDatabase(config, logger);
  initContext(config, database, logger);
  await runSeeds(logger);
  await database.close();
  if (config.NODE_ENV === NODE_ENV.DEVELOPMENT) {
    logger.info(
      { phones: ['081100000001 (Andi)', '...02 (Budi)', '...03 (Citra)', '...04 (Dewi)'], otp: config.DEV_OTP_CODE, demoPin: '123456' },
      LOG_EVENT.SEED_DEMO_SIGN_IN,
    );
  }
} finally {
  release();
}
