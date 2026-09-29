// Journeys 13 and 14 (capture-core, capture-channels) for Rina (journey 1's
// user, so her books start clean):
// 13. "Simulasikan notifikasi" with the DEMO bank text -> Review Inbox ->
//     confirm; the same transaction through the DEMO inbound email webhook
//     does not duplicate; an auto-confirm rule saves the next one directly.
// 14. CSV statement import with preview and no duplicates on a re-import; a
//     statement whose closing balance differs shows "Saldo tidak cocok" and
//     "Sesuaikan" fixes it.
// DEMO formats are synthetic (packages/parsers/src/demo.ts); refs are unique per run.
import { expect, test, type Page } from '@playwright/test';

import { API_URL, useRealApi } from '../mockApi';
import { closeAll, closeAs, ok, openAs, session, sessionOf, toast } from './helpers';

test.skip(!useRealApi, 'journeys need the running API with its DEMO seed (E2E_REAL_API=1)');
test.afterEach(() => closeAll());
test.describe.configure({ mode: 'serial' });

const WEBHOOK_SECRET = 'dev-only-inbound-webhook-secret';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const p2 = (n: number) => String(n).padStart(2, '0');
const jkt = (d: Date) => new Date(d.getTime() + 7 * 3_600_000);

/** The DEMO bank email for the same transaction as the "bank_debit" DEMO notification. */
function demoEmail(to: string, ref: string, at: Date): string {
  const j = jkt(at);
  const date = `${p2(j.getUTCDate())}-${MONTHS[j.getUTCMonth()]}-${j.getUTCFullYear()} ${p2(j.getUTCHours())}:${p2(j.getUTCMinutes())}:${p2(j.getUTCSeconds())}`;
  return [
    'From: Bank DEMO <notifikasi@demo-bank.example>',
    `To: ${to}`,
    'Subject: Notifikasi Transaksi DEMO',
    `Date: ${at.toUTCString()}`,
    `Message-ID: <${at.getTime()}.j13@demo-bank.example>`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    '',
    'DEMO Bank - Notifikasi Transaksi',
    'Jenis: Debit',
    'Nominal: IDR 125,000.00',
    'Rekening: xxxx1234',
    'Tujuan: TOKO KOPI SENJA',
    `Tanggal: ${date} WIB`,
    `No. Referensi: ${ref}`,
    '',
  ].join('\r\n');
}

async function simulate(page: Page, ref: string, expectedStatus: string) {
  await page.goto('/capture/simulate');
  await expect(page.getByTestId('simulate-screen')).toBeVisible();
  await page.getByTestId('simulate-sample-bank_debit').click();
  const text = await page.getByTestId('simulate-text').inputValue();
  await page.getByTestId('simulate-text').fill(text.replace(/DMB\d{8}/, ref));
  await page.getByTestId('simulate-parse').click();
  await expect(page.getByTestId('simulate-method')).toContainText('demo_bank');
  await page.getByTestId('simulate-send').click();
  await expect(page.getByTestId(`simulate-status-${expectedStatus}`)).toBeVisible();
}

async function dismissDialogs(page: Page) {
  for (let i = 0; i < 2; i++) {
    const dialog = page.getByTestId('confirm-dialog');
    if (!(await dialog.isVisible({ timeout: 2_000 }).catch(() => false))) return;
    await dialog.getByRole('button', { name: 'Batal' }).click();
    await expect(dialog).toBeHidden();
  }
}

interface Tx {
  id: string;
  merchant: string | null;
  description: string;
  amountMinor: number;
  status: string;
}

