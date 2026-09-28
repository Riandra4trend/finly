// Split engine (F3; ADR-033, provisional until SPEC §7 exists, GAP-002).
//
// Order of calculation, over exact rationals:
//  1. Item line totals after line discounts.
//  2. Each participant's item subtotal; shared lines split by weights.
//  3. Bill-scope discounts prorated by item subtotal.
//  4. Charges: service first (on the discounted subtotal), then the others in
//     bill order on "subtotal" or "subtotal_service". Tax charges skip
//     tax-inclusive items. A printed amount wins over a rate; a rate-only
//     charge is rounded half-up to a whole major unit.
//  5. Each charge allocated in proportion to each participant's base.
//  6. Each participant's exact total rounded to the rounding unit with
//     allocateLargestRemainder, so shares sum exactly to the bill total.
// Equal, custom and percentage modes scale every component by a fraction and
// feed the same final allocation. The per-component breakdown ("kenapa
// segini?") is allocated per component in whole major units and the rest is
// shown as the rounding adjustment, so each row sums exactly to the share.

import { allocateBig } from './allocate.ts';
import { fromBig, minorPerMajor } from './money.ts';
import {
  add,
  div,
  isZero,
  mul,
  rat,
  roundHalfUp,
  sub,
  sumRat,
  toCommonWeights,
  ZERO,
  type Rational,
} from './rational.ts';

export const SPLIT_MODES = ['equal', 'custom', 'percentage', 'by_item'] as const;
export type SplitMode = (typeof SPLIT_MODES)[number];

export const CHARGE_KINDS = ['service', 'tax_pb1', 'tax_ppn', 'packaging', 'delivery', 'tip', 'rounding', 'other'] as const;
export type ChargeKind = (typeof CHARGE_KINDS)[number];

export const CHARGE_BASES = ['subtotal', 'subtotal_service'] as const;
export type ChargeBase = (typeof CHARGE_BASES)[number];

export const TAX_CHARGE_KINDS: ReadonlySet<ChargeKind> = new Set(['tax_pb1', 'tax_ppn']);

/** PBJT on food and drink is at most 10% (fact tax-pbjt): higher rates are flagged, never changed. */
export const PB1_MAX_RATE_BPS = 1000;

export interface SplitAssignment {
  participantId: string;
  /** Positive integer weight (1 = equal share of the line). */
  weight: number;
}

export interface SplitItem {
  id: string;
  name: string;
  qty: number;
  unitPriceMinor: number;
  /** Printed line total; defaults to qty x unit price. */
  lineTotalMinor?: number | null;
  /** Line discount in minor units (positive number). */
  discountMinor?: number | null;
  /** Price already includes tax: tax charges do not apply to this line. */
  taxInclusive?: boolean;
  assignments: readonly SplitAssignment[];
}

export interface SplitCharge {
  id: string;
  kind: ChargeKind;
  label?: string | null;
  /** Rate in basis points (1000 = 10%). */
  rateBps?: number | null;
  /** Printed amount; wins over the rate when both are present. May be negative for "rounding". */
  amountMinor?: number | null;
  base: ChargeBase;
}

export interface SplitDiscount {
  id: string;
  label?: string | null;
  amountMinor?: number | null;
  rateBps?: number | null;
}

export interface SplitParticipant {
  id: string;
  /** Equal mode weight (default 1). */
  weight?: number | null;
  /** Custom mode: this participant's total. */
  customAmountMinor?: number | null;
  /** Percentage mode: basis points of the total (10000 = 100%). */
  percentageBps?: number | null;
}

export interface SplitInput {
  currency: string;
  mode: SplitMode;
  /** Allocation unit in minor units (IDR: 100, 10000, 50000 or 100000). */
  roundingUnitMinor: number;
  items: readonly SplitItem[];
  charges?: readonly SplitCharge[];
  discounts?: readonly SplitDiscount[];
  /** In position order; the order is the allocation tie-break. */
  participants: readonly SplitParticipant[];
  /** "Bagi rata sisanya": unassigned items / unclaimed remainder split equally. */
  splitRemainderEqually?: boolean;
  printedTotalMinor?: number | null;
}

export type SplitIssueCode =
  | 'no_participants'
  | 'duplicate_participant'
  | 'unknown_participant'
  | 'unassigned_items'
  | 'custom_sum_mismatch'
  | 'percentage_sum_mismatch'
  | 'total_mismatch'
  | 'negative_total'
  | 'invalid_amount'
  | 'pb1_rate_high';

