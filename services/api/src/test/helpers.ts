// Test helpers for API tests (vitest). Each test file gets its own in-memory
// PGlite database (loaded from a template dump, about 1-2 s).
//
//   const t = await createTestApp();          // in beforeAll
//   const andi = await t.createUser({ displayName: 'Andi' });
//   const res = await t.app.inject({ method: 'GET', url: '/v1/me', headers: andi.headers });
//   await t.close();                          // in afterAll
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ledgerAccounts, openTestDatabase, users, type Database } from '@finly/db';
import { buildApp } from '../app.ts';
import { loadConfig, type Config } from '../config.ts';
import { createSession, issueStepUpToken } from '../core/auth.ts';
import { setContext } from '../core/context.ts';
import type { TLogger } from '../core/logger.ts';
import type { App } from '../core/module.ts';

export interface TestUser {
  id: string;
  sessionId: string;
  accessToken: string;
  refreshToken: string;
  /** Authorization header. */
  headers: { authorization: string };
}

export interface TestApp {
  app: App;
  database: Database;
  config: Config;
  createUser(values?: Partial<typeof users.$inferInsert>): Promise<TestUser>;
  /** Authorization plus a fresh X-Step-Up-Token. */
  stepUpHeaders(user: TestUser): Promise<{ authorization: string; 'x-step-up-token': string }>;
  /** A cash account for the user (ledger account id). */
  createAccount(userId: string, values?: Partial<typeof ledgerAccounts.$inferInsert>): Promise<string>;
  close(): Promise<void>;
}

let counter = 0;

export interface TestAppOptions {
  realtime?: boolean;
  env?: Record<string, string>;
  /** A logger writing to a test stream, to assert on log lines (default: no logging). */
  logger?: TLogger;
  /** Extra routes registered before the app is ready (error-boundary tests). */
  routes?: (app: App) => void;
}

export async function createTestApp(options: TestAppOptions = {}): Promise<TestApp> {
  const dataDir = mkdtempSync(join(tmpdir(), 'finly-api-test-'));
  const config = loadConfig({ NODE_ENV: 'test', FINLY_DATA_DIR: dataDir, LOG_LEVEL: 'silent', ...options.env });
  const database = await openTestDatabase();
  setContext({ config, database, log: options.logger ?? { info() {}, warn() {}, error() {}, debug() {} } });
  const app = await buildApp({ config, realtime: options.realtime ?? false, logger: options.logger ?? false });
  options.routes?.(app);
  await app.ready();

  return {
    app,
    database,
    config,
    async createUser(values = {}) {
      counter += 1;
      const [user] = await database.db
        .insert(users)
        .values({ displayName: `User ${counter}`, username: `user${counter}_${Date.now() % 100000}`, onboardingCompleted: true, ...values })
        .returning();
      if (!user) throw new Error('user insert failed');
      const session = await createSession(database.db, user.id, { installationId: `test-install-${user.id}`, platform: 'web', name: 'Vitest' });
      return {
        id: user.id,
        sessionId: session.sessionId,
        accessToken: session.accessToken,
        refreshToken: session.refreshToken,
        headers: { authorization: `Bearer ${session.accessToken}` },
      };
    },
    async stepUpHeaders(user) {
      const { stepUpToken } = await issueStepUpToken(user.id, user.sessionId);
      return { ...user.headers, 'x-step-up-token': stepUpToken };
    },
    async createAccount(userId, values = {}) {
      const [row] = await database.db
        .insert(ledgerAccounts)
        .values({ ownerUserId: userId, type: 'asset', subtype: 'cash', name: 'Tunai', ...values })
        .returning({ id: ledgerAccounts.id });
      if (!row) throw new Error('account insert failed');
      return row.id;
    },
    async close() {
      await app.close();
      await database.close();
      rmSync(dataDir, { recursive: true, force: true });
    },
  };
}
