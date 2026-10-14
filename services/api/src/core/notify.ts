// notify(userIds, {type, title, body, data}): in-app notification row per user,
// a realtime event to user:<id>, and an optional push through the push
// provider (a no-op dev provider in the MVP). Respects per-category
// preferences (category = type prefix before the first ".").
//
// Title and body may show in push previews: never include account numbers,
// balances, captured raw text or other private numbers (F2 push privacy).
import { devices, notificationPreferences, notifications } from '@finly/db';
import { NotificationPayload, REALTIME_EVENTS, type NotificationPayloadInput } from '@finly/validation';
import { and, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import { log } from './context.ts';
import { db, type DbOrTx } from './db.ts';
import { serializeError } from './log.ts';
import { emitToUser } from './realtime.ts';

export interface PushMessage {
  title: string;
  body: string;
  data: Record<string, unknown>;
}

export interface PushProvider {
  name: string;
  send(tokens: string[], message: PushMessage): Promise<void>;
}

/** Dev provider: records nothing but a count (no titles or bodies in logs). */
export const devPushProvider: PushProvider = {
  name: 'dev',
  async send(tokens) {
    if (tokens.length > 0) log().debug({ pushTokens: tokens.length }, 'push_skipped_dev');
  },
};

let pushProvider: PushProvider = devPushProvider;

export function setPushProvider(provider: PushProvider): void {
  pushProvider = provider;
}

export interface NotifyOptions {
  /** Write inside this transaction. */
  tx?: DbOrTx;
  /** Skip push (in-app and realtime only). */
  noPush?: boolean;
}

export async function notify(userIds: readonly string[], payload: NotificationPayloadInput, options: NotifyOptions = {}): Promise<void> {
  const unique = [...new Set(userIds)];
  if (unique.length === 0) return;
  const p = NotificationPayload.parse(payload);
  const executor = options.tx ?? db;
  const category = p.type.split('.')[0] ?? p.type;
  const prefs = await executor
    .select()
    .from(notificationPreferences)
    .where(and(inArray(notificationPreferences.userId, unique), eq(notificationPreferences.category, category)));
  const prefByUser = new Map(prefs.map((r) => [r.userId, r]));
  const inAppUsers = unique.filter((id) => prefByUser.get(id)?.inApp !== false);
  const pushUsers = unique.filter((id) => prefByUser.get(id)?.push !== false);
  const rows =
    inAppUsers.length > 0
      ? await executor
          .insert(notifications)
          .values(inAppUsers.map((userId) => ({ userId, type: p.type, title: p.title, body: p.body, data: p.data })))
          .returning()
      : [];
  for (const row of rows) {
    emitToUser(row.userId, REALTIME_EVENTS.notification, {
      id: row.id,
      type: row.type,
      title: row.title,
      body: row.body,
      data: row.data,
      readAt: null,
      createdAt: row.createdAt.toISOString(),
    });
  }
  if (options.noPush || pushUsers.length === 0) return;
  const tokens = await executor
    .select({ token: devices.pushToken })
    .from(devices)
    .where(and(inArray(devices.userId, pushUsers), isNotNull(devices.pushToken), isNull(devices.revokedAt)));
  const list = tokens.map((t) => t.token).filter((t): t is string => Boolean(t));
  if (list.length === 0) return;
  try {
    await pushProvider.send(list, { title: p.title, body: p.body, data: p.data });
  } catch (error) {
    log().warn({ provider: pushProvider.name, pushTokens: list.length, err: serializeError(error) }, 'push_failed');
  }
}
