// The bill editor's local draft: a BillDraftInput plus display names, pure
// operations on it (items, merge/split lines, assignments, participants,
// payers), the live split preview, and rebasing onto a newer server version.
import { computeSplit, SEN_PER_RUPIAH, type SplitResult } from '@finly/domain';
import { newIdempotencyKey } from '@finly/api-client';
import {
  BILL_LIMITS,
  billDraftToSplitInput,
  type BillChargeInput,
  type BillDetail,
  type BillDiscountInput,
  type BillDraftInput,
  type BillDraftInputRaw,
  type BillItemInput,
  type BillParticipantInput,
  type BillPayerInput,
} from '@finly/validation';

export interface DraftParticipant extends BillParticipantInput {
  displayName: string;
  avatarUrl: string | null;
}

export interface Draft extends Omit<BillDraftInput, 'participants' | 'expectedVersion'> {
  participants: DraftParticipant[];
  /** UI only: several payers with typed amounts (otherwise "Saya bayar semua" follows the total). */
  multiPayer: boolean;
}

export const newClientId = (): string => newIdempotencyKey();

export function fromDetail(bill: BillDetail): Draft {
  return {
    title: bill.title,
    merchant: bill.merchant,
    occurredAt: bill.occurredAt,
    currency: 'IDR',
    circleId: bill.circleId,
    categoryCode: bill.categoryCode,
    splitMode: bill.splitMode,
    roundingUnitMinor: bill.roundingUnitMinor,
    printedTotalMinor: bill.printedTotalMinor,
    acceptDifference: bill.acceptDifference,
    splitRemainderEqually: bill.splitRemainderEqually,
    selfClaim: bill.selfClaim,
    receiptFileId: bill.receiptFileId,
    fromTransactionId: bill.fromTransactionId,
    note: bill.note,
    items: bill.items.map((i) => ({ ...i, assignments: i.assignments.map((a) => ({ ...a })) })),
    charges: bill.charges.map((c) => ({ ...c })),
    discounts: bill.discounts.map((d) => ({ ...d })),
    participants: bill.participants
      .filter((p) => p.status === 'active')
      .map((p) => ({
        id: p.id,
        userId: p.userId,
        guestName: p.isGuest ? p.displayName : null,
        guestPhone: p.guestPhone,
        weight: p.weight,
        customAmountMinor: p.customAmountMinor,
        percentageBps: p.percentageBps,
        displayName: p.displayName,
        avatarUrl: p.avatarUrl,
      })),
    payers: bill.payers.map((p) => ({ participantId: p.participantId, amountPaidMinor: p.amountPaidMinor, ledgerAccountId: p.ledgerAccountId })),
    multiPayer: bill.payers.length > 1 || (bill.payers.length === 1 && bill.payers[0]?.participantId !== bill.me.participantId),
  };
}

/** The request body for PUT /v1/bills/:id/draft. */
export function toInput(draft: Draft, expectedVersion: number): BillDraftInputRaw {
  const { multiPayer: _multi, ...rest } = draft;
  return {
    ...rest,
    expectedVersion,
    title: draft.title.trim() || 'Patungan',
    merchant: draft.merchant?.trim() || null,
    participants: draft.participants.map(({ displayName: _n, avatarUrl: _a, ...p }) => p),
  };
}

export function preview(draft: Draft): SplitResult {
  return computeSplit(billDraftToSplitInput({ ...draft, participants: draft.participants }));
}

/** What the payers must cover: the computed total, or the printed one when the difference is accepted. */
export function payTarget(draft: Draft, split: SplitResult): number {
  return draft.acceptDifference && draft.printedTotalMinor != null ? draft.printedTotalMinor : split.totalMinor;
}

export function isAutoPayer(draft: Draft, meId: string | undefined): boolean {
  return !draft.multiPayer && (draft.payers.length === 0 || (draft.payers.length === 1 && draft.payers[0]?.participantId === meId));
}

/** Single payer "Saya bayar semua": keeps the paid amount equal to the total. */
export function syncAutoPayer(draft: Draft, meId: string | undefined, defaultAccountId: string | null): Draft {
  if (!meId || !isAutoPayer(draft, meId)) return draft;
  const target = payTarget(draft, preview(draft));
  const current = draft.payers[0];
  if (target <= 0) return draft.payers.length === 0 ? draft : { ...draft, payers: [] };
  if (current && current.amountPaidMinor === target) return draft;
  return {
    ...draft,
    payers: [{ participantId: meId, amountPaidMinor: target, ledgerAccountId: current ? (current.ledgerAccountId ?? null) : defaultAccountId }],
  };
}

