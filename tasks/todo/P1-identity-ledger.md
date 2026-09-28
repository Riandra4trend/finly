# P1 tasks: Identity, security and the personal ledger

Status: Draft for approval (2026-09-28)

**Scope.** This file breaks phase P1 of [tasks/plan.md](../plan.md) into tasks T-P1-001 to T-P1-087 and the checkpoint T-P1-999. It covers F9 (sign-in methods and OTP rules, first-run steps 1 to 5 and 7, app lock and sensitive actions, sessions, devices and the 24-hour lock), F10 (accounts, opening balances, manual entry, transfers, corrections, refunds, "Update saldo", list and detail, offline entry and its acceptance criteria) and F11 (default categories, manual categorization, tags, prediction without the classifier), plus the §4 local-first sync and §5 money and ledger rules they rest on. Missing spec text limits it: §11 (how the minimum age is checked, GAP-008 and GAP-034), §12 (no performance targets for these screens, GAP-009), §8.4 (the classifier, GAP-007), the rest of F15 (the "Berulang" toggle waits for S-P6-07) and F19 (settings beyond what F9 names, GAP-015). F9 steps 6 and 8, the F10 balance check and F11 rules from corrections are in P2 to P4. Design is in [ARCHITECTURE.md](../../docs/ARCHITECTURE.md), [DATA_MODEL.md](../../docs/DATA_MODEL.md), [API.md](../../docs/API.md) and [THREAT_MODEL.md](../../docs/THREAT_MODEL.md); decisions in [DECISIONS.md](../../docs/DECISIONS.md); gaps in [OPEN_QUESTIONS.md](../../docs/OPEN_QUESTIONS.md). External facts are cited by their id in [VERIFIED_FACTS.md](../../docs/research/VERIFIED_FACTS.md).

## Phase goal

A user can sign in, secure the app and record money by hand, online or offline, on books whose invariants the database enforces.

## How to read this file

- Every task also meets the definition of done in `tasks/plan.md` section 2 (always green, one PR of about 300 changed lines or fewer, `test:authz` rows for every new route, `test:scrub` for anything that logs, copy in the `id` and `en` catalogs, accessible screens, new dependencies justified and registered, decisions recorded as ADRs and product questions as GAPs). Acceptance criteria below add what is specific to the task.
- "Depends on" lists task ids in this phase or slice ids from P0. A task marked blocked waits for the named gap; the rest of its slice proceeds on the engineering default named in the task.
- Commands are planned; P0 creates them and records the final forms in `AGENTS.md`. Shorthands used below:
  - **db gate:** `pnpm --filter @finly/db db:migrate`, `pnpm --filter @finly/db db:check`, `pnpm --filter @finly/db test:rls`, `pnpm --filter @finly/db test:invariants`.
  - **contract gate:** `pnpm --filter @finly/api openapi:emit`, `pnpm --filter @finly/api openapi:validate`, `pnpm --filter @finly/api-client generate && git diff --exit-code packages/api-client`.
  - **api suites:** `pnpm --filter @finly/api test:integration`, `pnpm --filter @finly/api test:authz`.
- Integrations without a verified fact (Google and Apple client libraries, the quick-action library, the PIN slow-hash algorithm, integrity wrappers, backup exclusion of the local database) are chosen inside their task, marked unverified, and kept behind an interface, a default-off flag and a mock.

## Slices

| Slice | Title | Tasks | Depends on | Blocked by |
|---|---|---|---|---|
| S-P1-01 | Sign-in with phone and email OTP, sessions and devices | T-P1-001 to T-P1-019, T-P1-086 | P0 (S-P0-06, S-P0-08, S-P0-09) | GAP-034 (T-P1-019 only) |
| S-P1-02 | Accounts and manual entries on balanced books | T-P1-020 to T-P1-031 | S-P1-01 | none |
| S-P1-03 | Offline outbox and sync | T-P1-032 to T-P1-037 | S-P1-02 | none |
| S-P1-04 | App lock, PIN, biometrics and step-up | T-P1-038 to T-P1-049 | S-P1-01, S-P1-02, S-P1-03 | GAP-063 (T-P1-046 only) |
| S-P1-05 | New-device trust, phone and email change, and the 24-hour lock | T-P1-050 to T-P1-057, T-P1-087 | S-P1-04 | GAP-055 (T-P1-057 only) |
| S-P1-06 | Google and Apple sign-in and identity linking | T-P1-058 to T-P1-064 | S-P1-01, S-P1-04 | GAP-056 (T-P1-064 only) |
| S-P1-07 | Transfers, corrections and the transaction list | T-P1-065 to T-P1-075 | S-P1-02, S-P1-03, S-P1-08 | none |
| S-P1-08 | Categories and tags | T-P1-076 to T-P1-080 | S-P1-02 | none |
| S-P1-09 | First-run flow | T-P1-081 to T-P1-085 | S-P1-01, S-P1-02, S-P1-04 | GAP-034 (T-P1-085 only) |
| Checkpoint | Checkpoint P1 | T-P1-999 | all of the above | none |

```mermaid
flowchart LR
  P0["P0 checkpoint"] --> S01["S-P1-01 Sign-in"]
  S01 --> S02["S-P1-02 Balanced books"]
  S02 --> S03["S-P1-03 Offline sync"]
  S01 --> S04["S-P1-04 PIN and step-up"]
  S02 --> S04
  S03 --> S04
  S04 --> S05["S-P1-05 Device trust and lock"]
  S04 --> S06["S-P1-06 Google and Apple"]
  S02 --> S07["S-P1-07 Transfers and list"]
  S03 --> S07
  S02 --> S08["S-P1-08 Categories and tags"]
  S08 --> S07
  S02 --> S09["S-P1-09 First run"]
  S04 --> S09
```

## Decisions that touch P1

| Gap | Tasks | Meanwhile |
|---|---|---|
| GAP-020 IDR stored in sen | every money task | ADR-007: sen stored, whole-rupiah input, `id-ID` display with no fraction digits |
| GAP-027 Authoritative bank code source | T-P1-021 | Registry rows seeded `unverified` (ADR-040) |
| GAP-034 Age gate method | T-P1-019, T-P1-085 | Blocked; no date of birth collected |
| GAP-043 OTP vendor | T-P1-004, T-P1-053 | Mocks only; vendor shortlist during P1 (sender IDs take 3 to 4 weeks, fact OTP-02) |
| GAP-055 New-device trust, PIN reset, recovery | T-P1-057; defaults in T-P1-039, T-P1-051, T-P1-052 | M-007 default from API 1.2 |
| GAP-056 Apple as the only identity | T-P1-064; default in T-P1-060 | Unlink the Apple identity and revoke its sessions |
| GAP-062 Session lifetime | T-P1-009 | Option A: 60 days without use |
| GAP-063 Android Recents thumbnail | T-P1-046 | F9 as written |
| New MISSING REQUIREMENT: first-run step order and skippable steps (T-P1-081) | T-P1-081 to T-P1-084 | Recommended option applied as remote config |

---

## S-P1-01 Sign-in with phone and email OTP, sessions and devices

### T-P1-001 · Users, profiles and auth identities tables (M)

- **Slice:** S-P1-01 · **Size:** M
- **Spec:** F9 sign-in, F9 step 2; §5 Identity; DATA_MODEL 3.1; ADR-005, ADR-012, ADR-013; M-018.
- **Depends on:** S-P0-03, S-P0-05.
- **Status:** todo
- **Goal:** Extend the P0 `users` and `profiles` stubs and add `auth_identities`, with row-level security and the definer functions that sign-in needs.
- **Acceptance criteria:**
  - `users` has `status`, `date_of_birth` (nullable, never written until GAP-034), `change_seq`, `is_demo` and `last_active_at` as in DATA_MODEL 3.1.
  - `profiles` has every DATA_MODEL 3.1 column with the privacy defaults (`find_by_username` true, `find_by_phone` false, `circle_add_policy` `friends_only`, `insights_audience` `nobody`, `is_privacy_mode` false), `timezone` limited to Asia/Jakarta, Asia/Makassar and Asia/Jayapura, `locale` `id` or `en`, `[v]` and UNIQUE on `lower(username)`.
  - The profile row is created at sign-up, before first-run step 2 sets a name, so `display_name` and `username` are nullable until then. This is recorded as a new ADR, and DATA_MODEL `profiles` and API `Profile` are updated in the same PR.
  - `auth_identities` has the provider CHECK, `auth_identities_provider_fields_check` and the three partial unique keys from DATA_MODEL 3.1.
  - Sign-in lookups by blind index go through definer functions that return ids only; `test:rls` shows that `finly_app` cannot read another user's rows in any of the three tables.
  - Enum CHECKs are generated from `packages/validation`.
- **Verification:** `pnpm --filter @finly/db db:generate`; db gate; `pnpm verify:affected`.
- **Notes:** Encrypted columns are filled through T-P1-003. No financial data here, but phone and email are personal data (DATA_MODEL 1.10).

### T-P1-002 · KMS interface, file mock and per-user data keys (M)

- **Slice:** S-P1-01 · **Size:** M
- **Spec:** §4 Data ("KMS envelope encryption"); ADR-013, ADR-056; M-074, M-075, M-082; fact INF-01.
- **Depends on:** S-P0-02, S-P0-05, S-P0-12.
- **Status:** todo
- **Goal:** A `Kms` provider interface with a file-based mock and an AWS KMS adapter, and per-user AES-256 data keys wrapped in `data_keys`.
- **Acceptance criteria:**
  - `Kms` covers generating and unwrapping data keys, ES256 signing with key ids for access tokens (T-P1-008), and unwrapping the per-purpose HMAC keys (T-P1-003).
  - The mock uses a local key file per environment and refuses to start when `FINLY_APP_ENV` is `production` (M-082). The AWS adapter targets ap-southeast-3 (fact INF-01) and runs its interface tests against the dev environment key from S-P0-12.
  - `ensureDataKey(userId)` writes key version 1 in the caller's transaction; unwrapped keys are cached in memory only, with a short TTL from config.
  - Tests: wrap and unwrap round trip; a key wrapped by another environment's mock fails; cache expiry; the production refusal.
- **Verification:** `pnpm turbo run test --filter=@finly/backend`; `pnpm --filter @finly/db test:rls`; `pnpm verify:affected`.
- **Notes:** Key policies and deletion restrictions are Terraform work in S-P0-12 (M-075). Crypto-shredding in S-P7-01 destroys these keys.

### T-P1-003 · Field encryption, blind indexes and keyed verifiers (M)

- **Slice:** S-P1-01 · **Size:** M
- **Spec:** ADR-013; DATA_MODEL 1.9; M-074.
- **Depends on:** T-P1-002.
- **Status:** todo
- **Goal:** AES-256-GCM field encryption bound to table, column and row, HMAC-SHA256 blind indexes, keyed verifiers for OTP codes and PINs, and phone normalization.
- **Acceptance criteria:**
  - Ciphertext is `version | key_version | nonce | ciphertext | tag` with additional data `<table>.<column>:<row id>` (DATA_MODEL 1.9).
  - Tests: one changed byte fails; a ciphertext copied to another row or column fails; a retired key version still decrypts while the newest encrypts.
  - Blind indexes use separate, versioned keys per purpose: `k_phone` over E.164 and `k_email` over the trimmed lower-case address.
  - The keyed-verifier helper serves `k_otp` and `k_pin`; a unit test shows a stored verifier cannot be matched without its key.
  - A pure E.164 normalizer for Indonesian numbers lives in `packages/domain` with table-driven tests.
  - `test:scrub` fixtures prove that phone numbers, emails and key material never reach logs or errors.
- **Verification:** `pnpm turbo run test --filter=@finly/backend --filter=@finly/domain`; `pnpm turbo run test:scrub`; `pnpm verify:affected`.
- **Notes:** Encrypted fields support exact lookup through the blind index only (ADR-013).

### T-P1-004 · OtpProvider and outbound email interfaces with mocks (S)

- **Slice:** S-P1-01 · **Size:** S
- **Spec:** F9 sign-in methods; ADR-045, ADR-055, ADR-056; facts OTP-01, OTP-02, INF-01; M-082.
- **Depends on:** S-P0-02, S-P0-09.
- **Status:** todo
- **Goal:** `OtpProvider` (WhatsApp first, SMS fallback) and `EmailSender` interfaces with local mocks, so sign-in runs end to end without a vendor.
- **Acceptance criteria:**
  - `OtpProvider.send` takes channel, destination, code and TTL and returns a provider reference. The mock shows codes on the dev inbox page (ARCHITECTURE 3.6) and can be told to fail WhatsApp so the SMS fallback runs.
  - The WhatsApp TTL comes from remote config with a default between 60 and 120 seconds, so the SMS fallback fires inside the 5-minute code window (fact OTP-01).
  - `EmailSender` has a mock that delivers to the local mail drop.
  - Mocks refuse to start in production; the reserved DEMO number and address patterns from P0 are the only destinations the mocks accept for seeded users (M-082).
  - Shared interface contract tests run against every implementation.
  - `test:scrub` shows no destination or code in logs.
- **Verification:** `pnpm turbo run test --filter=@finly/backend`; `pnpm turbo run test:scrub`; `pnpm verify:affected`.
- **Notes:** The vendor is GAP-043 (shortlist during P1; alphanumeric sender IDs take 3 to 4 weeks, fact OTP-02). The real OTP adapter and SES sending (API only in ap-southeast-3, fact INF-01) come in S-P8-02.

### T-P1-005 · OTP challenges: start, resend and verify (M)

