# MVP capture-core stream: pipeline, dedupe, enrichment, Review Inbox (F1)

Status: implemented on `mvp/capture-core` for the MVP build profile (`docs/MVP.md`). Scope: SPEC F1 steps 1-2 and 5-10 and the F11 prediction order. The channels themselves (Android listener, share, email forwarding, statement import) belong to the capture-channels stream, which calls the contracts below.

## Packages and code

| Where | What |
|---|---|
| `packages/parsers` (`@finly/parsers`) | Pure TypeScript for the phone and the server: normalizers (`normalizeAmount` "Rp1.250.000,00", "IDR 1,250,000.00", "Rp 50rb"; `normalizeDateTime` with Indonesian months Mei, Agu/Agt, Okt, Des and WIB/WITA/WIT; `detectDirection` Debit/Kredit, Transfer ke/dari, Dana masuk, Pembayaran, Top Up, QRIS; `normalizeAccountHint`), the zod `ParserTemplate` schema (match conditions, regexes with named groups `amount direction date time account counterparty merchant reference balance fee`) and its interpreter, `extractHeuristic` (low confidence for unknown formats), `parseCapture` (allowlist check + templates + heuristic), `toCandidateInput`, `captureFingerprint` and `isSameTransaction`, the `RegistryRelease` schema, and DEMO sources, templates and fixtures |
| `services/api/src/modules/captures` | Intake (`ingest.ts`), enrichment (`enrich.ts`), shared helpers (`lib.ts`), routes |
| `services/api/src/modules/review-inbox` | Views, confirm/link/ignore/merge/undo, auto-confirm, learning (`service.ts`), routes |
| `services/api/src/modules/capture-rules` | Auto-confirm rules and account mappings |
| `services/api/src/modules/sources` | Registry release, transparency, pause/resume, listener health, raw purge |
| `services/api/src/jobs/capture-retention.ts` | Hourly: deletes raw text past `CAPTURE_RAW_RETENTION_DAYS` (default 7) |
| `services/api/src/seed/capture.ts` | DEMO sources and two pending DEMO captures for Andi |
| `apps/mobile/src/features/capture` | API hooks, the on-device pipeline (`pipeline.ts`), registry cache, Review card, actions, Beranda widgets, Akun section |
| `apps/mobile/src/app/review`, `apps/mobile/src/app/capture/{transparency,simulate}` | Screens |

**DEMO only.** No real bank or e-wallet notification format and no email sender domain is verified (GAP-045), so the only templates are DEMO templates for the DEMO sources `demo_bank` ("Bank DEMO") and `demo_ewallet` ("Dompet DEMO"). They exist only outside production. Real sources keep their verified Android packages (VERIFIED_FACTS) and are read by the heuristic extractor (low confidence) until real samples allow templates.

## Endpoints

