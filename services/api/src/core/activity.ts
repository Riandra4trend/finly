// activity(circleId, {type, actorId, data}): a circle feed row plus a realtime
// event to circle:<id>. The feed replaces chat in the MVP (bill published,
// payment marked, settlement confirmed, member joined, ...). `data` is shown to
// every member: amounts of circle bills are fine, account numbers never.
import { activities } from '@finly/db';
import { REALTIME_EVENTS, type ActivityItem } from '@finly/validation';
import { and, desc, eq, lt, or } from 'drizzle-orm';
import { db, type DbOrTx } from './db.ts';
import { emitToCircle } from './realtime.ts';
import { decodeCursor, encodeCursor } from './pagination.ts';

export interface ActivityInput {
  type: string;
  actorId?: string | null;
  data?: Record<string, unknown>;
}

function toItem(row: typeof activities.$inferSelect): ActivityItem {
  return { id: row.id, circleId: row.circleId, type: row.type, actorId: row.actorId, data: row.data, createdAt: row.createdAt.toISOString() };
}

export async function activity(circleId: string, input: ActivityInput, options: { tx?: DbOrTx } = {}): Promise<ActivityItem> {
  const executor = options.tx ?? db;
  const [row] = await executor
    .insert(activities)
    .values({ circleId, type: input.type, actorId: input.actorId ?? null, data: input.data ?? {} })
    .returning();
  if (!row) throw new Error('activity insert failed');
  const item = toItem(row);
  emitToCircle(circleId, REALTIME_EVENTS.activity, item);
  return item;
}

/** Newest first. Callers must check that the viewer is a circle member first. */
export async function listActivity(circleId: string, page: { cursor?: string | undefined; limit: number }): Promise<{ items: ActivityItem[]; nextCursor: string | null }> {
  const c = decodeCursor(page.cursor);
  const where = c
    ? and(eq(activities.circleId, circleId), or(lt(activities.createdAt, new Date(c.t)), and(eq(activities.createdAt, new Date(c.t)), lt(activities.id, c.id))))
    : eq(activities.circleId, circleId);
  const rows = await db
    .select()
    .from(activities)
    .where(where)
    .orderBy(desc(activities.createdAt), desc(activities.id))
    .limit(page.limit + 1);
  const items = rows.slice(0, page.limit).map(toItem);
  const last = rows.length > page.limit ? rows[page.limit - 1] : undefined;
  return { items, nextCursor: last ? encodeCursor(last.createdAt, last.id) : null };
}
