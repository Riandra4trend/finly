// Receipt scanning journeys (F3) on Expo web.
//
// Real API (DEMO seed; the OCR runs for real on a DEMO receipt image):
//   E2E_REAL_API=1 EXPO_PUBLIC_API_URL=http://localhost:4000 pnpm --filter @finly/mobile e2e receipts
// - Andi starts a bill, uploads the DEMO receipt "demo-warung.png" through the
//   file chooser, waits for the scan, reviews (4 items, "Cocok dengan total
//   struk"), renames an item, and uses it for the bill (total Rp 109.500).
// Without E2E_REAL_API the receipts endpoints are mocked in the browser:
// drag and drop, the blur retake prompt, progress, and the review screen
// (overlays, row selection, reconciliation badge).
import { expect, test, type Page, type Route } from '@playwright/test';

import { completeOnboarding } from './identityFlows';
import { MOCK_PIN } from './identityMock';
import { API_URL, mockApi, useRealApi } from './mockApi';

/** The DEMO receipt image rendered by services/api (fixtures:receipts). */
const warung = () => `${test.info().project.testDir}/../../../services/api/src/modules/receipts/fixtures/demo-warung.png`;

async function signInByEmail(page: Page, email: string) {
  await page.goto('/');
  await expect(page.getByTestId('sign-in-screen')).toBeVisible();
  await page.getByTestId('sign-in-channel-email').click();
  await page.getByTestId('sign-in-email').fill(email);
  await page.getByTestId('sign-in-submit').click();
  await expect(page.getByTestId('verify-screen')).toBeVisible();
  const code = (await page.getByTestId('verify-dev-code').innerText()).match(/\d{6}/)?.[0];
  expect(code).toBeTruthy();
  await page.getByTestId('verify-code').fill(code!);
  await expect(page.getByTestId('beranda-screen')).toBeVisible();
}

test.describe('receipts against the real API', () => {
  test.skip(!useRealApi, 'needs the running API with its DEMO seed (E2E_REAL_API=1)');

  test('scan a DEMO receipt, review it and use it for a new bill', async ({ page }) => {
    test.setTimeout(180_000);
    await signInByEmail(page, 'andi@example.com');

    await page.goto('/bills/new');
    await expect(page.getByTestId('bill-new-screen')).toBeVisible();
    await page.getByTestId('bill-new-circle-none').click();
    await page.getByTestId('bill-new-scan').click();
    await expect(page.getByTestId('receipt-scan-screen')).toBeVisible();

    const chooser = page.waitForEvent('filechooser');
    await page.getByTestId('receipt-capture-gallery').click();
    await (await chooser).setFiles(warung());
    await expect(page.getByTestId('receipt-photo-0')).toContainText('Siap', { timeout: 30_000 });

    await page.getByTestId('receipt-capture-process').click();
    await expect(page.getByTestId('receipt-review')).toBeVisible({ timeout: 90_000 });
    await expect(page.getByTestId('receipt-reconcile').first()).toHaveText('Cocok dengan total struk');
    await expect(page.getByTestId('receipt-items')).toContainText('Nasi Goreng Spesial');
    await expect(page.getByTestId('receipt-items')).toContainText('Es Teh Manis');
    await expect(page.getByTestId('receipt-computed-total')).toHaveText('Rp 109.500');

    // Row ↔ image: selecting a row highlights its box.
    await page.getByTestId('receipt-item-1').click();
    await expect(page.getByTestId('receipt-item-1')).toHaveAttribute('aria-selected', 'true');

    // Fix a name, then use the list for the bill.
    await page.getByTestId('receipt-item-edit-0').click();
    await page.getByTestId('bill-item-name').fill('Nasi Goreng Spesial Pedas');
    await page.getByTestId('bill-item-save').click();
    await expect(page.getByTestId('receipt-items')).toContainText('Nasi Goreng Spesial Pedas');

    await page.getByTestId('receipt-apply').click();
    await expect(page.getByTestId('bill-editor')).toBeVisible({ timeout: 30_000 });
    await page.getByTestId('bill-step-items').click();
    await expect(page.getByTestId('bill-total')).toHaveText('Rp 109.500');
    await expect(page.getByText('Nasi Goreng Spesial Pedas')).toBeVisible();
  });
});

