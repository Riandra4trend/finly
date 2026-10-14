// Journey 17 (redesign, desktop web at 1440 px) for DEMO Andi: the side
// navigation lists the four destinations plus Patungan, Circle, the Review
// Inbox and Notifikasi; the record action opens the Catat dialog; Beranda
// and Laporan use two columns; the transaction detail opens as a side panel
// over the list and closes back to it. Then a 1024 x 768 laptop keeps the
// two columns, and an 800 px tablet shows the rail with Akun at its foot.
import { expect, test } from '@playwright/test';

import { useRealApi } from '../mockApi';
import { closeAll, closeAs, DESKTOP, openAs } from './helpers';

test.skip(!useRealApi, 'journeys need the running API with its DEMO seed (E2E_REAL_API=1)');
test.afterEach(() => closeAll());

test('J17: desktop sidebar, Catat dialog, two-column Beranda and Laporan from 1024 px, detail side panel, tablet rail with Akun', async ({ browser, request }) => {
  test.setTimeout(180_000);
  const andi = await openAs(browser, request, 'andi', '/beranda', { context: DESKTOP });
  await expect(andi.getByTestId('side-nav')).toBeVisible();
  await expect(andi.getByTestId('tab-bar')).toHaveCount(0);
  for (const item of ['beranda', 'dompet', 'aktivitas', 'laporan', 'patungan', 'circle', 'review', 'notifications']) {
    await expect(andi.getByTestId(`nav-${item}`)).toBeVisible();
  }

  // Beranda: the summary column beside the transactions column.
  await expect(andi.getByTestId('home-transactions')).toBeVisible();
  await expect(andi.getByTestId('home-net-worth')).toBeVisible();
  const summary = await andi.getByTestId('home-balances').boundingBox();
  const list = await andi.getByTestId('home-transactions').boundingBox();
  expect(summary && list && list.x > summary.x + summary.width, 'transactions sit beside the summary').toBeTruthy();

  // The record action opens Catat as a dialog.
  await andi.getByTestId('nav-new-transaction').click();
  await expect(andi.getByTestId('record-sheet')).toBeVisible();
  await expect(andi.getByTestId('record-transfer')).toBeVisible();
  await andi.getByTestId('record-sheet').getByRole('button', { name: 'Tutup' }).click();
  await expect(andi.getByTestId('record-sheet')).toBeHidden();

  // Patungan and Circle from the sidebar.
  await andi.getByTestId('nav-patungan').click();
  await expect(andi.getByTestId('patungan-screen')).toBeVisible();
  await andi.getByTestId('nav-circle').click();
  await expect(andi.getByTestId('circle-screen')).toBeVisible();

  // Laporan: the chart beside the category list.
  await andi.getByTestId('nav-laporan').click();
  await expect(andi.getByTestId('laporan-screen')).toBeVisible();
  await expect(andi.getByTestId('laporan-list')).toBeVisible();
  const chart = await andi.getByTestId('laporan-chart').boundingBox();
  const rows = await andi.getByTestId('laporan-list').boundingBox();
  expect(chart && rows && rows.x > chart.x + chart.width, 'the category list sits beside the chart').toBeTruthy();

  // Aktivitas: a transaction opens as a side panel over the list, and closes back to it.
  await andi.getByTestId('nav-aktivitas').click();
  await andi.getByTestId('aktivitas-screen').getByTestId(/^tx-card-[0-9a-f]{8}-[0-9a-f-]+$/).first().click();
  await expect(andi.getByTestId('tx-detail-screen')).toBeVisible();
  const panel = await andi.getByTestId('tx-detail-screen').boundingBox();
  expect(panel && panel.x > 1440 / 2 && panel.height > 800, 'the detail is a full-height panel on the right').toBeTruthy();
  await andi.getByTestId('tx-detail-close').click();
  await expect(andi.getByTestId('tx-detail-screen')).toBeHidden();
  await expect(andi.getByTestId('aktivitas-screen')).toBeVisible();

  // A 1024 x 768 laptop: still the labelled side navigation, and still two columns on Beranda and Laporan.
  await andi.setViewportSize({ width: 1024, height: 768 });
  await andi.getByTestId('nav-beranda').click();
  await expect(andi.getByTestId('nav-user')).toBeVisible();
  await expect(andi.getByTestId('home-transactions')).toBeVisible();
  const laptopSummary = await andi.getByTestId('home-balances').boundingBox();
  const laptopList = await andi.getByTestId('home-transactions').boundingBox();
  expect(laptopSummary && laptopList && laptopList.x > laptopSummary.x + laptopSummary.width, 'two columns on Beranda at 1024 px').toBeTruthy();
  await andi.getByTestId('nav-laporan').click();
  await expect(andi.getByTestId('laporan-list')).toBeVisible();
  const laptopChart = await andi.getByTestId('laporan-chart').boundingBox();
  const laptopRows = await andi.getByTestId('laporan-list').boundingBox();
  expect(laptopChart && laptopRows && laptopRows.x > laptopChart.x + laptopChart.width, 'two columns on Laporan at 1024 px').toBeTruthy();

  // An 800 px tablet: the rail, with Akun at its foot (PIN, devices, payment methods, privacy and sign-out live there).
  await andi.setViewportSize({ width: 800, height: 1100 });
  await expect(andi.getByTestId('nav-user')).toHaveCount(0);
  await andi.getByTestId('nav-akun').click();
  await expect(andi.getByTestId('akun-screen')).toBeVisible();
  await closeAs(andi);
});
