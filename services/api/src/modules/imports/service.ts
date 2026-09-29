// E-statement import jobs: upload -> (CSV mapping) -> preview with
// reconciliation -> commit (creates only the "new" rows, source "import") ->
// closing-balance check. Parsed rows live in import_jobs.preview; the PDF
// password is never stored.
import { balanceCheckResolutions, importJobs, importPresets, journalEntries, journalLines, users } from '@finly/db';
import { expenseEntry, incomeEntry } from '@finly/domain';
import type { CsvDelimiter, ImportColumnMapping, ImportCounts, ImportFormat, ImportRow, ImportStatus, ImportView } from '@finly/validation';
import { and, desc, eq, isNotNull, sql } from 'drizzle-orm';
import { predictCategory } from '../../core/categorize.ts';
import { db } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { readFileContent } from '../../core/files.ts';
import { postEntry } from '../../core/ledger.ts';
import { ledgerBalanceAt, ownUserAccount, userFacing } from '../balance-check/ledger.ts';
import { dayEnd } from '../transactions/time.ts';
import { applyMapping, guessMapping, readCsv } from './csv.ts';
import { extractPdfLines, rowsFromLines } from './pdf.ts';
import { reconcileRows, type ReconciledRow } from './reconcile.ts';
import type { StatementRow } from './statement.ts';

type JobRow = typeof importJobs.$inferSelect;

/** What import_jobs.preview holds. */
interface PreviewData {
  fileName: string | null;
  delimiter: CsvDelimiter | null;
  columns: string[];
  sampleRows: string[][];
  mapping: ImportColumnMapping | null;
  needsMapping: boolean;
  rows: StatementRow[];
  /** Entry ids created by the commit, by row index. */
  created?: Record<string, string>;
  /** Reconciliation at commit time (kept for the result screen). */
  committed?: ReconciledRow[];
}

const EMPTY_COUNTS: ImportCounts = { total: 0, new: 0, existing: 0, pendingCapture: 0, invalid: 0, created: 0 };

function formatOf(mime: string): ImportFormat {
  if (mime === 'application/pdf') return 'pdf';
  if (mime === 'text/csv' || mime === 'text/plain') return 'csv';
  throw errors.unprocessable('unsupported_import_format');
}

async function userTimeZone(userId: string): Promise<string> {
  const [row] = await db.select({ timezone: users.timezone }).from(users).where(eq(users.id, userId)).limit(1);
  return row?.timezone ?? 'Asia/Jakarta';
}

async function loadJob(userId: string, id: string): Promise<JobRow> {
  const [row] = await db
    .select()
    .from(importJobs)
    .where(and(eq(importJobs.id, id), eq(importJobs.userId, userId)))
    .limit(1);
  if (!row) throw errors.notFound('import_not_found');
  return row;
}

const previewOf = (job: JobRow) => job.preview as unknown as PreviewData | null;

async function presetFor(userId: string, presetId: string | null | undefined, sourceCode: string | null | undefined) {
  if (presetId) {
    const [row] = await db
      .select()
      .from(importPresets)
      .where(and(eq(importPresets.id, presetId), eq(importPresets.userId, userId)))
      .limit(1);
    if (!row) throw errors.notFound('import_preset_not_found');
    return row;
  }
  if (!sourceCode) return null;
  const [row] = await db
    .select()
    .from(importPresets)
    .where(and(eq(importPresets.userId, userId), eq(importPresets.sourceCode, sourceCode)))
    .orderBy(desc(importPresets.updatedAt))
    .limit(1);
  return row ?? null;
}

