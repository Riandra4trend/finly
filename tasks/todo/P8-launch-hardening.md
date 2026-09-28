# P8 Launch hardening: tasks

Status: Draft for approval (2026-09-28)

**Scope.** This file breaks phase P8 of [tasks/plan.md](../plan.md) into tasks T-P8-001 to T-P8-052 and the checkpoint T-P8-999. P8 is verification, operations and release work, not features. It covers §4 environments, backups, observability and real providers; THREAT_MODEL 8.6 to 8.8; the F14 performance criterion; the F9 minimum age and F19 store-mandated deletion at their available depth; and the store and legal facts in [VERIFIED_FACTS.md](../../docs/research/VERIFIED_FACTS.md). Missing from `docs/SPEC.md` and therefore not planned beyond a blocked task: §12 (the reference phone and every availability, backup, latency and crash-free target, GAP-009), §11 (licensing and legal, GAP-008), §8 (models, GAP-004 to GAP-007), §17 (source priorities, GAP-010) and the details of F19 and F21 (GAP-015, GAP-017). No target, vendor, identifier, domain or legal position is invented here; external facts are cited by id, and anything not in VERIFIED_FACTS is marked unverified.

## Phase goal

Close the launch blockers: security, performance, operations, stores and legal. The checkpoint (T-P8-999) passes only when every launch-blocking gap in plan section 5.2 is closed or waived in writing, every mitigation M-001 to M-091 has evidence, no critical or high penetration-test finding is open, the performance and crash-free targets are met on the reference device, a restore drill has succeeded, and builds are approved on the Play closed track and on external TestFlight.

## Slices

| Slice | Title | Tasks | Depends on | Tasks blocked by gaps |
|---|---|---|---|---|
| S-P8-01 | Staging, production, backups and restore | T-P8-001 to T-P8-009 | S-P0-12 | T-P8-004 (GAP-044), T-P8-009 (GAP-009) |
| S-P8-02 | Real providers behind the transfer register | T-P8-010 to T-P8-019 | S-P8-01 | T-P8-011 to T-P8-019 (GAP-004, GAP-005, GAP-022, GAP-037, GAP-040, GAP-042, GAP-043, GAP-044) |
| S-P8-03 | Security verification | T-P8-020 to T-P8-032 | S-P8-01 | T-P8-025 (GAP-009, GAP-040), T-P8-027 (GAP-036) |
| S-P8-04 | Performance and stability | T-P8-033 to T-P8-036 | S-P6-08 | T-P8-035 (GAP-010, GAP-045), T-P8-036 (GAP-009) |
| S-P8-05 | Store readiness | T-P8-037 to T-P8-045 | S-P7-01 | T-P8-038, T-P8-039, T-P8-042 to T-P8-045 (GAP-024, GAP-033, GAP-034, GAP-039, GAP-040, GAP-041, GAP-044); GAP-021 blocks nothing while ADR-054's default applies |
| S-P8-06 | Legal and compliance evidence | T-P8-046 to T-P8-052 | S-P8-03 | T-P8-051 (GAP-008, GAP-032, GAP-035, GAP-037, GAP-038, GAP-042), T-P8-052 (GAP-035) |

## Conventions

- Every task meets the definition of done in plan section 2. Commands are planned; P0 creates them and records the final forms in `AGENTS.md`.
- `terraform -chdir=infra/terraform/envs/<env>` assumes the per-environment roots that S-P0-12 creates for dev; S-P0-12 fixes the layout.
- `pnpm security:sca`, `security:secrets`, `security:iac` and `security:fuzz` are the ADR-067 commands chosen in S-P0-10; `security:dast` is added in T-P8-022 and `security:sbom` in T-P8-037. Every tool behind them is unverified and is justified in ADR-067 when chosen.
- Suites run against a deployed environment with `FINLY_TARGET=staging` (planned); without it they run against the local stack. `test:smoke` is the post-deploy suite S-P0-12 creates.
- `pnpm docs:check-mitigations` (added in T-P8-028) fails unless every M-NNN in THREAT_MODEL section 7 has an evidence row.
- New operational documents go under `docs/runbooks/` and compliance inputs for counsel under `docs/compliance/`.

## Deviations from tasks/plan.md

1. S-P8-01 gains T-P8-004 (production and staging domains, GAP-044), and S-P8-05 gains T-P8-042 (link association files on the production domain, GAP-044, GAP-040). The plan lists GAP-044 as launch-blocking for these but names no P8 task for them.
2. S-P8-04 gains T-P8-035, which checks the F1 capture targets on release builds with a real enabled source. The F9 three-minute first-capture target is not measured again here: T-P2-076 measures it, and the checkpoint only checks that its result is recorded.
3. Some tasks name gaps their slice summary does not list, where the gap blocks that task directly: GAP-040 (the PT owns the Apple, Play Console and WhatsApp accounts; T-P8-012, T-P8-014, T-P8-016, T-P8-025), GAP-042 (mailauth in production; T-P8-013), GAP-005 (receipt retention; T-P8-018) and GAP-009 (quota sizing; T-P8-025).
4. The staff identity provider (ADR-051 says it is chosen before staging) is planned here as a real provider replacing the mock OIDC (T-P8-011), since no earlier slice replaces it.
5. T-P8-018 takes over T-P3-027 (screenshot capture with a real OCR model), because the real OCR adapter first exists in T-P8-018; S-P5-04 ships only the ML mock.

## S-P8-01 Staging, production, backups and restore

### T-P8-001 · Staging stack in Terraform (M)

- **Slice:** S-P8-01
- **Features:** §4 Data and infrastructure (dev, staging and prod; Terraform); ARCHITECTURE 3.1, 3.3; ADR-013, ADR-019, ADR-020; M-027, M-074, M-075, M-076
- **Depends on:** S-P0-12
- **Goal:** A production-shaped staging environment in ap-southeast-3, built from the modules S-P0-12 wrote for dev, with its own state, network and KMS keys.
- **Acceptance criteria:**
  - `infra/terraform/envs/staging` reuses the dev modules and creates every resource in ap-southeast-3 with its own Terraform state and network. Only the load balancer is public, and the ML service accepts traffic from the worker only (ARCHITECTURE 3.1, M-076).
  - RDS PostgreSQL runs the version the S-P0-12 spike confirmed as creatable (18, or 17; fact INF-01) with the in-transit TLS settings confirmed in P0. Automated backups and point-in-time recovery are on, with a staging-only retention value recorded as an engineering-default ADR; production values wait for GAP-009 (T-P8-009).
  - Node-based ElastiCache Valkey uses a custom parameter group with `maxmemory-policy=noeviction`; no ElastiCache Serverless (facts INF-04, S4-13; ADR-019).
  - Staging has its own KMS keys for data keys, each HMAC purpose (blind indexes, fingerprints, discovery), the registry signing key and the PIN pepper. Disabling a key or scheduling its deletion is allowed only to a break-glass role and raises an alarm (M-075). A post-deploy smoke case shows a dev ciphertext cannot be decrypted with staging keys (M-074).
  - Buckets are private with public access blocked and SSE-KMS (M-027). Provider secrets live in Secrets Manager and are injected at task start; none appear in task definitions or the repository (M-075).
  - CloudFront and WAF front web, admin and API; the admin hostname has its own WAF rules (ADR-051). Provider-default hostnames serve until T-P8-004.
  - The IaC scanner reports no public bucket, open security group, unencrypted data store or wildcard key policy.
- **Verification:** `terraform -chdir=infra/terraform/envs/staging validate`; `terraform -chdir=infra/terraform/envs/staging plan`; `pnpm security:iac`; `pnpm security:secrets`; `FINLY_TARGET=staging pnpm --filter @finly/api test:smoke`
- **Status:** todo
- **Notes:** ECS on Fargate, SNS, SQS and the container registry follow what the S-P0-12 region spike confirmed (Fargate is unverified in fact INF-01). GAP-042 recommends counsel review of the Unleash image licence before staging; it blocks only production (T-P8-003, T-P8-051).

### T-P8-002 · Staging delivery, smoke tests and E2E (M)

- **Slice:** S-P8-01
- **Features:** ARCHITECTURE 3.3, 3.4; DATA_MODEL 7.1, 7.2; ADR-046, ADR-056; M-064, M-081, M-082
- **Depends on:** T-P8-001
- **Goal:** Every commit that passes the dev smoke test is promoted to staging, migrated, rolled and exercised by the E2E suites; production deploys wait for manual approval.
- **Acceptance criteria:**
  - CI promotes the same commit-tagged images from dev to staging; images are built only by CI from `main` (M-081).
  - A one-off task running as `finly_migrator` applies migrations before services roll. CI also migrates the previous release's schema loaded with seed data, proving expand-then-contract (DATA_MODEL 7.1).
  - `db:seed` refuses to run against staging (DATA_MODEL 7.2, M-082). The reference scripts (category catalogue, bank registry rows marked unverified, verified source identifiers) run idempotently.
  - The staging E2E suites create their own synthetic accounts through the API, using the reserved DEMO phone and email patterns. No production data reaches staging (ARCHITECTURE 3.3).
  - Each provider stays on its mock in staging until its S-P8-02 task approves the real adapter. The startup check that refuses every mock runs in CI with `FINLY_APP_ENV=production` (M-082).
  - Sentry runs per environment with `dataCollection` set explicitly to collect no user info, cookies, HTTP bodies, database query data or queue payloads, plus the `beforeSend` scrubber (ADR-046, fact S4-22).
  - The production deploy step exists and waits for manual approval (ARCHITECTURE 3.4).
- **Verification:** `pnpm verify`; `pnpm --filter @finly/db db:check`; `FINLY_TARGET=staging pnpm --filter @finly/api test:smoke`; `FINLY_TARGET=staging pnpm --filter @finly/web test:e2e`; `FINLY_TARGET=staging pnpm --filter @finly/admin test:e2e`; `pnpm turbo run test:scrub`
- **Status:** todo

