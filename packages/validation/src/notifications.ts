import { z } from 'zod';
import { Id, IsoDateTime } from './common.ts';

/**
 * In-app notification. Title and body are shown in the app and may appear in
 * push previews: never put account numbers or captured raw text in them.
 */
export const NotificationPayload = z.object({
  /** Stable type, for example "bill.published", "friend.request", "obligation.nudge". */
  type: z.string().min(1).max(64),
  title: z.string().min(1).max(120),
  body: z.string().max(500),
  /** Navigation data, for example { billId } or { route: "/bills/<id>" }. */
  data: z.record(z.string(), z.unknown()).default({}),
});
export type NotificationPayload = z.infer<typeof NotificationPayload>;
export type NotificationPayloadInput = z.input<typeof NotificationPayload>;

export const NotificationItem = NotificationPayload.extend({
  id: Id,
  readAt: IsoDateTime.nullable(),
  createdAt: IsoDateTime,
});
export type NotificationItem = z.infer<typeof NotificationItem>;

export const NotificationList = z.object({
  items: z.array(NotificationItem),
  unreadCount: z.number().int(),
  nextCursor: z.string().nullable(),
});
export type NotificationList = z.infer<typeof NotificationList>;

export const ActivityItem = z.object({
  id: Id,
  circleId: Id,
  type: z.string(),
  actorId: Id.nullable(),
  data: z.record(z.string(), z.unknown()),
  createdAt: IsoDateTime,
});
export type ActivityItem = z.infer<typeof ActivityItem>;

/** Socket.IO event names the server emits. */
export const REALTIME_EVENTS = {
  notification: 'notification:new',
  activity: 'activity:new',
  billUpdated: 'bill:updated',
  obligationUpdated: 'obligation:updated',
  circleUpdated: 'circle:updated',
  captureCreated: 'capture:created',
  invalidate: 'invalidate',
} as const;
