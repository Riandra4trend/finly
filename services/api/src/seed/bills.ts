// DEMO bills (synthetic): in circle "Nongkrong DEMO",
// - "Makan malam DEMO": Andi paid with BCA, Budi and Citra owe Andi;
// - "Kopi sore DEMO": Budi paid with GoPay, Andi and Citra owe Budi
//   (Andi is the payer on one bill and a participant on another, F4);
// - "Pizza DEMO": a self-claim draft by Andi for Budi and Citra to claim.
// Built through the bills module so the ledger entries and obligations are real.
import { bills, circles, ledgerAccounts, users } from '@finly/db';
import { newId, rupiah } from '@finly/domain';
import type { BillDetail, BillDraftInput } from '@finly/validation';
import { and, eq, inArray } from 'drizzle-orm';
import { db } from '../core/db.ts';
import { defineSeed } from '../core/module.ts';
import { createBill, saveDraft } from '../modules/bills/draft.ts';
import { billDetail } from '../modules/bills/graph.ts';
import { publishBill } from '../modules/bills/publish.ts';

const TITLES = ['Makan malam DEMO', 'Kopi sore DEMO', 'Pizza DEMO'];

function draftFrom(bill: BillDetail, patch: Partial<BillDraftInput>): BillDraftInput {
  return {
    expectedVersion: bill.version,
    title: bill.title,
    merchant: null,
    occurredAt: bill.occurredAt,
    currency: 'IDR',
    circleId: bill.circleId,
    categoryCode: 'makan_di_luar',
    splitMode: 'by_item',
    roundingUnitMinor: 100,
    printedTotalMinor: null,
    acceptDifference: false,
    splitRemainderEqually: false,
    selfClaim: false,
    items: [],
    charges: [],
    discounts: [],
    participants: bill.participants.map((p) => ({ id: p.id, userId: p.userId, weight: 1 })),
    payers: [],
    ...patch,
  };
}

