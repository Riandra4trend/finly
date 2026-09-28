// Pure circle-balance math (F7). Balances are never stored: they are sums of
// outstanding obligations, so "circle balances always equal the sum of open
// obligations" holds by construction and is tested as a property here.
import { mergeLines, netsFromTransfers, pairwiseNet, simplifyDebts, type CounterpartyRef, type LineDraft, type Transfer } from '@finly/domain';
import { createHash } from 'node:crypto';

export interface BalanceObligation {
  id: string;
  /** "user:<id>" or "guest:<participantId>". */
  debtorKey: string;
  creditorKey: string;
  amountMinor: number;
  status: string;
  version: number;
}

export const userKey = (userId: string): string => `user:${userId}`;
export const guestKey = (participantId: string): string => `guest:${participantId}`;
export function partyKey(userId: string | null, participantId: string | null): string {
  if (userId) return userKey(userId);
  if (participantId) return guestKey(participantId);
  throw new Error('obligation party without user or participant');
}
export function userIdOfKey(key: string): string | null {
  return key.startsWith('user:') ? key.slice(5) : null;
}

/** Unpaid: counts in balances, "who owes whom" and "Lunasi semua". */
export const OUTSTANDING_STATUSES = ['open', 'disputed'] as const;

export function isOutstanding(o: Pick<BalanceObligation, 'status'>): boolean {
  return (OUTSTANDING_STATUSES as readonly string[]).includes(o.status);
}

function toTransfers(obligations: readonly BalanceObligation[]): Transfer[] {
  return obligations.map((o) => ({ fromId: o.debtorKey, toId: o.creditorKey, amountMinor: o.amountMinor }));
}

/** Net per party over outstanding obligations: owed to them positive, owed by them negative (zeros dropped). */
export function netsOf(obligations: readonly BalanceObligation[]): Map<string, number> {
  return netsFromTransfers(toTransfers(obligations.filter(isOutstanding)));
}

/** "Who owes whom": one netted transfer per pair, with how many obligations it covers. */
export function pairDebts(obligations: readonly BalanceObligation[]): { fromKey: string; toKey: string; amountMinor: number; obligationCount: number }[] {
  const outstanding = obligations.filter(isOutstanding);
  const counts = new Map<string, number>();
  for (const o of outstanding) {
    const k = [o.debtorKey, o.creditorKey].sort().join('|');
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return pairwiseNet(toTransfers(outstanding)).map((t) => ({
    fromKey: t.fromId,
    toKey: t.toId,
    amountMinor: t.amountMinor,
    obligationCount: counts.get([t.fromId, t.toId].sort().join('|')) ?? 0,
  }));
}

export interface SimplificationPlan {
  before: Transfer[];
  after: Transfer[];
  improves: boolean;
}

/**
 * Simplification of the eligible obligations (open, between members):
 * `before` is what members would pay today (one netted transfer per pair),
 * `after` the minimal plan with the same nets. It improves only when it needs
 * fewer transfers than netting each pair.
 */
export function simplificationPlan(eligible: readonly BalanceObligation[]): SimplificationPlan {
  const transfers = toTransfers(eligible);
  const before = pairwiseNet(transfers);
  const after = simplifyDebts(transfers).after;
  return { before, after, improves: after.length < before.length };
}

/** Identifies the exact set of obligations a preview was computed from. */
export function stateHash(obligations: readonly Pick<BalanceObligation, 'id' | 'version' | 'amountMinor'>[]): string {
  const canonical = [...obligations]
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((o) => `${o.id}:${o.version}:${o.amountMinor}`)
    .join(',');
  return createHash('sha256').update(canonical).digest('hex').slice(0, 32);
}

/**
 * Per member, the reclassification lines that move receivables and payables
 * from the replaced obligations to the new ones (DATA_MODEL 5.3 "Debt
 * simplification"). For an obligation X owes Y: Y holds Rcv[X], X holds Pay[Y].
 * Every member's lines balance because the replacement keeps their net.
 */
export function replacementLines(
  replaced: readonly { debtorUserId: string; creditorUserId: string; amountMinor: number }[],
  created: readonly { debtorUserId: string; creditorUserId: string; amountMinor: number }[],
  currency: string,
  names: ReadonlyMap<string, string>,
): Map<string, LineDraft[]> {
  const out = new Map<string, LineDraft[]>();
  const ref = (userId: string): CounterpartyRef => ({ userId, name: names.get(userId) ?? null });
  const add = (userId: string, line: LineDraft) => out.set(userId, [...(out.get(userId) ?? []), line]);
  for (const o of replaced) {
    add(o.creditorUserId, { account: { kind: 'receivable', counterparty: ref(o.debtorUserId) }, amountMinor: -o.amountMinor, currency });
    add(o.debtorUserId, { account: { kind: 'payable', counterparty: ref(o.creditorUserId) }, amountMinor: o.amountMinor, currency });
  }
  for (const o of created) {
    add(o.creditorUserId, { account: { kind: 'receivable', counterparty: ref(o.debtorUserId) }, amountMinor: o.amountMinor, currency });
    add(o.debtorUserId, { account: { kind: 'payable', counterparty: ref(o.creditorUserId) }, amountMinor: -o.amountMinor, currency });
  }
  for (const [userId, lines] of out) out.set(userId, mergeLines(lines));
  return out;
}
