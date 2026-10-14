# MVP capture-channels stream: Android listener, email forwarding, screenshots, statement import, balance check

Status: implemented on `mvp/capture-channels` for the MVP build profile (`docs/MVP.md`). Scope: SPEC F1 channels (Android notification listener, email forwarding, share/upload of screenshots or text, e-statement import), §3.1 to §3.4, F9 step 6 and the F10 balance check. The pipeline behind the channels (intake, dedupe, enrichment, Review Inbox, registry release, transparency) is capture-core's (`docs/MVP-capture.md`); this branch merged `mvp/capture-core` and calls its contracts.

**DEMO only.** No bank email sender domain and no bank notification or statement format is verified (GAP-045). Outside production the DEMO bank (`demo_bank`) accepts mail from the reserved domain `demo-bank.example` and the DEMO e-wallet (`demo_ewallet`) from `demo-ewallet.example` (RFC 2606), and the DEMO templates read the DEMO formats, including QRIS receipts and transfer proofs by email (`packages/parsers/src/demo-payments.ts`). Real sources accept no email until their sender domains are verified and added to `emailSenderDomains` in `CAPTURE_SOURCE_SEED` with the fact id in `verifiedBy`; the API refreshes those identifiers from `CAPTURE_SOURCE_SEED` at every start, production included, so a newly verified domain applies after the next deploy or restart. How to get there from a real, redacted sample: `docs/capture-templates.md`.

## API (`services/api/src/modules/{inbound-email,imports,balance-check,capture-setup}`)

| Route | Auth | Body / result |
|---|---|---|
| `GET /v1/capture/email?limit` | auth | `EmailForwardingView`: the user's address (created on first call), allowed senders, recent mail (verified badge, status, raw still stored), retention days, flags |
| `POST /v1/capture/email/rotate` | auth | Revokes the address and issues a new one (the old one drops mail at once) |
| `GET /v1/capture/email/confirmation` | auth | `ForwardingConfirmation` (code, link only on an allowlisted host, 24 h) · `403 feature_disabled` with the flag off · `404 confirmation_not_found` |
| `POST /v1/capture/email/dev-inbound` | auth, not in production | JSON `{ raw }` or multipart `file` (.eml): delivered to the caller's own address through the same pipeline → `InboundEmailOutcome` |
| `POST /v1/capture/email/purge-raw` | auth | "Hapus data mentah" for forwarded mail → `{ purged }` |
| `POST /webhooks/inbound-email` | shared secret (`X-Finly-Inbound-Secret` or `?token=`) | Raw MIME as `message/rfc822`, `application/octet-stream` or `text/plain`; optional `X-Envelope-To` (comma list), `X-Remote-Ip`, `X-Helo`, `X-Mail-From` → `202 InboundEmailOutcome` |
| `POST /webhooks/inbound-email/ses?token=` | shared secret in the query (SNS cannot add headers) | SNS envelope of an SES receipt rule with the SNS action (`content`, `BASE64` or UTF-8, `receipt.recipients`) → `202`. Subscription confirmations are acknowledged, not confirmed (an operator confirms by hand); SNS signatures are not verified in the MVP |
| `GET /v1/capture/consents` | auth | Active capture consents (`notification_capture`) |
| `POST /v1/capture/consents` | auth | `{ purpose, version }` → the consent (idempotent for the same version) |
| `DELETE /v1/capture/consents/:purpose` | auth | Withdraws it |
| `GET /v1/imports` | auth | Recent imports with counts |
| `POST /v1/imports` | auth | `{ fileId (POST /v1/files purpose "import"), ledgerAccountId, sourceCode?, presetId?, password? }` → `201 ImportView`. CSV: a guessed mapping (`needsMapping: true`) unless a preset of that bank applies. PDF: rows at once; `422 pdf_password_required` / `pdf_password_invalid` / `pdf_unreadable` / `import_no_rows_found` |
| `GET /v1/imports/:id` | owner | `ImportView`: rows reconciled on read (`new`, `existing`, `pending_capture`, `invalid`), counts, closing balance |
| `PUT /v1/imports/:id/mapping` | owner | `{ delimiter?, mapping, savePresetAs? }` (CSV) |
| `POST /v1/imports/:id/commit` | owner | `{ excludeRows }` → creates the `new` rows (idempotent per job and row) |
| `POST /v1/imports/:id/cancel` | owner | |
| `GET /v1/import-presets`, `DELETE /v1/import-presets/:id` | owner | Saved CSV mappings per bank |
| `GET /v1/balance-checks` | auth | Per account, the latest captured balance-after that disagrees with the books |
| `POST /v1/balance-checks/:kind/:id/adjust` | owner | `kind` = `candidate` or `import`: posts "Penyesuaian saldo" for the difference at that moment (idempotent) |
| `POST /v1/balance-checks/:kind/:id/dismiss` | owner | Hides it without changing the books |

