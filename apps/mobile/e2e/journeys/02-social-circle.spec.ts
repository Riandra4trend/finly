// Journeys 3, 4 and 5 (social, settlement/payment methods) against the real API:
// 3. Rina (journey 1's new user) and seeded Budi become friends by username;
//    a block keeps Budi out of Rina's circle.
// 4. Rina creates a circle, invites by link, Budi joins; the activity feed shows it.
// 5. Rina adds a bank account payment method and shares it with the circle; Budi
//    (member) gets the full number only after step-up; Dewi (non-member) gets only
//    masked values or 404 from the API.
import { expect, test } from '@playwright/test';

import { useRealApi } from '../mockApi';
import { call, closeAll, closeAs, DEMO, enterStepUpPin, ok, openAs, PIN, RINA_PIN, session, sessionOf, toast, uniq } from './helpers';

test.skip(!useRealApi, 'journeys need the running API with its DEMO seed (E2E_REAL_API=1)');
test.afterEach(() => closeAll());
test.describe.configure({ mode: 'serial' });

const circleName = `Kos J4 ${uniq()}`;
const accountNumber = `88${String(Date.now()).slice(-8)}`;
let circleId = '';

test('J3: friends by username; a block keeps a user out of a circle', async ({ browser, request }) => {
  test.setTimeout(240_000);
  const rinaS = await session(request, 'rina');
  const rinaMe = await ok<{ id: string; username: string }>(request, rinaS, 'GET', '/v1/me');
  const budiS = await session(request, 'budi');
  const budiId = (await ok<{ id: string }>(request, budiS, 'GET', '/v1/me')).id;

  // Rina sends a request by username.
  const rina = await openAs(browser, request, 'rina', '/friends/add');
  await rina.getByTestId('add-username').fill(DEMO.budi.username);
  await rina.getByTestId('add-find').click();
  await expect(rina.getByTestId('add-result')).toBeVisible();
  await rina.getByTestId('add-send').click();
  await expect(toast(rina, 'Permintaan pertemanan terkirim')).toBeVisible();

  // Budi accepts.
  const budi = await openAs(browser, request, 'budi', '/friends');
  await budi.getByTestId(`friend-accept-${rinaMe.username}`).click();
  await expect(budi.getByTestId(`friend-${rinaMe.username}`)).toBeVisible();
  await closeAs(budi);

  await rina.goto('/friends');
  await expect(rina.getByTestId(`friend-${DEMO.budi.username}`)).toBeVisible();

  // Rina creates the circle for journey 4 (Budi not added yet).
  await rina.goto('/circles/new');
  await rina.getByTestId('circle-new-name').fill(circleName);
  await rina.getByTestId('circle-new-submit').click();
  await expect(rina.getByTestId('circle-home-name')).toHaveText(circleName);
  circleId = new URL(rina.url()).pathname.split('/')[2]!;
  expect(circleId).toMatch(/[0-9a-f-]{36}/);

  // Block Budi from his profile.
  await rina.goto(`/friends/${budiId}`);
  await rina.getByTestId('profile-block').click();
  await rina.getByTestId('confirm-dialog-ok').click();
  await expect(rina.getByTestId('profile-unblock')).toBeVisible();

  // Adding Budi to the circle is refused server-side.
  const s = await sessionOf(rina);
  const add = await call<{ added: unknown[]; skipped: { userId: string; reason: string }[] }>(request, s, 'POST', `/v1/circles/${circleId}/members`, { userIds: [budiId] });
  expect(add.status, JSON.stringify(add.json)).toBeLessThan(500);
  if (add.status < 300) {
    expect(add.json.added).toHaveLength(0);
    expect(add.json.skipped.map((x) => x.userId)).toContain(budiId);
  }
  const members = await ok<{ items: { user: { id: string } }[] }>(request, s, 'GET', `/v1/circles/${circleId}/members`);
  expect(members.items.map((m) => m.user.id)).not.toContain(budiId);

  // Unblock again (journey 4 uses Budi; the friendship ended with the block).
  await rina.goto('/friends/blocked');
  await rina.getByTestId(`unblock-${DEMO.budi.username}`).click();
  await expect(rina.getByTestId(`unblock-${DEMO.budi.username}`)).toBeHidden();
  await closeAs(rina);
});

