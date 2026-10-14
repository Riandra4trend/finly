// Capture-core journeys (F1: pipeline, dedupe, enrichment, Review Inbox,
// transparency) against the real API with its DEMO seed:
//   E2E_REAL_API=1 EXPO_PUBLIC_API_URL=http://localhost:4000 pnpm --filter @finly/mobile e2e capture-core
// 1. Dewi simulates a Bank DEMO notification and the same transaction by
//    email: one card with two sources. The first confirm asks for the account
//    (ask once), undo returns it to the inbox, and the second confirm needs no
//    question (remembered).
// 2. Budi simulates a Bank DEMO top-up to GoPay: the card is a transfer
//    between his own accounts, never spending.
// 3. Dewi pauses "Teks ditempel" in "Yang kami baca": a pasted text is dropped;
//    she resumes it and deletes the raw data.
// DEMO formats are synthetic; references are unique per run so reruns never merge.
import { expect, test, type Page } from '@playwright/test';

import { useRealApi } from './mockApi';

test.skip(!useRealApi, 'capture journeys need the running API with its DEMO seed (E2E_REAL_API=1)');

const DEWI = '081100000004';
const BUDI = '081100000002';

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

/** Closes follow-up dialogs a confirm may open (auto-confirm offer, balance check). */
async function dismissDialogs(page: Page) {
  for (let i = 0; i < 2; i++) {
    const dialog = page.getByTestId('confirm-dialog');
    try {
      await expect(dialog).toBeVisible({ timeout: 2_000 });
    } catch {
      return;
    }
    await dialog.getByRole('button', { name: 'Batal' }).click();
    await expect(dialog).toBeHidden();
  }
}

/**
 * Loads a DEMO sample in the simulator, makes its reference unique and sends it.
 * The parse result (template id or "Tebakan umum") shows only until the send,
 * which clears it for the next capture, so `method` is checked before sending.
 */
async function simulate(page: Page, sample: string, ref: string | null, expectedStatus: string, method?: string) {
  await page.goto('/capture/simulate');
  await expect(page.getByTestId('simulate-screen')).toBeVisible();
  await page.getByTestId(`simulate-sample-${sample}`).click();
  if (ref) {
    const text = await page.getByTestId('simulate-text').inputValue();
    await page.getByTestId('simulate-text').fill(text.replace(/DMB\d{8}/, ref));
  }
  await page.getByTestId('simulate-parse').click();
  await expect(page.getByTestId('simulate-result')).toBeVisible();
  if (method) await expect(page.getByTestId('simulate-method')).toContainText(method);
  await page.getByTestId('simulate-send').click();
  await expect(page.getByTestId(`simulate-status-${expectedStatus}`)).toBeVisible();
}

function card(page: Page, text: string) {
  return page.getByTestId(/^review-card-/).filter({ hasText: text });
}

test('notification + email = one card; ask once; undo; remembered account', async ({ page }) => {
  test.setTimeout(240_000);
  await signIn(page, DEWI);
  const ref = `DMB${String(Date.now()).slice(-8)}`;

  await simulate(page, 'bank_debit', ref, 'created', 'demo_bank.notif');
  await simulate(page, 'bank_debit_email', ref, 'merged');

  await page.getByTestId('simulate-open-inbox').click();
  await expect(page.getByTestId('review-screen')).toBeVisible();
  const item = card(page, 'Toko Kopi Senja').first();
  await expect(item).toBeVisible();
  await expect(item).toContainText('+1 sumber');
  await expect(item).toContainText('-Rp 125.000');

  // The detail lists both provenance records.
  await item.getByTestId(/^review-edit-/).click();
  await expect(page.getByTestId('review-detail-screen')).toBeVisible();
  await expect(page.getByTestId(/^review-provenance-/)).toHaveCount(2);
  await page.goBack();

  // Ask once: pick the account the first time (unless an earlier run remembered it).
  await card(page, 'Toko Kopi Senja').first().getByTestId(/^review-confirm-/).click();
  if (await page.getByTestId('account-picker').isVisible().catch(() => false)) await page.getByTestId('account-option-BRI').click();
  await expect(page.getByTestId('toast').filter({ hasText: 'Transaksi disimpan' })).toBeVisible();
  await dismissDialogs(page);

  // It moved to "Sudah dicek"; undo brings it back.
  await page.getByTestId('review-tab-reviewed').click();
  const reviewed = card(page, 'Toko Kopi Senja').first();
  await expect(reviewed).toContainText('Tersimpan');
  await reviewed.getByTestId(/^review-undo-/).click();
  await expect(page.getByTestId('toast').filter({ hasText: 'Dibatalkan' })).toBeVisible();

  // Confirm again: the account is remembered, no question.
  await page.getByTestId('review-tab-pending').click();
  const again = card(page, 'Toko Kopi Senja').first();
  await expect(again).toContainText('BRI');
  await again.getByTestId(/^review-confirm-/).click();
  await expect(page.getByTestId('account-picker')).toBeHidden();
  await expect(page.getByTestId('toast').filter({ hasText: 'Transaksi disimpan' }).first()).toBeVisible();
  await dismissDialogs(page);
});