### T-P8-003 · Production stack in Terraform (M)

- **Slice:** S-P8-01
- **Features:** ARCHITECTURE 3.1, 3.3; ADR-020, ADR-048, ADR-051, ADR-056; F5 acceptance (remote switch-off); M-066, M-075, M-076, M-082, M-083
- **Depends on:** T-P8-001, T-P8-002
- **Goal:** Production exists in ap-southeast-3 with its own state, network and keys, deploys only after manual approval, and runs every provider as an approved real adapter or not at all.
- **Acceptance criteria:**
  - `infra/terraform/envs/prod` uses the same modules, its own KMS keys under the M-075 break-glass rules, and applies only with approval (ARCHITECTURE 3.4).
  - Egress leaves through NAT with static IPs and reaches only processors whose transfer basis is recorded in the register (T-P8-010); the allowlist is empty until then (M-066, M-076).
  - The Unleash admin interface is reachable only from the staff network (M-083; Unleash SSO support unverified); flag changes are mirrored into `audit_logs`.
  - A production startup test proves every provider interface resolves to an approved real adapter or to a disabled feature, never to a mock, and that `db:seed` and `db:reset` refuse to run (M-082).
  - RDS Multi-AZ, instance sizes and backup retention are variables; T-P8-009 sets their production values (GAP-009).
  - F5 acceptance "Any provider can be switched off remotely without an app release" is shown in staging: turning `payments.flip_level1` off removes "Buka Flip" on the next `/v1/config` fetch.
  - Unleash and inbound-email are defined but run no tasks in production until counsel answers GAP-042 (T-P8-051). Until then `/v1/config` serves the compiled fail-closed defaults (ADR-048).
- **Verification:** `terraform -chdir=infra/terraform/envs/prod validate`; `terraform -chdir=infra/terraform/envs/prod plan`; `pnpm security:iac`; `FINLY_APP_ENV=production pnpm --filter @finly/api test:integration -- startup`; `FINLY_TARGET=staging pnpm --filter @finly/mobile test:e2e -- kill-switch`
- **Status:** todo
- **Notes:** Launch needs Unleash running in production, so GAP-042 is launch-blocking in practice (plan 5.2).

### T-P8-004 · Finly domains, TLS and CORS (S)

- **Slice:** S-P8-01
- **Features:** §4 apps/admin (own domain) and Deep links; API 1.11 (CORS), 2.2 (servers); ADR-042, ADR-051, ADR-055; M-016, M-090
- **Depends on:** T-P8-001, T-P8-003
- **Goal:** Staging and production move from provider-default hostnames to the domains product supplies.
- **Acceptance criteria:**
  - Web, admin (a separate domain), API and admin-API hostnames exist per environment with TLS; HSTS and the other M-090 headers are present on each (header check in web and admin E2E).
  - CORS allows only the web and admin origins, and the admin origin only on the admin host (API 1.11).
  - The emitted OpenAPI `servers` replace the `api.example.invalid` and `admin-api.example.invalid` placeholders (API 2.2), and the api-client regenerates with no unexpected diff.
  - The inbound-email subdomain and the sending domain are delegated, ready for T-P8-012 and T-P8-013.
- **Verification:** `terraform -chdir=infra/terraform/envs/prod plan`; `pnpm --filter @finly/api openapi:emit`; `pnpm --filter @finly/api openapi:validate`; `FINLY_TARGET=staging pnpm --filter @finly/web test:e2e -- headers`; `FINLY_TARGET=staging pnpm --filter @finly/admin test:e2e -- headers`
- **Status:** blocked (GAP-044)

### T-P8-005 · Object storage lifecycles, versioning and residency (S)

- **Slice:** S-P8-01
- **Features:** DATA_MODEL 1.11, 7.3; ADR-053; M-027, M-047, M-086
- **Depends on:** T-P8-001, T-P8-003
- **Goal:** Object retention and residency in staging and production match DATA_MODEL.
- **Acceptance criteria:**
  - The attachments bucket is versioned with a noncurrent-version expiry chosen here and recorded as an engineering-default ADR (DATA_MODEL 7.3 leaves the value to P8).
  - The raw-capture bucket is not versioned and its lifecycle deletes raw objects after 7 days by default (F1, ADR-053); export files expire 7 days after they are ready (DATA_MODEL 1.11).
  - No bucket replicates and no RDS snapshot is copied outside ap-southeast-3 (DATA_MODEL 7.3; a copy would be a GAP-037 question). An IaC scanner policy fails on any replication or snapshot copy to another region.
  - A post-deploy check reads the applied lifecycle rules in both environments and asserts the values above.
- **Verification:** `pnpm security:iac`; `FINLY_TARGET=staging pnpm --filter @finly/api test:smoke -- storage`
- **Status:** todo

### T-P8-006 · Protected deletion log and audit-log copy (M)

- **Slice:** S-P8-01
- **Features:** DATA_MODEL 3.8 (`deletion_requests`, `audit_logs`), 3.9, 7.3; ADR-053; M-085, M-086, M-087
- **Depends on:** T-P8-005, S-P7-01
- **Goal:** Completed deletions and security audit rows are also written to a store outside the database that the services cannot change, so a restore can replay deletions and audit history survives a database compromise.
- **Acceptance criteria:**
  - The protection mechanism is chosen and justified in an ADR (no mechanism is in VERIFIED_FACTS, so it is unverified until the ADR cites its source). The store has its own KMS key; the worker role can append but cannot overwrite or delete.
  - `deletion-run` appends the user id and completion time, nothing else, and sets the step `deletion_log_written`; a retried job writes one record (DATA_MODEL 3.9).
  - `audit_logs` rows (ids and enums only) are copied by an outbox handler that is idempotent on the event id (M-085).
  - Locally the store is the S3-compatible store in `infra/local`, so the flow runs end to end with mocks (§0.10).
  - Tests: a retried deletion writes one record; the api role can neither write nor delete in the store; `test:scrub` finds no names, phone numbers, emails or amounts in either copy.
- **Verification:** `pnpm turbo run test --filter=@finly/worker --filter=@finly/backend`; `pnpm --filter @finly/api test:integration -- deletion`; `pnpm turbo run test:scrub`; `pnpm security:iac`
- **Status:** todo
- **Notes:** The retention of the audit copy is set with counsel (GAP-035) and applied in T-P8-052.

### T-P8-007 · Restore runbook and deletion replay (M)

- **Slice:** S-P8-01
- **Features:** DATA_MODEL 4 (deletion exception), 7.3; ADR-013 (crypto-shredding), ADR-019 (Valkey is not a source of truth); M-074, M-086
- **Depends on:** T-P8-006
- **Goal:** A written restore procedure, and a command that replays every deletion completed after the restore point before traffic returns.
- **Acceptance criteria:**
  - `docs/runbooks/restore.md` covers: point-in-time restore into a new instance in ap-southeast-3 with traffic off; the deletion replay; re-registering Job Schedulers; letting the relay re-dispatch outbox events from a recent window (handlers are idempotent on the event id); running the invariants, the aggregate verification and the obligation reconciliation; then enabling traffic (DATA_MODEL 7.3).
  - `pnpm --filter @finly/worker restore:replay-deletions -- --since <restore point>` reads the protected log, runs the `deletion-run` code path as `finly_worker` under a `running` deletion request (DATA_MODEL section 4 exception), deletes the wrapped data key, and is idempotent; it logs ids only.
  - `pnpm --filter @finly/worker aggregates:verify -- --manual` starts an `aggregate_verification_runs` row with trigger `manual`.
  - Integration test: DEMO users, a backup, one deletion, a restore of the earlier copy, then the replay. Afterwards the deleted user's rows and data key are gone, their encrypted fields are unreadable, other users' ledgers are balanced with a pseudonymized counterparty, and `test:invariants` passes.
- **Verification:** `pnpm --filter @finly/api test:integration -- restore`; `pnpm --filter @finly/db test:invariants`; `pnpm turbo run test --filter=@finly/worker`
- **Status:** todo
- **Notes:** Money correctness: the replay must never touch another user's ledger rows except through the pseudonymization the deletion job already performs (ADR-053, GAP-015 option B).

### T-P8-008 · Restore drill in staging (S)

- **Slice:** S-P8-01
- **Features:** DATA_MODEL 7.3 (restore test); THREAT_MODEL 8.6 (restore drill); M-086
- **Depends on:** T-P8-002, T-P8-007
- **Goal:** Prove the runbook end to end on staging.
- **Acceptance criteria:**
  - Staging is restored to a point in time into an isolated instance, and at least one deletion completed after that point is replayed.
  - On the restored copy, `test:invariants`, a `manual` aggregate verification (status `passed`) and the obligation reconciliation check pass.
  - The duration of each runbook step is recorded in `docs/PROGRESS.md`, as the M-086 evidence that T-P8-030 cites; the comparison with RPO and RTO waits for GAP-009 (T-P8-009).
- **Verification:** `pnpm --filter @finly/worker restore:replay-deletions -- --since <restore point>`; `DATABASE_URL=<restored copy> pnpm --filter @finly/db test:invariants`; `DATABASE_URL=<restored copy> pnpm --filter @finly/worker aggregates:verify -- --manual`
- **Status:** todo

### T-P8-009 · Production backup retention, RPO, RTO and redundancy (S)

- **Slice:** S-P8-01
- **Features:** §12 (missing); DATA_MODEL 1.11 (Backups), 7.3; ARCHITECTURE 3.1 (Multi-AZ); ADR-013 (the window bounds how long shredded data survives)
- **Depends on:** T-P8-003, T-P8-008
- **Goal:** Production backups, point-in-time recovery and redundancy meet the targets §12 sets, proven by a drill.
- **Acceptance criteria:**
  - The backup retention window, RPO, RTO and Multi-AZ setting from §12 (or from product under GAP-009 option B) are applied in the production Terraform and written into DATA_MODEL 1.11 and 7.3.
  - A drill restores production into an isolated instance in ap-southeast-3 and meets RPO and RTO; results are recorded in `docs/PROGRESS.md`.
