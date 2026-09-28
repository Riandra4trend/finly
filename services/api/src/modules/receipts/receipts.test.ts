// Critical (F3): the whole scan pipeline on the DEMO receipt images (sharp +
// tesseract.js + the rule parser) reads items, charges and totals; a scan runs
// as a job with cancel; the reviewed draft becomes the bill draft through
// PUT /v1/bills/:id/draft and reconciles; duplicate photos are flagged; scans
// and files are private to their owner; the quality check flags blur.
import { readFileSync } from 'node:fs';
import type { BillDetail, BillDraftInputRaw, OcrTextResult, ReceiptPhoto, ReceiptScan } from '@finly/validation';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp, type TestUser } from '../../test/helpers.ts';
import { DEMO_RECEIPTS, demoReceiptFiles } from './fixtures/demo-receipts.ts';
import { drainReceiptQueue, extract, ocrPages } from './processor.ts';

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url));

let t: TestApp;
let andi: TestUser;
let budi: TestUser;

beforeAll(async () => {
  t = await createTestApp();
  andi = await t.createUser({ displayName: 'Andi' });
  budi = await t.createUser({ displayName: 'Budi' });
});
afterAll(async () => {
  await t.close();
});

async function call<T>(user: TestUser, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown): Promise<{ status: number; body: T }> {
  const res = await t.app.inject({ method, url, headers: user.headers, ...(payload !== undefined ? { payload: payload as object } : {}) });
  return { status: res.statusCode, body: res.json() as T };
}

