// Journeys 9, 10 and 12 (receipts, bills self-claim, lifecycle guests):
// 9.  Andi uploads the DEMO receipt image -> OCR (tesseract.js) -> items in
//     the draft -> equal split in "Nongkrong DEMO" -> publish.
// 10. Self-claim: Budi and Citra claim items in two browser sessions at the
//     same time; no update is lost (the shared item has both).
// 12. Guest: Andi adds a guest to a bill; the guest opens /g/<token> signed
//     out, sees the amount and masked details, taps "Tandai sudah bayar";
//     Andi is notified.
import { expect, test } from '@playwright/test';

import { useRealApi } from '../mockApi';
import { call, closeAll, closeAs, demoCircleId, hideDevErrorToast, ok, openAs, session, uniq } from './helpers';

test.skip(!useRealApi, 'journeys need the running API with its DEMO seed (E2E_REAL_API=1)');
test.afterEach(() => closeAll());
test.describe.configure({ mode: 'serial' });

const receipt = () => `${test.info().project.testDir}/../../../services/api/src/modules/receipts/fixtures/demo-warung.png`;

interface BillDetail {
  id: string;
  version: number;
  status: string;
  totalMinor: number;
  occurredAt: string;
  items: { id: string; name: string; assignments: { participantId: string; weight: number }[] }[];
  participants: { id: string; userId: string | null; displayName: string }[];
  obligations: { id: string; debtorUserId: string | null; debtorParticipantId: string | null; amountMinor: number; status: string }[];
}

test('J9: scan a DEMO receipt -> OCR -> items in the draft -> publish', async ({ browser, request }) => {
  test.setTimeout(300_000);
  const andiS = await session(request, 'andi');
  const andi = await openAs(browser, request, 'andi', '/bills/new');
  await expect(andi.getByTestId('bill-new-screen')).toBeVisible();
  await andi.getByText(/Nongkrong DEMO/).first().click();
  await andi.getByTestId('bill-new-scan').click();
  await expect(andi.getByTestId('receipt-scan-screen')).toBeVisible();
  const chooser = andi.waitForEvent('filechooser');
  await andi.getByTestId('receipt-capture-gallery').click();
  await (await chooser).setFiles(receipt());
  await expect(andi.getByTestId('receipt-photo-0')).toContainText('Siap', { timeout: 30_000 });
  await andi.getByTestId('receipt-capture-process').click();
  await expect(andi.getByTestId('receipt-review')).toBeVisible({ timeout: 120_000 });
  await expect(andi.getByTestId('receipt-items')).toContainText('Nasi Goreng Spesial');
  await expect(andi.getByTestId('receipt-computed-total')).toHaveText('Rp 109.500');
  // A React DOM warning (nested <button> in the review rows) opens Expo's dev error toast over the footer.
  await hideDevErrorToast(andi);
  await andi.getByTestId('receipt-apply').click();
  await expect(andi.getByTestId('bill-editor')).toBeVisible({ timeout: 30_000 });
  await andi.getByTestId('bill-step-items').click();
  await expect(andi.getByTestId('bill-total')).toHaveText('Rp 109.500');
  const title = `Struk J9 ${uniq()}`;
  await andi.getByTestId('bill-title').fill(title);
  await andi.getByTestId('bill-step-people').click();
  await expect(andi.getByTestId('bill-participants')).toContainText('Budi');
  await andi.getByTestId('bill-step-split').click();
  await andi.getByTestId('bill-mode-equal').click();
  await andi.getByTestId('bill-step-summary').click();
  await expect(andi.getByTestId('bill-summary-total')).toHaveText('Rp 109.500');
  await andi.getByTestId('bill-publish').click();
  await expect(andi.getByTestId('bill-published')).toBeVisible();
  const billId = new URL(andi.url()).pathname.split('/')[2]!;
  await closeAs(andi);
  const d = await ok<BillDetail>(request, andiS, 'GET', `/v1/bills/${billId}`);
  expect(d.status).toBe('published');
  expect(d.totalMinor).toBe(10_950_000);
  expect(d.items.length).toBeGreaterThanOrEqual(4);
  expect(d.obligations.reduce((a, o) => a + o.amountMinor, 0), 'two debtors owe two thirds').toBe(10_950_000 - 3_650_000);
});

