// API entry point: `pnpm dev` (watch) or `pnpm --filter @finly/api start`.
import { buildApp } from './app.ts';
import { loadConfig } from './config.ts';
import { consoleLogger } from './core/context.ts';
import { scheduler } from './core/scheduler.ts';
import { jobs } from './jobs/index.ts';
import { acquireDbLock, initContext, isDatabaseEmpty, openDevDatabase, runSeeds } from './runtime.ts';

const config = loadConfig();
const release = acquireDbLock(config);
const database = await openDevDatabase(config, consoleLogger);
initContext(config, database, consoleLogger);

const app = await buildApp({ config });
initContext(config, database, app.log);

if (config.NODE_ENV !== 'production' && (config.SEED_ON_START || (await isDatabaseEmpty(database)))) {
  await runSeeds(app.log, { tolerateErrors: true });
}

for (const job of jobs) scheduler.every(job.name, job.everyMs, job.run);
await app.listen({ host: config.HOST, port: config.PORT });
scheduler.start();

let closing = false;
async function shutdown(signal: string): Promise<void> {
  if (closing) return;
  closing = true;
  app.log.info(`${signal}: shutting down`);
  scheduler.stop();
  try {
    await app.close();
    await database.close();
  } finally {
    release();
    process.exit(0);
  }
}
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
