// Critical: a publish-style posting through the ledger service stays balanced
// in every user's books, is idempotent, and reverses cleanly.
import { journalEntries, journalLines } from '@finly/db';
import {
  billPublishedEntry,
  billSettlementPlan,
  expenseEntry,
  participantPaysEntry,
  paymentReceivedEntry,
  rupiah,
  traktirParticipantEntry,
  traktirPayerEntry,
  UnbalancedEntryError,
  type BillRef,
  type EntryDraft,
} from '@finly/domain';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp, type TestUser } from '../test/helpers.ts';
import { accountBalances, counterpartyBalances, postEntries, postEntry, reverseEntry } from './ledger.ts';

let t: TestApp;
let andi: TestUser;
let budi: TestUser;
let citra: TestUser;
let andiBca: string;
let budiGopay: string;

beforeAll(async () => {
  t = await createTestApp();
  andi = await t.createUser({ displayName: 'Andi' });
  budi = await t.createUser({ displayName: 'Budi' });
  citra = await t.createUser({ displayName: 'Citra' });
  andiBca = await t.createAccount(andi.id, { subtype: 'bank', name: 'BCA' });
  budiGopay = await t.createAccount(budi.id, { subtype: 'ewallet', name: 'GoPay' });
});
afterAll(async () => {
  await t.close();
});

const bill: BillRef = { id: '0192a000-0000-7000-8000-00000000b111', version: 1, occurredAt: '2026-09-28T12:00:00.000Z', title: 'Makan malam DEMO', currency: 'IDR', categoryCode: 'makan_di_luar' };

async function everyEntryBalances(): Promise<void> {
  const rows = await t.database.db
    .select({ entryId: journalLines.journalEntryId, sum: sql<string>`sum(${journalLines.amountMinor})` })
    .from(journalLines)
    .groupBy(journalLines.journalEntryId);
  expect(rows.length).toBeGreaterThan(0);
  for (const r of rows) expect(Number(r.sum)).toBe(0);
}

function publishDrafts(): EntryDraft[] {
  const shares = [
    { participantId: andi.id, totalMinor: rupiah(49_665) },
    { participantId: budi.id, totalMinor: rupiah(49_665) },
    { participantId: citra.id, totalMinor: rupiah(72_765) },
  ];
  const plan = billSettlementPlan(shares, [{ participantId: andi.id, amountPaidMinor: rupiah(172_095) }]);
  return shares.map((s) => {
    const receivables = plan.obligations.filter((o) => o.toId === s.participantId).map((o) => ({ counterparty: { userId: o.fromId }, amountMinor: o.amountMinor }));
    const payables = plan.obligations.filter((o) => o.fromId === s.participantId).map((o) => ({ counterparty: { userId: o.toId }, amountMinor: o.amountMinor }));
    return billPublishedEntry({
      userId: s.participantId,
      bill,
      expenseMinor: s.totalMinor + (plan.payerDifference.get(s.participantId) ?? 0),
      paid: s.participantId === andi.id ? { accountId: andiBca, amountMinor: rupiah(172_095) } : null,
      receivables,
      payables,
    });
  });
}