test('J10: two sessions self-claim items at the same time without losing updates', async ({ browser, request }) => {
  test.setTimeout(240_000);
  const andiS = await session(request, 'andi');
  const budiS = await session(request, 'budi');
  const citraS = await session(request, 'citra');
  const circleId = await demoCircleId(request, andiS);
  const created = await ok<{ id: string }>(request, andiS, 'POST', '/v1/bills', { circleId, title: `Klaim J10 ${uniq()}` });
  const bill = await ok<BillDetail>(request, andiS, 'GET', `/v1/bills/${created.id}`);
  const parts = bill.participants.filter((p) => [andiS.user.id, budiS.user.id, citraS.user.id].includes(p.userId ?? ''));
  const andiP = parts.find((p) => p.userId === andiS.user.id)!;
  const items = ['Pizza DEMO', 'Pasta DEMO', 'Salad DEMO', 'Es teh DEMO'].map((name, i) => ({ id: crypto.randomUUID(), name, unitPriceMinor: (i + 2) * 1_000_000 }));
  const saved = await ok<{ version: number }>(request, andiS, 'PUT', `/v1/bills/${bill.id}/draft`, {
    expectedVersion: bill.version,
    title: `Klaim J10 ${uniq()}`,
    occurredAt: bill.occurredAt,
    circleId,
    splitMode: 'by_item',
    selfClaim: true,
    participants: parts.map((p) => ({ id: p.id, userId: p.userId })),
    items,
    payers: [{ participantId: andiP.id, amountPaidMinor: items.reduce((a, i) => a + i.unitPriceMinor, 0) }],
  });
  expect(saved.version).toBeGreaterThan(0);

  const budi = await openAs(browser, request, 'budi', `/bills/${bill.id}`);
  const citra = await openAs(browser, request, 'citra', `/bills/${bill.id}`);
  await expect(budi.getByTestId('bill-claim-screen')).toBeVisible();
  await expect(citra.getByTestId('bill-claim-screen')).toBeVisible();

  // Same moment: Budi takes item 0, Citra item 1, both take item 2.
  await Promise.all([budi.getByTestId('bill-claim-item-0').click(), citra.getByTestId('bill-claim-item-1').click()]);
  await Promise.all([budi.getByTestId('bill-claim-item-2').click(), citra.getByTestId('bill-claim-item-2').click()]);
  await expect(budi.getByTestId('bill-claim-item-0')).toHaveAttribute('aria-checked', 'true');
  await expect(citra.getByTestId('bill-claim-item-1')).toHaveAttribute('aria-checked', 'true');

  // The server keeps every claim.
  await expect
    .poll(async () => {
      const d = await ok<BillDetail>(request, andiS, 'GET', `/v1/bills/${bill.id}`);
      const who = (i: number) =>
        d.items[i]!.assignments
          .filter((a) => a.weight > 0)
          .map((a) => d.participants.find((p) => p.id === a.participantId)?.userId)
          .sort()
          .join(',');
      return [who(0), who(1), who(2)].join('|');
    }, { timeout: 15_000 })
    .toBe([budiS.user.id, citraS.user.id, [budiS.user.id, citraS.user.id].sort().join(',')].join('|'));

  // Realtime: each sees the other's claim on the shared item without reloading.
  await expect(budi.getByTestId('bill-claim-item-2')).toContainText('Dibagi 2 orang');
  await expect(citra.getByTestId('bill-claim-item-2')).toContainText('Dibagi 2 orang');
  await expect(budi.getByTestId('bill-claim-item-1')).not.toContainText('Belum ada pemilik');
  await expect(citra.getByTestId('bill-claim-item-0')).not.toContainText('Belum ada pemilik');
  await closeAs(budi);
  await closeAs(citra);
});

