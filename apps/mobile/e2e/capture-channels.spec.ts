// Capture-channels journeys (F1 channels, F9 step 6) against the real API
// with its DEMO seed, on Expo web:
//   E2E_REAL_API=1 EXPO_PUBLIC_API_URL=http://localhost:4000 pnpm --filter @finly/mobile e2e capture-channels
// 1. The setup hub explains on the web that notifications cannot be read, and
//    the Android page says it is not available here.
// 2. Email forwarding: Citra sees her Finly address, sends a DEMO bank email
//    (development upload), it is listed as "Belum terverifikasi" and lands in
//    the Review Inbox.
// 3. Screenshot or text: a pasted DEMO e-wallet notification is read on the
//    device and sent to the Review Inbox.
// 4. Statement import: Dewi imports the DEMO CSV into her bank account, maps
//    the columns once (saved as a preset), commits, and a second import of the
//    same kind of file adds nothing twice.
// DEMO formats are synthetic; amounts and references are unique per run.
import { expect, test, type Page } from '@playwright/test';

import { useRealApi } from './mockApi';

test.skip(!useRealApi, 'capture-channels journeys need the running API with its DEMO seed (E2E_REAL_API=1)');
// Consecutive tests sign the same DEMO user in again, and the OTP resend backoff grows (30 s, then 60 s).
test.describe.configure({ timeout: 180_000 });

const CITRA = '081100000003';
const DEWI = '081100000004';

async function signIn(page: Page, phone: string) {
  await page.goto('/');
  await expect(page.getByTestId('sign-in-screen')).toBeVisible();
  for (let attempt = 0; attempt < 3; attempt++) {
    await page.getByTestId('sign-in-phone').fill(phone);
    await page.getByTestId('sign-in-submit').click();
    try {
      await expect(page.getByTestId('verify-screen')).toBeVisible({ timeout: 8_000 });
      break;
    } catch {
      // 429 otp_resend_too_soon: the backoff is 30 s per destination.
      await page.waitForTimeout(31_000);
    }
  }
  const code = (await page.getByTestId('verify-dev-code').innerText()).match(/\d{6}/)?.[0];
  expect(code).toBeTruthy();
  await page.getByTestId('verify-code').fill(code!);
  await expect(page.getByTestId('beranda-screen')).toBeVisible();
}

test('setup hub on the web explains the channels; Android capture is not available here', async ({ page }) => {
  await signIn(page, CITRA);
  await page.goto('/akun');
  await page.getByTestId('settings-capture-setup').click();
  await expect(page.getByTestId('capture-setup-screen')).toBeVisible();
  await expect(page.getByTestId('capture-hub-web')).toContainText('Browser tidak bisa membaca notifikasi');
  await expect(page.getByTestId('capture-hub-email')).toBeVisible();
  await expect(page.getByTestId('capture-hub-imports')).toBeVisible();

  await page.goto('/capture/setup/android');
  await expect(page.getByTestId('android-capture-unavailable')).toBeVisible();
  await page.getByTestId('android-capture-use-email').click();
  await expect(page.getByTestId('email-forwarding-screen')).toBeVisible();
});

test('email forwarding: address, DEMO bank email, unverified badge, Review Inbox', async ({ page }) => {
  test.setTimeout(180_000);
  await signIn(page, CITRA);
  await page.goto('/akun');
  await page.getByTestId('settings-capture-email').click();
  await expect(page.getByTestId('email-forwarding-screen')).toBeVisible();
  await expect(page.getByTestId('email-address')).toContainText('@inbound.finly.local');
  await expect(page.getByTestId('email-senders')).toContainText('DEMO');
  await expect(page.getByTestId('email-confirmation')).toContainText('belum aktif');

  await page.getByTestId('email-dev-demo').click();
  await expect(page.getByText('Email diterima')).toBeVisible();
  await expect(page.getByTestId('email-recent-0')).toContainText('Belum terverifikasi');
  await expect(page.getByTestId('email-recent-0')).toContainText('Masuk Review Inbox');

  await page.goto('/review');
  await expect(page.getByTestId(/^review-card-/).filter({ hasText: 'TOKO KOPI SENJA' }).first()).toBeVisible();
});

test('screenshot or text: a pasted DEMO notification goes to the Review Inbox', async ({ page }) => {
  await signIn(page, CITRA);
  await page.goto('/capture/setup/screenshot');
  await expect(page.getByTestId('screenshot-capture-screen')).toBeVisible();
  const rupiah = 20_000 + (Date.now() % 9_000);
  const amountText = rupiah.toLocaleString('id-ID');
  await page.getByTestId('shot-text').fill(`DEMO Dompet: Pembayaran QRIS Rp ${amountText} ke Warung E2E ${Date.now() % 100000} berhasil.`);
  await page.getByTestId('shot-source-demo_ewallet').click();
  await page.getByTestId('shot-check').click();
  await expect(page.getByTestId('shot-result')).toBeVisible();
  await expect(page.getByTestId('shot-amount')).toContainText(amountText);
  await page.getByTestId('shot-send').click();
  await expect(page.getByText('Terkirim ke Review Inbox')).toBeVisible();
  await page.getByTestId('shot-open-review').click();
  await expect(page.getByTestId(/^review-card-/).filter({ hasText: 'Warung E2E' }).first()).toBeVisible();
});

test('statement import: map columns once, commit, and a re-import adds nothing twice', async ({ page }) => {
  test.setTimeout(180_000);
  await signIn(page, DEWI);
  await page.goto('/akun');
  await page.getByTestId('settings-capture-imports').click();
  await expect(page.getByTestId('imports-screen')).toBeVisible();

  // The columns are mapped (and saved as a preset for the account's bank) unless a preset applies.
  const startDemoImport = async () => {
    await page.getByTestId('imports-demo').click();
    await expect(page.getByTestId('import-detail-screen')).toBeVisible();
    await expect(page.getByTestId('import-mapping').or(page.getByTestId('import-preview'))).toBeVisible();
    if (await page.getByTestId('import-mapping').isVisible()) {
      await page.getByTestId('import-preset-name').fill('DEMO');
      await page.getByTestId('import-apply-mapping').click();
    }
    await expect(page.getByTestId('import-preview')).toBeVisible();
  };

  await startDemoImport();
  const commit = page.getByTestId('import-commit');
  if (await commit.isEnabled()) {
    await commit.click();
    await expect(page.getByTestId('import-done')).toBeVisible();
  }

  // Second import of the same DEMO statement: every row is already recorded.
  await page.goto('/imports');
  await startDemoImport();
  await expect(page.getByTestId('import-count-new')).toContainText('0');
  await expect(page.getByTestId('import-count-existing')).toContainText('3');
  await expect(page.getByTestId('import-commit')).toBeDisabled();
});
