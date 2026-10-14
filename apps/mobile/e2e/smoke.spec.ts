// Smoke: sign in with the dev OTP, complete the first-run flow, move
// between tabs, use Mode privasi, the amount keypad and the step-up PIN, sign out.
import { expect, test, type Page } from '@playwright/test';

import { completeOnboarding, tapPin } from './identityFlows';
import { MOCK_PIN } from './identityMock';
import { mockApi, useRealApi } from './mockApi';

async function signIn(page: Page) {
  await page.goto('/');
  await expect(page.getByTestId('sign-in-screen')).toBeVisible();
  if (useRealApi) {
    // A unique DEMO number per run so rate limits and existing accounts do not interfere.
    await page.getByTestId('sign-in-phone').fill(`0812${String(Date.now()).slice(-8)}`);
  } else {
    await page.getByTestId('sign-in-phone').fill('0812 3456 7890');
  }
  await page.getByTestId('sign-in-submit').click();
  await expect(page.getByTestId('verify-screen')).toBeVisible();
  const devCard = page.getByTestId('verify-dev-code');
  await expect(devCard).toBeVisible();
  const code = (await devCard.innerText()).match(/\d{6}/)?.[0];
  expect(code).toBeTruthy();
  await page.getByTestId('verify-code').fill(code!);
}

test.beforeEach(async ({ page }) => {
  if (!useRealApi) await mockApi(page);
});

test('sign in with the dev OTP, onboard, browse tabs and sign out', async ({ page }) => {
  await signIn(page);

  await expect(page.getByTestId('onboarding-screen')).toBeVisible();
  await completeOnboarding(page, { displayName: 'Budi Demo', pin: MOCK_PIN });

  await expect(page.getByTestId('beranda-screen')).toBeVisible();
  await expect(page.getByTestId('beranda-profile')).toHaveAttribute('aria-label', 'Akun Budi Demo');

  for (const tab of ['dompet', 'aktivitas', 'laporan', 'beranda'] as const) {
    await page.getByTestId(`tab-${tab}`).click();
    await expect(page.getByTestId(`${tab}-screen`)).toBeVisible();
  }
  // Catat opens its choices as a sheet.
  await page.getByTestId('tab-catat').click();
  await expect(page.getByTestId('record-sheet')).toBeVisible();
  await expect(page.getByTestId('record-sheet').getByTestId('connect-capture')).toBeVisible();
  await page.getByTestId('record-sheet').getByRole('button', { name: 'Tutup' }).click();
  await expect(page.getByTestId('record-sheet')).toBeHidden();
  // Patungan, Circle and the full transaction list stay reachable.
  for (const [shortcut, screen] of [['home-shortcut-patungan', 'patungan-screen'], ['home-shortcut-circle', 'circle-screen']] as const) {
    await page.getByTestId('tab-beranda').click();
    await page.getByTestId(shortcut).click();
    await expect(page.getByTestId(screen)).toBeVisible();
  }
  await page.getByTestId('tab-aktivitas').click();
  await page.getByTestId('aktivitas-search').click();
  await expect(page.getByTestId('transaksi-screen')).toBeVisible();
  await page.getByTestId('tab-beranda').click();
  await page.getByTestId('beranda-profile').click();
  await expect(page.getByTestId('akun-screen')).toBeVisible();

  // Language switch reaches every namespace.
  await page.getByTestId('pref-lang-en').click();
  await expect(page.getByTestId('tab-beranda')).toContainText('Home');
  await page.getByTestId('pref-lang-id').click();
  await expect(page.getByTestId('tab-beranda')).toContainText('Beranda');

  // Session survives a reload.
  await page.reload();
  await expect(page.getByTestId('akun-screen')).toBeVisible();

  await page.getByTestId('akun-sign-out').click();
  await page.getByTestId('confirm-dialog-ok').click();
  await expect(page.getByTestId('sign-in-screen')).toBeVisible();
});

test('wrong OTP shows the attempts left', async ({ page }) => {
  test.skip(useRealApi, 'uses the mocked problem response');
  await page.goto('/');
  await page.getByTestId('sign-in-phone').fill('081234567890');
  await page.getByTestId('sign-in-submit').click();
  await page.getByTestId('verify-code').fill('111111');
  await expect(page.getByText('Kode salah. Sisa 4 percobaan.')).toBeVisible();
});

test('amount keypad, shorthand, step-up PIN and privacy mode', async ({ page }) => {
  await signIn(page);
  await completeOnboarding(page, { displayName: 'Budi Demo', pin: MOCK_PIN });
  await expect(page.getByTestId('beranda-screen')).toBeVisible();
  await page.goto('/dev/kit');
  await expect(page.getByTestId('kit-screen')).toBeVisible();

  for (const key of ['1', ',', '2', 'jt']) await page.getByTestId(`kit-amount-key-${key}`).click();
  await expect(page.getByTestId('kit-amount-value')).toHaveText('120000000 (Rp 1.200.000)');

  await page.getByTestId('kit-amount-key-clear').click();
  for (const key of ['5', '000']) await page.getByTestId(`kit-amount-key-${key}`).click();
  await expect(page.getByTestId('kit-amount-value')).toHaveText('500000 (Rp 5.000)');

  await page.getByTestId('kit-amount-field').fill('50rb');
  await expect(page.getByTestId('kit-amount-value')).toHaveText('5000000 (Rp 50.000)');

  await expect(page.getByTestId('kit-amount-display')).toHaveText('Rp 1.250.000');

  if (!useRealApi) {
    // Step-up PIN prompt: a wrong PIN keeps it open with an error, the right one closes it.
    await page.getByTestId('kit-step-up').click();
    await expect(page.getByTestId('step-up-sheet')).toBeVisible();
    await tapPin(page, 'step-up-pin', '111111');
    await expect(page.getByText('Kamu tidak punya akses untuk ini.')).toBeVisible();
    await tapPin(page, 'step-up-pin', MOCK_PIN);
    await expect(page.getByTestId('step-up-sheet')).toBeHidden();
    await expect(page.getByTestId('toast')).toContainText('OK');
  }

  await page.goto('/beranda');
  await page.getByTestId('beranda-privacy-toggle').click();
  await page.goto('/dev/kit');
  await expect(page.getByTestId('kit-amount-display')).toHaveText('Rp •••••');
  await page.getByTestId('kit-amount-display').click();
  await expect(page.getByTestId('kit-amount-display')).toHaveText('Rp 1.250.000');
});

test('seeded DEMO user signs in against the real API', async ({ page }) => {
  test.skip(!useRealApi, 'needs the running API with its DEMO seed (pnpm dev)');
  await page.goto('/');
  await expect(page.getByTestId('sign-in-screen')).toBeVisible();
  // DEMO user Andi from services/api/src/seed/demo-data.ts (onboarding already completed).
  await page.getByTestId('sign-in-phone').fill('081100000001');
  await page.getByTestId('sign-in-submit').click();
  await expect(page.getByTestId('verify-screen')).toBeVisible();
  const code = (await page.getByTestId('verify-dev-code').innerText()).match(/\d{6}/)?.[0];
  expect(code).toBeTruthy();
  await page.getByTestId('verify-code').fill(code!);
  await expect(page.getByTestId('beranda-screen')).toBeVisible();
  // The redesigned Beranda names the signed-in user on the profile button instead of a greeting.
  await expect(page.getByTestId('beranda-profile')).toHaveAttribute('aria-label', /^Akun Andi/);
  await expect(page.getByTestId('home-net-worth')).toContainText('Rp');
});