test.describe('receipts with a mocked API', () => {
  test.skip(useRealApi, 'uses mocked receipts responses');

  const billId = '01900000-0000-7000-8000-0000000000c1';
  const scanId = '01900000-0000-7000-8000-0000000000d1';
  const imageFileId = '01900000-0000-7000-8000-0000000000e1';
  const now = new Date().toISOString();
  const box = (y: number) => ({ x: 36, y, w: 518, h: 24 });
  const draft = {
    merchant: 'Warung Nusantara Demo',
    occurredAt: now,
    printedTotalMinor: 5_000_000,
    items: [
      { id: '01900000-0000-7000-8000-0000000000f1', name: 'Nasi Goreng DEMO', qty: 1, unitPriceMinor: 3_500_000, lineTotalMinor: null, discountMinor: null, taxInclusive: false, bbox: box(300), assignments: [] },
      { id: '01900000-0000-7000-8000-0000000000f2', name: 'Es Teh DEMO', qty: 2, unitPriceMinor: 750_000, lineTotalMinor: null, discountMinor: null, taxInclusive: false, bbox: box(342), assignments: [] },
    ],
    charges: [],
    discounts: [],
  };
  const scan = (over: Record<string, unknown>) => ({
    id: scanId,
    billId,
    status: 'done',
    progress: 100,
    error: null,
    pageCount: 1,
    image: { fileId: imageFileId, url: `${API_URL}/v1/files/${imageFileId}/content?exp=1&sig=demo`, width: 640, height: 954 },
    lines: [
      { text: 'Nasi Goreng DEMO 35.000', bbox: box(300), confidence: 0.95, used: true },
      { text: '2 x 7.500 15.000', bbox: box(342), confidence: 0.95, used: true },
      { text: 'Kerupuk 3.000', bbox: box(384), confidence: 0.9, used: false },
    ],
    draft,
    lowConfidenceIds: ['01900000-0000-7000-8000-0000000000f2'],
    regions: {},
    totals: {
      itemsSubtotalMinor: 5_000_000,
      discountTotalMinor: 0,
      chargesTotalMinor: 0,
      computedTotalMinor: 5_000_000,
      printedTotalMinor: 5_000_000,
      differenceMinor: 0,
      matches: true,
      chargeAmounts: {},
    },
    duplicates: [],
    source: 'rules',
    notifyWhenDone: false,
    appliedAt: null,
    createdAt: now,
    finishedAt: now,
    ...over,
  });

  async function mockReceipts(page: Page) {
    const api = new URL(API_URL);
    const json = (route: Route, status: number, body: unknown) =>
      route.fulfill({ status, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    let uploads = 0;
    let polls = 0;
    await page.route(
      (url) => url.origin === api.origin && url.pathname.startsWith('/v1/receipts'),
      async (route) => {
        const request = route.request();
        const { pathname } = new URL(request.url());
        if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' } });
        if (pathname === '/v1/receipts/photos') {
          uploads += 1;
          // The second photo is blurry: the app offers a retake.
          const blurry = uploads === 2;
          return json(route, 201, {
            fileId: `01900000-0000-7000-8000-0000000001${String(uploads).padStart(2, '0')}`,
            width: 640,
            height: 954,
            url: `${API_URL}/v1/files/${imageFileId}/content?exp=1&sig=demo`,
            quality: { ok: !blurry, issues: blurry ? ['blurry'] : [], sharpness: blurry ? 20 : 3600, brightness: 245 },
            duplicates: [],
          });
        }
        if (pathname === '/v1/receipts/scans' && request.method() === 'POST') return json(route, 201, scan({ status: 'queued', progress: 0, image: null, lines: [], draft: null, totals: null }));
        if (pathname === `/v1/receipts/scans/${scanId}` && request.method() === 'GET') {
          polls += 1;
          return json(route, 200, polls < 3 ? scan({ status: 'processing', progress: 40 * polls, image: null, lines: [], draft: null, totals: null }) : scan({}));
        }
        if (pathname === `/v1/receipts/scans/${scanId}/draft`) return json(route, 200, scan({}));
        if (pathname === '/v1/receipts/scans') return json(route, 200, { items: [] });
        return json(route, 404, { type: '/problems/not_found', title: 'Not found', status: 404, code: 'not_found' });
      },
    );
    await page.route(
      (url) => url.origin === api.origin && url.pathname === `/v1/files/${imageFileId}/content`,
      (route) => route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'image/png' }, path: warung() }),
    );
  }

  test('drop photos, keep a blurry one, follow progress and review the result', async ({ page }) => {
    await mockApi(page);
    await mockReceipts(page);
    await page.goto('/');
    await page.getByTestId('sign-in-phone').fill('0812 3456 7890');
    await page.getByTestId('sign-in-submit').click();
    const code = (await page.getByTestId('verify-dev-code').innerText()).match(/\d{6}/)?.[0];
    await page.getByTestId('verify-code').fill(code!);
    await completeOnboarding(page, { displayName: 'Andi Demo', pin: MOCK_PIN });
    await expect(page.getByTestId('beranda-screen')).toBeVisible();

    await page.goto(`/bills/${billId}/scan`);
    await expect(page.getByTestId('receipt-capture')).toBeVisible();

    // Drag and drop two photos (web).
    // The page fetches the DEMO image from the mocked file URL and drops it as two files.
    const dataTransfer = await page.evaluateHandle(async (url) => {
      const blob = await (await fetch(url)).blob();
      const dt = new DataTransfer();
      dt.items.add(new File([blob], 'struk-1.png', { type: 'image/png' }));
      dt.items.add(new File([blob], 'struk-2.png', { type: 'image/png' }));
      return dt;
    }, `${API_URL}/v1/files/${imageFileId}/content?exp=1&sig=demo`);
    await page.getByTestId('receipt-dropzone').dispatchEvent('drop', { dataTransfer });

    // The blurry photo asks for a retake; keep it.
    await expect(page.getByText('Foto kurang jelas')).toBeVisible();
    await page.getByRole('button', { name: 'Tetap pakai' }).click();
    await expect(page.getByTestId('receipt-photo-0')).toContainText('Siap');
    await expect(page.getByTestId('receipt-photo-1')).toContainText('Buram');

    await page.getByTestId('receipt-capture-process').click();
    await expect(page.getByTestId('receipt-scan-progress')).toBeVisible();
    await expect(page.getByTestId('receipt-review')).toBeVisible({ timeout: 20_000 });

    await expect(page.getByTestId('receipt-reconcile').first()).toHaveText('Cocok dengan total struk');
    await expect(page.getByTestId('receipt-items')).toContainText('Nasi Goreng DEMO');
    await expect(page.getByTestId('receipt-items')).toContainText('Cek lagi');

    // Tapping a box on the image selects its row.
    await page.getByTestId('receipt-overlay-01900000-0000-7000-8000-0000000000f2').click();
    await expect(page.getByTestId('receipt-item-1')).toHaveAttribute('aria-selected', 'true');
    await page.getByTestId('receipt-zoom-in').click();
    await expect(page.getByTestId('receipt-zoom-level')).toHaveText('1.5x');

    // A different printed total shows the difference.
    await page.getByTestId('receipt-printed-total-field').fill('53000');
    await expect(page.getByTestId('receipt-reconcile').first()).toHaveText('Selisih Rp 3.000');

    // An unrecognized line can be added as an item.
    await page.getByTestId('receipt-overlay-line:2').click();
    await page.getByRole('button', { name: 'Tambah', exact: true }).click();
    await expect(page.getByTestId('bill-item-name')).toHaveValue('Kerupuk');
    await page.getByTestId('bill-item-save').click();
    await expect(page.getByTestId('receipt-reconcile').first()).toHaveText('Cocok dengan total struk');
  });
});
