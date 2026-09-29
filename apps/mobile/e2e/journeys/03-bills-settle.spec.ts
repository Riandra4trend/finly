// Journeys 6, 7, 8 and 11 (bills, settlement, lifecycle) against the real API,
// in the seeded circle "Nongkrong DEMO" (Andi, Budi, Citra):
// 6. Andi creates an itemized bill (3 items, service 5 %, PB1 10 %, a Rp 10.000
//    discount), assigns items, publishes; Budi sees "Kamu perlu bayar"; Beranda
//    Piutang/Utang move by exactly the new obligations.
//    Expected (discount first, then service on the discounted subtotal, PB1 on
//    the discounted subtotal): subtotal 100.000 - 10.000 = 90.000; service 4.500;
//    PB1 9.000; total 103.500. Budi (Nasi goreng 50.000) 51.750, Citra (Es jeruk
//    20.000) 20.700, Andi (Sate 30.000) 31.050.
// 7. Budi opens the pay sheet, reveals Andi's shared BCA with his PIN, copies,
//    marks paid with a proof image; Andi confirms; Traktir on Citra's share.
// 8. Andi edits a published bill (price change): adjusted obligations and a
//    notification; voids another bill: obligations cancelled (reversals).
// 11. Circle Saldo: nets equal the open obligations; the simplify preview keeps
//    every net; "Lunasi semua" opens a pay sheet.
// 11b. Fresh circle with simplify on (Budi owes Andi, Citra owes Budi): Budi
//    previews and applies simplify in the Saldo tab; nets stay, one transfer
//    Citra -> Andi remains, and Citra's "Lunasi semua" opens it.
import { expect, test, type APIRequestContext } from '@playwright/test';

import { useRealApi } from '../mockApi';
import { closeAll, closeAs, demoCircleId, enterStepUpPin, ok, openAs, rupiahToMinor, session, uniq, type Session } from './helpers';

test.skip(!useRealApi, 'journeys need the running API with its DEMO seed (E2E_REAL_API=1)');
test.afterEach(() => closeAll());
test.describe.configure({ mode: 'serial' });

const proofImage = () => `${test.info().project.testDir}/../../../services/api/src/modules/receipts/fixtures/demo-warung.png`;

interface Obligation {
  id: string;
  debtorUserId: string | null;
  creditorUserId: string;
  amountMinor: number;
  status: string;
}
interface BillDetail {
  id: string;
  version: number;
  status: string;
  totalMinor: number;
  occurredAt: string;
  obligations: Obligation[];
  participants: { id: string; userId: string | null; displayName: string }[];
}
interface DebtSummary {
  receivable: { totalMinor: number; count: number };
  payable: { totalMinor: number; count: number };
}

const title = `Itemized J6 ${uniq()}`;
let billId = '';
let budiObligation = '';
let citraObligation = '';
let ids: { andi: string; budi: string; citra: string };

async function summary(request: APIRequestContext, s: Session) {
  return ok<DebtSummary>(request, s, 'GET', '/v1/bills/summary');
}

/** Publishes an equal-split bill through the API; returns its detail. */
async function publishEqualBill(request: APIRequestContext, andi: Session, circleId: string, name: string, totalMinor: number): Promise<BillDetail> {
  const created = await ok<{ id: string }>(request, andi, 'POST', '/v1/bills', { circleId, title: name });
  const bill = await ok<BillDetail>(request, andi, 'GET', `/v1/bills/${created.id}`);
  const context = await ok<{ accounts: { id: string; name: string }[] }>(request, andi, 'GET', '/v1/bills/context');
  const me = bill.participants.find((p) => p.userId === andi.user.id)!;
  const saved = await ok<{ version: number }>(request, andi, 'PUT', `/v1/bills/${bill.id}/draft`, {
    expectedVersion: bill.version,
    title: name,
    occurredAt: bill.occurredAt,
    circleId,
    splitMode: 'equal',
    participants: bill.participants.slice(0, 3).map((p) => ({ id: p.id, userId: p.userId })),
    items: [{ id: crypto.randomUUID(), name: 'Kopi DEMO', unitPriceMinor: totalMinor }],
    payers: [{ participantId: me.id, amountPaidMinor: totalMinor, ledgerAccountId: context.accounts.find((a) => a.name === 'BCA')?.id ?? context.accounts[0]?.id }],
  });
  await ok(request, andi, 'POST', `/v1/bills/${bill.id}/publish`, { expectedVersion: saved.version });
  return ok<BillDetail>(request, andi, 'GET', `/v1/bills/${bill.id}`);
}

