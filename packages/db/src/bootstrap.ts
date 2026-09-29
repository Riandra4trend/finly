// Schema bootstrap without committed migration files (MVP; docs/MVP.md).
//
// drizzle-kit's programmatic API turns the TypeScript schema into a snapshot
// and diffs it against the snapshot stored in the database (_finly_schema):
//  - empty database: create everything;
//  - same snapshot: nothing to do;
//  - additive change (new tables, columns, indexes): apply the generated DDL;
//  - a table or column disappeared: "reset-required" (the caller wipes the dev
//    database), because drizzle-kit would ask interactively about renames.
// Triggers from ./sql.ts are (re)applied every time; they are idempotent.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import type { PGlite } from '@electric-sql/pglite';
import * as schema from './schema/index.ts';
import { POST_SCHEMA_SQL } from './sql.ts';

type DrizzleKitApi = typeof import('drizzle-kit/api');
type Snapshot = Awaited<ReturnType<DrizzleKitApi['generateDrizzleJson']>>;

const require = createRequire(import.meta.url);
let api: DrizzleKitApi | undefined;
function kit(): DrizzleKitApi {
  api ??= require('drizzle-kit/api') as DrizzleKitApi;
  return api;
}

let cached: { snapshot: Snapshot; hash: string } | undefined;

async function currentSchema(): Promise<{ snapshot: Snapshot; hash: string }> {
  if (cached) return cached;
  const k = kit();
  const snapshot = k.generateDrizzleJson(schema as unknown as Record<string, unknown>);
  const { id: _id, prevId: _prev, ...stable } = snapshot as Snapshot & { id?: string; prevId?: string };
  // Key order differs between runtimes (native ESM namespaces sort exports), so hash a canonical form.
  const hash = createHash('sha256').update(canonicalJson(stable)).digest('hex');
  cached = { snapshot, hash };
  return cached;
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

/** Hash of the current TypeScript schema snapshot. */
export async function schemaHash(): Promise<string> {
  return (await currentSchema()).hash;
}

interface PgSnapshotShape {
  tables: Record<string, { name: string; schema: string; columns: Record<string, unknown> }>;
}

function removedAnything(prev: PgSnapshotShape, next: PgSnapshotShape): boolean {
  const nextTables = new Map(Object.values(next.tables).map((t) => [`${t.schema}.${t.name}`, t]));
  for (const t of Object.values(prev.tables)) {
    const n = nextTables.get(`${t.schema}.${t.name}`);
    if (!n) return true;
    for (const col of Object.keys(t.columns)) if (!(col in n.columns)) return true;
  }
  return false;
}

export type BootstrapOutcome = 'created' | 'unchanged' | 'migrated' | 'reset-required';

export async function bootstrapSchema(pg: PGlite, log: (m: string) => void = () => {}): Promise<BootstrapOutcome> {
  const { snapshot, hash } = await currentSchema();
  await pg.exec(`CREATE TABLE IF NOT EXISTS _finly_schema (
    id integer PRIMARY KEY,
    hash text NOT NULL,
    snapshot jsonb NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
  )`);
  const existing = await pg.query<{ hash: string; snapshot: Snapshot }>('SELECT hash, snapshot FROM _finly_schema WHERE id = 1');
  const row = existing.rows[0];
  let outcome: BootstrapOutcome;
  let statements: string[];
  if (!row) {
    statements = await kit().generateMigration(kit().generateDrizzleJson({}), snapshot);
    outcome = 'created';
  } else if (row.hash === hash) {
    statements = [];
    outcome = 'unchanged';
  } else {
    const prev = row.snapshot;
    if (removedAnything(prev as unknown as PgSnapshotShape, snapshot as unknown as PgSnapshotShape)) return 'reset-required';
    statements = await kit().generateMigration(prev, snapshot);
    outcome = 'migrated';
  }
  await pg.transaction(async (tx) => {
    for (const statement of statements) await tx.exec(statement);
    for (const statement of POST_SCHEMA_SQL) await tx.exec(statement);
    await tx.query(
      `INSERT INTO _finly_schema (id, hash, snapshot, updated_at) VALUES (1, $1, $2, now())
       ON CONFLICT (id) DO UPDATE SET hash = excluded.hash, snapshot = excluded.snapshot, updated_at = now()`,
      [hash, JSON.stringify(snapshot)],
    );
  });
  if (outcome !== 'unchanged') log(`database schema ${outcome} (${statements.length} statements)`);
  return outcome;
}
