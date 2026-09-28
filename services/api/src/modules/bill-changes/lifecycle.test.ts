// Critical: edits after publishing post adjustments that balance and keep
// every ledger in line with the obligations (including adjustment and refund
// obligations after someone already paid), a void reverses everything but the
// money that really moved, "Bukan tagihanku" voids only the decliner's
// entries, circle balances equal the sum of open obligations, simplification
// and "Lunasi semua" keep every member's net, and guest links expose only the
// guest's own share.
import { billParticipants, circleMembers, circles, journalEntries, journalLines, ledgerAccounts, notifications, obligations, paymentMethodCircleShares, paymentMethods, settlements } from '@finly/db';
import { newId, participantPaysEntry, paymentReceivedEntry, rupiah } from '@finly/domain';
import type { BillChangeResult, BillDetail, BillDraftInputRaw, BillLifecycle, CircleBalances, GuestBillView, SettleAll, SimplifyPreview } from '@finly/validation';
import { and, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { encryptAccountNumber } from '../../core/crypto.ts';
import { counterpartyBalances, postEntry } from '../../core/ledger.ts';
import { createTestApp, type TestApp, type TestUser } from '../../test/helpers.ts';

let t: TestApp;
let andi: TestUser;
let budi: TestUser;
let citra: TestUser;
let andiBca: string;
let budiCash: string;
let citraCash: string;
let circleId: string;

beforeAll(async () => {
  t = await createTestApp();
  andi = await t.createUser({ displayName: 'Andi' });
  budi = await t.createUser({ displayName: 'Budi' });
  citra = await t.createUser({ displayName: 'Citra' });
  andiBca = await t.createAccount(andi.id, { subtype: 'bank', name: 'BCA' });
  budiCash = await t.createAccount(budi.id);
  citraCash = await t.createAccount(citra.id);
  circleId = newId();
  await t.database.db.insert(circles).values({ id: circleId, name: 'Nongkrong DEMO', ownerId: andi.id });
  await t.database.db.insert(circleMembers).values(
    [andi, budi, citra].map((u, i) => ({ circleId, userId: u.id, role: i === 0 ? ('owner' as const) : ('member' as const), status: 'active' as const })),
  );
});
afterAll(async () => {
  await t.close();
});

async function call<T>(user: TestUser | null, method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: unknown): Promise<{ status: number; body: T }> {
  const res = await t.app.inject({ method, url, headers: user ? user.headers : {}, ...(payload !== undefined ? { payload: payload as object } : {}) });
  return { status: res.statusCode, body: res.json() as T };
}

async function getBill(user: TestUser, id: string): Promise<BillDetail> {
  const res = await call<BillDetail>(user, 'GET', `/v1/bills/${id}`);
  expect(res.status).toBe(200);
  return res.body;
}

function pid(bill: BillDetail, user: TestUser): string {
  const p = bill.participants.find((x) => x.userId === user.id);
  if (!p) throw new Error('participant missing');
  return p.id;
}

function draftOf(bill: BillDetail, patch: Partial<BillDraftInputRaw>): BillDraftInputRaw {
  return {
    expectedVersion: bill.version,
    title: bill.title,
    merchant: bill.merchant,
    occurredAt: bill.occurredAt,
    circleId: bill.circleId,
    categoryCode: bill.categoryCode,
    splitMode: bill.splitMode,
    items: bill.items.map((i) => ({ id: i.id, name: i.name, qty: i.qty, unitPriceMinor: i.unitPriceMinor, assignments: i.assignments })),
    participants: bill.participants
      .filter((p) => p.status === 'active')
      .map((p) => ({ id: p.id, userId: p.userId, guestName: p.userId ? null : p.displayName, weight: p.weight })),
    payers: bill.payers.map((p) => ({ participantId: p.participantId, amountPaidMinor: p.amountPaidMinor, ledgerAccountId: p.ledgerAccountId })),
    ...patch,
  };
}

/** A published equal split in the circle; Andi paid everything from BCA unless payers are given. */
async function publishEqual(
  title: string,
  totalRp: number,
  options: { guests?: string[]; people?: TestUser[]; creator?: TestUser; payers?: (b: BillDetail) => BillDraftInputRaw['payers'] } = {},
): Promise<BillDetail> {
  const creator = options.creator ?? andi;
  const created = await call<{ id: string }>(creator, 'POST', '/v1/bills', { circleId, title });
  expect(created.status).toBe(201);
  const bill = await getBill(creator, created.body.id);
  const guests = (options.guests ?? []).map((name) => ({ id: newId(), guestName: name, guestPhone: '081100000009' }));
  const people = options.people ? bill.participants.filter((p) => options.people?.some((u) => u.id === p.userId)) : bill.participants;
  const participants = [...people.map((p) => ({ id: p.id, userId: p.userId })), ...guests];
  const base = { ...bill, participants: [] } as unknown as BillDetail;
  const withPeople = draftOf(base, { participants });
  const payers = options.payers ? options.payers(bill) : [{ participantId: pid(bill, andi), amountPaidMinor: rupiah(totalRp), ledgerAccountId: andiBca }];
  const saved = await call<BillDetail>(creator, 'PUT', `/v1/bills/${bill.id}/draft`, {
    ...withPeople,
    title,
    splitMode: 'equal',
    items: [{ id: newId(), name: title, unitPriceMinor: rupiah(totalRp) }],
    payers,
  });
  expect(saved.status).toBe(200);
  const published = await call<BillDetail>(creator, 'POST', `/v1/bills/${bill.id}/publish`, { expectedVersion: saved.body.version });
  expect(published.status).toBe(200);
  return published.body;
}

/** As the settlement stream does: the debtor pays (row 3), the payer confirms (row 4). */
async function payAndConfirm(obligationId: string, debtor: TestUser, debtorAccount: string, creditor: TestUser, creditorAccount: string): Promise<void> {
  const [o] = await t.database.db.select().from(obligations).where(eq(obligations.id, obligationId));
  if (!o) throw new Error('obligation missing');
  const [s] = await t.database.db
    .insert(settlements)
    .values({ obligationId, amountMinor: o.amountMinor, method: 'bank_transfer', status: 'confirmed', occurredAt: new Date(), markedBy: debtor.id, markedAt: new Date(), confirmedBy: creditor.id, confirmedAt: new Date() })
    .returning();
  if (!s) throw new Error('settlement insert failed');
  const at = new Date().toISOString();
  await postEntry(undefined, participantPaysEntry({ userId: debtor.id, creditor: { userId: creditor.id }, sourceAccountId: debtorAccount, amountMinor: o.amountMinor, currency: 'IDR', settlementId: s.id, obligationId, billId: o.billId, occurredAt: at }));
  await postEntry(undefined, paymentReceivedEntry({ userId: creditor.id, debtor: { userId: debtor.id }, receivingAccountId: creditorAccount, amountMinor: o.amountMinor, currency: 'IDR', settlementId: s.id, obligationId, billId: o.billId, occurredAt: at }));
  await t.database.db.update(obligations).set({ status: 'confirmed' }).where(eq(obligations.id, obligationId));
}

/** Pays and confirms every open obligation between users in the circle (as the settlement stream would). */
async function settleEverythingOpen(): Promise<void> {
  const accountOf = new Map([
    [andi.id, andiBca],
    [budi.id, budiCash],
    [citra.id, citraCash],
  ]);
  const byId = new Map([andi, budi, citra].map((u) => [u.id, u]));
  const open = await t.database.db.select().from(obligations).where(and(eq(obligations.circleId, circleId), eq(obligations.status, 'open')));
  for (const o of open) {
    const debtor = o.debtorUserId ? byId.get(o.debtorUserId) : undefined;
    const creditor = byId.get(o.creditorUserId);
    if (!debtor || !creditor) continue;
    await payAndConfirm(o.id, debtor, accountOf.get(debtor.id) ?? '', creditor, accountOf.get(creditor.id) ?? '');
  }
}

async function everyEntryBalances(): Promise<void> {
  const rows = await t.database.db
    .select({ entryId: journalLines.journalEntryId, sum: sql<string>`sum(${journalLines.amountMinor})` })
    .from(journalLines)
    .groupBy(journalLines.journalEntryId);
  for (const r of rows) expect(Number(r.sum)).toBe(0);
}

/** A user's expense on one bill (sum of their expense-category lines on bill-linked entries). */
async function billExpense(userId: string, billId: string): Promise<number> {
  const [row] = await t.database.db
    .select({ sum: sql<string>`coalesce(sum(${journalLines.amountMinor}), 0)` })
    .from(journalLines)
    .innerJoin(journalEntries, eq(journalEntries.id, journalLines.journalEntryId))
    .innerJoin(ledgerAccounts, eq(ledgerAccounts.id, journalLines.ledgerAccountId))
    .where(and(eq(journalLines.ownerUserId, userId), eq(journalEntries.billId, billId), eq(ledgerAccounts.type, 'expense')));
  return Number(row?.sum ?? 0);
}

/**
 * DATA_MODEL reconciliation check: per user and counterparty, Rcv + Pay equals
 * obligations owed to them (open, marked, disputed) minus obligations they owe (open, disputed).
 */
async function ledgerMatchesObligations(users: TestUser[]): Promise<void> {
  const rows = await t.database.db.select().from(obligations);
  for (const u of users) {
    const books = await counterpartyBalances(t.database.db, u.id);
    for (const other of users) {
      if (other.id === u.id) continue;
      const cp = books.find((b) => b.linkedUserId === other.id);
      const ledger = (cp?.receivableMinor ?? 0) - (cp?.payableMinor ?? 0);
      const owedToMe = rows
        .filter((o) => o.creditorUserId === u.id && o.debtorUserId === other.id && ['open', 'marked_paid', 'disputed'].includes(o.status))
        .reduce((a, o) => a + o.amountMinor, 0);
      const iOwe = rows
        .filter((o) => o.debtorUserId === u.id && o.creditorUserId === other.id && ['open', 'disputed'].includes(o.status))
        .reduce((a, o) => a + o.amountMinor, 0);
      expect({ user: u.id, other: other.id, net: ledger }).toEqual({ user: u.id, other: other.id, net: owedToMe - iOwe });
    }
  }
}

async function circleBalanceMatchesObligations(): Promise<CircleBalances> {
  const res = await call<CircleBalances>(budi, 'GET', `/v1/circles/${circleId}/balances`);
  expect(res.status).toBe(200);
  const rows = (await t.database.db.select().from(obligations).where(eq(obligations.circleId, circleId))).filter((o) => o.status === 'open' || o.status === 'disputed');
  const nets = new Map<string, number>();
  for (const o of rows) {
    const debtor = o.debtorUserId ? `user:${o.debtorUserId}` : `guest:${o.debtorParticipantId}`;
    nets.set(debtor, (nets.get(debtor) ?? 0) - o.amountMinor);
    nets.set(`user:${o.creditorUserId}`, (nets.get(`user:${o.creditorUserId}`) ?? 0) + o.amountMinor);
  }
  for (const p of res.body.parties) expect({ key: p.key, net: p.netMinor }).toEqual({ key: p.key, net: nets.get(p.key) ?? 0 });
  expect(res.body.parties.reduce((a, p) => a + p.netMinor, 0)).toBe(0);
  expect(res.body.openTotalMinor).toBe(rows.reduce((a, o) => a + o.amountMinor, 0));
  // Who owes whom nets to the same positions.
  const fromDebts = new Map<string, number>();
  for (const d of res.body.debts) {
    fromDebts.set(d.fromKey, (fromDebts.get(d.fromKey) ?? 0) - d.amountMinor);
    fromDebts.set(d.toKey, (fromDebts.get(d.toKey) ?? 0) + d.amountMinor);
  }
  for (const p of res.body.parties) expect(fromDebts.get(p.key) ?? 0).toBe(p.netMinor);
  return res.body;
}

describe('edits after publishing', () => {
  it('recalculates, posts only the differences, and adds an adjustment obligation for someone who already paid', async () => {
    const bill = await publishEqual('Sate DEMO', 90_000);
    const [a, b, c] = [pid(bill, andi), pid(bill, budi), pid(bill, citra)];
    const budiDebt = bill.obligations.find((o) => o.debtorParticipantId === b);
    const citraDebt = bill.obligations.find((o) => o.debtorParticipantId === c);
    if (!budiDebt || !citraDebt) throw new Error('obligations missing');
    await payAndConfirm(budiDebt.id, budi, budiCash, andi, andiBca);
    const entriesBefore = (await t.database.db.select({ id: journalEntries.id }).from(journalEntries)).length;

    // Budi cannot edit; a stale version is refused.
    const current = await getBill(andi, bill.id);
    const up = draftOf(current, { items: [{ id: current.items[0]?.id ?? newId(), name: 'Sate DEMO', unitPriceMinor: rupiah(120_000) }], payers: [{ participantId: a, amountPaidMinor: rupiah(120_000), ledgerAccountId: andiBca }] });
    expect((await call(budi, 'POST', `/v1/bills/${bill.id}/edit`, { reason: 'Tambah porsi', draft: up })).status).toBe(403);
    expect((await call<{ code: string }>(andi, 'POST', `/v1/bills/${bill.id}/edit`, { reason: 'Tambah porsi', draft: { ...up, expectedVersion: 1 } })).body.code).toBe('version_conflict');

    const edited = await call<BillChangeResult>(andi, 'POST', `/v1/bills/${bill.id}/edit`, { reason: 'Tambah porsi', draft: up });
    expect(edited.status).toBe(200);
    expect(edited.body.publishedVersion).toBe(2);
    const after = await getBill(andi, bill.id);
    expect(after.split.shares.map((s) => s.totalMinor)).toEqual([rupiah(40_000), rupiah(40_000), rupiah(40_000)]);
    const live = after.obligations.filter((o) => o.status !== 'cancelled');
    // Budi's paid 30.000 stands; a 10.000 adjustment carries the difference. Citra's open obligation is reissued at 40.000.
    expect(live.filter((o) => o.debtorParticipantId === b).map((o) => [o.kind, o.status, o.amountMinor]).sort()).toEqual(
      [
        ['bill_adjustment', 'open', rupiah(10_000)],
        ['bill_share', 'confirmed', rupiah(30_000)],
      ].sort(),
    );
    expect(live.filter((o) => o.debtorParticipantId === c).map((o) => [o.kind, o.status, o.amountMinor])).toEqual([['bill_share', 'open', rupiah(40_000)]]);
    // One adjustment per affected user, never an edit of posted lines.
    const adjustments = await t.database.db.select().from(journalEntries).where(and(eq(journalEntries.billId, bill.id), eq(journalEntries.kind, 'adjustment')));
    expect(adjustments.map((e) => e.ownerUserId).sort()).toEqual([andi.id, budi.id, citra.id].sort());
    expect((await t.database.db.select({ id: journalEntries.id }).from(journalEntries)).length).toBe(entriesBefore + 3);
    for (const u of [andi, budi, citra]) expect(await billExpense(u.id, bill.id)).toBe(rupiah(40_000));
    await everyEntryBalances();
    await ledgerMatchesObligations([andi, budi, citra]);
    // The people affected are notified; the version history keeps the reason.
    const notes = await t.database.db.select().from(notifications).where(eq(notifications.type, 'bill.edited'));
    expect(notes.map((n) => n.userId).sort()).toEqual([budi.id, citra.id].sort());
    const lifecycle = await call<BillLifecycle>(budi, 'GET', `/v1/bills/${bill.id}/lifecycle`);
    expect(lifecycle.body.versions.map((v) => [v.version, v.reason])).toEqual([
      [2, 'Tambah porsi'],
      [1, 'published'],
    ]);

    // Down to 60.000: Budi paid 30.000 but owes 20.000, so Andi owes him a 10.000 refund.
    const cur2 = await getBill(andi, bill.id);
    const down = draftOf(cur2, { items: [{ id: cur2.items[0]?.id ?? newId(), name: 'Sate DEMO', unitPriceMinor: rupiah(60_000) }], payers: [{ participantId: a, amountPaidMinor: rupiah(60_000), ledgerAccountId: andiBca }] });
    const edited2 = await call<BillChangeResult>(andi, 'POST', `/v1/bills/${bill.id}/edit`, { reason: 'Salah hitung', draft: down });
    expect(edited2.status).toBe(200);
    const final = await getBill(andi, bill.id);
    const refund = final.obligations.find((o) => o.status === 'open' && o.creditorUserId === budi.id);
    expect(refund).toMatchObject({ kind: 'bill_adjustment', debtorUserId: andi.id, amountMinor: rupiah(10_000) });
    expect(final.obligations.filter((o) => o.status === 'open' && o.debtorParticipantId === c).map((o) => o.amountMinor)).toEqual([rupiah(20_000)]);
    for (const u of [andi, budi, citra]) expect(await billExpense(u.id, bill.id)).toBe(rupiah(20_000));
    await everyEntryBalances();
    await ledgerMatchesObligations([andi, budi, citra]);
    await circleBalanceMatchesObligations();
  });

  it('multi-payer: each payer posts what they paid, obligations follow the plan, and an edit keeps everything balanced', async () => {
    const bill = await publishEqual('Karaoke DEMO', 150_000, {
      payers: (b) => [
        { participantId: pid(b, andi), amountPaidMinor: rupiah(100_000), ledgerAccountId: andiBca },
        { participantId: pid(b, budi), amountPaidMinor: rupiah(50_000) },
      ],
    });
    // Budi's paying account is chosen by Budi himself.
    expect((await call(budi, 'PUT', `/v1/bills/${bill.id}/paying-account`, { ledgerAccountId: budiCash })).status).toBe(200);
    const published = await getBill(andi, bill.id);
    // Shares 50.000 each: Andi is owed 50.000 by Citra; Budi is even.
    expect(published.obligations.map((o) => [o.debtorUserId, o.creditorUserId, o.amountMinor])).toEqual([[citra.id, andi.id, rupiah(50_000)]]);
    await ledgerMatchesObligations([andi, budi, citra]);

    const edit = draftOf(published, {
      items: [{ id: published.items[0]?.id ?? newId(), name: 'Karaoke DEMO', unitPriceMinor: rupiah(180_000) }],
      payers: [
        { participantId: pid(published, andi), amountPaidMinor: rupiah(100_000), ledgerAccountId: andiBca },
        { participantId: pid(published, budi), amountPaidMinor: rupiah(80_000) },
      ],
    });
    expect((await call(andi, 'POST', `/v1/bills/${bill.id}/edit`, { reason: 'Budi tambah bayar', draft: edit })).status).toBe(200);
    const after = await getBill(andi, bill.id);
    const open = after.obligations.filter((o) => o.status === 'open');
    // Shares 60.000: Citra owes 60.000 in total, split between Andi (+40.000) and Budi (+20.000).
    expect(open.reduce((a, o) => a + o.amountMinor, 0)).toBe(rupiah(60_000));
    expect(open.every((o) => o.debtorUserId === citra.id)).toBe(true);
    for (const u of [andi, budi, citra]) expect(await billExpense(u.id, bill.id)).toBe(rupiah(60_000));
    await everyEntryBalances();
    await ledgerMatchesObligations([andi, budi, citra]);
  });
});

describe('edits that move the date', () => {
  it('reverses the old entries and posts the new version at the new date, still balanced', async () => {
    const bill = await publishEqual('Martabak DEMO', 90_000);
    const current = await getBill(andi, bill.id);
    const newDate = new Date(Date.parse(current.occurredAt) - 3 * 86_400_000).toISOString();
    const res = await call<BillChangeResult>(andi, 'POST', `/v1/bills/${bill.id}/edit`, { reason: 'Tanggal salah', draft: draftOf(current, { occurredAt: newDate }) });
    expect(res.status).toBe(200);
    for (const u of [andi, budi, citra]) expect(await billExpense(u.id, bill.id)).toBe(rupiah(30_000));
    // Every entry still counted for the bill is dated at the new date.
    const live = await t.database.db
      .select()
      .from(journalEntries)
      .where(and(eq(journalEntries.billId, bill.id), eq(journalEntries.status, 'posted'), eq(journalEntries.kind, 'adjustment')));
    expect(live.length).toBe(3);
    for (const e of live) expect(e.occurredAt.toISOString()).toBe(newDate);
    await everyEntryBalances();
    await ledgerMatchesObligations([andi, budi, citra]);
  });
});

describe('declines and voids', () => {
  it('"Bukan tagihanku" notifies the creator, voids only the decliner, and the next version reallocates', async () => {
    const bill = await publishEqual('Kopi DEMO', 60_000);
    const c = pid(bill, citra);
    expect((await call<{ code: string }>(andi, 'POST', `/v1/bills/${bill.id}/decline`, {})).body.code).toBe('creator_cannot_decline');
    const declined = await call<BillChangeResult>(citra, 'POST', `/v1/bills/${bill.id}/decline`, { reason: 'Aku tidak ikut' });
    expect(declined.status).toBe(200);
    expect(await billExpense(citra.id, bill.id)).toBe(0);
    expect(await billExpense(budi.id, bill.id)).toBe(rupiah(20_000));
    const [o] = await t.database.db.select().from(obligations).where(and(eq(obligations.billId, bill.id), eq(obligations.debtorParticipantId, c)));
    expect(o).toMatchObject({ status: 'cancelled', cancelReason: 'declined' });
    const [note] = await t.database.db.select().from(notifications).where(and(eq(notifications.userId, andi.id), eq(notifications.type, 'bill.declined')));
    expect(note?.title).toContain('menolak');
    expect((await call<{ code: string }>(citra, 'POST', `/v1/bills/${bill.id}/decline`, {})).body.code).toBe('already_declined');
    const life = await call<BillLifecycle>(andi, 'GET', `/v1/bills/${bill.id}/lifecycle`);
    expect(life.body.declined).toEqual([expect.objectContaining({ participantId: c, reason: 'Aku tidak ikut' })]);
    await everyEntryBalances();

    // The creator republishes without Citra: Andi and Budi 30.000 each; Andi's receivable from Citra is gone.
    const current = await getBill(andi, bill.id);
    const edit = draftOf(current, {});
    expect(edit.participants?.some((p) => p.id === c)).toBe(false);
    expect((await call(andi, 'POST', `/v1/bills/${bill.id}/edit`, { reason: 'Citra tidak ikut', draft: edit })).status).toBe(200);
    expect(await billExpense(andi.id, bill.id)).toBe(rupiah(30_000));
    expect(await billExpense(budi.id, bill.id)).toBe(rupiah(30_000));
    expect(await billExpense(citra.id, bill.id)).toBe(0);
    await everyEntryBalances();
    await ledgerMatchesObligations([andi, budi, citra]);
  });

  it('a void reverses every bill entry, keeps the payer’s payment, and refunds what was already paid', async () => {
    const bill = await publishEqual('Bakso DEMO', 90_000);
    const budiDebt = bill.obligations.find((o) => o.debtorUserId === budi.id);
    if (!budiDebt) throw new Error('obligation missing');
    await payAndConfirm(budiDebt.id, budi, budiCash, andi, andiBca);
    expect((await call(budi, 'POST', `/v1/bills/${bill.id}/void`, { reason: 'Batal' })).status).toBe(403);
    const voided = await call<BillChangeResult>(andi, 'POST', `/v1/bills/${bill.id}/void`, { reason: 'Salah circle' });
    expect(voided.status).toBe(200);
    expect(voided.body.status).toBe('void');
    // Participants spent nothing; the payer keeps the whole payment as their own cost.
    expect(await billExpense(budi.id, bill.id)).toBe(0);
    expect(await billExpense(citra.id, bill.id)).toBe(0);
    expect(await billExpense(andi.id, bill.id)).toBe(rupiah(90_000));
    const rows = await t.database.db.select().from(obligations).where(eq(obligations.billId, bill.id));
    expect(rows.filter((o) => o.status === 'open').map((o) => [o.kind, o.debtorUserId, o.creditorUserId, o.amountMinor])).toEqual([['bill_adjustment', andi.id, budi.id, rupiah(30_000)]]);
    expect(rows.find((o) => o.debtorUserId === citra.id && o.kind === 'bill_share')).toMatchObject({ status: 'cancelled', cancelReason: 'voided' });
    // Every counted bill entry is void (reversed); only settlement entries and the kept payment remain.
    const counted = await t.database.db
      .select()
      .from(journalEntries)
      .where(and(eq(journalEntries.billId, bill.id), eq(journalEntries.status, 'posted'), eq(journalEntries.kind, 'standard')));
    expect(counted.every((e) => e.source === 'settlement' || e.idempotencyKey.startsWith('bill.voided:'))).toBe(true);
    await everyEntryBalances();
    await ledgerMatchesObligations([andi, budi, citra]);
    expect((await call<{ code: string }>(andi, 'POST', `/v1/bills/${bill.id}/edit`, { reason: 'Coba lagi', draft: draftOf(await getBill(andi, bill.id), {}) })).body.code).toBe('bill_void');
  });
});

describe('circle balances, simplification and "Lunasi semua"', () => {
  it('simplifies with a preview that keeps every net, and moves the ledgers to match', async () => {
    // Settle what earlier tests left open, so this test controls every open obligation.
    await settleEverythingOpen();
    // A chain: Budi owes Andi 30.000 (Andi paid), Citra owes Budi 30.000 (Budi paid).
    // Netting pairs needs two transfers; simplified, Citra pays Andi once and Budi is out.
    await publishEqual('Mie DEMO', 60_000, { people: [andi, budi] });
    await publishEqual('Es DEMO', 60_000, {
      creator: budi,
      people: [budi, citra],
      payers: (b) => [{ participantId: pid(b, budi), amountPaidMinor: rupiah(60_000), ledgerAccountId: budiCash }],
    });
    await circleBalanceMatchesObligations();

    let preview = await call<SimplifyPreview>(andi, 'GET', `/v1/circles/${circleId}/simplify`);
    expect(preview.body.enabled).toBe(false);
    expect((await call<{ code: string }>(andi, 'POST', `/v1/circles/${circleId}/simplify`, { stateHash: preview.body.stateHash })).body.code).toBe('simplify_disabled');
    await t.database.db.update(circles).set({ settings: sql`jsonb_set(${circles.settings}, '{simplifyDebts}', 'true')` }).where(eq(circles.id, circleId));
    preview = await call<SimplifyPreview>(andi, 'GET', `/v1/circles/${circleId}/simplify`);
    expect(preview.body.improves).toBe(true);
    expect(preview.body.after.length).toBeLessThan(preview.body.before.length);
    for (const n of preview.body.nets) expect(n.afterMinor).toBe(n.beforeMinor);
    expect((await call<{ code: string }>(andi, 'POST', `/v1/circles/${circleId}/simplify`, { stateHash: 'stale' })).body.code).toBe('balances_changed');

    const before = await circleBalanceMatchesObligations();
    const applied = await call<{ createdCount: number }>(citra, 'POST', `/v1/circles/${circleId}/simplify`, { stateHash: preview.body.stateHash });
    expect(applied.status).toBe(200);
    const afterBalances = await circleBalanceMatchesObligations();
    for (const p of before.parties) expect(afterBalances.parties.find((x) => x.key === p.key)?.netMinor ?? 0).toBe(p.netMinor);
    expect(afterBalances.debts.length).toBeLessThan(before.debts.length);
    await everyEntryBalances();
    await ledgerMatchesObligations([andi, budi, citra]);
  });

  it('"Lunasi semua" consolidates a pair into one obligation to pay', async () => {
    await settleEverythingOpen();
    await publishEqual('Nasi DEMO', 90_000); // Budi owes Andi 30.000
    const other = await publishEqual('Teh DEMO', 30_000, { payers: (b) => [{ participantId: pid(b, budi), amountPaidMinor: rupiah(30_000) }] }); // Andi owes Budi 10.000
    expect((await call(budi, 'PUT', `/v1/bills/${other.id}/paying-account`, { ledgerAccountId: budiCash })).status).toBe(200);
    const list = await call<SettleAll>(budi, 'GET', `/v1/circles/${circleId}/settle-all`);
    const toAndi = list.body.items.find((i) => i.counterparty.userId === andi.id);
    expect(toAndi).toMatchObject({ direction: 'pay', amountMinor: rupiah(20_000), obligationId: null });
    expect(toAndi?.obligationIds.length).toBe(2);
    const prepared = await call<{ obligationId: string; settled: boolean }>(budi, 'POST', `/v1/circles/${circleId}/settle-all/prepare`, { counterpartyUserId: andi.id });
    expect(prepared.status).toBe(200);
    const [o] = await t.database.db.select().from(obligations).where(eq(obligations.id, prepared.body.obligationId));
    expect(o).toMatchObject({ kind: 'simplified', debtorUserId: budi.id, creditorUserId: andi.id, amountMinor: rupiah(20_000), status: 'open' });
    // A second call finds the single obligation.
    const again = await call<{ obligationId: string }>(budi, 'POST', `/v1/circles/${circleId}/settle-all/prepare`, { counterpartyUserId: andi.id });
    expect(again.body.obligationId).toBe(prepared.body.obligationId);
    await everyEntryBalances();
    await ledgerMatchesObligations([andi, budi, citra]);
    await circleBalanceMatchesObligations();
  });

  it('shows a member who left with open balances as "Sudah keluar"', async () => {
    const bill = await publishEqual('Roti DEMO', 30_000);
    await t.database.db.update(circleMembers).set({ status: 'left', leftAt: new Date() }).where(and(eq(circleMembers.circleId, circleId), eq(circleMembers.userId, citra.id)));
    const life = await call<BillLifecycle>(andi, 'GET', `/v1/bills/${bill.id}/lifecycle`);
    expect(life.body.leftMembers.map((m) => [m.userId, m.outstandingMinor])).toEqual([[citra.id, rupiah(10_000)]]);
    const balances = await circleBalanceMatchesObligations();
    expect(balances.parties.find((p) => p.userId === citra.id)?.kind).toBe('left');
    await t.database.db.update(circleMembers).set({ status: 'active', leftAt: null }).where(and(eq(circleMembers.circleId, circleId), eq(circleMembers.userId, citra.id)));
  });
});

describe('guests', () => {
  it('a guest link shows only the guest’s share and masked details, marks paid, and can be revoked', async () => {
    // Andi shares BCA with the circle (masked on the guest page).
    const methodId = newId();
    await t.database.db.insert(paymentMethods).values({
      id: methodId,
      ownerUserId: andi.id,
      kind: 'bank_account',
      label: 'BCA utama',
      holderName: 'Andi Wijaya',
      accountNumberEnc: encryptAccountNumber(methodId, '1234567890'),
      accountLast4: '7890',
    });
    await t.database.db.insert(paymentMethodCircleShares).values({ paymentMethodId: methodId, circleId, sharedBy: andi.id });
    const bill = await publishEqual('Pecel DEMO', 80_000, { guests: ['Dodi'] });
    const guest = bill.participants.find((p) => p.isGuest);
    if (!guest) throw new Error('guest missing');
    // The phone is encrypted at rest and only the creator reads it.
    const [row] = await t.database.db.select().from(billParticipants).where(eq(billParticipants.id, guest.id));
    expect(row?.guestPhone?.startsWith('v1.')).toBe(true);
    expect((await getBill(andi, bill.id)).participants.find((p) => p.id === guest.id)?.guestPhone).toBe('+6281100000009');
    expect((await getBill(budi, bill.id)).participants.find((p) => p.id === guest.id)?.guestPhone).toBeNull();

    expect((await call(budi, 'POST', `/v1/bills/${bill.id}/guests/${guest.id}/link`)).status).toBe(403);
    const link = await call<{ url: string; token: string }>(andi, 'POST', `/v1/bills/${bill.id}/guests/${guest.id}/link`);
    expect(link.status).toBe(201);
    expect(link.body.url).toMatch(/\/g\/[A-Za-z0-9_-]{40,}$/);

    const view = await call<GuestBillView>(null, 'GET', `/v1/guest/${link.body.token}`);
    expect(view.status).toBe(200);
    expect(view.body.guest.name).toBe('Dodi');
    expect(view.body.share?.totalMinor).toBe(rupiah(20_000));
    expect(view.body.obligations.map((o) => [o.amountMinor, o.status, o.creditor.displayName])).toEqual([[rupiah(20_000), 'open', 'Andi']]);
    expect(view.body.obligations[0]?.paymentMethods).toEqual([expect.objectContaining({ masked: expect.stringContaining('7890'), holderName: 'A. W.' })]);
    const raw = JSON.stringify(view.body);
    expect(raw).not.toContain('1234567890');
    expect(raw).not.toContain('81100000009');
    expect(raw).not.toContain('Budi');

    const paid = await call<GuestBillView>(null, 'POST', `/v1/guest/${link.body.token}/mark-paid`, {});
    expect(paid.status).toBe(200);
    expect(paid.body.obligations[0]?.status).toBe('marked_paid');
    const [note] = await t.database.db
      .select()
      .from(notifications)
      .where(and(eq(notifications.userId, andi.id), eq(notifications.type, 'settlement.marked')));
    expect(note?.title).toContain('Dodi');

    // "Bagikan info rekening" needs step-up and returns only the caller's own details.
    expect((await call(andi, 'POST', '/v1/payment-info/share', {})).status).toBe(403);
    const shared = await t.app.inject({ method: 'POST', url: '/v1/payment-info/share', headers: await t.stepUpHeaders(andi), payload: {} });
    expect(shared.statusCode).toBe(200);
    expect(shared.json()).toEqual({ items: [expect.objectContaining({ accountNumber: '1234567890', holderName: 'Andi Wijaya' })] });

    // A new link replaces the old one; revoked and unknown tokens are 404.
    const second = await call<{ token: string }>(andi, 'POST', `/v1/bills/${bill.id}/guests/${guest.id}/link`);
    expect((await call(null, 'GET', `/v1/guest/${link.body.token}`)).status).toBe(404);
    expect((await call(andi, 'DELETE', `/v1/bills/${bill.id}/guests/${guest.id}/link`)).status).toBe(200);
    expect((await call(null, 'GET', `/v1/guest/${second.body.token}`)).status).toBe(404);
    expect((await call(null, 'GET', `/v1/guest/${'x'.repeat(43)}`)).status).toBe(404);
  });
});
