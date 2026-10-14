// Receipt scans: photo upload with a quality check, scan creation (queued for
// the processor), the review read model, cancel/retry, the review autosave
// and duplicate warnings (the same photo already scanned for another bill).
// Every read and write is scoped to the scan's owner (404 otherwise).
import { bills, files, ocrJobs, receiptExtractions } from '@finly/db';
import {
  BBox,
  OcrTextResult,
  ParsedReceipt,
  ReceiptDraft,
  receiptDraftTotals,
  type ReceiptDraftSaveInput,
  type ReceiptDuplicate,
  type ReceiptPhoto,
  type ReceiptScan,
  type ReceiptScanCreateInput,
  type ReceiptScanSummary,
} from '@finly/validation';
import { and, desc, eq, gte, inArray, isNotNull, isNull, ne, or, sql, type SQL } from 'drizzle-orm';
import { sha256Hex } from '../../core/crypto.ts';
import { db } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { saveFile, signedFileUrl } from '../../core/files.ts';
import { invalidate } from '../../core/realtime.ts';
import { OCR_IMAGE_MIME } from '../ocr/index.ts';
import { assessQuality } from './image.ts';
import { kickReceiptQueue, type ScanValidation } from './processor.ts';

const ACTIVE_WINDOW_MS = 7 * 24 * 3600_000;

/** Done scans of other (non-void) bills that share a photo hash with `shas`. */
export async function findDuplicates(userId: string, shas: readonly string[], exclude: { scanId?: string; billId?: string | null } = {}): Promise<ReceiptDuplicate[]> {
  if (shas.length === 0) return [];
  const conditions: (SQL | undefined)[] = [
    eq(receiptExtractions.userId, userId),
    eq(receiptExtractions.status, 'done'),
    isNotNull(receiptExtractions.billId),
    ne(bills.status, 'void'),
    sql`${receiptExtractions.pageSha256s} ?| array[${sql.join(
      shas.map((s) => sql`${s}`),
      sql`, `,
    )}]::text[]`,
  ];
  if (exclude.scanId) conditions.push(ne(receiptExtractions.id, exclude.scanId));
  if (exclude.billId) conditions.push(ne(receiptExtractions.billId, exclude.billId));
  const rows = await db
    .select({ scanId: receiptExtractions.id, billId: receiptExtractions.billId, billTitle: bills.title, createdAt: receiptExtractions.createdAt })
    .from(receiptExtractions)
    .innerJoin(bills, eq(bills.id, receiptExtractions.billId))
    .where(and(...conditions))
    .orderBy(desc(receiptExtractions.createdAt))
    .limit(5);
  const seen = new Set<string>();
  return rows
    .filter((r) => (r.billId && !seen.has(r.billId) ? (seen.add(r.billId), true) : false))
    .map((r) => ({ scanId: r.scanId, billId: r.billId, billTitle: r.billTitle, createdAt: r.createdAt.toISOString() }));
}

/** POST /v1/receipts/photos: stores one photo (purpose "receipt") and checks its quality. */
export async function uploadPhoto(userId: string, data: Buffer, mime: string): Promise<ReceiptPhoto> {
  const { width, height, quality } = await assessQuality(data);
  const row = await saveFile({ ownerUserId: userId, purpose: 'receipt', mime, data });
  return {
    fileId: row.id,
    width,
    height,
    url: signedFileUrl(row.id, 3600),
    quality,
    duplicates: await findDuplicates(userId, [row.sha256]),
  };
}

/** The creator's draft bill, or 404 / 409. */
async function assertDraftBill(userId: string, billId: string): Promise<{ id: string; title: string }> {
  const [bill] = await db
    .select({ id: bills.id, creatorId: bills.creatorId, status: bills.status, title: bills.title })
    .from(bills)
    .where(eq(bills.id, billId))
    .limit(1);
  if (!bill || bill.creatorId !== userId) throw errors.notFound('bill_not_found');
  if (bill.status !== 'draft') throw errors.conflict('bill_not_draft');
  return bill;
}

