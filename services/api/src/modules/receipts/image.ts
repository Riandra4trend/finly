// Receipt photo helpers (sharp): a quick quality check (too small, blurry,
// too dark) for the retake prompt, normalization of the photos of one receipt
// to a common width, stitching them top to bottom for the review image, and
// merging the photos' OCR lines without the overlap between photos.
import type { OcrLine, ReceiptQuality, ReceiptQualityIssue } from '@finly/validation';
import sharp from 'sharp';
import { errors } from '../../core/errors.ts';

/** Shorter side below this many pixels is too small to read. */
export const MIN_SIDE_PX = 480;
/** Laplacian variance (greyscale, 800 px wide) below this is blurry. */
export const BLUR_THRESHOLD = 100;
/** Mean grey level below this is too dark. */
export const DARK_THRESHOLD = 60;
/** Width of the review image (and the OCR coordinate space). */
export const DISPLAY_MAX_WIDTH = 1400;

export async function assessQuality(input: Buffer): Promise<{ width: number; height: number; quality: ReceiptQuality }> {
  const decoded = await Promise.all([
    sharp(input).metadata(),
    sharp(input).rotate().greyscale().resize({ width: 800, withoutEnlargement: true }).raw().toBuffer({ resolveWithObject: true }),
  ]).catch(() => {
    throw errors.unprocessable('image_unreadable');
  });
  const [meta, raw] = decoded;
  const swap = (meta.orientation ?? 1) >= 5;
  const width = (swap ? meta.height : meta.width) ?? raw.info.width;
  const height = (swap ? meta.width : meta.height) ?? raw.info.height;
  const { data, info } = raw;
  const w = info.width;
  const h = info.height;
  let sum = 0;
  for (let i = 0; i < data.length; i++) sum += data[i] ?? 0;
  const brightness = data.length ? sum / data.length : 0;
  // Variance of the 4-neighbour Laplacian: low when edges (text) are soft.
  let n = 0;
  let mean = 0;
  let m2 = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const lap = (data[i - w] ?? 0) + (data[i + w] ?? 0) + (data[i - 1] ?? 0) + (data[i + 1] ?? 0) - 4 * (data[i] ?? 0);
      n += 1;
      const delta = lap - mean;
      mean += delta / n;
      m2 += delta * (lap - mean);
    }
  }
  const sharpness = n > 1 ? m2 / (n - 1) : 0;
  const issues: ReceiptQualityIssue[] = [];
  if (Math.min(width, height) < MIN_SIDE_PX) issues.push('too_small');
  if (sharpness < BLUR_THRESHOLD) issues.push('blurry');
  if (brightness < DARK_THRESHOLD) issues.push('too_dark');
  return { width, height, quality: { ok: issues.length === 0, issues, sharpness: Math.round(sharpness), brightness: Math.round(brightness) } };
}

export interface NormalizedPage {
  /** JPEG at the common width, auto-oriented, without metadata. */
  image: Buffer;
  width: number;
  height: number;
}

/** Auto-orients the photos and scales them to one width (at most DISPLAY_MAX_WIDTH). */
export async function normalizePages(inputs: readonly Buffer[]): Promise<NormalizedPage[]> {
  try {
    const sizes = await Promise.all(
      inputs.map(async (input) => {
        const meta = await sharp(input).metadata();
        const swap = (meta.orientation ?? 1) >= 5;
        return (swap ? meta.height : meta.width) ?? 0;
      }),
    );
    const width = Math.max(1, Math.min(DISPLAY_MAX_WIDTH, ...sizes.map((s) => s || DISPLAY_MAX_WIDTH)));
    const pages: NormalizedPage[] = [];
    for (const input of inputs) {
      const { data, info } = await sharp(input)
        .rotate()
        .resize({ width })
        .flatten({ background: '#ffffff' })
        .jpeg({ quality: 82, mozjpeg: true })
        .toBuffer({ resolveWithObject: true });
      pages.push({ image: data, width: info.width, height: info.height });
    }
    return pages;
  } catch {
    throw errors.unprocessable('image_unreadable');
  }
}

/** One tall JPEG with the pages top to bottom. */
export async function stitchPages(pages: readonly NormalizedPage[]): Promise<{ image: Buffer; width: number; height: number }> {
  const first = pages[0];
  if (!first) throw errors.badRequest('image_required');
  if (pages.length === 1) return { image: first.image, width: first.width, height: first.height };
  const width = first.width;
  const height = pages.reduce((a, p) => a + p.height, 0);
  let top = 0;
  const composite = pages.map((p) => {
    const layer = { input: p.image, top, left: 0 };
    top += p.height;
    return layer;
  });
  const image = await sharp({ create: { width, height, channels: 3, background: '#ffffff' } })
    .composite(composite)
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
  return { image, width, height };
}

const norm = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');

function similar(a: string, b: string): boolean {
  const x = norm(a);
  const y = norm(b);
  if (!x || !y) return false;
  if (x === y) return true;
  // Same digits and mostly the same letters (OCR noise between two photos).
  if (x.replace(/\D/g, '') !== y.replace(/\D/g, '')) return false;
  let same = 0;
  for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] === y[i]) same += 1;
  return same / Math.max(x.length, y.length) >= 0.8;
}

/**
 * Merges the OCR lines of photos taken top to bottom into the stitched
 * image's coordinates. Lines at the top of a photo that repeat the last lines
 * of the previous photo (the overlap) are dropped.
 */
export function mergePageLines(pages: readonly { lines: readonly OcrLine[]; offsetY: number }[]): OcrLine[] {
  const out: OcrLine[] = [];
  let previous: readonly OcrLine[] = [];
  for (const page of pages) {
    let skip = 0;
    const maxOverlap = Math.min(8, page.lines.length, previous.length);
    for (let k = maxOverlap; k >= 1; k--) {
      const tail = previous.slice(previous.length - k);
      if (tail.every((line, i) => similar(line.text, page.lines[i]?.text ?? ''))) {
        skip = k;
        break;
      }
    }
    for (const line of page.lines.slice(skip)) {
      out.push({ ...line, bbox: { ...line.bbox, y: line.bbox.y + page.offsetY } });
    }
    previous = page.lines;
  }
  return out.slice(0, 500);
}
