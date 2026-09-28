import { z } from 'zod';
import { BBox } from './common.ts';

/** One OCR line with its box on the image (pixels of the uploaded image). */
export const OcrLine = z.object({
  text: z.string().max(500),
  bbox: BBox,
  /** 0..1 */
  confidence: z.number().min(0).max(1),
});
export type OcrLine = z.infer<typeof OcrLine>;

/** POST /v1/ocr/text (multipart field "image") response. OCR output is untrusted data. */
export const OcrTextResult = z.object({
  fullText: z.string().max(20_000),
  lines: z.array(OcrLine).max(500),
});
export type OcrTextResult = z.infer<typeof OcrTextResult>;