- **Slice:** S-P1-01 · **Size:** M
- **Spec:** F9 OTP rules; API 2.3.1 `startOtpChallenge`, `resendOtp`, `verifyOtp`, API 1.4 exceptions; DATA_MODEL `otp_challenges`; ADR-045; M-001, M-005.
- **Depends on:** T-P1-001, T-P1-003, T-P1-004, S-P0-06.
- **Status:** todo
- **Goal:** The three OTP routes with F9's rules, codes stored as keyed HMACs, and the same answer for known and unknown destinations.
- **Acceptance criteria:**
  - `otp_challenges` as in DATA_MODEL 3.1: `destination_enc` under the system key, `code_hmac` under `k_otp`, definer-only access.
  - F9: "6 digits, 5-minute expiry, at most 5 attempts, resend backoff (30 s, 60 s, then 5 min)". After 5 minutes verify returns `422 otp_expired`; a wrong code returns `422 otp_invalid` with `attemptsRemaining`; the fifth wrong code kills the challenge; a resend before `nextResendAt` returns `429 rate_limited` with `Retry-After`; a resend may switch WhatsApp to SMS.
  - A consumed code cannot be used again.
  - Phone destinations must be `+62` by default (remote config); others get `422 validation_failed`.
  - Start returns the same status and body shape whether or not an account exists (M-005).
  - All three routes are `idem: none` and `sensitive`: bodies are never logged, traced or stored (`test:scrub` with phone, email and code fixtures).
  - Integration tests with a fake clock cover every OTP rule in THREAT_MODEL 8.3.
- **Verification:** api suites; contract gate; `pnpm turbo run test:scrub`; `pnpm verify:affected`.
- **Notes:** F9 acceptance "OTP limits ... are covered by automated tests" starts here and completes with T-P1-006.

### T-P1-006 · OTP send controls and abuse metrics (M)

- **Slice:** S-P1-01 · **Size:** M
- **Spec:** F9 ("limits per number, device and IP, and protection against SMS pumping"); API 1.8 `otp-send`, `otp-verify`; THREAT_MODEL abuse case 1; M-002, M-003; fact OTP-02.
- **Depends on:** T-P1-005.
- **Status:** todo
- **Goal:** Valkey counters per number, installation and IP, a blocked-prefix list, and a global daily send budget with a circuit breaker, plus the counts that feed the conversion-rate alarm.
- **Acceptance criteria:**
  - Hourly and daily caps per scope come from remote config; their engineering defaults are written into API 1.8. Exceeding one returns `429 rate_limited` with `limit: otp-send`.
  - Prefixes on the remote-config block list are refused with the same response as any other limit. The list is operational data and is empty in seed.
  - When the global daily budget is spent, sends stop, an alert event is emitted, and sign-in shows a generic error.
  - Send, verify and conversion counts per channel and per number prefix (country and operator digits only) are exported as OpenTelemetry metrics; `test:scrub` shows no full number in any label.
  - Integration tests with a fake clock cover every counter and the breaker.
- **Verification:** api suites; `pnpm turbo run test:scrub`; `pnpm verify:affected`.
- **Notes:** Alert thresholds and the staging alert test are S-P8-03 (M-003). A challenge step for high-risk requests stays a P8 option.

### T-P1-007 · Sign-up and sign-in on a verified code: devices and sessions (M)

- **Slice:** S-P1-01 · **Size:** M
- **Spec:** F9 sign-in; API 1.2 (device binding, new devices), `SignInResult`; DATA_MODEL `devices`, `sessions`; M-006, M-007.
- **Depends on:** T-P1-002, T-P1-005.
- **Status:** todo
- **Goal:** A verified sign-in code signs in an existing identity, or creates the user, profile row, data key, identity, first device and session in one transaction.
- **Acceptance criteria:**
  - `devices` and `sessions` as in DATA_MODEL 3.1, RLS `own`.
  - A new account gets its user, profile row, data key, encrypted phone or email identity with its blind index, a `trusted` device and a session; `isNewUser` is true.
  - An existing account on a new installation gets a `pending_approval` device and `deviceTrustState: pending_approval` (enforcement in T-P1-051); the same installation id reuses its device row.
  - `DeviceInfo` is validated (installation id, platform, versions).
  - `audit_logs` gets `auth.account_created` and `auth.signed_in` with ids only.
  - Two concurrent verifies of one challenge create one account (unique keys plus a test).
- **Verification:** api suites; db gate; contract gate; `pnpm verify:affected`.
- **Notes:** The default category copy at sign-up is added by T-P1-020.

### T-P1-008 · Access tokens, per-request session check and audience separation (M)

- **Slice:** S-P1-01 · **Size:** M
- **Spec:** API 1.2; ADR-014, ADR-051; M-006, M-015.
- **Depends on:** T-P1-007.
- **Status:** todo
- **Goal:** ES256 access tokens signed through `Kms`, and an auth guard that accepts one audience per route group and checks the session on every request.
- **Acceptance criteria:**
  - Claims `iss`, `aud=finly-app`, `sub`, `sid`, `did`, `iat`, `exp`, `jti`; 10-minute lifetime; `kid` for rotation.
  - The request transaction that sets `app.user_id` also loads the session by `sid`; a revoked or expired session gets `401 unauthenticated`.
  - A `finly-admin` token on `/v1`, a `finly-app` token on `/admin/v1` and a `finly-capture` token outside its two routes get `401` (signed fixture tokens; the staff exchange arrives in S-P2-03, the capture credential in S-P2-01).
  - `sessions.last_active_at`, `users.last_active_at` and `devices.last_seen_at` are written at most once per interval (engineering default in config).
  - `test:authz` gains the credential-by-route-group rows (M-015).
- **Verification:** api suites; contract gate; `pnpm verify:affected`.

### T-P1-009 · Refresh rotation, family revocation and sign-out (M)

- **Slice:** S-P1-01 · **Size:** M
- **Spec:** API 1.2, `refreshSession`, `signOut`; DATA_MODEL `sessions` rotation; GAP-062; M-006.
- **Depends on:** T-P1-008.
- **Status:** todo
- **Goal:** Rotating refresh tokens with family revocation, the web refresh cookie, and sign-out.
- **Acceptance criteria:**
  - `POST /v1/auth/token` rotates as DATA_MODEL 3.1 describes; the previous token is accepted once, within 30 seconds, from the same installation; any other reuse revokes the family (`token_reuse`) and returns `401 full_sign_in_required`.
  - A refresh from a different installation id revokes the family.
  - Sessions expire after 60 days without use (GAP-062 option A, remote config).
  - On the web the refresh token lives only in the `finly_refresh` cookie (HttpOnly, Secure, SameSite=Strict, path `/v1/auth/token`) and never in a body; the route requires `X-Finly-Refresh: 1`; CORS allows only the web origin.
  - `POST /v1/auth/sign-out` revokes the current session (`sign_out`) and returns 204.
  - Integration tests with a fake clock for each case.
- **Verification:** api suites; contract gate; `pnpm verify:affected`.
- **Notes:** In production the cookie needs the web and API hosts under one registrable domain (GAP-044); local and dev use their own hosts.

### T-P1-010 · Device list and remote sign-out (S)

- **Slice:** S-P1-01 · **Size:** S
- **Spec:** F9 "A device list with last activity and remote sign-out"; API `listDevices`, `revokeDevice`; M-007.
- **Depends on:** T-P1-009.
- **Status:** todo
- **Goal:** Users see their devices and sign any of them out remotely.
- **Acceptance criteria:**
  - `GET /v1/devices` returns `DeviceView` with trust state, last activity, `isCurrent` and `hasBiometricStepUp`.
  - `DELETE /v1/devices/{deviceId}` revokes the device and its sessions (`remote_sign_out`); that device's next request gets `401`.
  - Another user's device id returns `404 not_found` (`test:authz`).
  - `audit_logs` gets `device.revoked`.
- **Verification:** api suites; contract gate; `pnpm verify:affected`.
- **Notes:** Whether a pending device may revoke others is part of GAP-055 (T-P1-057).

### T-P1-011 · Me, profile and the live username check (M)

- **Slice:** S-P1-01 · **Size:** M
- **Spec:** F9 step 2 ("Profile: display name, unique username (checked live, reserved words blocked), optional photo"); API `getMe`, `updateProfile`, `checkUsernameAvailability`, rate `username`; M-005.
- **Depends on:** T-P1-001, T-P1-008.
- **Status:** todo
- **Goal:** The `Me` view, profile editing with optimistic concurrency, and a rate-limited live username check.
- **Acceptance criteria:**
  - `GET /v1/me` returns user, profile, masked identities, `hasPin`, onboarding state and the current device; `activeLocks` and `reauthExpiresAt` are added by T-P1-039 and T-P1-050.
  - `PATCH /v1/me/profile` requires `If-Match`: missing gives `428 precondition_required`, stale gives `409 version_conflict` with `currentVersion`.
  - `GET /v1/usernames/{username}/availability` returns `isAvailable` with reason `taken`, `reserved` or `invalid`; format and the reserved-word list live in `packages/validation`; uniqueness is case-insensitive; 30 checks per minute per user or IP (engineering default).
  - A timezone change writes the outbox event `profile.timezone_changed` (consumed by T-P1-027).
  - `db:seed` creates DEMO users with DEMO display names and the reserved phone and email patterns (DATA_MODEL 7.2).
- **Verification:** api suites; contract gate; `pnpm --filter @finly/db db:seed`; `pnpm verify:affected`.

### T-P1-012 · Signed attachment uploads for avatars (M)

- **Slice:** S-P1-01 · **Size:** M
- **Spec:** F9 step 2 "optional photo"; API `createAttachment`, `completeAttachment`, `getAttachmentDownloadUrl`; DATA_MODEL `attachments`; ADR-013; M-027, M-052.
- **Depends on:** T-P1-008, S-P0-02.
- **Status:** todo
- **Goal:** Files go straight to the private bucket through short-lived signed URLs, never through the API.
- **Acceptance criteria:**
  - `attachments` as in DATA_MODEL 3.8, RLS `own`.
  - `POST /v1/attachments` checks purpose, content type (allowlist in `packages/validation`) and size (per-purpose caps in remote config) and returns a signed PUT; otherwise `415` or `413`.
  - Completing checks the stored object's size, type and magic bytes before `ready`.
  - Download URLs are short-lived and issued only to the owner (readers of other records are added with those records).
  - `test:authz`: another user's attachment id returns `404`.
- **Verification:** api suites; contract gate; db gate; `pnpm verify:affected`.
- **Notes:** Client-side downscaling and re-encoding (M-052) is in T-P1-017 and T-P1-086. Bucket encryption and public-access blocking come from S-P0-12.

### T-P1-013 · Integrity signals on the server, log-only (S)

- **Slice:** S-P1-01 · **Size:** S
- **Spec:** F9 ("use Play Integrity and App Attest signals on sign-up"); API `createIntegrityChallenge`; ADR-045; M-004; facts android-15-play-integrity, ios-08-app-attest.
- **Depends on:** T-P1-005.
- **Status:** todo
- **Goal:** Integrity evidence is accepted as a soft, log-only risk signal that never blocks sign-in.
- **Acceptance criteria:**
  - `POST /v1/auth/integrity-challenges` returns a single-use nonce with a short expiry (`idem: none`, rate `otp-send`).
  - An `IntegrityVerifier` interface has a mock with fixed verdicts; the optional `integrity` field of `OtpStartRequest` is checked through it.
  - The verdict is stored as enum fields only in `devices.last_integrity_verdict` and counted as a metric.
  - Tests: missing, invalid and replayed evidence still allow sign-in and are recorded as such.
- **Verification:** api suites; contract gate; `pnpm verify:affected`.
- **Notes:** Real verification needs Finly's Play and Apple developer accounts (GAP-040) and a transfer-register entry for Google and Apple as processors (GAP-037); until then only the mock runs. Request a Play Integrity quota increase before launch (default 10,000 requests a day, fact android-15-play-integrity).

### T-P1-014 · Integrity evidence from Android and iOS (M)

- **Slice:** S-P1-01 · **Size:** M
- **Spec:** F9 OTP abuse protection; ADR-045; M-004; facts android-15-play-integrity, ios-08-app-attest.
- **Depends on:** T-P1-013, S-P0-08.
- **Status:** todo
- **Goal:** The apps attach Play Integrity and App Attest evidence to OTP start when a default-off flag allows it.
- **Acceptance criteria:**
  - A small local Expo module, or a maintained wrapper chosen and justified in the PR (none is verified), requests a Play Integrity standard token with `com.google.android.play:integrity` 1.6.0 and an App Attest assertion in the main app only, bound to the challenge nonce.
  - The feature sits behind a default-off flag served by `/v1/config`; the flag is added to the API 1.12 table. With the flag off or the service unsupported, sign-in proceeds without evidence.
  - App Attest keys are treated as lost after a reinstall (fact ios-08-app-attest), and key attestation calls back off on the server's instruction.
  - `check:android-manifest` passes.
- **Verification:** `pnpm --filter @finly/mobile check:android-manifest`; `eas build --profile development --platform android`; `eas build --profile development --platform ios`; `pnpm turbo run test --filter=@finly/mobile`.

### T-P1-015 · Mobile token storage and the api-client session layer (S)

- **Slice:** S-P1-01 · **Size:** S
- **Spec:** §4 apps/mobile ("Tokens and keys only in Keychain/Keystore", as corrected by conflict C5); ADR-023, ADR-046, ADR-060; M-012; facts MOB-16, MOB-18.
- **Depends on:** T-P1-009, S-P0-08.
- **Status:** todo
- **Goal:** The mobile app keeps credentials in secure storage and every API call goes through one session layer.
- **Acceptance criteria:**
  - Access token, refresh token and installation id are stored with `expo-secure-store` and `WHEN_UNLOCKED_THIS_DEVICE_ONLY`; nothing sensitive goes into Zustand `persist` (fact MOB-18).
  - The layer attaches the access token, refreshes once on `401 unauthenticated` with concurrent refreshes serialized, and on `401 full_sign_in_required` wipes tokens and the local database and returns to the signed-out screen.
  - Every mutating call carries an `Idempotency-Key`; every call carries `traceparent`.
  - Unit tests with a mocked fetch cover refresh races and the wipe.
