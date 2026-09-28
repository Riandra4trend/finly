# P2 tasks: Android notification capture

Status: Draft for approval (2026-09-28)

**Scope.** This file breaks phase P2 of [tasks/plan.md](../plan.md) into tasks T-P2-001 to T-P2-079 and the checkpoint T-P2-999. It covers the F1 notification channel on Android (F1.1 to F1.10, the F1 acceptance criteria that concern notifications), §3.2, F9 step 6 on Android, the F11 prediction order inside enrichment, rules from corrections and their management, the staff side of the F5 bank registry (including the data for F6's account-number format checks), and F20 for the source registry, templates, the bank registry and the §0.5 "unverified" marking at the depth ADR-051 gives. Missing spec text limits it: §17 (priority banks and e-wallets, GAP-010) and the lack of real consented samples (GAP-045) block every real source, so only the synthetic `demo_bank` source is enabled; §8.3 (AI parsing fallback, GAP-006) and §8.4 (classifier, GAP-007) stay behind interfaces, default-off flags and mocks; §12 (reference phone and non-functional targets, GAP-009) is missing, so the only performance target here is F1's 5 seconds; F20 beyond the registry is GAP-016. Email, share, App Intent and import capture, the web Review Inbox and cross-channel dedupe are P3; split-bill links and settlement matches are S-P5-08. Design is in [ARCHITECTURE.md](../../docs/ARCHITECTURE.md) 4.1, [DATA_MODEL.md](../../docs/DATA_MODEL.md) 3.4 and 6.4, [API.md](../../docs/API.md) 2.3.2 and 2.3.8, and [THREAT_MODEL.md](../../docs/THREAT_MODEL.md) 7.4 and 8.2; decisions in [DECISIONS.md](../../docs/DECISIONS.md); gaps in [OPEN_QUESTIONS.md](../../docs/OPEN_QUESTIONS.md). External facts are cited by their id in [VERIFIED_FACTS.md](../../docs/research/VERIFIED_FACTS.md).

## Phase goal

On Android, notifications from enabled bank and e-wallet sources become correct pending transactions in the Review Inbox without typing, safely and explainably. Until real consented samples exist (GAP-045), only the synthetic `demo_bank` source is enabled.

## How to read this file

- Every task also meets the definition of done in `tasks/plan.md` section 2 (always green, one PR of about 300 changed lines or fewer, `test:authz` rows for every new route, `test:scrub` for anything that logs, copy in the `id` and `en` catalogs, accessible screens, new dependencies justified and registered, decisions recorded as ADRs and product questions as GAPs). Acceptance criteria below add what is specific to the task.
- "Depends on" lists task ids in this phase or slice ids from P0 and P1. A blocked task waits for the named gap; the rest of its slice proceeds.
- Commands are planned; the task that first adds a command records its final form in `AGENTS.md`. Shorthands used below:
  - **db gate:** `pnpm --filter @finly/db db:migrate`, `pnpm --filter @finly/db db:check`, `pnpm --filter @finly/db test:rls`, `pnpm --filter @finly/db test:invariants`.
  - **contract gate:** `pnpm --filter @finly/api openapi:emit`, `pnpm --filter @finly/api openapi:validate`, `pnpm --filter @finly/api-client generate && git diff --exit-code packages/api-client`.
  - **api suites:** `pnpm --filter @finly/api test:integration`, `pnpm --filter @finly/api test:authz`.
- Commands added in P2: `pnpm --filter @finly/mobile test:android` (module JVM tests, T-P2-005), `pnpm --filter @finly/mobile test:android:device` (Gradle connected tests, T-P2-005), `pnpm --filter @finly/api registry:dev-release` (T-P2-004), `pnpm --filter @finly/mobile demo:replay` (T-P2-017), `pnpm --filter @finly/parsers templates:check` (T-P2-019), `pnpm conformance` (T-P2-026), `pnpm --filter @finly/mobile conformance:device` (T-P2-027), `pnpm --filter @finly/parsers fuzz` (tool from S-P0-10, T-P2-028), `pnpm --filter @finly/mobile fuzz:android` (T-P2-029).
- Unverified integrations in this phase (ECDSA verification on API 24, the posting-app certificate check, the access check on API 24 to 26, Unleash second-approver support, WorkManager and AndroidX test versions, the Kotlin fuzzing tool, OEM settings paths, the staff identity provider) are settled inside their task and stay behind an interface, a default-off flag or a mock until then.
- Realtime delivery of `capture_candidate.updated` starts with the gateway in S-P4-01, and the neutral capture push in S-P4-03. In P2 the outbox events are written, and clients refresh on foreground and after each batch sync through `GET /v1/sync/changes`.

## Slices

| Slice | Title | Tasks | Depends on | Blocked by |
|---|---|---|---|---|
| S-P2-01 | Notification to Review Inbox with the synthetic source | T-P2-001 to T-P2-017 | S-P1-02, S-P1-03 | none |
| S-P2-02 | Template language, both interpreters and the conformance gate | T-P2-018 to T-P2-029 | S-P2-01 | none |
| S-P2-03 | Source registry, signed releases and the minimal admin console | T-P2-030 to T-P2-037, T-P2-077, T-P2-078 | S-P2-02 | none |
| S-P2-04 | Dedupe and enrichment | T-P2-038 to T-P2-049 | S-P2-01, S-P1-07 | GAP-007, GAP-004 (T-P2-049 only) |
| S-P2-05 | Review Inbox, auto-confirm rules and learning | T-P2-050 to T-P2-057, T-P2-079 | S-P2-04, S-P1-08 | GAP-006, GAP-004 (T-P2-056 only) |
| S-P2-06 | Android capture onboarding and listener health | T-P2-058 to T-P2-064 | S-P2-01, S-P2-03, S-P1-09 | none |
| S-P2-07 | Transparency and control | T-P2-065 to T-P2-068 | S-P2-01 | none |
| S-P2-08 | First real sources | T-P2-069 to T-P2-076 | S-P2-02, S-P2-03 | GAP-045 (T-P2-071 to T-P2-076, the only tasks that need real samples; T-P2-069 and T-P2-070 are built behind a default-off flag), GAP-010 (T-P2-073 to T-P2-076) |
| Checkpoint | Checkpoint P2 | T-P2-999 | all of the above | none |

```mermaid
flowchart LR
  P1["S-P1-02, S-P1-03"] --> S01["S-P2-01 Notification to inbox"]
  S01 --> S02["S-P2-02 Templates and conformance"]
  S02 --> S03["S-P2-03 Registry and admin"]
  S01 --> S04["S-P2-04 Dedupe and enrichment"]
  P107["S-P1-07"] --> S04
  S04 --> S05["S-P2-05 Review Inbox and rules"]
  P108["S-P1-08"] --> S05
  S01 --> S06["S-P2-06 Onboarding and health"]
  S03 --> S06
  P109["S-P1-09"] --> S06
  S01 --> S07["S-P2-07 Transparency"]
  S02 --> S08["S-P2-08 First real sources"]
  S03 --> S08
  classDef blocked stroke-dasharray: 5 5
  class S08 blocked
```

Task dependencies add cross-slice edges that the plan does not draw: the admin merchant screens (T-P2-045) need staff sign-in from S-P2-03, and donated samples (S-P2-08) reuse the consent API from S-P2-01.

## Gaps, decisions and questions that touch P2

| Gap | Tasks | Meanwhile |
|---|---|---|
| GAP-045 Real samples | T-P2-071 to T-P2-076; T-P2-069, T-P2-070 (decision only) | Synthetic `demo_bank` only; real sources stay off; the donation flow is built on option A behind `capture.sample_donation` (off) until product confirms it |
| GAP-027 Authoritative bank codes | T-P2-077 | Codes stay "unverified"; staff mark a code verified only once product accepts option B |
| GAP-016 F20 admin console | T-P2-077, T-P2-078 | Only the registry tools and the §0.5 marking (ADR-051) |
| GAP-010 §17 priority | T-P2-073 to T-P2-076 | No source order; `capture_sources.priority` stays empty |
| GAP-006 AI fallback | T-P2-056 | Route reserved behind `capture.ai_fallback` (off); quick-fill is the path |
| GAP-007 Classifier and directory source | T-P2-049 | `CategoryClassifier` fixture mock from T-P1-079; directory holds DEMO and staff rows only |
| GAP-004 ML models | T-P2-049, T-P2-056 | Fixture mocks (ADR-032) |
| GAP-009 §12 targets | T-P2-017, T-P2-064 | Only F1's 5 seconds; no listener battery or memory budget |
| GAP-040, GAP-041 Store accounts and developer verification | T-P2-017 | No Play track build in P2; development builds are installed from a file |

**Changes to other documents made by P2 tasks** (each recorded in the task that makes it):

| Change | Document | Task |
|---|---|---|
| Disclosure screen and consent API built in S-P2-01, not S-P2-06, because the first slice must request Notification Access | `tasks/plan.md` S-P2-01 and S-P2-06 | T-P2-010 |
| `staff_accounts` created with the registry tables in S-P2-01, because releases reference a staff member; staff sign-in stays in S-P2-03 | `tasks/plan.md` S-P2-01 | T-P2-002 |
| Capture credential lifetime 7 days, reissued at every app start (M-040) | API 1.2 | T-P2-011 |
| `raw_text_enc` may be cleared; an unsynced candidate is never deleted by the raw-text expiry or "Hapus data mentah" | DATA_MODEL 6.4 | T-P2-008 |
| API 24 ECDSA result; verification in native code on Android | ADR-025 amendment | T-P2-006 |
| Unknown-format setting per source, default `drop` until staff set it | ADR-063 amendment | T-P2-018 |
| Nested unbounded quantifiers banned; the time-budget value | ADR-026 amendment | T-P2-019 |
| Template author, release requester and approver, approve and confirmation routes | DATA_MODEL 3.4, API 2.3.8, ADR-065 amendment | T-P2-032, T-P2-033, T-P2-034 |
| Certificate digest mechanism, or M-037 dropped | ADR-062 amendment, THREAT_MODEL 9.1 | T-P2-035 |
| Canonical candidate of a merge; `merged → pending_review` for undoing an automatic merge | ADR-027 amendment, DATA_MODEL 3.9 | T-P2-039 |
| Transfer matching window; low-confidence threshold | new ADRs | T-P2-042, T-P2-046 |
| Kotlin fuzzing tool | ADR-067 amendment | T-P2-029 |
| Each code's verified date needs its source (CHECKs); the `account_number_rule` schema, with its source and date | DATA_MODEL 3.3 | T-P2-077 |
| Integration catalogue and `GET /admin/v1/integrations` | API 2.3.8, ARCHITECTURE F20 row, ADR-051 amendment | T-P2-078 |
| Bank registry, integration status and rule management added to S-P2-03 and S-P2-05; the donation flow in S-P2-08 built behind a flag instead of blocked | `tasks/plan.md` S-P2-03, S-P2-05, S-P2-08 | T-P2-077, T-P2-078, T-P2-079, T-P2-069 |
| `capture.sample_donation` flag (off); `donateTemplateSample` marked `flag` | API 1.12, 2.3 | T-P2-069 |

**Questions raised by this task list**, to be added to OPEN_QUESTIONS.md under the next free GAP ids:

- **Q-1 MISSING REQUIREMENT: where real donated samples live.** ADR-026 puts the corpus in `packages/parsers/corpus`, one file per sample, in git. Donated samples are personal data kept "until consent is withdrawn" (DATA_MODEL `template_samples`), and git history cannot forget a withdrawn sample. Options: **A.** Real samples live only in a private, encrypted, access-controlled store in ap-southeast-3 that CI reads for `pnpm conformance`; withdrawal deletes them; git holds synthetic samples only. **B.** Commit redacted real samples to git, and say in the consent text that withdrawal cannot remove them from history. **C.** As A, and also commit expected outputs and hashes so reports are reproducible without the inputs. Recommendation: A. Owner: product with counsel (GAP-035). Applied as the engineering default in T-P2-022 and T-P2-070.
- **Q-2 CONFLICT (if the spike confirms it): self-test before the notification permission.** F9 step 6 posts a local notification for the self-test, and step 7 asks for the notification permission afterwards. If Android 13 and later need the runtime permission to post it (not in VERIFIED_FACTS; checked in T-P2-062), the order cannot work as written. Options: **A.** Ask for the permission inside step 6, right before the self-test, after a screen that explains it; step 7 is skipped when already granted. **B.** Run the self-test after step 7. **C.** Without the permission, skip the visible self-test and rely on the listener's connected state. Recommendation: A, which keeps the request in context. Owner: product. Applied as the default in T-P2-062 and T-P2-063.

---

## S-P2-01 Notification to Review Inbox with the synthetic source

### T-P2-001 · Template schema core and the synthetic demo_bank template (S)

- **Slice:** S-P2-01 · **Size:** S
- **Spec:** F1.2, F1.5, §0.10; ADR-026; DATA_MODEL 7.2.
- **Depends on:** S-P0-01, S-P0-03.
- **Status:** todo
- **Goal:** The first part of the template schema, the corpus sample format, and the synthetic `demo_bank` template and samples that drive every P2 test until real samples exist.
- **Acceptance criteria:**
  - A zod schema in `packages/parsers`, exported as JSON Schema for the Kotlin tests, covers what the interpreter core needs: `template_id` (`<source_code>.<channel>.<name>`), `source_code`, `channel`, `semver`, `min_interpreter_version`, a package match condition, extract rules as regular expressions with named groups, the `amount_id` normalizer and the direction map (ADR-026). T-P2-018 extends it without changing these fields.
  - The corpus sample schema holds input, expected candidate, consent reference, redaction note and synthetic flag (ADR-026), plus source, channel and, for redacted samples, the Android version.
  - `demo_bank` synthetic templates and samples cover a debit, a credit, an own-account transfer pair between two DEMO account hints with a fee, an OTP-redacted partial input and an unknown format. Every text is labelled DEMO and imitates no real bank's wording.
  - Unit tests validate every template and sample against the schemas.
- **Verification:** `pnpm turbo run test --filter=@finly/parsers`; `pnpm verify:affected`.
- **Notes:** Synthetic samples test the machinery and never count as verification (ADR-026). The JSON Schema is a build and test input of the Kotlin module only (ARCHITECTURE 2.2).

### T-P2-002 · Registry and staff tables with the DEMO source (M)

- **Slice:** S-P2-01 · **Size:** M
- **Spec:** F1.1, §0.5, §0.10; DATA_MODEL 3.4 (`capture_sources`, `source_identifiers`, `parser_templates`, `source_registry_releases`), 3.8 (`staff_accounts`), 1.12, 7.2; ADR-025, ADR-057.
- **Depends on:** T-P2-001, S-P0-05, S-P1-01.
- **Status:** todo
- **Goal:** The source-registry and staff tables with their constraints and policies, and the seeded synthetic source.
- **Acceptance criteria:**
  - Migrations create the five tables with the DATA_MODEL columns, CHECKs and triggers, including `source_identifiers_verified_evidence_check`, the nullable `signing_cert_sha256`, `parser_templates_approval_check` and append-only `source_registry_releases`.
  - `test:rls` runs every policy as each of the five roles: users read reference rows only; only `finly_admin_rw` writes registry rows; `finly_app` writes none.
  - Trigger tests: approving a template with `is_synthetic_only = true`, or without a passing `corpus_report`, raises.
  - `db:seed` (local and dev only) adds the DEMO source `demo_bank` (status `active`), `android_package` identifiers for the Finly-owned debug poster apps of T-P2-016 (ids fixed here, left `unverified`), the synthetic templates of T-P2-001 (`is_synthetic_only = true`, status `draft`) and two DEMO staff accounts with role `parser_ops`.
- **Verification:** db gate; `pnpm --filter @finly/db db:seed`; `pnpm verify:affected`.
- **Notes:** M-044. No real bank identifier is seeded here; the verified packages are loaded as reference data in T-P2-031. The poster apps are Finly's own test packages, not guesses of any third-party identifier.

### T-P2-003 · Capture and consent tables (M)

- **Slice:** S-P2-01 · **Size:** M
- **Spec:** F1.5, F1.6, F1.10, F9 step 6; DATA_MODEL 3.1 (`consent_records`), 3.4 (`capture_events`, `parsed_candidates`, `capture_links`, `capture_channel_states`), 1.12, 7.1; ADR-064.
- **Depends on:** S-P1-01, S-P1-02.
- **Status:** todo
- **Goal:** Tables for consent, capture events, parsed candidates and provenance, readable only by their owner.
- **Acceptance criteria:**
  - Columns and checks as DATA_MODEL defines them: UNIQUE (`owner_user_id`, `client_capture_id`); `capture_events.channel` includes `android_share` and `web_upload` and excludes `sms` (ADR-064, ADR-052); `parsed_candidates_complete_check` and the trigger `parsed_candidates_parser_kind_immutable_check`; `consent_records_withdraw_only_check` and the partial UNIQUE on active consents; `capture_links` append-only except the one-time `unlinked_at`; `capture_channel_states` UNIQUE with NULLS NOT DISTINCT.
  - `parsed_candidates.fingerprint_hmac` is nullable for now; its "NN when known" check comes with T-P2-039 (DATA_MODEL 7.1, expand then contract). Foreign keys to tables created later (`dedupe_groups`, `auto_confirm_rules`, bill and settlement tables) are added by the tasks that create them.
  - Enum CHECKs are generated from the zod enums in `packages/validation`.
  - `test:rls`: a user reads and writes only their own rows; `finly_worker` writes with `app.user_id` set; staff roles have no grant (API 5.2 note a).
  - `test:invariants` covers append-only `capture_links` and the consent update rule.
- **Verification:** db gate; `pnpm verify:affected`.
- **Notes:** M-033, M-047: Android captures never fill `raw_payload_enc` (ADR-024).

### T-P2-004 · Registry bundle, signing and `GET /v1/registry/current` (M)

- **Slice:** S-P2-01 · **Size:** M
- **Spec:** F1.1 ("Server-managed, versioned, signed and cached on the device"); ARCHITECTURE 3.6 (source registry mock); API `getRegistryRelease`, `getClientConfig`, 1.11, 1.12; ADR-025, ADR-048, ADR-056, ADR-062.
- **Depends on:** T-P2-002, S-P0-06, S-P0-09, S-P1-01.
- **Status:** todo
- **Goal:** Build, sign and serve registry releases, with the synthetic DEMO source present only in local and dev.
- **Acceptance criteria:**
  - A bundle builder in `packages/backend` writes deterministic canonical JSON: verified identifiers (with `signing_cert_sha256` when set), approved templates and each source's settings. In local and dev only it adds DEMO sources, their poster identifiers and synthetic templates, each marked `synthetic: true`; it refuses synthetic content when `FINLY_APP_ENV` is `staging` or `production`.
  - The `Kms` interface gains ECDSA P-256 `sign` and `getPublicKey`; the file mock signs with the local test key (ADR-056). The signature covers the exact bundle bytes, and `release_no` strictly increases.
  - `pnpm --filter @finly/api registry:dev-release` (local and dev only, refuses elsewhere like `db:seed`) stores the bundle in the object store and a `source_registry_releases` row published by a DEMO staff account.
  - `GET /v1/registry/current` returns `RegistryReleaseBundle` with `ETag` and `304`. `GET /v1/config` returns `registryReleaseNo` and the evaluated `capture.template.<template_id>` flags for templates in the current release, compiled default off.
  - The local Unleash seed enables the `demo_bank` template flags for DEMO users only.
  - Tests: the signature verifies with the public key; changing one byte fails; the same inputs give the same bytes; `test:authz` rows (any signed-in user; capture, guest and staff credentials refused).
- **Verification:** api suites; contract gate; `pnpm turbo run test --filter=@finly/backend`; `pnpm verify:affected`.
- **Notes:** M-043, M-044. This CLI is the only path by which a synthetic template reaches a phone, and release builds reject it (T-P2-006). Two-person, admin-published releases arrive in T-P2-033.

### T-P2-005 · notification-capture module and config plugin (M)

- **Slice:** S-P2-01 · **Size:** M
- **Spec:** §3.2 (allowlist inside the listener; no AccessibilityService; SMS out of the default build), F1.3; ARCHITECTURE 2.1, 2.2; ADR-024, ADR-052, ADR-062; facts MOB-11, android-open-installed-app, STORE-01, `pkg-*`, flip-android-package; M-036, M-072.
- **Depends on:** S-P0-08.
- **Status:** todo
- **Goal:** The local Expo module and config plugin that declare the listener and a `<queries>` list generated from the package list compiled into the build.
- **Acceptance criteria:**
  - A local module in `apps/mobile/modules/notification-capture` with the stable Modules DSL and its own `build.gradle`; no inline modules (fact MOB-11).
  - The config plugin adds the NotificationListenerService, protected by the system bind permission, and `<queries>` entries from one compiled package list: in release variants exactly the 20 verified packages (facts `pkg-*` and flip-android-package, matched case-sensitively), and in debug variants also the poster app ids from T-P2-002.
  - No QUERY_ALL_PACKAGES, SMS, accessibility, contacts or phone-number permission appears (ADR-052).
  - `check:android-manifest` also fails when the release `<queries>` list differs from the compiled release list or contains a poster app id.
  - `pnpm --filter @finly/mobile test:android` runs the module's JVM tests.
  - `pnpm --filter @finly/mobile test:android:device` runs Gradle `connectedDebugAndroidTest` on a CI emulator with one smoke instrumentation test of the module; later tasks add cases.
  - A development build from EAS installs and starts on an emulator.
- **Verification:** `pnpm --filter @finly/mobile check:android-manifest`; `pnpm --filter @finly/mobile test:android`; `pnpm --filter @finly/mobile test:android:device`; `eas build --profile development --platform android`; `pnpm verify:affected`.
- **Notes:** M-036: a new package needs an app release. WorkManager and AndroidX test versions are not in VERIFIED_FACTS: pin them at build time and justify them in the PR (ADR-003). The module is pure Kotlin with no `.so` file, so `check:16kb` is unaffected.

### T-P2-006 · Registry verification on the phone (M)

- **Slice:** S-P2-01 · **Size:** M
- **Spec:** F1.1; ADR-025, ADR-062, ADR-066; M-043.
- **Depends on:** T-P2-004, T-P2-005.
- **Status:** todo
- **Goal:** The phone accepts only authentic, newer registry releases, when installing them and again each time the listener loads them.
- **Acceptance criteria:**
  - Spike: `SHA256withECDSA` verification of a signature from the KMS mock works on the API 24 emulator image and the newest image, including the signature encoding; the result is recorded as an ADR-025 amendment (ADR-025: "verification on API 24 is unverified and confirmed in the P2 spike").
  - A Kotlin verifier checks the signature against a pinned public-key list per EAS profile (key id in the bundle, rotation by list), requires `release_no` above the installed one, and keeps the last good release on any failure. Development builds pin the local test key and the dev environment key; staging and production keys are added in S-P8-01.
  - Release variants reject any bundle containing `synthetic: true` entries.
  - The app fetches `/v1/registry/current` with `ETag` on start and on foreground and installs it through the module's verifier. The listener verifies its persisted copy again every time it loads it, without JavaScript.
  - The module receives the enabled template ids from `/v1/config` and persists them; a template outside that set never runs.
  - Tests with tampered, re-signed (unknown key), rolled-back and removed-key bundles: each is rejected and the last good release stays.
- **Verification:** `pnpm --filter @finly/mobile test:android`; `pnpm --filter @finly/mobile test:android:device`; `pnpm --filter @finly/mobile test`; `pnpm verify:affected`.
- **Notes:** The registry keys are the only pinned trust anchor (ADR-066). Both checks run in native code, on two separate paths (install and load), which meets M-043 without a new JavaScript crypto dependency (§0.7). iOS gets its verifier when it first uses templates (S-P3-04).

### T-P2-007 · Kotlin interpreter core (M)

- **Slice:** S-P2-01 · **Size:** M
- **Spec:** F1.2, F1.5, §3.2 ("parsers must tolerate missing fields"); ADR-026; M-041, M-042; fact android-11-sensitive-notifications.
- **Depends on:** T-P2-001, T-P2-005.
- **Status:** todo
- **Goal:** Parse allowlisted text on the phone into a bounded ParsedCandidate with the core template features.
- **Acceptance criteria:**
  - Pure Kotlin with no Android dependency, so it runs on the JVM and on the phone, using `java.util.regex`; a template outside the restricted dialect is rejected at load.
  - Package match, named-group extraction, `amount_id` for the F1.2 forms, the direction map and the last-4 account hint; per-field confidence (0 to 10000 bps) and provenance (rule id); sen kept as printed (ADR-007).
  - Input over 4 KB is not parsed and becomes an unknown format.
  - Redacted (OTP-hidden) input yields a partial candidate with `isRedactedInput`; missing fields stay absent, never guessed.
  - Output fits the bounded candidate schema: amount digits, reference character set, capped name lengths (M-041).
  - A template whose `min_interpreter_version` is above the module's version is skipped.
  - JVM tests give the expected candidate for every `demo_bank` sample.
- **Verification:** `pnpm --filter @finly/mobile test:android`; `pnpm verify:affected`.
- **Notes:** T-P2-024 completes the interpreter; T-P2-026 proves it identical to TypeScript.

### T-P2-008 · Encrypted capture queue (M)

- **Slice:** S-P2-01 · **Size:** M
- **Spec:** F1.3 ("write to an encrypted local queue"), F1.10; DATA_MODEL 6.4, 1.11, 7.1, 7.3; ADR-024; M-039.
- **Depends on:** T-P2-005, S-P1-01, S-P1-04.
- **Status:** todo
- **Goal:** Keep candidates and raw text on the phone encrypted, expire raw text, and never lose an unsent capture.
- **Acceptance criteria:**
  - `capture_queue.db` with the DATA_MODEL 6.4 columns and a versioned schema; migrations keep queued rows (tested from every released schema version).
  - `candidate_enc` and `raw_text_enc` are AES-GCM under an Android Keystore key; a test finds no plaintext in the file.
  - UNIQUE (`package_name`, `notification_key_hash`, `content_hash`).
  - Raw text expires 7 days after capture by default (remote config): expiry clears the raw text, and a row is deleted only once its candidate has synced and its raw text is gone. DATA_MODEL 6.4 is amended so `raw_text_enc` may be cleared.
  - Sign-out and account switch delete the file and its Keystore key (hook into the P1 sign-out wipe).
  - The file is excluded from OS backups with the mechanism chosen in T-P1-048 (unverified until that task).
  - Fake-clock tests for expiry; a device test for the backup exclusion.
- **Verification:** `pnpm --filter @finly/mobile test:android`; `pnpm --filter @finly/mobile test:android:device`; `pnpm verify:affected`.
- **Notes:** M-039. Clearing raw text instead of deleting unsynced rows keeps F1.3 and §0.7 data-loss protection.

### T-P2-009 · Listener with the allowlist-first check (M)

- **Slice:** S-P2-01 · **Size:** M
- **Spec:** §3.2 ("Filter by an allowlist of verified bank and e-wallet package names inside the listener. Drop everything else in memory; never log or store it."), F1.2, F1.3; ADR-024, ADR-062, ADR-063; M-035, M-036; fact android-11-sensitive-notifications.
- **Depends on:** T-P2-006, T-P2-007, T-P2-008.
- **Status:** todo
- **Goal:** Turn an allowlisted notification into a queued candidate with minimal work, and drop everything else before it is read.
- **Acceptance criteria:**
  - `onNotificationPosted` compares the posting package with the in-memory allowlist (verified registry identifiers intersected with the compiled list) first, and for any other package returns before reading another field, without logging.
  - For an allowlisted package it reads the title and text, runs the enabled templates for that package, applies the source's unknown-format setting (T-P2-018; `demo_bank` queues), writes one queue row, emits a module event when the app process is alive, and enqueues unique WorkManager work. No network call and no JavaScript on this path.
  - Without an installed verified registry the allowlist is empty.
  - Unit test: a registry that adds a package absent from the compiled list does not widen the allowlist (M-036).
  - A build check in `test:android` fails if the listener sources call a logging API.
- **Verification:** `pnpm --filter @finly/mobile test:android`; `pnpm --filter @finly/mobile test:android:device`; `pnpm verify:affected`.
- **Notes:** Android 17 introduces RAM-based memory limits (fact android-11-sensitive-notifications): keep the listener lean. OTP and promotion drop rules arrive in T-P2-025.

### T-P2-010 · Consent API and the capture disclosure (M)

- **Slice:** S-P2-01 · **Size:** M
- **Spec:** §3.2 ("Show a prominent in-app disclosure and get consent before sending the user to the system Notification Access screen"), F9 step 6; API `listConsents`, `grantConsent`; DATA_MODEL `consent_records`; ADR-024; M-091; facts android-12-play-prominent-disclosure, android-10-nls-lowram-rebind.
- **Depends on:** T-P2-003, T-P2-005.
- **Status:** todo
- **Goal:** An explicit "Setuju" for notification capture on a prominent in-app disclosure, immediately followed by Notification Access.
- **Acceptance criteria:**
  - `GET /v1/me/consents` and `POST /v1/me/consents` (purpose, disclosure version, surface, device) with `Idempotency-Key`; `test:authz` rows.
  - The disclosure uses Play's recommended form ("[This app] collects/transmits/syncs/stores [type of data] to enable ["feature"], [in what scenario]") in `id` and `en`, and is reached from Pengaturan until T-P2-063 adds it to the first run. Only "Setuju" records consent; back, home or tapping away records nothing.
  - After "Setuju" the app opens Notification Access at once: the detail screen from API 30, the list screen below (fact android-10-nls-lowram-rebind).
  - A new disclosure version needs a new consent.
  - Mobile E2E: a consent row after "Setuju", none after back.
- **Verification:** api suites; contract gate; `pnpm --filter @finly/mobile test:e2e`; `pnpm verify:affected`.
- **Notes:** Moved forward from S-P2-06 (see "Changes to other documents"). Engineering drafts the wording; product approves it before any build leaves the team.

### T-P2-011 · Scoped capture credential (M)

- **Slice:** S-P2-01 · **Size:** M
- **Spec:** F1.3; API 1.2, `issueCaptureCredential`; ARCHITECTURE 5.2; ADR-063; M-015, M-040.
- **Depends on:** T-P2-008, T-P2-010.
- **Status:** todo
- **Goal:** A credential that lets the module upload captures for its own device and nothing else.
- **Acceptance criteria:**
  - `POST /v1/devices/{deviceId}/capture-credential`: owner only, Android device, active `notification_capture` consent; returns a JWS with `aud=finly-capture`, `scope=captures.batch`, `sid` and `did`.
  - Lifetime 7 days (engineering default in remote config, M-040), reissued at every app start; the API 1.2 row is updated from "until its session ends".
  - Accepted only on `POST /v1/captures:batch` and `PUT /v1/devices/{deviceId}/listener-health` for the device in `did`; each request checks the session, so sign-out, device revocation, the PIN lockout and deletion stop it.
  - The module keeps it Keystore-encrypted and reads it at upload time; it never appears in WorkManager input data or logs.
  - `test:authz`: the credential on any other route gets 401; after session revocation or expiry, 401; issuance without active consent, 403.
- **Verification:** api suites; contract gate; `pnpm --filter @finly/mobile test:android`; `pnpm verify:affected`.
- **Notes:** A copied credential only adds proposals to its owner's Review Inbox (THREAT_MODEL 4.2). The listener-health row for another device is added in T-P2-058.

### T-P2-012 · `POST /v1/captures:batch` (M)

- **Slice:** S-P2-01 · **Size:** M
- **Spec:** F1.3, F1.5; API `uploadCaptureBatch`, 1.4, 1.8 (`capture-batch`); ARCHITECTURE 5.12; ADR-016, ADR-060, ADR-063; M-040, M-041, M-044, M-047.
- **Depends on:** T-P2-003, T-P2-004, T-P2-011, S-P0-07.
- **Status:** todo
- **Goal:** Accept structured candidates from the phone exactly once and queue them for enrichment.
- **Acceptance criteria:**
  - zod validation of `CaptureBatchRequest` (at most 100 items) and each bounded `CandidateInput` (M-041); `sourcePackage` must be a verified `android_package` identifier of an active source, or a DEMO poster package for a DEMO user in local and dev; no field carries raw text.
  - `Idempotency-Key` on the request and `clientCaptureId` per item: a retry replays; a repeated client id returns `duplicate`; each item is `accepted`, `duplicate` or `rejected` with a code.
  - One transaction writes `capture_events` (channel `android_notification`, `is_parsed_on_device`), `parsed_candidates`, `capture_channel_states.last_captured_at`, `change_feed` rows and an outbox event for `capture-enrich` carrying ids only.
  - Kill switch on the server: an item from a template whose flag is off for this user, or from a synthetic-only template for a user who is not DEMO, is stored as `unparsed` and its candidate discarded ("a killed template turns its notifications into unparsed items for quick-fill, never into guesses", ARCHITECTURE 5.12).
  - Withdrawn consent returns 403; the `capture-batch` limit (100 items per request, 60 requests per hour per device, engineering defaults) returns 429.
  - `test:scrub`: no candidate field or amount reaches logs, traces or error bodies.
- **Verification:** api suites; contract gate; `pnpm turbo run test:scrub`; `pnpm verify:affected`.
- **Notes:** The fingerprint is added at insert by T-P2-039.

### T-P2-013 · WorkManager batch sync (M)

- **Slice:** S-P2-01 · **Size:** M
- **Spec:** F1.3 ("syncs in batches through WorkManager with network constraints"); F10 acceptance ("Retrying a sync after a network failure never duplicates a transaction"); DATA_MODEL 6.4; ADR-024, ADR-063; M-040.
- **Depends on:** T-P2-009, T-P2-011, T-P2-012.
- **Status:** todo
- **Goal:** Upload queued candidates in batches when the network allows, each exactly once.
- **Acceptance criteria:**
  - Unique work with a network constraint sends batches of at most 100 unsent rows, candidate fields only; the uploader never reads raw text.
  - One `Idempotency-Key` per batch, reused on retry; per-item results set `synced`, and failed rows retry with backoff; nothing is dropped.
  - With an expired or missing credential, rows wait until the app issues a new one.
  - The app can request an expedited run when it comes to the foreground.
  - JVM test with a fake API: a lost response followed by a retry creates one server event. Device test: captures made offline arrive once after reconnecting.
- **Verification:** `pnpm --filter @finly/mobile test:android`; `pnpm --filter @finly/mobile test:android:device`; `pnpm --filter @finly/api test:integration`; `pnpm verify:affected`.

### T-P2-014 · Minimal enrichment, candidate list and confirm (M)

- **Slice:** S-P2-01 · **Size:** M
- **Spec:** F1.8 (confirm), F10 provenance ("Dari notifikasi BCA, 28 Sep 19:42"); API `listCandidates`, `getCandidate`, `confirmCandidate`; DATA_MODEL 3.9 (capture candidate), 5.3; ADR-008, ADR-019.
- **Depends on:** T-P2-012, S-P1-02, S-P1-03.
- **Status:** todo
- **Goal:** An uploaded candidate is reviewable and confirms into one balanced posted entry.
- **Acceptance criteria:**
  - The `capture-enrich` handler, idempotent on the outbox event id, leaves the candidate `pending_review` with its `needs` (`account_mapping`, `category`, `amount`, `direction`), and writes `change_feed` rows and a `capture_candidate.updated` outbox event.
  - `GET /v1/capture-candidates` (filters status, channel, sourceCode; order occurred_at desc, id desc; cursor) and `GET /v1/capture-candidates/{candidateId}`.
  - `POST /v1/capture-candidates/{candidateId}/confirm` with `ledgerAccountId`, `categoryId` and optional edits posts one balanced entry (source `android_notification`) through `postEntries()`, adds a `capture_links` row `created` and sets `confirmed` by compare-and-set; a replay returns the stored response; confirming again returns `409 invalid_state`.
  - Candidates reach the phone through `GET /v1/sync/changes` (local `review_candidates`).
  - `TransactionDetail.provenance` shows channel, source display name and time in the F10 format.
  - The T-P1-024 generator adds confirmed captures; balances still equal counted lines (F10 acceptance).
  - `test:authz`: another user's candidate returns 404.
- **Verification:** api suites; contract gate; `pnpm turbo run test --filter=@finly/worker --filter=@finly/backend`; `pnpm --filter @finly/db test:invariants`; `pnpm verify:affected`.
- **Notes:** Account mapping, dedupe, transfers and prediction come in S-P2-04.

### T-P2-015 · Review Inbox on Android, first version (M)

- **Slice:** S-P2-01 · **Size:** M
- **Spec:** F1 acceptance ("a supported notification produces a correct pending transaction within 5 seconds"), F1.4 (raw text on the device), F1.8; DATA_MODEL 6.1, 6.2.
- **Depends on:** T-P2-009, T-P2-013, T-P2-014.
- **Status:** todo
- **Goal:** Each captured notification shows on the phone as a pending item and can be confirmed.
- **Acceptance criteria:**
  - The Review Inbox merges queue items not yet synced (read from the module) with server candidates, keyed by client capture id, so one capture shows once.
  - A module event adds the item without a manual refresh; if the app was not running, the item is there when it opens.
  - Confirm asks for account and category and queues the call in the outbox when offline; a confirm for a capture not yet uploaded waits for the upload, then posts exactly once.
  - Raw text is read from the module for display only and never written to the SQLCipher database, Zustand `persist`, analytics or Sentry (DATA_MODEL 6.1).
  - Copy in `id` and `en`; screen-reader labels.
  - JS unit tests and a mobile E2E with the module mocked.
- **Verification:** `pnpm --filter @finly/mobile test`; `pnpm --filter @finly/mobile test:e2e`; `pnpm verify:affected`.
- **Notes:** The screen is shared; on iOS it shows server candidates only, which P3's channels produce.

### T-P2-016 · Allowlist instrumentation test and poster apps (M)

- **Slice:** S-P2-01 · **Size:** M
- **Spec:** F1 acceptance ("Notifications from apps outside the allowlist are never persisted, logged or transmitted (instrumentation test plus code review)"); THREAT_MODEL 8.2; M-035, M-039.
- **Depends on:** T-P2-009, T-P2-013.
- **Status:** todo
- **Goal:** Prove on a device that nothing from a non-allowlisted app is kept, logged or sent.
- **Acceptance criteria:**
  - Debug-only poster test apps with the ids from T-P2-002: `sentinel` (not allowlisted), `demobank` (allowlisted in debug through the DEMO registry), and a copy of `demobank` signed with another key for T-P2-036.
  - Adds the sentinel allowlist suite to `pnpm --filter @finly/mobile test:android:device`: it posts sentinel notifications, including one titled like a bank, and asserts the sentinel string never appears in `capture_queue.db`, the SQLCipher database, app files, shared preferences, the app's logcat output, WorkManager work or requests seen by a local mock API.
  - A `demobank` notification flows through; its raw text is gone after the expiry (fake clock) and after sign-out.
  - Emulator matrix: a low-RAM API 29 profile and Android 15, 16 and 17 images where the emulator offers them.
  - A listener code-review checklist ships with the module, and the PR template requires it for changes under the module.
- **Verification:** `pnpm --filter @finly/mobile test:android:device`; `pnpm verify:affected`.
- **Notes:** Later tasks add their cases to this suite: OTP drop (T-P2-025), re-signed package (T-P2-036), self-test (T-P2-062), pause (T-P2-066), consent withdrawal (T-P2-068).

### T-P2-017 · Device test: pending entry within 5 seconds (S)

- **Slice:** S-P2-01 · **Size:** S
- **Spec:** F1 acceptance ("On Android with the app in the background, a supported notification produces a correct pending transaction within 5 seconds"); plan P2 checkpoint step 1; fact android-21-developer-verification-indonesia.
- **Depends on:** T-P2-015, T-P2-016.
- **Status:** todo
- **Goal:** Show the first slice working on a physical phone.
- **Acceptance criteria:**
  - `pnpm --filter @finly/mobile demo:replay` sends a `demo_bank` corpus sample to the `demobank` poster over adb.
  - On a physical Android device with the app in the background, every replay in the run produces a queue row within 5 seconds of the notification's post time; opening the Review Inbox shows it with the correct amount, direction and account hint; confirming posts one balanced entry that appears on the phone and in the web transaction list.
  - Timings, device model and Android version are recorded in `docs/PROGRESS.md`.
  - The runbook records the tester's steps per device: a development build installed from a file meets Restricted Settings when Notification Access is granted (fact android-21-developer-verification-indonesia).
- **Verification:** `eas build --profile development --platform android`; `pnpm --filter @finly/mobile demo:replay`; `pnpm --filter @finly/mobile test:android:device`.
- **Notes:** No Play track build in P2; capture for real users depends on Play distribution (GAP-040, GAP-041). The reference phone is GAP-009.

---

## S-P2-02 Template language, both interpreters and the conformance gate

### T-P2-018 · Full template and registry bundle schemas (S)

- **Slice:** S-P2-02 · **Size:** S
- **Spec:** F1.1, F1.2, F1.4; ADR-025, ADR-026, ADR-063.
- **Depends on:** T-P2-001, T-P2-004.
- **Status:** todo
- **Goal:** Complete the template schema and define the registry bundle schema.
- **Acceptance criteria:**
  - The template schema adds match conditions (package, sender domain, title or subject regex, contains), several extract rules, per-field normalizers from the fixed versioned set (`amount_id`, `date_id`, direction and channel-type maps, last-4 account hint, reference) and all five channels (`android_notification`, `email`, `share_text`, `import_csv`, `import_pdf`).
  - The bundle schema holds sources with display name, identifiers (optional certificate digest), templates, an unknown-format setting (`queue` or `drop`) and ignore rules in the restricted dialect (ADR-063).
  - The unknown-format setting is `drop` until staff set it for a source; `demo_bank` uses `queue`. Recorded as an ADR-063 amendment.
  - The JSON Schema export for Kotlin is regenerated; a change is additive or raises `min_interpreter_version`.
- **Verification:** `pnpm turbo run test --filter=@finly/parsers --filter=@finly/backend`; `pnpm verify:affected`.
- **Notes:** The `drop` default follows ADR-025 ("An allowlisted package produces nothing until a template for it is enabled"); once a source is set to `queue`, every unmatched text that is not OTP-shaped or promotional reaches the Review Inbox as F1.4 asks (M-038).

### T-P2-019 · Regex dialect checker, input cap, time budget and `templates:check` (M)

- **Slice:** S-P2-02 · **Size:** M
- **Spec:** F1.2; ADR-026; M-042; THREAT_MODEL 8.6.
- **Depends on:** T-P2-018.
- **Status:** todo
- **Goal:** Templates cannot use constructs that differ between JavaScript and Java or that backtrack badly.
- **Acceptance criteria:**
  - The checker rejects lookaround, backreferences, atomic and possessive groups, flags other than `i` and `m`, group names outside `[a-zA-Z][a-zA-Z0-9]*`, and nested unbounded quantifiers (ReDoS-prone; ADR-026 amendment).
  - Input over 4 KB is not evaluated; a per-evaluation time budget stops the remaining rules and yields an unknown format. The budget value is recorded in the ADR-026 amendment.
  - `pnpm --filter @finly/parsers templates:check` validates every template, registry fixture and corpus file against the schemas and the dialect, and runs in CI.
  - Table-driven tests with accepted and rejected patterns.
- **Verification:** `pnpm --filter @finly/parsers templates:check`; `pnpm turbo run test --filter=@finly/parsers`; `pnpm verify:affected`.

### T-P2-020 · Indonesian normalizers in TypeScript (M)

- **Slice:** S-P2-02 · **Size:** M
- **Spec:** F1.2 (amounts "Rp1.250.000,00", "IDR 1,250,000.00" and "Rp 50rb"; months Mei, Agu/Agt, Okt and Des; direction words Debit/Kredit, Transfer ke/dari, Dana masuk, Pembayaran, Top Up and QRIS), F1.5, §5 Money; ADR-006, ADR-007, ADR-011, ADR-026; M-041.
- **Depends on:** T-P2-018, S-P0-03.
- **Status:** todo
- **Goal:** The fixed normalizer set in TypeScript, with shared fixture tables for the Kotlin twin.
- **Acceptance criteria:**
  - `amount_id` parses the F1.2 forms into bigint minor units, keeps sen as printed, and returns no value for an ambiguous separator rather than a guess.
  - `date_id` parses Indonesian month names including the F1.2 forms and resolves local times in the user's timezone (Asia/Jakarta, Asia/Makassar, Asia/Jayapura).
  - The direction map covers the F1.2 words; the channel-type map gives `transfer`, `qris`, `virtual_account`, `debit_card`, `ewallet` and `fee`; the account hint is the last 4 digits; references keep the bounded character set.
  - Table-driven tests from the F1.2 examples, stored as shared fixtures; property tests: never negative, never a fraction of a sen, deterministic.
- **Verification:** `pnpm turbo run test --filter=@finly/parsers`; `pnpm verify:affected`.

### T-P2-021 · TypeScript interpreter (M)

- **Slice:** S-P2-02 · **Size:** M
- **Spec:** F1.2, F1.4, F1.5; ADR-026; M-041, M-042.
- **Depends on:** T-P2-019, T-P2-020.
- **Status:** todo
- **Goal:** The reference interpreter in `packages/parsers`.
- **Acceptance criteria:**
  - Match, extract and normalize into a ParsedCandidate with per-field confidence and provenance (rule id), validated against the bounded candidate schema in `packages/validation`.
  - Redacted input gives a partial candidate with `isRedactedInput`; no match gives an unknown format; an ignore rule drops the text; output is deterministic.
  - Unit tests on the synthetic corpus.
- **Verification:** `pnpm turbo run test --filter=@finly/parsers`; `pnpm verify:affected`.
- **Notes:** The worker uses it for email and share text in P3.

### T-P2-022 · Corpus intake check and synthetic coverage (S)

- **Slice:** S-P2-02 · **Size:** S
- **Spec:** F1 acceptance ("Amount, direction and account are correct for at least 99% of the conformance corpus"), F1.9; ADR-026; GAP-045.
- **Depends on:** T-P2-018, T-P2-019.
- **Status:** todo
- **Goal:** Every corpus sample is valid and traceable, and the synthetic corpus covers the machinery.
- **Acceptance criteria:**
  - The intake check (part of `templates:check`) validates each sample; a non-synthetic sample needs a consent reference and a redaction note; `CS-<source_code>-<channel>-NNNN` ids are unique; synthetic samples belong to DEMO sources only.
  - Synthetic `demo_bank` samples cover every normalizer form, redacted inputs, OTP-shaped and promotional texts, unknown formats, the 4 KB edge and the transfer pair.
  - Git holds synthetic samples only: the check fails on a non-synthetic sample in the repository (Q-1 default A).
- **Verification:** `pnpm --filter @finly/parsers templates:check`; `pnpm verify:affected`.

### T-P2-023 · Kotlin normalizers (M)

- **Slice:** S-P2-02 · **Size:** M
- **Spec:** F1.2, F1.5; ADR-026.
- **Depends on:** T-P2-007, T-P2-020.
- **Status:** todo
- **Goal:** The Kotlin twin of every normalizer.
- **Acceptance criteria:**
  - `amount_id`, `date_id`, the direction and channel-type maps, the account hint and the reference normalizer pass the shared fixture tables of T-P2-020 on the JVM.
  - Money is kept as integer minor units (`Long` bounded to the API's 18 digits, or `BigInteger`), never floating point.
- **Verification:** `pnpm --filter @finly/mobile test:android`; `pnpm verify:affected`.

### T-P2-024 · Kotlin interpreter completed (M)

- **Slice:** S-P2-02 · **Size:** M
- **Spec:** F1.2, F1.4; ADR-026; M-041, M-042.
- **Depends on:** T-P2-019, T-P2-023.
- **Status:** todo
- **Goal:** The Kotlin interpreter supports everything the TypeScript one does.
- **Acceptance criteria:**
  - All match conditions, several extract rules, ignore rules that drop in memory, and the same dialect check as T-P2-019 at template load.
  - The 4 KB cap and the time budget are enforced; the interruption mechanism is chosen here.
  - JVM tests on the synthetic corpus.
- **Verification:** `pnpm --filter @finly/mobile test:android`; `pnpm verify:affected`.

### T-P2-025 · OTP detector and drop rules on both interpreters (M)

- **Slice:** S-P2-02 · **Size:** M
- **Spec:** F1.4, §3.2 ("Newer Android versions can hide sensitive content such as OTPs"), §3.6; ADR-063; M-038; facts android-11-sensitive-notifications, pkg-shopeepay.
- **Depends on:** T-P2-009, T-P2-021, T-P2-024.
- **Status:** todo
- **Goal:** OTP-shaped and promotional texts from allowlisted apps are dropped in memory before queueing.
- **Acceptance criteria:**
  - A shared OTP detector in both interpreters and the per-source ignore rules run after the allowlist check and before queueing; matching text is dropped in memory.
  - Every other unmatched text from a source set to `queue` reaches the Review Inbox as an unknown format (F1.4).
  - Drop decisions are part of the conformance output.
  - Instrumentation case: OTP-shaped and promotional DEMO texts from the `demobank` poster are never queued.
- **Verification:** `pnpm turbo run test --filter=@finly/parsers`; `pnpm --filter @finly/mobile test:android`; `pnpm --filter @finly/mobile test:android:device`; `pnpm verify:affected`.
- **Notes:** Built from synthetic samples until T-P2-071. Risk (ADR-063): a real transaction text that looks like an OTP may be dropped.

### T-P2-026 · `pnpm conformance` (M)

- **Slice:** S-P2-02 · **Size:** M
- **Spec:** §4 packages/parsers ("both must pass one shared conformance corpus"), F1 acceptance (99%); ADR-026; M-041, M-042.
- **Depends on:** T-P2-021, T-P2-022, T-P2-024, T-P2-025.
- **Status:** todo
- **Goal:** One gate proves the interpreters agree and measures accuracy on real samples.
- **Acceptance criteria:**
  - Runs the TypeScript runner (Node) and the Kotlin runner (JVM through Gradle) over the whole corpus and requires identical canonical outputs, drop decisions included, on 100% of samples.
  - Computes amount, direction and account accuracy per source on real samples only, and states "no real samples" when there are none; synthetic samples never count.
  - Writes a `CorpusReport` (API 2.4) per template version with `reportSha256`, ready for `adminAttachCorpusReport`.
  - CI runs it on every PR that touches `packages/parsers` or the module.
- **Verification:** `pnpm conformance`; `pnpm verify:affected`.

### T-P2-027 · Conformance on Android emulators (S)

- **Slice:** S-P2-02 · **Size:** S
- **Spec:** §4 packages/parsers; ADR-026.
- **Depends on:** T-P2-026.
- **Status:** todo
- **Goal:** Prove the Kotlin interpreter gives the same outputs on Android as on the desktop JVM.
- **Acceptance criteria:**
  - The Kotlin runner also runs as an instrumentation test on the API 24 image and the newest image, and its outputs must equal the TypeScript outputs. Whether Android's `java.util.regex` behaves like the desktop JVM's for the restricted dialect is unverified, so this is required, not optional.
  - Runs nightly and on every change under the module.
- **Verification:** `pnpm --filter @finly/mobile conformance:device`; `pnpm conformance`.

### T-P2-028 · TypeScript fuzzing of templates and normalizers (S)

- **Slice:** S-P2-02 · **Size:** S
- **Spec:** THREAT_MODEL 8.4; ADR-067; M-041, M-042.
- **Depends on:** T-P2-021, S-P0-10.
- **Status:** todo
- **Goal:** Malformed input cannot crash or stall the TypeScript parsing path.
- **Acceptance criteria:**
  - Targets: the interpreter, `amount_id`, `date_id`, the template schema and the dialect checker. Properties: no crash, output within the bounded schema, evaluation within the time budget.
  - Short budgets in PRs, longer ones nightly; every crash becomes a synthetic corpus sample.
- **Verification:** `pnpm --filter @finly/parsers fuzz`; `pnpm verify:affected`.

### T-P2-029 · Kotlin fuzzing and differential fuzzing (M)

- **Slice:** S-P2-02 · **Size:** M
- **Spec:** THREAT_MODEL 8.4 ("Kotlin interpreter, differentially against the TypeScript one"); ADR-067.
- **Depends on:** T-P2-026.
- **Status:** todo
- **Goal:** Generated inputs give identical results in both interpreters.
- **Acceptance criteria:**
  - A Kotlin fuzzing tool is chosen and justified (licence, size, maintenance; unverified today) and recorded as an ADR-067 amendment and in the dependency register.
  - Generated inputs and templates run through both interpreters; any difference or crash fails and becomes a synthetic sample.
  - Short budgets in PRs, longer ones nightly.
- **Verification:** `pnpm --filter @finly/mobile fuzz:android`; `pnpm conformance`.

---

## S-P2-03 Source registry, signed releases and the minimal admin console

### T-P2-030 · Staff sign-in on the admin API (M)

- **Slice:** S-P2-03 · **Size:** M
- **Spec:** §4 apps/admin ("staff SSO with MFA"), F20; API 1.2 (staff), 2.3.8 (admin-staff); DATA_MODEL `staff_accounts`, 1.12; ADR-051, ADR-057; M-015, M-016, M-084.
- **Depends on:** T-P2-002, S-P0-06, S-P0-08.
- **Status:** todo
- **Goal:** Staff sign in to the admin console end to end, with roles enforced by the API.
- **Acceptance criteria:**
  - `POST /admin/v1/auth/token` exchanges a mock OIDC ID token that asserts MFA for a staff JWS (`aud=finly-admin`, roles, 15 minutes); a token without the MFA assertion is refused; limit `staff-sign-in`.
  - `GET /admin/v1/me`; `GET` and `POST /admin/v1/staff-accounts` and `PATCH /admin/v1/staff-accounts/{staffId}` for role `admin`.
  - Separate pools for `finly_admin_ro` and `finly_admin_rw`; the repository wrapper sets `app.staff_id` and `app.staff_role` with `SET LOCAL`.
  - A staff token on `/v1` and a user token on `/admin/v1` get 401; `test:authz` rows for every admin route and role.
  - The admin app signs in through the mock OIDC; admin E2E.
- **Verification:** api suites; contract gate; `pnpm --filter @finly/db test:rls`; `pnpm --filter @finly/admin test:e2e`; `pnpm verify:affected`.
- **Notes:** The staff identity provider is unverified and chosen before staging (ADR-051).

### T-P2-031 · Sources and identifiers in the admin console (M)

- **Slice:** S-P2-03 · **Size:** M
- **Spec:** F1.1 ("Collect identifiers from official store listings and real samples, never from guesses"), §0.5 ("mark it "unverified" in the admin console"); API admin capture sources and identifiers; DATA_MODEL 7.2; ADR-025; M-044; facts `pkg-*`, flip-android-package.
- **Depends on:** T-P2-030.
- **Status:** todo
- **Goal:** Staff manage sources and identifiers with evidence, and the verified packages are loaded as reference data.
- **Acceptance criteria:**
  - Screens and routes: list, create (draft; priority empty until GAP-010) and update sources; add identifiers (always `unverified`); verify with evidence (store listing URL, corpus sample id or fact id) and a date; unverify.
  - Every unverified identifier is labelled "unverified".
  - An idempotent reference script that runs in every environment loads the 20 verified packages with their fact ids and Play listing URLs as `verified` identifiers, as data only, with no template. The Gojek app package is not added (unverified).
  - The release checklist re-checks each verified package against its Play listing before each registry release (VERIFIED_FACTS rule for identifiers).
  - Every change writes `audit_logs` (ids and enums only); admin E2E.
- **Verification:** api suites; contract gate; `pnpm --filter @finly/admin test:e2e`; `pnpm verify:affected`.

### T-P2-032 · Templates in the admin console with two-person approval (M)

- **Slice:** S-P2-03 · **Size:** M
- **Spec:** F1.1, F1.2; API admin parser templates; DATA_MODEL `parser_templates`; ADR-026, ADR-065; M-044.
- **Depends on:** T-P2-026, T-P2-031.
- **Status:** todo
- **Goal:** Staff create, report on, approve and retire templates, and no one approves their own.
- **Acceptance criteria:**
  - Create a draft (the server validates it with the `packages/parsers` schema and dialect), view, attach a corpus report from `pnpm conformance`, approve and retire.
  - A migration adds `parser_templates.author_staff_id` and a CHECK that the approver differs from the author; DATA_MODEL 3.4 is updated.
  - Approval by the author is refused with a stable problem code; a synthetic-only template or one without a passing real-sample report is refused by the trigger. Database tests with fixture rows in the test database show that a template meeting every condition can be approved.
  - Approved bodies are immutable; `audit_logs` rows; admin E2E.
- **Verification:** api suites; contract gate; db gate; `pnpm --filter @finly/admin test:e2e`; `pnpm verify:affected`.

### T-P2-033 · Signed registry releases with two-person approval (M)

- **Slice:** S-P2-03 · **Size:** M
- **Spec:** F1.1; API admin registry releases, `getRegistryRelease`; DATA_MODEL `source_registry_releases`; ADR-025, ADR-065; M-043, M-044, M-089.
- **Depends on:** T-P2-006, T-P2-032.
- **Status:** todo
- **Goal:** Real registry releases need a requester and a different approver before they are signed and served.
- **Acceptance criteria:**
  - Staff member A requests a release; staff member B, not A, approves; only then is the bundle signed through KMS (the mock locally, the dev key in dev) and published with the next `release_no`. Requester and approver columns with a CHECK that they differ and the approve route (additive under API 1.1) are added to DATA_MODEL 3.4 and API 2.3.8; the storage design is an ADR-065 amendment.
  - A release carries only verified identifiers and approved templates, plus DEMO content in local and dev (T-P2-004).
  - `GET /v1/registry/current` serves the newest published release, and the app installs it.
  - Publishing emits a security event for M-089 alerting (alert routing in P8).
  - A key-rotation runbook: a new public key ships in an app release before it signs anything.
  - Integration test: approval by the requester is refused; approval by B publishes; a tampered copy is rejected by the app and the module.
- **Verification:** api suites; contract gate; db gate; `pnpm --filter @finly/mobile test:android`; `pnpm verify:affected`.
- **Notes:** `registry:dev-release` stays for local and dev.

### T-P2-034 · Template flag governance and the kill switch (M)

- **Slice:** S-P2-03 · **Size:** M
- **Spec:** F1.2 ("Templates are hot-updated through remote config with staged rollout and a kill switch"); ARCHITECTURE 5.12; API 1.12, `listFeatureFlags`; ADR-048, ADR-065; M-044, M-083, M-089.
- **Depends on:** T-P2-012, T-P2-030, S-P0-09.
- **Status:** todo
- **Goal:** Widening a template's rollout needs a second person, and killing it needs only one.
- **Acceptance criteria:**
  - Check whether Unleash v8.2.0 can require a second approver (unverified) and record the result as an ADR-065 amendment.
  - Until that is confirmed, enabling or widening `capture.template.<template_id>` needs a confirmation by a second staff member in the admin console, written to `audit_logs` through an additive admin route; the flag-change mirror raises an alert event for any enabling change without it.
  - Disabling a template needs one staff member and raises an alert event.
  - Read-only flag overview (`GET /admin/v1/feature-flags`).
  - End to end: disabling the `demo_bank` template makes new captures from it arrive as unknown formats on the phone after its next config fetch, and the server stores in-flight items as `unparsed` (T-P2-012).
  - `/v1/config` omits flags for templates outside the current release, and synthetic templates for users who are not DEMO.
- **Verification:** api suites; contract gate; `pnpm --filter @finly/admin test:e2e`; `pnpm verify:affected`.

### T-P2-035 · Spike: posting-app signing certificate (S)

- **Slice:** S-P2-03 · **Size:** S
- **Spec:** §3.2; ADR-062; M-037; THREAT_MODEL abuse case 8, 9.1.
- **Depends on:** T-P2-009, T-P2-016.
- **Status:** todo
- **Goal:** Find out whether the listener can prove which app posted a notification.
- **Acceptance criteria:**
  - On the API 24 image and the newest image, determine how the listener can read the signing-certificate digest of the posting package, whether one digest survives an app's signing-key rotation, and how staff collect digests with evidence. All three are unverified today.
  - The result is recorded as an ADR-062 amendment and in THREAT_MODEL 9.1: either the mechanism T-P2-036 builds, or M-037 dropped and the Medium risk kept open.
- **Verification:** `pnpm --filter @finly/mobile test:android:device` (spike tests); review of the ADR amendment.

### T-P2-036 · Certificate digest check in the listener (M)

- **Slice:** S-P2-03 · **Size:** M
- **Spec:** §3.2; DATA_MODEL `source_identifiers.signing_cert_sha256`, 7.1; ADR-062; M-037.
- **Depends on:** T-P2-033, T-P2-035.
- **Status:** todo
- **Goal:** A fake app using a bank's package name cannot plant captures.
- **Acceptance criteria:**
  - The bundle carries `signing_cert_sha256` for each verified package; the listener compares the posting package's digest and drops a mismatch in memory, incrementing a per-source counter reported with listener health (no text).
  - A migration requires the digest on verified `android_package` rows, added `NOT VALID` and validated once every verified package has one; admin shows each digest with its evidence.
  - Instrumentation: the re-signed `demobank` poster is dropped.
  - If T-P2-035 found no reliable mechanism, this task closes with a link to the revised ADR-062 instead.
- **Verification:** `pnpm --filter @finly/mobile test:android:device`; db gate; api suites; `pnpm verify:affected`.
- **Notes:** A changed signing certificate drops that app's notifications until a release carries the new digest (ADR-062).

### T-P2-037 · Admin E2E for registry governance (S)

- **Slice:** S-P2-03 · **Size:** S
- **Spec:** §0.5, F1.1, F20; M-016, M-044, M-085; plan P2 checkpoint step 5.
- **Depends on:** T-P2-032, T-P2-033, T-P2-034.
- **Status:** todo
- **Goal:** The governance rules hold through the admin console, end to end.
- **Acceptance criteria:**
  - With the mock OIDC and MFA: unverified identifiers are labelled; an author's self-approval is refused; a synthetic-only approval is refused; a release requested by A, refused when A approves, is published when B approves and is installed by a debug build; a kill by one staff member raises an alert event.
  - `audit_logs` shows each action with ids and enums only.
- **Verification:** `pnpm --filter @finly/admin test:e2e`; `pnpm --filter @finly/api test:integration`.

### T-P2-077 · Bank registry in the admin console (M)

- **Slice:** S-P2-03 · **Size:** M
- **Spec:** F5 ("A server-maintained bank registry (names, aliases, codes) powers pickers and validation"); F6 ("account number with format checks"); §0.5 ("mark it "unverified" in the admin console"); API `adminListBankRegistry`, `adminCreateBankRegistryEntry`, `adminUpdateBankRegistryEntry`, `listBankRegistry`; DATA_MODEL `bank_registry_entries`; ADR-040, ADR-051, ADR-057; GAP-027; facts bank-codes-source, brand-guidelines.
- **Depends on:** T-P2-030, T-P1-021.
- **Status:** todo
- **Goal:** Staff maintain bank and e-wallet entries, and a code counts as verified only with its source and date.
- **Acceptance criteria:**
  - `GET /admin/v1/bank-registry-entries` for `parser_ops` and `admin`; `POST` (new entries start `unverified`) and `PATCH /admin/v1/bank-registry-entries/{entryId}` for `parser_ops` only, through the `finly_admin_rw` pool. Every write goes to `audit_logs` with ids and enums only.
  - `bi_code`, `bic` and `flip_code` each show "unverified" until staff set that code's source and verified date together. A migration adds CHECKs that each `*_verified_on` needs its `*_source`, and the API returns `422 validation_failed` for a verified date without a source. Flip codes stay strings (ADR-040). The row's `verification_status` shows "unverified" until staff change it.
  - `account_number_rule` gets a zod schema in `packages/validation` that includes the rule's source and date; a rule without a source is refused. An entry without a rule keeps the digits-only check of T-P5-034. No rule is seeded, because no bank account format is in VERIFIED_FACTS. DATA_MODEL 3.3 and `tasks/plan.md` S-P2-03 are updated in the same PR.
  - A write changes the `ETag` of `GET /v1/bank-registry`, so clients refetch. The T-P1-021 reference script stays idempotent and never overwrites a code or rule that staff verified (test).
  - The admin screen lists entries with a verified or unverified badge per code and a neutral monogram, and offers no logo upload (fact brand-guidelines).
  - `test:authz` rows (`support` and `compliance` refused; a user token on `/admin/v1` refused); admin E2E.
- **Verification:** api suites; contract gate; db gate; `pnpm --filter @finly/admin test:e2e`; `pnpm verify:affected`.
- **Notes:** Marking a code verified is the tooling for GAP-027 option B; staff use it only once product accepts that option. An authoritative list stays GAP-027 option A.

### T-P2-078 · Integration verification status in the admin console (M)

- **Slice:** S-P2-03 · **Size:** M
- **Spec:** §0.5 ("Until verified, keep the integration behind an interface, a feature flag and a mock, and mark it "unverified" in the admin console"); plan section 2 (definition of done); ARCHITECTURE F20; ADR-048, ADR-051, ADR-056; M-082, M-083; GAP-016.
- **Depends on:** T-P2-031, T-P2-034, T-P2-077, S-P0-09.
- **Status:** todo
- **Goal:** Staff see which external integrations are verified, which run only on a mock, and which flag controls each.
- **Acceptance criteria:**
  - A typed catalogue in `packages/backend` has one entry per adapter in the provider registry of T-P0-010 and per flag in the T-P0-063 flag catalog. Each entry records its flag key, the VERIFIED_FACTS ids it relies on or `unverified`, and whether production uses a real adapter or keeps it off. Each later task that adds a provider interface or a flag (for example `PushSender` in T-P4-021, `PaymentHandoffProvider` in T-P5-043, `AppleTokenRevoker` in P7) adds its entry.
  - A CI completeness test fails when a registered provider or a catalog flag has no entry. The per-template `capture.template.*` flags are exempt, because T-P2-031 and T-P2-032 show their status.
  - A CI test fails when an entry marked `unverified` has a flag whose compiled default is on (M-083); the startup check of T-P0-010 still refuses mock adapters in production (M-082).
  - `GET /admin/v1/integrations` (any staff role, read-only, additive under API 1.1) returns the catalogue with the live flag state from Unleash. The admin console shows "unverified" for each entry without a fact id, next to the flag overview of T-P2-034, and links to the source, identifier and bank-registry screens (T-P2-031, T-P2-077).
  - API 2.3.8, the ARCHITECTURE F20 row, ADR-051 and `tasks/plan.md` S-P2-03 are updated in the same PR; `test:authz` rows (a user token refused); admin E2E.
- **Verification:** api suites; contract gate; `pnpm turbo run test --filter=@finly/backend`; `pnpm --filter @finly/admin test:e2e`; `pnpm verify:affected`.
- **Notes:** The catalogue repeats what VERIFIED_FACTS says; it verifies nothing by itself.

---

## S-P2-04 Dedupe and enrichment

### T-P2-038 · Fingerprint and matching functions (S)

- **Slice:** S-P2-04 · **Size:** S
- **Spec:** F1.6 ("A fingerprint (user, direction, amount, currency, account hint, reference if present, 10-minute bucket) plus fuzzy matching within 15 minutes across channels"); ADR-027.
- **Depends on:** S-P0-03.
- **Status:** todo
- **Goal:** Pure dedupe functions shared by server and phone.
- **Acceptance criteria:**
  - `packages/domain` builds the canonical tuple (user id, direction, `amount_minor`, currency, normalized account hint, reference if present, 10-minute UTC bucket).
  - Predicates: exact match in the same or an adjacent bucket; fuzzy match within 15 minutes when user, direction, amount and currency match, account hints are equal or one is missing, and references do not conflict.
  - Property tests: deterministic and symmetric; different amounts, directions or currencies never match.
- **Verification:** `pnpm turbo run test --filter=@finly/domain`; `pnpm verify:affected`.

### T-P2-039 · Server fingerprints and dedupe groups (M)

- **Slice:** S-P2-04 · **Size:** M
- **Spec:** F1.6 ("Duplicates merge into one candidate with several provenance records"), F1.8 (undo); DATA_MODEL `parsed_candidates`, `dedupe_groups`, `capture_links`, 3.9, 7.1; ADR-013, ADR-027; M-032.
- **Depends on:** T-P2-014, T-P2-038.
- **Status:** todo
- **Goal:** Duplicate captures become one candidate with several provenance records, and an automatic merge can be undone.
- **Acceptance criteria:**
  - Every candidate insert stores the HMAC-SHA256 fingerprint under a KMS-protected server key; a worker backfill fills existing rows, then the "NN when amount, direction and currency are known" check is validated.
  - `dedupe_groups` table. `capture-enrich` merges exact and fuzzy matches into one canonical candidate with a `capture_links` row per capture (`deduped`), and links a candidate that matches an already posted entry instead of creating a new one (`match_kind` `posted_entry`).
  - The canonical candidate is the verified one before an unverified one, the unredacted one before a redacted one, then the most complete, then the earliest; auto-confirm evaluates only the canonical candidate (M-032). Recorded as an ADR-027 amendment.
  - An automatic merge can be undone from the Review Inbox; DATA_MODEL 3.9 gains `merged → pending_review` for that undo.
  - Tests: two identical captures give one candidate with two provenance records; different amounts never merge.
- **Verification:** api suites; `pnpm turbo run test --filter=@finly/worker --filter=@finly/backend`; db gate; `pnpm verify:affected`.
- **Notes:** Two genuine identical payments within 15 minutes without references can merge wrongly (ADR-027), hence the undo. The cross-channel proof is S-P3-02.

### T-P2-040 · Reposted and updated notifications on the phone (S)

- **Slice:** S-P2-04 · **Size:** S
- **Spec:** F1.6 ("Handle reposted and updated notifications"); ADR-027; DATA_MODEL 6.4.
- **Depends on:** T-P2-008, T-P2-016.
- **Status:** todo
- **Goal:** Reposts never create a second capture.
- **Acceptance criteria:**
  - Reposting the same notification (same package, key and content) adds no queue row.
  - An update with the same key and new content adds a row, which the server fingerprint merges when amount, direction and hint agree.
  - Instrumentation with the `demobank` poster reposting and updating.
- **Verification:** `pnpm --filter @finly/mobile test:android:device`; `pnpm --filter @finly/mobile test:android`.

### T-P2-041 · Account mapping, asked once (M)

- **Slice:** S-P2-04 · **Size:** M
- **Spec:** F1.7 ("Account mapping: source plus account hint maps to the user's ledger account (ask once, then remember)"); API account mappings, `rememberAccountMapping`; DATA_MODEL `account_mappings`.
- **Depends on:** T-P2-014.
- **Status:** todo
- **Goal:** The user tells Finly once which account a source and hint belong to.
- **Acceptance criteria:**
  - `account_mappings` with UNIQUE (owner, source, hint) and a same-owner FK; `GET` and `PUT /v1/account-mappings`, `DELETE /v1/account-mappings/{mappingId}`.
  - Enrichment resolves the ledger account from source and hint; without a mapping the candidate needs `account_mapping`; confirming with `rememberAccountMapping` stores it, and the next capture with that source and hint needs no question.
  - The phone asks the account question once per source and hint.
  - `test:rls` and `test:authz` rows.
- **Verification:** api suites; contract gate; db gate; `pnpm --filter @finly/mobile test:e2e`; `pnpm verify:affected`.

### T-P2-042 · Own-account transfer matcher (S)

- **Slice:** S-P2-04 · **Size:** S
- **Spec:** F1.7 ("a debit in one of the user's accounts and a matching credit in another (same amount, or minus a detected fee, within a time window), e-wallet top-ups, and credit-card or paylater repayments become transfers, never spending or income"); F10; ADR-009, ADR-027.
- **Depends on:** S-P0-03.
- **Status:** todo
- **Goal:** A pure function that recognizes own-account transfers.
- **Acceptance criteria:**
  - Pairs an outflow from one own account with an inflow to another own account of the same user when the amounts are equal or differ by a detected fee, within a time window held in remote config (engineering default recorded as an ADR).
  - A pair whose target is an e-wallet or e-money account is a top-up; one whose target is a credit card or paylater account is a repayment (ADR-009 subtypes).
  - Property tests: pairs are symmetric and unique; never across users or currencies.
- **Verification:** `pnpm turbo run test --filter=@finly/domain`; `pnpm verify:affected`.

### T-P2-043 · Transfer posting from captures (M)

- **Slice:** S-P2-04 · **Size:** M
- **Spec:** F1.7 (transfers and "Fees (admin, BI-FAST, top-up fees) become a separate fee line"); DATA_MODEL 5.3; ADR-008.
- **Depends on:** T-P2-041, T-P2-042, S-P1-07.
- **Status:** todo
- **Goal:** Captured transfers, top-ups and repayments post as transfers with a separate fee line.
- **Acceptance criteria:**
  - `capture-enrich` sets `paired_candidate_id` and the `transfer_pair` suggestion on both sides.
  - Confirming either side posts one transfer entry through the S-P1-07 posting function (`Dr Acct[to] a`, `Cr Acct[from] a + f`, `Dr Exp[biaya_bank_admin] f`) with both captures linked; a captured fee on a lone expense becomes its own fee line.
  - Repayments post as transfers to the card or paylater account.
  - `test:invariants`, and a property test: captured pairs never add spending or income except the fee line.
- **Verification:** api suites; `pnpm turbo run test --filter=@finly/worker --filter=@finly/backend --filter=@finly/domain`; `pnpm --filter @finly/db test:invariants`; `pnpm verify:affected`.

### T-P2-044 · Merchant normalization for captures (M)

- **Slice:** S-P2-04 · **Size:** M
- **Spec:** F1.7 ("Merchant normalization"), F11 ("the global merchant directory (which maps the different raw spellings of one merchant to a single normalized merchant)"); API `searchMerchants`; DATA_MODEL `merchants`, `merchant_aliases`; GAP-007.
- **Depends on:** T-P2-014, S-P1-02.
- **Status:** todo
- **Goal:** Captured merchant spellings resolve to one normalized merchant.
- **Acceptance criteria:**
  - `merchants` and `merchant_aliases` match DATA_MODEL 3.4; a migration adds whatever T-P1-026 did not create.
  - A normalization function in `packages/domain` is applied to `merchant_raw`; an alias match sets `merchant_id`, otherwise the raw name stays.
  - `GET /v1/merchants` (normalized-name lookup, cursor).
  - DEMO seed merchants with aliases, labelled DEMO.
- **Verification:** api suites; contract gate; db gate; `pnpm turbo run test --filter=@finly/domain --filter=@finly/worker`; `pnpm verify:affected`.
- **Notes:** The directory's real source is GAP-007; nothing beyond DEMO rows and staff entries is loaded.

### T-P2-045 · Admin merchant directory screens (S)

- **Slice:** S-P2-04 · **Size:** S
- **Spec:** F11, F20; API admin merchants; ADR-051; GAP-007.
- **Depends on:** T-P2-030, T-P2-044.
- **Status:** todo
- **Goal:** Staff maintain the merchant directory.
- **Acceptance criteria:**
  - List, search, create and edit merchants with aliases, default category code and status; `audit_logs` rows.
  - Alias writes normalize with the same function as T-P2-044.
  - Admin E2E and `test:authz` rows (`parser_ops` writes, `admin` reads).
- **Verification:** api suites; contract gate; `pnpm --filter @finly/admin test:e2e`; `pnpm verify:affected`.

### T-P2-046 · Category prediction and low confidence in enrichment (M)

- **Slice:** S-P2-04 · **Size:** M
- **Spec:** F11 prediction order ("Low-confidence predictions stay in the Review Inbox"; "Transfers to people are never categorized from personal names by the global model"); ARCHITECTURE 4.11; GAP-007.
- **Depends on:** T-P2-044, S-P1-08.
- **Status:** todo
- **Goal:** Every candidate gets a category prediction in F11's order, and uncertain ones wait for the user.
- **Acceptance criteria:**
  - `capture-enrich` calls the prediction service of T-P1-079 with the normalized merchant and stores `predicted_category_id`, `prediction_confidence_bps` and the prediction source in provenance.
  - A transfer to a person (personal counterparty name) uses only the user's own rules and history, never the directory or the classifier.
  - A prediction below the low-confidence threshold (remote config; engineering default recorded as an ADR) keeps the candidate with `needs: category`.
  - System categories are never predicted as spending.
  - Table-driven tests for each step of the order with the `CategoryClassifier` fixture mock.
- **Verification:** `pnpm turbo run test --filter=@finly/worker --filter=@finly/backend`; api suites; `pnpm verify:affected`.
- **Notes:** User rules from corrections plug into the same interface in T-P2-053.

### T-P2-047 · Pending entries for resolved candidates (S)

- **Slice:** S-P2-04 · **Size:** S
- **Spec:** F1.7, F1.8; ARCHITECTURE 4.1 ("When mapping and category (or transfer counterpart) are resolved, the worker creates a `pending_review` JournalEntry"); DATA_MODEL 3.9, I-6, I-8; ADR-008.
- **Depends on:** T-P2-041, T-P2-043, T-P2-046.
- **Status:** todo
- **Goal:** A fully resolved candidate waits as a balanced entry that one tap posts.
- **Acceptance criteria:**
  - When mapping and category, or the transfer pair, are resolved, `capture-enrich` posts a balanced `pending_review` entry with a deterministic idempotency key; it counts in no balance or aggregate.
  - Confirm moves it to `posted` and updates aggregates in the same transaction; confirming with edits posts a new entry instead.
  - Re-running the job creates nothing new.
  - Property test on random capture sequences: balances and aggregates equal the counted lines (F10 acceptance).
- **Verification:** `pnpm turbo run test --filter=@finly/worker --filter=@finly/backend`; `pnpm --filter @finly/db test:invariants`; `pnpm verify:affected`.

### T-P2-048 · Synthetic top-up never counts as spending (S)

- **Slice:** S-P2-04 · **Size:** S
- **Spec:** F1 acceptance ("An own-account transfer, such as a BCA to GoPay top-up, never appears as spending in reports"); DATA_MODEL section 4 (spending definition); plan P2 checkpoint step 4.
- **Depends on:** T-P2-017, T-P2-043, T-P2-047.
- **Status:** todo
- **Goal:** Prove the F1 transfer rule with the synthetic source.
- **Acceptance criteria:**
  - With a DEMO bank account and a DEMO e-wallet account mapped to two `demo_bank` account hints, replaying the synthetic debit and credit with a fee yields one transfer entry.
  - The spending query and the category totals show no spending for the principal and only the fee under Biaya Bank & Admin.
  - Runs as an integration test and in the device replay.
- **Verification:** `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/mobile demo:replay`; `pnpm verify:affected`.
- **Notes:** The real BCA to GoPay case is T-P2-075.

### T-P2-049 · Classifier step and the 85% gate (S)

- **Slice:** S-P2-04 · **Size:** S
- **Spec:** F11 acceptance ("the classifier reaches at least 85% top-1 accuracy on held-out real data before beta (Section 8.4)"); §8.4 missing; ADR-032.
- **Depends on:** T-P2-046.
- **Status:** blocked (GAP-007, GAP-004)
- **Goal:** A real classifier step once §8.4 and a model exist.
- **Acceptance criteria:**
  - A real `CategoryClassifier` through `services/ml`, with its output validated by zod and categories as an enum (ADR-032, M-049).
  - The held-out set and measurement as §8.4 defines them; the step is enabled only after it reaches 85% top-1.
  - The directory's source, and global category rules, are loaded as GAP-007 decides.
- **Verification:** `pnpm turbo run test --filter=@finly/worker`; the §8.4 evaluation command, defined when the gap closes.

---

## S-P2-05 Review Inbox, auto-confirm rules and learning

### T-P2-050 · Review Inbox actions (M)

- **Slice:** S-P2-05 · **Size:** M
- **Spec:** F1.8 ("confirm, edit, ignore or merge; bulk confirm; ... undo"), F1.6; API ignore, merge, link, unlink, undo, bulk-confirm; DATA_MODEL 3.9; API 1.5.
- **Depends on:** T-P2-039, T-P2-047.
- **Status:** todo
- **Goal:** Every Review Inbox action on the server, safe under retries and races.
- **Acceptance criteria:**
  - Ignore posts nothing; a user merge makes one DedupeGroup that keeps both provenance records; link to a posted entry and unlink (bill and settlement targets arrive in S-P5-08); undo of a confirm posts a reversal and a new `pending_review` entry; undo of an ignore or an automatic merge returns the candidate to `pending_review`.
  - Bulk confirm of up to 200 candidates; unverified, incomplete or unresolved ones fail per item with a code.
  - State changes by compare-and-set: a lost race returns `409 version_conflict` with `currentStatus`; a disallowed transition returns `409 invalid_state`.
  - `test:invariants` covers the reversal on undo; `test:authz` rows for each route.
- **Verification:** api suites; contract gate; `pnpm --filter @finly/db test:invariants`; `pnpm verify:affected`.

### T-P2-051 · Confirm with edits and rule offers (M)

- **Slice:** S-P2-05 · **Size:** M
- **Spec:** F1.8, F1.9 ("User corrections create or update that user's rules immediately"); API `CandidateConfirmRequest`, `CandidateConfirmResult`; API 1.10.
- **Depends on:** T-P2-041, T-P2-047.
- **Status:** todo
- **Goal:** The user corrects a candidate while confirming, and the API offers to remember the correction.
- **Acceptance criteria:**
  - Edits to amount, direction, date, account, category, tags and description, and "this is a transfer to my account", apply at confirm and are recorded as user-edit provenance; an amount the user types is whole rupiah (API 1.10), while untouched captured amounts keep sen.
  - The response carries `ruleOffers`: `always_categorize` with merchant and category, and `apply_to_similar` with the count of similar entries.
- **Verification:** api suites; contract gate; `pnpm verify:affected`.

### T-P2-052 · Auto-confirm rules (M)

- **Slice:** S-P2-05 · **Size:** M
- **Spec:** F1.8 ("per-user auto-confirm rules (for example "always confirm GoPay under Rp 100.000")"); API auto-confirm rules; DATA_MODEL `auto_confirm_rules`, `parsed_candidates_auto_confirm_check`; ADR-024; M-032; GAP-006 (default).
- **Depends on:** T-P2-047.
- **Status:** todo
- **Goal:** Users let trusted, simple captures post on their own, and never unsafe ones.
- **Acceptance criteria:**
  - `auto_confirm_rules`; `GET` and `POST /v1/auto-confirm-rules`, `PATCH /v1/auto-confirm-rules/{ruleId}` (limit in whole rupiah); the FK `confirmed_by_rule_id` and `parsed_candidates_auto_confirm_check` are added.
  - The worker confirms by rule only when source and direction match, the amount is at most the limit, and the candidate is canonical, complete, mapped and not low-confidence.
  - Database tests: setting `confirmed_by_rule_id` on an `is_unverified`, `is_redacted_input`, `ai_fallback` or `ocr_template` candidate raises (M-032).
  - An auto-confirmed item shows the rule that confirmed it and can be undone.
  - Rule screens on mobile.
- **Verification:** api suites; contract gate; db gate; `pnpm --filter @finly/mobile test:e2e`; `pnpm verify:affected`.

### T-P2-053 · Rules from corrections (M)

- **Slice:** S-P2-05 · **Size:** M
- **Spec:** F11 ("After a change, offer "Selalu kategorikan [merchant] sebagai [kategori]?" and "Terapkan juga ke 12 transaksi serupa?""), F1.9; DATA_MODEL `category_rules`, 5.3 (Recategorize).
- **Depends on:** T-P2-051, S-P1-08.
- **Status:** todo
- **Goal:** A correction becomes a rule at once, and can be applied to similar past entries.
- **Acceptance criteria:**
  - `category_rules` as in DATA_MODEL 3.4 (user scope used here; global rules wait for GAP-007), RLS `own` for user rows.
  - After a category change on confirm or on a posted captured entry, "Selalu kategorikan [merchant] sebagai [kategori]?" creates or updates a user rule with `created_from_entry_id`; the next capture from that merchant is predicted from it through the T-P1-079 interface.
  - "Terapkan juga ke [n] transaksi serupa?" shows the real count (12 in F11 is an example) and posts reclassification entries through the S-P1-08 path, so reports and budgets update at once.
  - Rules about transfers to people match the counterparty in the user's own rules only (F11).
  - Tests: rule creation, balanced bulk reclassification, aggregates updated.
- **Verification:** api suites; contract gate; db gate; `pnpm turbo run test --filter=@finly/backend`; `pnpm --filter @finly/mobile test:e2e`; `pnpm verify:affected`.

### T-P2-054 · Review Inbox on Android, complete (M)

- **Slice:** S-P2-05 · **Size:** M
- **Spec:** F1.8 ("Cards grouped by day with confidence indicators"); §1 ("Every automatic record is explainable ("from BCA notification, 28 Sep 19:42") and correctable"); ARCHITECTURE 5.9.
- **Depends on:** T-P2-015, T-P2-050, T-P2-051, T-P2-052, T-P2-053.
- **Status:** todo
- **Goal:** The full Review Inbox on the phone.
- **Acceptance criteria:**
  - Cards grouped by day; confidence shown with text and an icon, not colour alone; a provenance line on every card.
  - Confirm, edit, ignore, merge, bulk confirm and undo (with a snackbar); suggestion chips for transfer pairs and posted-entry links; the account question once; rule offers after corrections.
  - Actions made offline go through the outbox.
  - Screen reader and font scaling; mobile E2E.
- **Verification:** `pnpm --filter @finly/mobile test`; `pnpm --filter @finly/mobile test:e2e`; `pnpm verify:affected`.
- **Notes:** The web Review Inbox is T-P3-011 and T-P3-012.

### T-P2-055 · Quick-fill for unknown formats (M)

- **Slice:** S-P2-05 · **Size:** M
- **Spec:** F1.4 ("Unknown formats go to the Review Inbox, showing the raw text on the device with a quick-fill form. An AI fallback (Section 8.3) runs only if the user opted in"); API `addQuickFillCandidate`, `requestAiFallback`; DATA_MODEL 6.4; GAP-006.
- **Depends on:** T-P2-015, T-P2-039.
- **Status:** todo
- **Goal:** The user turns an unknown notification into a transaction without the text leaving the phone.
- **Acceptance criteria:**
  - An unknown-format item shows its raw text from the queue and a quick-fill form (amount through the S-P0-03 keypad parser, direction, account, date and time).
  - Submitting calls `POST /v1/captures/{captureEventId}/candidates` (parser kind `manual`), which fingerprints and enriches like any candidate; the raw text is never sent.
  - `POST /v1/captures/{captureEventId}/ai-fallback` is reserved behind `capture.ai_fallback` (off) and returns `403 feature_disabled`; `ParsingFallbackProvider` exists as an interface with a fixture mock only; `test:authz` row.
  - Tests: a quick-filled candidate posts once; an item whose raw text expired shows an empty form.
- **Verification:** api suites; contract gate; `pnpm --filter @finly/mobile test:e2e`; `pnpm verify:affected`.

### T-P2-056 · AI parsing fallback (S)

- **Slice:** S-P2-05 · **Size:** S
- **Spec:** F1.4 ("An AI fallback (Section 8.3) runs only if the user opted in, with account numbers and personal names redacted except what matching needs"); §8.3 missing; ADR-032.
- **Depends on:** T-P2-055.
- **Status:** blocked (GAP-006, GAP-004)
- **Goal:** The opt-in AI fallback, once §8.3 defines it.
- **Acceptance criteria:**
  - Consent purpose `ai_fallback` with its own disclosure; redaction, model, location and retention as §8.3 and GAP-004 define them.
  - Output validated by zod and never auto-confirmed (M-032, M-049).
- **Verification:** api suites; `pnpm turbo run test --filter=@finly/worker`; `pnpm turbo run test:scrub`.

### T-P2-057 · Capture and Review Inbox metrics (S)

- **Slice:** S-P2-05 · **Size:** S
- **Spec:** §1 metrics ("activation (first confirmed auto-captured transaction ...), capture coverage per channel and source, Review Inbox confirm and edit rates"), F1 goal; ADR-047; M-064, M-065.
- **Depends on:** T-P2-050, S-P0-09.
- **Status:** todo
- **Goal:** The §1 capture metrics, without personal data.
- **Acceptance criteria:**
  - Catalogued server events with enums and counts only: capture received per channel and source code, parsed or unknown, confirmed, edited, ignored, auto-confirmed, and a user's first confirmed auto-captured transaction.
  - No amount, merchant, account, captured text or package name; `test:scrub` fixtures prove it.
- **Verification:** `pnpm turbo run test:scrub`; `pnpm turbo run test --filter=@finly/validation --filter=@finly/api`; `pnpm verify:affected`.

### T-P2-079 · Category rules: list, edit, disable and delete (M)

- **Slice:** S-P2-05 · **Size:** M
- **Spec:** F11 (rules from corrections); F1.9 ("User corrections create or update that user's rules immediately"); §1 ("Every automatic record is explainable ... and correctable"); §5 CategoryRule ("conditions leading to a category, tags, or "this is a transfer""); API `listCategoryRules`, `createCategoryRule`, `updateCategoryRule`, `deleteCategoryRule`; DATA_MODEL `category_rules`.
- **Depends on:** T-P2-053, T-P1-080.
- **Status:** todo
- **Goal:** Users see and correct the rules their corrections created.
- **Acceptance criteria:**
  - All four category-rule routes exist (T-P2-053 adds whichever of them it needs; this task adds the rest), with `If-Match` on update and delete. Delete is a soft delete with a tombstone (DATA_MODEL: user-scope `category_rules`). Conditions are validated by zod, a counterparty condition is accepted in user scope only (F11), and each rule has exactly one outcome kind: a category, tags or `is_transfer` (DATA_MODEL check).
  - After a rule is disabled or deleted, the next prediction (T-P1-079 interface) no longer uses it. Entries already posted change only through "Terapkan juga ke [n] transaksi serupa?" or a manual recategorization.
  - Mobile and web screens, reached from category settings (T-P1-080) and from the rule-offer snackbar, list each rule with its condition and outcome, and let the user change the outcome, disable, enable and delete. They read the list online, because `category_rules` is not in the mobile local schema (DATA_MODEL 6.2).
  - `test:authz` rows (another user's rule returns `404`).
  - Mobile E2E: a wrong "Selalu kategorikan" rule is deleted and the next DEMO capture is predicted without it. Web E2E: a rule disabled on the web no longer drives the keypad prediction.
- **Verification:** api suites; contract gate; `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`; `pnpm verify:affected`.
- **Notes:** `tasks/plan.md` S-P2-05 gains rule management in the same PR.

---

## S-P2-06 Android capture onboarding and listener health

### T-P2-058 · Listener health (M)

- **Slice:** S-P2-06 · **Size:** M
- **Spec:** §3.2 ("a health indicator ("last captured"), and `requestRebind` when the listener disconnects"); API `reportListenerHealth`; DATA_MODEL `capture_channel_states`; ADR-024; M-040, M-073; fact android-10-nls-lowram-rebind.
- **Depends on:** T-P2-009, T-P2-011.
- **Status:** todo
- **Goal:** Finly knows whether the listener is working on each phone.
- **Acceptance criteria:**
  - The module tracks connected and disconnected callbacks, the last captured time and access; access is checked with `isNotificationListenerAccessGranted` from API 27, and on API 24 to 26 with a mechanism found in a spike here (unverified). After a disconnect with access granted it calls `requestRebind`.
  - It reports `bound`, `unbound`, `access_revoked`, `unsupported_low_ram` or `unknown` through `PUT /v1/devices/{deviceId}/listener-health` with the capture credential on each app start and from WorkManager after a change; `capture_channel_states.listener_status` and `last_health_report_at` update.
  - `test:authz`: the capture credential of one device cannot report for another.
  - Device tests: revoking access gives `access_revoked`; killing the process leads to a rebind attempt.
- **Verification:** api suites; contract gate; `pnpm --filter @finly/mobile test:android`; `pnpm --filter @finly/mobile test:android:device`; `pnpm verify:affected`.

### T-P2-059 · Beranda warning and `GET /v1/home` (M)

- **Slice:** S-P2-06 · **Size:** M
- **Spec:** F1 acceptance ("Revoked Notification Access or a dead listener shows a warning on Beranda the next time the app opens"); API `getHome`, `HomeSummary`.
- **Depends on:** T-P2-014, T-P2-058.
- **Status:** todo
- **Goal:** A stopped listener is visible on Beranda.
- **Acceptance criteria:**
  - `GET /v1/home` is created with `pendingReviewCount` and `captureWarnings` from `capture_channel_states` (P5 adds Piutang and Utang); `test:authz` row.
  - On every app open the phone runs the local health check before Beranda renders; revoked access or an unbound listener shows a warning card with actions to open Notification Access, rebind or read the brand guide. Beranda also shows the Review Inbox count.
  - Device test: revoke access in system settings, reopen the app, and the warning shows.
- **Verification:** api suites; contract gate; `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/mobile test:android:device`; `pnpm verify:affected`.

### T-P2-060 · Low-RAM and unsupported devices (S)

- **Slice:** S-P2-06 · **Size:** S
- **Spec:** §3.2 ("Notification listeners cannot be bound on low-RAM devices running Android 10 or lower. Detect this and fall back to email."); fact android-10-nls-lowram-rebind; M-073.
- **Depends on:** T-P2-058.
- **Status:** todo
- **Goal:** Phones that cannot run the listener are never sent to Notification Access.
- **Acceptance criteria:**
  - `isLowRamDevice` on API 29 and below marks the listener unsupported (`devices.is_listener_supported = false`, status `unsupported_low_ram`).
  - Capture setup there explains it plainly and points to email forwarding, which arrives in S-P3-01 (manual entry until then).
  - Work-profile listeners are documented as unsupported.
  - Test on the low-RAM API 29 emulator profile.
- **Verification:** `pnpm --filter @finly/mobile test:android:device`; `pnpm --filter @finly/mobile test:e2e`; `pnpm verify:affected`.

### T-P2-061 · OEM battery guides (M)

- **Slice:** S-P2-06 · **Size:** M
- **Spec:** §3.2 ("Handle OEM background killers (Xiaomi/HyperOS, OPPO/ColorOS, realme, vivo, Samsung) with guided per-brand setup"), F1.10, F9 step 6; API `listOemGuides`, admin OEM guides; DATA_MODEL `oem_setup_guides`; ADR-024; fact android-19-oem-background-killing.
- **Depends on:** T-P2-030.
- **Status:** todo
- **Goal:** Per-brand guides that staff edit remotely and the app shows for the user's phone.
- **Acceptance criteria:**
  - `oem_setup_guides` (versioned); `GET /v1/oem-guides` by brand, OS family and version, and locale, with `ETag`; admin list, create, edit with `If-Match`, publish and the device-verified flag with its date.
  - The app picks a guide by the phone's manufacturer and OS version and falls back to a generic guide.
  - Guides open only the battery optimization settings list (`ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS`) and never request a direct exemption (fact android-19-oem-background-killing).
  - The seed has one generic DEMO guide and no brand-specific settings path.
  - Admin E2E; `test:authz` rows.
- **Verification:** api suites; contract gate; `pnpm --filter @finly/admin test:e2e`; `pnpm --filter @finly/mobile test:e2e`; `pnpm verify:affected`.
- **Notes:** OEM settings paths are unverified; brand guides are written only after T-P2-064 checks them on phones.

### T-P2-062 · Listener self-test (M)

- **Slice:** S-P2-06 · **Size:** M
- **Spec:** F9 step 6 ("a self-test that posts a local notification from the app to prove the listener is bound (the app's own package is allowlisted only for this test)"); M-035.
- **Depends on:** T-P2-009, T-P2-058.
- **Status:** todo
- **Goal:** The user sees the listener work before relying on it.
- **Acceptance criteria:**
  - The test allowlists the app's own package for a bounded time only, posts a local notification with a random nonce and passes when the listener sees the nonce; that notification is never parsed or queued.
  - After the test or its timeout the app's own package is no longer allowlisted (instrumentation case in the T-P2-016 suite).
  - On timeout the app offers a rebind and the brand guide.
  - Spike on Android 13 and later: whether posting the notification needs the runtime notification permission (not in VERIFIED_FACTS). If so, the permission is requested in context right before the self-test (Q-2 default A).
- **Verification:** `pnpm --filter @finly/mobile test:android:device`; `pnpm --filter @finly/mobile test:e2e`; `pnpm verify:affected`.

### T-P2-063 · First-run step 6 on Android (M)

- **Slice:** S-P2-06 · **Size:** M
- **Spec:** F9 step 6 (Android: "the prominent disclosure, Notification Access, the battery guide for the phone's brand, then a self-test"), F9 first run ("resumable, skippable where it makes sense, each step measured"); API `saveOnboardingState`; ADR-024, ADR-047; M-091.
- **Depends on:** T-P2-010, T-P2-060, T-P2-061, T-P2-062, S-P1-09.
- **Status:** todo
- **Goal:** Android users set up capture during the first run.
- **Acceptance criteria:**
  - The `capture_setup` step runs the disclosure with "Setuju", Notification Access, the brand's battery guide and the self-test; returning from system settings resumes the right part.
  - The step can be skipped (marked `skipped`); low-RAM phones get the T-P2-060 path; the step's position follows the goal choice from step 4.
  - One catalogued analytics event per part, with durations only.
  - Step 7 is skipped when the permission was already granted in step 6.
  - Mobile E2E.
- **Verification:** api suites; `pnpm --filter @finly/mobile test:e2e`; `pnpm turbo run test:scrub`; `pnpm verify:affected`.
- **Notes:** F9's 3-minute target is measured in T-P2-076 once a real source is enabled.

### T-P2-064 · OEM device verification run (S)

- **Slice:** S-P2-06 · **Size:** S
- **Spec:** §3.2 (brands named there); fact android-19-oem-background-killing (partially verified); VERIFIED_FACTS device test 27.
- **Depends on:** T-P2-017, T-P2-063.
- **Status:** todo
- **Goal:** Guides and health behaviour confirmed on the phone brands §3.2 names.
- **Acceptance criteria:**
  - On at least one current phone per brand in §3.2, run the self-test, a background capture run with `demo:replay`, and a reboot; record per model and OS version whether the listener stays bound and which settings keep it bound, including Samsung "Sleeping apps".
  - Verified guides are written in admin with the device-verified flag set.
  - Results and open issues are recorded in `docs/PROGRESS.md`.
- **Verification:** `pnpm --filter @finly/mobile demo:replay`; `pnpm --filter @finly/mobile test:android:device`; review of the recorded results.
- **Notes:** The GAP-009 reference phone joins the matrix when named.

---

## S-P2-07 Transparency and control

### T-P2-065 · "Yang kami baca" (M)

- **Slice:** S-P2-07 · **Size:** M
- **Spec:** F1.10 ("A "Yang kami baca" screen (sources, channels, last event, retention)"); API `listCaptureChannels`, `listCaptureEvents`, `getCaptureEvent`; M-091.
- **Depends on:** T-P2-006, T-P2-012.
- **Status:** todo
- **Goal:** Users see what Finly reads and keeps.
- **Acceptance criteria:**
  - `GET /v1/capture-channels` (pause state, last captured, listener status, sources with display names, raw retention days); `GET /v1/captures` and `GET /v1/captures/{captureEventId}` return provenance only, never raw text.
  - The Android screen lists the enabled sources of the installed registry, the channels, the last event, the retention and how many raw texts are on the phone.
  - `test:authz` rows; mobile E2E.
- **Verification:** api suites; contract gate; `pnpm --filter @finly/mobile test:e2e`; `pnpm verify:affected`.
- **Notes:** The email channel and the web view arrive in S-P3-01 (T-P3-008).

### T-P2-066 · Pause and resume per channel (M)

- **Slice:** S-P2-07 · **Size:** M
- **Spec:** F1.10 ("per-channel pause and resume"); API `updateCaptureChannel`; M-035.
- **Depends on:** T-P2-009, T-P2-065.
- **Status:** todo
- **Goal:** A paused channel captures nothing.
- **Acceptance criteria:**
  - `PATCH /v1/capture-channels/{channel}`; the app mirrors the state to the module at once and on every start; a paused listener drops allowlisted notifications in memory.
  - The server rejects batch items posted after the channel's `paused_at`, and the phone deletes them, so a pause made on another device holds.
  - Resume restores capture.
  - Instrumentation case: a paused channel drops (THREAT_MODEL 8.2).
- **Verification:** api suites; contract gate; `pnpm --filter @finly/mobile test:android:device`; `pnpm verify:affected`.

### T-P2-067 · "Hapus data mentah" (M)

- **Slice:** S-P2-07 · **Size:** M
- **Spec:** F1.10 (""Hapus data mentah""); API `purgeRawData`; ARCHITECTURE 5.13; ADR-053; M-039, M-047.
- **Depends on:** T-P2-008, T-P2-065.
- **Status:** todo
- **Goal:** One tap deletes raw captured text on the phone and on the server.
- **Acceptance criteria:**
  - The phone clears every raw text in the queue at once and keeps unsynced structured candidates until they upload (T-P2-008).
  - `POST /v1/me/raw-data/purge` enqueues a per-user purge that clears `raw_payload_enc` and deletes objects under `raw_object_key` for the user's capture events, setting `raw_purged_at`; tested with DEMO capture events that carry raw payloads, since Android captures have none.
  - The screen shows when raw data was last purged; unknown-format items without raw text show an empty quick-fill form.
- **Verification:** api suites; contract gate; `pnpm turbo run test --filter=@finly/worker`; `pnpm --filter @finly/mobile test:android:device`; `pnpm verify:affected`.
- **Notes:** The daily expiry purge and email objects are T-P3-007.

### T-P2-068 · Consent withdrawal stops capture at once (M)

- **Slice:** S-P2-07 · **Size:** M
- **Spec:** F1.10; §1 ("give users visible control"); API `withdrawConsent`; ARCHITECTURE 4.16 (consent withdrawal applies at once); M-091; fact android-10-nls-lowram-rebind.
- **Depends on:** T-P2-010, T-P2-011, T-P2-067.
- **Status:** todo
- **Goal:** Withdrawing notification-capture consent stops capture immediately.
- **Acceptance criteria:**
  - `POST /v1/me/consents/{consentId}/withdraw` sets `withdrawn_at` once.
  - For `notification_capture`: the module drops every notification in memory from that moment, calls `requestUnbind()`, and deletes the queue, including unsynced items after telling the user how many will be discarded; the server refuses new capture credentials and batch items with 403; the channel shows as stopped; the app links to Notification Access so the user can switch it off there too.
  - Capturing again needs a new "Setuju".
  - Instrumentation case: after withdrawal a `demobank` notification is not queued; mobile E2E.
- **Verification:** api suites; contract gate; `pnpm --filter @finly/mobile test:android:device`; `pnpm --filter @finly/mobile test:e2e`; `pnpm verify:affected`.
- **Notes:** Unsynced items are discarded because sending them after withdrawal would be processing without consent. The Privacy Center reuses this handler (S-P7-01).

---

## S-P2-08 First real sources

### T-P2-069 · Sample donation in the app (M)

- **Slice:** S-P2-08 · **Size:** M
- **Spec:** F1.9 ("Improving global templates uses samples only from users who opted in, after redaction"); API template samples; DATA_MODEL `template_samples`.
- **Depends on:** T-P2-010, T-P2-015, T-P2-022.
- **Status:** todo (GAP-045 option A default; the flow ships behind a default-off `capture.sample_donation` flag and is enabled only after product confirms option A)
- **Goal:** Users who opt in donate redacted samples from their Review Inbox.
- **Acceptance criteria:**
  - While `capture.sample_donation` is off, the app hides the entry point and `POST /v1/template-samples` returns `403 feature_disabled`. API 1.12 gains the flag, `donateTemplateSample` is marked `flag`, and `tasks/plan.md` S-P2-08 is updated.
  - Consent purpose `sample_donation` with its own disclosure.
  - From a Review Inbox item the user previews a redacted copy (digit runs masked except the last 4 by default, more masked by tapping), then donates through `POST /v1/template-samples` (`sensitive`: never logged or stored in `idempotency_keys`).
  - The user lists donations and withdraws them; withdrawal deletes the text.
  - Works end to end on DEMO data locally (flag on in the local seed): a DEMO user donates a `demobank` notification.
  - `test:authz` and `test:scrub`.
- **Verification:** api suites; contract gate; `pnpm turbo run test:scrub`; `pnpm --filter @finly/mobile test:e2e`.
- **Notes:** The default redaction is engineering; the staff review in T-P2-070 is the manual redaction review of GAP-045 option A.

### T-P2-070 · Sample review in the admin console (M)

- **Slice:** S-P2-08 · **Size:** M
- **Spec:** F1.9; API admin template samples; ADR-026, ADR-051; M-084.
- **Depends on:** T-P2-026, T-P2-030, T-P2-069.
- **Status:** todo (GAP-045 option A default; the flow ships behind a default-off `capture.sample_donation` flag and is enabled only after product confirms option A)
- **Goal:** Staff review donated samples and admit them to the corpus.
- **Acceptance criteria:**
  - A queue with metadata only; reading a sample's redacted text needs a reason and is audited.
  - Approve with a `CS-<source_code>-<channel>-NNNN` id and the consent reference, or reject.
  - Approved samples go to the private real-sample store (Q-1 default A), which CI reads for `pnpm conformance`; they are removed when the donor withdraws or deletes the account.
  - Works end to end on DEMO data locally: the DEMO donation from T-P2-069 is reviewed and admitted to the local store marked synthetic, so it never counts toward accuracy.
- **Verification:** api suites; contract gate; `pnpm --filter @finly/admin test:e2e`; `pnpm conformance`.

### T-P2-071 · Drop rules from real samples (M)

- **Slice:** S-P2-08 · **Size:** M
- **Spec:** ADR-063; M-038; THREAT_MODEL 9.1 (OTPs and promotions on Android 14 and lower); facts android-11-sensitive-notifications, pkg-shopeepay; VERIFIED_FACTS device test 26.
- **Depends on:** T-P2-025, T-P2-027, T-P2-070.
- **Status:** blocked (GAP-045)
- **Goal:** Close the Medium risk of OTPs and promotions reaching the queue.
- **Acceptance criteria:**
  - The OTP detector and ignore rules are tuned on real OTP and promotional samples, with a strict rule set for `com.shopee.id` (fact pkg-shopeepay).
  - The Android 15, 16 and 17 redaction device test runs on the real corpus.
  - THREAT_MODEL 9.1 is updated.
- **Verification:** `pnpm conformance`; `pnpm --filter @finly/mobile conformance:device`; `pnpm --filter @finly/mobile test:android:device`.

### T-P2-072 · Confirm posting packages from real samples (S)

- **Slice:** S-P2-08 · **Size:** S
- **Spec:** F1.1 ("Collect identifiers from official store listings and real samples, never from guesses"); facts pkg-gopay, pkg-shopeepay, pkg-bni, pkg-bsi; VERIFIED_FACTS device test 29; ADR-062.
- **Depends on:** T-P2-031, T-P2-070.
- **Status:** blocked (GAP-045)
- **Goal:** Know which packages actually post each source's transaction notifications.
- **Acceptance criteria:**
  - From consented samples, confirm which packages post GoPay and ShopeePay transaction notifications and whether the BNI and BSI legacy apps still do.
  - A package that is not yet verified is added with its evidence and allowlisted only through an app release (ADR-062).
  - Results are recorded as identifier evidence and in `docs/PROGRESS.md`.
- **Verification:** `pnpm --filter @finly/admin test:e2e`; `pnpm --filter @finly/mobile check:android-manifest`.

### T-P2-073 · Templates and corpus gate for the first priority source (M)

- **Slice:** S-P2-08 · **Size:** M
- **Spec:** F1.1 ("Start with the priority list from Section 17"); F1 acceptance ("Amount, direction and account are correct for at least 99% of the conformance corpus"); ADR-026; M-044.
- **Depends on:** T-P2-026, T-P2-027, T-P2-032, T-P2-070.
- **Status:** blocked (GAP-010, GAP-045)
- **Goal:** The first real source passes the corpus gate.
- **Acceptance criteria:**
  - For the first source in §17 order, templates are written from real consented samples only.
  - `pnpm conformance` shows identical outputs and at least 99% amount, direction and account accuracy on that source's real samples; the report is attached and the template approved by a second staff member.
  - The source's unknown-format setting is chosen.
  - Each further source gets a new task of this shape when GAP-010 gives the order.
- **Verification:** `pnpm conformance`; `pnpm --filter @finly/mobile conformance:device`; `pnpm --filter @finly/parsers templates:check`.

### T-P2-074 · Staged rollout of the first real source (S)

- **Slice:** S-P2-08 · **Size:** S
- **Spec:** F1.2 ("staged rollout and a kill switch"); ADR-065; M-044.
- **Depends on:** T-P2-033, T-P2-034, T-P2-073.
- **Status:** blocked (GAP-010, GAP-045)
- **Goal:** Enable the first real source carefully.
- **Acceptance criteria:**
  - A signed release with the approved template, approved by a second staff member.
  - Rollout widens in stages through `capture.template.<template_id>`, each widening confirmed by a second staff member.
  - A kill-switch drill: disabling turns new notifications into unknown formats.
  - The edit rate for the source (T-P2-057) is watched during rollout.
- **Verification:** `pnpm --filter @finly/admin test:e2e`; `pnpm --filter @finly/api test:integration`.

### T-P2-075 · Real own-account top-up acceptance (S)

- **Slice:** S-P2-08 · **Size:** S
- **Spec:** F1 acceptance ("An own-account transfer, such as a BCA to GoPay top-up, never appears as spending in reports"); facts pkg-bca-mobile, pkg-gopay.
- **Depends on:** T-P2-048, T-P2-074.
- **Status:** blocked (GAP-010, GAP-045)
- **Goal:** Prove the F1 transfer rule with real sources.
- **Acceptance criteria:**
  - Once both sides of a real top-up have enabled templates, a consented test top-up yields one transfer entry with its fee line and no spending in reports.
- **Verification:** `pnpm --filter @finly/api test:integration`; device run recorded in `docs/PROGRESS.md`.

### T-P2-076 · Three-minute first capture in moderated tests (S)

- **Slice:** S-P2-08 · **Size:** S
- **Spec:** F9 ("Target: on Android, a new user reaches their first auto-captured, confirmed transaction within 3 minutes in moderated usability tests").
- **Depends on:** T-P2-063, T-P2-074.
- **Status:** blocked (GAP-010, GAP-045)
- **Goal:** Check F9's onboarding target with a real source.
- **Acceptance criteria:**
  - Moderated sessions on Android with a real enabled source measure the time from first launch to the first confirmed auto-captured transaction, using the step durations of T-P2-063.
  - The result is recorded in `docs/PROGRESS.md`, and every issue found becomes a task.
- **Verification:** review of the recorded sessions.

---

## Checkpoint

### T-P2-999 · Checkpoint (S)

- **Slice:** P2 checkpoint · **Size:** S
- **Spec:** plan P2 checkpoint; F1 acceptance criteria for notifications; THREAT_MODEL 8.2, 8.8 (P2).
- **Depends on:** T-P2-017, T-P2-027, T-P2-028, T-P2-029, T-P2-036, T-P2-037, T-P2-040, T-P2-045, T-P2-048, T-P2-054, T-P2-055, T-P2-057, T-P2-059, T-P2-064, T-P2-066, T-P2-068, T-P2-070, T-P2-077, T-P2-078, T-P2-079.
- **Status:** todo
- **Goal:** Demonstrate and verify phase P2, and record the result before P3 starts.
- **Acceptance criteria:**
  1. On a physical Android device with the app in the background, a replayed allowlisted notification (synthetic `demo_bank`) produces a correct pending entry within 5 seconds, confirmed in the Review Inbox.
  2. The instrumentation test proves non-allowlisted notifications are never persisted, logged or transmitted, a re-signed test package is dropped if the M-037 spike succeeded, and OTP-shaped texts are dropped.
  3. TypeScript and Kotlin outputs are identical on 100% of the corpus; every enabled real source meets 99% on real samples (with none enabled, the report says so).
  4. A synthetic top-up between two DEMO accounts never appears as spending; revoking Notification Access shows the Beranda warning on the next open.
  5. A template approval by its own author is refused; a tampered or rolled-back registry release is rejected by the app and the module.
  6. Every task in this file is done or marked blocked with its GAP ids (T-P2-049, T-P2-056 and T-P2-071 to T-P2-076 at the time of writing).
  7. `docs/PROGRESS.md` records the date, the commands run, their results and who approved the checkpoint; `tasks/todo.md` shows P2 done and points to P3.
- **Verification:**

```text
pnpm verify
pnpm conformance
pnpm --filter @finly/parsers templates:check
pnpm --filter @finly/mobile test:android
pnpm --filter @finly/mobile test:android:device
pnpm --filter @finly/mobile conformance:device
pnpm --filter @finly/mobile check:android-manifest
pnpm --filter @finly/db test:rls
pnpm --filter @finly/db test:invariants
pnpm --filter @finly/api test:integration
pnpm --filter @finly/api test:authz
pnpm --filter @finly/admin test:e2e
pnpm --filter @finly/mobile test:e2e
pnpm --filter @finly/web test:e2e
pnpm turbo run test:scrub
eas build --profile development --platform android
pnpm --filter @finly/mobile demo:replay
```

- **Notes:** The list adds `conformance:device`, `test:rls`, `test:invariants`, the mobile and web E2E suites, the build and the replay to the plan's P2 command list, because P2 tasks introduce them. The web E2E suite covers only the category rule screens (T-P2-079); the web Review Inbox is P3.