test('J13: simulated notification -> Review Inbox -> confirm; same tx by email webhook is not duplicated; auto-confirm rule', async ({ browser, request }) => {
  test.setTimeout(300_000);
  await session(request, 'rina');
  const rina = await openAs(browser, request, 'rina', '/beranda');
  const s = await sessionOf(rina);
  const countKopi = async () => (await ok<{ items: Tx[] }>(request, s, 'GET', '/v1/transactions?q=KOPI%20SENJA&limit=50')).items.filter((t) => t.status === 'posted').length;
  const before = await countKopi();

  const ref = `DMB${String(Date.now()).slice(-8)}`;
  const at = new Date();
  await simulate(rina, ref, 'created');
  await rina.getByTestId('simulate-open-inbox').click();
  await expect(rina.getByTestId('review-screen')).toBeVisible();
  const card = rina.getByTestId(/^review-card-/).filter({ hasText: /toko kopi senja/i }).first();
  await expect(card).toContainText('-Rp 125.000');
  await card.getByTestId(/^review-confirm-/).click();
  if (await rina.getByTestId('account-picker').isVisible({ timeout: 3_000 }).catch(() => false)) await rina.getByTestId('account-option-BCA').click();
  await expect(toast(rina, 'Transaksi disimpan')).toBeVisible();
  await dismissDialogs(rina);
  expect(await countKopi(), 'one transaction after confirm').toBe(before + 1);

  // The same transaction arrives by the DEMO inbound email webhook.
  const email = await ok<{ address: string }>(request, s, 'GET', '/v1/capture/email');
  expect(email.address).toContain('@');
  const hook = await request.post(`${API_URL}/webhooks/inbound-email`, {
    headers: { 'content-type': 'message/rfc822', 'x-finly-inbound-secret': WEBHOOK_SECRET },
    data: Buffer.from(demoEmail(email.address, ref, at), 'utf8'),
  });
  expect(hook.status(), await hook.text()).toBeLessThan(300);
  await rina.waitForTimeout(2_000);
  expect(await countKopi(), 'the email does not add a second transaction').toBe(before + 1);
  const pending = await ok<{ items: { id: string; reference: string | null }[] }>(request, s, 'GET', '/v1/capture-candidates?status=pending&limit=100');
  expect(pending.items.filter((c) => c.reference === ref), 'no new pending card for the same transaction').toHaveLength(0);
  const reviewed = await ok<{ items: { reference: string | null; status: string; provenance: { channel: string }[] }[] }>(request, s, 'GET', '/v1/capture-candidates?status=reviewed&limit=100');
  const same = reviewed.items.filter((c) => c.reference === ref);
  expect(same, 'one reviewed card for the reference').toHaveLength(1);
  expect(same[0]!.provenance.map((p) => p.channel).sort(), 'the email joined the confirmed card as a second source').toEqual(['android_notification', 'email']);

  // Auto-confirm rule for Bank DEMO: the next capture is saved without review.
  await rina.goto('/capture/transparency/rules');
  await expect(rina.getByTestId('capture-rules-screen')).toBeVisible();
  await rina.getByTestId('rules-add').click();
  await rina.getByTestId('rules-source-demo_bank').click();
  // The limit defaults to Rp 100.000; the DEMO debit is Rp 125.000.
  await rina.getByTestId('rules-limit-field').fill('500000');
  await rina.getByTestId('rules-save').click();
  await expect(toast(rina, 'Aturan disimpan')).toBeVisible();
  await expect(rina.getByTestId('rule-demo_bank')).toBeVisible();
  const ref2 = `DMB${String(Date.now() + 7).slice(-8)}`;
  await simulate(rina, ref2, 'created');
  await expect.poll(countKopi, { timeout: 15_000, message: 'auto-confirmed without review' }).toBe(before + 2);
  await closeAs(rina);
});

