// Critical tests for the settlement stream:
//  1. payment-method visibility: a non-member never receives unmasked details
//     from any endpoint or socket event; revocation is immediate; reveal needs step-up;
//  2. settlement postings balance (mark paid, confirm, confirm first, reject, cash);
//  3. Traktir posts on both sides;
//  4. nudge limits (12 hours, quiet hours) and scheduled reminders.
// All names and numbers are DEMO data.
import {
  billItems,
  billParticipants,
  bills,
  billShares,
  captureCandidates,
  captureLinks,
  circleMembers,
  circles,
  journalEntries,
  journalLines,
  ledgerAccounts,
  obligations,
  registryEntries,
} from '@finly/db';
import { billPublishedEntry, newId, type BillRef } from '@finly/domain';
import type { ObligationDetail } from '@finly/validation';
import { and, eq, sql } from 'drizzle-orm';
import { io as connect, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { accountBalance, counterpartyBalances, postEntry } from '../../core/ledger.ts';
import { createTestApp, type TestApp, type TestUser } from '../../test/helpers.ts';
import { suggestSettlementMatch } from '../../core/settlement-match.ts';
import { runReminders } from '../reminders/index.ts';
import { nudge } from './actions.ts';

const NUMBER = '1234567890';
const SHARE = 4_427_500; // Rp 44.275

let t: TestApp;
let baseUrl: string;
let andi: TestUser;
let budi: TestUser;
let citra: TestUser;
let dewi: TestUser;
let circleId: string;
let bcaId: string;
let andiBank: string;
let budiBank: string;
let citraCash: string;
let methodId: string;

async function inject(user: TestUser, method: 'GET' | 'POST' | 'PUT' | 'PATCH', url: string, payload?: unknown, stepUp = false) {
  const headers = stepUp ? await t.stepUpHeaders(user) : user.headers;
  const res = await t.app.inject({ method, url, headers, ...(payload === undefined ? {} : { payload: payload as object }) });
  return { status: res.statusCode, body: res.body, json: () => res.json() as Record<string, unknown> };
}

/** A published bill in the circle: Andi paid everything; each debtor owes SHARE. */
async function publishBill(debtors: TestUser[], options: { guest?: boolean; title?: string } = {}) {
  const db = t.database.db;
  const billId = newId();
  const occurredAt = new Date(Date.now() - 60_000);
  const count = debtors.length + 1 + (options.guest ? 1 : 0);
  await db.insert(bills).values({
    id: billId,
    circleId,
    creatorId: andi.id,
    title: options.title ?? 'Makan DEMO',
    occurredAt,
    status: 'published',
    publishedVersion: 1,
    totalMinor: SHARE * count,
    publishedAt: occurredAt,
  });
  const itemId = newId();
  await db.insert(billItems).values({ id: itemId, billId, position: 0, name: 'Nasi goreng DEMO', unitPriceMinor: SHARE * count });
  const andiP = newId();
  await db.insert(billParticipants).values({ id: andiP, billId, position: 0, userId: andi.id });
  const ref: BillRef = { id: billId, version: 1, occurredAt: occurredAt.toISOString(), title: options.title ?? 'Makan DEMO', currency: 'IDR', categoryCode: 'makan_di_luar' };
  const obligationIds: string[] = [];
  const receivables = [];
  for (const [i, d] of debtors.entries()) {
    const pid = newId();
    await db.insert(billParticipants).values({ id: pid, billId, position: i + 1, userId: d.id });
    await db.insert(billShares).values({
      billId,
      version: 1,
      participantId: pid,
      itemsSubtotalMinor: SHARE,
      discountMinor: 0,
      chargesMinor: 0,
      roundingMinor: 0,
      totalMinor: SHARE,
      breakdown: {
        participantId: pid,
        itemsSubtotalMinor: SHARE,
        discountMinor: 0,
        chargesMinor: 0,
        charges: [],
        items: [{ itemId, name: 'Nasi goreng DEMO', amountMinor: SHARE, weight: 1, totalWeight: count }],
        roundingMinor: 0,
        totalMinor: SHARE,
      },
    });
    const [ob] = await db
      .insert(obligations)
      .values({ billId, circleId, debtorParticipantId: pid, debtorUserId: d.id, creditorUserId: andi.id, creditorParticipantId: andiP, amountMinor: SHARE, billVersion: 1 })
      .returning({ id: obligations.id });
    obligationIds.push(ob!.id);
    receivables.push({ counterparty: { userId: d.id, name: null }, amountMinor: SHARE });
    await postEntry(db, billPublishedEntry({ userId: d.id, bill: ref, expenseMinor: SHARE, payables: [{ counterparty: { userId: andi.id, name: 'Andi' }, amountMinor: SHARE }] }));
  }
  let guestObligation: string | null = null;
  if (options.guest) {
    const gid = newId();
    await db.insert(billParticipants).values({ id: gid, billId, position: 9, guestName: 'Eko Tamu' });
    const [ob] = await db
      .insert(obligations)
      .values({ billId, circleId, debtorParticipantId: gid, creditorUserId: andi.id, creditorParticipantId: andiP, amountMinor: SHARE, billVersion: 1 })
      .returning({ id: obligations.id });
    guestObligation = ob!.id;
    receivables.push({ counterparty: { guestParticipantId: gid, name: 'Eko Tamu' }, amountMinor: SHARE });
  }
  await postEntry(db, billPublishedEntry({ userId: andi.id, bill: ref, expenseMinor: SHARE, paid: { accountId: andiBank, amountMinor: SHARE * count }, receivables }));
  return { billId, obligationIds, guestObligation };
}

async function receivableFrom(ownerId: string, debtorId: string): Promise<number> {
  const rows = await counterpartyBalances(t.database.db, ownerId);
  return rows.find((r) => r.linkedUserId === debtorId)?.receivableMinor ?? 0;
}

async function payableTo(ownerId: string, creditorId: string): Promise<number> {
  const rows = await counterpartyBalances(t.database.db, ownerId);
  return rows.find((r) => r.linkedUserId === creditorId)?.payableMinor ?? 0;
}

/** Every journal entry sums to zero per currency. */
async function assertAllEntriesBalance() {
  const rows = await t.database.db
    .select({ entry: journalLines.journalEntryId, currency: journalLines.currency, sum: sql<string>`sum(${journalLines.amountMinor})` })
    .from(journalLines)
    .groupBy(journalLines.journalEntryId, journalLines.currency);
  expect(rows.length).toBeGreaterThan(0);
  for (const r of rows) expect(Number(r.sum)).toBe(0);
}

async function entriesOf(userId: string, obligationId: string) {
  return t.database.db.select().from(journalEntries).where(and(eq(journalEntries.ownerUserId, userId), eq(journalEntries.obligationId, obligationId)));
}

beforeAll(async () => {
  t = await createTestApp({ realtime: true });
  await t.app.listen({ port: 0, host: '127.0.0.1' });
  const address = t.app.server.address();
  baseUrl = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;
  andi = await t.createUser({ displayName: 'Andi' });
  budi = await t.createUser({ displayName: 'Budi' });
  citra = await t.createUser({ displayName: 'Citra' });
  dewi = await t.createUser({ displayName: 'Dewi' });
  const db = t.database.db;
  circleId = newId();
  await db.insert(circles).values({ id: circleId, name: 'Nongkrong DEMO', ownerId: andi.id });
  await db.insert(circleMembers).values([
    { circleId, userId: andi.id, role: 'owner' },
    { circleId, userId: budi.id },
    { circleId, userId: citra.id },
  ]);
  const [bca] = await db.select({ id: registryEntries.id }).from(registryEntries).where(eq(registryEntries.code, 'bca')).limit(1);
  bcaId = bca!.id;
  andiBank = await t.createAccount(andi.id, { subtype: 'bank', name: 'BCA DEMO' });
  budiBank = await t.createAccount(budi.id, { subtype: 'bank', name: 'BCA DEMO' });
  citraCash = await t.createAccount(citra.id, { subtype: 'cash', name: 'Tunai' });
});

afterAll(async () => {
  await t.close();
});

describe('payment methods: add with step-up, masked lists, reveal', () => {
  it('refuses to add a method without step-up', async () => {
    const res = await inject(andi, 'POST', '/v1/payment-methods', { kind: 'bank_account', registryEntryId: bcaId, accountNumber: NUMBER, holderName: 'Andi Demo' });
    expect(res.status).toBe(403);
  });

  it('validates the account number format', async () => {
    const res = await inject(andi, 'POST', '/v1/payment-methods', { kind: 'bank_account', registryEntryId: bcaId, accountNumber: '12ab', holderName: 'Andi Demo' }, true);
    expect(res.status).toBe(422);
    expect(res.json().code).toBe('invalid_account_number');
  });

  it('adds a bank account shared with the circle and returns it masked', async () => {
    const res = await inject(andi, 'POST', '/v1/payment-methods', { kind: 'bank_account', registryEntryId: bcaId, accountNumber: '1234-567-890', holderName: 'Andi Demo', label: 'BCA utama', circleIds: [circleId] }, true);
    expect(res.status).toBe(201);
    expect(res.body).not.toContain(NUMBER);
    const body = res.json();
    methodId = body.id as string;
    expect(body.masked).toBe('BCA •••• 7890');
    expect(body.isDefault).toBe(true);
    const dup = await inject(andi, 'POST', '/v1/payment-methods', { kind: 'bank_account', registryEntryId: bcaId, accountNumber: NUMBER, holderName: 'Andi Demo' }, true);
    expect(dup.status).toBe(409);
  });

  it('shows a circle member the method masked with holder initials; reveal needs step-up', async () => {
    const list = await inject(budi, 'GET', `/v1/circles/${circleId}/payment-methods`);
    expect(list.status).toBe(200);
    expect(list.body).not.toContain(NUMBER);
    expect(list.body).not.toContain('Andi Demo');
    const others = list.json().others as { methods: { id: string; holderName: string }[] }[];
    expect(others[0]?.methods[0]?.id).toBe(methodId);
    expect(others[0]?.methods[0]?.holderName).toBe('A. D.');

    expect((await inject(budi, 'POST', `/v1/payment-methods/${methodId}/reveal`)).status).toBe(403);
    const revealed = await inject(budi, 'POST', `/v1/payment-methods/${methodId}/reveal`, undefined, true);
    expect(revealed.status).toBe(200);
    expect(revealed.json().accountNumber).toBe(NUMBER);
  });

  it('never gives a non-member anything from any endpoint', async () => {
    const { obligationIds } = await publishBill([budi]);
    const probes: [string, string, unknown?][] = [
      ['GET', `/v1/users/${andi.id}/payment-methods`],
      ['GET', `/v1/users/${andi.id}/payment-methods?circleId=${circleId}`],
      ['GET', `/v1/payment-methods/${methodId}`],
      ['GET', `/v1/payment-methods/${methodId}/audience`],
      ['GET', `/v1/circles/${circleId}/payment-methods`],
      ['GET', `/v1/obligations/${obligationIds[0]}`],
      ['POST', `/v1/payment-methods/${methodId}/acknowledge`, { version: 1 }],
      ['POST', `/v1/obligations/${obligationIds[0]}/mark-paid`, { method: 'bank_transfer' }],
      ['POST', `/v1/obligations/${obligationIds[0]}/traktir`, {}],
    ];
    for (const [method, url, payload] of probes) {
      const res = await inject(dewi, method as 'GET', url, payload);
      expect(res.body).not.toContain(NUMBER);
      expect(res.body).not.toContain('Andi Demo');
      if (url.includes('/v1/users/')) expect(res.json().items).toEqual([]);
      else expect(res.status).toBe(404);
    }
    const reveal = await inject(dewi, 'POST', `/v1/payment-methods/${methodId}/reveal`, undefined, true);
    expect(reveal.status).toBe(404);
    expect(reveal.body).not.toContain(NUMBER);

    // The debtor's pay sheet lists the method masked only.
    const sheet = await inject(budi, 'GET', `/v1/obligations/${obligationIds[0]}`);
    expect(sheet.status).toBe(200);
    expect(sheet.body).not.toContain(NUMBER);
    expect((sheet.json() as unknown as ObligationDetail).methods.map((m) => m.masked)).toEqual(['BCA •••• 7890']);
  });

  it('requires acknowledging a changed number before revealing it, and warns the debtor', async () => {
    const changed = await inject(andi, 'PATCH', `/v1/payment-methods/${methodId}`, { accountNumber: '9876543210' }, true);
    expect(changed.status).toBe(200);
    expect(changed.json().version).toBe(2);
    const sheet = (await inject(budi, 'GET', `/v1/circles/${circleId}/payment-methods`)).json();
    expect(JSON.stringify(sheet)).not.toContain('9876543210');
    const blocked = await inject(budi, 'POST', `/v1/payment-methods/${methodId}/reveal`, undefined, true);
    expect(blocked.status).toBe(409);
    expect(blocked.json().code).toBe('payment_method_change_unacknowledged');
    expect((await inject(budi, 'POST', `/v1/payment-methods/${methodId}/acknowledge`, { version: 2 })).status).toBe(200);
    const ok = await inject(budi, 'POST', `/v1/payment-methods/${methodId}/reveal`, undefined, true);
    expect(ok.json().accountNumber).toBe('9876543210');
  });

  it('revokes immediately when the owner stops sharing', async () => {
    const res = await inject(andi, 'PUT', `/v1/payment-methods/${methodId}/shares`, { circleIds: [] });
    expect(res.status).toBe(200);
    expect((await inject(budi, 'POST', `/v1/payment-methods/${methodId}/reveal`, undefined, true)).status).toBe(404);
    const list = (await inject(budi, 'GET', `/v1/circles/${circleId}/payment-methods`)).json();
    expect(list.others).toEqual([]);
    // Sharing again needs step-up.
    expect((await inject(andi, 'PUT', `/v1/payment-methods/${methodId}/shares`, { circleIds: [circleId] })).status).toBe(403);
    expect((await inject(andi, 'PUT', `/v1/payment-methods/${methodId}/shares`, { circleIds: [circleId] }, true)).status).toBe(200);
  });

  it('never sends account numbers over sockets, and non-members get no events', async () => {
    const open = (user: TestUser) =>
      new Promise<Socket>((resolve, reject) => {
        const socket = connect(baseUrl, { path: '/socket.io', auth: { token: user.accessToken }, transports: ['websocket'], forceNew: true });
        socket.on('connect', () => resolve(socket));
        socket.on('connect_error', reject);
      });
    const budiSocket = await open(budi);
    const dewiSocket = await open(dewi);
    const seen: { who: string; event: string; payload: unknown }[] = [];
    budiSocket.onAny((event, payload) => seen.push({ who: 'budi', event, payload }));
    dewiSocket.onAny((event, payload) => seen.push({ who: 'dewi', event, payload }));
    expect(await budiSocket.emitWithAck('subscribe', { room: `circle:${circleId}` })).toEqual({ ok: true });
    expect((await dewiSocket.emitWithAck('subscribe', { room: `circle:${circleId}` })).ok).toBe(false);

    const { obligationIds } = await publishBill([budi]);
    await inject(andi, 'PATCH', `/v1/payment-methods/${methodId}`, { accountNumber: '1122334455' }, true);
    await inject(budi, 'POST', `/v1/obligations/${obligationIds[0]}/mark-paid`, { method: 'bank_transfer', paymentMethodId: methodId });
    await inject(andi, 'POST', `/v1/obligations/${obligationIds[0]}/confirm`, {});
    await new Promise((r) => setTimeout(r, 300));
    budiSocket.close();
    dewiSocket.close();

    expect(seen.some((s) => s.who === 'budi')).toBe(true);
    expect(seen.filter((s) => s.who === 'dewi')).toEqual([]);
    const all = JSON.stringify(seen);
    for (const n of [NUMBER, '9876543210', '1122334455']) expect(all).not.toContain(n);
  });
});

describe('settlement postings', () => {
  it('mark paid then confirm: both books balance and the debt is gone', async () => {
    const { obligationIds } = await publishBill([budi]);
    const id = obligationIds[0]!;
    const bankBefore = await accountBalance(t.database.db, budiBank);
    const andiBefore = await accountBalance(t.database.db, andiBank);

    const marked = await inject(budi, 'POST', `/v1/obligations/${id}/mark-paid`, { method: 'bank_transfer', sourceAccountId: budiBank, feeMinor: 250_000, reference: 'DEMO123456' });
    expect(marked.status).toBe(200);
    expect(marked.json().status).toBe('marked_paid');
    expect(await accountBalance(t.database.db, budiBank)).toBe(bankBefore - SHARE - 250_000);
    // A second mark is a conflict.
    expect((await inject(budi, 'POST', `/v1/obligations/${id}/mark-paid`, { method: 'bank_transfer' })).status).toBe(409);
    // Only the payer confirms.
    expect((await inject(budi, 'POST', `/v1/obligations/${id}/confirm`, {})).status).toBe(403);

    const confirmed = await inject(andi, 'POST', `/v1/obligations/${id}/confirm`, { receivingAccountId: andiBank });
    expect(confirmed.status).toBe(200);
    expect(confirmed.json().status).toBe('confirmed');
    expect(await accountBalance(t.database.db, andiBank)).toBe(andiBefore + SHARE);
    const [bill] = await t.database.db.select({ status: bills.status }).from(bills).where(eq(bills.id, (confirmed.json().bill as { id: string }).id));
    expect(bill?.status).toBe('settled');
    await assertAllEntriesBalance();
  });

  it('confirm before marking posts a pending entry for the debtor, who then names the source account', async () => {
    const before = await payableTo(budi.id, andi.id);
    const { obligationIds } = await publishBill([budi]);
    const id = obligationIds[0]!;
    expect(await payableTo(budi.id, andi.id)).toBe(before + SHARE);
    await inject(andi, 'POST', `/v1/obligations/${id}/confirm`, {});
    const pending = await entriesOf(budi.id, id);
    expect(pending.map((e) => e.status)).toEqual(['pending_review']);
    // Pending entries never count.
    expect(await payableTo(budi.id, andi.id)).toBe(before + SHARE);
    const sheet = (await inject(budi, 'GET', `/v1/obligations/${id}`)).json() as unknown as ObligationDetail;
    expect(sheet.needsSourceAccount).toBe(true);
    const ack = await inject(budi, 'POST', `/v1/obligations/${id}/acknowledge-payment`, { sourceAccountId: budiBank });
    expect(ack.status).toBe(200);
    expect((ack.json() as unknown as ObligationDetail).needsSourceAccount).toBe(false);
    expect(await payableTo(budi.id, andi.id)).toBe(before);
    await assertAllEntriesBalance();
  });

  it('rejecting a mark reverses the debtor entry and reopens the obligation', async () => {
    const { obligationIds } = await publishBill([budi]);
    const id = obligationIds[0]!;
    const bankBefore = await accountBalance(t.database.db, budiBank);
    await inject(budi, 'POST', `/v1/obligations/${id}/mark-paid`, { method: 'bank_transfer', sourceAccountId: budiBank });
    const rejected = await inject(andi, 'POST', `/v1/obligations/${id}/reject-mark`, { note: 'Belum masuk' });
    expect(rejected.json().status).toBe('open');
    expect(await accountBalance(t.database.db, budiBank)).toBe(bankBefore);
    await assertAllEntriesBalance();
  });

  it('receives cash from a guest into the payer books only', async () => {
    const { guestObligation } = await publishBill([], { guest: true });
    const res = await inject(andi, 'POST', `/v1/obligations/${guestObligation}/cash`, {});
    expect(res.status).toBe(200);
    expect(res.json().status).toBe('confirmed');
    const entries = await entriesOf(andi.id, guestObligation!);
    expect(entries).toHaveLength(1);
    await assertAllEntriesBalance();
  });

  it('Traktir: payer spends on "Sosial & Traktiran", participant reverses own share ("Ditraktir Andi")', async () => {
    const { obligationIds } = await publishBill([citra]);
    const id = obligationIds[0]!;
    const receivableBefore = await receivableFrom(andi.id, citra.id);
    const res = await inject(andi, 'POST', `/v1/obligations/${id}/traktir`, {});
    expect(res.status).toBe(200);
    expect(res.json().status).toBe('forgiven');
    expect(await receivableFrom(andi.id, citra.id)).toBe(receivableBefore - SHARE);
    expect(await payableTo(citra.id, andi.id)).toBe(0);

    const [payerEntry] = await entriesOf(andi.id, id);
    expect(payerEntry?.description).toBe('Traktir Citra');
    const payerLines = await t.database.db
      .select({ amount: journalLines.amountMinor, subtype: ledgerAccounts.subtype })
      .from(journalLines)
      .innerJoin(ledgerAccounts, eq(ledgerAccounts.id, journalLines.ledgerAccountId))
      .where(eq(journalLines.journalEntryId, payerEntry!.id));
    expect(payerLines).toEqual(expect.arrayContaining([{ amount: SHARE, subtype: 'category' }, { amount: -SHARE, subtype: 'receivable' }]));

    const [participantEntry] = await entriesOf(citra.id, id);
    expect(participantEntry?.description).toBe('Ditraktir Andi');
    const lines = await t.database.db.select().from(journalLines).where(eq(journalLines.journalEntryId, participantEntry!.id));
    expect(lines.map((l) => l.amountMinor).sort((a, b) => a - b)).toEqual([-SHARE, SHARE]);
    // Citra's cash never moved.
    expect(await accountBalance(t.database.db, citraCash)).toBe(0);
    await assertAllEntriesBalance();
  });

  it('disputes: participant asks for a correction, payer rejects it', async () => {
    const { obligationIds } = await publishBill([budi]);
    const id = obligationIds[0]!;
    const sheet = (await inject(budi, 'GET', `/v1/obligations/${id}`)).json() as unknown as ObligationDetail;
    const res = await inject(budi, 'POST', `/v1/obligations/${id}/dispute`, { itemId: sheet.items[0]?.id, comment: 'Aku tidak pesan ini' });
    expect(res.json().status).toBe('disputed');
    const back = await inject(andi, 'POST', `/v1/obligations/${id}/reject-dispute`, {});
    expect(back.json().status).toBe('open');
  });
});

describe('reminders', () => {
  it('Ingatkan: at most once per 12 hours and never in quiet hours', async () => {
    const { obligationIds } = await publishBill([budi]);
    const id = obligationIds[0]!;
    const day = Date.parse('2030-01-10T03:00:00Z'); // 10:00 WIB
    await expect(nudge(andi.id, id, 'manual', new Date(Date.parse('2030-01-10T15:00:00Z')))).rejects.toMatchObject({ code: 'quiet_hours' });
    await nudge(andi.id, id, 'manual', new Date(day));
    await expect(nudge(andi.id, id, 'manual', new Date(day + 3_600_000))).rejects.toMatchObject({ code: 'nudge_too_soon' });
    await expect(nudge(andi.id, id, 'manual', new Date(day + 24 * 3_600_000))).resolves.toMatchObject({ sentAt: new Date(day + 24 * 3_600_000).toISOString() });
    await expect(nudge(budi.id, id)).rejects.toMatchObject({ status: 403 });
  });

  it('sends the day-1, 3 and 7 reminders once each, outside quiet hours', async () => {
    const db = t.database.db;
    // Settle every earlier open obligation so only this one is due.
    await db.update(obligations).set({ status: 'cancelled' }).where(eq(obligations.status, 'open'));
    const { billId, obligationIds } = await publishBill([budi]);
    const published = Date.parse('2030-02-01T03:00:00Z');
    await db.update(bills).set({ publishedAt: new Date(published) }).where(eq(bills.id, billId));
    const at = (days: number, hourUtc = 3) => new Date(published + days * 86_400_000 + (hourUtc - 3) * 3_600_000);
    expect((await runReminders(at(0.5))).sent).toBe(0);
    expect((await runReminders(at(1.1))).sent).toBe(1);
    expect((await runReminders(at(1.2))).sent).toBe(0);
    expect((await runReminders(new Date(published + 3 * 86_400_000 + 12 * 3_600_000))).sent).toBe(0); // 22:00 WIB: quiet
    expect((await runReminders(at(3.1))).sent).toBe(1);
    const [ob] = await db.select().from(obligations).where(eq(obligations.id, obligationIds[0]!));
    expect(ob?.remindersSent).toEqual([1, 3]);
  });
});

describe('settlement match (auto-match banner)', () => {
  it('suggests the obligation whose debtor matches the sender and amount; confirming links the capture once', async () => {
    const db = t.database.db;
    await db.update(obligations).set({ status: 'cancelled' }).where(eq(obligations.status, 'open'));
    const { obligationIds } = await publishBill([budi]);
    const id = obligationIds[0]!;
    const now = new Date().toISOString();
    const match = await suggestSettlementMatch(andi.id, { amountMinor: SHARE, currency: 'IDR', occurredAt: now, counterpartyName: 'BUDI SANTOSO' });
    expect(match).toMatchObject({ obligationId: id, debtorUserId: budi.id });
    expect(await suggestSettlementMatch(andi.id, { amountMinor: SHARE, currency: 'IDR', occurredAt: now, counterpartyName: 'DEWI LESTARI' })).toBeNull();
    expect(await suggestSettlementMatch(andi.id, { amountMinor: SHARE + 100, currency: 'IDR', occurredAt: now, counterpartyName: 'BUDI' })).toBeNull();

    // Capture-core stores the suggestion on the incoming candidate (DEMO row).
    const [candidate] = await db
      .insert(captureCandidates)
      .values({
        userId: andi.id,
        channel: 'android_notification',
        direction: 'in',
        amountMinor: SHARE,
        occurredAt: new Date(),
        counterpartyName: 'BUDI SANTOSO',
        fingerprint: `demo-${id}`,
        ledgerAccountId: andiBank,
        suggestion: { type: 'settlement_match', ...match },
      })
      .returning();
    const list = await inject(andi, 'GET', '/v1/settlement-matches');
    expect(list.json().items).toEqual([expect.objectContaining({ obligationId: id, debtorName: 'Budi', amountMinor: SHARE, accountName: 'BCA DEMO' })]);
    const sheet = (await inject(andi, 'GET', `/v1/obligations/${id}`)).json() as unknown as ObligationDetail;
    expect(sheet.matchSuggestion?.captureCandidateId).toBe(candidate!.id);

    const before = await accountBalance(db, andiBank);
    const confirmed = await inject(andi, 'POST', `/v1/obligations/${id}/confirm`, { captureCandidateId: candidate!.id });
    expect(confirmed.json().status).toBe('confirmed');
    expect(await accountBalance(db, andiBank)).toBe(before + SHARE);
    const [after] = await db.select().from(captureCandidates).where(eq(captureCandidates.id, candidate!.id));
    expect(after?.status).toBe('confirmed');
    expect(await db.select().from(captureLinks).where(eq(captureLinks.captureCandidateId, candidate!.id))).toHaveLength(1);
    expect((await inject(andi, 'GET', '/v1/settlement-matches')).json().items).toEqual([]);
    await assertAllEntriesBalance();
  });
});
