// Split-bill journeys (F3, F4) on Expo web.
//
// Real API (DEMO seed from services/api/src/seed/bills.ts):
//   E2E_REAL_API=1 EXPO_PUBLIC_API_URL=http://localhost:4000 pnpm --filter @finly/mobile e2e bills
// - Andi (payer) sees Piutang/Utang on Beranda, opens "Makan malam DEMO" as "Kamu yang bayar",
//   creates a bill in "Nongkrong DEMO", splits it equally and publishes it;
// - Budi (participant) sees it as "Kamu perlu bayar" with the amount and recipient, and claims
//   an item on the self-claim draft "Pizza DEMO".
// Users sign in by email so these tests do not share OTP resend limits with smoke.spec.ts (phone).
// Without E2E_REAL_API the bills endpoints are mocked in the browser (list, summary, widgets).
import { expect, test, type Page, type Route } from '@playwright/test';

import { completeOnboarding } from './identityFlows';
import { MOCK_PIN } from './identityMock';
import { API_URL, mockApi, useRealApi } from './mockApi';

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

test.describe('bills against the real API', () => {
  test.skip(!useRealApi, 'needs the running API with its DEMO seed (E2E_REAL_API=1)');
  test.describe.configure({ mode: 'serial' });

  const title = `Martabak E2E ${Date.now() % 100000}`;

  test('payer: Beranda cards, payer view, create, split equally and publish', async ({ page }) => {
    await signInByEmail(page, 'andi@example.com');

    // Beranda: two separate cards with a total and a count.
    await expect(page.getByTestId('bills-widget-piutang')).toBeVisible();
    await expect(page.getByTestId('bills-widget-utang')).toBeVisible();
    await expect(page.getByTestId('bills-widget-piutang-total')).toContainText('Rp');
    await expect(page.getByTestId('bills-widget-utang-count')).toContainText('tagihan');

    // Piutang → Patungan filtered → the seeded dinner, in the payer role.
    await page.getByTestId('bills-widget-piutang').click();
    await expect(page.getByTestId('patungan-screen')).toBeVisible();
    await page.getByText('Makan malam DEMO').first().click();
    await expect(page.getByTestId('bill-published')).toBeVisible();
    await expect(page.getByTestId('bill-role-payer')).toContainText('Kamu yang bayar');
    await expect(page.getByTestId('bill-payer-rows')).toContainText('Budi');
    await expect(page.getByTestId('bill-payer-rows')).toContainText('Belum bayar');

    // New bill in the circle, members preselected.
    await page.goto('/bills/new');
    await expect(page.getByTestId('bill-new-screen')).toBeVisible();
    await page.getByText(/Nongkrong DEMO/).first().click();
    await page.getByTestId('bill-new-manual').click();
    await expect(page.getByTestId('bill-editor')).toBeVisible();
    await page.getByTestId('bill-step-items').click();
    await page.getByTestId('bill-title').fill(title);
    await page.getByTestId('bill-add-item').click();
    await page.getByTestId('bill-item-name').fill('Martabak manis');
    await page.getByTestId('bill-item-price-field').fill('90000');
    await page.getByTestId('bill-item-save').click();
    await expect(page.getByTestId('bill-total')).toHaveText('Rp 90.000');

    await page.getByTestId('bill-step-people').click();
    await expect(page.getByTestId('bill-participants')).toContainText('Budi');
    await expect(page.getByTestId('bill-participants')).toContainText('Citra');

    await page.getByTestId('bill-step-split').click();
    await page.getByTestId('bill-mode-equal').click();

    await page.getByTestId('bill-step-summary').click();
    await expect(page.getByTestId('bill-summary-total')).toHaveText('Rp 90.000');
    await expect(page.getByTestId('bill-summary-shares')).toContainText('Rp 30.000');
    // "Kenapa segini?"
    await page.getByTestId('bill-summary-row-1').click();
    await expect(page.getByTestId('bill-why-sheet')).toBeVisible();
    await expect(page.getByTestId('bill-why-total')).toHaveText('Rp 30.000');
    await page.getByTestId('bill-why-sheet').getByRole('button', { name: 'Tutup' }).click();
    await expect(page.getByTestId('bill-why-sheet')).toBeHidden();

    await page.getByTestId('bill-publish').click();
    await expect(page.getByTestId('bill-published')).toBeVisible();
    await expect(page.getByTestId('bill-role-payer')).toBeVisible();
    await expect(page.getByTestId('bill-payer-remaining')).toHaveText('Rp 60.000');
    await expect(page.getByTestId('bill-payer-rows')).toContainText('Budi');
  });

  test('participant: sees what to pay and claims an item', async ({ page }) => {
    await signInByEmail(page, 'budi@example.com');
    await expect(page.getByTestId('bills-widget-utang-total')).not.toHaveText('Rp 0');

    await page.getByTestId('home-shortcut-patungan').click();
    await expect(page.getByTestId('patungan-screen')).toBeVisible();
    // Beranda (still mounted under Patungan) lists the bill's posting too, so the tap is scoped to Patungan.
    await page.getByTestId('patungan-screen').getByText(title).first().click();
    await expect(page.getByTestId('bill-participant-view')).toBeVisible();
    await expect(page.getByTestId('bill-role-participant')).toContainText('Kamu perlu bayar');
    await expect(page.getByTestId('bill-participant-headline')).toHaveText('Bayar Rp 30.000 ke Andi');
    await expect(page.getByTestId('bill-pay-now')).toBeVisible();
    await expect(page.getByTestId('bill-my-breakdown-total')).toHaveText('Rp 30.000');

    // Self-claim draft.
    await page.getByTestId('screen-back').click();
    await expect(page.getByTestId('patungan-screen')).toBeVisible();
    await page.getByTestId('patungan-view-draft').click();
    await page.getByTestId('patungan-screen').getByText('Pizza DEMO').first().click();
    await expect(page.getByTestId('bill-claim-screen')).toBeVisible();
    const item = page.getByTestId('bill-claim-item-1');
    const before = await item.getAttribute('aria-checked');
    await item.click();
    await expect(item).toHaveAttribute('aria-checked', before === 'true' ? 'false' : 'true');
  });
});

