# Finly delivery plan

Status: Draft for approval (2026-09-28)

**Scope.** This is the §0.1 `tasks/plan.md`: phases P0 to P8, their vertical slices (S-Pn-NN), dependencies, blocking gaps and checkpoints. It plans §0 to §6 and F1 to F14 in full, F15 up to where the spec text stops ("reminders three days before, one day before and on the"), and F16 to F21 only to the depth of their one-line scope in §2 and their cross-references (guests in F3, F4 and F6; DataExportJob and DeletionRequest in §5; the admin console in §4 and F1; Notification and NotificationPreference in §5; quiet hours in F4; e-statement import in F1; CSV export in F14; receivable and payable subtypes in §5). Sections missing from `docs/SPEC.md` are planned only as blocked slices: §7 (split algorithm, the Andi, Budi and Citra worked example, the multi-payer settlement plan; GAP-002, GAP-003), §8.1, §8.3 and §8.4 (GAP-004 to GAP-007), §11 (GAP-008), §12 (GAP-009), §17 (GAP-010), the rest of F15 (GAP-011), the detail of F16 to F21 (GAP-012 to GAP-017) and any other unreferenced section (GAP-018). Design lives in [ARCHITECTURE.md](../docs/ARCHITECTURE.md), [DATA_MODEL.md](../docs/DATA_MODEL.md), [API.md](../docs/API.md) and [THREAT_MODEL.md](../docs/THREAT_MODEL.md); decisions in [DECISIONS.md](../docs/DECISIONS.md); gaps in [OPEN_QUESTIONS.md](../docs/OPEN_QUESTIONS.md). Every command here is planned: P0 creates the workspace and records the final commands in `AGENTS.md`.

## 1. How to use this plan

- **Phases run in order.** Each phase ends with a checkpoint. The checkpoint is demonstrated (the steps under "Demonstration") and verified (the commands under "Verification"), and the result is recorded in `docs/PROGRESS.md` with the date, the commands run, their results and who approved it. The next phase starts only after that record exists.
- **Slices** are the units of delivery inside a phase. Each is vertical: usable end to end through at least one client, with API, data, domain logic and tests. The exceptions are P0 (foundations and spikes), P8 (verification, operations and release work), and two verification slices: S-P5-13 (the F6 authorization matrix and role E2E) and S-P6-08 (the F14 performance harness). Slices inside a phase may run in parallel when their dependencies allow; a slice's "*Depends on:*" line names every slice of its own phase that its tasks need, plus the main earlier-phase slices (earlier phases are complete by then).
- **Tasks** live in one file per phase under `tasks/todo/` (ADR-002), named in the table below. Each task has an id T-Pn-NNN, size S or M, acceptance criteria, verification commands, dependencies, and "Blocked by GAP-NNN" when it needs missing spec text. A session loads `tasks/todo.md` and one phase file only (§0.2).
- **`tasks/todo.md`** is the index and status board: phase, status, link to the phase file, next task.
- **Blocked slices** are still listed. Work that a gap does not touch proceeds on the engineering default named in the slice; the blocked part stays marked until the gap closes. When a gap closes, update the affected slice here, its tasks, and the ADR it confirms or replaces.
- **Spec restoration.** When the complete spec arrives (GAP-001), stop feature work at the next task boundary and reconcile every planning document against it before continuing (GAP-001 status note; task T-P0-079, blocked by GAP-001 and GAP-018).

| Phase | Name | Task file |
|---|---|---|
| P0 | Foundations and spikes | `tasks/todo/P0-foundations.md` |
| P1 | Identity, security and the personal ledger | `tasks/todo/P1-identity-ledger.md` |
| P2 | Android notification capture | `tasks/todo/P2-android-capture.md` |
| P3 | Email, iOS and import capture | `tasks/todo/P3-email-ios-import.md` |
| P4 | Social, circles and realtime | `tasks/todo/P4-social-realtime.md` |
| P5 | Bills, splitting and settlement | `tasks/todo/P5-bills-settlement.md` |
| P6 | Planning, reports and insights | `tasks/todo/P6-planning-reports.md` |
| P7 | Remaining scope at available depth | `tasks/todo/P7-remaining-scope.md` |
| P8 | Launch hardening | `tasks/todo/P8-launch-hardening.md` |

**Deviations from the planning brief.**

1. Task files are named `tasks/todo/Pn-<name>.md` instead of `tasks/todo/Pn.md` (ADR-002, brief convention 10), as the planning run asked. ADR-002 needs a one-line amendment with these names.
2. The split engine and debt simplification pure code moves from P1 to P0 (S-P0-04). It is a foundation shared by mobile, web and server, and moving it keeps every P1 slice vertical while still proving the riskiest calculations before P5.
3. The sample donation program (GAP-045), listed in P1 by the brief, is not a slice. The corpus format and its intake checks are built in S-P2-02; starting the program is a product action with lead time, listed in section 5.4 for P1.
4. Staging and production environments are built in P8 (S-P8-01); P0 builds only the dev environment (S-P0-12). A beta before P8 needs them earlier and needs GAP-032, GAP-035 and GAP-038 closed first.

## 2. Definition of done for every task

A task is done only when all of these hold (§0.6, §0.7):

- `pnpm verify` (or `pnpm verify:affected` for the packages touched) passes: typecheck, lint, tests and builds for every affected app, service and package.
- Every gate the change touches passes: `db:check` and `test:rls`/`test:invariants` for schema changes; `openapi:emit`, `openapi:validate` and an api-client regeneration with no diff for contract changes; `test:authz` for any new route, realtime event, push template, export kind or guest route (the suite fails when one has no matrix row, M-017); `test:scrub` for anything that logs, traces, pushes or emits analytics; `pnpm conformance` for parser changes; `check:android-manifest` for mobile builds.
- The PR is one logical change of about 300 changed lines or fewer, with a conventional commit message.
- `docs/PROGRESS.md` and the task's status in its phase file and in `tasks/todo.md` are updated, including how it was verified.
- Every new dependency is justified in the PR (licence, size, maintenance) and added to the dependency register (ADR-003, GAP-042).
- The product still runs locally end to end with mocks and DEMO seed data (§0.10): new providers have a mock behind their interface, and the seed covers the new feature.
- Nothing unverified ships enabled: an integration without a VERIFIED_FACTS entry stays behind an interface, a default-off flag and a mock, and shows "unverified" in the admin console where applicable (§0.5).
- UI copy is in the `id` catalog with an `en` translation, screens are usable with a screen reader, and no money, name, account number or captured text reaches logs, analytics, push payloads or error bodies (AGENTS.md boundaries).
- A decision made during the task is recorded as an ADR, and a product question as a GAP with options and a recommendation (§0.4).

## 3. Phases and slices

### P0 Foundations and spikes

**Goal.** A runnable, always-green empty product with the money, split and ledger foundations in place, and every high-risk platform question answered by a spike before feature work starts.

**Features covered.** §0.2, §0.6, §0.7, §0.9, §0.10; §4 skeletons of every app and service; §5 Money; ledger invariants (§5 Ledger); split and simplification calculations (F3, F7, F8 at the domain level); observability, analytics and flags (§4).

**Slices**

**S-P0-01 Workspace, toolchain and the always-green gate.** Create the pnpm 12 workspace with Turborepo 2.11, Node 24 LTS, `typescript` 6.0.x plus the TypeScript 7.0.2 alias for fast checks, and vitest 5.0.2 (ADR-003); empty packages for every module in ARCHITECTURE 2.1; `tooling/tsconfig` and `tooling/eslint-config` with the ADR-004 boundary rules and the lint bans (`@react-navigation/*`, string-built SQL, analytics SDKs outside the wrapper). Add `pnpm verify` and `pnpm verify:affected`, the CI pipeline of ARCHITECTURE 3.4, Renovate with a security fast lane, the dependency register, and the real commands in `AGENTS.md` (ADR-001). The property-test library is chosen here (unverified). *Depends on:* none. *Blocked by:* GAP-001, GAP-018 (only T-P0-079, the standing spec-reconciliation task of section 1).

**S-P0-02 Local stack and mock framework.** `infra/local/compose.yaml` with PostgreSQL 18, Valkey, the official Unleash image, an S3-compatible store (tool chosen here, unverified) and a local mail drop; `pnpm stack:up` and `pnpm stack:down`; the provider interfaces of ADR-056 with environment-based selection, a startup check that refuses mocks in production, and the reserved DEMO phone and email patterns that production refuses to message (M-082). *Depends on:* S-P0-01. *Blocked by:* none.

**S-P0-03 Domain core: money, identifiers and time.** In `packages/domain`: `newId()` for UUIDv7 (ADR-005); the money wrapper on `dinero.js/bigint` with IDR in sen, `id-ID` formatting with no fraction digits, whole-rupiah input and captured sen kept (ADR-006, ADR-007, fact S4-19); the amount parser for keypad input and shorthand ("50rb", "1,2jt", the "000" key); `allocateLargestRemainder` with property tests (sums exact, deterministic, error below one unit); period and timezone functions for Asia/Jakarta, Asia/Makassar and Asia/Jayapura with the last-day fallback, month-end schedules and quiet hours 21:00 to 08:00, as table-driven tests (ADR-011). The money parser is a fuzzing target (THREAT_MODEL 8.4). GAP-020 is pending but does not block: development proceeds on ADR-007. *Depends on:* S-P0-01. *Blocked by:* none.

