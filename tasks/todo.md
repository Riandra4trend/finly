# Finly task board

Status: Draft for approval (2026-09-28)

> **MVP build profile active (2026-09-28).** The product owner chose an MVP of P1 to P5 built in parallel streams; `docs/MVP.md` is the binding contract and overrides the per-task process on this board until the MVP is done. MVP progress is logged in `docs/PROGRESS.md`; the tasks below remain the production backlog.

**Scope.** This is the §0.1 `tasks/todo.md`: the index and status board for all 611 tasks in `tasks/todo/`, phases P0 to P8 of [tasks/plan.md](plan.md). It covers what the plan covers: §0 to §6 and F1 to F14 in full, F15 up to where the spec text stops, and F16 to F21 only to the depth of their §2 scope lines and cross-references. Work that needs a missing section (§7, §8.1, §8.3, §8.4, §11, §12, §17, the rest of F15, the detail of F16 to F21) is listed as blocked with its GAP id; see [docs/OPEN_QUESTIONS.md](../docs/OPEN_QUESTIONS.md). Today: 2 tasks are done, 519 are todo and 90 are blocked. No task starts until the product owner approves the plan (§0.1).

## How to use this board

- **Pick the next task.** Work the phases in order. A phase starts only after the previous phase's checkpoint (T-Pn-999) is recorded in `docs/PROGRESS.md` (plan section 1). Inside the current phase, take the lowest-numbered `todo` task whose "Depends on" entries are all `done`; the checkpoint is last. Load this file and that one phase file only (§0.2); the task lists the spec sections, ADRs and facts it needs.
- **Status values.** `todo`; `in progress`; `done`; `blocked (GAP-NNN, ...)` waits for those answers. `todo (GAP-NNN X default)` proceeds on the recommended option X and is revisited when the gap is answered. A checkpoint may close with some tasks still blocked when its phase file says so.
- **Update status** in the same PR as the task: change the row here and the task's **Status** line in its phase file, and add a dated entry to `docs/PROGRESS.md` saying how it was verified (plan section 2). When a gap closes, rewrite the affected tasks to the answer, then set them to `todo` in both places.
- **Links.** Each id links to its task in the phase file. The plan, slices, checkpoints and definition of done are in [tasks/plan.md](plan.md).

## Phases

| Phase | Name | Tasks | Todo | Blocked | First task | File |
|---|---|---|---|---|---|---|
| P0 | Foundations and spikes | 80 | 76 | 2 | T-P0-001 | [P0-foundations.md](todo/P0-foundations.md) |
| P1 | Identity, security and the personal ledger | 88 | 83 | 5 | T-P1-001 | [P1-identity-ledger.md](todo/P1-identity-ledger.md) |
| P2 | Android notification capture | 80 | 72 | 8 | T-P2-001 | [P2-android-capture.md](todo/P2-android-capture.md) |
| P3 | Email, iOS and import capture | 48 | 44 | 4 | T-P3-001 | [P3-email-ios-import.md](todo/P3-email-ios-import.md) |
| P4 | Social, circles and realtime | 54 | 50 | 4 | T-P4-001 | [P4-social-realtime.md](todo/P4-social-realtime.md) |
| P5 | Bills, splitting and settlement | 107 | 94 | 13 | T-P5-001 | [P5-bills-settlement.md](todo/P5-bills-settlement.md) |
| P6 | Planning, reports and insights | 53 | 47 | 6 | T-P6-001 | [P6-planning-reports.md](todo/P6-planning-reports.md) |
| P7 | Remaining scope at available depth | 48 | 24 | 24 | T-P7-001 | [P7-remaining-scope.md](todo/P7-remaining-scope.md) |
| P8 | Launch hardening | 53 | 29 | 24 | T-P8-001 | [P8-launch-hardening.md](todo/P8-launch-hardening.md) |

## P0 Foundations and spikes

Tasks: 80 (2 done, 76 todo, 2 blocked). File: [tasks/todo/P0-foundations.md](todo/P0-foundations.md).

