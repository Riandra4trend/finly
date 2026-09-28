// Source registry and transparency (F1 items 1, 10; capture-core).
//   GET   /v1/registry/current                      versioned release: sources (verified identifiers only) + templates
//   GET   /v1/capture-channels                      "Yang kami baca": channels, sources, last event, retention
//   PATCH /v1/capture-channels/:channel             { paused } (the phone mirrors it and drops in memory)
//   PUT   /v1/capture-channels/:channel/health      listener health from the phone (capture-channels calls it)
//   POST  /v1/me/raw-data/purge                     "Hapus data mentah": deletes every stored raw text
import { createHash } from 'node:crypto';
import { captureChannelStates, captureEvents } from '@finly/db';
import { DEMO_TEMPLATES, RegistryRelease, type ParserTemplate } from '@finly/parsers';
import { CaptureChannel, CaptureChannelStateView, CaptureChannelUpdateInput, CaptureTransparency, ChannelHealthInput, RawPurgeResult } from '@finly/validation';
import { and, count, eq, gte, isNotNull, max, min, sql } from 'drizzle-orm';
import { z } from 'zod';
import { authOf, requireAuth } from '../../core/auth.ts';
import { config } from '../../core/context.ts';
import { db } from '../../core/db.ts';
import { defineModule } from '../../core/module.ts';
import { invalidate } from '../../core/realtime.ts';
import { CAPTURE_KEYS, demoAllowed, isVerifiedSource, loadSources } from '../captures/lib.ts';

const ChannelParams = z.object({ channel: CaptureChannel });
type StateRow = typeof captureChannelStates.$inferSelect;

/** Templates served to phones. Only DEMO templates exist until real formats are verified (GAP-045). */
function releaseTemplates(): ParserTemplate[] {
  return demoAllowed() ? [...DEMO_TEMPLATES] : [];
}

function stateView(channel: CaptureChannel, row: StateRow | undefined, events30d: number): z.infer<typeof CaptureChannelStateView> {
  const h = row?.health as { permissionGranted?: unknown; listenerConnected?: unknown; lowRamDevice?: unknown } | undefined;
  return {
    channel,
    paused: row?.paused ?? false,
    lastEventAt: row?.lastEventAt?.toISOString() ?? null,
    events30d,
    health:
      row?.lastHealthAt && h
        ? {
            permissionGranted: h.permissionGranted === true,
            listenerConnected: h.listenerConnected === true,
            ...(typeof h.lowRamDevice === 'boolean' ? { lowRamDevice: h.lowRamDevice } : {}),
            reportedAt: row.lastHealthAt.toISOString(),
          }
        : null,
  };
}

async function channelCounts(userId: string): Promise<Map<string, number>> {
  const since = new Date(Date.now() - 30 * 86_400_000);
  const rows = await db
    .select({ channel: captureEvents.channel, n: count() })
    .from(captureEvents)
    .where(and(eq(captureEvents.userId, userId), gte(captureEvents.receivedAt, since)))
    .groupBy(captureEvents.channel);
  return new Map(rows.map((r) => [r.channel, Number(r.n)]));
}

async function oneState(userId: string, channel: CaptureChannel): Promise<z.infer<typeof CaptureChannelStateView>> {
  const [row] = await db
    .select()
    .from(captureChannelStates)
    .where(and(eq(captureChannelStates.userId, userId), eq(captureChannelStates.channel, channel)))
    .limit(1);
  return stateView(channel, row, (await channelCounts(userId)).get(channel) ?? 0);
}