**S-P0-04 Split engine and debt simplification core.** Pure functions for the provisional ADR-033 calculation order over exact rationals (items, line and bill discounts, charges on subtotal or subtotal plus service, tax-inclusive lines, equal, custom-amount and percentage modes, rounding units Rp 1, Rp 100, Rp 500 and Rp 1.000), the per-person breakdown behind "kenapa segini?", ADR-034 per-bill nets for multi-payer bills, and ADR-035 greedy simplification. Property tests: shares sum exactly to the bill total, nets are preserved, at most n−1 transfers, deterministic results. The §7 worked-example test file exists with its cases skipped and marked "Blocked by GAP-002" and "Blocked by GAP-003". *Depends on:* S-P0-03. *Blocked by:* GAP-002, GAP-003 (worked-example tests only).

**S-P0-05 Database baseline, roles, RLS and ledger invariants.** `packages/db` on drizzle-orm >=0.45.3 and drizzle-kit 0.31.x (ADR-022, fact S4-14): the five roles (ADR-057), RLS helpers and the repository wrapper in `packages/backend` that sets `app.user_id` with `SET LOCAL` (ADR-012); the ledger tables, `users` and `profiles` stubs, `idempotency_keys`, `outbox_events`, `change_feed` (ADR-059), `audit_logs` and `data_keys`; invariant triggers I-1 to I-5 including the annotation columns (ADR-058) and the deletion exception (DATA_MODEL section 4); append-only triggers; the hand-written SQL migration mechanism (unverified, confirmed here); enum CHECKs generated from `packages/validation`. Adds `db:generate`, `db:migrate`, `db:check`, `db:reset`, `db:seed`, `test:rls` and `test:invariants`. *Depends on:* S-P0-02, S-P0-03. *Blocked by:* none.

**S-P0-06 API skeleton and OpenAPI 3.1 contract pipeline.** NestJS 12 on Fastify 5, with the ESM spike and the CJS fallback (ADR-003); zod validation and response serialization from `packages/validation` (ADR-014); problem+json errors with stable codes (M-022); `Idempotency-Key` handling on every mutating request with principal scope (ADR-060); `ETag`/`If-Match` helpers; cursor pagination; Valkey rate limits; the per-request transaction that sets the RLS context; the `test:authz` registry skeleton that fails when a route has no matrix row (M-017); `GET /v1/health`. `openapi:emit` and `openapi:validate` produce OpenAPI 3.1 through `setOpenAPIVersion('3.1.0')` and zod-openapi 6.0.2 (ADR-015, facts S4-11, S4-17); `packages/api-client` is generated with openapi-typescript 7.13.0 on TypeScript 6.0.x (spike; orval 8.38.0 fallback, fact S4-18). *Depends on:* S-P0-05. *Blocked by:* none.

**S-P0-07 Worker, outbox relay, inbound-email and ML skeletons.** BullMQ 6.3 with `@nestjs/bullmq` on Valkey with `noeviction` (ADR-019, fact INF-04); the outbox relay (`SELECT ... FOR UPDATE SKIP LOCKED`) running as `finly_worker` in the api tasks (ADR-057); handlers idempotent on the outbox event id, proven by one DEMO job end to end; `services/inbound-email` reading `.eml` fixtures from the local store; `services/ml` on Python 3.14 with FastAPI and uv (wheel availability spike, 3.13 fallback), fixture mock providers and an exported OpenAPI snapshot that the worker's zod schemas consume (ADR-032). *Depends on:* S-P0-05, S-P0-06. *Blocked by:* none.

**S-P0-08 Client shells.** Mobile: an Expo SDK 57 development build (ADR-021) with expo-router full hrefs, `ios.enableSceneSupport` (fact MOB-06), SQLCipher plus Drizzle migrations on the device (ADR-022 spike), the `expo-secure-store` wrapper, `use-intl` with the id and en catalogs and polyfill gating, and a device spike confirming Hermes Intl, `id-ID` currency formatting and BigInt (ADR-050, fact S4-09); it reaches the signed-out screen. Web: Next.js 16.3 App Router shell, Tailwind 4 with design tokens, shadcn with Radix, PWA manifest and offline shell (ADR-049). Admin: separate app with mock OIDC and an MFA claim check (ADR-051). Android release checks: `check:android-manifest` (ADR-052, M-072) and `check:16kb` (fact MOB-05). *Depends on:* S-P0-06. *Blocked by:* none.

**S-P0-09 Observability, analytics catalog and feature flags.** OpenTelemetry in api, worker and ml, `traceparent` from clients; Sentry 11 with explicit `dataCollection` and a `beforeSend` scrubber on every runtime (ADR-046, fact S4-22); the allowlist log redactor (library chosen here, unverified); the typed analytics catalog and API relay with a schema-checked console sink (ADR-047; the real sink is GAP-022); Unleash with `unleash-client`, `GET /v1/config` with evaluated flags, remote config, `ETag` and compiled fail-closed defaults (ADR-048, M-083); flag changes mirrored into `audit_logs`; `test:scrub` with PII fixtures (M-064, M-065). *Depends on:* S-P0-06, S-P0-07, S-P0-08. *Blocked by:* none.

**S-P0-10 Security scanning gates.** Choose and justify the SCA tool, secret scanner, TypeScript fuzzing setup and Terraform configuration scanner (ADR-067; all unverified today); run SCA and secret scanning on every PR, a one-time full-history secret scan, and nightly SCA over the pnpm lockfile (M-075, M-080); the first fuzzing target is the money parser from S-P0-03; record each command in `AGENTS.md`. SCA of the other lockfiles and the container images is in S-P0-12, and DAST is chosen in P8. *Depends on:* S-P0-01, S-P0-03. *Blocked by:* none.

**S-P0-11 iOS extension spikes.** Build the native share extension with `@bacons/apple-targets` on EAS with UIScene enabled, writing a test item to the App Group that the `app-group-inbox` module reads, and measure memory on the oldest supported iPhone (ADR-029, facts MOB-13, ios-04-share-extension-memory). Compile a stub "Catat transaksi" App Intent into the app target behind `capture.ios_app_intent` (ADR-030, fact MOB-12). Record both results as ADR amendments. *Depends on:* S-P0-08, S-P0-09 (the flag). *Blocked by:* none.

**S-P0-12 Cloud spike and dev environment.** Confirm in ap-southeast-3: the creatable RDS PostgreSQL versions and point-in-time recovery, node-based ElastiCache Valkey with `noeviction`, ECS Fargate availability (unverified), SES receiving, KMS key policies with deletion restrictions (M-075) and in-transit TLS for RDS and Valkey (M-076) (ADR-020, facts INF-01, INF-02). Write Terraform for the dev environment, checked by the S-P0-10 scanner; CI builds the container images, scans them and the uv, Gradle and CocoaPods dependencies with the S-P0-10 blocking rule (T-P0-069, moved here from S-P0-10 so the two slices do not depend on each other), deploys `main` to dev, migrates as `finly_migrator` and runs a smoke test. *Depends on:* S-P0-06, S-P0-07, S-P0-08, S-P0-09, S-P0-10. *Blocked by:* none.

**Checkpoint P0.**

Demonstration:
1. On a clean clone, install and run the full gate; it is green.
2. Start the local stack, migrate and seed; `pnpm dev` serves api (`/v1/health`, `/v1/config` with fail-closed flags), worker (the DEMO outbox job runs once even when re-dispatched), inbound-email (a fixture `.eml` is read and deleted), the ml mock, web and admin (mock OIDC sign-in).
3. A mobile development build on Android and on iOS reaches the signed-out screen in Bahasa Indonesia and English.
4. The emitted document validates as OpenAPI 3.1 and the api-client regenerates with no diff.
5. An unbalanced journal entry is rejected at commit; an UPDATE of a posted line raises; each role sees only what its policies allow.
6. Allocation, split and simplification property tests pass; scrub tests pass.
7. `main` is deployed to dev and its smoke test passes.
8. Every spike result (Nest ESM, openapi-typescript on TypeScript 6, Hermes Intl and BigInt, SQLCipher with Drizzle, share extension with UIScene, App Intent, 16 KB check, cloud versions, Python 3.14 wheels) is recorded in `docs/DECISIONS.md`.

Verification:
```text
pnpm install --frozen-lockfile
pnpm verify
pnpm stack:up
pnpm --filter @finly/db db:migrate
pnpm --filter @finly/db db:seed
pnpm --filter @finly/db db:check
pnpm --filter @finly/db test:rls
pnpm --filter @finly/db test:invariants
pnpm turbo run test --filter=@finly/domain
pnpm --filter @finly/api openapi:emit
pnpm --filter @finly/api openapi:validate
pnpm --filter @finly/api-client generate && git diff --exit-code packages/api-client
pnpm turbo run test:scrub
pnpm --filter @finly/mobile check:android-manifest
pnpm --filter @finly/mobile check:16kb
eas build --profile development --platform android
eas build --profile development --platform ios
pnpm dev
```

### P1 Identity, security and the personal ledger

**Goal.** A user can sign in, secure the app and record money by hand, online or offline, on books whose invariants the database enforces.

**Features covered.** F9 sign-in, profile, app lock, step-up, sessions and devices, the 24-hour lock, first-run steps 1 to 5 and 7; F10 accounts, opening balances, manual entry, transfers, corrections, refunds, "Update saldo", list and detail; F11 default categories, manual categorization and tags; §4 offline outbox and sync.

**Slices**

