# Progress

## Redesign of the app and automatic capture of bank payments (2026-10-14, version 0.3.0)

**Request.** The product owner asked for two things, with every existing feature (Circle, Patungan, receipts and OCR, settlement, the capture pipeline and the Review Inbox, security, notifications) kept working:
- a redesign of the web and mobile app after six reference screenshots (Beranda, Dompet, Aktivitas, the transaction detail, Laporan as bars and as a donut), with a desktop layout from 1024 px
- automatic recording of QRIS and transfer payments from bank notifications and emails, without weakening the safety rules: an account of what exists, what is missing and which real samples are needed

Most of the redesign was written in an earlier session that stopped before verification (no screenshots, no journey run, no documentation, no version bump). This session reviewed it against the requirements, finished it, verified it and documented it. The dev servers that session left running (Expo on 8081 since 00:01, the API on 4000 since 00:13, both orphaned) were stopped.

### What changed

**Redesign (ADR-079)**
- Dark first, with the colours sampled from the screenshots in `packages/design-tokens` (near-black background with a soft top gradient, raised grey cards, green income, soft red spending, the deep-blue active tab pill, the light-blue "+"), plus chart, card gradient, monogram and map colours. The big figures use light weights like the references (`hero` 38/400, `figure` 30/500; `Amount` and `Text` take a `weight`)
- Phones: a floating tab bar with Beranda, Dompet, Catat (the "+", opening the record sheet), Aktivitas and Laporan. Transaksi, Patungan, Circle and Akun keep their routes; Patungan and Circle are on Beranda's shortcuts, in Akun and in the side navigation
- Beranda: profile button, month pill, bell with a dot (unread notifications or waiting captures); Total Saldo with the change since last week; Keuanganmu with income and spending cards and Detail; the Review Inbox row and "Ringkasan analisismu siap"; the month's transactions by day with daily totals and a filter (Semua, Pengeluaran, Pemasukan, Transfer, Dari notifikasi & email)
- Dompet: total across accounts, a card carousel with the hide-balance eye, Transfer and Akun Baru, and every account with its balance and purpose
- Aktivitas: month calendar with activity dots and day filter, spending and income tiles that filter the list, transactions by date with totals
- Transaction detail as a bottom sheet (dialog on tablets, right-hand panel on desktop): type pill, signed amount, title, category, account with purpose, full date and time, the payment location with a map preview, coordinates and "Buka Maps", where it came from, Ubah and Hapus
- Laporan: Pengeluaran or Pemasukan, bars or donut (on phones the donut sits on the page as in the reference), the top five categories, every category with its share, a progress bar and the change against last month
- Desktop from 1024 px: side navigation with the destinations, "Catat transaksi", Patungan, Circle, the Review Inbox and Notifikasi with counts; Beranda, Dompet, Aktivitas and Laporan in two columns (from the second pass also on tablets from 848 px, where the rail ends with Akun)
- API: `GET /v1/reports/month`, `purpose` on accounts, `weekChangeMinor` in the money summary, `location` on transactions, `autoConfirmed` on every transaction and `provenance.autoConfirmed` (`docs/MVP-money.md`). The location columns and `purpose` reach existing databases through the additive schema bootstrap, tested in `packages/db/src/migration.test.ts`
- Payment location: typed by hand, or taken from the device only when "Pakai lokasi saat ini" is tapped: the browser's geolocation on the web and, new in this session, `expo-location` 57.0.21 (MIT, the SDK 57 version) with the when-in-use permission on Android and iOS; its plugin adds no background, "always" or motion permission. The map preview is drawn on the device and links to OpenStreetMap; no map service is called
- Account and bank badges are neutral monograms or icons with the name beside them
- Finishing touches in this session: lighter typography, a round close button and the full date in the detail sheet, the donut without a card on phones, "Patungan" as the account line of a bill row without an account, the auto marker spelled out on wider windows, and the English "from a email" fixed

**Automatic capture of bank payments (ADR-080)**
- DEMO templates and fixtures for QRIS payments, outgoing transfers with a fee, incoming transfers and e-wallet payments and transfers, by notification and by email, plus the DEMO e-wallet sender domain `demo-ewallet.example`. All are labelled DEMO and exist only outside production
- Capture markers (as corrected in the second pass): every transaction from a notification or an email carries a marker with a bell or envelope for its source. "Otomatis" ("Tercatat otomatis dari notifikasi" on wider windows, "Tercatat otomatis dari notifikasi oleh aturanmu" in the detail) appears only when an auto-confirm rule recorded it; a capture confirmed by hand says "Notifikasi" or "Email" ("Dari notifikasi", "Dari email"; "Dikonfirmasi di Review Inbox" in the detail)
- The Review Inbox is reached from Beranda's row, the bell (the notification center opens with a Review Inbox card), the Beranda and Akun shortcuts and the side navigation. The Catat sheet and Dompet offer "Catat otomatis dari bank" (Notifikasi bank, Email bank)
- The DEMO month seed gives Andi two captured payments: a Bank DEMO QRIS notification that his auto-confirm rule recorded, and a Dompet DEMO receipt email that he confirmed in the Review Inbox (the first pass called both "recorded automatically", which was wrong for the email)
- New in this session: the path from a real sample to a verified template. `@finly/parsers` has a sample format, a redaction scan and `checkSample` (`src/corpus.ts`), empty `VERIFIED_TEMPLATES` and `VERIFIED_SAMPLES`, and a corpus test; the API serves verified templates in every environment; the auto-confirm threshold is one shared constant; the reference data refreshes the verified identifiers of existing capture sources (and can hold sender domains). The first pass did this only inside the DEMO seed steps; from the second pass the API does it at every start
- `docs/capture-templates.md`: what happens today, the 48 samples to collect (BCA, Mandiri, BRI, BNI, GoPay, OVO, DANA, ShopeePay: a QRIS payment, an outgoing and an incoming transfer notification and the matching emails), the redaction rules, consent and the developer steps