test('a bank top-up to GoPay is a transfer between own accounts', async ({ page }) => {
  test.setTimeout(180_000);
  await signIn(page, BUDI);
  await simulate(page, 'bank_topup', null, 'created');
  await page.getByTestId('simulate-open-inbox').click();
  const item = card(page, 'Transfer antar akun').first();
  await expect(item).toBeVisible();
  await expect(item).toContainText('GoPay');
  await expect(item.getByTestId(/^review-suggestion-/)).toContainText('bukan pengeluaran');
  await item.getByTestId(/^review-confirm-/).click();
  if (await page.getByTestId('account-picker').isVisible().catch(() => false)) await page.getByTestId('account-option-BCA').click();
  await expect(page.getByTestId('toast').filter({ hasText: 'Transaksi disimpan' })).toBeVisible();
  await dismissDialogs(page);

  // In Transaksi it is a transfer, not spending.
  await page.goto('/transaksi');
  await expect(page.getByTestId('transaksi-screen')).toBeVisible();
  await expect(page.getByRole('button', { name: /Transfer ke GoPay/ }).first()).toBeVisible();
});

test('Yang kami baca: pause and resume a channel, delete raw data', async ({ page }) => {
  test.setTimeout(180_000);
  await signIn(page, DEWI);
  await page.goto('/capture/transparency');
  await expect(page.getByTestId('transparency-screen')).toBeVisible();
  await page.getByTestId('transparency-channel-paste').click();
  await expect(page.getByTestId('toast').filter({ hasText: 'dijeda' })).toBeVisible();

  // A pasted text is dropped on the device while the channel is paused.
  await page.goto('/capture/simulate');
  await page.getByTestId('simulate-sample-unknown_format').click();
  await page.getByTestId('simulate-parse').click();
  await expect(page.getByTestId('simulate-dropped')).toContainText('dijeda');

  await page.goto('/capture/transparency');
  await page.getByTestId('transparency-channel-paste').click();
  await expect(page.getByTestId('toast').filter({ hasText: 'dilanjutkan' })).toBeVisible();

  // Now it reaches the Review Inbox with low confidence (unknown format).
  await simulate(page, 'unknown_format', null, 'created', 'Tebakan umum');
  await page.getByTestId('simulate-open-inbox').click();
  await expect(card(page, 'Bakmi Jaya').first()).toContainText('Ragu');

  // Hapus data mentah.
  await page.goto('/capture/transparency');
  await page.getByTestId('transparency-purge').click();
  await page.getByTestId('confirm-dialog-ok').click();
  await expect(page.getByTestId('toast').filter({ hasText: 'teks asli dihapus' })).toBeVisible();
  await expect(page.getByTestId('transparency-raw-count')).toContainText('0 teks asli');

  // Beranda shows the Review Inbox count.
  await page.goto('/beranda');
  await expect(page.getByTestId('capture-review-widget')).toBeVisible();
});