/** multipart/form-data with one image part. */
function multipart(field: string, data: Buffer, mime = 'image/png'): { payload: Buffer; headers: Record<string, string> } {
  const boundary = `----finly${Date.now()}`;
  const head = Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${field}"; filename="struk.png"\r\nContent-Type: ${mime}\r\n\r\n`);
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`);
  return { payload: Buffer.concat([head, data, tail]), headers: { 'content-type': `multipart/form-data; boundary=${boundary}` } };
}

async function upload<T>(user: TestUser, url: string, field: string, data: Buffer): Promise<{ status: number; body: T }> {
  const { payload, headers } = multipart(field, data);
  const res = await t.app.inject({ method: 'POST', url, headers: { ...user.headers, ...headers }, payload });
  return { status: res.statusCode, body: res.json() as T };
}

async function newBill(user: TestUser): Promise<string> {
  const res = await call<{ id: string }>(user, 'POST', '/v1/bills', { title: 'Scan DEMO' });
  expect(res.status).toBe(201);
  return res.body.id;
}

describe('OCR pipeline on the DEMO receipts', () => {
  for (const receipt of DEMO_RECEIPTS) {
    it(`${receipt.id}: items, charges and total`, async () => {
      const photos = demoReceiptFiles(receipt).map(fixture);
      const ocr = await ocrPages(photos, () => undefined, async () => undefined);
      const parsed = await extract(ocr.lines, 420);
      const e = receipt.expected;
      expect(parsed.items.map((i) => [i.qty, i.lineTotalMinor, i.discountMinor ?? 0])).toEqual(e.items.map((i) => [i.qty, i.lineTotalMinor, i.discountMinor ?? 0]));
      expect(parsed.items.map((i) => i.name.toLowerCase())).toEqual(e.items.map((i) => i.name.toLowerCase()));
      expect(parsed.charges.map((c) => [c.kind, c.amountMinor])).toEqual(e.charges.map((c) => [c.kind, c.amountMinor]));
      expect(parsed.discounts.map((d) => d.amountMinor)).toEqual(e.discountsMinor);
      expect(parsed.total?.amountMinor).toBe(e.totalMinor);
      expect(parsed.taxInclusive).toBe(e.taxInclusive);
      // Boxes are inside the (stitched) image.
      for (const line of ocr.lines) expect(line.bbox.y + line.bbox.h).toBeLessThanOrEqual(ocr.height + 2);
    }, 60_000);
  }
});

describe('receipt scans', () => {
  it('upload → scan job → review draft → bill draft that matches the printed total', async () => {
    const billId = await newBill(andi);
    const photo = await upload<ReceiptPhoto>(andi, '/v1/receipts/photos', 'image', fixture('demo-warung.png'));
    expect(photo.status).toBe(201);
    expect(photo.body.quality.ok).toBe(true);
    expect(photo.body.duplicates).toEqual([]);

    const created = await call<ReceiptScan>(andi, 'POST', '/v1/receipts/scans', { billId, fileIds: [photo.body.fileId] });
    expect(created.status).toBe(201);
    expect(created.body.status).toBe('queued');
    await drainReceiptQueue();

    const scan = await call<ReceiptScan>(andi, 'GET', `/v1/receipts/scans/${created.body.id}`);
    expect(scan.status).toBe(200);
    expect(scan.body).toMatchObject({ status: 'done', progress: 100, pageCount: 1, billId });
    expect(scan.body.image?.width).toBeGreaterThan(0);
    expect(scan.body.lines.some((l) => l.used)).toBe(true);
    expect(scan.body.draft?.items).toHaveLength(4);
    expect(scan.body.draft?.merchant).toBe('Warung Nusantara Demo');
    expect(scan.body.totals).toMatchObject({ printedTotalMinor: 10_950_000, computedTotalMinor: 10_950_000, matches: true });

    // The review edits autosave; the app then writes the draft to the bill (PUT /v1/bills/:id/draft).
    const draft = scan.body.draft!;
    const edited = { ...draft, items: draft.items.map((i, n) => (n === 0 ? { ...i, name: 'Nasi Goreng Spesial Pedas' } : i)) };
    const saved = await call<ReceiptScan>(andi, 'PUT', `/v1/receipts/scans/${created.body.id}/draft`, { draft: edited });
    expect(saved.status).toBe(200);
    expect(saved.body.draft?.items[0]?.name).toBe('Nasi Goreng Spesial Pedas');

    const bill = (await call<BillDetail>(andi, 'GET', `/v1/bills/${billId}`)).body;
    const body: BillDraftInputRaw = {
      expectedVersion: bill.version,
      title: edited.merchant ?? bill.title,
      merchant: edited.merchant,
      occurredAt: edited.occurredAt ?? bill.occurredAt,
      printedTotalMinor: edited.printedTotalMinor,
      receiptFileId: scan.body.image?.fileId,
      splitMode: 'equal',
      items: edited.items,
      charges: edited.charges,
      discounts: edited.discounts,
    };
    const put = await call<BillDetail>(andi, 'PUT', `/v1/bills/${billId}/draft`, body);
    expect(put.status).toBe(200);
    expect(put.body.totalMinor).toBe(10_950_000);
    expect(put.body.printedTotalMinor).toBe(10_950_000);
    expect(put.body.receiptFileId).toBe(scan.body.image?.fileId);

    const applied = await call<ReceiptScan>(andi, 'PUT', `/v1/receipts/scans/${created.body.id}/draft`, { draft: edited, applied: true });
    expect(applied.body.appliedAt).not.toBeNull();

    // The same photo for another bill: a duplicate warning pointing at the first bill.
    const again = await upload<ReceiptPhoto>(andi, '/v1/receipts/photos', 'image', fixture('demo-warung.png'));
    expect(again.body.duplicates.map((d) => d.billId)).toEqual([billId]);
    const otherBill = await newBill(andi);
    const second = await call<ReceiptScan>(andi, 'POST', '/v1/receipts/scans', { billId: otherBill, fileIds: [again.body.fileId] });
    expect(second.body.duplicates.map((d) => d.billId)).toEqual([billId]);

    // Cancel before it runs: the queue skips it.
    const cancelled = await call<ReceiptScan>(andi, 'POST', `/v1/receipts/scans/${second.body.id}/cancel`);
    expect(cancelled.body.status).toBe('cancelled');
    await drainReceiptQueue();
    expect((await call<ReceiptScan>(andi, 'GET', `/v1/receipts/scans/${second.body.id}`)).body.status).toBe('cancelled');
    const retried = await call<ReceiptScan>(andi, 'POST', `/v1/receipts/scans/${second.body.id}/retry`);
    expect(retried.body.status).toBe('queued');

    // Private to the owner.
    expect((await call(budi, 'GET', `/v1/receipts/scans/${created.body.id}`)).status).toBe(404);
    expect((await call(budi, 'POST', '/v1/receipts/scans', { billId, fileIds: [photo.body.fileId] })).status).toBe(404);
    const budiBill = await newBill(budi);
    expect((await call(budi, 'POST', '/v1/receipts/scans', { billId: budiBill, fileIds: [photo.body.fileId] })).status).toBe(404);
    const list = await call<{ items: { id: string }[] }>(budi, 'GET', '/v1/receipts/scans?active=true');
    expect(list.body.items).toEqual([]);
  }, 90_000);

  it('a long receipt in two photos is stitched and read once', async () => {
    const billId = await newBill(andi);
    const ids: string[] = [];
    for (const name of ['demo-bakmi-1.png', 'demo-bakmi-2.png']) {
      ids.push((await upload<ReceiptPhoto>(andi, '/v1/receipts/photos', 'image', fixture(name))).body.fileId);
    }
    const created = await call<ReceiptScan>(andi, 'POST', '/v1/receipts/scans', { billId, fileIds: ids, notifyWhenDone: true });
    await drainReceiptQueue();
    const scan = (await call<ReceiptScan>(andi, 'GET', `/v1/receipts/scans/${created.body.id}`)).body;
    expect(scan.pageCount).toBe(2);
    expect(scan.draft?.items).toHaveLength(10);
    expect(scan.totals?.matches).toBe(true);
    const notes = await call<{ items: { type: string; data: { route?: string } }[] }>(andi, 'GET', '/v1/notifications');
    expect(notes.body.items.find((n) => n.type === 'receipt.ready')?.data.route).toBe(`/receipts/${created.body.id}`);
  }, 90_000);

  it('the quality check flags blurry and small photos', async () => {
    const blurry = await sharp(fixture('demo-kopi.png')).blur(2).png().toBuffer();
    const res = await upload<ReceiptPhoto>(andi, '/v1/receipts/photos', 'image', blurry);
    expect(res.status).toBe(201);
    expect(res.body.quality.issues).toContain('blurry');
    const small = await sharp(fixture('demo-kopi.png')).resize({ width: 300 }).png().toBuffer();
    expect((await upload<ReceiptPhoto>(andi, '/v1/receipts/photos', 'image', small)).body.quality.issues).toContain('too_small');
    expect((await upload(andi, '/v1/receipts/photos', 'image', Buffer.from('not an image'))).status).toBe(422);
  });
});

describe('POST /v1/ocr/text', () => {
  it('returns lines with boxes in the uploaded image pixels', async () => {
    const res = await upload<OcrTextResult>(andi, '/v1/ocr/text', 'image', fixture('demo-toko.png'));
    expect(res.status).toBe(200);
    expect(res.body.fullText).toMatch(/TOTAL\s+68\.500/);
    const meta = await sharp(fixture('demo-toko.png')).metadata();
    for (const line of res.body.lines) {
      expect(line.bbox.x + line.bbox.w).toBeLessThanOrEqual((meta.width ?? 0) + 2);
      expect(line.confidence).toBeGreaterThan(0);
    }
    const anonymous = await t.app.inject({ method: 'POST', url: '/v1/ocr/text', ...multipart('image', fixture('demo-toko.png')) });
    expect(anonymous.statusCode).toBe(401);
  }, 60_000);
});
