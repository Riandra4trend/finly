# Decision log (ADRs)

Status: Draft for approval (2026-09-28)

This log records the engineering decisions behind the Finly plan, as §0.4 requires ("apply your recommendation and record it as an ADR"). It covers §0–§6 and F1–F14 in full, the visible part of F15, and F16–F21 only to the depth of their one-line scope in §2 and their cross-references elsewhere. §7 (split algorithm, worked example, multi-payer settlement plan), §8 (8.1, 8.3, 8.4), §11, §12 and §17 are missing from `docs/SPEC.md`. ADRs that stand in for missing text are marked Proposed and name the gap that will confirm or replace them. Product, legal and partnership questions live in `docs/OPEN_QUESTIONS.md`, not here. External facts are cited by their id in `docs/research/VERIFIED_FACTS.md` (checked 2026-09-28); anything not found there is written "unverified" and stays behind an interface, a default-off flag and a mock.

**How to read.** Accepted means an engineering decision applied in the plan. Proposed means it is applied provisionally so work can start, but it depends on a product or legal answer (a GAP) and will change when that gap closes. Every ADR is dated 2026-09-28 and is part of the draft awaiting approval under §0.1. Ids are never reused or renumbered; a replaced ADR says "Superseded by ADR-NNN". A partly changed ADR keeps its text, says "Amended by ADR-NNN" in its status line and at each changed sentence, and the amending ADR states the rule that now applies.

## Index

| ADR | Title | Status |
|---|---|---|
| ADR-001 | One agent rules file: AGENTS.md | Accepted |
| ADR-002 | Per-phase task files with tasks/todo.md as the index | Accepted; amended by ADR-068 |
| ADR-003 | Toolchain pins and dependency policy | Accepted; amended by ADR-069 and ADR-070 |
| ADR-004 | Module boundaries and added workspace packages | Accepted |
| ADR-005 | Identifier scheme: UUIDv7, separate opaque tokens | Accepted |
| ADR-006 | Money library and allocation method | Accepted |
| ADR-007 | IDR stored in sen (ISO 4217 exponent 2) | Proposed (GAP-020) |
| ADR-008 | Ledger posting and the balance invariant | Accepted; amended by ADR-058 |
| ADR-009 | Ledger account subtypes for F10 account types | Accepted |
| ADR-010 | Report aggregates at daily grain | Accepted |
| ADR-011 | Timezones and calendar periods | Accepted |
| ADR-012 | Multi-tenancy and row-level security | Accepted; amended by ADR-057 |
| ADR-013 | Encryption: KMS envelope, per-field encryption, blind indexes | Accepted |
| ADR-014 | REST API conventions | Accepted; amended by ADR-060 |
| ADR-015 | OpenAPI 3.1 generation and client | Accepted |
| ADR-016 | Offline outbox and sync protocol | Accepted; amended by ADR-059 |
| ADR-017 | Optimistic concurrency and self-claim merging | Accepted |
| ADR-018 | Realtime transport | Accepted |
| ADR-019 | Valkey, BullMQ and the transactional outbox | Accepted |
| ADR-020 | Hosting in AWS Jakarta | Accepted |
| ADR-021 | Mobile baseline: Expo SDK 57 | Accepted |
| ADR-022 | Drizzle 0.45 on server and mobile; encrypted local SQLite | Accepted |
| ADR-023 | Secrets, biometrics and step-up authentication | Accepted; amended by ADR-061 |
| ADR-024 | Android notification capture module | Accepted; amended by ADR-062, ADR-063 |
| ADR-025 | Source registry and signed template distribution | Accepted; amended by ADR-062, ADR-065 |
| ADR-026 | Parser template format, dual interpreters and shared conformance corpus | Accepted |
| ADR-027 | Dedupe fingerprint and cross-channel merge | Accepted |
| ADR-028 | Inbound email through Amazon SES in Jakarta | Accepted |
| ADR-029 | iOS share extension and Android share target | Accepted |
| ADR-030 | iOS App Intents in the app target behind a flag | Accepted |
| ADR-031 | Document scanner | Accepted |
| ADR-032 | ML service boundary and untrusted model output | Accepted |
| ADR-033 | Split engine calculation order (provisional until §7) | Proposed (GAP-002) |
| ADR-034 | Multi-payer obligations (provisional until §7) | Proposed (GAP-003) |
| ADR-035 | Debt simplification algorithm | Accepted |
| ADR-036 | Server-side payment-method visibility enforcement | Accepted |
| ADR-037 | Payment handoff providers and the non-custodial invariant | Accepted |
| ADR-038 | flip_request_link kept behind a default-off flag | Accepted |
| ADR-039 | QRIS validation at EMVCo level only | Accepted |
| ADR-040 | Bank registry model | Accepted |
| ADR-041 | Push delivery: direct FCM and APNs, plus Web Push | Accepted |
| ADR-042 | Deep links and deferred deep links | Accepted |
| ADR-043 | Guest bill access tokens | Accepted |
| ADR-044 | Contact discovery: picker-first with keyed hashes | Accepted |
| ADR-045 | OTP delivery and abuse signals | Accepted |
| ADR-046 | Observability and PII scrubbing | Accepted |
| ADR-047 | Analytics PII policy | Proposed (GAP-022) |
| ADR-048 | Feature flags and remote config: Unleash | Accepted |
| ADR-049 | Web and admin frontend stack | Accepted |
| ADR-050 | Localization | Accepted |
| ADR-051 | Admin console access model | Accepted |
| ADR-052 | Restricted Android permissions guard | Accepted |
| ADR-053 | Data retention and deletion | Accepted |
| ADR-054 | EAS Update disabled in production until the plan is approved | Proposed (GAP-021) |
| ADR-055 | Outbound transactional email | Accepted |
| ADR-056 | Local development stack and mock providers | Accepted |
| ADR-057 | Database roles for admin writes and the outbox relay | Accepted |
| ADR-058 | Annotation edits on posted journal entries | Accepted |
| ADR-059 | Change feed without snapshots | Accepted |
| ADR-060 | Idempotency keys on every mutating request; minimal conflict bodies | Accepted |
| ADR-061 | Extended recent-authentication guard list | Accepted |
| ADR-062 | Android allowlist bound to the build; posting-app certificate check | Accepted |
| ADR-063 | Capture drop rules and the scoped upload credential | Accepted |
| ADR-064 | Journal sources and capture channels for Android share and web upload | Accepted |
| ADR-065 | Two-person rule for parser templates, registry releases and template flags | Accepted |
| ADR-066 | Transport security without certificate pinning in v1 | Accepted |
| ADR-067 | Security tooling chosen in P0 | Accepted |
| ADR-068 | Task file names | Accepted |
| ADR-069 | Workspace toolchain as installed | Accepted |
| ADR-070 | TypeScript compilers, tsconfig presets and the shared vitest config | Accepted |
| ADR-071 | MVP build profile: Fastify, PGlite, in-process jobs, source-only TypeScript packages | Accepted (MVP) |
| ADR-072 | MVP money model: transactions as roots plus adjustments, edits by supersede or reclassification | Accepted (MVP) |
| ADR-073 | MVP identity: server-side PIN lockout, device-bound biometric step-up, resumable onboarding | Accepted (MVP) |
| ADR-074 | MVP receipt OCR: tesseract.js in the API process and a rule-based parser | Accepted (MVP); the fallback engine since ADR-076 |
| ADR-075 | MVP capture channels: provider-agnostic email intake with in-house DKIM, reconciling statement import, time-aware balance check | Accepted (MVP) |
| ADR-076 | Receipt scanning with a hosted vision-language model, tesseract.js as the fallback | Accepted (MVP) |
| ADR-077 | Responsive app shell and the web build on Vercel | Accepted (MVP); amended by ADR-078 and ADR-079 |
| ADR-078 | MVP hosting: the web app on Cloudflare, the API on a DigitalOcean Droplet behind a Cloudflare Tunnel | Accepted (MVP) |
| ADR-079 | The redesign: dark-first theme, five-destination navigation, a month report and an optional payment location | Accepted (MVP) |
| ADR-080 | Verified capture templates come from a redacted, consented sample corpus | Accepted (MVP) |

## Where the spec conflicts in VERIFIED_FACTS.md are resolved

| Item | Resolved by |
|---|---|
| C1 Flip Request Money links | ADR-038, GAP-028 |
| C2 "Buka Flip" on iOS | ADR-037, GAP-029 |
| C3 QRIS validation on upload | ADR-039 |
| C4 OpenAPI 3.1 as the contract | ADR-015 |
| C5 "Tokens and keys only in Keychain/Keystore" | ADR-023 |
| C6 Class 3 biometrics | ADR-023 |
| C7 Share extension and App Intents as Expo modules | ADR-029, ADR-030 |
| Q1 SMS build flavor | ADR-052, GAP-023 |
| Q2 "Redis" and the Socket.IO Redis adapter | ADR-018, ADR-019 |
| Q3 Flip for Business requirements | ADR-037, GAP-030 |
| Q4 Self-hostable analytics | ADR-047, GAP-022 |
| Q5 Expo push service | ADR-041, GAP-037 |
| Q6 ISO 4217 minor units for IDR | ADR-007, GAP-020 |
| Q7 Hosting in Indonesia and raw-email retention | ADR-020, ADR-028, ADR-053 |
| Q8 Deferred deep links through a vendor | ADR-042 |
| Q9 Radix-based components | ADR-049 |
| Q10 Sentry and mobile OpenTelemetry | ADR-046 |
| Q11 EAS Update | ADR-054, GAP-021 |
| Q12 Minimum age 18 | GAP-033, GAP-034 |

---

## ADR-001: One agent rules file: AGENTS.md

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** §0.2 asks for one short rules file for the coding tool (`CLAUDE.md`, `AGENTS.md` or `.cursor/rules`, at most about 150 lines) holding the stack, commands, conventions, boundaries and pointers to the docs. `AGENTS.md` already exists at the repository root and the harness reads it.

**Decision.** `AGENTS.md` is the single rules file, kept to about 150 lines. No `CLAUDE.md` or `.cursor/rules`. P0 updates it with the real commands once the workspace exists.

**Consequences.** One file to keep current. Until P0, every command in the plan is marked planned.

**Alternatives considered.** `CLAUDE.md` alongside `AGENTS.md` (two files drift); `.cursor/rules` (tool-specific).

**Sources.** None external (§0.2).

## ADR-002: Per-phase task files with tasks/todo.md as the index

**Status:** Accepted; amended by ADR-068. **Date:** 2026-09-28.

**Context.** §0.1 requires `tasks/plan.md` and `tasks/todo.md` with vertical slices, S/M tasks, acceptance criteria, verification commands, dependencies and checkpoints. §0.2 asks each task to load only what it needs; §0.3 asks for work a fresh session can resume.

**Decision.** `tasks/plan.md` holds phases P0–P8, slices (S-Pn-NN) and checkpoints. `tasks/todo.md` is a short index: phase, status, link, next task. Tasks live in `tasks/todo/P0.md` to `tasks/todo/P8.md` (amended by ADR-068: the files are named `tasks/todo/Pn-<name>.md`) with ids T-Pn-NNN, size S or M, acceptance criteria, verification commands, dependencies and "Blocked by GAP-NNN" where the spec text is missing.

**Consequences.** A session loads the index and one phase file. `tasks/todo.md` stays the entry point §0.1 names; `docs/PROGRESS.md` records what was verified and how.

**Alternatives considered.** One large `tasks/todo.md` (too big to load per task).

**Sources.** None external (§0.1–§0.3).

## ADR-003: Toolchain pins and dependency policy

**Status:** Accepted; amended by ADR-069 and ADR-070. **Date:** 2026-09-28.

**Context.** §0.9 asks for the latest stable versions, pinned; §0.7 asks that every new dependency be justified (licence, size, maintenance); §4 names pnpm workspaces, Turborepo and strict TypeScript. The verified versions carry traps: TypeScript 7 has no programmatic API (fact S4-04), several tools still need TypeScript 6, and the Nest 12 CLI needs Node 24.15+ on the 24 line (fact S4-10).

**Decision.**
- Node 24 LTS (24.21.0) now, Node 26 after it becomes LTS on 2026-10-28; Node 20 is not allowed (fact S4-01). CI and dev images meet the Nest 12 CLI floor. (Amended by ADR-069: pnpm enforces `^24.15.0` through `devEngines.runtime`; 24.21.0 is pinned in `.nvmrc` and declared in `engines`.)
- pnpm 12.x pinned through `packageManager`/`devEngines`, workspace settings in `pnpm-workspace.yaml`, `minimumReleaseAge` kept and an `allowBuilds` allowlist (fact S4-02). (Amended by ADR-069: pnpm 12.5.1.)
- turbo 2.11.x without config deprecated in 2.9 (fact S4-03). (Amended by ADR-069: turbo 2.11.4.)
- `typescript` 6.0.x is the resolvable package (Nest build and the swagger plugin, typescript-eslint 8.70.1, openapi-typescript). TypeScript 7.0.2 runs under an npm alias for fast `noEmit` checks only. tsconfig has no `baseUrl` and no node10 resolution (fact S4-04). (Amended by ADR-070: `typescript` 6.0.3; TypeScript 7.0.2 is installed only in `@finly/tsconfig` and runs as `tsc7`.)
- ESM for all packages and services. A P0 spike confirms Nest 12 and the swagger plugin under ESM; if that fails, `services/api` builds as CJS and consumes ESM packages through `require(esm)` (fact S4-10).
- Python 3.14 for `services/ml`; 3.13 only if needed wheels are missing (fact S4-20).
- vitest 5.0.2 is the TypeScript test runner. Only its Node engines range is verified (fact S4-01); choosing it is an engineering call. (Amended by ADR-070: with its peer `vite` 8.3.1 and one shared config, `vitest.shared.ts`.) The property-testing library is chosen in P0 (unverified).
- Every new dependency is justified in its PR and listed in a dependency register. Renovate with a fast lane for security releases, because Next.js now ships scheduled security releases (fact S4-05).

**Consequences.** CI runs two TypeScript compilers (6.0.x is authoritative, 7.0.2 is for speed). A Node 26 upgrade task falls due after 2026-10-28. The dependency register feeds the licence review in GAP-042.

**Alternatives considered.** Node 22 (maintenance only); TypeScript 7 only (no programmatic API until 7.1); CJS everywhere.

**Sources.** Facts S4-01, S4-02, S4-03, S4-04, S4-05, S4-10, S4-20. <https://raw.githubusercontent.com/nodejs/Release/main/schedule.json>, <https://registry.npmjs.org/-/package/pnpm/dist-tags>, <https://registry.npmjs.org/-/package/turbo/dist-tags>, <https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/>, <https://docs.nestjs.com/migration-guide>, <https://registry.npmjs.org/vitest>, <https://devguide.python.org/versions/>.

## ADR-004: Module boundaries and added workspace packages

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** §4 lists the apps, services and shared packages and says "share logic, not views". `services/api`, `services/worker` and `services/inbound-email` all need the same transactional posting, encryption and authorization code, while `packages/domain` must stay pure.

**Decision.** Add `packages/db` (server-only Drizzle schema, SQL migrations, RLS policies and roles, invariant triggers, DEMO seed), `packages/backend` (server-only application layer shared by api, worker and inbound-email), `tooling/tsconfig`, `tooling/eslint-config`, `infra/terraform` and `infra/local`. Lint rules enforce: apps and services never import each other; packages never import apps or services; `packages/domain` has no I/O and no internal dependencies; mobile, web and admin never import `packages/db` or `packages/backend`; `@react-navigation/*` is banned in app code (ADR-021). `services/ml` shares contracts only through exported schemas. The full module list with allowed dependencies is in `docs/ARCHITECTURE.md`.

**Consequences.** Boundary violations fail lint instead of review. Posting and crypto code is testable without Nest. A new package needs this ADR updated.

**Alternatives considered.** Worker importing from `services/api` (breaks boundaries); one Nest app with two entry points (couples deploys and scaling).

**Sources.** None external (§4).

## ADR-005: Identifier scheme: UUIDv7, separate opaque tokens

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** The local-first outbox (§4) needs ids before the server sees a record. Circle invites (F7), guest links (F21), inbound addresses (F1) and step-up nonces (F9) act as bearer capabilities and must not be guessable.

**Decision.** Every primary key is a UUIDv7 in column `id`, generated in application code by one helper (`newId`) in `packages/domain`, on the device for offline creates. The server validates the format and never trusts the embedded time for ordering or security. The API exposes plain lowercase UUID strings. Bearer capabilities are separate 256-bit random tokens (base64url; inbound local parts in lowercase base32), stored only as SHA-256 hashes with `expires_at` and `revoked_at`. Whether PostgreSQL 18 offers a native UUIDv7 default is unverified and not relied on.

**Consequences.** Client-generated ids make creates idempotent and keep B-tree locality. Knowing an id grants nothing. A lost token cannot be recovered; the owner issues a new one.

**Alternatives considered.** bigserial (needs a server round trip, enumerable); UUIDv4 (poor index locality); prefixed ULIDs (extra format for no benefit).

**Sources.** None external (§4, §5, F7, F21).

## ADR-006: Money library and allocation method

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** §5 requires integer minor units, a vetted money library for arithmetic and allocation, and a configurable split unit (default Rp 1; Rp 100, Rp 500, Rp 1.000). dinero.js 2.0.2 has no `divide` or `percentage`; `allocate` is its only distribution primitive, and its remainder rule is not one Finly controls (fact S4-19). §7, which defines the split algorithm, is missing (GAP-002).

**Decision.** `packages/domain` wraps dinero.js 2.0.2 (`dinero.js/bigint`) for currency metadata, arithmetic and formatting. Splits use Finly's own `allocateLargestRemainder(total, weights, unit, order)` on bigint: floor each share to the allocation unit, then give the remaining units one at a time to the largest fractional remainders, ties broken by `bill_participants.position` ascending and then participant id. Sub-unit residue (a total that is not a multiple of the unit) goes through the same order, pending GAP-002. Property tests: shares always sum exactly to the total, are deterministic, and differ from the exact proportional share by less than one unit. Every amount carries its currency and no operation mixes currencies, which keeps §2 "Later" multi-currency trips possible.

**Consequences.** Mobile, web and server produce identical splits. When §7 returns, its worked example becomes a golden test; a different residue rule changes only this function.

**Alternatives considered.** dinero `allocate` directly (tie-break not ours); banker's rounding per share (sum can drift); payer absorbs all rounding (a product rule for §7).

**Sources.** Fact S4-19. <https://registry.npmjs.org/dinero.js>, <https://github.com/dinerojs/dinero.js/releases/tag/v2.0.0>.

## ADR-007: IDR stored in sen (ISO 4217 exponent 2)

**Status:** Proposed; needs product confirmation in GAP-020. **Date:** 2026-09-28.

**Context.** §5 stores amounts "in ISO 4217 minor units". ISO 4217 list one and dinero.js 2.0.2 both give IDR an exponent of 2, so Rp 50.000 is stored as 5000000 (fact S4-19, conflict Q6). §5 also says IDR displays without decimals ("Rp 1.250.000"), while captured bank texts can print sen ("Rp1.250.000,00", F1.2).

**Decision.** Follow §5 literally: IDR is stored in sen. The UI formats `id-ID` with 0 fraction digits. User input and split allocation are whole rupiah, enforced by a DB CHECK on user-entered and bill tables (IDR amounts divisible by 100). Captured and imported amounts keep sen as printed and show 2 fraction digits only when the sen part is non-zero. Copying an amount (F5 Level 1) gives plain rupiah digits.

A bill created from a captured payment (F3 "Creating a bill from an auto-captured payment pre-fills the amount and the paying account"; the F8 conversion by reverse and repost) follows one rule:
- The pre-filled bill total and the payer's amount paid are the captured principal rounded down to whole rupiah. Rounding down keeps the bill at or below the money that left the account, so participants never share sen and the remainder `r` (0 to 99 sen) is never negative.
- The payer's converted entry (DATA_MODEL 5.2 rows 1 and 12) credits the paying account with the full captured principal and carries `r` as a separate payer-only line `Dr Exp[c] r` in the bill's category, so the account still moves by exactly the captured amount, the payer alone absorbs at most 99 sen, and the payer's share line still equals their BillShare. No line is added when `r` is zero.
- Any later entry that re-posts that captured payment (for example on void) uses the full captured principal.
- Golden test: Rp 125.000,50 captured (12500050) gives a bill of Rp 125.000 (12500000), a 50-sen payer-only line and a credit of 12500050 to the paying account; Rp 125.000,00 gives no remainder line.
- Pending GAP-020, like the rest of this ADR.

