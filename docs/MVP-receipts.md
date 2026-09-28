# MVP receipts stream: receipt scanning and OCR

Scope: F3 capture, processing and review (entry "Scan atau unggah struk" on `/bills/new`, "Scan struk" / "Scan ulang" in the bill editor), the generic OCR endpoint, the offline capture queue. The binding contract stays `docs/MVP.md`; the reviewed list reaches the bill through the bills stream's `PUT /v1/bills/:id/draft`.

## Flow

1. **Capture** (`/bills/<id>/scan`): camera (`expo-image-picker`, crop on Android/iOS) or gallery; on web a file chooser and drag and drop. Up to 5 photos for a long receipt, top to bottom with a little overlap. Each photo is uploaded at once (`POST /v1/receipts/photos`), stored as a file with purpose `receipt`, and checked: `too_small` (shorter side < 480 px), `blurry` (variance of the Laplacian of the greyscale image at 800 px wide < 100), `too_dark` (mean grey < 60). A failed check asks "Ambil ulang" / "Tetap pakai". A photo whose sha256 was already scanned for another (non-void) bill shows "Struk ini sepertinya sudah pernah discan".
2. **Processing**: `POST /v1/receipts/scans` queues a scan (an `ocr_jobs` row plus a `receipt_extractions` row). The API process runs one scan at a time (in-process queue, started on create and by the `receipts-ocr` job every 5 s, which also re-queues scans a previous process left "processing"). Photos are auto-oriented and scaled to one width (≤ 1400 px) with sharp, OCRed one by one with tesseract.js (progress 10 to 85 %), stitched into one JPEG, and their lines merged without the overlap. The user can cancel (the running page finishes, its result is discarded) or choose "Proses di latar belakang" (an in-app notification `receipt.ready` / `receipt.failed` with `data.route = /receipts/<scanId>`). The app polls `GET /v1/receipts/scans/:id` every second while active and also listens to `invalidate` keys `['receipts', …]`.
3. **Review** (`/receipts/<scanId>`): the stitched image (zoom 1x to 4x, scroll) with a box per parsed item, charge, discount and the printed total, and dashed grey boxes for lines with numbers the parser did not use (tap → "Tambah sebagai item?"). Tapping a row highlights and scrolls to its box; tapping a box selects its row. Items, charges and discounts are edited with the bills stream's sheets (merge/split lines, tax-inclusive per item), plus a "Harga sudah termasuk pajak" toggle, the printed total, and the badge "Cocok dengan total struk" / "Selisih Rp 1.200" (the bill split engine's arithmetic, `receiptDraftTotals`). Fields the parser was unsure about show "Cek lagi". Edits autosave (`PUT /v1/receipts/scans/:id/draft`). **"Pakai untuk tagihan"** writes items, charges, discounts, printed total, receipt image, place and time into the bill draft (`PUT /v1/bills/:id/draft`, participants and payers kept, a single "Saya bayar semua" payer follows the new total, one retry on `version_conflict`; confirms before replacing existing items) and marks the scan applied.
4. **Offline**: when an upload or the scan request fails with a network error, the capture is queued on the device (native: copies in `<documents>/receipt-queue` with a JSON index; web: this tab's memory) and sent when the API answers again (every 20 s, and when Beranda or the scan screen opens), with `notifyWhenDone: true`. The Beranda widget "Struk" shows queued captures, scans being read and scans ready to review.

## Endpoints

| Route | Notes |
|---|---|
| `POST /v1/ocr/text` multipart `image` → `OcrTextResult` | Generic OCR (settlement proof, screenshot capture). jpeg/png/webp, 10 MB. In memory, not stored. Boxes in pixels of the auto-oriented upload. `422 image_unreadable` (for example HEIC), `422 ocr_failed` |
| `POST /v1/receipts/photos` multipart `image` → `201 ReceiptPhoto` | `{ fileId, width, height, url, quality: { ok, issues, sharpness, brightness }, duplicates }` |
| `POST /v1/receipts/scans` `ReceiptScanCreateInput` → `201 ReceiptScan` | `{ billId, fileIds (1-5, top to bottom), notifyWhenDone }`. Only the creator of a draft bill (`404 bill_not_found`, `409 bill_not_draft`); files must be the caller's (`404 file_not_found`) |
| `GET /v1/receipts/scans?billId=` / `?active=true` → `{ items: ReceiptScanSummary[] }` | Active: queued/processing, or done and not applied, for draft bills, last 7 days |
| `GET /v1/receipts/scans/:id` → `ReceiptScan` | Status, progress, error code, stitched image (signed URL, 1 hour), OCR lines with `used`, the review draft (saved edits or the parser's suggestion), `lowConfidenceIds`, `regions` (box per draft id, `subtotal`, `total`), `totals`, `duplicates`, `source` (`rules`/`llm`) |
| `POST /v1/receipts/scans/:id/cancel` · `/retry` · `/notify` | Cancel queued/processing; retry failed/cancelled; notify when done |
| `PUT /v1/receipts/scans/:id/draft` `{ draft: ReceiptDraft, applied }` | Review autosave (stored as `corrections`, kept for accuracy measurement); `applied` sets `appliedAt` |

Every route requires sign-in; scans are visible only to their owner (404 otherwise). Schemas: `packages/validation/src/receipts.ts`. Logs carry ids and error codes only, never OCR text, names or amounts.

## Parser (`services/api/src/modules/receipts/parser.ts`)

Rules for Indonesian receipts, no model. Reads the trailing amounts of each line (`35.000`, `35,000`, `Rp35.000,00`, `35.000,-`, `(5.000)`, OCR slips such as `3S.OOO`, `=225`, `5..000`), then:

- items: `Nasi Goreng 35.000`; name line + `2 x 6.000 12.000` (or `2 @ 6.000`); `2 Kopi Susu 50.000` (qty first); `Rendang 2 28,000 56,000` (columns); `Es Teh x2 12.000`; a lone price under a name; a discount line under an item is that item's line discount ("Paket Promo 25.000" stays an item);
- totals section: subtotal (`Subtotal`, `Sub Total`, or a `Total` followed by a `Grand Total`), charges with their printed rate (`Service`/`SC`, `PB1`/`PBJT`/`Pajak Resto`, `PPN`, generic `Tax`/`Pajak` → PB1, packaging, ongkir, tip), bill discounts, `Pembulatan` (sign from the printed total), total (`Total`, `Grand Total`, `Total Bayar`, `Jumlah`); payment and change lines end it;
- tax-inclusive receipts ("Harga sudah termasuk PPN", or totals that only add up without the tax lines): items are marked tax-inclusive and no tax charge is added;
- merchant (first header line, skipping DEMO banners, addresses, phones), date and time (`12/09/2026 19:30`, `14-09-2026`, `16.09.2026`, `12 Sep 2026`) in the user's timezone;
- per-field confidence from OCR confidence, the pattern, and reconciliation (items vs subtotal, subtotal − discounts + charges vs total). When a charge printed with its rate does not add up but rate × base makes the total match exactly (an OCR slip like `9.915` for `9.975`), the computed amount is used and the charge is flagged "Cek lagi".

The output is validated with `ParsedReceipt` (zod) before use; a failure yields an empty parse. Rates are always read from the receipt, never assumed.

**Optional LLM** (`llm.ts`): off unless `LLM_PROVIDER` (`anthropic` or `openai-compatible`), `LLM_API_KEY` and `LLM_MODEL` are set (`LLM_BASE_URL` required for openai-compatible). Used only when the rules do not reconcile; sends OCR text (never the image); the JSON reply is validated with zod and used only if it reconciles (or the rules found no items). Enabling it sends receipt text to that provider.

## DEMO fixtures

`services/api/src/modules/receipts/fixtures/`: five synthetic receipts (`demo-receipts.ts`, made-up shops, each image labelled `*** DEMO ***` and `STRUK CONTOH - DEMO`) rendered to PNG with sharp (`pnpm --filter @finly/api fixtures:receipts`): `demo-warung` (name + qty lines, service, PB1 on subtotal + service, rounding), `demo-kopi` (qty first, `Rp…,00`, discount, Grand Total), `demo-minang` (comma thousands, columns, `Tax`), `demo-toko` (tax-inclusive, line discount), `demo-bakmi-1/2` (a long receipt in two overlapping photos).

## Tests (critical only)

- `services/api/src/modules/receipts/parser.test.ts`: amount formats, the parser on every DEMO receipt's text (items, charges, discounts, total, tax-inclusive, merchant, date), heuristics, and the reconciliation arithmetic (`receiptDraftTotals`).
- `services/api/src/modules/receipts/receipts.test.ts`: real OCR (sharp + tesseract.js) of every DEMO image including the two-photo receipt; upload → scan job → review draft → `PUT /v1/bills/:id/draft` matching the printed total; duplicates; cancel/retry; owner-only access; quality check; `/v1/ocr/text`. About 55 s (OCR).
- Playwright: `apps/mobile/e2e/receipts.spec.ts` (real-API journey with `demo-warung.png`; mocked-API journey with drag and drop, the blur prompt, progress and the review).

## Dependencies (services/api)

`sharp` 0.35.5 (Apache-2.0; decode, orient, resize, stitch, quality check), `tesseract.js` 7.0.0 (Apache-2.0; OCR in a worker thread), `@tesseract.js-data/ind` and `@tesseract.js-data/eng` 1.0.0 (MIT packaging of the Apache-2.0 tessdata `best_int` models; copied to `<FINLY_DATA_DIR>/tessdata` on first use, so nothing is downloaded at run time). The tesseract worker uses about 150 MB while active and stops after 60 s idle.

## Deferred and limits

- **Document scanner** (edge detection, perspective correction) needs a native module and a dev build: not added. Camera shots can be cropped by the system picker on Android and iOS. Glare is not detected (only blur, size and darkness).
- **Native verification deferred** (no Android SDK/Xcode here): camera permission flow, the `expo-file-system` offline queue (`queueStore.native.ts`). Build with `pnpm --filter mobile exec expo prebuild --clean` then `expo run:android` / `expo run:ios`.
- Pinch-to-zoom is not implemented; the review zooms with buttons (1x to 4x) on every platform.
- HEIC uploads are rejected (`image_unreadable`); the app asks the picker for JPEG.
- Cancel takes effect between photos (tesseract cannot abort a page midway); the discarded work is never stored.
- The web offline queue lives in the tab's memory (lost on reload).
