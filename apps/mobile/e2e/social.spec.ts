// Social journeys (F2 friends, F7 circles, notification center) against the
// real API with its DEMO seed:
//   E2E_REAL_API=1 EXPO_PUBLIC_API_URL=http://localhost:4000 pnpm --filter @finly/mobile e2e social
// Citra creates a circle, changes a setting and makes an invite link; Dewi opens
// the link signed out, signs in and joins automatically; Dewi adds Citra by
// username; Citra accepts; both see the notifications.
import { expect, test, type Browser, type Page } from '@playwright/test';

import { API_URL, useRealApi } from './mockApi';

const CITRA = { phone: '081100000003', username: 'citra' };
const DEWI = { phone: '081100000004', username: 'dewi' };

/** Signs in on the current page (already on the sign-in screen). Waits out the OTP resend backoff if another spec just used the number. */
async function signInHere(page: Page, phone: string) {
  await expect(page.getByTestId('sign-in-screen')).toBeVisible();
  for (let attempt = 0; attempt < 3; attempt++) {
    await page.getByTestId('sign-in-phone').fill(phone);
    await page.getByTestId('sign-in-submit').click();
    const verify = page.getByTestId('verify-screen');
    try {
      await expect(verify).toBeVisible({ timeout: 8_000 });
      break;
    } catch {
      // 429 otp_resend_too_soon: the backoff is 30 s per destination.
      await page.waitForTimeout(31_000);
    }
  }
  const code = (await page.getByTestId('verify-dev-code').innerText()).match(/\d{6}/)?.[0];
  expect(code).toBeTruthy();
  await page.getByTestId('verify-code').fill(code!);
}

async function accessToken(page: Page): Promise<string> {
  const raw = await page.evaluate(() => window.localStorage.getItem('finly.auth.tokens'));
  const token = raw ? (JSON.parse(raw) as { accessToken?: string }).accessToken : undefined;
  expect(token).toBeTruthy();
  return token!;
}

async function apiCall(page: Page, token: string, method: string, path: string, body?: unknown) {
  const res = await page.request.fetch(`${API_URL}${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
    ...(body === undefined ? {} : { data: JSON.stringify(body) }),
  });
  return { status: res.status(), json: res.status() === 204 ? null : ((await res.json().catch(() => null)) as Record<string, unknown> | null) };
}

/** Makes Citra and Dewi strangers again (earlier runs befriended them). */
async function resetRelationship(page: Page, token: string) {
  const dewi = await apiCall(page, token, 'GET', `/v1/users/by-username/${DEWI.username}`);
  const dewiId = typeof dewi.json?.id === 'string' ? dewi.json.id : null;
  if (!dewiId) return;
  await apiCall(page, token, 'DELETE', `/v1/blocks/${dewiId}`);
  await apiCall(page, token, 'DELETE', `/v1/friends/${dewiId}`);
  const requests = await apiCall(page, token, 'GET', '/v1/friend-requests');
  const all = [...((requests.json?.incoming as { id: string; user: { id: string } }[]) ?? []), ...((requests.json?.outgoing as { id: string; user: { id: string } }[]) ?? [])];
  for (const r of all.filter((x) => x.user.id === dewiId)) {
    await apiCall(page, token, 'POST', `/v1/friend-requests/${r.id}/decline`);
    await apiCall(page, token, 'POST', `/v1/friend-requests/${r.id}/cancel`);
  }
}

async function newPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext();
  return context.newPage();
}

test.describe('social journeys', () => {
  test.skip(!useRealApi, 'needs the running API with its DEMO seed (E2E_REAL_API=1)');
  test.setTimeout(240_000);

  test('create a circle, invite by link, join after sign-in, add a friend and read notifications', async ({ browser }) => {
    const citra = await newPage(browser);
    await citra.goto('/');
    await signInHere(citra, CITRA.phone);
    await expect(citra.getByTestId('beranda-screen')).toBeVisible();
    await resetRelationship(citra, await accessToken(citra));

    // Circle tab → create a circle.
    const circleName = `Kos E2E ${Date.now() % 100000}`;
    await citra.getByTestId('home-shortcut-circle').click();
    await expect(citra.getByTestId('circle-screen')).toBeVisible();
    await citra.getByTestId('circle-create').click();
    await citra.getByTestId('circle-new-name').fill(circleName);
    await citra.getByTestId('circle-new-type-household').click();
    await citra.getByTestId('circle-new-submit').click();
    await expect(citra.getByTestId('circle-home-name')).toHaveText(circleName);

    // Aktivitas shows the creation; Pengaturan saves a setting.
    await expect(citra.getByTestId('circle-activity')).toContainText('membuat circle ini');
    await citra.getByTestId('circle-tab-social.settings').click();
    await citra.getByTestId('circle-settings-simplify').click();
    await expect(citra.getByTestId('toast').filter({ hasText: 'Tersimpan' })).toBeVisible();

    // Invite link with a QR code.
    await citra.getByTestId('circle-invite').click();
    await expect(citra.getByTestId('circle-invite-screen')).toBeVisible();
    await citra.getByTestId('invite-uses-5').click();
    await citra.getByTestId('invite-create').click();
    await expect(citra.getByTestId('invite-qr')).toBeVisible();
    const url = (await citra.getByTestId('invite-url').innerText()).trim();
    const invitePath = new URL(url).pathname;
    expect(invitePath).toMatch(/^\/i\/[A-Za-z0-9_-]{20,}$/);

    // Dewi opens the link signed out, signs in and lands in the circle.
    const dewi = await newPage(browser);
    await dewi.goto(invitePath);
    await expect(dewi.getByTestId('invite-landing-name')).toHaveText(circleName);
    await dewi.getByTestId('invite-landing-sign-in').click();
    await signInHere(dewi, DEWI.phone);
    await expect(dewi.getByTestId('circle-home-name')).toHaveText(circleName);
    await dewi.getByTestId('circle-tab-social.members').click();
    await expect(dewi.getByTestId(`member-${CITRA.username}`)).toBeVisible();

    // Dewi adds Citra by username.
    await dewi.goto('/friends/add');
    await dewi.getByTestId('add-username').fill(CITRA.username);
    await dewi.getByTestId('add-find').click();
    await expect(dewi.getByTestId('add-result')).toBeVisible();
    await dewi.getByTestId('add-send').click();
    await expect(dewi.getByTestId('toast').filter({ hasText: 'Permintaan pertemanan terkirim' })).toBeVisible();

    // Citra sees the request in the notification center and accepts it.
    await citra.goto('/notifications');
    await expect(citra.getByTestId('notification-friend.request').first()).toBeVisible();
    await citra.goto('/friends');
    await citra.getByTestId(`friend-accept-${DEWI.username}`).click();
    await expect(citra.getByTestId(`friend-${DEWI.username}`)).toBeVisible();

    // Dewi is told, and the bell shows the unread badge.
    await dewi.goto('/circle');
    await expect(dewi.getByTestId('notifications-badge')).toBeVisible();
    await dewi.getByTestId('notifications-bell').click();
    await expect(dewi.getByTestId('notification-friend.accepted').first()).toBeVisible();
    await dewi.getByTestId('notification-friend.accepted').first().click();
    await expect(dewi.getByTestId('friend-profile-name')).toBeVisible();

    await dewi.context().close();
    await citra.context().close();
  });

  test('an expired or unknown invite shows a clear message', async ({ page }) => {
    await page.goto('/i/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA');
    await expect(page.getByTestId('invite-landing-invalid')).toBeVisible();
    await expect(page.getByText('Undangan tidak ditemukan atau tidak bisa kamu pakai.')).toBeVisible();
  });
});