test('J6: itemized bill with service, PB1 and a discount; publish; Kamu perlu bayar; Piutang/Utang', async ({ browser, request }) => {
  test.setTimeout(300_000);
  const andiS = await session(request, 'andi');
  const budiS = await session(request, 'budi');
  const citraS = await session(request, 'citra');
  ids = { andi: andiS.user.id, budi: budiS.user.id, citra: citraS.user.id };
  const before = { andi: await summary(request, andiS), budi: await summary(request, budiS), citra: await summary(request, citraS) };

  const andi = await openAs(browser, request, 'andi', '/bills/new');
  await expect(andi.getByTestId('bill-new-screen')).toBeVisible();
  await andi.getByText(/Nongkrong DEMO/).first().click();
  await andi.getByTestId('bill-new-manual').click();
  await expect(andi.getByTestId('bill-editor')).toBeVisible();
  await andi.getByTestId('bill-step-items').click();
  await andi.getByTestId('bill-title').fill(title);
  for (const [name, price] of [
    ['Nasi goreng', '50000'],
    ['Sate', '30000'],
    ['Es jeruk', '20000'],
  ] as const) {
    await andi.getByTestId('bill-add-item').click();
    await andi.getByTestId('bill-item-name').fill(name);
    await andi.getByTestId('bill-item-price-field').fill(price);
    await andi.getByTestId('bill-item-save').click();
    await expect(andi.getByTestId('bill-item-sheet')).toBeHidden();
  }
  await expect(andi.getByTestId('bill-total')).toHaveText('Rp 100.000');

  // Service 5 %.
  await andi.getByTestId('bill-add-charge').click();
  await andi.getByTestId('bill-charge-kind-service').click();
  await andi.getByTestId('bill-charge-rate').fill('5');
  await andi.getByTestId('bill-charge-save').click();
  // PB1 10 %.
  await andi.getByTestId('bill-add-charge').click();
  await andi.getByTestId('bill-charge-kind-tax_pb1').click();
  await andi.getByTestId('bill-charge-rate').fill('10');
  await andi.getByTestId('bill-charge-save').click();
  // Discount Rp 10.000.
  await andi.getByTestId('bill-add-discount').click();
  await andi.getByTestId('bill-discount-label').fill('Promo DEMO');
  await andi.getByTestId('bill-discount-amount-field').fill('10000');
  await andi.getByTestId('bill-discount-save').click();
  await expect(andi.getByTestId('bill-total')).toHaveText('Rp 103.500');

  // By item: Nasi goreng -> Budi, Sate -> Andi, Es jeruk -> Citra.
  await andi.getByTestId('bill-step-split').click();
  await andi.getByTestId('bill-mode-by_item').click();
  await andi.getByTestId(`bill-assign-0-${ids.budi}`).click();
  await andi.getByTestId(`bill-assign-1-${ids.andi}`).click();
  await andi.getByTestId(`bill-assign-2-${ids.citra}`).click();

  await andi.getByTestId('bill-step-summary').click();
  await expect(andi.getByTestId('bill-summary-total')).toHaveText('Rp 103.500');
  const shares = andi.getByTestId('bill-summary-shares');
  await expect(shares).toContainText('Rp 51.750');
  await expect(shares).toContainText('Rp 20.700');
  await expect(shares).toContainText('Rp 31.050');
  await andi.getByTestId('bill-publish').click();
  await expect(andi.getByTestId('bill-published')).toBeVisible();
  await expect(andi.getByTestId('bill-role-payer')).toContainText('Kamu yang bayar');
  await expect(andi.getByTestId('bill-payer-remaining')).toHaveText('Rp 72.450');
  billId = new URL(andi.url()).pathname.split('/')[2]!;

  const detail = await ok<BillDetail>(request, andiS, 'GET', `/v1/bills/${billId}`);
  expect(detail.status).toBe('published');
  expect(detail.totalMinor).toBe(10_350_000);
  const ob = (u: string) => detail.obligations.find((o) => o.debtorUserId === u)!;
  expect(ob(ids.budi).amountMinor).toBe(5_175_000);
  expect(ob(ids.citra).amountMinor).toBe(2_070_000);
  budiObligation = ob(ids.budi).id;
  citraObligation = ob(ids.citra).id;

  // Piutang/Utang move by exactly the new obligations.
  const after = { andi: await summary(request, andiS), budi: await summary(request, budiS), citra: await summary(request, citraS) };
  expect(after.andi.receivable.totalMinor - before.andi.receivable.totalMinor).toBe(7_245_000);
  expect(after.budi.payable.totalMinor - before.budi.payable.totalMinor).toBe(5_175_000);
  expect(after.citra.payable.totalMinor - before.citra.payable.totalMinor).toBe(2_070_000);
  await andi.goto('/beranda');
  await expect(andi.getByTestId('bills-widget-piutang-total')).toHaveText(new RegExp(`^Rp ${(after.andi.receivable.totalMinor / 100).toLocaleString('id-ID')}$`));
  await closeAs(andi);

  // Budi: "Kamu perlu bayar".
  const budi = await openAs(browser, request, 'budi', `/bills/${billId}`);
  await expect(budi.getByTestId('bill-participant-view')).toBeVisible();
  await expect(budi.getByTestId('bill-role-participant')).toContainText('Kamu perlu bayar');
  await expect(budi.getByTestId('bill-participant-headline')).toHaveText('Bayar Rp 51.750 ke Andi');
  await budi.goto('/beranda');
  await expect(budi.getByTestId('bills-widget-utang-total')).toHaveText(`Rp ${(after.budi.payable.totalMinor / 100).toLocaleString('id-ID')}`);
  await closeAs(budi);
});

