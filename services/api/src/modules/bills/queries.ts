// Read-side queries: my bills list, the Piutang/Utang summary, the editor's
// people and accounts, and duplicate warnings.
import {
  billParticipants,
  billPayers,
  bills,
  billShares,
  circleMembers,
  circles,
  files,
  friendships,
  ledgerAccounts,
  obligations,
} from '@finly/db';
import {
  CircleSettings,
  type BillContext,
  type BillListQuery,
  type BillSummary,
  type DebtSummary,
  type DuplicateWarning,
  type ObligationStatus,
} from '@finly/validation';
import { and, desc, eq, gte, inArray, isNotNull, isNull, lt, lte, ne, notInArray, or, sql, type SQL } from 'drizzle-orm';
import { assertCircleMember, isBlockedEitherWay } from '../../core/access.ts';
import { db, type DbOrTx } from '../../core/db.ts';
import { decodeCursor, encodeCursor } from '../../core/pagination.ts';
import { publicProfiles } from '../../core/users.ts';
import type { BillRow } from './graph.ts';

/** Obligation statuses that still count as money owed to the creditor (F4: waiting confirmation counts until received). */
export const CREDITOR_OUTSTANDING: ObligationStatus[] = ['open', 'marked_paid', 'disputed'];
/** Statuses the debtor still owes (after marking paid the debtor has paid). */
export const DEBTOR_OUTSTANDING: ObligationStatus[] = ['open', 'disputed'];
const SETTLED: ObligationStatus[] = ['confirmed', 'forgiven'];

/** Accounts a payer can pay from (user-facing subtypes). */
export const PAYING_SUBTYPES = ['bank', 'ewallet', 'cash', 'credit_card', 'paylater', 'emoney_card'] as const;

const DUPLICATE_WINDOW_MS = 3 * 60 * 60 * 1000;

/** Same receipt image (sha256), or the same merchant and total within a few hours, among bills the creator can see. */
export async function findDuplicates(executor: DbOrTx, bill: BillRow): Promise<DuplicateWarning[]> {
  const scope = bill.circleId ? or(eq(bills.creatorId, bill.creatorId), eq(bills.circleId, bill.circleId)) : eq(bills.creatorId, bill.creatorId);
  const base = and(ne(bills.id, bill.id), ne(bills.status, 'void'), scope);
  const out = new Map<string, DuplicateWarning>();
  if (bill.receiptFileId) {
    const [file] = await executor.select({ sha256: files.sha256 }).from(files).where(eq(files.id, bill.receiptFileId)).limit(1);
    if (file) {
      const rows = await executor
        .select({ id: bills.id, title: bills.title, occurredAt: bills.occurredAt })
        .from(bills)
        .innerJoin(files, eq(files.id, bills.receiptFileId))
        .where(and(base, eq(files.sha256, file.sha256)))
        .limit(5);
      for (const r of rows) out.set(r.id, { billId: r.id, title: r.title, occurredAt: r.occurredAt.toISOString(), reason: 'same_receipt' });
    }
  }
  if (bill.merchant && bill.totalMinor > 0) {
    const t = bill.occurredAt.getTime();
    const rows = await executor
      .select({ id: bills.id, title: bills.title, occurredAt: bills.occurredAt })
      .from(bills)
      .where(
        and(
          base,
          sql`lower(${bills.merchant}) = lower(${bill.merchant})`,
          eq(bills.totalMinor, bill.totalMinor),
          gte(bills.occurredAt, new Date(t - DUPLICATE_WINDOW_MS)),
          lte(bills.occurredAt, new Date(t + DUPLICATE_WINDOW_MS)),
        ),
      )
      .limit(5);
    for (const r of rows) {
      if (!out.has(r.id)) out.set(r.id, { billId: r.id, title: r.title, occurredAt: r.occurredAt.toISOString(), reason: 'same_merchant_total_time' });
    }
  }
  return [...out.values()];
}

