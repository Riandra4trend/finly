// API entry point: `pnpm dev` (watch) or `pnpm --filter @finly/api start`.
// Process-level handlers come first, so a bad configuration or any later
// unhandled error is written as one fatal JSON line before exiting with 1.
import { buildApp } from './app.ts';
import { loadConfig } from './config.ts';
import { deploymentWarnings } from './core/deployment.ts';
import { createLogger, LOG_EVENT, loggerSettingsFromEnv } from './core/logger.ts';
import { serializeError } from './core/log.ts';
import { EXIT_CODE, installProcessHandlers } from './core/process.ts';
import { scheduler } from './core/scheduler.ts';
import { jobs } from './jobs/index.ts';
import { channelSettings } from './modules/inbound-email/settings.ts';
import { acquireDbLock, initContext, openDevDatabase, prepareDatabase } from './runtime.ts';

const logger = createLogger(loggerSettingsFromEnv(process.env));
installProcessHandlers(process, logger, (code) => process.exit(code));

const config = loadConfig();
for (const warning of deploymentWarnings(config)) logger.warn({ publicApiUrl: config.PUBLIC_API_URL, nodeEnv: config.NODE_ENV }, warning);
const release = acquireDbLock(config);
const database = await openDevDatabase(config, logger);
initContext(config, database, logger);
const inbound = channelSettings();
logger.debug({ dns: inbound.dns, devUpload: inbound.devUpload, confirmationDetection: inbound.confirmationDetection }, 'inbound_email_configured');

const app = await buildApp({ config, logger });
initContext(config, database, app.log);

await prepareDatabase(config, database, app.log);

for (const job of jobs) scheduler.every(job.name, job.everyMs, job.run);
await app.listen({ host: config.HOST, port: config.PORT, listenTextResolver: () => LOG_EVENT.SERVER_LISTENING });
scheduler.start();

async function closeResource(resource: string, close: () => Promise<void>): Promise<boolean> {
  try {
    await close();
    return true;
  } catch (error) {
    app.log.error({ resource, err: serializeError(error) }, LOG_EVENT.SHUTDOWN_CLOSE_FAILED);
    return false;
  }
}

let closing = false;
async function shutdown(signal: string): Promise<void> {
  if (closing) return;
  closing = true;
  app.log.info({ signal }, LOG_EVENT.SHUTDOWN_STARTED);
  scheduler.stop();
  const serverClosed = await closeResource('http', () => app.close());
  const databaseClosed = await closeResource('database', () => database.close());
  release();
  const clean = serverClosed && databaseClosed;
  if (clean) app.log.info({ signal }, LOG_EVENT.SHUTDOWN_COMPLETED);
  process.exit(clean ? EXIT_CODE.OK : EXIT_CODE.FAILURE);
}
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
