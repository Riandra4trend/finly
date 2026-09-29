// Shared authorization lookups used by routes, socket rooms and streams.
import { billParticipants, bills, blocks, circleMembers, friendships, friendshipPairKey } from '@finly/db';
import type { CircleRole } from '@finly/validation';
import { and, eq, or } from 'drizzle-orm';
import { db, type DbOrTx } from './db.ts';
import { errors } from './errors.ts';

/** The viewer's role in a circle, or null when not an active member. */
export async function circleRole(userId: string, circleId: string, executor: DbOrTx = db): Promise<CircleRole | null> {
  const [row] = await executor
    .select({ role: circleMembers.role })
    .from(circleMembers)
    .where(and(eq(circleMembers.circleId, circleId), eq(circleMembers.userId, userId), eq(circleMembers.status, 'active')))
    .limit(1);
  return row?.role ?? null;
}

export async function isActiveCircleMember(userId: string, circleId: string, executor: DbOrTx = db): Promise<boolean> {
  return (await circleRole(userId, circleId, executor)) !== null;
}

/** Throws 404 circle_not_found unless the user is an active member (never reveals existence). */
export async function assertCircleMember(userId: string, circleId: string, executor: DbOrTx = db): Promise<CircleRole> {
  const role = await circleRole(userId, circleId, executor);
  if (!role) throw errors.notFound('circle_not_found');
  return role;
}

/** Creator, participant, or active member of the bill's circle. */
export async function canAccessBill(userId: string, billId: string, executor: DbOrTx = db): Promise<boolean> {
  const [bill] = await executor.select({ creatorId: bills.creatorId, circleId: bills.circleId }).from(bills).where(eq(bills.id, billId)).limit(1);
  if (!bill) return false;
  if (bill.creatorId === userId) return true;
  const [participant] = await executor
    .select({ id: billParticipants.id })
    .from(billParticipants)
    .where(and(eq(billParticipants.billId, billId), eq(billParticipants.userId, userId)))
    .limit(1);
  if (participant) return true;
  return bill.circleId ? isActiveCircleMember(userId, bill.circleId, executor) : false;
}

export async function areFriends(a: string, b: string, executor: DbOrTx = db): Promise<boolean> {
  const [row] = await executor
    .select({ status: friendships.status })
    .from(friendships)
    .where(eq(friendships.pairKey, friendshipPairKey(a, b)))
    .limit(1);
  return row?.status === 'accepted';
}

/** True when either user blocked the other (F2: blocked users cannot interact). */
export async function isBlockedEitherWay(a: string, b: string, executor: DbOrTx = db): Promise<boolean> {
  const [row] = await executor
    .select({ id: blocks.id })
    .from(blocks)
    .where(or(and(eq(blocks.blockerId, a), eq(blocks.blockedId, b)), and(eq(blocks.blockerId, b), eq(blocks.blockedId, a))))
    .limit(1);
  return Boolean(row);
}