test('J12: guest link signed out; amount and masked details; Tandai sudah bayar notifies the payer', async ({ browser, request }) => {
  test.setTimeout(240_000);
  const andiS = await session(request, 'andi');
  const andi = await openAs(browser, request, 'andi', '/bills/new');
  await andi.getByText(/Nongkrong DEMO/).first().click();
  await andi.getByTestId('bill-new-manual').click();
  await andi.getByTestId('bill-step-items').click();
  const title = `Tamu J12 ${uniq()}`;
  await andi.getByTestId('bill-title').fill(title);
  await andi.getByTestId('bill-add-item').click();
  await andi.getByTestId('bill-item-name').fill('Sate kambing');
  await andi.getByTestId('bill-item-price-field').fill('160000');
  await andi.getByTestId('bill-item-save').click();
  await andi.getByTestId('bill-step-people').click();
  await andi.getByTestId('bill-add-guest').click();
  await andi.getByTestId('bill-guest-name').fill('Eko DEMO');
  await andi.getByTestId('bill-guest-phone').fill('081100000099');
  await andi.getByTestId('bill-guest-save').click();
  await expect(andi.getByTestId('bill-participants')).toContainText('Eko DEMO');
  await andi.getByTestId('bill-step-split').click();
  await andi.getByTestId('bill-mode-equal').click();
  await andi.getByTestId('bill-step-summary').click();
  await expect(andi.getByTestId('bill-summary-shares')).toContainText('Rp 40.000');
  await andi.getByTestId('bill-publish').click();
  await expect(andi.getByTestId('bill-published')).toBeVisible();
  await expect(andi.getByTestId('lifecycle-guests')).toContainText('Eko DEMO');
  const billId = new URL(andi.url()).pathname.split('/')[2]!;
  await closeAs(andi);

  const d = await ok<BillDetail>(request, andiS, 'GET', `/v1/bills/${billId}`);
  const guest = d.participants.find((p) => p.userId === null)!;
  const link = await ok<{ token: string; url: string }>(request, andiS, 'POST', `/v1/bills/${billId}/guests/${guest.id}/link`, {});
  const notesBefore = await ok<{ items: { id: string }[] }>(request, andiS, 'GET', '/v1/notifications?limit=50');

  // Signed out: a fresh context without tokens.
  const ctx = await browser.newContext();
  const g = await ctx.newPage();
  await g.goto(`/g/${link.token}`);
  await expect(g.getByTestId('guest-page')).toBeVisible();
  await expect(g.getByTestId('guest-page-header')).toContainText('Eko DEMO');
  await expect(g.getByTestId('guest-share-total')).toHaveText('Rp 40.000');
  await expect(g.getByTestId('guest-obligation-0')).toContainText('Bayar Rp 40.000 ke Andi');
  await expect(g.getByTestId('guest-method-0-0')).toContainText('••••');
  await expect(g.locator('body')).not.toContainText('1234567890');
  await g.getByTestId('guest-mark-paid-0').click();
  await expect(g.getByTestId('guest-obligation-status-0')).toHaveText('Menunggu konfirmasi');
  await ctx.close();

  // Nothing about the bill leaks without the token.
  const anon = await call(request, null, 'GET', `/v1/bills/${billId}`);
  expect(anon.status).toBe(401);

  const notesAfter = await ok<{ items: { id: string; type: string; data: Record<string, unknown> }[] }>(request, andiS, 'GET', '/v1/notifications?limit=50');
  const seen = new Set(notesBefore.items.map((n) => n.id));
  const fresh = notesAfter.items.filter((n) => !seen.has(n.id));
  expect(fresh.some((n) => JSON.stringify(n.data).includes(billId)), `payer notified: ${fresh.map((n) => n.type).join(',')}`).toBe(true);
});
