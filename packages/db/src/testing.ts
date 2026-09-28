// Fast in-memory databases for tests. Creating a PGlite database runs initdb
// and the full DDL (about 9 s); loading a dump takes about 1 s. The first call
// builds a template (schema plus reference data), dumps it to the OS temp
// directory keyed by the schema and reference-data hash, and later calls load it.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DEFAULT_CATEGORIES } from '@finly/domain';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { bootstrapSchema, schemaHash } from './bootstrap.ts';
import { openDatabase, type Database } from './client.ts';
import { CAPTURE_SOURCE_SEED, REGISTRY_SEED, seedReferenceData } from './reference-data.ts';
import * as schema from './schema/index.ts';

async function templatePath(): Promise<string> {
  const refHash = createHash('sha256')
    .update(JSON.stringify([DEFAULT_CATEGORIES, REGISTRY_SEED, CAPTURE_SOURCE_SEED]))
    .digest('hex')
    .slice(0, 12);
  return join(tmpdir(), `finly-pglite-${(await schemaHash()).slice(0, 12)}-${refHash}.tar`);
}

/** A fresh in-memory database with the schema and reference data. */
export async function openTestDatabase(): Promise<Database> {
  const path = await templatePath();
  if (existsSync(path)) {
    const pg = new PGlite({ loadDataDir: new Blob([readFileSync(path)]) });
    await pg.waitReady;
    await bootstrapSchema(pg);
    const db = drizzle(pg, { schema });
    return { db, pg, dataDir: null, close: () => pg.close() };
  }
  const database = await openDatabase();
  await seedReferenceData(database.db);
  const dump = await database.pg.dumpDataDir('none');
  const tmp = `${path}.${process.pid}.${Date.now()}`;
  writeFileSync(tmp, Buffer.from(await dump.arrayBuffer()));
  try {
    renameSync(tmp, path);
  } catch {
    // Another worker won the race; its template is identical.
  }
  return database;
}