export async function createImport(
  userId: string,
  input: { fileId: string; ledgerAccountId: string; sourceCode?: string | null; presetId?: string | null; password?: string | null },
): Promise<string> {
  const account = await ownUserAccount(db, userId, input.ledgerAccountId);
  if (!account || account.archivedAt) throw errors.notFound('account_not_found');
  const { row: file, data } = await readFileContent(input.fileId);
  if (file.ownerUserId !== userId) throw errors.notFound('file_not_found');
  const format = formatOf(file.mime);

  let preview: PreviewData;
  if (format === 'csv') {
    const preset = await presetFor(userId, input.presetId, input.sourceCode);
    const { rows, delimiter } = readCsv(data, (preset?.delimiter as CsvDelimiter | undefined) ?? undefined);
    if (rows.length === 0) throw errors.unprocessable('import_empty');
    const guessed = guessMapping(rows);
    const mapping = preset?.mapping ?? guessed.mapping;
    preview = {
      fileName: null,
      delimiter,
      columns: guessed.columns,
      sampleRows: rows.slice(0, 12),
      mapping,
      needsMapping: !preset,
      rows: applyMapping(rows, mapping),
    };
  } else {
    const lines = await extractPdfLines(data, input.password);
    const rows = rowsFromLines(lines);
    if (rows.length === 0) throw errors.unprocessable('import_no_rows_found');
    preview = { fileName: null, delimiter: null, columns: [], sampleRows: [], mapping: null, needsMapping: false, rows };
  }

  const [job] = await db
    .insert(importJobs)
    .values({
      userId,
      fileId: file.id,
      format,
      status: 'previewed',
      ledgerAccountId: account.id,
      sourceCode: input.sourceCode ?? null,
      preview: preview as unknown as Record<string, unknown>,
    })
    .returning({ id: importJobs.id });
  if (!job) throw new Error('import insert failed');
  return job.id;
}

export async function updateMapping(userId: string, id: string, input: { delimiter?: CsvDelimiter; mapping: ImportColumnMapping; savePresetAs?: string | null }): Promise<void> {
  const job = await loadJob(userId, id);
  if (job.format !== 'csv') throw errors.unprocessable('import_not_csv');
  if (job.status !== 'previewed') throw errors.conflict('import_already_done');
  const preview = previewOf(job);
  if (!job.fileId || !preview) throw errors.unprocessable('import_file_missing');
  const { data } = await readFileContent(job.fileId);
  const { rows, delimiter } = readCsv(data, input.delimiter ?? preview.delimiter ?? undefined);
  const next: PreviewData = {
    ...preview,
    delimiter,
    columns: guessMapping(rows).columns,
    sampleRows: rows.slice(0, 12),
    mapping: input.mapping,
    needsMapping: false,
    rows: applyMapping(rows, input.mapping),
  };
  await db
    .update(importJobs)
    .set({ preview: next as unknown as Record<string, unknown> })
    .where(eq(importJobs.id, id));
  if (input.savePresetAs) {
    await db
      .insert(importPresets)
      .values({ userId, name: input.savePresetAs, sourceCode: job.sourceCode, delimiter, mapping: input.mapping })
      .onConflictDoUpdate({
        target: [importPresets.userId, importPresets.name],
        set: { sourceCode: job.sourceCode, delimiter, mapping: input.mapping, updatedAt: new Date() },
      });
  }
}

function counts(rows: readonly ReconciledRow[], created: number): ImportCounts {
  return {
    total: rows.length,
    new: rows.filter((r) => r.match === 'new').length,
    existing: rows.filter((r) => r.match === 'existing').length,
    pendingCapture: rows.filter((r) => r.match === 'pending_capture').length,
    invalid: rows.filter((r) => r.match === 'invalid').length,
    created,
  };
}

/** Closing balance: the last row that prints a balance vs the ledger at the end of that day. */
async function closingBalance(job: JobRow, rows: readonly ReconciledRow[], tz: string, includeNew: boolean) {
  const withBalance = rows.filter((r) => r.date && r.balanceAfterMinor !== null);
  if (withBalance.length === 0 || !job.ledgerAccountId) return null;
  const last = [...withBalance].sort((a, b) => (a.date! < b.date! ? -1 : a.date! > b.date! ? 1 : a.index - b.index)).pop()!;
  const account = await ownUserAccount(db, job.userId, job.ledgerAccountId);
  if (!account) return null;
  const end = new Date(dayEnd(last.date!, tz).getTime() - 1);
  // Before the account's first entry (its opening balance) the books cannot be compared.
  const [first] = await db
    .select({ at: sql<Date | null>`min(${journalEntries.occurredAt})` })
    .from(journalLines)
    .innerJoin(journalEntries, eq(journalEntries.id, journalLines.journalEntryId))
    .where(and(eq(journalLines.ledgerAccountId, account.id), isNotNull(journalEntries.postedAt)));
  const firstAt = first?.at ? new Date(first.at) : null;
  if (!firstAt || firstAt.getTime() > end.getTime()) return null;
  let ledger = await ledgerBalanceAt(db, account.id, end);
  if (includeNew) {
    for (const r of rows) {
      if (r.match === 'new' && r.date && r.date <= last.date! && r.amountMinor) ledger += r.direction === 'in' ? r.amountMinor : -r.amountMinor;
    }
  }
  const ledgerMinor = userFacing(account, ledger);
  return { statementMinor: last.balanceAfterMinor!, ledgerMinor, differenceMinor: last.balanceAfterMinor! - ledgerMinor, date: last.date! };
}