test('J7: pay sheet, step-up reveal, copy, mark paid with proof, confirm; traktir', async ({ browser, request }) => {
  test.setTimeout(300_000);
  expect(budiObligation, 'obligation from J6').not.toBe('');
  const andiS = await session(request, 'andi');
  const budiS = await session(request, 'budi');
  const citraS = await session(request, 'citra');
  const before = { andi: await summary(request, andiS), budi: await summary(request, budiS), citra: await summary(request, citraS) };

  const budi = await openAs(browser, request, 'budi', `/settle/${budiObligation}`);
  await budi.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await expect(budi.getByTestId('settle-headline')).toContainText('Bayar Rp 51.750 ke Andi');
  if (await budi.getByTestId('settle-guide').isVisible().catch(() => false)) await budi.getByTestId('settle-guide-ok').click();
  await expect(budi.getByTestId('settle-method-0')).toContainText('•••• 7890');
  await expect(budi.getByTestId('settle-method-0')).not.toContainText('1234567890');
  await budi.getByTestId('settle-method-0-reveal').click();
  await enterStepUpPin(budi);
  await expect(budi.getByTestId('settle-method-0-number')).toHaveText('1234567890');
  await budi.getByTestId('settle-method-0-copy-number').click();
  await expect(budi.getByTestId('toast').first()).toBeVisible();
  const clip = await budi.evaluate(() => navigator.clipboard.readText()).catch(() => null);
  if (clip !== null) expect(clip).toBe('1234567890');
  await budi.getByTestId('settle-method-0-copy-amount').click();

  await budi.getByTestId('settle-mark-paid').click();
  await expect(budi.getByTestId('mark-paid-screen')).toBeVisible();
  await budi.getByTestId('mark-paid-method-bank_transfer').click();
  const chooser = budi.waitForEvent('filechooser');
  await budi.getByTestId('mark-paid-proof').click();
  await (await chooser).setFiles(proofImage());
  await expect(budi.getByTestId('mark-paid-proof')).toBeEnabled({ timeout: 60_000 });
  await budi.getByTestId('mark-paid-reference').fill('DEMOJ7');
  await budi.getByTestId('mark-paid-submit').click();
  await expect(budi.getByTestId('settle-status')).toHaveText('Menunggu konfirmasi');
  await closeAs(budi);

  const andi = await openAs(browser, request, 'andi', `/settle/${budiObligation}`);
  await expect(andi.getByTestId('settle-creditor-header')).toBeVisible();
  await expect(andi.getByTestId('settle-marked')).toContainText('DEMOJ7');
  await expect(andi.getByTestId('settle-proof')).toBeVisible();
  await andi.getByTestId('settle-confirm').first().click();
  await andi.getByTestId('settle-receive-sheet-submit').click();
  await expect(andi.getByTestId('settle-status')).toHaveText('Lunas');

  // Traktir Citra's share.
  await andi.goto(`/settle/${citraObligation}`);
  await expect(andi.getByTestId('settle-headline')).toContainText('Citra perlu bayar Rp 20.700 ke kamu');
  await andi.getByTestId('settle-traktir').click();
  await andi.getByTestId('confirm-dialog-ok').click();
  await expect(andi.getByTestId('settle-status')).toHaveText('Ditraktir');
  await closeAs(andi);

  const after = { andi: await summary(request, andiS), budi: await summary(request, budiS), citra: await summary(request, citraS) };
  expect(before.andi.receivable.totalMinor - after.andi.receivable.totalMinor, 'Andi piutang down by both').toBe(7_245_000);
  expect(before.budi.payable.totalMinor - after.budi.payable.totalMinor, 'Budi utang cleared').toBe(5_175_000);
  expect(before.citra.payable.totalMinor - after.citra.payable.totalMinor, 'Citra utang forgiven').toBe(2_070_000);
  const obs = await ok<Obligation>(request, citraS, 'GET', `/v1/obligations/${citraObligation}`);
  expect(obs.status).toBe('forgiven');
  const budiOb = await ok<Obligation>(request, budiS, 'GET', `/v1/obligations/${budiObligation}`);
  expect(budiOb.status).toBe('confirmed');

  // Both sides post the traktir: Andi records a traktiran expense for Citra's share,
  // and Citra's share of the bill nets to zero in her books.
  const andiTx = await ok<{ items: { description: string; amountMinor: number; category: { code: string } | null }[] }>(request, andiS, 'GET', '/v1/transactions?limit=30');
  expect(andiTx.items.some((t) => t.amountMinor === 2_070_000 && t.category?.code === 'sosial_traktiran'), 'Andi: Traktir Citra Rp 20.700').toBe(true);
  const citraTx = await ok<{ items: { description: string; amountMinor: number }[] }>(request, citraS, 'GET', '/v1/transactions?limit=30');
  const citraBill = citraTx.items.find((t) => t.description === title);
  expect(citraBill, 'Citra has the bill in her books').toBeTruthy();
  expect(citraBill!.amountMinor, 'Citra: share forgiven, net Rp 0').toBe(0);
});