export default defineModule({
  name: 'sources',
  routes(app) {
    app.get('/v1/registry/current', { preHandler: requireAuth, schema: { response: { 200: RegistryRelease } } }, async () => {
      const sources = [...(await loadSources()).values()].map((s) => ({
        code: s.code,
        name: s.name,
        kind: s.kind,
        androidPackages: isVerifiedSource(s) ? s.androidPackages : [],
        emailSenderDomains: isVerifiedSource(s) ? s.emailSenderDomains : [],
        verified: isVerifiedSource(s),
        isDemo: s.isDemo,
        enabled: s.enabled,
      }));
      const templates = releaseTemplates();
      const version = createHash('sha256').update(JSON.stringify({ sources, templates })).digest('hex').slice(0, 16);
      return { version, generatedAt: new Date().toISOString(), sources, templates };
    });

    app.get('/v1/capture-channels', { preHandler: requireAuth, schema: { response: { 200: CaptureTransparency } } }, async (request) => {
      const { userId } = authOf(request);
      const states = await db.select().from(captureChannelStates).where(eq(captureChannelStates.userId, userId));
      const counts = await channelCounts(userId);
      const channels = CaptureChannel.options.map((c) =>
        stateView(
          c,
          states.find((s) => s.channel === c),
          counts.get(c) ?? 0,
        ),
      );

      const since = new Date(Date.now() - 30 * 86_400_000);
      const usage = await db
        .select({
          sourceCode: captureEvents.sourceCode,
          channel: captureEvents.channel,
          last: max(captureEvents.receivedAt),
          n: sql<number>`count(*) filter (where ${captureEvents.receivedAt} >= ${since})`,
        })
        .from(captureEvents)
        .where(and(eq(captureEvents.userId, userId), isNotNull(captureEvents.sourceCode)))
        .groupBy(captureEvents.sourceCode, captureEvents.channel);
      const sources = [...(await loadSources()).values()]
        .filter((s) => s.enabled)
        .map((s) => {
          const used = usage.filter((u) => u.sourceCode === s.code);
          const last = used.reduce<Date | null>((acc, u) => (u.last && (!acc || u.last > acc) ? u.last : acc), null);
          return {
            code: s.code,
            name: s.name,
            kind: s.kind,
            isDemo: s.isDemo,
            verified: isVerifiedSource(s),
            androidPackages: isVerifiedSource(s) ? s.androidPackages : [],
            channels: [...new Set(used.map((u) => u.channel))],
            lastEventAt: last?.toISOString() ?? null,
            events30d: used.reduce((acc, u) => acc + Number(u.n), 0),
          };
        })
        .sort((a, b) => (b.lastEventAt ?? '').localeCompare(a.lastEventAt ?? '') || a.name.localeCompare(b.name));

      const [raw] = await db
        .select({ n: count(), next: min(captureEvents.rawExpiresAt) })
        .from(captureEvents)
        .where(and(eq(captureEvents.userId, userId), isNotNull(captureEvents.rawEnc), sql`(${captureEvents.rawExpiresAt} IS NULL OR ${captureEvents.rawExpiresAt} > now())`));
      return {
        channels,
        sources,
        retention: { rawDays: config().CAPTURE_RAW_RETENTION_DAYS, storedRawCount: Number(raw?.n ?? 0), nextExpiryAt: raw?.next?.toISOString() ?? null },
      };
    });

    app.patch(
      '/v1/capture-channels/:channel',
      { preHandler: requireAuth, schema: { params: ChannelParams, body: CaptureChannelUpdateInput, response: { 200: CaptureChannelStateView } } },
      async (request) => {
        const { userId } = authOf(request);
        const { channel } = request.params;
        await db
          .insert(captureChannelStates)
          .values({ userId, channel, paused: request.body.paused })
          .onConflictDoUpdate({ target: [captureChannelStates.userId, captureChannelStates.channel], set: { paused: request.body.paused, updatedAt: new Date() } });
        invalidate({ userIds: [userId] }, CAPTURE_KEYS);
        return oneState(userId, channel);
      },
    );

    app.put(
      '/v1/capture-channels/:channel/health',
      { preHandler: requireAuth, schema: { params: ChannelParams, body: ChannelHealthInput, response: { 200: CaptureChannelStateView } } },
      async (request) => {
        const { userId } = authOf(request);
        const { channel } = request.params;
        const now = new Date();
        const health = { ...request.body };
        await db
          .insert(captureChannelStates)
          .values({ userId, channel, health, lastHealthAt: now })
          .onConflictDoUpdate({ target: [captureChannelStates.userId, captureChannelStates.channel], set: { health, lastHealthAt: now, updatedAt: now } });
        invalidate({ userIds: [userId] }, CAPTURE_KEYS);
        return oneState(userId, channel);
      },
    );

    app.post('/v1/me/raw-data/purge', { preHandler: requireAuth, schema: { response: { 200: RawPurgeResult } } }, async (request) => {
      const { userId } = authOf(request);
      const rows = await db
        .update(captureEvents)
        .set({ rawEnc: null, rawExpiresAt: null })
        .where(and(eq(captureEvents.userId, userId), isNotNull(captureEvents.rawEnc)))
        .returning({ id: captureEvents.id });
      invalidate({ userIds: [userId] }, CAPTURE_KEYS);
      return { purged: rows.length };
    });
  },
});