| Id | Title | Size | Depends on | Status |
|---|---|---|---|---|
| [T-P0-001](todo/P0-foundations.md#t-p0-001--root-workspace-and-pinned-toolchain-s) | Root workspace and pinned toolchain | S | none | done |
| [T-P0-002](todo/P0-foundations.md#t-p0-002--strict-tsconfig-presets-two-typescript-compilers-and-vitest-s) | Strict tsconfig presets, two TypeScript compilers and vitest | S | T-P0-001 | done |
| [T-P0-003](todo/P0-foundations.md#t-p0-003--shared-and-server-package-skeletons-s) | Shared and server package skeletons | S | T-P0-002 | todo |
| [T-P0-004](todo/P0-foundations.md#t-p0-004--eslint-config-with-boundary-rules-and-security-bans-m) | ESLint config with boundary rules and security bans | M | T-P0-003 | todo |
| [T-P0-005](todo/P0-foundations.md#t-p0-005--workspace-dependency-graph-check-s) | Workspace dependency graph check | S | T-P0-003 | todo |
| [T-P0-006](todo/P0-foundations.md#t-p0-006--ci-pipeline-and-protected-main-m) | CI pipeline and protected main | M | T-P0-004, T-P0-005 | todo |
| [T-P0-007](todo/P0-foundations.md#t-p0-007--renovate-security-fast-lane-and-dependency-register-s) | Renovate, security fast lane and dependency register | S | T-P0-006 | todo |
| [T-P0-008](todo/P0-foundations.md#t-p0-008--property-test-library-s) | Property-test library | S | T-P0-003, T-P0-006 | todo |
| [T-P0-009](todo/P0-foundations.md#t-p0-009--local-compose-stack-m) | Local compose stack | M | T-P0-001 | todo |
| [T-P0-010](todo/P0-foundations.md#t-p0-010--provider-selection-production-mock-guard-and-demo-patterns-s) | Provider selection, production mock guard and DEMO patterns | S | T-P0-003 | todo |
| [T-P0-011](todo/P0-foundations.md#t-p0-011--object-storage-adapter-s) | Object storage adapter | S | T-P0-009, T-P0-010 | todo |
| [T-P0-012](todo/P0-foundations.md#t-p0-012--newid-with-uuidv7-s) | `newId()` with UUIDv7 | S | T-P0-003, T-P0-008 | todo |
| [T-P0-013](todo/P0-foundations.md#t-p0-013--money-type-on-dinerojs-bigint-m) | Money type on dinero.js bigint | M | T-P0-003, T-P0-008 | todo |
| [T-P0-014](todo/P0-foundations.md#t-p0-014--keypad-amount-and-shorthand-parser-s) | Keypad amount and shorthand parser | S | T-P0-013 | todo |
| [T-P0-015](todo/P0-foundations.md#t-p0-015--allocatelargestremainder-s) | `allocateLargestRemainder` | S | T-P0-013, T-P0-008 | todo |
| [T-P0-016](todo/P0-foundations.md#t-p0-016--local-days-months-and-pay-cycle-periods-s) | Local days, months and pay-cycle periods | S | T-P0-003 | todo |
| [T-P0-017](todo/P0-foundations.md#t-p0-017--recurring-schedules-and-quiet-hours-s) | Recurring schedules and quiet hours | S | T-P0-016 | todo |
| [T-P0-018](todo/P0-foundations.md#t-p0-018--exact-rational-arithmetic-s) | Exact rational arithmetic | S | T-P0-003, T-P0-008 | todo |
| [T-P0-019](todo/P0-foundations.md#t-p0-019--split-engine-items-weights-and-discounts-m) | Split engine: items, weights and discounts | M | T-P0-015, T-P0-018 | todo |
| [T-P0-020](todo/P0-foundations.md#t-p0-020--split-engine-charges-and-tax-bases-m) | Split engine: charges and tax bases | M | T-P0-019 | todo |
| [T-P0-021](todo/P0-foundations.md#t-p0-021--split-engine-modes-rounding-and-exact-shares-m) | Split engine: modes, rounding and exact shares | M | T-P0-020 | todo |
| [T-P0-022](todo/P0-foundations.md#t-p0-022--kenapa-segini-breakdown-s) | "kenapa segini?" breakdown | S | T-P0-021 | todo |
| [T-P0-023](todo/P0-foundations.md#t-p0-023--per-bill-nets-circle-balances-and-debt-simplification-m) | Per-bill nets, circle balances and debt simplification | M | T-P0-021 | todo |
| [T-P0-024](todo/P0-foundations.md#t-p0-024--7-worked-example-golden-tests-s) | §7 worked-example golden tests | S | T-P0-021, T-P0-023 | blocked (GAP-002, GAP-003) |
| [T-P0-025](todo/P0-foundations.md#t-p0-025--packagesdb-migration-commands-and-the-sql-migration-spike-m) | `packages/db`, migration commands and the SQL-migration spike | M | T-P0-003, T-P0-009 | todo |
| [T-P0-026](todo/P0-foundations.md#t-p0-026--standard-columns-and-enum-checks-from-zod-s) | Standard columns and enum CHECKs from zod | S | T-P0-025 | todo |
| [T-P0-027](todo/P0-foundations.md#t-p0-027--database-roles-rls-helpers-and-the-testrls-harness-m) | Database roles, RLS helpers and the `test:rls` harness | M | T-P0-026 | todo |
| [T-P0-028](todo/P0-foundations.md#t-p0-028--repository-transaction-wrapper-with-set-local-context-s) | Repository transaction wrapper with `SET LOCAL` context | S | T-P0-027, T-P0-010 | todo |
| [T-P0-029](todo/P0-foundations.md#t-p0-029--users-and-profiles-stubs-s) | `users` and `profiles` stubs | S | T-P0-027 | todo |
| [T-P0-030](todo/P0-foundations.md#t-p0-030--ledger-tables-m) | Ledger tables | M | T-P0-029 | todo |
| [T-P0-031](todo/P0-foundations.md#t-p0-031--invariants-i-1-and-i-3-balanced-entries-immutable-lines-m) | Invariants I-1 and I-3: balanced entries, immutable lines | M | T-P0-030 | todo |
| [T-P0-032](todo/P0-foundations.md#t-p0-032--invariants-i-4-and-i-5-append-only-tables-and-the-deletion-exception-m) | Invariants I-4 and I-5, append-only tables and the deletion exception | M | T-P0-031 | todo |
| [T-P0-033](todo/P0-foundations.md#t-p0-033--platform-tables-idempotency-keys-outbox-change-feed-audit-log-data-keys-m) | Platform tables: idempotency keys, outbox, change feed, audit log, data keys | M | T-P0-029, T-P0-032 | todo |
| [T-P0-034](todo/P0-foundations.md#t-p0-034--demo-seed-and-database-ci-gates-s) | DEMO seed and database CI gates | S | T-P0-006, T-P0-010, T-P0-032, T-P0-033 | todo |
| [T-P0-035](todo/P0-foundations.md#t-p0-035--nestjs-12-on-fastify-5-the-esm-spike-and-v1health-m) | NestJS 12 on Fastify 5, the ESM spike and `/v1/health` | M | T-P0-028, T-P0-009 | todo |
| [T-P0-036](todo/P0-foundations.md#t-p0-036--openapi-31-emit-and-validate-m) | OpenAPI 3.1 emit and validate | M | T-P0-035 | todo |
| [T-P0-037](todo/P0-foundations.md#t-p0-037--generated-api-client-s) | Generated api-client | S | T-P0-036 | todo |
| [T-P0-038](todo/P0-foundations.md#t-p0-038--zod-validation-response-serialization-and-problemjson-errors-m) | zod validation, response serialization and problem+json errors | M | T-P0-036, T-P0-013 | todo |
| [T-P0-039](todo/P0-foundations.md#t-p0-039--idempotency-key-on-every-mutating-request-m) | `Idempotency-Key` on every mutating request | M | T-P0-038, T-P0-033, T-P0-028 | todo |
| [T-P0-040](todo/P0-foundations.md#t-p0-040--request-transaction-etagif-match-and-cursor-pagination-m) | Request transaction, ETag/If-Match and cursor pagination | M | T-P0-038, T-P0-028 | todo |
| [T-P0-041](todo/P0-foundations.md#t-p0-041--rate-limits-in-valkey-s) | Rate limits in Valkey | S | T-P0-035 | todo |
| [T-P0-042](todo/P0-foundations.md#t-p0-042--testauthz-registry-skeleton-s) | `test:authz` registry skeleton | S | T-P0-036 | todo |
| [T-P0-043](todo/P0-foundations.md#t-p0-043--worker-on-bullmq-6-and-valkey-s) | Worker on BullMQ 6 and Valkey | S | T-P0-028, T-P0-009 | todo |
| [T-P0-044](todo/P0-foundations.md#t-p0-044--outbox-writer-and-relay-m) | Outbox writer and relay | M | T-P0-033, T-P0-035, T-P0-043 | todo |
| [T-P0-045](todo/P0-foundations.md#t-p0-045--idempotent-handlers-and-the-demo-outbox-job-s) | Idempotent handlers and the DEMO outbox job | S | T-P0-044 | todo |
| [T-P0-046](todo/P0-foundations.md#t-p0-046--inbound-email-skeleton-with-eml-fixtures-s) | inbound-email skeleton with `.eml` fixtures | S | T-P0-011, T-P0-028 | todo |
| [T-P0-047](todo/P0-foundations.md#t-p0-047--ml-service-skeleton-on-python-314-m) | ML service skeleton on Python 3.14 | M | T-P0-006 | todo |
| [T-P0-048](todo/P0-foundations.md#t-p0-048--ml-contract-check-and-fixture-client-s) | ML contract check and fixture client | S | T-P0-047, T-P0-043 | todo |
| [T-P0-049](todo/P0-foundations.md#t-p0-049--mobile-shell-on-expo-sdk-57-m) | Mobile shell on Expo SDK 57 | M | T-P0-003, T-P0-006 | todo |
| [T-P0-050](todo/P0-foundations.md#t-p0-050--i18n-catalogs-and-use-intl-on-mobile-s) | i18n catalogs and use-intl on mobile | S | T-P0-049 | todo |
| [T-P0-051](todo/P0-foundations.md#t-p0-051--hermes-device-spike-intl-bigint-time-zones-and-secure-random-s) | Hermes device spike: Intl, BigInt, time zones and secure random | S | T-P0-050, T-P0-012, T-P0-013, T-P0-016 | todo |
| [T-P0-052](todo/P0-foundations.md#t-p0-052--sqlcipher-and-drizzle-on-the-device-and-the-secure-store-wrapper-m) | SQLCipher and Drizzle on the device, and the secure-store wrapper | M | T-P0-049 | todo |
| [T-P0-053](todo/P0-foundations.md#t-p0-053--design-tokens-for-web-and-react-native-s) | Design tokens for web and React Native | S | T-P0-003 | todo |
| [T-P0-054](todo/P0-foundations.md#t-p0-054--web-shell-on-nextjs-163-m) | Web shell on Next.js 16.3 | M | T-P0-053, T-P0-050 | todo |
| [T-P0-055](todo/P0-foundations.md#t-p0-055--pwa-manifest-offline-shell-and-web-security-headers-s) | PWA manifest, offline shell and web security headers | S | T-P0-054 | todo |
| [T-P0-056](todo/P0-foundations.md#t-p0-056--admin-shell-with-mock-oidc-and-the-mfa-check-m) | Admin shell with mock OIDC and the MFA check | M | T-P0-054, T-P0-009 | todo |
| [T-P0-057](todo/P0-foundations.md#t-p0-057--e2e-and-accessibility-harness-m) | E2E and accessibility harness | M | T-P0-055, T-P0-056, T-P0-050 | todo |
| [T-P0-058](todo/P0-foundations.md#t-p0-058--android-manifest-guard-and-16-kb-alignment-check-m) | Android manifest guard and 16 KB alignment check | M | T-P0-052, T-P0-006 | todo |
| [T-P0-059](todo/P0-foundations.md#t-p0-059--structured-logs-the-allowlist-redactor-and-testscrub-m) | Structured logs, the allowlist redactor and `test:scrub` | M | T-P0-035, T-P0-043, T-P0-046 | todo |
| [T-P0-060](todo/P0-foundations.md#t-p0-060--opentelemetry-traces-from-api-through-worker-and-ml-m) | OpenTelemetry traces from API through worker and ML | M | T-P0-059, T-P0-044, T-P0-048 | todo |
| [T-P0-061](todo/P0-foundations.md#t-p0-061--sentry-with-explicit-datacollection-and-a-shared-scrubber-m) | Sentry with explicit `dataCollection` and a shared scrubber | M | T-P0-059, T-P0-049, T-P0-054, T-P0-056 | todo |
| [T-P0-062](todo/P0-foundations.md#t-p0-062--analytics-catalog-and-relay-m) | Analytics catalog and relay | M | T-P0-038, T-P0-041, T-P0-059, T-P0-049, T-P0-054 | todo |
| [T-P0-063](todo/P0-foundations.md#t-p0-063--unleash-and-get-v1config-with-fail-closed-defaults-m) | Unleash and `GET /v1/config` with fail-closed defaults | M | T-P0-040, T-P0-037, T-P0-049, T-P0-054, T-P0-009 | todo |
| [T-P0-064](todo/P0-foundations.md#t-p0-064--flag-changes-mirrored-into-audit_logs-s) | Flag changes mirrored into `audit_logs` | S | T-P0-063, T-P0-033 | todo |
| [T-P0-065](todo/P0-foundations.md#t-p0-065--sca-on-every-pull-request-and-nightly-s) | SCA on every pull request and nightly | S | T-P0-006, T-P0-007 | todo |
| [T-P0-066](todo/P0-foundations.md#t-p0-066--secret-scanning-s) | Secret scanning | S | T-P0-006 | todo |
| [T-P0-067](todo/P0-foundations.md#t-p0-067--typescript-fuzzing-setup-and-the-first-target-s) | TypeScript fuzzing setup and the first target | S | T-P0-008, T-P0-014, T-P0-006 | todo |
| [T-P0-068](todo/P0-foundations.md#t-p0-068--terraform-configuration-scanner-s) | Terraform configuration scanner | S | T-P0-006 | todo |
| [T-P0-069](todo/P0-foundations.md#t-p0-069--sca-for-uv-gradle-cocoapods-and-container-images-s) | SCA for uv, Gradle, CocoaPods and container images | S | T-P0-065, T-P0-047, T-P0-058, T-P0-077 | todo |
| [T-P0-070](todo/P0-foundations.md#t-p0-070--native-share-extension-target-m) | Native share extension target | M | T-P0-049 | todo |
| [T-P0-071](todo/P0-foundations.md#t-p0-071--app-group-inbox-module-and-extension-memory-measurement-m) | `app-group-inbox` module and extension memory measurement | M | T-P0-070 | todo |
| [T-P0-072](todo/P0-foundations.md#t-p0-072--catat-transaksi-app-intent-stub-m) | "Catat transaksi" App Intent stub | M | T-P0-070, T-P0-063 | todo |
| [T-P0-073](todo/P0-foundations.md#t-p0-073--region-spike-in-ap-southeast-3-m) | Region spike in ap-southeast-3 | M | none (needs AWS account access) | todo |
| [T-P0-074](todo/P0-foundations.md#t-p0-074--terraform-foundation-for-dev-state-network-kms-and-secrets-m) | Terraform foundation for dev: state, network, KMS and secrets | M | T-P0-073, T-P0-068 | todo |
| [T-P0-075](todo/P0-foundations.md#t-p0-075--terraform-data-tier-for-dev-m) | Terraform data tier for dev | M | T-P0-074 | todo |
| [T-P0-076](todo/P0-foundations.md#t-p0-076--terraform-compute-and-edge-for-dev-m) | Terraform compute and edge for dev | M | T-P0-075 | todo |
| [T-P0-077](todo/P0-foundations.md#t-p0-077--container-images-built-by-ci-m) | Container images built by CI | M | T-P0-035, T-P0-043, T-P0-046, T-P0-047, T-P0-054, T-P0-056, T-P0-006 | todo |
| [T-P0-078](todo/P0-foundations.md#t-p0-078--deploy-main-to-dev-with-migration-and-smoke-test-m) | Deploy `main` to dev with migration and smoke test | M | T-P0-076, T-P0-077, T-P0-034, T-P0-045, T-P0-063 | todo |
| [T-P0-079](todo/P0-foundations.md#t-p0-079--reconcile-the-plan-with-the-restored-spec-m) | Reconcile the plan with the restored spec | M | none | blocked (GAP-001, GAP-018) |
| [T-P0-999](todo/P0-foundations.md#t-p0-999--checkpoint-m) | Phase P0 checkpoint | M | every T-P0 task except T-P0-024 and T-P0-079 | todo |

## P1 Identity, security and the personal ledger

Tasks: 88 (83 todo, 5 blocked). File: [tasks/todo/P1-identity-ledger.md](todo/P1-identity-ledger.md).

| Id | Title | Size | Depends on | Status |
|---|---|---|---|---|
| [T-P1-001](todo/P1-identity-ledger.md#t-p1-001--users-profiles-and-auth-identities-tables-m) | Users, profiles and auth identities tables | M | S-P0-03, S-P0-05 | todo |
| [T-P1-002](todo/P1-identity-ledger.md#t-p1-002--kms-interface-file-mock-and-per-user-data-keys-m) | KMS interface, file mock and per-user data keys | M | S-P0-02, S-P0-05, S-P0-12 | todo |
| [T-P1-003](todo/P1-identity-ledger.md#t-p1-003--field-encryption-blind-indexes-and-keyed-verifiers-m) | Field encryption, blind indexes and keyed verifiers | M | T-P1-002 | todo |
| [T-P1-004](todo/P1-identity-ledger.md#t-p1-004--otpprovider-and-outbound-email-interfaces-with-mocks-s) | OtpProvider and outbound email interfaces with mocks | S | S-P0-02, S-P0-09 | todo |
| [T-P1-005](todo/P1-identity-ledger.md#t-p1-005--otp-challenges-start-resend-and-verify-m) | OTP challenges: start, resend and verify | M | T-P1-001, T-P1-003, T-P1-004, S-P0-06 | todo |
| [T-P1-006](todo/P1-identity-ledger.md#t-p1-006--otp-send-controls-and-abuse-metrics-m) | OTP send controls and abuse metrics | M | T-P1-005 | todo |
| [T-P1-007](todo/P1-identity-ledger.md#t-p1-007--sign-up-and-sign-in-on-a-verified-code-devices-and-sessions-m) | Sign-up and sign-in on a verified code: devices and sessions | M | T-P1-002, T-P1-005 | todo |
| [T-P1-008](todo/P1-identity-ledger.md#t-p1-008--access-tokens-per-request-session-check-and-audience-separation-m) | Access tokens, per-request session check and audience separation | M | T-P1-007 | todo |
| [T-P1-009](todo/P1-identity-ledger.md#t-p1-009--refresh-rotation-family-revocation-and-sign-out-m) | Refresh rotation, family revocation and sign-out | M | T-P1-008 | todo |
| [T-P1-010](todo/P1-identity-ledger.md#t-p1-010--device-list-and-remote-sign-out-s) | Device list and remote sign-out | S | T-P1-009 | todo |
| [T-P1-011](todo/P1-identity-ledger.md#t-p1-011--me-profile-and-the-live-username-check-m) | Me, profile and the live username check | M | T-P1-001, T-P1-008 | todo |
| [T-P1-012](todo/P1-identity-ledger.md#t-p1-012--signed-attachment-uploads-for-avatars-m) | Signed attachment uploads for avatars | M | T-P1-008, S-P0-02 | todo |
| [T-P1-013](todo/P1-identity-ledger.md#t-p1-013--integrity-signals-on-the-server-log-only-s) | Integrity signals on the server, log-only | S | T-P1-005 | todo |
| [T-P1-014](todo/P1-identity-ledger.md#t-p1-014--integrity-evidence-from-android-and-ios-m) | Integrity evidence from Android and iOS | M | T-P1-013, S-P0-08 | todo |
| [T-P1-015](todo/P1-identity-ledger.md#t-p1-015--mobile-token-storage-and-the-api-client-session-layer-s) | Mobile token storage and the api-client session layer | S | T-P1-009, S-P0-08 | todo |
| [T-P1-016](todo/P1-identity-ledger.md#t-p1-016--mobile-sign-in-with-phone-and-email-otp-m) | Mobile sign-in with phone and email OTP | M | T-P1-005, T-P1-015 | todo |
| [T-P1-017](todo/P1-identity-ledger.md#t-p1-017--mobile-profile-and-device-screens-m) | Mobile profile and device screens | M | T-P1-010, T-P1-011, T-P1-012, T-P1-016 | todo |
| [T-P1-018](todo/P1-identity-ledger.md#t-p1-018--web-sign-in-and-the-refresh-cookie-session-m) | Web sign-in and the refresh-cookie session | M | T-P1-009, S-P0-08 | todo |
| [T-P1-019](todo/P1-identity-ledger.md#t-p1-019--age-check-at-sign-up-s) | Age check at sign-up | S | T-P1-007 | blocked (GAP-034) |
| [T-P1-020](todo/P1-identity-ledger.md#t-p1-020--default-category-catalogue-and-per-user-copies-m) | Default category catalogue and per-user copies | M | T-P1-007, S-P0-05 | todo |
| [T-P1-021](todo/P1-identity-ledger.md#t-p1-021--bank-registry-with-unverified-reference-rows-m) | Bank registry with unverified reference rows | M | S-P0-05, S-P0-06 | todo |
| [T-P1-022](todo/P1-identity-ledger.md#t-p1-022--posting-functions-for-expenses-income-and-opening-balances-s) | Posting functions for expenses, income and opening balances | S | S-P0-03 | todo |
| [T-P1-023](todo/P1-identity-ledger.md#t-p1-023--postentries-one-transaction-for-every-posting-side-effect-m) | postEntries(): one transaction for every posting side effect | M | T-P1-020, T-P1-022, S-P0-05, S-P0-07 | todo |
| [T-P1-024](todo/P1-identity-ledger.md#t-p1-024--ledger-property-tests-on-random-ledgers-s) | Ledger property tests on random ledgers | S | T-P1-023 | todo |
| [T-P1-025](todo/P1-identity-ledger.md#t-p1-025--accounts-api-for-every-f10-type-m) | Accounts API for every F10 type | M | T-P1-021, T-P1-023 | todo |
| [T-P1-026](todo/P1-identity-ledger.md#t-p1-026--manual-expense-and-income-api-with-list-and-detail-m) | Manual expense and income API with list and detail | M | T-P1-025 | todo |
| [T-P1-027](todo/P1-identity-ledger.md#t-p1-027--aggregates-rebuild-on-a-timezone-change-s) | aggregates-rebuild on a timezone change | S | T-P1-011, T-P1-026 | todo |
| [T-P1-028](todo/P1-identity-ledger.md#t-p1-028--demo-ledger-seed-through-the-posting-code-s) | DEMO ledger seed through the posting code | S | T-P1-025, T-P1-026 | todo |
| [T-P1-029](todo/P1-identity-ledger.md#t-p1-029--mobile-accounts-screens-m) | Mobile accounts screens | M | T-P1-016, T-P1-025 | todo |
| [T-P1-030](todo/P1-identity-ledger.md#t-p1-030--mobile-amount-first-entry-keypad-m) | Mobile amount-first entry keypad | M | T-P1-026, T-P1-029 | todo |
| [T-P1-031](todo/P1-identity-ledger.md#t-p1-031--web-accounts-and-manual-entry-m) | Web accounts and manual entry | M | T-P1-018, T-P1-025, T-P1-026 | todo |
| [T-P1-032](todo/P1-identity-ledger.md#t-p1-032--sync-changes-endpoint-m) | Sync changes endpoint | M | T-P1-023, T-P1-026 | todo |
| [T-P1-033](todo/P1-identity-ledger.md#t-p1-033--mobile-local-schema-and-migrations-m) | Mobile local schema and migrations | M | T-P1-015, S-P0-08 | todo |
| [T-P1-034](todo/P1-identity-ledger.md#t-p1-034--offline-create-with-local-posting-and-an-outbox-row-m) | Offline create with local posting and an outbox row | M | T-P1-022, T-P1-030, T-P1-033 | todo |
| [T-P1-035](todo/P1-identity-ledger.md#t-p1-035--outbox-drainer-conflicts-and-gagal-disinkronkan-m) | Outbox drainer, conflicts and "Gagal disinkronkan" | M | T-P1-034 | todo |
| [T-P1-036](todo/P1-identity-ledger.md#t-p1-036--pull-sync-with-tombstones-and-full-resync-s) | Pull sync with tombstones and full resync | S | T-P1-032, T-P1-033 | todo |
| [T-P1-037](todo/P1-identity-ledger.md#t-p1-037--lost-response-retry-test-end-to-end-s) | Lost-response retry test end to end | S | T-P1-035, T-P1-036 | todo |
| [T-P1-038](todo/P1-identity-ledger.md#t-p1-038--pin-verifier-and-setting-the-pin-m) | PIN verifier and setting the PIN | M | T-P1-001, T-P1-003 | todo |
| [T-P1-039](todo/P1-identity-ledger.md#t-p1-039--step-up-with-the-pin-and-wrong-pin-lockouts-m) | Step-up with the PIN and wrong-PIN lockouts | M | T-P1-009, T-P1-038 | todo |
| [T-P1-040](todo/P1-identity-ledger.md#t-p1-040--requiresrecentauth-guard-and-step-up-rows-in-testauthz-s) | @RequiresRecentAuth guard and step-up rows in test:authz | S | T-P1-039 | todo |
| [T-P1-041](todo/P1-identity-ledger.md#t-p1-041--biometric-step-up-device-spike-s) | Biometric step-up device spike | S | S-P0-08 | todo |
| [T-P1-042](todo/P1-identity-ledger.md#t-p1-042--biometric-step-up-on-the-server-m) | Biometric step-up on the server | M | T-P1-003, T-P1-040 | todo |
| [T-P1-043](todo/P1-identity-ledger.md#t-p1-043--mobile-pin-local-verifier-and-app-lock-m) | Mobile PIN, local verifier and app lock | M | T-P1-016, T-P1-038 | todo |
| [T-P1-044](todo/P1-identity-ledger.md#t-p1-044--mobile-biometric-unlock-and-step-up-sheet-m) | Mobile biometric unlock and step-up sheet | M | T-P1-041, T-P1-042, T-P1-043 | todo |
| [T-P1-045](todo/P1-identity-ledger.md#t-p1-045--screen-protection-on-ios-and-android-s) | Screen protection on iOS and Android | S | T-P1-043 | todo |
| [T-P1-046](todo/P1-identity-ledger.md#t-p1-046--android-recents-thumbnail-s) | Android Recents thumbnail | S | T-P1-045 | blocked (GAP-063) |
| [T-P1-047](todo/P1-identity-ledger.md#t-p1-047--mode-privasi-on-mobile-and-web-s) | "Mode privasi" on mobile and web | S | T-P1-011, T-P1-029, T-P1-031 | todo |
| [T-P1-048](todo/P1-identity-ledger.md#t-p1-048--keychain-wipe-after-reinstall-and-backup-exclusion-s) | Keychain wipe after reinstall and backup exclusion | S | T-P1-015, T-P1-033 | todo |
| [T-P1-049](todo/P1-identity-ledger.md#t-p1-049--web-pin-step-up-and-idle-timeout-s) | Web PIN step-up and idle timeout | S | T-P1-018, T-P1-039 | todo |
| [T-P1-050](todo/P1-identity-ledger.md#t-p1-050--securitylock-guard-s) | SecurityLock guard | S | T-P1-040 | todo |
| [T-P1-051](todo/P1-identity-ledger.md#t-p1-051--pending-devices-refused-on-api-13-actions-s) | Pending devices refused on API 1.3 actions | S | T-P1-010, T-P1-040 | todo |
| [T-P1-052](todo/P1-identity-ledger.md#t-p1-052--device-approval-m) | Device approval | M | T-P1-051 | todo |
| [T-P1-053](todo/P1-identity-ledger.md#t-p1-053--new-device-alerts-m) | New-device alerts | M | T-P1-004, T-P1-051, S-P0-07 | todo |
| [T-P1-054](todo/P1-identity-ledger.md#t-p1-054--phone-and-email-change-with-the-24-hour-lock-m) | Phone and email change with the 24-hour lock | M | T-P1-005, T-P1-050, T-P1-053 | todo |
| [T-P1-055](todo/P1-identity-ledger.md#t-p1-055--mobile-approvals-contact-changes-and-lock-notices-m) | Mobile: approvals, contact changes and lock notices | M | T-P1-017, T-P1-044, T-P1-052, T-P1-054 | todo |
| [T-P1-056](todo/P1-identity-ledger.md#t-p1-056--sim-swap-abuse-case-as-one-scripted-test-s) | SIM-swap abuse case as one scripted test | S | T-P1-052, T-P1-053, T-P1-054 | todo |
| [T-P1-057](todo/P1-identity-ledger.md#t-p1-057--pin-reset-recovery-and-final-pending-device-rules-m) | PIN reset, recovery and final pending-device rules | M | T-P1-052 | blocked (GAP-055) |
| [T-P1-058](todo/P1-identity-ledger.md#t-p1-058--federated-token-verification-and-sign-in-with-google-m) | Federated token verification and Sign in with Google | M | T-P1-003, T-P1-007 | todo |
| [T-P1-059](todo/P1-identity-ledger.md#t-p1-059--sign-in-with-apple-m) | Sign in with Apple | M | T-P1-058 | todo |
| [T-P1-060](todo/P1-identity-ledger.md#t-p1-060--apple-server-to-server-notifications-m) | Apple server-to-server notifications | M | T-P1-059 | todo |
| [T-P1-061](todo/P1-identity-ledger.md#t-p1-061--linking-and-unlinking-sign-in-identities-m) | Linking and unlinking sign-in identities | M | T-P1-040, T-P1-058, T-P1-059 | todo |
| [T-P1-062](todo/P1-identity-ledger.md#t-p1-062--mobile-google-and-apple-sign-in-and-identities-screen-m) | Mobile Google and Apple sign-in and identities screen | M | T-P1-016, T-P1-059, T-P1-061 | todo |
| [T-P1-063](todo/P1-identity-ledger.md#t-p1-063--web-google-and-apple-sign-in-and-identities-screen-m) | Web Google and Apple sign-in and identities screen | M | T-P1-018, T-P1-049, T-P1-061 | todo |
| [T-P1-064](todo/P1-identity-ledger.md#t-p1-064--link-prompt-for-apple-only-accounts-s) | Link prompt for Apple-only accounts | S | T-P1-060, T-P1-061 | blocked (GAP-056) |
| [T-P1-065](todo/P1-identity-ledger.md#t-p1-065--posting-functions-for-transfers-cards-refunds-adjustments-and-reversals-m) | Posting functions for transfers, cards, refunds, adjustments and reversals | M | T-P1-022, T-P1-024 | todo |
| [T-P1-066](todo/P1-identity-ledger.md#t-p1-066--transfers-and-top-ups-with-fees-s) | Transfers and top-ups with fees | S | T-P1-026, T-P1-065 | todo |
| [T-P1-067](todo/P1-identity-ledger.md#t-p1-067--edits-and-deletes-as-adjustments-reversals-and-annotation-edits-m) | Edits and deletes as adjustments, reversals and annotation edits | M | T-P1-026, T-P1-065, T-P1-077, T-P1-078 | todo |
| [T-P1-068](todo/P1-identity-ledger.md#t-p1-068--refunds-and-update-saldo-m) | Refunds and "Update saldo" | M | T-P1-026, T-P1-065 | todo |
| [T-P1-069](todo/P1-identity-ledger.md#t-p1-069--transaction-filters-day-totals-edit-history-and-bulk-edit-m) | Transaction filters, day totals, edit history and bulk edit | M | T-P1-067, T-P1-077, T-P1-078 | todo |
| [T-P1-070](todo/P1-identity-ledger.md#t-p1-070--transaction-photo-s) | Transaction photo | S | T-P1-012, T-P1-067 | todo |
| [T-P1-071](todo/P1-identity-ledger.md#t-p1-071--mobile-transaction-list-detail-swipe-actions-and-undo-m) | Mobile transaction list, detail, swipe actions and undo | M | T-P1-035, T-P1-069, T-P1-080 | todo |
| [T-P1-072](todo/P1-identity-ledger.md#t-p1-072--mobile-transfer-refund-and-update-saldo-flows-m) | Mobile transfer, refund and "Update saldo" flows | M | T-P1-066, T-P1-068, T-P1-071 | todo |
| [T-P1-073](todo/P1-identity-ledger.md#t-p1-073--web-transaction-table-with-keyboard-navigation-and-bulk-edit-m) | Web transaction table with keyboard navigation and bulk edit | M | T-P1-031, T-P1-069, T-P1-080 | todo |
| [T-P1-074](todo/P1-identity-ledger.md#t-p1-074--web-detail-edit-delete-transfer-refund-and-update-saldo-m) | Web detail, edit, delete, transfer, refund and "Update saldo" | M | T-P1-066, T-P1-067, T-P1-068, T-P1-073 | todo |
| [T-P1-075](todo/P1-identity-ledger.md#t-p1-075--quick-actions-and-the-web--baru-menu-s) | Quick actions and the web "+ Baru" menu | S | T-P1-030, T-P1-031 | todo |
| [T-P1-076](todo/P1-identity-ledger.md#t-p1-076--categories-api-s) | Categories API | S | T-P1-008, T-P1-020 | todo |
| [T-P1-077](todo/P1-identity-ledger.md#t-p1-077--reclassification-posting-m) | Reclassification posting | M | T-P1-023, T-P1-024, T-P1-076 | todo |
| [T-P1-078](todo/P1-identity-ledger.md#t-p1-078--tags-s) | Tags | S | T-P1-026 | todo |
| [T-P1-079](todo/P1-identity-ledger.md#t-p1-079--category-prediction-without-the-classifier-m) | Category prediction without the classifier | M | T-P1-026, T-P1-030, T-P1-031, T-P1-076 | todo |
| [T-P1-080](todo/P1-identity-ledger.md#t-p1-080--mobile-and-web-category-and-tag-management-m) | Mobile and web category and tag management | M | T-P1-030, T-P1-031, T-P1-076, T-P1-078 | todo |
| [T-P1-081](todo/P1-identity-ledger.md#t-p1-081--first-run-state-api-and-step-analytics-s) | First-run state API and step analytics | S | T-P1-011, S-P0-09 | todo |
| [T-P1-082](todo/P1-identity-ledger.md#t-p1-082--mobile-first-run-language-sign-in-profile-app-lock-and-goal-m) | Mobile first run: language, sign-in, profile, app lock and goal | M | T-P1-016, T-P1-017, T-P1-043, T-P1-044, T-P1-081 | todo |
| [T-P1-083](todo/P1-identity-ledger.md#t-p1-083--mobile-first-run-accounts-and-notification-permission-m) | Mobile first run: accounts and notification permission | M | T-P1-021, T-P1-029, T-P1-082 | todo |
| [T-P1-084](todo/P1-identity-ledger.md#t-p1-084--web-first-run-m) | Web first run | M | T-P1-018, T-P1-031, T-P1-049, T-P1-081, T-P1-086 | todo |
| [T-P1-085](todo/P1-identity-ledger.md#t-p1-085--age-step-in-the-first-run-s) | Age step in the first run | S | T-P1-019, T-P1-082, T-P1-084 | blocked (GAP-034) |
| [T-P1-086](todo/P1-identity-ledger.md#t-p1-086--web-profile-and-devices-m) | Web profile and devices | M | T-P1-018, T-P1-010, T-P1-011, T-P1-012 | todo |
| [T-P1-087](todo/P1-identity-ledger.md#t-p1-087--web-approvals-contact-changes-and-lock-notices-m) | Web: approvals, contact changes and lock notices | M | T-P1-049, T-P1-052, T-P1-054, T-P1-086 | todo |
| [T-P1-999](todo/P1-identity-ledger.md#t-p1-999--checkpoint-s) | Phase P1 checkpoint | S | every task above that is not blocked (T-P1-001 to T-P1-084, T-P1-086 and T-P1-087, except T-P1-019, T-P1-046, T-P1-057 and T-P1-064) | todo |

## P2 Android notification capture

Tasks: 80 (72 todo, 8 blocked). File: [tasks/todo/P2-android-capture.md](todo/P2-android-capture.md).

| Id | Title | Size | Depends on | Status |
|---|---|---|---|---|
| [T-P2-001](todo/P2-android-capture.md#t-p2-001--template-schema-core-and-the-synthetic-demo_bank-template-s) | Template schema core and the synthetic demo_bank template | S | S-P0-01, S-P0-03 | todo |
| [T-P2-002](todo/P2-android-capture.md#t-p2-002--registry-and-staff-tables-with-the-demo-source-m) | Registry and staff tables with the DEMO source | M | T-P2-001, S-P0-05, S-P1-01 | todo |
| [T-P2-003](todo/P2-android-capture.md#t-p2-003--capture-and-consent-tables-m) | Capture and consent tables | M | S-P1-01, S-P1-02 | todo |
| [T-P2-004](todo/P2-android-capture.md#t-p2-004--registry-bundle-signing-and-get-v1registrycurrent-m) | Registry bundle, signing and `GET /v1/registry/current` | M | T-P2-002, S-P0-06, S-P0-09, S-P1-01 | todo |
| [T-P2-005](todo/P2-android-capture.md#t-p2-005--notification-capture-module-and-config-plugin-m) | notification-capture module and config plugin | M | S-P0-08 | todo |
| [T-P2-006](todo/P2-android-capture.md#t-p2-006--registry-verification-on-the-phone-m) | Registry verification on the phone | M | T-P2-004, T-P2-005 | todo |
| [T-P2-007](todo/P2-android-capture.md#t-p2-007--kotlin-interpreter-core-m) | Kotlin interpreter core | M | T-P2-001, T-P2-005 | todo |
| [T-P2-008](todo/P2-android-capture.md#t-p2-008--encrypted-capture-queue-m) | Encrypted capture queue | M | T-P2-005, S-P1-01, S-P1-04 | todo |
| [T-P2-009](todo/P2-android-capture.md#t-p2-009--listener-with-the-allowlist-first-check-m) | Listener with the allowlist-first check | M | T-P2-006, T-P2-007, T-P2-008 | todo |
| [T-P2-010](todo/P2-android-capture.md#t-p2-010--consent-api-and-the-capture-disclosure-m) | Consent API and the capture disclosure | M | T-P2-003, T-P2-005 | todo |
| [T-P2-011](todo/P2-android-capture.md#t-p2-011--scoped-capture-credential-m) | Scoped capture credential | M | T-P2-008, T-P2-010 | todo |
| [T-P2-012](todo/P2-android-capture.md#t-p2-012--post-v1capturesbatch-m) | `POST /v1/captures:batch` | M | T-P2-003, T-P2-004, T-P2-011, S-P0-07 | todo |
| [T-P2-013](todo/P2-android-capture.md#t-p2-013--workmanager-batch-sync-m) | WorkManager batch sync | M | T-P2-009, T-P2-011, T-P2-012 | todo |
| [T-P2-014](todo/P2-android-capture.md#t-p2-014--minimal-enrichment-candidate-list-and-confirm-m) | Minimal enrichment, candidate list and confirm | M | T-P2-012, S-P1-02, S-P1-03 | todo |
| [T-P2-015](todo/P2-android-capture.md#t-p2-015--review-inbox-on-android-first-version-m) | Review Inbox on Android, first version | M | T-P2-009, T-P2-013, T-P2-014 | todo |
| [T-P2-016](todo/P2-android-capture.md#t-p2-016--allowlist-instrumentation-test-and-poster-apps-m) | Allowlist instrumentation test and poster apps | M | T-P2-009, T-P2-013 | todo |
| [T-P2-017](todo/P2-android-capture.md#t-p2-017--device-test-pending-entry-within-5-seconds-s) | Device test: pending entry within 5 seconds | S | T-P2-015, T-P2-016 | todo |
| [T-P2-018](todo/P2-android-capture.md#t-p2-018--full-template-and-registry-bundle-schemas-s) | Full template and registry bundle schemas | S | T-P2-001, T-P2-004 | todo |
| [T-P2-019](todo/P2-android-capture.md#t-p2-019--regex-dialect-checker-input-cap-time-budget-and-templatescheck-m) | Regex dialect checker, input cap, time budget and `templates:check` | M | T-P2-018 | todo |
| [T-P2-020](todo/P2-android-capture.md#t-p2-020--indonesian-normalizers-in-typescript-m) | Indonesian normalizers in TypeScript | M | T-P2-018, S-P0-03 | todo |
| [T-P2-021](todo/P2-android-capture.md#t-p2-021--typescript-interpreter-m) | TypeScript interpreter | M | T-P2-019, T-P2-020 | todo |
| [T-P2-022](todo/P2-android-capture.md#t-p2-022--corpus-intake-check-and-synthetic-coverage-s) | Corpus intake check and synthetic coverage | S | T-P2-018, T-P2-019 | todo |
| [T-P2-023](todo/P2-android-capture.md#t-p2-023--kotlin-normalizers-m) | Kotlin normalizers | M | T-P2-007, T-P2-020 | todo |
| [T-P2-024](todo/P2-android-capture.md#t-p2-024--kotlin-interpreter-completed-m) | Kotlin interpreter completed | M | T-P2-019, T-P2-023 | todo |
| [T-P2-025](todo/P2-android-capture.md#t-p2-025--otp-detector-and-drop-rules-on-both-interpreters-m) | OTP detector and drop rules on both interpreters | M | T-P2-009, T-P2-021, T-P2-024 | todo |
| [T-P2-026](todo/P2-android-capture.md#t-p2-026--pnpm-conformance-m) | `pnpm conformance` | M | T-P2-021, T-P2-022, T-P2-024, T-P2-025 | todo |
| [T-P2-027](todo/P2-android-capture.md#t-p2-027--conformance-on-android-emulators-s) | Conformance on Android emulators | S | T-P2-026 | todo |
| [T-P2-028](todo/P2-android-capture.md#t-p2-028--typescript-fuzzing-of-templates-and-normalizers-s) | TypeScript fuzzing of templates and normalizers | S | T-P2-021, S-P0-10 | todo |
| [T-P2-029](todo/P2-android-capture.md#t-p2-029--kotlin-fuzzing-and-differential-fuzzing-m) | Kotlin fuzzing and differential fuzzing | M | T-P2-026 | todo |
| [T-P2-030](todo/P2-android-capture.md#t-p2-030--staff-sign-in-on-the-admin-api-m) | Staff sign-in on the admin API | M | T-P2-002, S-P0-06, S-P0-08 | todo |
| [T-P2-031](todo/P2-android-capture.md#t-p2-031--sources-and-identifiers-in-the-admin-console-m) | Sources and identifiers in the admin console | M | T-P2-030 | todo |
| [T-P2-032](todo/P2-android-capture.md#t-p2-032--templates-in-the-admin-console-with-two-person-approval-m) | Templates in the admin console with two-person approval | M | T-P2-026, T-P2-031 | todo |
| [T-P2-033](todo/P2-android-capture.md#t-p2-033--signed-registry-releases-with-two-person-approval-m) | Signed registry releases with two-person approval | M | T-P2-006, T-P2-032 | todo |
| [T-P2-034](todo/P2-android-capture.md#t-p2-034--template-flag-governance-and-the-kill-switch-m) | Template flag governance and the kill switch | M | T-P2-012, T-P2-030, S-P0-09 | todo |
| [T-P2-035](todo/P2-android-capture.md#t-p2-035--spike-posting-app-signing-certificate-s) | Spike: posting-app signing certificate | S | T-P2-009, T-P2-016 | todo |
| [T-P2-036](todo/P2-android-capture.md#t-p2-036--certificate-digest-check-in-the-listener-m) | Certificate digest check in the listener | M | T-P2-033, T-P2-035 | todo |
| [T-P2-037](todo/P2-android-capture.md#t-p2-037--admin-e2e-for-registry-governance-s) | Admin E2E for registry governance | S | T-P2-032, T-P2-033, T-P2-034 | todo |
| [T-P2-038](todo/P2-android-capture.md#t-p2-038--fingerprint-and-matching-functions-s) | Fingerprint and matching functions | S | S-P0-03 | todo |
| [T-P2-039](todo/P2-android-capture.md#t-p2-039--server-fingerprints-and-dedupe-groups-m) | Server fingerprints and dedupe groups | M | T-P2-014, T-P2-038 | todo |
| [T-P2-040](todo/P2-android-capture.md#t-p2-040--reposted-and-updated-notifications-on-the-phone-s) | Reposted and updated notifications on the phone | S | T-P2-008, T-P2-016 | todo |
| [T-P2-041](todo/P2-android-capture.md#t-p2-041--account-mapping-asked-once-m) | Account mapping, asked once | M | T-P2-014 | todo |
| [T-P2-042](todo/P2-android-capture.md#t-p2-042--own-account-transfer-matcher-s) | Own-account transfer matcher | S | S-P0-03 | todo |
| [T-P2-043](todo/P2-android-capture.md#t-p2-043--transfer-posting-from-captures-m) | Transfer posting from captures | M | T-P2-041, T-P2-042, S-P1-07 | todo |
| [T-P2-044](todo/P2-android-capture.md#t-p2-044--merchant-normalization-for-captures-m) | Merchant normalization for captures | M | T-P2-014, S-P1-02 | todo |
| [T-P2-045](todo/P2-android-capture.md#t-p2-045--admin-merchant-directory-screens-s) | Admin merchant directory screens | S | T-P2-030, T-P2-044 | todo |
| [T-P2-046](todo/P2-android-capture.md#t-p2-046--category-prediction-and-low-confidence-in-enrichment-m) | Category prediction and low confidence in enrichment | M | T-P2-044, S-P1-08 | todo |
| [T-P2-047](todo/P2-android-capture.md#t-p2-047--pending-entries-for-resolved-candidates-s) | Pending entries for resolved candidates | S | T-P2-041, T-P2-043, T-P2-046 | todo |
| [T-P2-048](todo/P2-android-capture.md#t-p2-048--synthetic-top-up-never-counts-as-spending-s) | Synthetic top-up never counts as spending | S | T-P2-017, T-P2-043, T-P2-047 | todo |
| [T-P2-049](todo/P2-android-capture.md#t-p2-049--classifier-step-and-the-85-gate-s) | Classifier step and the 85% gate | S | T-P2-046 | blocked (GAP-007, GAP-004) |
| [T-P2-050](todo/P2-android-capture.md#t-p2-050--review-inbox-actions-m) | Review Inbox actions | M | T-P2-039, T-P2-047 | todo |
| [T-P2-051](todo/P2-android-capture.md#t-p2-051--confirm-with-edits-and-rule-offers-m) | Confirm with edits and rule offers | M | T-P2-041, T-P2-047 | todo |
| [T-P2-052](todo/P2-android-capture.md#t-p2-052--auto-confirm-rules-m) | Auto-confirm rules | M | T-P2-047 | todo |
| [T-P2-053](todo/P2-android-capture.md#t-p2-053--rules-from-corrections-m) | Rules from corrections | M | T-P2-051, S-P1-08 | todo |
| [T-P2-054](todo/P2-android-capture.md#t-p2-054--review-inbox-on-android-complete-m) | Review Inbox on Android, complete | M | T-P2-015, T-P2-050, T-P2-051, T-P2-052, T-P2-053 | todo |
| [T-P2-055](todo/P2-android-capture.md#t-p2-055--quick-fill-for-unknown-formats-m) | Quick-fill for unknown formats | M | T-P2-015, T-P2-039 | todo |
| [T-P2-056](todo/P2-android-capture.md#t-p2-056--ai-parsing-fallback-s) | AI parsing fallback | S | T-P2-055 | blocked (GAP-006, GAP-004) |
| [T-P2-057](todo/P2-android-capture.md#t-p2-057--capture-and-review-inbox-metrics-s) | Capture and Review Inbox metrics | S | T-P2-050, S-P0-09 | todo |
| [T-P2-058](todo/P2-android-capture.md#t-p2-058--listener-health-m) | Listener health | M | T-P2-009, T-P2-011 | todo |
| [T-P2-059](todo/P2-android-capture.md#t-p2-059--beranda-warning-and-get-v1home-m) | Beranda warning and `GET /v1/home` | M | T-P2-014, T-P2-058 | todo |
| [T-P2-060](todo/P2-android-capture.md#t-p2-060--low-ram-and-unsupported-devices-s) | Low-RAM and unsupported devices | S | T-P2-058 | todo |
| [T-P2-061](todo/P2-android-capture.md#t-p2-061--oem-battery-guides-m) | OEM battery guides | M | T-P2-030 | todo |
| [T-P2-062](todo/P2-android-capture.md#t-p2-062--listener-self-test-m) | Listener self-test | M | T-P2-009, T-P2-058 | todo |
| [T-P2-063](todo/P2-android-capture.md#t-p2-063--first-run-step-6-on-android-m) | First-run step 6 on Android | M | T-P2-010, T-P2-060, T-P2-061, T-P2-062, S-P1-09 | todo |
| [T-P2-064](todo/P2-android-capture.md#t-p2-064--oem-device-verification-run-s) | OEM device verification run | S | T-P2-017, T-P2-063 | todo |
| [T-P2-065](todo/P2-android-capture.md#t-p2-065--yang-kami-baca-m) | "Yang kami baca" | M | T-P2-006, T-P2-012 | todo |
| [T-P2-066](todo/P2-android-capture.md#t-p2-066--pause-and-resume-per-channel-m) | Pause and resume per channel | M | T-P2-009, T-P2-065 | todo |
| [T-P2-067](todo/P2-android-capture.md#t-p2-067--hapus-data-mentah-m) | "Hapus data mentah" | M | T-P2-008, T-P2-065 | todo |
| [T-P2-068](todo/P2-android-capture.md#t-p2-068--consent-withdrawal-stops-capture-at-once-m) | Consent withdrawal stops capture at once | M | T-P2-010, T-P2-011, T-P2-067 | todo |
| [T-P2-069](todo/P2-android-capture.md#t-p2-069--sample-donation-in-the-app-m) | Sample donation in the app | M | T-P2-010, T-P2-015, T-P2-022 | todo (GAP-045 A default) |
| [T-P2-070](todo/P2-android-capture.md#t-p2-070--sample-review-in-the-admin-console-m) | Sample review in the admin console | M | T-P2-026, T-P2-030, T-P2-069 | todo (GAP-045 A default) |
| [T-P2-071](todo/P2-android-capture.md#t-p2-071--drop-rules-from-real-samples-m) | Drop rules from real samples | M | T-P2-025, T-P2-027, T-P2-070 | blocked (GAP-045) |
| [T-P2-072](todo/P2-android-capture.md#t-p2-072--confirm-posting-packages-from-real-samples-s) | Confirm posting packages from real samples | S | T-P2-031, T-P2-070 | blocked (GAP-045) |
| [T-P2-073](todo/P2-android-capture.md#t-p2-073--templates-and-corpus-gate-for-the-first-priority-source-m) | Templates and corpus gate for the first priority source | M | T-P2-026, T-P2-027, T-P2-032, T-P2-070 | blocked (GAP-010, GAP-045) |
| [T-P2-074](todo/P2-android-capture.md#t-p2-074--staged-rollout-of-the-first-real-source-s) | Staged rollout of the first real source | S | T-P2-033, T-P2-034, T-P2-073 | blocked (GAP-010, GAP-045) |
| [T-P2-075](todo/P2-android-capture.md#t-p2-075--real-own-account-top-up-acceptance-s) | Real own-account top-up acceptance | S | T-P2-048, T-P2-074 | blocked (GAP-010, GAP-045) |
| [T-P2-076](todo/P2-android-capture.md#t-p2-076--three-minute-first-capture-in-moderated-tests-s) | Three-minute first capture in moderated tests | S | T-P2-063, T-P2-074 | blocked (GAP-010, GAP-045) |
| [T-P2-077](todo/P2-android-capture.md#t-p2-077--bank-registry-in-the-admin-console-m) | Bank registry in the admin console | M | T-P2-030, T-P1-021 | todo |
| [T-P2-078](todo/P2-android-capture.md#t-p2-078--integration-verification-status-in-the-admin-console-m) | Integration verification status in the admin console | M | T-P2-031, T-P2-034, T-P2-077, S-P0-09 | todo |
| [T-P2-079](todo/P2-android-capture.md#t-p2-079--category-rules-list-edit-disable-and-delete-m) | Category rules: list, edit, disable and delete | M | T-P2-053, T-P1-080 | todo |
| [T-P2-999](todo/P2-android-capture.md#t-p2-999--checkpoint-s) | Phase P2 checkpoint | S | every unblocked T-P2 task (listed in the phase file) | todo |

## P3 Email, iOS and import capture

Tasks: 48 (44 todo, 4 blocked). File: [tasks/todo/P3-email-ios-import.md](todo/P3-email-ios-import.md).

T-P3-027 is retired; its acceptance moved to T-P8-018 (see the P3 file).

| Id | Title | Size | Depends on | Status |
|---|---|---|---|---|
| [T-P3-001](todo/P3-email-ios-import.md#t-p3-001--inbound-addresses-schema-api-and-rotation-m) | Inbound addresses: schema, API and rotation | M | S-P1-01 | todo |
| [T-P3-002](todo/P3-email-ios-import.md#t-p3-002--demo-email-source-template-and-eml-fixtures-s) | DEMO email source, template and `.eml` fixtures | S | S-P2-02, S-P2-03 | todo |
| [T-P3-003](todo/P3-email-ios-import.md#t-p3-003--inbound-queue-consumer-envelope-checks-recipient-resolution-and-drops-m) | Inbound queue consumer: envelope checks, recipient resolution and drops | M | T-P3-001, T-P3-002, S-P0-07 | todo |
| [T-P3-004](todo/P3-email-ios-import.md#t-p3-004--mail-authentication-and-sender-acceptance-m) | Mail authentication and sender acceptance | M | T-P3-003, S-P2-03 | todo |
| [T-P3-005](todo/P3-email-ios-import.md#t-p3-005--email-parsing-in-capture-parse-m) | Email parsing in `capture-parse` | M | T-P3-004, S-P2-04, S-P2-05 | todo |
| [T-P3-006](todo/P3-email-ios-import.md#t-p3-006--unverified-mail-is-labelled-and-never-auto-confirmed-s) | Unverified mail is labelled and never auto-confirmed | S | T-P3-005 | todo |
| [T-P3-007](todo/P3-email-ios-import.md#t-p3-007--raw-capture-retention-purge-with-a-time-travel-test-m) | Raw capture retention purge with a time-travel test | M | T-P3-004, S-P2-07 | todo |
| [T-P3-008](todo/P3-email-ios-import.md#t-p3-008--email-channel-in-yang-kami-baca-with-pause-and-resume-s) | Email channel in "Yang kami baca", with pause and resume | S | T-P3-004, S-P2-07 | todo |
| [T-P3-009](todo/P3-email-ios-import.md#t-p3-009--mime-fuzzing-s) | MIME fuzzing | S | T-P3-004, S-P0-10 | todo |
| [T-P3-010](todo/P3-email-ios-import.md#t-p3-010--email-forwarding-setup-with-gmail-and-outlook-guides-m) | Email forwarding setup with Gmail and Outlook guides | M | T-P3-001 | todo |
| [T-P3-011](todo/P3-email-ios-import.md#t-p3-011--web-review-inbox-list-confirm-edit-ignore-and-undo-m) | Web Review Inbox: list, confirm, edit, ignore and undo | M | T-P3-005, S-P2-05 | todo |
| [T-P3-012](todo/P3-email-ios-import.md#t-p3-012--web-review-inbox-merge-bulk-confirm-and-quick-fill-m) | Web Review Inbox: merge, bulk confirm and quick-fill | M | T-P3-011 | todo |
| [T-P3-013](todo/P3-email-ios-import.md#t-p3-013--inbound-and-upload-storage-in-terraform-for-dev-m) | Inbound and upload storage in Terraform for dev | M | T-P3-003, S-P0-12 | todo |
| [T-P3-014](todo/P3-email-ios-import.md#t-p3-014--ses-receipt-rule-on-the-inbound-subdomain-s) | SES receipt rule on the inbound subdomain | S | T-P3-013 | blocked (GAP-044) |
| [T-P3-015](todo/P3-email-ios-import.md#t-p3-015--first-verified-bank-sender-domains-and-email-templates-m) | First verified bank sender domains and email templates | M | T-P3-005, S-P2-03 | blocked (GAP-045, GAP-010) |
| [T-P3-016](todo/P3-email-ios-import.md#t-p3-016--cross-channel-merge-one-entry-per-transaction-m) | Cross-channel merge: one entry per transaction | M | T-P3-002, T-P3-005, S-P2-04 | todo |
| [T-P3-017](todo/P3-email-ios-import.md#t-p3-017--provenance-records-on-the-transaction-detail-s) | Provenance records on the transaction detail | S | T-P3-016, S-P1-07 | todo |
| [T-P3-018](todo/P3-email-ios-import.md#t-p3-018--confirmation-detection-behind-a-default-off-flag-m) | Confirmation detection behind a default-off flag | M | T-P3-004, T-P3-007, S-P0-09 | todo |
| [T-P3-019](todo/P3-email-ios-import.md#t-p3-019--confirmation-code-and-link-in-the-setup-screens-s) | Confirmation code and link in the setup screens | S | T-P3-018, T-P3-010 | todo |
| [T-P3-020](todo/P3-email-ios-import.md#t-p3-020--verify-gmails-confirmation-sender-and-enable-detection-s) | Verify Gmail's confirmation sender and enable detection | S | T-P3-019 | blocked (GAP-045) |
| [T-P3-021](todo/P3-email-ios-import.md#t-p3-021--capture-create-api-for-share-upload-and-shortcut-channels-m) | Capture create API for share, upload and shortcut channels | M | T-P3-005, T-P3-007, S-P2-04 | todo |
| [T-P3-022](todo/P3-email-ios-import.md#t-p3-022--screenshot-ocr-in-capture-parse-with-the-ml-mock-m) | Screenshot OCR in `capture-parse` with the ML mock | M | T-P3-021, S-P0-07 | todo |
| [T-P3-023](todo/P3-email-ios-import.md#t-p3-023--production-ios-share-extension-m) | Production iOS share extension | M | S-P0-11 | todo |
| [T-P3-024](todo/P3-email-ios-import.md#t-p3-024--app-group-drain-into-the-outbox-m) | App Group drain into the outbox | M | T-P3-021, T-P3-023, S-P1-03 | todo |
| [T-P3-025](todo/P3-email-ios-import.md#t-p3-025--android-share-target-m) | Android share target | M | T-P3-024 | todo |
| [T-P3-026](todo/P3-email-ios-import.md#t-p3-026--web-upload-with-drag-and-drop-m) | Web upload with drag and drop | M | T-P3-021, T-P3-011 | todo |
| [T-P3-028](todo/P3-email-ios-import.md#t-p3-028--catat-transaksi-app-intent-m) | "Catat transaksi" App Intent | M | T-P3-024, S-P0-11 | todo |
| [T-P3-029](todo/P3-email-ios-import.md#t-p3-029--device-test-of-ios-17-message-and-email-automations-s) | Device test of iOS 17+ Message and Email automations | S | T-P3-028 | todo |
| [T-P3-030](todo/P3-email-ios-import.md#t-p3-030--automation-setup-guides-s) | Automation setup guides | S | T-P3-029 | todo |
| [T-P3-031](todo/P3-email-ios-import.md#t-p3-031--ios-27-notification-trigger-device-test-s) | iOS 27 Notification trigger device test | S | T-P3-030 | todo |
| [T-P3-032](todo/P3-email-ios-import.md#t-p3-032--statement-library-spike-m) | Statement library spike | M | S-P0-08 | todo |
| [T-P3-033](todo/P3-email-ios-import.md#t-p3-033--statement-reconciliation-in-packagesdomain-m) | Statement reconciliation in `packages/domain` | M | S-P0-03, S-P2-04 | todo |
| [T-P3-034](todo/P3-email-ios-import.md#t-p3-034--import-jobs-schema-create-upload-and-cancel-m) | Import jobs: schema, create, upload and cancel | M | T-P3-007, T-P3-032, S-P2-04 | todo |
| [T-P3-035](todo/P3-email-ios-import.md#t-p3-035--import-parse-extraction-demo-templates-and-row-validation-m) | `import-parse`: extraction, DEMO templates and row validation | M | T-P3-033, T-P3-034 | todo |
| [T-P3-036](todo/P3-email-ios-import.md#t-p3-036--import-preview-rows-and-ambiguous-row-resolution-s) | Import preview rows and ambiguous-row resolution | S | T-P3-035 | todo |
| [T-P3-037](todo/P3-email-ios-import.md#t-p3-037--import-commit-post-gaps-link-matches-m) | Import commit: post gaps, link matches | M | T-P3-036, S-P1-02 | todo |
| [T-P3-038](todo/P3-email-ios-import.md#t-p3-038--on-device-pdf-unlock-interface-mock-and-flag-s) | On-device PDF unlock interface, mock and flag | S | T-P3-032, S-P0-09 | todo |
| [T-P3-039](todo/P3-email-ios-import.md#t-p3-039--platform-pdf-unlock-adapters-m) | Platform PDF unlock adapters | M | T-P3-032, T-P3-038 | todo |
| [T-P3-040](todo/P3-email-ios-import.md#t-p3-040--import-on-mobile-m) | Import on mobile | M | T-P3-037, T-P3-038 | todo |
| [T-P3-041](todo/P3-email-ios-import.md#t-p3-041--import-on-the-web-m) | Import on the web | M | T-P3-037, T-P3-038 | todo |
| [T-P3-042](todo/P3-email-ios-import.md#t-p3-042--statement-extraction-fuzzing-s) | Statement extraction fuzzing | S | T-P3-035, S-P0-10 | todo |
| [T-P3-043](todo/P3-email-ios-import.md#t-p3-043--per-bank-import-templates-from-real-statements-m) | Per-bank import templates from real statements | M | T-P3-035 | blocked (GAP-010, GAP-045) |
| [T-P3-044](todo/P3-email-ios-import.md#t-p3-044--balance-check-on-a-captured-balance-after-m) | Balance check on a captured balance-after | M | T-P3-002, S-P2-04, S-P1-07 | todo |
| [T-P3-045](todo/P3-email-ios-import.md#t-p3-045--saldo-tidak-cocok-and-sesuaikan-m) | "Saldo tidak cocok" and "Sesuaikan" | M | T-P3-044 | todo |
| [T-P3-046](todo/P3-email-ios-import.md#t-p3-046--balance-check-from-statement-imports-s) | Balance check from statement imports | S | T-P3-037, T-P3-044 | todo |
| [T-P3-047](todo/P3-email-ios-import.md#t-p3-047--capture-setup-step-on-ios-m) | Capture setup step on iOS | M | T-P3-010, T-P3-023, S-P1-09 | todo |
| [T-P3-048](todo/P3-email-ios-import.md#t-p3-048--capture-setup-step-on-the-web-s) | Capture setup step on the web | S | T-P3-010, T-P3-026, S-P1-09 | todo |
| [T-P3-999](todo/P3-email-ios-import.md#t-p3-999--checkpoint-s) | Phase P3 checkpoint | S | T-P3-001 to T-P3-013, T-P3-016 to T-P3-019, T-P3-021 to T-P3-026, T-P3-028 to T-P3-042, T-P3-044 to T-P3-048 | todo |

## P4 Social, circles and realtime

Tasks: 54 (50 todo, 4 blocked). File: [tasks/todo/P4-social-realtime.md](todo/P4-social-realtime.md).

| Id | Title | Size | Depends on | Status |
|---|---|---|---|---|
| [T-P4-001](todo/P4-social-realtime.md#t-p4-001--social-schema-friendships-blocks-and-public-profiles-m) | Social schema: friendships, blocks and public profiles | M | S-P0-05, S-P1-01 | todo |
| [T-P4-002](todo/P4-social-realtime.md#t-p4-002--privacy-settings-on-the-profile-s) | Privacy settings on the profile | S | T-P4-001 | todo |
| [T-P4-003](todo/P4-social-realtime.md#t-p4-003--username-lookup-and-public-profiles-s) | Username lookup and public profiles | S | T-P4-002 | todo |
| [T-P4-004](todo/P4-social-realtime.md#t-p4-004--friend-requests-and-the-friend-list-m) | Friend requests and the friend list | M | T-P4-003 | todo |
| [T-P4-005](todo/P4-social-realtime.md#t-p4-005--realtime-gateway-on-the-valkey-streams-adapter-m) | Realtime gateway on the Valkey streams adapter | M | S-P0-06, S-P0-07, S-P1-04 | todo |
| [T-P4-006](todo/P4-social-realtime.md#t-p4-006--realtime-hints-from-the-outbox-relay-m) | Realtime hints from the outbox relay | M | T-P4-004, T-P4-005, S-P1-05, S-P2-05, S-P3-06 | todo |
| [T-P4-007](todo/P4-social-realtime.md#t-p4-007--websockets-through-the-dev-load-balancer-and-waf-s) | WebSockets through the dev load balancer and WAF | S | T-P4-005, S-P0-12 | todo |
| [T-P4-008](todo/P4-social-realtime.md#t-p4-008--realtime-clients-on-mobile-and-web-m) | Realtime clients on mobile and web | M | T-P4-006, S-P0-08 | todo |
| [T-P4-009](todo/P4-social-realtime.md#t-p4-009--friends-and-privacy-screens-on-mobile-m) | Friends and privacy screens on mobile | M | T-P4-002, T-P4-004, T-P4-008 | todo |
| [T-P4-010](todo/P4-social-realtime.md#t-p4-010--friends-and-privacy-screens-on-web-m) | Friends and privacy screens on web | M | T-P4-002, T-P4-004, T-P4-008 | todo |
| [T-P4-011](todo/P4-social-realtime.md#t-p4-011--friend-qr-code-and-friend-link-m) | Friend QR code and friend link | M | T-P4-009, T-P4-010 | todo |
| [T-P4-012](todo/P4-social-realtime.md#t-p4-012--messaging-schema-m) | Messaging schema | M | T-P4-001 | todo |
| [T-P4-013](todo/P4-social-realtime.md#t-p4-013--direct-threads-and-text-messages-m) | Direct threads and text messages | M | T-P4-012, T-P4-006, T-P4-003 | todo |
| [T-P4-014](todo/P4-social-realtime.md#t-p4-014--replies-reactions-read-state-and-mute-m) | Replies, reactions, read state and mute | M | T-P4-013 | todo |
| [T-P4-015](todo/P4-social-realtime.md#t-p4-015--edit-and-delete-own-messages-within-the-window-s) | Edit and delete own messages within the window | S | T-P4-013 | todo |
| [T-P4-016](todo/P4-social-realtime.md#t-p4-016--image-messages-m) | Image messages | M | T-P4-013, S-P3-04 | todo |
| [T-P4-017](todo/P4-social-realtime.md#t-p4-017--chat-screens-on-mobile-m) | Chat screens on mobile | M | T-P4-014, T-P4-015, T-P4-016, T-P4-008 | todo |
| [T-P4-018](todo/P4-social-realtime.md#t-p4-018--chat-screens-on-web-m) | Chat screens on web | M | T-P4-014, T-P4-015, T-P4-016, T-P4-008 | todo |
| [T-P4-019](todo/P4-social-realtime.md#t-p4-019--no-lost-events-across-a-valkey-restart-m) | No lost events across a Valkey restart | M | T-P4-013, T-P4-006 | todo |
| [T-P4-020](todo/P4-social-realtime.md#t-p4-020--notification-rows-templates-and-preferences-m) | Notification rows, templates and preferences | M | T-P4-006, S-P0-09 | todo |
| [T-P4-021](todo/P4-social-realtime.md#t-p4-021--push-send-job-pushsender-mocks-and-quiet-hours-m) | push-send job, PushSender mocks and quiet hours | M | T-P4-020, S-P0-07, S-P0-03 | todo |
| [T-P4-022](todo/P4-social-realtime.md#t-p4-022--fcm-and-apns-adapters-m) | FCM and APNs adapters | M | T-P4-021 | todo |
| [T-P4-023](todo/P4-social-realtime.md#t-p4-023--web-push-with-vapid-m) | Web Push with VAPID | M | T-P4-021, S-P0-08 | todo |
| [T-P4-024](todo/P4-social-realtime.md#t-p4-024--minimal-notification-center-m) | Minimal notification center | M | T-P4-020 | todo |
| [T-P4-025](todo/P4-social-realtime.md#t-p4-025--mobile-push-registration-and-tap-routing-m) | Mobile push registration and tap routing | M | T-P4-021, T-P4-022, T-P4-024, S-P1-09 | todo |
| [T-P4-026](todo/P4-social-realtime.md#t-p4-026--push-templates-for-social-security-and-capture-events-m) | Push templates for social, security and capture events | M | T-P4-021, T-P4-004, T-P4-014, S-P1-05, S-P2-05, S-P2-06 | todo |
| [T-P4-027](todo/P4-social-realtime.md#t-p4-027--device-rendered-push-previews-m) | Device-rendered push previews | M | T-P4-025, T-P4-022, T-P4-023 | blocked (GAP-019) |
| [T-P4-028](todo/P4-social-realtime.md#t-p4-028--circles-schema-m) | Circles schema | M | T-P4-001, T-P4-012 | todo |
| [T-P4-029](todo/P4-social-realtime.md#t-p4-029--create-view-and-edit-circles-m) | Create, view and edit circles | M | T-P4-028, T-P4-013 | todo |
| [T-P4-030](todo/P4-social-realtime.md#t-p4-030--membership-roles-and-ownership-m) | Membership, roles and ownership | M | T-P4-029, T-P4-002 | todo |
| [T-P4-031](todo/P4-social-realtime.md#t-p4-031--circle-invites-by-link-and-qr-m) | Circle invites by link and QR | M | T-P4-030 | todo |
| [T-P4-032](todo/P4-social-realtime.md#t-p4-032--archive-a-circle-s) | Archive a circle | S | T-P4-029 | todo |
| [T-P4-033](todo/P4-social-realtime.md#t-p4-033--circle-screens-on-mobile-create-home-and-settings-m) | Circle screens on mobile: create, home and settings | M | T-P4-029, T-P4-032, T-P4-017 | todo |
| [T-P4-034](todo/P4-social-realtime.md#t-p4-034--circle-screens-on-mobile-members-invites-and-joining-m) | Circle screens on mobile: members, invites and joining | M | T-P4-030, T-P4-031, T-P4-011, T-P4-033 | todo |
| [T-P4-035](todo/P4-social-realtime.md#t-p4-035--circle-screens-on-web-m) | Circle screens on web | M | T-P4-030, T-P4-031, T-P4-032, T-P4-018 | todo |
| [T-P4-036](todo/P4-social-realtime.md#t-p4-036--block-and-unblock-m) | Block and unblock | M | T-P4-004, T-P4-013, T-P4-028 | todo |
| [T-P4-037](todo/P4-social-realtime.md#t-p4-037--abuse-reports-from-users-s) | Abuse reports from users | S | T-P4-013, T-P4-028 | todo |
| [T-P4-038](todo/P4-social-realtime.md#t-p4-038--admin-takedown-queue-api-m) | Admin takedown queue API | M | T-P4-037, S-P2-03 | todo |
| [T-P4-039](todo/P4-social-realtime.md#t-p4-039--admin-takedown-queue-screens-m) | Admin takedown queue screens | M | T-P4-038 | todo |
| [T-P4-040](todo/P4-social-realtime.md#t-p4-040--block-and-report-on-every-social-surface-m) | Block and report on every social surface | M | T-P4-036, T-P4-037, T-P4-034, T-P4-035 | todo |
| [T-P4-041](todo/P4-social-realtime.md#t-p4-041--insight-visibility-policy-s) | Insight visibility policy | S | T-P4-002, T-P4-028, T-P4-036 | todo |
| [T-P4-042](todo/P4-social-realtime.md#t-p4-042--blocked-user-authorization-matrix-m) | Blocked-user authorization matrix | M | T-P4-036, T-P4-041, T-P4-031, T-P4-026 | todo |
| [T-P4-043](todo/P4-social-realtime.md#t-p4-043--blocks-inside-shared-circle-threads-m) | Blocks inside shared circle threads | M | T-P4-042 | blocked (GAP-067) |
| [T-P4-044](todo/P4-social-realtime.md#t-p4-044--link-routing-and-web-fallback-pages-m) | Link routing and web fallback pages | M | T-P4-011, T-P4-031, S-P0-08 | todo |
| [T-P4-045](todo/P4-social-realtime.md#t-p4-045--universal-links-and-app-links-on-the-dev-domain-m) | Universal Links and App Links on the dev domain | M | T-P4-044, S-P0-12 | todo |
| [T-P4-046](todo/P4-social-realtime.md#t-p4-046--invite-handoff-codes-m) | Invite handoff codes | M | T-P4-031 | todo |
| [T-P4-047](todo/P4-social-realtime.md#t-p4-047--android-deferred-invite-through-install-referrer-m) | Android deferred invite through Install Referrer | M | T-P4-046, T-P4-045 | todo |
| [T-P4-048](todo/P4-social-realtime.md#t-p4-048--ios-invite-code-and-punya-kode-undangan-s) | iOS invite code and "Punya kode undangan?" | S | T-P4-046, T-P4-044 | todo |
| [T-P4-049](todo/P4-social-realtime.md#t-p4-049--install-referrer-from-a-play-internal-testing-install-s) | Install Referrer from a Play internal-testing install | S | T-P4-047 | blocked (GAP-040, GAP-041) |
| [T-P4-050](todo/P4-social-realtime.md#t-p4-050--link-association-on-the-production-domain-s) | Link association on the production domain | S | T-P4-045 | blocked (GAP-044) |
| [T-P4-051](todo/P4-social-realtime.md#t-p4-051--discovery-hashes-and-the-match-endpoint-m) | Discovery hashes and the match endpoint | M | T-P4-002, S-P1-05 | todo |
| [T-P4-052](todo/P4-social-realtime.md#t-p4-052--contact-picker-consent-and-matching-on-mobile-m) | Contact picker, consent and matching on mobile | M | T-P4-051, T-P4-009 | todo |
| [T-P4-053](todo/P4-social-realtime.md#t-p4-053--first-run-step-8-m) | First-run step 8 | M | T-P4-052, T-P4-011, T-P4-033, T-P4-035, S-P1-09 | todo |
| [T-P4-999](todo/P4-social-realtime.md#t-p4-999--checkpoint-s) | Phase P4 checkpoint | S | T-P4-001 to T-P4-026, T-P4-028 to T-P4-042, T-P4-044 to T-P4-048, T-P4-051 to T-P4-053 | todo |

## P5 Bills, splitting and settlement

Tasks: 107 (94 todo, 13 blocked). File: [tasks/todo/P5-bills-settlement.md](todo/P5-bills-settlement.md).

| Id | Title | Size | Depends on | Status |
|---|---|---|---|---|
| [T-P5-001](todo/P5-bills-settlement.md#t-p5-001--bill-draft-tables-and-the-bill-policy-m) | Bill draft tables and the `bill` policy | M | S-P0-05, S-P4-04 | todo |
| [T-P5-002](todo/P5-bills-settlement.md#t-p5-002--shares-versions-events-obligations-and-settlements-tables-m) | Shares, versions, events, obligations and settlements tables | M | T-P5-001 | todo |
| [T-P5-003](todo/P5-bills-settlement.md#t-p5-003--publish-postings-f8-rows-1-and-2-and-the-reconciliation-check-m) | Publish postings (F8 rows 1 and 2) and the reconciliation check | M | S-P0-04, S-P1-02 | todo |
| [T-P5-004](todo/P5-bills-settlement.md#t-p5-004--bill-drafts-api-create-autosave-read-list-and-discard-m) | Bill drafts API: create, autosave, read, list and discard | M | T-P5-001, S-P0-06, S-P4-04 | todo |
| [T-P5-005](todo/P5-bills-settlement.md#t-p5-005--publish-shares-obligations-and-every-ledger-in-one-transaction-m) | Publish: shares, obligations and every ledger in one transaction | M | T-P5-002, T-P5-003, T-P5-004 | todo |
| [T-P5-006](todo/P5-bills-settlement.md#t-p5-006--paying-account-after-publish-s) | Paying account after publish | S | T-P5-005 | todo |
| [T-P5-007](todo/P5-bills-settlement.md#t-p5-007--split-tagihan-ini-and-converting-the-source-entry-m) | "Split tagihan ini" and converting the source entry | M | T-P5-005, S-P1-07 | todo |
| [T-P5-008](todo/P5-bills-settlement.md#t-p5-008--obligation-reads-and-circle-balances-s) | Obligation reads and circle balances | S | T-P5-005 | todo |
| [T-P5-009](todo/P5-bills-settlement.md#t-p5-009--bill-fan-out-realtime-hints-notifications-and-the-live-bill-card-m) | Bill fan-out: realtime hints, notifications and the live bill card | M | T-P5-005, S-P4-02, S-P4-03 | todo |
| [T-P5-010](todo/P5-bills-settlement.md#t-p5-010--bills-and-obligations-on-the-device-sync-and-local-cache-m) | Bills and obligations on the device: sync and local cache | M | T-P5-005, S-P1-03 | todo |
| [T-P5-011](todo/P5-bills-settlement.md#t-p5-011--bill-ledger-property-suite-s) | Bill ledger property suite | S | T-P5-006, T-P5-007, T-P5-008, T-P5-099 | todo |
| [T-P5-012](todo/P5-bills-settlement.md#t-p5-012--mobile-manual-equal-split-bill-to-publish-m) | Mobile: manual equal-split bill to publish | M | T-P5-004, T-P5-005, T-P5-010, S-P0-08 | todo |
| [T-P5-013](todo/P5-bills-settlement.md#t-p5-013--mobile-bill-detail-live-bill-card-and-split-tagihan-ini-m) | Mobile: bill detail, live bill card and "Split tagihan ini" | M | T-P5-007, T-P5-009, T-P5-012 | todo |
| [T-P5-014](todo/P5-bills-settlement.md#t-p5-014--web-manual-equal-split-bill-detail-and-bill-card-m) | Web: manual equal-split bill, detail and bill card | M | T-P5-005, T-P5-007, T-P5-009 | todo |
| [T-P5-015](todo/P5-bills-settlement.md#t-p5-015--itemized-draft-content-items-charges-discounts-modes-and-rounding-m) | Itemized draft content: items, charges, discounts, modes and rounding | M | T-P5-004, T-P5-005, S-P0-04 | todo |
| [T-P5-016](todo/P5-bills-settlement.md#t-p5-016--duplicate-warning-by-merchant-total-and-time-s) | Duplicate warning by merchant, total and time | S | T-P5-015 | todo |
| [T-P5-017](todo/P5-bills-settlement.md#t-p5-017--mobile-items-charges-and-discounts-editor-m) | Mobile: items, charges and discounts editor | M | T-P5-015, T-P5-012 | todo |
| [T-P5-018](todo/P5-bills-settlement.md#t-p5-018--mobile-assignment-modes-weights-rounding-and-the-full-breakdown-m) | Mobile: assignment modes, weights, rounding and the full breakdown | M | T-P5-017 | todo |
| [T-P5-019](todo/P5-bills-settlement.md#t-p5-019--web-items-charges-and-discounts-editor-m) | Web: items, charges and discounts editor | M | T-P5-015, T-P5-014 | todo |
| [T-P5-020](todo/P5-bills-settlement.md#t-p5-020--web-assignment-modes-weights-rounding-and-the-full-breakdown-m) | Web: assignment modes, weights, rounding and the full breakdown | M | T-P5-019 | todo |
| [T-P5-021](todo/P5-bills-settlement.md#t-p5-021--7-worked-example-acceptance-tests-for-f3-and-f8-s) | §7 worked-example acceptance tests for F3 and F8 | S | T-P5-005, T-P5-015 | blocked (GAP-002) |
| [T-P5-022](todo/P5-bills-settlement.md#t-p5-022--claim-and-unclaim-under-the-bill-row-lock-m) | Claim and unclaim under the bill row lock | M | T-P5-015, T-P5-009, S-P4-01 | todo |
| [T-P5-023](todo/P5-bills-settlement.md#t-p5-023--mobile-self-claim-screen-m) | Mobile self-claim screen | M | T-P5-022, T-P5-018 | todo |
| [T-P5-024](todo/P5-bills-settlement.md#t-p5-024--web-self-claim-screen-s) | Web self-claim screen | S | T-P5-022, T-P5-020 | todo |
| [T-P5-025](todo/P5-bills-settlement.md#t-p5-025--receipt-extraction-records-api-and-the-image-hash-warning-m) | Receipt extraction records, API and the image-hash warning | M | T-P5-015, S-P3-04, S-P0-09 | todo |
| [T-P5-026](todo/P5-bills-settlement.md#t-p5-026--receipt-extract-job-with-the-fixture-provider-m) | `receipt-extract` job with the fixture provider | M | T-P5-025, S-P0-07 | todo |
| [T-P5-027](todo/P5-bills-settlement.md#t-p5-027--document-scanner-module-m) | Document scanner module | M | S-P0-08 | todo |
| [T-P5-028](todo/P5-bills-settlement.md#t-p5-028--mobile-scan-flow-pages-quality-checks-offline-queue-progress-and-cancel-m) | Mobile scan flow: pages, quality checks, offline queue, progress and cancel | M | T-P5-026, T-P5-027, T-P5-010, S-P3-04 | todo |
| [T-P5-029](todo/P5-bills-settlement.md#t-p5-029--mobile-receipt-review-with-tap-to-highlight-m) | Mobile receipt review with tap-to-highlight | M | T-P5-028, T-P5-018 | todo |
| [T-P5-030](todo/P5-bills-settlement.md#t-p5-030--web-receipt-upload-with-drag-and-drop-and-review-m) | Web receipt upload with drag and drop, and review | M | T-P5-026, T-P5-020, S-P3-04 | todo |
| [T-P5-031](todo/P5-bills-settlement.md#t-p5-031--receipt-processing-per-81-and-receipt-image-retention-s) | Receipt processing per §8.1 and receipt image retention | S | T-P5-026 | blocked (GAP-004, GAP-005, GAP-008) |
| [T-P5-032](todo/P5-bills-settlement.md#t-p5-032--payment-method-tables-pm-policy-and-definer-functions-m) | Payment-method tables, `pm` policy and definer functions | M | S-P0-05, S-P1-01 | todo |
| [T-P5-033](todo/P5-bills-settlement.md#t-p5-033--qris-emvco-validator-s) | QRIS EMVCo validator | S | S-P0-03 | todo |
| [T-P5-034](todo/P5-bills-settlement.md#t-p5-034--add-edit-archive-and-reorder-payment-methods-m) | Add, edit, archive and reorder payment methods | M | T-P5-032, S-P1-04, S-P1-05, S-P1-09 | todo |
| [T-P5-035](todo/P5-bills-settlement.md#t-p5-035--qris-image-upload-decode-validate-and-store-unmodified-s) | QRIS image upload: decode, validate and store unmodified | S | T-P5-033, T-P5-034, S-P0-07 | todo |
| [T-P5-036](todo/P5-bills-settlement.md#t-p5-036--grants-the-visibility-policy-and-siapa-yang-bisa-lihat-m) | Grants, the visibility policy and "Siapa yang bisa lihat" | M | T-P5-034, S-P4-04 | todo |
| [T-P5-037](todo/P5-bills-settlement.md#t-p5-037--reveal-and-the-72-hour-change-acknowledgement-m) | Reveal and the 72-hour change acknowledgement | M | T-P5-036 | todo |
| [T-P5-038](todo/P5-bills-settlement.md#t-p5-038--mobile-payment-methods-list-add-edit-archive-and-reorder-m) | Mobile: payment methods list, add, edit, archive and reorder | M | T-P5-034, T-P5-035, S-P0-08 | todo |
| [T-P5-039](todo/P5-bills-settlement.md#t-p5-039--mobile-visibility-grants-circle-defaults-and-the-reveal-screen-m) | Mobile: visibility, grants, circle defaults and the reveal screen | M | T-P5-037, T-P5-038 | todo |
| [T-P5-040](todo/P5-bills-settlement.md#t-p5-040--web-payment-methods-grants-and-reveal-m) | Web: payment methods, grants and reveal | M | T-P5-037, T-P5-034 | todo |
| [T-P5-041](todo/P5-bills-settlement.md#t-p5-041--warning-for-newly-added-or-newly-granted-methods-s) | Warning for newly added or newly granted methods | S | T-P5-037 | blocked (GAP-064) |
| [T-P5-042](todo/P5-bills-settlement.md#t-p5-042--flip-request-links-s) | Flip request links | S | T-P5-034 | blocked (GAP-028) |
| [T-P5-043](todo/P5-bills-settlement.md#t-p5-043--payment-handoff-providers-and-kill-switches-s) | Payment handoff providers and kill switches | S | T-P5-034, S-P0-09 | todo |
| [T-P5-044](todo/P5-bills-settlement.md#t-p5-044--pay-sheet-api-s) | Pay sheet API | S | T-P5-037, T-P5-043, T-P5-008 | todo |
| [T-P5-045](todo/P5-bills-settlement.md#t-p5-045--settlement-postings-f8-rows-3-4-and-4a-in-the-domain-s) | Settlement postings (F8 rows 3, 4 and 4a) in the domain | S | T-P5-003 | todo |
| [T-P5-046](todo/P5-bills-settlement.md#t-p5-046--tandai-sudah-bayar-and-creditor-rejection-m) | "Tandai sudah bayar" and creditor rejection | M | T-P5-044, T-P5-045 | todo |
| [T-P5-047](todo/P5-bills-settlement.md#t-p5-047--konfirmasi-diterima-and-terima-tunai-m) | "Konfirmasi diterima" and "Terima tunai" | M | T-P5-046 | todo |
| [T-P5-048](todo/P5-bills-settlement.md#t-p5-048--transfer-proof-screenshot-with-ocr-pre-fill-s) | Transfer-proof screenshot with OCR pre-fill | S | T-P5-046, S-P3-04 | todo |
| [T-P5-049](todo/P5-bills-settlement.md#t-p5-049--buka-flip-and-opening-apps-on-android-and-ios-s) | "Buka Flip" and opening apps on Android and iOS | S | T-P5-043, S-P2-01 | todo |
| [T-P5-050](todo/P5-bills-settlement.md#t-p5-050--mobile-pay-sheet-m) | Mobile pay sheet | M | T-P5-044, T-P5-049, T-P5-039 | todo |
| [T-P5-051](todo/P5-bills-settlement.md#t-p5-051--mobile-settlement-actions-m) | Mobile settlement actions | M | T-P5-047, T-P5-048, T-P5-050 | todo |
| [T-P5-052](todo/P5-bills-settlement.md#t-p5-052--web-pay-sheet-and-settlement-actions-m) | Web pay sheet and settlement actions | M | T-P5-044, T-P5-047, T-P5-048, T-P5-040 | todo |
| [T-P5-053](todo/P5-bills-settlement.md#t-p5-053--level-1-device-e2e-with-and-without-flip-s) | Level 1 device E2E with and without Flip | S | T-P5-051 | todo |
| [T-P5-054](todo/P5-bills-settlement.md#t-p5-054--debtor-withdraws-their-own-mark-s) | Debtor withdraws their own mark | S | T-P5-046 | blocked (GAP-053) |
| [T-P5-055](todo/P5-bills-settlement.md#t-p5-055--role-projection-and-the-beranda-piutang-and-utang-cards-m) | Role projection and the Beranda Piutang and Utang cards | M | T-P5-047, T-P5-008 | todo |
| [T-P5-056](todo/P5-bills-settlement.md#t-p5-056--mobile-kamu-yang-bayar-kamu-perlu-bayar-and-beranda-cards-m) | Mobile: "Kamu yang bayar", "Kamu perlu bayar" and Beranda cards | M | T-P5-055, T-P5-051, T-P5-013 | todo |
| [T-P5-057](todo/P5-bills-settlement.md#t-p5-057--web-payer-and-participant-views-and-beranda-cards-m) | Web: payer and participant views and Beranda cards | M | T-P5-055, T-P5-052, T-P5-014 | todo |
| [T-P5-058](todo/P5-bills-settlement.md#t-p5-058--ingatkan-nudges-s) | "Ingatkan" nudges | S | T-P5-008, S-P4-03 | todo |
| [T-P5-059](todo/P5-bills-settlement.md#t-p5-059--circle-reminder-schedule-with-quiet-hours-m) | Circle reminder schedule with quiet hours | M | T-P5-058, S-P0-03, S-P0-07 | todo |
| [T-P5-060](todo/P5-bills-settlement.md#t-p5-060--traktir-on-bill-obligations-m) | "Traktir" on bill obligations | M | T-P5-047 | todo |
| [T-P5-061](todo/P5-bills-settlement.md#t-p5-061--ajukan-koreksi-disputes-m) | "Ajukan koreksi" disputes | M | T-P5-047, T-P5-009 | todo |
| [T-P5-062](todo/P5-bills-settlement.md#t-p5-062--receiving-methods-per-bill-and-minta-info-pembayaran-s) | Receiving methods per bill and "Minta info pembayaran" | S | T-P5-036, T-P5-044, S-P4-02 | todo |
| [T-P5-063](todo/P5-bills-settlement.md#t-p5-063--mobile-ingatkan-traktir-and-ubah-bagian-s) | Mobile: "Ingatkan", "Traktir" and "Ubah bagian" | S | T-P5-056, T-P5-058, T-P5-060 | todo |
| [T-P5-064](todo/P5-bills-settlement.md#t-p5-064--web-ingatkan-traktir-and-ubah-bagian-s) | Web: "Ingatkan", "Traktir" and "Ubah bagian" | S | T-P5-057, T-P5-058, T-P5-060 | todo |
| [T-P5-065](todo/P5-bills-settlement.md#t-p5-065--close-a-bill-and-share-the-settlement-summary-s) | Close a bill and share the settlement summary | S | T-P5-055 | todo |
| [T-P5-066](todo/P5-bills-settlement.md#t-p5-066--confirm-traktir-dating-and-scope-s) | Confirm Traktir dating and scope | S | T-P5-060 | blocked (GAP-049, GAP-066) |
| [T-P5-067](todo/P5-bills-settlement.md#t-p5-067--the-payers-captured-debit-links-to-the-bill-payment-m) | The payer's captured debit links to the bill payment | M | T-P5-006, S-P2-04, S-P2-05, S-P3-02 | todo |
| [T-P5-068](todo/P5-bills-settlement.md#t-p5-068--converting-an-earlier-captured-expense-into-the-bill-payment-m) | Converting an earlier captured expense into the bill payment | M | T-P5-067, T-P5-007 | todo |
| [T-P5-069](todo/P5-bills-settlement.md#t-p5-069--participants-transfers-link-to-settlements-m) | Participants' transfers link to settlements | M | T-P5-046, S-P2-04 | todo |
| [T-P5-070](todo/P5-bills-settlement.md#t-p5-070--settlement-match-and-the-auto-match-suggestion-m) | Settlement match and the auto-match suggestion | M | T-P5-047, S-P2-04 | todo |
| [T-P5-071](todo/P5-bills-settlement.md#t-p5-071--mobile-and-web-suggestion-cards-and-the-auto-match-banner-m) | Mobile and web suggestion cards and the auto-match banner | M | T-P5-068, T-P5-069, T-P5-070, T-P5-056, T-P5-057 | todo |
| [T-P5-072](todo/P5-bills-settlement.md#t-p5-072--no-duplicate-spending-or-income-with-capture-enabled-s) | No duplicate spending or income with capture enabled | S | T-P5-068, T-P5-069, T-P5-070 | todo |
| [T-P5-073](todo/P5-bills-settlement.md#t-p5-073--confirm-whether-an-auto-match-may-confirm-on-its-own-s) | Confirm whether an auto-match may confirm on its own | S | T-P5-070 | blocked (GAP-065) |
| [T-P5-074](todo/P5-bills-settlement.md#t-p5-074--edit-postings-f8-row-7-in-the-domain-m) | Edit postings (F8 row 7) in the domain | M | T-P5-003, T-P5-045, T-P5-060 | todo |
| [T-P5-075](todo/P5-bills-settlement.md#t-p5-075--publishing-a-new-version-m) | Publishing a new version | M | T-P5-074, T-P5-061 | todo |
| [T-P5-076](todo/P5-bills-settlement.md#t-p5-076--bukan-tagihanku-s) | "Bukan tagihanku" | S | T-P5-005, T-P5-009 | todo |
| [T-P5-077](todo/P5-bills-settlement.md#t-p5-077--voiding-a-bill-m) | Voiding a bill | M | T-P5-047, T-P5-060 | todo |
| [T-P5-078](todo/P5-bills-settlement.md#t-p5-078--mobile-ubah-bagian-versions-decline-and-void-m) | Mobile: "Ubah bagian", versions, decline and void | M | T-P5-075, T-P5-076, T-P5-077, T-P5-056 | todo |
| [T-P5-079](todo/P5-bills-settlement.md#t-p5-079--web-edits-versions-decline-and-void-s) | Web: edits, versions, decline and void | S | T-P5-075, T-P5-076, T-P5-077, T-P5-057 | todo |
| [T-P5-080](todo/P5-bills-settlement.md#t-p5-080--confirm-void-and-decline-rules-s) | Confirm void and decline rules | S | T-P5-076, T-P5-077 | blocked (GAP-050, GAP-051) |
| [T-P5-081](todo/P5-bills-settlement.md#t-p5-081--multi-payer-obligations-and-postings-f8-row-10-m) | Multi-payer obligations and postings (F8 row 10) | M | T-P5-006, T-P5-047, S-P0-04 | todo |
| [T-P5-082](todo/P5-bills-settlement.md#t-p5-082--mobile-and-web-payers-editor-m) | Mobile and web payers editor | M | T-P5-081, T-P5-018, T-P5-020 | todo |
| [T-P5-083](todo/P5-bills-settlement.md#t-p5-083--7-multi-payer-settlement-plan-tests-s) | §7 multi-payer settlement plan tests | S | T-P5-081 | blocked (GAP-003) |
| [T-P5-084](todo/P5-bills-settlement.md#t-p5-084--circle-home-data-activity-open-bills-and-stats-s) | Circle home data: activity, open bills and stats | S | T-P5-008, S-P4-04 | todo |
| [T-P5-085](todo/P5-bills-settlement.md#t-p5-085--applying-a-debt-simplification-m) | Applying a debt simplification | M | T-P5-008, T-P5-060, S-P0-04 | todo |
| [T-P5-086](todo/P5-bills-settlement.md#t-p5-086--lunasi-semua-plan-s) | "Lunasi semua" plan | S | T-P5-085, T-P5-044 | todo |
| [T-P5-087](todo/P5-bills-settlement.md#t-p5-087--mobile-circle-home-balances-simplification-and-lunasi-semua-m) | Mobile circle home, balances, simplification and "Lunasi semua" | M | T-P5-084, T-P5-085, T-P5-086, T-P5-056 | todo |
| [T-P5-088](todo/P5-bills-settlement.md#t-p5-088--web-circle-home-balances-simplification-and-lunasi-semua-m) | Web circle home, balances, simplification and "Lunasi semua" | M | T-P5-084, T-P5-085, T-P5-086, T-P5-057 | todo |
| [T-P5-089](todo/P5-bills-settlement.md#t-p5-089--guest-participants-and-guest-links-m) | Guest participants and guest links | M | T-P5-015, T-P5-005 | todo |
| [T-P5-090](todo/P5-bills-settlement.md#t-p5-090--guest-api-bill-view-and-reveal-m) | Guest API: bill view and reveal | M | T-P5-089, T-P5-037, T-P5-043 | todo |
| [T-P5-091](todo/P5-bills-settlement.md#t-p5-091--web-guest-page-m) | Web guest page | M | T-P5-090, S-P0-08 | todo |
| [T-P5-092](todo/P5-bills-settlement.md#t-p5-092--mobile-and-web-add-guests-and-share-guest-links-s) | Mobile and web: add guests and share guest links | S | T-P5-089, T-P5-017, T-P5-019 | todo |
| [T-P5-093](todo/P5-bills-settlement.md#t-p5-093--confirm-guest-link-lifetime-delivery-phone-notice-and-domain-s) | Confirm guest link lifetime, delivery, phone notice and domain | S | T-P5-089 | blocked (GAP-017, GAP-044) |
| [T-P5-094](todo/P5-bills-settlement.md#t-p5-094--the-f6-authorization-matrix-for-every-p5-surface-m) | The F6 authorization matrix for every P5 surface | M | T-P5-010, T-P5-011, T-P5-022, T-P5-025, T-P5-035, T-P5-037, T-P5-044, T-P5-046, T-P5-047, T-P5-048, T-P5-058, T-P5-059, T-P5-060, T-P5-061, T-P5-062, T-P5-065, T-P5-072, T-P5-075, T-P5-076, T-P5-077, T-P5-081, T-P5-084, T-P5-085, T-P5-086, T-P5-090, T-P5-101 | todo |
| [T-P5-095](todo/P5-bills-settlement.md#t-p5-095--full-bill-lifecycle-property-suite-and-seed-coverage-s) | Full bill-lifecycle property suite and seed coverage | S | T-P5-011, T-P5-026, T-P5-036, T-P5-061, T-P5-072, T-P5-075, T-P5-076, T-P5-077, T-P5-081, T-P5-085, T-P5-089 | todo |
| [T-P5-096](todo/P5-bills-settlement.md#t-p5-096--mobile-e2e-payer-participant-and-mixed-role-m) | Mobile E2E: payer, participant and mixed role | M | T-P5-051, T-P5-063, T-P5-071, T-P5-078, T-P5-082, T-P5-087, T-P5-092, T-P5-105 | todo |
| [T-P5-097](todo/P5-bills-settlement.md#t-p5-097--web-e2e-payer-participant-mixed-role-and-guest-viewing-m) | Web E2E: payer, participant, mixed role and guest viewing | M | T-P5-052, T-P5-064, T-P5-079, T-P5-082, T-P5-088, T-P5-091, T-P5-092, T-P5-106 | todo |
| [T-P5-098](todo/P5-bills-settlement.md#t-p5-098--guest-scenario-beyond-viewing-s) | Guest scenario beyond viewing | S | T-P5-097 | blocked (GAP-017) |
| [T-P5-099](todo/P5-bills-settlement.md#t-p5-099--open-balance-check-on-circle-archive-s) | Open-balance check on circle archive | S | T-P5-005 | todo |
| [T-P5-100](todo/P5-bills-settlement.md#t-p5-100--split-toggle-in-manual-entry-s) | "Split" toggle in manual entry | S | T-P5-007, T-P5-012, T-P5-014 | todo |
| [T-P5-101](todo/P5-bills-settlement.md#t-p5-101--bill-co-participant-profiles-and-bill-abuse-reports-s) | Bill co-participant profiles and bill abuse reports | S | T-P5-001, T-P5-005, T-P4-003, T-P4-037, T-P4-038 | todo |
| [T-P5-102](todo/P5-bills-settlement.md#t-p5-102--bill-links-and-landing-in-the-right-bill-m) | Bill links and landing in the right bill | M | T-P5-013, T-P5-014, T-P4-044, T-P4-045, T-P4-046, T-P4-047, T-P4-048 | todo |
| [T-P5-103](todo/P5-bills-settlement.md#t-p5-103--level-2-flip-pre-fill-and-opening-flip-on-ios-s) | Level 2 Flip pre-fill and opening Flip on iOS | S | T-P5-043, T-P5-049, T-P5-050 | blocked (GAP-029) |
| [T-P5-104](todo/P5-bills-settlement.md#t-p5-104--level-3-nama-terverifikasi-m) | Level 3 "Nama terverifikasi" | M | T-P5-034, T-P5-038, T-P5-040 | blocked (GAP-030, GAP-040) |
| [T-P5-105](todo/P5-bills-settlement.md#t-p5-105--mobile-disputes-receiving-methods-and-minta-info-pembayaran-m) | Mobile: disputes, receiving methods and "Minta info pembayaran" | M | T-P5-056, T-P5-061, T-P5-062 | todo |
| [T-P5-106](todo/P5-bills-settlement.md#t-p5-106--web-disputes-receiving-methods-and-minta-info-pembayaran-m) | Web: disputes, receiving methods and "Minta info pembayaran" | M | T-P5-057, T-P5-061, T-P5-062, T-P5-040 | todo |
| [T-P5-999](todo/P5-bills-settlement.md#t-p5-999--checkpoint-s) | Phase P5 checkpoint | S | every unblocked T-P5 task (listed in the phase file) | todo |

## P6 Planning, reports and insights

Tasks: 53 (47 todo, 6 blocked). File: [tasks/todo/P6-planning-reports.md](todo/P6-planning-reports.md).

The P6 file names five product questions P6-Q1 to P6-Q5; they are numbered GAP-068 to GAP-072 in `docs/OPEN_QUESTIONS.md` and shown here by those numbers.

| Id | Title | Size | Depends on | Status |
|---|---|---|---|---|
| [T-P6-001](todo/P6-planning-reports.md#t-p6-001--report-definitions-in-the-domain-package-m) | Report definitions in the domain package | M | S-P0-03, S-P1-02 | todo |
| [T-P6-002](todo/P6-planning-reports.md#t-p6-002--reporting-service-and-the-cash-flow-report-m) | Reporting service and the cash-flow report | M | T-P6-001, S-P1-07, S-P1-08, S-P5-06 | todo |
| [T-P6-003](todo/P6-planning-reports.md#t-p6-003--spending-by-category-and-month-to-date-m) | Spending by category and month-to-date | M | T-P6-002 | todo |
| [T-P6-004](todo/P6-planning-reports.md#t-p6-004--trends-and-savings-rate-history-s) | Trends and savings-rate history | S | T-P6-002 | todo |
| [T-P6-005](todo/P6-planning-reports.md#t-p6-005--account-balances-over-time-and-net-worth-m) | Account balances over time and net worth | M | T-P6-002 | todo |
| [T-P6-006](todo/P6-planning-reports.md#t-p6-006--top-merchants-and-tag-filters-from-journal-lines-s) | Top merchants and tag filters from journal lines | S | T-P6-003 | todo |
| [T-P6-007](todo/P6-planning-reports.md#t-p6-007--split-bill-summary-s) | Split-bill summary | S | T-P6-002, S-P5-06 | todo |
| [T-P6-008](todo/P6-planning-reports.md#t-p6-008--nightly-aggregates-verify-with-the-obligation-check-m) | Nightly aggregates-verify with the obligation check | M | T-P6-002, S-P0-09, S-P1-02 (T-P1-027), S-P5-06 | todo |
| [T-P6-009](todo/P6-planning-reports.md#t-p6-009--operator-repair-and-the-rebuild-race-test-s) | Operator repair and the rebuild race test | S | T-P6-008, T-P1-027 | todo |
| [T-P6-010](todo/P6-planning-reports.md#t-p6-010--admin-list-of-aggregate-verification-runs-s) | Admin list of aggregate verification runs | S | T-P6-008, S-P2-03 | todo |
| [T-P6-011](todo/P6-planning-reports.md#t-p6-011--chart-choice-and-the-first-mobile-report-screens-m) | Chart choice and the first mobile report screens | M | T-P6-003, S-P0-08, S-P1-07 | todo |
| [T-P6-012](todo/P6-planning-reports.md#t-p6-012--remaining-mobile-report-screens-m) | Remaining mobile report screens | M | T-P6-011, T-P6-004, T-P6-005, T-P6-006, T-P6-007 | todo |
| [T-P6-013](todo/P6-planning-reports.md#t-p6-013--web-reports-with-sortable-tables-m) | Web reports with sortable tables | M | T-P6-004, T-P6-005, T-P6-006, T-P6-007, S-P0-08 | todo |
| [T-P6-014](todo/P6-planning-reports.md#t-p6-014--report-csv-export-request-build-and-notify-m) | Report CSV export: request, build and notify | M | T-P6-003, S-P1-04, S-P1-05, S-P4-03 | todo |
| [T-P6-015](todo/P6-planning-reports.md#t-p6-015--guarded-download-expiry-and-the-export-authorization-rows-s) | Guarded download, expiry and the export authorization rows | S | T-P6-014 | todo |
| [T-P6-016](todo/P6-planning-reports.md#t-p6-016--web-csv-export-with-step-up-s) | Web CSV export with step-up | S | T-P6-013, T-P6-015 | todo |
| [T-P6-017](todo/P6-planning-reports.md#t-p6-017--budget-periods-rollover-and-suggestions-m) | Budget periods, rollover and suggestions | M | T-P6-001 | todo (GAP-069 B default) |
| [T-P6-018](todo/P6-planning-reports.md#t-p6-018--budgets-api-with-progress-equal-to-reports-m) | Budgets API with progress equal to Reports | M | T-P6-017, T-P6-003, S-P1-03 | todo (GAP-069 B default) |
| [T-P6-019](todo/P6-planning-reports.md#t-p6-019--budget-check-alerts-once-per-threshold-per-period-m) | budget-check alerts once per threshold per period | M | T-P6-018, S-P4-03, S-P5-07 | todo |
| [T-P6-020](todo/P6-planning-reports.md#t-p6-020--aman-dibelanjakan-hari-ini-with-cara-hitung-s) | "Aman dibelanjakan hari ini" with "cara hitung" | S | T-P6-018, T-P6-046 | todo (GAP-070 A default) |
| [T-P6-021](todo/P6-planning-reports.md#t-p6-021--budgets-on-mobile-m) | Budgets on mobile | M | T-P6-019, T-P6-020 | todo |
| [T-P6-022](todo/P6-planning-reports.md#t-p6-022--budgets-on-the-web-s) | Budgets on the web | S | T-P6-019, T-P6-020 | todo |
| [T-P6-023](todo/P6-planning-reports.md#t-p6-023--final-recurring-input-for-aman-dibelanjakan-hari-ini-s) | Final recurring input for "Aman dibelanjakan hari ini" | S | T-P6-020, T-P6-050 | blocked (GAP-011) |
| [T-P6-024](todo/P6-planning-reports.md#t-p6-024--goals-and-earmark-contributions-with-exact-progress-m) | Goals and earmark contributions with exact progress | M | T-P6-005, S-P1-03, S-P4-02 | todo |
| [T-P6-025](todo/P6-planning-reports.md#t-p6-025--suggested-monthly-amount-on-track-status-and-milestones-s) | Suggested monthly amount, on-track status and milestones | S | T-P6-024 | todo (GAP-071 A default) |
| [T-P6-026](todo/P6-planning-reports.md#t-p6-026--goals-on-mobile-m) | Goals on mobile | M | T-P6-025 | todo |
| [T-P6-027](todo/P6-planning-reports.md#t-p6-027--goals-on-the-web-s) | Goals on the web | S | T-P6-025 | todo |
| [T-P6-028](todo/P6-planning-reports.md#t-p6-028--monthly-insights-from-the-reporting-module-m) | Monthly insights from the reporting module | M | T-P6-003, T-P6-018, T-P6-025 | todo (GAP-046 A default) |
| [T-P6-029](todo/P6-planning-reports.md#t-p6-029--insight-cards-with-server-built-metrics-and-the-amounts-opt-in-m) | Insight cards with server-built metrics and the amounts opt-in | M | T-P6-028 | todo |
| [T-P6-030](todo/P6-planning-reports.md#t-p6-030--sharing-insight-cards-to-chats-visibility-and-blocks-s) | Sharing insight cards to chats, visibility and blocks | S | T-P6-029, S-P4-02, S-P4-05 | todo (GAP-057 A default) |
| [T-P6-031](todo/P6-planning-reports.md#t-p6-031--share-image-rendered-on-the-device-s) | Share image rendered on the device | S | T-P6-029, S-P0-08 | todo |
| [T-P6-032](todo/P6-planning-reports.md#t-p6-032--insights-and-the-share-composer-on-mobile-m) | Insights and the share composer on mobile | M | T-P6-028, T-P6-030, T-P6-031 | todo |
| [T-P6-033](todo/P6-planning-reports.md#t-p6-033--insights-and-the-share-composer-on-the-web-m) | Insights and the share composer on the web | M | T-P6-028, T-P6-030 | todo |
| [T-P6-034](todo/P6-planning-reports.md#t-p6-034--streaks-s) | Streaks | S | T-P6-028 | blocked (GAP-068) |
| [T-P6-035](todo/P6-planning-reports.md#t-p6-035--apply-the-gap-046-answer-to-the-spending-definition-s) | Apply the GAP-046 answer to the spending definition | S | T-P6-028 | blocked (GAP-046) |
| [T-P6-036](todo/P6-planning-reports.md#t-p6-036--apply-the-gap-057-answer-to-insight-card-visibility-s) | Apply the GAP-057 answer to insight-card visibility | S | T-P6-030 | blocked (GAP-057) |
| [T-P6-037](todo/P6-planning-reports.md#t-p6-037--recap-generate-on-the-1st-in-each-timezone-m) | recap-generate on the 1st in each timezone | M | T-P6-028, T-P6-007, T-P6-025, S-P4-03 | todo |
| [T-P6-038](todo/P6-planning-reports.md#t-p6-038--recap-screens-on-mobile-m) | Recap screens on mobile | M | T-P6-037, T-P6-032 | todo |
| [T-P6-039](todo/P6-planning-reports.md#t-p6-039--recap-screens-on-the-web-s) | Recap screens on the web | S | T-P6-037, T-P6-033 | todo |
| [T-P6-040](todo/P6-planning-reports.md#t-p6-040--circle-challenges-create-join-and-leave-m) | Circle challenges: create, join and leave | M | S-P4-04, S-P4-05 | todo (GAP-059 A default) |
| [T-P6-041](todo/P6-planning-reports.md#t-p6-041--challenges-score-against-each-members-own-baseline-s) | challenges-score against each member's own baseline | S | T-P6-040, T-P6-002 | todo (GAP-072 A default) |
| [T-P6-042](todo/P6-planning-reports.md#t-p6-042--circle-challenges-on-mobile-s) | Circle challenges on mobile | S | T-P6-041 | todo |
| [T-P6-043](todo/P6-planning-reports.md#t-p6-043--circle-challenges-on-the-web-s) | Circle challenges on the web | S | T-P6-041 | todo |
| [T-P6-044](todo/P6-planning-reports.md#t-p6-044--recurring-schedule-adapters-over-t-p0-017-s) | Recurring schedule adapters over T-P0-017 | S | T-P0-017 | todo |
| [T-P6-045](todo/P6-planning-reports.md#t-p6-045--recurring-rules-api-m) | Recurring rules API | M | T-P6-044, S-P1-03, S-P1-08 | todo |
| [T-P6-046](todo/P6-planning-reports.md#t-p6-046--recurring-generate-and-reminders-send-m) | recurring-generate and reminders-send | M | T-P6-045, S-P4-03, S-P5-07 | todo |
| [T-P6-047](todo/P6-planning-reports.md#t-p6-047--record-an-occurrence-and-the-berulang-toggle-s) | Record an occurrence and the "Berulang" toggle | S | T-P6-046, S-P1-07 | todo |
| [T-P6-048](todo/P6-planning-reports.md#t-p6-048--recurring-rules-on-mobile-m) | Recurring rules on mobile | M | T-P6-047 | todo |
| [T-P6-049](todo/P6-planning-reports.md#t-p6-049--recurring-rules-on-the-web-s) | Recurring rules on the web | S | T-P6-047 | todo |
| [T-P6-050](todo/P6-planning-reports.md#t-p6-050--rest-of-f15-m) | Rest of F15 | M | T-P6-047 | blocked (GAP-011) |
| [T-P6-051](todo/P6-planning-reports.md#t-p6-051--demo-5000-transaction-year-and-the-render-time-harness-m) | DEMO 5,000-transaction year and the render-time harness | M | T-P6-012, T-P6-006 | todo |
| [T-P6-052](todo/P6-planning-reports.md#t-p6-052--a-5000-transaction-year-under-1-second-on-the-reference-phone-s) | A 5,000-transaction year under 1 second on the reference phone | S | T-P6-051 | blocked (GAP-009) |
| [T-P6-999](todo/P6-planning-reports.md#t-p6-999--checkpoint-s) | Phase P6 checkpoint | S | every unblocked T-P6 task (listed in the phase file) | todo |

## P7 Remaining scope at available depth

Tasks: 48 (24 todo, 24 blocked). File: [tasks/todo/P7-remaining-scope.md](todo/P7-remaining-scope.md).

| Id | Title | Size | Depends on | Status |
|---|---|---|---|---|
| [T-P7-001](todo/P7-remaining-scope.md#t-p7-001--personal-data-registry-for-export-and-deletion-m) | Personal data registry for export and deletion | M | S-P6-02 | todo (GAP-015 B default) |
| [T-P7-002](todo/P7-remaining-scope.md#t-p7-002--privacy-export-builder-m) | Privacy export builder | M | T-P7-001, S-P5-13 | todo (GAP-015 B default) |
| [T-P7-003](todo/P7-remaining-scope.md#t-p7-003--privacy-export-job-api-and-download-m) | Privacy export job, API and download | M | T-P7-002, S-P6-02, S-P4-03 | todo (GAP-015 B default) |
| [T-P7-004](todo/P7-remaining-scope.md#t-p7-004--privacy-center-and-export-on-mobile-m) | Privacy Center and export on mobile | M | T-P7-003, S-P1-04 | todo |
| [T-P7-005](todo/P7-remaining-scope.md#t-p7-005--privacy-center-and-export-on-the-web-m) | Privacy Center and export on the web | M | T-P7-003, S-P1-04 | todo |
| [T-P7-006](todo/P7-remaining-scope.md#t-p7-006--account-deletion-request-api-m) | Account deletion request API | M | S-P1-05, S-P0-07, S-P4-01 | todo (GAP-015 B default) |
| [T-P7-007](todo/P7-remaining-scope.md#t-p7-007--deletion-job-steps-apple-token-revocation-and-stored-objects-m) | Deletion job: steps, Apple token revocation and stored objects | M | T-P7-006, S-P1-06 | todo |
| [T-P7-008](todo/P7-remaining-scope.md#t-p7-008--schema-and-trigger-changes-for-pseudonymization-m) | Schema and trigger changes for pseudonymization | M | T-P7-001 | todo |
| [T-P7-009](todo/P7-remaining-scope.md#t-p7-009--pseudonymize-the-user-in-other-users-records-m) | Pseudonymize the user in other users' records | M | T-P7-007, T-P7-008 | todo (GAP-015 B default) |
| [T-P7-010](todo/P7-remaining-scope.md#t-p7-010--hard-delete-crypto-shredding-and-the-deletion-log-m) | Hard delete, crypto-shredding and the deletion log | M | T-P7-009 | todo |
| [T-P7-011](todo/P7-remaining-scope.md#t-p7-011--account-deletion-in-the-app-m) | Account deletion in the app | M | T-P7-010, T-P7-004 | todo |
| [T-P7-012](todo/P7-remaining-scope.md#t-p7-012--account-deletion-on-the-web-s) | Account deletion on the web | S | T-P7-010, T-P7-005 | todo |
| [T-P7-013](todo/P7-remaining-scope.md#t-p7-013--consent-withdrawal-for-every-purpose-m) | Consent withdrawal for every purpose | M | S-P2-07, S-P2-02, S-P4-07 | todo |
| [T-P7-014](todo/P7-remaining-scope.md#t-p7-014--consent-screens-in-the-privacy-center-m) | Consent screens in the Privacy Center | M | T-P7-013, T-P7-004, T-P7-005 | todo |
| [T-P7-015](todo/P7-remaining-scope.md#t-p7-015--deletion-grace-period-and-cancellation-m) | Deletion grace period and cancellation | M | T-P7-010 | blocked (GAP-015) |
| [T-P7-016](todo/P7-remaining-scope.md#t-p7-016--final-export-contents-and-format-s) | Final export contents and format | S | T-P7-003 | blocked (GAP-015) |
| [T-P7-017](todo/P7-remaining-scope.md#t-p7-017--shared-records-after-a-deletion-s) | Shared records after a deletion | S | T-P7-009 | blocked (GAP-015) |
| [T-P7-018](todo/P7-remaining-scope.md#t-p7-018--settings-hub-over-existing-settings-s) | Settings hub over existing settings | S | T-P7-004, T-P7-005, S-P2-07, S-P4-01 | todo |
| [T-P7-019](todo/P7-remaining-scope.md#t-p7-019--remaining-f19-settings-m) | Remaining F19 settings | M | T-P7-018 | blocked (GAP-015) |
| [T-P7-020](todo/P7-remaining-scope.md#t-p7-020--help-content-s) | Help content | S | T-P7-018 | blocked (GAP-015) |
| [T-P7-021](todo/P7-remaining-scope.md#t-p7-021--push-preview-privacy-setting-m) | Push preview privacy setting | M | S-P4-03, T-P7-018 | blocked (GAP-019) |
| [T-P7-022](todo/P7-remaining-scope.md#t-p7-022--per-category-and-per-channel-notification-preferences-m) | Per-category and per-channel notification preferences | M | S-P4-03, T-P7-018 | blocked (GAP-013) |
| [T-P7-023](todo/P7-remaining-scope.md#t-p7-023--editable-quiet-hours-and-which-pushes-respect-them-s) | Editable quiet hours and which pushes respect them | S | T-P7-022 | blocked (GAP-013, GAP-061) |
| [T-P7-024](todo/P7-remaining-scope.md#t-p7-024--notification-center-retention-digests-and-badges-s) | Notification center retention, digests and badges | S | S-P4-03 | blocked (GAP-013) |
| [T-P7-025](todo/P7-remaining-scope.md#t-p7-025--search-api-over-the-users-own-records-m) | Search API over the user's own records | M | S-P6-01 | blocked (GAP-014) |
| [T-P7-026](todo/P7-remaining-scope.md#t-p7-026--search-screens-on-mobile-and-web-m) | Search screens on mobile and web | M | T-P7-025 | blocked (GAP-014) |
| [T-P7-027](todo/P7-remaining-scope.md#t-p7-027--f18-import-and-export-beyond-e-statements-and-report-csv-s) | F18 import and export beyond e-statements and report CSV | S | S-P3-06, S-P6-02 | blocked (GAP-014) |
| [T-P7-028](todo/P7-remaining-scope.md#t-p7-028--personal-debt-posting-rules-s) | Personal debt posting rules | S | S-P1-02 | blocked (GAP-012) |
| [T-P7-029](todo/P7-remaining-scope.md#t-p7-029--create-and-list-personal-debts-m) | Create and list personal debts | M | T-P7-028, S-P5-06 | blocked (GAP-012) |
| [T-P7-030](todo/P7-remaining-scope.md#t-p7-030--settle-a-personal-debt-s) | Settle a personal debt | S | T-P7-029 | blocked (GAP-012) |
| [T-P7-031](todo/P7-remaining-scope.md#t-p7-031--forgive-a-personal-debt-as-creditor-s) | Forgive a personal debt as creditor | S | T-P7-029, S-P5-07 | blocked (GAP-012, GAP-066) |
| [T-P7-032](todo/P7-remaining-scope.md#t-p7-032--personal-debt-screens-and-beranda-cards-m) | Personal debt screens and Beranda cards | M | T-P7-029, T-P7-030 | blocked (GAP-012) |
| [T-P7-033](todo/P7-remaining-scope.md#t-p7-033--pdp-requests-from-users-api-s) | PDP requests from users: API | S | S-P0-06, S-P1-01 | todo |
| [T-P7-034](todo/P7-remaining-scope.md#t-p7-034--pdp-requests-from-users-screens-m) | PDP requests from users: screens | M | T-P7-033, T-P7-004, T-P7-005 | todo |
| [T-P7-035](todo/P7-remaining-scope.md#t-p7-035--admin-pdp-queue-with-3x24-hour-timers-m) | Admin PDP queue with 3x24-hour timers | M | T-P7-033, S-P2-03 | todo (ADR-051 while GAP-016 is open) |
| [T-P7-036](todo/P7-remaining-scope.md#t-p7-036--due-time-alerts-for-the-pdp-and-takedown-queues-s) | Due-time alerts for the PDP and takedown queues | S | T-P7-035, S-P4-05, S-P0-09 | todo |
| [T-P7-037](todo/P7-remaining-scope.md#t-p7-037--staff-access-grants-and-audited-support-reads-m) | Staff access grants and audited support reads | M | S-P2-03, S-P0-05 | todo (ADR-051 while GAP-016 is open) |
| [T-P7-038](todo/P7-remaining-scope.md#t-p7-038--support-view-in-the-admin-console-s) | Support view in the admin console | S | T-P7-037 | todo |
| [T-P7-039](todo/P7-remaining-scope.md#t-p7-039--account-deletion-status-in-the-admin-console-s) | Account deletion status in the admin console | S | T-P7-010, S-P2-03 | todo |
| [T-P7-040](todo/P7-remaining-scope.md#t-p7-040--audit-log-review-s) | Audit log review | S | T-P7-037, S-P2-03 | todo |
| [T-P7-041](todo/P7-remaining-scope.md#t-p7-041--admin-console-beyond-adr-051-m) | Admin console beyond ADR-051 | M | T-P7-035, T-P7-038 | blocked (GAP-016) |
| [T-P7-042](todo/P7-remaining-scope.md#t-p7-042--guest-tandai-sudah-bayar-m) | Guest "Tandai sudah bayar" | M | S-P5-12 | blocked (GAP-017) |
| [T-P7-043](todo/P7-remaining-scope.md#t-p7-043--guest-proof-and-correction-request-m) | Guest proof and correction request | M | T-P7-042 | blocked (GAP-017) |
| [T-P7-044](todo/P7-remaining-scope.md#t-p7-044--guest-link-delivery-expiry-and-reveal-check-m) | Guest link delivery, expiry and reveal check | M | S-P5-12 | blocked (GAP-017) |
| [T-P7-045](todo/P7-remaining-scope.md#t-p7-045--receipt-image-on-the-guest-page-s) | Receipt image on the guest page | S | S-P5-12 | blocked (GAP-017) |
| [T-P7-046](todo/P7-remaining-scope.md#t-p7-046--guest-to-user-account-conversion-m) | Guest to user account conversion | M | T-P7-042 | blocked (GAP-017) |
| [T-P7-047](todo/P7-remaining-scope.md#t-p7-047--guest-e2e-beyond-viewing-s) | Guest E2E beyond viewing | S | T-P7-042, T-P7-043, T-P7-044, T-P7-045, T-P7-046 | blocked (GAP-017) |
| [T-P7-999](todo/P7-remaining-scope.md#t-p7-999--checkpoint-s) | Phase P7 checkpoint | S | every unblocked T-P7 task (listed in the phase file) | todo |

## P8 Launch hardening

Tasks: 53 (29 todo, 24 blocked). File: [tasks/todo/P8-launch-hardening.md](todo/P8-launch-hardening.md).

| Id | Title | Size | Depends on | Status |
|---|---|---|---|---|
| [T-P8-001](todo/P8-launch-hardening.md#t-p8-001--staging-stack-in-terraform-m) | Staging stack in Terraform | M | S-P0-12 | todo |
| [T-P8-002](todo/P8-launch-hardening.md#t-p8-002--staging-delivery-smoke-tests-and-e2e-m) | Staging delivery, smoke tests and E2E | M | T-P8-001 | todo |
| [T-P8-003](todo/P8-launch-hardening.md#t-p8-003--production-stack-in-terraform-m) | Production stack in Terraform | M | T-P8-001, T-P8-002 | todo |
| [T-P8-004](todo/P8-launch-hardening.md#t-p8-004--finly-domains-tls-and-cors-s) | Finly domains, TLS and CORS | S | T-P8-001, T-P8-003 | blocked (GAP-044) |
| [T-P8-005](todo/P8-launch-hardening.md#t-p8-005--object-storage-lifecycles-versioning-and-residency-s) | Object storage lifecycles, versioning and residency | S | T-P8-001, T-P8-003 | todo |
| [T-P8-006](todo/P8-launch-hardening.md#t-p8-006--protected-deletion-log-and-audit-log-copy-m) | Protected deletion log and audit-log copy | M | T-P8-005, S-P7-01 | todo |
| [T-P8-007](todo/P8-launch-hardening.md#t-p8-007--restore-runbook-and-deletion-replay-m) | Restore runbook and deletion replay | M | T-P8-006 | todo |
| [T-P8-008](todo/P8-launch-hardening.md#t-p8-008--restore-drill-in-staging-s) | Restore drill in staging | S | T-P8-002, T-P8-007 | todo |
| [T-P8-009](todo/P8-launch-hardening.md#t-p8-009--production-backup-retention-rpo-rto-and-redundancy-s) | Production backup retention, RPO, RTO and redundancy | S | T-P8-003, T-P8-008 | blocked (GAP-009) |
| [T-P8-010](todo/P8-launch-hardening.md#t-p8-010--processor-transfer-register-and-production-egress-m) | Processor transfer register and production egress | M | T-P8-003 | todo |
| [T-P8-011](todo/P8-launch-hardening.md#t-p8-011--staff-identity-provider-with-mfa-m) | Staff identity provider with MFA | M | T-P8-004, T-P8-010, S-P7-06 | blocked (GAP-044, GAP-037) |
| [T-P8-012](todo/P8-launch-hardening.md#t-p8-012--outbound-email-on-finly-domains-m) | Outbound email on Finly domains | M | T-P8-004, T-P8-010 | blocked (GAP-044, GAP-040) |
| [T-P8-013](todo/P8-launch-hardening.md#t-p8-013--ses-receiving-on-the-inbound-subdomain-s) | SES receiving on the inbound subdomain | S | T-P8-004, T-P8-010, S-P3-01 | blocked (GAP-044, GAP-042) |
| [T-P8-014](todo/P8-launch-hardening.md#t-p8-014--otp-vendor-and-whatsapp-sender-m) | OTP vendor and WhatsApp sender | M | T-P8-010, S-P1-01 | blocked (GAP-043, GAP-037, GAP-040) |
| [T-P8-015](todo/P8-launch-hardening.md#t-p8-015--production-fcm-apns-and-web-push-m) | Production FCM, APNs and Web Push | M | T-P8-010, S-P4-03 | blocked (GAP-037) |
| [T-P8-016](todo/P8-launch-hardening.md#t-p8-016--google-and-apple-sign-in-in-production-s) | Google and Apple sign-in in production | S | T-P8-004, T-P8-010, T-P8-012, S-P1-06 | blocked (GAP-037, GAP-040, GAP-044) |
| [T-P8-017](todo/P8-launch-hardening.md#t-p8-017--error-tracking-in-production-s) | Error tracking in production | S | T-P8-002, T-P8-010 | blocked (GAP-037) |
| [T-P8-018](todo/P8-launch-hardening.md#t-p8-018--ml-models-in-production-m) | ML models in production | M | T-P8-010, S-P3-04, S-P5-04 | blocked (GAP-004, GAP-005) |
| [T-P8-019](todo/P8-launch-hardening.md#t-p8-019--analytics-sink-s) | Analytics sink | S | T-P8-010, S-P0-09 | blocked (GAP-022) |
| [T-P8-020](todo/P8-launch-hardening.md#t-p8-020--security-alerts-for-accounts-payments-and-discovery-m) | Security alerts for accounts, payments and discovery | M | T-P8-002, S-P0-09 | todo |
| [T-P8-021](todo/P8-launch-hardening.md#t-p8-021--operational-and-governance-alerts-m) | Operational and governance alerts | M | T-P8-002, S-P2-03, S-P6-01 | todo |
| [T-P8-022](todo/P8-launch-hardening.md#t-p8-022--dast-against-staging-m) | DAST against staging | M | T-P8-002 | todo |
| [T-P8-023](todo/P8-launch-hardening.md#t-p8-023--abuse-tests-otp-pumping-and-contact-discovery-enumeration-m) | Abuse tests: OTP pumping and contact-discovery enumeration | M | T-P8-020, S-P4-07 | todo |
| [T-P8-024](todo/P8-launch-hardening.md#t-p8-024--abuse-tests-guest-scraping-socket-floods-and-upload-floods-m) | Abuse tests: guest scraping, socket floods and upload floods | M | T-P8-020, S-P5-12 | todo |
| [T-P8-025](todo/P8-launch-hardening.md#t-p8-025--play-integrity-quota-increase-s) | Play Integrity quota increase | S | S-P1-01 | blocked (GAP-009, GAP-040) |
| [T-P8-026](todo/P8-launch-hardening.md#t-p8-026--breach-runbook-and-notice-templates-s) | Breach runbook and notice templates | S | T-P8-020, T-P8-021 | todo |
| [T-P8-027](todo/P8-launch-hardening.md#t-p8-027--breach-tabletop-exercise-s) | Breach tabletop exercise | S | T-P8-026 | blocked (GAP-036) |
| [T-P8-028](todo/P8-launch-hardening.md#t-p8-028--mitigation-evidence-m-001-to-m-034-m) | Mitigation evidence: M-001 to M-034 | M | T-P8-002, S-P5-13, S-P7-01 | todo |
| [T-P8-029](todo/P8-launch-hardening.md#t-p8-029--mitigation-evidence-m-035-to-m-062-m) | Mitigation evidence: M-035 to M-062 | M | T-P8-028, S-P2-03, S-P3-01, S-P4-05, S-P5-13 | todo |
| [T-P8-030](todo/P8-launch-hardening.md#t-p8-030--mitigation-evidence-m-063-to-m-091-m) | Mitigation evidence: M-063 to M-091 | M | T-P8-006, T-P8-008, T-P8-010, T-P8-021, T-P8-022, T-P8-024, T-P8-029, S-P7-06 | todo |
| [T-P8-031](todo/P8-launch-hardening.md#t-p8-031--penetration-test-scope-brief-and-environment-s) | Penetration test scope, brief and environment | S | T-P8-022, T-P8-028 | todo |
| [T-P8-032](todo/P8-launch-hardening.md#t-p8-032--penetration-test-remediation-and-retest-m) | Penetration test remediation and retest | M | T-P8-029, T-P8-030, T-P8-031 | todo |
| [T-P8-033](todo/P8-launch-hardening.md#t-p8-033--16-kb-page-size-check-on-every-release-build-s) | 16 KB page-size check on every release build | S | S-P0-08 | todo |
| [T-P8-034](todo/P8-launch-hardening.md#t-p8-034--crash-free-sessions-and-release-health-s) | Crash-free sessions and release health | S | T-P8-002, S-P0-09 | todo |
| [T-P8-035](todo/P8-launch-hardening.md#t-p8-035--real-source-capture-targets-on-release-builds-m) | Real-source capture targets on release builds | M | S-P2-08, T-P8-034 | blocked (GAP-045, GAP-010) |
| [T-P8-036](todo/P8-launch-hardening.md#t-p8-036--12-targets-on-the-reference-device-and-the-stability-gate-m) | §12 targets on the reference device and the stability gate | M | S-P6-08, T-P8-017, T-P8-023, T-P8-034 | blocked (GAP-009) |
| [T-P8-037](todo/P8-launch-hardening.md#t-p8-037--store-build-pipeline-and-release-checklist-m) | Store build pipeline and release checklist | M | T-P8-033, S-P0-08 | todo |
| [T-P8-038](todo/P8-launch-hardening.md#t-p8-038--organization-store-accounts-and-signing-s) | Organization store accounts and signing | S | T-P8-037 | blocked (GAP-040) |
| [T-P8-039](todo/P8-launch-hardening.md#t-p8-039--android-developer-verification-s) | Android developer verification | S | T-P8-038 | blocked (GAP-041, GAP-040) |
| [T-P8-040](todo/P8-launch-hardening.md#t-p8-040--store-privacy-disclosures-from-the-data-inventory-s) | Store privacy disclosures from the data inventory | S | T-P8-010, S-P7-01 | todo |
| [T-P8-041](todo/P8-launch-hardening.md#t-p8-041--store-mandated-deletion-and-sign-in-on-release-builds-s) | Store-mandated deletion and sign-in on release builds | S | T-P8-002, S-P1-06, S-P7-01 | todo |
| [T-P8-042](todo/P8-launch-hardening.md#t-p8-042--universal-links-app-links-and-guest-links-on-production-domains-s) | Universal Links, App Links and guest links on production domains | S | T-P8-004, T-P8-038, S-P4-06, S-P5-12 | blocked (GAP-044, GAP-040) |
| [T-P8-043](todo/P8-launch-hardening.md#t-p8-043--published-minimum-age-and-the-age-gate-s) | Published minimum age and the age gate | S | S-P1-09 | blocked (GAP-033, GAP-034) |
| [T-P8-044](todo/P8-launch-hardening.md#t-p8-044--play-closed-track-release-m) | Play closed-track release | M | T-P8-003, T-P8-012, T-P8-037, T-P8-038, T-P8-039, T-P8-040, T-P8-041, T-P8-043 | blocked (GAP-024, GAP-040, GAP-041) |
| [T-P8-045](todo/P8-launch-hardening.md#t-p8-045--app-store-position-and-external-testflight-m) | App Store position and external TestFlight | M | T-P8-003, T-P8-012, T-P8-037, T-P8-038, T-P8-040, T-P8-041, T-P8-043 | blocked (GAP-039, GAP-040) |
| [T-P8-046](todo/P8-launch-hardening.md#t-p8-046--transfer-register-pack-for-counsel-s) | Transfer register pack for counsel | S | T-P8-010 | todo |
| [T-P8-047](todo/P8-launch-hardening.md#t-p8-047--dependency-and-licence-register-pack-s) | Dependency and licence register pack | S | T-P8-030, T-P8-037 | todo |
| [T-P8-048](todo/P8-launch-hardening.md#t-p8-048--licensing-reassessment-triggers-and-guards-s) | Licensing reassessment triggers and guards | S | T-P8-030 | todo |
| [T-P8-049](todo/P8-launch-hardening.md#t-p8-049--pse-registration-data-pack-s) | PSE registration data pack | S | T-P8-003, T-P8-021, S-P7-06 | todo |
| [T-P8-050](todo/P8-launch-hardening.md#t-p8-050--dpia-draft-from-the-threat-model-m) | DPIA draft from the threat model | M | T-P8-028, T-P8-029, T-P8-030, T-P8-046 | todo |
| [T-P8-051](todo/P8-launch-hardening.md#t-p8-051--counsel-review-and-recorded-answers-s) | Counsel review and recorded answers | S | T-P8-046, T-P8-047, T-P8-048, T-P8-049, T-P8-050 | blocked (GAP-008, GAP-032, GAP-035, GAP-037, GAP-038, GAP-042) |
| [T-P8-052](todo/P8-launch-hardening.md#t-p8-052--retention-periods-set-with-counsel-s) | Retention periods set with counsel | S | T-P8-006, T-P8-051 | blocked (GAP-035) |
| [T-P8-999](todo/P8-launch-hardening.md#t-p8-999--checkpoint-m) | Phase P8 checkpoint | M | T-P8-001 to T-P8-052 | blocked (GAP-001, GAP-002, GAP-003, GAP-008, GAP-009, GAP-010, GAP-015, GAP-017, GAP-018, GAP-019, GAP-024, GAP-032, GAP-033, GAP-034, GAP-035, GAP-036, GAP-037, GAP-038, GAP-039, GAP-040, GAP-041, GAP-042, GAP-043, GAP-044, GAP-045, GAP-055) |
