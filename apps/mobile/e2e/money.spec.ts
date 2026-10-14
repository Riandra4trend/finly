// Money journeys (F10, F11) against the real API with its DEMO seed:
//   E2E_REAL_API=1 EXPO_PUBLIC_API_URL=http://localhost:4000 pnpm --filter @finly/mobile e2e money.spec.ts
// Journeys: Beranda widgets, amount-first expense with a category chip,
// search and detail with provenance, recategorize with the rule offer, delete
// with 5-second undo, transfer between own accounts, add an account and
// "Update saldo", categories screen.
import { expect, test, type Page } from '@playwright/test';

import { useRealApi } from './mockApi';

test.skip(!useRealApi, 'money journeys need the running API with its DEMO seed (E2E_REAL_API=1)');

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

test('record, find, recategorize, delete with undo, and transfer', async ({ page }) => {
  test.setTimeout(180_000);
  await signInByEmail(page, 'citra@example.com');

  // Beranda money widgets.
  await expect(page.getByTestId('home-balances')).toBeVisible();
  await expect(page.getByTestId('home-month')).toBeVisible();
  await expect(page.getByTestId('home-net-worth')).toContainText('Rp');

  // Amount-first expense: 45rb, a category chip, a merchant, Simpan.
  const merchant = `Kopi E2E ${Date.now() % 100000}`;
  await page.getByTestId('tab-catat').click();
  await page.getByTestId('record-expense').click();
  await expect(page.getByTestId('tx-new-screen')).toBeVisible();
  for (const key of ['4', '5', 'rb']) await page.getByTestId(`tx-amount-key-${key}`).click();
  await expect(page.getByTestId('tx-amount-field')).toHaveValue('45rb');
  await page.getByTestId('tx-category-kopi_jajan').click();
  await page.getByTestId('tx-merchant').fill(merchant);
  await page.getByTestId('tx-save').click();
  await expect(page.getByTestId('toast').filter({ hasText: 'Transaksi tersimpan' })).toBeVisible();

  // Find it in Transaksi (Aktivitas > search) by search; open the detail with its provenance.
  await page.getByTestId('tab-aktivitas').click();
  await page.getByTestId('aktivitas-search').click();
  await expect(page.getByTestId('transaksi-screen')).toBeVisible();
  await page.getByTestId('transaksi-search').fill(merchant);
  const row = page.getByRole('button', { name: new RegExp(merchant) });
  await expect(row).toBeVisible();
  await expect(row).toContainText('-Rp 45.000');
  await expect(row).toContainText('Kopi & jajan');
  await row.click();
  await expect(page.getByTestId('tx-detail-screen')).toBeVisible();
  await expect(page.getByTestId('tx-detail-amount')).toHaveText('-Rp 45.000');
  await expect(page.getByTestId('tx-detail-provenance')).toContainText('Dicatat manual');

  // Recategorize; the rule offer appears ("Selalu kategorikan …").
  await page.getByTestId('tx-detail-category').click();
  await page.getByTestId('category-option-makan_di_luar').click();
  await expect(page.getByTestId('rule-offer')).toBeVisible();
  await expect(page.getByTestId('rule-offer')).toContainText(`Selalu kategorikan ${merchant} sebagai Makan di luar?`);
  await page.getByTestId('rule-offer-no').click();
  await expect(page.getByTestId('tx-detail-category')).toContainText('Makan di luar');
  await expect(page.getByTestId('tx-detail-history')).toContainText('Kategori diubah');

  // Delete, then undo within 5 seconds: the transaction stays.
  await page.getByTestId('tx-detail-delete').click();
  await expect(page.getByTestId('toast').filter({ hasText: 'Transaksi dihapus' })).toBeVisible();
  await page.getByText('Urungkan').click();
  await expect(page.getByRole('button', { name: new RegExp(merchant) })).toBeVisible();
  await page.waitForTimeout(6_000);
  await page.getByTestId('transaksi-search').fill('');
  await page.getByTestId('transaksi-search').fill(merchant);
  await expect(page.getByRole('button', { name: new RegExp(merchant) })).toBeVisible();

  // Delete for real: after 5 seconds the row is gone for good.
  await page.getByRole('button', { name: new RegExp(merchant) }).click();
  await page.getByTestId('tx-detail-delete').click();
  await expect(page.getByRole('button', { name: new RegExp(merchant) })).toBeHidden();
  await page.waitForTimeout(6_500);
  await page.reload();
  await expect(page.getByTestId('transaksi-screen')).toBeVisible();
  await page.getByTestId('transaksi-search').fill(merchant);
  await expect(page.getByTestId('transaksi-empty')).toBeVisible();

  // Transfer between own accounts: never spending.
  await page.getByTestId('tab-beranda').click();
  const spendBefore = await page.getByTestId('home-month-spend').innerText();
  await page.getByTestId('tab-catat').click();
  await page.getByTestId('record-transfer').click();
  await expect(page.getByTestId('tx-new-screen')).toBeVisible();
  for (const key of ['1', '0', '0', 'rb']) await page.getByTestId(`tx-amount-key-${key}`).click();
  await page.getByTestId('tx-account').click();
  await page.getByTestId('account-option-Mandiri').click();
  // The first picker slides out before the second opens (as in J2), so only one list is on screen.
  await expect(page.getByTestId('account-option-Mandiri')).toHaveCount(0);
  await page.getByTestId('tx-to-account').click();
  await page.getByTestId('account-option-DANA').click();
  await page.getByTestId('tx-save').click();
  await expect(page.getByTestId('toast').filter({ hasText: 'Transaksi tersimpan' })).toBeVisible();
  await page.getByTestId('tab-beranda').click();
  await expect(page.getByTestId('home-month-spend')).toHaveText(spendBefore);
});

test('add an account, update saldo, and browse categories', async ({ page }) => {
  test.setTimeout(120_000);
  await signInByEmail(page, 'budi@example.com');

  await page.getByTestId('beranda-profile').click();
  await page.getByTestId('settings-accounts').click();
  await expect(page.getByTestId('accounts-screen')).toBeVisible();
  await page.getByTestId('accounts-add').click();
  await page.getByTestId('account-type-cash').click();
  const name = `Celengan E2E ${Date.now() % 100000}`;
  await page.getByTestId('account-name').fill(name);
  await page.getByTestId('account-opening-field').fill('150rb');
  await page.getByTestId('account-save').click();
  await expect(page.getByTestId('account-detail-screen')).toBeVisible();
  await expect(page.getByTestId('account-balance')).toHaveText('Rp 150.000');

  // Update saldo posts an adjustment to the stated balance.
  await page.getByTestId('account-update-balance').click();
  await page.getByTestId('adjust-amount-field').fill('120rb');
  await page.getByTestId('adjust-save').click();
  await expect(page.getByTestId('toast').filter({ hasText: 'Saldo disesuaikan' })).toBeVisible();
  await expect(page.getByTestId('account-balance')).toHaveText('Rp 120.000');

  // Categories: the default Indonesian set, system categories hidden.
  await page.goto('/categories');
  await expect(page.getByTestId('categories-screen')).toBeVisible();
  await expect(page.getByTestId('category-row-makan_minum')).toBeVisible();
  await expect(page.getByTestId('category-row-makan_di_luar')).toBeVisible();
  await expect(page.getByTestId('category-row-transfer_antar_akun')).toHaveCount(0);
});
