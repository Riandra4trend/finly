# Finly (MVP)

Finly is a personal finance and bill-splitting app for Indonesia. This repository holds the MVP of phases P1 to P5, built overnight on 2026-09-28/29: personal money tracking, automatic transaction capture, friends and circles, and split bills with settle-up. The app is written once with Expo and runs on the web, Android and iOS. On this machine it has only been run and tested on the web.

MVP quality: every in-scope feature works end to end against the real API. It is not hardened for production (see [Deferred and provisional](#deferred-and-provisional)). The product requirements are in `docs/SPEC.md`, and the build contract is in `docs/MVP.md`.

## What the MVP includes

The UI is in Bahasa Indonesia by default, with English available (chosen during onboarding, or later under Akun > Preferensi > Bahasa). It is dark by default (light and "follow the system" stay under Akun > Preferensi > Tema). Phones have a floating tab bar with Beranda, Dompet, Catat (the "+" in the middle), Aktivitas and Laporan; tablets get a side rail and desktops a labelled side navigation with multi-column pages; Patungan and Circle are reached from Beranda, Akun and the side navigation. The website can be installed on a phone's home screen. Money is stored as whole integers in sen with a currency code and shown as whole rupiah ("Rp 1.250.000"). Every balance comes from a double-entry ledger in which each entry balances. Corrections are made by reversals and adjustments, never by editing posted lines.

**Sign-in and security (F9)**
- Sign in with a phone number or email and a one-time code. In development the code is always `123456` and is shown on the screen. Sending limits and backoff apply
- Onboarding: language, profile and username, 18+ confirmation, a 6-digit PIN (simple PINs such as 123456 are refused), an optional biometrics offer, and goals
- App lock after a chosen idle time, unlocked with the PIN. Wrong PINs add delays from the 5th attempt and force a new sign-in at the 10th
- The PIN is asked again (step-up) before showing a full account number or changing a payment method
- Device list with remote sign-out, alerts for new devices, and phone or email change with a 24-hour security lock
- Mode privasi hides amounts ("Rp •••••")
- Google and Apple sign-in are built but stay off until OAuth client IDs are configured

**Accounts and transactions (F10, F11)**
- Accounts of every type (bank, e-wallet, cash and others) with opening balances, "Update saldo" and archive
- Record expenses, income and transfers (with a fee). The keypad understands shorthand such as "50rb"
- List by day with totals, filters and search; bulk edit; detail with its source and change history
- Editing creates a new version. Deleting reverses the entry and can be undone for 5 seconds. Refunds are supported
- Categories with your own overrides, rules learned from your corrections, and category prediction
- Beranda (home): total balance with the change since last week, the month's income and spending, the Review Inbox and analysis rows, and the month's transactions by day with a filter (including "Dari notifikasi & email")
- Dompet: the total across accounts, account cards with a hide-balance switch, Transfer and Akun Baru, and every account with its balance and purpose ("Rekening Utama", "Tabungan")
- Aktivitas: a month calendar, income and spending tiles that filter the list, and transactions by date with daily totals
- Laporan: the month's spending or income by category as bars or a donut, each category's share and its change against last month (to the same day while the month runs)
- Transaction detail as a bottom sheet (a side panel on desktop) with the category, account, date and time, and an optional payment location: typed by hand or taken from the device with permission, shown on a map preview drawn on the device with a link to OpenStreetMap (no map service is called)

**Automatic capture (F1, F10)**
- Review Inbox: captured transactions wait for confirmation, with confidence per field. You can confirm with edits, link a capture to a bill payment or an existing entry, merge, ignore or undo. Auto-confirm rules apply to verified sources only. Beranda, the bell and the side navigation lead to it, and the Catat sheet and Dompet offer to connect bank notifications or email forwarding
- Transactions from a notification or an email carry a marker with their source: "Otomatis" ("Tercatat otomatis") when the user's auto-confirm rule recorded them, a neutral "Dari notifikasi" or "Dari email" when the user confirmed them in the Review Inbox
- DEMO formats cover QRIS payments, outgoing and incoming transfers and e-wallet payments by notification and email. Real banks and e-wallets need consented, redacted samples before a template can record them automatically: see `docs/capture-templates.md`
- The same transaction arriving from several channels (notification, email, statement) is recorded once
- Android notification capture: a native module that reads notifications from allowlisted apps only, after explicit consent. It is written but not compiled (see below). On the web, the dev-only screen `/capture/simulate` runs the same pipeline
- Email forwarding: each user gets a forwarding address. Mail arrives at a webhook, DKIM and ARC are checked, and only allowlisted senders are accepted. Unverified mail is never auto-confirmed, and raw mail is encrypted and deleted after 7 days
- Statement import: CSV with column mapping saved as presets per bank, and PDF (password used in memory only). Rows already in Finly are skipped, and re-importing adds nothing
- Balance check: "Saldo tidak cocok" when a captured or statement balance differs from Finly's, with "Sesuaikan" to post an adjustment
- Screenshot capture: OCR of a notification screenshot through the same parsers
- "Yang kami baca" transparency screen: sources, pause and resume per source, and delete raw data

**Friends, circles and notifications (F2 without chat, F7)**
- Add friends by username, add-me link or QR code, and optionally by matching contacts. Contact numbers are only compared as keyed hashes and are never stored
- Block and report. A blocked person cannot add you to a circle and cannot see your shared payment methods
- Circles with roles, settings, invite links and QR codes (expiry, maximum uses, optional approval), join approval, leave, remove, ownership transfer and archive
- Circle activity feed and a notification center, updated live over Socket.IO

**Split bills (F3, F4, F8)**
- Create a bill in or outside a circle, or turn an existing transaction into a bill ("Split tagihan ini")
- Split equally, by custom amounts, by percentage or by item. Items, line and bill discounts, service charge and taxes (for example PB1 10%) are set per bill, with no hardcoded rates. Rounding follows the circle setting
- Self-claim: participants tick their own items, live, from several devices at once
- Publishing creates the obligations (utang/piutang) and posts a balanced ledger entry for each person. Beranda shows Piutang and Utang totals
- Receipt scanning: a photo (up to 5 per receipt) is read by a hosted AI vision model when one is configured: Google `gemini-3.7-flash` by default, Claude Opus 5.5 for the highest accuracy, or the open-weight Qwen3.6-27B. Without one, or if the AI call fails, tesseract.js OCR and a rule-based Indonesian receipt parser read it. The app says when photos go to an AI provider. The review screen shows the photo with highlighted fields and an editable item list (side by side on desktop), and "Pakai untuk tagihan" fills the bill. Configure the AI with the `RECEIPT_AI_*` variables in `services/api/.env.example`
- After publishing: edit the bill with a reason (the differences are posted as adjustments and everyone is notified), void it (reversals), "Bukan tagihanku" for a participant, and a version history

**Payment methods and settling up (F4, F5 without Flip, F6)**
- Bank accounts, e-wallets and QRIS codes (the QR is decoded and checked on the server). Account numbers are encrypted at rest
- Sharing is per circle. Circle members see a masked number (•••• 7890) and can reveal the full number after entering their PIN. Everyone else never receives it. For 72 hours after a shared number changes, members must acknowledge the change before the new number is revealed
- Pay sheet: see the amount and the payer's shared details, copy the number and the amount, then "Tandai sudah bayar" with an optional proof photo and reference. The payer confirms, rejects, or records cash. "Traktir" forgives a share and posts it on both sides
- Reminders ("Ingatkan") with a 12-hour limit and quiet hours (21:00 to 08:00), plus circle reminder days
- Circle Saldo tab: who owes whom, debt simplification (preview, then apply), and "Lunasi semua" to settle everything with one person
- Guests without an account get an expiring link `/g/<token>` that shows their share and masked details and lets them mark it paid. The payer can send their own details with "Bagikan info rekening" (PIN required)

**Not in this MVP:** chat and messaging (the activity feed and notifications replace it), "Bayar via Flip" and every payment handoff, payment-method sharing per friend or per bill, budgets, savings goals, reports beyond the monthly Laporan, and recurring payments (F12 to F15, planned for P6 and later), the separate Next.js web and admin apps, and cloud infrastructure.

## Requirements

- Node.js 24.15 or later (built and tested on 24.19.0)
- pnpm 12.5.1 (`corepack enable pnpm`). Use `pnpm exec turbo`, not `npx turbo`: npm refuses the root pnpm pin
- Nothing else. There is no Docker, PostgreSQL or Redis: the database is PGlite (PostgreSQL compiled to WebAssembly) stored in `services/api/.data/pglite`, and jobs and realtime run inside the API process

The commands below use Git Bash syntax; they work the same on macOS and Linux.

## Run it

```bash
pnpm install
pnpm --filter @finly/api db:reset   # fresh database with the DEMO data (stop the API first)
pnpm dev                             # API on :4000 (watch mode) and the app on the web on :8081
```

Open http://localhost:8081. Check the API with `curl localhost:4000/health`, which returns `{"status":"ok","version":"<root package.json version>"}`.

- PGlite allows one process at a time. Stop the API before `db:reset` or `pnpm seed`
- In development the API runs the seed steps at every start. They are idempotent, so DEMO data is always present
- To start the two parts separately: `pnpm --filter @finly/api start` and, in another terminal, `EXPO_PUBLIC_API_URL=http://localhost:4000 pnpm --filter @finly/mobile dev`
- API settings have development defaults in `services/api/src/config.ts`. Copy `services/api/.env.example` to `services/api/.env` to override them (full list in `docs/MVP.md` section 4)

### DEMO accounts (synthetic data)

| User | Phone | Email | Notes |
|---|---|---|---|
| Andi | 081100000001 | andi@example.com | Owner of the circle "Nongkrong DEMO"; shares "BCA utama" (DEMO number 1234567890) with it |
| Budi | 081100000002 | budi@example.com | Member; shares GoPay 081100000002 |
| Citra | 081100000003 | citra@example.com | Member |
| Dewi | 081100000004 | dewi@example.com | Not a friend or member; use her to test requests, invites and hidden numbers |

- The sign-in code is `123456` for everyone, and the PIN is `123456`
- A new user has to choose a less simple PIN, for example 482915
- Each DEMO user has bank, e-wallet and cash accounts with opening balances

### Useful addresses

| What | Where |
|---|---|
| App | http://localhost:8081 |
| Circle invite link | http://localhost:8081/i/`<token>` (created in the circle's invite screen) |
| Guest link | http://localhost:8081/g/`<token>` (created in the bill editor when you add a guest) |
| Notification simulator (development only) | http://localhost:8081/capture/simulate |
| Inbound email webhook | `POST http://localhost:4000/webhooks/inbound-email` with the raw email and the header `X-Finly-Inbound-Secret: dev-only-inbound-webhook-secret`; only the DEMO sender domain `demo-bank.example` is accepted outside production |
| DEMO receipt images | `services/api/src/modules/receipts/fixtures/demo-*.png` |

### On an Android phone

**Expo Go has not been tested.** The project decision (ADR-021) is to use development builds, not Expo Go. The app does not include `expo-dev-client`, so `expo start` serves Expo Go by default and you can try it:

1. Put the phone and the PC on the same Wi-Fi and find the PC's LAN address (`ipconfig`, for example 192.168.1.20). Allow Node through the Windows firewall on ports 4000 and 8081
2. Create `services/api/.env` with `PUBLIC_API_URL=http://192.168.1.20:4000` and `PUBLIC_APP_URL=http://192.168.1.20:8081`, so receipt photos, proof images and invite links work on the phone. Then start the API with `pnpm --filter @finly/api start`. It already listens on all interfaces
3. Start the app: `EXPO_PUBLIC_API_URL=http://192.168.1.20:4000 pnpm --filter @finly/mobile start`
4. Scan the QR code with Expo Go. The Expo Go app has to support Expo SDK 57

These features need a development build and will not work in Expo Go:
- Android notification capture: the local native module `apps/mobile/modules/notification-capture`. The app runs without it
- Push notifications, which Expo Go does not include. In-app notifications still work
- Face ID

To make a development build (needs the Android SDK 36 and JDK 17, which this PC does not have):

```bash
pnpm --filter @finly/mobile exec expo prebuild -p android --clean
apps/mobile/android/gradlew -p apps/mobile/android assembleDebug   # or: pnpm --filter @finly/mobile exec expo run:android
# or in the cloud: pnpm --filter @finly/mobile exec npx eas-cli@latest build --profile development --platform android
```

iOS: `pnpm --filter @finly/mobile exec expo run:ios` on macOS with Xcode 26.

## Deploy

The hosting plan, with every command and setting, is in [docs/operations/deployment.md](docs/operations/deployment.md). Neither part has been deployed from this repository yet.

- The website is the Expo web export, a static single-page app served by Cloudflare Workers static assets at `finly.weaveward.com` (`apps/mobile/wrangler.jsonc`). `make web-deploy` builds and deploys it, and phones can install it from the browser ("Tambahkan ke layar utama")
- The API keeps its database (PGlite) and files on disk and holds Socket.IO connections, so neither Vercel functions nor Cloudflare Workers can run it. It runs in Docker on a DigitalOcean Droplet with the data on an attached Volume, reached only through a Cloudflare Tunnel at `finly-api.weaveward.com` (`docker-compose.droplet.yml`)
- `vercel.json` still describes the earlier Vercel option for the website; the deployment document lists what it lacks

**The API cannot run in production mode yet.** With `NODE_ENV=production` it refuses the development secrets, which is correct, but also the only OTP provider (`dev`), and no real WhatsApp/SMS provider exists yet (ADR-045). A hosted instance today is a demo running in development mode, where anyone can sign in to any phone number with the code `123456`. Both hostnames stay behind Cloudflare Access, and real people and real money stay out of it, until an OTP provider is added.

## Tests

```bash
pnpm typecheck    # strict TypeScript in every package
pnpm test         # critical unit and integration tests (turbo runs 2 packages at a time, vitest --maxWorkers=2)
pnpm verify       # typecheck, lint, test and build in every package: what CI runs, with the next line
pnpm --filter @finly/i18n check   # id and en have the same keys, and every problem code has a message
```

The tests cover only the critical paths:
- money arithmetic and split allocation (`@finly/domain`, including property tests)
- ledger postings and balance
- bill publish, edit, void and settlement money flows
- who can see payment-method numbers
- OTP limits, PIN lockout and step-up
- capture parsers and dedupe (`@finly/parsers`)
- inbound email, statement import and balance check
- receipt OCR on the DEMO images and the receipt parser
- the receipt AI engine against stubbed provider replies (request shapes, validation, mapping, fallback to OCR)
- the DEMO payment templates end to end (notification, verified and unverified email, auto-confirm rules), the sample corpus checks behind verified templates, the month report, the payment location and the additive schema migration

The API tests use an in-memory PGlite database. Result on 2026-10-14: 529 tests pass in 8 packages (`@finly/api` 248).

### Playwright journeys (the app on the web)

Once per machine: `pnpm --filter @finly/mobile exec playwright install chromium`.

The API must be running on a freshly reset database. The Playwright config starts Expo web on :8081 itself, or reuses one that is already running.

```bash
pnpm --filter @finly/api db:reset
pnpm --filter @finly/api start &                       # API on :4000
E2E_REAL_API=1 EXPO_PUBLIC_API_URL=http://localhost:4000 pnpm --filter @finly/mobile e2e e2e/journeys
```

- `e2e/journeys` holds the main user journeys J1 to J17 plus J11b, in 17 tests (J1 and J2 are one test; J16 and J17 walk the redesign on a phone, on a 1440 px and a 1024 px desktop and on an 800 px tablet). Always run the whole directory: files 02 to 06 use the new user created by 01. The run takes about 6 to 7 minutes
- `E2E_REAL_API=1 E2E_SCREENSHOTS=1 EXPO_PUBLIC_API_URL=http://localhost:4000 pnpm --filter @finly/mobile e2e redesign-screenshots` writes the redesign screenshots with the DEMO data to `docs/screenshots/redesign/` (390 x 844 and 1440 x 900)
- Each full run signs every DEMO user in by OTP once. The daily limit of 10 codes per phone number allows about 10 full runs a day; after that, run `db:reset` again
- On a freshly started dev server, Metro builds each lazy screen part (Beranda widgets, Akun sections, circle tabs) on first use, which can take longer than a journey's 20-second assertions. Start `CI=1 pnpm --filter @finly/mobile dev` first and open the app once, signed in, so the bundles are built; Playwright then reuses the warm server
- The older per-stream specs in `apps/mobile/e2e/*.spec.ts` run against an API mocked in the browser when `E2E_REAL_API` is not set: `pnpm --filter @finly/mobile e2e`
- Stop the servers by PID when you are done. On Windows: `netstat -ano | grep LISTENING | grep -E ':(4000|8081) '`, then `taskkill //PID <pid> //F //T`

### Ledger audit

With the API stopped, open the PGlite database at `services/api/.data/pglite` with `@electric-sql/pglite` (from `packages/db`) and run:

```sql
select journal_entry_id, currency, sum(amount_minor)
from journal_lines group by 1, 2 having sum(amount_minor) <> 0;
```

The result must be empty. After the full journey run it was empty (88 journal entries).

## Working on the repository

- `AGENTS.md` holds the rules for contributors and coding agents, and `CLAUDE.md` imports it: the TypeScript conventions, the logging and error policy, and the writing rules
- Every change bumps the `version` in the root `package.json`, which the API serves at `/health` and the web build at `/health.json`
- Pull requests follow `.github/PULL_REQUEST_TEMPLATE.md`, and reviews `.github/PULL_REQUEST_REVIEW_TEMPLATE.md`
- CI (`.github/workflows/ci.yml`) runs `pnpm verify` and the i18n check; `lefthook.yml` runs the same two before every push once lefthook is installed
- `make help` lists shortcuts for the common commands. Each target runs one pnpm command, which also works on a machine without `make`
- How logs are written and redacted is in `docs/operations/logging.md`, and how the app is hosted in `docs/operations/deployment.md`

## Repository layout

```text
apps/mobile            Expo app (Android, iOS, web); Expo Router screens in src/app, features in src/features
services/api           Fastify API, Socket.IO, in-process jobs, DEMO seed (src/modules/<feature>)
packages/domain        pure logic: money, allocation, split engine, settlement plans, ledger posting builders
packages/validation    zod schemas shared by the API and the app
packages/db            Drizzle schema, PGlite runtime, schema bootstrap, reference data
packages/parsers       capture parsers, normalizers and dedupe (DEMO templates only)
packages/api-client, packages/i18n, packages/design-tokens
tooling/tsconfig       strict TypeScript presets
docs/                  SPEC, MVP contract, per-stream hand-over notes (MVP-*.md), decisions, progress, operations
```

## Deferred and provisional

**Out of scope by the product owner's decision (2026-09-28)**
- "Bayar via Flip" and all payment handoff. Participants copy the payer's shared details and mark the share paid
- Chat and messaging
- Payment-method sharing per friend or per bill. Sharing is per circle only
- The separate Next.js web and admin apps
- Cloud infrastructure, BullMQ/Valkey, OpenTelemetry, analytics and security scanning

**Needs tools or credentials this PC does not have**
- The Android notification-capture module (Kotlin) is written but has not been compiled or run on a phone. Build commands are above
- Also not built for Android yet: a background sync job (the queue drains only while the app runs) and encryption of the on-device queue
- iOS share extension and App Intents need macOS and Xcode
- Native checks not done on a device: biometrics, screenshot blocking, the iOS app-switcher cover, QR scanning with the camera, push, the share sheet, saving the QRIS image, and taking the payment location from the device (`expo-location`, when-in-use permission only)
- Real providers: one-time codes (the dev provider accepts `123456`), push, production email (SES with SNS signature checks), and a key management service instead of development encryption keys
- Google and Apple sign-in need OAuth client IDs

**Needs real data or a product decision**
- **Bank and e-wallet formats.** Only DEMO notification templates, DEMO email senders and DEMO statement layouts exist. Real templates need real, consented samples (GAP-045); until then, real sources go through a low-confidence fallback reader and always wait in the Review Inbox, and real bank email is not accepted. `docs/capture-templates.md` lists the 48 samples to collect (BCA, Mandiri, BRI, BNI, GoPay, OVO, DANA, ShopeePay) plus a Gmail forwarding-confirmation email (Gmail forwarding cannot be confirmed until its sender is verified), the redaction rules and how a sample becomes a verified template. Scanned (image-only) PDF statements are not read
- **Split order.** The spec's §7 split algorithm and its Andi, Budi and Citra worked example are missing (GAP-002). The split engine uses the provisional order in ADR-033, so itemized splits cannot yet be checked against the official example
- **Missing spec sections.** `docs/SPEC.md` stops in the middle of F15. The rest of F15, F16 to F21, §7, §8.1, §8.3, §8.4, §11, §12 and §17 are missing (GAP-001). Guests (F21) were built from the parts of the spec and the plan that exist
- **Provisional choices.** Guests are not circle members, so they only see masked details; the payer can send their own details with "Bagikan info rekening". A bill whose payer has not chosen a paying account waits and is left out of debt simplification. The receipt AI engine (`RECEIPT_AI_PROVIDER`) and the older text-only LLM fallback (`LLM_PROVIDER`) are off by default; with no provider keys on this machine, the AI engine has only been tested against stubbed responses. Which provider to use in production is open under GAP-004

**Known MVP limits**
- Receipts: no document edge detection, glare check or pinch zoom, and HEIC photos are rejected
- Security: "Lupa PIN?" only lasts for the current app session, and unlocking needs the API (no offline unlock)
- Bills: "Ubah tagihan" still shows on cancelled bills (the edit screen then refuses)
- Feed: simplification events use generic wording in the circle feed
- Screen readers on the web do not announce the selected state of some chips and checkboxes
- POST routes answer 400 for an invalid body before checking the session

The per-stream notes in `docs/MVP-*.md` list the details, and `docs/PROGRESS.md` holds the build log.
