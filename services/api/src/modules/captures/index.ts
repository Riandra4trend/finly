// Capture intake and provenance (F1; capture-core).
//   POST /v1/captures:batch            candidates from the phone (listener, share, paste, simulator)
//   GET  /v1/captures                  recent capture events (never the raw text)
//   GET  /v1/captures/:id/raw          decrypted raw text within retention (owner only)
import { captureCandidates, captureEvents } from '@finly/db';
import { CaptureBatchInput, CaptureBatchResult, CaptureChannel, CaptureEventPage, CaptureRawView, IdParams } from '@finly/validation';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { authOf, requireAuth } from '../../core/auth.ts';
import { decryptField } from '../../core/crypto.ts';
import { db } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { defineModule } from '../../core/module.ts';
import { decodeCursor, encodeCursor } from '../../core/pagination.ts';
import { ingestCandidates } from './ingest.ts';
import { loadSources, sourceName } from './lib.ts';

const EventQuery = z.object({
  channel: CaptureChannel.optional(),
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export default defineModule({
  name: 'captures',
  routes(app) {
    app.post('/v1/captures::batch', { preHandler: requireAuth, schema: { body: CaptureBatchInput, response: { 200: CaptureBatchResult } } }, async (request) => {
      const { userId } = authOf(request);
      return { results: await ingestCandidates(userId, request.body.candidates) };
    });

    app.get('/v1/captures', { preHandler: requireAuth, schema: { querystring: EventQuery, response: { 200: CaptureEventPage } } }, async (request) => {
      const { userId } = authOf(request);
      const q = request.query;
      const cursor = decodeCursor(q.cursor);
      const conditions = [eq(captureEvents.userId, userId)];
      if (q.channel) conditions.push(eq(captureEvents.channel, q.channel));
      if (cursor) conditions.push(sql`(${captureEvents.receivedAt}, ${captureEvents.id}) < (${new Date(cursor.t)}, ${cursor.id})`);
      const rows = await db
        .select()
        .from(captureEvents)
        .where(and(...conditions))
        .orderBy(desc(captureEvents.receivedAt), desc(captureEvents.id))
        .limit(q.limit + 1);
      const page = rows.slice(0, q.limit);
      const ids = page.map((r) => r.id);
      const candidates = ids.length
        ? await db
            .select({ id: captureCandidates.id, eventId: captureCandidates.captureEventId })
            .from(captureCandidates)
            .where(and(eq(captureCandidates.userId, userId), inArray(captureCandidates.captureEventId, ids)))
        : [];
      const candidateOf = new Map(candidates.map((c) => [c.eventId, c.id]));
      const sources = await loadSources();
      const now = Date.now();
      const last = page[page.length - 1];
      return {
        items: page.map((e) => ({
          id: e.id,
          channel: e.channel,
          sourceCode: e.sourceCode,
          sourceName: sourceName(sources, e.sourceCode),
          receivedAt: e.receivedAt.toISOString(),
          status: e.status,
          parserId: e.parserId,
          hasRaw: Boolean(e.rawEnc) && (!e.rawExpiresAt || e.rawExpiresAt.getTime() > now),
          rawExpiresAt: e.rawExpiresAt?.toISOString() ?? null,
          candidateId: candidateOf.get(e.id) ?? null,
        })),
        nextCursor: rows.length > q.limit && last ? encodeCursor(last.receivedAt, last.id) : null,
      };
    });

    app.get('/v1/captures/:id/raw', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: CaptureRawView } } }, async (request, reply) => {
      const { userId } = authOf(request);
      const [event] = await db
        .select()
        .from(captureEvents)
        .where(and(eq(captureEvents.id, request.params.id), eq(captureEvents.userId, userId)))
        .limit(1);
      if (!event) throw errors.notFound('capture_not_found');
      if (!event.rawEnc || (event.rawExpiresAt && event.rawExpiresAt.getTime() <= Date.now())) throw errors.gone('raw_expired');
      reply.header('cache-control', 'no-store');
      return { id: event.id, text: decryptField(event.rawEnc, `capture_event:${event.id}`), expiresAt: event.rawExpiresAt?.toISOString() ?? null };
    });
  },
});
