// Idempotency-Key support on mutating requests (ADR-060). When a POST, PUT,
// PATCH or DELETE carries "Idempotency-Key", the first completed response
// (status < 500) is stored for 24 hours per user and key and replayed for
// retries with the same method, path and body. A different request under the
// same key gets 422 idempotency_key_reused; a retry while the first is still
// running gets 409 request_in_progress with Retry-After (docs/API.md 1.4).
import { idempotencyKeys } from '@finly/db';
import { PROBLEM_CODE } from '@finly/validation';
import { and, eq, lt } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { clientIp } from './client-ip.ts';
import { sha256Hex } from './crypto.ts';
import { db } from './db.ts';
import { AppError, errors } from './errors.ts';

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const KEY_RE = /^[A-Za-z0-9_\-:.]{8,200}$/;
const IN_PROGRESS_RETRY_AFTER_SECONDS = 1;
export const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

declare module 'fastify' {
  interface FastifyRequest {
    idempotency?: { scope: string; key: string };
  }
}

function requestHash(request: FastifyRequest): string {
  const body = request.isMultipart() ? `multipart:${request.headers['content-length'] ?? ''}` : JSON.stringify(request.body ?? null);
  return sha256Hex(`${request.method} ${request.url}\n${body}`);
}

async function before(request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply | undefined> {
  if (!MUTATING.has(request.method)) return undefined;
  const raw = request.headers['idempotency-key'];
  const key = Array.isArray(raw) ? raw[0] : raw;
  if (!key) return undefined;
  if (!KEY_RE.test(key)) throw errors.badRequest('invalid_idempotency_key');
  const scope = request.auth?.userId ?? `anon:${clientIp(request)}`;
  const hash = requestHash(request);
  const [existing] = await db
    .select()
    .from(idempotencyKeys)
    .where(and(eq(idempotencyKeys.scope, scope), eq(idempotencyKeys.key, key)))
    .limit(1);
  if (existing && existing.createdAt.getTime() < Date.now() - IDEMPOTENCY_TTL_MS) {
    await db.delete(idempotencyKeys).where(and(eq(idempotencyKeys.scope, scope), eq(idempotencyKeys.key, key)));
  } else if (existing) {
    if (existing.requestHash !== hash) throw errors.unprocessable('idempotency_key_reused');
    if (!existing.completedAt || existing.statusCode === null) {
      throw new AppError(409, PROBLEM_CODE.REQUEST_IN_PROGRESS, undefined, { retryAfterSeconds: IN_PROGRESS_RETRY_AFTER_SECONDS });
    }
    reply.header('idempotent-replayed', 'true');
    reply.status(existing.statusCode);
    if (existing.contentType) reply.type(existing.contentType);
    return reply.send(existing.responseBody ?? '');
  }
  await db.insert(idempotencyKeys).values({ scope, key, method: request.method, path: request.url, requestHash: hash }).onConflictDoNothing();
  request.idempotency = { scope, key };
  return undefined;
}

async function after(request: FastifyRequest, reply: FastifyReply, payload: unknown): Promise<unknown> {
  const id = request.idempotency;
  if (!id || reply.getHeader('idempotent-replayed')) return payload;
  const where = and(eq(idempotencyKeys.scope, id.scope), eq(idempotencyKeys.key, id.key));
  if (reply.statusCode >= 500 || (typeof payload !== 'string' && payload !== null && payload !== undefined)) {
    // Server errors and streamed bodies are not stored: the client may retry.
    await db.delete(idempotencyKeys).where(where);
    return payload;
  }
  const contentType = reply.getHeader('content-type');
  await db
    .update(idempotencyKeys)
    .set({
      statusCode: reply.statusCode,
      responseBody: (payload as string | null | undefined) ?? '',
      contentType: typeof contentType === 'string' ? contentType : null,
      completedAt: new Date(),
    })
    .where(where);
  return payload;
}

export function registerIdempotency(app: FastifyInstance): void {
  app.addHook('preHandler', before);
  app.addHook('onSend', after);
}

/** Deletes keys older than the TTL (scheduled job). */
export async function purgeIdempotencyKeys(): Promise<void> {
  await db.delete(idempotencyKeys).where(lt(idempotencyKeys.createdAt, new Date(Date.now() - IDEMPOTENCY_TTL_MS)));
}
