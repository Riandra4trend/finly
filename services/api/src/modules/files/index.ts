// File upload and signed download. Upload: POST /v1/files (multipart: field
// "purpose", then field "file"). The owner can read metadata and get a signed
// URL; other features issue signed URLs after their own authorization.
import type { FilePurpose } from '@finly/db';
import { Id, IdParams } from '@finly/validation';
import { z } from 'zod';
import { authOf, requireAuth } from '../../core/auth.ts';
import { errors, sendProblem } from '../../core/errors.ts';
import { ALLOWED_MIME, getFile, MAX_FILE_BYTES, readFileContent, saveFile, signedFileUrl, verifyFileSignature } from '../../core/files.ts';
import { defineModule } from '../../core/module.ts';

const Purpose = z.enum(['receipt', 'proof', 'qris', 'avatar', 'circle_photo', 'import', 'capture', 'other']);

export const FileInfo = z.object({
  id: Id,
  purpose: Purpose,
  mime: z.string(),
  sizeBytes: z.number().int(),
  sha256: z.string(),
  createdAt: z.string(),
  url: z.string(),
});

function info(row: NonNullable<Awaited<ReturnType<typeof getFile>>>): z.infer<typeof FileInfo> {
  return {
    id: row.id,
    purpose: row.purpose,
    mime: row.mime,
    sizeBytes: row.sizeBytes,
    sha256: row.sha256,
    createdAt: row.createdAt.toISOString(),
    url: signedFileUrl(row.id),
  };
}

export default defineModule({
  name: 'files',
  routes(app) {
    app.post('/v1/files', { preHandler: requireAuth, schema: { response: { 201: FileInfo } } }, async (request, reply) => {
      const { userId } = authOf(request);
      if (!request.isMultipart()) throw errors.badRequest('multipart_required');
      let purpose: FilePurpose = 'other';
      for await (const part of request.parts({ limits: { fileSize: MAX_FILE_BYTES, files: 1 } })) {
        if (part.type === 'field') {
          if (part.fieldname === 'purpose') {
            const parsed = Purpose.safeParse(part.value);
            if (!parsed.success) throw errors.badRequest('invalid_purpose');
            purpose = parsed.data;
          }
          continue;
        }
        if (!ALLOWED_MIME.has(part.mimetype)) throw errors.unprocessable('unsupported_media_type');
        const data = await part.toBuffer();
        if (part.file.truncated) throw errors.unprocessable('file_too_large');
        const row = await saveFile({ ownerUserId: userId, purpose, mime: part.mimetype, data });
        return reply.status(201).send(info(row));
      }
      throw errors.badRequest('file_required');
    });

    app.get('/v1/files/:id', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: FileInfo } } }, async (request) => {
      const row = await getFile(request.params.id);
      if (!row || row.ownerUserId !== authOf(request).userId) throw errors.notFound('file_not_found');
      return info(row);
    });

    // Public by capability: the signature authorizes the download.
    app.get(
      '/v1/files/:id/content',
      { schema: { params: IdParams, querystring: z.object({ exp: z.coerce.number().int(), sig: z.string().max(100) }) } },
      async (request, reply) => {
        const { id } = request.params;
        const { exp, sig } = request.query;
        if (!verifyFileSignature(id, exp, sig)) return sendProblem(reply, 403, 'invalid_signature');
        const { row, data } = await readFileContent(id);
        return reply
          .header('cache-control', 'private, max-age=300')
          .header('x-content-type-options', 'nosniff')
          .header('content-disposition', 'inline')
          .type(row.mime)
          .send(data);
      },
    );
  },
});