describe('ledger service', () => {
  it('posts a bill publish for payer and participants in one transaction, idempotently', async () => {
    const results = await postEntries(undefined, publishDrafts());
    expect(results.every((r) => r.created)).toBe(true);
    const again = await postEntries(undefined, publishDrafts());
    expect(again.every((r) => !r.created)).toBe(true);
    expect(again.map((r) => r.entryId)).toEqual(results.map((r) => r.entryId));
    await everyEntryBalances();

    const andiBalances = await accountBalances(t.database.db, andi.id);
    expect(andiBalances.get(andiBca)).toBe(-rupiah(172_095));
    const piutang = await counterpartyBalances(t.database.db, andi.id);
    expect(piutang.map((p) => [p.linkedUserId, p.receivableMinor]).sort()).toEqual(
      [
        [budi.id, rupiah(49_665)],
        [citra.id, rupiah(72_765)],
      ].sort(),
    );
    const utang = await counterpartyBalances(t.database.db, budi.id);
    expect(utang).toEqual([expect.objectContaining({ linkedUserId: andi.id, payableMinor: rupiah(49_665), receivableMinor: 0 })]);
  });

  it('settles and forgives without creating income', async () => {
    await postEntries(undefined, [
      participantPaysEntry({
        userId: budi.id,
        creditor: { userId: andi.id },
        sourceAccountId: budiGopay,
        amountMinor: rupiah(49_665),
        currency: 'IDR',
        settlementId: '0192a000-0000-7000-8000-00000000c001',
        obligationId: '0192a000-0000-7000-8000-00000000d001',
        occurredAt: '2026-09-28T13:00:00.000Z',
      }),
      paymentReceivedEntry({
        userId: andi.id,
        debtor: { userId: budi.id },
        receivingAccountId: andiBca,
        amountMinor: rupiah(49_665),
        currency: 'IDR',
        settlementId: '0192a000-0000-7000-8000-00000000c001',
        obligationId: '0192a000-0000-7000-8000-00000000d001',
        occurredAt: '2026-09-28T13:05:00.000Z',
      }),
      traktirPayerEntry({ userId: andi.id, debtor: { userId: citra.id }, amountMinor: rupiah(72_765), currency: 'IDR', obligationId: '0192a000-0000-7000-8000-00000000d002', occurredAt: '2026-09-29T00:00:00.000Z' }),
      traktirParticipantEntry({
        userId: citra.id,
        creditor: { userId: andi.id },
        creditorName: 'Andi',
        amountMinor: rupiah(72_765),
        currency: 'IDR',
        obligationId: '0192a000-0000-7000-8000-00000000d002',
        billOccurredAt: bill.occurredAt,
        shareExpenseAccount: { kind: 'category', categoryCode: 'makan_di_luar' },
      }),
    ]);
    await everyEntryBalances();
    expect(await counterpartyBalances(t.database.db, andi.id)).toEqual([]);
    expect(await counterpartyBalances(t.database.db, budi.id)).toEqual([]);
    expect(await counterpartyBalances(t.database.db, citra.id)).toEqual([]);
    const andiBal = await accountBalances(t.database.db, andi.id);
    expect(andiBal.get(andiBca)).toBe(-rupiah(172_095) + rupiah(49_665));
    // Citra's own share was fully reversed: nothing left in her books.
    const citraBal = [...(await accountBalances(t.database.db, citra.id)).values()].filter((v) => v !== 0);
    expect(citraBal).toEqual([]);
  });

  it('reverses an entry and voids the original', async () => {
    const { entryId } = await postEntry(
      undefined,
      expenseEntry({ userId: budi.id, currency: 'IDR', occurredAt: new Date().toISOString(), description: 'Kopi', idempotencyKey: 'kopi-1', accountId: budiGopay, amountMinor: rupiah(25_000), category: { categoryCode: 'kopi_jajan' } }),
    );
    const before = (await accountBalances(t.database.db, budi.id)).get(budiGopay) ?? 0;
    const reversal = await reverseEntry(undefined, budi.id, entryId);
    expect(reversal?.created).toBe(true);
    const [original] = await t.database.db.select().from(journalEntries).where(eq(journalEntries.id, entryId));
    expect(original?.status).toBe('void');
    expect((await accountBalances(t.database.db, budi.id)).get(budiGopay)).toBe(before + rupiah(25_000));
    expect(await reverseEntry(undefined, budi.id, entryId)).toBeNull();
    await everyEntryBalances();
  });

  it('refuses unbalanced drafts and accounts of other users', async () => {
    const draft = expenseEntry({ userId: budi.id, currency: 'IDR', occurredAt: new Date().toISOString(), description: 'x', idempotencyKey: 'x-1', accountId: budiGopay, amountMinor: 100, category: { categoryCode: 'lainnya' } });
    const broken = { ...draft, lines: [draft.lines[0]!, { ...draft.lines[1]!, amountMinor: -99 }] };
    await expect(postEntry(undefined, broken)).rejects.toBeInstanceOf(UnbalancedEntryError);
    const foreign = { ...draft, idempotencyKey: 'x-2', ownerUserId: citra.id };
    await expect(postEntry(undefined, foreign)).rejects.toMatchObject({ code: 'account_not_found' });
  });
});
