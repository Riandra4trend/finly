// Critical: publishing a bill creates obligations that sum to the shares,
// every ledger entry balances, each participant's expense equals only their
// own share, "Split tagihan ini" never double counts, and five simultaneous
// self-claims lose no updates.
import { circleMembers, circles, journalEntries, journalLines, ledgerAccounts } from '@finly/db';
import { expenseEntry, newId, rupiah } from '@finly/domain';
import type { BillDetail, BillDraftInputRaw, DebtSummary } from '@finly/validation';
import { and, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { accountBalances, postEntry } from '../../core/ledger.ts';
import { createTestApp, type TestApp, type TestUser } from '../../test/helpers.ts';

let t: TestApp;
let andi: TestUser;
let budi: TestUser;
let citra: TestUser;
let dewi: TestUser;
let andiBca: string;
let circleId: string;

beforeAll(async () => {
  t = await createTestApp();
  andi = await t.createUser({ displayName: 'Andi' });
  budi = await t.createUser({ displayName: 'Budi' });
  citra = await t.createUser({ displayName: 'Citra' });
  dewi = await t.createUser({ displayName: 'Dewi' });
  andiBca = await t.createAccount(andi.id, { subtype: 'bank', name: 'BCA' });
  circleId = newId();
  await t.database.db.insert(circles).values({ id: circleId, name: 'Nongkrong DEMO', ownerId: andi.id });
  await t.database.db.insert(circleMembers).values(
    [andi, budi, citra].map((u, i) => ({ circleId, userId: u.id, role: i === 0 ? ('owner' as const) : ('member' as const), status: 'active' as const })),
  );
});
afterAll(async () => {
  await t.close();
});

async function call<T>(user: TestUser, method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: unknown): Promise<{ status: number; body: T }> {
  const res = await t.app.inject({ method, url, headers: user.headers, ...(payload !== undefined ? { payload: payload as object } : {}) });
  return { status: res.statusCode, body: res.json() as T };
}

async function newBill(user: TestUser, body: object = { circleId }): Promise<BillDetail> {
  const created = await call<{ id: string }>(user, 'POST', '/v1/bills', body);
  expect(created.status).toBe(201);
  return (await call<BillDetail>(user, 'GET', `/v1/bills/${created.body.id}`)).body;
}

function participantOf(bill: BillDetail, user: TestUser): string {
  const p = bill.participants.find((x) => x.userId === user.id);
  if (!p) throw new Error('participant missing');
  return p.id;
}

function draftOf(bill: BillDetail, patch: Partial<BillDraftInputRaw>): BillDraftInputRaw {
  return {
    expectedVersion: bill.version,
    title: bill.title,
    occurredAt: bill.occurredAt,
    circleId: bill.circleId,
    participants: bill.participants.map((p) => ({ id: p.id, userId: p.userId, guestName: p.userId ? null : p.displayName })),
    ...patch,
  };
}

async function everyEntryBalances(): Promise<void> {
  const rows = await t.database.db
    .select({ entryId: journalLines.journalEntryId, sum: sql<string>`sum(${journalLines.amountMinor})` })
    .from(journalLines)
    .groupBy(journalLines.journalEntryId);
  expect(rows.length).toBeGreaterThan(0);
  for (const r of rows) expect(Number(r.sum)).toBe(0);
}

/** Sum of a user's expense-category lines on this bill's entries. */
async function billExpense(userId: string, billId: string): Promise<number> {
  const [row] = await t.database.db
    .select({ sum: sql<string>`coalesce(sum(${journalLines.amountMinor}), 0)` })
    .from(journalLines)
    .innerJoin(journalEntries, eq(journalEntries.id, journalLines.journalEntryId))
    .innerJoin(ledgerAccounts, eq(ledgerAccounts.id, journalLines.ledgerAccountId))
    .where(and(eq(journalLines.ownerUserId, userId), eq(journalEntries.billId, billId), eq(ledgerAccounts.type, 'expense')));
  return Number(row?.sum ?? 0);
}

describe('bills: draft, split and publish', () => {
  it('publishes a by-item bill with service, tax and a guest: obligations = shares, balanced entries, own share only', async () => {
    const bill = await newBill(andi);
    expect(bill.participants.map((p) => p.userId).sort()).toEqual([andi.id, budi.id, citra.id].sort());
    const [a, b, c] = [participantOf(bill, andi), participantOf(bill, budi), participantOf(bill, citra)];
    const guest = newId();
    const saved = await call<BillDetail>(
      andi,
      'PUT',
      `/v1/bills/${bill.id}/draft`,
      draftOf(bill, {
        title: 'Makan malam DEMO',
        merchant: 'Warung DEMO',
        participants: [
          { id: a, userId: andi.id },
          { id: b, userId: budi.id },
          { id: c, userId: citra.id },
          { id: guest, guestName: 'Dodi', guestPhone: '081100000009' },
        ],
        items: [
          { id: newId(), name: 'Nasi goreng', unitPriceMinor: rupiah(50_000), assignments: [{ participantId: a }] },
          { id: newId(), name: 'Es teh', qty: 2, unitPriceMinor: rupiah(10_000), assignments: [{ participantId: b }, { participantId: c }] },
          { id: newId(), name: 'Ayam bakar', unitPriceMinor: rupiah(60_000), assignments: [{ participantId: c }] },
          { id: newId(), name: 'Mie ayam', unitPriceMinor: rupiah(30_000), assignments: [{ participantId: guest }] },
        ],
        charges: [
          { id: newId(), kind: 'service', rateBps: 500, base: 'subtotal' },
          { id: newId(), kind: 'tax_pb1', rateBps: 1000, base: 'subtotal_service' },
        ],
        payers: [{ participantId: a, amountPaidMinor: rupiah(182_700), ledgerAccountId: andiBca }],
      }),
    );
    expect(saved.status).toBe(200);
    // 160.000 + service 8.000 + PB1 16.800 = 184.800? No: subtotal 160.000, service 5% = 8.000, PB1 10% of 168.000 = 16.800.
    const total = saved.body.split.totalMinor;
    expect(total).toBe(rupiah(184_800));
    expect(saved.body.split.shares.reduce((s, x) => s + x.totalMinor, 0)).toBe(total);

    // Payers must cover the bill.
    const short = await call<{ code: string }>(andi, 'POST', `/v1/bills/${bill.id}/publish`, { expectedVersion: saved.body.version });
    expect(short.status).toBe(422);
    expect(short.body.code).toBe('payers_sum_mismatch');
    const fixed = await call<BillDetail>(andi, 'PUT', `/v1/bills/${bill.id}/draft`, {
      ...draftOf(saved.body, {}),
      title: saved.body.title,
      merchant: saved.body.merchant,
      items: saved.body.items,
      charges: saved.body.charges,
      participants: saved.body.participants.map((p) => ({ id: p.id, userId: p.userId, guestName: p.userId ? null : p.displayName })),
      payers: [{ participantId: a, amountPaidMinor: total, ledgerAccountId: andiBca }],
    });
    expect(fixed.status).toBe(200);

    // Dewi (not a participant) cannot see it; Budi cannot edit it.
    expect((await call(dewi, 'GET', `/v1/bills/${bill.id}`)).status).toBe(404);
    expect((await call(budi, 'PUT', `/v1/bills/${bill.id}/draft`, draftOf(fixed.body, {}))).status).toBe(404);

    const published = await call<BillDetail>(andi, 'POST', `/v1/bills/${bill.id}/publish`, { expectedVersion: fixed.body.version });
    expect(published.status).toBe(200);
    const detail = published.body;
    expect(detail.status).toBe('published');

    const shareOf = (pid: string) => detail.split.shares.find((s) => s.participantId === pid)?.totalMinor ?? 0;
    // One obligation per debtor to the payer, equal to the debtor's share; they sum to total - payer's share.
    expect(detail.obligations).toHaveLength(3);
    for (const o of detail.obligations) {
      expect(o.creditorUserId).toBe(andi.id);
      expect(o.amountMinor).toBe(shareOf(o.debtorParticipantId ?? ''));
      expect(o.status).toBe('open');
    }
    expect(detail.obligations.reduce((s, o) => s + o.amountMinor, 0)).toBe(total - shareOf(a));

    await everyEntryBalances();
    expect(await billExpense(andi.id, bill.id)).toBe(shareOf(a));
    expect(await billExpense(budi.id, bill.id)).toBe(shareOf(b));
    expect(await billExpense(citra.id, bill.id)).toBe(shareOf(c));
    expect((await accountBalances(t.database.db, andi.id)).get(andiBca)).toBe(-total);

    // Beranda cards: Andi is owed the three shares, Budi owes his.
    const andiSummary = (await call<DebtSummary>(andi, 'GET', '/v1/bills/summary')).body;
    expect(andiSummary.receivable).toEqual({ totalMinor: total - shareOf(a), count: 3 });
    const budiSummary = (await call<DebtSummary>(budi, 'GET', '/v1/bills/summary')).body;
    expect(budiSummary.payable).toEqual({ totalMinor: shareOf(b), count: 1 });

    // Budi sees the bill as a participant; publishing twice is refused.
    const budiView = await call<BillDetail>(budi, 'GET', `/v1/bills/${bill.id}`);
    expect(budiView.status).toBe(200);
    expect(budiView.body.me).toMatchObject({ isPayer: false, isParticipant: true, isCreator: false });
    expect(budiView.body.participants.find((p) => p.isGuest)?.guestPhone).toBeNull();
    expect((await call(andi, 'POST', `/v1/bills/${bill.id}/publish`, { expectedVersion: detail.version })).status).toBe(409);
  });

  it('multi-payer: obligations come from nets and every user entry balances', async () => {
    const bill = await newBill(andi);
    const [a, b, c] = [participantOf(bill, andi), participantOf(bill, budi), participantOf(bill, citra)];
    const budiGopay = await t.createAccount(budi.id, { subtype: 'ewallet', name: 'GoPay' });
    const saved = await call<BillDetail>(
      andi,
      'PUT',
      `/v1/bills/${bill.id}/draft`,
      draftOf(bill, {
        title: 'Villa DEMO',
        splitMode: 'equal',
        items: [{ id: newId(), name: 'Sewa villa', unitPriceMinor: rupiah(300_000) }],
        payers: [
          { participantId: a, amountPaidMinor: rupiah(200_000), ledgerAccountId: andiBca },
          { participantId: b, amountPaidMinor: rupiah(100_000) },
        ],
      }),
    );
    expect(saved.status).toBe(200);
    const published = await call<BillDetail>(andi, 'POST', `/v1/bills/${bill.id}/publish`, { expectedVersion: saved.body.version });
    expect(published.status).toBe(200);
    // Shares 100.000 each: Andi +100.000, Budi 0, Citra -100.000 → one obligation Citra → Andi.
    expect(published.body.obligations.map((o) => [o.debtorParticipantId, o.creditorParticipantId, o.amountMinor])).toEqual([[c, a, rupiah(100_000)]]);
    // Budi's entry waits for his paying account; setting it posts a balanced entry.
    expect(published.body.payers.find((p) => p.participantId === b)?.accountPending).toBe(true);
    expect(await billExpense(budi.id, bill.id)).toBe(0);
    const set = await call<BillDetail>(budi, 'PUT', `/v1/bills/${bill.id}/paying-account`, { ledgerAccountId: budiGopay });
    expect(set.status).toBe(200);
    expect(await billExpense(budi.id, bill.id)).toBe(rupiah(100_000));
    expect((await accountBalances(t.database.db, budi.id)).get(budiGopay)).toBe(-rupiah(100_000));
    expect(await billExpense(andi.id, bill.id)).toBe(rupiah(100_000));
    expect(await billExpense(citra.id, bill.id)).toBe(rupiah(100_000));
    await everyEntryBalances();
  });

  it('blocks unassigned items unless "bagi rata sisanya", and a printed total difference until accepted', async () => {
    const bill = await newBill(andi);
    const a = participantOf(bill, andi);
    const items = [
      { id: newId(), name: 'Kopi', unitPriceMinor: rupiah(25_000), assignments: [{ participantId: a }] },
      { id: newId(), name: 'Roti', unitPriceMinor: rupiah(35_000) },
    ];
    let saved = await call<BillDetail>(andi, 'PUT', `/v1/bills/${bill.id}/draft`, draftOf(bill, { items, printedTotalMinor: rupiah(61_000) }));
    expect(saved.body.split.issues.map((i) => i.code)).toEqual(expect.arrayContaining(['unassigned_items', 'total_mismatch']));
    let res = await call<{ code: string }>(andi, 'POST', `/v1/bills/${bill.id}/publish`, { expectedVersion: saved.body.version });
    expect(res.body.code).toBe('split_not_ready');

    saved = await call<BillDetail>(andi, 'PUT', `/v1/bills/${bill.id}/draft`, draftOf(saved.body, { items, printedTotalMinor: rupiah(61_000), splitRemainderEqually: true }));
    res = await call<{ code: string }>(andi, 'POST', `/v1/bills/${bill.id}/publish`, { expectedVersion: saved.body.version });
    expect(res.body.code).toBe('total_mismatch_not_accepted');

    saved = await call<BillDetail>(
      andi,
      'PUT',
      `/v1/bills/${bill.id}/draft`,
      draftOf(saved.body, {
        items,
        printedTotalMinor: rupiah(61_000),
        splitRemainderEqually: true,
        acceptDifference: true,
        payers: [{ participantId: a, amountPaidMinor: rupiah(61_000), ledgerAccountId: andiBca }],
      }),
    );
    const published = await call<BillDetail>(andi, 'POST', `/v1/bills/${bill.id}/publish`, { expectedVersion: saved.body.version });
    expect(published.status).toBe(200);
    // Roti split three ways; the accepted Rp 1.000 difference stays with the payer.
    const shares = published.body.split.shares;
    expect(shares.reduce((s, x) => s + x.totalMinor, 0)).toBe(rupiah(60_000));
    expect(published.body.obligations.reduce((s, o) => s + o.amountMinor, 0)).toBe(rupiah(60_000) - (shares.find((s) => s.participantId === a)?.totalMinor ?? 0));
    await everyEntryBalances();
  });

  it('"Split tagihan ini" converts the source payment instead of counting it twice', async () => {
    const before = (await accountBalances(t.database.db, andi.id)).get(andiBca) ?? 0;
    const source = await postEntry(
      undefined,
      expenseEntry({
        userId: andi.id,
        currency: 'IDR',
        occurredAt: new Date().toISOString(),
        description: 'Sate DEMO',
        merchant: 'Sate DEMO',
        idempotencyKey: `test:${newId()}`,
        accountId: andiBca,
        amountMinor: 9_000_050,
        category: { categoryCode: 'makan_di_luar' },
      }),
    );
    const bill = await newBill(andi, { fromTransactionId: source.entryId });
    expect(bill.split.totalMinor).toBe(rupiah(90_000));
    expect(bill.splitMode).toBe('equal');
    expect(bill.payers[0]).toMatchObject({ amountPaidMinor: rupiah(90_000), ledgerAccountId: andiBca });
    // Same transaction again opens the same draft.
    expect((await call<{ id: string }>(andi, 'POST', '/v1/bills', { fromTransactionId: source.entryId })).body.id).toBe(bill.id);

    const saved = await call<BillDetail>(
      andi,
      'PUT',
      `/v1/bills/${bill.id}/draft`,
      draftOf(bill, {
        circleId,
        splitMode: 'equal',
        items: bill.items,
        printedTotalMinor: bill.printedTotalMinor,
        participants: [
          { id: participantOf(bill, andi), userId: andi.id },
          { id: newId(), userId: budi.id },
        ],
        payers: [{ participantId: participantOf(bill, andi), amountPaidMinor: rupiah(90_000), ledgerAccountId: andiBca }],
      }),
    );
    expect(saved.status).toBe(200);
    const published = await call<BillDetail>(andi, 'POST', `/v1/bills/${bill.id}/publish`, { expectedVersion: saved.body.version });
    expect(published.status).toBe(200);
    // The account moved by the captured amount exactly once; Andi's expense is his half plus the 50 sen.
    expect((await accountBalances(t.database.db, andi.id)).get(andiBca)).toBe(before - 9_000_050);
    expect(await billExpense(andi.id, bill.id)).toBe(rupiah(45_000) + 50);
    const [original] = await t.database.db.select().from(journalEntries).where(eq(journalEntries.id, source.entryId));
    expect(original?.status).toBe('void');
    await everyEntryBalances();
  });
});

describe('bills: self-claim', () => {
  it('five simultaneous claims lose no updates, and a stale whole-draft save gets 409', async () => {
    const friends = [];
    for (let i = 0; i < 4; i++) {
      const u = await t.createUser({ displayName: `Teman ${i + 1}` });
      await t.database.db.insert(circleMembers).values({ circleId, userId: u.id, role: 'member', status: 'active' });
      friends.push(u);
    }
    const bill = await newBill(andi, { circleId, selfClaim: true });
    const itemId = newId();
    const saved = await call<BillDetail>(
      andi,
      'PUT',
      `/v1/bills/${bill.id}/draft`,
      draftOf(bill, { selfClaim: true, items: [{ id: itemId, name: 'Pizza', unitPriceMinor: rupiah(150_000) }] }),
    );
    expect(saved.status).toBe(200);
    const claimers = [budi, citra, ...friends].slice(0, 5);
    const results = await Promise.all(claimers.map((u) => call<{ version: number }>(u, 'POST', `/v1/bills/${bill.id}/claims`, { itemId, claimed: true })));
    expect(results.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
    const after = (await call<BillDetail>(andi, 'GET', `/v1/bills/${bill.id}`)).body;
    expect(after.items[0]?.assignments).toHaveLength(5);
    expect(after.version).toBe(saved.body.version + 5);
    // Dewi is not a participant.
    expect((await call(dewi, 'POST', `/v1/bills/${bill.id}/claims`, { itemId, claimed: true })).status).toBe(404);
    // The creator's save based on the old version would drop the claims: refused.
    const stale = await call<{ code: string }>(andi, 'PUT', `/v1/bills/${bill.id}/draft`, draftOf(saved.body, { selfClaim: true, items: saved.body.items }));
    expect(stale.status).toBe(409);
    expect(stale.body.code).toBe('version_conflict');
  });
});
