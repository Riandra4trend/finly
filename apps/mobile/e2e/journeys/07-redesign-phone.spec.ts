// Journey 16 (redesign, phone) for DEMO Andi with the DEMO month seed:
// Beranda (total, week change, month income and spending, the Review Inbox
// row and the bell), captured transactions and their markers (Otomatis only
// for the payment a rule recorded), a payment location recorded by hand and
// shown in the detail sheet, Dompet (cards, purpose labels, hide balance),
// Aktivitas (calendar day and kind filters), Laporan (bars, donut, income)
// and the Catat sheet's way into bank email forwarding.
import { expect, test, type Page } from '@playwright/test';

import { useRealApi } from '../mockApi';
import { closeAll, closeAs, ok, openAs, PHONE, sessionOf, toast, uniq } from './helpers';

test.skip(!useRealApi, 'journeys need the running API with its DEMO seed (E2E_REAL_API=1)');
test.afterEach(() => closeAll());

interface Tx {
  id: string;
  day: string;
  autoConfirmed: boolean;
  merchant: string | null;
  description: string;
  location: { latitude: number | null; longitude: number | null; name: string | null; source: string } | null;
}

/** Shows `month` ("YYYY-MM") on the screen's month pill. */
async function chooseMonth(page: Page, pill: string, month: string) {
  await page.getByTestId(pill).click();
  await page.getByTestId(`month-option-${month}`).click();
  await expect(page.getByTestId('month-picker')).toBeHidden();
}