Listener health goes to capture-core's `PUT /v1/capture-channels/android_notification/health`.

### Email pipeline (`inbound-email/pipeline.ts`)

1. Size (1 MB) and MIME parse (mailparser).
2. Recipient: envelope recipients, then `Delivered-To`, `X-Original-To`, `X-Forwarded-To`, `Envelope-To`, `To`, `Cc`; must be an active `<16 base32>@INBOUND_EMAIL_DOMAIN` (plus-addressing accepted). Else **dropped**.
3. Forwarding confirmation (flag `FORWARDING_CONFIRMATION_DETECTION`, default off): only mail from a configured sender (`FORWARDING_CONFIRMATION_SENDERS`) with DKIM passing for its domain; the code (6 to 12 digits) and a link only on `FORWARDING_CONFIRMATION_LINK_HOSTS` are stored encrypted for 24 hours. No capture.
4. Sender domain must belong to an enabled registry source (exact or subdomain). Else **dropped**. Dropped mail is never stored; logs carry only an outcome code.
5. mailauth 7.1.0 re-verifies DKIM, ARC, SPF and DMARC. **Verified** = a DKIM pass aligned with the From domain, or an ARC pass sealed by a forwarder in `INBOUND_ARC_TRUSTED_SEALERS` (empty by default) that recorded such a DKIM pass. Anything else is **unverified**.
6. The raw MIME is stored encrypted (AES-GCM, bound to the row) with a deadline of `INBOUND_RAW_RETENTION_DAYS` (7); a re-delivered Message-ID is processed once.
7. Parsed with `@finly/parsers` (`parseCapture` with the email channel and the source) and handed to `ingestCandidates(userId, candidates, { verified, autoConfirm: verified })`. Unverified mail reaches the Review Inbox but is never auto-confirmed. Unparsed mail is kept (status `unparsed`) until retention ends.
8. Job `inbound-email-retention` (every 15 min): purges expired raw mail, confirmation codes older than 24 h, and retries mail whose candidates could not reach the pipeline.

### Statement import (`imports/`)