**What already existed for capture (checked in the code)**
- Android: a Kotlin `NotificationListenerService` (`apps/mobile/modules/notification-capture`) that reads only allowlisted packages after in-app consent, queues their text privately and lets the app parse and upload it. The allowlist is the verified packages of the 16 sources in `CAPTURE_SOURCE_SEED` (BCA mobile, myBCA, Livin', BRImo, wondr and BNI Mobile, BSI, Jago, SeaBank, blu, OCTO, Permata ME, GoPay, OVO, DANA, ShopeePay and Shopee, LinkAja), each with a VERIFIED_FACTS id. Not compiled or run on a phone yet
- Email: a rotatable per-user address, a webhook with a shared secret, mailauth DKIM, ARC, SPF and DMARC checks, a sender-domain allowlist (DEMO domains only; no real bank domain is verified), raw mail encrypted and deleted after 7 days, unverified mail never auto-confirmed
- Parsing: data templates with Indonesian normalizers and a low-confidence heuristic; until this request, DEMO templates only for card debits and credits, top-ups and e-wallet payments, top-ups and incoming money
- Review Inbox, auto-confirm rules (verified Android notification or DKIM-verified email, a remembered account mapping, amount and direction confidence of at least 0.9, category confidence of at least 0.5, no suggestion, not a transfer, and the user's rule for the source) and the notification plus email de-duplication (same direction and amount within 15 minutes with compatible hints and references; the later copy merges)
- Consequence today: a real bank notification from an allowlisted app is read by the heuristic and always waits in the Review Inbox, and real bank email is dropped. Automatic recording of real payments needs the samples above
- Gmail forwarding cannot be finished yet: Gmail mails a confirmation code to the Finly address, and Finly shows it only when `FORWARDING_CONFIRMATION_DETECTION` is on with Gmail's sender verified (off, GAP-045). Outlook rules need no code. `docs/capture-templates.md` asks for one Gmail confirmation email to unblock it

### Second pass: fixes from the independent review

An independent review of the first pass found no P0 or P1 problems, three P2 and ten P3. All were fixed:
- **Redaction scan (P2):** account, card and virtual-account numbers grouped with spaces or hyphens (`0123-01-012345-50-1`, `123-00-1234567-8`, `4111 1111 1111 1111`) passed the scan; now any ten or more digits count, also when single spaces or hyphens group them. Dates and times are set aside first, and amounts grouped with dots or commas stay allowed. Made-up numbers are listed as the text writes them
- **Verified identifiers in production (P2):** the refresh ran only inside the DEMO seed steps, which production never runs and the hosted copy (`SEED_ON_START=false`) skips, so "at the next start" was not true there, and production never seeded reference data at all. The API now refreshes the reference data at every start in every environment, before it listens (`prepareDatabase`, `services/api/src/runtime.test.ts`)
- **Two columns from 1024 px (P2):** the pages switched at a content width of 900 px, so windows from 1024 to 1147 px got the sidebar with one column, contrary to this entry. One shared rule now decides (`twoColumns`, a content width of at least 760 px): from 1024 px with the sidebar and from 848 px with the rail. J17 now also checks 1024 x 768
- **Device location:** the native reading gives up after 10 s and falls back to a position from the last minute, then to "unavailable"; a place name or address typed while the position loads is kept (the form applies the coordinates to its latest value)
- **Tablet rail:** Akun is at its foot (`nav-akun`); J17 checks it at 800 px
- **Templates against the real sources:** `sourceMismatches` and an API test hold every verified template and sample to the source codes, packages and sender domains in `CAPTURE_SOURCE_SEED`. The corpus tooling moved to the `@finly/parsers/corpus` and `@finly/parsers/samples` entry points, out of the phone bundle (checked: the Android bundle no longer contains it)
- **Capture copy:** "Otomatis" only for entries a rule recorded (`autoConfirmed` on every transaction, following edits); waiting captures are "transaksi dari notifikasi atau email menunggu dicek"; the Beranda filter says "Dari notifikasi & email"; while no verified template exists, the Catat and Dompet card says that notifications from bank apps wait in the Review Inbox and that automatic recording and bank email follow once each bank's format is verified
- **Donut:** each category is a ring-sector path with a gap and slightly rounded corners (26 px ring), so 6 to 9 percent shares keep an arc shape as in the reference, instead of turning into dots
- **Copy quality:** plural keys for counts in both locales, one interpolated message per label (no two translations joined in code), the unused `connect.active` removed, and the app's "kamu" register on the new screens ("Keuanganmu", "Ringkasan analisismu siap")
- **Test names:** the transfer test now says that it waits above the rule's limit; a new case shows a smaller transfer to the same person recorded automatically once its category was learned; the template test checks both channel directions
- **Conventions:** the design tokens split into four files, descriptive file headers removed (constraints stay in ADR-079 and ADR-080; DEMO data files keep a one-line SYNTHETIC marker), both layouts written as typed `FC` constants
- **Native launch colours:** dark splash and adaptive-icon background (`#111315`), the light scheme's primary blue for notifications (`#2566D6`); `userInterfaceStyle` stays `automatic` because Tema offers "Ikuti sistem" (ADR-079), and text inputs set `keyboardAppearance` from the theme
- **Screen readers:** a transaction card says its signed amount (or "Jumlah disembunyikan" in Mode privasi), a detail row says "Kategori: Kopi & jajan", and the income and spending info icons are buttons that show their explanation

### How the second pass was verified

- Typecheck (`tsc --noEmit`) passes in all 10 packages; ESLint on the app (`src`, `e2e`) is clean; `pnpm --filter @finly/i18n check`: 17 namespaces match, all 240 problem codes have a message
- Unit and integration tests: **529 pass** (`@finly/api` 248 in 30 files, `@finly/parsers` 89, `@finly/domain` 75, `@finly/mobile` 72, `@finly/api-client` 15, `@finly/validation` 14, `@finly/tsconfig` 11, `@finly/db` 5). New: the redaction cases and the source check (parsers +5), the start-up refresh (2), the source check against `CAPTURE_SOURCE_SEED` (2), the within-limit transfer (1), the native location timeout and fallback (2), the capture marker (1) and the donut geometry (3)
- **Journeys** (fresh `db:reset`, `CI=1` Expo web, real API): **17/17 passed in 4.1 minutes**. J16 now filters "Dari notifikasi & email", finds "Otomatis" on the payment the rule recorded and opens its detail ("Tercatat otomatis dari notifikasi oleh aturanmu"); J17 also checks two columns on Beranda and Laporan at 1024 x 768 and the rail's Akun at 800 px
- **Ledger audit** after the journeys: 107 journal entries (102 posted, 5 void), none unbalanced per currency, no zero-amount line, no posted entry without lines, 5 with a location, 2 captures confirmed by a rule. The API log of the journey run has no warning, error or fatal line
- **Older per-stream specs against the real API** (fresh database, one run of all ten files): 27 passed, 5 skipped (mocked-only), 1 failed: `social.spec.ts` could not sign Citra in, because the API had answered 13 sign-in code requests with 429 by then (the per-number OTP limits; the run signs the DEMO users in many times). Rerun alone on a fresh database, `social.spec.ts` passed 2/2, so all 28 real-API tests pass
- **Mocked suite** (`pnpm --filter @finly/mobile e2e`): 9 passed, 43 skipped
- **Android JavaScript bundle**: `expo export --platform android --no-bytecode` builds (5.5 MB) with the new location fallback, and without the corpus tooling
- **Screenshots** retaken with the seeded DEMO data on a fresh database (`docs/screenshots/redesign/`) and compared with the references again: the donut now shows separated arc segments like `6.png`, and Beranda shows the new copy. A throwaway spec (deleted afterwards) also checked both marker states and their detail lines, the income info toast, the Catat card's copy, 1024 x 768 Beranda and Laporan in two columns, the 800 px rail with Akun in one column and two columns at 900 px, and the spoken labels ("Kopi Senja Demo, -Rp 35.000, BCA, Tercatat otomatis dari notifikasi, 03:22")
- The servers started for the checks were stopped, ports 4000 and 8081 are free, and the dev database is reset to the seeded DEMO data. The version stays 0.3.0: this pass belongs to the same uncommitted change

### How the first pass was verified

- Typecheck (`tsc --noEmit`) passes in all 10 packages; ESLint on the app (`src`, `e2e`) is clean; `pnpm --filter @finly/i18n check`: 17 namespaces match, all 240 problem codes have a message
- Unit and integration tests: **513 pass** (`@finly/api` 243 in 28 files, `@finly/parsers` 84, `@finly/domain` 75, `@finly/mobile` 66, `@finly/api-client` 15, `@finly/validation` 14, `@finly/tsconfig` 11, `@finly/db` 5). New in this session: the corpus test (9), the seed refresh (1) and the native location reader with `expo-location` mocked (3)
- `expo install --check`: `expo-location` matches SDK 57; 14 earlier pins have newer patch releases, unchanged here
- Android JavaScript bundle: `expo export --platform android --no-bytecode` builds (12 MB) and contains the `expo-location` reader; nothing native was compiled
- **Journeys** (Playwright on Expo web against the real API, fresh `db:reset`, `e2e/journeys`): **17/17 passed in 4.6 minutes** (J1 to J17 plus J11b), including J16 (the redesign on a 390 px phone: Beranda, the auto marker and filter, a payment location typed by hand and shown on the map preview, Dompet with the eye, Aktivitas filters, Laporan bars, donut and income, Catat to email forwarding) and J17 (the 1440 px desktop: sidebar, Catat dialog, two-column Beranda and Laporan, the detail as a side panel). An earlier full run passed 17/17 in 6.3 minutes; one run in between was void because Metro's file watcher crashed with `EMFILE` on Windows, so the final runs used `CI=1` (no watcher)
- **Ledger audit** after the journeys: 107 journal entries (102 posted, 5 void), none unbalanced per currency, no zero-amount line, no posted entry without lines, 5 entries with a location
- **Mocked suite** (`pnpm --filter @finly/mobile e2e`, API mocked in the browser): 9 passed, 43 skipped (they need the real API)
- **Older per-stream specs against the real API** (`E2E_REAL_API=1`, never part of an earlier verification): **28 pass** (money 2, smoke 3, identity 5, capture-channels 4, capture-core 3, bills 2, lifecycle 5, receipts 1, settlement 1, social 2; their mocked-only tests are skipped). The first runs failed 7 of them, all on the specs' own selectors or timing, none on the app; fixed without dropping any step:
  - `smoke.spec.ts`: the redesigned Beranda has no "Halo, Andi" greeting, so the test checks the profile button's label and the balance
  - `bills.spec.ts`: Beranda now lists the bill's posting and stays mounted under Patungan, so the taps are scoped to the Patungan screen
  - `money.spec.ts`: waits for the first account picker to close before opening the second, as J2 does
  - `capture-core.spec.ts` (two places): the simulator clears its parse result after a send, so the template or "Tebakan umum" label is checked before sending
  - `capture-channels.spec.ts`: 180 s per test, because the same DEMO user signs in again for each test and the OTP resend backoff grows
  - `lifecycle.spec.ts`: after an edit the web keeps the earlier bill screen mounted, so the visible copy is checked, as J8 does
  - `redesign-screenshots.spec.ts`: the tap that opens the detail is scoped to Aktivitas
- **Screenshots** with the seeded DEMO data (fresh database) by `e2e/redesign-screenshots.spec.ts` in `docs/screenshots/redesign/`: `phone-beranda`, `phone-dompet`, `phone-aktivitas`, `phone-detail`, `phone-laporan-bar`, `phone-laporan-donut` (390 x 844) and `desktop-beranda`, `desktop-laporan` (1440 x 900). Each was compared side by side with the reference; the first comparison led to the lighter figures, the round close button, the full date, the donut without a card and the bill-row label above

### Deliberate departures from the reference screens

- A day's total keeps its sign (the net of the day), where the reference shows an unsigned total
- The "vs bulan lalu" pills show rising spending as negative (soft red) and rising income as positive (green); the reference colours every pill green
- Beranda keeps the Patungan, Circle, Review Inbox and Impor shortcuts, and Total Saldo keeps the privacy eye
- The detail sheet's edit button says "Ubah", the word the rest of the app uses, where the reference says "Edit"
- The system font is used (the reference appears to use a geometric typeface); badges are monograms, never bank logos
- The copy says "kamu" ("Keuanganmu", "Ringkasan analisismu siap") where the references say "Anda", the register the rest of the app and the SPEC use
- The DEMO accounts keep their seeded names (BCA, Mandiri, GoPay, Tunai), which the journeys use, instead of "Bank BCA" or "Dompet Tunai"

### Not verified

- Nothing native: no Android SDK, JDK or Xcode here, so the Kotlin listener, `expo-location` on a device (including the 10 s fallback, tested with the module mocked), the launch colours and the redesigned screens on Android and iOS are unchecked
- Real bank formats and sender domains: none exist yet (GAP-045)

### Next steps

1. Product owner: collect the 48 samples in `docs/capture-templates.md` plus one Gmail forwarding-confirmation email, redacted, and note which app posted each notification and the email sender and DKIM domains
2. Write and verify templates from them, add the sender domains with VERIFIED_FACTS ids, then set auto-confirm rules per source
3. Build an Android development build to verify the listener, the location permission and the redesign on a device

## Repository standard, operations docs and the Cloudflare deployment plan (2026-10-12)

**Request.** The product owner asked for Finly to follow the shared engineering standard, with clear and safe logging and error messages, and to be deployed on Cloudflare under `weaveward.com`. This entry covers the repository-level part. The API and app changes made alongside it live in `services/api/src/core`, `apps/mobile/src/lib` and `apps/mobile/README.md`.

### What changed

- Agent rules: `AGENTS.md` keeps the MVP profile and adds the standard's rules (no em dashes, list items without a full stop, a version bump per change, PR templates, no AI attribution, owner authorship) and the logging and error policy. `CLAUDE.md` imports it
- Version: the root `package.json` has `version` 0.2.0, which the API serves at `/health` and stamps on every log line, and the web build serves at `/health.json`
- CI and tooling: `.github/workflows/ci.yml` (`pnpm verify` and the i18n check on the Node version in `.nvmrc`, pnpm through corepack), the PR and review templates, `.github/dependabot.yml`, a `Makefile` whose targets call pnpm, `lefthook.yml`, and a config-only `biome.json` (the repo-wide format waits until the work in progress is committed)
- Deployment: `docs/operations/deployment.md` and ADR-078. The web app goes to Cloudflare Workers static assets at `finly.weaveward.com` and the API to a DigitalOcean Droplet behind a Cloudflare Tunnel at `finly-api.weaveward.com`, both behind Cloudflare Access until a real OTP provider exists. `docker-compose.droplet.yml`, `.env.droplet.example` and the manual `.github/workflows/deploy-web.yml` implement it
- Logging: `docs/operations/logging.md`
- `turbo.json` passes through `TRUST_PROXY`, `TRUST_CF_CONNECTING_IP`, `CAPTURE_RAW_RETENTION_DAYS`, `INBOUND_*`, `FORWARDING_*`, `GOOGLE_CLIENT_IDS`, `APPLE_CLIENT_IDS` and `RECEIPT_AI_*`
- The 200 em dashes in `docs/` are gone (the OPEN_QUESTIONS headings now read `GAP-NNN (KIND): title`), and README list items no longer end with a full stop

### Verification

- `pnpm verify`: 19 of 19 tasks passed, with 446 tests in 8 packages
- `pnpm --filter @finly/i18n check`: 12 namespaces match, and all 240 problem codes have a message
- `pnpm turbo run test:scrub`: 23 tests passed
- `biome.json` checked with Biome 2.5.15: no diagnostics on the config. 574 files are in scope; 573 of them would be reformatted and 7 lint errors remain, both for the later format commit
- Both workflows pass actionlint 1.7.12, and every YAML file parses
- `.env.droplet.example` loads through the API's `loadConfig` once its secrets are filled in, and stops with the names of the empty ones otherwise
- `wrangler@4.149.0 deploy --dry-run --config apps/mobile/wrangler.jsonc`, run from the repository root, resolved `apps/mobile/dist`

### Not verified

- Nothing was deployed: no Cloudflare or DigitalOcean credentials were used
- `make` is not installed on this machine, so the targets' pnpm commands were run directly
- Docker is not running here, so `docker-compose.droplet.yml` was parsed but never started

## Responsive layout, AI receipt scanning and the web build on Vercel (2026-10-09)

**Request.** The product owner reported three things and asked for fixes:
- the layout is not dynamic, especially on phones;
- receipt scanning for split bills is very poor, and they want the best model, usable from the apps and from a website hosted on Vercel;
- the website should fit any device with good UI/UX.

### What changed

**Phone layout**
- The root cause of the "not dynamic" phone layout: the amount field kept the browser's intrinsic `<input>` width, about 366 px at the title size. This pushed "Catat transaksi", transaction edit, the Review Inbox detail and the receipt review sideways by 41–68 px at 320–393 px.
- Text inputs in rows now get `minWidth: 0`.
- The bottom tab bar no longer cuts its labels.
- The web app is sized to the dynamic viewport, so browser bars cannot hide the tabs.
- iOS screens avoid the keyboard.

**Responsive shell (ADR-077)**
- Bottom tabs on phones, a side rail from 600 px, and a labelled side navigation from 1024 px. The navigation stays visible on pushed screens.
- Screen width classes, dialogs instead of bottom sheets on wider windows, and web hover states.
- Two-column Beranda; the receipt review shows the photo beside the list; the bill editor shows a live per-person summary; sign-in has a brand panel.
- Desktop footers sit inline after the content.
- Nested buttons removed: the receipt review rows and the Review Inbox widget.

**AI receipt scanning (ADR-076, facts ML-01 to ML-06)**
- `RECEIPT_AI_PROVIDER` sends the photos to a hosted vision model. Choices:
  - `gemini`: default `gemini-3.7-flash`;
  - `anthropic`: `claude-opus-5-5`, the most accurate;
  - `openai-compatible`: Qwen3.6-27B (Apache-2.0) on DeepInfra or OpenRouter, the Vercel AI Gateway, and others.
- tesseract.js plus the rules remain the fallback, so a scan always finishes.
- `GET /v1/receipts/engine` lets the scan screen say that photos go to an AI provider, and the review shows "Dibaca AI".

**Web build and Vercel**
- `apps/mobile/public/index.html` and a web app manifest, with Finly icons and favicon, so the site is installable on phones.
- The root `vercel.json` builds the static export. Deploy notes are in the README: deploy from the repository root, Corepack for pnpm 12, and `EXPO_PUBLIC_API_URL`.
- The API needs a Node host with a disk, not Vercel, and cannot run in production mode until an OTP provider exists.

### How it was verified

- **Typecheck:** all 10 packages (`pnpm -r run typecheck`; turbo could not spawn in this session).
- **Lint:** eslint on the app is clean.
- **Locales:** `@finly/i18n check` reports 12 namespaces matching.
- **Tests:** `pnpm -r run test`: **372 tests pass** (`@finly/api` 188 in 20 files, including 8 new in `vision.test.ts`; `@finly/domain` 75; `@finly/parsers` 62; `@finly/mobile` 24; `@finly/tsconfig` 11; `@finly/api-client` 5, 1 new; `@finly/validation` 4; `@finly/db` 3).
- **Overflow audit:** a Playwright audit of 54 routes at 320, 360 and 393 px on the production web export, checking elements past the viewport, sideways-scrolled containers and nested buttons.
  - Before: 4 routes overflowed, all from the amount field.
  - After: 0 overflow and 0 nested buttons; the last nesting found, in the Review Inbox widget, was fixed and re-checked in code.
- **Screenshots:** reviewed at 320, 360, 393, 820, 1280, 1440 and 1600 px.
- **Desktop navigation:** checked with Playwright. Tab switches, actions, pushed and deep-linked screens back to tabs, and browser back all worked, with no page errors.
- **E2E:** Playwright on Expo web (phone viewport, Pixel 7).
  - Mocked suite: **9 passed**, 0 failed; the 39 real-API specs are skipped without `E2E_REAL_API`.
  - Real-API journeys on a fresh database: **15/15 passed in 4.4 minutes**.
  - Earlier runs on the way: J1 timed out on a cold dev server (the lazy Beranda bundles were still building), and J7 and J14 exposed the two bugs fixed below.
  - Final re-check of Beranda, the transaction form and Patungan at 393 and 1440 px: 0 overflow, 0 nested buttons.

### Fixes found during verification

- `e2e/receipts.spec.ts`, mocked journey: still expected the one-step onboarding placeholder (`onboarding-finish` right after the code). It never reached the receipt screens after the 9-step identity onboarding was merged. It now walks the flow with `completeOnboarding`, like the bills and smoke specs.
- "Tandai sudah bayar" (`/settle/<id>/paid`): the screen marked itself busy only after the proof upload had finished. A tap during the upload sent the payment without its proof; the J7 journey caught this on a slow upload. The screen is now busy from the moment a photo is chosen (`pickAndUpload` takes an `onPicked` callback), and the submit waits for an upload still in flight.
- Deep links and page reloads: a screen loaded directly (for example `/imports`) sent its first requests before the saved session was read back, so they went out without the token. They got `401`, which is not retried, and the screen stayed empty; J14 caught this. The API client now takes a `ready` hook, and the app makes authenticated requests wait for `sessionLoaded`, which resolves once `bootstrapSession` has read the saved session. One new test in `@finly/api-client`.
- Receipt review rows: `accessibilityState.selected` does not reach the DOM on React Native Web, so screen readers and the spec saw no selection. Rows now also set `aria-selected`, the same approach as the claim checkboxes (`aria-checked`).

### Not verified

- **AI engine:** no provider keys on this machine, so every test stubs `fetch`. Unverified until a key is set: whether each provider accepts the schema as sent, plus real accuracy, box quality, latency and cost. Run a bake-off on consented receipts and CORD before choosing the production provider (GAP-004).
- **Native layouts:** no Xcode or Android SDK here, so the tablet rail on native, the iOS keyboard handling and Android edge-to-edge keyboard insets are unchecked.
- **Vercel:** the configuration was not deployed from this machine.

## MVP overnight build (2026-09-29)

**Result.** The MVP of P1 to P5 is built and merged on `build/overnight` (head `99f3a60` before this docs commit). It was built under the MVP profile (`docs/MVP.md`, ADR-071), which the product owner chose on 2026-09-28: no chat, no Flip or other payment handoff, and payment-method sharing per circle only. All 15 main journeys pass against the real API on Expo web, and the 363 critical tests pass. How to run it: `README.md`.

### Streams and merges

Each stream was built on its own branch and merged into `build/overnight` with `--no-ff`. Every conflict was in an append-only list (the module, validation, seed and job indexes, the app registries) or in this log, and each was resolved by keeping both sides.

| Stream | What it built | Merge | Notes |
|---|---|---|---|
| foundation-api, foundation-app | Domain, validation and DB packages, Fastify API core, Expo app shell | `fc31c31`, `dafbdd3`, `2c61bd4` | See the task log below |
| social (F2 without chat, F7) | Friends, blocks, circles, invites, contact discovery, notification center | `9442c1f` | No conflicts, no fix needed |
| money (F10, F11) | Accounts, transactions, categories, Beranda widgets | `de0138e` | ADR-072 |
| bills (F3, F4, F8) | Drafts, split modes, self-claim, publish, Piutang/Utang, Patungan tab | `a2681f9` | Removed an unused eslint-disable in `circleTabs.ts` |
| settlement (F4, F5 without Flip, F6) | Payment methods, per-circle sharing, pay sheet, mark paid, confirm, cash, Traktir, reminders | `026d3e1` | Lockfile regenerated |
| identity (F9) | PIN, lock, step-up, devices, onboarding, contact change, Google/Apple sign-in (off) | `4b1a5e9` | Follow-ups: `2b34551` (block screenshots while a full number is shown), `840b5dc` and `19a1d8c` (specs use the new onboarding and PIN pad), `a35b0b7` (three bugs that predated the merge: the invite page stuck on "Memuat…", mark paid opening a second screen, and the claim checkbox state on web). ADR-073 |
| lifecycle (F3 step 9, F7 balances, F8 edits, F21) | Edit and void published bills, declines, circle Saldo, simplification, "Lunasi semua", guest links | `e70001c` | No duplicate routes |
| receipts (F3 capture) | tesseract.js OCR, receipt scans, Indonesian receipt parser, review, offline queue | `bdce234` | Its ADR was renumbered from 073 to ADR-074 |
| capture-core (F1, F11) | `@finly/parsers`, capture ingest, Review Inbox, auto-confirm rules, sources, simulator | `9307909` | Home widgets `receipts.queue` and `capture.health` share order 21 (harmless) |
| capture-channels (F1 channels, F10 balance check) | Inbound email, CSV/PDF import, balance check, Android capture module (not compiled), capture setup | `6d21035` | No conflicts. ADR-075 |

After the merges: `c6ec867` added the journey suite, `f07502c` fixed the money detail screen after an edit (below), and `99f3a60` added J11b and tightened J2.

### Journey results

Playwright on Expo web (`apps/mobile/e2e/journeys`) against the real API after a fresh `db:reset`: **15/15 passed in 5.2 minutes** (J1 and J2 run in one test). Round 1 had one soft failure (J2), which was fixed by `f07502c`. The same suite passed 14/14 before the round-2 additions.

| Journey | Result |
|---|---|
| J1 New user: phone OTP, onboarding (profile, username, 18+, PIN twice, goals), BCA with Rp 1.000.000 | pass |
| J2 Expense 50rb, transfer with fee, balances, month spend exactly Rp 52.500, edit to 65.000, delete with undo | pass |
| J3 Friend request by username, accept, block keeps Budi out of a circle, unblock | pass |
| J4 Circle, invite link and QR, second user joins, activity feed | pass |
| J5 Bank method shared with a circle: member sees it masked and in full only after step-up (403 without); non-member gets 404 and never the number | pass |
| J6 Itemized bill (3 items, service 5%, PB1 10%, discount): total Rp 103.500, shares 51.750, 20.700 and 31.050; publish; Piutang/Utang exact | pass |
| J7 Pay sheet, reveal with PIN, copy, mark paid with proof, payer confirms (Lunas); Traktir posts both sides | pass |
| J8 Edit a published bill's price with a reason (adjustments and notification); void another (reversals, obligations cancelled) | pass |
| J9 DEMO receipt through OCR, review, "Pakai untuk tagihan", publish | pass |
| J10 Two sessions self-claim at the same time; every claim kept, live updates | pass |
| J11 Circle Saldo equals the open obligations; simplify preview keeps every net; "Lunasi semua" opens the pay sheet | pass |
| J11b Simplify applied in the UI (Budi owes Andi 30k, Citra owes Budi 30k, so Citra owes Andi 30k) | pass |
| J12 Guest link signed out: share, masked details, "Tandai sudah bayar" notifies the payer; anonymous bill read is 401 | pass |
| J13 Simulated notification, Review Inbox, confirm; the same transaction by inbound email is not duplicated; auto-confirm rule | pass |
| J14 CSV import with mapping and preview; "Saldo tidak cocok" then Sesuaikan; re-import adds 0 | pass |
| J15 Notification center, Ingatkan, Mode privasi, PIN lock after a background timeout | pass |

### Critical tests and other checks

- `pnpm install` up to date; `pnpm typecheck` 10/10 tasks.
- `pnpm test --force`: 8/8 tasks, **363 tests**:
  - `@finly/api` 180 in 19 files: money, ledger postings, bill publish and settlement, bill changes, payment-method visibility, OTP, PIN, step-up and security lock, capture dedupe, inbound email, imports and balance check, receipt OCR and parser, social.
  - `@finly/domain` 75 (money arithmetic, split allocation).
  - `@finly/parsers` 62 (capture parsers and dedupe).
  - `@finly/mobile` 24, `@finly/tsconfig` 11, `@finly/validation` 4, `@finly/api-client` 4, `@finly/db` 3.
- **Ledger audit.** PGlite was queried directly after the journey run. Of 88 journal entries (83 posted, 5 void), none is unbalanced per currency, none has a zero-amount line, and every posted entry has lines.
- **API log.** 0 error-level lines. A grep found no account numbers, phones, names, amounts or captured text. The only 4xx responses were the expected negative checks, plus 401s while the app refreshed a cached access token.
- **Mobile.** `tsc --noEmit` and eslint on `e2e/journeys` are clean.

### Fix during verification

J2 (`f07502c`): after editing a transaction, the detail screen showed the old version. The detail redirected to the new version while the edit screen was still on top, so the redirect replaced the edit screen instead. The redirect now waits until the detail screen has focus, and the edit screen puts the new version in the query cache.

### Known issues (non-blocking)

- **Receipts.** A nested `<button>` in the receipt review rows makes React DOM warn, and Expo's dev error toast covers the footer on web. It is cosmetic and appears only in development.
- **Test harness.** The journey session cache lives in `apps/mobile/test-results/`, which Playwright clears at every run, so the whole directory must be run together. The limit of 10 OTPs per destination per day allows about 10 full runs; then run `db:reset`.
- **Bills.** "Ubah tagihan" still shows on cancelled bills.
- **Feed.** The feed uses generic wording for `circle.simplified` and `circle.pair_consolidated`.
- **API.** POST routes answer 400 for an invalid body before checking the session.
- **Web accessibility.** Some chips and checkboxes still use `accessibilityState`, which react-native-web ignores.
- **Settings order.** The settings sections `money.settings` and `payment-methods` both use order 20.
- **Native not verified.** Nothing native has been run on a device: the Kotlin notification listener, background sync (none yet), an encrypted on-device queue (not encrypted yet), biometrics, screenshot blocking, camera QR scanning, push and the share sheet. The build commands are in `README.md` and `docs/MVP-app.md`.

### Provisional decisions

- The split engine uses the calculation order in ADR-033 until the spec's §7 and its worked example are restored (GAP-002).
- Payment methods are shared per circle only, and members see full numbers only after step-up. Guests are not members and see masked details; the payer can send their own details with "Bagikan info rekening" (step-up).
- A payer who has not chosen a paying account gets no ledger entry until they choose one, and their bill is left out of debt simplification.
- Only DEMO parser templates, DEMO email senders (`demo-bank.example`) and DEMO statement layouts exist (GAP-045). Real sources use the low-confidence fallback reader, and unverified mail is never auto-confirmed.
- `LLM_PROVIDER` is off by default. OCR is tesseract.js, and parsing uses rules only.
- The design ADRs are simplified for the MVP in these decisions: ADR-071 (stack), ADR-072 (money), ADR-073 (identity), ADR-074 (receipts), ADR-075 (capture channels). ADR-021 still means development builds only; Expo Go is untested.

### Next steps

1. Product owner: try the MVP with the DEMO accounts (`README.md`) and answer GAP-001 (the missing spec sections) and GAP-002 (§7 split example), then check the split engine against the restored example.
2. Build and test on Android with SDK 36 and JDK 17 (the notification module, biometrics, push, camera). Then add WorkManager background sync and on-device queue encryption.
3. Collect consented real bank and e-wallet samples (notifications, emails, statements) to write verified templates (GAP-045).
4. Fix the known UI issues above: the receipt review nested button, "Ubah tagihan" on cancelled bills, the feed wording and the web accessibility states.
5. Before production: real OTP, push and email providers, KMS keys, PostgreSQL with RLS, and the P8 hardening backlog in `tasks/`. Also decide whether P6/P7 (budgets, goals, reports, reminders) come next.

## Current state

- Repository has no commits or application code. The only source document is `docs/SPEC.md`.
- Read and inventoried the available specification through F14 and the opening of F15.
- Confirmed the specification is incomplete at line 479 and recorded the missing requirement in `docs/OPEN_QUESTIONS.md`.
- Requested the complete source specification from the product owner.
- 2026-09-28: the product owner said "continue" without supplying the missing text. Planning proceeds from the excerpt under option 2 in `docs/OPEN_QUESTIONS.md`; dependent tasks are marked blocked.
- 2026-09-28: a research run is checking external facts (stack versions, platform and store policies, Flip and payment facts, Indonesian compliance, hosting) against primary sources. Output: `docs/research/VERIFIED_FACTS.md`. The first attempt produced nothing because it hit the account's usage limit, so it was re-run.
- 2026-09-28: `docs/research/VERIFIED_FACTS.md` is complete. It holds 120 facts, each researched and then independently re-checked; 31 were corrected by the re-check. It lists 7 direct conflicts with the spec (C1–C7), 12 spec claims that need a different build approach (Q1–Q12), and version pins. Verified by checking that every fact ID from the run appears in the file.
- 2026-09-28: the §0.1 planning run has started. The planning documents will resolve every C and Q item as an ADR or a GAP.
- 2026-09-28: the §0.1 planning deliverables are drafted and awaiting product-owner approval. No application code has been written (§0.1). The documents:
  - `docs/ARCHITECTURE.md`: system context and containers, monorepo layout and module boundaries, deployment in AWS Jakarta, data flow per feature (F1 to F21 at available depth), cross-cutting concerns.
  - `docs/DATA_MODEL.md`: ERDs, table definitions, ledger invariants I-1 to I-5, row-level security, retention.
  - `docs/API.md`: REST conventions and the OpenAPI 3.1 outline for `/v1`, `/admin/v1`, guest routes and realtime events.
  - `docs/THREAT_MODEL.md`: STRIDE, UU 27/2022 privacy threats, abuse cases, mitigations M-001 to M-091, security testing plan, residual risks.
  - `docs/DECISIONS.md`: ADR-001 to ADR-067.
  - `docs/OPEN_QUESTIONS.md`: GAP-001 to GAP-072, including GAP-068 to GAP-072 numbered from the proposed P6-Q1 to P6-Q5 in the P6 task file.
  - `tasks/plan.md`: phases P0 to P8, 78 slices, checkpoints and the definition of done.
  - `tasks/todo.md` and `tasks/todo/P0-foundations.md` to `tasks/todo/P8-launch-hardening.md`: 611 S/M tasks, 521 todo and 90 blocked on GAP ids.
  - `AGENTS.md`: rewritten as the single agent rules file (ADR-001) with the pinned stack, planned commands, layout, conventions, boundaries, gap policy and document pointers.
- 2026-09-29: the MVP of P1 to P5 is built, merged on `build/overnight` and verified. See "MVP overnight build (2026-09-29)" above. The rest of this section and "Next" below describe the planning state from before the build.

## Next

1. The product owner reviews the documents above and answers the product questions in `docs/OPEN_QUESTIONS.md` (reply with the gap id and option letter, for example "GAP-020 A"). Legal and partnership questions go to counsel and to Flip in parallel.
2. Restore the missing spec sections (the rest of F15, F16 to F21, §7, §8.1, §8.3, §8.4, §11, §12, §17; GAP-001), then reconcile every planning document against them (T-P0-079).
3. After approval, start with the first task of P0: T-P0-001 (root workspace and pinned toolchain), then follow `tasks/todo.md`.

## Verification

- `rg -n 'SPEC INCOMPLETE' docs/SPEC.md` confirmed that the file ends in F15.
- `git status --short --branch` confirmed there is no existing implementation.
- Planning deliverables (2026-09-28): the design documents (ARCHITECTURE, DATA_MODEL, API, THREAT_MODEL, DECISIONS) had an independent consistency, correctness and security review; the task plan (`tasks/plan.md` and the phase files) had a spec-coverage review against §0 to §6, F1 to F15 and the F16 to F21 scope lines, and a task-quality review (S/M size, acceptance criteria, verification commands, dependencies, GAP blocks). Findings were fixed in the documents; product decisions they surfaced are recorded as gaps with options and a recommendation.
- `tasks/todo.md` was generated from the task headings and **Status** lines of every file in `tasks/todo/`: 611 tasks, each id listed exactly once (T-P3-027 is retired into T-P8-018).
- Every GAP id referenced in `docs/` and `tasks/` has an entry in `docs/OPEN_QUESTIONS.md` (checked by listing the referenced ids with `rg -o 'GAP-[0-9]{3}'` and comparing them with the file's headings).

## Open questions

- See `docs/OPEN_QUESTIONS.md`: 69 questions need an answer (53 product, 12 legal, 4 partnership); 3 engineering gaps are already applied as ADRs. GAP-001 (the complete source specification) comes first.

## Task log

- 2026-09-28 T-P0-001 done: root workspace (`package.json`, `pnpm-workspace.yaml`, `.npmrc`, `.nvmrc`, `turbo.json`, `.gitignore`, `pnpm-lock.yaml`) on pnpm 12.5.1, turbo 2.11.4 and Node 24.21.0 in `.nvmrc`, with `pnpm verify`, `pnpm verify:affected` and `pnpm dev`; ADR-068 and ADR-069 record the task file names and why pnpm 12.6.0, turbo 2.11.5 and a `^24.21.0` runtime check could not be used on this machine (Smart App Control, `minimumReleaseAge`, Node 24.19.0). Verified: `pnpm install --frozen-lockfile`, `pnpm verify`, `pnpm verify:affected` and `pnpm dev` pass on the empty workspace; in a scratch copy with two probe packages, `verify` ran 8 tasks, `verify:affected` selected a changed package and its dependent, and `dev` ran both `dev` scripts; a frozen install on a portable Node 20.20.2 fails with `ERR_PNPM_BAD_RUNTIME_VERSION`, and on Node 24.21.0 it passes; `turbo@2.11.5` is refused by `minimumReleaseAge`. Machine setup: `corepack enable pnpm --install-directory "$APPDATA/npm"` (user scope; the directory was created). Deferred: CI runs on Node 24.21.0 (T-P0-006).
- 2026-09-28 T-P0-002 done: `tooling/tsconfig` (`@finly/tsconfig`) with the strict ESM presets `base`, `library` and `node-service` (no `baseUrl`, no node10 resolution, `outDir` through `${configDir}`); `typescript` 6.0.3 runs `typecheck`, and TypeScript 7.0.2 is installed only in `@finly/tsconfig` and runs `typecheck:fast` as `tsc7`, because both compilers publish a `tsc` bin and pnpm links the higher version; vitest 5.0.2 with its required peer vite 8.3.1 and one shared config, `vitest.shared.ts`; versions in the pnpm catalog; ADR-070 amends ADR-003. Verified: `pnpm turbo run typecheck typecheck:fast test` and `pnpm verify` pass (11 tests: each preset parses as strict ESM without `baseUrl`, and both compilers report the same two strict errors on a fixture); an assertion flipped to fail made `pnpm verify` exit 1; a clean `pnpm install --frozen-lockfile` passes with no build scripts; editing `vitest.shared.ts` makes turbo rerun `test` and keeps `typecheck` cached; in a temporary probe package (removed), `tsc` was 6.0.3 and `tsc7` 7.0.2, `@finly/tsconfig/library.json` resolved through the package exports under both compilers, a type error failed `typecheck` and `typecheck:fast`, and `.only` failed `vitest run`. Deferred: CI runs `typecheck:fast` (T-P0-006).
- 2026-09-29 MVP foundation (backend) done on branch `mvp/foundation-api` under the MVP build profile (`docs/MVP.md`, ADR-071): `@finly/domain` (money, allocation, split engine, settlement plans, simplification, ledger posting builders for every F8 row), `@finly/validation` (zod DTOs incl. `BillDraftInput`, `CaptureCandidateInput`, `CircleSettings`), `@finly/db` (Drizzle schema for every MVP area, PGlite runtime, schema bootstrap, ledger triggers, reference data with verified Android packages only), `services/api` (Fastify 5, OTP sign-in with limits, sessions with refresh rotation, step-up guard, notify, activity feed, files, crypto, ledger service, Socket.IO rooms, scheduler, idempotency, payment-method visibility, registries, DEMO seed). Verified: `pnpm typecheck`; `pnpm test` (domain 63 incl. property tests, validation 4, db 3, api 22: OTP limits, sessions, balanced postings, idempotency, step-up, files, notifications, realtime rooms, payment-method visibility, transaction deadlock guard); manual run of the dev server with a DEMO OTP sign-in and `pnpm seed`.
- 2026-09-29 MVP foundation (app shell, branch `mvp/foundation-app`): Expo SDK 57 app in `apps/mobile` (Expo Router in `src/app`, runs on web through react-native-web; Android and iOS verification deferred, commands in `docs/MVP-app.md`), phone or email OTP sign-in with the dev code shown, token refresh and sign-out, auth gate with deep-link return, tabs Beranda/Transaksi/Patungan/Circle/Akun, circle home, placeholders for `/onboarding` and `/lock`, step-up PIN prompt (`useStepUp`), registries for Beranda widgets, Akun sections and circle tabs, the UI kit in `src/ui`, TanStack Query, Zustand stores and Socket.IO hooks; packages `@finly/api-client`, `@finly/i18n` (id default, en) and `@finly/design-tokens`; the Expo modules the feature streams need are pre-installed. Contract for streams: `docs/MVP-app.md`. Verified: `pnpm verify` (9 tasks), `pnpm --filter mobile e2e` (3 Playwright tests on Expo web with the API mocked in the browser: dev-OTP sign-in, wrong code, onboarding, all tabs, language switch, reload, sign-out, amount keypad and shorthand, Mode privasi), `pnpm --filter mobile lint`, `expo install --check` and `expo export --platform web`.
- 2026-09-29 Foundation merge (app + API) integrated on `build/overnight`: `apps/mobile/src/lib/money.ts` now adapts `@finly/domain` (`formatMoney`, `parseRupiah`, `copyableRupiah`), `@finly/api-client` auth types come from `@finly/validation`, `docs/MVP.md` links `docs/MVP-app.md`. Verified: `pnpm typecheck` (9), `pnpm test` (131 tests), mobile lint, `pnpm dev` starts the API on :4000 and Expo web on :8081, Playwright smoke passes mocked (3) and with `E2E_REAL_API=1` (3, incl. seeded DEMO user Andi signing in).
- 2026-09-29 MVP social stream (branch `mvp/social`; F2 friends without chat, F7 circles, notification center): API modules `friends` (requests, username lookup, add-me links and QR tokens that befriend on use, remove, block, report, privacy at `/v1/social/privacy`), `circles` (create with direct adds, settings per `CircleSettings`, roles, ownership transfer, leave, remove, join approvals, archive only without open obligations, activity feed), `invites` (links and QR with expiry, atomic maximum uses, optional approval; public preview, token in the body), `discovery` (opt-in consent, E.164 numbers matched with HMAC blind indexes per ADR-044, never stored or logged, 20 per request and 100 per day), `notifications` additions (unread count, Expo push token per device, Expo push provider only with `EXPO_PUSH_ENABLED=true`, previews sanitized); blocks also hide circle-shared payment methods (`core/payment-visibility.ts`). App: Circle tab, `/circles/new`, `/circles/join`, circle home with Aktivitas/Anggota/Pengaturan tabs, `/circles/<id>/invite`, `/i/<token>` (public; joins automatically after sign-in), `/friends/*` (list, requests, add, QR, scan with expo-camera or paste on web, contacts, profile, blocked, privacy), `/notifications`, Beranda widget and Akun section. Verified: `tsc --noEmit` (api, validation, mobile), mobile eslint (0 errors), i18n parity, vitest `social.test.ts` and `expo-push.test.ts` (blocked users cannot add the blocker to a circle, friends-only adds, invite expiry, maximum uses under concurrency, revoke, approval, archive with open obligations, push previews), the API on :4103 with a 40-check endpoint script and a Socket.IO check (notification and invalidate events, circle room authorization). Deferred: Playwright `e2e/social.spec.ts` (real API) for the verifier; native camera scanning and push on devices (no Android SDK or Xcode here).
- 2026-09-29 MVP money stream (branch `mvp/money`, F10/F11): accounts of every type with opening balances, Update saldo, archive; manual expense/income/transfer with fee, client-id idempotency and an offline outbox; list by day with totals, filters, search, bulk edit; detail with provenance and history; edit by supersede, recategorize by reclassification, delete by reversal with 5-second undo; refunds; categories with per-user overrides, rules from corrections, prediction (rules, history, merchant directory, Lainnya); Beranda balances and month widgets; `docs/MVP-money.md`, ADR-072. Verified: api tsc, 36 API tests (14 new critical money tests), mobile tsc and lint, i18n parity, API booted on :4101 with a 25-step endpoint smoke as DEMO Andi. Playwright journeys written (`apps/mobile/e2e/money.spec.ts`), run after merge.
- 2026-09-29 MVP settlement stream (branch `mvp/settlement`; F6 per circle, F4 actions, F8 rows 3 to 6, F5 other methods without Flip): API modules `payment-methods` (bank, e-wallet and QRIS with server-side jsQR decoding and EMVCo/CRC validation; encrypted numbers with a blind index; step-up and the security lock for add, edit and archive; reorder, default per circle, per-circle shares with immediate revocation, audience, masked circle and user views, reveal with step-up and the 72-hour change acknowledgement), `settlements` (pay-sheet read model, mark paid with proof, dispute, request payment info, confirm incl. auto-match capture linking, cash, reject mark, Traktir on both sides, reject dispute, nudge with 12-hour and quiet-hour limits, settlement matches), `reminders` job (circle reminder days, quiet hours), `suggestSettlementMatch`. App: `/payment-methods/*`, circle tab "Rekening", Akun section, Beranda auto-match widget, `/settle/<id>` (participant pay sheet and payer actions by role) and `/settle/<id>/paid` (proof OCR pre-fill). Hand-over: `docs/MVP-settlement.md`. Verified: `tsc --noEmit` (api, domain, validation, db, mobile), mobile eslint on the new folders, i18n parity, vitest `settlement.test.ts` (17) and `settlement-parsers.test.ts` (12), and the API on :4106 with a 23-check endpoint script (QRIS PNG decode, visibility, reveal, flows, change warning; no numbers or names in the server log). Deferred: Playwright `e2e/settlement.spec.ts` (real API, needs the bills and identity streams) for the verifier; native share sheet and QRIS save on devices.
- 2026-09-29 MVP identity stream (branch `mvp/identity`, F9): API modules `pin` (server-side scrypt PIN, unlock, step-up with PIN or a device-bound biometric secret, lockout: delays from the 5th wrong PIN, full sign-in at the 10th), `devices` (list with last activity, remote sign-out, approval with step-up, first device auto-approved, new-device alerts), `security` (Mode privasi and auto-lock settings, phone/email change with step-up + OTP + old-channel alert + 24-hour lock; `isSecurityLocked` implemented), `onboarding` (resumable server-side first-run state with 18+ confirmation, profile and PIN prerequisites; consents), `identities` (Sign in with Google/Apple via provider JWKS, off without client IDs; linked identities); OTP rules moved to `core/otp.ts` with a per-installation limit. App: `/onboarding` (language, profile with live username and photo, PIN + biometrics offer, goals ordering accounts/capture/notifications/contacts/social), `/lock` (PIN pad, biometrics, Lupa PIN), auto-lock, PIN-pad step-up, `/profile`, `/security/*` (PIN, biometrics, auto-lock, Mode privasi, devices, contact change, linked accounts), language switch and Google/Apple buttons on sign-in; `docs/MVP-identity.md`, ADR-073. Verified: api tsc, whole API suite (57 tests incl. new `pin.test.ts` and `security.test.ts`: PIN thresholds, step-up missing/stale/foreign tokens, biometric step-up, contact change + 24 h lock, OTP per-installation limit, device approval and remote sign-out), mobile tsc and eslint (0 errors), i18n parity, API on :4102 with a 39-check endpoint script. Playwright `e2e/identity.spec.ts` (and the updated smoke) written for the verifier. Deferred: native biometrics/FLAG_SECURE/app-switcher cover and Google/Apple end to end (no Android SDK, Xcode or OAuth client IDs).
- 2026-09-29 MVP lifecycle stream (branch `mvp/lifecycle`; F3 step 9, F7 balances, F8 edits/voids/declines, F21 guests): API modules `bill-changes` (edit a published bill as a new version with a reason: participants updated in place, obligations reconciled per pair with `bill_adjustment` and refund obligations when someone already paid, one adjustment entry per affected user with the differences only, date changes reversed and reposted; void with reversals, kept payer payment, refunds and reclassifications; "Bukan tagihanku" after notifying the creator; lifecycle read model with declines, "Sudah keluar" and version history), `circle-balances` (nets and who owes whom from open obligations, simplify preview/apply with state hash and reclassifications, "Lunasi semua" consolidating a pair for `/settle/<id>`, stats), `guests` (expiring hashed guest links, public `/v1/guest/:token` and mark-paid, step-up `/v1/payment-info/share`); guest phones encrypted at rest. App: `/bills/<id>/edit`, lifecycle panel in the published bill, circle tab Saldo, public `/g/<token>`, i18n `lifecycle`; `docs/MVP-lifecycle.md`. Verified: tsc (api, validation, db, mobile), mobile eslint, i18n parity, API vitest 65 tests (bill-changes 9 incl. multi-payer and date edits, property tests for balances and simplification), API on :4107 with a 26-check endpoint script. Playwright `apps/mobile/e2e/lifecycle.spec.ts` written for the verifier (not run here).
- 2026-09-29 MVP receipts stream (branch `mvp/receipts`; F3 capture, processing and review, generic OCR): API modules `ocr` (`POST /v1/ocr/text`, tesseract.js ind+eng with local traineddata, sharp preprocessing, boxes in upload pixels) and `receipts` (photo upload with a quality check and duplicate hint, scan jobs in an in-process queue with progress, cancel, retry, "notify when done" and restart recovery via the `receipts-ocr` job, multi-photo stitching with overlap removal, rule-based Indonesian receipt parser with per-field confidence and reconciliation, optional LLM behind `LLM_PROVIDER`, review autosave). App: `/bills/<id>/scan` (camera, gallery, web drag and drop, up to 5 photos, retake prompt, progress), `/receipts/<id>` (zoomable image with overlays linked to the editable list, bills' item/charge/discount sheets, reconciliation badge, "Pakai untuk tagihan" via `PUT /v1/bills/:id/draft`), offline capture queue, Beranda widget "Struk". Five DEMO receipts rendered with sharp. Hand-over: `docs/MVP-receipts.md`, ADR-074. Verified: `tsc --noEmit` (api, validation, db, i18n, mobile), mobile eslint on the new files and the spec, i18n parity, vitest `parser.test.ts` (42), `receipts.test.ts` (9, real OCR of every DEMO image), `llm.test.ts` (2) and the full API suite (123 tests, 12 files), and the API on :4105 with an endpoint script (sign-in, upload, scan with progress, review draft, bill draft total Rp 109.500 matching the receipt, two-photo receipt with notification, duplicate, cancel, active list, `/v1/ocr/text`, 401 without a token; nothing captured in the server log). Deferred: Playwright `e2e/receipts.spec.ts` for the verifier; native camera and the offline queue's file storage on devices; document scanner (edge detection) and pinch zoom.
- 2026-09-29 MVP capture-core stream (branch `mvp/capture-core`, F1 steps 1-2 and 5-10, F11 prediction order): `@finly/parsers` (Indonesian normalizers for amounts, dates with Indonesian months and direction words; zod parser templates with named-group regexes and their interpreter; heuristic extractor with low confidence; dedupe fingerprint and same-transaction matching; DEMO sources, templates and fixtures only, GAP-045), API modules `captures` (`POST /v1/captures:batch` with allowlist, paused channels, idempotency and encrypted raw text with retention; events and raw text), `review-inbox` (views by day with confidence, confirm with edits or links to a bill payment or an existing entry, bulk confirm, ignore, merge, undo, auto-confirm rules for verified captures only, learning of account mappings and category/transfer rules, rule offers, captured-balance check), `capture-rules`, `sources` (versioned registry release with verified packages only, "Yang kami baca", pause/resume, listener health, "Hapus data mentah"), enrichment in SPEC order (account mapping, own-account transfer pairs and top-ups, fees, bill link, settlement match, existing entry, merchant normalization, `predictCategory`), a retention job and a DEMO seed. App: `/review`, `/review/<id>`, `/capture/transparency`, `/capture/transparency/rules`, the dev-only `/capture/simulate` running the same on-device pipeline, Beranda widgets (Review Inbox count, capture health) and an Akun section; hand-over in `docs/MVP-capture.md`. Verified: tsc (parsers, validation, db, api, mobile), mobile eslint, i18n parity, vitest parsers (62) and the whole API suite (89 incl. 10 capture tests, 11 after the last fix: notification + email = one entry, own-account transfer never spending, replay, allowlist, paused channel, unverified email never auto-confirmed, undo and re-confirm), and the API on :4108 with a script exercising every capture endpoint (no captured text or amounts in the server log). Playwright `e2e/capture-core.spec.ts` (real API) written for the verifier. Deferred: native verification of the registry file cache; signed registry releases, template sample donation and the opt-in AI fallback.
- 2026-09-29 MVP capture-channels stream (branch `mvp/capture-channels`, merged `mvp/capture-core` for `@finly/parsers`, `ingestCandidates` and the on-device pipeline; F1 channels, §3.1-3.4, F9 step 6, F10 balance check): API modules `inbound-email` (per-user rotatable address, raw-MIME webhook with a shared secret and an Amazon SES SNS-action adapter, development .eml upload, mailparser + mailauth 7.1.0 with DKIM/ARC re-verification, registry sender allowlist with a DEMO `.example` domain outside production, unverified mail never auto-confirmed, raw mail encrypted and purged after 7 days, forwarding-confirmation detection behind a default-off flag), `imports` (CSV with a guessed and user-confirmed column mapping saved as per-bank presets, PDF via pdfjs-dist with the password used in memory only, one-to-one reconciliation against posted entries and pending captures, idempotent commit, closing balance), `balance-check` (time-aware "Saldo tidak cocok" with Sesuaikan/Abaikan for captures and statements), `capture-setup` (notification-capture consent records), job `inbound-email-retention`, schema area `capture-channels.ts`. Android: local Expo module `apps/mobile/modules/notification-capture` (Kotlin NotificationListenerService with allowlist-first filtering, app-private queue, requestRebind, low-RAM detection, self-test notification, config plugin; optional via `requireOptionalNativeModule`). App: `/capture/setup` (+ `android`, `email`, `screenshot`), `/imports`, `/imports/<id>`, Beranda widget (listener stopped, Saldo tidak cocok), Akun section, i18n `capture-setup`; hand-over `docs/MVP-capture-channels.md`, ADR-075. Verified: tsc (db, validation, parsers, api, mobile), mobile eslint, i18n parity, the whole API suite (127 tests incl. 15 inbound-email and 10 import/balance-check critical tests), the config plugin's manifest mod, and the API on :4109 (after merging build/overnight) with scripts covering every new endpoint (35 checks) plus the screenshot chain (a rendered DEMO notification through `POST /v1/ocr/text`, the parsers and `POST /v1/captures:batch`), with no captured text, amounts or addresses in the server log. Playwright `apps/mobile/e2e/capture-channels.spec.ts` (real API) written for the verifier. Deferred: compiling and device-testing the Kotlin module (Android SDK/JDK), WorkManager background sync, iOS Share Extension and App Intents (Xcode), SES S3 action and SNS signature checks, verified bank sender domains and statement layouts (GAP-045).
- 2026-09-29 MVP bills stream (branch `mvp/bills`, F3 create/split/publish, F4 views, F8 rows 1, 2 and 10), merged as `a2681f9` (not logged at merge time): drafts with equal, custom, percentage and by-item splits, charges and discounts per bill, self-claim with row-level claims over REST and Socket.IO, publish (obligations, one balanced entry per user, the source entry of "Split tagihan ini" reversed, notifications and circle activity), Patungan tab, bill editor and published view, Beranda Piutang/Utang, circle tab "Tagihan"; hand-over `docs/MVP-bills.md`. Verified at merge: typecheck, lint, all tests, seed, and a live check that a bill made from a transaction leaves the account balance unchanged.
- 2026-09-29 MVP verification and docs: journey suite `apps/mobile/e2e/journeys` (`c6ec867`, `99f3a60`), fix `f07502c`, 15/15 journeys and 363 tests pass, ledger audit clean; `README.md` written. Details in "MVP overnight build (2026-09-29)" above.