**Consequences.** Every IDR fixture and test uses sen; the allocation unit Rp 1 is 100. If the product owner picks exponent 0 instead (GAP-020 option B), a data migration and a currency override in the money wrapper follow.

**Alternatives considered.** Exponent 0 for IDR (conflicts with §5 and the library); rejecting all sub-rupiah values (breaks bank interest lines in statements).

**Sources.** Fact S4-19; conflict Q6. <https://www.six-group.com/dam/download/financial-information/data-center/iso-currrency/lists/list-one.xml>, <https://registry.npmjs.org/dinero.js>.

## ADR-008: Ledger posting and the balance invariant

**Status:** Accepted; amended by ADR-058. **Date:** 2026-09-28.

**Context.** §5 requires per-user double-entry books in which every entry balances per currency, posted lines are never edited, and corrections are reversing or adjusting entries. F8 gives the posting table; F10 adds transfers, refunds, "Sesuaikan" and "Update saldo" adjustments, and requires every balance to equal the sum of posted lines.

**Decision.** Posting rules (the F8 table, F10 transfers, refunds, adjustments, reversals, debt reclassification) are pure functions in `packages/domain` that return balanced entry drafts per affected user. `packages/backend` persists all entries of one business event in one database transaction, with deterministic idempotency keys, outbox events and daily aggregate updates. The database enforces:
- a deferred constraint trigger that checks at commit that each touched entry's lines sum to zero per currency and that each line's currency equals its account's currency;
- triggers that reject UPDATE and DELETE on lines and any change to a posted entry except `posted` to `void` when a reversal references it (amended by ADR-058: the annotation columns of a posted entry may change, and the account-deletion job may delete).

`pending_review` entries are balanced but excluded from balances and aggregates until posted. Balances are always derived (aggregates plus lines), never stored in a mutable column. Bill conversion (F8) reverses the earlier expense entry and reposts it as the bill payment.

**Consequences.** A bug that produces an unbalanced entry fails at commit instead of corrupting books. Every correction adds rows, so history is complete and tables only grow. Fast balance reads depend on ADR-010.

**Alternatives considered.** Application-only checks (bypassed by bugs); a stored running balance column (drift risk); a separate ledger service (overkill).

**Sources.** None external (§5 Ledger, F8, F10).

## ADR-009: Ledger account subtypes for F10 account types

**Status:** Accepted. Resolves GAP-047. **Date:** 2026-09-28.

**Context.** F10 lists prepaid e-money cards (Flazz, Brizzi), savings or investments held elsewhere, and loans. §5's subtype list has no place for them.

**Decision.** Add subtypes `emoney_card` (asset; top-ups are transfers), `investment` (asset; value changes through "Penyesuaian saldo" adjustments) and `loan` (liability). Credit card fields (`credit_limit_minor`, `statement_day`, `due_day`) and paylater due dates live on `ledger_accounts`.

**Consequences.** Net worth and reports classify these accounts correctly, and F1.7 enrichment can treat e-money top-ups as transfers. No product change.

**Alternatives considered.** Mapping them onto bank or cash (loses reports and top-up transfer logic).

**Sources.** None external (§5, F10).

## ADR-010: Report aggregates at daily grain

**Status:** Accepted. Resolves GAP-048. **Date:** 2026-09-28.

**Context.** F14 says reports read per-user monthly aggregates that a nightly job verifies. F12 budget periods can start on any day, and F14 month-to-date comparisons use the same day range of the previous month. F14 targets a 5,000-transaction year rendering in under 1 second on the §12 reference phone (missing, GAP-009).

**Decision.** `ledger_daily_aggregates` (owner, local `day_on`, ledger account, currency, debit, credit, entry count) are updated in the posting transaction. Monthly, pay-cycle and month-to-date figures are sums over days. A nightly job recomputes from `journal_lines` and alerts on any difference (the F14 verification). A timezone change triggers a recompute job for that user.

**Consequences.** Any period is at most one row per account per day. The 1-second target can only be tested once GAP-009 names the reference phone.

**Alternatives considered.** Monthly aggregates only (cannot serve pay-cycle periods); querying lines directly (risks the F14 target).

**Sources.** None external (F12, F14, F2 insights).

## ADR-011: Timezones and calendar periods

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** §5 stores timestamps in UTC and computes days and months in the user's timezone (default Asia/Jakarta; Asia/Makassar and Asia/Jayapura supported). F12 needs a start day that falls back to the month's last day; F4 has quiet hours 21:00–08:00 local; F15 schedules must be month-end safe; F2 recaps arrive on the 1st.

**Decision.** Store instants in UTC. Compute local days, months, budget periods, reminders, recaps and quiet hours in the user's IANA timezone through `Intl`, in pure `packages/domain` functions with table-driven tests (a 31st start day in February, month-end recurring rules).

**Consequences.** The server has full timezone data; on Hermes, timezone support in `Intl` is unverified and is part of the ADR-050 device test.

**Alternatives considered.** Fixed UTC+7 offsets (breaks Makassar and Jayapura users).

**Sources.** None external (§5, F4, F12, F15).

## ADR-012: Multi-tenancy and row-level security

**Status:** Accepted; amended by ADR-057. **Date:** 2026-09-28.

**Context.** §4 requires row-level security as defense in depth. Drizzle declares RLS policies and roles in schema code since 0.36.0 (fact S4-14).

**Decision.** One database, shared schema. Per-user tables carry `owner_user_id`; shared objects (circles, bills, threads, obligations) are visible through membership. Application authorization in `packages/backend` is primary; RLS is the backstop. Policies are declared in Drizzle (`pgPolicy`, `pgRole`) and read `current_setting('app.user_id')`, set with `SET LOCAL` inside every request or job transaction by the repository wrapper; membership checks go through SECURITY DEFINER helper functions. Roles: `finly_migrator` (owner), `finly_app` (api, no BYPASSRLS), `finly_worker` (RLS on; sets `app.user_id` per affected user; narrow system policies for outbox and jobs), `finly_admin_ro` (audited views only). Amended by ADR-057: `finly_admin_rw` is added for admin writes, and `finly_worker` also serves inbound-email and the outbox relay in the api tasks. Generated SQL is reviewed in PRs, and `test:rls` runs as each role.

**Consequences.** A query outside the wrapper fails closed (no rows) instead of returning other users' rows. Jobs that touch several users switch context per user.

**Alternatives considered.** Schema or database per tenant (heavy at consumer scale); no RLS (violates §4).

**Sources.** Fact S4-14. <https://orm.drizzle.team/docs/rls>, <https://github.com/drizzle-team/drizzle-orm/releases>.

## ADR-013: Encryption: KMS envelope, per-field encryption, blind indexes

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** §4 requires KMS envelope encryption; §1 puts privacy first; UU 27/2022 treats personal financial data as specific personal data (fact LEG-01). AWS KMS is offered in ap-southeast-3 (fact INF-01). expo-sqlite supports SQLCipher (fact MOB-09). §5 asks for an encrypted account number with a blind index.

**Decision.**
- AWS KMS keys in ap-southeast-3. Each user has an AES-256 data key generated through KMS and stored wrapped in `data_keys`; unwrapped keys are cached in memory briefly.
- AES-256-GCM field encryption (versioned ciphertext with key id and nonce) for: payment-method account numbers, e-wallet phone numbers or IDs and holder names; auth phone numbers and emails; guest phone numbers; OTP destinations; settlement destination snapshots; raw capture payloads; email forwarding confirmation codes; device step-up secrets.
- Blind indexes: HMAC-SHA256 under a separate KMS-protected key over normalized values (provider code plus digits for account numbers, E.164 for phones, lower-case email), plus a plaintext last4 for masking ("BCA •••• 4821").
- Object storage: private buckets with SSE-KMS and short-lived signed URLs.
- Amounts, descriptions and merchants rely on storage encryption plus RLS, so they stay searchable and aggregatable.
- Account deletion destroys the user's data key (crypto-shredding). Copies of the wrapped key inside database backups expire with the backup retention window (ADR-053); after that the user's encrypted fields are unreadable in every copy.
- Local development uses a file-based mock KMS. On mobile the SQLCipher key is random and kept in expo-secure-store.

**Consequences.** Encrypted fields support exact lookup through the blind index only, never partial search (relevant to F18, GAP-014). KMS sits on the hot path for key unwraps. Key rotation needs a re-wrap job.

**Alternatives considered.** Database-level encryption only (an SQL injection or dump leaks account numbers); encrypting every column (kills reports and search).

**Sources.** Facts INF-01, LEG-01, MOB-09. <https://api.regional-table.region-services.aws.a2z.com/index.json>, <https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022>, <https://docs.expo.dev/versions/latest/sdk/sqlite/>.

## ADR-014: REST API conventions

**Status:** Accepted; amended by ADR-060. **Date:** 2026-09-28.

**Context.** §4 makes REST with OpenAPI 3.1 the contract for mobile, web and admin; §0.8 requires validation at trust boundaries. Nest 12 adds `StandardSchemaValidationPipe`, a `schema` option on route decorators and `StandardSchemaSerializerInterceptor` (fact S4-10); zod 4.6.5 implements Standard JSON Schema (fact S4-17).

**Decision.** `/v1` paths (admin under `/admin/v1`), camelCase JSON, money as `{ amountMinor: string, currency }`, `application/problem+json` errors with stable snake_case codes, cursor pagination, ETag/If-Match on versioned resources, `Idempotency-Key` on creating POSTs (amended by ADR-060: on every mutating request, with named exceptions), and the codes `recent_auth_required` and `security_locked`. Requests are validated with Nest 12's Standard Schema pipe and zod schemas from `packages/validation`; responses are serialized through the same schemas, so masked and revealed DTOs cannot be mixed. Details are in `docs/API.md`.

**Consequences.** One set of zod schemas drives validation, serialization, the OpenAPI document and client types. Clients localize errors by code; error bodies never carry amounts, names, account numbers or captured text.

**Alternatives considered.** class-validator DTOs (duplicate schemas); GraphQL (not in §4).

**Sources.** Facts S4-10, S4-17. <https://docs.nestjs.com/techniques/validation>, <https://github.com/nestjs/nest/releases/tag/v12.0.0>, <https://zod.dev/json-schema>.

## ADR-015: OpenAPI 3.1 generation and client

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** §4 requires OpenAPI 3.1. `@nestjs/swagger` 12.0.2 emits 3.0.0 by default, Nest's built-in zod conversion requests the openapi-3.0 target, and `nestjs-zod` does not declare Nest 12 support (conflict C4, facts S4-11, S4-17). The working combination is untested. openapi-typescript 7.13.0 declares peer `typescript ^5.x` (fact S4-18).

**Decision.** `@nestjs/swagger` 12.0.2 with `DocumentBuilder.setOpenAPIVersion('3.1.0')` and an explicit `standardSchemaConverter` that calls zod-openapi 6.0.2 with `openapiVersion: '3.1.0'`. Do not rely on Nest's built-in zod conversion and do not use `nestjs-zod`. CI emits the document, validates it as OpenAPI 3.1 and fails on drift. Client: openapi-typescript 7.13.0 plus openapi-fetch 0.17.0 with thin TanStack Query helpers, generated code committed. A P0 spike confirms both the 3.1 emit and openapi-typescript under TypeScript 6.0.x; fallbacks are `@asteasolutions/zod-to-openapi` 9.1.0 (generator V31, outside Nest) for the document and orval 8.38.0 for the client. Realtime payloads are documented as 3.1 webhooks-style schemas.

**Consequences.** The P0 spike gates all API work. Any schema change regenerates `packages/api-client`, and CI fails on an uncommitted diff.

**Alternatives considered.** `@asteasolutions/zod-to-openapi` 9.1.0 as the primary path; accepting 3.0 (violates §4); `@hey-api/openapi-ts` (pre-1.0, needs an exact pin).

**Sources.** Facts S4-11, S4-17, S4-18; conflict C4. <https://github.com/nestjs/swagger/blob/master/lib/fixtures/document.base.ts>, <https://docs.nestjs.com/openapi/introduction>, <https://registry.npmjs.org/nestjs-zod>, <https://registry.npmjs.org/zod-openapi/6.0.2>, <https://registry.npmjs.org/openapi-typescript>, <https://registry.npmjs.org/orval>.

## ADR-016: Offline outbox and sync protocol

**Status:** Accepted; amended by ADR-059. **Date:** 2026-09-28.

**Context.** §4 makes mobile local-first with an outbox of pending mutations. F10 requires that "retrying a sync after a network failure never duplicates a transaction", and F1.3 syncs captures in batches. The expo-sqlite libSQL sync is removed in the SDK 58 beta (fact MOB-09).

**Decision.** Mobile writes the local SQLite row and an outbox row (client id, entity, op, payload, idempotency key, attempts) in one local transaction. A drainer sends outbox rows FIFO per entity when online, each with its `Idempotency-Key`, and replaces local rows with the server's canonical response. Pull sync uses `GET /v1/sync/changes?cursor=<seq>` over the per-user `change_feed` (entity, id, version, op, snapshot), with tombstones for deletions (amended by ADR-059: the feed stores no snapshot, and sync returns each entity's current state); realtime hints trigger a pull. Ledger changes are append-only, so conflicts arise only on versioned aggregates: `409 version_conflict` marks the local draft as conflicted and the UI asks the user (the client refetches the current state first, ADR-060). After a bounded number of failures an item moves to a visible "Gagal disinkronkan" list and is never silently dropped. Android captures sync through `POST /v1/captures:batch` with per-item client ids. Web uses the same REST API without an outbox (online only, except drafts).

**Consequences.** The server keeps a per-user change feed; mobile needs a conflict screen for drafts; replays are safe by construction.

**Alternatives considered.** libSQL sync (removed in SDK 58); CRDTs (not needed with an append-only ledger).

**Sources.** Facts MOB-09, MOB-10. <https://expo.dev/changelog/sdk-58-beta>, <https://orm.drizzle.team/docs/sqlite/connect-expo-sqlite>.

## ADR-017: Optimistic concurrency and self-claim merging

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** F3: "Five people claiming items at the same moment lose no updates (version checks)". F3 step 9: edits after publishing create a new version.

**Decision.** Versioned aggregates use `version` columns and If-Match. Self-claim uses operation endpoints (claim or unclaim an item, with a weight) that the server applies as idempotent set operations under a row lock on the bill, bumping `bills.version` and broadcasting `bill.updated`; clients never overwrite the whole assignment list. Publish and edit-after-publish require If-Match on the bill version.

**Consequences.** Claims on one bill are serialized, which is fine within the F3 limit of 50 participants. Clients must handle `409 version_conflict` on publish.

**Alternatives considered.** Whole-document PUT with a version (forces retries under contention); last write wins (loses updates).

**Sources.** None external (F3, F7).

## ADR-018: Realtime transport

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** §4 names Socket.IO with the Redis adapter. The classic `@socket.io/redis-adapter` has no connection state recovery and drops packets to other servers during an outage; `@socket.io/redis-streams-adapter` resumes the stream and works with Valkey; both need sticky sessions (fact S4-12, conflict Q2).

**Decision.** Socket.IO 4.8.x through `@nestjs/platform-socket.io` 12.1.1 in `services/api`, with `@socket.io/redis-streams-adapter` 0.3.1 on Valkey, connection state recovery enabled and sticky sessions at the load balancer. `@nestjs/platform-socket.io` 12.1.1 pins socket.io 4.8.3; P0 checks whether 4.8.4 needs a pnpm override (fact S4-10). Authentication at handshake with the access token. Rooms per user, thread, circle and bill are joined only after a server-side membership check. Events are hints `{ type, entityId, version }` with no amounts, names or payment details; clients refetch through REST.

**Consequences.** Every hint costs a REST fetch. Leaving or being removed from a circle, and blocking, must evict sockets from the affected rooms.

**Alternatives considered.** `@socket.io/redis-adapter` 8.3.0 (the spec text); server-sent events (no bidirectional claim UX); a managed pub/sub vendor (data residency).

**Sources.** Facts S4-12, S4-10; conflict Q2. <https://socket.io/docs/v4/redis-streams-adapter/>, <https://socket.io/docs/v4/redis-adapter/>, <https://registry.npmjs.org/@nestjs/platform-fastify>.

## ADR-019: Valkey, BullMQ and the transactional outbox

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** §4 names Redis for data and BullMQ jobs. Redis 8 and later are RSALv2/SSPLv1/AGPLv3 and ElastiCache offers no Redis 8; it offers Valkey 7.2 to 9.1 (fact S4-16). BullMQ requires `maxmemory-policy noeviction`, which ElastiCache Serverless cannot set (facts S4-13, INF-04, conflict Q2).

**Decision.** "Redis" in the spec means a Redis-protocol store: Valkey (BSD-3-Clause) locally and in production, using Redis-7.2-compatible commands. Production runs one node-based ElastiCache Valkey cluster with a custom parameter group `maxmemory-policy=noeviction`, shared by BullMQ, the Socket.IO streams adapter and rate-limit counters (all keys with TTLs). No evicting cache in v1; a separate cluster if one is ever needed. No ElastiCache Serverless. BullMQ 6.3.x with `@nestjs/bullmq` 12.0.0 and bullmq-otel 2.0.1; reminders, recaps, nightly verification and retention purges run on Job Schedulers. Every state change with side effects writes `outbox_events` in the same database transaction; a relay in the api instances (`SELECT ... FOR UPDATE SKIP LOCKED`) enqueues BullMQ jobs and emits realtime hints. Handlers are idempotent on the outbox event id.

**Consequences.** No lost or phantom side effects when a transaction rolls back. One cluster carries queue, realtime and rate limits, so its sizing and Multi-AZ cost in ap-southeast-3 are checked before staging.

**Alternatives considered.** Redis OSS 7.1 on ElastiCache (older line); the BullMQ PostgreSQL backend (less battle-tested, per BullMQ); separate queue and cache clusters from day one (cost).

**Sources.** Facts S4-13, S4-16, INF-04; conflict Q2. <https://docs.bullmq.io/guide/going-to-production>, <https://github.com/taskforcesh/bullmq/blob/master/docs/gitbook/guide/redis-tm-hosting/aws-elasticache.md>, <https://redis.io/legal/licenses/>, <https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/engine-versions.html>, <https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/RedisConfiguration.html>.

## ADR-020: Hosting in AWS Jakarta

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** §4 hosts primary data in Indonesia, on AWS Jakarta or GCP Jakarta. PP 71/2019 Pasal 21 lets private PSEs store data inside or outside Indonesia, so this is a PDP-risk and business choice, not a legal mandate (fact LEG-05, conflict Q7). AWS lists RDS for PostgreSQL, ElastiCache, KMS, WAF, S3, ECS, SES and CloudFront in ap-southeast-3; SES has no SMTP endpoint there (fact INF-01); SES receiving runs there (fact INF-03). GCP asia-southeast2 offers Cloud SQL, Memorystore and KMS (fact INF-02). No managed inbound email service in GCP Jakarta was found, but that absence is an inference, not a verified fact (fact INF-02).

**Decision.** AWS ap-southeast-3 for all primary data and services: RDS PostgreSQL 18 (17 acceptable), confirmed with `describe-db-engine-versions` in the region before pinning; node-based ElastiCache Valkey (ADR-019); private S3 buckets; KMS; SES receiving and the SES v2 API (ADR-028, ADR-055); containers on ECS (Fargate availability in the region unverified); CloudFront; WAF; a NAT gateway with static egress IPs. Terraform with dev, staging and prod. Local and CI run PostgreSQL 18. GCP asia-southeast2 is the documented fallback for the data tier.

**Consequences.** The whole stack, including inbound email, stays in Indonesia. Exact creatable versions are confirmed with an AWS account before IaC pins them. Static egress IPs are ready if a partner requires allowlisting (Flip for Business does, fact flip-business-onboarding).

**Alternatives considered.** GCP Jakarta (no in-region managed inbound email identified); hosting outside Indonesia (PDP transfer burden).

**Sources.** Facts INF-01, INF-02, INF-03, S4-15, LEG-05; conflict Q7. <https://api.regional-table.region-services.aws.a2z.com/index.json>, <https://docs.aws.amazon.com/general/latest/gr/ses.html>, <https://docs.aws.amazon.com/AmazonRDS/latest/PostgreSQLReleaseNotes/postgresql-release-calendar.html>, <https://docs.cloud.google.com/sql/docs/postgres/locations>, <https://peraturan.bpk.go.id/Details/122030/pp-no-71-tahun-2019>.