export async function listBills(userId: string, query: BillListQuery): Promise<{ items: BillSummary[]; nextCursor: string | null }> {
  const mine = db.select({ id: billParticipants.billId }).from(billParticipants).where(eq(billParticipants.userId, userId));
  const relevant = or(eq(bills.creatorId, userId), inArray(bills.id, mine));
  const conditions: (SQL | undefined)[] = [];

  if (query.circleId) {
    await assertCircleMember(userId, query.circleId);
    // Circle members see every published bill of the circle, and drafts they created or can claim on.
    conditions.push(
      eq(bills.circleId, query.circleId),
      or(ne(bills.status, 'draft'), eq(bills.creatorId, userId), and(eq(bills.selfClaim, true), inArray(bills.id, mine))),
    );
  } else {
    conditions.push(relevant);
  }

  const owedToMe = db
    .select({ id: obligations.billId })
    .from(obligations)
    .where(and(eq(obligations.creditorUserId, userId), inArray(obligations.status, CREDITOR_OUTSTANDING)));
  const iOwe = db
    .select({ id: obligations.billId })
    .from(obligations)
    .where(and(eq(obligations.debtorUserId, userId), inArray(obligations.status, DEBTOR_OUTSTANDING)));
  const outstandingBills = db
    .select({ id: obligations.billId })
    .from(obligations)
    .where(and(isNotNull(obligations.billId), inArray(obligations.status, CREDITOR_OUTSTANDING)));

  switch (query.view) {
    case 'draft':
      conditions.push(eq(bills.status, 'draft'), or(eq(bills.creatorId, userId), eq(bills.selfClaim, true)));
      break;
    // "Berjalan" while any obligation is still outstanding; "Selesai" once all are settled
    // (or the bill is settled or void), whether or not the status column was updated yet.
    case 'active':
      conditions.push(eq(bills.status, 'published'), inArray(bills.id, outstandingBills));
      break;
    case 'done':
      conditions.push(or(inArray(bills.status, ['settled', 'void']), and(eq(bills.status, 'published'), notInArray(bills.id, outstandingBills))));
      break;
    case 'owed_to_me':
      conditions.push(ne(bills.status, 'draft'), inArray(bills.id, owedToMe));
      break;
    case 'i_owe':
      conditions.push(ne(bills.status, 'draft'), inArray(bills.id, iOwe));
      break;
    case 'all':
      conditions.push(or(ne(bills.status, 'draft'), eq(bills.creatorId, userId), eq(bills.selfClaim, true)));
      break;
  }

  const c = decodeCursor(query.cursor);
  if (c) conditions.push(or(lt(bills.occurredAt, new Date(c.t)), and(eq(bills.occurredAt, new Date(c.t)), lt(bills.id, c.id))));

  const rows = await db
    .select()
    .from(bills)
    .where(and(...conditions))
    .orderBy(desc(bills.occurredAt), desc(bills.id))
    .limit(query.limit + 1);
  const page = rows.slice(0, query.limit);
  const last = rows.length > query.limit ? page[page.length - 1] : undefined;
  return { items: await summarize(userId, page), nextCursor: last ? encodeCursor(last.occurredAt, last.id) : null };
}

async function summarize(userId: string, rows: BillRow[]): Promise<BillSummary[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const participants = await db.select().from(billParticipants).where(inArray(billParticipants.billId, ids));
  const payers = await db.select().from(billPayers).where(inArray(billPayers.billId, ids));
  const obligationRows = await db
    .select()
    .from(obligations)
    .where(and(inArray(obligations.billId, ids), ne(obligations.status, 'cancelled')));
  const shareRows = await db.select().from(billShares).where(inArray(billShares.billId, ids));
  const circleIds = [...new Set(rows.map((r) => r.circleId).filter((id): id is string => Boolean(id)))];
  const circleRows = circleIds.length ? await db.select({ id: circles.id, name: circles.name }).from(circles).where(inArray(circles.id, circleIds)) : [];
  const circleNames = new Map(circleRows.map((c) => [c.id, c.name]));
  const profiles = await publicProfiles(rows.map((r) => r.creatorId));

  return rows.map((bill) => {
    const ps = participants.filter((p) => p.billId === bill.id);
    const me = ps.find((p) => p.userId === userId);
    const isPayer = Boolean(me && payers.some((p) => p.billId === bill.id && p.participantId === me.id));
    const obs = obligationRows.filter((o) => o.billId === bill.id);
    const myShare = me ? shareRows.find((s) => s.billId === bill.id && s.participantId === me.id && s.version === bill.publishedVersion) : undefined;
    const creator = profiles.get(bill.creatorId) ?? { id: bill.creatorId, displayName: 'Pengguna Finly', username: null, avatarUrl: null };
    return {
      id: bill.id,
      title: bill.title,
      merchant: bill.merchant,
      occurredAt: bill.occurredAt.toISOString(),
      status: bill.status,
      selfClaim: bill.selfClaim,
      totalMinor: bill.totalMinor,
      currency: bill.currency,
      circleId: bill.circleId,
      circleName: bill.circleId ? (circleNames.get(bill.circleId) ?? null) : null,
      creator,
      participantCount: ps.filter((p) => p.status === 'active').length,
      myRole: isPayer ? 'payer' : me ? 'participant' : bill.creatorId === userId ? 'creator' : 'viewer',
      myShareMinor: myShare?.totalMinor ?? null,
      owedToMeMinor: obs.filter((o) => o.creditorUserId === userId && CREDITOR_OUTSTANDING.includes(o.status)).reduce((a, o) => a + o.amountMinor, 0),
      iOweMinor: obs.filter((o) => o.debtorUserId === userId && DEBTOR_OUTSTANDING.includes(o.status)).reduce((a, o) => a + o.amountMinor, 0),
      settledCount: obs.filter((o) => SETTLED.includes(o.status)).length,
      obligationCount: obs.length,
      updatedAt: bill.updatedAt.toISOString(),
    };
  });
}

