// Receipt scan processing (F3 step 2): an in-process queue that runs one scan
// at a time. Each scan's photos are normalized (sharp) and read by the hosted
// vision model when one is configured (vision.ts: one request, progress creeps
// while it runs, a cancel aborts it, one escalation when the reply does not
// reconcile). Otherwise, or when that fails, they are read with tesseract.js
// (with progress) and parsed by the rules (and the optional LLM when the rules
// do not reconcile). The pages are stitched for the review and the validated
// result is stored as the review draft. The user can cancel; cancelled work is
// discarded. Offline-queued captures get an in-app notification when done. No
// transaction is held across OCR or the AI call.
import { ocrJobs, receiptExtractions, users } from '@finly/db';
import type { BBox, OcrLine, ParsedReceipt, ReceiptDraft } from '@finly/validation';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { config, log } from '../../core/context.ts';
import { db } from '../../core/db.ts';
import { AppError } from '../../core/errors.ts';
import { readFileContent, saveFile } from '../../core/files.ts';
import { serializeError } from '../../core/log.ts';
import { notify } from '../../core/notify.ts';
import { invalidate } from '../../core/realtime.ts';
import { OCR_ENGINE, recognizeImage } from '../ocr/engine.ts';
import { draftFromParsed, receiptReconciles } from './draft.ts';
import { mergePageLines, normalizePages, stitchPages, type NormalizedPage } from './image.ts';
import { llmExtract } from './llm.ts';
import { parseReceipt } from './parser.ts';
import { extractWithVision, VisionError, visionEngine } from './vision.ts';

/** Stored in receipt_extractions.validation. */
export interface ScanValidation {
  draft: ReceiptDraft;
  lowConfidenceIds: string[];
  usedLineIndexes: number[];
  regions: Record<string, BBox>;
}

const TZ_OFFSET_MINUTES: Record<string, number> = { 'Asia/Jakarta': 420, 'Asia/Makassar': 480, 'Asia/Jayapura': 540 };

export class ScanCancelled extends Error {}

export interface OcrPagesResult {
  image: Buffer;
  width: number;
  height: number;
  lines: OcrLine[];
}

type Progress = (fraction: number) => Promise<void> | void;

/** OCR of normalized pages (top to bottom): lines in the stitched image's coordinates, without the overlap. */
async function ocrNormalizedPages(pages: readonly NormalizedPage[], progress: Progress, checkCancelled: () => Promise<void>): Promise<OcrLine[]> {
  const results: { lines: OcrLine[]; offsetY: number }[] = [];
  let offsetY = 0;
  for (const [i, page] of pages.entries()) {
    await checkCancelled();
    const ocr = await recognizeImage(page.image, (f) => void progress((i + f) / pages.length));
    results.push({ lines: ocr.lines, offsetY });
    offsetY += page.height;
  }
  return mergePageLines(results);
}

/**
 * Normalizes, OCRs and stitches the photos of one receipt (top to bottom).
 * `progress` gets 0..1; `checkCancelled` runs between photos and may throw.
 */
export async function ocrPages(photos: readonly Buffer[], progress: Progress, checkCancelled: () => Promise<void>): Promise<OcrPagesResult> {
  const pages = await normalizePages(photos);
  const lines = await ocrNormalizedPages(pages, progress, checkCancelled);
  await checkCancelled();
  const stitched = await stitchPages(pages);
  return { image: stitched.image, width: stitched.width, height: stitched.height, lines };
}

/** Rules first; the optional LLM only when the rules do not reconcile with the printed total. */
export async function extract(lines: readonly OcrLine[], utcOffsetMinutes: number): Promise<ParsedReceipt> {
  const rules = parseReceipt(lines, { utcOffsetMinutes });
  if (receiptReconciles(rules)) return rules;
  const llm = await llmExtract(lines);
  if (llm && (receiptReconciles(llm) || rules.items.length === 0)) {
    // Keep what only the rules read (the date).
    return { ...llm, occurredAt: rules.occurredAt, merchant: llm.merchant ?? rules.merchant };
  }
  return rules;
}

