// Identity and app security journeys (F9) on Expo web.
//   pnpm --filter @finly/mobile e2e identity                     (API mocked in the browser: journeys 1 and 2)
//   E2E_REAL_API=1 EXPO_PUBLIC_API_URL=http://localhost:4000 pnpm --filter @finly/mobile e2e identity   (all journeys)
// 1. New user: first-run flow (split-bill order), auto-lock "Langsung", reload → lock screen, wrong PIN, unlock.
// 2. Profile edit and Mode privasi from Akun → Keamanan.
// 3. (real API) Second device: new-device alert, approval with step-up, remote sign-out.
// 4. (real API) Change email with step-up and OTP → 24-hour lock banner.
// 5. (real API) "Lupa PIN?" → OTP sign-in → new PIN → unlock with it.
import { expect, test, type Browser, type Page } from '@playwright/test';

import { completeOnboarding, tapPin } from './identityFlows';
import { MOCK_PIN } from './identityMock';
import { mockApi, useRealApi } from './mockApi';

const PIN = MOCK_PIN; // 135790: accepted by the mock and not a weak PIN for the real API.

function freshPhone(): string {
  return `0812${String(Date.now()).slice(-8)}`;
}

/** Signs in with the dev OTP from the sign-in screen; retries once after the 30 s resend backoff. */
async function signIn(page: Page, phone: string, options: { navigate?: boolean } = {}) {
  if (options.navigate !== false) await page.goto('/');
  for (let attempt = 0; attempt < 3; attempt++) {
    await expect(page.getByTestId('sign-in-screen')).toBeVisible();
    await page.getByTestId('sign-in-phone').fill(phone);
    await page.getByTestId('sign-in-submit').click();
    try {
      await expect(page.getByTestId('verify-screen')).toBeVisible({ timeout: 8_000 });
      break;
    } catch {
      await page.waitForTimeout(31_000); // 429 otp_resend_too_soon
    }
  }
  const code = (await page.getByTestId('verify-dev-code').innerText()).match(/\d{6}/)?.[0];
  expect(code).toBeTruthy();
  await page.getByTestId('verify-code').fill(code!);
}

async function newUser(page: Page, displayName: string, goals?: ('auto_capture' | 'split_bill')[]) {
  const phone = freshPhone();
  await signIn(page, phone);
  await expect(page.getByTestId('onboarding-screen')).toBeVisible();
  await completeOnboarding(page, { displayName, pin: PIN, ...(goals ? { goals } : {}) });
  await expect(page.getByTestId('beranda-screen')).toBeVisible();
  return phone;
}

async function openSecurity(page: Page) {
  // Akun is behind the profile button on Beranda (the phone tab bar shows Beranda, Dompet, Catat, Aktivitas, Laporan).
  await page.getByTestId('tab-beranda').click();
  await page.getByTestId('beranda-profile').click();
  await expect(page.getByTestId('akun-screen')).toBeVisible();
  await page.getByTestId('settings-identity-security').click();
  await expect(page.getByTestId('security-screen')).toBeVisible();
}

test.describe('identity', () => {
  test.beforeEach(async ({ page }) => {
    if (!useRealApi) await mockApi(page);
  });

  test('first-run flow, auto-lock and unlock with the PIN', async ({ page }) => {
    test.setTimeout(120_000);
    await newUser(page, 'Sari DEMO', ['split_bill']);

    await openSecurity(page);
    await page.getByTestId('security-autolock-0').click();
    // A reload is a cold start: with "Langsung" the app locks at once.
    await page.reload();
    await expect(page.getByTestId('lock-screen')).toBeVisible();

    await tapPin(page, 'lock-pin', '246801');
    await expect(page.getByTestId('lock-pin-error')).toContainText('PIN salah');
    await tapPin(page, 'lock-pin', PIN);
    await expect(page.getByTestId('security-screen')).toBeVisible();

    // Back to one minute so later reloads do not lock.
    await page.getByTestId('security-autolock-60').click();
  });

  test('profile edit and Mode privasi', async ({ page }) => {
    test.setTimeout(120_000);
    await newUser(page, 'Tono DEMO');

    await page.getByTestId('beranda-profile').click();
    await page.getByTestId('akun-profile-card').click();
    await expect(page.getByTestId('profile-screen')).toBeVisible();
    await page.getByTestId('profile-display-name').fill('Tono Baru DEMO');
    await page.getByTestId('profile-save').click();
    await expect(page.getByTestId('toast').filter({ hasText: 'Profil tersimpan.' })).toBeVisible();
    await page.getByTestId('screen-back').click();
    await expect(page.getByTestId('akun-profile-card')).toContainText('Tono Baru DEMO');

    await page.getByTestId('settings-identity-security').click();
    await page.getByTestId('security-privacy-mode').click();
    await page.getByTestId('screen-back').click();
    // A reload keeps Mode privasi (stored on the device and the server).
    await page.goto('/dev/kit');
    await expect(page.getByTestId('kit-amount-display')).toHaveText('Rp •••••');
  });
});