test('J8: edit a published bill (price) -> adjustment + notification; void another -> reversal', async ({ browser, request }) => {
  test.setTimeout(300_000);
  const andiS = await session(request, 'andi');
  const budiS = await session(request, 'budi');
  const circleId = await demoCircleId(request, andiS);
  const budiBefore = await summary(request, budiS);

  const edited = await publishEqualBill(request, andiS, circleId, `Edit J8 ${uniq()}`, 9_000_000);
  const budiOb0 = edited.obligations.find((o) => o.debtorUserId === budiS.user.id)!;
  expect(budiOb0.amountMinor).toBe(3_000_000);
  const notesBefore = await ok<{ items: { id: string; type: string; data: Record<string, unknown> }[] }>(request, budiS, 'GET', '/v1/notifications?limit=50');

  const andi = await openAs(browser, request, 'andi', `/bills/${edited.id}`);
  await andi.getByTestId('bill-edit').click();
  await expect(andi.getByTestId('lifecycle-edit')).toBeVisible();
  await andi.getByTestId('lifecycle-edit-step-items').click();
  await andi.getByTestId('bill-item-0').click();
  await andi.getByTestId('bill-item-price-field').fill('120000');
  await andi.getByTestId('bill-item-save').click();
  await andi.getByTestId('lifecycle-edit-step-summary').click();
  await expect(andi.getByTestId('bill-summary-total')).toHaveText('Rp 120.000');
  await andi.getByTestId('lifecycle-edit-save').click();
  await expect(andi.getByTestId('lifecycle-edit-sheet')).toBeVisible();
  await andi.getByTestId('lifecycle-edit-reason').fill('Harga salah');
  await andi.getByTestId('lifecycle-edit-submit').click();
  // Web keeps the earlier bill screen mounted (hidden) under the new one: check the visible copy.
  await expect(andi.getByTestId('bill-detail-total').filter({ visible: true })).toHaveText('Rp 120.000');
  await expect(andi.getByTestId('lifecycle-history').filter({ visible: true })).toContainText('Harga salah');

  const after = await ok<BillDetail>(request, andiS, 'GET', `/v1/bills/${edited.id}`);
  const budiOpen = after.obligations.filter((o) => o.debtorUserId === budiS.user.id && ['open', 'marked_paid', 'disputed'].includes(o.status));
  expect(budiOpen.reduce((a, o) => a + o.amountMinor, 0), 'Budi now owes 40.000').toBe(4_000_000);
  const notesAfter = await ok<{ items: { id: string; type: string; data: Record<string, unknown> }[] }>(request, budiS, 'GET', '/v1/notifications?limit=50');
  const seen = new Set(notesBefore.items.map((n) => n.id));
  const fresh = notesAfter.items.filter((n) => !seen.has(n.id));
  expect(fresh.some((n) => n.type.startsWith('bill') && JSON.stringify(n.data).includes(edited.id)), `edit notification: ${fresh.map((n) => n.type).join(',')}`).toBe(true);

  // Void another bill.
  const voided = await publishEqualBill(request, andiS, circleId, `Void J8 ${uniq()}`, 6_000_000);
  const mid = await summary(request, budiS);
  await andi.goto(`/bills/${voided.id}`);
  await andi.getByTestId('lifecycle-void').click();
  await andi.getByTestId('lifecycle-void-sheet-reason').fill('Salah input');
  await andi.getByTestId('lifecycle-void-sheet-submit').click();
  await expect(andi.getByTestId('lifecycle-void-banner')).toContainText('Salah input');
  await closeAs(andi);
  const v = await ok<BillDetail>(request, andiS, 'GET', `/v1/bills/${voided.id}`);
  expect(v.status).toBe('void');
  expect(v.obligations.every((o) => o.status === 'cancelled'), JSON.stringify(v.obligations.map((o) => o.status))).toBe(true);
  const end = await summary(request, budiS);
  expect(mid.payable.totalMinor - end.payable.totalMinor, 'void removes Budi’s Rp 20.000').toBe(2_000_000);
  expect(end.payable.totalMinor - budiBefore.payable.totalMinor, 'net effect: the edited bill only').toBe(4_000_000);
});

