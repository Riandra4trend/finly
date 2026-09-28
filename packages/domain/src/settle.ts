// Settlement plans and debt simplification (ADR-034 provisional, ADR-035).
//
// A net position is what a member is owed (positive) or owes (negative). The
// plan repeatedly matches the largest debtor with the largest creditor, ties
// broken by id, for min(|debt|, credit). It never changes anyone's net and
// produces at most n - 1 transfers.

import { allocateLargestRemainder } from './allocate.ts';
import { MoneyError, SEN_PER_RUPIAH } from './money.ts';

export interface Transfer {
  fromId: string;
  toId: string;
  amountMinor: number;
}

export type Nets = Map<string, number>;

function byAmountThenId(a: [string, number], b: [string, number]): number {
  if (a[1] !== b[1]) return b[1] - a[1];
  return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0;
}

/** Greedy plan from net positions; nets must sum to zero. */
export function planTransfers(nets: ReadonlyMap<string, number>): Transfer[] {
  let sum = 0;
  for (const v of nets.values()) sum += v;
  if (sum !== 0) throw new MoneyError('net positions must sum to zero');
  const creditors: [string, number][] = [];
  const debtors: [string, number][] = [];
  for (const [id, v] of nets) {
    if (v > 0) creditors.push([id, v]);
    else if (v < 0) debtors.push([id, -v]);
  }
  const transfers: Transfer[] = [];
  while (creditors.length > 0 && debtors.length > 0) {
    creditors.sort(byAmountThenId);
    debtors.sort(byAmountThenId);
    const c = creditors[0];
    const d = debtors[0];
    if (!c || !d) break;
    const amount = Math.min(c[1], d[1]);
    transfers.push({ fromId: d[0], toId: c[0], amountMinor: amount });
    c[1] -= amount;
    d[1] -= amount;
    if (c[1] === 0) creditors.shift();
    if (d[1] === 0) debtors.shift();
  }
  return transfers;
}

/** Net position per member from transfers/obligations (creditor +, debtor -). */
export function netsFromTransfers(transfers: readonly Transfer[]): Nets {
  const nets: Nets = new Map();
  for (const t of transfers) {
    if (t.fromId === t.toId) continue;
    nets.set(t.toId, (nets.get(t.toId) ?? 0) + t.amountMinor);
    nets.set(t.fromId, (nets.get(t.fromId) ?? 0) - t.amountMinor);
  }
  for (const [k, v] of nets) if (v === 0) nets.delete(k);
  return nets;
}

export interface Simplification {
  before: Transfer[];
  after: Transfer[];
  nets: Nets;
  /** True when the plan reduces the number of transfers. */
  improves: boolean;
}

/** "Simplify debts" preview for one circle and currency (F7). */
export function simplifyDebts(obligations: readonly Transfer[]): Simplification {
  const before = obligations.filter((o) => o.amountMinor !== 0 && o.fromId !== o.toId);
  const nets = netsFromTransfers(before);
  const after = planTransfers(nets);
  return { before: [...before], after, nets, improves: after.length < before.length };
}

/** "Lunasi semua": one transfer per pair after netting each pair's obligations. */
export function pairwiseNet(obligations: readonly Transfer[]): Transfer[] {
  const pair = new Map<string, number>();
  for (const o of obligations) {
    const [a, b] = o.fromId < o.toId ? [o.fromId, o.toId] : [o.toId, o.fromId];
    const key = `${a}\u0000${b}`;
    pair.set(key, (pair.get(key) ?? 0) + (o.fromId === a ? o.amountMinor : -o.amountMinor));
  }
  const result: Transfer[] = [];
  for (const [key, v] of [...pair.entries()].sort()) {
    const [a, b] = key.split('\u0000') as [string, string];
    if (v > 0) result.push({ fromId: a, toId: b, amountMinor: v });
    else if (v < 0) result.push({ fromId: b, toId: a, amountMinor: -v });
  }
  return result;
}

export interface BillShareInput {
  participantId: string;
  totalMinor: number;
}

export interface BillPayerInput {
  participantId: string;
  amountPaidMinor: number;
}

export interface BillSettlementPlan {
  /** Difference D = sum(paid) - sum(shares), carried by the payers (DATA_MODEL 5.1). */
  differenceMinor: number;
  /** D_u per payer, allocated in whole rupiah in proportion to what each paid. */
  payerDifference: Map<string, number>;
  /** Net N_u = A_u - S_u - D_u per participant (sums to zero). */
  nets: Nets;
  /** Obligations: fromId (debtor) owes toId (creditor). */
  obligations: Transfer[];
}

/**
 * Obligations for one bill (ADR-034): with one payer, every other participant
 * owes the payer their share; with several payers, the greedy plan over nets.
 * `wholeUnitMinor` is the currency's major unit (IDR 100) used to split D.
 */
export function billSettlementPlan(
  shares: readonly BillShareInput[],
  payers: readonly BillPayerInput[],
  wholeUnitMinor = SEN_PER_RUPIAH,
): BillSettlementPlan {
  const shareSum = shares.reduce((a, s) => a + s.totalMinor, 0);
  const paidSum = payers.reduce((a, p) => a + p.amountPaidMinor, 0);
  const differenceMinor = paidSum - shareSum;
  const payerDifference = new Map<string, number>();
  const activePayers = payers.filter((p) => p.amountPaidMinor > 0);
  if (differenceMinor !== 0) {
    if (activePayers.length === 0) throw new MoneyError('a bill needs a payer');
    const parts = allocateLargestRemainder(
      differenceMinor,
      activePayers.map((p) => p.amountPaidMinor),
      wholeUnitMinor,
    );
    activePayers.forEach((p, i) => payerDifference.set(p.participantId, parts[i] ?? 0));
  }
  const nets: Nets = new Map();
  for (const s of shares) nets.set(s.participantId, (nets.get(s.participantId) ?? 0) - s.totalMinor);
  for (const p of payers) {
    nets.set(p.participantId, (nets.get(p.participantId) ?? 0) + p.amountPaidMinor - (payerDifference.get(p.participantId) ?? 0));
  }
  for (const [k, v] of nets) if (v === 0) nets.delete(k);
  return { differenceMinor, payerDifference, nets, obligations: planTransfers(nets) };
}
