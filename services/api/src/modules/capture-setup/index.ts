// Capture setup consents (F9 step 6; fact android-12-play-prominent-disclosure):
// the notification-capture disclosure is agreed with an explicit tap, stored
// with its text version and time, and can be withdrawn. Listener health goes
// to capture-core's PUT /v1/capture-channels/android_notification/health.
//   GET    /v1/capture/consents              active capture consents
//   POST   /v1/capture/consents              { purpose, version }
//   DELETE /v1/capture/consents/:purpose     withdraw
import { consentRecords } from '@finly/db';
import { CaptureConsentInput, CaptureConsentList, CaptureConsentPurpose, CaptureConsentView } from '@finly/validation';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { authOf, requireAuth } from '../../core/auth.ts';
import { db } from '../../core/db.ts';
import { defineModule } from '../../core/module.ts';

const PURPOSES = CaptureConsentPurpose.options;

async function activeConsents(userId: string) {
  const rows = await db
    .select()
    .from(consentRecords)
    .where(and(eq(consentRecords.userId, userId), isNull(consentRecords.withdrawnAt)))
    .orderBy(desc(consentRecords.grantedAt));
  const items: CaptureConsentView[] = [];
  for (const purpose of PURPOSES) {
    const row = rows.find((r) => r.purpose === purpose);
    if (row) items.push({ purpose, version: row.version, grantedAt: row.grantedAt.toISOString() });
  }
  return { items };
}

export default defineModule({
  name: 'capture-setup',
  routes(app) {
    app.get('/v1/capture/consents', { preHandler: requireAuth, schema: { response: { 200: CaptureConsentList } } }, async (request) => activeConsents(authOf(request).userId));

    app.post('/v1/capture/consents', { preHandler: requireAuth, schema: { body: CaptureConsentInput, response: { 200: CaptureConsentView } } }, async (request) => {
      const { userId } = authOf(request);
      const { purpose, version } = request.body;
      const current = (await activeConsents(userId)).items.find((c) => c.purpose === purpose);
      if (current && current.version === version) return current;
      const [row] = await db.insert(consentRecords).values({ userId, purpose, version, grantedAt: new Date() }).returning();
      return { purpose, version, grantedAt: (row?.grantedAt ?? new Date()).toISOString() };
    });

    app.delete(
      '/v1/capture/consents/:purpose',
      { preHandler: requireAuth, schema: { params: z.object({ purpose: CaptureConsentPurpose }), response: { 200: CaptureConsentList } } },
      async (request) => {
        const { userId } = authOf(request);
        await db
          .update(consentRecords)
          .set({ withdrawnAt: new Date() })
          .where(and(eq(consentRecords.userId, userId), eq(consentRecords.purpose, request.params.purpose), isNull(consentRecords.withdrawnAt)));
        return activeConsents(userId);
      },
    );
  },
});