**S-P1-01 Sign-in with phone and email OTP, sessions and devices.** Phone OTP through the mock `OtpProvider` (WhatsApp first, SMS fallback) and email OTP through the SES mock, with the F9 rules: 6 digits, 5-minute expiry, 5 attempts, resend backoff, per-number, device and IP limits, +62 only, enumeration-resistant responses, Play Integrity and App Attest as log-only signals (ADR-045, M-001 to M-005). Sessions with rotating refresh tokens and family revocation, the device list with remote sign-out, audience separation (M-006, M-015). The encryption baseline arrives here with its first users: KMS mock, per-user data keys, AES-GCM fields and blind indexes for phones and emails (ADR-013, M-074). Profile with a live, rate-limited unique username check and reserved words (F9 step 2). Screens on mobile and web. Session lifetime uses the GAP-062 default. *Depends on:* P0. *Blocked by:* GAP-034 (the age-gate step only).

**S-P1-02 Accounts and manual entries on balanced books.** The first ledger slice, proving the ledger invariants end to end. Accounts of every F10 type including `emoney_card`, `investment` and `loan` (ADR-009) with credit card and paylater fields; opening balances against the opening-balance account; manual expense and income with the amount-first keypad, shorthand and last-used account; the default Indonesian category catalogue with system categories hidden from pickers (F11). `postEntries()` in `packages/backend` writes entries, lines, daily aggregates, `change_feed` and outbox rows in one transaction with deterministic keys (ADR-008, ADR-010); balances are always derived. Property test: every account balance equals the sum of its counted lines, and aggregates equal lines, on random ledgers (F10 acceptance, I-6, I-7). Mobile and web. *Depends on:* S-P1-01. *Blocked by:* none.

**S-P1-03 Offline outbox and sync.** Local SQLite tables, drafts and the outbox of DATA_MODEL section 6; the drainer, FIFO per entity, with one `Idempotency-Key` per outbox row; `GET /v1/sync/changes` over `change_feed` returning current state and tombstones, with a full resync for stale cursors (ADR-016, ADR-059, ADR-060); conflict marking on `409 version_conflict`; "Gagal disinkronkan" after bounded retries. Test: an expense created offline and retried after a lost response exists exactly once (F10 acceptance, M-029). *Depends on:* S-P1-02. *Blocked by:* none.

**S-P1-04 App lock, PIN, biometrics and step-up.** The 6-digit PIN with a server verifier and an offline local verifier, increasing delays after 5 wrong PINs and full sign-in after 10 (M-008); biometric step-up through `expo-secure-store` `requireAuthentication` with a device spike on Android and iOS (ADR-023, M-010, facts MOB-15, MOB-16); `POST /v1/auth/reauth`, `reauth_grants` and the `@RequiresRecentAuth` guard on every API 1.3 action that exists so far (ADR-061, M-009); auto-lock after 1 minute, "Mode privasi", iOS app-switcher protection and FLAG_SECURE on the PIN pad (M-012, M-013, M-067); Keychain wipe after reinstall and backup exclusion of local data (M-068, mechanism unverified). *Depends on:* S-P1-01, S-P1-02, S-P1-03. *Blocked by:* GAP-063 (the Android Recents thumbnail only).

**S-P1-05 New-device trust, phone and email change, and the 24-hour lock.** New devices start pending with `403 device_not_trusted` on API 1.3 actions and are approved by a trusted device with step-up or by the server-verified PIN (M-007 default); new-device alerts; phone and email change with step-up, a notice to the old channel and a 24-hour SecurityLock that returns `423 security_locked` for payment-method changes and export (M-011). The SIM-swap sequence of THREAT_MODEL abuse case 2 runs as one scripted test. *Depends on:* S-P1-04. *Blocked by:* GAP-055 (PIN reset, account recovery and the final pending-device rules; closes the only High residual risk).

**S-P1-06 Google and Apple sign-in and identity linking.** Google (`auth.google`) and Apple (`auth.apple`) behind flags, Google on iOS only together with Apple (fact ios-05-guideline-4-8); ID-token checks, Apple keyed on `sub`, private relay handling, JWS-verified Apple server-to-server notifications (ADR-055, M-014, fact ios-06-siwa-private-relay); linking and unlinking identities under step-up (ADR-061). *Depends on:* S-P1-01, S-P1-04. *Blocked by:* GAP-056 (an account whose only identity is Apple).

**S-P1-07 Transfers, corrections and the transaction list.** Own-account transfers and top-ups with fee lines, card and paylater purchases and repayments; edits as adjustments or reversals, delete with the 5-second undo, annotation edits (ADR-058); refunds linked to the original that net to zero in category reports (F10 acceptance); "Update saldo" adjustments; the list grouped by day with daily totals, filters, bulk edit, swipe actions on mobile and keyboard navigation on web; the detail with provenance and edit history; quick actions from the app icon (library chosen here, unverified) and the web "+ Baru" menu. *Depends on:* S-P1-02, S-P1-03, S-P1-08. *Blocked by:* none.