- CSV: delimiter guess that survives bank title lines and comma decimals; header words (Tanggal, Keterangan, Debit, Kredit, Saldo, Jumlah, DB/CR …), date layout and decimal separator guessed for the mapping screen; amounts in `1.250.000,00`, `1,250,000.00`, `(50.000)`, `50.000 DB`; one signed column, debit/credit columns, or an amount plus a DB/CR column. A mapping can be saved as a preset and is applied automatically for that bank next time.
- PDF: pdfjs-dist text extraction (items grouped into lines); a line that starts with a date and carries amounts is a row; with two or more amounts the last is the balance; direction from DB/CR, a sign, or the balance change since the previous row or "Saldo awal". The password is used for that request only. Note: the schema bootstrap (drizzle-kit/api) adds an enumerable `Array.prototype.random`, which pdfjs refuses; the reader makes such extras non-enumerable first.
- Reconciliation (`reconcile.ts`), one-to-one per row: a posted, non-void, non-reversal entry with the same signed amount on the account within 2 local days is `existing`; a pending capture mapped to the account with the same amount and direction within 2 days is `pending_capture` (confirm it in the Review Inbox); the rest is `new`. Re-importing a statement creates nothing.
- Commit posts `expenseEntry`/`incomeEntry` with source `import`, the predicted category and key `import:<job>:<row>` (noon local time of the row's day).
- Closing balance: the last row that prints a balance vs the ledger at the end of that day (skipped before the account's first entry).

### Balance check (`balance-check/`)

For each account, the latest capture (last 45 days, pending or confirmed) with a balance-after: expected = posted ledger sum up to that moment + pending captures of the account up to then (they will post when confirmed). A non-zero difference is "Saldo tidak cocok"; "Sesuaikan" posts a `balanceAdjustmentEntry` (kind adjustment, category Penyesuaian saldo) at that moment. Liability accounts are skipped. The account comes from the candidate's mapped account or the source + hint mapping.

## App

| Route | What |
|---|---|
| `/capture/setup` | Channels per platform; iOS and web say plainly that notifications cannot be read there (Share Extension and Shortcuts come later) |
| `/capture/setup/android` | Disclosure with "Setuju dan lanjutkan" (consent record + native switch) immediately before Notification Access; per-brand battery guide (Xiaomi/HyperOS, OPPO, realme, vivo, Samsung, other; general wording, secondary sources); self-test notification; health ("Terakhir tertangkap", listener, queue, sync now); turn off. Low-RAM Android 10 or lower, iOS, web and builds without the module point to email |
| `/capture/setup/email` | Address (copy, rotate), rules, allowed senders, Gmail and Outlook steps, confirmation code (flag), recent mail with Terverifikasi/Belum terverifikasi, Hapus email mentah, development DEMO email and .eml upload |
| `/capture/setup/screenshot` | Screenshot → `POST /v1/ocr/text` (receipts stream) → editable text → parsed on the device → Review Inbox; quick fill for unreadable text; pasted text works without OCR |
| `/imports`, `/imports/<id>` | Account, bank, CSV/PDF (+ PDF password, never stored), DEMO CSV in development; mapping with presets; preview with badges and unticking; commit; Saldo tidak cocok with Sesuaikan |
| Beranda widget `capture-setup.home` | Runs the Android sync; "Pencatatan notifikasi berhenti" with Perbaiki; "Saldo tidak cocok" list |
| Akun section `capture-setup.settings` | Sumber pencatatan |

Android sync (`features/capture-setup/androidCapture.ts`): on start, foreground, capture events and every 60 s: native status → rebind when access is granted but the listener is not bound → health report (changes at once, else every 10 min) → allowlist from `GET /v1/registry/current` → drain the native queue → `prepareCapture` (capture-core) → `POST /v1/captures:batch` in chunks of 100 → acknowledge only after upload (network errors keep items on the device). Self-test items are acknowledged and mark the test as passed.

Native module: `apps/mobile/modules/notification-capture` (Kotlin, config plugin, README with build steps). **Verification deferred**: no Android SDK or JDK here.

## Configuration (module-local, `inbound-email/settings.ts`)

| Variable | Default | Notes |
|---|---|---|
| `INBOUND_EMAIL_DOMAIN` | `inbound.finly.local` | Shared config (foundation) |
| `INBOUND_WEBHOOK_SECRET` | dev value | Production refuses the dev value |
| `INBOUND_RAW_RETENTION_DAYS` | `7` | 1 to 30 |
| `INBOUND_MAX_BYTES` | `1000000` | |
| `INBOUND_DNS` | `on` (`off` in tests) | DKIM/SPF lookups |
| `INBOUND_DEV_UPLOAD` | on outside production | `POST /v1/capture/email/dev-inbound` |
| `INBOUND_ARC_TRUSTED_SEALERS` | empty | Forwarders whose ARC seal is trusted |
| `FORWARDING_CONFIRMATION_DETECTION` | `false` | M-046; enable only after the sender is verified |
| `FORWARDING_CONFIRMATION_SENDERS`, `FORWARDING_CONFIRMATION_LINK_HOSTS` | empty | Remote config in production |

## Tests (critical only)

- `services/api/src/modules/inbound-email/inbound-email.test.ts` (15): webhook secret; unknown and lookalike sender domains dropped with nothing stored; unknown and rotated addresses dropped; unverified DEMO mail parsed, handed over with `verified: false, autoConfirm: false`, raw encrypted with a 7-day deadline; aligned DKIM verified; another domain's valid DKIM and a tampered signed mail stay unverified; re-delivery once; SES shape; retention purge; confirmation flag off/on with DKIM and the link allowlist; end to end with the real capture pipeline (pending, unverified candidate)
- `services/api/src/modules/inbound-email/demo-payments.test.ts` (3): a DKIM-verified DEMO QRIS email is recorded by the user's rule and the same payment's notification merges into it without a second entry; an unsigned copy is never auto-confirmed; an incoming-transfer email waits for review, and a DEMO e-wallet receipt email flows the same way
- `services/api/src/modules/imports/imports.test.ts` (10): amount formats; mapping guess; reconciliation (existing, pending capture, identical rows on two days); a retried commit; re-import creates nothing; unticked rows; closing balance mismatch and Sesuaikan; captured balance mismatch (with pending captures) and Sesuaikan; authorization; DEMO PDF
- Playwright (real API): `apps/mobile/e2e/capture-channels.spec.ts` (hub on web, email forwarding to the Review Inbox, pasted notification, CSV import and re-import)

Run: `pnpm --filter @finly/api exec vitest run --maxWorkers=2 src/modules/inbound-email src/modules/imports`.

## Deferred

- Android: compiling and device testing of the module (`npx expo prebuild -p android`, `cd apps/mobile/android && ./gradlew assembleDebug`, `npx expo run:android`); WorkManager background sync while the app is closed (the queue is drained when the app runs); an encrypted on-device queue (app-private, no-backup storage for now); battery guides verified on devices and served as remote data.
- iOS Share Extension and App Intent / Shortcuts (need macOS and Xcode; MOB-12, MOB-13, MOB-21): iOS users use email forwarding, screenshots and imports.
- Email: SES S3 action and SQS (ADR-028), SNS signature verification, a verified Gmail confirmation sender (GAP-045), real bank sender domains and templates (GAP-045), a regression corpus of consented bank emails.
- Import: verified per-bank PDF layouts; OCR for scanned (image-only) PDFs.
