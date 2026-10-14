# Finly MVP build contract

Status: binding for the MVP build (product-owner decision, 2026-09-28). Written by the backend foundation stream.

**Scope.** This is the contract every MVP stream builds against: the stack and where it deviates from the ADRs, paths, conventions, cross-stream interfaces with exact signatures and payloads, stream ownership, and how to extend each registry. Where this file conflicts with the per-task process in `tasks/` or with production-only requirements, this file wins. Product requirements still come from `docs/SPEC.md`; read only the F-sections your stream covers.

## 1. MVP profile

- **Goal:** a working MVP of phases P1 to P5 in which every in-scope feature works end to end. MVP quality is fine; production hardening is not required. Keep code clean and simple.
- **Out of scope:** chat and messaging (use in-app notifications and the circle activity feed); "Bayar via Flip" and every payment handoff (participants copy the payer's shared bank details and mark paid); per-friend and per-bill payment-method grants (sharing is per circle only); separate Next.js web and admin apps (the Expo app runs on web too); AWS and infra, BullMQ/Valkey, OpenTelemetry, product analytics, security scanning; the iOS share extension and App Intents (need macOS/Xcode; document as deferred).
- **OCR and AI:** receipt photos are read by a hosted vision-language model when one is configured (`RECEIPT_AI_PROVIDER`, default `off`; ADR-076); otherwise by tesseract.js and rules, which also remain the fallback. Notification parsing uses rules and heuristics. An optional LLM extraction provider for OCR text may exist behind `LLM_PROVIDER` (default `off`). Never train or build models.
- **Tests:** only critical ones: money arithmetic and split allocation, ledger balance and postings, bill publish and settlement money flows, payment-method visibility, OTP/PIN limits, capture dedupe and parsers. Everything else relies on strict TypeScript, zod at boundaries and lint. Plus a Playwright smoke of the main journeys against Expo web.
- **Never invent external facts:** bank notification formats, email sender domains and package names not marked verified in `docs/research/VERIFIED_FACTS.md` stay out. Synthetic fixtures are labelled DEMO.
- **Security basics stay:** server-side authorization on every route and socket event; account numbers encrypted at rest and masked unless the viewer is the owner or an active member of a circle the method is shared with; step-up (PIN) before revealing full numbers or changing payment methods; no PII, amounts or raw captured text in logs.
- **Money:** integers in minor units with a currency code (IDR in sen: Rp 1 = 100); display whole rupiah "Rp 1.250.000"; every journal entry balances; corrections by reversal or adjustment, never by editing posted lines.
- **Copy:** Bahasa Indonesia by default, English available, with the SPEC §1 glossary (patungan, traktir, utang/piutang, rekening, struk).

## 2. Stack and deviations from the ADRs

| Area | MVP choice | Planned (ADR) | Why |
|---|---|---|---|
| Apps | One Expo app (`apps/mobile`) for Android, iOS and web; responsive from phones to desktop, and the web export can be hosted on Vercel (ADR-077) | Expo + Next.js web + Next.js admin (ADR-049) | One UI codebase overnight |
| API | Fastify 5 + `fastify-type-provider-zod` (zod 4) in `services/api` | NestJS 12 on Fastify (ADR-003) | Less ceremony, same HTTP layer |
| Runtime | Node 24 runs TypeScript source directly (type stripping); packages export `src/*.ts`, relative imports end in `.ts`, `erasableSyntaxOnly` (no enums, namespaces or parameter properties) | Build to `dist` | No build step for dev or tests |
| Database | PGlite (`@electric-sql/pglite`, PostgreSQL in WASM) through Drizzle 0.45; file-persisted at `services/api/.data/pglite`, in-memory for tests | PostgreSQL 18 + RLS (ADR-012) | No PostgreSQL server here. No RLS: authorization is in code |
| Migrations | None committed: the schema bootstraps from the TypeScript schema at start (section 6.2) | drizzle-kit SQL migrations | Many streams change the schema in parallel |
| Jobs | In-process scheduler (`services/api/src/jobs`) | BullMQ on Valkey (ADR-019) | No Redis here |
| Realtime | Socket.IO on the API server, single node, no adapter | Socket.IO + Redis streams adapter (ADR-018) | Single process |
| Files | Local disk `services/api/.data/files` + HMAC-signed expiring URLs | Private S3 + signed URLs | Local only |
| Encryption | AES-256-GCM field encryption and HMAC blind indexes with keys from env (dev defaults) | KMS envelope encryption (ADR-013) | Local only |
| OCR | A hosted vision model when configured (ADR-076), else tesseract.js (receipts stream) | ML service (ADR-032) | No model work in the MVP; providers are called over HTTPS |
| Money in code/JSON | JavaScript safe integers (`number`) in minor units, JSON `amountMinor: number` | bigint + dinero.js, JSON strings (ADR-006) | Rp 90 trillion headroom is enough; simpler everywhere. Intermediate products use bigint inside `@finly/domain` |
| API contract | Shared zod schemas in `@finly/validation`; no OpenAPI generation | OpenAPI 3.1 + generated client (ADR-015) | The client imports the same schemas |
| Concurrency | `expectedVersion` fields (bills) and `version` columns | ETag / If-Match (ADR-014) | Simpler for the client |
| Report aggregates | None: balances are sums of posted journal lines | `ledger_daily_aggregates` (ADR-010) | Small data |
| OTP | Dev provider only: every code is `DEV_OTP_CODE` (default `123456`) and is returned as `devCode` | WhatsApp/SMS provider (ADR-045) | No provider account |
| Push | In-app notification rows + Socket.IO; push provider interface with a no-op dev provider | FCM/APNs/Web Push (ADR-041) | No credentials |
| Flags | Env variables | Unleash (ADR-048) | Local only |

## 3. Repository layout

```text
packages/domain       @finly/domain      pure TS: money, allocation, split engine, settlement plans, ledger posting builders, ids, categories, time
packages/validation   @finly/validation  zod DTOs shared by API and app (auth, bills, captures, circles, OCR, notifications, enums)
packages/db           @finly/db          Drizzle schema (area files), PGlite runtime, schema bootstrap, reference data, test DB template
services/api          @finly/api         Fastify API + Socket.IO + jobs + seeds
apps/mobile           @finly/mobile      Expo app (mobile foundation stream; app contract in docs/MVP-app.md)
packages/i18n, packages/design-tokens, packages/api-client   (mobile foundation stream)
tooling/tsconfig      @finly/tsconfig    strict tsconfig presets
```

Boundaries: `@finly/domain` has no dependencies and no I/O. The app never imports `@finly/db` or `services/api`. `@finly/validation` may import `@finly/domain`.

## 4. Commands and ports

| Command (repo root) | What it does |
|---|---|
| `pnpm install` | Install. New dependencies need a line in the stream's final report (licence, why) |
| `pnpm dev` | Every package's `dev` script: API on http://localhost:4000 (watch mode) plus the Expo app on web at http://localhost:8081 (`CI=1` for no prompts). App commands, layout and conventions: `docs/MVP-app.md` |
| `pnpm seed` | Runs every seed step on the dev database. Stop `pnpm dev` first (PGlite allows one process; a lock file refuses a second one) |
| `pnpm --filter @finly/api db:reset` | Deletes the dev database and stored files, recreates, seeds |
| `pnpm test` | All tests (turbo, 2 packages at a time; vitest `--maxWorkers=2`) |
| `pnpm typecheck` | `tsc --noEmit` in every package |
| `pnpm --filter <package> test` | One package's tests |

Ports: API and Socket.IO 4000 (`PORT`); Expo web 8081 (Metro default). In development the API runs every seed step at each start (`SEED_ON_START`, default true; steps are idempotent, and a failing step is logged and skipped), so DEMO data from newly merged streams appears without `pnpm seed`.

Memory is tight on the build machine: run vitest with `--maxWorkers=2`, never several heavy commands at once, and stop any server you start (kill it by PID).

### Configuration (`services/api/src/config.ts`)

| Variable | Default | Notes |
|---|---|---|
| `PORT`, `HOST` | `4000`, `0.0.0.0` | |
| `LOG_LEVEL` | `info` in production, `debug` elsewhere | `fatal`, `error`, `warn`, `info`, `debug`, `trace` or `silent` (`docs/operations/logging.md`) |
| `TRUST_PROXY` | `false` | Proxies trusted for `X-Forwarded-For`: `false`, `true`, or comma-separated addresses and CIDR ranges |
| `TRUST_CF_CONNECTING_IP` | `false` | Take the client address from `CF-Connecting-IP`; only when Cloudflare is the only way in (`docs/operations/deployment.md`) |
| `FINLY_DATA_DIR` | `services/api/.data` | `pglite/` database and `files/` storage (git-ignored) |
| `FINLY_JWT_SECRET`, `FINLY_ENCRYPTION_KEY` (base64, 32 bytes), `FINLY_BLIND_INDEX_KEY`, `FINLY_FILE_URL_SECRET` | dev values | Production refuses the dev values |
| `ACCESS_TOKEN_TTL_SECONDS`, `REFRESH_TOKEN_TTL_DAYS` | `900`, `60` | |
| `OTP_PROVIDER`, `DEV_OTP_CODE` | `dev`, `123456` | |
| `CORS_ORIGINS` | `*` | Comma-separated in production |
| `PUBLIC_API_URL` | `http://localhost:4000` | Base of signed file URLs |
| `PUBLIC_APP_URL` | `http://localhost:8081` | Base of invite `/i/<token>` and guest `/g/<token>` links |
| `SEED_ON_START`, `DB_RESET_ON_DESTRUCTIVE_CHANGE` | `true`, `true` | Dev only |
| `INBOUND_EMAIL_DOMAIN` | `inbound.finly.local` | Per-user forwarding addresses (capture-channels) |
| `LLM_PROVIDER`, `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL` | `off` | Optional extraction fallback; off by default |
| `RECEIPT_AI_PROVIDER`, `RECEIPT_AI_API_KEY`, `RECEIPT_AI_MODEL`, `RECEIPT_AI_BASE_URL`, `RECEIPT_AI_EFFORT`, `RECEIPT_AI_ESCALATION_MODEL`, `RECEIPT_AI_EXTRA_BODY`, `RECEIPT_AI_TIMEOUT_MS` | `off`; timeout `90000` | Receipt photos read by a hosted vision model (`gemini`, default model `gemini-3.7-flash`; `anthropic`, `claude-opus-5-5`; `openai-compatible`, model and base URL required). When on it is the primary engine and tesseract + rules the fallback; photos go to the provider. `docs/MVP-receipts.md` "AI engine" |

Add a variable by extending the zod `Env` object in `config.ts` with a default; read it with `config().NAME` from `core/context.ts`. List it in `globalPassThroughEnv` in `turbo.json` too, or `pnpm dev` drops it.

### DEMO data (seeded, synthetic)

| User | Sign in with | Accounts (opening balance) |
|---|---|---|
| Andi (`andi`) | phone `081100000001` or `andi@example.com` | BCA Rp 5.000.000, GoPay Rp 500.000, Tunai Rp 300.000 |
| Budi (`budi`) | `081100000002` / `budi@example.com` | BCA Rp 3.000.000, GoPay Rp 250.000, Tunai Rp 200.000 |
| Citra (`citra`) | `081100000003` / `citra@example.com` | Mandiri Rp 4.000.000, DANA Rp 150.000, Tunai Rp 100.000 |
| Dewi (`dewi`) | `081100000004` / `dewi@example.com` | BRI Rp 2.000.000, Tunai Rp 100.000 |

OTP code `123456` for everyone (dev provider); PIN `123456` (seeded in `pin_credentials` with `hashPin`). Andi, Budi and Citra are friends and members of the circle "Nongkrong DEMO" (Andi owner). Dewi is not a friend or member (use her to test requests and invites). Andi shares "BCA utama" (DEMO number `1234567890`) and Budi "GoPay" (`081100000002`) with the circle. Fixtures: `services/api/src/seed/demo-data.ts`.

## 5. Conventions

- **Ids:** UUIDv7 from `newId()` (`@finly/domain`). Clients may create ids (bill items, participants, capture `clientId`); the server validates them as UUIDs. `newId()` needs `crypto.getRandomValues`: React Native needs a polyfill (for example `expo-crypto` or `react-native-get-random-values`) imported before `@finly/domain` is used
- **Money:** `amountMinor: number` (integer sen) plus `currency: 'IDR'`. User-entered and bill amounts are whole rupiah (divisible by 100; `WholeRupiahMinor` in `@finly/validation`). Captured amounts may carry sen. Parse with `parseRupiah("50rb")`, format with `formatRupiah(n)`, copy with `copyableRupiah(n)`, allocate with `allocateLargestRemainder(total, weights, unit)`. Never use floats for money
- **Time:** instants as ISO 8601 strings in JSON and `timestamptz` in the database (rows hold `Date` objects: convert with `.toISOString()` before returning, or the response schema fails with a 500); local days with `localDay(instant, tz)`; quiet hours with `isQuietHours(instant, tz)` (21:00 to 08:00)
- **JSON:** camelCase. Lists return `{ items, nextCursor }` with opaque cursors (`encodeCursor`/`decodeCursor` in `core/pagination.ts`) and `?cursor=&limit=` (`PageQuery`)
- **Errors:** `application/problem+json`: `{ type: "/problems/<code>", title, status, code, detail?, traceId }`, where `traceId` is the request id that the `x-request-id` header also carries, plus `errors: [{ path, code, message }]` for `400 validation_failed`. Throw `errors.notFound('bill_not_found')` and friends from `core/errors.ts` with a code from `PROBLEM_CODE` in `@finly/validation`; codes are stable snake_case. Never put amounts, names, account numbers or captured text in an error. Common codes: `unauthenticated` (401), `forbidden`, `step_up_required` (403), `security_locked` (423), `not_found`/`<thing>_not_found`, `validation_failed`, `version_conflict` (409), `rate_limited`/`otp_*` (429), `idempotency_key_reused` (422), `request_in_progress` (409, with `Retry-After`)
- **Authorization:** every route has `preHandler: requireAuth` unless deliberately public (health, OTP, refresh, signed file content, guest and invite previews by token). Check ownership or membership on every read and write; answer 404 (not 403) for resources the viewer may not know exist
- **Idempotency:** clients send `Idempotency-Key` on POST/PUT/PATCH/DELETE; the API stores and replays automatically. Server-side ledger postings are additionally idempotent by their deterministic keys
- **Logs:** Fastify logs route patterns, status and timing only. Log ids and error codes, never bodies, amounts, names, phone numbers, account numbers or captured text. Use `request.log` in routes and `log()` from `core/context.ts` elsewhere
- **Copy:** Bahasa Indonesia first; notification titles and bodies in Bahasa Indonesia; no account numbers or balances in notification text
- **Commits:** conventional commits with a body saying what was built and how it was verified, and no AI attribution trailer (`AGENTS.md`, PRs, reviews and commits)

## 6. Database

### 6.1 Schema areas (`packages/db/src/schema`)

One file per area, re-exported by `schema/index.ts`. Every MVP table already exists; streams extend them.

| File | Tables |
|---|---|
| `identity.ts` | `users` (profile fields, `phone`, `phoneBlindIndex`, `email`, `privacy` JSON, `isDemo`), `devices`, `sessions`, `otp_challenges`, `pin_credentials`, `security_locks`, `consent_records`, `onboarding_states`, `user_settings` |
| `social.ts` | `friendships` (one row per pair: `pairKey = friendshipPairKey(a, b)`), `blocks`, `abuse_reports`, `friend_invite_links` |
| `circles.ts` | `circles` (`settings` JSON = `CircleSettings`), `circle_members` (role, status active/pending/left/removed), `circle_invites`, `debt_simplifications` |
| `notifications.ts` | `notifications`, `notification_preferences`, `activities` (circle feed) |
| `files.ts` | `files` |
| `ledger.ts` | `categories` (defaults have `ownerUserId` NULL), `counterparties`, `ledger_accounts`, `journal_entries`, `journal_lines`, `category_rules`, `merchants` |
| `payments.ts` | `registry_entries` (banks and e-wallets), `payment_methods` (`accountNumberEnc`, `accountNumberBlindIndex`, `accountLast4`, `version`, `detailsChangedAt`), `payment_method_circle_shares`, `payment_method_change_logs`, `payment_method_acknowledgements`, `payment_method_reveal_logs` |
| `bills.ts` | `bills`, `bill_items`, `bill_charges`, `bill_discounts`, `bill_participants`, `item_assignments`, `bill_payers`, `bill_shares`, `obligations`, `settlements`, `bill_versions`, `bill_events`, `bill_disputes`, `guest_access_tokens`, `obligation_nudges` |
| `receipts.ts` | `ocr_jobs`, `receipt_extractions` |
| `capture.ts` | `capture_sources`, `capture_events`, `dedupe_groups`, `capture_candidates`, `capture_links`, `account_mappings`, `auto_confirm_rules`, `capture_channel_states`, `inbound_addresses`, `email_forwarding_setups`, `import_jobs` |
| `platform.ts` | `idempotency_keys`, `job_runs` |

**Extending the schema.** Add columns or tables in your area's file (or add a new area file and one `export * from './<area>.ts';` line at the end of `schema/index.ts`). Changes must be **additive**: never rename or remove a column another stream may use. Use the helpers in `_columns.ts` (`pk()`, `createdAt()`, `updatedAt()`, `ts(name)`, `minor(name)` for money, `version()`). Enum-like columns are `text(...).$type<Union>()`. Keep foreign keys within reason (cross-area cycles are fine because references are lazy).

### 6.2 Bootstrap without migration files

`openDatabase()` (dev) and `openTestDatabase()` (tests) call `bootstrapSchema`, which uses `drizzle-kit/api` to snapshot the TypeScript schema and compare it with the snapshot stored in the `_finly_schema` table:

- empty database: creates everything;
- same snapshot: nothing;
- additive change: applies the generated DDL automatically at the next start;
- a table or column was removed or renamed: the dev database is wiped and recreated, then re-seeded (`DB_RESET_ON_DESTRUCTIVE_CHANGE`), because drizzle-kit would ask interactively about renames.

After every bootstrap `packages/db/src/sql.ts` (re)installs the ledger triggers: each journal entry's lines must sum to zero per currency at commit (deferred constraint trigger), journal lines are immutable (no UPDATE or DELETE), line amounts are never zero, and a line's owner and currency match its account's.

### 6.3 PGlite rules

- PGlite is one connection. **Inside `db.transaction(async (tx) => …)` use only `tx`** and pass it to core services (`postEntry(tx, …)`, `notify(ids, p, { tx })`, `activity(id, a, { tx })`, `inTx(tx, …)`). Touching `db` inside the callback would wait for the transaction forever; `core/db.ts` throws "db.… was used inside db.transaction()" instead. Do not start fire-and-forget work inside a transaction that later uses `db`.
- Never keep a transaction open across slow work (OCR, file I/O, network): it blocks every other request.
- Access the database with `import { db, inTx } from '../../core/db.ts'` (a live proxy; safe to import at module load).
- `bigint` money columns use `mode: 'number'`; timestamps are `Date` objects in rows.
- PostgreSQL error codes: `pgErrorCode(err)` / `isUniqueViolation(err)` from `core/errors.ts` (drizzle wraps driver errors).

### 6.4 Reference data

`seedReferenceData(db)` (`packages/db/src/reference-data.ts`, run by the core seed and baked into the test template):
- default categories from `DEFAULT_CATEGORIES` in `@finly/domain` (codes such as `makan_di_luar`, `kopi_jajan`, `sosial_traktiran`, `biaya_bank_admin`, `lainnya`, income `gaji` … `pemasukan_lainnya`, system `transfer_antar_akun`, `utang_piutang`, `penyesuaian_saldo`); `defaultCategoryId(db, code)`;
- bank and e-wallet registry (`registry_entries`): names and aliases only, `biCode` and `flipCode` NULL (fact bank-codes-source);
- capture sources (`capture_sources`) with the verified Android packages from VERIFIED_FACTS (`bca_mobile` `com.bca`, `mybca`, `livin`, `brimo`, `bni` (2 packages), `bsi` (2), `jago` `com.jago.digitalBanking` (case-sensitive), `seabank`, `blu`, `octo`, `permata` `net.myinfosys.PermataMobileX`, `gopay`, `ovo`, `dana`, `shopeepay` (2), `linkaja`) and **no** email sender domains (none verified).

## 7. API foundation (`services/api/src`)

### 7.1 Routes the foundation serves (do not register them again: a duplicate route crashes the server)

| Route | Auth | Body / result |
|---|---|---|
| `GET /health` | public | `{ status: 'ok', version }`, the root `package.json` version; `503 unavailable` when the database does not answer |
| `POST /v1/auth/otp/request` | public | `{ channel: 'phone'\|'email', destination }` → `{ requestId, expiresAt, resendAvailableAt, devCode? }` |
| `POST /v1/auth/otp/verify` | public | `{ requestId, code, device: { installationId, platform: 'ios'\|'android'\|'web', name } }` → `{ accessToken, refreshToken, user: { id, displayName, username, locale, timezone, onboardingCompleted } }` (creates the user on first sign-in) |
| `POST /v1/auth/refresh` | public | `{ refreshToken }` → `{ accessToken, refreshToken }` (rotation; see 7.3) |
| `POST /v1/auth/logout` | auth | → `{ ok: true }` (revokes the session) |
| `GET /v1/me` | auth | `MeResponse`: AuthUser + `phone`, `email`, `avatarFileId`, `hasPin`, `createdAt` |
| `PATCH /v1/me` | auth | `UpdateMeInput` (`displayName`, `username`, `locale`, `timezone`, `avatarFileId`, `onboardingCompleted`) → `MeResponse`; `409 username_taken` |
| `GET /v1/usernames/:username/availability` | auth | `{ username, available, reason?: 'taken'\|'reserved'\|'invalid' }` |
| `GET /v1/notifications` | auth | `?cursor&limit` → `{ items: [{ id, type, title, body, data, readAt, createdAt }], unreadCount, nextCursor }` |
| `POST /v1/notifications/:id/read`, `POST /v1/notifications/read-all` | auth | `{ ok: true }` |
| `GET /v1/notification-preferences`, `PUT /v1/notification-preferences` | auth | `{ category, inApp, push }` (category = type prefix, for example `bill`) |
| `POST /v1/files` | auth | multipart: field `purpose` (`receipt`\|`proof`\|`qris`\|`avatar`\|`circle_photo`\|`import`\|`capture`\|`other`) **before** field `file` → `201 { id, purpose, mime, sizeBytes, sha256, createdAt, url }` (10 MB; jpeg, png, webp, heic, pdf, csv, txt) |
| `GET /v1/files/:id` | auth, owner | file info with a fresh signed `url` |
| `GET /v1/files/:id/content?exp&sig` | signature | the bytes (the signed URL is the capability) |
| `GET /v1/registry/banks` | auth | `{ items: [{ id, code, kind: 'bank'\|'ewallet', name, shortName, aliases }] }` |
| `GET /v1/categories` | auth | `{ items: [{ id, code, kind, nameId, nameEn, parentId, icon, color, isDefault }] }` (defaults + the user's own) |

### 7.2 Adding a route module

1. Create `services/api/src/modules/<name>/index.ts`:

```ts
import { z } from 'zod';
import { IdParams } from '@finly/validation';
import { authOf, requireAuth } from '../../core/auth.ts';
import { db } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { defineModule } from '../../core/module.ts';

export default defineModule({
  name: 'widgets',
  routes(app) {
    app.get('/v1/widgets/:id', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: Widget } } }, async (request) => {
      const { userId } = authOf(request);
      // ...load, authorize, return a plain object matching Widget
    });
  },
  socket(socket) {
    // optional: socket.on('widget:ping', ...), authorizing every event with socket.data.auth.userId
  },
});
```

2. Append one line to `services/api/src/modules/index.ts`: `(await import('./widgets/index.ts')).default,`. Never reorder the others.

Schemas: request and response schemas are zod types (`schema: { body, params, querystring, response }`). Response schemas must be plain (no `.transform`); they also strip unknown fields, which keeps private columns out of responses. A literal colon in a path is written `::` in Fastify: **`POST /v1/captures:batch` is registered as `'/v1/captures::batch'`**.

Tests: `services/api/src/test/helpers.ts`: `const t = await createTestApp()` (own in-memory database), `t.createUser()`, `t.createAccount(userId)`, `t.stepUpHeaders(user)`, `t.app.inject(...)`, `t.close()`. Only critical tests (section 1).

### 7.3 Auth, sessions and step-up (`core/auth.ts`)

- Access token: HS256 JWT (`typ: access`, `sub` user id, `sid` session id), 15 minutes, header `Authorization: Bearer <access>`. A global hook validates it against the session row on every request and sets `request.auth = { userId, sessionId, deviceId }`; `requireAuth` answers `401 unauthorized` when it is missing. `authOf(request)` returns it.
- Refresh token: 256-bit opaque, stored as SHA-256, rotated on every `POST /v1/auth/refresh`. Presenting the previous token within 60 s of a rotation answers `409 refresh_race` (a concurrent refresh already rotated it: keep the newer pair); later it answers `401 refresh_token_reused` and revokes the session. **Clients single-flight refreshes.** Other failures: `401 invalid_refresh_token`, `401 session_expired`.
- OTP rules (F9, tested): 6 digits; 5-minute expiry (`400 otp_expired`); wrong code `400 otp_invalid`; the 5th wrong code locks the challenge (`429 otp_attempts_exceeded`); resend backoff 30 s, 60 s, then 5 min between requests to one destination within an hour (`429 otp_resend_too_soon` + `Retry-After`); 10 requests per destination per day (`429 otp_daily_limit`); 30 per IP per hour (`429 otp_ip_limit`). Phone numbers are normalized to E.164 (`normalizePhone`), emails lowercased.
- Step-up: `POST /v1/auth/step-up { pin } → { stepUpToken, expiresAt }` is implemented by the **identity** stream: verify the PIN with `verifyPin(pin, pin_credentials.pinHash)` and then call `issueStepUpToken(userId, sessionId)`. The foundation guard `requireStepUp` (use after `requireAuth`) reads header `X-Step-Up-Token`, which must be at most 5 minutes old and bound to the same user and session, else `403 step_up_required`. Required before revealing full account numbers and adding, changing or deleting payment methods (and export, contact changes).
- `isSecurityLocked(userId)` (`core/security-lock.ts`): foundation stub returns false; identity implements the 24-hour lock (rows in `security_locks`). Payment-method changes answer `423 security_locked` when true.
- PIN helpers (`core/crypto.ts`): `hashPin(pin)` → `"scrypt.<salt>.<hash>"`, `verifyPin(pin, stored)`. Sessions: `createSession(tx, userId, device)`, `revokeSession(sessionId)`, `revokeAllSessions(tx, userId, reason)` (for example after 10 wrong PINs).

### 7.4 Core services (`services/api/src/core`)

| Module | Exports (signatures) |
|---|---|
| `db.ts` | `db` (Drizzle over PGlite), `inTx<T>(executor: DbOrTx \| undefined, fn: (tx) => Promise<T>)`, types `Db`, `Tx`, `DbOrTx` |
| `context.ts` | `config(): Config`, `log(): Logger` |
| `errors.ts` | `AppError(status, code, detail?)`, `errors.badRequest/unauthorized/forbidden/notFound/conflict/gone/unprocessable/locked/tooMany(code, …)`, `sendProblem(reply, status, code)`, `pgErrorCode(err)`, `isUniqueViolation(err)` |
| `auth.ts` | `requireAuth`, `requireStepUp`, `authOf(req)`, `issueStepUpToken(userId, sessionId)`, `createSession`, `revokeSession`, `revokeAllSessions`, `upsertDevice` |
| `access.ts` | `circleRole(userId, circleId, tx?)`, `isActiveCircleMember`, `assertCircleMember` (404 `circle_not_found`), `canAccessBill(userId, billId, tx?)` (creator, participant or active circle member), `areFriends(a, b)`, `isBlockedEitherWay(a, b)` |
| `users.ts` | `publicProfiles(ids, tx?) → Map<id, { id, displayName, username, avatarUrl }>`, `toPublicProfile(row)`: the only shape of another user's data (never phone, email or balances) |
| `payment-visibility.ts` | `visiblePaymentMethods(viewerId, ownerUserId, { circleId? })`, `canRevealPaymentMethod(viewerId, methodId)`, `revealPaymentMethod(viewerId, methodId, context?)`, `holderInitials(name)` (section 8) |
| `notify.ts` | `notify(userIds: string[], { type, title, body, data? }, { tx?, noPush? }?)`: inserts a `notifications` row per user (respecting `notification_preferences` by type prefix), emits `notification:new` to `user:<id>`, and calls the push provider (dev: no-op) |
| `activity.ts` | `activity(circleId, { type, actorId?, data? }, { tx? }?)`: feed row + `activity:new` to `circle:<id>`; `listActivity(circleId, { cursor, limit })` (check membership first) |
| `files.ts` | `saveFile({ ownerUserId, purpose, mime, data: Buffer, tx? })`, `getFile(id)`, `readFileContent(id)`, `signedFileUrl(id, ttlSeconds = 600)` (authorize first; the URL is the capability), `verifyFileSignature` |
| `crypto.ts` | `encryptField(plaintext, context?)`, `decryptField(ciphertext, context?)`, `encryptAccountNumber(paymentMethodId, number)`, `decryptAccountNumber(paymentMethodId, enc)`, `blindIndex(value, purpose)` (HMAC; purposes in use: `phone`, `account_number`), `randomToken()`, `hashToken(token)`, `safeEqual`, `hashPin`, `verifyPin`, `maskLast4(number)` → `"•••• 4821"` |
| `ledger.ts` | `postEntry(tx \| undefined, draft: EntryDraft) → { entryId, created }`, `postEntries(tx, drafts)`, `reverseEntry(tx, ownerUserId, entryId, { description?, source? }?)`, `resolveAccountRef(tx, ownerUserId, ref, currency)`, `ensureCounterparty(tx, ownerUserId, ref)`, `ensureCategoryAccount`, `ensureOpeningBalanceAccount`, `findCategory(tx, ownerUserId, { categoryId? , categoryCode? })`, `entryLines(tx, entryId)`, `accountBalance(tx, accountId)`, `accountBalances(tx, ownerUserId) → Map`, `counterpartyBalances(tx, ownerUserId) → [{ counterpartyId, linkedUserId, name, receivableMinor, payableMinor }]` |
| `realtime.ts` | `emitToUser(userId, event, payload)`, `emitToCircle(circleId, …)`, `emitToBill(billId, …)`, `invalidate({ userIds?, circleId?, billId? }, keys: string[][])` (sends `invalidate { keys }`), `registerRoomAuthorizer(kind, (userId, id) => Promise<boolean>)` |
| `scheduler.ts` | `scheduler.every(name, ms, fn)`, `scheduler.runNow(name)` (use the jobs registry instead of calling `every` directly) |
| `idempotency.ts` | automatic for every mutating request with `Idempotency-Key` |
| `pagination.ts` | `encodeCursor(time, id)`, `decodeCursor(cursor)` |
| `categorize.ts` | **stub, money stream implements:** `predictCategory({ userId, merchant?, description?, amount?, direction: 'out'\|'in' }) → Promise<{ categoryId, categoryCode, confidence, source: 'rule'\|'history'\|'directory'\|'default' }>` (stub: "Lainnya" / "Lainnya" income, confidence 0) |
| `settlement-match.ts` | **stub, settlement stream implements:** `suggestSettlementMatch(userId, { amountMinor, currency, occurredAt, counterpartyName?, captureCandidateId? }) → Promise<{ obligationId, debtorUserId, confidence } \| null>` (stub: null) |
| `security-lock.ts` | **implemented (identity stream, `docs/MVP-identity.md`):** `isSecurityLocked(userId) → Promise<boolean>` (24 hours after a phone or email change), `activeSecurityLock`, `startSecurityLock` |

A stream that implements a stub replaces the function body in place and keeps the signature.

### 7.5 Ledger postings

Posting rules are pure builders in `@finly/domain` (`ledger.ts`); persist them with `postEntry`. Accounts are symbolic (`AccountRef`) and resolved per owner, creating receivable, payable, category and opening-balance accounts on first use:

```ts
type CounterpartyRef = { userId: string; name?: string | null } | { guestParticipantId: string; name: string };
type AccountRef =
  | { kind: 'account'; accountId: string }        // an existing ledger account of the owner (bank, e-wallet, cash…)
  | { kind: 'category'; categoryCode: string } | { kind: 'category'; categoryId: string }
  | { kind: 'receivable'; counterparty: CounterpartyRef } | { kind: 'payable'; counterparty: CounterpartyRef }
  | { kind: 'opening_balance' } | { kind: 'balance_adjustment' };
```

| F8 / F10 event | Builder | Idempotency key |
|---|---|---|
| Bill published, payer or participant (rows 1, 2, 10) | `billPublishedEntry({ userId, bill: BillRef, expenseMinor, paid?, receivables?, payables?, expenseAccount? })` | `bill.published:<bill>:<version>:<user>` |
| Participant pays (row 3) | `participantPaysEntry({ userId, creditor, sourceAccountId, amountMinor, feeMinor?, currency, settlementId, obligationId, billId?, occurredAt })` | `settlement.marked:<settlement>:1:<user>` |
| Payment received (row 4) | `paymentReceivedEntry({ userId, debtor, receivingAccountId, amountMinor, … })` | `settlement.confirmed:<settlement>:1:<user>` |
| Confirmed before marked (row 4a, pending review) | `participantConfirmedEntry(...)` | `settlement.confirmed:<settlement>:1:<user>` |
| Traktir, payer (row 5) | `traktirPayerEntry({ userId, debtor, amountMinor, currency, obligationId, billId?, occurredAt })` | `obligation.forgiven:<obligation>:1:<user>` |
| Traktir, participant (row 6) | `traktirParticipantEntry({ userId, creditor, creditorName, amountMinor, currency, obligationId, billOccurredAt, shareExpenseAccount, adjustsEntryId? })` ("Ditraktir Andi") | same |
| Bill edited (row 7) | `billAdjustmentEntry({ userId, bill, before, after })` → only the differences, or null | `bill.edited:<bill>:<version>:<user>` |
| Void / delete (row 8) | `reverseEntry(tx, ownerUserId, entryId)` (uses `reversalEntry`) | `entry.reversed:<entry>:1:<user>` |
| Simplification, void refunds | `reclassificationEntry({ userId, lines, occurredAt, description, idempotencyKey })` | caller's |
| Expense / income / transfer / opening balance / Sesuaikan / refund / recategorize | `expenseEntry`, `incomeEntry`, `transferEntry`, `openingBalanceEntry`, `balanceAdjustmentEntry`, `refundEntry`, `recategorizeEntry` | client key or `account.opening:<account>:1:<user>` |

Rules: every entry of one business event (for example all participants' entries of a publish) is posted in **one transaction** (`db.transaction(async (tx) => { await postEntries(tx, drafts); … })`). Guests have no ledger (only the payer's `receivable` against `{ guestParticipantId, name }`). Receivables and payables are never income or spending. The expense of a bill uses the bill's `categoryCode` (default `makan_di_luar`). Balances: sums of lines of entries with `posted_at` set; `pending_review` entries do not count until posted.

Split and settlement math (`@finly/domain`): `computeSplit(input)` (provisional ADR-033 order; returns `shares[]` with the "kenapa segini?" breakdown and blocking `issues` such as `unassigned_items`, `custom_sum_mismatch`, and non-blocking `total_mismatch`, `pb1_rate_high`), `billSettlementPlan(shares, payers)` (obligations; single payer = everyone owes the payer), `simplifyDebts(obligations)`, `pairwiseNet(obligations)` ("Lunasi semua"), `billDraftToSplitInput(draft)` (`@finly/validation`).

### 7.6 Realtime (Socket.IO)

- Connect to the API origin with `path: '/socket.io'` and `auth: { token: <accessToken> }`; bad tokens fail with `connect_error` "unauthenticated". Reconnect with the new token after a refresh
- Every socket joins `user:<userId>`. Join `circle:<id>` or `bill:<id>` with `socket.emitWithAck('subscribe', { room })` → `{ ok: true }` or `{ ok: false, error: 'forbidden' | 'invalid_room' }`; leave with `unsubscribe`. Circle rooms need active membership; bill rooms need `canAccessBill`. A stream adds a room kind with `registerRoomAuthorizer`
- Server events (`REALTIME_EVENTS` in `@finly/validation`): `notification:new` (a notification item), `activity:new` (an activity item), `bill:updated` `{ billId, version }`, `obligation:updated` `{ obligationId, billId, status }`, `circle:updated` `{ circleId }`, `capture:created` `{ candidateId }`, `invalidate` `{ keys: string[][] }` (TanStack Query keys to refetch). Payloads are small; clients refetch through REST. Never send full account numbers or captured text over sockets

### 7.7 Jobs and seeds

- Job: `services/api/src/jobs/<name>.ts` default-exports `defineJob({ name, everyMs, run })`; append `(await import('./<name>.ts')).default,` to `jobs/index.ts`. Jobs run in the API process after start (not in tests); keep each run short and idempotent (for example reminders on day 1, 3 and 7 outside quiet hours, OCR queue, raw-capture retention).
- Seed step: `services/api/src/seed/<name>.ts` default-exports `defineSeed({ name, run })`; append one line to `seed/index.ts`. Steps run in order after `core` (which creates the DEMO users, circle and payment methods) and must be idempotent; label data DEMO. Look up DEMO users by `users.username` (`andi`, `budi`, `citra`, `dewi`).

## 8. Cross-stream contracts

| Contract | Where | Owner |
|---|---|---|
| Step-up `POST /v1/auth/step-up { pin } → { stepUpToken, expiresAt }`; header `X-Step-Up-Token`, 5 minutes | route: identity; guard `requireStepUp`: foundation; app hook `useStepUp()` in `apps/mobile/src/features/identity/useStepUp.ts` (foundation stub: PIN modal calling the endpoint; identity finishes it) | identity |
| `isSecurityLocked(userId)` | `services/api/src/core/security-lock.ts` | identity |
| `predictCategory(...)` | `services/api/src/core/categorize.ts` | money |
| `suggestSettlementMatch(userId, credit)` | `services/api/src/core/settlement-match.ts` | settlement |
| Accounts `GET/POST /v1/accounts` (tables `ledger_accounts`, journal from the foundation) | money module | money |
| Bill draft `PUT /v1/bills/:id/draft` with body `BillDraftInput` (`packages/validation/src/bills.ts`): the whole draft is replaced; `expectedVersion` → `409 version_conflict` when stale. Creating: `POST /v1/bills` (returns `{ id, version }`) | bills module | bills (receipts calls it) |
| OCR `POST /v1/ocr/text` (multipart field `image`) → `OcrTextResult { fullText, lines: [{ text, bbox: { x, y, w, h }, confidence }] }` (`packages/validation/src/ocr.ts`) | receipts module | receipts (settlement proof and capture-channels call it) |
| Capture `POST /v1/captures:batch` (register `'/v1/captures::batch'`) with `CaptureBatchInput { candidates: CaptureCandidateInput[] }` → `CaptureBatchResult { results: [{ clientId, candidateId, status: 'created'\|'merged'\|'duplicate'\|'rejected', dedupeGroupId?, reason? }] }` (`packages/validation/src/captures.ts`) | capture-core module | capture-core (capture-channels calls it) |
| Circle settings `CircleSettings { defaultSplitMode, roundingUnit, whoCanCreateBills, selfClaimDefault, reminderDays, simplifyDebts }` with defaults (`packages/validation/src/circles.ts`) | `circles.settings` JSON | social (circles) |
| Payment-method visibility: full number only to the owner or an active member of a circle the method is shared with (`payment_method_circle_shares`, not revoked) in which the owner is also active, after step-up; everyone else gets masked values (`BCA •••• 4821`, holder initials) or nothing | rule: `services/api/src/core/payment-visibility.ts` (foundation, tested); routes: payment-methods module | payment-methods (bills and settlement call the core functions) |
| Notifications and feed | `notify(...)`, `activity(...)` | foundation |

Payment-method visibility functions (`core/payment-visibility.ts`), used by every stream that shows another user's method: `visiblePaymentMethods(viewerId, ownerUserId, { circleId? }) → MaskedPaymentMethod[]` (`{ id, ownerUserId, kind, providerCode, providerName, label, holderName (initials unless owner), last4, masked, version, detailsChangedAt, sharedInCircleIds, isDefault }`), `canRevealPaymentMethod(viewerId, methodId)`, and `revealPaymentMethod(viewerId, methodId, context?)` → masked fields plus `accountNumber` and full `holderName` (404 `payment_method_not_found` when not allowed; logs the reveal without the number). The reveal route must use `requireAuth` and `requireStepUp`. Bills outside a circle show no payer methods (the payer can use "Bagikan info rekening" to send their own details). The payment-methods stream may extend these functions but keeps their signatures.

## 9. Stream ownership

Each stream owns its module folder(s), its schema area(s), its app screens and its i18n namespace. Touch other streams' files only through the registries and contracts above.

| Stream | Scope (SPEC) | API modules | Schema | App routes |
|---|---|---|---|---|
| foundation-api (this) | domain, validation, db, API core, auth, notifications, files, registry, seeds | `health`, `auth`, `me`, `notifications`, `files`, `registry` | all areas (initial) | - |
| foundation-mobile | Expo app shell, navigation, auth screens, design tokens, i18n, api-client | - | - | `/onboarding` (sign-in part), `/lock`, `(tabs)` shells, `/notifications` shell |
| identity | F9: profile and username onboarding, PIN and biometrics, app lock, step-up, devices, 24-hour lock, consents, privacy mode | `identity` (`/v1/auth/step-up`, `/v1/me/pin`, `/v1/onboarding`, `/v1/devices`, `/v1/consents`, contact change) | `identity.ts` | `/onboarding`, `/lock`, Akun security sections |
| money | F10, F11 (P1): accounts, opening balances, manual transactions, transfers, edit/delete by reversal, refunds, categories CRUD and rules, prediction, Beranda summary | `accounts`, `transactions`, `categories` (not `GET /v1/categories`) | `ledger.ts` | `(tabs)/beranda` widgets, `(tabs)/transaksi`, `/accounts/*` |
| social | F2 friends (no chat), F7 circles: requests, username/QR/invite links, blocks and reports, privacy; circles, members, roles, invites, settings, activity feed, archive | `friends`, `circles` | `social.ts`, `circles.ts` (`debt_simplifications` shared with settlement) | `(tabs)/circle`, `/circles/<id>`, `/friends/*`, `/i/<token>` |
| payment-methods | F6 (per circle only), F5 bank registry use: add/edit/archive with step-up, masked lists, reveal and copy, circle shares, change warning (72 h) | `payment-methods` | `payments.ts` | `/payment-methods/*`, circle payment-method tab |
| bills | F3, F4 structure, F8 publish postings, F21: drafts, split preview, participants and guests, payers, publish, edit versions, void, decline, self-claim, disputes, guest page | `bills`, `guest` | `bills.ts` (bills, items, charges, discounts, participants, assignments, payers, shares, versions, events, disputes, guest tokens) | `(tabs)/patungan`, `/bills/new`, `/bills/<id>`, `/g/<token>` |
| settlement | F4 payer/participant actions, F8 settlement postings, F7 balances and simplify: obligations, mark paid (proof), confirm, cash, traktir, nudges and reminders, settlement match, circle balances, "Lunasi semua" | `obligations`, `settlements` | `bills.ts` (obligations, settlements, nudges), `circles.ts` (`debt_simplifications`) | `/settle/<obligationId>`, circle balance tab, Piutang/Utang widgets |
| receipts | F3 scanning: OCR endpoint (tesseract.js), receipt parsing to a draft, reconciliation, duplicate warning | `ocr`, `receipts` | `receipts.ts` | `/bills/<id>/scan` |
| capture-core | F1 pipeline: batch intake, validation, dedupe, enrichment (account mapping, own transfers, fees, bill link, settlement match, category), Review Inbox, rules, transparency | `captures`, `review` | `capture.ts` (events, candidates, dedupe, links, mappings, rules, channel states) | `/review`, `/capture/transparency` |
| capture-channels | F1 channels: Android notification listener module (Kotlin, verification deferred), share/paste text and screenshots (OCR), email forwarding (per-user address, raw-MIME and SES webhooks, dev inbound endpoint, Gmail confirmation behind a flag), CSV/PDF statement import, F10 balance check (hand-over: `docs/MVP-capture-channels.md`) | `inbound-email`, `imports`, `balance-check`, `capture-setup` | `capture.ts` (inbound addresses, forwarding setups, imports), `capture-channels.ts` (inbound emails, import presets, balance-check resolutions) | `/capture/setup/*`, `/imports/*` |

## 10. App registries (owned by foundation-mobile)

The full app contract (UI kit, data layer, placeholders, Playwright) is in `docs/MVP-app.md`.

Append one entry per feature; never reorder others. The entry shape is defined at the top of each file.

- `apps/mobile/src/registry/homeWidgets.ts`: Beranda widgets.
- `apps/mobile/src/registry/settingsSections.ts`: Akun sections.
- `apps/mobile/src/registry/circleTabs.ts`: circle home tabs.
- `packages/i18n/src/locales/{id,en}/<feature>.json`: one namespace file per feature (Bahasa Indonesia is the source).
- App routes (Expo Router): `/onboarding`, `/lock`, `(tabs)/beranda`, `(tabs)/transaksi`, `(tabs)/patungan`, `(tabs)/circle`, `(tabs)/akun`, `/accounts/*`, `/bills/new?fromTransaction=<id>`, `/bills/<id>`, `/bills/<id>/scan`, `/settle/<obligationId>`, `/payment-methods/*`, `/circles/<id>`, `/friends/*`, `/notifications`, `/review`, `/capture/setup`, `/capture/transparency`, `/imports`, `/i/<token>` (invite landing), `/g/<token>` (public guest bill page).

## 11. Deferred (write the code where useful, mark "verification deferred")

- Android native modules (notification listener, document scanner): need the Android SDK and JDK, not on the build machine. Document the exact build commands (`npx expo prebuild -p android`, `cd apps/mobile/android && ./gradlew assembleDebug`, `eas build --profile development --platform android`).
- iOS share extension and App Intents: need macOS and Xcode.
- Real OTP, push, email and KMS providers; PostgreSQL with RLS; BullMQ; OpenAPI; analytics; admin console.
