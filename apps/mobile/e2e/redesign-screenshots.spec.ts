// Screenshots of the redesign with the DEMO data (DEMO Andi), for comparing
// with the reference screens: 390 x 844 (Beranda, Dompet, Aktivitas, the
// transaction detail, Laporan as bars and as a donut) and 1440 x 900
// (Beranda, Laporan). Writes docs/screenshots/redesign/*.png. Run on purpose:
//   E2E_REAL_API=1 E2E_SCREENSHOTS=1 pnpm --filter @finly/mobile e2e redesign-screenshots
import { expect, test, type APIRequestContext, type Browser, type BrowserContextOptions, type Page } from '@playwright/test';
import { join } from 'node:path';

import { closeAll, closeAs, DESKTOP, openAs, PHONE } from './journeys/helpers';
import { useRealApi } from './mockApi';

const OUT = join(__dirname, '..', '..', '..', 'docs', 'screenshots', 'redesign');
const SETTLE_MS = 1_500;

test.skip(!useRealApi || process.env.E2E_SCREENSHOTS !== '1', 'screenshots run on purpose (E2E_REAL_API=1 E2E_SCREENSHOTS=1)');
test.describe.configure({ mode: 'serial' });
test.afterEach(() => closeAll());

const shot = async (page: Page, name: string): Promise<void> => {
  await page.addStyleTag({ content: '#error-toast { display: none !important; }' });
  await page.waitForTimeout(SETTLE_MS);
  await page.screenshot({ path: join(OUT, `${name}.png`) });
};

const open = (browser: Browser, request: APIRequestContext, path: string, context: BrowserContextOptions): Promise<Page> => openAs(browser, request, 'andi', path, { context });

test('phone, 390 x 844', async ({ browser, request }) => {
  test.setTimeout(180_000);
  const page = await open(browser, request, '/beranda', PHONE);
  await expect(page.getByTestId('home-net-worth')).toBeVisible();
  await shot(page, 'phone-beranda');
  await page.getByTestId('tab-dompet').click();
  await expect(page.getByTestId('dompet-card-BCA')).toBeVisible();
  await shot(page, 'phone-dompet');
  await page.getByTestId('tab-aktivitas').click();
  await expect(page.getByTestId('aktivitas-calendar')).toBeVisible();
  await shot(page, 'phone-aktivitas');
  // Tab screens stay mounted under the active one, so the tap is scoped to Aktivitas.
  await page.getByTestId('aktivitas-screen').getByLabel(/^Bonus Proyek Desain,/).click();
  await expect(page.getByTestId('tx-detail-location')).toBeVisible();
  await shot(page, 'phone-detail');
  await page.getByTestId('tx-detail-close').click();
  await page.getByTestId('tab-laporan').click();
  await expect(page.getByTestId('laporan-bars')).toBeVisible();
  await shot(page, 'phone-laporan-bar');
  await page.getByTestId('laporan-chart-donut').click();
  await expect(page.getByTestId('laporan-donut')).toBeVisible();
  await shot(page, 'phone-laporan-donut');
  await closeAs(page);
});

test('desktop, 1440 x 900', async ({ browser, request }) => {
  test.setTimeout(120_000);
  const page = await open(browser, request, '/beranda', DESKTOP);
  await expect(page.getByTestId('side-nav')).toBeVisible();
  await expect(page.getByTestId('home-net-worth')).toBeVisible();
  await shot(page, 'desktop-beranda');
  await page.getByTestId('nav-laporan').click();
  await expect(page.getByTestId('laporan-bars')).toBeVisible();
  await shot(page, 'desktop-laporan');
  await closeAs(page);
});