## ADR-021: Mobile baseline: Expo SDK 57

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** §4 asks for the latest Expo SDK with the New Architecture and Expo Router. SDK 57 is the latest stable; SDK 58 is in beta and waits on React Native 0.88 (fact MOB-01). Google Play requires API 36 targets since 2026-08-31 (fact MOB-04); release builds must support 16 KB pages from 2027-02-01 (fact MOB-05); UIScene becomes mandatory with the next major iOS SDK (fact MOB-06).

**Decision.** `expo ~57.0.25` (at least 57.0.23), React Native 0.86.3, React 19.2.3, Hermes V1 (no JSC fallback, fact MOB-19), New Architecture (mandatory, fact MOB-02). Device floor iOS 16.4 and Android 7.0 (API 24); compile and target SDK 36 (fact MOB-03). EAS images `macos-tahoe-26.5-xcode-26.6` and `ubuntu-26.04-jdk-17-ndk-r27b-sdk-57`. `ios.enableSceneSupport` (an `expo-build-properties` option) on from P0. expo-router 57.0.23 with `@react-navigation/*` imports lint-banned, full hrefs, `Redirect` and `unstable_settings.anchor` (fact MOB-07). Every native dependency must work on the New Architecture. A CI 16 KB alignment check runs on release builds. The SDK 58 upgrade is its own task after SDK 58 is stable. The PWA is the fallback below the device floor.

**Consequences.** Development builds only (no Expo Go). Bridge-only native libraries are rejected unless proven through interop. Users on older phones get the web app.

**Alternatives considered.** Starting on the SDK 58 beta (unstable); staying on an older SDK (fails the Play target rule).

**Sources.** Facts MOB-01 to MOB-07, MOB-19. <https://docs.expo.dev/versions/latest/>, <https://expo.dev/changelog/sdk-57>, <https://docs.expo.dev/guides/new-architecture/>, <https://developer.android.com/google/play/requirements/target-sdk>, <https://developer.android.com/guide/practices/page-sizes>, <https://developer.apple.com/news/upcoming-requirements/>, <https://docs.expo.dev/build-reference/infrastructure/>, <https://docs.expo.dev/router/migrate/sdk-55-to-56/>.

## ADR-022: Drizzle 0.45 on server and mobile; encrypted local SQLite

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** §4 names expo-sqlite with Drizzle on mobile and Drizzle with SQL migrations on the server. drizzle-orm 0.45.3 is the stable line (0.45.2 fixed an SQL-injection bug) and v1 is still an RC whose migration folder format differs; Drizzle's current docs describe v1 (facts MOB-10, S4-14). expo-sqlite 57.0.3 supports SQLCipher through `useSQLCipher` (fact MOB-09).

**Decision.** drizzle-orm >=0.45.3 and drizzle-kit 0.31.x for both PostgreSQL and expo-sqlite 57.0.3; both move to v1 together after GA. expo-sqlite with `useSQLCipher` and `PRAGMA key` from expo-secure-store; on-device migrations with `useMigrations`. Local tables: cached ledger subset, drafts, outbox, sync cursor. No financial data in Zustand `persist` (fact MOB-18).

**Consequences.** One ORM and one migration format per phase. The team needs the 0.x docs or source, since Drizzle's default docs now describe v1.

**Alternatives considered.** Drizzle v1 RC now (untested expo migrator, changed docs); raw SQL on the device.

**Sources.** Facts MOB-09, MOB-10, S4-14, MOB-18. <https://registry.npmjs.org/drizzle-orm>, <https://orm.drizzle.team/docs/sqlite/upgrade-v1>, <https://github.com/drizzle-team/drizzle-orm/releases>, <https://docs.expo.dev/versions/latest/sdk/sqlite/>.

## ADR-023: Secrets, biometrics and step-up authentication

**Status:** Accepted; amended by ADR-061. **Date:** 2026-09-28.

**Context.** §4 says "Tokens and keys only in Keychain/Keystore", but on Android expo-secure-store stores values in SharedPreferences encrypted with a Keystore key (fact MOB-16, conflict C5). F9 asks for Class 3 biometrics for sensitive actions, but expo-local-authentication is a UI gate without a CryptoObject and allows device-credential fallback unless disabled (fact MOB-15, conflict C6). F9 also requires the API, not only the UI, to enforce re-authentication.

**Decision.**
- Tokens in expo-secure-store with `WHEN_UNLOCKED_THIS_DEVICE_ONLY`. Crypto-bound secrets (the device step-up secret) use expo-secure-store `requireAuthentication` (BIOMETRIC_STRONG CryptoObject on Android, `biometryCurrentSet` on iOS).
- expo-local-authentication is only a UX gate; for sensitive actions it runs with `biometricsSecurityLevel: 'strong'` and `disableDeviceFallback: true`, with the Finly PIN as the fallback (fact android-18-biometric-flag-secure).
- The threat model states that Android secure-store values are Keystore-encrypted in SharedPreferences, not stored in Keystore. Leftover Keychain items are wiped on first launch after a reinstall. A biometric enrolment change invalidates the secret and requires re-enrolment with the PIN.
- Step-up: `POST /v1/auth/reauth` with either the PIN (verified server-side against `pin_credentials`, which also enforces the F9 rules for 5 and 10 wrong PINs) or an HMAC of a server nonce made with the biometric-unlocked device secret. It creates a `reauth_grant` bound to the session (default 5 minutes, configurable). The API guard `@RequiresRecentAuth` covers revealing account numbers, payment-method changes, export, phone or email change, account deletion and new-device approval (amended by ADR-061: also widening payment-method visibility, PIN change, step-up enrolment, sign-in identity link and unlink, and export download).
- The offline app lock uses a local PIN verifier.
- A native Keystore-bound BiometricPrompt module is built only if the P1 spike shows `requireAuthentication` is insufficient.

**Consequences.** A spoofed "biometric OK" from the client grants nothing. Users re-enrol after changing biometrics.

**Alternatives considered.** Trusting a client flag (spoofable); a native module from day one (more native code).

**Sources.** Facts MOB-15, MOB-16, android-18-biometric-flag-secure; conflicts C5, C6. <https://docs.expo.dev/versions/latest/sdk/securestore/>, <https://raw.githubusercontent.com/expo/expo/sdk-57/packages/expo-secure-store/android/src/main/java/expo/modules/securestore/encryptors/AESEncryptor.kt>, <https://docs.expo.dev/versions/latest/sdk/local-authentication/>, <https://developer.android.com/reference/android/hardware/biometrics/BiometricManager.Authenticators>.

## ADR-024: Android notification capture module

**Status:** Accepted; amended by ADR-062 and ADR-063. **Date:** 2026-09-28.

**Context.** §3.2 and F1.1–F1.3 require consent after a prominent disclosure, an in-listener allowlist that drops everything else in memory, OEM guides, a health indicator, `requestRebind`, an email fallback on low-RAM devices, tolerance for hidden OTP content, and a pending entry within 5 seconds. Verified behaviour: listeners cannot be bound on low-RAM devices on Android 10 and below, and work-profile listeners are ignored (fact android-10-nls-lowram-rebind); Android 15+ withholds unredacted OTP content from untrusted listeners (fact android-11-sensitive-notifications); Play's disclosure must immediately precede the request and need affirmative action (fact android-12-play-prominent-disclosure).

