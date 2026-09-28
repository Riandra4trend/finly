// Critical tests (capture-channels): statement import reconciliation never
// creates duplicates, and the balance check posts a balancing adjustment.
import { captureCandidates, journalEntries } from '@finly/db';
import { newId } from '@finly/domain';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp, type TestUser } from '../../test/helpers.ts';
import { applyMapping, guessMapping, readCsv } from './csv.ts';
import { demoStatementCsv, demoStatementPdf } from './fixtures.ts';
import { extractPdfLines, rowsFromLines } from './pdf.ts';
import { parseStatementAmount } from './statement.ts';

// Jakarta local days in September 2026 (DEMO data).
const ROWS = [
  { date: '02/09/2026', description: 'DEMO TOKO KOPI SENJA', debit: '50.000,00', balance: '950.000,00' },
  { date: '03/09/2026', description: 'DEMO GAJI PT CONTOH', credit: '5.000.000,00', balance: '5.950.000,00' },
  { date: '03/09/2026', description: 'DEMO WARUNG BU SRI', debit: '25.000,00', balance: '5.925.000,00' },
  { date: '05/09/2026', description: 'DEMO WARUNG BU SRI', debit: '25.000,00', balance: '5.900.000,00' },
  { date: '06/09/2026', description: 'DEMO TRANSFER DARI BUDI', credit: '44.275,50', balance: '5.944.275,50' },
];