export interface SplitIssue {
  code: SplitIssueCode;
  /** Blocking issues prevent publishing. */
  blocking: boolean;
  itemIds?: string[];
  participantIds?: string[];
  differenceMinor?: number;
}

export interface ShareItemLine {
  itemId: string;
  name: string;
  /** This participant's part of the line, rounded for display. */
  amountMinor: number;
  weight: number;
  totalWeight: number;
}

export interface ShareChargeLine {
  chargeId: string;
  kind: ChargeKind;
  label: string | null;
  amountMinor: number;
}

export interface ParticipantShare {
  participantId: string;
  itemsSubtotalMinor: number;
  discountMinor: number;
  chargesMinor: number;
  charges: ShareChargeLine[];
  items: ShareItemLine[];
  /** totalMinor - (items - discount + charges). */
  roundingMinor: number;
  totalMinor: number;
}

export interface ComputedCharge {
  id: string;
  kind: ChargeKind;
  label: string | null;
  rateBps: number | null;
  baseMinor: number;
  amountMinor: number;
}

export interface SplitResult {
  ok: boolean;
  issues: SplitIssue[];
  currency: string;
  itemsSubtotalMinor: number;
  discountTotalMinor: number;
  charges: ComputedCharge[];
  chargesTotalMinor: number;
  totalMinor: number;
  printedTotalMinor: number | null;
  /** printed - computed; 0 when no printed total. */
  differenceMinor: number;
  shares: ParticipantShare[];
}

const r = (n: number): Rational => rat(BigInt(n));

function itemNet(item: SplitItem): number {
  const line = item.lineTotalMinor ?? item.qty * item.unitPriceMinor;
  return line - (item.discountMinor ?? 0);
}

/** Allocates a component total (integer) over rational parts, in whole major units where possible. */
function allocateComponent(total: bigint, parts: readonly Rational[], wholeUnit: bigint): bigint[] {
  if (parts.length === 0) return [];
  if (parts.every(isZero)) return parts.map(() => 0n);
  const weights = toCommonWeights(parts);
  if (weights.some((w) => w < 0n)) {
    // Mixed signs cannot be allocated proportionally; round each part instead.
    return parts.map(roundHalfUp);
  }
  return allocateBig(total, weights, wholeUnit);
}

