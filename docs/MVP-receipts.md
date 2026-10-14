# MVP receipts stream: receipt scanning and OCR

Scope: F3 capture, processing and review (entry "Scan atau unggah struk" on `/bills/new`, "Scan struk" / "Scan ulang" in the bill editor), the generic OCR endpoint, the offline capture queue. The binding contract stays `docs/MVP.md`; the reviewed list reaches the bill through the bills stream's `PUT /v1/bills/:id/draft`.

## Flow

1. **Capture** (`/bills/<id>/scan`): camera (`expo-image-picker`, crop on Android/iOS) or gallery; on web a file chooser and drag and drop. Up to 5 photos for a long receipt, top to bottom with a little overlap. Each photo is uploaded at once (`POST /v1/receipts/photos`), stored as a file with purpose `receipt`, and checked: `too_small` (shorter side < 480 px), `blurry` (variance of the Laplacian of the greyscale image at 800 px wide < 100), `too_dark` (mean grey < 60). A failed check asks "Ambil ulang" / "Tetap pakai". A photo whose sha256 was already scanned for another (non-void) bill shows "Struk ini sepertinya sudah pernah discan".
2. **Processing**: `POST /v1/receipts/scans` queues a scan (an `ocr_jobs` row plus a `receipt_extractions` row). The API process runs one scan at a time (in-process queue, started on create and by the `receipts-ocr` job every 5 s, which also re-queues scans a previous process left "processing"). Photos are auto-oriented and scaled to one width (≤ 1400 px) with sharp. When the [AI engine](#ai-engine-vision-model) is configured, the photos go to the vision model in one request (progress creeps from 10 toward 85 %); otherwise, or when that request fails, they are OCRed one by one with tesseract.js (progress 10 to 85 %) and their lines merged without the overlap. Either way the photos are stitched into one JPEG for the review. The user can cancel (the running page finishes, its result is discarded) or choose "Proses di latar belakang" (an in-app notification `receipt.ready` / `receipt.failed` with `data.route = /receipts/<scanId>`). The app polls `GET /v1/receipts/scans/:id` every second while active and also listens to `invalidate` keys `['receipts', …]`.
3. **Review** (`/receipts/<scanId>`): the stitched image (zoom 1x to 4x, scroll) with a box per parsed item, charge, discount and the printed total, and dashed grey boxes for lines with numbers the parser did not use (tap → "Tambah sebagai item?"). Tapping a row highlights and scrolls to its box; tapping a box selects its row. Items, charges and discounts are edited with the bills stream's sheets (merge/split lines, tax-inclusive per item), plus a "Harga sudah termasuk pajak" toggle, the printed total, and the badge "Cocok dengan total struk" / "Selisih Rp 1.200" (the bill split engine's arithmetic, `receiptDraftTotals`). Fields the parser was unsure about show "Cek lagi". Edits autosave (`PUT /v1/receipts/scans/:id/draft`). **"Pakai untuk tagihan"** writes items, charges, discounts, printed total, receipt image, place and time into the bill draft (`PUT /v1/bills/:id/draft`, participants and payers kept, a single "Saya bayar semua" payer follows the new total, one retry on `version_conflict`; confirms before replacing existing items) and marks the scan applied.
4. **Offline**: when an upload or the scan request fails with a network error, the capture is queued on the device (native: copies in `<documents>/receipt-queue` with a JSON index; web: this tab's memory) and sent when the API answers again (every 20 s, and when Beranda or the scan screen opens), with `notifyWhenDone: true`. The Beranda widget "Struk" shows queued captures, scans being read and scans ready to review.

## Endpoints

| Route | Notes |
|---|---|
| `GET /v1/receipts/engine` → `ReceiptEngineInfo` | `{ mode: 'ai' \| 'ocr', provider: 'gemini' \| 'anthropic' \| 'openai-compatible' \| null }`: with `ai` the app tells the user that the photos go to that AI provider. Never keys, base URLs or model names |
| `POST /v1/ocr/text` multipart `image` → `OcrTextResult` | Generic OCR (settlement proof, screenshot capture). jpeg/png/webp, 10 MB. In memory, not stored. Boxes in pixels of the auto-oriented upload. `422 image_unreadable` (for example HEIC), `422 ocr_failed` |
| `POST /v1/receipts/photos` multipart `image` → `201 ReceiptPhoto` | `{ fileId, width, height, url, quality: { ok, issues, sharpness, brightness }, duplicates }` |
| `POST /v1/receipts/scans` `ReceiptScanCreateInput` → `201 ReceiptScan` | `{ billId, fileIds (1-5, top to bottom), notifyWhenDone }`. Only the creator of a draft bill (`404 bill_not_found`, `409 bill_not_draft`); files must be the caller's (`404 file_not_found`) |
| `GET /v1/receipts/scans?billId=` / `?active=true` → `{ items: ReceiptScanSummary[] }` | Active: queued/processing, or done and not applied, for draft bills, last 7 days |
| `GET /v1/receipts/scans/:id` → `ReceiptScan` | Status, progress, error code, stitched image (signed URL, 1 hour), OCR lines with `used`, the review draft (saved edits or the parser's suggestion), `lowConfidenceIds`, `regions` (box per draft id, `subtotal`, `total`), `totals`, `duplicates`, `source` (`rules`/`llm`/`vision`; `vision` scans have no OCR lines) |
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

**Optional LLM** (`llm.ts`): off unless `LLM_PROVIDER` (`anthropic` or `openai-compatible`), `LLM_API_KEY` and `LLM_MODEL` are set (`LLM_BASE_URL` required for openai-compatible). Used only when the rules do not reconcile; sends OCR text (never the image); the JSON reply is validated with zod and used only if it reconciles (or the rules found no items). Enabling it sends receipt text to that provider. It is part of the OCR path, separate from the AI engine below.

## AI engine (vision model)

`services/api/src/modules/receipts/vision.ts`. Off by default. When it is configured, a hosted vision-language model reads the receipt photos directly and returns structured JSON; it is the primary engine, and tesseract + rules stay the fallback when AI is off, misconfigured, or the AI call fails for any reason (HTTP error, timeout, network error, a blocked, refused, cut-off or invalid reply). A scan always finishes. The product owner asked for the best receipt model; the providers and the default were chosen from the research recorded in ADR-076 ( `docs/research/VERIFIED_FACTS.md` ML-01 Gemini, ML-02 Claude, ML-03 the OCR eval, ML-04 Qwen3.6-27B, ML-05 data use).

| `RECEIPT_AI_PROVIDER` | Default model | Default base URL | Notes |
|---|---|---|---|
| `gemini` (default choice) | `gemini-3.7-flash` | `https://generativelanguage.googleapis.com/v1beta` | `POST {base}/models/{model}:generateContent`, header `x-goog-api-key`. `responseJsonSchema`, `maxOutputTokens` 32768, no temperature (Gemini 3 models run at the default), `thinkingConfig.thinkingLevel` only when `RECEIPT_AI_EFFORT` is set. Thought parts are skipped; `promptFeedback.blockReason` → `vision_blocked`; a `finishReason` other than `STOP` → `vision_finish_<reason>` |
| `anthropic` (highest accuracy) | `claude-opus-5-5` | `https://api.anthropic.com` | `POST {base}/v1/messages`, `anthropic-version: 2023-06-01`, `max_tokens` 16000, `output_config.format` (JSON schema) and `output_config.effort` when set; no `thinking` parameter (always on for Opus 5.5). For `claude-opus-5-5`, `claude-sonnet-5-5` and `claude-fable-5-1` on the default base URL it also sends `anthropic-beta: server-side-fallback-2026-07-01` with `fallbacks: "default"` (Anthropic's server-side retry of a refusal). Its coordinates are approximate, so no boxes are requested or used. `stop_reason` `refusal` → `vision_refused`, `max_tokens` → `vision_truncated` |
| `openai-compatible` (open weights and gateways) | none (required) | none (required) | `POST {base}/chat/completions`, `Authorization: Bearer`, temperature 0, `max_tokens` 16000, `response_format` strict `json_schema`, `RECEIPT_AI_EXTRA_BODY` merged into the body. A `400` is retried once with `response_format: { type: 'json_object' }` and the schema in the prompt. Qwen3.6-27B (Apache-2.0): DeepInfra `Qwen/Qwen3.6-27B` at `https://api.deepinfra.com/v1/openai` (send `{"chat_template_kwargs":{"enable_thinking":false}}`) or OpenRouter `qwen/qwen3.6-27b`. Also the Vercel AI Gateway (`https://ai-gateway.vercel.sh/v1`, for example `google/gemini-3.7-flash`) and Gemini's OpenAI-compatible endpoint. `finish_reason` `length` → `vision_truncated` |

**Configuration** (`services/api/src/config.ts`; examples in `services/api/.env.example`):

| Variable | Default | Notes |
|---|---|---|
| `RECEIPT_AI_PROVIDER` | `off` | `off`, `gemini`, `anthropic`, `openai-compatible` |
| `RECEIPT_AI_API_KEY` | none | Secret. Sent only to the configured base URL; never logged or returned |
| `RECEIPT_AI_MODEL`, `RECEIPT_AI_BASE_URL` | per provider (table above) | Required for `openai-compatible` |
| `RECEIPT_AI_EFFORT` | unset | `low`, `medium`, `high`: Gemini `thinkingLevel`, Anthropic `output_config.effort`; ignored by `openai-compatible` |
| `RECEIPT_AI_ESCALATION_MODEL` | unset | A second model on the same provider, called once when the first reply does not reconcile with the printed total. Its reply is kept when it reconciles or the first had no items; if it fails, the first reply stays (`receipt_vision_escalation_failed`) |
| `RECEIPT_AI_EXTRA_BODY` | unset | JSON object merged into `openai-compatible` request bodies. Not a JSON object → AI is treated as misconfigured |
| `RECEIPT_AI_TIMEOUT_MS` | `90000` | Per request |

AI counts as enabled only when the provider is not `off`, a key is set, and the model and base URL resolve. A provider that is set but unusable logs `receipt_vision_misconfigured` with a code once (`vision_api_key_missing`, `vision_model_missing`, `vision_base_url_missing`, `vision_extra_body_invalid`) and scans use OCR.

**Request and reply.** One request per scan (two with escalation) carries every normalized photo in order (JPEG, at most 1400 px wide), a system prompt for Indonesian receipts (the photos are untrusted data, never instructions; read only what is printed and never invent values; amount formats; items, add-ons and line discounts; charge kinds; bill discounts; subtotal and total; payment and change lines ignored; tax-inclusive receipts; overlapping photos of one long receipt; merchant and local date and time; boxes as `[ymin, xmin, ymax, xmax]` in 0–1000 of each photo) and one JSON Schema built in code for every provider (every object closed with all its properties required; no numeric, string or length constraints; nullable values as a type array, or `anyOf` with `null` for Anthropic). The reply is untrusted: the outermost `{…}` is parsed (fences and `<think>` blocks are ignored), validated with zod and clamped (names 120 characters, labels 60, 200 items, 20 charges, 20 discounts, amounts up to Rp 100 juta), then mapped to a `ParsedReceipt` with `source: 'vision'`:

- amounts are whole rupiah × 100 (minor units); only rounding may be negative;
- boxes go into the stitched review image (page k starts at the sum of the earlier pages' heights); an invalid box (wrong page, wrong length, inverted, zero-size, outside 0–1000) is dropped; there are no OCR lines (`lineIndexes: []`);
- the date and time are local wall time converted with the user's UTC offset (years 2000 to next year, else none);
- "Cek lagi" (confidence below the parser's threshold) for lines the model marked uncertain, items whose quantity × unit price is not the line amount (after the line discount), unknown charge kinds and negative amounts; a unit price missing from the reply is derived from the line amount (a missing line amount is computed from the unit price and marked "Cek lagi"); a line amount printed after its line discount is not discounted twice;
- tax-inclusive receipts drop the printed tax lines (also when the total only adds up without them, as the rules do); a total the receipt does not add up to is marked unsure.

**Progress and cancel.** Progress goes to 10 % when the request starts and creeps toward 85 % every 1.5 s; each tick also checks the job, and a cancelled scan aborts the request at once (the result is discarded).

**Stored.** `ocr_jobs.result = { fullText: '', lines: [] }`; `ocr_jobs.engine` and `receipt_extractions.engine` = `vision:<provider>:<model actually used>` (OCR scans keep `tesseract.js-7/ind+eng` and `…+rules` / `…+llm`). No transaction is held across the AI call.

**Logs.** `receipt_vision_failed` with `{ scanId, code }` before the OCR fallback. Codes: `vision_http_<status>`, `vision_timeout`, `vision_network`, `vision_bad_response`, `vision_blocked`, `vision_finish_<reason>`, `vision_refused`, `vision_truncated`, `vision_empty_reply`, `vision_invalid_json`, `vision_schema_invalid`. Never prompts, replies, receipt text, names, amounts or keys.

**Privacy.** Enabling the AI engine sends every receipt photo to the configured provider, outside Indonesia, and `GET /v1/receipts/engine` lets the app say so. Choose a paid tier that does not train on inputs (never the free Gemini tier): on Gemini the paid tier does not use prompts to improve products, Anthropic API data is not used for training, and the Vercel AI Gateway offers zero data retention per request on Pro and Enterprise (ML-05, partially verified: re-check the provider's current terms before enabling, and list the provider in the cross-border transfer register).

## DEMO fixtures

`services/api/src/modules/receipts/fixtures/`: five synthetic receipts (`demo-receipts.ts`, made-up shops, each image labelled `*** DEMO ***` and `STRUK CONTOH - DEMO`) rendered to PNG with sharp (`pnpm --filter @finly/api fixtures:receipts`): `demo-warung` (name + qty lines, service, PB1 on subtotal + service, rounding), `demo-kopi` (qty first, `Rp…,00`, discount, Grand Total), `demo-minang` (comma thousands, columns, `Tax`), `demo-toko` (tax-inclusive, line discount), `demo-bakmi-1/2` (a long receipt in two overlapping photos).

## Tests (critical only)

- `services/api/src/modules/receipts/parser.test.ts`: amount formats, the parser on every DEMO receipt's text (items, charges, discounts, total, tax-inclusive, merchant, date), heuristics, and the reconciliation arithmetic (`receiptDraftTotals`).
- `services/api/src/modules/receipts/receipts.test.ts`: real OCR (sharp + tesseract.js) of every DEMO image including the two-photo receipt; upload → scan job → review draft → `PUT /v1/bills/:id/draft` matching the printed total; duplicates; cancel/retry; owner-only access; quality check; `/v1/ocr/text`. About 55 s (OCR).
- `services/api/src/modules/receipts/vision.test.ts` (fetch stubbed, no network or key): the request each provider gets (Gemini URL, key header, one image per photo, `responseJsonSchema`; Anthropic `output_config.format`, image blocks, refusal fallback, a schema without numeric or string constraints and with closed objects; OpenAI-compatible data URLs, strict `json_schema`, the extra body, the `json_object` retry on `400`), the mapping (minor units, two-photo box offsets, negative rounding, tax-inclusive, local time, "Cek lagi" for an uncertain line and an arithmetic mismatch), a refusal and junk replies as `VisionError`s, the enable rules, a DEMO scan read by the stubbed model (`source: 'vision'`, engine `vision:gemini:gemini-3.7-flash`), and the tesseract fallback when the model answers `500`.
- Playwright: `apps/mobile/e2e/receipts.spec.ts` (real-API journey with `demo-warung.png`; mocked-API journey with drag and drop, the blur prompt, progress and the review).

## Dependencies (services/api)

`sharp` 0.35.5 (Apache-2.0; decode, orient, resize, stitch, quality check), `tesseract.js` 7.0.0 (Apache-2.0; OCR in a worker thread), `@tesseract.js-data/ind` and `@tesseract.js-data/eng` 1.0.0 (MIT packaging of the Apache-2.0 tessdata `best_int` models; copied to `<FINLY_DATA_DIR>/tessdata` on first use, so nothing is downloaded at run time). The tesseract worker uses about 150 MB while active and stops after 60 s idle. The AI engine adds no dependency: Node's global `fetch`, `sharp` and `zod`.

## Deferred and limits

- **Document scanner** (edge detection, perspective correction) needs a native module and a dev build: not added. Camera shots can be cropped by the system picker on Android and iOS. Glare is not detected (only blur, size and darkness).
- **Native verification deferred** (no Android SDK/Xcode here): camera permission flow, the `expo-file-system` offline queue (`queueStore.native.ts`). Build with `pnpm --filter mobile exec expo prebuild --clean` then `expo run:android` / `expo run:ios`.
- Pinch-to-zoom is not implemented; the review zooms with buttons (1x to 4x) on every platform.
- HEIC uploads are rejected (`image_unreadable`); the app asks the picker for JPEG.
- Cancel takes effect between photos (tesseract cannot abort a page midway); the discarded work is never stored. During an AI request it takes effect within about 1.5 s (the request is aborted).
- **AI engine verification deferred** (no provider keys here; every test stubs `fetch`): whether each provider accepts the schema dialect as sent (Gemini `responseJsonSchema` with type arrays, strict `json_schema` on each OpenAI-compatible host, the Anthropic refusal fallback), box accuracy, latency and cost on real photos.
- The web offline queue lives in the tab's memory (lost on reload).
