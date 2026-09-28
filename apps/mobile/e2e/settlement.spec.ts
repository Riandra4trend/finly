// Settlement journeys (F4, F5 other methods, F6) against the real API with its
// DEMO seed (needs the bills and identity streams merged):
//   E2E_REAL_API=1 EXPO_PUBLIC_API_URL=http://localhost:4000 pnpm --filter @finly/mobile e2e settlement
// Setup (API): Andi publishes a fresh equal-split bill in "Nongkrong DEMO"
// (Budi and Citra owe Andi Rp 30.000 each).
// 1. Budi opens the pay sheet, reads the guide, reveals Andi's shared BCA with
//    his PIN, sees the copy buttons, and marks it paid.
// 2. Andi confirms Budi's payment and treats Citra (Traktir).
// 3. Andi adds an e-wallet (PIN) and shares it with the circle from
//    "Siapa yang bisa lihat".
// 4. Dewi (not a member) gets "not found" for Budi's obligation.
import { expect, test, type Browser, type Page } from '@playwright/test';

import { tapPin } from './identityFlows';
import { API_URL, useRealApi } from './mockApi';

const ANDI = { phone: '081100000001' };
const BUDI = { phone: '081100000002' };
const DEWI = { phone: '081100000004' };
const PIN = '123456';
const DEMO_BCA = '1234567890';

