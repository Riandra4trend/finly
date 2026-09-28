// Generic OCR (receipts stream): POST /v1/ocr/text, multipart field "image"
// (jpeg, png or webp, 10 MB) → OcrTextResult { fullText, lines: [{ text,
// bbox, confidence }] } with boxes in pixels of the uploaded (auto-oriented)
// image. Used by the settlement proof screen and screenshot capture. The image
// is processed in memory and not stored. Output is untrusted data for the
// caller to validate; it is never logged.
import { OcrTextResult } from '@finly/validation';
import type { FastifyRequest } from 'fastify';
import { authOf, requireAuth } from '../../core/auth.ts';
import { errors } from '../../core/errors.ts';
import { MAX_FILE_BYTES } from '../../core/files.ts';
import { defineModule } from '../../core/module.ts';
import { recognizeImage, stopOcr } from './engine.ts';

export const OCR_IMAGE_MIME: ReadonlySet<string> = new Set(['image/jpeg', 'image/png', 'image/webp']);

/** Reads the first multipart file part named `field` (an image). */
export async function readImagePart(request: FastifyRequest, field = 'image'): Promise<{ data: Buffer; mime: string }> {
  if (!request.isMultipart()) throw errors.badRequest('multipart_required');
  for await (const part of request.parts({ limits: { fileSize: MAX_FILE_BYTES, files: 1 } })) {
    if (part.type !== 'file') continue;
    if (part.fieldname !== field) {
      await part.toBuffer();
      continue;
    }
    if (!OCR_IMAGE_MIME.has(part.mimetype)) throw errors.unprocessable('unsupported_media_type');
    const data = await part.toBuffer();
    if (part.file.truncated) throw errors.unprocessable('file_too_large');
    if (data.length === 0) throw errors.badRequest('empty_file');
    return { data, mime: part.mimetype };
  }
  throw errors.badRequest('image_required');
}

export default defineModule({
  name: 'ocr',
  routes(app) {
    app.addHook('onClose', async () => {
      await stopOcr();
    });

    app.post('/v1/ocr/text', { preHandler: requireAuth, schema: { response: { 200: OcrTextResult } } }, async (request) => {
      authOf(request);
      const { data } = await readImagePart(request, 'image');
      const page = await recognizeImage(data);
      return { fullText: page.fullText, lines: page.lines };
    });
  },
});