test('J4: invite by link, the second user joins, the feed shows it', async ({ browser, request }) => {
  test.setTimeout(240_000);
  expect(circleId, 'circle from J3').not.toBe('');
  const rina = await openAs(browser, request, 'rina', `/circles/${circleId}`);
  await rina.getByTestId('circle-invite').click();
  await expect(rina.getByTestId('circle-invite-screen')).toBeVisible();
  await rina.getByTestId('invite-create').click();
  await expect(rina.getByTestId('invite-qr')).toBeVisible();
  const invitePath = new URL((await rina.getByTestId('invite-url').innerText()).trim()).pathname;
  expect(invitePath).toMatch(/^\/i\/[A-Za-z0-9_-]{20,}$/);

  const budi = await openAs(browser, request, 'budi', invitePath);
  await expect(budi.getByTestId('invite-landing-name')).toHaveText(circleName);
  await budi.getByTestId('invite-landing-join').click();
  await expect(budi.getByTestId('circle-home-name')).toHaveText(circleName);
  await closeAs(budi);

  await rina.goto(`/circles/${circleId}`);
  await expect(rina.getByTestId('circle-activity')).toContainText('Budi');
  await rina.getByTestId('circle-tab-social.members').click();
  await expect(rina.getByTestId(`member-${DEMO.budi.username}`)).toBeVisible();
  await closeAs(rina);
});

test('J5: bank account shared with the circle; step-up reveal for a member, masked for others', async ({ browser, request }) => {
  test.setTimeout(240_000);
  expect(circleId, 'circle from J3').not.toBe('');
  const rina = await openAs(browser, request, 'rina', '/payment-methods/new');
  await rina.getByTestId('pm-form-kind-bank_account').click();
  await rina.getByTestId('pm-form-provider-search').fill('BCA');
  await rina.getByTestId('pm-form-provider-bca').click();
  await rina.getByTestId('pm-form-number').fill(accountNumber);
  await rina.getByTestId('pm-form-holder').fill('Rina Demo');
  await rina.getByTestId('pm-form-label').fill('BCA J5');
  await rina.getByTestId('pm-form-save').click();
  await enterStepUpPin(rina, RINA_PIN);
  await expect(rina.getByTestId('payment-method-detail')).toBeVisible();
  await expect(rina.getByTestId('payment-method-number')).toContainText(`•••• ${accountNumber.slice(-4)}`);
  const methodId = new URL(rina.url()).pathname.split('/')[2]!;

  // Share with the circle from "Siapa yang bisa lihat".
  await rina.getByTestId('payment-method-audience').click();
  await expect(rina.getByTestId('audience-summary')).toContainText('Pribadi');
  const circleRow = rina.locator('[data-testid^="audience-circle-"]').filter({ hasText: circleName });
  await circleRow.click();
  await expect(rina.getByTestId('audience-summary')).toContainText('Dibagikan ke 1 circle');
  const rinaId = (await sessionOf(rina)).user.id;
  await closeAs(rina);

  // Budi (member): masked in the circle tab, full only after step-up.
  const budiS = await session(request, 'budi');
  const budi = await openAs(browser, request, 'budi', `/circles/${circleId}?tab=payment-methods`);
  await expect(budi.getByTestId(`circle-pm-other-${methodId}`)).toContainText(`•••• ${accountNumber.slice(-4)}`);
  await expect(budi.locator('body')).not.toContainText(accountNumber);
  await closeAs(budi);
  const noStepUp = await call(request, budiS, 'POST', `/v1/payment-methods/${methodId}/reveal`, {});
  expect(noStepUp.status, 'reveal without step-up is refused').toBe(403);
  const wrongPin = await call(request, budiS, 'POST', '/v1/auth/step-up', { pin: '000000' });
  expect(wrongPin.status).toBeGreaterThanOrEqual(400);
  const stepUp = await ok<{ stepUpToken: string }>(request, budiS, 'POST', '/v1/auth/step-up', { pin: PIN });
  const revealed = await ok<{ accountNumber: string }>(request, budiS, 'POST', `/v1/payment-methods/${methodId}/reveal`, {}, { 'x-step-up-token': stepUp.stepUpToken });
  expect(revealed.accountNumber).toBe(accountNumber);

  // Dewi (not a member): nothing but masked values or not found.
  const dewiS = await session(request, 'dewi');
  const list = await call<{ items: { masked: string }[] }>(request, dewiS, 'GET', `/v1/users/${rinaId}/payment-methods`);
  expect(list.status).toBe(200);
  expect(JSON.stringify(list.json)).not.toContain(accountNumber);
  expect(list.json.items, 'no shared circle with Rina: empty').toHaveLength(0);
  const one = await call(request, dewiS, 'GET', `/v1/payment-methods/${methodId}`);
  expect([403, 404]).toContain(one.status);
  expect(JSON.stringify(one.json)).not.toContain(accountNumber);
  const circlePm = await call(request, dewiS, 'GET', `/v1/circles/${circleId}/payment-methods`);
  expect(circlePm.status).toBe(404);
  const dewiStep = await ok<{ stepUpToken: string }>(request, dewiS, 'POST', '/v1/auth/step-up', { pin: PIN });
  const dewiReveal = await call(request, dewiS, 'POST', `/v1/payment-methods/${methodId}/reveal`, {}, { 'x-step-up-token': dewiStep.stepUpToken });
  expect(dewiReveal.status).toBe(404);
  expect(JSON.stringify(dewiReveal.json)).not.toContain(accountNumber);
});