describe('statement import reconciliation', () => {
  let t: TestApp;
  let andi: TestUser;
  let accountId: string;

  async function upload(user: TestUser, content: Buffer, mime: string, name: string): Promise<string> {
    const boundary = '----finlyimport';
    const body = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="purpose"\r\n\r\nimport\r\n`),
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${name}"\r\nContent-Type: ${mime}\r\n\r\n`),
      content,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    const res = await t.app.inject({ method: 'POST', url: '/v1/files', headers: { ...user.headers, 'content-type': `multipart/form-data; boundary=${boundary}` }, payload: body });
    expect(res.statusCode).toBe(201);
    return res.json().id as string;
  }

  const csvFile = () => Buffer.from(demoStatementCsv(ROWS), 'utf8');

  async function balance(): Promise<number> {
    const res = await t.app.inject({ method: 'GET', url: `/v1/accounts/${accountId}`, headers: andi.headers });
    return res.json().balanceMinor as number;
  }

  async function importCount(): Promise<number> {
    const rows = await t.database.db
      .select({ id: journalEntries.id })
      .from(journalEntries)
      .where(and(eq(journalEntries.ownerUserId, andi.id), eq(journalEntries.source, 'import')));
    return rows.length;
  }

  beforeAll(async () => {
    t = await createTestApp();
    andi = await t.createUser({ displayName: 'Andi' });
    const res = await t.app.inject({
      method: 'POST',
      url: '/v1/accounts',
      headers: andi.headers,
      payload: { subtype: 'bank', name: 'Bank DEMO', openingBalanceMinor: 100_000_000, openingBalanceAt: '2026-09-01T01:00:00+07:00' },
    });
    expect(res.statusCode).toBe(201);
    accountId = res.json().id;
    // Already in the books: the coffee on 2 Sep (entered by hand, one day off).
    const tx = await t.app.inject({
      method: 'POST',
      url: '/v1/transactions',
      headers: andi.headers,
      payload: { id: newId(), type: 'expense', amountMinor: 5_000_000, accountId, occurredAt: '2026-09-01T19:30:00+07:00', merchant: 'Kopi Senja' },
    });
    expect(tx.statusCode).toBe(201);
  });

  afterAll(async () => {
    await t.close();
  });

  it('reads Indonesian and English amount formats', () => {
    expect(parseStatementAmount('1.250.000,00', ',')).toMatchObject({ minor: 125_000_000, negative: false });
    expect(parseStatementAmount('1,250,000.00', '.')).toMatchObject({ minor: 125_000_000 });
    expect(parseStatementAmount('(50.000)', ',')).toMatchObject({ minor: 5_000_000, negative: true });
    expect(parseStatementAmount('50,000.00 DB', '.')).toMatchObject({ minor: 5_000_000, marker: 'out' });
    expect(parseStatementAmount('44.275,50', ',')).toMatchObject({ minor: 4_427_550 });
    expect(parseStatementAmount('12.34.5', ',')).toBeNull();
  });

  it('guesses the column mapping of a DEMO CSV and reads its rows', () => {
    const { rows, delimiter } = readCsv(csvFile());
    expect(delimiter).toBe(';');
    const { mapping } = guessMapping(rows);
    expect(mapping).toMatchObject({ date: 0, description: 1, debit: 2, credit: 3, balance: 4, decimalSeparator: ',', dateFormat: 'DD/MM/YYYY', skipRows: 1, hasHeader: true });
    const parsed = applyMapping(rows, mapping);
    expect(parsed).toHaveLength(5);
    expect(parsed[0]).toMatchObject({ date: '2026-09-02', amountMinor: 5_000_000, direction: 'out', balanceAfterMinor: 95_000_000 });
    expect(parsed[4]).toMatchObject({ amountMinor: 4_427_550, direction: 'in' });
  });

  let firstImportId: string;

  it('previews with reconciliation, saves the preset and creates only missing rows', async () => {
    const fileId = await upload(andi, csvFile(), 'text/csv', 'mutasi.csv');
    const created = await t.app.inject({ method: 'POST', url: '/v1/imports', headers: andi.headers, payload: { fileId, ledgerAccountId: accountId, sourceCode: 'demo_bank' } });
    expect(created.statusCode).toBe(201);
    const view = created.json();
    expect(view.needsMapping).toBe(true);
    firstImportId = view.id;

    const mapped = await t.app.inject({
      method: 'PUT',
      url: `/v1/imports/${firstImportId}/mapping`,
      headers: andi.headers,
      payload: { mapping: view.mapping, delimiter: ';', savePresetAs: 'Bank DEMO' },
    });
    expect(mapped.statusCode).toBe(200);
    const preview = mapped.json();
    expect(preview.counts).toMatchObject({ total: 5, existing: 1, new: 4, pendingCapture: 0, invalid: 0 });
    expect(preview.rows[0].match).toBe('existing');
    // The two identical warung rows on different days are both new (one-to-one matching).
    expect(preview.rows.filter((r: { description: string; match: string }) => r.description === 'DEMO WARUNG BU SRI' && r.match === 'new')).toHaveLength(2);

    const before = await balance();
    const commit = await t.app.inject({ method: 'POST', url: `/v1/imports/${firstImportId}/commit`, headers: andi.headers, payload: { excludeRows: [] } });
    expect(commit.statusCode).toBe(200);
    expect(commit.json()).toMatchObject({ status: 'imported', counts: { created: 4 } });
    expect(await importCount()).toBe(4);
    expect((await balance()) - before).toBe(500_000_000 - 2_500_000 - 2_500_000 + 4_427_550);
    // The statement's closing balance now agrees with the books.
    expect(commit.json().closingBalance).toMatchObject({ statementMinor: 594_427_550, differenceMinor: 0 });
  });

  it('commits a job once even when the commit is retried', async () => {
    const again = await t.app.inject({ method: 'POST', url: `/v1/imports/${firstImportId}/commit`, headers: andi.headers, payload: { excludeRows: [] } });
    expect(again.statusCode).toBe(200);
    expect(await importCount()).toBe(4);
  });

  it('re-importing the same statement (preset applied) creates no duplicates', async () => {
    const fileId = await upload(andi, csvFile(), 'text/csv', 'mutasi-lagi.csv');
    const created = await t.app.inject({ method: 'POST', url: '/v1/imports', headers: andi.headers, payload: { fileId, ledgerAccountId: accountId, sourceCode: 'demo_bank' } });
    const view = created.json();
    expect(view.needsMapping).toBe(false);
    expect(view.counts).toMatchObject({ total: 5, existing: 5, new: 0 });
    const commit = await t.app.inject({ method: 'POST', url: `/v1/imports/${view.id}/commit`, headers: andi.headers, payload: { excludeRows: [] } });
    expect(commit.json().counts.created).toBe(0);
    expect(await importCount()).toBe(4);
  });

  it('leaves rows that wait in the Review Inbox to the inbox, and skips unticked rows', async () => {
    await t.database.db.insert(captureCandidates).values({
      userId: andi.id,
      channel: 'android_notification',
      sourceCode: 'demo_bank',
      direction: 'out',
      amountMinor: 7_500_000,
      occurredAt: new Date('2026-09-10T12:00:00+07:00'),
      fingerprint: 'test-fp',
      ledgerAccountId: accountId,
      status: 'pending',
    });
    const csv = demoStatementCsv([
      { date: '10/09/2026', description: 'DEMO BELANJA', debit: '75.000,00', balance: '5.869.275,50' },
      { date: '11/09/2026', description: 'DEMO PARKIR', debit: '5.000,00', balance: '5.864.275,50' },
      { date: '12/09/2026', description: 'DEMO BENSIN', debit: '100.000,00', balance: '5.764.275,50' },
    ]);
    const fileId = await upload(andi, Buffer.from(csv), 'text/csv', 'mutasi-2.csv');
    const view = (await t.app.inject({ method: 'POST', url: '/v1/imports', headers: andi.headers, payload: { fileId, ledgerAccountId: accountId, sourceCode: 'demo_bank' } })).json();
    expect(view.rows.map((r: { match: string }) => r.match)).toEqual(['pending_capture', 'new', 'new']);
    const commit = await t.app.inject({ method: 'POST', url: `/v1/imports/${view.id}/commit`, headers: andi.headers, payload: { excludeRows: [2] } });
    expect(commit.json().counts.created).toBe(1);
    expect(await importCount()).toBe(5);
  });

  it('shows "Saldo tidak cocok" for a statement whose closing balance differs, and Sesuaikan fixes it', async () => {
    // Books before: 5.944.275,50 - 5.000 (parkir) = 5.939.275,50; after the admin fee 5.929.275,50.
    // The bank says 10.000 less.
    const csv = demoStatementCsv([{ date: '13/09/2026', description: 'DEMO BIAYA ADMIN', debit: '10.000,00', balance: '5.919.275,50' }]);
    const fileId = await upload(andi, Buffer.from(csv), 'text/csv', 'mutasi-3.csv');
    const view = (await t.app.inject({ method: 'POST', url: '/v1/imports', headers: andi.headers, payload: { fileId, ledgerAccountId: accountId, sourceCode: 'demo_bank' } })).json();
    const committed = (await t.app.inject({ method: 'POST', url: `/v1/imports/${view.id}/commit`, headers: andi.headers, payload: {} })).json();
    expect(committed.closingBalance).toMatchObject({ statementMinor: 591_927_550, ledgerMinor: 592_927_550, differenceMinor: -1_000_000 });
    const adjust = await t.app.inject({ method: 'POST', url: `/v1/balance-checks/import/${view.id}/adjust`, headers: andi.headers });
    expect(adjust.statusCode).toBe(200);
    expect(adjust.json().differenceMinor).toBe(-1_000_000);
    expect(await balance()).toBe(591_927_550);
    const after = (await t.app.inject({ method: 'GET', url: `/v1/imports/${view.id}`, headers: andi.headers })).json();
    expect(after.closingBalance).toBeNull();
    // Adjusting twice posts nothing more.
    await t.app.inject({ method: 'POST', url: `/v1/balance-checks/import/${view.id}/adjust`, headers: andi.headers });
    expect(await balance()).toBe(591_927_550);
  });

  it('flags a captured balance-after that disagrees with the books, counting pending captures', async () => {
    await t.database.db.update(captureCandidates).set({ status: 'ignored' }).where(eq(captureCandidates.fingerprint, 'test-fp'));
    await t.database.db.insert(captureCandidates).values({
      userId: andi.id,
      channel: 'email',
      sourceCode: 'demo_bank',
      direction: 'out',
      amountMinor: 1_000_000,
      occurredAt: new Date(),
      fingerprint: 'test-fp-2',
      ledgerAccountId: accountId,
      status: 'pending',
      // Books with this pending 10.000: 5.919.275,50 - 10.000 = 5.909.275,50; the bank says 5.900.000.
      balanceAfterMinor: 590_000_000,
    });
    const list = (await t.app.inject({ method: 'GET', url: '/v1/balance-checks', headers: andi.headers })).json();
    expect(list.items).toHaveLength(1);
    expect(list.items[0]).toMatchObject({ accountId, reportedBalanceMinor: 590_000_000, ledgerBalanceMinor: 590_927_550, differenceMinor: -927_550 });
    const res = await t.app.inject({ method: 'POST', url: `/v1/balance-checks/candidate/${list.items[0].subjectId}/adjust`, headers: andi.headers });
    expect(res.json().differenceMinor).toBe(-927_550);
    expect(await balance()).toBe(591_000_000);
    expect((await t.app.inject({ method: 'GET', url: '/v1/balance-checks', headers: andi.headers })).json().items).toHaveLength(0);
  });

  it('keeps other users out of an import', async () => {
    const budi = await t.createUser({ displayName: 'Budi' });
    const res = await t.app.inject({ method: 'GET', url: `/v1/imports/${firstImportId}`, headers: budi.headers });
    expect(res.statusCode).toBe(404);
    const commit = await t.app.inject({ method: 'POST', url: `/v1/balance-checks/import/${firstImportId}/adjust`, headers: budi.headers });
    expect(commit.statusCode).toBe(404);
  });

  it('reads a DEMO PDF statement with DB/CR markers and balances', async () => {
    const pdf = demoStatementPdf(
      [
        { date: '15/09/2026', description: 'DEMO TARIK TUNAI', amount: '200.000,00', marker: 'DB', balance: '5.559.275,50' },
        { date: '16/09/2026', description: 'DEMO TRANSFER MASUK', amount: '300.000,00', marker: 'CR', balance: '5.859.275,50' },
      ],
      '5.759.275,50',
    );
    const rows = rowsFromLines(await extractPdfLines(pdf));
    expect(rows).toEqual([
      { index: 0, date: '2026-09-15', description: 'DEMO TARIK TUNAI', amountMinor: 20_000_000, direction: 'out', balanceAfterMinor: 555_927_550 },
      { index: 1, date: '2026-09-16', description: 'DEMO TRANSFER MASUK', amountMinor: 30_000_000, direction: 'in', balanceAfterMinor: 585_927_550 },
    ]);
    const fileId = await upload(andi, pdf, 'application/pdf', 'rekening.pdf');
    const view = (await t.app.inject({ method: 'POST', url: '/v1/imports', headers: andi.headers, payload: { fileId, ledgerAccountId: accountId } })).json();
    expect(view.counts).toMatchObject({ total: 2, new: 2 });
  });
});