export function itemNet(item: Pick<BillItemInput, 'qty' | 'unitPriceMinor' | 'lineTotalMinor' | 'discountMinor'>): number {
  return (item.lineTotalMinor ?? item.qty * item.unitPriceMinor) - (item.discountMinor ?? 0);
}

export function emptyItem(): BillItemInput {
  return { id: newClientId(), name: '', qty: 1, unitPriceMinor: 0, lineTotalMinor: null, discountMinor: null, taxInclusive: false, bbox: null, assignments: [] };
}

export function upsertItem(draft: Draft, item: BillItemInput): Draft {
  const exists = draft.items.some((i) => i.id === item.id);
  if (!exists && draft.items.length >= BILL_LIMITS.items) return draft;
  return { ...draft, items: exists ? draft.items.map((i) => (i.id === item.id ? item : i)) : [...draft.items, item] };
}

export function removeItem(draft: Draft, itemId: string): Draft {
  return { ...draft, items: draft.items.filter((i) => i.id !== itemId) };
}

/** Merges an item with the next one: one line with both nets and both owners. */
export function mergeWithNext(draft: Draft, itemId: string): Draft {
  const index = draft.items.findIndex((i) => i.id === itemId);
  const a = draft.items[index];
  const b = draft.items[index + 1];
  if (!a || !b) return draft;
  const owners = new Map<string, number>();
  for (const x of [...a.assignments, ...b.assignments]) owners.set(x.participantId, Math.max(owners.get(x.participantId) ?? 0, x.weight));
  const merged: BillItemInput = {
    ...a,
    name: `${a.name} + ${b.name}`.slice(0, 120),
    qty: 1,
    unitPriceMinor: itemNet(a) + itemNet(b),
    lineTotalMinor: null,
    discountMinor: null,
    taxInclusive: a.taxInclusive && b.taxInclusive,
    assignments: [...owners].map(([participantId, weight]) => ({ participantId, weight })),
  };
  const items = [...draft.items];
  items.splice(index, 2, merged);
  return { ...draft, items };
}

/** Splits a line: qty n becomes n-1 and 1; a single unit is halved (whole rupiah). */
export function splitLine(draft: Draft, itemId: string): Draft {
  const index = draft.items.findIndex((i) => i.id === itemId);
  const item = draft.items[index];
  if (!item || draft.items.length >= BILL_LIMITS.items) return draft;
  let first: BillItemInput;
  let second: BillItemInput;
  if (item.qty > 1) {
    first = { ...item, qty: item.qty - 1, lineTotalMinor: null, discountMinor: null };
    second = { ...item, id: newClientId(), qty: 1, lineTotalMinor: null, discountMinor: null, assignments: item.assignments.map((a) => ({ ...a })) };
  } else {
    const net = itemNet(item);
    const half = Math.floor(net / 2 / SEN_PER_RUPIAH) * SEN_PER_RUPIAH;
    first = { ...item, unitPriceMinor: net - half, lineTotalMinor: null, discountMinor: null };
    second = { ...item, id: newClientId(), unitPriceMinor: half, lineTotalMinor: null, discountMinor: null, assignments: item.assignments.map((a) => ({ ...a })) };
  }
  const items = [...draft.items];
  items.splice(index, 1, first, second);
  return { ...draft, items };
}

export function toggleAssignment(draft: Draft, itemId: string, participantId: string): Draft {
  return {
    ...draft,
    items: draft.items.map((i) => {
      if (i.id !== itemId) return i;
      const has = i.assignments.some((a) => a.participantId === participantId);
      return { ...i, assignments: has ? i.assignments.filter((a) => a.participantId !== participantId) : [...i.assignments, { participantId, weight: 1 }] };
    }),
  };
}

export function setWeight(draft: Draft, itemId: string, participantId: string, weight: number): Draft {
  const w = Math.max(0, Math.min(100, Math.round(weight)));
  return {
    ...draft,
    items: draft.items.map((i) => {
      if (i.id !== itemId) return i;
      const others = i.assignments.filter((a) => a.participantId !== participantId);
      return { ...i, assignments: w === 0 ? others : [...others, { participantId, weight: w }] };
    }),
  };
}

export function assignEveryone(draft: Draft, itemId: string): Draft {
  return {
    ...draft,
    items: draft.items.map((i) => (i.id === itemId ? { ...i, assignments: draft.participants.map((p) => ({ participantId: p.id, weight: 1 })) } : i)),
  };
}

