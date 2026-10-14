// OCR engine: one tesseract.js worker (Indonesian + English, LSTM) in this
// process, created on first use and stopped after a minute idle to give the
// memory back. Calls run one at a time. Language data comes from the
// @tesseract.js-data npm packages and is cached under <FINLY_DATA_DIR>/tessdata,
// so nothing is downloaded at run time. Images are prepared with sharp
// (EXIF orientation, greyscale, contrast, a width tesseract reads well) and
// boxes are returned in pixels of the auto-oriented input image.
// OCR text is untrusted and never logged.
import { existsSync } from 'node:fs';
import { copyFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type { OcrLine, OcrTextResult } from '@finly/validation';
import sharp from 'sharp';
import { createWorker, OEM, PSM, type Worker } from 'tesseract.js';
import { config, log } from '../../core/context.ts';
import { errors } from '../../core/errors.ts';
import { serializeError } from '../../core/log.ts';

const require = createRequire(import.meta.url);
const LANGS = ['ind', 'eng'] as const;
const IDLE_MS = 60_000;
/** Tesseract reads receipt text best at roughly this width. */
const OCR_MIN_WIDTH = 1200;
const OCR_MAX_WIDTH = 2000;
const MAX_LINES = 500;

export const OCR_ENGINE = 'tesseract.js-7/ind+eng';

export interface OcrPage extends OcrTextResult {
  /** Size of the auto-oriented input image (the boxes' coordinate space). */
  width: number;
  height: number;
}

let workerPromise: Promise<Worker> | null = null;
let idleTimer: ReturnType<typeof setTimeout> | null = null;
let chain: Promise<unknown> = Promise.resolve();
let onProgress: ((fraction: number) => void) | null = null;

async function tessdataDir(): Promise<string> {
  const dir = join(config().FINLY_DATA_DIR, 'tessdata');
  await mkdir(dir, { recursive: true });
  for (const lang of LANGS) {
    const target = join(dir, `${lang}.traineddata.gz`);
    if (existsSync(target) || existsSync(join(dir, `${lang}.traineddata`))) continue;
    const pkg = dirname(require.resolve(`@tesseract.js-data/${lang}/package.json`));
    // "best_int": the LSTM-only models (smaller and faster than the legacy+LSTM files).
    await copyFile(join(pkg, '4.0.0_best_int', `${lang}.traineddata.gz`), target);
  }
  return dir;
}

function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    const created = (async () => {
      const dir = await tessdataDir();
      const worker = await createWorker([...LANGS], OEM.LSTM_ONLY, {
        langPath: dir,
        cachePath: dir,
        gzip: true,
        logger: (m) => {
          if (m.status === 'recognizing text') onProgress?.(m.progress);
        },
        errorHandler: () => undefined,
      });
      await worker.setParameters({
        // One column of lines keeps an item name and its price on the same line.
        tessedit_pageseg_mode: PSM.SINGLE_COLUMN,
        preserve_interword_spaces: '1',
        user_defined_dpi: '300',
      });
      return worker;
    })();
    workerPromise = created;
    created.catch(() => {
      if (workerPromise === created) workerPromise = null;
    });
  }
  return workerPromise;
}

function scheduleIdleStop(): void {
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = setTimeout(() => void stopOcr(), IDLE_MS);
  idleTimer.unref?.();
}

/** Stops the worker (idle timeout, server shutdown, tests). */
export async function stopOcr(): Promise<void> {
  if (idleTimer) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
  const pending = workerPromise;
  workerPromise = null;
  if (!pending) return;
  try {
    await (await pending).terminate();
  } catch {
    // already gone
  }
}

/** Runs `fn` after every earlier OCR call (one recognition at a time). */
function serialized<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(fn, fn);
  chain = run.catch(() => undefined);
  return run;
}

/** Auto-oriented size of an image; 422 image_unreadable when sharp cannot decode it (for example HEIC). */
export async function imageSize(input: Buffer): Promise<{ width: number; height: number }> {
  try {
    const meta = await sharp(input).metadata();
    const swap = (meta.orientation ?? 1) >= 5;
    const width = swap ? meta.height : meta.width;
    const height = swap ? meta.width : meta.height;
    if (!width || !height) throw new Error('no size');
    return { width, height };
  } catch {
    throw errors.unprocessable('image_unreadable');
  }
}

/**
 * OCR of one image. Boxes are in pixels of the auto-oriented input.
 * `progress` receives 0..1 while tesseract recognizes text.
 */
export function recognizeImage(input: Buffer, progress?: (fraction: number) => void): Promise<OcrPage> {
  return serialized(async () => {
    if (idleTimer) clearTimeout(idleTimer);
    const { width, height } = await imageSize(input);
    const target = Math.max(OCR_MIN_WIDTH, Math.min(OCR_MAX_WIDTH, width));
    const scale = target / width;
    const prepared = await sharp(input)
      .rotate()
      .resize({ width: target })
      .greyscale()
      .normalize()
      .png()
      .toBuffer();
    onProgress = progress ?? null;
    const started = Date.now();
    try {
      const worker = await getWorker();
      const { data } = await worker.recognize(prepared, {}, { text: true, blocks: true });
      const lines: OcrLine[] = [];
      for (const block of data.blocks ?? []) {
        for (const paragraph of block.paragraphs) {
          for (const line of paragraph.lines) {
            const text = line.text.replace(/\s+$/g, '').slice(0, 500);
            if (!text.trim() || lines.length >= MAX_LINES) continue;
            const { x0, y0, x1, y1 } = line.bbox;
            lines.push({
              text,
              bbox: {
                x: Math.max(0, Math.round(x0 / scale)),
                y: Math.max(0, Math.round(y0 / scale)),
                w: Math.max(0, Math.round((x1 - x0) / scale)),
                h: Math.max(0, Math.round((y1 - y0) / scale)),
              },
              confidence: Math.max(0, Math.min(1, line.confidence / 100)),
            });
          }
        }
      }
      lines.sort((a, b) => a.bbox.y - b.bbox.y || a.bbox.x - b.bbox.x);
      log().debug({ ocrMs: Date.now() - started, lineCount: lines.length }, 'ocr_done');
      return { fullText: lines.map((l) => l.text).join('\n').slice(0, 20_000), lines, width, height };
    } catch (error) {
      log().error({ err: serializeError(error) }, 'ocr_failed');
      throw errors.unprocessable('ocr_failed');
    } finally {
      onProgress = null;
      scheduleIdleStop();
    }
  });
}
