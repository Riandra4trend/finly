// Opt-in contact discovery (F2, ADR-044). The app normalizes picked numbers to
// E.164; the server re-normalizes, computes the keyed hash (HMAC blind index)
// and matches it against users who allow discovery by phone. Numbers are only
// held in memory for the request: never stored, returned beyond the matches
// or logged. Limits: 20 numbers per request, 100 per user per day.
import { consentRecords, users } from '@finly/db';
import { CONTACT_DISCOVERY_LIMITS, ContactDiscoveryStatus, ContactMatchRequest, ContactMatchResult, normalizePhone } from '@finly/validation';
import { and, eq, inArray, isNull, ne } from 'drizzle-orm';
import { authOf, requireAuth } from '../../core/auth.ts';
import { clientIp } from '../../core/client-ip.ts';
import { blindIndex } from '../../core/crypto.ts';
import { db } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { defineModule } from '../../core/module.ts';
import { toPublicProfile } from '../../core/users.ts';
import { blockedEitherWayIds, fullPrivacy, rateLimit, rateRemaining, relationships } from '../friends/lib.ts';

const PURPOSE = 'contact_discovery';
const CONSENT_VERSION = '2026-09';
const DAY_MS = 86_400_000;

const dayKey = (userId: string) => `contact-discovery:${userId}:${new Date().toISOString().slice(0, 10)}`;

async function hasConsent(userId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: consentRecords.id })
    .from(consentRecords)
    .where(and(eq(consentRecords.userId, userId), eq(consentRecords.purpose, PURPOSE), isNull(consentRecords.withdrawnAt)))
    .limit(1);
  return Boolean(row);
}

export default defineModule({
  name: 'discovery',
  routes(app) {
    app.get('/v1/contact-discovery', { preHandler: requireAuth, schema: { response: { 200: ContactDiscoveryStatus } } }, async (request) => {
      const { userId } = authOf(request);
      return { consented: await hasConsent(userId), remainingToday: rateRemaining(dayKey(userId), CONTACT_DISCOVERY_LIMITS.perDay) };
    });

    app.post('/v1/contact-discovery/consent', { preHandler: requireAuth, schema: { response: { 200: ContactDiscoveryStatus } } }, async (request) => {
      const { userId } = authOf(request);
      if (!(await hasConsent(userId))) await db.insert(consentRecords).values({ userId, purpose: PURPOSE, version: CONSENT_VERSION });
      return { consented: true, remainingToday: rateRemaining(dayKey(userId), CONTACT_DISCOVERY_LIMITS.perDay) };
    });

    app.delete('/v1/contact-discovery/consent', { preHandler: requireAuth, schema: { response: { 200: ContactDiscoveryStatus } } }, async (request) => {
      const { userId } = authOf(request);
      await db
        .update(consentRecords)
        .set({ withdrawnAt: new Date() })
        .where(and(eq(consentRecords.userId, userId), eq(consentRecords.purpose, PURPOSE), isNull(consentRecords.withdrawnAt)));
      return { consented: false, remainingToday: rateRemaining(dayKey(userId), CONTACT_DISCOVERY_LIMITS.perDay) };
    });

    app.post('/v1/contact-discovery/matches', { preHandler: requireAuth, schema: { body: ContactMatchRequest, response: { 200: ContactMatchResult } } }, async (request) => {
      const { userId } = authOf(request);
      if (!(await hasConsent(userId))) throw errors.forbidden('consent_required');
      const phones = [...new Set(request.body.phones.map((p) => normalizePhone(p)).filter((p): p is string => p !== null))];
      rateLimit(`contact-discovery-ip:${clientIp(request)}`, 300, DAY_MS, phones.length);
      const { remaining } = rateLimit(dayKey(userId), CONTACT_DISCOVERY_LIMITS.perDay, DAY_MS, phones.length);
      if (phones.length === 0) return { matches: [], remainingToday: remaining };
      const hashes = new Map(phones.map((p) => [blindIndex(p, 'phone'), p]));
      const rows = await db
        .select()
        .from(users)
        .where(and(inArray(users.phoneBlindIndex, [...hashes.keys()]), isNull(users.deletedAt), ne(users.id, userId)));
      const blocked = await blockedEitherWayIds(userId);
      const found = rows.filter((u) => fullPrivacy(u.privacy).findableByPhone && !blocked.has(u.id));
      const rel = await relationships(
        userId,
        found.map((u) => u.id),
      );
      const matches = found
        .map((u) => ({ phone: hashes.get(u.phoneBlindIndex ?? '') ?? '', user: { ...toPublicProfile(u), relationship: rel.get(u.id) ?? ('none' as const) } }))
        .filter((m) => m.phone !== '');
      request.log.info({ submitted: phones.length, matched: matches.length }, 'contact_discovery');
      return { matches, remainingToday: remaining };
    });
  },
});
