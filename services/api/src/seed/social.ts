// Social seed (DEMO): opening rows in the DEMO circle's activity feed so the
// Aktivitas tab is not empty. Idempotent: skipped once the feed has a
// circle.created row.
import { activities, circleMembers, circles } from '@finly/db';
import { and, eq } from 'drizzle-orm';
import { db } from '../core/db.ts';
import { defineSeed } from '../core/module.ts';
import { DEMO_CIRCLE } from './demo-data.ts';

export default defineSeed({
  name: 'social',
  async run() {
    const [circle] = await db
      .select({ id: circles.id, ownerId: circles.ownerId, name: circles.name })
      .from(circles)
      .where(and(eq(circles.name, DEMO_CIRCLE.name), eq(circles.isDemo, true)))
      .limit(1);
    if (!circle) return;
    const [existing] = await db
      .select({ id: activities.id })
      .from(activities)
      .where(and(eq(activities.circleId, circle.id), eq(activities.type, 'circle.created')))
      .limit(1);
    if (existing) return;
    const members = await db
      .select({ userId: circleMembers.userId, role: circleMembers.role })
      .from(circleMembers)
      .where(and(eq(circleMembers.circleId, circle.id), eq(circleMembers.status, 'active')));
    const start = Date.now() - 29 * 86_400_000;
    await db.insert(activities).values([
      { circleId: circle.id, type: 'circle.created', actorId: circle.ownerId, data: { name: circle.name }, createdAt: new Date(start) },
      ...members
        .filter((m) => m.role !== 'owner')
        .map((m, i) => ({ circleId: circle.id, type: 'member.added', actorId: circle.ownerId, data: { userId: m.userId }, createdAt: new Date(start + (i + 1) * 60_000) })),
    ]);
  },
});
