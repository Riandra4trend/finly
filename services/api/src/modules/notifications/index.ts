// Notification center basics (F17 subset): list, unread count, mark read,
// preferences, and push-token registration for the current device (Expo push
// is sent only when EXPO_PUSH_ENABLED=true; in-app rows and the socket always work).
import { devices, notificationPreferences, notifications } from '@finly/db';
import { IdParams, NotificationList, PageQuery, PushTokenInput } from '@finly/validation';
import { and, count, desc, eq, isNull, lt, ne, or } from 'drizzle-orm';
import { z } from 'zod';
import { authOf, requireAuth } from '../../core/auth.ts';
import { config } from '../../core/context.ts';
import { db } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { defineModule } from '../../core/module.ts';
import { setPushProvider } from '../../core/notify.ts';
import { decodeCursor, encodeCursor } from '../../core/pagination.ts';
import { expoPushProvider } from './expo-push.ts';

const Ok = z.object({ ok: z.literal(true) });
const Preference = z.object({ category: z.string().min(1).max(40), inApp: z.boolean(), push: z.boolean() });

export default defineModule({
  name: 'notifications',
  routes(app) {
    if (config().EXPO_PUSH_ENABLED) setPushProvider(expoPushProvider);

    app.get('/v1/notifications/unread-count', { preHandler: requireAuth, schema: { response: { 200: z.object({ unreadCount: z.number().int() }) } } }, async (request) => {
      const [unread] = await db
        .select({ n: count() })
        .from(notifications)
        .where(and(eq(notifications.userId, authOf(request).userId), isNull(notifications.readAt)));
      return { unreadCount: unread?.n ?? 0 };
    });

    // Push token of the device behind this session. A token moves with the device:
    // it is cleared from any other device row that still holds it.
    app.put('/v1/notifications/push-token', { preHandler: requireAuth, schema: { body: PushTokenInput, response: { 200: Ok } } }, async (request) => {
      const { userId, deviceId } = authOf(request);
      if (!deviceId) throw errors.badRequest('device_required');
      const { token } = request.body;
      await db.transaction(async (tx) => {
        await tx.update(devices).set({ pushToken: null }).where(and(eq(devices.pushToken, token), ne(devices.id, deviceId)));
        await tx
          .update(devices)
          .set({ pushToken: token, lastSeenAt: new Date() })
          .where(and(eq(devices.id, deviceId), eq(devices.userId, userId)));
      });
      return { ok: true as const };
    });

    app.delete('/v1/notifications/push-token', { preHandler: requireAuth, schema: { response: { 200: Ok } } }, async (request) => {
      const { userId, deviceId } = authOf(request);
      if (deviceId) await db.update(devices).set({ pushToken: null }).where(and(eq(devices.id, deviceId), eq(devices.userId, userId)));
      return { ok: true as const };
    });

    app.get('/v1/notifications', { preHandler: requireAuth, schema: { querystring: PageQuery, response: { 200: NotificationList } } }, async (request) => {
      const { userId } = authOf(request);
      const { cursor, limit } = request.query;
      const c = decodeCursor(cursor);
      const where = c
        ? and(
            eq(notifications.userId, userId),
            or(lt(notifications.createdAt, new Date(c.t)), and(eq(notifications.createdAt, new Date(c.t)), lt(notifications.id, c.id))),
          )
        : eq(notifications.userId, userId);
      const rows = await db
        .select()
        .from(notifications)
        .where(where)
        .orderBy(desc(notifications.createdAt), desc(notifications.id))
        .limit(limit + 1);
      const [unread] = await db
        .select({ n: count() })
        .from(notifications)
        .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
      const page = rows.slice(0, limit);
      const last = rows.length > limit ? page[page.length - 1] : undefined;
      return {
        items: page.map((r) => ({
          id: r.id,
          type: r.type,
          title: r.title,
          body: r.body,
          data: r.data,
          readAt: r.readAt?.toISOString() ?? null,
          createdAt: r.createdAt.toISOString(),
        })),
        unreadCount: unread?.n ?? 0,
        nextCursor: last ? encodeCursor(last.createdAt, last.id) : null,
      };
    });

    app.post('/v1/notifications/:id/read', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: Ok } } }, async (request) => {
      const { userId } = authOf(request);
      const updated = await db
        .update(notifications)
        .set({ readAt: new Date() })
        .where(and(eq(notifications.id, request.params.id), eq(notifications.userId, userId)))
        .returning({ id: notifications.id });
      if (updated.length === 0) throw errors.notFound('notification_not_found');
      return { ok: true as const };
    });

    app.post('/v1/notifications/read-all', { preHandler: requireAuth, schema: { response: { 200: Ok } } }, async (request) => {
      const { userId } = authOf(request);
      await db
        .update(notifications)
        .set({ readAt: new Date() })
        .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
      return { ok: true as const };
    });

    app.get('/v1/notification-preferences', { preHandler: requireAuth, schema: { response: { 200: z.object({ items: z.array(Preference) }) } } }, async (request) => {
      const rows = await db.select().from(notificationPreferences).where(eq(notificationPreferences.userId, authOf(request).userId));
      return { items: rows.map((r) => ({ category: r.category, inApp: r.inApp, push: r.push })) };
    });

    app.put('/v1/notification-preferences', { preHandler: requireAuth, schema: { body: Preference, response: { 200: Preference } } }, async (request) => {
      const { userId } = authOf(request);
      const { category, inApp, push } = request.body;
      await db
        .insert(notificationPreferences)
        .values({ userId, category, inApp, push })
        .onConflictDoUpdate({ target: [notificationPreferences.userId, notificationPreferences.category], set: { inApp, push, updatedAt: new Date() } });
      return { category, inApp, push };
    });
  },
});