export default defineSeed({
  name: 'bills',
  async run() {
    const existing = await db.select({ id: bills.id }).from(bills).where(and(eq(bills.isDemo, true), inArray(bills.title, TITLES))).limit(1);
    if (existing.length > 0) return;
    const people = await db.select({ id: users.id, username: users.username }).from(users).where(inArray(users.username, ['andi', 'budi', 'citra']));
    const id = (username: string) => people.find((p) => p.username === username)?.id;
    const andi = id('andi');
    const budi = id('budi');
    const citra = id('citra');
    const [circle] = await db.select({ id: circles.id }).from(circles).where(and(eq(circles.name, 'Nongkrong DEMO'), eq(circles.isDemo, true))).limit(1);
    if (!andi || !budi || !citra || !circle) return;
    const account = async (ownerUserId: string, name: string) =>
      (await db.select({ id: ledgerAccounts.id }).from(ledgerAccounts).where(and(eq(ledgerAccounts.ownerUserId, ownerUserId), eq(ledgerAccounts.name, name))).limit(1))[0]?.id ??
      null;
    const andiBca = await account(andi, 'BCA');
    const budiGopay = await account(budi, 'GoPay');
    const pid = (bill: BillDetail, userId: string) => bill.participants.find((p) => p.userId === userId)?.id ?? '';
    const ids: string[] = [];

    // 1. Andi paid dinner.
    {
      const { id: billId } = await createBill(andi, { circleId: circle.id, title: TITLES[0] ?? '' });
      ids.push(billId);
      const bill = await billDetail(andi, billId);
      const [a, b, c] = [pid(bill, andi), pid(bill, budi), pid(bill, citra)];
      await saveDraft(
        andi,
        billId,
        draftFrom(bill, {
          merchant: 'Warung Sate DEMO',
          occurredAt: new Date(Date.now() - 2 * 86_400_000).toISOString(),
          items: [
            { id: newId(), name: 'Sate ayam', qty: 1, unitPriceMinor: rupiah(45_000), taxInclusive: false, assignments: [{ participantId: a, weight: 1 }] },
            { id: newId(), name: 'Sate kambing', qty: 1, unitPriceMinor: rupiah(60_000), taxInclusive: false, assignments: [{ participantId: c, weight: 1 }] },
            { id: newId(), name: 'Nasi goreng', qty: 1, unitPriceMinor: rupiah(35_000), taxInclusive: false, assignments: [{ participantId: b, weight: 1 }] },
            {
              id: newId(),
              name: 'Es teh manis',
              qty: 3,
              unitPriceMinor: rupiah(8_000),
              taxInclusive: false,
              assignments: [a, b, c].map((participantId) => ({ participantId, weight: 1 })),
            },
          ],
          charges: [
            { id: newId(), kind: 'service', rateBps: 500, base: 'subtotal' },
            { id: newId(), kind: 'tax_pb1', rateBps: 1000, base: 'subtotal_service' },
          ],
        }),
      );
      // Andi paid the computed total (Rp 189.420) from BCA.
      const saved = await billDetail(andi, billId);
      await saveDraft(andi, billId, draftFrom(saved, { ...savedDraft(saved), payers: [{ participantId: a, amountPaidMinor: saved.split.totalMinor, ledgerAccountId: andiBca }] }));
      const ready = await billDetail(andi, billId);
      await publishBill(andi, billId, { expectedVersion: ready.version, dueOn: null });
    }

    // 2. Budi paid coffee (equal split).
    {
      const { id: billId } = await createBill(budi, { circleId: circle.id, title: TITLES[1] ?? '' });
      ids.push(billId);
      const bill = await billDetail(budi, billId);
      await saveDraft(
        budi,
        billId,
        draftFrom(bill, {
          merchant: 'Kopi Kenangan DEMO',
          occurredAt: new Date(Date.now() - 86_400_000).toISOString(),
          categoryCode: 'kopi_jajan',
          splitMode: 'equal',
          items: [{ id: newId(), name: 'Kopi susu', qty: 3, unitPriceMinor: rupiah(25_000), taxInclusive: false, assignments: [] }],
          payers: [{ participantId: pid(bill, budi), amountPaidMinor: rupiah(75_000), ledgerAccountId: budiGopay }],
        }),
      );
      const ready = await billDetail(budi, billId);
      await publishBill(budi, billId, { expectedVersion: ready.version, dueOn: null });
    }

    // 3. Self-claim draft.
    {
      const { id: billId } = await createBill(andi, { circleId: circle.id, title: TITLES[2] ?? '', selfClaim: true });
      ids.push(billId);
      const bill = await billDetail(andi, billId);
      await saveDraft(
        andi,
        billId,
        draftFrom(bill, {
          merchant: 'Pizza DEMO',
          selfClaim: true,
          items: [
            { id: newId(), name: 'Pizza pepperoni', qty: 1, unitPriceMinor: rupiah(120_000), taxInclusive: false, assignments: [] },
            { id: newId(), name: 'Garlic bread', qty: 1, unitPriceMinor: rupiah(35_000), taxInclusive: false, assignments: [] },
            { id: newId(), name: 'Lemon tea', qty: 3, unitPriceMinor: rupiah(15_000), taxInclusive: false, assignments: [] },
          ],
        }),
      );
    }
    await db.update(bills).set({ isDemo: true }).where(inArray(bills.id, ids));
  },
});

/** The saved draft's content as a BillDraftInput patch (items, charges). */
function savedDraft(bill: BillDetail): Partial<BillDraftInput> {
  return {
    merchant: bill.merchant,
    occurredAt: bill.occurredAt,
    items: bill.items.map((i) => ({ ...i, lineTotalMinor: i.lineTotalMinor, discountMinor: i.discountMinor })),
    charges: bill.charges,
    discounts: bill.discounts,
  };
}