export function addParticipants(draft: Draft, people: { userId: string | null; displayName: string; avatarUrl: string | null; guestPhone?: string | null }[]): Draft {
  const participants = [...draft.participants];
  for (const person of people) {
    if (participants.length >= BILL_LIMITS.participants) break;
    if (person.userId && participants.some((p) => p.userId === person.userId)) continue;
    participants.push({
      id: newClientId(),
      userId: person.userId,
      guestName: person.userId ? null : person.displayName,
      guestPhone: person.userId ? null : (person.guestPhone ?? null),
      weight: 1,
      customAmountMinor: null,
      percentageBps: null,
      displayName: person.displayName,
      avatarUrl: person.avatarUrl,
    });
  }
  return { ...draft, participants };
}

export function removeParticipant(draft: Draft, participantId: string): Draft {
  return {
    ...draft,
    participants: draft.participants.filter((p) => p.id !== participantId),
    items: draft.items.map((i) => ({ ...i, assignments: i.assignments.filter((a) => a.participantId !== participantId) })),
    payers: draft.payers.filter((p) => p.participantId !== participantId),
  };
}

export function updateParticipant(draft: Draft, participantId: string, patch: Partial<BillParticipantInput>): Draft {
  return { ...draft, participants: draft.participants.map((p) => (p.id === participantId ? { ...p, ...patch } : p)) };
}

export function setPayers(draft: Draft, payers: BillPayerInput[]): Draft {
  return { ...draft, payers };
}

export function upsertCharge(draft: Draft, charge: BillChargeInput): Draft {
  const exists = draft.charges.some((c) => c.id === charge.id);
  return { ...draft, charges: exists ? draft.charges.map((c) => (c.id === charge.id ? charge : c)) : [...draft.charges, charge] };
}

export function removeCharge(draft: Draft, chargeId: string): Draft {
  return { ...draft, charges: draft.charges.filter((c) => c.id !== chargeId) };
}

export function upsertDiscount(draft: Draft, discount: BillDiscountInput): Draft {
  const exists = draft.discounts.some((d) => d.id === discount.id);
  return { ...draft, discounts: exists ? draft.discounts.map((d) => (d.id === discount.id ? discount : d)) : [...draft.discounts, discount] };
}

export function removeDiscount(draft: Draft, discountId: string): Draft {
  return { ...draft, discounts: draft.discounts.filter((d) => d.id !== discountId) };
}

/**
 * Rebase local edits onto a newer server version. In self-claim mode the only
 * other writers are claimers, who change assignments only: take the server's
 * assignments for items that exist there and keep every other local edit.
 */
export function rebase(local: Draft, server: BillDetail): Draft {
  if (!server.selfClaim && !local.selfClaim) return local;
  const serverItems = new Map(server.items.map((i) => [i.id, i]));
  return {
    ...local,
    items: local.items.map((i) => {
      const s = serverItems.get(i.id);
      return s ? { ...i, assignments: s.assignments.map((a) => ({ ...a })) } : i;
    }),
  };
}

/** Parses "10", "11,5" or "11.5" (percent) to basis points; null when invalid. */
export function parsePercent(text: string): number | null {
  const cleaned = text.trim().replace(',', '.');
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(cleaned)) return null;
  const bps = Math.round(Number(cleaned) * 100);
  return bps >= 0 && bps <= 10_000 ? bps : null;
}

export function formatPercent(bps: number | null | undefined): string {
  if (bps == null) return '';
  const whole = Math.floor(bps / 100);
  const frac = bps % 100;
  return frac === 0 ? String(whole) : `${whole},${String(frac).padStart(2, '0').replace(/0$/, '')}`;
}

export type PublishBlocker =
  | { code: string; source: 'split' }
  | { code: 'needs_participants' | 'total_zero' | 'difference_not_accepted' | 'payers_mismatch'; source: 'bill' };

/** Everything that would make POST /publish fail, in the order the user fixes them. */
export function publishBlockers(draft: Draft, split: SplitResult): PublishBlocker[] {
  const out: PublishBlocker[] = [];
  if (draft.participants.length < 2) out.push({ code: 'needs_participants', source: 'bill' });
  for (const issue of split.issues) if (issue.blocking) out.push({ code: issue.code, source: 'split' });
  if (split.totalMinor <= 0) out.push({ code: 'total_zero', source: 'bill' });
  if (split.differenceMinor !== 0 && !draft.acceptDifference) out.push({ code: 'difference_not_accepted', source: 'bill' });
  const paid = draft.payers.reduce((a, p) => a + p.amountPaidMinor, 0);
  if (draft.payers.length > 0 && paid !== payTarget(draft, split)) out.push({ code: 'payers_mismatch', source: 'bill' });
  return out;
}
