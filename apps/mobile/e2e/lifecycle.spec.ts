// Bill lifecycle journeys (F3 step 9, F7, F8, F21) on Expo web.
//
// Real API (DEMO seed):
//   E2E_REAL_API=1 EXPO_PUBLIC_API_URL=http://localhost:4000 pnpm --filter @finly/mobile e2e lifecycle
// - a guest opens the public link /g/<token> without an account and marks their share paid;
// - Andi (creator, payer) sees the guest on the bill, edits the published bill with a reason
//   and finds the new version in the history;
// - Citra declines with "Bukan tagihanku";
// - Budi opens the circle's Saldo tab, sees who owes whom and the stats, and "Lunasi semua"
//   opens the pay sheet for one obligation;
// - Andi cancels a bill.
// Setup goes through the API (OTP by phone, once per user, so it does not share e-mail OTP
// limits with bills.spec.ts) and the browser session is injected into localStorage
// (finly.auth.tokens / finly.auth.user), so no OTP is typed here.
// Without E2E_REAL_API only the public guest page runs, against a mocked API.
import { expect, test, type APIRequestContext, type Page, type Route } from '@playwright/test';

import { API_URL, useRealApi } from './mockApi';

interface Session {
  accessToken: string;
  refreshToken: string;
  user: { id: string; displayName: string | null; [key: string]: unknown };
}

async function apiSignIn(request: APIRequestContext, phone: string): Promise<Session> {
  const r = await request.post(`${API_URL}/v1/auth/otp/request`, { data: { channel: 'phone', destination: phone } });
  expect(r.ok(), await r.text()).toBeTruthy();
  const { requestId, devCode } = (await r.json()) as { requestId: string; devCode: string };
  const v = await request.post(`${API_URL}/v1/auth/otp/verify`, {
    data: { requestId, code: devCode, device: { installationId: `e2e-lifecycle-${phone}`, platform: 'web', name: 'Playwright lifecycle' } },
  });
  expect(v.ok(), await v.text()).toBeTruthy();
  return (await v.json()) as Session;
}

function authed(session: Session) {
  return { Authorization: `Bearer ${session.accessToken}` };
}

async function apiJson<T>(request: APIRequestContext, session: Session | null, method: 'GET' | 'POST' | 'PUT', path: string, data?: unknown): Promise<T> {
  const res = await request.fetch(`${API_URL}${path}`, { method, headers: session ? authed(session) : {}, ...(data !== undefined ? { data } : {}) });
  expect(res.ok(), `${method} ${path}: ${await res.text()}`).toBeTruthy();
  return (await res.json()) as T;
}

/** Opens the app signed in as `session` (tokens in localStorage), unlocking if the app lock shows. */
async function openAs(page: Page, session: Session, path: string) {
  await page.addInitScript(
    ([tokens, user]) => {
      window.localStorage.setItem('finly.auth.tokens', tokens);
      window.localStorage.setItem('finly.auth.user', user);
    },
    [JSON.stringify({ accessToken: session.accessToken, refreshToken: session.refreshToken }), JSON.stringify(session.user)] as const,
  );
  await page.goto(path);
  const lock = page.getByTestId('lock-screen');
  if (await lock.isVisible({ timeout: 3_000 }).catch(() => false)) {
    await page.keyboard.type('123456');
    await lock.getByRole('button').last().click().catch(() => undefined);
  }
}

interface BillDetailLite {
  id: string;
  version: number;
  occurredAt: string;
  participants: { id: string; userId: string | null; displayName: string }[];
}