- **Verification:** `pnpm turbo run test --filter=@finly/mobile`; `pnpm verify:affected`.
- **Notes:** On Android these values are Keystore-encrypted in SharedPreferences, not stored in Keystore (fact MOB-16).

### T-P1-016 · Mobile sign-in with phone and email OTP (M)

- **Slice:** S-P1-01 · **Size:** M
- **Spec:** F9 sign-in methods; F9 acceptance "Every sign-in method works on each platform where it is offered."
- **Depends on:** T-P1-005, T-P1-015.
- **Status:** todo
- **Goal:** Sign-in with a phone code (WhatsApp, then SMS) or an email code on Android and iOS.
- **Acceptance criteria:**
  - Phone entry fixed to +62 by default, a 6-digit code entry, a resend countdown that follows `nextResendAt` (30 s, 60 s, then 5 min), and a switch to email.
  - `otp_invalid` (with attempts left), `otp_expired` and `rate_limited` show localized messages in `id` and `en`.
  - After sign-in the user continues to the first-run flow (T-P1-082) or the main screen.
  - Code cells have screen-reader labels.
  - Mobile E2E on Android and iOS signs in a DEMO phone number and a DEMO email through the mock.
  - `test:scrub`: no number, email or code in logs or analytics.
- **Verification:** `pnpm --filter @finly/mobile test:e2e`; `pnpm turbo run test:scrub`; `pnpm verify:affected`.

### T-P1-017 · Mobile profile and device screens (M)

- **Slice:** S-P1-01 · **Size:** M
- **Spec:** F9 step 2; F9 "A device list with last activity and remote sign-out"; M-052.
- **Depends on:** T-P1-010, T-P1-011, T-P1-012, T-P1-016.
- **Status:** todo
- **Goal:** Users edit their profile and manage devices on mobile.
- **Acceptance criteria:**
  - Profile: display name, username with the live check, optional photo from camera or gallery, language and timezone.
  - Photos are downscaled and re-encoded on the device before upload; a unit test with a geotagged fixture shows the location metadata is gone (M-052).
  - Devices: list with last activity, the current device marked, remote sign-out after a confirmation.
  - Mobile E2E: change the username; sign out a second DEMO device and see its next request rejected.
- **Verification:** `pnpm --filter @finly/mobile test:e2e`; `pnpm turbo run test --filter=@finly/mobile`; `pnpm verify:affected`.

### T-P1-018 · Web sign-in and the refresh-cookie session (M)

- **Slice:** S-P1-01 · **Size:** M
- **Spec:** F9 sign-in; §3.4; API 1.2 (web storage); M-090.
- **Depends on:** T-P1-009, S-P0-08.
- **Status:** todo
- **Goal:** Email and phone OTP sign-in on the web, with the access token in memory and the refresh token in the cookie.
- **Acceptance criteria:**
  - The access token is kept in memory only; refresh uses the cookie and the `X-Finly-Refresh` header.
  - Each browser has an installation id; storage reads and writes are wrapped so a blocked or cleared store simply makes the browser a new device.
  - Auth pages send the M-090 headers.
  - Web E2E: email OTP sign-in with a DEMO address through the mail drop, a refresh after the access token expires, sign-out; automated accessibility checks pass.
- **Verification:** `pnpm --filter @finly/web test:e2e`; `pnpm verify:affected`.
- **Notes:** The web profile and device pages are T-P1-086.

### T-P1-086 · Web profile and devices (M)

- **Slice:** S-P1-01 · **Size:** M
- **Spec:** F9 step 2; F9 "A device list with last activity and remote sign-out"; §4 apps/web (360 px to 1440 px); M-052, M-090.
- **Depends on:** T-P1-018, T-P1-010, T-P1-011, T-P1-012.
- **Status:** todo
- **Goal:** Users edit their profile and manage devices on the web.
- **Acceptance criteria:**
  - The profile page, with client-side image re-encoding before upload (M-052), and the device list with remote sign-out work from 360 px to 1440 px and wider.
  - Personal-data responses are `no-store` (M-090).
  - Web E2E edits the profile and signs out another DEMO device; automated accessibility checks pass.
- **Verification:** `pnpm --filter @finly/web test:e2e`; `pnpm verify:affected`.

### T-P1-019 · Age check at sign-up (S)