/** POST /v1/receipts/scans */
export async function createScan(userId: string, input: ReceiptScanCreateInput): Promise<ReceiptScan> {
  await assertDraftBill(userId, input.billId);
  if (new Set(input.fileIds).size !== input.fileIds.length) throw errors.badRequest('duplicate_file');
  const rows = await db
    .select({ id: files.id, ownerUserId: files.ownerUserId, mime: files.mime, sha256: files.sha256, deletedAt: files.deletedAt })
    .from(files)
    .where(inArray(files.id, input.fileIds));
  const byId = new Map(rows.map((r) => [r.id, r]));
  const pages = input.fileIds.map((id) => {
    const row = byId.get(id);
    if (!row || row.ownerUserId !== userId || row.deletedAt) throw errors.notFound('file_not_found');
    if (!OCR_IMAGE_MIME.has(row.mime)) throw errors.unprocessable('unsupported_media_type');
    return row;
  });
  const first = pages[0];
  if (!first) throw errors.badRequest('file_required');
  const scanId = await db.transaction(async (tx) => {
    const [job] = await tx.insert(ocrJobs).values({ userId, fileId: first.id, purpose: 'receipt', status: 'queued' }).returning({ id: ocrJobs.id });
    if (!job) throw new Error('ocr job insert failed');
    const [scan] = await tx
      .insert(receiptExtractions)
      .values({
        billId: input.billId,
        userId,
        fileId: first.id,
        ocrJobId: job.id,
        imageSha256: pages.length === 1 ? first.sha256 : sha256Hex(pages.map((p) => p.sha256).join(':')),
        status: 'queued',
        pageFileIds: pages.map((p) => p.id),
        pageSha256s: pages.map((p) => p.sha256),
        notifyWhenDone: input.notifyWhenDone,
      })
      .returning({ id: receiptExtractions.id });
    if (!scan) throw new Error('receipt extraction insert failed');
    return scan.id;
  });
  kickReceiptQueue();
  return scanView(userId, scanId);
}

async function loadScan(userId: string, scanId: string) {
  const [row] = await db
    .select({ scan: receiptExtractions, job: ocrJobs })
    .from(receiptExtractions)
    .leftJoin(ocrJobs, eq(ocrJobs.id, receiptExtractions.ocrJobId))
    .where(and(eq(receiptExtractions.id, scanId), eq(receiptExtractions.userId, userId)))
    .limit(1);
  if (!row) throw errors.notFound('scan_not_found');
  return row;
}

function storedValidation(value: unknown): ScanValidation | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Partial<ScanValidation>;
  const draft = ReceiptDraft.safeParse(v.draft);
  if (!draft.success) return null;
  return {
    draft: draft.data,
    lowConfidenceIds: Array.isArray(v.lowConfidenceIds) ? v.lowConfidenceIds.filter((x): x is string => typeof x === 'string') : [],
    usedLineIndexes: Array.isArray(v.usedLineIndexes) ? v.usedLineIndexes.filter((x): x is number => Number.isInteger(x)) : [],
    regions: Object.fromEntries(
      Object.entries(v.regions ?? {}).flatMap(([key, box]) => {
        const parsed = BBox.safeParse(box);
        return parsed.success ? [[key, parsed.data] as const] : [];
      }),
    ),
  };
}

/** GET /v1/receipts/scans/:id */
export async function scanView(userId: string, scanId: string): Promise<ReceiptScan> {
  const { scan, job } = await loadScan(userId, scanId);
  const status = job?.status ?? scan.status;
  const done = status === 'done';
  const validation = done ? storedValidation(scan.validation) : null;
  const corrected = done && scan.corrections ? ReceiptDraft.safeParse((scan.corrections as { draft?: unknown }).draft) : null;
  const draft = corrected?.success ? corrected.data : (validation?.draft ?? null);
  const ocr = done ? OcrTextResult.safeParse(job?.result) : null;
  const used = new Set(validation?.usedLineIndexes ?? []);
  const draftIds = new Set([...(draft?.items ?? []), ...(draft?.charges ?? []), ...(draft?.discounts ?? [])].map((x) => x.id));
  // Items added from an OCR line in the review carry their own box.
  const regions = { ...(validation?.regions ?? {}) };
  for (const item of draft?.items ?? []) if (item.bbox) regions[item.id] = item.bbox;
  const parsed = done ? ParsedReceipt.safeParse(scan.parsed) : null;
  return {
    id: scan.id,
    billId: scan.billId,
    status,
    progress: done ? 100 : (job?.progress ?? 0),
    error: status === 'failed' ? (job?.error ?? 'ocr_failed') : null,
    pageCount: Math.max(1, scan.pageFileIds.length),
    image:
      done && scan.imageWidth && scan.imageHeight
        ? { fileId: scan.fileId, url: signedFileUrl(scan.fileId, 3600), width: scan.imageWidth, height: scan.imageHeight }
        : null,
    lines: ocr?.success ? ocr.data.lines.map((l, i) => ({ ...l, used: used.has(i) })) : [],
    draft,
    lowConfidenceIds: (validation?.lowConfidenceIds ?? []).filter((id) => draftIds.has(id)),
    regions,
    totals: draft ? receiptDraftTotals(draft) : null,
    duplicates: await findDuplicates(userId, scan.pageSha256s, { scanId: scan.id, billId: scan.billId }),
    source: parsed?.success ? parsed.data.source : null,
    notifyWhenDone: scan.notifyWhenDone,
    appliedAt: scan.appliedAt?.toISOString() ?? null,
    createdAt: scan.createdAt.toISOString(),
    finishedAt: job?.finishedAt?.toISOString() ?? null,
  };
}