export async function debtSummary(userId: string): Promise<DebtSummary> {
  const [receivable] = await db
    .select({ total: sql<string>`coalesce(sum(${obligations.amountMinor}), 0)`, count: sql<number>`count(*)::int` })
    .from(obligations)
    .where(and(eq(obligations.creditorUserId, userId), inArray(obligations.status, CREDITOR_OUTSTANDING)));
  const [payable] = await db
    .select({ total: sql<string>`coalesce(sum(${obligations.amountMinor}), 0)`, count: sql<number>`count(*)::int` })
    .from(obligations)
    .where(and(eq(obligations.debtorUserId, userId), inArray(obligations.status, DEBTOR_OUTSTANDING)));
  return {
    receivable: { totalMinor: Number(receivable?.total ?? 0), count: Number(receivable?.count ?? 0) },
    payable: { totalMinor: Number(payable?.total ?? 0), count: Number(payable?.count ?? 0) },
  };
}

export async function billContext(userId: string): Promise<BillContext> {
  const memberships = await db
    .select({ circle: circles, role: circleMembers.role })
    .from(circleMembers)
    .innerJoin(circles, eq(circles.id, circleMembers.circleId))
    .where(and(eq(circleMembers.userId, userId), eq(circleMembers.status, 'active'), isNull(circles.archivedAt)))
    .orderBy(circles.name);
  const circleIds = memberships.map((m) => m.circle.id);
  const members = circleIds.length
    ? await db
        .select({ circleId: circleMembers.circleId, userId: circleMembers.userId })
        .from(circleMembers)
        .where(and(inArray(circleMembers.circleId, circleIds), eq(circleMembers.status, 'active')))
    : [];

  const friendRows = await db
    .select({ requesterId: friendships.requesterId, addresseeId: friendships.addresseeId })
    .from(friendships)
    .where(and(eq(friendships.status, 'accepted'), or(eq(friendships.requesterId, userId), eq(friendships.addresseeId, userId))));
  const friendIds: string[] = [];
  for (const f of friendRows) {
    const other = f.requesterId === userId ? f.addresseeId : f.requesterId;
    if (!(await isBlockedEitherWay(userId, other))) friendIds.push(other);
  }

  const profiles = await publicProfiles([userId, ...friendIds, ...members.map((m) => m.userId)]);
  const profile = (id: string) => profiles.get(id) ?? { id, displayName: 'Pengguna Finly', username: null, avatarUrl: null };

  const accounts = await db
    .select({ id: ledgerAccounts.id, name: ledgerAccounts.name, subtype: ledgerAccounts.subtype })
    .from(ledgerAccounts)
    .where(
      and(
        eq(ledgerAccounts.ownerUserId, userId),
        eq(ledgerAccounts.isSystem, false),
        isNull(ledgerAccounts.archivedAt),
        inArray(ledgerAccounts.subtype, [...PAYING_SUBTYPES]),
      ),
    )
    .orderBy(ledgerAccounts.sortOrder, ledgerAccounts.createdAt);

  return {
    me: profile(userId),
    circles: memberships.map(({ circle, role }) => {
      const settings = CircleSettings.safeParse(circle.settings ?? {});
      const s = settings.success ? settings.data : CircleSettings.parse({});
      return {
        id: circle.id,
        name: circle.name,
        emoji: circle.emoji,
        role,
        canCreateBills: s.whoCanCreateBills === 'all_members' || role !== 'member',
        settings: { defaultSplitMode: s.defaultSplitMode, roundingUnit: s.roundingUnit, selfClaimDefault: s.selfClaimDefault },
        members: members.filter((m) => m.circleId === circle.id).map((m) => profile(m.userId)),
      };
    }),
    friends: friendIds.map(profile).sort((a, b) => a.displayName.localeCompare(b.displayName)),
    accounts: accounts.map((a) => ({ id: a.id, name: a.name ?? a.subtype, subtype: a.subtype })),
  };
}

/** Bill ids that reference a journal entry as their source (not void). */
export async function billsFromEntry(executor: DbOrTx, entryId: string): Promise<BillRow[]> {
  return executor
    .select()
    .from(bills)
    .where(and(eq(bills.sourceEntryId, entryId), notInArray(bills.status, ['void'])));
}
