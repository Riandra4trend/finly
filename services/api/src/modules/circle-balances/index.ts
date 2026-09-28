// Circle balances (F7): net per party and who owes whom (sums of outstanding
// obligations, never stored numbers), "Sederhanakan utang" with a
// before-and-after preview in which every member's net stays the same,
// "Lunasi semua" (one transfer per pair, consolidated into one obligation so
// the settlement pay sheet can open it), members who left shown as "Sudah
// keluar", and simple stats (spent together this month, favourite places).
import { billParticipants, billPayers, bills, circleMembers, circles, debtSimplifications, obligations } from '@finly/db';
import { localDay, reclassificationEntry } from '@finly/domain';
import {
  CircleBalances,
  CircleSettings,
  CircleStats,
  CircleStatsQuery,
  IdParams,
  SettleAll,
  SettleAllPrepared,
  SettleAllPrepareInput,
  SimplifyApplyInput,
  SimplifyPreview,
  SimplifyResult,
  type BalanceParty,
  type BalancePartyKind,
} from '@finly/validation';
import { and, desc, eq, gte, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import { assertCircleMember } from '../../core/access.ts';
import { activity } from '../../core/activity.ts';
import { authOf, requireAuth } from '../../core/auth.ts';
import { db, type DbOrTx, type Tx } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { postEntry } from '../../core/ledger.ts';
import { defineModule } from '../../core/module.ts';
import { notify } from '../../core/notify.ts';
import { invalidate } from '../../core/realtime.ts';
import { publicProfiles } from '../../core/users.ts';
import { circleBalanceKeys } from '../bill-changes/shared.ts';
import {
  isOutstanding,
  netsOf,
  pairDebts,
  partyKey,
  replacementLines,
  simplificationPlan,
  stateHash,
  userIdOfKey,
  userKey,
  type BalanceObligation,
} from './logic.ts';

type ObligationRow = typeof obligations.$inferSelect;

const CURRENCY = 'IDR';

/** Outstanding and marked obligations of a circle: tagged with it, or of its bills. */
async function circleObligations(executor: DbOrTx, circleId: string): Promise<ObligationRow[]> {
  const circleBills = executor.select({ id: bills.id }).from(bills).where(eq(bills.circleId, circleId));
  return executor
    .select()
    .from(obligations)
    .where(
      and(
        inArray(obligations.status, ['open', 'disputed', 'marked_paid']),
        eq(obligations.currency, CURRENCY),
        or(eq(obligations.circleId, circleId), inArray(obligations.billId, circleBills)),
      ),
    );
}

function toBalance(o: ObligationRow): BalanceObligation {
  return {
    id: o.id,
    debtorKey: partyKey(o.debtorUserId, o.debtorParticipantId),
    creditorKey: userKey(o.creditorUserId),
    amountMinor: o.amountMinor,
    status: o.status,
    version: o.version,
  };
}

interface CircleContext {
  settings: CircleSettings;
  memberStatus: Map<string, string>;
  activeMembers: Set<string>;
  rows: ObligationRow[];
  /** Bills whose payer entry still waits for a paying account: their obligations are not moved. */
  waitingBills: Set<string>;
}

async function loadContext(executor: DbOrTx, circleId: string): Promise<CircleContext> {
  const [circle] = await executor.select({ settings: circles.settings }).from(circles).where(eq(circles.id, circleId)).limit(1);
  const parsed = CircleSettings.safeParse(circle?.settings ?? {});
  const members = await executor.select({ userId: circleMembers.userId, status: circleMembers.status }).from(circleMembers).where(eq(circleMembers.circleId, circleId));
  const rows = await circleObligations(executor, circleId);
  const billIds = [...new Set(rows.flatMap((o) => (o.billId ? [o.billId] : [])))];
  const waiting = billIds.length
    ? await executor
        .select({ billId: billPayers.billId })
        .from(billPayers)
        .where(and(inArray(billPayers.billId, billIds), isNull(billPayers.ledgerAccountId)))
    : [];
  return {
    settings: parsed.success ? parsed.data : CircleSettings.parse({}),
    memberStatus: new Map(members.map((m) => [m.userId, m.status])),
    activeMembers: new Set(members.filter((m) => m.status === 'active').map((m) => m.userId)),
    rows,
    waitingBills: new Set(waiting.map((w) => w.billId)),
  };
}

/** Open obligations between two users, not on a bill whose payer entry still waits. */
function movable(ctx: CircleContext, o: ObligationRow): o is ObligationRow & { debtorUserId: string } {
  return o.status === 'open' && Boolean(o.debtorUserId) && !(o.billId && ctx.waitingBills.has(o.billId));
}

/** Simplification works on open obligations between active members only (guests and leavers are left alone). */
function eligibleForSimplification(ctx: CircleContext): (ObligationRow & { debtorUserId: string })[] {
  return ctx.rows.filter((o): o is ObligationRow & { debtorUserId: string } => movable(ctx, o) && ctx.activeMembers.has(o.debtorUserId as string) && ctx.activeMembers.has(o.creditorUserId));
}

async function partiesOf(executor: DbOrTx, viewerId: string, ctx: CircleContext, keys: Iterable<string>, nets: Map<string, number>): Promise<BalanceParty[]> {
  const all = new Set<string>([...keys, ...[...ctx.activeMembers].map(userKey)]);
  const userIds = [...all].flatMap((k) => {
    const id = userIdOfKey(k);
    return id ? [id] : [];
  });
  const guestIds = [...all].filter((k) => k.startsWith('guest:')).map((k) => k.slice(6));
  const profiles = await publicProfiles(userIds, executor);
  const guests = guestIds.length
    ? await executor.select({ id: billParticipants.id, name: billParticipants.guestName }).from(billParticipants).where(inArray(billParticipants.id, guestIds))
    : [];
  const guestName = new Map(guests.map((g) => [g.id, g.name ?? 'Tamu']));
  const parties = [...all].map((key): BalanceParty => {
    const userId = userIdOfKey(key);
    if (userId) {
      const status = ctx.memberStatus.get(userId);
      const kind: BalancePartyKind = status === 'active' ? 'member' : status === 'left' || status === 'removed' ? 'left' : 'outsider';
      const profile = profiles.get(userId);
      return {
        key,
        userId,
        participantId: null,
        displayName: profile?.displayName ?? 'Pengguna Finly',
        avatarUrl: profile?.avatarUrl ?? null,
        kind,
        netMinor: nets.get(key) ?? 0,
        isMe: userId === viewerId,
      };
    }
    const participantId = key.slice(6);
    return { key, userId: null, participantId, displayName: guestName.get(participantId) ?? 'Tamu', avatarUrl: null, kind: 'guest', netMinor: nets.get(key) ?? 0, isMe: false };
  });
  // Me first, then who is owed most, then who owes most.
  return parties.sort((a, b) => Number(b.isMe) - Number(a.isMe) || b.netMinor - a.netMinor || a.displayName.localeCompare(b.displayName));
}

async function balances(viewerId: string, circleId: string): Promise<CircleBalances> {
  await assertCircleMember(viewerId, circleId);
  const ctx = await loadContext(db, circleId);
  const all = ctx.rows.map(toBalance);
  const outstanding = all.filter(isOutstanding);
  const nets = netsOf(all);
  const debts = pairDebts(all);
  const plan = simplificationPlan(eligibleForSimplification(ctx).map(toBalance));
  const parties = await partiesOf(db, viewerId, ctx, outstanding.flatMap((o) => [o.debtorKey, o.creditorKey]), nets);
  return {
    circleId,
    currency: CURRENCY,
    parties,
    debts,
    myNetMinor: nets.get(userKey(viewerId)) ?? 0,
    openObligationCount: outstanding.length,
    openTotalMinor: outstanding.reduce((acc, o) => acc + o.amountMinor, 0),
    pendingConfirmationCount: all.filter((o) => o.status === 'marked_paid').length,
    simplify: {
      enabled: ctx.settings.simplifyDebts,
      canApply: ctx.settings.simplifyDebts && plan.improves,
      improves: plan.improves,
      beforeCount: plan.before.length,
      afterCount: plan.after.length,
    },
  };
}

async function simplifyPreview(viewerId: string, circleId: string): Promise<SimplifyPreview> {
  await assertCircleMember(viewerId, circleId);
  const ctx = await loadContext(db, circleId);
  const eligible = eligibleForSimplification(ctx).map(toBalance);
  const plan = simplificationPlan(eligible);
  const beforeNets = netsOf(eligible);
  const afterNets = netsOf(plan.after.map((t, i) => ({ id: String(i), debtorKey: t.fromId, creditorKey: t.toId, amountMinor: t.amountMinor, status: 'open', version: 1 })));
  const keys = new Set([...beforeNets.keys(), ...afterNets.keys()]);
  const parties = await partiesOf(db, viewerId, ctx, keys, beforeNets);
  return {
    circleId,
    enabled: ctx.settings.simplifyDebts,
    canApply: ctx.settings.simplifyDebts && plan.improves,
    improves: plan.improves,
    stateHash: stateHash(eligible),
    parties,
    before: plan.before.map((t) => ({ fromKey: t.fromId, toKey: t.toId, amountMinor: t.amountMinor })),
    after: plan.after.map((t) => ({ fromKey: t.fromId, toKey: t.toId, amountMinor: t.amountMinor })),
    nets: [...keys].sort().map((key) => ({ key, beforeMinor: beforeNets.get(key) ?? 0, afterMinor: afterNets.get(key) ?? 0 })),
  };
}

async function namesMap(executor: DbOrTx, userIds: Iterable<string>): Promise<Map<string, string>> {
  const profiles = await publicProfiles([...new Set(userIds)], executor);
  return new Map([...profiles.values()].map((p) => [p.id, p.displayName]));
}

/**
 * Replaces `replaced` obligations with `created` transfers (between users) as
 * one debt simplification: cancelled (simplified) rows, new `simplified`
 * obligations, and one reclassification entry per member whose books change.
 */
async function replaceObligations(
  tx: Tx,
  actorId: string,
  circleId: string,
  replaced: readonly (ObligationRow & { debtorUserId: string })[],
  created: readonly { debtorUserId: string; creditorUserId: string; amountMinor: number }[],
  description: string,
): Promise<{ simplificationId: string; createdIds: string[]; userIds: string[] }> {
  const now = new Date();
  const [simplification] = await tx
    .insert(debtSimplifications)
    .values({
      circleId,
      currency: CURRENCY,
      createdBy: actorId,
      before: replaced.map((o) => ({ fromUserId: o.debtorUserId, toUserId: o.creditorUserId, amountMinor: o.amountMinor })),
      after: created.map((o) => ({ fromUserId: o.debtorUserId, toUserId: o.creditorUserId, amountMinor: o.amountMinor })),
      appliedAt: now,
    })
    .returning({ id: debtSimplifications.id });
  if (!simplification) throw new Error('simplification insert failed');
  for (const o of replaced) {
    await tx
      .update(obligations)
      .set({ status: 'cancelled', cancelReason: 'simplified', simplificationId: simplification.id, version: o.version + 1 })
      .where(eq(obligations.id, o.id));
  }
  const createdIds: string[] = [];
  for (const o of created) {
    const [row] = await tx
      .insert(obligations)
      .values({
        billId: null,
        circleId,
        kind: 'simplified',
        debtorUserId: o.debtorUserId,
        creditorUserId: o.creditorUserId,
        amountMinor: o.amountMinor,
        currency: CURRENCY,
        status: 'open',
        simplificationId: simplification.id,
      })
      .returning({ id: obligations.id });
    if (row) createdIds.push(row.id);
  }
  const userIds = new Set<string>();
  for (const o of [...replaced, ...created]) {
    userIds.add(o.debtorUserId);
    userIds.add(o.creditorUserId);
  }
  const names = await namesMap(tx, userIds);
  const lines = replacementLines(replaced, created, CURRENCY, names);
  for (const [userId, userLines] of lines) {
    if (userLines.length < 2) continue;
    await postEntry(
      tx,
      reclassificationEntry({
        userId,
        lines: userLines,
        occurredAt: now.toISOString(),
        description,
        idempotencyKey: `circle.simplified:${simplification.id}:1:${userId}`,
        source: 'system',
        links: { debtSimplificationId: simplification.id },
      }),
    );
  }
  return { simplificationId: simplification.id, createdIds, userIds: [...userIds] };
}

function announceBalances(circleId: string, userIds: readonly string[]): void {
  invalidate({ circleId }, circleBalanceKeys(circleId));
  invalidate({ userIds }, [['bills'], ['bills-summary']]);
}

async function applySimplification(viewerId: string, circleId: string, input: SimplifyApplyInput): Promise<SimplifyResult> {
  const result = await db.transaction(async (tx) => {
    await assertCircleMember(viewerId, circleId, tx);
    const ctx = await loadContext(tx, circleId);
    if (!ctx.settings.simplifyDebts) throw errors.conflict('simplify_disabled');
    const eligible = eligibleForSimplification(ctx);
    if (stateHash(eligible.map(toBalance)) !== input.stateHash) throw errors.conflict('balances_changed');
    const plan = simplificationPlan(eligible.map(toBalance));
    if (!plan.improves) throw errors.unprocessable('nothing_to_simplify');
    const created = plan.after.map((t) => ({ debtorUserId: userIdOfKey(t.fromId) as string, creditorUserId: userIdOfKey(t.toId) as string, amountMinor: t.amountMinor }));
    const done = await replaceObligations(tx, viewerId, circleId, eligible, created, 'Penyederhanaan utang circle');
    const others = done.userIds.filter((id) => id !== viewerId);
    if (others.length > 0) {
      await notify(
        others,
        {
          type: 'circle.simplified',
          title: 'Utang circle disederhanakan',
          body: `Transfer di circle dikurangi dari ${plan.before.length} jadi ${plan.after.length}. Saldo bersihmu tetap sama.`,
          data: { circleId, route: `/circles/${circleId}?tab=lifecycle.balances` },
        },
        { tx },
      );
    }
    await activity(circleId, { type: 'circle.simplified', actorId: viewerId, data: { beforeCount: plan.before.length, afterCount: plan.after.length } }, { tx });
    return { simplificationId: done.simplificationId, cancelledCount: eligible.length, createdCount: done.createdIds.length, userIds: done.userIds };
  });
  announceBalances(circleId, result.userIds);
  return { simplificationId: result.simplificationId, cancelledCount: result.cancelledCount, createdCount: result.createdCount };
}

/** The viewer's pairs: open obligations between users where the viewer is one side. */
function myPairs(ctx: CircleContext, viewerId: string): Map<string, (ObligationRow & { debtorUserId: string })[]> {
  const pairs = new Map<string, (ObligationRow & { debtorUserId: string })[]>();
  for (const o of ctx.rows) {
    if (!movable(ctx, o)) continue;
    const other = o.debtorUserId === viewerId ? o.creditorUserId : o.creditorUserId === viewerId ? o.debtorUserId : null;
    if (!other || other === viewerId) continue;
    pairs.set(other, [...(pairs.get(other) ?? []), o]);
  }
  return pairs;
}

async function settleAll(viewerId: string, circleId: string): Promise<SettleAll> {
  await assertCircleMember(viewerId, circleId);
  const ctx = await loadContext(db, circleId);
  const pairs = myPairs(ctx, viewerId);
  const profiles = await publicProfiles([...pairs.keys()]);
  const items: SettleAll['items'] = [];
  for (const [other, list] of pairs) {
    const net = list.reduce((acc, o) => acc + (o.debtorUserId === viewerId ? o.amountMinor : -o.amountMinor), 0);
    if (net === 0) continue;
    const direction = net > 0 ? ('pay' as const) : ('receive' as const);
    const single = list.length === 1 ? list[0] : undefined;
    const status = ctx.memberStatus.get(other);
    items.push({
      counterparty: {
        userId: other,
        displayName: profiles.get(other)?.displayName ?? 'Pengguna Finly',
        avatarUrl: profiles.get(other)?.avatarUrl ?? null,
        kind: status === 'active' ? 'member' : status === 'left' || status === 'removed' ? 'left' : 'outsider',
      },
      direction,
      amountMinor: Math.abs(net),
      obligationIds: list.map((o) => o.id),
      obligationId: single ? single.id : null,
    });
  }
  items.sort((a, b) => Number(a.direction === 'receive') - Number(b.direction === 'receive') || b.amountMinor - a.amountMinor);
  return { circleId, items };
}

/** "Lunasi semua" for one pair: the single obligation to pay, consolidating the pair's open obligations when there are several. */
async function prepareSettle(viewerId: string, circleId: string, input: SettleAllPrepareInput): Promise<SettleAllPrepared> {
  const result = await db.transaction(async (tx) => {
    await assertCircleMember(viewerId, circleId, tx);
    const ctx = await loadContext(tx, circleId);
    const list = myPairs(ctx, viewerId).get(input.counterpartyUserId) ?? [];
    if (list.length === 0) throw errors.notFound('nothing_to_settle');
    if (list.length === 1 && list[0]) return { obligationId: list[0].id, settled: false, userIds: [] as string[] };
    const net = list.reduce((acc, o) => acc + (o.debtorUserId === viewerId ? o.amountMinor : -o.amountMinor), 0);
    const created =
      net === 0
        ? []
        : [
            net > 0
              ? { debtorUserId: viewerId, creditorUserId: input.counterpartyUserId, amountMinor: net }
              : { debtorUserId: input.counterpartyUserId, creditorUserId: viewerId, amountMinor: -net },
          ];
    const done = await replaceObligations(tx, viewerId, circleId, list, created, 'Lunasi semua: utang digabung');
    await activity(circleId, { type: 'circle.pair_consolidated', actorId: viewerId, data: { count: list.length } }, { tx });
    return { obligationId: done.createdIds[0] ?? null, settled: net === 0, userIds: done.userIds };
  });
  if (result.userIds.length > 0) announceBalances(circleId, result.userIds);
  return { obligationId: result.obligationId, settled: result.settled };
}

function monthBounds(month: string): { start: Date; end: Date } {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  return { start: new Date(`${month}-01T00:00:00+07:00`), end: new Date(`${next}-01T00:00:00+07:00`) };
}

async function stats(viewerId: string, circleId: string, month: string | undefined): Promise<CircleStats> {
  await assertCircleMember(viewerId, circleId);
  const current = month ?? localDay(new Date(), 'Asia/Jakarta').slice(0, 7);
  const { start, end } = monthBounds(current);
  const counted = and(eq(bills.circleId, circleId), inArray(bills.status, ['published', 'settled']));
  const [spent] = await db
    .select({ total: sql<string>`coalesce(sum(${bills.totalMinor}), 0)`, count: sql<number>`count(*)::int` })
    .from(bills)
    .where(and(counted, gte(bills.occurredAt, start), lt(bills.occurredAt, end)));
  const place = sql<string>`coalesce(nullif(trim(${bills.merchant}), ''), ${bills.title})`;
  const places = await db
    .select({ name: place, visits: sql<number>`count(*)::int`, total: sql<string>`coalesce(sum(${bills.totalMinor}), 0)` })
    .from(bills)
    .where(counted)
    .groupBy(place)
    .orderBy(desc(sql`count(*)`), desc(sql`sum(${bills.totalMinor})`))
    .limit(5);
  return {
    circleId,
    month: current,
    spentTogetherMinor: Number(spent?.total ?? 0),
    billCount: Number(spent?.count ?? 0),
    topPlaces: places.map((p) => ({ name: p.name, visits: Number(p.visits), totalMinor: Number(p.total) })),
  };
}

export default defineModule({
  name: 'circle-balances',
  routes(app) {
    app.get('/v1/circles/:id/balances', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: CircleBalances } } }, async (request) =>
      balances(authOf(request).userId, request.params.id),
    );
    app.get('/v1/circles/:id/simplify', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: SimplifyPreview } } }, async (request) =>
      simplifyPreview(authOf(request).userId, request.params.id),
    );
    app.post('/v1/circles/:id/simplify', { preHandler: requireAuth, schema: { params: IdParams, body: SimplifyApplyInput, response: { 200: SimplifyResult } } }, async (request) =>
      applySimplification(authOf(request).userId, request.params.id, request.body),
    );
    app.get('/v1/circles/:id/settle-all', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: SettleAll } } }, async (request) =>
      settleAll(authOf(request).userId, request.params.id),
    );
    app.post(
      '/v1/circles/:id/settle-all/prepare',
      { preHandler: requireAuth, schema: { params: IdParams, body: SettleAllPrepareInput, response: { 200: SettleAllPrepared } } },
      async (request) => prepareSettle(authOf(request).userId, request.params.id, request.body),
    );
    app.get('/v1/circles/:id/stats', { preHandler: requireAuth, schema: { params: IdParams, querystring: CircleStatsQuery, response: { 200: CircleStats } } }, async (request) =>
      stats(authOf(request).userId, request.params.id, request.query.month),
    );
  },
});