test.describe('lifecycle against the real API', () => {
  test.skip(!useRealApi, 'needs the running API with its DEMO seed (E2E_REAL_API=1)');
  test.describe.configure({ mode: 'serial' });

  let andi: Session;
  let budi: Session;
  let citra: Session;
  let circleId: string;
  let billId: string;
  let guestToken: string;
  const title = `Soto E2E ${Date.now() % 100000}`;

  test.beforeAll(async ({ request }) => {
    andi = await apiSignIn(request, '081100000001');
    budi = await apiSignIn(request, '081100000002');
    citra = await apiSignIn(request, '081100000003');
    const context = await apiJson<{ circles: { id: string; name: string }[]; accounts: { id: string }[] }>(request, andi, 'GET', '/v1/bills/context');
    const circle = context.circles.find((c) => c.name.includes('Nongkrong DEMO'));
    expect(circle).toBeTruthy();
    circleId = circle!.id;

    // Andi paid Rp 120.000 for Andi, Budi, Citra and the guest "Eko DEMO": Rp 30.000 each.
    const created = await apiJson<{ id: string }>(request, andi, 'POST', '/v1/bills', { circleId, title });
    const bill = await apiJson<BillDetailLite>(request, andi, 'GET', `/v1/bills/${created.id}`);
    const me = bill.participants.find((p) => p.userId === andi.user.id)!;
    const guestId = crypto.randomUUID();
    const saved = await apiJson<{ version: number }>(request, andi, 'PUT', `/v1/bills/${bill.id}/draft`, {
      expectedVersion: bill.version,
      title,
      merchant: 'Warung Soto DEMO',
      occurredAt: bill.occurredAt,
      circleId,
      splitMode: 'equal',
      participants: [...bill.participants.map((p) => ({ id: p.id, userId: p.userId })), { id: guestId, guestName: 'Eko DEMO', guestPhone: '081100000099' }],
      items: [{ id: crypto.randomUUID(), name: 'Soto ayam', unitPriceMinor: 12_000_000 }],
      payers: [{ participantId: me.id, amountPaidMinor: 12_000_000, ledgerAccountId: context.accounts[0]?.id }],
    });
    await apiJson(request, andi, 'POST', `/v1/bills/${bill.id}/publish`, { expectedVersion: saved.version });
    billId = bill.id;
    const link = await apiJson<{ token: string; url: string }>(request, andi, 'POST', `/v1/bills/${bill.id}/guests/${guestId}/link`, {});
    guestToken = link.token;
  });

  test('guest: opens the public link without an account and marks paid', async ({ page }) => {
    await page.goto(`/g/${guestToken}`);
    await expect(page.getByTestId('guest-page')).toBeVisible();
    await expect(page.getByTestId('guest-page-header')).toContainText('Eko DEMO');
    await expect(page.getByTestId('guest-share-total')).toHaveText('Rp 30.000');
    await expect(page.getByTestId('guest-obligation-0')).toContainText('Bayar Rp 30.000 ke Andi');
    await expect(page.getByTestId('guest-method-0-0')).toContainText('••••');
    await expect(page.getByTestId('guest-obligation-status-0')).toHaveText('Belum bayar');
    await page.getByTestId('guest-mark-paid-0').click();
    await expect(page.getByTestId('guest-obligation-status-0')).toHaveText('Menunggu konfirmasi');
    // Nothing on the page reveals the full DEMO account number.
    await expect(page.locator('body')).not.toContainText('1234567890');
  });

  test('creator: sees the guest and edits the published bill with a reason', async ({ page }) => {
    await openAs(page, andi, `/bills/${billId}`);
    await expect(page.getByTestId('bill-published')).toBeVisible();
    await expect(page.getByTestId('lifecycle-guests')).toContainText('Eko DEMO');
    await expect(page.getByTestId('lifecycle-guest-status-0')).toHaveText('Menunggu konfirmasi');
    await expect(page.getByTestId('lifecycle-share-info')).toBeVisible();

    await page.getByTestId('bill-edit').click();
    await expect(page.getByTestId('lifecycle-edit')).toBeVisible();
    await page.getByTestId('lifecycle-edit-step-items').click();
    await page.getByTestId('bill-add-item').click();
    await page.getByTestId('bill-item-name').fill('Kerupuk');
    await page.getByTestId('bill-item-price-field').fill('40000');
    await page.getByTestId('bill-item-save').click();
    await page.getByTestId('lifecycle-edit-step-summary').click();
    await expect(page.getByTestId('bill-summary-total')).toHaveText('Rp 160.000');
    await page.getByTestId('lifecycle-edit-save').click();
    await expect(page.getByTestId('lifecycle-edit-sheet')).toBeVisible();
    await expect(page.getByTestId('lifecycle-edit-changes')).toContainText('Rp 40.000');
    await page.getByTestId('lifecycle-edit-reason').fill('Tambah kerupuk');
    await page.getByTestId('lifecycle-edit-submit').click();

    // Web keeps the earlier bill screen mounted (hidden) under the new one, as in J8: check the visible copy.
    await expect(page.getByTestId('bill-published').filter({ visible: true })).toBeVisible();
    await expect(page.getByTestId('bill-detail-total').filter({ visible: true })).toHaveText('Rp 160.000');
    await expect(page.getByTestId('lifecycle-history').filter({ visible: true })).toContainText('Tambah kerupuk');
  });

  test('participant: declines with "Bukan tagihanku"', async ({ page }) => {
    await openAs(page, citra, `/bills/${billId}`);
    await expect(page.getByTestId('bill-participant-view')).toBeVisible();
    await page.getByTestId('lifecycle-decline').click();
    await expect(page.getByTestId('lifecycle-decline-sheet')).toBeVisible();
    await page.getByTestId('lifecycle-decline-sheet-reason').fill('Aku tidak ikut');
    await page.getByTestId('lifecycle-decline-sheet-submit').click();
    await expect(page.getByTestId('lifecycle-declined-me')).toBeVisible();
  });

  test('member: Saldo tab shows who owes whom, stats, and "Lunasi semua" opens the pay sheet', async ({ page }) => {
    await openAs(page, budi, `/circles/${circleId}?tab=lifecycle.balances`);
    await expect(page.getByTestId('balances-tab')).toBeVisible();
    await expect(page.getByTestId('balances-my-net')).toBeVisible();
    await expect(page.getByTestId('balances-debts')).toContainText('Andi');
    await expect(page.getByTestId('balances-parties')).toContainText('Kamu');
    await expect(page.getByTestId('balances-stats-spent')).toContainText('Rp');
    await expect(page.getByTestId('balances-place-0')).toBeVisible();
    await page.getByTestId('balances-settle-all').click();
    await expect(page.getByTestId('balances-settle-all-sheet')).toBeVisible();
    // Pay items come first, and Budi owes Andi for the soto.
    await expect(page.getByTestId('balances-settle-all-sheet')).toContainText('Andi');
    await expect(page.getByTestId('balances-settle-0')).toContainText('Bayar');
    await page.getByTestId('balances-settle-open-0').click();
    await expect(page).toHaveURL(/\/settle\//);
  });

  test('creator: cancels a bill', async ({ page, request }) => {
    const created = await apiJson<{ id: string }>(request, andi, 'POST', '/v1/bills', { circleId, title: `${title} batal` });
    const bill = await apiJson<BillDetailLite>(request, andi, 'GET', `/v1/bills/${created.id}`);
    const context = await apiJson<{ accounts: { id: string }[] }>(request, andi, 'GET', '/v1/bills/context');
    const me = bill.participants.find((p) => p.userId === andi.user.id)!;
    const saved = await apiJson<{ version: number }>(request, andi, 'PUT', `/v1/bills/${bill.id}/draft`, {
      expectedVersion: bill.version,
      title: `${title} batal`,
      occurredAt: bill.occurredAt,
      circleId,
      splitMode: 'equal',
      participants: bill.participants.map((p) => ({ id: p.id, userId: p.userId })),
      items: [{ id: crypto.randomUUID(), name: 'Es teh', unitPriceMinor: 1_500_000 }],
      payers: [{ participantId: me.id, amountPaidMinor: 1_500_000, ledgerAccountId: context.accounts[0]?.id }],
    });
    await apiJson(request, andi, 'POST', `/v1/bills/${bill.id}/publish`, { expectedVersion: saved.version });

    await openAs(page, andi, `/bills/${bill.id}`);
    await page.getByTestId('lifecycle-void').click();
    await page.getByTestId('lifecycle-void-sheet-reason').fill('Salah input');
    await page.getByTestId('lifecycle-void-sheet-submit').click();
    await expect(page.getByTestId('lifecycle-void-banner')).toBeVisible();
    await expect(page.getByTestId('lifecycle-void-banner')).toContainText('Salah input');
  });
});

test.describe('guest page with a mocked API', () => {
  test.skip(useRealApi, 'uses mocked guest responses');

  test('shows only the guest’s share, masked details, and marks paid', async ({ page }) => {
    const token = 'demoGuestToken_0123456789abcdefghijklmnop';
    const now = new Date().toISOString();
    const view = (status: string) => ({
      bill: { title: 'Makan siang DEMO', merchant: 'Warung DEMO', occurredAt: now, currency: 'IDR', totalMinor: 12_000_000, status: 'published' },
      guest: { name: 'Eko' },
      share: {
        participantId: '01900000-0000-7000-8000-0000000000e1',
        itemsSubtotalMinor: 3_000_000,
        discountMinor: 0,
        chargesMinor: 0,
        charges: [],
        items: [{ itemId: 'i1', name: 'Nasi campur', amountMinor: 3_000_000, weight: 1, totalWeight: 1 }],
        roundingMinor: 0,
        totalMinor: 3_000_000,
      },
      obligations: [
        {
          id: '01900000-0000-7000-8000-0000000000f1',
          amountMinor: 3_000_000,
          status,
          creditor: { displayName: 'Andi' },
          paymentMethods: [{ kind: 'bank_account', providerName: 'BCA', masked: 'BCA •••• 7890', holderName: 'A. W.' }],
        },
      ],
      creatorName: 'Andi',
      expiresAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    });
    let status = 'open';
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' };
    const json = (route: Route, body: unknown) => route.fulfill({ status: 200, headers: { ...cors, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    await page.route(`${API_URL}/**`, async (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      if (path === `/v1/guest/${token}`) return json(route, view(status));
      if (path === `/v1/guest/${token}/mark-paid`) {
        status = 'marked_paid';
        return json(route, view(status));
      }
      if (path.startsWith('/socket.io')) return route.abort();
      return route.fulfill({ status: 404, headers: { ...cors, 'Content-Type': 'application/problem+json' }, body: JSON.stringify({ status: 404, code: 'not_found', title: 'Not found' }) });
    });

    await page.goto(`/g/${token}`);
    await expect(page.getByTestId('guest-page')).toBeVisible();
    await expect(page.getByTestId('guest-share-total')).toHaveText('Rp 30.000');
    await expect(page.getByTestId('guest-method-0-0')).toHaveText('BCA •••• 7890 · A. W.');
    await expect(page.getByTestId('guest-breakdown')).toContainText('Nasi campur');
    await page.getByTestId('guest-mark-paid-0').click();
    await expect(page.getByTestId('guest-obligation-status-0')).toHaveText('Menunggu konfirmasi');
    await expect(page.getByTestId('guest-mark-paid-0')).toBeHidden();
  });

  test('an unknown or expired link explains itself', async ({ page }) => {
    await page.route(`${API_URL}/**`, (route) =>
      route.request().method() === 'OPTIONS'
        ? route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' } })
        : route.fulfill({
            status: 404,
            headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/problem+json' },
            body: JSON.stringify({ status: 404, code: 'guest_link_not_found', title: 'Not found' }),
          }),
    );
    await page.goto('/g/unknownToken_0123456789abcdefghijkl');
    await expect(page.getByTestId('guest-page-invalid')).toContainText('Link tidak berlaku');
  });
});