- **Verification:** `terraform -chdir=infra/terraform/envs/prod plan`; the T-P8-008 commands against the production restore target
- **Status:** blocked (GAP-009)

## S-P8-02 Real providers behind the transfer register

### T-P8-010 · Processor transfer register and production egress (M)

- **Slice:** S-P8-02
- **Features:** §4 Push, Observability, analytics; F9 sign-in; ADR-041, ADR-046, ADR-055, ADR-056; M-066, M-076
- **Depends on:** T-P8-003
- **Goal:** One typed register lists every processor, what it receives and its transfer basis, and production enables a processor only when its row is complete.
- **Acceptance criteria:**
  - A typed register in `packages/backend` holds, per processor: purpose, data categories sent (derived from the M-063 to M-066 payload rules), processing location as far as a fact states it (otherwise "unverified"), transfer basis (empty until counsel decides, GAP-037) and status.
  - Rows exist for FCM, APNs, browser Web Push services, Google sign-in, Apple sign-in, Sentry, the OTP vendor (GAP-043), EAS, the staff identity provider, the analytics sink (GAP-022) and the in-region AWS services. Push egress includes `*.push.apple.com` for iOS web push (fact ios-09-web-push).
  - Terraform builds the production egress allowlist from rows with a recorded basis.
  - A production startup check refuses to enable a real adapter whose processor row has no basis, logging only the processor code; a CI test fails when an adapter exists without a row. The test run is recorded in `docs/PROGRESS.md` as the M-066 evidence that T-P8-030 cites.
- **Verification:** `pnpm turbo run test --filter=@finly/backend`; `FINLY_APP_ENV=production pnpm --filter @finly/api test:integration -- startup`; `terraform -chdir=infra/terraform/envs/prod plan`
- **Status:** todo
- **Notes:** Payloads stay free of financial data whatever basis counsel picks (ADR-041, ADR-046). T-P8-046 renders this register for counsel.

### T-P8-011 · Staff identity provider with MFA (M)

- **Slice:** S-P8-02
- **Features:** §4 apps/admin (staff SSO with MFA); F20; ADR-051, ADR-065; M-015, M-016, M-084
- **Depends on:** T-P8-004, T-P8-010, S-P7-06
- **Goal:** A real staff identity provider replaces the mock OIDC in staging and production, with MFA checked at the API.
- **Acceptance criteria:**
  - The provider is chosen and justified in an ADR (unverified: VERIFIED_FACTS names none), including its processing location for the register.
  - The API rejects a staff token without the MFA claim; staff sessions are short; a staff token on `/v1` and a user token on `/admin/v1` are rejected (M-015), as `test:authz` shows.
  - The admin E2E suite passes against staging with the real provider.
  - At least two staff hold `parser_ops` or `admin`, so the ADR-065 second approval is possible, and the mock OIDC refuses to start in production (M-082).
- **Verification:** `pnpm --filter @finly/api test:authz`; `FINLY_TARGET=staging pnpm --filter @finly/admin test:e2e`; `FINLY_APP_ENV=production pnpm --filter @finly/api test:integration -- startup`
- **Status:** blocked (GAP-044; GAP-037 if the provider processes data outside Indonesia)

### T-P8-012 · Outbound email on Finly domains (M)

- **Slice:** S-P8-02
- **Features:** F9 email OTP and Apple private relay; ADR-055, ADR-056; M-082; facts INF-01, ios-06-siwa-private-relay
- **Depends on:** T-P8-004, T-P8-010
- **Goal:** Email OTP and notices leave through the SES v2 API in ap-southeast-3 from Finly's own domain and reach Apple private relay addresses.
- **Acceptance criteria:**
  - Mail goes through the SES v2 API; there is no SMTP endpoint in Jakarta (fact INF-01).
  - Each sending domain has SPF, and DKIM with `d=` matching the From domain when the envelope sender differs (fact ios-06-siwa-private-relay).
  - Each sending source is registered with Apple's private email relay, within the 100-source organization limit; a staging OTP sent to a relay address is delivered, not bounced.
  - The real adapter passes the same interface tests as the local mail-drop mock (ADR-056); reserved DEMO addresses are never sent to in production (M-082); message bodies carry the code and neutral text only (`test:scrub`).
- **Verification:** `pnpm turbo run test --filter=@finly/backend`; `FINLY_TARGET=staging pnpm --filter @finly/api test:integration -- email-otp`; `pnpm turbo run test:scrub`
- **Status:** blocked (GAP-044, GAP-040)

### T-P8-013 · SES receiving on the inbound subdomain (S)

- **Slice:** S-P8-02
- **Features:** F1 Email forwarding; §3.3; ADR-028, ADR-053; M-045, M-047; facts INF-01, INF-03, LIB-01
- **Depends on:** T-P8-004, T-P8-010, S-P3-01
- **Goal:** Per-user forwarding addresses work in staging and production through SES receiving in Jakarta.
- **Acceptance criteria:**
  - The inbound subdomain's MX points to `inbound-smtp.ap-southeast-3.amazonaws.com` (fact INF-01). The receipt rule writes raw MIME to the KMS-encrypted raw bucket with its 7-day lifecycle and notifies through SNS to SQS (fact INF-03).
  - mailauth stays pinned at exactly 7.1.0 and its regression corpus passes (fact LIB-01).
  - In production the verified sender-domain list is empty until GAP-045 supplies samples, so production accepts no bank mail and deletes everything else at once (THREAT_MODEL TB5).
  - In staging, the spoofed, forwarded, unknown-address and rotated-address fixtures behave as M-045 requires, using the DEMO sender domain.
- **Verification:** `FINLY_TARGET=staging pnpm turbo run test --filter=@finly/inbound-email`; `pnpm --filter @finly/api test:integration -- inbound-email`
- **Status:** blocked (GAP-044, GAP-042)

### T-P8-014 · OTP vendor and WhatsApp sender (M)

