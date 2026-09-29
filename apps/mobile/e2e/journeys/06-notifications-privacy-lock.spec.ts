// Journey 15 (notifications, identity): Budi's notification center shows a
// bill event, a reminder ("Ingatkan" from Andi) and a circle event; Mode
// privasi hides amounts; the PIN lock appears after a background timeout on
// web (simulated with the Page Visibility API that React Native Web's AppState reads).
import { expect, test, type Page } from '@playwright/test';

import { tapPin } from '../identityFlows';
import { useRealApi } from '../mockApi';
import { closeAll, closeAs, demoCircleId, ok, openAs, PIN, session, uniq, unlockIfLocked } from './helpers';

test.skip(!useRealApi, 'journeys need the running API with its DEMO seed (E2E_REAL_API=1)');
test.afterEach(() => closeAll());

async function setVisibility(page: Page, state: 'hidden' | 'visible') {
  await page.evaluate((s) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => s });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => s === 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  }, state);
}

test('J15: notification center (bill, Ingatkan, circle); Mode privasi; PIN lock after background', async ({ browser, request }) => {
  test.setTimeout(300_000);
  const andiS = await session(request, 'andi');
  const budiS = await session(request, 'budi');
  const circleId = await demoCircleId(request, andiS);
  await ok(request, budiS, 'PATCH', '/v1/me/settings', { autoLockSeconds: 60 });

  // Bill event: Andi publishes an equal bill in the DEMO circle.
  const created = await ok<{ id: string }>(request, andiS, 'POST', '/v1/bills', { circleId, title: `Notif J15 ${uniq()}` });
  const bill = await ok<{ id: string; version: number; occurredAt: string; participants: { id: string; userId: string | null }[] }>(request, andiS, 'GET', `/v1/bills/${created.id}`);
  const me = bill.participants.find((p) => p.userId === andiS.user.id)!;
  const saved = await ok<{ version: number }>(request, andiS, 'PUT', `/v1/bills/${bill.id}/draft`, {
    expectedVersion: bill.version,
    title: `Notif J15 ${uniq()}`,
    occurredAt: bill.occurredAt,
    circleId,
    splitMode: 'equal',
    participants: bill.participants.slice(0, 3).map((p) => ({ id: p.id, userId: p.userId })),
    items: [{ id: crypto.randomUUID(), name: 'Bakso DEMO', unitPriceMinor: 4_500_000 }],
    payers: [{ participantId: me.id, amountPaidMinor: 4_500_000 }],
  });
  const published = await ok<{ obligations: { id: string; debtorUserId: string | null }[] }>(request, andiS, 'POST', `/v1/bills/${bill.id}/publish`, { expectedVersion: saved.version });
  const budiOb = published.obligations.find((o) => o.debtorUserId === budiS.user.id)!.id;

  // Circle event: Andi adds Budi (a friend) to a new circle.
  const circle = await ok<{ id: string }>(request, andiS, 'POST', '/v1/circles', { name: `Arisan J15 ${uniq()}`, type: 'friends' });
  const added = await ok<{ added: { id: string }[]; skipped: unknown[] }>(request, andiS, 'POST', `/v1/circles/${circle.id}/members`, { userIds: [budiS.user.id] });
  expect(added.added.map((a) => a.id), JSON.stringify(added)).toContain(budiS.user.id);

  // Reminder: Andi taps "Ingatkan" on Budi's share.
  const andi = await openAs(browser, request, 'andi', `/settle/${budiOb}`);
  await expect(andi.getByTestId('settle-creditor-header')).toBeVisible();
  await expect(andi.getByTestId('settle-nudge'), 'Ingatkan is enabled for a fresh obligation').toBeEnabled();
  await andi.getByTestId('settle-nudge').click();
  const jakartaHour = new Date(Date.now() + 7 * 3_600_000).getUTCHours();
  const quiet = jakartaHour >= 21 || jakartaHour < 8;
  if (quiet) {
    // Quiet hours (21.00-08.00 WIB): the server refuses the reminder; nothing reaches Budi.
    await expect(andi.getByTestId('toast').filter({ hasText: 'jam tenang' })).toBeVisible();
    test.info().annotations.push({ type: 'quiet-hours', description: 'Ingatkan refused in quiet hours; rerun after 08.00 WIB to see the reminder notification' });
  } else {
    await expect(andi.getByTestId('toast').filter({ hasText: 'Pengingat terkirim' })).toBeVisible();
  }
  await closeAs(andi);

  // Budi's notification center.
  const budi = await openAs(browser, request, 'budi', '/notifications');
  await expect(budi.getByTestId('notifications-screen')).toBeVisible();
  await expect(budi.getByTestId('notification-bill.published').first()).toBeVisible();
  if (!quiet) await expect(budi.getByTestId(/^notification-obligation\.(nudge|reminder)$/).first()).toBeVisible();
  await expect(budi.getByTestId(/^notification-(circle|member)\./).first()).toBeVisible();
  const list = await ok<{ items: { type: string; title: string; body: string }[] }>(request, budiS, 'GET', '/v1/notifications?limit=50');
  for (const n of list.items) expect(`${n.title} ${n.body}`, 'no account numbers in notification text').not.toMatch(/\d{8,}/);

  // Mode privasi hides amounts on Beranda.
  await budi.goto('/security');
  await unlockIfLocked(budi);
  await budi.getByTestId('security-privacy-mode').click();
  await budi.goto('/beranda');
  await unlockIfLocked(budi);
  await expect(budi.getByTestId('bills-widget-utang-total')).toHaveText('Rp •••••');
  await expect(budi.getByTestId('home-net-worth')).toHaveText('Rp •••••');
  await budi.goto('/security');
  await unlockIfLocked(budi);
  await budi.getByTestId('security-privacy-mode').click();
  await budi.goto('/beranda');
  await unlockIfLocked(budi);
  await expect(budi.getByTestId('bills-widget-utang-total')).not.toHaveText('Rp •••••');

  // PIN lock after a background timeout ("Langsung" = 0 s).
  await budi.goto('/security');
  await unlockIfLocked(budi);
  await budi.getByTestId('security-autolock-0').click();
  // A reload is a cold start: with "Langsung" it locks at once too.
  await budi.goto('/beranda');
  await expect(budi.getByTestId('lock-screen')).toBeVisible();
  await tapPin(budi, 'lock-pin', PIN);
  await expect(budi.getByTestId('beranda-screen')).toBeVisible();
  await setVisibility(budi, 'hidden');
  await budi.waitForTimeout(1_200);
  await setVisibility(budi, 'visible');
  await expect(budi.getByTestId('lock-screen')).toBeVisible();
  await tapPin(budi, 'lock-pin', '000000');
  await expect(budi.getByTestId('lock-pin-error')).toBeVisible();
  await tapPin(budi, 'lock-pin', PIN);
  await expect(budi.getByTestId('beranda-screen')).toBeVisible();
  // Back to one minute (the reload locks once more with "Langsung").
  await budi.goto('/security');
  await unlockIfLocked(budi);
  await budi.getByTestId('security-autolock-60').click();
  await closeAs(budi);
});
