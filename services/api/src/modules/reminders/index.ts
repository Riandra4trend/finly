// Scheduled payment reminders (F4 "Reminder schedule per circle, default day
// 1, 3 and 7, with quiet hours 21:00-08:00 local"). Run by the
// settlement-reminders job; one reminder per due day and obligation, never in
// the debtor's quiet hours, and not within 12 hours of a manual "Ingatkan".
import { bills, circles, obligationNudges, obligations, users } from '@finly/db';
import { isQuietHours } from '@finly/domain';
import { CircleSettings, DEFAULT_CIRCLE_SETTINGS } from '@finly/validation';
import { and, eq, inArray, isNotNull } from 'drizzle-orm';
import { db } from '../../core/db.ts';
import { notify } from '../../core/notify.ts';
import { invalidate } from '../../core/realtime.ts';
import { NUDGE_INTERVAL_MS } from '../settlements/lib.ts';

const DAY_MS = 86_400_000;

export interface ReminderRunResult {
  sent: number;
}

export async function runReminders(now = new Date()): Promise<ReminderRunResult> {
  const rows = await db
    .select({ ob: obligations, publishedAt: bills.publishedAt, title: bills.title, circleId: bills.circleId, timezone: users.timezone })
    .from(obligations)
    .innerJoin(bills, eq(bills.id, obligations.billId))
    .innerJoin(users, eq(users.id, obligations.debtorUserId))
    .where(and(inArray(obligations.status, ['open']), isNotNull(obligations.debtorUserId), eq(bills.status, 'published'), isNotNull(bills.publishedAt)));
  if (rows.length === 0) return { sent: 0 };

  const circleIds = [...new Set(rows.map((r) => r.circleId).filter((x): x is string => Boolean(x)))];
  const settingsRows = circleIds.length ? await db.select({ id: circles.id, settings: circles.settings }).from(circles).where(inArray(circles.id, circleIds)) : [];
  const schedule = new Map(settingsRows.map((c) => [c.id, CircleSettings.safeParse(c.settings ?? {}).data?.reminderDays ?? DEFAULT_CIRCLE_SETTINGS.reminderDays]));

  let sent = 0;
  for (const { ob, publishedAt, title, circleId, timezone } of rows) {
    if (!publishedAt || !ob.debtorUserId) continue;
    const days = (circleId ? schedule.get(circleId) : undefined) ?? DEFAULT_CIRCLE_SETTINGS.reminderDays;
    const already = new Set(ob.remindersSent ?? []);
    const due = days.filter((d) => !already.has(d) && now.getTime() >= publishedAt.getTime() + d * DAY_MS);
    if (due.length === 0) continue;
    if (isQuietHours(now, timezone)) continue;
    if (ob.lastNudgedAt && now.getTime() - ob.lastNudgedAt.getTime() < NUDGE_INTERVAL_MS) continue;
    await db.transaction(async (tx) => {
      // Every overdue day counts as sent: one reminder, never a burst.
      await tx.update(obligations).set({ remindersSent: [...already, ...due].sort((a, b) => a - b), lastNudgedAt: now }).where(eq(obligations.id, ob.id));
      await tx.insert(obligationNudges).values({ obligationId: ob.id, sentBy: null, kind: 'scheduled', createdAt: now });
    });
    await notify([ob.debtorUserId], {
      type: 'obligation.reminder',
      title: 'Pengingat pembayaran',
      body: `Bagianmu untuk "${title}" belum dibayar.`,
      data: { obligationId: ob.id, billId: ob.billId, route: `/settle/${ob.id}` },
    });
    invalidate({ userIds: [ob.creditorUserId] }, [['obligations', ob.id]]);
    sent += 1;
  }
  return { sent };
}
