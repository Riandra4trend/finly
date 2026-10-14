// What the API does to its database at every start: the reference data,
// including the capture sources' verified identifiers, is refreshed in every
// environment, while the DEMO seed steps never run in production and run
// elsewhere only for an empty database or with SEED_ON_START.
import { captureSources, openTestDatabase, users, type Database } from '@finly/db';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { loadConfig, type Config } from './config.ts';
import { setContext, type Logger } from './core/context.ts';
import { NODE_ENV } from './core/env.ts';
import { prepareDatabase } from './runtime.ts';

const silent: Logger = { info(): void {}, warn(): void {}, error(): void {}, debug(): void {} };

let database: Database;

const configFor = (nodeEnv: Config['NODE_ENV'], seedOnStart: boolean): Config => ({ ...loadConfig({ NODE_ENV: NODE_ENV.TEST, LOG_LEVEL: 'silent' }), NODE_ENV: nodeEnv, SEED_ON_START: seedOnStart });

const staleSource = async (code: string): Promise<void> => {
  await database.db.update(captureSources).set({ androidPackages: [], verifiedBy: [], emailSenderDomains: ['stale.example'] }).where(eq(captureSources.code, code));
};

const sourceOf = async (code: string): Promise<typeof captureSources.$inferSelect | undefined> =>
  (await database.db.select().from(captureSources).where(eq(captureSources.code, code)))[0];

const userCount = async (): Promise<number> => (await database.db.select({ id: users.id }).from(users)).length;

beforeAll(async () => {
  database = await openTestDatabase();
}, 60_000);

afterAll(async () => {
  await database.close();
});

describe('database preparation at start', () => {
  it('refreshes the verified identifiers in production and seeds no DEMO data, even into an empty database', async () => {
    const config = configFor(NODE_ENV.PRODUCTION, true);
    setContext({ config, database, log: silent });
    await staleSource('ovo');
    await prepareDatabase(config, database, silent);
    expect(await sourceOf('ovo')).toMatchObject({ androidPackages: ['ovo.id'], verifiedBy: ['pkg-ovo'], emailSenderDomains: [] });
    expect(await userCount()).toBe(0);
  });

  it('refreshes them on a hosted copy with SEED_ON_START off and leaves its users alone', async () => {
    const config = configFor(NODE_ENV.DEVELOPMENT, false);
    setContext({ config, database, log: silent });
    await database.db.insert(users).values({ displayName: 'Pengguna' });
    await staleSource('dana');
    await prepareDatabase(config, database, silent);
    expect(await sourceOf('dana')).toMatchObject({ androidPackages: ['id.dana'], verifiedBy: ['pkg-dana'], emailSenderDomains: [] });
    expect(await userCount()).toBe(1);
  });
});