async function jobStatus(jobId: string): Promise<string | null> {
  const [row] = await db.select({ status: ocrJobs.status }).from(ocrJobs).where(eq(ocrJobs.id, jobId)).limit(1);
  return row?.status ?? null;
}

/** What a scan read, and the engine names stored with it (ocr_jobs.engine, receipt_extractions.engine). */
interface ScanRead {
  parsed: ParsedReceipt;
  /** OCR lines in stitched-image pixels (none for the vision model). */
  lines: OcrLine[];
  jobEngine: string;
  engine: string;
}

/** While the model works, progress creeps every tick from 10 toward (never reaching) 85 %. */
const AI_TICK_MS = 1_500;
const AI_PROGRESS_CEILING = 84;

const failureCode = (error: unknown) => (error instanceof VisionError || error instanceof AppError ? error.code : 'vision_failed');

/**
 * The vision model's reading of the pages, with at most one escalation to
 * RECEIPT_AI_ESCALATION_MODEL when the first reply does not reconcile (its
 * reply is kept when it reconciles or the first had no items). Each tick
 * moves progress and aborts the request when the scan is no longer
 * processing (ScanCancelled). Null when AI is off or fails (logged by code):
 * the caller then uses OCR.
 */
async function readWithVision(
  scanId: string,
  jobId: string,
  pages: readonly NormalizedPage[],
  utcOffsetMinutes: number,
  setProgress: (percent: number) => Promise<void>,
): Promise<ScanRead | null> {
  const engine = visionEngine();
  if (!engine) return null;
  await setProgress(10);
  const cancel = new AbortController();
  let percent = 10;
  let ticking = false;
  const timer = setInterval(() => {
    if (ticking) return;
    ticking = true;
    percent += (85 - percent) * 0.15;
    void (async () => {
      await setProgress(Math.min(AI_PROGRESS_CEILING, percent));
      if ((await jobStatus(jobId)) !== 'processing') cancel.abort();
    })()
      .catch((error: unknown) => log().debug({ scanId, err: serializeError(error) }, 'receipt_progress_tick_failed'))
      .finally(() => {
        ticking = false;
      });
  }, AI_TICK_MS);
  const opts = { utcOffsetMinutes, signal: cancel.signal };
  try {
    let parsed = await extractWithVision(pages, opts);
    let model = engine.model;
    const escalation = config().RECEIPT_AI_ESCALATION_MODEL;
    if (escalation && escalation !== model && !receiptReconciles(parsed)) {
      try {
        const second = await extractWithVision(pages, { ...opts, model: escalation });
        if (receiptReconciles(second) || parsed.items.length === 0) {
          parsed = second;
          model = escalation;
        }
      } catch (error) {
        if (cancel.signal.aborted) throw error;
        log().warn({ scanId, code: failureCode(error) }, 'receipt_vision_escalation_failed');
      }
    }
    const name = `vision:${engine.provider}:${model}`;
    return { parsed, lines: [], jobEngine: name, engine: name };
  } catch (error) {
    if (cancel.signal.aborted) throw new ScanCancelled();
    log().warn({ scanId, code: failureCode(error) }, 'receipt_vision_failed');
    return null;
  } finally {
    clearInterval(timer);
  }
}

/** tesseract.js on each page, then the rules (and the optional LLM). */
async function readWithOcr(
  pages: readonly NormalizedPage[],
  utcOffsetMinutes: number,
  setProgress: (percent: number) => Promise<void>,
  checkCancelled: () => Promise<void>,
): Promise<ScanRead> {
  const lines = await ocrNormalizedPages(pages, (f) => setProgress(10 + f * 75), checkCancelled);
  const parsed = await extract(lines, utcOffsetMinutes);
  return { parsed, lines, jobEngine: OCR_ENGINE, engine: parsed.source === 'llm' ? `${OCR_ENGINE}+llm` : `${OCR_ENGINE}+rules` };
}