test.describe('identity (real API)', () => {
  test.skip(!useRealApi, 'needs the running API (E2E_REAL_API=1)');

  async function secondPage(browser: Browser) {
    const context = await browser.newContext({ locale: 'id-ID', timezoneId: 'Asia/Jakarta' });
    return { context, page: await context.newPage() };
  }

  test('a second device is announced, approved with step-up and signed out remotely', async ({ page, browser }) => {
    test.setTimeout(180_000);
    const phone = await newUser(page, 'Wati DEMO');

    const other = await secondPage(browser);
    await signIn(other.page, phone);
    await expect(other.page.getByTestId('beranda-screen')).toBeVisible();

    await page.goto('/security/devices');
    await expect(page.getByTestId('devices-screen')).toBeVisible();
    const approve = page.locator('[data-testid^="device-approve-"]');
    await expect(approve).toHaveCount(1);
    await approve.click();
    await expect(page.getByTestId('step-up-sheet')).toBeVisible();
    await tapPin(page, 'step-up-pin', PIN);
    await expect(page.getByTestId('toast').filter({ hasText: 'Perangkat disetujui.' })).toBeVisible();

    // Remote sign-out: the other browser is sent back to sign-in on its next request.
    const otherDevice = page.locator('[data-testid^="device-signout-"]').last();
    await otherDevice.click();
    await page.getByTestId('confirm-dialog-ok').click();
    await expect(page.getByTestId('toast').filter({ hasText: 'Perangkat dikeluarkan.' })).toBeVisible();
    await other.page.reload();
    await expect(other.page.getByTestId('sign-in-screen')).toBeVisible();
    await other.context.close();

    await page.goto('/notifications');
    await expect(page.getByTestId('notification-security.new_device').first()).toBeVisible();
  });

  test('changing the email needs step-up and an OTP, then locks payment-method changes', async ({ page }) => {
    test.setTimeout(120_000);
    await newUser(page, 'Eko DEMO');
    // A fresh page load drops the step-up token that setting the PIN left in memory.
    await page.goto('/security/contact');
    await expect(page.getByTestId('contact-screen')).toBeVisible();
    await page.getByTestId('contact-channel-email').click();
    await page.getByTestId('contact-destination').fill(`eko${Date.now()}@example.com`);
    await page.getByTestId('contact-send').click();
    await expect(page.getByTestId('step-up-sheet')).toBeVisible();
    await tapPin(page, 'step-up-pin', PIN);
    await expect(page.getByTestId('contact-verify-screen')).toBeVisible();
    const code = (await page.getByTestId('contact-dev-code').innerText()).match(/\d{6}/)?.[0];
    expect(code).toBeTruthy();
    await page.getByTestId('contact-code').fill(code!);
    await expect(page.getByTestId('toast').filter({ hasText: 'Email berhasil diganti.' })).toBeVisible();
    await expect(page.getByTestId('security-lock-banner')).toBeVisible();
  });

  test('forgot PIN: sign in again with a code and set a new PIN', async ({ page }) => {
    test.setTimeout(180_000);
    const phone = await newUser(page, 'Lina DEMO');
    await openSecurity(page);
    await page.getByTestId('security-autolock-0').click();
    await page.reload();
    await expect(page.getByTestId('lock-screen')).toBeVisible();

    await page.getByTestId('lock-forgot').click();
    await page.getByTestId('confirm-dialog-ok').click();
    // Same page session: the app remembers to ask for a new PIN after sign-in.
    await signIn(page, phone, { navigate: false });
    await expect(page.getByTestId('pin-screen')).toBeVisible();
    await tapPin(page, 'pin-new', '864209');
    await tapPin(page, 'pin-confirm', '864209');
    await expect(page.getByTestId('pin-screen')).toBeHidden();

    await page.reload();
    await expect(page.getByTestId('lock-screen')).toBeVisible();
    await tapPin(page, 'lock-pin', '864209');
    await expect(page.getByTestId('lock-screen')).toBeHidden();
  });
});
