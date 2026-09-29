import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  accountKey,
  assertBalanced,
  balanceAdjustmentEntry,
  billAdjustmentEntry,
  billPublishedEntry,
  expenseEntry,
  isBalanced,
  openingBalanceEntry,
  participantPaysEntry,
  paymentReceivedEntry,
  reversalEntry,
  transferEntry,
  traktirParticipantEntry,
  traktirPayerEntry,
  type BillRef,
  type EntryDraft,
  type LineDraft,
} from './ledger.ts';
import { rupiah } from './money.ts';
import { billSettlementPlan } from './settle.ts';

const bill: BillRef = {
  id: 'bill-1',
  version: 1,
  occurredAt: '2026-09-28T12:42:00.000Z',
  title: 'Makan siang',
  currency: 'IDR',
  categoryCode: 'makan_di_luar',
};

/** Balance per account key for one user's entries. */
function balances(entries: readonly EntryDraft[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of entries) {
    assertBalanced(e.lines);
    for (const l of e.lines) out[accountKey(l.account)] = (out[accountKey(l.account)] ?? 0) + l.amountMinor;
  }
  for (const k of Object.keys(out)) if (out[k] === 0) delete out[k];
  return out;
}

describe('assertBalanced', () => {
  it('rejects unbalanced, zero and fractional lines', () => {
    const acct = { kind: 'account', accountId: 'x' } as const;
    expect(isBalanced([{ account: acct, amountMinor: 100, currency: 'IDR' }, { account: acct, amountMinor: -99, currency: 'IDR' }])).toBe(false);
    expect(isBalanced([{ account: acct, amountMinor: 0, currency: 'IDR' }, { account: acct, amountMinor: 0, currency: 'IDR' }])).toBe(false);
    expect(isBalanced([{ account: acct, amountMinor: 0.5, currency: 'IDR' }, { account: acct, amountMinor: -0.5, currency: 'IDR' }])).toBe(false);
    expect(
      isBalanced([
        { account: acct, amountMinor: 100, currency: 'IDR' },
        { account: acct, amountMinor: -100, currency: 'USD' },
      ]),
    ).toBe(false);
  });
});

describe('F8 postings for a DEMO bill (Andi pays Rp 172.095 for three)', () => {
  const shares = { andi: rupiah(49_665), budi: rupiah(49_665), citra: rupiah(72_765) };
  const total = rupiah(172_095);
  const andi = { userId: 'andi', name: 'Andi' };
  const budi = { userId: 'budi', name: 'Budi' };
  const citra = { userId: 'citra', name: 'Citra' };

  const andiPublish = billPublishedEntry({
    userId: 'andi',
    bill,
    expenseMinor: shares.andi,
    paid: { accountId: 'andi-bca', amountMinor: total },
    receivables: [
      { counterparty: budi, amountMinor: shares.budi },
      { counterparty: citra, amountMinor: shares.citra },
    ],
  });
  const budiPublish = billPublishedEntry({ userId: 'budi', bill, expenseMinor: shares.budi, payables: [{ counterparty: andi, amountMinor: shares.budi }] });
  const citraPublish = billPublishedEntry({ userId: 'citra', bill, expenseMinor: shares.citra, payables: [{ counterparty: andi, amountMinor: shares.citra }] });

  it('row 1 and 2: publish entries balance and carry deterministic keys', () => {
    expect(andiPublish.idempotencyKey).toBe('bill.published:bill-1:1:andi');
    expect(balances([andiPublish])).toEqual({
      'category:code:makan_di_luar': shares.andi,
      'receivable:user:budi': shares.budi,
      'receivable:user:citra': shares.citra,
      'account:andi-bca': -total,
    });
    expect(balances([budiPublish])).toEqual({ 'category:code:makan_di_luar': shares.budi, 'payable:user:andi': -shares.budi });
  });

  it('rows 3 and 4: settlement clears payable and receivable without income', () => {
    const budiPays = participantPaysEntry({
      userId: 'budi',
      creditor: andi,
      sourceAccountId: 'budi-gopay',
      amountMinor: shares.budi,
      feeMinor: rupiah(1_000),
      currency: 'IDR',
      settlementId: 's1',
      obligationId: 'o1',
      occurredAt: '2026-09-28T13:00:00.000Z',
    });
    const andiReceives = paymentReceivedEntry({
      userId: 'andi',
      debtor: budi,
      receivingAccountId: 'andi-bca',
      amountMinor: shares.budi,
      currency: 'IDR',
      settlementId: 's1',
      obligationId: 'o1',
      occurredAt: '2026-09-28T13:05:00.000Z',
    });
    expect(balances([budiPublish, budiPays])).toEqual({
      'category:code:makan_di_luar': shares.budi,
      'category:code:biaya_bank_admin': rupiah(1_000),
      'account:budi-gopay': -(shares.budi + rupiah(1_000)),
    });
    expect(balances([andiPublish, andiReceives])).toEqual({
      'category:code:makan_di_luar': shares.andi,
      'receivable:user:citra': shares.citra,
      'account:andi-bca': -total + shares.budi,
    });
  });

  it('rows 5 and 6: traktir moves the share to Sosial & Traktiran for the payer and removes it for the participant', () => {
    const payer = traktirPayerEntry({ userId: 'andi', debtor: citra, amountMinor: shares.citra, currency: 'IDR', obligationId: 'o2', billId: bill.id, occurredAt: '2026-09-29T00:00:00.000Z' });
    const participant = traktirParticipantEntry({
      userId: 'citra',
      creditor: andi,
      creditorName: 'Andi',
      amountMinor: shares.citra,
      currency: 'IDR',
      obligationId: 'o2',
      billId: bill.id,
      billOccurredAt: bill.occurredAt,
      shareExpenseAccount: { kind: 'category', categoryCode: 'makan_di_luar' },
    });
    expect(participant.description).toBe('Ditraktir Andi');
    expect(participant.kind).toBe('adjustment');
    expect(balances([citraPublish, participant])).toEqual({});
    expect(balances([andiPublish, payer])).toEqual({
      'category:code:makan_di_luar': shares.andi,
      'category:code:sosial_traktiran': shares.citra,
      'receivable:user:budi': shares.budi,
      'account:andi-bca': -total,
    });
  });

  it('row 7: an edit posts only the differences', () => {
    const newShare = rupiah(40_000);
    const after = billPublishedEntry({ userId: 'budi', bill: { ...bill, version: 2 }, expenseMinor: newShare, payables: [{ counterparty: andi, amountMinor: newShare }] });
    const adj = billAdjustmentEntry({ userId: 'budi', bill: { ...bill, version: 2 }, before: budiPublish.lines, after: after.lines });
    expect(adj?.kind).toBe('adjustment');
    expect(adj?.idempotencyKey).toBe('bill.edited:bill-1:2:budi');
    expect(balances([budiPublish, adj as EntryDraft])).toEqual({ 'category:code:makan_di_luar': newShare, 'payable:user:andi': -newShare });
    expect(billAdjustmentEntry({ userId: 'budi', bill, before: budiPublish.lines, after: budiPublish.lines })).toBeNull();
  });

  it('row 8: a void reverses every bill entry', () => {
    const rev = reversalEntry({ id: 'e1', ownerUserId: 'andi', occurredAt: bill.occurredAt, description: bill.title, source: 'split_bill', lines: andiPublish.lines });
    expect(rev.kind).toBe('reversal');
    expect(rev.links?.reversesEntryId).toBe('e1');
    expect(rev.occurredAt).toBe(bill.occurredAt);
    expect(balances([andiPublish, rev])).toEqual({});
  });
});

