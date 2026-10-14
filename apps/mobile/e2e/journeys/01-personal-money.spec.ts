// Journeys 1 and 2 (identity, money) against the real API on Expo web:
//   E2E_REAL_API=1 EXPO_PUBLIC_API_URL=http://localhost:4000 pnpm --filter @finly/mobile exec playwright test e2e/journeys
// 1. A new user signs in with phone OTP (dev code), completes onboarding
//    (profile, username, PIN) and adds BCA with an opening balance.
// 2. Adds an expense "50rb" and a transfer BCA -> GoPay with a fee; the list,
//    balances and this-month spending are right and the transfer is not
//    spending; edits and deletes with undo.
// The new user's session is cached as "rina" for later journeys.
import { expect, test } from '@playwright/test';

import { tapPin, uniqueUsername } from '../identityFlows';
import { useRealApi } from '../mockApi';
import { call, ok, RINA_PIN as PIN, rupiahToMinor, saveSession, toast, type Session } from './helpers';

test.skip(!useRealApi, 'journeys need the running API with its DEMO seed (E2E_REAL_API=1)');
test.describe.configure({ mode: 'serial' });

interface Account {
  id: string;
  name: string;
  balanceMinor: number;
  registry: { code: string } | null;
}

test('J1+J2: new user onboarding with BCA, expense, transfer with fee, edit, delete with undo', async ({ page, request }) => {
  test.setTimeout(300_000);
  const phone = `0857${String(Date.now()).slice(-8)}`;
  const username = uniqueUsername('rina');

  // --- J1: sign in with the dev OTP ---
  await page.goto('/');
  await expect(page.getByTestId('sign-in-screen')).toBeVisible();
  await page.getByTestId('sign-in-phone').fill(phone);
  await page.getByTestId('sign-in-submit').click();
  await expect(page.getByTestId('verify-screen')).toBeVisible();
  const code = (await page.getByTestId('verify-dev-code').innerText()).match(/\d{6}/)?.[0];
  expect(code, 'dev OTP code is shown').toBeTruthy();
  await page.getByTestId('verify-code').fill(code!);

  // Onboarding: language, profile + username, PIN twice, goals.
  await expect(page.getByTestId('onboarding-language')).toBeVisible();
  await page.getByTestId('onboarding-lang-id').click();
  await page.getByTestId('onboarding-next').click();
  await expect(page.getByTestId('onboarding-profile')).toBeVisible();
  await page.getByTestId('onboarding-display-name').fill('Rina DEMO');
  await page.getByTestId('onboarding-username').fill(username);
  await expect(page.getByText(/tersedia$/)).toBeVisible();
  await page.getByTestId('onboarding-age').click();
  await page.getByTestId('onboarding-next').click();
  await expect(page.getByTestId('onboarding-pin')).toBeVisible();
  await tapPin(page, 'onboarding-pin-enter', PIN);
  await expect(page.getByTestId('onboarding-pin-confirm-dots')).toBeVisible();
  await tapPin(page, 'onboarding-pin-confirm', PIN);
  await expect(page.getByTestId('onboarding-goals')).toBeVisible();
  await page.getByTestId('onboarding-goal-auto_capture').click();
  await page.getByTestId('onboarding-goal-split_bill').click();
  await page.getByTestId('onboarding-next').click();

  // Accounts step: BCA with an opening balance of Rp 1.000.000.
  await expect(page.getByTestId('onboarding-accounts')).toBeVisible();
  await page.getByTestId('onboarding-account-search').fill('BCA');
  await page.getByTestId('onboarding-account-bca').click();
  await page.locator('[data-testid^="onboarding-account-balance-"]').first().fill('1000000');
  await page.getByTestId('onboarding-next').click();
  for (const step of ['capture', 'notifications', 'contacts']) {
    await expect(page.getByTestId(`onboarding-${step}`)).toBeVisible();
    await page.getByTestId('onboarding-next').click();
  }
  await expect(page.getByTestId('onboarding-social')).toBeVisible();
  await page.getByTestId('onboarding-finish').click();
  await expect(page.getByTestId('beranda-screen')).toBeVisible();
  await expect(page.getByTestId('beranda-profile')).toHaveAttribute('aria-label', 'Akun Rina DEMO');

  // Cache the session for later journeys (capture, imports).
  const raw = await page.evaluate(() => ({ t: window.localStorage.getItem('finly.auth.tokens'), u: window.localStorage.getItem('finly.auth.user') }));
  const s: Session = { ...(JSON.parse(raw.t!) as { accessToken: string; refreshToken: string }), user: JSON.parse(raw.u!) };
  saveSession('rina', { ...s, destination: phone });
  const me = await ok<{ username: string; hasPin: boolean; onboardingCompleted: boolean }>(request, s, 'GET', '/v1/me');
  expect(me.username).toBe(username);
  expect(me.hasPin).toBe(true);
  expect(me.onboardingCompleted).toBe(true);
  let accounts = (await ok<{ items: Account[] }>(request, s, 'GET', '/v1/accounts')).items;
  const bca = accounts.find((a) => a.registry?.code === 'bca');
  expect(bca, 'BCA account created in onboarding').toBeTruthy();
  expect(bca!.balanceMinor).toBe(100_000_000);
  await expect(page.getByTestId('home-net-worth')).toHaveText('Rp 1.000.000');

  // A GoPay account (Rp 100.000) for the transfer: Dompet > Akun Baru.
  await page.getByTestId('tab-dompet').click();
  await expect(page.getByTestId('dompet-card-BCA')).toBeVisible();
  await page.getByTestId('dompet-add-account').click();
  await page.getByTestId('account-type-ewallet').click();
  await page.getByTestId('account-provider').click();
  await page.getByTestId('registry-gopay').click();
  await page.getByTestId('account-name').fill('GoPay');
  await page.getByTestId('account-opening-field').fill('100rb');
  await page.getByTestId('account-save').click();
  await expect(page.getByTestId('account-detail-screen')).toBeVisible();
  await expect(page.getByTestId('account-balance')).toHaveText('Rp 100.000');

  // --- J2: expense "50rb" ---
  await page.goto('/beranda');
  const spend0 = rupiahToMinor(await page.getByTestId('home-month-spend').innerText());
  expect(spend0).toBe(0);
  await page.getByTestId('tab-catat').click();
  await page.getByTestId('record-expense').click();
  await expect(page.getByTestId('tx-new-screen')).toBeVisible();
  for (const key of ['5', '0', 'rb']) await page.getByTestId(`tx-amount-key-${key}`).click();
  await expect(page.getByTestId('tx-amount-field')).toHaveValue('50rb');
  await page.getByTestId('tx-category-makan_di_luar').click();
  await page.getByTestId('tx-account').click();
  await page.getByTestId('account-option-BCA').click();
  const merchant = `Warung J2 ${Date.now() % 100000}`;
  await page.getByTestId('tx-merchant').fill(merchant);
  await page.getByTestId('tx-save').click();
  await expect(toast(page, 'Transaksi tersimpan')).toBeVisible();

  // Transfer BCA -> GoPay Rp 200.000 with a Rp 2.500 fee.
  await page.goto('/beranda');
  await expect(page.getByTestId('home-month-spend')).toHaveText('Rp 50.000');
  await page.getByTestId('tab-catat').click();
  await page.getByTestId('record-transfer').click();
  await expect(page.getByTestId('tx-new-screen')).toBeVisible();
  for (const key of ['2', '0', '0', 'rb']) await page.getByTestId(`tx-amount-key-${key}`).click();
  await page.getByTestId('tx-account').click();
  await page.getByTestId('account-option-BCA').click();
  // Let the first picker close before opening the second (both list the same options).
  await expect(page.getByTestId('account-option-BCA')).toHaveCount(0);
  await page.getByTestId('tx-to-account').click();
  await page.getByTestId('account-option-GoPay').click();
  await page.getByTestId('tx-fee-field').fill('2500');
  await page.getByTestId('tx-save').click();
  await expect(toast(page, 'Transaksi tersimpan')).toBeVisible();

  accounts = (await ok<{ items: Account[] }>(request, s, 'GET', '/v1/accounts')).items;
  const byName = (n: string) => accounts.find((a) => a.name === n)!;
  expect(byName('BCA').balanceMinor, 'BCA = 1.000.000 - 50.000 - 200.000 - 2.500').toBe(74_750_000);
  expect(byName('GoPay').balanceMinor, 'GoPay = 100.000 + 200.000').toBe(30_000_000);
  const summary = await ok<{ month: { spendMinor: number } }>(request, s, 'GET', '/v1/money/summary');
  // The transfer principal is never spending; the fee is a bank-fee expense.
  expect(summary.month.spendMinor, 'month spend = expense 50.000 + transfer fee 2.500').toBe(5_250_000);
  await page.goto('/beranda');
  await expect(page.getByTestId('home-month-spend')).toHaveText('Rp 52.500');

  // The list shows both; the transfer row reads as a transfer (Aktivitas > search opens the full list).
  await page.getByTestId('tab-aktivitas').click();
  await page.getByTestId('aktivitas-search').click();
  await expect(page.getByTestId('transaksi-screen')).toBeVisible();
  const expenseRow = page.getByRole('button', { name: new RegExp(merchant) });
  await expect(expenseRow).toContainText('-Rp 50.000');
  await expect(page.getByRole('button', { name: /Transfer ke GoPay/ }).first()).toBeVisible();

  // Edit the expense to Rp 65.000.
  await expenseRow.click();
  await expect(page.getByTestId('tx-detail-screen')).toBeVisible();
  await page.getByTestId('tx-detail-edit').click();
  await expect(page.getByTestId('tx-edit-screen')).toBeVisible();
  await page.getByTestId('tx-amount-field').fill('65000');
  await page.getByTestId('tx-save').click();
  await expect(toast(page, /diperbarui|tersimpan/i)).toBeVisible();
  // The detail underneath should follow the edit to the new version (supersededById).
  await expect.soft(page.getByTestId('tx-detail-amount'), 'detail follows the edit without a reload').toHaveText('-Rp 65.000', { timeout: 10_000 });
  await page.reload();
  await expect(page.getByTestId('tx-detail-amount')).toHaveText('-Rp 65.000');
  accounts = (await ok<{ items: Account[] }>(request, s, 'GET', '/v1/accounts')).items;
  expect(byName('BCA').balanceMinor, 'BCA after edit').toBe(73_250_000);

  // Delete with undo: the transaction stays.
  await page.getByTestId('tx-detail-delete').click();
  await expect(toast(page, 'Transaksi dihapus')).toBeVisible();
  await page.getByText('Urungkan').click();
  await page.waitForTimeout(6_000);
  const txs = await ok<{ items: { merchant: string | null; amountMinor: number }[] }>(request, s, 'GET', `/v1/transactions?q=${encodeURIComponent(merchant)}`);
  expect(txs.items.length, 'undo kept the expense').toBe(1);

  // Delete for real: the balance returns.
  await page.goto('/transaksi');
  await page.getByTestId('transaksi-search').fill(merchant);
  await page.getByRole('button', { name: new RegExp(merchant) }).click();
  await page.getByTestId('tx-detail-delete').click();
  await page.waitForTimeout(6_500);
  accounts = (await ok<{ items: Account[] }>(request, s, 'GET', '/v1/accounts')).items;
  expect(byName('BCA').balanceMinor, 'BCA after delete').toBe(79_750_000);
  const after = await call<{ items: unknown[] }>(request, s, 'GET', `/v1/transactions?q=${encodeURIComponent(merchant)}`);
  expect(after.json.items.length).toBe(0);

  // The app rotated the refresh token on reloads: keep the latest pair for later journeys.
  const latest = await page.evaluate(() => window.localStorage.getItem('finly.auth.tokens'));
  saveSession('rina', { ...s, ...(JSON.parse(latest!) as { accessToken: string; refreshToken: string }), destination: phone });
});