export function computeSplit(input: SplitInput): SplitResult {
  const issues: SplitIssue[] = [];
  const participants = input.participants;
  const pIndex = new Map<string, number>();
  participants.forEach((p, i) => {
    if (pIndex.has(p.id)) issues.push({ code: 'duplicate_participant', blocking: true, participantIds: [p.id] });
    pIndex.set(p.id, i);
  });
  const n = participants.length;
  const wholeUnit = BigInt(minorPerMajor(input.currency));
  const charges = input.charges ?? [];
  const discounts = input.discounts ?? [];

  for (const item of input.items) {
    if (!Number.isSafeInteger(item.qty) || item.qty <= 0 || !Number.isSafeInteger(item.unitPriceMinor)) {
      issues.push({ code: 'invalid_amount', blocking: true, itemIds: [item.id] });
    }
  }

  // 1-2. Item nets and each participant's item portion.
  const itemNets = input.items.map((it) => itemNet(it));
  const subtotal = itemNets.reduce((a, b) => a + b, 0);
  const itemPortions: Rational[][] = input.items.map(() => participants.map(() => ZERO));
  const itemWeights: { weight: number; total: number }[][] = input.items.map(() => participants.map(() => ({ weight: 0, total: 0 })));
  const unassigned: string[] = [];

  input.items.forEach((item, i) => {
    const net = r(itemNets[i] ?? 0);
    let assignments = item.assignments.filter((a) => a.weight > 0);
    const unknown = assignments.filter((a) => !pIndex.has(a.participantId));
    if (unknown.length > 0) {
      issues.push({ code: 'unknown_participant', blocking: true, itemIds: [item.id], participantIds: unknown.map((a) => a.participantId) });
      assignments = assignments.filter((a) => pIndex.has(a.participantId));
    }
    if (assignments.length === 0 && input.mode === 'by_item') {
      if (input.splitRemainderEqually && n > 0) {
        assignments = participants.map((p) => ({ participantId: p.id, weight: 1 }));
      } else {
        unassigned.push(item.id);
        return;
      }
    }
    const totalWeight = assignments.reduce((a, b) => a + b.weight, 0);
    for (const a of assignments) {
      const idx = pIndex.get(a.participantId);
      if (idx === undefined) continue;
      const row = itemPortions[i];
      const wrow = itemWeights[i];
      if (!row || !wrow) continue;
      row[idx] = add(row[idx] ?? ZERO, div(mul(net, r(a.weight)), r(totalWeight)));
      wrow[idx] = { weight: (wrow[idx]?.weight ?? 0) + a.weight, total: totalWeight };
    }
  });
  if (input.mode === 'by_item' && unassigned.length > 0) {
    issues.push({ code: 'unassigned_items', blocking: true, itemIds: unassigned });
  }
  if (n === 0) issues.push({ code: 'no_participants', blocking: true });

  // 3. Bill discounts.
  const discountTotal = Math.min(
    subtotal > 0 ? subtotal : 0,
    discounts.reduce((acc, d) => {
      const amount = d.amountMinor ?? (d.rateBps != null ? Number(roundToUnit(mul(r(subtotal), rat(BigInt(d.rateBps), 10_000n)), wholeUnit)) : 0);
      return acc + amount;
    }, 0),
  );

  // Per participant bases (only meaningful for by_item; other modes scale totals).
  const sP = participants.map((_, j) => sumRat(itemPortions.map((row) => row[j] ?? ZERO)));
  const tP = participants.map((_, j) =>
    sumRat(itemPortions.map((row, i) => (input.items[i]?.taxInclusive ? ZERO : (row[j] ?? ZERO)))),
  );
  const sumS = sumRat(sP);
  const discountRatio = isZero(sumS) ? ZERO : div(r(discountTotal), sumS);
  const dP = sP.map((s) => mul(s, discountRatio));
  const netP = sP.map((s, j) => sub(s, dP[j] ?? ZERO));
  const taxableNetP = tP.map((t) => sub(t, mul(t, discountRatio)));

  // 4-5. Charges: service first, then others in bill order.
  const ordered = [...charges.filter((c) => c.kind === 'service'), ...charges.filter((c) => c.kind !== 'service')];
  const serviceP: Rational[] = participants.map(() => ZERO);
  const chargeP = new Map<string, Rational[]>();
  const computed = new Map<string, ComputedCharge>();
  for (const c of ordered) {
    const isTax = TAX_CHARGE_KINDS.has(c.kind);
    if (c.kind === 'tax_pb1' && (c.rateBps ?? 0) > PB1_MAX_RATE_BPS) {
      issues.push({ code: 'pb1_rate_high', blocking: false });
    }
    const baseP = participants.map((_, j) => {
      const net = isTax ? (taxableNetP[j] ?? ZERO) : (netP[j] ?? ZERO);
      if (c.kind === 'service' || c.base === 'subtotal') return net;
      // subtotal_service: add the service attributable to this base.
      const svc = serviceP[j] ?? ZERO;
      if (!isTax) return add(net, svc);
      const s = netP[j] ?? ZERO;
      return isZero(s) ? net : add(net, mul(svc, div(net, s)));
    });
    // Bill-level base (also valid for non by_item modes, where portions may be empty).
    const billBase = billLevelBase(c, input, itemNets, subtotal, discountTotal, computed);
    const amount =
      c.amountMinor != null
        ? c.amountMinor
        : c.rateBps != null
          ? Number(roundToUnit(mul(r(billBase), rat(BigInt(c.rateBps), 10_000n)), wholeUnit))
          : 0;
    computed.set(c.id, { id: c.id, kind: c.kind, label: c.label ?? null, rateBps: c.rateBps ?? null, baseMinor: billBase, amountMinor: amount });
    const baseSum = sumRat(baseP);
    const parts = isZero(baseSum)
      ? participants.map(() => (n > 0 ? rat(BigInt(amount), BigInt(n)) : ZERO))
      : baseP.map((b) => div(mul(r(amount), b), baseSum));
    chargeP.set(c.id, parts);
    if (c.kind === 'service') parts.forEach((p, j) => (serviceP[j] = add(serviceP[j] ?? ZERO, p)));
  }
  const chargeList = charges.map((c) => computed.get(c.id)).filter((c): c is ComputedCharge => c !== undefined);
  const chargesTotal = chargeList.reduce((a, c) => a + c.amountMinor, 0);
  const total = subtotal - discountTotal + chargesTotal;
  if (total < 0) issues.push({ code: 'negative_total', blocking: true });

  // Mode fractions for non-item modes.
  let fractions: Rational[] | null = null;
  if (input.mode === 'equal') {
    const w = participants.map((p) => Math.max(0, p.weight ?? 1));
    const ws = w.reduce((a, b) => a + b, 0);
    fractions = w.map((x) => (ws > 0 ? rat(BigInt(x), BigInt(ws)) : ZERO));
  } else if (input.mode === 'percentage') {
    const given = participants.map((p) => p.percentageBps ?? null);
    const sumGiven = given.reduce<number>((a, b) => a + (b ?? 0), 0);
    const missing = given.filter((g) => g == null).length;
    if (input.splitRemainderEqually && missing > 0 && sumGiven <= 10_000) {
      fractions = given.map((g) => (g != null ? rat(BigInt(g), 10_000n) : rat(BigInt(10_000 - sumGiven), BigInt(10_000 * missing))));
    } else {
      if (sumGiven !== 10_000) issues.push({ code: 'percentage_sum_mismatch', blocking: true, differenceMinor: 10_000 - sumGiven });
      fractions = given.map((g) => rat(BigInt(g ?? 0), 10_000n));
    }
  } else if (input.mode === 'custom') {
    const given = participants.map((p) => p.customAmountMinor ?? null);
    const sumGiven = given.reduce<number>((a, b) => a + (b ?? 0), 0);
    const missing = given.filter((g) => g == null).length;
    let amounts: Rational[];
    if (input.splitRemainderEqually && missing > 0) {
      const rest = total - sumGiven;
      amounts = given.map((g) => (g != null ? r(g) : rat(BigInt(rest), BigInt(missing))));
      if (rest < 0) issues.push({ code: 'custom_sum_mismatch', blocking: true, differenceMinor: rest });
    } else {
      amounts = given.map((g) => r(g ?? 0));
      if (sumGiven !== total) issues.push({ code: 'custom_sum_mismatch', blocking: true, differenceMinor: total - sumGiven });
    }
    fractions = amounts.map((a) => (total === 0 ? ZERO : div(a, r(total))));
  }

  // Exact components per participant.
  const compItems: Rational[][] = input.items.map((_, i) =>
    participants.map((__, j) => (fractions ? mul(r(itemNets[i] ?? 0), fractions[j] ?? ZERO) : (itemPortions[i]?.[j] ?? ZERO))),
  );
  const compDiscount: Rational[] = participants.map((_, j) => (fractions ? mul(r(discountTotal), fractions[j] ?? ZERO) : (dP[j] ?? ZERO)));
  const compCharges = new Map<string, Rational[]>();
  for (const c of chargeList) {
    compCharges.set(
      c.id,
      participants.map((_, j) => (fractions ? mul(r(c.amountMinor), fractions[j] ?? ZERO) : (chargeP.get(c.id)?.[j] ?? ZERO))),
    );
  }
  const exactTotals = participants.map((_, j) => {
    const items = sumRat(compItems.map((row) => row[j] ?? ZERO));
    const chargesSum = sumRat(chargeList.map((c) => compCharges.get(c.id)?.[j] ?? ZERO));
    return add(sub(items, compDiscount[j] ?? ZERO), chargesSum);
  });

  // 6. Final allocation of the bill total over the exact totals.
  let finals: bigint[] = participants.map(() => 0n);
  const exactSum = sumRat(exactTotals);
  if (n > 0 && total >= 0 && !isZero(exactSum) && exactTotals.every((e) => e.n >= 0n)) {
    // Blocking issues (unassigned items, sum mismatches) mean the exact totals
    // do not cover the bill; scale them to the total so the preview still sums.
    const weights = toCommonWeights(exactTotals);
    finals = allocateBig(BigInt(total), weights, BigInt(input.roundingUnitMinor));
  } else if (n > 0 && total !== 0) {
    finals = allocateBig(BigInt(total), participants.map(() => 1n), BigInt(input.roundingUnitMinor));
  }

  // Breakdown rows, allocated per component so each column sums exactly.
  const itemRows = input.items.map((item, i) =>
    allocateComponent(BigInt(sumRatInt(compItems[i] ?? [])), compItems[i] ?? [], wholeUnit),
  );
  const discountRow = allocateComponent(BigInt(sumRatInt(compDiscount)), compDiscount, wholeUnit);
  const chargeRows = new Map<string, bigint[]>();
  for (const c of chargeList) {
    const parts = compCharges.get(c.id) ?? [];
    chargeRows.set(c.id, allocateComponent(BigInt(sumRatInt(parts)), parts, wholeUnit));
  }

  const shares: ParticipantShare[] = participants.map((p, j) => {
    const items: ShareItemLine[] = [];
    let itemsSum = 0n;
    input.items.forEach((item, i) => {
      const amount = itemRows[i]?.[j] ?? 0n;
      const w = itemWeights[i]?.[j];
      const exact = compItems[i]?.[j] ?? ZERO;
      if (isZero(exact) && amount === 0n) return;
      itemsSum += amount;
      items.push({
        itemId: item.id,
        name: item.name,
        amountMinor: fromBig(amount),
        weight: fractions ? 0 : (w?.weight ?? 0),
        totalWeight: fractions ? 0 : (w?.total ?? 0),
      });
    });
    const discount = discountRow[j] ?? 0n;
    const chargeLines: ShareChargeLine[] = chargeList.map((c) => ({
      chargeId: c.id,
      kind: c.kind,
      label: c.label,
      amountMinor: fromBig(chargeRows.get(c.id)?.[j] ?? 0n),
    }));
    const chargesSum = chargeLines.reduce((a, c) => a + c.amountMinor, 0);
    const totalMinor = fromBig(finals[j] ?? 0n);
    const itemsSubtotalMinor = fromBig(itemsSum);
    const discountMinor = fromBig(discount);
    return {
      participantId: p.id,
      itemsSubtotalMinor,
      discountMinor,
      chargesMinor: chargesSum,
      charges: chargeLines,
      items,
      roundingMinor: totalMinor - (itemsSubtotalMinor - discountMinor + chargesSum),
      totalMinor,
    };
  });

  const printed = input.printedTotalMinor ?? null;
  const differenceMinor = printed == null ? 0 : printed - total;
  if (printed != null && differenceMinor !== 0) {
    issues.push({ code: 'total_mismatch', blocking: false, differenceMinor });
  }
  return {
    ok: !issues.some((i) => i.blocking),
    issues,
    currency: input.currency,
    itemsSubtotalMinor: subtotal,
    discountTotalMinor: discountTotal,
    charges: chargeList,
    chargesTotalMinor: chargesTotal,
    totalMinor: total,
    printedTotalMinor: printed,
    differenceMinor,
    shares,
  };
}