test.describe('bills with a mocked API', () => {
  test.skip(useRealApi, 'uses mocked bills responses');

  test('Beranda cards and the Patungan list show roles and open amounts', async ({ page }) => {
    await mockApi(page);
    const now = new Date().toISOString();
    const creator = { id: '01900000-0000-7000-8000-000000000001', displayName: 'Andi', username: 'andi', avatarUrl: null };
    const bill = (over: Record<string, unknown>) => ({
      id: '01900000-0000-7000-8000-0000000000b1',
      title: 'Makan malam DEMO',
      merchant: null,
      occurredAt: now,
      status: 'published',
      selfClaim: false,
      totalMinor: 18_942_000,
      currency: 'IDR',
      circleId: null,
      circleName: null,
      creator,
      participantCount: 3,
      myRole: 'payer',
      myShareMinor: 6_121_500,
      owedToMeMinor: 12_820_500,
      iOweMinor: 0,
      settledCount: 0,
      obligationCount: 2,
      updatedAt: now,
      ...over,
    });
    const json = (route: Route, body: unknown) =>
      route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    // Registered after mockApi, so these routes win for the bills endpoints.
    const api = new URL(API_URL);
    const isPath = (path: string) => (url: URL) => url.origin === api.origin && url.pathname === path;
    await page.route(isPath('/v1/bills/summary'), (route) =>
      json(route, { receivable: { totalMinor: 12_820_500, count: 2 }, payable: { totalMinor: 2_500_000, count: 1 } }),
    );
    await page.route(isPath('/v1/bills'), (route) =>
      json(route, {
        items: [bill({}), bill({ id: '01900000-0000-7000-8000-0000000000b2', title: 'Kopi sore DEMO', myRole: 'participant', owedToMeMinor: 0, iOweMinor: 2_500_000 })],
        nextCursor: null,
      }),
    );

    await page.goto('/');
    await page.getByTestId('sign-in-phone').fill('0812 3456 7890');
    await page.getByTestId('sign-in-submit').click();
    const code = (await page.getByTestId('verify-dev-code').innerText()).match(/\d{6}/)?.[0];
    await page.getByTestId('verify-code').fill(code!);
    await completeOnboarding(page, { displayName: 'Andi Demo', pin: MOCK_PIN });
    await expect(page.getByTestId('beranda-screen')).toBeVisible();

    await expect(page.getByTestId('bills-widget-piutang-total')).toHaveText('Rp 128.205');
    await expect(page.getByTestId('bills-widget-piutang-count')).toHaveText('2 tagihan');
    await expect(page.getByTestId('bills-widget-utang-total')).toHaveText('Rp 25.000');
    await expect(page.getByTestId('bills-widget-utang-count')).toHaveText('1 tagihan');

    await page.getByTestId('bills-widget-utang').click();
    await expect(page.getByTestId('patungan-screen')).toBeVisible();
    await expect(page.getByText('Makan malam DEMO')).toBeVisible();
    await expect(page.getByText('Kopi sore DEMO')).toBeVisible();
    await expect(page.getByText('Belum terkumpul')).toBeVisible();
    await expect(page.getByText('Kamu perlu bayar').first()).toBeVisible();
  });
});