| Route | Body / result |
|---|---|
| `POST /v1/captures:batch` | `CaptureBatchInput` → `CaptureBatchResult` (`created`, `merged` = same transaction from another channel, `duplicate` = replay or repost on the same channel, `rejected` with `reason` `package_not_allowed`, `source_disabled`, `channel_paused`). Rejected items are never stored |
| `GET /v1/captures?channel&cursor&limit` | Capture events (provenance), never raw text |
| `GET /v1/captures/:id/raw` | Decrypted raw text of an event within retention (owner only; `410 raw_expired`) |
| `GET /v1/capture-candidates?status=pending\|reviewed\|all` | `CandidatePage` (`items`, `nextCursor`, `pendingCount`); items carry `localDay` for day groups, `confidenceLevel` (`high`, `medium`, `low`), `suggestion`, `provenance[]`, `canUndo` |
| `GET /v1/capture-candidates/summary` | `ReviewSummary` for Beranda |
| `GET /v1/capture-candidates/:id` | `CandidateView` |
| `POST /v1/capture-candidates/:id/confirm` | `CandidateConfirmInput` (optional edits: `txType`, `direction`, `amountMinor`, `accountId`, `transferAccountId`, `categoryId`, `merchant`, `occurredAt`, `feeMinor`, `note`, `rememberAccount`; or `linkBillId` / `linkEntryId` to link instead of posting) → `CandidateConfirmResult` (`entryId`, `ruleOffer`, `categoryRuleCreated`, `balanceCheck`). Codes: `422 account_required`, `transfer_account_required`, `category_kind_mismatch`, `409 candidate_not_pending` |
| `POST /v1/capture-candidates/bulk-confirm` | `{ ids }` → per-item `{ id, ok, code, entryId }` |
| `POST /v1/capture-candidates/:id/ignore` \| `/merge { intoCandidateId }` \| `/undo` | Undo reverses a posting (through the money stream's `deleteTransaction`), removes a link, un-ignores, or splits a merged record back into its own pending candidate. `409 undo_not_possible` after the entry was edited elsewhere or for settlement links |
| `GET/POST /v1/auto-confirm-rules`, `PATCH/DELETE /v1/auto-confirm-rules/:id` | One rule per source: `{ sourceCode, direction: 'out'\|'in'\|null, maxAmountMinor \| null, enabled }` |
| `GET/PUT /v1/account-mappings`, `DELETE /v1/account-mappings/:id` | `{ sourceCode, accountHint ('' = every hint), ledgerAccountId }`; a PUT also maps the pending captures of that source |
| `GET /v1/registry/current` | `RegistryRelease { version (content hash), sources[], templates[] }`: verified packages only, DEMO templates outside production |
| `GET /v1/capture-channels` | `CaptureTransparency`: every channel with `paused`, `lastEventAt`, `events30d`, listener `health`; sources with usage; raw retention |
| `PATCH /v1/capture-channels/:channel` | `{ paused }` |
| `PUT /v1/capture-channels/:channel/health` | `ChannelHealthInput { permissionGranted, listenerConnected, lowRamDevice?, manufacturer? }` (the Android listener reports it; Beranda warns when access is off or the listener is disconnected) |
| `POST /v1/me/raw-data/purge` | "Hapus data mentah" → `{ purged }`; the app also clears its upload queue |

Every change sends `invalidate` with `['review']`, `['captures']` (plus `['transactions']`, `['accounts']`, `['money']` after postings) and `capture:created { candidateId }` for new captures.

## Pipeline rules

- **Allowlist.** An `android_notification` needs a `sourcePackage` on a verified source's `androidPackages` (or, outside production, a DEMO source). Anything else is rejected before storage. The phone drops it earlier in `parseCapture`.
- **Verified.** Android notifications from verified packages and DEMO sources (development) are verified; captures the user starts (paste, share, upload, shortcut, import) too; client-sent email is never verified. Server-side channels pass `{ verified }` after their own checks (DKIM). Auto-confirm needs a verified `android_notification` or `email` capture with a remembered account mapping, amount and direction confidence of at least 0.9, a category prediction of at least 0.5 (F11: low-confidence predictions stay in the inbox), no suggestion and no transfer.
- **Raw text** is stored only when sent (the phone sends it only for low-confidence results), AES-GCM encrypted per event, deleted after the retention days or by the purge. Never logged.
- **Dedupe.** `captureFingerprint` (user, direction, amount, currency, account hint, reference, 10-minute bucket) is stored; matching uses `isSameTransaction`: across channels within 15 minutes with compatible hints and references; on one channel only with equal references or, without references, the same source within 2 minutes (a repost), so two real equal payments minutes apart stay apart. A match becomes a `merged` candidate row in the primary's dedupe group (provenance) and fills fields the primary lacks (reference, balance, hint, verified). Confirmed primaries stay confirmed: a late copy never posts again.
- **Enrichment order** (`enrich.ts`): account mapping (remembered mapping, else a guess by last digits, provider or name, marked `guess`); own-account transfers (an opposite pending capture within 30 minutes whose amounts differ by at most Rp 10.000 = the fee; a bank top-up naming one of the user's e-wallets; a debit naming a credit card or paylater account; a counterparty equal to the user's own holder name; the user's transfer rules); fees (`feeMinor` becomes a Biaya bank & admin line; `channelType: 'fee'` is categorized there); split-bill link (a debit within 48 hours and 1% of a published bill the user paid); settlement match (`suggestSettlementMatch`, computed before the intake transaction); an existing manual entry with the same amount on the same account within 36 hours; merchant normalization (merchant directory, else tidy case) and `predictCategory` (people are never categorized by the global directory).

## Confirm and learning

- Postings use the domain builders (`expenseEntry`, `incomeEntry`, `transferEntry`) with `source` = the channel (`paste` → `manual`), key `capture.confirmed:<candidate>:<attempt>:<user>`, the display category annotation (`transfer_antar_akun` for transfers) and a `capture_links` row (`created`), so Transaksi shows "Dari notifikasi Bank DEMO". A paired transfer confirms both captures with one entry (`matched` link for the partner): amount = what arrived, fee = what left minus what arrived.
- Links never post: `linkBillId` attaches to the payer's `split_bill` publish entry; `linkEntryId` to an existing posted entry; the settlement stream's `POST /v1/obligations/:id/confirm { captureCandidateId }` links a credit to a settlement.
- Learning happens in the confirm transaction: the account mapping (source + hint) is remembered and applied to other pending captures of that source; a category the user changed becomes a `category_rules` merchant rule; a capture turned into a transfer creates a counterparty transfer rule. After 3 confirms from one verified source the result offers an auto-confirm rule (Rp 50.000 steps above the largest amount). A captured balance that differs from the books returns `balanceCheck` (the app offers "Sesuaikan" through `POST /v1/accounts/:id/balance-adjustments`).

## Contracts for other streams

- **capture-channels, server side** (email, imports, OCR of shared screenshots): parse with `parseCapture(text, await registryForParsing())` (`@finly/parsers` and `services/api/src/modules/captures/lib.ts`), then `ingestCandidates(userId, candidates, { verified })` from `services/api/src/modules/captures/ingest.ts`. Pass `verified: true` only after DKIM/ARC passes.
- **capture-channels, on the phone** (listener events, share, paste): `captureText({ text, title, channel, packageName, sourceCode })` from `apps/mobile/src/features/capture/pipeline.ts` (registry fetch and cache, allowlist, parse, upload with an offline queue). Lower level: `getCaptureRegistry()`, `prepareCapture()`, `submitCandidates()`, `quickFillCandidate()` for the quick-fill form of unknown formats, `clearCaptureQueue()`. Listener health: `PUT /v1/capture-channels/android_notification/health`. Paused channels: read `GET /v1/capture-channels` and drop in memory.
- **settlement**: candidates of incoming credits carry `suggestion { type: 'settlement_match', obligationId, debtorUserId, confidence }` (unchanged contract).
- **bills**: a captured debit near a published bill the user paid suggests `bill_payment`; confirming with `linkBillId` links it to the payer's publish entry.

## Tests and verification

- `pnpm --filter @finly/parsers test`: normalizers, DEMO templates on DEMO fixtures, heuristic incl. fee-only notifications, allowlist, dedupe (62).
- `pnpm --filter @finly/api exec vitest run --maxWorkers=2 src/modules/captures/capture.test.ts`: notification + email = one entry; auto-confirm + later email = one entry; unverified email never auto-confirmed; a top-up pair and a lone top-up are transfers, never spending; replay, allowlist, paused channel, authorization; confirm, learn, undo, re-confirm; a top-up pair without mappings; balanced entries (11).
- Playwright (real API): `E2E_REAL_API=1 EXPO_PUBLIC_API_URL=http://localhost:4000 pnpm --filter @finly/mobile e2e capture-core`.
- Manual: the dev screen "Simulasikan notifikasi" (`/capture/simulate`, Akun → Pencatatan otomatis) runs any text through the phone pipeline; DEMO samples fill Bank DEMO and Dompet DEMO texts with the current time.

## Deferred

- Signed registry releases, staged rollout and per-template flags (the release is versioned by content hash; `enabled` is the kill switch), capture credentials (`aud=finly-capture`), batch rate limits.
- Template sample donation from opted-in users and the opt-in AI fallback (`LLM_PROVIDER`, GAP-006): not built.
- Per-OEM troubleshooting guides (capture-channels) and native verification of the registry file cache (`registryCache.native.ts`; needs an Android or iOS build).
