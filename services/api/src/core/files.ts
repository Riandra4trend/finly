// Private file storage on local disk (<FINLY_DATA_DIR>/files) with signed,
// expiring download URLs (MVP replacement for private S3 + signed URLs).
// Authorize before calling signedFileUrl: the URL itself is the capability.
import { createHmac } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { files, type FilePurpose } from '@finly/db';
import { newId } from '@finly/domain';
import { eq } from 'drizzle-orm';
import { config } from './context.ts';
import { safeEqual, sha256Hex } from './crypto.ts';
import { db, type DbOrTx } from './db.ts';
import { errors } from './errors.ts';

export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export const ALLOWED_MIME: ReadonlySet<string> = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'application/pdf',
  'text/csv',
  'text/plain',
]);

export type FileRow = typeof files.$inferSelect;

function storageRoot(): string {
  return join(config().FINLY_DATA_DIR, 'files');
}

export interface SaveFileInput {
  ownerUserId: string;
  purpose: FilePurpose;
  mime: string;
  data: Buffer;
  tx?: DbOrTx;
}

export async function saveFile(input: SaveFileInput): Promise<FileRow> {
  if (!ALLOWED_MIME.has(input.mime)) throw errors.unprocessable('unsupported_media_type');
  if (input.data.length === 0) throw errors.badRequest('empty_file');
  if (input.data.length > MAX_FILE_BYTES) throw errors.unprocessable('file_too_large');
  const id = newId();
  const now = new Date();
  const storageKey = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}/${id}`;
  const path = join(storageRoot(), storageKey);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, input.data);
  const [row] = await (input.tx ?? db)
    .insert(files)
    .values({ id, ownerUserId: input.ownerUserId, purpose: input.purpose, mime: input.mime, sizeBytes: input.data.length, sha256: sha256Hex(input.data), storageKey })
    .returning();
  if (!row) throw new Error('file insert failed');
  return row;
}

export async function getFile(fileId: string, executor: DbOrTx = db): Promise<FileRow | null> {
  const [row] = await executor.select().from(files).where(eq(files.id, fileId)).limit(1);
  return row && !row.deletedAt ? row : null;
}

export async function readFileContent(fileId: string): Promise<{ row: FileRow; data: Buffer }> {
  const row = await getFile(fileId);
  if (!row) throw errors.notFound('file_not_found');
  return { row, data: await readFile(join(storageRoot(), row.storageKey)) };
}

function signature(fileId: string, exp: number): string {
  return createHmac('sha256', config().FINLY_FILE_URL_SECRET).update(`${fileId}.${exp}`).digest('base64url');
}

/** Absolute, expiring download URL. Only call after authorizing the viewer. */
export function signedFileUrl(fileId: string, ttlSeconds = 600): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  return `${config().PUBLIC_API_URL}/v1/files/${fileId}/content?exp=${exp}&sig=${signature(fileId, exp)}`;
}

export function verifyFileSignature(fileId: string, exp: number, sig: string): boolean {
  if (!Number.isFinite(exp) || exp < Date.now() / 1000) return false;
  return safeEqual(signature(fileId, exp), sig);
}