export async function importView(userId: string, id: string): Promise<ImportView> {
  const job = await loadJob(userId, id);
  const preview = previewOf(job);
  const tz = await userTimeZone(userId);
  const account = job.ledgerAccountId ? await ownUserAccount(db, userId, job.ledgerAccountId) : null;
  const status = job.status as ImportStatus;
  let rows: ReconciledRow[] = [];
  if (preview) {
    if (status === 'imported' && preview.committed) rows = preview.committed;
    else if (job.ledgerAccountId && !preview.needsMapping) rows = await reconcileRows(db, { userId, accountId: job.ledgerAccountId, timeZone: tz, rows: preview.rows });
    else rows = preview.rows.map((r) => ({ ...r, match: r.date && r.amountMinor && r.direction ? ('new' as const) : ('invalid' as const), matchedEntryId: null, matchedCandidateId: null }));
  }
  const created = preview?.created ?? {};
  const outRows: ImportRow[] = rows.map((r) => ({
    index: r.index,
    date: r.date,
    description: r.description,
    amountMinor: r.amountMinor,
    direction: r.direction,
    balanceAfterMinor: r.balanceAfterMinor,
    match: r.match,
    matchedEntryId: r.matchedEntryId,
    matchedCandidateId: r.matchedCandidateId,
    entryId: created[String(r.index)] ?? null,
  }));
  const resolved = await db
    .select({ id: balanceCheckResolutions.id })
    .from(balanceCheckResolutions)
    .where(and(eq(balanceCheckResolutions.userId, userId), eq(balanceCheckResolutions.subjectId, job.id)))
    .limit(1);
  const closing = preview && !preview.needsMapping && resolved.length === 0 ? await closingBalance(job, rows, tz, status !== 'imported') : null;
  return {
    id: job.id,
    status,
    format: job.format,
    ledgerAccountId: job.ledgerAccountId ?? '',
    accountName: account?.name ?? '',
    sourceCode: job.sourceCode,
    fileName: preview?.fileName ?? null,
    delimiter: preview?.delimiter ?? null,
    columns: preview?.columns ?? [],
    sampleRows: preview?.sampleRows ?? [],
    mapping: preview?.mapping ?? null,
    needsMapping: preview?.needsMapping ?? false,
    rows: outRows,
    counts: counts(rows, Object.keys(created).length),
    closingBalance: closing,
    error: job.error,
    createdAt: job.createdAt.toISOString(),
    completedAt: job.completedAt?.toISOString() ?? null,
  };
}

export async function listImports(userId: string) {
  const rows = await db.select().from(importJobs).where(eq(importJobs.userId, userId)).orderBy(desc(importJobs.createdAt)).limit(30);
  const out = [];
  for (const job of rows) {
    const account = job.ledgerAccountId ? await ownUserAccount(db, userId, job.ledgerAccountId) : null;
    const stats = (job.stats ?? null) as ImportCounts | null;
    out.push({ id: job.id, status: job.status as ImportStatus, format: job.format, accountName: account?.name ?? '', counts: stats ?? { ...EMPTY_COUNTS, total: previewOf(job)?.rows.length ?? 0 }, createdAt: job.createdAt.toISOString() });
  }
  return { items: out };
}