describe('multi-payer publish (row 10) property', () => {
  it('every user entry balances for random shares and payments', () => {
    const ids = ['a', 'b', 'c', 'd'];
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 1_000_000 }), { minLength: 4, maxLength: 4 }),
        fc.array(fc.integer({ min: 0, max: 2_000_000 }), { minLength: 4, maxLength: 4 }).filter((p) => p.some((x) => x > 0)),
        (shareRp, paidRp) => {
          const shares = ids.map((id, i) => ({ participantId: id, totalMinor: rupiah(shareRp[i] ?? 0) }));
          const payers = ids.map((id, i) => ({ participantId: id, amountPaidMinor: rupiah(paidRp[i] ?? 0) })).filter((p) => p.amountPaidMinor > 0);
          const plan = billSettlementPlan(shares, payers);
          for (const id of ids) {
            const share = shares.find((s) => s.participantId === id)?.totalMinor ?? 0;
            const paid = payers.find((p) => p.participantId === id)?.amountPaidMinor ?? 0;
            const expense = share + (plan.payerDifference.get(id) ?? 0);
            const receivables = plan.obligations.filter((o) => o.toId === id).map((o) => ({ counterparty: { userId: o.fromId }, amountMinor: o.amountMinor }));
            const payables = plan.obligations.filter((o) => o.fromId === id).map((o) => ({ counterparty: { userId: o.toId }, amountMinor: o.amountMinor }));
            if (expense === 0 && paid === 0 && receivables.length === 0 && payables.length === 0) continue;
            const e = billPublishedEntry({ userId: id, bill, expenseMinor: expense, paid: paid > 0 ? { accountId: `${id}-acct`, amountMinor: paid } : null, receivables, payables });
            expect(isBalanced(e.lines)).toBe(true);
          }
        },
      ),
      { numRuns: 300 },
    );
  });
});

describe('personal postings', () => {
  it('expense, transfer, opening balance and adjustments balance and never touch income', () => {
    const base = { userId: 'u', currency: 'IDR', occurredAt: '2026-09-28T00:00:00.000Z' };
    const entries = [
      openingBalanceEntry({ ...base, accountId: 'bca', balanceMinor: rupiah(1_000_000), isLiability: false }),
      expenseEntry({ ...base, description: 'Kopi', idempotencyKey: 'k1', accountId: 'bca', amountMinor: rupiah(25_000), category: { categoryCode: 'kopi_jajan' } }),
      transferEntry({ ...base, description: 'Top up', idempotencyKey: 'k2', fromAccountId: 'bca', toAccountId: 'gopay', amountMinor: rupiah(100_000), feeMinor: rupiah(1_000) }),
      balanceAdjustmentEntry({ ...base, description: 'Sesuaikan', idempotencyKey: 'k3', accountId: 'gopay', deltaMinor: -rupiah(500) }),
    ].filter((e): e is EntryDraft => e !== null);
    expect(balances(entries)).toEqual({
      'account:bca': rupiah(1_000_000 - 25_000 - 101_000),
      'account:gopay': rupiah(100_000 - 500),
      opening_balance: -rupiah(1_000_000),
      balance_adjustment: rupiah(500),
      'category:code:kopi_jajan': rupiah(25_000),
      'category:code:biaya_bank_admin': rupiah(1_000),
    });
  });

  it('liability opening balance credits the account', () => {
    const e = openingBalanceEntry({ userId: 'u', currency: 'IDR', occurredAt: '2026-09-28T00:00:00.000Z', accountId: 'card', balanceMinor: rupiah(200_000), isLiability: true });
    const card = e?.lines.find((l: LineDraft) => l.account.kind === 'account');
    expect(card?.amountMinor).toBe(-rupiah(200_000));
  });
});