**S-P1-08 Categories and tags.** Edit, add and archive categories with icons and colours; manual categorization posts reclassification entries so reports and budgets update from aggregates at once (F11 acceptance); tags across categories (#bali2026). Rules from corrections come in S-P2-05. *Depends on:* S-P1-02. *Blocked by:* none.

**S-P1-09 First-run flow.** Resumable, skippable onboarding stored server-side with one catalogued analytics event per step: language, sign-in, profile, PIN then the biometrics offer, goal choice that orders the next steps, accounts picked from the bank registry (seeded as unverified rows, ADR-040, GAP-027) with an optional balance, and the notification permission in context (F9 steps 1 to 5 and 7). Step 6 arrives in S-P2-06 and S-P3-08, step 8 in S-P4-07. *Depends on:* S-P1-01, S-P1-02, S-P1-04. *Blocked by:* GAP-034 (age gate).

**Checkpoint P1.**

Demonstration:
1. Sign in with the mock phone OTP on Android and iOS and with email OTP on the web; finish the first-run flow; set a PIN and enable biometrics on a physical device.
2. Create a DEMO bank account and e-wallet with opening balances; record expenses in airplane mode, reconnect, and see each exactly once on the phone and on the web.
3. A top-up between own accounts does not count as spending; a refund and its purchase net to zero in the category total.
4. A guarded action (phone change, device approval) returns `403 recent_auth_required` without step-up and succeeds after it; after a phone change, guarded payment-method and export routes return `423 security_locked` for 24 hours (fake clock).

Verification:
```text
pnpm verify
pnpm --filter @finly/db test:invariants
pnpm --filter @finly/db test:rls
pnpm turbo run test --filter=@finly/domain --filter=@finly/backend
pnpm --filter @finly/api test:integration
pnpm --filter @finly/api test:authz
pnpm turbo run test:scrub
pnpm --filter @finly/web test:e2e
pnpm --filter @finly/mobile test:e2e
```
The integration suite covers OTP limits, PIN lockouts, step-up expiry and nonce reuse, and the 24-hour lock (THREAT_MODEL 8.3); property tests show balances equal the sum of posted lines on random ledgers; RLS tests show no cross-user reads.

### P2 Android notification capture

**Goal.** On Android, notifications from enabled bank and e-wallet sources become correct pending transactions in the Review Inbox without typing, safely and explainably. Until real consented samples exist (GAP-045), only the synthetic `demo_bank` source is enabled.

**Features covered.** F1 notification channel (F1.1 to F1.10 on Android), §3.2, F9 step 6 on Android, F11 rules from corrections, F20 source registry and templates (ADR-051).

**Slices**

**S-P2-01 Notification to Review Inbox with the synthetic source.** The first capture slice, proving the capture invariants on a device. The `notification-capture` module and config plugin (ADR-024): the runtime allowlist is the intersection of a registry signed with the local test key and the package list compiled into the build, which also feeds `<queries>` (ADR-062, M-035, M-036); non-allowlisted notifications return before anything is read or logged; allowlisted text goes through the Kotlin interpreter core into the AES-GCM queue with a raw-text TTL (M-039); the app shows the pending entry within 5 seconds; WorkManager uploads batches with the scoped capture credential to `POST /v1/captures:batch` (ADR-063, M-040); a minimal `capture-enrich` creates the Review Inbox item, and confirming posts the entry. The allowlist instrumentation test with a sentinel-posting helper app is written here (THREAT_MODEL 8.2). *Depends on:* S-P1-02, S-P1-03. *Blocked by:* none.

**S-P2-02 Template language, both interpreters and the conformance gate.** The zod template schema exported as JSON Schema, the full TypeScript interpreter and its Kotlin twin, normalizers `amount_id` and `date_id` and the direction and channel-type maps, the restricted regex dialect with its checker, 4 KB input cap and time budget (ADR-026, M-041, M-042); OTP and promotion drop rules before queueing (ADR-063, M-038); the corpus format with consent reference, redaction note and synthetic flag; `templates:check`, `pnpm conformance` requiring identical output on 100% of samples and computing per-source accuracy on real samples; fuzzing of the interpreters, differentially between TypeScript and Kotlin (THREAT_MODEL 8.4). *Depends on:* S-P2-01. *Blocked by:* none.

**S-P2-03 Source registry, signed releases and the minimal admin console.** Admin screens and `/admin/v1` routes for sources, identifiers with verified or unverified status and evidence, templates with corpus reports, and signed registry releases (ECDSA P-256 through KMS, pinned public keys with rotation, increasing release numbers; M-043; P2 spike confirms verification on API 24). Two-person approval for templates, releases and template rollouts, with a single-person kill switch that alerts (ADR-065, M-044; Unleash approval support unverified). Signing-certificate digest check spike for the posting app (ADR-062, M-037, unverified). Reference scripts load the verified package identifiers (the `pkg-*` and `flip-android-package` facts) as data only; no template is enabled for them. Staff sign-in through mock OIDC with MFA (M-016). Also the bank registry in admin with per-code verified or unverified status and account-number format rules (T-P2-077; F5 registry, F6 format checks; ADR-040, GAP-027), and an admin view marking every provider integration verified or "unverified" (T-P2-078, §0.5). *Depends on:* S-P2-02. *Blocked by:* none.

**S-P2-04 Dedupe and enrichment.** The HMAC fingerprint and fuzzy matching within 15 minutes, DedupeGroups and CaptureLinks, local dedupe of reposted notifications (ADR-027); enrichment in F1.7 order: account mapping asked once then remembered, own-account transfers and top-ups (including a detected fee), card and paylater repayments, fee lines, merchant normalization and the F11 prediction order without the classifier. The split-bill link and settlement match come in S-P5-08. Test: a synthetic top-up between two DEMO accounts never appears as spending. *Depends on:* S-P2-01, S-P2-03, S-P1-07. *Blocked by:* GAP-007, GAP-004 (classifier step only; mock).

**S-P2-05 Review Inbox, auto-confirm rules and learning.** Cards grouped by day with confidence indicators and provenance; confirm, edit, ignore, merge, bulk confirm and undo; per-user auto-confirm rules that a database check keeps away from unverified, redacted, OCR-derived and AI-fallback candidates (M-032); unknown formats shown with the raw text on the device and the quick-fill form (F1.4); rules from corrections: "Selalu kategorikan [merchant] sebagai [kategori]?" and "Terapkan juga ke 12 transaksi serupa?" (F1.9, F11); list, edit, disable and delete the user's category rules (T-P2-079, F11, §1 "correctable"). *Depends on:* S-P2-04, S-P1-08. *Blocked by:* GAP-006, GAP-004 (the AI fallback only; it stays off and the quick-fill form is the path).

**S-P2-06 Android capture onboarding and listener health.** F9 step 6 on Android: the prominent disclosure with an explicit "Setuju" immediately before Notification Access, stored as a ConsentRecord (M-091, fact android-12-play-prominent-disclosure); per-OEM battery guides as remote data edited in admin and linking only to the battery optimization settings list (fact android-19-oem-background-killing); the self-test that allowlists the app's own package only during the test; health with last captured time, access check, `requestRebind` and the Beranda warning; low-RAM devices on API 29 and below routed to email setup (M-073, fact android-10-nls-lowram-rebind). *Depends on:* S-P2-01, S-P2-03, S-P1-09. *Blocked by:* none.

**S-P2-07 Transparency and control.** "Yang kami baca" (sources, channels, last event, retention), per-channel pause and resume mirrored to the listener, "Hapus data mentah" for the phone queue and server raw payloads, and consent withdrawal that stops the listener at once (F1.10, M-047). *Depends on:* S-P2-01. *Blocked by:* none.

**S-P2-08 First real sources.** For each verified package, in the §17 order: templates built from real consented samples, the per-source 99% amount, direction and account gate on real samples, and staged rollout per `capture.template.<template_id>` with two-person approval. Sources without real samples stay off. *Depends on:* S-P2-02, S-P2-03, S-P2-04, S-P2-06. *Blocked by:* GAP-045, GAP-010.

**Checkpoint P2.**

Demonstration:
1. On a physical Android device with the app in the background, a replayed allowlisted notification (synthetic `demo_bank`) produces a correct pending entry within 5 seconds, confirmed in the Review Inbox.
2. The instrumentation test proves non-allowlisted notifications are never persisted, logged or transmitted, a re-signed test package is dropped if the M-037 spike succeeded, and OTP-shaped texts are dropped.
3. TypeScript and Kotlin outputs are identical on 100% of the corpus; every enabled real source meets 99% on real samples (with none enabled, the report says so).
4. A synthetic top-up between two DEMO accounts never appears as spending; revoking Notification Access shows the Beranda warning on the next open.
5. A template approval by its own author is refused; a tampered or rolled-back registry release is rejected by the app and the module.

Verification:
```text
pnpm verify
pnpm conformance
pnpm --filter @finly/parsers templates:check
pnpm --filter @finly/mobile test:android
pnpm --filter @finly/mobile test:android:device
pnpm --filter @finly/mobile check:android-manifest
pnpm --filter @finly/api test:integration
pnpm --filter @finly/api test:authz
pnpm --filter @finly/admin test:e2e
pnpm turbo run test:scrub
```

### P3 Email, iOS and import capture

**Goal.** iOS and web users capture transactions through email forwarding, sharing and statement import, and every channel dedupes into one entry.

**Features covered.** F1 email forwarding, iOS Share Extension and App Intent, Android share and web upload, e-statement import (also part of F18); F10 balance check; F9 step 6 on iOS and web; §3.1, §3.3, §3.4.

**Slices**

**S-P3-01 Email forwarding with the SES mock.** Per-user random inbound addresses with rotation and Gmail and Outlook setup guides in Bahasa Indonesia; the SES-to-S3-to-SQS path with the local `.eml` mock; DKIM, ARC, SPF and DMARC re-verified with mailauth pinned exactly; acceptance only from verified sender domains (the DEMO domain locally); failing mail marked "unverified" and never auto-confirmed; everything else deleted at once and only counted; the daily retention purge at 7 days (ADR-028, ADR-053, M-045, M-047; facts INF-03, LIB-01). Spoofed and forwarded fixtures, and MIME fuzzing. *Depends on:* S-P2-02, S-P2-04, S-P2-05. *Blocked by:* GAP-044 (production inbound subdomain), GAP-045 and GAP-010 (verified bank sender domains for the priority sources); the pipeline itself is built on mocks.

**S-P3-02 Cross-channel dedupe.** The same transaction arriving by notification and by email produces exactly one entry with two provenance records, shown on the detail screen (F1 acceptance, ADR-027). *Depends on:* S-P3-01, S-P2-04. *Blocked by:* none.

**S-P3-03 Gmail forwarding-confirmation detection.** Behind a default-off flag: detect the confirmation mail, show the code in the app, and a link only when its host is on a verified allowlist (M-046). *Depends on:* S-P3-01. *Blocked by:* GAP-045 (Gmail's sender identity from real samples).

**S-P3-04 Share and upload capture.** The iOS share extension and App Group drain from the P0 spike made real (ADR-029, M-070); the Android share target; web upload with drag and drop; images downscaled and re-encoded on the device (M-052); OCR through the ML mock and the TypeScript interpreter in `capture-parse`; channels and sources `ios_share`, `android_share` and `web_upload` (ADR-064). *Depends on:* S-P0-11, S-P2-04, S-P3-01. *Blocked by:* none in P3; real OCR waits for GAP-004 and is built with the real ML adapter in S-P8-02 (T-P8-018); the mock serves until then.

**S-P3-05 App Intent capture.** The "Catat transaksi" App Intent (text and optional file, enqueue only) behind `capture.ios_app_intent`, and setup guides for iOS 17 and later Message and Email automations; the iOS 27 Notification trigger is described only after a device test confirms it (ADR-030, fact ios-02-shortcuts-triggers). *Depends on:* S-P3-04. *Blocked by:* none.

**S-P3-06 E-statement import.** CSV and PDF import with the file password used only on the device (library spike here; if a platform cannot decrypt locally, record the CONFLICT in ARCHITECTURE 4.1 before any password reaches the server), preview, reconciliation that fills gaps without duplicates, ambiguous rows resolved by the user, and deletion of the original file after extraction; statement parsing is a fuzzing target. Per-bank import templates are flag-gated data. *Depends on:* S-P2-04, S-P3-01. *Blocked by:* GAP-010, GAP-045 (real per-bank templates; a synthetic DEMO template proves the machinery).

**S-P3-07 Balance check.** When a capture carries a balance-after, compare it with the derived balance; on a mismatch show "Saldo tidak cocok" with the difference and a one-tap "Sesuaikan" that posts an adjustment (F10, M-034), also for balances from statement imports. *Depends on:* S-P2-04, S-P1-07, S-P3-01, S-P3-06. *Blocked by:* none.

**S-P3-08 Capture onboarding for iOS and web.** F9 step 6 on iOS and web: email forwarding setup, a short Share Extension demo, and the plain explanation that iOS does not let apps read notifications (§3.1). *Depends on:* S-P3-01, S-P3-04, S-P1-09. *Blocked by:* none.

**Checkpoint P3.**

Demonstration:
1. The same DEMO transaction sent as a replayed notification and as a fixture email yields exactly one entry with both provenance records.
2. A fixture failing DKIM or ARC is marked "unverified" and is never auto-confirmed; mail to an unknown or rotated address is deleted.
3. A time-travel test shows raw email gone after the retention period.
4. The share extension builds on EAS with UIScene enabled and hands a screenshot to the app, which shows a pending entry from the OCR mock.
5. Importing a DEMO statement fills gaps without duplicates; re-importing it changes nothing; a balance mismatch shows "Saldo tidak cocok".

Verification:
```text
pnpm verify
pnpm conformance
pnpm --filter @finly/api test:integration
pnpm turbo run test --filter=@finly/inbound-email --filter=@finly/worker
pnpm --filter @finly/mobile test:ios
pnpm --filter @finly/mobile test:e2e
pnpm --filter @finly/web test:e2e
eas build --profile preview --platform ios
```

### P4 Social, circles and realtime

**Goal.** Users find friends, form circles, chat in realtime and receive privacy-safe push, with invite and deep-link paths working.

**Features covered.** F2 friends, privacy settings, messaging, report and block; F7 circles, roles, invites, settings, archive; realtime (ADR-018); push and a minimal notification center (part of F17); deep links; contact discovery and F9 step 8.

**Slices**

**S-P4-01 Friends and privacy settings.** Add by username and QR code, requests (send, accept, decline, cancel), remove; privacy settings with the most private defaults until product decides (GAP-054 option B values; M-024); friend QR codes and links follow "find by username" (GAP-060 default A). The realtime gateway arrives here with its first event: Socket.IO with the Valkey streams adapter, handshake auth, per-user rooms, hints only (ADR-018, M-023). *Depends on:* P1. *Blocked by:* none; GAP-054 and GAP-060 answers are requested before P4.

**S-P4-02 Messaging in realtime.** Direct threads with text, image, replies, reactions, read state, and edit and delete windows from remote config; realtime delivery through the outbox relay; a Valkey restart loses no events (M-078). *Depends on:* S-P4-01. *Blocked by:* none.

**S-P4-03 Push and a minimal notification center.** Notification rows with neutral provider payloads (id, category, neutral text) through FCM, APNs and Web Push mocks; server libraries chosen here (unverified) and `web-push` for VAPID (ADR-041, M-063, facts MOB-20, ios-09-web-push); quiet hours per the GAP-061 default; a minimal in-app inbox. Amounts in previews are rendered only on the device, if at all. *Depends on:* S-P4-02. *Blocked by:* GAP-019 (on-device amount previews; payloads stay neutral either way).

**S-P4-04 Circles.** Create with name, photo or emoji and type (Teman, Trip, Kos/Rumah, Kantor, Lainnya); roles, ownership transfer, leave, remove, archive, and delete only when every balance is zero; invites by link or QR with expiry, maximum uses and optional approval (M-026, M-062); settings; the circle thread; "Sudah keluar" members. Circle rights follow the GAP-059 default. *Depends on:* S-P4-02. *Blocked by:* none; GAP-054 and GAP-059 answers are requested before P4.

**S-P4-05 Blocks, reports and the takedown queue.** Block and report on every social surface; the blocked-user matrix for messaging, insights and circle adds (F2 acceptance); abuse reports in the admin queue with 24-hour and 4-hour timers (M-059, fact LEG-05). Shared circle threads follow GAP-067 option A until answered. *Depends on:* S-P4-02, S-P4-03, S-P4-04, S-P2-03. *Blocked by:* GAP-067 (behaviour inside shared circle threads).

**S-P4-06 Deep links and deferred invite links.** Universal Links and App Links with a web fallback for every link; Android deferred links through Play Install Referrer carrying an opaque short-lived token; iOS web landing with an invite code and "Punya kode undangan?" reading the clipboard only on user action (ADR-042, M-071, facts android-16-install-referrer, android-20-firebase-dynamic-links). Works on the dev domain; production association files wait for the domain. *Depends on:* S-P4-04. *Blocked by:* GAP-040 and GAP-041 (the install from a Play internal-testing track, T-P4-049), GAP-044 (the production domain, T-P4-050).

**S-P4-07 Contact discovery and first-run step 8.** Picker-first discovery with E.164 normalization on the device, HMAC matching against `phone_lookup_hashes`, non-matches discarded, strict limits (ADR-044, M-060); F9 step 8: optional discovery, then invite friends or create a first circle. *Depends on:* S-P4-01, S-P4-04. *Blocked by:* none (GAP-025: picker-first per ADR-044; full address-book matching is out unless product chooses it).

**Checkpoint P4.**

Demonstration:
1. Two DEMO users on different devices become friends, chat, and see messages, reactions and read state live.
2. The blocked-user matrix passes: a blocked user cannot message the blocker, see their insights or add them to a circle.
3. Realtime clients lose no events across a Valkey restart.
4. Push payload tests find no amounts, names or account numbers in any template.
5. An invite link opened on a fresh install lands in the right circle on Android (install referrer) and on iOS (invite code). On Android a development build with the test referrer source shows it until GAP-040 and GAP-041 allow the Play-installed run (T-P4-049).

Verification:
```text
pnpm verify
pnpm --filter @finly/api test:authz
pnpm --filter @finly/api test:integration
pnpm turbo run test:scrub
pnpm --filter @finly/mobile test:e2e
pnpm --filter @finly/web test:e2e
pnpm --filter @finly/admin test:e2e
```

### P5 Bills, splitting and settlement

**Goal.** Scan or enter a bill, split it fairly, publish it into everyone's books and collect through Level 1 handoffs, with payment-method grants enforced on every surface.

**Features covered.** F3, F4, F5 Level 1 and other methods, F6, F7 balances and simplification, F8, F21 to the available depth.

**Slices**

**S-P5-01 Manual bill, equal split, published into every ledger.** The first split slice, proving the money invariants of splitting. A bill without a receipt or from "Split tagihan ini" on a transaction; participants from a circle or friends (GAP-058 default: user participants outside a circle must be friends); a single payer; equal mode; the summary with "kenapa segini?"; the reconciliation badge ("Cocok dengan total struk" or "Selisih Rp ...") and explicit acceptance of a difference; publish recomputes on the server (M-031), creates obligations and posts F8 rows 1 and 2 for payer and participants (DATA_MODEL 5.2) with a payer entry that waits when no paying account is chosen (GAP-052 default A); the live bill card in the circle chat; circle archive refused with `409 circle_has_open_balances` while obligations are open (F7); the "Split" toggle in manual entry (F10); bill links with a web fallback and landing on the bill after install (§4, ADR-042); and the P4 hand-offs (public profiles of bill co-participants, `bill` report targets, the `bill` room join check and "Sudah keluar" members on bills). Tests: shares sum exactly to the total, every user's entry balances, obligations reconcile with receivables and payables, circle balances equal open obligations. *Depends on:* S-P0-04, S-P1-02, S-P4-04, S-P4-06. *Blocked by:* none.

**S-P5-02 Itemized split with charges and discounts.** Items with quantity, unit price and line total, line and bill discounts, charges (service, PB1/PBJT, PPN, packaging, delivery, tip, other) with rates or amounts on subtotal or subtotal plus service, tax-inclusive lines, by-item assignment with weights, custom amounts and percentages, the rounding unit, "bagi rata sisanya" for unassigned items, limits of 200 items and 50 participants, draft autosave and the duplicate warning (ADR-033, facts tax-pbjt, tax-ppn). *Depends on:* S-P5-01. *Blocked by:* GAP-002 (the §7 worked-example acceptance tests).

**S-P5-03 Self-claim in realtime.** Members tap their own items; claim and unclaim are set operations under a bill row lock that bump the version and emit `bill.updated`; the creator finalizes. Test: five concurrent claimers lose no updates (F3 acceptance, ADR-017, M-030). *Depends on:* S-P5-02, S-P4-01. *Blocked by:* none.

**S-P5-04 Receipt scan and upload with the ML mock.** The document scanner module with the camera and gallery fallback (ADR-031, fact android-17-mlkit-doc-scanner); several photos for long receipts; blur and glare checks; the async extraction job with progress and cancel, queued offline; zod validation and reconciliation of model output (ADR-032, M-049); review with tap-to-highlight regions; the image-hash duplicate warning. *Depends on:* S-P5-02. *Blocked by:* GAP-004, GAP-005, GAP-008 (real extraction and receipt image retention; the fixture mock serves until then).

**S-P5-05 Payment methods, grants and reveal.** Bank accounts from the registry with format checks, e-wallets, QRIS images validated at the EMVCo level and stored unmodified (ADR-039, M-055); `flip_request_link` rejected while its flag is off (ADR-038); labels, circle defaults, ordering and archive; visibility grants and "Siapa yang bisa lihat"; masked and revealed DTOs with reveal under step-up and SecurityLock (ADR-036, M-019, M-020); new versions on account or holder-name change with the 72-hour "Rekening pembayar berubah" warning and acknowledgement before copying (M-021); immediate revocation; Level 3 "Nama terverifikasi" (T-P5-104), built only if a Flip for Business agreement is signed. *Depends on:* S-P1-04, S-P1-05, S-P4-04. *Blocked by:* GAP-064 (the same warning for newly added or granted methods), GAP-028 (Flip links), GAP-030 and GAP-040 (Level 3 only).

**S-P5-06 Level 1 pay sheet and the settlement loop.** The pay sheet with bank, account number, holder name and exact amount, each copyable as plain digits (M-056, M-069), the three-step guide, and "Buka Flip" opening `id.flip` or its Play listing on Android and the App Store link on iOS, as a neutral text button (ADR-037, M-053, facts android-open-installed-app, flip-ios-appstore-id, flip-deeplink; GAP-029, GAP-031); other methods: bank transfer, e-wallet, QRIS image full screen or saved, cash; one remote kill switch per provider (M-054); the QRIS Rp10.000.000 warning from remote config (fact qris-limits-fees). "Sudah transfer?", "Tandai sudah bayar" with an optional proof screenshot through the OCR mock, "Konfirmasi diterima" and "Terima tunai" post F8 rows 3, 4 and 4a. Level 2 Flip pre-fill, and opening Flip on iOS, only through a link Flip documents in writing (T-P5-103); until then nothing is built and Level 1 applies. *Depends on:* S-P5-01, S-P5-05. *Blocked by:* GAP-053 (the debtor withdrawing their own mark), GAP-029 (Level 2 and opening Flip on iOS only).

**S-P5-07 Payer and participant views, nudges, Traktir and disputes.** "Kamu yang bayar" and "Kamu perlu bayar" with different headers, primary actions and role labels; statuses Belum bayar, Menunggu konfirmasi, Lunas, Ada koreksi, Ditraktir; "Ingatkan" at most once per 12 hours per obligation and the circle reminder schedule with quiet hours (M-057); "Traktir" posting F8 rows 5 and 6; "Ajukan koreksi"; receiving methods per bill, widening under step-up (ADR-061); "Minta info pembayaran"; Beranda Piutang and Utang cards; closing a bill with a settlement summary. *Depends on:* S-P5-06, S-P4-03. *Blocked by:* GAP-049 (date of the Traktir entries), GAP-066 (Traktir on simplified and personal-debt obligations).

**S-P5-08 Capture linking inside bills.** The payer's captured restaurant debit links to the bill payment or supplies the paying account; a debit posted as an expense before the bill converts by reversal and repost (F8 rows 11 and 12); participants' transfers link to settlements; incoming credits suggest "Sepertinya Budi sudah transfer Rp ... ke BCA kamu. Konfirmasi?" and never count as income (F1.7, M-032). Test: with capture enabled, no duplicate spending or income for the bill payment or the settlements (F8 acceptance). *Depends on:* S-P5-06, S-P5-07, S-P2-04, S-P3-02. *Blocked by:* GAP-065 (whether an auto-match can confirm on its own; default: a suggestion the payer confirms).

**S-P5-09 Edits after publishing, declines and voids.** New versions with recalculation, notices to affected people and adjustment obligations when someone already paid a different amount (F3 step 9, F8 row 7); "Bukan tagihanku" (row 9); voiding (row 8). *Depends on:* S-P5-07. *Blocked by:* GAP-050 (voiding a partly paid bill), GAP-051 (who carries a declined share).

**S-P5-10 Multi-payer bills.** Several payers with their amounts and optional accounts; obligations from per-bill nets (ADR-034, F8 row 10). *Depends on:* S-P5-02, S-P5-06. *Blocked by:* GAP-003.

**S-P5-11 Circle balances, simplification and "Lunasi semua".** Circle home with activity feed, open bills, balances per member and who owes whom, and simple stats; optional per-circle debt simplification with a before-and-after preview, cancellation and reissue of obligations and reclassification entries (ADR-035); "Lunasi semua" listing one transfer per pair. Property test: simplification preserves every member's net (F7 acceptance). Recurring circle bills wait for GAP-011 (S-P6-07). *Depends on:* S-P5-06, S-P5-07, S-P5-10. *Blocked by:* none (rights follow the GAP-059 default).

**S-P5-12 Guest participants and the guest page.** Guests by name with an optional phone number (encrypted); a creator-issued guest link with the token in the URL fragment, hashed, revocable and rate-limited; the `noindex` guest page showing only that guest's share, breakdown and methods granted to that bill, with copy buttons and store links for Flip (ADR-043, M-025). Guest actions beyond viewing, link expiry and delivery wait for the gap. *Depends on:* S-P5-02, S-P5-05, S-P5-06. *Blocked by:* GAP-017, GAP-044.

**S-P5-13 F6 authorization matrix and role E2E.** Complete `test:authz` rows for every route, realtime event, push template, export kind and guest route against every viewer role in THREAT_MODEL 8.1; E2E for a payer, a participant, a person who is payer on one bill and participant on another, and a guest (F4 acceptance). *Depends on:* S-P5-01 to S-P5-12. *Blocked by:* GAP-017 (guest scenario beyond viewing).

**Checkpoint P5.**

Demonstration:
1. On Android and iOS, a DEMO user scans a receipt (mock extraction), splits it by item with service and PB1, publishes to a circle, and each participant sees their share, "kenapa segini?" and the pay sheet.
2. Level 1 works on iOS and Android with and without Flip installed, and the copied amount equals the obligation exactly.
3. Marking paid, confirming, "Terima tunai", "Traktir", an edit after publishing and a void each leave every ledger balanced and consistent with the obligations.
4. Five concurrent claimers lose no updates.
5. With capture enabled, the payer's debit and the settlements create no duplicate spending or income.
6. Circle balances equal open obligations, and simplification preserves every net.
7. A guest opens the guest page and sees only their own share and the methods granted to that bill.
8. The §7 worked-example tests are still reported as blocked unless GAP-002 and GAP-003 are closed.

Verification:
```text
pnpm verify
pnpm turbo run test --filter=@finly/domain --filter=@finly/backend
pnpm --filter @finly/db test:invariants
pnpm --filter @finly/api test:authz
pnpm --filter @finly/api test:integration
pnpm turbo run test:scrub
pnpm --filter @finly/mobile test:e2e
pnpm --filter @finly/web test:e2e
```

### P6 Planning, reports and insights

**Goal.** Users know whether they spent more or less than last month, plan with budgets, goals and recurring items, and share progress without exposing numbers.

**Features covered.** F12, F13, F14, F2 savings insights, share composer, monthly recap and challenges, F15 to the visible text.

**Slices**

**S-P6-01 Reports with drill-down and nightly verification.** Cash flow, spending by category with drill-down, 6- and 12-month trends, top merchants, balances over time, net worth including receivables and payables, savings rate history and the split-bill summary; filters by period (including pay-cycle periods), account, category and tag; every figure drills down to its transactions; charts with a table view for screen readers. `aggregates-verify` runs nightly and alerts on any difference (ADR-010); `aggregates-rebuild` on a timezone change exists from T-P1-027, and P6 adds the operator repair command. Property test: reports reconcile with the ledger on random ledgers (F14 acceptance). *Depends on:* P5. *Blocked by:* none.

**S-P6-02 Web tables and CSV export.** Sortable tables on the web and CSV export as a `report_csv` DataExportJob that needs step-up and no SecurityLock, with the download URL also guarded (ADR-061). *Depends on:* S-P6-01. *Blocked by:* none; columns follow F14 until GAP-014 defines F18 export formats.

**S-P6-03 Budgets and "Aman dibelanjakan hari ini".** Monthly category and overall budgets with any start day and the last-day fallback, rollover none, surplus or overspend, suggestions from the last 3 months once one full month exists, alerts at 80% and 100% once per threshold per period with quiet hours (`budget-check`), only the user's own share of bills, and "Aman dibelanjakan hari ini" with "cara hitung" (F12). Tests: progress equals Reports; a period starting on the 31st behaves correctly in February. *Depends on:* S-P6-01, S-P6-07, S-P5-07. *Blocked by:* GAP-011 (recurring payments due before period end as an input).

**S-P6-04 Savings goals.** Name, target, optional date, emoji or photo, optional linked account; progress from the linked balance or earmarking contributions with the over-earmark warning; suggested monthly amount and on-track status; milestones at 25, 50, 75 and 100% with an optional percent-only share card; archived goals keep history (F13). *Depends on:* S-P6-01. *Blocked by:* none.

**S-P6-05 Savings insights and the share composer.** Income, spending, net saved, savings rate, change versus last month in rupiah and percent, the fair month-to-date comparison, biggest category changes, budget adherence, goal progress and streaks, computed from the same aggregates as Reports; the composer with percentages and trend by default, rupiah only when enabled for that card (M-061), preview, sending to a chat and image export without account names or balances; deletable cards. *Depends on:* S-P6-01, S-P6-03, S-P6-04, S-P4-02. *Blocked by:* GAP-046 (what counts as a reimbursement), GAP-057 (insight audience versus a card sent to a chat; default A), and the undefined "streaks" figure (proposed gap P6-Q1 in the P6 task file, awaiting a GAP number; streaks only).

**S-P6-06 Monthly recap and circle challenges.** `recap-generate` on the 1st in each supported timezone with a neutral push and story-style recap screens ending in the privacy-safe share card; opt-in circle challenges scored as percent improvement against each member's own baseline, leave anytime, never a ranking by money. *Depends on:* S-P6-05, S-P4-03. *Blocked by:* none (who may start a challenge follows the GAP-059 default).

**S-P6-07 Recurring rules and reminders to the visible text.** Recurring expense and income rules with monthly (month-end safe), weekly, yearly and every-N-days schedules, fixed or variable amounts, reminder offsets as data (three days before and one day before; the third offset is cut off after "and on the" and waits for GAP-011), occurrences that remind only, and the "Berulang" toggle in manual entry. Auto-posting, variable-amount confirmation, prepaid tokens and circle recurring bills wait for the gap. *Depends on:* S-P6-01, S-P4-03. *Blocked by:* GAP-011.

**S-P6-08 Report performance on the reference phone.** A DEMO year of 5,000 transactions renders in under 1 second on the reference mid-range Android phone (F14 acceptance). *Depends on:* S-P6-01. *Blocked by:* GAP-009.

**Checkpoint P6.**

Demonstration:
1. Reports reconcile with the ledger on random ledgers, and insight figures equal report figures for the same period and filters.
2. A budget starting on the 31st behaves correctly in February; an alert fires once per threshold per period and waits for quiet hours to end.
3. A share card contains no rupiah unless enabled for that card; the exported image has no account names or balances.
4. The monthly recap appears on the 1st in each supported timezone (fake clock).
5. The 5,000-transaction year renders under 1 second on the reference phone once GAP-009 names it; until then the slice is reported blocked.

Verification:
```text
pnpm verify
pnpm turbo run test --filter=@finly/domain --filter=@finly/backend --filter=@finly/worker
pnpm --filter @finly/api test:integration
pnpm --filter @finly/api test:authz
pnpm turbo run test:scrub
pnpm --filter @finly/mobile test:e2e
pnpm --filter @finly/web test:e2e
```

### P7 Remaining scope at available depth

**Goal.** Deliver F16 to F21 as far as the available text allows, with the store-mandated privacy functions complete.

**Features covered.** F16, F17, F18, F19, F20 and F21 beyond viewing, each only to the depth of §2 and its cross-references.

**Slices**

**S-P7-01 Privacy Center: export, deletion and consent withdrawal.** A machine-readable privacy export after step-up and outside the SecurityLock, delivered by a short-lived signed URL; account deletion in the app and on the web with step-up, a DeletionRequest, Sign in with Apple token revocation, hard deletion, crypto-shredding of the data key and pseudonymized counterparty snapshots in other users' ledgers; consent withdrawal that applies at once (ADR-053, M-087, facts android-12-play-prominent-disclosure, ios-05-guideline-4-8). Deletion is store-mandated, so it is built on GAP-015 option B, pending the answer on grace period and export contents. *Depends on:* P6. *Blocked by:* GAP-015.

**S-P7-02 Settings and help.** The remaining F19 settings and help content. *Depends on:* S-P7-01. *Blocked by:* GAP-015.

**S-P7-03 Notification preferences and quiet hours.** Preferences per category and channel, push preview privacy and quiet hours, extending the P4 inbox (F17). *Depends on:* S-P4-03, S-P7-02. *Blocked by:* GAP-013, GAP-061, GAP-019 (push previews).

**S-P7-04 Search.** Search over non-encrypted fields of the user's own records (F18). *Depends on:* P6. *Blocked by:* GAP-014.

**S-P7-05 Personal debts.** If GAP-012 option B is approved: an obligation without a bill against a counterparty, settled or forgiven through the existing paths, posting only in its owner's ledger (DATA_MODEL 5.3). *Depends on:* S-P5-06. *Blocked by:* GAP-012, GAP-066.

**S-P7-06 Admin: PDP requests, support access and takedown SLAs.** The PDP request queue with 3x24-hour timers (fact LEG-01), support views with reasoned, time-limited, audited access through `finly_admin_ro` (ADR-051, M-084, M-088), the takedown queue SLAs from P4, and deletion status. *Depends on:* S-P7-01, S-P4-05. *Blocked by:* GAP-016.

**S-P7-07 Guest actions beyond viewing.** For example "Tandai sudah bayar" on the guest page, link delivery and expiry, as GAP-017 decides. *Depends on:* S-P5-12. *Blocked by:* GAP-017.

**Checkpoint P7.**

Demonstration:
1. Account deletion works in the app and on the web, revokes Sign in with Apple tokens, and leaves other users' ledgers balanced with a pseudonymized counterparty.
2. Export runs only after step-up and outside the 24-hour lock.
3. PDP request timers are visible in admin.
4. Every F16 to F21 task is either done or marked blocked with its GAP id in `tasks/todo/P7-remaining-scope.md`.

Verification:
```text
pnpm verify
pnpm --filter @finly/api test:authz
pnpm --filter @finly/api test:integration
pnpm --filter @finly/db test:invariants
pnpm --filter @finly/admin test:e2e
pnpm --filter @finly/mobile test:e2e
pnpm --filter @finly/web test:e2e
```

### P8 Launch hardening

**Goal.** Close the launch blockers: security, performance, operations, stores and legal. Slices here are verification, operations and release work, not features.

**Features covered.** THREAT_MODEL 8.6 to 8.8; §4 environments, backups and observability; store and legal requirements from VERIFIED_FACTS.

**Slices**

**S-P8-01 Staging, production, backups and restore.** Terraform staging and production in ap-southeast-3 with separate KMS keys; Finly's staging and production domains with TLS and CORS (T-P8-004); RDS backups and point-in-time recovery in region; the restore runbook that replays completed deletions before traffic returns; a restore drill running the invariants and aggregate verification (DATA_MODEL 7.3, M-086). *Depends on:* S-P0-12. *Blocked by:* GAP-009 (backup retention, RPO and RTO), GAP-044 (the domains).

**S-P8-02 Real providers behind the transfer register.** Replace mocks where approved: the staff identity provider with MFA in place of the mock OIDC (T-P8-011; ADR-051 chooses it before staging and no earlier slice replaces it), OTP vendor and WhatsApp sender, production FCM and APNs, SES sending and receiving on Finly's domains with SPF, DKIM and Apple relay registration (ADR-055), ML models including the real OCR for screenshot capture that S-P3-04 leaves on the mock (T-P8-018), and the analytics sink; each foreign processor enabled only after its transfer basis is recorded (M-066). *Depends on:* S-P8-01. *Blocked by:* GAP-043, GAP-037, GAP-044, GAP-004, GAP-005 (receipt retention), GAP-022, GAP-040 (the PT owns the Apple, Play Console and WhatsApp accounts), GAP-042 (the mailauth licence in production).

**S-P8-03 Security verification.** Every M-NNN confirmed verified; DAST (tool chosen here, unverified), load and abuse tests (OTP pumping, discovery enumeration, guest scraping, socket floods), security monitoring alerts (M-089), the external penetration test with all critical and high findings fixed and retested, and a breach tabletop against the 3x24-hour notice duty (THREAT_MODEL 8.6, 8.7; fact LEG-01). *Depends on:* S-P8-01, S-P8-02. *Blocked by:* GAP-036 (breach-notice recipient), GAP-009 and GAP-040 (the Play Integrity quota increase, sized from launch volume and requested from the PT's Play Console, T-P8-025).

**S-P8-04 Performance and stability.** Targets on the reference device, the 16 KB check on every release build (fact MOB-05), crash-free session targets, and the F1 capture timing and accuracy targets on release builds with a real enabled source (T-P8-035). *Depends on:* S-P6-08, S-P8-01, S-P8-02, S-P8-03. *Blocked by:* GAP-009, GAP-010 and GAP-045 (a real enabled source).

**S-P8-05 Store readiness.** PT organization accounts with D-U-N-S, developer verification for each Android application id and signing key, the Play Financial features declaration and Data safety form, the App Store 3.2.1(viii) position, the EAS Update decision, the published minimum age in listings, and Universal Links, App Links and guest links with their association files on the production domain (T-P8-042) (facts STORE-01, STORE-02, android-21-developer-verification-indonesia, MOB-08, LEG-04). *Depends on:* S-P7-01, S-P8-01, S-P8-02, S-P8-04. *Blocked by:* GAP-040, GAP-041, GAP-024, GAP-039, GAP-033, GAP-034, GAP-044; GAP-021 blocks nothing while ADR-054's default applies.

**S-P8-06 Legal and compliance evidence.** Engineering inputs for counsel: the DPIA drafted from THREAT_MODEL, the processor transfer register, the dependency and licence register, the list of features that would trigger a licensing reassessment, and PSE registration data. *Depends on:* S-P8-03, S-P8-05. *Blocked by:* GAP-008, GAP-032, GAP-035, GAP-037, GAP-038, GAP-042.

**Checkpoint P8.**

Demonstration:
1. Every launch-blocking gap in section 5.2 is closed, or waived in writing by its owner.
2. Every mitigation M-001 to M-091 is marked verified in THREAT_MODEL with its evidence; the penetration test report shows no open critical or high finding.
3. Performance and crash-free targets are met on the reference device.
4. A restore drill succeeded, with deletions replayed and invariants holding.
5. Builds are approved on the Play closed track and on external TestFlight.

Verification:
```text
pnpm verify
pnpm --filter @finly/api test:authz
pnpm --filter @finly/db test:rls
pnpm --filter @finly/db test:invariants
pnpm turbo run test:scrub
pnpm --filter @finly/mobile check:android-manifest
pnpm --filter @finly/mobile check:16kb
eas build --profile production --platform all
eas submit --platform android
eas submit --platform ios
```

## 4. Dependency diagram

Phases run in order. Arrows show the main slice dependencies inside and across phases; the "*Depends on:*" lines in section 3 are complete within each phase. Slices whose main work waits on a gap have a dashed border.

```mermaid
flowchart LR
  subgraph P0["P0 Foundations"]
    P0_01["S-P0-01 Workspace"]
    P0_03["S-P0-03 Money core"]
    P0_04["S-P0-04 Split engine core"]
    P0_05["S-P0-05 DB and invariants"]
    P0_06["S-P0-06 API and contract"]
    P0_08["S-P0-08 Client shells"]
    P0_11["S-P0-11 iOS extension spikes"]
    P0_12["S-P0-12 Cloud and dev env"]
  end
  subgraph P1["P1 Identity and ledger"]
    P1_01["S-P1-01 OTP sign-in"]
    P1_02["S-P1-02 Balanced books"]
    P1_03["S-P1-03 Offline sync"]
    P1_04["S-P1-04 PIN and step-up"]
    P1_05["S-P1-05 Device trust and lock"]
    P1_08["S-P1-08 Categories and tags"]
    P1_07["S-P1-07 Transfers and list"]
  end
  subgraph P2["P2 Android capture"]
    P2_01["S-P2-01 Notification to inbox"]
    P2_02["S-P2-02 Templates and conformance"]
    P2_03["S-P2-03 Registry and admin"]
    P2_04["S-P2-04 Dedupe and enrichment"]
    P2_08["S-P2-08 First real sources"]
  end
  subgraph P3["P3 Email, iOS, import"]
    P3_01["S-P3-01 Email forwarding"]
    P3_02["S-P3-02 Cross-channel dedupe"]
    P3_04["S-P3-04 Share and upload"]
    P3_06["S-P3-06 Statement import"]
  end
  subgraph P4["P4 Social and realtime"]
    P4_01["S-P4-01 Friends and gateway"]
    P4_03["S-P4-03 Push"]
    P4_04["S-P4-04 Circles"]
  end
  subgraph P5["P5 Bills"]
    P5_01["S-P5-01 Equal split published"]
    P5_02["S-P5-02 Itemized split"]
    P5_05["S-P5-05 Payment methods"]
    P5_06["S-P5-06 Level 1 and settlement"]
    P5_07["S-P5-07 Views, nudges, Traktir"]
    P5_08["S-P5-08 Capture linking"]
    P5_10["S-P5-10 Multi-payer"]
    P5_11["S-P5-11 Circle balances"]
    P5_12["S-P5-12 Guest page"]
  end
  subgraph P6["P6 Planning and reports"]
    P6_01["S-P6-01 Reports"]
    P6_07["S-P6-07 Recurring"]
    P6_03["S-P6-03 Budgets"]
    P6_08["S-P6-08 Performance"]
  end
  subgraph P7["P7 Remaining scope"]
    P7_01["S-P7-01 Privacy Center"]
    P7_05["S-P7-05 Personal debts"]
  end
  subgraph P8["P8 Launch hardening"]
    P8_01["S-P8-01 Staging, prod, restore"]
    P8_02["S-P8-02 Real providers"]
    P8_03["S-P8-03 Security verification"]
    P8_04["S-P8-04 Performance and stability"]
    P8_05["S-P8-05 Store readiness"]
  end
  P0_01 --> P0_03 --> P0_04
  P0_03 --> P0_05 --> P0_06 --> P0_08 --> P0_11
  P0_06 --> P0_12
  P0_08 --> P0_12
  P0_06 --> P1_01 --> P1_02 --> P1_03
  P1_01 --> P1_04 --> P1_05
  P1_03 --> P1_04
  P1_02 --> P1_08 --> P1_07
  P1_02 --> P1_07
  P1_03 --> P2_01 --> P2_02 --> P2_03
  P2_01 --> P2_04
  P2_03 --> P2_04
  P1_07 --> P2_04
  P2_02 --> P2_08
  P2_04 --> P2_08
  P2_04 --> P3_01 --> P3_02
  P0_11 --> P3_04
  P2_04 --> P3_04
  P3_01 --> P3_04
  P2_04 --> P3_06
  P3_01 --> P3_06
  P1_02 --> P4_01 --> P4_03
  P4_01 --> P4_04
  P0_04 --> P5_01
  P4_04 --> P5_01 --> P5_02
  P1_05 --> P5_05 --> P5_06
  P5_01 --> P5_06 --> P5_07 --> P5_08
  P4_03 --> P5_07
  P3_02 --> P5_08
  P5_02 --> P5_10
  P5_06 --> P5_10 --> P5_11
  P5_07 --> P5_11
  P5_02 --> P5_12
  P5_06 --> P5_12
  P5_01 --> P6_01 --> P6_08
  P6_01 --> P6_07 --> P6_03
  P4_03 --> P6_07
  P5_07 --> P6_03
  P6_01 --> P7_01
  P5_06 --> P7_05
  P0_12 --> P8_01 --> P8_02 --> P8_03 --> P8_04 --> P8_05
  P6_08 --> P8_04
  P7_01 --> P8_05
  classDef blocked stroke-dasharray: 5 5
  class P2_08,P3_06,P5_02,P5_10,P5_12,P6_07,P6_08,P7_01,P7_05,P8_02,P8_04,P8_05 blocked
```

## 5. Risks and the gaps that block launch

Answers go to [OPEN_QUESTIONS.md](../docs/OPEN_QUESTIONS.md) by gap id and option letter. Residual security risks are in THREAT_MODEL 9.1.

### 5.1 Delivery risks

| Risk | Effect on the plan | Mitigation in the plan | Gap |
|---|---|---|---|
| The spec stops mid-F15; §7, §8, §11, §12 and §17 are missing | Acceptance tests for F3, F8 and F14 cannot pass; F16 to F21 are shallow | Provisional ADR-033 and ADR-034; blocked slices listed; full reconciliation when restored | GAP-001, GAP-002, GAP-003, GAP-018 |
| No real, consented bank or e-wallet samples | No source can be enabled; F1's 99% gate and promise 1 are unmet at launch | Synthetic `demo_bank` proves the machinery; donation program starts in P1 (5.4) | GAP-045, GAP-010 |
| SIM swap is only partly covered by F9 | The only High residual risk (THREAT_MODEL 9.1) | M-007 default in S-P1-05 | GAP-055 |
| Platform spikes fail (Nest ESM, openapi-typescript on TypeScript 6, share extension with UIScene, SQLCipher with Drizzle, Hermes Intl) | P0 overruns | Named fallbacks in ADR-003, ADR-015, ADR-022, ADR-029, ADR-050 | none |
| Posting-app certificate check cannot be built (M-037) | Fake-package risk stays Medium | P2 spike; ADR-062 revised if it fails | none |
| Flip consumer features change or disappear | "Buka Flip" and Flip links break | Level 1 only, kill switches, no guessed links (ADR-037, ADR-038) | GAP-028, GAP-029 |
| No ML model chosen | Receipt scan and AI fallback run on mocks only | Provider interfaces with fixtures (ADR-032) | GAP-004 to GAP-007 |
| App Store rejects a money-management app not submitted by a licensed institution | iOS launch slips | Counsel review and pre-submission inquiry before external TestFlight | GAP-039 |

### 5.2 Gaps that block launch

| Gap | Owner | What it blocks |
|---|---|---|
| GAP-001, GAP-018 | product | Final reconciliation of every planning document |
| GAP-002, GAP-003 | product | F3 and F8 acceptance; itemized and multi-payer sign-off (S-P5-02, S-P5-10) |
| GAP-009 | product | F14 performance test, backup targets, the Play Integrity quota, P8 gates (S-P6-08, S-P8-01, S-P8-03, S-P8-04) |
| GAP-010, GAP-045 | product | Any enabled capture source and its release-build targets (S-P2-08, S-P3-01, S-P3-06, S-P8-04) |
| GAP-015 | product | Store-mandated deletion and export details (S-P7-01) |
| GAP-017, GAP-044 | product | Guest links, inbound email and deep links on production domains |
| GAP-019 | product | Final push templates and push preview settings (S-P4-03, S-P7-03) |
| GAP-055 | product | SIM-swap defence and account recovery (S-P1-05) |
| GAP-008, GAP-032, GAP-033, GAP-034, GAP-035, GAP-036, GAP-037, GAP-038, GAP-042 | legal | Launch; GAP-032, GAP-035 and GAP-038 also block any external beta |
| GAP-039, GAP-040, GAP-041, GAP-024 | legal, product | Store publishing (S-P8-05); the Play-installed deferred invite run (S-P4-06); GAP-040 also the PT-owned provider accounts and Play quota (S-P8-02, S-P8-03) |
| GAP-043 | engineering | Real OTP in staging and production (S-P8-02) |

### 5.3 Dated items

| Date | Item | Plan response |
|---|---|---|
| About 2026-06-06, possibly passed | Permenkomdigi 9/2026 self-assessment (fact LEG-04) | Counsel confirms now (GAP-033) |
| 2026-09-30 | Android developer verification starts in Indonesia (fact android-21-developer-verification-indonesia) | GAP-041 answered before the first internal-track build |
| 2026-09-30 | Next.js 16.3.7 release (fact S4-05) | Security fast lane (ADR-003, ADR-049) |
| 2026-10-28 | Node 26 becomes LTS (fact S4-01) | Upgrade task after P0 (ADR-003) |
| 2027-01-16 (reported) | PP 33/2026 in force, unverified (fact LEG-02) | GAP-036 |
| 2027-01-27 | Play Contacts policy for API 37+ targets (fact android-22-play-contacts-policy) | Picker-first discovery (ADR-044, GAP-025) |
| 2027-02-01 | 16 KB page alignment required (fact MOB-05) | `check:16kb` from P0 |
| 3 to 4 weeks lead time | OTP sender-ID registration (facts OTP-01, OTP-02) | Vendor shortlist during P1 (GAP-043) |

### 5.4 Decisions and actions needed before each phase

| Before | Needed | From |
|---|---|---|
| P0 | GAP-020 (IDR in sen; work proceeds on ADR-007) | product |
| P1 | Start the sample donation program; OTP vendor shortlist; confirm the PT and apply for D-U-N-S; engage counsel | product, engineering, legal (GAP-045, GAP-043, GAP-040, GAP-008) |
| P1 | GAP-055, GAP-056, GAP-063, GAP-034 | product, legal |
| P2 | GAP-010 source priorities and the first real samples | product (GAP-045) |
| P3 | Product domains | product (GAP-044) |
| P4 | GAP-054, GAP-059, GAP-060, GAP-061, GAP-067, GAP-019, GAP-025 | product |
| P5 | GAP-002, GAP-003, GAP-017, GAP-049 to GAP-053, GAP-058, GAP-064 to GAP-066; written questions to Flip | product, partnership (GAP-028, GAP-029, GAP-030) |
| P6 | GAP-009, GAP-011, GAP-046, GAP-057 | product |
| P7 | GAP-012 to GAP-016 | product |
| P8 and any external beta | All legal gaps in 5.2 | legal |