- **Slice:** S-P1-01 · **Size:** S
- **Spec:** F9 "Minimum age 18 by default (Section 11)"; §11 missing (GAP-008); GAP-034, GAP-033; fact LEG-04.
- **Depends on:** T-P1-007.
- **Status:** blocked by GAP-034
- **Goal:** Enforce the minimum age in the sign-up service with the method GAP-034 chooses.
- **Acceptance criteria:**
  - Option A: date of birth is required before the account is usable, under-18s are refused with a stable error code, and no date of birth of a refused person is stored (fact LEG-04: never knowingly store children's data). Option B: a self-declaration is recorded. Option C: the threshold is 21.
  - Integration tests for the chosen option, with a fake clock at the birthday boundary.
- **Verification:** api suites; contract gate; `pnpm verify:affected`.
- **Notes:** The published minimum age and the Permenkomdigi 9/2026 self-assessment are GAP-033 (legal), not engineering work.

---

## S-P1-02 Accounts and manual entries on balanced books

### T-P1-020 · Default category catalogue and per-user copies (M)

- **Slice:** S-P1-02 · **Size:** M
- **Spec:** F11 default categories and system categories; DATA_MODEL `categories` and section 8 item 9.
- **Depends on:** T-P1-007, S-P0-05.
- **Status:** todo
- **Goal:** The F11 catalogue exists as code, and every user gets an editable copy at sign-up.
- **Acceptance criteria:**
  - The catalogue (codes, parents, kinds, icons, colours) is code in `packages/domain`; names are in `packages/i18n` (`id` source, `en`). It contains exactly F11's Pengeluaran groups and subcategories, the Pemasukan list, and the system categories Transfer antar akun, Utang & Piutang and Penyesuaian saldo.
  - A snapshot test compares the `id` names with F11's list.
  - `categories` as in DATA_MODEL 3.4, RLS `own`, UNIQUE (`owner_user_id`, `code`).
  - Sign-up copies the catalogue in the sign-up transaction; an idempotent backfill copies it to existing users.
  - System categories have kind `system` and are excluded from picker queries (unit test).
- **Verification:** `pnpm turbo run test --filter=@finly/domain --filter=@finly/i18n --filter=@finly/backend`; db gate; `pnpm verify:affected`.
- **Notes:** The codes DATA_MODEL names (`makan_minum`, `sosial_traktiran`, `biaya_bank_admin`, `penyesuaian_saldo`, `transfer_antar_akun`, `utang_piutang`, `lainnya`) are fixed because bills, rules and the merchant directory refer to them. Pengeluaran and Pemasukan each have a Lainnya, so they need distinct codes.

### T-P1-021 · Bank registry with unverified reference rows (M)

- **Slice:** S-P1-02 · **Size:** M
- **Spec:** F5 bank registry ("names, aliases, codes ... default to neutral monograms"); F9 step 5; ADR-040; GAP-027; facts bank-codes-source, brand-guidelines, pkg-gopay, pkg-ovo, pkg-dana, pkg-shopeepay, pkg-linkaja.
- **Depends on:** S-P0-05, S-P0-06.
- **Status:** todo
- **Goal:** A server-maintained registry of banks and e-wallets for pickers, loaded from named sources and marked unverified.
- **Acceptance criteria:**
  - `bank_registry_entries` as in DATA_MODEL 3.3, RLS `ref`.
  - An idempotent reference script (runs in every environment; not DEMO data) loads bank rows prepared from the BCA "TABEL SANDI BANK" (row alignment checked by hand) and Flip's destination-bank list, and e-wallet rows only for providers with a VERIFIED_FACTS entry. Every row is `unverified`, and each code records its source with no verified date.
  - `GET /v1/bank-registry` supports `ETag` and `304`, and each entry shows its verification status.
  - Entries carry a neutral monogram and no logo (fact brand-guidelines); `account_number_rule` stays empty.
- **Verification:** api suites; contract gate; db gate; `pnpm verify:affected`.
- **Notes:** Staff editing and marking rows verified comes with the admin registry screens (S-P2-03). An authoritative list is GAP-027.

### T-P1-022 · Posting functions for expenses, income and opening balances (S)

- **Slice:** S-P1-02 · **Size:** S
- **Spec:** §5 Money and Ledger; F10 ("Opening balances post against the opening-balance account, never as income"); DATA_MODEL 5.3; ADR-006, ADR-007, ADR-008.
- **Depends on:** S-P0-03.
- **Status:** todo
- **Goal:** Pure functions in `packages/domain` that return balanced entry drafts for the first ledger events.
- **Acceptance criteria:**
  - Expense `Dr Exp[c] a, Cr Acct[x] a` (on a card or paylater account this credits the liability, F10); income `Dr Acct[x] a, Cr Inc[c] a`; opening balance for assets and liabilities as in DATA_MODEL 5.3.
  - `balancedEntry()` throws on an imbalance per currency or fewer than two lines; no operation mixes currencies.
  - A validator rejects user-entered IDR that is not whole rupiah (the API maps it to `not_whole_rupiah`).
  - A helper builds deterministic server keys `<event>:<source id>:<version>:<user id>`.
  - Property tests: every draft balances; an opening balance never touches an income account.
- **Verification:** `pnpm turbo run test --filter=@finly/domain`; `pnpm verify:affected`.
- **Notes:** The same functions run on the phone for offline entries (T-P1-034), so server and device produce identical lines.

### T-P1-023 · postEntries(): one transaction for every posting side effect (M)

- **Slice:** S-P1-02 · **Size:** M
- **Spec:** §5 Ledger; ADR-008, ADR-010, ADR-019, ADR-059; DATA_MODEL section 4 (I-1 to I-8); M-028, M-029.
- **Depends on:** T-P1-020, T-P1-022, S-P0-05, S-P0-07.
- **Status:** todo
- **Goal:** `postEntries()` in `packages/backend` persists entries and every side effect in the caller's transaction.
- **Acceptance criteria:**
  - It re-checks drafts, creates category, opening-balance and "Penyesuaian saldo" accounts on first use, writes entries and lines, upserts `ledger_daily_aggregates` for the local day of `occurred_at` in the owner's timezone, appends `change_feed` rows (seq issued under the user-row lock) and writes outbox events.
  - `ledger_accounts` carries every DATA_MODEL 3.5 column and check; a migration adds any the P0 baseline lacks.
  - A repeated idempotency key for the same owner posts nothing new (I-8).
  - `pending_review` entries write no aggregates; `pending_review` to `posted` adds them.
  - An integration test that bypasses the domain check with an unbalanced draft is rejected at commit by the P0 trigger.
- **Verification:** `pnpm turbo run test --filter=@finly/backend`; db gate; `pnpm verify:affected`.

### T-P1-024 · Ledger property tests on random ledgers (S)

- **Slice:** S-P1-02 · **Size:** S
- **Spec:** F10 acceptance "Every account balance equals the sum of its posted lines at all times (invariant test)."; DATA_MODEL I-6, I-7; ADR-010.
- **Depends on:** T-P1-023.
- **Status:** todo
- **Goal:** A reusable random-ledger generator proves balances and aggregates against the lines.
- **Acceptance criteria:**
  - The generator creates accounts of every F10 type and random expenses, income and opening balances, posted through `postEntries()` on the test database; later tasks extend it with their events (T-P1-065, T-P1-077).
  - After every run, each account balance equals the sum of its counted lines, each aggregate row equals its lines by account and local day, and `pending_review` lines never count.
  - A failure prints the seed and the shrunk case.
- **Verification:** `pnpm turbo run test --filter=@finly/backend`; `pnpm --filter @finly/db test:invariants`.

### T-P1-025 · Accounts API for every F10 type (M)

- **Slice:** S-P1-02 · **Size:** M
- **Spec:** F10 account types ("bank account, e-wallet, cash, credit card (limit, statement day, due day), paylater (a liability with due dates), prepaid e-money card ... savings or investments held elsewhere (value updated manually), and loan"); F10 opening balances; API accounts routes; ADR-009.
- **Depends on:** T-P1-021, T-P1-023.
- **Status:** todo
- **Goal:** Create, read, edit and archive accounts of every F10 type, with opening balances and derived balances.
- **Acceptance criteria:**
  - `POST /v1/accounts` accepts subtypes `bank`, `ewallet`, `cash`, `credit_card`, `paylater`, `emoney_card`, `investment` and `loan` with a client UUIDv7, optional registry entry and account hint. An optional opening balance posts against `Eq[opening]`, never income.
  - Credit fields are accepted only on the subtypes DATA_MODEL 3.5 allows; statement and due days are 1 to 31; the credit limit is whole rupiah.
  - List and detail return the derived balance, with liabilities presented as amounts owed; `PATCH` and archive require `If-Match`; archived accounts keep their history and are listed with `includeArchived`.
  - Account changes write `change_feed` rows.
  - `test:authz`: another user's account id returns `404`.
- **Verification:** api suites; contract gate; `pnpm verify:affected`.

### T-P1-026 · Manual expense and income API with list and detail (M)

- **Slice:** S-P1-02 · **Size:** M
- **Spec:** F10 manual entry; API `createTransaction`, `listTransactions`, `getTransaction`, 1.4, 1.6; ADR-008, ADR-060.
- **Depends on:** T-P1-025.
- **Status:** todo
- **Goal:** Record expenses and income through the API and read them back.
- **Acceptance criteria:**
  - `POST /v1/transactions` with type `expense` or `income`: whole-rupiah amount, account, a non-system category of the matching kind, `occurredAt`, description, merchant name and note; returns `201 TransactionDetail`.
  - A replay with the same key returns the stored response with `Idempotent-Replayed: true`; a reused client id under another key returns `409 already_exists`.
  - `merchantName` is matched against the global directory by normalized alias; without a match it stays in the description (the directory's source is GAP-007).
  - `GET /v1/transactions` pages by cursor in `occurred_at` then `id` descending, with day totals per local day; filters come in T-P1-069.
  - `GET /v1/transactions/{entryId}` returns the signed lines and source `manual`.
  - `test:scrub`: descriptions and amounts never reach logs.
- **Verification:** api suites; contract gate; `pnpm turbo run test:scrub`; `pnpm verify:affected`.

### T-P1-027 · aggregates-rebuild on a timezone change (S)

- **Slice:** S-P1-02 · **Size:** S
- **Spec:** §5 ("Compute days and months in the user's timezone"); ADR-010, ADR-011; ARCHITECTURE 1.3; DATA_MODEL section 4.
- **Depends on:** T-P1-011, T-P1-026.
- **Status:** todo
- **Goal:** Aggregates follow the user's local days after a timezone change.
- **Acceptance criteria:**
  - The worker job `aggregates-rebuild` consumes `profile.timezone_changed`, rebuilds the user's aggregates from lines in one transaction under the user-row lock, is idempotent on the outbox event id, and writes an `aggregate_verification_runs` row with trigger `timezone_change` (the table is created here).
  - Test: entries near local midnight move to the right day after a change from Asia/Jakarta to Asia/Jayapura, and aggregates equal lines afterwards.
- **Verification:** `pnpm turbo run test --filter=@finly/worker --filter=@finly/backend`; db gate; `pnpm verify:affected`.
- **Notes:** The nightly `aggregates-verify` job is S-P6-01.

### T-P1-028 · DEMO ledger seed through the posting code (S)

- **Slice:** S-P1-02 · **Size:** S
- **Spec:** §0.10; DATA_MODEL 7.2; ADR-056; M-082.
- **Depends on:** T-P1-025, T-P1-026.
- **Status:** todo
- **Goal:** Clearly labelled DEMO ledgers that satisfy every invariant.
- **Acceptance criteria:**
  - `db:seed` gives each DEMO user accounts of every F10 type with opening balances and a few months of expenses and income through `postEntries()`; every description starts with "DEMO". Later tasks add their events (T-P1-066, T-P1-068).
  - The seed refuses to run when `FINLY_APP_ENV` is `staging` or `production` and is idempotent.
  - `test:invariants` and the T-P1-024 checks pass on the seeded database.
- **Verification:** `pnpm --filter @finly/db db:reset`; `pnpm --filter @finly/db db:seed`; `pnpm --filter @finly/db test:invariants`.

### T-P1-029 · Mobile accounts screens (M)

- **Slice:** S-P1-02 · **Size:** M
- **Spec:** F10 account types and opening balances; §5 display ("Rp 1.250.000"); ADR-007, ADR-040.
- **Depends on:** T-P1-016, T-P1-025.
- **Status:** todo
- **Goal:** Users create and manage their accounts on mobile.
- **Acceptance criteria:**
  - Accounts grouped by type with derived balances in `id-ID` format and no fraction digits; sen show only when non-zero (ADR-007).
  - A form per type: bank or e-wallet from the registry picker (neutral monograms), credit fields for cards and paylater, an optional opening balance entered in whole rupiah through the shared amount parser, archive.
  - Mobile E2E: create a DEMO bank account and an e-wallet with opening balances and see both balances.
- **Verification:** `pnpm --filter @finly/mobile test:e2e`; `pnpm verify:affected`.

### T-P1-030 · Mobile amount-first entry keypad (M)

- **Slice:** S-P1-02 · **Size:** M
- **Spec:** F10 manual entry ("An amount-first keypad with a "000" key and shorthand ("50rb" becomes 50.000, "1,2jt" becomes 1.200.000); tabs for Pengeluaran, Pemasukan and Transfer; the predicted category; the last-used account; date and time; note ... A typical expense needs three taps after the amount.").
- **Depends on:** T-P1-026, T-P1-029.
- **Status:** todo
- **Goal:** Fast manual entry of expenses and income on mobile.
- **Acceptance criteria:**
  - Keypad with a "000" key; shorthand through the `packages/domain` parser; Pengeluaran and Pemasukan tabs (Transfer arrives in T-P1-072); a category picker without system categories; the account of the user's most recent entry preselected; date and time defaulting to now in the user's timezone; note.
  - The E2E script records an expense with the preselected account and a suggested category in at most three taps after the amount.
  - Keypad keys have screen-reader labels.
  - Mobile E2E on Android and iOS.
- **Verification:** `pnpm --filter @finly/mobile test:e2e`; `pnpm verify:affected`.
- **Notes:** The predicted category is wired in T-P1-079, tags in T-P1-080 and the photo in T-P1-070. The "Berulang" (S-P6-07) and "Split" (S-P5-01) toggles are not shown until their slices exist.

### T-P1-031 · Web accounts and manual entry (M)

- **Slice:** S-P1-02 · **Size:** M
- **Spec:** F10; §3.4 (manual entry on the web); §4 apps/web (360 px to 1440 px).
- **Depends on:** T-P1-018, T-P1-025, T-P1-026.
- **Status:** todo
- **Goal:** Accounts and manual expense and income entry on the web.
- **Acceptance criteria:**
  - Account list and forms as on mobile; an entry form with shorthand amounts, type tabs, category, account, date and note.
  - Usable by keyboard and screen reader from 360 px to 1440 px and wider.
  - Web E2E: record an expense and see it in the list and in the account balance.
- **Verification:** `pnpm --filter @finly/web test:e2e`; `pnpm verify:affected`.

---

## S-P1-03 Offline outbox and sync

### T-P1-032 · Sync changes endpoint (M)

- **Slice:** S-P1-03 · **Size:** M
- **Spec:** §4 local-first; API `getChanges`, `SyncChangesPage`, 1.6; ADR-016, ADR-059; DATA_MODEL `change_feed`.
- **Depends on:** T-P1-023, T-P1-026.
- **Status:** todo
- **Goal:** Mobile pulls every change since its cursor as current state or tombstones.
- **Acceptance criteria:**
  - `GET /v1/sync/changes?cursor=<seq>` returns changes after the cursor in seq order, each with the entity's current state through the same DTOs and authorization as REST, or a tombstone; plus `nextCursor` and `hasMore`.
  - P1 entities: accounts, journal entries with lines, categories, tags and the profile; later slices register theirs.
  - A cursor older than the 90-day retention returns `fullResyncRequired: true`; a scheduled purge removes older `change_feed` rows.
  - A concurrency test with two writers shows a reader never skips a row that commits late.
  - `test:authz`: only the caller's own changes appear.
- **Verification:** api suites; contract gate; `pnpm verify:affected`.

### T-P1-033 · Mobile local schema and migrations (M)

- **Slice:** S-P1-03 · **Size:** M
- **Spec:** §4 apps/mobile local-first; DATA_MODEL 6.1 to 6.3; ADR-022; facts MOB-09, MOB-10.
- **Depends on:** T-P1-015, S-P0-08.
- **Status:** todo
- **Goal:** An encrypted per-user SQLite database with the P1 cache, drafts and outbox tables.
- **Acceptance criteria:**
  - One SQLCipher database per signed-in user, keyed with a random 256-bit key kept in `expo-secure-store`; wiped on sign-out.
  - Drizzle schema (dialect `sqlite`, driver `expo`) for `sync_state`, `ledger_accounts`, `categories`, `tags`, `journal_entries`, `journal_lines`, `journal_entry_tags`, `ledger_daily_aggregates`, `drafts`, `outbox` and `attachment_uploads`, with server column names and `local_` columns.
  - Money is TEXT with the DATA_MODEL 6.1 digits-only CHECK; a migration test inserts the empty string, `-`, `12abc`, `1.5`, `--5` and 19 digits, and each fails.
  - Migrations run at start-up; a test migrates a populated database and keeps its outbox and drafts rows.
  - Tokens, the PIN verifier and revealed details are never stored in this database.
- **Verification:** `pnpm --filter @finly/mobile db:generate` (no diff); `pnpm turbo run test --filter=@finly/mobile`; `pnpm verify:affected`.

### T-P1-034 · Offline create with local posting and an outbox row (M)

- **Slice:** S-P1-03 · **Size:** M
- **Spec:** F10 manual entry ("Works offline through the outbox (Section 4)"); DATA_MODEL 6.2; ADR-016.
- **Depends on:** T-P1-022, T-P1-030, T-P1-033.
- **Status:** todo
- **Goal:** Expenses and income saved offline appear at once and wait safely for sync.
- **Acceptance criteria:**
  - Saving offline writes local `journal_entries` and `journal_lines` computed by the same `packages/domain` function the server uses, with `local_sync_state` `pending`, plus an outbox row with the client UUIDv7 and a new `Idempotency-Key`, in one local transaction.
  - The entry shows at once with a pending-sync marker, and local balances include it.
  - A unit test shows that a failed local write leaves neither row.
- **Verification:** `pnpm turbo run test --filter=@finly/mobile`; `pnpm --filter @finly/mobile test:e2e`; `pnpm verify:affected`.

### T-P1-035 · Outbox drainer, conflicts and "Gagal disinkronkan" (M)

- **Slice:** S-P1-03 · **Size:** M
- **Spec:** §4; ADR-016, ADR-060; DATA_MODEL 6.3; M-029.
- **Depends on:** T-P1-034.
- **Status:** todo
- **Goal:** Queued mutations reach the server exactly once, in order, and failures are never silent.
- **Acceptance criteria:**
  - The drainer runs on foreground, on reconnect and after each local write; it is FIFO per entity and parallel across entities, and a create must succeed before later updates of that entity are sent.
  - On success it replaces local rows with the canonical response and deletes the outbox row in one local transaction.
  - Network errors, `5xx` and `409 request_in_progress` retry with backoff and the same key; `409 version_conflict` marks the row and its draft `conflicted` and the UI asks the user after one refetch; validation errors mark the row `failed`.
  - After the bounded number of attempts (remote config) the row appears in "Gagal disinkronkan" with retry and discard; nothing is dropped silently.
  - Unit tests with a fake API cover each branch.
- **Verification:** `pnpm turbo run test --filter=@finly/mobile`; `pnpm verify:affected`.

### T-P1-036 · Pull sync with tombstones and full resync (S)

- **Slice:** S-P1-03 · **Size:** S
- **Spec:** §4; ADR-016, ADR-059; DATA_MODEL 6.2.
- **Depends on:** T-P1-032, T-P1-033.
- **Status:** todo
- **Goal:** The phone's cache follows changes made elsewhere.
- **Acceptance criteria:**
  - Pull runs after draining and on foreground, applies upserts and tombstones and stores the new cursor.
  - `fullResyncRequired` drops the cache tables (never `outbox`, `drafts` or `attachment_uploads`) and pulls again.
  - Posted entries are cached for the current and previous 3 months (window in remote config) plus every `pending_review` entry.
  - Test: an entry created on the web appears on the phone after a pull, and a deleted one shows its reversal.
- **Verification:** `pnpm turbo run test --filter=@finly/mobile`; `pnpm --filter @finly/mobile test:e2e`.

### T-P1-037 · Lost-response retry test end to end (S)

- **Slice:** S-P1-03 · **Size:** S
- **Spec:** F10 acceptance "Retrying a sync after a network failure never duplicates a transaction."; ADR-060; M-029.
- **Depends on:** T-P1-035, T-P1-036.
- **Status:** todo
- **Goal:** Prove that retries after lost responses never duplicate a transaction.
- **Acceptance criteria:**
  - Integration test: a fault-injecting proxy drops the response to a committed create; the drainer retries with the same key and receives the stored response; exactly one entry, one set of lines and one aggregate change exist.
  - A retry while the first request is still running gets `409 request_in_progress` and then succeeds, still with one entry.
  - Mobile E2E: in airplane mode record three expenses, reconnect, and see each exactly once on the phone and on the web.
- **Verification:** `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`.

---

## S-P1-04 App lock, PIN, biometrics and step-up

### T-P1-038 · PIN verifier and setting the PIN (M)

- **Slice:** S-P1-04 · **Size:** M
- **Spec:** F9 step 3 ("App lock: a 6-digit PIN"); API `setPin`; DATA_MODEL `pin_credentials` and section 8 item 10; M-008.
- **Depends on:** T-P1-001, T-P1-003.
- **Status:** todo
- **Goal:** A server-side PIN verifier that a database dump cannot brute-force.
- **Acceptance criteria:**
  - `pin_credentials` as in DATA_MODEL 3.1; the verifier never leaves the database layer.
  - The verifier is an HMAC under `k_pin` of a slow hash with a per-PIN salt. The slow-hash algorithm and parameters are chosen and justified here (unverified), stored in PHC form, and recorded by amending ADR-013 and ADR-023 with `k_pin` and M-008's wording (DATA_MODEL section 8 item 10).
  - `PUT /v1/me/pin` sets the first PIN; replacing a PIN is added with the guard in T-P1-040.
  - After a `k_pin` rotation, a verifier is re-keyed at the next correct PIN (test).
  - A unit test shows a stored verifier cannot be matched without `k_pin`.
  - The route is `sensitive`: the PIN never reaches logs, traces or `idempotency_keys` (`test:scrub`).
- **Verification:** api suites; contract gate; db gate; `pnpm turbo run test:scrub`; `pnpm verify:affected`.

### T-P1-039 · Step-up with the PIN and wrong-PIN lockouts (M)

- **Slice:** S-P1-04 · **Size:** M
- **Spec:** F9 ("After 5 wrong PINs apply increasing delays; after 10, require a full sign-in."); API `reauthenticate`, 1.3; ADR-023; M-008, M-009.
- **Depends on:** T-P1-009, T-P1-038.
- **Status:** todo
- **Goal:** Step-up with the PIN creates a short-lived grant, and wrong PINs lock out as F9 requires.
- **Acceptance criteria:**
  - `reauth_grants` as in DATA_MODEL 3.1. `POST /v1/auth/reauth` with the PIN creates a grant bound to the session, lasting 5 minutes by default (`reauthWindowSeconds` in `/v1/config`); `Me` shows `reauthExpiresAt`.
  - From the 5th wrong PIN, `423 pin_locked` with `Retry-After` and growing delays (schedule in remote config). At the 10th, `requires_full_sign_in` is set, every session is revoked (`pin_lockout`) and the next call gets `401 full_sign_in_required`.
  - The route is `idem: none`, so every attempt counts.
  - A full sign-in clears `requires_full_sign_in` but keeps the wrong-PIN count, following THREAT_MODEL 9.2 item 1; this is provisional until GAP-055 (T-P1-057).
  - `audit_logs` records success, failure and lockout with ids only.
  - Integration tests with a fake clock cover THREAT_MODEL 8.3's PIN list.
- **Verification:** api suites; contract gate; `pnpm turbo run test:scrub`; `pnpm verify:affected`.

### T-P1-040 · @RequiresRecentAuth guard and step-up rows in test:authz (S)

- **Slice:** S-P1-04 · **Size:** S
- **Spec:** F9 ("The API enforces this with a recent-authentication claim, not only the UI."); F9 acceptance "Sensitive actions fail at the API without a fresh re-authentication."; API 1.3; ADR-023, ADR-061; M-009.
- **Depends on:** T-P1-039.
- **Status:** todo
- **Goal:** Every API 1.3 action is refused without a live grant, enforced and tested from the contract.
- **Acceptance criteria:**
  - The guard reads the newest unexpired grant for the session; without one it returns `403 recent_auth_required` with `reauthMethods` (`pin`, plus `biometric` when the device has a step-up secret).
  - Applied now to replacing an existing PIN (`PUT /v1/me/pin`); T-P1-042, T-P1-052, T-P1-054 and T-P1-061 apply it to their routes.
  - `test:authz` enumerates every operation marked `reauth` in the emitted document and asserts `403` without a grant, success inside the window, `403` after expiry and `403` with another session's grant (THREAT_MODEL 8.3). An operation marked `reauth` without the guard fails the suite.
  - `403 recent_auth_required` responses are not stored in `idempotency_keys` (ADR-060).
- **Verification:** api suites; contract gate; `pnpm verify:affected`.

### T-P1-041 · Biometric step-up device spike (S)

- **Slice:** S-P1-04 · **Size:** S
- **Spec:** F9 ("Android BiometricPrompt with Class 3 biometrics for sensitive actions"); ADR-023; conflict C6; facts MOB-15, MOB-16, android-18-biometric-flag-secure.
- **Depends on:** S-P0-08.
- **Status:** todo
- **Goal:** Confirm on real phones that `expo-secure-store` `requireAuthentication` gives crypto-bound Class 3 step-up.
- **Acceptance criteria:**
  - On a physical Android phone with a Class 3 sensor and an iPhone with Face ID or Touch ID, a secret written with `requireAuthentication` is released only after a BIOMETRIC_STRONG prompt (Android CryptoObject) or with `biometryCurrentSet` (iOS); the device credential does not release it.
  - Enrolling a new fingerprint or face makes the secret unreadable (fact MOB-16).
  - `expo-local-authentication` with `biometricsSecurityLevel: 'strong'` and `disableDeviceFallback: true` refuses Class 2 biometrics where such a device is available; otherwise the gap in the test is recorded.
  - The result amends ADR-023: `requireAuthentication` is enough, or a native Keystore-bound module is needed and a follow-up task is added to this file.
- **Verification:** `eas build --profile development --platform android`; `eas build --profile development --platform ios`; device test steps and results recorded in `docs/DECISIONS.md` and `docs/PROGRESS.md`.

### T-P1-042 · Biometric step-up on the server (M)

- **Slice:** S-P1-04 · **Size:** M
- **Spec:** API `createReauthChallenge`, `enrolBiometricStepUp`, `removeBiometricStepUp`, `reauthenticate`; ADR-023, ADR-061; M-010.
- **Depends on:** T-P1-003, T-P1-040.
- **Status:** todo
- **Goal:** A biometric step-up that the server verifies with an HMAC over a single-use nonce.
- **Acceptance criteria:**
  - `POST /v1/devices/{deviceId}/step-up-secret` needs a PIN grant and returns a 32-byte secret once, stored in `devices.step_up_secret_enc`; `DELETE` removes it.
  - `POST /v1/auth/reauth-challenges` issues a single-use, short-lived nonce bound to the session and device.
  - `POST /v1/auth/reauth` with method `biometric` verifies HMAC-SHA256 of the nonce under the device secret and creates a `biometric` grant.
  - Integration tests: nonce reuse, an expired nonce and another device's secret all fail; a biometric grant cannot enrol a new secret.
- **Verification:** api suites; contract gate; `pnpm verify:affected`.

### T-P1-043 · Mobile PIN, local verifier and app lock (M)

- **Slice:** S-P1-04 · **Size:** M
- **Spec:** F9 step 3; F9 ("Auto-lock after a configurable time in the background (default 1 minute). After 5 wrong PINs apply increasing delays; after 10, require a full sign-in."); ADR-023; M-008, M-013.
- **Depends on:** T-P1-016, T-P1-038.
- **Status:** todo
- **Goal:** The app locks on cold start and in the background and unlocks with the PIN, offline too.
- **Acceptance criteria:**
  - PIN setup with confirmation calls `PUT /v1/me/pin` and stores a local verifier (slow hash with salt) in `expo-secure-store`.
  - The app locks on cold start and after a configurable time in the background (default 1 minute) and unlocks offline with the local verifier.
  - Local wrong-PIN rules match the server: delays from the 5th, and at the 10th the app wipes tokens and the local database and requires a full sign-in (device test, THREAT_MODEL 8.3).
  - The PIN pad has screen-reader labels.
  - Mobile E2E: lock after a short test timeout and unlock with the PIN.
- **Verification:** `pnpm --filter @finly/mobile test:e2e`; `pnpm turbo run test --filter=@finly/mobile`; `pnpm verify:affected`.

### T-P1-044 · Mobile biometric unlock and step-up sheet (M)

- **Slice:** S-P1-04 · **Size:** M
- **Spec:** F9 step 3 ("then an offer to enable biometrics"); F9 ("Re-authentication with PIN or biometrics before ..."); ADR-023; M-010; facts MOB-15, MOB-16.
- **Depends on:** T-P1-041, T-P1-042, T-P1-043.
- **Status:** todo
- **Goal:** Biometrics for unlocking and a shared step-up sheet for every guarded action.
- **Acceptance criteria:**
  - After the PIN, the app offers biometrics; enrolment uses a PIN grant and stores the secret with `requireAuthentication`.
  - Unlock uses `expo-local-authentication` with `biometricsSecurityLevel: 'strong'` and `disableDeviceFallback: true`, falling back to the Finly PIN.
  - A shared sheet handles `403 recent_auth_required` with the biometric challenge or the PIN, then retries the original request.
  - A secret made unreadable by an enrolment change triggers `DELETE` of the server secret and re-enrolment with the PIN.
  - Physical-device test on Android and iOS (checkpoint item 1).
- **Verification:** `pnpm --filter @finly/mobile test:e2e`; device test recorded in `docs/PROGRESS.md`; `pnpm verify:affected`.

### T-P1-045 · Screen protection on iOS and Android (S)

- **Slice:** S-P1-04 · **Size:** S
- **Spec:** F9 ("Hide app content in the iOS app switcher. On Android, use FLAG_SECURE only on screens that show full account numbers or the PIN pad, so users can still screenshot bills to share them."); M-067; fact android-18-biometric-flag-secure.
- **Depends on:** T-P1-043.
- **Status:** todo
- **Goal:** Protect the PIN pad and the app switcher without blocking ordinary screenshots.
- **Acceptance criteria:**
  - iOS: `expo-screen-capture` `enableAppSwitcherProtectionAsync` hides app content in the app switcher.
  - Android: `preventScreenCaptureAsync` (FLAG_SECURE) is active only while the PIN pad shows, through a shared hook that the full-account-number screens reuse in S-P5-05.
  - Device test: other screens can still be screenshotted on Android.
- **Verification:** `pnpm --filter @finly/mobile test:e2e`; device test recorded in `docs/PROGRESS.md`.

### T-P1-046 · Android Recents thumbnail (S)

- **Slice:** S-P1-04 · **Size:** S
- **Spec:** F9 app lock and sensitive actions; GAP-063; THREAT_MODEL 9.2 item 2; fact android-18-biometric-flag-secure.
- **Depends on:** T-P1-045.
- **Status:** blocked by GAP-063
- **Goal:** Apply the GAP-063 answer to the Android Recents thumbnail.
- **Acceptance criteria:**
  - Option B: `setRecentsScreenshotEnabled(false)` app-wide on Android 13 (API 33) and later; a device test shows the thumbnail hidden and screenshots still allowed. Option A: no change; the task closes with the answer recorded.
- **Verification:** `eas build --profile development --platform android`; `pnpm --filter @finly/mobile check:android-manifest`; device test recorded in `docs/PROGRESS.md`.

### T-P1-047 · "Mode privasi" on mobile and web (S)

- **Slice:** S-P1-04 · **Size:** S
- **Spec:** F9 (""Mode privasi" hides amounts across the app until tapped."); ARCHITECTURE 4.9 (`profiles.is_privacy_mode`).
- **Depends on:** T-P1-011, T-P1-029, T-P1-031.
- **Status:** todo
- **Goal:** One setting masks every amount on both clients until tapped.
- **Acceptance criteria:**
  - A shared money-display component on each client masks amounts while `is_privacy_mode` is on; tapping reveals that amount; screen readers announce the masked state.
  - The toggle is in settings on both clients and syncs through the profile.
  - A lint rule or review checklist item requires the component for every rendered amount.
  - E2E on mobile and web: with "Mode privasi" on, balances and list amounts stay masked until tapped.
- **Verification:** `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`; `pnpm verify:affected`.

### T-P1-048 · Keychain wipe after reinstall and backup exclusion (S)

- **Slice:** S-P1-04 · **Size:** S
- **Spec:** §4 apps/mobile; ADR-022, ADR-023; DATA_MODEL 7.3 (Devices); M-012, M-068; fact MOB-16.
- **Depends on:** T-P1-015, T-P1-033.
- **Status:** todo
- **Goal:** A reinstalled app starts clean, and local financial data never lands in cloud backups.
- **Acceptance criteria:**
  - On the first launch after an install, a marker kept outside the Keychain detects leftover Keychain items and deletes every Finly secure-store item before sign-in (fact MOB-16).
  - Secure-store data is excluded from Android Auto Backup (`configureAndroidBackup`, fact MOB-16). The SQLCipher database and other app files are excluded from OS backups on both platforms by a mechanism chosen and device-tested here (unverified), recorded in ADR-022 and DATA_MODEL 7.3.
  - Device test: a reinstall on iOS starts signed out with a new installation id.
- **Verification:** `eas build --profile development --platform ios`; `eas build --profile development --platform android`; device tests recorded in `docs/PROGRESS.md`.

### T-P1-049 · Web PIN step-up and idle timeout (S)

- **Slice:** S-P1-04 · **Size:** S
- **Spec:** F9 re-authentication; API 1.3 ("The web app uses the PIN"); M-013.
- **Depends on:** T-P1-018, T-P1-039.
- **Status:** todo
- **Goal:** Step-up with the PIN on the web, and an idle timeout for web sessions.
- **Acceptance criteria:**
  - A dialog handles `403 recent_auth_required` with the PIN and retries the original request.
  - The web idle timeout is an engineering default chosen here, held in remote config, recorded as a new ADR and in API 1.2 (M-013); after it the web app drops the in-memory access token and asks for the PIN or a new sign-in, as that ADR states.
  - Web E2E: a guarded action prompts for the PIN; the idle timeout fires with a short test value.
- **Verification:** `pnpm --filter @finly/web test:e2e`; `pnpm verify:affected`.

---

## S-P1-05 New-device trust, phone and email change, and the 24-hour lock

### T-P1-050 · SecurityLock guard (S)

- **Slice:** S-P1-05 · **Size:** S
- **Spec:** F9 ("locks payment-method changes and data export for 24 hours"); API 1.3; DATA_MODEL `security_locks`; M-011.
- **Depends on:** T-P1-040.
- **Status:** todo
- **Goal:** A guard that refuses locked scopes for 24 hours, testable before the locked routes exist.
- **Acceptance criteria:**
  - `security_locks` as in DATA_MODEL 3.1 (24-hour CHECK, scopes a subset of `payment_methods` and `data_export`).
  - `@SecurityLock(scope)` returns `423 security_locked` with `lockedUntil` while a lock covers the scope; `Me.activeLocks` lists active locks; `423` responses are not stored in `idempotency_keys`.
  - Integration test with a fake clock on test-only fixture routes carrying the `payment_methods` and `data_export` scopes: `423` during the 24 hours, success after.
  - `test:authz` enumerates every operation marked `lock`, so the real routes in S-P5-05, S-P6-02 and S-P7-01 are covered when they land.
- **Verification:** api suites; contract gate; db gate; `pnpm verify:affected`.

### T-P1-051 · Pending devices refused on API 1.3 actions (S)

- **Slice:** S-P1-05 · **Size:** S
- **Spec:** F9 "approving a new device"; API 1.2 New devices; M-007; GAP-055 (engineering default).
- **Depends on:** T-P1-010, T-P1-040.
- **Status:** todo
- **Goal:** A device awaiting approval cannot perform any API 1.3 action.
- **Acceptance criteria:**
  - A session on a `pending_approval` device gets `403 device_not_trusted` on every API 1.3 operation, checked before the step-up guard, even with a live grant.
  - `test:authz` adds the "owner on a pending device" viewer to every 1.3 operation (THREAT_MODEL 8.1).
  - `Me.currentDevice.trustState` shows the state.
- **Verification:** api suites; `pnpm verify:affected`.

### T-P1-052 · Device approval (M)

- **Slice:** S-P1-05 · **Size:** M
- **Spec:** F9 (re-authentication before "approving a new device"); API `approveDevice`; M-007; GAP-055 (engineering default).
- **Depends on:** T-P1-051.
- **Status:** todo
- **Goal:** A trusted device approves a new one with step-up; self-approval with the PIN only when no other trusted device is active.
- **Acceptance criteria:**
  - `POST /v1/devices/{deviceId}/approve` with recent authentication from a trusted device approves a pending device of the same user (`approved_by_device_id`, `approved_at`).
  - From the pending device itself it succeeds only with a PIN grant and only when the user has no other trusted device with an unrevoked session; otherwise `403`.
  - A revoked device returns `409 invalid_state`.
  - `audit_logs` gets `device.approved`.
  - Integration tests for each path, including `403 recent_auth_required` without step-up and success after it (checkpoint item 4).
- **Verification:** api suites; contract gate; `pnpm verify:affected`.

### T-P1-053 · New-device alerts (M)

- **Slice:** S-P1-05 · **Size:** M
- **Spec:** F9 ("alerts for sign-ins on new devices"); ARCHITECTURE 4.9; ADR-019; M-007, M-089.
- **Depends on:** T-P1-004, T-P1-051, S-P0-07.
- **Status:** todo
- **Goal:** A sign-in on a new device alerts the verified channel and the user's other devices.
- **Acceptance criteria:**
  - A new pending device writes the outbox event `device.pending_created`; a worker job, idempotent on the event id, sends a neutral notice to the user's verified channel through a `SecurityNoticeSender` interface whose mock writes to the dev inbox and mail drop.
  - Trusted devices show a banner for pending devices from `GET /v1/devices` at the next open.
  - Notice text is in the `id` and `en` catalogs and carries no name, number or amount (`test:scrub`).
- **Verification:** `pnpm turbo run test --filter=@finly/worker`; api suites; `pnpm turbo run test:scrub`; `pnpm verify:affected`.
- **Notes:** Which real channel carries notices (SMS, a WhatsApp template type, email) is decided with the OTP vendor (GAP-043) and is unverified; WhatsApp authentication templates carry only codes (fact OTP-01). Push to other devices is added in S-P4-03.

### T-P1-054 · Phone and email change with the 24-hour lock (M)

- **Slice:** S-P1-05 · **Size:** M
- **Spec:** F9 ("Changing the phone number or email requires re-authentication, notifies the old channel, and locks payment-method changes and data export for 24 hours (a defense against SIM swaps)."); API `changePhone`, `changeEmail`; M-011.
- **Depends on:** T-P1-005, T-P1-050, T-P1-053.
- **Status:** todo
- **Goal:** Contact changes need step-up and an OTP to the new destination, notify the old one and start the lock.
- **Acceptance criteria:**
  - An OTP with purpose `change_phone` or `change_email` goes to the new destination; `POST /v1/me/change-phone` or `change-email` with recent authentication and that code replaces the identity (encrypted value and blind index); a destination already on another account returns `409 already_exists` without naming that account.
  - The old channel receives a notice through `SecurityNoticeSender`, and a SecurityLock with reason `phone_changed` or `email_changed` covers `payment_methods` and `data_export` for 24 hours.
  - Without step-up: `403 recent_auth_required`; from a pending device: `403 device_not_trusted`.
  - `audit_logs` records the change with ids only.
  - Integration tests with a fake clock cover THREAT_MODEL 8.3's SecurityLock list.
- **Verification:** api suites; contract gate; `pnpm turbo run test:scrub`; `pnpm verify:affected`.
- **Notes:** F9 acceptance "the 24-hour lock [is] covered by automated tests" is met here with T-P1-050.

### T-P1-055 · Mobile: approvals, contact changes and lock notices (M)

- **Slice:** S-P1-05 · **Size:** M
- **Spec:** F9 sessions and recovery.
- **Depends on:** T-P1-017, T-P1-044, T-P1-052, T-P1-054.
- **Status:** todo
- **Goal:** Users approve devices, change phone or email, and see an active lock on mobile.
- **Acceptance criteria:**
  - The device list shows pending devices with approve and sign-out actions through the step-up sheet; a pending device shows its state and, when allowed, PIN self-approval.
  - Change phone and change email flows: step-up, then the code sent to the new destination.
  - While a lock is active, a notice shows its end in local time; `423` responses are localized.
  - Mobile E2E on Android and iOS: approve a second DEMO device; change the email and see the lock notice.
- **Verification:** `pnpm --filter @finly/mobile test:e2e`; `pnpm verify:affected`.
- **Notes:** The web flows are T-P1-087.

### T-P1-087 · Web: approvals, contact changes and lock notices (M)

- **Slice:** S-P1-05 · **Size:** M
- **Spec:** F9 sessions and recovery; API 1.3 ("The web app uses the PIN").
- **Depends on:** T-P1-049, T-P1-052, T-P1-054, T-P1-086.
- **Status:** todo
- **Goal:** The same approval, contact-change and lock flows on the web.
- **Acceptance criteria:**
  - Device approval, change phone and change email work on the web as in T-P1-055, with the PIN step-up dialog.
  - While a lock is active, a notice shows its end in local time; `423` responses are localized.
  - Web E2E: approve a second DEMO device; change the email and see the lock notice.
- **Verification:** `pnpm --filter @finly/web test:e2e`; `pnpm verify:affected`.

### T-P1-056 · SIM-swap abuse case as one scripted test (S)

- **Slice:** S-P1-05 · **Size:** S
- **Spec:** THREAT_MODEL abuse case 2 and 8.3; M-007, M-011.
- **Depends on:** T-P1-052, T-P1-053, T-P1-054.
- **Status:** todo
- **Goal:** Encode the SIM-swap sequence as one integration test with M-007's default.
- **Acceptance criteria:**
  - The test signs in on a new installation with the victim's phone OTP and asserts: the device is pending; an alert reaches the verified channel; every existing 1.3 action (PIN change, step-up enrolment, phone and email change, the fixture payment-method and export routes, identity link and unlink once T-P1-061 lands) returns `403 device_not_trusted`; PIN self-approval is refused while the victim's trusted device is active; after the victim revokes the attacker's device, its next request gets `401`.
  - The test is named after abuse case 2 and is updated when GAP-055 is answered.
- **Verification:** `pnpm --filter @finly/api test:integration`.
- **Notes:** The residual risk stays High in THREAT_MODEL 9.1 until GAP-055 is decided.

### T-P1-057 · PIN reset, recovery and final pending-device rules (M)

- **Slice:** S-P1-05 · **Size:** M
- **Spec:** F9 sessions and recovery; GAP-055; THREAT_MODEL 9.1, 9.2 item 1, 9.4.
- **Depends on:** T-P1-052.
- **Status:** blocked by GAP-055
- **Goal:** Build the recovery rules GAP-055 decides.
- **Acceptance criteria:**
  - With option A: a pending device reaches only the profile, the device list and the approval or recovery screens, and cannot revoke other devices; a forgotten PIN is reset from a trusted device, or through a second verified channel after which the device stays pending for 24 hours and a SecurityLock covers `payment_methods`, `data_export` and reveals, with notices on every channel; `security_locks` gains the reasons `pin_reset` and `new_device` and the scope `reveal`; the wrong-PIN count after a full sign-in follows the answer. With option B or C the criteria are rewritten before work starts.
  - T-P1-056 is updated to the new rules.
- **Verification:** api suites; db gate; contract gate; `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`.

---

## S-P1-06 Google and Apple sign-in and identity linking

### T-P1-058 · Federated token verification and Sign in with Google (M)

- **Slice:** S-P1-06 · **Size:** M
- **Spec:** F9 ("Sign in with Google ... On iOS, offering Google sign-in requires an equivalent privacy-focused option such as Sign in with Apple (App Store guideline 4.8)."); API `signInWithGoogle`, 1.12 `auth.google`, rate `sign-in`; ADR-055; M-014; fact ios-05-guideline-4-8.
- **Depends on:** T-P1-003, T-P1-007.
- **Status:** todo
- **Goal:** Verified Google ID tokens sign users in behind a default-off flag.
- **Acceptance criteria:**
  - An `IdTokenVerifier` interface checks issuer, audience, expiry and nonce against the provider's published keys (library chosen and justified here; unverified), with a mock that verifies locally signed fixtures.
  - `POST /v1/auth/google` behind `auth.google` (default off; `403 feature_disabled` while off), 20 exchanges per hour per installation, signs in or creates the account as T-P1-007 does, keyed on provider and subject; a returned email is stored encrypted with its blind index.
  - `/v1/config` lists Google on iOS only while `auth.apple` is also on (fact ios-05-guideline-4-8), with a test.
  - Signed-fixture tests: wrong audience, expired token, bad nonce and wrong issuer all fail.
- **Verification:** api suites; contract gate; `pnpm verify:affected`.
- **Notes:** Client ids come from Finly's Google project; the organization accounts are GAP-040. The flag stays off outside local until the provider is tested on devices.

### T-P1-059 · Sign in with Apple (M)

- **Slice:** S-P1-06 · **Size:** M
- **Spec:** F9 ("Sign in with Apple ... handle Apple's private relay addresses"); API `signInWithApple`, 1.12 `auth.apple`; ADR-055; M-014; facts ios-05-guideline-4-8, ios-06-siwa-private-relay.
- **Depends on:** T-P1-058.
- **Status:** todo
- **Goal:** Apple sign-in keyed on `sub`, with the token kept for later revocation.
- **Acceptance criteria:**
  - `POST /v1/auth/apple` behind `auth.apple` verifies the identity token through `IdTokenVerifier`; the identity is keyed on `sub`, never on the relay email, and `is_private_relay` marks relay addresses.
  - The authorization code is exchanged for a refresh token stored in `apple_refresh_token_enc`, so account deletion can revoke it through the Sign in with Apple REST API (fact ios-05-guideline-4-8); the exchange sits behind an `AppleAuthClient` interface with a mock.
  - `fullName` is used only to pre-fill the display name.
  - Signed-fixture integration tests.
- **Verification:** api suites; contract gate; `pnpm verify:affected`.
- **Notes:** Mail to relay addresses needs registered sending domains with SPF and DKIM (ADR-055, GAP-044); that is S-P8-02.

### T-P1-060 · Apple server-to-server notifications (M)

- **Slice:** S-P1-06 · **Size:** M
- **Spec:** API `receiveAppleSignInNotification`, 2.5, section 6 question 2; M-014; fact ios-06-siwa-private-relay; GAP-056.
- **Depends on:** T-P1-059.
- **Status:** todo
- **Goal:** Apple's signed notifications update or unlink Apple identities safely.
- **Acceptance criteria:**
  - `POST /v1/webhooks/apple/sign-in-notifications` verifies the JWS against Apple's keys (mock keys locally) before using it, and deduplicates by the SHA-256 of the payload; a bad signature is rejected with no side effect.
  - `email-disabled` and `email-enabled` update the relay email state; `consent-revoked` and `account-deleted` unlink the Apple identity and revoke its sessions. When that was the only identity the same default applies; the recovery prompt waits for GAP-056 (T-P1-064).
  - Signed-fixture tests for all four event types, a replay and a bad signature.
- **Verification:** api suites; contract gate; `pnpm verify:affected`.

### T-P1-061 · Linking and unlinking sign-in identities (M)

- **Slice:** S-P1-06 · **Size:** M
- **Spec:** F9 ("One account can link several identities"); API `listIdentities`, `linkIdentity`, `unlinkIdentity`, 1.3; ADR-061.
- **Depends on:** T-P1-040, T-P1-058, T-P1-059.
- **Status:** todo
- **Goal:** Users link and unlink phone, email, Google and Apple identities under step-up.
- **Acceptance criteria:**
  - `GET /v1/me/identities` returns masked `AuthIdentityView` rows.
  - `POST /v1/me/identities` with recent authentication links a phone or email (OTP purpose `link_identity`) or a Google or Apple token; an identity already on another account returns `409 already_exists` without naming it.
  - `DELETE /v1/me/identities/{identityId}` with recent authentication; the last identity cannot be removed (`409 invalid_state`).
  - `audit_logs` rows; `test:authz` rows, including `403 device_not_trusted` from a pending device.
- **Verification:** api suites; contract gate; `pnpm verify:affected`.

### T-P1-062 · Mobile Google and Apple sign-in and identities screen (M)

- **Slice:** S-P1-06 · **Size:** M
- **Spec:** F9 sign-in methods; F9 acceptance "Every sign-in method works on each platform where it is offered."; ADR-021.
- **Depends on:** T-P1-016, T-P1-059, T-P1-061.
- **Status:** todo
- **Goal:** Google and Apple buttons and an identities screen on mobile, driven by `/v1/config`.
- **Acceptance criteria:**
  - Buttons appear only as `signInMethods` allows; on iOS Google appears only together with Apple.
  - The native Google and Apple client libraries are chosen and justified here (unverified; they must support the New Architecture, ADR-021); a fresh nonce is used per attempt.
  - The identities screen lists masked identities and links and unlinks them through the step-up sheet.
  - With the mock providers the full flow runs on Android and iOS; a real-provider device test precedes enabling the flags in dev.
  - `check:android-manifest` passes.
- **Verification:** `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/mobile check:android-manifest`; `eas build --profile development --platform android`; `eas build --profile development --platform ios`.

### T-P1-063 · Web Google and Apple sign-in and identities screen (M)

- **Slice:** S-P1-06 · **Size:** M
- **Spec:** F9 sign-in methods and acceptance.
- **Depends on:** T-P1-018, T-P1-049, T-P1-061.
- **Status:** todo
- **Goal:** The same sign-in options and identity management on the web.
- **Acceptance criteria:**
  - Buttons follow `/v1/config`; the providers' web SDKs are chosen and justified here (unverified).
  - The identities page links and unlinks with the PIN step-up.
  - Web E2E with the mock providers.
- **Verification:** `pnpm --filter @finly/web test:e2e`; `pnpm verify:affected`.

### T-P1-064 · Link prompt for Apple-only accounts (S)

- **Slice:** S-P1-06 · **Size:** S
- **Spec:** F9 ("One account can link several identities"); GAP-056; API section 6 question 2.
- **Depends on:** T-P1-060, T-P1-061.
- **Status:** blocked by GAP-056
- **Goal:** Apply the GAP-056 answer for accounts whose only identity is Apple.
- **Acceptance criteria:**
  - Option A: users with only an Apple identity are prompted to link a phone number or email; without one, recovery goes through support (GAP-016). Option B: every account must have a verified phone or email at sign-up. Option C: losing the only identity leads to account deletion after a notice (GAP-015).
  - Tests for the chosen option.
- **Verification:** api suites; `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`.

---

## S-P1-07 Transfers, corrections and the transaction list

### T-P1-065 · Posting functions for transfers, cards, refunds, adjustments and reversals (M)

- **Slice:** S-P1-07 · **Size:** M
- **Spec:** F10 transfers, credit cards and paylater, refunds, "Update saldo", edits and deletes; §5 ("corrections are reversing or adjusting entries"); DATA_MODEL 5.1 and 5.3; ADR-008.
- **Depends on:** T-P1-022, T-P1-024.
- **Status:** todo
- **Goal:** Pure posting functions for every other P1 event, proven by property tests.
- **Acceptance criteria:**
  - Own-account transfer and top-up: `Dr Acct[to] a`, `Cr Acct[from] a + f`, `Dr Exp[biaya_bank_admin] f`. Card or paylater repayment from a bank account is a transfer. Balance adjustment: `Dr Acct[x] d`, `Cr Eq[adj] d` or the reverse, kind `adjustment`. Refund: `Dr Acct[x] r`, `Cr Exp[c] r` with `refund_of_entry_id`. Reversal: negates every line and copies `occurred_at` (I-5). Adjustment of an edit: only the differences, with the original `occurred_at`.
  - Card interest and fees post as expenses in `biaya_bank_admin` through the expense function (F10).
  - Property tests: every draft balances; a transfer or top-up never touches a category account; a reversal and its original sum to zero per account; an amount adjustment nets to the new amount.
  - The T-P1-024 generator includes these events, and balances still equal lines.
- **Verification:** `pnpm turbo run test --filter=@finly/domain --filter=@finly/backend`; `pnpm verify:affected`.

### T-P1-066 · Transfers and top-ups with fees (S)

- **Slice:** S-P1-07 · **Size:** S
- **Spec:** F10 ("tabs for ... Transfer"; e-money "top-ups are transfers"; "repayments from a bank account are transfers"); F1 acceptance, manual counterpart ("An own-account transfer, such as a BCA to GoPay top-up, never appears as spending in reports.").
- **Depends on:** T-P1-026, T-P1-065.
- **Status:** todo
- **Goal:** Record own-account transfers, top-ups and repayments that never count as spending or income.
- **Acceptance criteria:**
  - `POST /v1/transactions` with type `transfer`, `toAccountId` and an optional fee; both accounts share a currency and differ.
  - Test: a bank-to-e-wallet top-up, a bank-to-e-money-card top-up and a card repayment between DEMO accounts leave spending and income aggregates unchanged; only the fee counts, as `biaya_bank_admin` spending.
  - The DEMO seed gains transfers, a top-up and a card repayment.
- **Verification:** api suites; contract gate; `pnpm --filter @finly/db db:seed`; `pnpm verify:affected`.
- **Notes:** The captured version of this rule (a synthetic top-up never counts as spending) is tested in S-P2-04.

### T-P1-067 · Edits and deletes as adjustments, reversals and annotation edits (M)

- **Slice:** S-P1-07 · **Size:** M
- **Spec:** F10 ("Editing and deleting look simple in the UI; underneath they post reversing or adjusting entries (Section 5). Deleting offers undo for 5 seconds."); F11 acceptance "recategorizing updates reports, budgets and insights immediately"; API `editTransaction`, `deleteTransaction`, 1.5; ADR-058; DATA_MODEL I-3, I-4.
- **Depends on:** T-P1-026, T-P1-065, T-P1-077, T-P1-078.
- **Status:** todo
- **Goal:** Edits and deletes that keep money history complete and posted lines untouched.
- **Acceptance criteria:**
  - `PATCH /v1/transactions/{entryId}`: description, note, merchant and attachment change in place (annotation columns only, ADR-058) with a `change_feed` row; an amount or account change posts an adjustment of the differences; an `occurredAt` change posts a reversal plus a new entry.
  - `PATCH` with `categoryId` posts a reclassification through T-P1-077 in the request transaction, so both categories' aggregates change in that transaction; a move to a system category or across kinds returns `422`.
  - `PATCH` with `tagIds` replaces the entry's tags through T-P1-078 without new ledger rows.
  - Editing an entry that is already reversed returns `409 invalid_state`.
  - `DELETE` posts a reversal and voids the original in one transaction (`void_reason` `reversed`).
  - `test:invariants` shows the annotation columns accept updates and every other column raises (ADR-058).
  - Property test: after random edits and deletes, balances equal lines and a deleted entry contributes zero.
- **Verification:** api suites; contract gate; db gate; `pnpm turbo run test --filter=@finly/backend`; `pnpm verify:affected`.
- **Notes:** Two devices editing annotations at once resolve last write wins (ADR-058). The 5-second undo lives in the clients (T-P1-071, T-P1-074).

### T-P1-068 · Refunds and "Update saldo" (M)

- **Slice:** S-P1-07 · **Size:** M
- **Spec:** F10 ("Refunds link to the original transaction, reduce that category's spending, carry a "Refund" label, and never count as income."; "A manual "Update saldo" creates the same kind of adjustment."); F10 acceptance "A refund and its original purchase net to zero in category reports."; API `createRefund`, `adjustBalance`; ADR-009.
- **Depends on:** T-P1-026, T-P1-065.
- **Status:** todo
- **Goal:** Refunds that net against their purchase, and balance corrections that are never silent.
- **Acceptance criteria:**
  - `POST /v1/transactions/{entryId}/refunds` on an expense posts a refund linked by `refund_of_entry_id` that credits the category currently holding the purchase and updates `refund_credit_minor`; the transaction carries the `refund` badge.
  - Property test: a refund and its purchase net to zero in that category's spending from aggregates, and income is unchanged.
  - `POST /v1/accounts/{accountId}/balance-adjustments` with the actual balance posts a "Penyesuaian saldo" adjustment for the difference, dated now; a zero difference posts nothing; the adjustment never counts as spending or income. Investment value updates use the same route (ADR-009).
  - The DEMO seed gains a refund and an "Update saldo".
  - `test:authz` rows.
- **Verification:** api suites; contract gate; `pnpm turbo run test --filter=@finly/backend`; `pnpm verify:affected`.
- **Notes:** S-P6-01 repeats the refund criterion through Reports.

### T-P1-069 · Transaction filters, day totals, edit history and bulk edit (M)

- **Slice:** S-P1-07 · **Size:** M
- **Spec:** F10 ("Grouped by day with daily totals; filters (account, category, type, source, tag, amount range, dates); bulk edit"; the detail shows "edit history, and links to the related bill, settlement or recurring rule"); API `TransactionFilter`, `bulkEditTransactions`, 1.6.
- **Depends on:** T-P1-067, T-P1-077, T-P1-078.
- **Status:** todo
- **Goal:** The full list, detail and bulk-edit contract for transactions.
- **Acceptance criteria:**
  - `GET /v1/transactions` accepts every `TransactionFilter` field except `q` (GAP-014), with local dates in the user's timezone; unknown parameters return `422`; day totals per local day.
  - The detail returns `history` from the entry chain (reversals, adjustments, reclassifications) and provenance `manual`; capture provenance arrives in S-P2-01, and bill, settlement and recurring links stay empty until those features exist.
  - `POST /v1/transactions/bulk-edit` takes up to 200 entries; a category change posts reclassification entries; tags are added or removed; results are per item.
  - `EXPLAIN` on a seeded year shows the default list uses the (`owner_user_id`, `occurred_at` DESC, `id` DESC) index.
  - `test:authz` rows.
- **Verification:** api suites; contract gate; `pnpm verify:affected`.

### T-P1-070 · Transaction photo (S)

- **Slice:** S-P1-07 · **Size:** S
- **Spec:** F10 manual entry ("photo"); M-052.
- **Depends on:** T-P1-012, T-P1-067.
- **Status:** todo
- **Goal:** Attach a photo to a transaction on mobile and web.
- **Acceptance criteria:**
  - Attachment purpose `transaction_photo` is accepted on create and as an annotation edit, readable only by the owner.
  - Images are downscaled and re-encoded on the device before upload.
  - E2E on mobile and web: attach, view and replace a photo.
- **Verification:** api suites; `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`.

### T-P1-071 · Mobile transaction list, detail, swipe actions and undo (M)

- **Slice:** S-P1-07 · **Size:** M
- **Spec:** F10 list and detail ("swipe actions on mobile"; "Deleting offers undo for 5 seconds."); DATA_MODEL 6.3 (`next_attempt_at` holds the undo delay).
- **Depends on:** T-P1-035, T-P1-069, T-P1-080.
- **Status:** todo
- **Goal:** The day-grouped list and detail on mobile with swipe actions and undo.
- **Acceptance criteria:**
  - The list is grouped by day with daily totals, filters and cursor paging, and shows pending-sync markers.
  - Swipe to edit or delete; delete hides the row and holds its outbox row for 5 seconds with an undo, and an undone delete sends nothing.
  - The detail shows amount, account, category, the provenance line, edit history, note and photo; edits go through the outbox.
  - Recategorizing or retagging from the detail, with the T-P1-080 pickers, updates the list at once.
  - Multi-select with recategorize and tag.
  - Mobile E2E: delete then undo leaves no reversal; delete without undo posts exactly one.
- **Verification:** `pnpm --filter @finly/mobile test:e2e`; `pnpm verify:affected`.

### T-P1-072 · Mobile transfer, refund and "Update saldo" flows (M)

- **Slice:** S-P1-07 · **Size:** M
- **Spec:** F10 transfers, credit cards and paylater, refunds, "Update saldo".
- **Depends on:** T-P1-066, T-P1-068, T-P1-071.
- **Status:** todo
- **Goal:** The remaining F10 flows on mobile.
- **Acceptance criteria:**
  - The keypad's Transfer tab has from and to accounts and an optional fee; card and paylater repayments are transfers.
  - A refund action on an expense's detail; refunds show the "Refund" label.
  - "Update saldo" on an account posts the adjustment.
  - Mobile E2E: a top-up between DEMO accounts leaves spending unchanged; a refund nets its category to zero (checkpoint item 3).
- **Verification:** `pnpm --filter @finly/mobile test:e2e`; `pnpm verify:affected`.

### T-P1-073 · Web transaction table with keyboard navigation and bulk edit (M)

- **Slice:** S-P1-07 · **Size:** M
- **Spec:** F10 ("keyboard navigation and multi-select on web"); API 1.6 (web tables sort loaded rows).
- **Depends on:** T-P1-031, T-P1-069, T-P1-080.
- **Status:** todo
- **Goal:** A keyboard-first transaction table on the web.
- **Acceptance criteria:**
  - A day-grouped table with daily totals and filters.
  - Rows can be moved through, opened and selected with the keyboard alone; multi-select supports bulk recategorize and tag.
  - Automated accessibility checks pass; web E2E covers keyboard-only bulk recategorization.
- **Verification:** `pnpm --filter @finly/web test:e2e`; `pnpm verify:affected`.

### T-P1-074 · Web detail, edit, delete, transfer, refund and "Update saldo" (M)

- **Slice:** S-P1-07 · **Size:** M
- **Spec:** F10 list and detail, edits, deletes with undo, transfers, refunds, "Update saldo".
- **Depends on:** T-P1-066, T-P1-067, T-P1-068, T-P1-073.
- **Status:** todo
- **Goal:** Every P1 transaction action on the web.
- **Acceptance criteria:**
  - The detail panel shows provenance, edit history, note and photo.
  - Edit, transfer, refund and "Update saldo" forms; recategorizing or retagging from the detail, with the T-P1-080 pickers, updates the table at once.
  - Delete holds the request in the client for 5 seconds with an undo before `DELETE` is sent.
  - Web E2E for each action.
- **Verification:** `pnpm --filter @finly/web test:e2e`; `pnpm verify:affected`.

### T-P1-075 · Quick actions and the web "+ Baru" menu (S)

- **Slice:** S-P1-07 · **Size:** S
- **Spec:** F10 ("Quick actions from the app icon (long press) and from the web "+ Baru" menu: Catat pengeluaran, Scan struk, Split bill."); ARCHITECTURE 4.10.
- **Depends on:** T-P1-030, T-P1-031.
- **Status:** todo
- **Goal:** Start an expense from the app icon or the web menu.
- **Acceptance criteria:**
  - App-icon quick actions on Android and iOS through a library chosen and justified here (unverified; New Architecture support required), and the web "+ Baru" menu.
  - "Catat pengeluaran" opens the keypad on the Pengeluaran tab. "Scan struk" and "Split bill" are added by S-P5-04 and S-P5-01 and stay hidden until then.
  - `check:android-manifest` passes; device test on both platforms.
- **Verification:** `pnpm --filter @finly/mobile check:android-manifest`; `eas build --profile development --platform android`; `eas build --profile development --platform ios`; `pnpm --filter @finly/web test:e2e`.

---

## S-P1-08 Categories and tags

### T-P1-076 · Categories API (S)

- **Slice:** S-P1-08 · **Size:** S
- **Spec:** F11 ("Default Indonesian categories (editable, with icons and colors)"; "System categories that never appear in pickers or in spending"); API `listCategories`, `createCategory`, `updateCategory`, `archiveCategory`.
- **Depends on:** T-P1-008, T-P1-020.
- **Status:** todo
- **Goal:** Users edit, add and archive their categories.
- **Acceptance criteria:**
  - The list flags system categories so pickers leave them out; create takes kind, parent, name, icon and colour; `PATCH` and archive require `If-Match`.
  - System categories refuse archive and kind changes with `409 invalid_state`.
  - Changes write `change_feed` rows; `test:authz` rows.
- **Verification:** api suites; contract gate; `pnpm verify:affected`.

### T-P1-077 · Reclassification posting (M)

- **Slice:** S-P1-08 · **Size:** M
- **Spec:** F11 acceptance "recategorizing updates reports, budgets and insights immediately"; DATA_MODEL 5.3 (Recategorize); ADR-008.
- **Depends on:** T-P1-023, T-P1-024, T-P1-076.
- **Status:** todo
- **Goal:** A reclassification posting that moves an entry between categories, so every aggregate-based view updates at once.
- **Acceptance criteria:**
  - A pure function in `packages/domain` returns `Dr Exp[new] a`, `Cr Exp[old] a` (kind `reclassification`, original `occurred_at`), and the same between income categories. It rejects a move to a system category or across kinds (the API maps this to `422` in T-P1-067 and T-P1-069).
  - `postEntries()` accepts kind `reclassification` and updates both categories' aggregates in the caller's transaction.
  - Property test: after a recategorization, the two category totals move by exactly the amount, every other total is unchanged, and total spending is unchanged; the T-P1-024 generator includes reclassifications.
- **Verification:** `pnpm turbo run test --filter=@finly/domain --filter=@finly/backend`; `pnpm verify:affected`.
- **Notes:** The routes that call it are `PATCH` (T-P1-067) and bulk edit (T-P1-069). Reports, budgets and insights read these aggregates; S-P6-01, S-P6-03 and S-P6-05 assert the acceptance criterion at their level. The classifier criterion (85% top-1, §8.4) belongs to GAP-007, not P1.

### T-P1-078 · Tags (S)

- **Slice:** S-P1-08 · **Size:** S
- **Spec:** F11 ("Tags work across categories (for example #bali2026)."); DATA_MODEL `tags`, `journal_entry_tags`; API tags routes.
- **Depends on:** T-P1-026.
- **Status:** todo
- **Goal:** Tags as metadata across categories.
- **Acceptance criteria:**
  - `tags` and `journal_entry_tags` as in DATA_MODEL 3.4, RLS `own`, composite keys on the owner; names unique case-insensitively.
  - `GET`, `POST`, `PATCH` and `DELETE /v1/tags`; `tagIds` on create set the entry's tags through a tag service that T-P1-067 reuses for edits; changing a posted entry's tags adds no ledger rows and writes `change_feed` rows.
  - `test:authz` rows.
- **Verification:** api suites; contract gate; db gate; `pnpm verify:affected`.

### T-P1-079 · Category prediction without the classifier (M)

- **Slice:** S-P1-08 · **Size:** M
- **Spec:** F11 prediction order ("the user's own rules, then the user's history with that merchant, then the global merchant directory ..., then the classifier (Section 8.4), and finally Lainnya with a prompt to choose"); F11 ("Transfers to people are never categorized from personal names by the global model"); API `predictCategory`; GAP-007.
- **Depends on:** T-P1-026, T-P1-030, T-P1-031, T-P1-076.
- **Status:** todo
- **Goal:** The keypad shows a predicted category in F11's order, with the steps that do not exist yet behind interfaces.
- **Acceptance criteria:**
  - `POST /v1/categories/predict` (`idem: none`, `sensitive`) returns category, source and confidence in F11's order: user rules (an interface with no rules until S-P2-05), the user's history with that merchant, the global merchant directory (empty until GAP-007 names its source), the `CategoryClassifier` interface with the fixture mock (GAP-007), then Lainnya.
  - Transfers to people never reach the directory or the classifier (test).
  - The mobile and web keypads show the prediction.
- **Verification:** api suites; contract gate; `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`; `pnpm verify:affected`.
- **Notes:** Low-confidence predictions staying in the Review Inbox is S-P2-04.

### T-P1-080 · Mobile and web category and tag management (M)

- **Slice:** S-P1-08 · **Size:** M
- **Spec:** F11 categories and tags.
- **Depends on:** T-P1-030, T-P1-031, T-P1-076, T-P1-078.
- **Status:** todo
- **Goal:** Manage categories and tags on both clients.
- **Acceptance criteria:**
  - Add, rename, re-icon, recolour, reparent, reorder and archive categories; system categories never appear in pickers.
  - Tag input with suggestions in the keypad; the transaction detail reuses it (T-P1-071, T-P1-074).
  - E2E on mobile and web.
- **Notes:** Recategorizing from the detail is in T-P1-071 and T-P1-074, after the `PATCH` route (T-P1-067).
- **Verification:** `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`; `pnpm verify:affected`.

---

## S-P1-09 First-run flow

### T-P1-081 · First-run state API and step analytics (S)

- **Slice:** S-P1-09 · **Size:** S
- **Spec:** F9 first-run flow ("resumable, skippable where it makes sense, each step measured"; step 4 goal choice "which orders the next steps"); API `saveOnboardingState`; ADR-047; M-065.
- **Depends on:** T-P1-011, S-P0-09.
- **Status:** todo
- **Goal:** Server-side, resumable first-run state with one catalogued analytics event per step.
- **Acceptance criteria:**
  - `PUT /v1/me/onboarding` replaces `OnboardingState` whole, without `If-Match` and without changing the profile version; `goalChoice` is stored in `profiles.goal_choice`.
  - A pure function in `packages/domain` orders the remaining steps from the goal choice, using an order held in remote config.
  - Each step's completion or skip emits one catalogued event with enum and bounded-duration properties only.
  - Closing the app mid-flow resumes at the first pending step on any device.
- **Verification:** api suites; contract gate; `pnpm turbo run test --filter=@finly/domain --filter=@finly/validation`; `pnpm turbo run test:scrub`; `pnpm verify:affected`.
- **Notes:** MISSING REQUIREMENT, to be added to OPEN_QUESTIONS.md under the next free GAP id. F9 says the goal choice "orders the next steps" and that steps are "skippable where it makes sense" but gives neither. Options: **A.** "Catat keuangan otomatis": accounts, capture setup, notifications, then contacts or circle; "Split bill bareng teman": contacts or circle, accounts, notifications, then capture setup; both: the numbered order. Skippable: photo, biometrics offer, goal (then treated as both), accounts and notifications; required: language (defaults to Bahasa Indonesia), sign-in, display name and username (F9 step 2 marks only the photo optional) and the PIN (every step-up path needs it, ADR-023). **B.** The numbered order for every choice, with steps unrelated to the choice skippable. Recommendation: A, applied as the remote-config default until product answers.

### T-P1-082 · Mobile first run: language, sign-in, profile, app lock and goal (M)

- **Slice:** S-P1-09 · **Size:** M
- **Spec:** F9 steps 1 to 4 ("Language, then sign-in"; profile; "App lock: a 6-digit PIN, then an offer to enable biometrics"; "Goal choice ("Catat keuangan otomatis", "Split bill bareng teman", or both)").
- **Depends on:** T-P1-016, T-P1-017, T-P1-043, T-P1-044, T-P1-081.
- **Status:** todo
- **Goal:** The first four steps on mobile, resumable and measured.
- **Acceptance criteria:**
  - Step 1: a language choice (Bahasa Indonesia by default, English) before sign-in, kept locally and then saved to `profiles.locale`; then sign-in.
  - Step 2 reuses the profile screen; step 3 the PIN setup and the biometrics offer; step 4 offers "Catat keuangan otomatis", "Split bill bareng teman", or both.
  - Required and skippable steps follow T-P1-081; every step saves state and emits its event; back navigation and resume work.
  - Mobile E2E on Android and iOS completes steps 1 to 4 with a DEMO number; a screen-reader pass is recorded.
- **Verification:** `pnpm --filter @finly/mobile test:e2e`; `pnpm verify:affected`.

### T-P1-083 · Mobile first run: accounts and notification permission (M)

- **Slice:** S-P1-09 · **Size:** M
- **Spec:** F9 step 5 ("Accounts: pick banks and e-wallets from the registry, with an optional current balance."); F9 step 7 ("Notification permission, requested in context after a screen that explains the benefit."); API `setPushToken`, `removePushToken`; ADR-040, ADR-041; fact MOB-20.
- **Depends on:** T-P1-021, T-P1-029, T-P1-082.
- **Status:** todo
- **Goal:** Steps 5 and 7 on mobile, with the native push token registered for later sending.
- **Acceptance criteria:**
  - Step 5: multi-select from the registry (neutral monograms; `unverified` rows usable), with an optional current balance per account posted as its opening balance.
  - Step 7: an explanation screen, then the OS permission request through `expo-notifications`; the native FCM or APNs token is registered with `PUT /v1/devices/{deviceId}/push-token` and removed on sign-out (ADR-041, fact MOB-20). Sending starts in S-P4-03.
  - Steps 6 and 8 are skipped until S-P2-06, S-P3-08 and S-P4-07 add them.
  - The push-token routes have `test:authz` rows; `check:android-manifest` passes.
  - Mobile E2E: finish the first run with two DEMO accounts and see their balances.
- **Verification:** api suites; contract gate; `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/mobile check:android-manifest`; `pnpm verify:affected`.

### T-P1-084 · Web first run (M)

- **Slice:** S-P1-09 · **Size:** M
- **Spec:** F9 first-run flow; §3.4.
- **Depends on:** T-P1-018, T-P1-031, T-P1-049, T-P1-081, T-P1-086.
- **Status:** todo
- **Goal:** New users who start on the web get the same resumable first run.
- **Acceptance criteria:**
  - Steps: language, sign-in, profile, PIN (used for step-up on the web), goal and accounts; the notification step waits for web push (S-P4-03).
  - State is shared with mobile, so a flow started on one resumes on the other.
  - Web E2E completes the flow with a DEMO email.
- **Verification:** `pnpm --filter @finly/web test:e2e`; `pnpm verify:affected`.

### T-P1-085 · Age step in the first run (S)

- **Slice:** S-P1-09 · **Size:** S
- **Spec:** F9 ("Minimum age 18 by default (Section 11)"); GAP-034; fact LEG-04.
- **Depends on:** T-P1-019, T-P1-082, T-P1-084.
- **Status:** blocked by GAP-034
- **Goal:** Add the age step that GAP-034 chooses to the mobile and web first run.
- **Acceptance criteria:**
  - The step appears before the profile step on both clients, uses T-P1-019's check, and a refused person ends signed out with a localized explanation and nothing stored beyond what the answer allows.
  - E2E on mobile and web for an accepted and a refused case.
- **Verification:** `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`.

---

## Checkpoint P1

### T-P1-999 · Checkpoint (S)

- **Slice:** Checkpoint P1 · **Size:** S
- **Spec:** `tasks/plan.md` Checkpoint P1; F9, F10 and F11 acceptance criteria; THREAT_MODEL 8.3 and 8.8 (P1 row).
- **Depends on:** every task above that is not blocked (T-P1-001 to T-P1-084, T-P1-086 and T-P1-087, except T-P1-019, T-P1-046, T-P1-057 and T-P1-064).
- **Status:** todo
- **Goal:** Demonstrate and verify the phase, then record the result before P2 starts.
- **Acceptance criteria:**
  1. Sign in with the mock phone OTP on Android and iOS and with email OTP on the web; finish the first-run flow; set a PIN and enable biometrics on a physical device.
  2. Create a DEMO bank account and e-wallet with opening balances; record expenses in airplane mode, reconnect, and see each exactly once on the phone and on the web.
  3. A top-up between own accounts does not count as spending; a refund and its purchase net to zero in the category total.
  4. A guarded action (phone change, device approval) returns `403 recent_auth_required` without step-up and succeeds after it; after a phone change, the guarded payment-method and export routes (fixture routes until S-P5-05 and S-P6-02) return `423 security_locked` for 24 hours (fake clock).
  5. The integration suite covers OTP limits, PIN lockouts, step-up expiry and nonce reuse, and the 24-hour lock (THREAT_MODEL 8.3); property tests show balances equal the sum of posted lines on random ledgers; RLS tests show no cross-user reads.
  6. Every blocked task (T-P1-019, T-P1-046, T-P1-057, T-P1-064, T-P1-085) is listed in `tasks/todo.md` with its GAP id, and the new first-run MISSING REQUIREMENT (T-P1-081) is in OPEN_QUESTIONS.md.
  7. `docs/PROGRESS.md` records the date, the commands run, their results and who approved the checkpoint.
- **Verification:**
  ```text
  pnpm verify
  pnpm --filter @finly/db db:check
  pnpm --filter @finly/db test:invariants
  pnpm --filter @finly/db test:rls
  pnpm turbo run test --filter=@finly/domain --filter=@finly/backend
  pnpm --filter @finly/api test:integration
  pnpm --filter @finly/api test:authz
  pnpm --filter @finly/api openapi:emit
  pnpm --filter @finly/api openapi:validate
  pnpm --filter @finly/api-client generate && git diff --exit-code packages/api-client
  pnpm turbo run test:scrub
  pnpm --filter @finly/mobile check:android-manifest
  pnpm --filter @finly/web test:e2e
  pnpm --filter @finly/mobile test:e2e
  eas build --profile development --platform android
  eas build --profile development --platform ios
  ```