/** GET /v1/receipts/scans: a bill's scans, or the active ones (processing, or ready and not applied). */
export async function listScans(userId: string, query: { billId?: string; active?: 'true' | 'false' }): Promise<{ items: ReceiptScanSummary[] }> {
  const conditions: (SQL | undefined)[] = [eq(receiptExtractions.userId, userId)];
  if (query.billId) conditions.push(eq(receiptExtractions.billId, query.billId));
  if (query.active === 'true') {
    conditions.push(
      gte(receiptExtractions.createdAt, new Date(Date.now() - ACTIVE_WINDOW_MS)),
      isNotNull(receiptExtractions.billId),
      eq(bills.status, 'draft'),
      or(inArray(ocrJobs.status, ['queued', 'processing']), and(eq(ocrJobs.status, 'done'), isNull(receiptExtractions.appliedAt))),
    );
  }
  const rows = await db
    .select({ scan: receiptExtractions, job: ocrJobs, billTitle: bills.title })
    .from(receiptExtractions)
    .leftJoin(ocrJobs, eq(ocrJobs.id, receiptExtractions.ocrJobId))
    .leftJoin(bills, eq(bills.id, receiptExtractions.billId))
    .where(and(...conditions))
    .orderBy(desc(receiptExtractions.createdAt))
    .limit(20);
  return {
    items: rows.map(({ scan, job, billTitle }) => ({
      id: scan.id,
      billId: scan.billId,
      billTitle: billTitle ?? null,
      status: job?.status ?? scan.status,
      progress: job?.status === 'done' ? 100 : (job?.progress ?? 0),
      appliedAt: scan.appliedAt?.toISOString() ?? null,
      createdAt: scan.createdAt.toISOString(),
    })),
  };
}

/** POST /v1/receipts/scans/:id/cancel: a queued or running scan stops; its partial work is discarded. */
export async function cancelScan(userId: string, scanId: string): Promise<ReceiptScan> {
  const { scan, job } = await loadScan(userId, scanId);
  if (!job) throw errors.notFound('scan_not_found');
  if (job.status === 'queued' || job.status === 'processing') {
    await db.transaction(async (tx) => {
      await tx
        .update(ocrJobs)
        .set({ status: 'cancelled', finishedAt: new Date() })
        .where(and(eq(ocrJobs.id, job.id), inArray(ocrJobs.status, ['queued', 'processing'])));
      await tx.update(receiptExtractions).set({ status: 'cancelled' }).where(eq(receiptExtractions.id, scan.id));
    });
    invalidate({ userIds: [userId] }, [['receipts', scanId], ['receipts', 'list']]);
  } else if (job.status === 'done') {
    throw errors.conflict('scan_already_done');
  }
  return scanView(userId, scanId);
}

/** POST /v1/receipts/scans/:id/retry: a failed or cancelled scan is queued again. */
export async function retryScan(userId: string, scanId: string): Promise<ReceiptScan> {
  const { scan, job } = await loadScan(userId, scanId);
  if (!job) throw errors.notFound('scan_not_found');
  if (job.status !== 'failed' && job.status !== 'cancelled') throw errors.conflict('scan_not_retryable');
  if (scan.billId) await assertDraftBill(userId, scan.billId);
  await db.transaction(async (tx) => {
    await tx.update(ocrJobs).set({ status: 'queued', progress: 0, error: null, startedAt: null, finishedAt: null }).where(eq(ocrJobs.id, job.id));
    await tx.update(receiptExtractions).set({ status: 'queued' }).where(eq(receiptExtractions.id, scan.id));
  });
  kickReceiptQueue();
  return scanView(userId, scanId);
}

/** POST /v1/receipts/scans/:id/notify: "Proses di latar belakang" (notify when done). */
export async function notifyWhenDone(userId: string, scanId: string): Promise<ReceiptScan> {
  const { scan } = await loadScan(userId, scanId);
  await db.update(receiptExtractions).set({ notifyWhenDone: true }).where(eq(receiptExtractions.id, scan.id));
  return scanView(userId, scanId);
}

/** PUT /v1/receipts/scans/:id/draft: review autosave; `applied` records that the client wrote it to the bill. */
export async function saveScanDraft(userId: string, scanId: string, input: ReceiptDraftSaveInput): Promise<ReceiptScan> {
  const { scan, job } = await loadScan(userId, scanId);
  if (job?.status !== 'done') throw errors.conflict('scan_not_ready');
  await db
    .update(receiptExtractions)
    .set({
      corrections: { draft: input.draft, savedAt: new Date().toISOString() },
      ...(input.applied ? { appliedAt: new Date() } : {}),
    })
    .where(eq(receiptExtractions.id, scan.id));
  if (input.applied) invalidate({ userIds: [userId] }, [['receipts', 'list']]);
  return scanView(userId, scanId);
}