test('J14: CSV statement import: preview, no duplicates, Saldo tidak cocok -> Sesuaikan', async ({ browser, request }) => {
  test.setTimeout(300_000);
  await session(request, 'rina');
  const rina = await openAs(browser, request, 'rina', '/imports');
  const s = await sessionOf(rina);
  const accounts = await ok<{ items: { id: string; name: string; balanceMinor: number }[] }>(request, s, 'GET', '/v1/accounts');
  const bca = accounts.items.find((a) => a.name === 'BCA')!;
  const day = (offset: number) => {
    const j = jkt(new Date(Date.now() - offset * 86_400_000));
    return `${p2(j.getUTCDate())}/${p2(j.getUTCMonth() + 1)}/${j.getUTCFullYear()}`;
  };
  const csv = [
    'DEMO Bank - Mutasi Rekening xxxx1234',
    'Tanggal;Keterangan;Debit;Kredit;Saldo',
    `${day(3)};DEMO APOTEK J14;15.000,00;;985.000,00`,
    `${day(2)};DEMO GAJI J14;;500.000,00;1.485.000,00`,
    `${day(1)};DEMO PULSA J14;25.000,00;;1.460.000,00`,
  ].join('\r\n');

  const startImport = async () => {
    await rina.goto('/imports');
    await expect(rina.getByTestId('imports-screen')).toBeVisible();
    await rina.getByTestId(`imports-account-${bca.id}`).click();
    const chooser = rina.waitForEvent('filechooser');
    await rina.getByTestId('imports-pick').click();
    await (await chooser).setFiles({ name: 'mutasi-j14.csv', mimeType: 'text/csv', buffer: Buffer.from(csv, 'utf8') });
    await rina.getByTestId('imports-start').click();
    await expect(rina.getByTestId('import-detail-screen')).toBeVisible();
    await expect(rina.getByTestId('import-mapping').or(rina.getByTestId('import-preview'))).toBeVisible();
    if (await rina.getByTestId('import-mapping').isVisible()) {
      await rina.getByTestId('import-preset-name').fill('DEMO J14');
      await rina.getByTestId('import-apply-mapping').click();
    }
    await expect(rina.getByTestId('import-preview')).toBeVisible();
  };

  await startImport();
  await expect(rina.getByTestId('import-count-new')).toContainText('3');
  await rina.getByTestId('import-commit').click();
  await expect(rina.getByTestId('import-done')).toBeVisible();
  const importId = new URL(rina.url()).pathname.split('/')[2]!;

  // Closing balance Rp 1.460.000 differs from the books: "Saldo tidak cocok" -> Sesuaikan.
  await expect(rina.getByTestId('import-closing')).toContainText('Saldo tidak cocok');
  const view = await ok<{ closingBalance?: { statementMinor: number; ledgerMinor: number; differenceMinor: number } | null }>(request, s, 'GET', `/v1/imports/${importId}`);
  expect(view.closingBalance?.statementMinor).toBe(146_000_000);
  expect(view.closingBalance?.differenceMinor).not.toBe(0);
  const beforeAdjust = (await ok<{ items: { id: string; balanceMinor: number }[] }>(request, s, 'GET', '/v1/accounts')).items.find((a) => a.id === bca.id)!.balanceMinor;
  await rina.getByTestId('import-closing-mismatch-adjust').click();
  await expect(toast(rina, 'Saldo disesuaikan')).toBeVisible();
  const afterAdjust = (await ok<{ items: { id: string; balanceMinor: number }[] }>(request, s, 'GET', '/v1/accounts')).items.find((a) => a.id === bca.id)!.balanceMinor;
  expect(afterAdjust - beforeAdjust, 'adjusted by the statement difference').toBe(view.closingBalance!.statementMinor - view.closingBalance!.ledgerMinor);

  // Re-import: every row is already recorded.
  await startImport();
  await expect(rina.getByTestId('import-count-new')).toContainText('0');
  await expect(rina.getByTestId('import-count-existing')).toContainText('3');
  await expect(rina.getByTestId('import-commit')).toBeDisabled();
  const txs = await ok<{ items: Tx[] }>(request, s, 'GET', '/v1/transactions?q=J14&limit=50');
  expect(txs.items.filter((t) => t.status === 'posted'), 'three imported rows, once').toHaveLength(3);
  await closeAs(rina);
});