/** Posts the "new" rows (not excluded). Idempotent per job and row. */
export async function commitImport(userId: string, id: string, excludeRows: readonly number[]): Promise<void> {
  const job = await loadJob(userId, id);
  if (job.status === 'imported') return;
  if (job.status !== 'previewed') throw errors.conflict('import_not_previewed');
  const preview = previewOf(job);
  if (!preview || !job.ledgerAccountId) throw errors.unprocessable('import_file_missing');
  if (preview.needsMapping) throw errors.unprocessable('import_needs_mapping');
  const account = await ownUserAccount(db, userId, job.ledgerAccountId);
  if (!account || account.archivedAt) throw errors.notFound('account_not_found');
  const tz = await userTimeZone(userId);
  const excluded = new Set(excludeRows);
  const rows = await reconcileRows(db, { userId, accountId: account.id, timeZone: tz, rows: preview.rows });
  const toCreate = rows.filter((r) => r.match === 'new' && !excluded.has(r.index));

  // Predictions are reads: done before the transaction (PGlite has one connection).
  const predictions = new Map<number, string>();
  for (const r of toCreate) {
    const p = await predictCategory({ userId, description: r.description, merchant: null, amount: r.amountMinor, direction: r.direction! });
    predictions.set(r.index, p.categoryId);
  }

  const created: Record<string, string> = {};
  await db.transaction(async (tx) => {
    for (const r of toCreate) {
      // Statement rows carry a day, not a time: noon local time keeps them on that day.
      const occurredAt = new Date(dayEnd(r.date!, tz).getTime() - 12 * 3_600_000).toISOString();
      const base = {
        userId,
        currency: 'IDR',
        occurredAt,
        description: r.description || (r.direction === 'in' ? 'Pemasukan (impor mutasi)' : 'Pengeluaran (impor mutasi)'),
        idempotencyKey: `import:${job.id}:${r.index}`,
        source: 'import' as const,
        merchant: null,
        note: null,
      };
      const categoryId = predictions.get(r.index) ?? null;
      const draft =
        r.direction === 'in'
          ? incomeEntry({ ...base, accountId: account.id, amountMinor: r.amountMinor!, category: { categoryId } })
          : expenseEntry({ ...base, accountId: account.id, amountMinor: r.amountMinor!, category: { categoryId } });
      const result = await postEntry(tx, { ...draft, createdByUserId: userId });
      if (result.created && categoryId) await tx.update(journalEntries).set({ categoryId }).where(eq(journalEntries.id, result.entryId));
      created[String(r.index)] = result.entryId;
    }
    const next: PreviewData = { ...preview, created, committed: rows };
    await tx
      .update(importJobs)
      .set({
        status: 'imported',
        preview: next as unknown as Record<string, unknown>,
        stats: counts(rows, Object.keys(created).length) as unknown as Record<string, unknown>,
        completedAt: new Date(),
      })
      .where(eq(importJobs.id, job.id));
  });
}

export async function cancelImport(userId: string, id: string): Promise<void> {
  const job = await loadJob(userId, id);
  if (job.status === 'imported') throw errors.conflict('import_already_done');
  await db.update(importJobs).set({ status: 'cancelled' }).where(eq(importJobs.id, job.id));
}

export async function listPresets(userId: string) {
  const rows = await db.select().from(importPresets).where(eq(importPresets.userId, userId)).orderBy(desc(importPresets.updatedAt));
  return {
    items: rows.map((r) => ({ id: r.id, name: r.name, sourceCode: r.sourceCode, delimiter: r.delimiter as CsvDelimiter, mapping: r.mapping as ImportColumnMapping, updatedAt: r.updatedAt.toISOString() })),
  };
}

export async function deletePreset(userId: string, id: string): Promise<void> {
  const rows = await db
    .delete(importPresets)
    .where(and(eq(importPresets.id, id), eq(importPresets.userId, userId)))
    .returning({ id: importPresets.id });
  if (rows.length === 0) throw errors.notFound('import_preset_not_found');
}

/** The account and statement date of an import, for the balance check "Sesuaikan". */
export async function importClosing(userId: string, id: string) {
  const view = await importView(userId, id);
  if (!view.closingBalance) throw errors.notFound('balance_check_not_found');
  return { view, closing: view.closingBalance };
}