test('J16: Beranda, captured and automatically recorded payments, a payment location, Dompet, Aktivitas, Laporan and Catat on a phone', async ({ browser, request }) => {
  test.setTimeout(300_000);
  const andi = await openAs(browser, request, 'andi', '/beranda', { context: PHONE });
  const s = await sessionOf(andi);

  // Beranda: the total with the week's change, the month's income and spending, waiting captures and the bell.
  await expect(andi.getByTestId('beranda-screen')).toBeVisible();
  await expect(andi.getByTestId('home-net-worth')).toContainText('Rp');
  await expect(andi.getByTestId('home-week-change')).toBeVisible();
  await expect(andi.getByTestId('home-month-income')).toContainText('Rp');
  await expect(andi.getByTestId('home-month-spend')).toContainText('Rp');
  await expect(andi.getByTestId('home-review')).toContainText('menunggu dicek');
  await expect(andi.getByTestId('beranda-bell-dot')).toBeVisible();
  await andi.getByTestId('beranda-bell').click();
  await expect(andi.getByTestId('notifications-review-inbox')).toBeVisible();
  await andi.getByTestId('notifications-review-open').click();
  await expect(andi.getByTestId('review-screen')).toBeVisible();

  // "Dari notifikasi & email" in the month of the payment Andi's rule recorded: every card carries a marker, and only that one says Otomatis.
  const captured = await ok<{ items: Tx[] }>(request, s, 'GET', '/v1/transactions?source=android_notification,email&limit=20');
  const byRule = captured.items.find((tx): boolean => tx.autoConfirmed);
  expect(byRule, 'the DEMO seed recorded a notification payment by a rule').toBeTruthy();
  const month = byRule!.day.slice(0, 7);
  const reviewed = captured.items.find((tx): boolean => !tx.autoConfirmed && tx.day.startsWith(month));
  await andi.goto('/beranda');
  await chooseMonth(andi, 'beranda-month', month);
  await andi.getByTestId('beranda-filter').click();
  await andi.getByTestId('beranda-filter-captured').click();
  const beranda = andi.getByTestId('beranda-screen');
  await expect(beranda.getByTestId(`tx-card-auto-${byRule!.id}`)).toContainText('Otomatis');
  if (reviewed) await expect(beranda.getByTestId(`tx-card-from-${reviewed.id}`)).toBeVisible();
  await expect(beranda.getByTestId(/^tx-card-[0-9a-f]{8}-[0-9a-f-]+$/)).toHaveCount(await beranda.getByTestId(/^tx-card-(auto|from)-/).count());
  await beranda.getByTestId(`tx-card-${byRule!.id}`).click();
  await expect(andi.getByTestId('tx-detail-screen')).toBeVisible();
  await expect(andi.getByTestId('tx-detail-auto')).toHaveText('Tercatat otomatis dari notifikasi oleh aturanmu');
  await andi.getByTestId('tx-detail-close').click();
  await expect(andi.getByTestId('tx-detail-screen')).toBeHidden();

  // Catat > Pengeluaran with a place typed by hand and its coordinates; the detail sheet shows the map preview.
  const merchant = `Kopi Peta ${uniq()}`;
  await andi.getByTestId('tab-catat').click();
  await expect(andi.getByTestId('record-sheet')).toBeVisible();
  await andi.getByTestId('record-expense').click();
  await expect(andi.getByTestId('tx-new-screen')).toBeVisible();
  for (const key of ['3', '2', 'rb']) await andi.getByTestId(`tx-amount-key-${key}`).click();
  await andi.getByTestId('tx-category-kopi_jajan').click();
  await andi.getByTestId('tx-merchant').fill(merchant);
  await andi.getByTestId('tx-more').click();
  await andi.getByTestId('tx-location-name').fill('Kedai DEMO Menteng');
  await andi.getByTestId('tx-location-coordinates').fill('-6.2, 106.8167');
  await expect(andi.getByTestId('location-map')).toBeVisible();
  await andi.getByTestId('tx-save').click();
  await expect(toast(andi, 'Transaksi tersimpan')).toBeVisible();
  const saved = await ok<{ items: Tx[] }>(request, s, 'GET', `/v1/transactions?q=${encodeURIComponent(merchant)}`);
  expect(saved.items[0]?.location).toMatchObject({ latitude: -6.2, longitude: 106.8167, name: 'Kedai DEMO Menteng', source: 'manual' });
  await andi.goto(`/transactions/${saved.items[0]!.id}`);
  await expect(andi.getByTestId('tx-detail-location')).toContainText('Kedai DEMO Menteng');
  await expect(andi.getByTestId('location-coordinates')).toHaveText('-6.2000, 106.8167');
  await expect(andi.getByTestId('tx-detail-open-maps')).toBeVisible();

  // Dompet: account cards with purpose labels; the eye hides every amount until tapped again.
  await andi.goto('/dompet');
  await expect(andi.getByTestId('dompet-card-BCA')).toContainText('Rekening Utama');
  await expect(andi.getByTestId('dompet-account-Mandiri')).toContainText('Tabungan');
  await andi.getByTestId('dompet-card-eye-BCA').click();
  await expect(andi.getByTestId('dompet-total')).toHaveText('Rp •••••');
  await andi.getByTestId('dompet-card-eye-BCA').click();
  await expect(andi.getByTestId('dompet-total')).not.toHaveText('Rp •••••');
  await expect(andi.getByTestId('dompet-connect-capture')).toBeVisible();

  // Aktivitas: today's calendar day shows only today, a tile shows only spending.
  await andi.getByTestId('tab-aktivitas').click();
  await expect(andi.getByTestId('aktivitas-calendar')).toBeVisible();
  const today = saved.items[0]!.day;
  await andi.getByTestId(`calendar-day-${today}`).click();
  await expect(andi.getByTestId('aktivitas-clear-day')).toBeVisible();
  await expect(andi.getByTestId(/^day-group-/)).toHaveCount(1);
  await expect(andi.getByTestId(`day-group-${today}`)).toBeVisible();
  await andi.getByTestId('aktivitas-clear-day').click();
  await andi.getByTestId('aktivitas-tile-expense').click();
  await expect(andi.getByTestId('aktivitas-tile-expense')).toHaveAttribute('aria-selected', 'true');
  await expect(andi.getByTestId('aktivitas-list')).not.toContainText('+Rp');

  // Laporan: bars, then the donut whose centre total matches the list, then income for the salary's month.
  const salary = await ok<{ items: Tx[] }>(request, s, 'GET', '/v1/transactions?q=Gaji%20Pokok&limit=1');
  await andi.getByTestId('tab-laporan').click();
  await chooseMonth(andi, 'laporan-month', salary.items[0]!.day.slice(0, 7));
  await expect(andi.getByTestId('laporan-bars')).toBeVisible();
  await andi.getByTestId('laporan-chart-donut').click();
  await expect(andi.getByTestId('laporan-donut')).toBeVisible();
  await expect(andi.getByTestId('laporan-donut-total')).toHaveText((await andi.getByTestId('laporan-total').innerText()).trim());
  await andi.getByTestId('laporan-kind').click();
  await andi.getByTestId('laporan-kind-income').click();
  await expect(andi.getByTestId('laporan-row-gaji')).toContainText('dari total');

  // Catat offers automatic recording: bank email forwarding.
  await andi.getByTestId('tab-catat').click();
  const sheet = andi.getByTestId('record-sheet');
  await expect(sheet.getByTestId('connect-capture')).toBeVisible();
  await sheet.getByTestId('connect-email').click();
  await expect(andi.getByTestId('email-forwarding-screen')).toBeVisible();
  await closeAs(andi);
});
