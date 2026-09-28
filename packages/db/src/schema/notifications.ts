// In-app notifications, preferences and the circle activity feed (F17 subset; chat replaced by the feed).
import { boolean, index, jsonb, pgTable, primaryKey, text, uuid } from 'drizzle-orm/pg-core';
import { circles } from './circles.ts';
import { createdAt, pk, ts, updatedAt } from './_columns.ts';
import { users } from './identity.ts';

export const notifications = pgTable(
  'notifications',
  {
    id: pk(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    type: text('type').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    data: jsonb('data').$type<Record<string, unknown>>().notNull().default({}),
    readAt: ts('read_at'),
    createdAt: createdAt(),
  },
  (t) => [index('notifications_user_idx').on(t.userId, t.createdAt)],
);

export const notificationPreferences = pgTable(
  'notification_preferences',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    /** Notification type prefix, for example "bill", "reminder", "friend". */
    category: text('category').notNull(),
    inApp: boolean('in_app').notNull().default(true),
    push: boolean('push').notNull().default(true),
    updatedAt: updatedAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.category] })],
);

export const activities = pgTable(
  'activities',
  {
    id: pk(),
    circleId: uuid('circle_id')
      .notNull()
      .references(() => circles.id),
    /** For example "bill.published", "settlement.confirmed", "member.joined". */
    type: text('type').notNull(),
    actorId: uuid('actor_id').references(() => users.id),
    /** Display data; never account numbers or captured text. */
    data: jsonb('data').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [index('activities_circle_idx').on(t.circleId, t.createdAt)],
);