async function finish(scanId: string, jobId: string, userId: string, notifyWhenDone: boolean, outcome: 'done' | 'failed', errorCode?: string): Promise<void> {
  if (notifyWhenDone) {
    await notify(
      [userId],
      outcome === 'done'
        ? { type: 'receipt.ready', title: 'Struk siap ditinjau', body: 'Hasil scan struk sudah siap. Cek item dan totalnya sebelum dibagi.', data: { route: `/receipts/${scanId}`, scanId } }
        : { type: 'receipt.failed', title: 'Struk gagal dibaca', body: 'Coba foto ulang struknya dengan cahaya yang cukup, atau isi tagihan secara manual.', data: { route: `/receipts/${scanId}`, scanId } },
    ).catch((error: unknown) => log().warn({ scanId, outcome, err: serializeError(error) }, 'receipt_notify_failed'));
  }
  invalidate({ userIds: [userId] }, [['receipts', scanId], ['receipts', 'list']]);
  if (outcome === 'failed') log().warn({ scanId, jobId, code: errorCode }, 'receipt_scan_failed');
}

/** Processes one claimed scan (its OCR job is "processing"). */
export async function processScan(scanId: string): Promise<void> {
  const [scan] = await db.select().from(receiptExtractions).where(eq(receiptExtractions.id, scanId)).limit(1);
  if (!scan?.ocrJobId) return;
  const jobId = scan.ocrJobId;
  const started = Date.now();
  let lastWrite = 0;
  let lastProgress = 0;
  const setProgress = async (percent: number) => {
    const p = Math.max(lastProgress, Math.min(99, Math.round(percent)));
    if (p - lastProgress < 5 && Date.now() - lastWrite < 1500) return;
    lastProgress = p;
    lastWrite = Date.now();
    await db
      .update(ocrJobs)
      .set({ progress: p })
      .where(and(eq(ocrJobs.id, jobId), eq(ocrJobs.status, 'processing')));
    invalidate({ userIds: [scan.userId] }, [['receipts', scanId]]);
  };
  const checkCancelled = async () => {
    if ((await jobStatus(jobId)) !== 'processing') throw new ScanCancelled();
  };

  try {
    const photos: Buffer[] = [];
    for (const fileId of scan.pageFileIds.length ? scan.pageFileIds : [scan.fileId]) {
      photos.push((await readFileContent(fileId)).data);
    }
    await setProgress(5);
    const pages = await normalizePages(photos);
    const [owner] = await db.select({ timezone: users.timezone }).from(users).where(eq(users.id, scan.userId)).limit(1);
    const utcOffsetMinutes = TZ_OFFSET_MINUTES[owner?.timezone ?? ''] ?? 420;
    // The vision model when configured; tesseract + rules when AI is off or the AI step failed.
    const read = (await readWithVision(scanId, jobId, pages, utcOffsetMinutes, setProgress)) ?? (await readWithOcr(pages, utcOffsetMinutes, setProgress, checkCancelled));
    const { parsed, lines } = read;
    await checkCancelled();
    const stitched = await stitchPages(pages);
    const image = await saveFile({ ownerUserId: scan.userId, purpose: 'receipt', mime: 'image/jpeg', data: stitched.image });
    const { draft, lowConfidenceIds, regions } = draftFromParsed(parsed);
    const used = new Set<number>();
    for (const part of [...parsed.items, ...parsed.charges, ...parsed.discounts, parsed.subtotal, parsed.total, parsed.merchant]) {
      for (const i of part?.lineIndexes ?? []) used.add(i);
    }
    const validation: ScanValidation = { draft, lowConfidenceIds, usedLineIndexes: [...used].sort((a, b) => a - b), regions };
    const latencyMs = Date.now() - started;
    const finished = await db.transaction(async (tx) => {
      const [job] = await tx
        .update(ocrJobs)
        .set({ status: 'done', progress: 100, result: { fullText: lines.map((l) => l.text).join('\n').slice(0, 20_000), lines }, engine: read.jobEngine, latencyMs, finishedAt: new Date() })
        .where(and(eq(ocrJobs.id, jobId), eq(ocrJobs.status, 'processing')))
        .returning({ id: ocrJobs.id });
      if (!job) return false;
      await tx
        .update(receiptExtractions)
        .set({
          status: 'done',
          fileId: image.id,
          imageWidth: stitched.width,
          imageHeight: stitched.height,
          parsed: parsed as unknown as Record<string, unknown>,
          validation: validation as unknown as Record<string, unknown>,
          corrections: null,
          engine: read.engine,
          latencyMs,
        })
        .where(eq(receiptExtractions.id, scanId));
      return true;
    });
    if (!finished) return;
    await finish(scanId, jobId, scan.userId, scan.notifyWhenDone, 'done');
  } catch (error) {
    if (error instanceof ScanCancelled) {
      invalidate({ userIds: [scan.userId] }, [['receipts', scanId], ['receipts', 'list']]);
      return;
    }
    const code = error instanceof AppError ? error.code : 'ocr_failed';
    if (!(error instanceof AppError)) log().error({ scanId, err: serializeError(error) }, 'receipt_scan_crashed');
    const [job] = await db
      .update(ocrJobs)
      .set({ status: 'failed', error: code, finishedAt: new Date(), latencyMs: Date.now() - started })
      .where(and(eq(ocrJobs.id, jobId), eq(ocrJobs.status, 'processing')))
      .returning({ id: ocrJobs.id });
    if (!job) return;
    await db.update(receiptExtractions).set({ status: 'failed' }).where(eq(receiptExtractions.id, scanId));
    await finish(scanId, jobId, scan.userId, scan.notifyWhenDone, 'failed', code);
  }
}

