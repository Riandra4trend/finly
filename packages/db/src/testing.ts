// Fast in-memory databases for tests. Creating a PGlite database runs initdb
// and the full DDL (about 9 s); loading a dump takes under 2 s. The first call
// builds a template (schema plus reference data), dumps it gzipped (about 5 MB)
// to the OS temp directory keyed by the schema and reference-data hash, and
// later calls load it. Templates older than a day are pruned.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DEFAULT_CATEGORIES } from '@finly/domain';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { bootstrapSchema, schemaHash } from './bootstrap.ts';
import { openDatabase, type Database } from './client.ts';
import { CAPTURE_SOURCE_SEED, REGISTRY_SEED, seedReferenceData } from './reference-data.ts';
import * as schema from './schema/index.ts';

const PREFIX = 'finly-pglite-';
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

async function templatePath(): Promise<string> {
  const refHash = createHash('sha256')
    .update(JSON.stringify([DEFAULT_CATEGORIES, REGISTRY_SEED, CAPTURE_SOURCE_SEED]))
    .digest('hex')
    .slice(0, 12);
  return join(tmpdir(), `${PREFIX}${(await schemaHash()).slice(0, 12)}-${refHash}.tar.gz`);
}

function pruneOldTemplates(): void {
  try {
    for (const name of readdirSync(tmpdir())) {
      if (!name.startsWith(PREFIX)) continue;
      const path = join(tmpdir(), name);
      if (Date.now() - statSync(path).mtimeMs > MAX_AGE_MS) rmSync(path, { force: true });
    }
  } catch {
    // best effort
  }
}

/** A fresh in-memory database with the schema and reference data. */
export async function openTestDatabase(): Promise<Database> {
  const path = await templatePath();
  if (existsSync(path)) {
    const pg = new PGlite({ loadDataDir: new Blob([readFileSync(path)], { type: 'application/x-gzip' }) });
    await pg.waitReady;
    await bootstrapSchema(pg);
    const db = drizzle(pg, { schema });
    return { db, pg, dataDir: null, close: () => pg.close() };
  }
  pruneOldTemplates();
  const database = await openDatabase();
  await seedReferenceData(database.db);
  const dump = await database.pg.dumpDataDir('gzip');
  const tmp = `${path}.${process.pid}.${Date.now()}`;
  writeFileSync(tmp, Buffer.from(await dump.arrayBuffer()));
  try {
    renameSync(tmp, path);
  } catch {
    // Another worker won the race; its template is identical.
    rmSync(tmp, { force: true });
  }
  return database;
}