function roundToUnit(value: Rational, unit: bigint): bigint {
  return roundHalfUp(div(value, rat(unit))) * unit;
}

function sumRatInt(values: readonly Rational[]): number {
  // Component totals are integers by construction (they are whole bill amounts
  // scaled by fractions that sum to one, or portions that sum to the line).
  return Number(roundHalfUp(sumRat(values)));
}

/** The bill-level base of a charge in minor units, independent of assignments. */
function billLevelBase(
  c: SplitCharge,
  input: SplitInput,
  itemNets: readonly number[],
  subtotal: number,
  discountTotal: number,
  computed: ReadonlyMap<string, ComputedCharge>,
): number {
  const isTax = TAX_CHARGE_KINDS.has(c.kind);
  const discounted = subtotal - discountTotal;
  let net = discounted;
  if (isTax) {
    const taxable = input.items.reduce((acc, it, i) => acc + (it.taxInclusive ? 0 : (itemNets[i] ?? 0)), 0);
    net = subtotal === 0 ? 0 : Number(roundHalfUp(rat(BigInt(taxable) * BigInt(discounted), BigInt(subtotal))));
  }
  if (c.kind === 'service' || c.base === 'subtotal') return net;
  const service = [...computed.values()].filter((x) => x.kind === 'service').reduce((a, x) => a + x.amountMinor, 0);
  if (!isTax || discounted === 0) return net + service;
  return net + Number(roundHalfUp(rat(BigInt(service) * BigInt(net), BigInt(discounted))));
}