/** Claims the oldest queued receipt scan (single process: a guarded update is enough). */
async function claimNext(): Promise<string | null> {
  const [next] = await db
    .select({ scanId: receiptExtractions.id, jobId: ocrJobs.id })
    .from(ocrJobs)
    .innerJoin(receiptExtractions, eq(receiptExtractions.ocrJobId, ocrJobs.id))
    .where(and(eq(ocrJobs.purpose, 'receipt'), eq(ocrJobs.status, 'queued')))
    .orderBy(asc(ocrJobs.createdAt))
    .limit(1);
  if (!next) return null;
  const [claimed] = await db
    .update(ocrJobs)
    .set({ status: 'processing', startedAt: new Date(), progress: 1 })
    .where(and(eq(ocrJobs.id, next.jobId), eq(ocrJobs.status, 'queued')))
    .returning({ id: ocrJobs.id });
  if (!claimed) return null;
  await db.update(receiptExtractions).set({ status: 'processing' }).where(eq(receiptExtractions.id, next.scanId));
  return next.scanId;
}

let draining: Promise<void> | null = null;

/** Processes queued scans until none is left (tests await it). */
export function drainReceiptQueue(): Promise<void> {
  if (!draining) {
    draining = (async () => {
      try {
        for (let scanId = await claimNext(); scanId; scanId = await claimNext()) await processScan(scanId);
      } finally {
        draining = null;
      }
    })();
  }
  return draining;
}

/** Starts processing in the background (not in tests, which call drainReceiptQueue). */
export function kickReceiptQueue(): void {
  if (config().NODE_ENV === 'test') return;
  void drainReceiptQueue().catch((error: unknown) => log().error({ err: serializeError(error) }, 'receipt_queue_failed'));
}

/**
 * After a restart: scans left "processing" by a previous process are queued
 * again. Only this process processes scans, so while it is not draining every
 * "processing" row is stale.
 */
export async function requeueStale(): Promise<void> {
  if (draining) return;
  const stale = await db
    .update(ocrJobs)
    .set({ status: 'queued', progress: 0 })
    .where(and(eq(ocrJobs.purpose, 'receipt'), eq(ocrJobs.status, 'processing')))
    .returning({ id: ocrJobs.id });
  if (stale.length > 0) {
    await db
      .update(receiptExtractions)
      .set({ status: 'queued' })
      .where(inArray(receiptExtractions.ocrJobId, stale.map((s) => s.id)));
  }
}