async function signInHere(page: Page, phone: string) {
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

async function newSignedInPage(browser: Browser, phone: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto('/');
  await signInHere(page, phone);
  return page;
}

async function accessToken(page: Page): Promise<string> {
  const raw = await page.evaluate(() => window.localStorage.getItem('finly.auth.tokens'));
  const token = raw ? (JSON.parse(raw) as { accessToken?: string }).accessToken : undefined;
  expect(token).toBeTruthy();
  return token!;
}

async function apiCall<T = Record<string, unknown>>(page: Page, token: string, method: string, path: string, body?: unknown): Promise<{ status: number; json: T }> {
  const res = await page.request.fetch(`${API_URL}${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
    ...(body === undefined ? {} : { data: JSON.stringify(body) }),
  });
  return { status: res.status(), json: (await res.json().catch(() => null)) as T };
}

/** Enters the PIN when the step-up prompt appears. */
async function enterPin(page: Page) {
  await expect(page.getByTestId('step-up-sheet')).toBeVisible();
  await tapPin(page, 'step-up-pin', PIN);
  await expect(page.getByTestId('step-up-sheet')).toBeHidden();
}

interface Party {
  id: string;
  userId: string | null;
}

/** Andi publishes an equal-split bill (Rp 90.000, 3 people) in the DEMO circle; returns Budi's and Citra's obligation ids. */
async function publishDemoBill(page: Page, token: string): Promise<{ budi: string; citra: string }> {
  const circles = await apiCall<{ items: { id: string; name: string }[] }>(page, token, 'GET', '/v1/circles');
  const circle = circles.json.items.find((c) => c.name === 'Nongkrong DEMO');
  expect(circle).toBeTruthy();
  const context = await apiCall<{ accounts?: { id: string; name: string }[] }>(page, token, 'GET', '/v1/bills/context');
  const accounts = context.json.accounts ?? [];
  const bca = accounts.find((a) => a.name === 'BCA') ?? accounts[0];
  const created = await apiCall<{ id: string }>(page, token, 'POST', '/v1/bills', { circleId: circle!.id, title: `Bakso E2E ${Date.now() % 100000}` });
  expect(created.status).toBe(201);
  const billId = created.json.id;
  const bill = await apiCall<{ version: number; participants: Party[] }>(page, token, 'GET', `/v1/bills/${billId}`);
  const me = await apiCall<{ id: string }>(page, token, 'GET', '/v1/me');
  const andiP = bill.json.participants.find((p) => p.userId === me.json.id);
  expect(bill.json.participants.length).toBeGreaterThanOrEqual(3);
  const draft = await apiCall<{ version: number }>(page, token, 'PUT', `/v1/bills/${billId}/draft`, {
    expectedVersion: bill.json.version,
    title: `Bakso E2E ${Date.now() % 100000}`,
    occurredAt: new Date().toISOString(),
    circleId: circle!.id,
    splitMode: 'equal',
    items: [{ id: globalThis.crypto.randomUUID(), name: 'Bakso DEMO', qty: 3, unitPriceMinor: 3_000_000, assignments: [] }],
    participants: bill.json.participants.slice(0, 3).map((p) => ({ id: p.id, userId: p.userId, weight: 1 })),
    payers: [{ participantId: andiP!.id, amountPaidMinor: 9_000_000, ...(bca ? { ledgerAccountId: bca.id } : {}) }],
  });
  expect(draft.status).toBe(200);
  const published = await apiCall<{ obligations: { id: string; debtorUserId: string | null }[] }>(page, token, 'POST', `/v1/bills/${billId}/publish`, { expectedVersion: draft.json.version });
  expect(published.status).toBe(200);
  const users = await Promise.all(
    ['budi', 'citra'].map((u) => apiCall<{ id: string }>(page, token, 'GET', `/v1/users/by-username/${u}`).then((r) => r.json.id)),
  );
  const find = (userId: string | undefined) => published.json.obligations.find((o) => o.debtorUserId === userId)?.id ?? '';
  return { budi: find(users[0]), citra: find(users[1]) };
}

test.describe('settlement journeys', () => {
  test.skip(!useRealApi, 'needs the running API with its DEMO seed (E2E_REAL_API=1)');
  test.setTimeout(300_000);

  test('pay, confirm, traktir, share a method, and keep strangers out', async ({ browser }) => {
    const andi = await newSignedInPage(browser, ANDI.phone);
    const andiToken = await accessToken(andi);
    const { budi: budiObligation, citra: citraObligation } = await publishDemoBill(andi, andiToken);
    expect(budiObligation).not.toBe('');
    // Make sure the DEMO BCA is shared with the circle and not recently changed for this run.
    const methods = await apiCall<{ items: { id: string; masked: string; shares: unknown[] }[] }>(andi, andiToken, 'GET', '/v1/payment-methods');
    expect(methods.json.items.some((m) => m.masked.endsWith('7890') && m.shares.length > 0)).toBe(true);

    // 1. Budi pays.
    const budi = await newSignedInPage(browser, BUDI.phone);
    await budi.goto(`/settle/${budiObligation}`);
    await expect(budi.getByTestId('settle-debtor-header')).toBeVisible();
    await expect(budi.getByTestId('settle-headline')).toContainText('Bayar Rp 30.000 ke Andi');
    if (await budi.getByTestId('settle-guide').isVisible().catch(() => false)) await budi.getByTestId('settle-guide-ok').click();
    await expect(budi.getByTestId('settle-method-0')).toContainText('BCA •••• 7890');
    await expect(budi.getByTestId('settle-method-0')).not.toContainText(DEMO_BCA);
    await budi.getByTestId('settle-method-0-reveal').click();
    await enterPin(budi);
    await expect(budi.getByTestId('settle-method-0-number')).toHaveText(DEMO_BCA);
    await expect(budi.getByTestId('settle-method-0-copy-amount')).toBeVisible();
    await budi.getByTestId('settle-mark-paid').click();
    await expect(budi.getByTestId('mark-paid-screen')).toBeVisible();
    await budi.getByTestId('mark-paid-method-bank_transfer').click();
    await budi.getByTestId('mark-paid-reference').fill('DEMO123456');
    await budi.getByTestId('mark-paid-submit').click();
    await expect(budi.getByTestId('settle-waiting')).toBeVisible();
    await expect(budi.getByTestId('settle-status')).toHaveText('Menunggu konfirmasi');

    // 2. Andi confirms Budi and treats Citra.
    await andi.goto(`/settle/${budiObligation}`);
    await expect(andi.getByTestId('settle-creditor-header')).toBeVisible();
    await expect(andi.getByTestId('settle-marked')).toContainText('Ref DEMO123456');
    await andi.getByTestId('settle-confirm').first().click();
    await andi.getByTestId('settle-receive-sheet-submit').click();
    await expect(andi.getByTestId('settle-status')).toHaveText('Lunas');

    await andi.goto(`/settle/${citraObligation}`);
    await expect(andi.getByTestId('settle-headline')).toContainText('Citra perlu bayar Rp 30.000 ke kamu');
    await andi.getByTestId('settle-traktir').click();
    await andi.getByTestId('confirm-dialog-ok').click();
    await expect(andi.getByTestId('settle-status')).toHaveText('Ditraktir');

    // 3. Andi adds an e-wallet and shares it with the circle.
    await andi.goto('/payment-methods/new');
    await andi.getByTestId('pm-form-kind-ewallet').click();
    await andi.getByTestId('pm-form-provider-ovo').click();
    const phone = `0813${String(Date.now()).slice(-8)}`;
    await andi.getByTestId('pm-form-number').fill(phone);
    await andi.getByTestId('pm-form-holder').fill('Andi Demo');
    await andi.getByTestId('pm-form-label').fill('OVO E2E');
    await andi.getByTestId('pm-form-save').click();
    await enterPin(andi);
    await expect(andi.getByTestId('payment-method-detail')).toBeVisible();
    await expect(andi.getByTestId('payment-method-number')).toContainText(`OVO •••• ${phone.slice(-4)}`);
    await andi.getByTestId('payment-method-audience').click();
    await expect(andi.getByTestId('audience-summary')).toContainText('Pribadi');
    await andi.getByTestId('audience-circle-0').click();
    await expect(andi.getByTestId('audience-summary')).toContainText('Dibagikan ke 1 circle');
    // Revoke again (immediate, no PIN) so reruns start private.
    await andi.getByTestId('audience-circle-0').click();
    await expect(andi.getByTestId('audience-summary')).toContainText('Pribadi');

    // 4. Dewi is not a party: not found, and no account number anywhere.
    const dewi = await newSignedInPage(browser, DEWI.phone);
    await dewi.goto(`/settle/${budiObligation}`);
    await expect(dewi.getByTestId('settle-not-found')).toBeVisible();
    await expect(dewi.locator('body')).not.toContainText(DEMO_BCA);
    const dewiApi = await apiCall(dewi, await accessToken(dewi), 'GET', `/v1/obligations/${budiObligation}`);
    expect(dewiApi.status).toBe(404);
  });
});