**Decision.**
- A local Expo module with the stable Modules DSL and its own `build.gradle`, plus a config plugin that adds the NotificationListenerService and a `<queries>` list of allowlisted packages (no QUERY_ALL_PACKAGES) (facts MOB-11, android-open-installed-app, STORE-01).
- `onNotificationPosted` checks the package against the in-memory allowlist from the verified signed registry (ADR-025) first and returns immediately otherwise, with no logging (amended by ADR-062: the allowlist is also bound to the build and checked against the posting app's signing certificate).
- Allowlisted text is parsed by the Kotlin interpreter (ADR-026). The candidate and the raw text (for on-device Review Inbox display, with a TTL) go to an encrypted local queue (AES-GCM, Android Keystore key). The module emits an event so the app shows the pending entry within 5 seconds; WorkManager syncs batches with a network constraint (amended by ADR-063: drop rules run before queueing, and uploads use a scoped capture credential).
- Health: last captured time, `isNotificationListenerAccessGranted`, `requestRebind` on disconnect, a warning on Beranda. Low-RAM devices on API 29 and below fall back to email; work-profile listeners are documented as unsupported.
- Redacted (OTP-hidden) notifications produce partial candidates that are never auto-confirmed.
- A prominent disclosure with an explicit "Setuju" button immediately before opening Notification Access, stored as a ConsentRecord. The F9 self-test allowlists the app's own package only during the test.
- Battery guides link to the battery optimization settings list and never request a direct exemption (fact android-19-oem-background-killing). Per-OEM guides are remote data.
- An instrumentation test proves that non-allowlisted notifications are never persisted, logged or transmitted.

**Consequences.** Raw notification text stays on the phone except for opted-in AI fallback or sample donation (ADR-053). Per-OEM settings paths are unverified and need device tests on phones popular in Indonesia.

**Alternatives considered.** Experimental inline modules; parsing in JS (the listener may run without JS); AccessibilityService (prohibited, ADR-052).

**Sources.** Facts MOB-11, android-10-nls-lowram-rebind, android-11-sensitive-notifications, android-12-play-prominent-disclosure, android-19-oem-background-killing, android-open-installed-app, STORE-01. <https://docs.expo.dev/modules/overview/>, <https://developer.android.com/reference/android/service/notification/NotificationListenerService>, <https://developer.android.com/about/versions/15/behavior-changes-all>, <https://support.google.com/googleplay/android-developer/answer/10144311?hl=en>, <https://developer.android.com/training/monitoring-device-state/doze-standby>, <https://developer.android.com/training/package-visibility/declaring>.

## ADR-025: Source registry and signed template distribution

**Status:** Accepted; amended by ADR-062 and ADR-065. **Date:** 2026-09-28.

**Context.** F1.1 asks for a server-managed, versioned, signed source registry cached on the device, with identifiers collected from official store listings and real samples, never guesses. §0.5 requires unverified integrations to be marked "unverified" in the admin console. §17's priority list is missing (GAP-010).

**Decision.** Server tables hold sources, identifiers (package names, sender domains) and templates with verification status and evidence. Staff publish a SourceRegistryRelease: a JSON bundle of verified identifiers and approved templates, signed with a KMS asymmetric key (ECDSA P-256; verification on API 24 is unverified and confirmed in the P2 spike). Devices and services fetch it with ETag, verify it against pinned public keys (with a rotation list) and cache it. Unverified identifiers are never shipped and show as "unverified" in the admin console. Each template has an Unleash flag for staged rollout and a kill switch, and cannot be published unless the conformance corpus passes (ADR-026). Amended by ADR-062: on Android the runtime allowlist is the intersection of the signed registry and the package list compiled into the release, and verified identifiers carry signing-certificate digests. Amended by ADR-065: template approval, registry releases and template flag changes need a second staff member.

The initial verified Android package list is exactly the 20 packages in the VERIFIED_FACTS table "Android package names for the source allowlist" (facts pkg-* and flip-android-package), matched case-sensitively and re-checked against their Play listings before each registry release. Notes carried from those facts: the `com.shopee.id` parser must be strict because that app also posts shopping and promo notifications; the Gojek app package for GoPay is unverified and not allowlisted. No bank sender email domain is verified yet (GAP-045). Source priority waits for §17 (GAP-010).

**Consequences.** An allowlisted package produces nothing until a template for it is enabled, and enabling needs real consented samples (GAP-045). Templates update without an app release; a new Android package needs one (ADR-062).

**Alternatives considered.** Templates baked into app releases (no hot updates); unsigned remote config (tampering risk).

**Sources.** Facts pkg-gopay, pkg-ovo, pkg-dana, pkg-shopeepay, pkg-linkaja, pkg-bca-mobile, pkg-mybca, pkg-livin, pkg-brimo, pkg-bni, pkg-bsi, pkg-jago, pkg-seabank, pkg-blu, pkg-octo, pkg-permata, flip-android-package (each cites its Google Play listing, for example <https://play.google.com/store/apps/details?id=id.flip&hl=en_US&gl=ID>).

## ADR-026: Parser template format, dual interpreters and shared conformance corpus

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** F1.2 says templates are data with match conditions, regular expressions with named groups and Indonesian normalizers; §4 says the TypeScript and Kotlin interpreters must pass one shared conformance corpus; F1 requires amount, direction and account to be correct for at least 99% of the corpus. Android 15+ may redact OTP content (fact android-11-sensitive-notifications).

**Decision.**
- Templates are JSON validated by a zod schema in `packages/parsers`, exported as JSON Schema for Kotlin: id, `source_code`, channel (`android_notification`, `email`, `share_text`, `import_csv`, `import_pdf`), semver, `min_interpreter_version`, match conditions (package, sender domain, title or subject regex, contains), extract rules (regex with named groups) and per-field normalizers from a fixed, versioned set: `amount_id` for "Rp1.250.000,00", "IDR 1,250,000.00" and "Rp 50rb"; `date_id` with Indonesian months (Mei, Agu/Agt, Okt, Des); direction and channel-type maps; account hint last4; reference.
- Regex dialect is a restricted subset valid in both JavaScript and Java: no lookaround, no backreferences, no atomic or possessive groups, flags `i` and `m` only, group names `[a-zA-Z][a-zA-Z0-9]*`, input capped at 4 KB.
- Output is a ParsedCandidate with per-field confidence and provenance.
- The TypeScript interpreter lives in `packages/parsers`, the Kotlin interpreter in the notification-capture module.
- The corpus is `packages/parsers/corpus`, one JSON file per sample: input, expected candidate, consent reference, redaction note, synthetic flag. Redacted samples are included.
- CI requires identical outputs from both runners on 100% of samples and at least 99% amount, direction and account accuracy on real samples per enabled source. Synthetic samples test the machinery and never count as verification.

**Consequences.** No engine-specific regex drift and no ReDoS-prone constructs. Some bank formats may need several simpler rules instead of one clever regex.

**Alternatives considered.** Full regex support (engine differences, ReDoS); a DSL compiled to both languages (more tooling); a WASM interpreter on Android (heavier listener).

**Sources.** Fact android-11-sensitive-notifications. <https://developer.android.com/about/versions/15/behavior-changes-all>.

## ADR-027: Dedupe fingerprint and cross-channel merge

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** F1.6 defines a fingerprint (user, direction, amount, currency, account hint, reference if present, 10-minute bucket) plus fuzzy matching within 15 minutes across channels, and handling of reposted and updated notifications. F1 requires that the same transaction by notification and by email yields exactly one entry; F8 links captures to bill entries instead of creating new ones.

**Decision.** `packages/domain` builds the canonical tuple (user id, direction, `amount_minor`, currency, normalized account hint, reference if present, 10-minute UTC bucket); the server stores HMAC-SHA256 of it under a server key. Exact matches in the same or adjacent bucket merge. Fuzzy matching within 15 minutes across channels merges when user, direction, amount and currency match, account hints are equal or one is missing, and references do not conflict. A merge creates one DedupeGroup with several CaptureLinks (provenance). A candidate matching an already posted entry links to it instead of creating a new one. On Android, reposted or updated notifications are deduped locally by package, notification key and content hash before upload.

**Consequences.** Low-entropy amounts cannot be brute-forced from stored fingerprints. Two genuine identical payments within 15 minutes and without references can merge wrongly, so an automatic merge must be undoable from the Review Inbox (F1.8 undo).

**Alternatives considered.** Plain SHA-256 (brute-forceable); exact-only matching (misses channels without references).

**Sources.** None external (F1.6, F1 acceptance criteria, F8).

## ADR-028: Inbound email through Amazon SES in Jakarta

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** F1 email forwarding: a random rotatable address per user, mail only from verified bank sender domains, DKIM/ARC checks where available, unverified mail never auto-confirmed, everything else dropped, raw email kept at most 7 days by default. Among the checked providers only SES receiving runs in Jakarta; Postmark keeps content at least 7 days in the US; the SES SNS action carries at most 150 KB; SES gives no ARC verdict (facts INF-01, INF-03, conflict Q7). mailauth 7.1.0 verifies DKIM, ARC, SPF and DMARC, with breaking verdict changes in 6.0.0 and 7.0.0 (fact LIB-01).

**Decision.** SES receiving in ap-southeast-3 with a receipt rule for the inbound subdomain (domain per GAP-044) and an S3 action to a KMS-encrypted bucket with a 7-day lifecycle; the S3 object is the source of truth and the notification reaches the service through SNS to SQS. `services/inbound-email` reads the raw MIME, re-verifies DKIM, ARC, SPF and DMARC with mailauth 7.1.0 (exact pin), parses with postal-mime 4.0.0, resolves the recipient to an active inbound address and accepts only mail from verified sender domains in the registry. Accepted mail becomes a CaptureEvent with raw payload retention (7 days default, configurable) and a parse job. Mail failing authentication is marked "unverified" and never auto-confirmed. Everything else is deleted immediately and not logged. Gmail forwarding-confirmation detection stays behind a flag until its sender identity is verified from real samples. Locally, a mock drops `.eml` fixtures into the same pipeline. A regression corpus of consented bank emails guards against mailauth verdict changes.

**Consequences.** Inbound mail never leaves Indonesia. Until GAP-045 verifies bank sender domains, the pipeline runs end to end only with mocks and fixtures.

**Alternatives considered.** Postmark, SendGrid, Mailgun, Cloudflare Email Routing (all process outside Indonesia or at an unstated location).

**Sources.** Facts INF-01, INF-03, LIB-01; conflict Q7. <https://docs.aws.amazon.com/ses/latest/dg/receiving-email-action-sns.html>, <https://docs.aws.amazon.com/ses/latest/dg/receiving-email-notifications-contents.html>, <https://postmarkapp.com/support/article/how-long-are-inbound-and-outbound-messages-stored-in-activity>, <https://registry.npmjs.org/mailauth>, <https://registry.npmjs.org/postal-mime>.

## ADR-029: iOS share extension and Android share target

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** §3.1 and F1 need an iOS Share Extension that accepts images and text and hands off through an App Group, with OCR and parsing in the main app or on the server because extensions have tight memory limits. The Expo Modules API does not create extension targets (conflict C7, facts MOB-13, MOB-21). Apple publishes no numeric memory limit for extensions (fact ios-04-share-extension-memory).

**Decision.** A native Swift Share Extension target created with `@bacons/apple-targets` 5.0.0 (MIT), with no JavaScript runtime. It accepts images and text, downscales images, writes items to the App Group container and returns. An app-side Expo module (`app-group-inbox`) drains the App Group inbox into the outbox; OCR and parsing run in the main app or on the server, and the user confirms in the app. The memory budget is set by measuring on the oldest supported iPhone. The Android share target uses expo-sharing intent filters. A P0 spike builds this on EAS with UIScene enabled.

**Consequences.** Two small native pieces instead of one module. The extension never holds tokens or talks to the network.

**Alternatives considered.** expo-share-extension (compatibility table stops at SDK 54); expo-sharing's experimental iOS receive-share (opens the main target, not supported by Apple); React Native inside the extension (memory).

**Sources.** Facts MOB-13, MOB-21, ios-04-share-extension-memory; conflict C7. <https://registry.npmjs.org/@bacons/apple-targets>, <https://github.com/EvanBacon/expo-apple-targets/blob/main/packages/apple-targets/LICENSE>, <https://docs.expo.dev/modules/inline-modules-reference.md>, <https://docs.expo.dev/versions/latest/sdk/sharing/>, <https://developer.apple.com/library/archive/documentation/General/Conceptual/ExtensibilityPG/ExtensionCreation.html>.

## ADR-030: iOS App Intents in the app target behind a flag

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** §3.1 asks for an App Intent that accepts text for Shortcuts automations "where iOS allows it (verify the available triggers per iOS version)". expo-app-intents is alpha and needs SDK 58; Expo says intent types must live in the app target; Apple's AppIntentsPackage route needs iOS 17, above the 16.4 floor (fact MOB-12, conflict C7). What input the Message, Email and Notification triggers pass is undocumented (fact ios-02-shortcuts-triggers).

**Decision.** A native Swift "Catat transaksi" App Intent with a `String` parameter and an optional `IntentFile`, compiled into the app target (an inline module on SDK 57; expo-app-intents after SDK 58 is stable). It only enqueues, with authentication policy `alwaysAllowed`; `supportedModes` on iOS 26+, `openAppWhenRun` only as the fallback below 26 (fact ios-03-app-intents-text). Flag `capture.ios_app_intent` defaults off. Setup guides target iOS 17+ Message and Email automations. The iOS 27 Notification trigger is not promised until a device test confirms it runs without confirmation and shows what input it passes. No pod-based intents module.

**Consequences.** The intent ships dark and is enabled per platform version only after device tests.

**Alternatives considered.** Intents in a CocoaPods static library (unverified pickup by Xcode metadata extraction); waiting for a stable expo-app-intents.

**Sources.** Facts MOB-12, ios-02-shortcuts-triggers, ios-03-app-intents-text; conflict C7. <https://docs.expo.dev/versions/v58.0.0/sdk/app-intents.md>, <https://developer.apple.com/tutorials/data/documentation/appintents/appintentspackage.json>, <https://developer.apple.com/documentation/appintents/appintent/supportedmodes>, <https://developer.apple.com/documentation/appintents/intentauthenticationpolicy>, <https://support.apple.com/guide/shortcuts/event-triggers-apd932ff833f/10.0/ios/27>.

## ADR-031: Document scanner

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** §4 asks for VisionKit on iOS and ML Kit Document Scanner on Android "through a maintained wrapper or a small module"; F3 needs edge detection, perspective correction, retake and blur and glare checks. Maintained wrappers have gaps: Android-only, a licence mismatch, or the bridge on Android (fact MOB-14). ML Kit Document Scanner 16.0.0 needs no camera permission, 1.7 GB RAM and Play services (fact android-17-mlkit-doc-scanner). `VNDocumentCameraViewController` is available from iOS 13 (fact ios-07-visionkit-doc-camera).

**Decision.** A small local Expo module wrapping `VNDocumentCameraViewController` (iOS) and ML Kit Document Scanner 16.0.0 (Android) behind one scan interface, with a plain camera or gallery picker when ML Kit returns `UNSUPPORTED` or Play services are missing. react-native-document-scanner-plugin 2.0.4 is the fallback option. Blur and glare checks run on the captured image in the app. iOS `RecognizeDocumentsRequest` (iOS 26+) is an optional pre-pass only after an `id-ID` support check.

**Consequences.** A little native code to own; no third-party licence ambiguity on the capture path.

**Alternatives considered.** @dariyd/react-native-document-scanner (licence mismatch); @infinitered/react-native-mlkit-document-scanner (Android only).

**Sources.** Facts MOB-14, android-17-mlkit-doc-scanner, ios-07-visionkit-doc-camera. <https://registry.npmjs.org/react-native-document-scanner-plugin>, <https://developers.google.com/ml-kit/vision/doc-scanner/android>, <https://developer.apple.com/documentation/visionkit/vndocumentcameraviewcontroller>, <https://developer.apple.com/documentation/vision/recognizedocumentsrequest>.

## ADR-032: ML service boundary and untrusted model output

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** §0.8 requires validating every model output against a schema. F3 asks for "open-source AI"; F1.4 runs an AI fallback only for opted-in users after redaction; F11 has a classifier step. §8 (models, receipt processing, fallback, classifier) and §11 (licences) are missing (GAP-004 to GAP-008).

**Decision.** `services/ml` is internal only (private network, service-to-service auth), on Python 3.14, FastAPI 0.141.x, Pydantic 2.13.x, uvicorn 0.54.0 and OpenTelemetry 1.45.0 (fact S4-20). The worker calls it through `ReceiptExtractionProvider`, `ParsingFallbackProvider` and `CategoryClassifier` interfaces, with fixture-based mocks as the default. Every model output is validated against a zod schema in `packages/validation` (and Pydantic in the service), then reconciled by `packages/domain` before use; failures fall back to manual review. Only self-hosted open-source models; no model is chosen until §8 and licences are settled. The AI parsing fallback runs only for opted-in users, after redaction in `packages/parsers`. Receipt jobs are async with progress and cancel (F3 step 2). The ML service stays the authoritative parser until Indonesian OCR support in Apple Vision is confirmed (fact ios-07-visionkit-doc-camera).

**Consequences.** Everything downstream of ML can be built and tested now against fixtures. Real extraction quality, latency and hardware are unknown until GAP-004 and GAP-005 close.

**Alternatives considered.** Third-party hosted LLM APIs (cross-border transfer, not open source); ML inside the API process (no resource isolation).

**Sources.** Facts S4-20, ios-07-visionkit-doc-camera. <https://pypi.org/pypi/fastapi/json>, <https://pypi.org/pypi/pydantic/json>, <https://developer.apple.com/documentation/vision/recognizedocumentsrequest>.

## ADR-033: Split engine calculation order (provisional until §7)

**Status:** Proposed; replaced or confirmed by §7 (GAP-002). **Date:** 2026-09-28.

**Context.** F3 gives the building blocks (items, line and bill discounts, service, PB1/PBJT, PPN, packaging, delivery, tip, tax-inclusive prices, charges on subtotal or on subtotal plus service, rounding) and forbids hardcoded rates. §7 defines the exact algorithm and the worked example, and is missing. PBJT on food and drink is at most 10% and set per region (fact tax-pbjt); restaurant food is a regional-tax object, so a PPN line on a restaurant bill is anomalous (fact tax-ppn).

**Decision.** A pure function in `packages/domain` over exact rationals (bigint numerator and denominator) until the final allocation. Order:
1. Item line totals after line discounts.
2. Each participant's item subtotal; shared lines split by weights.
3. Bill-scope discounts prorated by item subtotal.
4. Charges in bill order: service on its chosen base; taxes on subtotal or subtotal plus service as each charge's base says; fixed-amount charges as printed. Tax-inclusive lines add no tax (tax is shown for explanation only).
5. Each charge allocated in proportion to each participant's base.
6. Each participant's exact total rounded to the rounding unit with `allocateLargestRemainder` (ADR-006), so shares sum exactly to the bill total; the difference is BillShare's rounding adjustment.

The same computation produces the "kenapa segini?" breakdown. Rates are always data: "PB1", "PBJT" and "Pajak Resto" map to `tax_pb1`; a detected food-and-beverage tax above 10% is flagged; a PPN line on a restaurant receipt is kept exactly as printed. Equal, custom-amount and percentage modes feed the same final allocation. The F3 and F8 worked-example tests stay blocked until GAP-002 closes.

**Consequences.** The riskiest code can be built and property-tested now. If §7 differs, only this function and its golden tests change.

**Alternatives considered.** Rounding per item before summing (accumulates error); waiting for §7 before any split work (delays the riskiest code).

**Sources.** Facts tax-pbjt, tax-ppn. <https://djpk.kemenkeu.go.id/wp-content/uploads/2022/01/Salinan-UU-Nomor-1-Tahun-2022.pdf>, <https://www.pajak.go.id/en/node/81110>.

## ADR-034: Multi-payer obligations (provisional until §7)

**Status:** Proposed; replaced or confirmed by §7 (GAP-003). **Date:** 2026-09-28.

**Context.** F3 allows several payers. F8 says multi-payer bills post each payer's actual payment and that obligations come from the §7 settlement plan, which is missing.

**Decision.** For a published bill, each participant's net = amount paid − share. Obligations are generated from the nets with the ADR-035 algorithm restricted to that bill; with a single payer this reduces to "each participant owes the payer their share". Each payer's ledger posts their actual payment (F8).

**Consequences.** Multi-payer bills can be built and tested now. If §7 prescribes a different plan, only the obligation generator changes; how already published bills are treated is decided when GAP-003 closes.

**Alternatives considered.** One payer only until §7 returns; pro-rata obligations to every payer (more transfers).

**Sources.** None external (F3 Payers, F8 Rules).

## ADR-035: Debt simplification algorithm

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** F7: optional per-circle "Simplify debts" minimizes the number of transfers across open obligations with a before-and-after preview, never changes a member's net position, and "Lunasi semua" proposes one transfer per pair. F7 requires a property test that simplification preserves every net amount.

**Decision.** Per circle and currency, over obligations with status `open` only (not `marked_paid` or `disputed`): compute each member's net; repeatedly match the largest debtor with the largest creditor (ties by user id) for min(|debt|, credit). This produces at most n−1 transfers and never changes any net. Always shown as a preview. Applying it cancels the original obligations (reason "simplified", linked to a DebtSimplification) and creates the new ones, with reclassification journal entries (source `system`) that move receivable and payable balances between counterparties and never touch income or expense. "Lunasi semua" lists the resulting one transfer per pair. Property tests: nets preserved, totals preserved, transfer count at most n−1, deterministic.

**Consequences.** Explainable results; not always the mathematical minimum number of transfers.

**Alternatives considered.** Exact minimum through subset search (exponential); pairwise netting only (fewer savings).

**Sources.** None external (F7, F8).

## ADR-036: Server-side payment-method visibility enforcement

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** F6: full details only when a grant covers the viewer; masked lists ("BCA •••• 4821"); re-authentication for changes; a new version and a 72-hour "Rekening pembayar berubah" warning when an account number or holder name changes; immediate revocation; an authorization matrix test over every endpoint, realtime event, push payload, export and guest page. AGENTS.md: enforce grants server-side.

**Decision.** One `PaymentMethodVisibility` policy in `packages/backend` decides `canSeeMasked` and `canReveal(viewer, method, context{circleId, billId, guestToken})` from grants (private default, all friends, circles, users, single bill) and blocks. Two distinct response schemas: `PaymentMethodMasked` (label, provider, last4, holder initials) and `PaymentMethodRevealed`. Only the reveal endpoint returns the latter, and it requires a grant plus recent authentication (ADR-023). Realtime events, push payloads, notifications, exports of other users' data and message cards never contain revealed details; the guest page reveals only methods granted to that bill. Changes create a new version and a PaymentMethodChangeLog row; participants with open obligations must acknowledge a change within 72 hours before copying. Revocation takes effect immediately (no cache, checked per request). The authorization matrix test enumerates every endpoint, event, push template, export and guest route against viewer roles.

**Consequences.** One place to audit. A new endpoint that touches payment methods fails the matrix test until it declares its visibility.

**Alternatives considered.** Client-side masking (leaks through the API); ad hoc checks per endpoint (gaps).

**Sources.** None external (F6, F9, F4, F21).

## ADR-037: Payment handoff providers and the non-custodial invariant

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** §1 says Finly never holds, routes or moves money; §3.5 and F5 define Level 1 to Level 3 and a `PaymentHandoffProvider` per method, each remotely switchable. Flip publishes no URL scheme and no documented deep link; flip.id universal links exist but are undocumented for third parties and take no parameters (fact flip-deeplink, conflict C2). Android opens installed apps through a `<queries>` entry and a launch intent, and Play recommends the https details URL opened with `setPackage("com.android.vending")` (fact android-open-installed-app). Flip for Business needs KYB, UAT, a deposit and static IPs (facts flip-business-apis, flip-business-onboarding, Q3). QRIS is capped at Rp10.000.000 per transaction with no consumer fee (fact qris-limits-fees); QRIS TUNTAS transfers may cost the sender Rp2.000–2.500 off-us (fact qris-tuntas). A non-custodial app appears to sit outside OJK ITSK and BI PJP licensing, pending counsel (facts LEG-06, LEG-07).

**Decision.**
- `PaymentHandoffProvider` implementations `flip_level1`, `bank_transfer`, `ewallet`, `qris_image` and `cash`, each behind a remote flag that disables it without a release.
- Architectural invariant: no custody, no payment initiation, no bank-API account access, no QRIS generation or modification.
- Level 2 and Level 3 are not built (GAP-029, GAP-030).
- "Buka Flip" on Android: `getLaunchIntentForPackage("id.flip")` with a `<queries>` entry, falling back to `https://play.google.com/store/apps/details?id=id.flip` opened with `setPackage("com.android.vending")`, never `market://details`. On iOS it always opens `https://apps.apple.com/app/id1439301290` until Flip permits a universal link (GAP-029).
- Copied amounts are plain digits equal to the obligation.
- The QRIS pay sheet warns that a payment may be refused when a share exceeds Rp10.000.000 (value in remote config) and adds no fee line. A possible QRIS TUNTAS off-us fee is shown as the sender's own cost, never as part of the obligation.
- Buttons use neutral monograms and text; no Flip logo until GAP-031 is resolved.
- BI-FAST Request for Payment is noted as a possible future partner route only (GAP-026, fact bi-fast-fee-limit).

**Consequences.** Level 1 works on both platforms with or without Flip installed. Any feature that would move or route money needs a new ADR plus the legal opinion in GAP-038.

**Alternatives considered.** Guessing `flip://` or flip.id paths (forbidden by §0.5); `canOpenURL` detection on iOS (no published scheme).

**Sources.** Facts flip-android-package, flip-ios-appstore-id, flip-deeplink, android-open-installed-app, flip-business-apis, flip-business-onboarding, qris-limits-fees, qris-tuntas, bi-fast-fee-limit, LEG-06, LEG-07; conflicts C2, Q3. <https://itunes.apple.com/lookup?id=1439301290&country=id>, <https://docs.flip.id/sitemap.xml>, <https://developer.android.com/training/package-visibility/declaring>, <https://developer.android.com/distribute/marketing-tools/linking-to-google-play>, <https://docs.flip.id/docs/account-overview/>, <https://www.bi.go.id/id/fungsi-utama/sistem-pembayaran/ritel/kanal-layanan/qris/default.aspx>, <https://www.bi.go.id/id/fungsi-utama/sistem-pembayaran/ritel/kanal-layanan/qris/qris-tuntas/default.aspx>, <https://www.bi.go.id/id/publikasi/peraturan/Documents/PBI_222320.pdf>, <https://ojk.go.id/id/regulasi/Pages/POJK-3-2024-Penyelenggaraan-Inovasi-Teknologi-Sektor-Keuangan.aspx>.

## ADR-038: flip_request_link kept behind a default-off flag

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** §5, F5 Level 1 and F6 assume Flip "Request Money" links validated against Flip's verified domains. On 2026-09-28 every Flip help article on "Minta Uang" returned "not found", and no primary source gives a link domain or format (facts flip-minta-uang-feature, flip-minta-uang-domain, conflict C1).

**Decision.** Keep the `flip_request_link` PaymentMethod kind in the schema behind flag `payments.flip_request_link` (default off), with an empty domain allowlist in remote config. The API rejects that input until Flip confirms the feature and its link domain in writing (GAP-028). The "Buka Flip opens the saved link" path is disabled with it.

**Consequences.** No guessed validation ships. If Flip confirms, enabling needs only config and a flag, no migration.

**Alternatives considered.** Dropping the kind (a migration if Flip confirms); validating against a guessed domain (forbidden by §0.5).

**Sources.** Facts flip-minta-uang-feature, flip-minta-uang-domain; conflict C1. <https://customer.flip.id/help-center/knowledge/article-search-guest?title=minta%20uang>, <https://flip.id/.well-known/apple-app-site-association>.

## ADR-039: QRIS validation at EMVCo level only

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** F6 says a QRIS image is "validated as a QRIS code on upload"; F5 says never modify QRIS payloads. The QRIS-specific documents are released only to payment providers and licence applicants, which Finly is not (facts qris-standard-basis, qris-payload-validation, conflict C3). ASPI's display rules forbid other logos in the QRIS area (fact qris-no-modification). Personal QRIS TUNTAS codes are a legitimate way to receive transfers (fact qris-tuntas).

**Decision.** A pure validator in `packages/domain`: TLV parse; tag 63 last; CRC-16/CCITT-FALSE (polynomial 1021, initial FFFF) over all data including "6304", compared case-insensitively with uppercase expected; EMVCo structural checks such as currency 360 and the country code. Merchant and personal QRIS TUNTAS codes are both accepted. QRIS-specific template checks exist only behind a flag and stay empty unless a licensed PJP partner supplies the rules. Store and show the original uploaded image (or a byte-identical re-render), never inject amounts, never draw overlays or Finly branding in the QR area.

**Consequences.** Finly can reject corrupt or non-EMVCo codes but cannot prove a code is a valid QRIS; the UI does not claim more.

**Alternatives considered.** Claiming full QRIS validation (not possible without the spec); no validation (the spec requires it).

**Sources.** Facts qris-standard-basis, qris-payload-validation, qris-no-modification, qris-tuntas; conflict C3. <https://www.bi.go.id/id/publikasi/peraturan/Documents/padg_211819.pdf>, <https://www.hkma.gov.hk/media/eng/doc/key-functions/financial-infrastructure/infrastructure/retail-payment-initiatives/Common_QR_Code_Specification.pdf>, <https://aspi-indonesia.or.id/aset/buletin_QRIS_MPM_00321_rev.pdf>.

## ADR-040: Bank registry model

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** F5 asks for a server-maintained bank registry (names, aliases, codes) for pickers and validation, with logos only as brand guidelines allow and neutral monograms by default. No public consolidated BI list of bank codes exists; BCA publishes a table with misaligned columns; Flip uses its own slugs (facts bank-codes-source, flip-business-apis). No third-party logo terms were found for Flip, the e-wallets or banks (fact brand-guidelines).

**Decision.** `bank_registry_entries` with internal id, kind `bank|ewallet`, names and aliases, `bi_code` (3 digits), `bic` and `flip_code`, each with a source and `verified_on`. Rows are "unverified" until cross-checked. Seed from the BCA "TABEL SANDI BANK" (row alignment checked by hand) and Flip's destination-bank list; request an authoritative list from BI (GAP-027). Neutral monograms by default. Flip ids, if ever used, are parsed as strings.

**Consequences.** Pickers work from day one; a "verified" mark appears row by row as sources are cross-checked.

**Alternatives considered.** A single code column (cannot serve BI and Flip); a hardcoded enum (no updates).

**Sources.** Facts bank-codes-source, flip-business-apis, brand-guidelines. <https://www.bca.co.id/-/media/Files/2023/sandi-bank-bi>, <https://docs.flip.id/docs/money-transfer/destination-bank>, <https://flip.id/en/media-kit>.

## ADR-041: Push delivery: direct FCM and APNs, plus Web Push

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** §4 allows FCM and APNs "or the Expo push service" plus Web Push. Expo staff may see push contents while debugging and the location of Expo's push servers is unverified (fact MOB-20, conflict Q5). AGENTS.md forbids raw financial data in push messages, while F2 defaults to showing bill amounts in previews (GAP-019). iOS web push works only for Home Screen web apps, needs a user gesture, and every push must be visible (fact ios-09-web-push).

**Decision.** expo-notifications 57.0.21 on the client with native device tokens. The worker sends directly through FCM and APNs (server libraries chosen and justified in P4; unverified) and Web Push with VAPID through web-push 3.6.7 (fact S4-08). The Expo push service is not used. Provider-visible payloads carry only an opaque notification id, a category and neutral localized text: no amounts, balances, account numbers, merchants or names. The app fetches details after authentication. Whether amounts may appear in previews rendered on the device is GAP-019. Quiet hours (21:00–08:00 local) and nudge limits are applied when scheduling. iOS web push only after the PWA is added to the Home Screen, opt-in from a user gesture, every push visible, egress allowing `*.push.apple.com`.

**Consequences.** Notification text is generic until the app opens, unless GAP-019 option A adds on-device rendering. Foreign push providers still carry metadata, which GAP-037 covers.

**Alternatives considered.** The Expo push service (an extra processor); amounts in payloads (conflicts with AGENTS.md).

**Sources.** Facts MOB-20, S4-08, ios-09-web-push; conflict Q5. <https://docs.expo.dev/push-notifications/faq.md>, <https://docs.expo.dev/push-notifications/sending-notifications-custom/>, <https://nextjs.org/docs/app/guides/progressive-web-apps>, <https://registry.npmjs.org/web-push>, <https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/>.

## ADR-042: Deep links and deferred deep links

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** §4 asks for universal links, app links, a web fallback and deferred deep links (invite, install, land in the right circle or bill) through the Play Install Referrer and a web landing handoff, "or with a vendor". Google does not vet the listed vendors, and Apple may reject apps that reference attribution SDKs that identify devices (fact android-20-firebase-dynamic-links, conflict Q8). Install Referrer 2.2 keeps its data for 90 days (fact android-16-install-referrer). Expo Router needs full hrefs (fact MOB-07).

**Decision.** Universal Links and App Links from a Finly-owned domain (GAP-044) with `apple-app-site-association` and `assetlinks.json`, and a web fallback for every link. Deferred links without attribution vendors: Android uses Play Install Referrer 2.2 carrying an opaque, short-lived token with no personal data; on iOS the web landing page shows an invite code with a copy button, and the app offers "Punya kode undangan?" on first run, reading the clipboard only on user action. Tokens are hashed, expire and have max uses (ADR-005). Router targets are full hrefs.

**Consequences.** iOS users paste a code once; no fingerprinting SDK in the app.

**Alternatives considered.** Branch- or AppsFlyer-style vendors (App Review and privacy risk).

**Sources.** Facts android-16-install-referrer, android-20-firebase-dynamic-links, MOB-07; conflict Q8. <https://developer.android.com/google/play/installreferrer/library>, <https://firebase.google.com/support/dynamic-links-faq>, <https://developer.apple.com/app-store/user-privacy-and-data-use/>, <https://docs.expo.dev/router/migrate/sdk-57-to-58/>.

## ADR-043: Guest bill access tokens

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** F3 adds guests by name with an optional phone number; F4 and F6 require guest pages that show only what a grant covers; F21 exists only as a scope line (GAP-017).

**Decision.** Each guest participant gets a 256-bit random token delivered in the URL fragment of a web link, which browsers do not send to servers; the web page calls the API with it in an Authorization header. Stored as a SHA-256 hash, scoped to one `bill_participant`, expiring, revocable by the creator, rate-limited, and served with `noindex`. The guest page shows only that guest's share, its breakdown and methods granted to that bill. What guests may do beyond viewing, and the expiry, wait for GAP-017.

**Consequences.** A leaked link exposes one guest's share on one bill, and the creator can revoke it and issue a new one.

**Alternatives considered.** Token in the path (ends up in logs and referrers); guest accounts (not in scope).

**Sources.** None external (F3, F4, F6, F21).

## ADR-044: Contact discovery: picker-first with keyed hashes

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** F2: opt-in contact discovery, E.164 normalization, server-side keyed hashes, strict rate limits, non-users never stored. Play's Contacts policy (a preview effective 2027-01-27) lets apps targeting API 37+ request READ_CONTACTS only when the Contact Picker is insufficient, with a declaration; Apple asks for the out-of-process picker and no "Select All" (fact android-22-play-contacts-policy). STORE-01 also advises avoiding READ_CONTACTS.

**Decision.** Opt-in and picker-first (per-contact selection, no select-all). Numbers are normalized to E.164 on the client and matched on the server with HMAC-SHA256 under a KMS-protected key against `phone_lookup_hashes` of users who allow discovery by phone. Non-matches are discarded, never stored or logged. Strict per-user, device and IP rate limits. No full address-book upload and no READ_CONTACTS in v1 (GAP-025).

**Consequences.** Fewer automatic friend suggestions; no Play declaration and no bulk contact data.

**Alternatives considered.** Full address-book matching (declaration cost, privacy).

**Sources.** Facts android-22-play-contacts-policy, STORE-01. <https://support.google.com/googleplay/android-developer/answer/16909972?hl=en>, <https://developer.apple.com/app-store/review/guidelines/>.

## ADR-045: OTP delivery and abuse signals

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** F9: WhatsApp first and SMS fallback through an OTP provider, email OTP, 6 digits, 5-minute expiry, at most 5 attempts, resend backoff 30 s, 60 s, 5 min, limits per number, device and IP, and SMS-pumping protection using Play Integrity and App Attest. WhatsApp authentication messages have a configurable TTL of 30 seconds to 15 minutes (fact OTP-01). Indonesian alphanumeric sender IDs take 3–4 weeks to register (fact OTP-02). Play Integrity should not be the sole anti-abuse mechanism and has a default quota of 10,000 requests a day (fact android-15-play-integrity). App Attest keys do not survive reinstall (fact ios-08-app-attest).

**Decision.** An `OtpProvider` interface with a mock. WhatsApp first, then SMS fallback; email OTP through SES. Codes are 6 digits, expire in 5 minutes, allow 5 attempts, resend after 30 s, 60 s, then 5 min, are limited per number, device and IP, and are stored hashed. WhatsApp message TTL about 60–120 seconds so the SMS fallback fires inside the window. Only +62 by default; an OTP conversion-rate alarm. Play Integrity 1.6.0 standard requests and App Attest (main app only) are soft risk signals, log-only first; request a Play Integrity quota increase before launch. The vendor is chosen per GAP-043.

**Consequences.** Sign-in works locally and in tests with the mock; real OTP in staging waits for vendor due diligence and sender-ID registration.

**Alternatives considered.** A hard gate on integrity verdicts (locks out real users on low-end devices).

**Sources.** Facts OTP-01, OTP-02, android-15-play-integrity, ios-08-app-attest. <https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/time-to-live>, <https://www.twilio.com/en-us/guidelines/id/sms>, <https://www.twilio.com/docs/verify/preventing-toll-fraud>, <https://developer.android.com/google/play/integrity/overview>, <https://developer.apple.com/documentation/devicecheck/dcappattestservice>.

## ADR-046: Observability and PII scrubbing

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** §4 asks for OpenTelemetry traces from mobile through API, worker and ML, Sentry, and structured logs with PII redaction; AGENTS.md forbids raw financial data in logs. Sentry JS v11 collects user info, cookies, HTTP bodies, database query data and queue payloads unless `dataCollection` is set (fact S4-22). The OpenTelemetry JS packages are not explicitly supported on React Native, and auto-instrumentations-node has no Fastify instrumentation (fact S4-21, conflict Q10).

**Decision.** OpenTelemetry SDK in api, worker (bullmq-otel) and ml, with Fastify instrumentation added separately. Mobile only propagates W3C `traceparent` on requests; any React Native exporter stays behind a flag. Sentry: `@sentry/nestjs` and `@sentry/nextjs` 11.0.0 with `dataCollection` set explicitly to collect no user info, cookies, HTTP bodies, database query data, queue payloads or genAI data, plus a `beforeSend` scrubber; `@sentry/react-native` 8.28.0 (still on the v10 core) with PII collection off and the same scrubber; source maps for any EAS Update bundles uploaded in CI. Structured JSON logs go through an allowlist redactor (logger library chosen in P0; unverified) that also masks digit runs, phone numbers, emails and Rp amounts. `test:scrub` fixtures prove scrubbing in CI. Where error-tracking data is processed is part of GAP-037.

**Consequences.** Debugging sees less context; traces and error ids replace request bodies.

**Alternatives considered.** Pinning Sentry 10.75.x (older defaults, still needs scrubbing); a full React Native OTel SDK (unsupported).

**Sources.** Facts S4-21, S4-22; conflict Q10. <https://github.com/getsentry/sentry-javascript/blob/develop/MIGRATION.md>, <https://docs.sentry.io/platforms/react-native/manual-setup/expo/>, <https://opentelemetry.io/docs/demo/services/react-native-app/>, <https://registry.npmjs.org/@opentelemetry/auto-instrumentations-node>.

## ADR-047: Analytics PII policy

**Status:** Proposed; the sink depends on GAP-022. **Date:** 2026-09-28.

**Context.** §1 lists product metrics to instrument "never with PII or amounts"; §4 asks for self-hostable, privacy-respecting analytics such as PostHog. PostHog self-hosting is an unsupported hobby deploy and PostHog Cloud runs only in the US and EU (fact S4-23, conflict Q4).

**Decision.** A typed event catalog (a discriminated union) in `packages/validation` is the only way to emit events. Properties are limited to enums, booleans, bounded counts and durations; never amounts (not even buckets), names, usernames, account numbers, merchants, free text or captured text. Events carry a pseudonymous analytics id (random, rotatable, not the user id). All clients send to a Finly API relay that validates against the catalog, drops unknown properties and strips IP addresses before forwarding to the sink. Vendor SDKs are lint-banned outside the wrapper. §1 metrics that involve money timing (median time to settle, share settled within 7 days) are computed server-side from the database. The sink awaits GAP-022 (recommended: a Finly-owned event table in Jakarta for v1).

**Consequences.** No autocapture and no session replay. The catalog work proceeds in P0 regardless of the sink.

**Alternatives considered.** Direct vendor SDKs with autocapture (leaks screen text); no analytics (loses §1 metrics).

**Sources.** Fact S4-23; conflict Q4. <https://posthog.com/docs/self-host>.

## ADR-048: Feature flags and remote config: Unleash

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** §4 asks for feature flags and remote config (Unleash or GrowthBook) that also drive parser-template rollout and kill switches; F5 needs remote provider switches. From v8.0.0 the Unleash server moved to AGPLv3 while the release notes say the official Docker images remain Apache 2.0, and a PR comment says otherwise; the SDK is Apache-2.0; v8 needs PostgreSQL 15+. GrowthBook needs MongoDB (fact S4-24).

**Decision.** Self-host Unleash v8.2.0 from the unmodified official image, in its own database on the existing PostgreSQL; do not fork or modify the server. unleash-client 6.12.1 in api and worker. Mobile, web and admin receive evaluated flags and remote config (template rollout, kill switches, limits such as the QRIS cap, OEM guide pointers) from `GET /v1/config` with ETag caching and compiled-in safe defaults that fail closed for unverified integrations. Flag changes are mirrored into `audit_logs`. The spec's FeatureFlag entity is Unleash's own store. The image licence ambiguity goes to counsel (GAP-042).

**Consequences.** Clients never talk to Unleash directly. A licence answer against the image would force a replacement before production.

**Alternatives considered.** GrowthBook (needs MongoDB); home-grown flags (reinventing rollout).

**Sources.** Fact S4-24. <https://github.com/Unleash/unleash/releases/tag/v8.0.0>, <https://github.com/Unleash/unleash/pull/12086>, <https://registry.npmjs.org/unleash-server>, <https://docs.growthbook.io/self-host>.

## ADR-049: Web and admin frontend stack

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** §4: Next.js App Router, React, Tailwind CSS and accessible headless components (Radix-based), responsive from 360 px to 1440 px and wider, an installable PWA with web push; admin is a separate Next.js app on its own domain. Next.js 16.3.6 fixes a critical RCE and 16.3.7 ships on 2026-09-30 (fact S4-05). Since July 2026 shadcn defaults to Base UI but still supports Radix (fact S4-07, conflict Q9). Tailwind 4's browser floor is Chrome 111, Safari 16.4 and Firefox 128 (fact S4-06).

**Decision.** Next.js 16.3.6, moving to 16.3.7 when released on 2026-09-30; React 19.3.0; Tailwind CSS 4.3.x configured CSS-first, with tokens from `packages/design-tokens` as `@theme`. Headless components: Radix (`radix-ui` 1.6.7) through `shadcn init -b radix`, kept behind the shadcn component layer so a later switch to Base UI stays local. PWA: `app/manifest.ts`, `@serwist/turbopack` 9.5.12 for precaching and the offline shell, hand-written `push` and `notificationclick` handlers (fact S4-08). Browser floor Chrome 111, Safari 16.4, Firefox 128; older browsers get a plain unsupported notice. Admin uses the same stack as a separate app and domain.

**Consequences.** Some older Android browsers used in Indonesia are unsupported. Security bumps arrive monthly and go through the Renovate fast lane (ADR-003).

**Alternatives considered.** Base UI (shadcn's new default, more activity).

**Sources.** Facts S4-05, S4-06, S4-07, S4-08; conflict Q9. <https://nextjs.org/blog/nextjs-security-update-september-22-2026>, <https://nextjs.org/blog/upcoming-nextjs-security-release-september-2026>, <https://tailwindcss.com/docs/compatibility>, <https://ui.shadcn.com/docs/changelog/2026-07-base-ui-default>, <https://serwist.pages.dev/docs/next/turbo>.

## ADR-050: Localization

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** §1: Bahasa Indonesia by default and English; §4: ICU messages for `id` and `en` in `packages/i18n`. next-intl 4.14.7 and its core use-intl work on web and React Native. Hermes Intl coverage is unclear: Hermes's own doc is stale and FormatJS contradicts itself (fact S4-09, partially verified). Hermes V1 is the engine on SDK 57 (fact MOB-19).

**Decision.** ICU catalogs in `packages/i18n` (`id` source, `en`); next-intl 4.14.7 on web and use-intl 4.14.7 on mobile (same API). FormatJS polyfills load only when `shouldPolyfill` says so, with `id` and `en` data only; RelativeTimeFormat and ListFormat are assumed missing on Hermes. A P0 device test on Android and iOS confirms Intl coverage, `id-ID` currency formatting, IANA timezone support (ADR-011) and BigInt availability for `dinero.js/bigint`.

**Consequences.** Low-end phones download only the polyfills they need. The P0 device test can change the polyfill list.

**Alternatives considered.** react-intl 12.1.3 (fine, but two APIs across platforms); forcing every polyfill (bundle size on low-end phones).

**Sources.** Facts S4-09, MOB-19. <https://next-intl.dev/docs/environments/core-library>, <https://formatjs.github.io/docs/guides/react-native-hermes>, <https://github.com/facebook/hermes/blob/main/doc/IntlAPIs.md>, <https://docs.expo.dev/guides/using-hermes/>.

## ADR-051: Admin console access model

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** §4: a separate Next.js admin on its own domain with staff SSO and MFA. §0.5: unverified integrations are marked "unverified" in the admin console. UU PDP gives data subjects rights on a 3x24-hour clock (fact LEG-01). PSE rules require takedown within 24 hours, or 4 hours when urgent (fact LEG-05). F20 itself is only a scope line (GAP-016).

**Decision.** `apps/admin` on its own domain calls `/admin/v1` with tokens of a separate audience. Staff sign in through OIDC SSO with MFA required (identity provider chosen before staging; a mock OIDC locally). Roles: `support`, `compliance`, `parser_ops`, `admin`. No default access to users' financial data; access to a user's records needs a reason, is time-limited and is written to `audit_logs`. Features at the available depth: source registry and templates with verified or unverified status, a feature and kill-switch overview, the PDP request queue with 3x24-hour timers, the abuse and takedown queue with 24-hour and 4-hour SLAs, and account deletion status. Everything else in F20 waits for GAP-016.

**Consequences.** Support is slower for cases that need a user's records, and every such access is traceable.

**Alternatives considered.** Admin inside the user web app (the spec requires a separate app and domain).

**Sources.** Facts LEG-01, LEG-05. <https://peraturan.bpk.go.id/Download/224884/UU%20Nomor%2027%20Tahun%202022.pdf>, <https://jdih.komdigi.go.id/produk_hukum/view/id/759/t/peraturan+menteri+komunikasi+dan+informatika+nomor+5+tahun+2020>.

## ADR-052: Restricted Android permissions guard

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** §3.2 keeps SMS reading out of the default build and forbids AccessibilityService. Play grants the SMS money-management exception only when no alternative method exists, bars placeholder SMS permissions in the manifest, and blocks all publishing if an undeclared bundle sits on any test track; READ_SMS and RECEIVE_SMS are hard-restricted, so sideloading is no workaround (facts android-13-play-sms-policy, android-24-sms-hard-restricted, conflict Q1). AccessibilityService may not be used to work around platform privacy controls (fact android-14-play-accessibility). STORE-01 advises avoiding QUERY_ALL_PACKAGES, READ_CONTACTS and READ_PHONE_NUMBERS.

**Decision.** No READ_SMS, RECEIVE_SMS, RECEIVE_MMS, RECEIVE_WAP_PUSH, BIND_ACCESSIBILITY_SERVICE, QUERY_ALL_PACKAGES, READ_CONTACTS or READ_PHONE_NUMBERS in any manifest or Play track of the main package, not even as placeholders. A CI check on the merged manifest fails the build if any of them appears. No SMS flavor is built unless GAP-023 decides to pursue it; if it is, it gets its own applicationId and declaration.

**Consequences.** Third-party libraries that pull in these permissions are rejected or have the permission removed in the config plugin.

**Alternatives considered.** An SMS flavor in the same codebase now (policy and review risk).

**Sources.** Facts android-13-play-sms-policy, android-14-play-accessibility, android-24-sms-hard-restricted, STORE-01; conflict Q1. <https://support.google.com/googleplay/android-developer/answer/10208820?hl=en>, <https://support.google.com/googleplay/android-developer/answer/16558241?hl=en>, <https://support.google.com/googleplay/android-developer/answer/10964491?hl=en>, <https://developer.android.com/reference/android/Manifest.permission#READ_SMS>, <https://source.android.com/docs/compatibility/16/android-16-cdd>.

## ADR-053: Data retention and deletion

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** F1 keeps encrypted raw email at most 7 days by default and offers "Hapus data mentah"; F19 covers data export and account deletion (details missing, GAP-015). Play requires account deletion both in the app and outside it (for example on a website), and deactivation is not deletion (fact android-12-play-prominent-disclosure). Apple requires in-app deletion and revocation of Sign in with Apple tokens (fact ios-05-guideline-4-8). UU PDP applies to personal financial data (fact LEG-01).

**Decision.**
- Raw email: S3 lifecycle and a daily purge job at 7 days by default (configurable), then only structured data remains (fact INF-03 for the SES S3 path).
- Raw notification text stays on the device with a TTL, except for opted-in AI fallback or sample donation.
- "Hapus data mentah" wipes raw payloads on the device and the server.
- The ledger is kept for the account's lifetime.
- Account deletion, in the app and on the web: step-up (ADR-023), then a DeletionRequest job that revokes Sign in with Apple tokens, hard-deletes the user's rows and destroys the data key (ADR-013). Other users' ledgers keep a pseudonymized counterparty snapshot (GAP-015).
- Backups age out within the backup retention window.
- Receipt image retention waits for §8.1 and §11 (GAP-005, GAP-008).

**Consequences.** Deleted users disappear from other users' views as a pseudonymized counterparty, pending GAP-015. Retention jobs need time-travel tests.

**Alternatives considered.** Soft-deleting accounts (Play: deactivation is not deletion).

**Sources.** Facts android-12-play-prominent-disclosure, ios-05-guideline-4-8, LEG-01, INF-03. <https://support.google.com/googleplay/android-developer/answer/10144311?hl=en>, <https://developer.apple.com/support/offering-account-deletion-in-your-app/>, <https://developer.apple.com/app-store/review/guidelines/>.

## ADR-054: EAS Update disabled in production until the plan is approved

**Status:** Proposed; depends on GAP-021. **Date:** 2026-09-28.

**Context.** §4 names EAS Build, Submit and Update. EAS Update code signing is available only on the Production ($199/month) or Enterprise plans, and the Free plan caps updates at 1K MAUs (fact MOB-08, conflict Q11). Unsigned over-the-air code updates are too risky for a finance app.

**Decision.** Use EAS Build and Submit. Keep EAS Update off in production until signed updates are funded (GAP-021); use it only in development and preview channels. If it is enabled later, upload Sentry source maps for update bundles (fact S4-22).

**Consequences.** Production fixes ship through store releases only, so review time is part of every hotfix.

**Alternatives considered.** Unsigned updates on a cheaper plan; a self-hosted update server (more work).

**Sources.** Facts MOB-08, S4-22; conflict Q11. <https://docs.expo.dev/eas-update/code-signing/>, <https://expo.dev/pricing>.

## ADR-055: Outbound transactional email

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** F9 sends email OTPs and must handle Apple's private relay addresses. SES has no SMTP endpoint in ap-southeast-3, only the API (fact INF-01). Apple's relay bounces mail from unregistered sources, requires SPF (and DKIM aligned with the From domain when the envelope sender differs), allows 100 sources for organization accounts, and sends JWS-signed server-to-server notifications (fact ios-06-siwa-private-relay).

**Decision.** Send through the SES v2 API in ap-southeast-3. Every sending domain has aligned SPF and DKIM and is registered with Apple's private email relay (organization limit 100 sources). Apple server-to-server notifications are received on a JWS-verified endpoint. Apple identities are keyed on `sub`, never on the relay email.

**Consequences.** Outbound mail stays in-region. Sending domains wait for GAP-044.

**Alternatives considered.** A third-party email API outside Indonesia (transfer burden).

**Sources.** Facts INF-01, ios-06-siwa-private-relay. <https://docs.aws.amazon.com/general/latest/gr/ses.html>, <https://developer.apple.com/help/account/capabilities/configure-private-email-relay-service/>, <https://developer.apple.com/documentation/signinwithapple/processing-changes-for-sign-in-with-apple-accounts>.

## ADR-056: Local development stack and mock providers

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** §0.10: the product runs locally end to end at all times, with clearly labelled demo data and mock providers for capture, Flip, ML, push and email. §0.5 keeps unverified integrations behind mocks.

**Decision.** `infra/local` compose runs PostgreSQL 18, Valkey, Unleash (official image), an S3-compatible store (tool chosen and justified in P0; unverified) and a local mail drop. Mocks sit behind the production interfaces: `OtpProvider`, `PushSender` (writes to a dev inbox page), inbound email (drops `.eml` fixtures), KMS (file key), ML providers (fixtures), `PaymentHandoff` (no network), OIDC (admin) and the analytics sink (schema-checked console). Seed data is clearly labelled DEMO. Mocks are selected by environment and can never be enabled in production (startup check).

**Consequences.** Every phase checkpoint can be demonstrated locally. Mocks and real adapters share the same interface tests so they do not drift.

**Alternatives considered.** A shared cloud dev environment only (slow, costly).

**Sources.** None external (§0.10).

## ADR-057: Database roles for admin writes and the outbox relay

**Status:** Accepted. Amends ADR-012. **Date:** 2026-09-28.

**Context.** ADR-012 names four roles. Admin writes (source registry, templates, registry releases, OEM guides, the abuse and PDP queues, staff accounts) need a writer other than `finly_app`, so a flaw in the user API cannot write staff tables (DATA_MODEL 1.12 and section 8 item 1). The outbox relay runs in the api tasks (ADR-019) but claims and dispatches rows of a `system` table into which `finly_app` may only insert. THREAT_MODEL M-018 and M-084 already use the added role.

**Decision.**
- Five roles. `finly_migrator` owns the schema and runs migrations only. `finly_app` serves the user, guest and capture routes of the api, without BYPASSRLS. `finly_worker` serves the worker, inbound-email and the outbox relay in the api tasks, with RLS on, `app.user_id` set per affected user, and the `system` policies. `finly_admin_ro` reads through audited views that need an unexpired staff-access row in `audit_logs`. `finly_admin_rw` writes registry, reference and workflow tables only and has no grant on users' financial tables.
- Each api task keeps a separate connection pool per role it uses: `finly_app` for `/v1`, `finly_worker` for the relay, and the two admin roles for `/admin/v1`.
- The repository wrapper sets, with `SET LOCAL` per transaction, `app.user_id`, `app.guest_participant_id` on guest routes, and `app.staff_id` and `app.staff_role` on admin routes.
- `pnpm --filter @finly/db test:rls` runs every policy as each of the five roles.

**Consequences.** A flaw in a user route cannot write staff tables or claim outbox rows through its own pool. The api tasks hold the `finly_worker` credential for the relay, so code execution in an api task reaches the cross-user role; the per-user context (M-018) and security monitoring (M-089) limit and expose its use.

**Alternatives considered.** Admin writes through `finly_app` (a user-API flaw could write staff tables); the relay as `finly_app` with extra grants (widens the user role); the relay in `services/worker` (changes the ADR-019 topology for a narrower credential split; revisit if the P8 penetration test argues for it).

**Sources.** None external (DATA_MODEL 1.12 and section 8 item 1; THREAT_MODEL M-018, M-084).

## ADR-058: Annotation edits on posted journal entries

**Status:** Accepted. Amends ADR-008. **Date:** 2026-09-28.

**Context.** ADR-008 rejects every change to a posted entry except `posted` to `void`. Fixing a description, adding a note, choosing a merchant or attaching a photo changes no amount, but a reversal and repost for each such edit would multiply rows and change the entry id that capture links, bills and attachments point to. Account deletion (ADR-053) must also remove ledger rows. DATA_MODEL invariants I-3 and I-4 and section 8 item 4 apply this.

**Decision.**
- On a posted entry only `description`, `note`, `merchant_id` and `attachment_id` may change. Owner, kind, source, `occurred_at`, links, idempotency key and every line stay immutable, and `posted` to `void` still needs a reversal in the same transaction.
- Changing a category is not an annotation edit: it posts a reclassification entry (DATA_MODEL 5.1).
- Annotation edits are not versioned and do not touch aggregates; they add a `change_feed` row so other devices pull the new state (ADR-059).
- The only path that deletes ledger rows is the account-deletion job running as `finly_worker` while the owner's `deletion_requests` row is `running` (ADR-053, DATA_MODEL section 4).

**Consequences.** Money history stays complete; annotation history is not kept, and concurrent annotation edits from two devices resolve last write wins. `pnpm --filter @finly/db test:invariants` covers every column: annotation columns accept updates and every other column raises.

**Alternatives considered.** Reverse and repost for every edit (row growth, id churn, broken links); a separate annotations table (an extra join on every transaction list).

**Sources.** None external (§5 Ledger, F10; DATA_MODEL I-3, I-4 and section 8 item 4).

## ADR-059: Change feed without snapshots

**Status:** Accepted. Amends ADR-016. **Date:** 2026-09-28.

**Context.** ADR-016 lists a snapshot in each `change_feed` row. A snapshot is a second copy of amounts, descriptions and payment details to encrypt, retain and delete, and it can outlive a grant that has since been revoked (ADR-036). DATA_MODEL `change_feed` (section 8 item 6) and ARCHITECTURE describe the feed as (entity, id, version, op).

**Decision.** A `change_feed` row holds the user id, a per-user `seq`, the entity type and id, the entity version for versioned entities, the op (`upsert` or `delete`) and the source outbox event id, and no entity data. `GET /v1/sync/changes?cursor=<seq>` returns each changed entity's current state, serialized with the same DTOs and authorization as REST (payment methods only masked, API 5.3), or a tombstone. Rows are kept 90 days; a device whose cursor is older does a full resync.

**Consequences.** Financial data has one copy, and a revoked grant takes effect on the next pull. Sync returns the latest state, never intermediate versions. Each page reads the current rows of the entities it lists.

**Alternatives considered.** Snapshots in the feed (duplicate financial data, stale authorization); per-table "updated since" queries (many queries and no single cursor).

**Sources.** None external (§4 local-first, F10; DATA_MODEL `change_feed` and section 8 item 6; API 1.6 and 5.3).

## ADR-060: Idempotency keys on every mutating request; minimal conflict bodies

**Status:** Accepted. Amends ADR-014. **Date:** 2026-09-28.

**Context.** ADR-014 requires `Idempotency-Key` only on creating POSTs. A PATCH, DELETE or action retried after a lost response can apply twice or report a false conflict, and F10 requires that a retried sync never duplicates a transaction. The mobile outbox already sends a key with every row (ADR-016). Error bodies never carry amounts, names or account numbers (ADR-014), but the representations of bills, budgets and payment methods contain them, so a `409` cannot return the current representation. API 1.4, 1.5 and section 6 items 1 to 3 apply this.

**Decision.**
- `Idempotency-Key` (a UUIDv7, or 16 to 64 characters of `[A-Za-z0-9-]`) is required on every POST, PUT, PATCH and DELETE by a user, guest or staff principal, batch endpoints included, where each item also carries its own client id. A missing key returns `428 idempotency_key_missing`.
- Keys are scoped per principal (`user`, `guest` or `staff`) and stored with the route, the request hash and the final status and body for 30 days. A replay returns the stored response with `Idempotent-Replayed: true`; the same key while the first request runs returns `409 request_in_progress`; the same key with a different request returns `422 idempotency_key_reused`. Status 500 and above, 401, `403 recent_auth_required`, 423 and 429 are not stored.
- Exceptions, marked `idem: none` in API 1.4: OTP start, resend and verify, Google and Apple sign-in, token refresh, the integrity challenge and the staff token exchange (no principal yet); sign-out; reauth and its challenge (every PIN attempt must count); read-only POSTs, including payment-method and guest reveal, whose responses must never be stored; the analytics relay (its own `batchId`); the Apple webhook (deduplicated by payload hash).
- A write to a versioned resource without `If-Match` returns `428 precondition_required`. `409 version_conflict` carries `currentVersion` and the current `ETag` for versioned aggregates, or `currentStatus` for state machines, and never the current representation; the client refetches with one GET.

**Consequences.** Every mutating call, web included, generates a key. `idempotency_keys.principal_type` needs the value `staff`. A conflict costs one extra GET.

**Alternatives considered.** Keys on creating POSTs only (ADR-014's original rule; unsafe retries of updates and actions); the current representation in the 409 body (financial data in error bodies).

**Sources.** None external (§4, F10; API 1.4, 1.5 and section 6 items 1 to 3).

## ADR-061: Extended recent-authentication guard list

**Status:** Accepted. Amends ADR-023. **Date:** 2026-09-28.

**Context.** ADR-023 guards F9's list of sensitive actions. Without more guards, a stolen but unlocked session could grant the victim's payment method to another account and reveal it there, replace the PIN or the step-up secret, link a sign-in identity it controls, or download an export that is already prepared. API 1.3 and section 6 item 5 apply the additions.

**Decision.** Besides ADR-023's list, `@RequiresRecentAuth` covers:
- widening payment-method visibility: `POST /v1/payment-methods/{methodId}/grants`, and `PUT /v1/bills/{billId}/receiving-methods` when it widens visibility, both also under the SecurityLock scope `payment_methods`;
- changing the PIN when one exists (`PUT /v1/me/pin`);
- enrolling the biometric step-up secret (`POST /v1/devices/{deviceId}/step-up-secret`);
- linking or unlinking a sign-in identity (`POST /v1/me/identities`, `DELETE /v1/me/identities/{identityId}`);
- downloading an export (`GET /v1/data-exports/{exportId}/download-url`), under the SecurityLock scope `data_export`.

The API outline marks every guarded operation `reauth`. `pnpm --filter @finly/api test:authz` (M-009) enumerates every operation so marked and fails if one answers without a live grant, so the test follows API 1.3 instead of a separate list.

**Consequences.** Users re-authenticate for these actions too. The route list in THREAT_MODEL M-009 needs the same additions.

**Alternatives considered.** F9's list only (leaves these paths open to a stolen session).

**Sources.** None external (F6, F9, F14, F19; API 1.3 and section 6 item 5; THREAT_MODEL M-009).

## ADR-062: Android allowlist bound to the build; posting-app certificate check

**Status:** Accepted. Amends ADR-024 and ADR-025. **Date:** 2026-09-28.

**Context.** Under ADR-025 a signed registry release alone can change the Android allowlist. A signing-key compromise or a staff mistake could then start capture from any package at once, although the `<queries>` list that makes packages visible on Android 11 and later is fixed at build time (fact android-open-installed-app). A package name alone does not prove which app posted a notification: on a phone without the real bank app, another app can use its package name (THREAT_MODEL abuse case 8). VERIFIED_FACTS has no fact on how a listener reads another app's signing certificate or how digests are collected, so that part is unverified.

**Decision.**
- The runtime allowlist is the intersection of the verified identifiers in the signed registry and the package list compiled into the release, the same list that feeds `<queries>` (M-036). A new package needs an app release; templates for compiled packages stay hot-updatable.
- Each verified `android_package` identifier carries the SHA-256 digest of its signing certificate, collected with the identifier's evidence and shipped in the signed registry. The listener compares the posting package's digest with it; a mismatch drops the notification in memory and increments a counter (M-037). Storage is a new `source_identifiers` column (THREAT_MODEL 9.4).
- How digests are collected and read on the device floor (ADR-021) is unverified and proven in the P2 spike. If the spike shows it cannot be done reliably, M-037 is dropped, the Medium risk in THREAT_MODEL 9.1 stays open, and this ADR is revised.
- Tests: a unit test with a registry that adds an unknown package; an instrumentation test with a re-signed test package.

**Consequences.** Adding a bank or e-wallet package waits for a store release. If an app's signing certificate changes, its notifications are dropped and counted until a registry release carries the new digest.

**Alternatives considered.** A registry-only allowlist (ADR-025's original; one bad release widens capture everywhere); package names only (spoofable on phones without the real app).

**Sources.** Fact android-open-installed-app; the certificate check is unverified (THREAT_MODEL M-036, M-037, 9.1, 9.3, 9.4). <https://developer.android.com/training/package-visibility/declaring>.

## ADR-063: Capture drop rules and the scoped upload credential

**Status:** Accepted. Amends ADR-024. **Date:** 2026-09-28.

**Context.** Allowlisted apps also post OTPs and promotions; `com.shopee.id` also posts shopping and promotional notifications (fact pkg-shopeepay). Android 15 and later withhold unredacted OTP content from untrusted listeners (fact android-11-sensitive-notifications), so on older versions OTP text can reach the listener. WorkManager may upload without the JavaScript runtime, so the module needs its own credential (ARCHITECTURE 4.1), which must not work as a full user token.

**Decision.**
- Drop rules before queueing (M-038): after the allowlist check, a shared OTP detector and per-source ignore rules, such as promotional notifications from multi-purpose apps, drop matching text in memory. A per-source setting decides whether unknown formats from an allowlisted app are queued for quick-fill or dropped. The rules live in `packages/parsers` and the Kotlin interpreter, pass `pnpm conformance` with OTP and promotion samples, and are built from real consented samples (GAP-045).
- Scoped upload credential (M-040, API 1.2): a JWS with audience `finly-capture` and scope `captures.batch`, bound to the session and the device, accepted only on `POST /v1/captures:batch` and `PUT /v1/devices/{deviceId}/listener-health`, held by the module under an Android Keystore key, and reissued when the app starts. Every request checks the session, so the credential stops working when its session or device is revoked. Per-device rate and batch-size limits apply, and every item is validated with zod.

**Consequences.** Until GAP-045 provides real samples, only synthetic samples exercise the drop rules, and a transaction notification that looks like an OTP may be dropped. A stolen capture credential can only submit captures for its own user and device, within the per-device limits.

**Alternatives considered.** Queue everything from allowlisted apps and filter on the server (OTPs and promotions would leave the phone); the full user access token in native storage (a leak would open every route).

**Sources.** Facts pkg-shopeepay, android-11-sensitive-notifications (THREAT_MODEL M-038, M-040, 9.3; ARCHITECTURE 4.1; API 1.2). <https://play.google.com/store/apps/details?id=com.shopee.id>, <https://developer.android.com/about/versions/15/behavior-changes-all>.

## ADR-064: Journal sources and capture channels for Android share and web upload

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** §5 lists the journal sources `manual`, `android_notification`, `email`, `ios_share`, `shortcut`, `sms`, `receipt`, `import`, `split_bill`, `settlement` and `system`. F1's channel table also has sharing a screenshot or text on Android and uploading on the web (§3.4), which no source names. §1 asks for capture coverage per channel and source.

**Decision.** Add `android_share` and `web_upload` to `journal_entries.source` and to `capture_events.channel`, next to `ios_share`. `sms` stays a source with no producer in v1 (ADR-052) and is absent from capture channels until GAP-023 decides otherwise.

**Consequences.** Provenance and the §1 coverage metric distinguish the three share and upload paths. New enum values are additive within `/v1` (API 1.1).

**Alternatives considered.** Recording Android sharing as `ios_share` and web upload as `manual` (wrong provenance); one generic `share` value (loses the platform split).

**Sources.** None external (§1, §3.4, §5, F1; DATA_MODEL `capture_events`, `journal_entries` and section 8 item 3).

## ADR-065: Two-person rule for parser templates, registry releases and template flags

**Status:** Accepted. Amends ADR-025. **Date:** 2026-09-28.

**Context.** A harmful template, registry release or template flag change reaches every Android capture at once: it can start capture from a package, change how amounts parse, or turn a template on for everyone. ADR-025 and ADR-026 gate approval on the conformance corpus but let one staff member act alone. THREAT_MODEL M-044 applies a second approver.

**Decision.**
- Approving a template version and publishing a registry release each need a second staff member who is not the author or the requester. The database enforces it, which needs an author column on `parser_templates` and requester and approver columns on `source_registry_releases` with CHECKs that they differ, plus an approve step in the admin API; neither DATA_MODEL nor API has them yet.
- Enabling a template or widening its rollout (`capture.template.<template_id>`) needs a second staff member. Flags change in Unleash (API 2.3.8), and whether Unleash can require a second approver is unverified and checked in P2. Until then each such change is confirmed by a second staff member in `audit_logs`, and the flag-change mirror (ADR-048) alerts on any change without that confirmation (M-089).
- Disabling a template (its kill switch) needs one staff member and raises an alert, so an incident never waits for a second person.

**Consequences.** Parser operations need at least two staff with the `parser_ops` or `admin` role before launch. One compromised staff account cannot ship a template, a release or a rollout alone.

**Alternatives considered.** The corpus gate alone (one account can still ship a harmful template that passes); two people for every flag change, kills included (slows incident response).

**Sources.** None external; Unleash approval support is unverified (§0.5, F1.1, F1.2; THREAT_MODEL M-044, 9.3).

## ADR-066: Transport security without certificate pinning in v1

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** Mobile, web and admin reach the API over the public internet, often on shared networks. Certificate pinning would stop interception through a mis-issued or user-installed certificate, but a pin rotation that goes wrong locks out every installed app until users update, and many phones update rarely. The most sensitive hot-update channel, the source registry, is already signed end to end and verified against pinned public keys (ADR-025). THREAT_MODEL rates interception Low with TLS alone.

**Decision.** TLS with the platform trust stores on every client connection, and no TLS certificate pinning in the apps in v1. HSTS and the other security headers on web and admin (M-090). TLS on every internal hop that supports it, with the RDS and Valkey in-transit settings confirmed in P0 (M-076; unverified). The registry's pinned signing keys are the only pinned trust anchor. Revisit after the P8 penetration test.

**Consequences.** No lockout risk from pin rotation. Someone who controls a trusted certificate authority, or a user who installs their own root certificate, can read that traffic.

**Alternatives considered.** Public-key pinning with backup pins (lockout risk on rarely updated phones, more release coordination); pinning only for capture uploads (the same rotation risk for part of the benefit).

**Sources.** None external (§4; THREAT_MODEL 4.1, M-076, M-090, 9.3).

## ADR-067: Security tooling chosen in P0

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** §0.7 and §0.9 ask for justified, pinned dependencies, and the threat model plans SCA, secret scanning, fuzzing, infrastructure scanning and DAST as CI activities (THREAT_MODEL 8.4, 8.5; M-075, M-076, M-080, M-090). VERIFIED_FACTS names no tool for any of them.

**Decision.** These activities are required. Each tool is unverified today and is chosen in P0 (Kotlin fuzzing in P2), justified like any dependency (ADR-003), added to this ADR with its source, and its command recorded in AGENTS.md.
- SCA on every PR and nightly over the pnpm lockfile, Gradle, CocoaPods, the uv lockfile and container images; a known critical or high issue with a fix blocks merge (M-080).
- Secret scanning on every push and once over the full history; found secrets are rotated, not only deleted (M-075).
- Property-based and coverage-guided fuzzing of the THREAT_MODEL 8.4 targets, with short budgets in PRs and longer ones nightly.
- Configuration scanning of `infra/terraform` (M-076).
- DAST against staging (M-090).

**Consequences.** P0 carries one selection task per activity. Until a tool is chosen, its gate is planned, not enforced.

**Alternatives considered.** Naming tools now (no verified facts to cite); deferring security tooling to P8 (findings arrive too late to fix cheaply).

**Sources.** None external; every tool is unverified (§0.7, §0.9; THREAT_MODEL 8.4, 8.5, 9.3, 9.5).

## ADR-068: Task file names

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** ADR-002 names the phase task files `tasks/todo/P0.md` to `tasks/todo/P8.md`. The planning run named them `tasks/todo/Pn-<name>.md`, and `tasks/plan.md` (deviation 1) and every link in `tasks/todo.md` use those names.

**Decision.** Phase task files are `tasks/todo/Pn-<name>.md`, from `P0-foundations.md` to `P8-launch-hardening.md`, as listed in `tasks/plan.md` section 1. The rest of ADR-002 stands.

**Consequences.** A file name says what its phase covers, and existing links stay valid.

**Alternatives considered.** Renaming the files to `Pn.md` (breaks every existing link for no gain).

**Sources.** None external (§0.1; `tasks/plan.md` deviation 1).

## ADR-069: Workspace toolchain as installed

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** T-P0-001 installed the workspace on the development machine (Windows 11, Node 24.19.0) and found three things ADR-003 did not foresee. (1) Windows Smart App Control blocks the unsigned pnpm 12.6.0 native binary ("An Application Control policy has blocked this file"), while 12.5.1, 12.4.2, 12.3.4 and 12.0.0 run. (2) turbo 2.11.5 was published at 2026-09-28T00:45Z, inside the one-day `minimumReleaseAge`, so pnpm refuses it. (3) pnpm 12.5.1 does not enforce the root `engines.node` range: an install with `"node": "<20"` succeeded. The 12.6.0 changelog lists the fix ("now enforces the root project's `engines.node` range when `engineStrict` is enabled", pnpm issue 3016). pnpm 12.5.1 does enforce `devEngines.runtime` with `onFail: "error"`. The machine's Node cannot be upgraded without a system-wide install.

**Decision.**
- pnpm 12.5.1, pinned in `packageManager` (with its sha512) and `devEngines.packageManager` (`onFail: "error"`). Move to a newer 12.x once its binary runs on the Windows development machines and it has passed `minimumReleaseAge`.
- turbo 2.11.4. `turbo.json` defines `build`, `typecheck`, `lint`, `test` and `test:scrub` (each after `^build`) and a persistent, uncached `dev`, with no option deprecated in 2.9. Root scripts: `verify`, `verify:affected` (turbo `--affected`, base `main`) and `dev`.
- Node: `.nvmrc` pins 24.21.0 for CI, images and version managers, and `engines.node` declares `^24.21.0`. The enforced check is `devEngines.runtime` `^24.15.0` with `onFail: "error"`: pnpm refuses to install or run scripts on Node 20, 22 or 26, or on Node 24 below the Nest 12 CLI floor (fact S4-10). Raise it to `^24.21.0` once every development machine runs 24.21.0 or later. `onFail: "download"` is not used: a local download override writes the runtime into `pnpm-lock.yaml`, and a frozen install on a matching system Node then fails.
- `pnpm-workspace.yaml` sets `minimumReleaseAge: 1440` explicitly (which makes it strict), `allowBuilds: {}` with `strictDepBuilds: true`, and `blockExoticSubdeps: true`. `.npmrc` holds only the registry.
- turbo needs `pnpm` on `PATH`; with corepack, run `corepack enable pnpm` (user scope).

**Consequences.** The development machine runs Node 24.19.0 while CI runs 24.21.0, a patch-level difference. pnpm 12.5.1 can fail `pnpm install --frozen-lockfile` with `ERR_PNPM_PACKAGE_MANAGER_NO_IMPORTER` when a workspace package added later declares no dependencies at all, and neither `--lockfile-only` nor `--force` repairs it. A package with at least one dependency or devDependency installs normally. Recheck this on the next pnpm upgrade.

**Alternatives considered.** pnpm 12.6.0 (blocked on the development machine); pnpm 11.27.1 (JavaScript, runs, but ADR-003 pins 12.x); `devEngines.runtime` `^24.21.0` (refuses the development machine); `onFail: "download"` (keeps Node exact but does not refuse Node 20, and the lockfile differs when only some machines download).

**Sources.** Facts S4-01, S4-02, S4-03, S4-10. <https://registry.npmjs.org/pnpm> (12.5.1 published 2026-09-18, 12.6.0 on 2026-09-22), <https://registry.npmjs.org/turbo> (2.11.4 published 2026-09-24, 2.11.5 on 2026-09-28), <https://raw.githubusercontent.com/pnpm/pnpm.io/main/docs/package_json.md> (`devEngines.runtime`), <https://raw.githubusercontent.com/pnpm/pnpm.io/main/docs/settings/dependency-resolution.md> (`minimumReleaseAge`), <https://raw.githubusercontent.com/pnpm/pnpm.io/main/docs/settings/build.md> (`allowBuilds`, `strictDepBuilds`), the pnpm 12.6.0 `CHANGELOG.md` shipped in the `pnpm` package.

## ADR-070: TypeScript compilers, tsconfig presets and the shared vitest config

**Status:** Accepted. **Date:** 2026-09-28.

**Context.** T-P0-002 installed both TypeScript compilers and vitest and found three things ADR-003 did not foresee. (1) `typescript` 6.0.3 and TypeScript 7.0.2 both publish a bin named `tsc`. When one package depends on `typescript` and on the alias `typescript-7` (`npm:typescript@7.0.2`), pnpm 12.5.1 links the higher version, so `tsc` silently became TypeScript 7.0.2. (2) vitest 5.0.2 declares `vite` (`^6.4.0 || ^7.0.0 || ^8.0.0`) as a required peer dependency, not a dependency. (3) vitest 5.0.2 looks for its config file only in the directory it runs in, never in a parent directory.

**Decision.**
- `typescript` 6.0.3 is the resolvable package, and its `tsc` runs every package's `typecheck` script (`tsc --noEmit`), which is authoritative and part of `pnpm verify`.
- TypeScript 7.0.2 is installed in one place, as the dependency `"typescript-7": "npm:typescript@7.0.2"` of `@finly/tsconfig`, which provides it as the `tsc7` command (`tooling/tsconfig/bin/tsc7.js`). Every package's `typecheck:fast` script runs `tsc7 --noEmit`; it is not part of `pnpm verify`. No other package depends on `typescript-7`, because its `tsc` would replace TypeScript 6 there. Inside `@finly/tsconfig`, the scripts call both compilers by path.
- `tooling/tsconfig` exports three presets, which packages extend as `@finly/tsconfig/<preset>.json`:
  - `base`: `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `noImplicitReturns`, `noFallthroughCasesInSwitch`; `module` and `moduleResolution` `nodenext`, `moduleDetection` `force`, `verbatimModuleSyntax`, `isolatedModules`, `resolveJsonModule`; `target` and `lib` `es2022`; `types` `[]`; `skipLibCheck`; `outDir` `${configDir}/dist`; `sourceMap`. No `baseUrl`, `paths` or node10 resolution (fact S4-04).
  - `library`: `base` plus `declaration` and `declarationMap`. It has no platform types, so shared code cannot use Node or DOM globals.
  - `node-service`: `base` plus `target` and `lib` `es2024` and `types` `["node"]`.
- Tool versions that every package declares live in the pnpm default catalog in `pnpm-workspace.yaml`: `typescript` 6.0.3, `vitest` 5.0.2, `vite` 8.3.1 and `@types/node` 24.19.0. Packages declare them as `"catalog:"`.
- One vitest config, `vitest.shared.ts` at the repository root. Each package's `vitest.config.ts` re-exports it, or combines it with `mergeConfig` when the package needs more, such as a DOM environment. It runs only `{src,test}/**/*.test.{ts,tsx}` (never compiled copies in `dist/`) in the Node environment, sets `allowOnly: false` so a committed `.only` fails instead of skipping the other tests, and restores mocks, environment variables and globals after each test. turbo's `test` and `test:scrub` tasks list it as an input (`$TURBO_ROOT$/vitest.shared.ts`), so a change reruns every package's tests.
- `vite` 8.3.1 is pinned in the root `devDependencies` as vitest's peer; pnpm resolves the peer from the workspace root. The root also declares `vitest` because `vitest.shared.ts` imports `vitest/config`.

**Consequences.** Every TypeScript package declares `@finly/tsconfig` (`workspace:*`), `typescript` and `vitest` (`catalog:`), has the scripts `typecheck`, `typecheck:fast` and `test` (`vitest run`), and a one-line `vitest.config.ts`. `tooling/tsconfig` tests that each preset is strict ESM without `baseUrl` or node10 resolution, and that both compilers report the same strict errors on a fixture. The React Native and Next.js presets come with T-P0-049 and T-P0-054; T-P0-049 checks the `library` `es2022` target and lib against Hermes. `services/api` adds the decorator options Nest needs in its own tsconfig. CI runs `typecheck:fast` (T-P0-006).

**Alternatives considered.** The `typescript-7` alias in every package (its `tsc` replaces TypeScript 6); `"typescript": "npm:@typescript/typescript6"` with its `tsc6` bin (fact S4-04; only 6.0.2, and `tsc` would mean TypeScript 7); a root `vitest.config.ts` found by searching upward (vitest 5.0.2 does not search); a `tooling/vitest-config` package (one more module in ARCHITECTURE 2.1, and a dependency cycle with `@finly/tsconfig`, whose own tests use the shared config); `exactOptionalPropertyTypes` in `base` (friction with third-party types; a package may enable it).

**Sources.** Facts S4-01, S4-04. <https://registry.npmjs.org/typescript> (7.0.2 bin `tsc`, 6.0.3 bins `tsc` and `tsserver`), <https://registry.npmjs.org/vitest> (5.0.2 `peerDependencies` and `peerDependenciesMeta`), <https://registry.npmjs.org/vite> (8.3.1 published 2026-09-24), <https://registry.npmjs.org/@types/node> (24.19.0 published 2026-09-25).

## ADR-071: MVP build profile: Fastify, PGlite, in-process jobs, source-only TypeScript packages

**Status:** Accepted for the MVP build. **Date:** 2026-09-29.

**Context.** The product owner asked for a working MVP of P1 to P5 overnight (2026-09-28), without chat, Flip handoff, per-friend grants, separate web/admin apps or infrastructure. The build machine has no Docker, PostgreSQL, Redis, JDK, Android SDK or Xcode, and several agents build in parallel.

**Decision.** `docs/MVP.md` is the binding contract. In short: one Expo app for Android, iOS and web; Fastify 5 with zod 4 instead of NestJS; PGlite (PostgreSQL in WASM) through Drizzle instead of a PostgreSQL server, with the schema bootstrapped from the TypeScript schema by `drizzle-kit/api` instead of committed migrations, and ledger invariants as database triggers; an in-process scheduler instead of BullMQ/Valkey; Socket.IO on the API process; local-disk files with signed URLs; env keys instead of KMS; tesseract.js for OCR; money as JavaScript safe integers in minor units (bigint only inside `@finly/domain` arithmetic); shared zod schemas instead of OpenAPI generation; workspace packages export TypeScript source (`.ts` imports, `erasableSyntaxOnly`) and Node 24 runs it directly. No RLS: authorization is enforced in code.

**Consequences.** Everything runs locally with `pnpm dev`. Moving to production needs PostgreSQL with migrations and RLS, a job queue, object storage, KMS, real OTP and push providers, OpenAPI and the per-task hardening in `tasks/`. ADR-006, ADR-012, ADR-013, ADR-015, ADR-018, ADR-019 and ADR-049 are suspended for the MVP, not withdrawn.

**Alternatives considered.** The planned stack (needs services this machine lacks); SQLite (different SQL dialect from the target PostgreSQL); `pglite-socket` with a separate server process (more moving parts for no MVP benefit).

**Sources.** None external.

## ADR-072: MVP money model: transactions as roots plus adjustments, edits by supersede or reclassification

**Status:** Accepted for the MVP build. **Date:** 2026-09-29.

**Context.** F10 requires edits and deletes to post reversing or adjusting entries, refunds that net to zero with their purchase, and a list that shows every posting (manual, captured, bill, settlement) as a transaction. Defaults categories are editable per user (F11) but shared rows.

**Decision.** A transaction is a root journal entry plus posted entries that adjust it (`adjusts_entry_id`); its type, amount and accounts are derived from the summed lines. Edits of amount, account, date, type or fee reverse the root and its adjustments and post a new root with `supersedes_entry_id`; a category change posts a reclassification at the original date (and moves linked refunds); notes, tags, merchant and attachment are annotations updated in place (ADR-058). Delete posts reversals; the 5-second undo is a client delay before the DELETE call. Per-user edits of default categories live in `category_overrides`. Manual creates are idempotent by a client id (`manual:<id>`), so the offline outbox cannot duplicate. The merchant directory matches whole words of curated brand aliases only and is skipped for transfers to people.

**Consequences.** No posted line is ever updated; history is reconstructable from the chain. Editing a transaction changes its id (the API returns `supersededById` for the old one). Bill and settlement postings are read-only in Transaksi.

**Alternatives considered.** Diff-only adjustment entries for every edit (cannot move a transaction between months); editing entries in place (breaks the ledger invariants).

**Sources.** None external.

## ADR-073: MVP identity: server-side PIN lockout, device-bound biometric step-up, resumable onboarding

**Status:** Accepted for the MVP build. **Date:** 2026-09-29. (Number may be renumbered if another stream merges an ADR-073 first.)

**Context.** F9 needs an app lock with a PIN and biometrics, lockout after wrong PINs, re-authentication enforced by the API for sensitive actions, device management, a 24-hour lock after a contact change and a resumable first-run flow. The MVP has no hardware-attested keys and runs on web too.

**Decision.** The PIN is verified only by the server (scrypt): wrong PINs 1-4 count, the 5th to 9th lock it for 30 s, 1 min, 5 min, 15 min and 1 h, and the 10th revokes every session (`401 full_sign_in_required`); unlock and step-up share the counter. Biometric step-up uses a 256-bit secret issued per device after a PIN step-up, stored hashed on the device row and in the device's secure storage, released only after a strong-biometric prompt; changing the PIN or ten wrong PINs revoke it. The app lock itself unlocks locally with biometrics. Setting the PIN returns a step-up token (it proves the PIN). A PIN can be reset without the old one only within 10 minutes of a full OTP sign-in. The first device is approved automatically; other new devices raise an in-app alert and can be approved (step-up) or signed out from an approved device. Onboarding state lives on the server with server-checked prerequisites (18+ confirmation, profile, PIN). OTP rules moved into `core/otp.ts` with a per-installation limit and a purpose column.

**Consequences.** Offline unlock is not possible (the PIN needs the API). A stolen unlocked device with biometrics enrolled can step up only with the owner's biometrics. Production should move the biometric secret to a hardware-backed key pair (Keystore/Secure Enclave signatures) and add Play Integrity/App Attest.

**Alternatives considered.** Local PIN hash on the device (weak against offline guessing, no server-side lockout); biometric step-up by trusting the client (no API enforcement).

**Sources.** None external.

## ADR-074: MVP receipt OCR: tesseract.js in the API process and a rule-based parser

**Status:** Accepted for the MVP build (receipts stream). **Date:** 2026-09-29.

**Context.** F3 needs receipt photos read into items, charges and totals with boxes for the review, as an async job with progress and cancel, without training or hosting models (MVP profile) and without an ML service (ADR-032 is out of scope overnight). The build machine has no GPU, Docker or Redis.

**Decision.** OCR with tesseract.js 7 (Indonesian + English LSTM `best_int` data from the `@tesseract.js-data` npm packages, cached under `FINLY_DATA_DIR/tessdata`) in one worker thread of the API process, one recognition at a time, stopped after 60 s idle. sharp prepares images (orientation, width, greyscale, contrast), checks quality (Laplacian variance, size, brightness) and stitches the photos of a long receipt. Scans run in an in-process queue (`ocr_jobs` + `receipt_extractions`, re-queued after a restart by the `receipts-ocr` job). Parsing is deterministic rules with per-field confidence and reconciliation against the printed total; the output is zod-validated. An LLM provider is optional behind `LLM_PROVIDER` (off by default), gets OCR text only, and is used only when the rules do not reconcile. The review list uses the bill draft's shapes, so the app writes it with the bills stream's `PUT /v1/bills/:id/draft`.

**Consequences.** Works offline from any third party and runs in tests (real OCR of the DEMO images, about 55 s). A scan uses one CPU core for a few seconds and about 150 MB while the worker lives. Accuracy on real, crumpled or thermal-faded receipts is unmeasured; corrections are stored (`receipt_extractions.corrections`) for later measurement. Production would move OCR to the ML service or a worker process and add a document scanner on device.

**Alternatives considered.** PaddleOCR or docTR in a Python service (better accuracy, but a new service and model downloads overnight); a cloud OCR or vision LLM by default (sends receipts to a third party, needs keys); OCR in the browser (large downloads on low-bandwidth phones).

**Sources.** tesseract.js and sharp documentation (package READMEs).

## ADR-075: MVP capture channels: provider-agnostic email intake with in-house DKIM, reconciling statement import, time-aware balance check

**Status:** Accepted for the MVP build. **Date:** 2026-09-29. (Renumbered from ADR-074, which the receipts stream merged first.)

**Context.** F1 needs email forwarding (per-user address, verified senders only, DKIM/ARC, unverified mail never auto-confirmed, 7-day raw retention, Gmail confirmation detection), e-statement import (CSV and PDF, password never stored, reconciliation without duplicates), the Android listener (P2, native build not possible here) and the F10 balance check. No bank sender domain, notification format or statement layout is verified (GAP-045), and there is no mail provider account.

**Decision.** Email: one pipeline behind a raw-MIME webhook (shared secret) with an Amazon SES SNS-action adapter and a development upload; mailparser for MIME and mailauth 7.1.0 (exact pin, fact LIB-01) to re-verify from the raw message; "verified" means a DKIM pass aligned with the From domain, or an ARC pass from a configured trusted forwarder; senders come only from the registry (a DEMO domain under `.example` outside production); forwarding-confirmation detection stays behind a default-off flag with its sender and link hosts as configuration (M-046); raw mail is encrypted per row and purged by a job. Candidates go through `@finly/parsers` and capture-core's `ingestCandidates` with the server's verdict. Import: CSV through a user-confirmed column mapping saved as a per-bank preset (no bank layout is assumed), PDF through pdfjs-dist text and a generic line heuristic; rows reconcile one-to-one against posted entries of the account (same signed amount, 2 local days) and pending captures, and only `new` rows are posted (source `import`, idempotent per job and row). Balance check: expected balance at the capture's time = posted lines up to then plus pending captures of that account; "Sesuaikan" posts a balance adjustment at that time. Android: a local Expo module whose listener only filters by the verified allowlist and queues text; parsing and upload happen in the app with capture-core's on-device pipeline; the module is optional so web, iOS and Expo Go run without it.

**Consequences.** Email works end to end with DEMO mail today and needs only registry data (verified domains, templates) for real banks. Unverified mail is visible but never auto-confirmed. The import never duplicates entries already in the books or waiting in the Review Inbox, but a user who imports and later confirms an unrelated capture of the same amount on the same days may still be asked to merge. Background capture on Android is drained when the app runs (no WorkManager yet). Production needs the SES S3 action with SNS signature checks, KMS keys and device verification of the Kotlin module.

**Alternatives considered.** Provider-specific inbound parsing (Postmark/SendGrid/Mailgun) with their verdicts only (data leaves Indonesia, fact INF-03, and verdicts differ); parsing on the listener in Kotlin (duplicates the TypeScript interpreter before a shared conformance corpus exists); posting imports through the Review Inbox (the preview already is the review; duplicates are prevented by reconciliation).

**Sources.** Facts LIB-01, INF-03, android-10-nls-lowram-rebind, android-11-sensitive-notifications, android-12-play-prominent-disclosure, android-19-oem-background-killing in `docs/research/VERIFIED_FACTS.md`.

## ADR-076: Receipt scanning with a hosted vision-language model, tesseract.js as the fallback

**Status:** Accepted for the MVP build (supersedes ADR-074's choice of OCR as the only engine; ADR-074's pipeline stays). **Date:** 2026-10-09.

**Context.**
- The product owner reported that receipt scanning is "really bad" and asked for the best model for scanning bills, one that works from the apps and from a website hosted on Vercel.
- tesseract.js plus regex rules (ADR-074) misreads crumpled, faded and angled thermal receipts, and its accuracy was never measured.
- F3 asks for "open-source AI", and GAP-004 (models, licences, hosting) is open.
- Vercel cannot host GPU models, so whatever model reads the photos must be called over HTTPS from the API.
- Evidence, 2026-10-08/09 (ML-01 to ML-05):
  - Roboflow's OCR eval (preliminary, no receipt or Indonesian set):
    - Claude Opus 5.5: 79.9% overall, 94.1% structured JSON.
    - Gemini 3.7 Flash: 78.8% and 90.6%, at about $0.010 and 10 s per sample.
    - Gemini 3.8 Flash: the same score, but 80 s and $0.036.
  - Only Gemini documents normalized boxes (`box_2d`, 0–1000), which the review uses to highlight lines.
  - The best open-weight candidate is Qwen3.6-27B (Apache-2.0), served by OpenAI-compatible hosts.

**Decision.**
- **Provider switch:** `RECEIPT_AI_PROVIDER` (off by default) adds a vision-model engine in `services/api/src/modules/receipts/vision.ts`. When configured, it is the primary engine; when it is off, misconfigured or fails, the scan falls back to tesseract plus rules (and the optional text LLM), so every scan finishes.
- **Providers**, all called with raw `fetch`, like `llm.ts`, with no new dependency:
  - `gemini`: `generateContent` with `responseJsonSchema`; default model `gemini-3.7-flash`, the best accuracy per cost and the only one with documented boxes.
  - `anthropic`: Messages API with `output_config.format`; default `claude-opus-5-5`, the most accurate. Its boxes are not used, and Anthropic's server-side refusal fallback is enabled.
  - `openai-compatible`: chat completions with strict `json_schema` and a `json_object` retry. This covers the open-weight Qwen3.6-27B on DeepInfra or OpenRouter, the Vercel AI Gateway and Gemini's OpenAI-compatible endpoint.
- **Request:** one request per scan with every normalized photo in order, and a system prompt for Indonesian receipts that treats the photos as untrusted data.
- **Reply schema:** one JSON Schema built in code for every provider: closed objects, all properties required, no numeric constraints.
- **Reply handling:** the reply is validated with zod, clamped and mapped to `ParsedReceipt` (`source: 'vision'`):
  - boxes are mapped onto the stitched review image;
  - uncertain lines and arithmetic mismatches are flagged "Cek lagi";
  - tax-inclusive handling matches the rules.
- **Escalation:** `RECEIPT_AI_ESCALATION_MODEL` is called once when the reply does not add up to the printed total.
- **Progress and cancel:** progress creeps while the request runs, and a cancel aborts it within about 1.5 s. No database transaction is held across the call.
- **Logs:** error codes only.
- **Disclosure:** `GET /v1/receipts/engine` reports `{ mode, provider }`. The scan screen uses it to tell users that photos go to that AI provider, and the review shows a "Dibaca AI" badge.

**Consequences.**
- Expected accuracy is close to the best available models, at about $0.010 per sample with Gemini 3.7 Flash (ML-03). Its price doubles on 2027-01-01 (ML-01).
- While AI is on, the API does not run tesseract for scans, so it uses less CPU and memory. A scan takes about as long as the provider call: 6–10 s per sample in Roboflow's measurements of the defaults.
- Receipt photos leave Indonesia for the provider. Use a paid tier that does not train on inputs (ML-05, partially verified) and record the provider in the cross-border transfer register; product decides under GAP-004.
- Nothing was called live: there are no keys on this machine, so the schema dialect each provider accepts, real accuracy, box quality and latency are unverified until a key is set. The tests stub `fetch`.
- Before choosing a provider for production, run a bake-off on consented Finly receipts and CORD (ML-06).

**Alternatives considered.**
- Better OCR alone (PaddleOCR-VL, docTR): still needs the rule parser, plus a Python or GPU service.
- Self-hosting Qwen3.6-27B: best for data residency, but it needs a GPU host, not Vercel. The `openai-compatible` provider can point at a vLLM server later.
- The Vercel AI SDK: idiomatic on Vercel, but a new dependency, and every provider is reachable with `fetch` already.
- Dedicated receipt APIs (Mistral OCR, Document AI): not compared in the same eval.
- On-device models in the browser: small models extract fields far worse, and the downloads are too large for low-bandwidth phones.

**Sources.** Facts ML-01 to ML-06 in `docs/research/VERIFIED_FACTS.md`.

## ADR-077: Responsive app shell and the web build on Vercel

**Status:** Accepted for the MVP build; amended by ADR-078 (hosting) and ADR-079 (navigation). **Date:** 2026-10-09.

**Context.** The product owner reported that the layout is not dynamic, especially on phones, and asked for a website that fits any device and can be hosted on Vercel. On Expo web the findings were:
- At 320–393 px the amount field (`AmountInput`, a `flex: 1` `<input>` without `min-width: 0`) kept the browser's intrinsic input width, about 366 px at the title size. "Catat transaksi", transaction edit, the Review Inbox detail and the receipt review were pushed sideways and clipped. An audit of 54 routes at 320, 360 and 393 px found no other horizontal overflow.
- The bottom tab bar squeezed its labels and cut their descenders.
- `html, body { height: 100% }` let mobile browser bars cover the tab bar.
- Tablets and desktop showed the phone layout stretched: a 640 px column, a full-width bottom tab bar, and sheets sliding up from the bottom of a 1600 px window.

**Decision.**
- **Window classes:** compact below 600 px (phones: bottom tabs, bottom sheets), medium from 600 px (a side rail), expanded from 1024 px (a labelled side navigation).
  - Tokens `breakpoints`, `contentWidths` (form 640, content 820, wide 1180) and `sideNavWidths` (88, 248) live in `@finly/design-tokens`; `useLayout()` is in the UI kit.
- **Navigation:** the side navigation renders in the root layout beside the root Stack, so pushed screens keep it.
  - It shows for signed-in screens except sign-in, onboarding, lock, public links and dev tools.
  - `openSection()` dismisses pushed screens (`router.dismissTo`) before switching tab.
  - The tabs layout hides its tab bar on medium and expanded windows. Phones keep the bottom tabs, now 68 pt tall so labels fit.
- **`Screen`:**
  - takes `width` (form, content, wide), with wider gutters and titles on wide windows;
  - applies the bottom inset when the tab bar is hidden;
  - wraps its body in a `KeyboardAvoidingView` on iOS;
  - on desktop, puts a scrolling screen's footer inline after the content; sticky footers elsewhere are capped at 420 px and right-aligned on tablets and desktop.
- **Sheets and hover:** `Sheet` presents bottom sheets as dialogs from medium up. Buttons, rows and tappable cards show hover states on the web.
- **Two-pane layouts on wide windows:** Beranda widgets in two columns (a column hint per widget), the receipt review with the photo beside the list, the bill editor with a live per-person summary, and sign-in with a brand panel.
- **Small fixes:** text inputs in rows get `minWidth: 0`; review rows stop nesting a button inside a button; the Transaksi add button is phone-only, because wider windows have it in the side navigation.
- **Web template:**
  - `apps/mobile/public/index.html` sizes the app to the dynamic viewport (`100dvh`) and sets `viewport-fit=cover` and `interactive-widget=resizes-content`;
  - a web app manifest and Finly icons make the site installable on phones.
- **Vercel:** the root `vercel.json` hosts the static Expo web export (amended by ADR-078: Cloudflare Workers static assets serve it at `finly.weaveward.com`, and `vercel.json` stays as an alternative).
  - Build: install `@finly/mobile` and its workspace packages, then `expo export --platform web` to `apps/mobile/dist`.
  - Routing and headers: a single-page rewrite, immutable caching of hashed bundles, and basic security headers.
  - The project is deployed from the repository root, not `apps/mobile`, because a Vercel root directory cannot read files outside itself and the app imports `packages/*`.
  - pnpm 12 needs Corepack (`ENABLE_EXPERIMENTAL_COREPACK=1`); Vercel itself supports pnpm 6 to 10.
  - `EXPO_PUBLIC_API_URL` is set at build time.
- **API hosting:** the API stays off Vercel. It keeps state in PGlite on disk and runs Socket.IO and in-process jobs, so it needs a Node host with a persistent volume. The web origin goes into the API's `CORS_ORIGINS` and `PUBLIC_APP_URL`.

**Consequences.**
- One codebase serves phones, tablets and desktop web, and feature screens and registry widgets get the new shell without changes.
- Not verified on devices: the rail on native tablets and the iOS keyboard handling. There is no Xcode or Android SDK on this machine, and Android edge-to-edge keyboard insets need a device check.
- The Vercel configuration has not been deployed from this machine.
- Moving the API onto Vercel would need four replacements: PostgreSQL instead of PGlite, a hosted realtime service instead of Socket.IO, cron-triggered functions instead of in-process jobs, and object storage instead of local files.

**Alternatives considered.**
- Tabs with `tabBarPosition: 'left'`: covers tab screens only, so pushed screens would lose navigation.
- A separate Next.js web app (ADR-049): out of the MVP scope, and it means two UI codebases.
- Deploying with `apps/mobile` as the Vercel root directory: it cannot read the workspace packages.
- Keeping one phone column on every screen size: the reported problem.

**Sources.**
- Vercel documentation:
  - <https://vercel.com/docs/project-configuration>
  - <https://vercel.com/docs/package-managers>
  - <https://vercel.com/docs/builds/configure-a-build> (Corepack, Root Directory)
- Expo Router 57.0.23 type definitions (`dismissTo`, `canDismiss`).
- `@expo/cli` 57.0.27 `webTemplate` (`public/index.html`).

## ADR-078: MVP hosting: the web app on Cloudflare, the API on a DigitalOcean Droplet behind a Cloudflare Tunnel

**Status:** Accepted for the MVP build; amends ADR-077 (where the web build is hosted). **Date:** 2026-10-12.

**Context.**
- The product owner holds the domain `weaveward.com` on Cloudflare and asked for Finly to be deployed there
- The web app is a static Expo export (`web.output: "single"`), which Cloudflare Workers static assets serve with a single-page fallback
- The API cannot run on Cloudflare Workers, and Cloudflare Containers and DigitalOcean App Platform keep no disk across sleeps or deploys: PGlite and the stored files live on disk, Socket.IO holds long-lived connections and jobs run on timers inside the process (ADR-071)
- The API has one OTP provider, `dev`, which production mode refuses (ADR-045, GAP-043), so a hosted copy runs in development mode, where any phone number signs in with a fixed code

**Decision.**
- **Web app:** `finly.weaveward.com`, an assets-only Worker (`apps/mobile/wrangler.jsonc`) that serves `apps/mobile/dist` with the single-page fallback and no `workers.dev` or preview URLs. `apps/mobile/public/_headers` sets the security headers, a Content-Security-Policy that names the API origin, and `X-Robots-Tag: noindex, nofollow`; `robots.txt` disallows every crawler
- **API:** the image from `services/api/Dockerfile` on a DigitalOcean Droplet, with `FINLY_DATA_DIR` on an attached Volume. `docker-compose.droplet.yml` runs it next to `cloudflared`, which connects outwards to a Cloudflare Tunnel published as `finly-api.weaveward.com`, so no inbound port is open and `TRUST_CF_CONNECTING_IP=true` is safe
- **Private until a real OTP provider exists:** one Cloudflare Access application covers both hostnames and admits only the owner's accounts. The API runs with `NODE_ENV=development`, `LOG_LEVEL=info`, `DB_RESET_ON_DESTRUCTIVE_CHANGE=false` and generated secrets (`.env.droplet.example`)
- **Deploys:** the web app with `make web-deploy` or the manual Deploy web workflow, both running wrangler from the repository root; the API by building the image on the Droplet, tagged with the root version
- The procedure is in `docs/operations/deployment.md`

**Consequences.**
- Nothing is reachable without an Access login, which also keeps crawlers out while the zone admits AI crawlers for the company site
- The web client has to send credentials on its API calls for the API hostname's Access cookie to reach the API; until it does, the app cannot reach the API through Access
- Backups are Volume snapshots taken with the API stopped, because Droplet backups do not include Volumes
- A schema change that removes a table or column stops the API on the Droplet instead of recreating the database
- ADR-020 (AWS) stays the production target. Moving the API to a platform without a persistent disk needs managed Postgres and object storage first
- Not deployed from this repository yet

**Alternatives considered.**
- Vercel for the website (ADR-077): `vercel.json` stays as an alternative, but Vercel does not read `_headers`, and the zone and Access are on Cloudflare
- Cloudflare Pages for the website: it would serve the same export, but an assets Worker can later gain a script (for example one that forwards API calls with an Access service token) without a second project
- Proxied DNS to a reverse proxy on the Droplet: it opens an inbound port that has to be locked to Cloudflare's addresses, which the tunnel avoids
- DigitalOcean App Platform or Cloudflare Containers for the API: no persistent disk (above)

**Sources.**
- The documentation pages listed under Sources in `docs/operations/deployment.md`, checked on 2026-10-12

## ADR-079: The redesign: dark-first theme, five-destination navigation, a month report and an optional payment location

**Status:** Accepted for the MVP build; amends ADR-077 (navigation). **Date:** 2026-10-14.

**Context.**
- The product owner asked for the web app and the mobile app to follow six reference screens: Beranda, Dompet, Aktivitas, the transaction detail, and Laporan as bars and as a donut. They show a dark theme, a floating tab bar with a "+" button in the middle, a month report and a payment location with a map preview
- Reports (F12 to F15) are outside the MVP, but Laporan, the Beranda income and spending cards and the Aktivitas calendar need one month's totals per category and a comparison with last month
- Transactions had no location, and the request rules out paid map services
- Circle and Patungan had their own tabs, and the reference bar has room for five places only

**Decision.**
- **Theme:** dark first (`DEFAULT_THEME` in `apps/mobile/src/stores/ui.ts`; Preferensi still offers light and system). The colours sampled from the reference screens live in `packages/design-tokens` (the `ink`, `sky`, `navy`, `mint` and `rose` palette entries, and the chart, card gradient, monogram and map colours) and reach screens through `useTheme()`, never inline. Large money figures use the light `hero` (38/400) and `figure` (30/500) text styles. The tokens are split by kind (`palette.ts`, `colors.ts`, `data-colors.ts`, `scales.ts`). The native splash screen and the Android adaptive icon use the dark background (`#111315`), and notifications the light scheme's primary blue (`#2566D6`), which reads on light and dark notification shades. `userInterfaceStyle` stays `automatic`: Preferensi > Tema offers "Ikuti sistem", which needs the system appearance, and `dark` would pin it. Text inputs set `keyboardAppearance` from the app's theme, so the iOS keyboard matches the dark default
- **Navigation:** phones show Beranda, Dompet, Catat (the floating "+", which opens the record sheet), Aktivitas and Laporan. The tab navigator keeps Transaksi, Patungan, Circle and Akun as hidden routes with their URLs unchanged. Tablets and desktop use the side navigation with the same destinations, the record action, Patungan, Circle, the Review Inbox and Notifikasi. Beranda has shortcuts to Patungan, Circle, the Review Inbox and Impor. The tablet rail ends with Akun, as the desktop sidebar ends with the user row. The tab pages use two columns from a content width of 760 px (`TWO_COLUMN_MIN_CONTENT` in `apps/mobile/src/ui/layout.ts`): from 848 px with the rail and from 1024 px with the labelled side navigation
- **Copy:** the new screens use the app's "kamu" register ("Keuanganmu", "Ringkasan analisismu siap", "aturanmu"), where the reference screens say "Keuangan Anda" and "Ringkasan analisis Anda siap". Counts have `_one` and `_other` keys in both locales, and a label is one interpolated message, never two translations joined in code
- **Capture marker:** an entry from a notification or an email says "Otomatis" only when one of the user's auto-confirm rules recorded it (`TransactionView.autoConfirmed`, which follows later edits), and "Dari notifikasi" or "Dari email" when the user confirmed it in the Review Inbox. Pending captures are "transaksi dari notifikasi atau email", never "tercatat"
- **Charts:** the donut draws each category as a ring-sector path with slightly rounded corners and a gap (`apps/mobile/src/features/reports/donutGeometry.ts`), so a small share keeps an arc shape, and a share smaller than the gap keeps a sliver
- **Transaction detail:** a transparent modal route over the screen it came from: a bottom sheet on phones, a dialog on tablets and a right-hand panel on desktop
- **Month report:** `GET /v1/reports/month?month=YYYY-MM` reads posted ledger lines in the user's timezone: totals per kind, categories with subcategories rolled into their parent, shares in basis points that sum to 10000 (largest remainder), the change against last month (up to the same moment while the month runs, the whole month for a past month), and per-day sums and counts for the calendar. Refunds and deletions net out because a reversal copies its original instant
- **Payment location:** an annotation on `journal_entries` (`location_lat`, `location_lng`, `location_name`, `location_address`, `location_source` = device or manual), added by the additive schema bootstrap (`docs/MVP.md` 6.2), which `packages/db/src/migration.test.ts` checks against a database from before the change. It never touches journal lines, follows an edit to the new version, is removed with `location: null`, and is never logged. The device position is read only when the user taps "Pakai lokasi saat ini": the browser's geolocation on the web, and `expo-location` (MIT, the SDK 57 version from Expo's `bundledNativeModules.json`) with the when-in-use permission on Android and iOS. Its config plugin adds no background, "always" or motion permission
- **Map preview:** drawn on the device from the coordinates with react-native-svg (deterministic streets and blocks per place) and a link that opens the place on OpenStreetMap; no tiles, no API key and no paid service
- **Accounts:** an optional `purpose` label ("Rekening Utama", "Tabungan") for the Dompet cards and list. Bank and e-wallet badges are neutral monograms or icons with the name beside them, never logo artwork or trademarks
- **Money summary:** `weekChangeMinor` (net worth now minus 7 days ago) for "dari minggu lalu"

**Consequences.**
- Light mode still works, but the redesign was tuned for dark
- A native build now declares the location permission (`ACCESS_COARSE_LOCATION` and `ACCESS_FINE_LOCATION` on Android, `NSLocationWhenInUseUsageDescription` on iOS), which store listings and data-safety forms must state. Native location capture is unverified until a device build exists
- Budgets, trends and exports stay out of scope
- Deliberate departures from the reference screens: a day's total keeps its sign (the net of the day), the "vs bulan lalu" pills colour rising spending as negative and rising income as positive, Beranda keeps the Patungan and Circle shortcuts, Total Saldo keeps the privacy eye, and the copy says "kamu" where the references say "Anda"

**Alternatives considered.**
- A map SDK or a static map API: paid or keyed, and it sends the coordinates to a third party
- A separate location table: one optional annotation per entry does not need one
- Keeping Patungan and Circle in the bottom bar: the reference bar has five places

## ADR-080: Verified capture templates come from a redacted, consented sample corpus

**Status:** Accepted for the MVP build. **Date:** 2026-10-14.

**Context.**
- Recording QRIS and transfer payments automatically needs templates for the real banks' and e-wallets' notifications and emails. Only DEMO templates exist (GAP-045), and SPEC §0.5 forbids guessed formats, packages and sender domains
- A template can only be shown to be right against real samples, and a sample carries personal data until it is redacted
- `releaseTemplates()` served the DEMO templates outside production and nothing in production, so a verified template had nowhere to go, and the reference-data seed never updated an existing capture source, so a newly verified sender domain would not reach a running database

**Decision.**
- `@finly/parsers` gets a sample format (`CorpusSample`: source, channel, package or DKIM-verified sender domain, the redacted text, a consent reference, any made-up long numbers and the expected fields), a redaction scan (`findUnredacted`: numbers of ten or more digits, also when single spaces or hyphens group them, after dates and times are set aside; Indonesian phone numbers; email addresses outside `.example`) and `checkSample`, which runs a sample through the real `parseCapture` pipeline and requires the named template, every expected field and the auto-confirm confidence (`AUTO_CONFIRM_MIN_CONFIDENCE`, now shared with the Review Inbox)
- `VERIFIED_TEMPLATES` (`src/verified.ts`) and `VERIFIED_SAMPLES` (`src/samples.ts`, imported only by the corpus test) start empty. The corpus test fails a verified template without samples and a sample its template misreads
- The corpus tooling is the separate entry point `@finly/parsers/corpus`, and the samples `@finly/parsers/samples`, so neither ships in the phone bundle. `sourceMismatches` checks templates and samples against the capture sources' verified identifiers, and an API test (`verified-sources.test.ts`) runs it against `CAPTURE_SOURCE_SEED`: a template whose source code, package or sender domain production would never match fails there instead of passing the corpus test
- The API serves `VERIFIED_TEMPLATES` in every environment and the DEMO templates outside production
- The API refreshes the reference data at every start, in every environment and before it listens (`prepareDatabase` in `services/api/src/runtime.ts`): default categories, the bank registry, and the verified identifiers (packages, sender domains, fact ids) of the capture sources; the operator's `enabled` switch stays as it is, and the DEMO seed steps still run only outside production. Before, production never seeded reference data, and a hosted copy with `SEED_ON_START=false` never refreshed it
- The DEMO templates cover QRIS payments, outgoing and incoming transfers and e-wallet payments by notification and by email, with a second DEMO sender domain, `demo-ewallet.example`
- `docs/capture-templates.md` holds the process, the redaction rules and the samples to collect

**Consequences.**
- Automatic recording of real payments starts only after samples arrive. Until then real notifications from allowlisted apps are read with low confidence and wait in the Review Inbox, and real bank email is dropped
- The safety rules are unchanged: unverified mail and heuristic reads are never auto-confirmed, and only allowlisted packages are read
- Redacted samples live in the repository; the consent records do not

**Alternatives considered.**
- JSON sample files read from disk: `@finly/parsers` also runs on the phone and has no Node types, so samples are typed data that only the test imports
- An AI fallback for unknown formats (GAP-006): still off, and it could never make a capture verified