test('J11: circle Saldo equals open obligations; simplify keeps nets; Lunasi semua opens a pay sheet', async ({ browser, request }) => {
  test.setTimeout(240_000);
  const budiS = await session(request, 'budi');
  const circleId = await demoCircleId(request, budiS);
  const balances = await ok<{ parties: { key: string; userId: string | null; netMinor: number }[]; myNetMinor: number; openTotalMinor: number; openObligationCount: number }>(
    request,
    budiS,
    'GET',
    `/v1/circles/${circleId}/balances`,
  );

  // Recompute nets from every open obligation of the circle's bills.
  const nets = new Map<string, number>();
  let count = 0;
  let cursor: string | null = null;
  const billIds: string[] = [];
  do {
    const page: { items: { id: string }[]; nextCursor: string | null } = await ok(request, budiS, 'GET', `/v1/bills?view=all&circleId=${circleId}&limit=100${cursor ? `&cursor=${cursor}` : ''}`);
    billIds.push(...page.items.map((b) => b.id));
    cursor = page.nextCursor;
  } while (cursor);
  let total = 0;
  for (const id of billIds) {
    const d = await ok<BillDetail & { obligations: (Obligation & { debtorParticipantId: string | null; creditorParticipantId: string | null })[] }>(request, budiS, 'GET', `/v1/bills/${id}`);
    for (const o of d.obligations) {
      if (!['open', 'disputed'].includes(o.status)) continue;
      count++;
      total += o.amountMinor;
      const debtor = o.debtorUserId ? `user:${o.debtorUserId}` : `guest:${o.debtorParticipantId}`;
      const creditor = `user:${o.creditorUserId}`;
      nets.set(debtor, (nets.get(debtor) ?? 0) - o.amountMinor);
      nets.set(creditor, (nets.get(creditor) ?? 0) + o.amountMinor);
    }
  }
  expect(balances.openObligationCount).toBe(count);
  expect(balances.openTotalMinor).toBe(total);
  for (const p of balances.parties) expect(p.netMinor, `net of ${p.key}`).toBe(nets.get(p.key) ?? 0);

  const preview = await ok<{ nets: { key: string; beforeMinor: number; afterMinor: number }[]; before: unknown[]; after: unknown[] }>(request, budiS, 'GET', `/v1/circles/${circleId}/simplify`);
  for (const n of preview.nets) expect(n.afterMinor, `simplify keeps ${n.key}`).toBe(n.beforeMinor);
  expect(preview.after.length).toBeLessThanOrEqual(preview.before.length);

  const budi = await openAs(browser, request, 'budi', `/circles/${circleId}?tab=lifecycle.balances`);
  await expect(budi.getByTestId('balances-tab')).toBeVisible();
  const netText = await budi.getByTestId('balances-my-net-amount').innerText();
  expect(Math.abs(rupiahToMinor(netText))).toBe(Math.abs(balances.myNetMinor));
  await expect(budi.getByTestId('balances-simplify')).toBeVisible();
  if (await budi.getByTestId('balances-simplify-preview').isVisible().catch(() => false)) {
    await budi.getByTestId('balances-simplify-preview').click();
    await expect(budi.getByTestId('balances-simplify-sheet')).toBeVisible();
    await expect(budi.getByTestId('balances-simplify-nets')).toBeVisible();
    await budi.goto(`/circles/${circleId}?tab=lifecycle.balances`);
    await expect(budi.getByTestId('balances-tab')).toBeVisible();
  }
  if (balances.myNetMinor < 0) {
    await budi.getByTestId('balances-settle-all').click();
    await expect(budi.getByTestId('balances-settle-all-sheet')).toBeVisible();
    await budi.getByTestId('balances-settle-open-0').click();
    await expect(budi).toHaveURL(/\/settle\//);
    await expect(budi.getByTestId('settle-headline')).toBeVisible();
  }
  await closeAs(budi);
});

/** Publishes an equal split between the payer and one debtor in `circleId`, paid by `payer`. */
async function publishPairBill(request: APIRequestContext, payer: Session, debtorUserId: string, circleId: string, name: string, totalMinor: number) {
  const created = await ok<{ id: string }>(request, payer, 'POST', '/v1/bills', { circleId, title: name });
  const bill = await ok<BillDetail>(request, payer, 'GET', `/v1/bills/${created.id}`);
  const me = bill.participants.find((p) => p.userId === payer.user.id)!;
  const other = bill.participants.find((p) => p.userId === debtorUserId)!;
  expect(other, 'debtor is a participant of the circle bill').toBeTruthy();
  // The payer's source account: without one the bill waits and its obligations are not simplified.
  const context = await ok<{ accounts: { id: string; name: string }[] }>(request, payer, 'GET', '/v1/bills/context');
  const saved = await ok<{ version: number }>(request, payer, 'PUT', `/v1/bills/${bill.id}/draft`, {
    expectedVersion: bill.version,
    title: name,
    occurredAt: bill.occurredAt,
    circleId,
    splitMode: 'equal',
    participants: [me, other].map((p) => ({ id: p.id, userId: p.userId })),
    items: [{ id: crypto.randomUUID(), name: 'Martabak DEMO', unitPriceMinor: totalMinor }],
    payers: [{ participantId: me.id, amountPaidMinor: totalMinor, ledgerAccountId: context.accounts[0]?.id }],
  });
  await ok(request, payer, 'POST', `/v1/bills/${bill.id}/publish`, { expectedVersion: saved.version });
}

test('J11b: simplify preview and apply in the UI keep every net; Lunasi semua opens the simplified pay sheet', async ({ browser, request }) => {
  test.setTimeout(240_000);
  const andiS = await session(request, 'andi');
  const budiS = await session(request, 'budi');
  const citraS = await session(request, 'citra');
  const [a, b, c] = [andiS.user.id, budiS.user.id, citraS.user.id];

  // A fresh circle with simplify on: Budi owes Andi 30.000 and Citra owes Budi 30.000.
  const circle = await ok<{ id: string }>(request, andiS, 'POST', '/v1/circles', {
    name: `Simplify J11 ${uniq()}`,
    type: 'friends',
    settings: { simplifyDebts: true },
    memberIds: [b, c],
  });
  const circleId = circle.id;
  await publishPairBill(request, andiS, b, circleId, `Pair AB ${uniq()}`, 6_000_000);
  await publishPairBill(request, budiS, c, circleId, `Pair BC ${uniq()}`, 6_000_000);

  type Balances = { parties: { key: string; netMinor: number }[]; debts: { fromKey: string; toKey: string; amountMinor: number }[]; simplify: { improves: boolean; canApply: boolean; beforeCount: number; afterCount: number } };
  const before = await ok<Balances>(request, budiS, 'GET', `/v1/circles/${circleId}/balances`);
  const net = (x: Balances, id: string) => x.parties.find((p) => p.key === `user:${id}`)?.netMinor ?? 0;
  expect([net(before, a), net(before, b), net(before, c)]).toEqual([3_000_000, 0, -3_000_000]);
  expect(before.simplify).toMatchObject({ improves: true, canApply: true, beforeCount: 2, afterCount: 1 });

  // Budi previews and applies in the Saldo tab.
  const budi = await openAs(browser, request, 'budi', `/circles/${circleId}?tab=lifecycle.balances`);
  await expect(budi.getByTestId('balances-tab')).toBeVisible();
  await budi.getByTestId('balances-simplify-preview').click();
  await expect(budi.getByTestId('balances-simplify-sheet')).toBeVisible();
  await expect(budi.getByTestId('balances-simplify-nets')).toBeVisible();
  await expect(budi.getByTestId('balances-simplify-after')).toContainText('Rp 30.000');
  await budi.getByTestId('balances-simplify-apply').click();
  await expect(budi.getByTestId('balances-simplify-sheet')).toBeHidden();
  await closeAs(budi);

  const after = await ok<Balances>(request, budiS, 'GET', `/v1/circles/${circleId}/balances`);
  expect([net(after, a), net(after, b), net(after, c)], 'nets unchanged by simplify').toEqual([3_000_000, 0, -3_000_000]);
  expect(after.debts, 'one transfer left: Citra -> Andi').toEqual([expect.objectContaining({ fromKey: `user:${c}`, toKey: `user:${a}`, amountMinor: 3_000_000 })]);

  // Citra: Lunasi semua -> pay sheet to Andi for 30.000.
  const citra = await openAs(browser, request, 'citra', `/circles/${circleId}?tab=lifecycle.balances`);
  await expect(citra.getByTestId('balances-my-net-amount')).toHaveText('Rp 30.000');
  await citra.getByTestId('balances-settle-all').click();
  await expect(citra.getByTestId('balances-settle-all-sheet')).toBeVisible();
  await citra.getByTestId('balances-settle-open-0').click();
  await expect(citra).toHaveURL(/\/settle\//);
  await expect(citra.getByTestId('settle-headline')).toContainText('Bayar Rp 30.000 ke Andi');
  await closeAs(citra);
});