- **Slice:** S-P8-02
- **Features:** F9 OTP rules; ADR-045; M-001, M-002, M-003, M-066; facts OTP-01, OTP-02
- **Depends on:** T-P8-010, S-P1-01
- **Goal:** Real phone OTP through the chosen vendor, with every F9 rule unchanged.
- **Acceptance criteria:**
  - The vendor adapter behind `OtpProvider` passes the same interface tests as the mock (ADR-056).
  - WhatsApp authentication messages come from a WhatsApp Business Account the PT owns, with a TTL of about 60 to 120 seconds so the SMS fallback fires inside the 5-minute code life (fact OTP-01, ADR-045). If one-tap autofill is used, the signature hash is registered for each build (fact OTP-01).
  - The alphanumeric sender ID is registered before launch (3 to 4 weeks' lead time, fact OTP-02). Only +62 numbers are accepted by default, blocked ranges come from remote config, and a global daily send budget has a circuit breaker (M-002).
  - Per-prefix conversion-rate and volume alarms fire in a staging alert test (M-003, fact OTP-02).
  - The THREAT_MODEL 8.3 OTP suite passes against the mock and against the vendor's test mode if it has one (unverified).
- **Verification:** `pnpm --filter @finly/api test:integration -- otp`; `FINLY_TARGET=staging pnpm --filter @finly/api test:alerts -- otp`; `pnpm turbo run test:scrub`
- **Status:** blocked (GAP-043, GAP-037, GAP-040)

### T-P8-015 · Production FCM, APNs and Web Push (M)

- **Slice:** S-P8-02
- **Features:** §4 Push; F2 push previews; ADR-041; M-063; facts MOB-20, S4-08, ios-09-web-push
- **Depends on:** T-P8-010, S-P4-03
- **Goal:** Real push delivery in staging and production, with neutral payloads.
- **Acceptance criteria:**
  - The FCM and APNs senders chosen in S-P4-03 read credentials from Secrets Manager; store and TestFlight builds use the APNs production environment. No Expo push service (fact MOB-20).
  - VAPID keys exist per environment for web-push 3.6.7 (fact S4-08). iOS web push is offered only after the PWA is on the Home Screen, from a user gesture, and every push is visible (fact ios-09-web-push).
  - `test:scrub` over every push template shows provider payloads carry only a notification id, a category and neutral localized text (M-063); `push.device_rendered_previews` stays off (GAP-019).
  - Invalid or expired device tokens are removed after a failed send.
- **Verification:** `pnpm turbo run test:scrub`; `pnpm --filter @finly/api test:authz -- push`; `FINLY_TARGET=staging pnpm --filter @finly/mobile test:e2e -- push`
- **Status:** blocked (GAP-037)
- **Notes:** GAP-019 changes only whether the device renders an amount after fetching it; provider payloads stay neutral either way.

### T-P8-016 · Google and Apple sign-in in production (S)

- **Slice:** S-P8-02
- **Features:** F9 sign-in methods and acceptance; ADR-055; M-014; facts ios-05-guideline-4-8, ios-06-siwa-private-relay
- **Depends on:** T-P8-004, T-P8-010, T-P8-012, S-P1-06
- **Goal:** `auth.google` and `auth.apple` are enabled in production with production client configuration.
- **Acceptance criteria:**
  - Production client ids per platform. Apple server-to-server notifications arrive on the production API host, are JWS-verified, and the endpoint supports TLS 1.2 or later (fact ios-06-siwa-private-relay).
  - Google is offered on iOS only while Apple is also offered (fact ios-05-guideline-4-8).
  - F9 acceptance "Every sign-in method works on each platform where it is offered" passes on release-mode builds against staging before either flag is turned on in production.
  - Deleting an account revokes its Sign in with Apple tokens in a live staging test (fact ios-05-guideline-4-8, M-014).
- **Verification:** `pnpm --filter @finly/api test:integration -- federated`; `FINLY_TARGET=staging pnpm --filter @finly/mobile test:e2e -- sign-in`; `FINLY_TARGET=staging pnpm --filter @finly/web test:e2e -- sign-in`
- **Status:** blocked (GAP-037, GAP-040, GAP-044)

### T-P8-017 · Error tracking in production (S)

- **Slice:** S-P8-02
- **Features:** §4 Observability; ADR-046; M-064; fact S4-22
- **Depends on:** T-P8-002, T-P8-010
- **Goal:** Sentry runs in production for api, worker, web, admin and mobile with nothing personal collected.
- **Acceptance criteria:**
  - Every server and web SDK sets `dataCollection` explicitly (no user info, cookies, HTTP bodies, database query data, queue payloads or genAI data) and runs the `beforeSend` scrubber; `@sentry/react-native` 8.28.0 has PII collection off and the same scrubber (fact S4-22).
  - Source maps upload during EAS native builds (fact S4-22); each release is tagged with the build version so T-P8-034 can report crash-free sessions per release.
  - The Sentry register row has a recorded basis before the production DSN is set.
- **Verification:** `pnpm turbo run test:scrub`; `FINLY_APP_ENV=production pnpm --filter @finly/api test:integration -- startup`
- **Status:** blocked (GAP-037)

### T-P8-018 · ML models in production (M)

- **Slice:** S-P8-02
- **Features:** F1 channels (screenshot OCR); F3 "open-source AI"; F11 acceptance (classifier gate); §8 (missing); ADR-032; M-049, M-051
- **Depends on:** T-P8-010, S-P3-04, S-P5-04
- **Goal:** The approved models replace the ML fixture mocks in production, or the ML features launch switched off.
- **Acceptance criteria:**
  - Models and their licences are the ones approved under GAP-004, with licences verified from primary sources (§0.5); receipt image retention follows GAP-005.
  - Model artifacts are checksum-pinned and in a format that cannot execute code; the service has no database credentials and no internet egress, is reachable from the worker only, and runs under CPU, memory and time limits (M-051).
  - Every output is zod-validated and reconciled, and the injection-string fixtures are rejected or reconciled (M-049).
  - Capture screenshot fixtures (from T-P3-022) pass against the approved OCR model at the accuracy the restored §8 sets; `ml.ocr` is then enabled for capture per environment (moved from T-P3-027).
  - `ml.ocr` and `ml.receipt_extraction` are turned on in production only after the above pass. Without GAP-004 answered, production launches with both flags off and no mock loaded (M-082).
  - If a classifier is ever enabled, F11 "the classifier reaches at least 85% top-1 accuracy on held-out real data before beta (Section 8.4)" is measured as GAP-007 defines; until then the prediction order stops before the classifier step.
- **Verification:** `pnpm turbo run test --filter=@finly/worker`; `uv run pytest` in `services/ml`; `pnpm --filter @finly/api test:integration -- receipt capture`; `FINLY_APP_ENV=production pnpm --filter @finly/api test:integration -- startup`
- **Status:** blocked (GAP-004, GAP-005)
- **Notes:** The AI parsing fallback (GAP-006) and the classifier (GAP-007) stay off; each gets its own task when its gap closes.

### T-P8-019 · Analytics sink (S)

- **Slice:** S-P8-02
- **Features:** §1 product metrics; §4 analytics; ADR-047; M-065; fact S4-23
- **Depends on:** T-P8-010, S-P0-09
- **Goal:** The ADR-047 relay forwards to the sink product chooses.
- **Acceptance criteria:**
  - The sink follows GAP-022 (recommended C: a Finly-owned event table in Jakarta). A sink outside Indonesia (option B) is enabled only after its register row has a basis (GAP-037).
  - The relay still validates against the catalog, drops unknown properties and strips IP addresses; events carry only the rotatable pseudonymous id (M-065).
  - The §1 metrics are visible: server-derived metrics from the database, client events from the sink (ARCHITECTURE 5.11), with no amounts, names or captured text (`test:scrub`).
- **Verification:** `pnpm turbo run test --filter=@finly/validation --filter=@finly/api`; `pnpm turbo run test:scrub`
- **Status:** blocked (GAP-022)

## S-P8-03 Security verification

### T-P8-020 · Security alerts for accounts, payments and discovery (M)

- **Slice:** S-P8-03
- **Features:** §4 Observability (dashboards and alerts); THREAT_MODEL abuse cases 1 to 5 and 14; M-003, M-075, M-089
- **Depends on:** T-P8-002, S-P0-09
- **Goal:** The account and payment-detail alerts of M-089 exist in staging and production, each proven by an alert test.
- **Acceptance criteria:**
  - Alerts: sign-in anomalies and new-device bursts; reveal spikes; a payment-method change followed by reveals; OTP conversion drops and send volume per prefix (M-003); contact-discovery volume; guest-route 404 bursts; KMS key disable or deletion attempts (M-075).
  - Each alert has a staging test that injects synthetic events and asserts the alert fires; alert payloads carry ids and counts only (`test:scrub`).
  - Thresholds live in the monitoring configuration and are recorded as engineering-default ADRs. Each alert has an entry in `docs/runbooks/alerts.md` with its meaning, threshold, on-call route and first response.
  - The alerting backend is the one chosen in S-P0-09 or S-P0-12 (unverified); if none was chosen, it is chosen and justified here.
- **Verification:** `FINLY_TARGET=staging pnpm --filter @finly/api test:alerts -- security`; `pnpm turbo run test:scrub`
- **Status:** todo

### T-P8-021 · Operational and governance alerts (M)

- **Slice:** S-P8-03
- **Features:** §4 Observability; F14 nightly verification; ADR-010, ADR-019, ADR-048, ADR-065; M-078, M-083, M-084, M-089
- **Depends on:** T-P8-002, S-P2-03, S-P6-01
- **Goal:** The operational and staff-governance alerts of M-089 and ARCHITECTURE 5.10 exist and are tested.
- **Acceptance criteria:**
  - Alerts: aggregate verification mismatches (F14) and obligation reconciliation differences outside the known transient cases (DATA_MODEL section 4); outbox lag; queue depth and dead letters (M-078); Valkey memory under `noeviction` (M-078, fact INF-04); capture sync failures and listener-health rates; error rates.
  - Governance alerts: staff access grants and unusual access volume (M-084); registry releases; every flag change, and any template flag change without a second staff confirmation in `audit_logs` (ADR-065, M-083).
  - Each alert has a staging test and a `docs/runbooks/alerts.md` entry like T-P8-020, and payloads carry ids and counts only.
  - The Valkey restart test (no lost events, outbox re-dispatch) passes in staging (M-078).
- **Verification:** `FINLY_TARGET=staging pnpm --filter @finly/api test:alerts -- operations`; `FINLY_TARGET=staging pnpm --filter @finly/api test:integration -- valkey-restart`; `pnpm turbo run test:scrub`
- **Status:** todo

### T-P8-022 · DAST against staging (M)

- **Slice:** S-P8-03
- **Features:** THREAT_MODEL 8.6 (DAST); ADR-067; M-090
- **Depends on:** T-P8-002
- **Goal:** Dynamic scanning of web, admin, guest page and API in staging, with its findings triaged before the penetration test.
- **Acceptance criteria:**
  - The DAST tool is chosen and justified as an ADR-067 amendment (unverified); `pnpm security:dast` runs it and is recorded in `AGENTS.md`.
  - Authenticated scans use synthetic staging accounts for user, guest and each staff role, and never target production.
  - M-090 is confirmed on every host: CSP, HSTS, `frame-ancestors 'none'`, `Referrer-Policy`, `nosniff`, `no-store` on responses with personal data, and a service worker that caches only the app shell.
  - Every critical or high finding is fixed in its own PR and the rescan is clean; lower findings are recorded with an owner. The scan reruns before every production release.
- **Verification:** `pnpm security:dast -- --target staging`; `FINLY_TARGET=staging pnpm --filter @finly/web test:e2e -- headers`
- **Status:** todo

### T-P8-023 · Abuse tests: OTP pumping and contact-discovery enumeration (M)

- **Slice:** S-P8-03
- **Features:** F9 OTP rules; F2 contact discovery; THREAT_MODEL abuse cases 1 and 5, 8.6 (load and abuse); API 1.8; M-002, M-003, M-004, M-005, M-060, M-077
- **Depends on:** T-P8-020, S-P4-07
- **Goal:** Show under load, against the mock providers in staging, that the OTP and discovery controls hold and alert.
- **Acceptance criteria:**
  - The load tool is chosen and justified in an ADR (unverified); `pnpm --filter @finly/api test:load` runs the scenarios.
  - OTP pumping across number ranges: per-number, device and IP limits return `429 rate_limited` with `Retry-After`; non-+62 numbers are refused; the global send budget's circuit breaker trips; the mock provider's send count stays within the budget; responses are identical for known and unknown numbers (M-005); the M-003 alarms fire.
  - Discovery enumeration from many accounts: the per-request and per-day caps and the device and IP limits hold (API 1.8 `contact-discovery`); only users with `find_by_phone` match; `test:scrub` over the logs captured during the run finds no submitted number (M-060); the volume alarm fires.
  - The run proves limits and alarms, not capacity; capacity targets wait for §12 (T-P8-036).
- **Verification:** `FINLY_TARGET=staging pnpm --filter @finly/api test:load -- otp-pumping discovery`; `pnpm turbo run test:scrub`
- **Status:** todo
- **Notes:** If the simulation shows the budget cap alone is not enough, record the challenge step THREAT_MODEL abuse case 1 mentions as a new GAP with options, rather than adding one here.

### T-P8-024 · Abuse tests: guest scraping, socket floods and upload floods (M)

- **Slice:** S-P8-03
- **Features:** F21 guest page; §4 realtime; THREAT_MODEL abuse case 4, TB2 and TB3 denial of service, 8.6; API 1.8; M-023, M-025, M-058, M-077
- **Depends on:** T-P8-020, S-P5-12
- **Goal:** Show under load that guest, realtime, upload and sync limits hold without affecting other users.
- **Acceptance criteria:**
  - Guest scraping and token guessing: a uniform 404 for unknown tokens; 60 requests per minute per token and 300 per IP (API 1.8 engineering defaults); failed lookups count per IP; the 404-burst alarm fires; pages carry `noindex` and `Referrer-Policy: no-referrer` (M-025).
  - Socket floods: handshake authentication and per-user connection caps hold; edge limits absorb connection floods; a control user's realtime events keep arriving during the run (M-023, M-077).
  - Upload, receipt-extraction, import, export, capture-batch and sync floods hit their per-user quotas (M-077, M-058) with `429` and `Retry-After`.
- **Verification:** `FINLY_TARGET=staging pnpm --filter @finly/api test:load -- guest sockets uploads`; `pnpm --filter @finly/api test:authz -- guest`
- **Status:** todo

### T-P8-025 · Play Integrity quota increase (S)

- **Slice:** S-P8-03
- **Features:** F9 SMS-pumping protection; ADR-045; M-004; fact android-15-play-integrity
- **Depends on:** S-P1-01
- **Goal:** The Play Integrity quota covers expected launch volume before launch.
- **Acceptance criteria:**
  - A quota increase over the default 10,000 requests a day (fact android-15-play-integrity) is requested from the PT's Play Console, sized from the expected daily sign-ups and OTP sends that §12 or product provides, and the granted quota is recorded in remote config.
  - An alert fires before the quota runs out; when it does run out, the integrity signal is recorded as unavailable and sign-in continues (M-004: a signal, never a gate), shown by an integration test with mocked quota errors.
- **Verification:** `pnpm --filter @finly/api test:integration -- integrity`; `FINLY_TARGET=staging pnpm --filter @finly/api test:alerts -- integrity`
- **Status:** blocked (GAP-009, GAP-040)

### T-P8-026 · Breach runbook and notice templates (S)

- **Slice:** S-P8-03
- **Features:** §1 Privacy first; THREAT_MODEL 5.2 (breach notice), 8.6; M-088, M-089; facts LEG-01, LEG-02, LEG-03
- **Depends on:** T-P8-020, T-P8-021
- **Goal:** A breach runbook and notice templates that can meet the 3x24-hour duty.
- **Acceptance criteria:**
  - `docs/runbooks/breach.md` covers detection (the M-089 alerts), triage, containment, evidence preservation, secret and key rotation (rotate, not only delete; M-075), and the 3x24-hour written notice to data subjects and to the authority, with the public notice case (UU PDP Pasal 46, fact LEG-01).
  - The recipient authority is written as "Badan/Lembaga PDP, or Komdigi (Ditjen Pengawasan Ruang Digital) until it exists" (fact LEG-03, GAP-036 recommendation).
  - Notice templates in Bahasa Indonesia with English translations contain at least what data was exposed, when and how, and the handling and recovery steps (Pasal 46(2), fact LEG-01).
  - Nothing is taken from PP 33/2026, which is unverified (fact LEG-02).
  - Roles name the incident lead, the DPO once appointed (GAP-035) and counsel.
- **Verification:** review by the engineering lead recorded in `docs/PROGRESS.md`
- **Status:** todo

### T-P8-027 · Breach tabletop exercise (S)

- **Slice:** S-P8-03
- **Features:** THREAT_MODEL 8.6 (breach tabletop), 8.8; M-088; fact LEG-01
- **Depends on:** T-P8-026
- **Goal:** Rehearse the runbook against the 3x24-hour duty with the confirmed recipient and format.
- **Acceptance criteria:**
  - A scenario such as a leaked database snapshot or a compromised staff account is played with engineering, the DPO and counsel.
  - The timeline shows the notices drafted, approved and ready to send within 3x24 hours; the gaps found are fixed in the runbook.
  - The tabletop record in `docs/PROGRESS.md` is the M-088 evidence; the checkpoint copies it into THREAT_MODEL.
- **Verification:** tabletop record in `docs/PROGRESS.md`
- **Status:** blocked (GAP-036)

### T-P8-028 · Mitigation evidence: M-001 to M-034 (M)

- **Slice:** S-P8-03
- **Features:** THREAT_MODEL 7.1 to 7.3, 8.1, 8.3, 8.8; F6 acceptance; F9 acceptance; F10 acceptance; M-001 to M-034
- **Depends on:** T-P8-002, S-P5-13, S-P7-01
- **Goal:** Every identity, authorization and ledger mitigation has recorded, current evidence.
- **Acceptance criteria:**
  - THREAT_MODEL section 7 gains an evidence column (status, proving test or review, CI job, date and commit), and `pnpm docs:check-mitigations` is added.
  - Rows M-001 to M-034 are filled. Status is one of "verified", "verified with a recorded limitation", or "waiting for GAP-NNN" (M-007 records GAP-055, M-021 records GAP-064, M-025 records GAP-017, M-032 records GAP-006 and GAP-065).
  - These pass in CI and are cited: the full `test:authz` matrix of THREAT_MODEL 8.1, including F6 acceptance "people without a grant never receive unmasked details from any endpoint, realtime event, push payload, export or guest page"; the 8.3 OTP, PIN, step-up and SecurityLock suites, which prove F9 acceptance "OTP limits, PIN lockouts and the 24-hour lock are covered by automated tests" and "Sensitive actions fail at the API without a fresh re-authentication"; `test:rls`; `test:invariants`; the ledger property tests (F10 acceptance "Every account balance equals the sum of its posted lines at all times"); and the five-claimer concurrency test (M-030).
  - M-004 shows App Attest accepted in production mode for TestFlight and store builds (fact ios-08-app-attest) and Play Integrity verdicts used as a signal only.
  - A missing test larger than about 300 changed lines becomes a new task appended to this file.
- **Verification:** `pnpm docs:check-mitigations`; `pnpm --filter @finly/api test:authz`; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/db test:rls`; `pnpm --filter @finly/db test:invariants`; `pnpm turbo run test --filter=@finly/domain --filter=@finly/backend`
- **Status:** todo

### T-P8-029 · Mitigation evidence: M-035 to M-062 (M)

- **Slice:** S-P8-03
- **Features:** THREAT_MODEL 7.4 to 7.6, 8.2, 8.4; F1 acceptance (allowlist); F5 acceptance; M-035 to M-062
- **Depends on:** T-P8-028, S-P2-03, S-P3-01, S-P4-05, S-P5-13
- **Goal:** Every capture, payment and social mitigation has recorded, current evidence.
- **Acceptance criteria:**
  - Rows M-035 to M-062 are filled as in T-P8-028.
  - The 8.2 allowlist instrumentation test passes on a release-mode build across the device matrix (low-RAM API 29 profile, Android 15, 16 and 17, one physical device), proving F1 acceptance "Notifications from apps outside the allowlist are never persisted, logged or transmitted (instrumentation test plus code review)"; the listener code-review checklist is signed.
  - M-037 records the P2 spike result: verified, or dropped with ADR-062 revised and the Medium risk kept in THREAT_MODEL 9.1. M-038 records GAP-045.
  - The 8.4 fuzz targets run at their nightly budget with no open crash; the tampered, re-signed and rolled-back registry bundles are rejected (M-043); the two-person triggers hold (M-044).
  - The handoff lint and no-network checks pass (M-053); every `PaymentHandoffProvider` flag switches off remotely (M-054, F5 acceptance); QRIS property tests pass (M-055); the copied amount equals the obligation (M-056, F5 acceptance "the copied amount equals the obligation exactly").
- **Verification:** `pnpm docs:check-mitigations`; `pnpm --filter @finly/mobile test:android:device`; `pnpm conformance`; `pnpm --filter @finly/parsers templates:check`; `pnpm security:fuzz -- --budget nightly`; `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/admin test:e2e`
- **Status:** todo

### T-P8-030 · Mitigation evidence: M-063 to M-091 (M)

- **Slice:** S-P8-03
- **Features:** THREAT_MODEL 7.7 to 7.9, 8.5, 8.6; M-063 to M-091
- **Depends on:** T-P8-006, T-P8-008, T-P8-010, T-P8-021, T-P8-022, T-P8-024, T-P8-029, S-P7-06
- **Goal:** Every processor, device, platform and operations mitigation has recorded, current evidence.
- **Acceptance criteria:**
  - Rows M-063 to M-091 are filled as in T-P8-028. Rows backed by other tasks cite their records: M-066 (T-P8-010), M-085 (T-P8-006), M-086 (T-P8-008), M-089 (T-P8-020, T-P8-021), M-090 (T-P8-022). M-081 reads "waiting for T-P8-037" and M-088 "waiting for T-P8-027 (GAP-036)"; the checkpoint updates both.
  - `test:scrub` covers logs, errors, traces, push templates and analytics events (M-063 to M-065).
  - The device checks pass on a release-mode build: screen protection (M-067), SQLCipher key and backup exclusion (M-068, mechanism confirmed in P1), clipboard hygiene (M-069), App Group drain (M-070), deep-link confirmation (M-071), the merged-manifest check (M-072), listener health (M-073).
  - The IaC scanner and a recorded Terraform review cover key policies, segmentation and TLS (M-074 to M-076). SCA, the nightly lockfile scans and the one-time full-history secret scan have recorded clean runs (M-080). The production startup test passes (M-082). Flag safety, staff least privilege and deletion and export E2E pass (M-083, M-084, M-087). The prominent disclosure E2E passes (M-091).
- **Verification:** `pnpm docs:check-mitigations`; `pnpm turbo run test:scrub`; `pnpm --filter @finly/mobile check:android-manifest`; `pnpm --filter @finly/mobile test:e2e`; `pnpm security:iac`; `pnpm security:sca`; `pnpm security:secrets`; `pnpm --filter @finly/db test:rls`
- **Status:** todo

### T-P8-031 · Penetration test scope, brief and environment (S)

- **Slice:** S-P8-03
- **Features:** THREAT_MODEL 8.7
- **Depends on:** T-P8-022, T-P8-028
- **Goal:** An independent tester can start with a complete brief and a ready staging environment.
- **Acceptance criteria:**
  - The scope covers the Android and iOS apps, the API and realtime gateway, the web app, PWA and guest page, the admin console, the inbound email pipeline and the AWS configuration (THREAT_MODEL 8.7).
  - The brief includes abuse cases 1 to 15, bypass attempts against the authorization matrix and step-up, and registry-release tampering.
  - Staging has synthetic accounts for every THREAT_MODEL 8.1 viewer role, and the rules of engagement are signed. The tester is selected by the PT; the vendor is not in VERIFIED_FACTS.
  - Two stages are booked: a focused test of authentication, authorization and guest links before any external beta, then the full test before public launch.
- **Verification:** signed scope and rules of engagement recorded in `docs/PROGRESS.md`
- **Status:** todo
- **Notes:** If T-P8-011 is still blocked, the admin console is tested behind the mock OIDC and the staff SSO is retested once the real provider is live.

### T-P8-032 · Penetration test remediation and retest (M)

- **Slice:** S-P8-03
- **Features:** THREAT_MODEL 8.7, 9.1, 9.3; ADR-057, ADR-066
- **Depends on:** T-P8-029, T-P8-030, T-P8-031
- **Goal:** No critical or high finding stays open at launch.
- **Acceptance criteria:**
  - Every critical and high finding is fixed, each in its own PR (appended to this file as a task when larger than S), and the tester's retest confirms it.
  - Accepted medium findings are recorded in THREAT_MODEL 9.1 with an owner.
  - The report is stored outside the repository with restricted access; the repository records finding ids, severity and status only.
  - ADR-066 (no certificate pinning in v1) and ADR-057 (the relay credential in the api tasks) are confirmed or amended in the light of the findings.
- **Verification:** the tester's retest letter recorded in `docs/PROGRESS.md`; `pnpm verify`; `pnpm --filter @finly/api test:authz`; `pnpm docs:check-mitigations`
- **Status:** todo

## S-P8-04 Performance and stability

### T-P8-033 · 16 KB page-size check on every release build (S)

- **Slice:** S-P8-04
- **Features:** 16 KB release check; ADR-021; fact MOB-05
- **Depends on:** S-P0-08
- **Goal:** No Android release build can ship with a native library that is not 16 KB aligned.
- **Acceptance criteria:**
  - `check:16kb` runs on every production-profile Android build in CI and checks every `.so` in the bundle, third-party ones included (for example SQLCipher and the scanner SDK), with one of the methods in fact MOB-05 (`check_elf_alignment.sh`, `zipalign -v -c -P 16 4`, or `llvm-objdump` showing `align 2**14`).
  - A fixture with a misaligned library fails the check, and the release job stops.
  - The check is on the T-P8-037 release checklist; the Play deadline is 2027-02-01 (fact MOB-05).
- **Verification:** `pnpm --filter @finly/mobile check:16kb`; `eas build --profile production --platform android`
- **Status:** todo

### T-P8-034 · Crash-free sessions and release health (S)

- **Slice:** S-P8-04
- **Features:** §1 metrics (crash-free sessions); ARCHITECTURE 5.11; ADR-046; fact S4-22
- **Depends on:** T-P8-002, S-P0-09
- **Goal:** The crash-free session rate is measured per release and platform from preview builds onward.
- **Acceptance criteria:**
  - Sentry session tracking is enabled on `@sentry/react-native` 8.28.0 (the setting is confirmed here; it is not in VERIFIED_FACTS) without user identifiers, and release names match the EAS build version.
  - A dashboard shows the crash-free session rate per release and platform for preview builds, and for production builds once T-P8-017 is done.
  - The target is set by T-P8-036 when §12 is known (GAP-009).
- **Verification:** `pnpm turbo run test:scrub`; `eas build --profile preview --platform all`
- **Status:** todo

### T-P8-035 · Real-source capture targets on release builds (M)

- **Slice:** S-P8-04
- **Features:** F1 acceptance; ADR-024, ADR-026
- **Depends on:** S-P2-08, T-P8-034
- **Goal:** The F1 capture timing and accuracy targets hold on a release build with a real enabled source, not only on the synthetic `demo_bank` source that release builds do not accept.
- **Acceptance criteria:**
  - For every enabled real source, F1 acceptance holds on a physical Android device with a release-mode build in the background: "a supported notification produces a correct pending transaction within 5 seconds. Amount, direction and account are correct for at least 99% of the conformance corpus."
  - The results are recorded in `docs/PROGRESS.md`. The F9 three-minute target is measured by T-P2-076, not here.
- **Verification:** `pnpm conformance`; `pnpm --filter @finly/mobile test:android:device`; `eas build --profile preview --platform android`
- **Status:** blocked (GAP-045, GAP-010)

### T-P8-036 · §12 targets on the reference device and the stability gate (M)

- **Slice:** S-P8-04
- **Features:** §12 (missing); F14 acceptance (performance); ARCHITECTURE 5.15
- **Depends on:** S-P6-08, T-P8-017, T-P8-023, T-P8-034
- **Goal:** Every §12 target is measured and met on release builds before launch.
- **Acceptance criteria:**
  - The reference phone is named (§12, or product under GAP-009 option B) and recorded in ARCHITECTURE 5.15.
  - F14 acceptance "a year with 5,000 transactions renders in under 1 second on the reference mid-range Android phone (Section 12)" passes on a production-profile build.
  - Every other §12 target (whichever of availability, API latency, cold start, app size, bandwidth, offline duration and crash-free sessions §12 sets) has an automated measurement or a written manual procedure, passes, and is recorded in `docs/PROGRESS.md`.
  - The crash-free session rate from T-P8-034 meets its target over the closed-track and TestFlight period.
- **Verification:** `pnpm --filter @finly/mobile test:e2e -- perf`; `FINLY_TARGET=staging pnpm --filter @finly/api test:load -- latency`; `eas build --profile production --platform all`
- **Status:** blocked (GAP-009)

## S-P8-05 Store readiness

### T-P8-037 · Store build pipeline and release checklist (M)

- **Slice:** S-P8-05
- **Features:** §2 native iOS and Android apps; §4 EAS Build, Submit and Update; ADR-021, ADR-052, ADR-054; M-072, M-081; facts MOB-04, MOB-05, MOB-06, MOB-08, S4-22
- **Depends on:** T-P8-033, S-P0-08
- **Goal:** Store builds come only from CI and pass every release gate before submission.
- **Acceptance criteria:**
  - A CI release job runs `eas build --profile production --platform all` from a tagged commit on `main`, never from a developer machine (M-081).
  - Gates before submission: `pnpm verify`; `check:android-manifest` (M-072); `check:16kb` (T-P8-033); target API 36 (fact MOB-04); an Xcode 26 image (`macos-tahoe-26.5-xcode-26.6`) with UIScene support enabled (fact MOB-06); a test that the production app configuration has EAS Update disabled (ADR-054); an SBOM generated and attached (tool chosen here as an ADR-067 amendment, unverified); Sentry source maps uploaded by the native build (fact S4-22).
  - `docs/runbooks/release.md` lists these gates plus the store items of T-P8-038 to T-P8-045. Hotfixes ship as store releases because there is no over-the-air update in production (ADR-054).
  - EAS Submit is configured for the Play internal track first and for App Store Connect and TestFlight; App Review submission stays manual (fact MOB-08). The submit step stays disabled until T-P8-038 is done.
  - The first full run of the release job is recorded in `docs/PROGRESS.md` as the M-081 evidence; the checkpoint copies it into THREAT_MODEL.
- **Verification:** `pnpm verify`; `pnpm --filter @finly/mobile check:android-manifest`; `pnpm --filter @finly/mobile check:16kb`; `pnpm security:sbom`; `eas build --profile production --platform all`
- **Status:** todo
- **Notes:** GAP-021: ADR-054's default (EAS Update off in production) applies. If product approves option A, signed updates become a new task.

### T-P8-038 · Organization store accounts and signing (S)

- **Slice:** S-P8-05
- **Features:** §2 native apps; facts STORE-01, STORE-02, ios-05-guideline-4-8, OTP-01; M-081
- **Depends on:** T-P8-037
- **Goal:** The PT owns the store accounts, app identifiers and signing arrangements.
- **Acceptance criteria:**
  - A Play Console organization account with a D-U-N-S number (fact STORE-01) and an Apple developer account for the PT as a legal entity (guideline 5.1.1(ix), fact STORE-02) exist; the Android applicationId and the iOS bundle id are registered under them.
  - The EAS project belongs to the PT's organization. Where release signing keys live (store or EAS signing services; details unverified, M-081) is decided and recorded in an ADR; no signing key or credential is in the repository (`security:secrets`).
  - The PT also owns the WhatsApp Business Account that T-P8-014 needs (fact OTP-01).
- **Verification:** `pnpm security:secrets`; `eas build --profile production --platform all`
- **Status:** blocked (GAP-040)

### T-P8-039 · Android developer verification (S)

- **Slice:** S-P8-05
- **Features:** §3.2; §2 Android release; fact android-21-developer-verification-indonesia
- **Depends on:** T-P8-038
- **Goal:** Every Finly applicationId and signing key is registered for distribution in Indonesia.
- **Acceptance criteria:**
  - Each applicationId and its signing key shows as registered in the Play Console or the Android Developer Console (verification applies in Indonesia from 2026-09-30; Play registers most apps automatically; fact android-21-developer-verification-indonesia).
  - Distribution follows GAP-041 (recommended A: Play only). Because sideloaded builds hit Restricted Settings when Notification Access is requested, capture is never tested on sideloaded builds outside development (same fact).
  - The registration check is an item in `docs/runbooks/release.md`.
- **Verification:** registration status recorded in `docs/PROGRESS.md`; `eas submit --platform android`
- **Status:** blocked (GAP-041, GAP-040)

### T-P8-040 · Store privacy disclosures from the data inventory (S)

- **Slice:** S-P8-05
- **Features:** §1 Privacy first; F19 (deletion paths); DATA_MODEL 1.10, 1.11; facts STORE-01, android-23-play-target-api-and-financial-declaration, android-12-play-prominent-disclosure
- **Depends on:** T-P8-010, S-P7-01
- **Goal:** Draft answers for the Play Data safety form and Apple's privacy details from Finly's actual data flows.
- **Acceptance criteria:**
  - `docs/compliance/store-privacy.md` answers from DATA_MODEL classes and retention, the processor register (T-P8-010), the analytics catalog (M-065), the push payload rules (M-063) and the deletion paths in the app and on the web (fact android-12-play-prominent-disclosure).
  - The Data safety form is on the Play release checklist (fact android-23-play-target-api-and-financial-declaration). Apple's questionnaire requirements are not in VERIFIED_FACTS and are confirmed at submission (unverified).
  - A CI check fails when a runtime dependency in the dependency register collects data that the draft does not declare, or when the register gains a processor the draft does not mention.
- **Verification:** `pnpm turbo run test --filter=@finly/backend`; review recorded in `docs/PROGRESS.md`
- **Status:** todo

### T-P8-041 · Store-mandated deletion and sign-in on release builds (S)

- **Slice:** S-P8-05
- **Features:** F19 store-mandated deletion; F9 sign-in acceptance; ADR-053, ADR-055; M-014, M-087; facts STORE-02, ios-05-guideline-4-8, android-12-play-prominent-disclosure
- **Depends on:** T-P8-002, S-P1-06, S-P7-01
- **Goal:** Release-mode builds meet the store rules on deletion and sign-in before submission.
- **Acceptance criteria:**
  - Account deletion works inside the app on Android and iOS (guideline 5.1.1(v), fact STORE-02) and outside the app on the web (fact android-12-play-prominent-disclosure), after step-up, creating a DeletionRequest; nothing labelled deletion only deactivates.
  - The deletion job revokes Sign in with Apple tokens, shown by the signed-fixture integration test (M-014); the live check is in T-P8-016.
  - Sign in with Apple is offered on iOS wherever Google sign-in is (guideline 4.8, fact ios-05-guideline-4-8).
  - F9 acceptance "Every sign-in method works on each platform where it is offered" passes on release-mode builds against staging for the methods enabled there.
- **Verification:** `FINLY_TARGET=staging pnpm --filter @finly/mobile test:e2e -- deletion sign-in`; `FINLY_TARGET=staging pnpm --filter @finly/web test:e2e -- deletion`; `pnpm --filter @finly/api test:integration -- deletion federated`
- **Status:** todo
- **Notes:** Deletion is built on GAP-015 option B; GAP-015 must be closed or waived before submission (plan 5.2).

### T-P8-042 · Universal Links, App Links and guest links on production domains (S)

- **Slice:** S-P8-05
- **Features:** §4 Deep links; F7 invites; F21 guest links; ADR-042, ADR-043; M-025, M-071; facts android-16-install-referrer, MOB-07
- **Depends on:** T-P8-004, T-P8-038, S-P4-06, S-P5-12
- **Goal:** Invite, circle and bill links open the right screen on release builds from the production domain, and guest links work there.
- **Acceptance criteria:**
  - `apple-app-site-association` and `assetlinks.json` are served from the production domain with the production app ids and signing-certificate fingerprints; Universal Links and App Links verify on release builds, and every link has a web fallback.
  - The Play listing link carries the opaque install-referrer token and a fresh install lands in the right circle (fact android-16-install-referrer); on iOS the invite code path works; router targets are full hrefs (fact MOB-07).
  - Guest links on the production web domain keep the token in the fragment, `noindex` and `Referrer-Policy: no-referrer` (M-025).
- **Verification:** `pnpm --filter @finly/mobile test:e2e -- deep-links`; `pnpm --filter @finly/web test:e2e -- guest`
- **Status:** blocked (GAP-044, GAP-040)
- **Notes:** Guest link delivery and expiry follow GAP-017.

### T-P8-043 · Published minimum age and the age gate (S)

- **Slice:** S-P8-05
- **Features:** F9 "Minimum age 18 by default (Section 11)"; §11 (missing); fact LEG-04
- **Depends on:** S-P1-09
- **Goal:** Finly publishes its minimum age and enforces it on every sign-up path.
- **Acceptance criteria:**
  - The store listings, the web app and the in-app help state the minimum age in Bahasa Indonesia ("minimal 18 tahun", GAP-033 recommendation; Permenkomdigi 9/2026 Pasal 2(1), fact LEG-04), with English translations.
  - The age gate chosen under GAP-034 runs on every sign-up path (phone, email, Google, Apple), and E2E tests show an under-18 sign-up is refused and nothing about that person is stored (fact LEG-04).
  - Counsel's answer on the Permenkomdigi 9/2026 self-assessment is recorded in OPEN_QUESTIONS.md.
- **Verification:** `pnpm --filter @finly/mobile test:e2e -- age-gate`; `pnpm --filter @finly/web test:e2e -- age-gate`; `pnpm --filter @finly/api test:integration -- age-gate`
- **Status:** blocked (GAP-033, GAP-034)

### T-P8-044 · Play closed-track release (M)

- **Slice:** S-P8-05
- **Features:** §2 Android release; §3.2; ADR-052; M-072, M-091; facts STORE-01, android-13-play-sms-policy, android-14-play-accessibility, android-23-play-target-api-and-financial-declaration, MOB-08
- **Depends on:** T-P8-003, T-P8-012, T-P8-037, T-P8-038, T-P8-039, T-P8-040, T-P8-041, T-P8-043
- **Goal:** A production-profile Android build is approved on the Play closed testing track.
- **Acceptance criteria:**
  - The Financial features declaration is completed as GAP-024 decides; it is required for closed testing, open testing and production (fact android-23-play-target-api-and-financial-declaration). The Data safety form uses T-P8-040.
  - The merged manifest has no SMS, AccessibilityService, QUERY_ALL_PACKAGES, READ_CONTACTS or READ_PHONE_NUMBERS permission, even as a placeholder (M-072; facts STORE-01, android-13-play-sms-policy, android-14-play-accessibility), and targets API 36.
  - The first EAS submission goes to the internal track, then the build is promoted to closed testing (fact MOB-08) and approved. The review notes explain Notification Access and the prominent disclosure (M-091).
  - Testers are PT staff only until GAP-032, GAP-035 and GAP-038 are closed, because those gaps block any external beta (plan 5.2).
- **Verification:** `pnpm --filter @finly/mobile check:android-manifest`; `eas build --profile production --platform android`; `eas submit --platform android`
- **Status:** blocked (GAP-024, GAP-040, GAP-041)
- **Notes:** Reviewers need a way to sign in to production. A review-only OTP bypass would break M-082; if Play asks for access, record a MISSING REQUIREMENT with options in OPEN_QUESTIONS.md before building anything.

### T-P8-045 · App Store position and external TestFlight (M)

- **Slice:** S-P8-05
- **Features:** §2 iOS release; F10 to F14 (money management); facts STORE-02, ios-05-guideline-4-8, MOB-06, MOB-08
- **Depends on:** T-P8-003, T-P8-012, T-P8-037, T-P8-038, T-P8-040, T-P8-041, T-P8-043
- **Goal:** A production-profile iOS build is approved for external TestFlight with the 3.2.1(viii) position that counsel agreed.
- **Acceptance criteria:**
  - Counsel has reviewed the position (GAP-039 option A). The review notes describe Finly as expense tracking and bill splitting that holds and moves no money (fact STORE-02). A pre-submission inquiry is made only if Apple offers one (unverified).
  - The build is submitted by the PT as a legal entity (guideline 5.1.1(ix)), includes in-app account deletion (5.1.1(v)) and offers Sign in with Apple wherever Google sign-in is offered (4.8).
  - It is built with Xcode 26 or later (fact MOB-06), uploaded by EAS Submit (fact MOB-08), and approved for external TestFlight testing; testers follow the T-P8-044 rule.
- **Verification:** `eas build --profile production --platform ios`; `eas submit --platform ios`
- **Status:** blocked (GAP-039, GAP-040)
- **Notes:** The T-P8-044 note on reviewer sign-in applies here too.

## S-P8-06 Legal and compliance evidence

### T-P8-046 · Transfer register pack for counsel (S)

- **Slice:** S-P8-06
- **Features:** §4 hosting and processors; THREAT_MODEL 5.2 (cross-border transfer); M-066; fact LEG-01
- **Depends on:** T-P8-010
- **Goal:** Counsel receives one document that lists each processor with enough detail to pick a transfer basis.
- **Acceptance criteria:**
  - `docs/compliance/transfer-register.md` is rendered from the T-P8-010 register: per processor, purpose, data sent (citing the payload rule that minimizes it), processing location (a fact id, or "unverified"), and the Pasal 56 bases counsel can pick from (equal protection, binding safeguards, consent; fact LEG-01).
  - A CI check fails when the rendered document is older than the register.
- **Verification:** `pnpm turbo run test --filter=@finly/backend`
- **Status:** todo

### T-P8-047 · Dependency and licence register pack (S)

- **Slice:** S-P8-06
- **Features:** §0.7; THREAT_MODEL 8.5 (licence check); ADR-003, ADR-048; M-080; facts S4-24, LIB-01
- **Depends on:** T-P8-030, T-P8-037
- **Goal:** Counsel receives the full licence picture, with the ambiguous items called out.
- **Acceptance criteria:**
  - `docs/compliance/licences.md` is exported from the dependency register across the pnpm lockfile, Gradle, CocoaPods, the uv lockfile and container images, and matches the SBOM from T-P8-037.
  - Flagged items: the official Unleash image (Apache 2.0 in the release notes, AGPL-v3 in a PR comment; the unmodified server is not forked; fact S4-24), mailauth (MIT-style text reported as NOASSERTION; fact LIB-01), web-push (MPL-2.0 per the VERIFIED_FACTS pins table), and any model licence from GAP-004.
  - A CI licence check fails on a dependency missing from the register; the list of accepted licences is the one counsel approves (T-P8-051).
- **Verification:** `pnpm security:sca`; `pnpm security:sbom`
- **Status:** todo

### T-P8-048 · Licensing reassessment triggers and guards (S)

- **Slice:** S-P8-06
- **Features:** §1 Non-custodial; F5 Levels 2 and 3; ADR-037, ADR-038, ADR-039; M-053, M-054, M-055; facts LEG-06, LEG-07
- **Depends on:** T-P8-030
- **Goal:** Counsel and engineering share one list of features that would trigger a licensing reassessment, each guarded in code.
- **Acceptance criteria:**
  - `docs/compliance/licensing-triggers.md` lists: holding or routing funds (§1); forwarding payment instructions or payment initiation (PBI 22/23 Pasal 12(3), fact LEG-07); account information through bank APIs; generating or modifying QRIS payloads (M-055); collect-and-disburse flows (F5 Level 3); Flip Level 2 deep links; product comparison, affiliate offers, credit scoring and lending (fact LEG-06); BI-FAST Request for Payment (GAP-026).
  - Each trigger names where it would enter the code and the guard that stops it today: the M-053 lint ban on network clients in handoff code, the `payments.*` flags (M-054), the QRIS no-modification rule (M-055). A lint or CI guard is added for any trigger without one.
- **Verification:** `pnpm verify`; `pnpm turbo run lint`
- **Status:** todo

### T-P8-049 · PSE registration data pack (S)

- **Slice:** S-P8-06
- **Features:** §1; §4 hosting; F2 chat; M-059; fact LEG-05
- **Depends on:** T-P8-003, T-P8-021, S-P7-06
- **Goal:** Counsel has the system facts needed to register Finly as a PSE Lingkup Privat through OSS.
- **Acceptance criteria:**
  - `docs/compliance/pse-registration.md` describes the system and its services within the PM Kominfo 5/2020 scope (financial transaction services, chat, personal data processing; fact LEG-05), hosting in ap-southeast-3, the domains (GAP-044), the operating PT (GAP-040), and the takedown capability with its 24-hour and 4-hour timers (M-059).
  - Fields that wait for a gap are marked with that gap's id.
- **Verification:** review recorded in `docs/PROGRESS.md`
- **Status:** todo
- **Notes:** The OSS filing itself is counsel's action under GAP-032.

### T-P8-050 · DPIA draft from the threat model (M)

- **Slice:** S-P8-06
- **Features:** §1 Privacy first; THREAT_MODEL 3, 4, 5 and 9.1; DATA_MODEL 1.10, 1.11; fact LEG-01
- **Depends on:** T-P8-028, T-P8-029, T-P8-030, T-P8-046
- **Goal:** Engineering hands the DPO and counsel a DPIA draft built from the threat model.
- **Acceptance criteria:**
  - `docs/compliance/DPIA.md` covers processing purposes per feature (ARCHITECTURE 4), data categories and classes (DATA_MODEL 1.10), data flows (THREAT_MODEL 3), risks and residual risks (THREAT_MODEL 4, 5 and 9.1), retention (DATA_MODEL 1.11, and backups per T-P8-009), processors and transfers (T-P8-046), data subject rights workflows (M-087, M-088) and the 18+ rule (fact LEG-04).
  - Every risk row cites its M-NNN with the evidence status from T-P8-028 to T-P8-030; lawful bases are marked "for counsel (GAP-008)".
  - The structure follows UU PDP Pasal 34 only; nothing is taken from PP 33/2026, which is unverified (fact LEG-02).
- **Verification:** `pnpm docs:check-mitigations`; review recorded in `docs/PROGRESS.md`
- **Status:** todo

### T-P8-051 · Counsel review and recorded answers (S)

- **Slice:** S-P8-06
- **Features:** §11 (missing); §1 Non-custodial; THREAT_MODEL 5.2, 5.3; facts LEG-01 to LEG-07, S4-24, LIB-01
- **Depends on:** T-P8-046, T-P8-047, T-P8-048, T-P8-049, T-P8-050
- **Goal:** Counsel's answers are recorded and applied, so the legal launch blockers are closed or waived in writing.
- **Acceptance criteria:**
  - GAP-008, GAP-032, GAP-035, GAP-037, GAP-038 and GAP-042 are each answered or waived in writing, with the date, in OPEN_QUESTIONS.md; the ADRs they touch (ADR-037, ADR-048, ADR-028) are updated.
  - Transfer bases are entered in the register, and a test shows the production egress allowlist and the startup check now allow exactly the approved processors (T-P8-010).
  - The licence answers are recorded in the dependency register. If counsel requires replacing Unleash or mailauth (GAP-042 option B), replacement tasks are appended to this file before launch; otherwise Unleash and inbound-email start in production (T-P8-003, T-P8-013).
  - The DPIA is finished and signed by the DPO (GAP-035); the PSE registration number is recorded (GAP-032); the licensing opinion is recorded as an ADR that cites T-P8-048 (GAP-038).
- **Verification:** `pnpm turbo run test --filter=@finly/backend`; `FINLY_APP_ENV=production pnpm --filter @finly/api test:integration -- startup`; `terraform -chdir=infra/terraform/envs/prod plan`
- **Status:** blocked (GAP-008, GAP-032, GAP-035, GAP-037, GAP-038, GAP-042)

### T-P8-052 · Retention periods set with counsel (S)

- **Slice:** S-P8-06
- **Features:** DATA_MODEL 1.11; ADR-053; M-085
- **Depends on:** T-P8-006, T-P8-051
- **Goal:** Accountability records are kept for the periods counsel sets, then purged.
- **Acceptance criteria:**
  - The periods counsel sets for `consent_records`, `audit_logs` (and the protected copy from T-P8-006), `data_subject_requests` and `abuse_reports` are applied in `retention-purge` and written into DATA_MODEL 1.11.
  - The append-only triggers allow deletion only by the purge job's role for rows past their period, and `test:invariants` proves every other UPDATE or DELETE still raises.
  - Time-travel tests show rows kept until their period ends and gone after.
- **Verification:** `pnpm --filter @finly/db test:invariants`; `pnpm turbo run test --filter=@finly/worker`
- **Status:** blocked (GAP-035)

## Checkpoint

### T-P8-999 · Checkpoint (M)

- **Slice:** all of P8
- **Features:** plan section 3 "Checkpoint P8"; plan 5.2
- **Depends on:** T-P8-001 to T-P8-052
- **Goal:** Demonstrate and verify that Finly is ready to launch, and record the result.
- **Acceptance criteria:**
  1. Every launch-blocking gap in plan section 5.2 is closed or waived in writing by its owner, dated in OPEN_QUESTIONS.md: GAP-001, GAP-018, GAP-002, GAP-003, GAP-009, GAP-010, GAP-045, GAP-015, GAP-017, GAP-044, GAP-019, GAP-055, GAP-008, GAP-032, GAP-033, GAP-034, GAP-035, GAP-036, GAP-037, GAP-038, GAP-042, GAP-039, GAP-040, GAP-041, GAP-024 and GAP-043.
  2. Every mitigation M-001 to M-091 is marked verified in THREAT_MODEL with its evidence, after the rows T-P8-030 left waiting are updated (M-081 from T-P8-037, M-088 from T-P8-027); the penetration test report shows no open critical or high finding (T-P8-028 to T-P8-032).
  3. Performance and crash-free targets are met on the reference device (T-P8-036), the F1 targets on release builds (T-P8-035), and the F9 three-minute result from T-P2-076 is recorded in `docs/PROGRESS.md`.
  4. A restore drill succeeded, with deletions replayed and invariants holding (T-P8-008, T-P8-009).
  5. Builds are approved on the Play closed track and on external TestFlight (T-P8-044, T-P8-045).
  6. The result is recorded in `docs/PROGRESS.md` with the date, the commands run, their results and who approved it (plan section 1), and `tasks/todo.md` shows P8 done.
- **Verification:**
  - `pnpm verify`
  - `pnpm --filter @finly/api test:authz`
  - `pnpm --filter @finly/db test:rls`
  - `pnpm --filter @finly/db test:invariants`
  - `pnpm turbo run test:scrub`
  - `pnpm docs:check-mitigations`
  - `pnpm --filter @finly/mobile check:android-manifest`
  - `pnpm --filter @finly/mobile check:16kb`
  - `eas build --profile production --platform all`
  - `eas submit --platform android`
  - `eas submit --platform ios`
- **Status:** blocked (GAP-001, GAP-002, GAP-003, GAP-008, GAP-009, GAP-010, GAP-015, GAP-017, GAP-018, GAP-019, GAP-024, GAP-032, GAP-033, GAP-034, GAP-035, GAP-036, GAP-037, GAP-038, GAP-039, GAP-040, GAP-041, GAP-042, GAP-043, GAP-044, GAP-045, GAP-055, each until closed or waived in writing)
