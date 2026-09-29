# P7 tasks: remaining scope at available depth

Status: Draft for approval (2026-09-28)

**Scope.** This file breaks phase P7 of [tasks/plan.md](../plan.md) into S and M tasks. It plans F16 to F21 only to the depth of their one-line scope in §2 and their cross-references elsewhere: DataExportJob and DeletionRequest in §5 with the F9 step-up and 24-hour lock (F19); Notification and NotificationPreference in §5, quiet hours in F4 and push preview privacy in F2 (F17); e-statement import in F1 and CSV export in F14 (F18); receivable and payable subtypes in §5 (F16); the admin console in §4 and F1 (F20); guests in F3, F4 and F6 (F21). The detail of F16 to F21 is missing from `docs/SPEC.md` (GAP-012 to GAP-017), and so is §11 (GAP-008), which leaves the retention of consent, audit and PDP records to counsel (GAP-035). Account deletion and export are required by both stores, so they are built now on the GAP-015 option B default. Every other task that needs missing text is marked blocked with its gap and is re-planned when the gap closes.

## Phase goal

Deliver F16 to F21 as far as the available text allows, with the store-mandated privacy functions complete. The phase ends with T-P7-999, which demonstrates Checkpoint P7 of plan.md.

## How to read

- Every task also meets the definition of done in plan.md section 2: `pnpm verify:affected`, the gates for everything it touches, one PR of about 300 changed lines, and updates to `docs/PROGRESS.md`, this file and `tasks/todo.md`. The Verification field lists only the task's own commands.
- "todo (GAP-015 option B)" means the task proceeds now on that default. When the gap closes, the task marked blocked for it reconciles the work.
- "blocked (GAP-NNN)" means the task needs that answer. Its acceptance criteria describe the recommended option, are rewritten when the answer arrives, and the task is split again if it grows beyond M.

## Slices

| Slice | Title | Features | Depends on | Blocked by | Tasks | Unblocked now |
|---|---|---|---|---|---|---|
| S-P7-01 | Privacy Center: export, deletion and consent withdrawal | F19, §5 DataExportJob and DeletionRequest | S-P6-01, S-P6-02 | GAP-015 (built on option B) | T-P7-001 to T-P7-017 | T-P7-001 to T-P7-014 |
| S-P7-02 | Settings and help | F19 settings and help | S-P7-01 | GAP-015 | T-P7-018 to T-P7-020 | T-P7-018 |
| S-P7-03 | Notification preferences and quiet hours | F17, §5 NotificationPreference, F4 quiet hours, F2 push previews | S-P4-03 | GAP-013, GAP-061 (and GAP-019 for previews) | T-P7-021 to T-P7-024 | none |
| S-P7-04 | Search | F18 search, import and export remainder | S-P6-01 | GAP-014 | T-P7-025 to T-P7-027 | none |
| S-P7-05 | Personal debts | F16, §5 receivable and payable subtypes | S-P5-06 | GAP-012, GAP-066 | T-P7-028 to T-P7-032 | none |
| S-P7-06 | Admin: PDP requests, support access and takedown SLAs | F20 | S-P7-01, S-P4-05 | GAP-016 (ADR-051 meanwhile) | T-P7-033 to T-P7-041 | T-P7-033 to T-P7-040 |
| S-P7-07 | Guest actions beyond viewing | F21 | S-P5-12 | GAP-017 | T-P7-042 to T-P7-047 | none |

## Design changes this phase makes

Each change is recorded in the named document in the same PR as its task.

| Change | Task | Recorded in |
|---|---|---|
| Privacy export archive is gzip-compressed JSON Lines written with `node:zlib` | T-P7-002 | New ADR |
| `deletion_requests.steps` gains `references_pseudonymized`; `settlements` gains `party_deleted_at`; user references that are NOT NULL today may be NULL only with a pseudonymization marker | T-P7-008 | DATA_MODEL 1.7, 3.6, 3.8 |
| The I-4, append-only and `bills_delete_draft_only_check` triggers accept the deletion job's pseudonymizing updates and deletes while that user's request is `running` | T-P7-008 | New ADR amending ADR-058; DATA_MODEL section 4 |
| Obligations with a deleted party stay paired with the other user's pseudonymized counterparty in the nightly obligations-versus-ledger check | T-P7-009 | DATA_MODEL section 4 |
| An owner-recorded settlement of a personal debt goes straight to `confirmed` | T-P7-030 (blocked) | DATA_MODEL 3.9, with GAP-012 |
| An owner rule for files a guest uploads (`attachments.owner_user_id` is NOT NULL) | T-P7-043 (blocked) | DATA_MODEL 3.8, with GAP-017 |

## Order of the unblocked work

```mermaid
flowchart LR
  T001["T-P7-001 registry"] --> T002["T-P7-002 export builder"] --> T003["T-P7-003 export job"]
  T003 --> T004["T-P7-004 mobile Privacy Center"]
  T003 --> T005["T-P7-005 web Privacy Center"]
  T001 --> T008["T-P7-008 schema for pseudonymization"]
  T006["T-P7-006 deletion API"] --> T007["T-P7-007 job, Apple, objects"]
  T007 --> T009["T-P7-009 pseudonymize"]
  T008 --> T009 --> T010["T-P7-010 hard delete, shred"]
  T010 --> T011["T-P7-011 delete in app"]
  T010 --> T012["T-P7-012 delete on web"]
  T004 --> T011
  T005 --> T012
  T013["T-P7-013 consent withdrawal"] --> T014["T-P7-014 consent screens"]
  T004 --> T014
  T005 --> T014
  T004 --> T018["T-P7-018 settings hub"]
  T005 --> T018
  T033["T-P7-033 PDP API"] --> T034["T-P7-034 PDP screens"]
  T004 --> T034
  T033 --> T035["T-P7-035 admin PDP queue"] --> T036["T-P7-036 due alerts"]
  T037["T-P7-037 staff access"] --> T038["T-P7-038 support view"]
  T037 --> T040["T-P7-040 audit review"]
  T010 --> T039["T-P7-039 deletion status"]
```

## S-P7-01 Privacy Center: export, deletion and consent withdrawal

### T-P7-001 · Personal data registry for export and deletion (M)

- **Slice:** S-P7-01
- **Features:** F19 data export and account deletion; §5 DataExportJob, DeletionRequest; DATA_MODEL 1.7, 1.10; API 5.3 (export row); GAP-015 option B.
- **Depends on:** S-P6-02
- **Goal:** One typed registry in `packages/backend` states, for every table and every user reference, what the privacy export includes and what account deletion does, so neither can silently miss or leak a table.
- **Acceptance criteria:**
  - Every table in `packages/db` has an export rule: `include` with a column allowlist and a row filter, or `exclude` with a reason (`secret`, `internal`, `other_user_data`, `retention_bound`).
  - Every column that references `users`, or a row deleted with the user, has a deletion rule: `delete_with_owner`, `pseudonymize` (set NULL plus `party_deleted_at` or `pseudonymized_at`), `delete_row` (for example grants to the deleted user), or `keep` with a reason (`deletion_requests.user_id`; ids in `audit_logs`, retention per GAP-035). Columns without a foreign key, such as `audit_logs.subject_user_id`, are included.
  - A schema test introspects the migrated database and fails when a table or such a column has no rule, so a later table cannot ship without one.
  - Provisional export content under GAP-015 option B: rows the user owns (RLS `own`), the user's side of `party` rows, bills they created or joined with only their own share, messages and insight cards they wrote, consent records and notifications.
  - Always excluded, for security: PIN verifiers, OTP codes and destinations, refresh-token and guest-token hashes, step-up secrets, wrapped data keys, Apple refresh tokens, stored idempotency responses, and other users' payment-method details, amounts, shares and messages.
  - Provisionally excluded until GAP-015 is answered: raw capture payloads (already retention-bound, M-047) and other participants' shares on bills the user created.
- **Verification:** `pnpm --filter @finly/db db:migrate`; `pnpm turbo run test --filter=@finly/backend`
- **Status:** todo (GAP-015 option B; final contents in T-P7-016)
- **Notes:** M-087, M-019, ADR-053, ADR-013. The registry drives T-P7-002 and T-P7-008 to T-P7-010.

### T-P7-002 · Privacy export builder (M)

- **Slice:** S-P7-01
- **Features:** F19 export; UU PDP access and portability (fact LEG-01); API 1.10, 5.3, 5.4; ADR-013.
- **Depends on:** T-P7-001, S-P5-13
- **Goal:** Build a streamed, machine-readable archive of one user's records from the registry, decrypting only fields that belong to that user.
- **Acceptance criteria:**
  - The archive is gzip-compressed JSON Lines (one record per line with its entity type and schema version), written with `node:zlib` and no new dependency; the format is recorded as a new ADR.
  - Rows are read page by page under the user's RLS context with the registry's row filters on top, and written to a stream; a test shows the builder holds at most one page in memory.
  - Money is `{ amountMinor, currency }` with string digits and instants are RFC 3339 UTC (API 1.10).
  - Only values encrypted under the user's own data key are decrypted (own payment-method numbers and holder names, own phone and email identities). Nothing encrypted under another user's key is ever decrypted.
  - Authorization test (API 5.4): for a user who is a grantee of another user's method through each grant type (`all_friends`, `circle`, `user`, `bill`), the archive contains no field of the revealed payment-method schema and no account number, holder name or amount of another user; sentinel strings from the fixtures never appear.
  - Round trip: parsing a DEMO user's archive with the export zod schemas gives the same row counts per entity as the database.
  - Logs and traces of the builder carry ids and counts only.
- **Verification:** `pnpm turbo run test --filter=@finly/backend`; `pnpm --filter @finly/api test:authz`; `pnpm turbo run test:scrub`
- **Status:** todo (GAP-015 option B)
- **Notes:** M-087, M-019, M-064. Decrypted values exist only in the stream, never in job payloads, Valkey, logs or error bodies (M-047, M-022).

### T-P7-003 · Privacy export job, API and download (M)

- **Slice:** S-P7-01
- **Features:** F19 export; F9 step-up and 24-hour lock; §5 DataExportJob; API 1.3, 2.3.6, 3.3; DATA_MODEL 1.11, 3.9; ADR-061.
- **Depends on:** T-P7-002, S-P6-02, S-P4-03
- **Goal:** A user requests a privacy export through the existing `data_export_jobs` path and downloads it through a guarded, short-lived signed URL.
- **Acceptance criteria:**
  - `POST /v1/data-exports` accepts `kind: privacy_export` on the S-P6-02 route: without a live reauth grant it returns `403 recent_auth_required`, from a device pending approval `403 device_not_trusted` (M-007), under a `data_export` SecurityLock `423 security_locked` with `lockedUntil`; `Idempotency-Key` is required (ADR-060); success returns `202` with the job.
  - At most one `privacy_export` job per user runs at a time; other per-user limits live in remote config (engineering default, M-077).
  - `exports-build` streams the archive to the private exports bucket (SSE-KMS) as an `export_file` attachment, moves the job `requested` → `running` → `ready`, or `failed` with an `error_code`, by compare-and-set, sets `expires_at` 7 days after ready, creates a `security` notification with the neutral provider text of API 4.2, and emits `data_export_job.updated`. Re-dispatching the same outbox event produces one file.
  - `GET /v1/data-exports/{exportId}/download-url` needs a live grant and no lock for both kinds, returns a short-lived signed URL with `Cache-Control: no-store`, sets `downloaded_at` and writes an `audit_logs` row with ids only.
  - `retention-purge` deletes the file and marks the job `expired` after `expires_at` (time-travel test).
  - Fake-clock integration tests cover every refusal above, success 24 hours after a phone change, and expiry. `test:authz` rows for the new kind: the owner only; other users get `404`; guest, capture and staff credentials are refused.
  - `db:seed` adds a DEMO user with a ready export.
- **Verification:** `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; `pnpm turbo run test --filter=@finly/worker`; `pnpm turbo run test:scrub`; `pnpm --filter @finly/api openapi:emit`; `pnpm --filter @finly/api openapi:validate`; `pnpm --filter @finly/api-client generate && git diff --exit-code packages/api-client`
- **Status:** todo (GAP-015 option B)
- **Notes:** M-009, M-011, M-027, M-063, M-087, ADR-019.

### T-P7-004 · Privacy Center and export on mobile (M)

- **Slice:** S-P7-01
- **Features:** F19 Privacy Center; F9 step-up; §1 Privacy first.
- **Depends on:** T-P7-003, S-P1-04
- **Goal:** A Privacy Center on Android and iOS where the user requests an export after PIN or biometric step-up, follows its status and saves the file.
- **Acceptance criteria:**
  - The Privacy Center (its Bahasa Indonesia label is new copy for product review) opens from the profile screen until the settings hub links it (T-P7-018). It has entries for export, consents (T-P7-014), PDP requests (T-P7-034) and account deletion (T-P7-011).
  - Requesting an export runs step-up first, then shows the job status live (realtime hint, then refetch). `423` shows the lock's end time from `lockedUntil`; `403 recent_auth_required` prompts step-up again.
  - A ready export is saved or shared through the platform's system interface (library chosen and justified in the task; unverified). The signed URL is never logged or persisted.
  - Copy is in the `id` catalog with `en` translations; screens have screen-reader labels and follow system font scaling.
  - Mobile E2E: on a DEMO account, request an export, see it become ready with the local worker and save it; the locked case with a fake clock.
- **Verification:** `pnpm --filter @finly/mobile test:e2e`
- **Status:** todo
- **Notes:** M-009, M-011, ADR-023, ADR-050.

### T-P7-005 · Privacy Center and export on the web (M)

- **Slice:** S-P7-01
- **Features:** F19 Privacy Center; F9 step-up; §3.4 web app.
- **Depends on:** T-P7-003, S-P1-04
- **Goal:** The same Privacy Center and export flow in the web app.
- **Acceptance criteria:**
  - Step-up uses the PIN (API 1.3); status updates live; a ready export downloads through the signed URL in the browser.
  - Responses are `no-store` and the service worker never caches the export or its URL (M-090).
  - Keyboard navigable, usable from 360 px to 1440 px, copy in `id` and `en`.
  - Web E2E: request, ready, download; the locked case.
- **Verification:** `pnpm --filter @finly/web test:e2e`
- **Status:** todo
- **Notes:** M-009, M-011, M-090, ADR-049.

### T-P7-006 · Account deletion request API (M)

- **Slice:** S-P7-01
- **Features:** F19 account deletion; F9 (step-up before deleting the account); §5 DeletionRequest; API 1.3, 2.3.6; DATA_MODEL 3.8, 3.9; facts ios-05-guideline-4-8, android-12-play-prominent-disclosure; GAP-015 option B.
- **Depends on:** S-P1-05, S-P0-07, S-P4-01
- **Goal:** Accept a deletion request from the app or the web after step-up, schedule it at once under GAP-015 option B, and end the account's access immediately.
- **Acceptance criteria:**
  - `POST /v1/deletion-requests` with `{ confirm: true, requestedVia: app|web }` returns `403 recent_auth_required` without a live grant and `403 device_not_trusted` from a pending device; no SecurityLock scope applies (API 1.3); `Idempotency-Key` is required.
  - One transaction inserts the request (`requested` → `scheduled`, `scheduled_for_at` equal to the request time), sets `users.status = 'deletion_scheduled'`, revokes every session with `account_deleted`, removes push tokens and web push subscriptions, writes `audit_logs` and the outbox event `deletion_request.scheduled`. Sockets of those sessions disconnect with `session_revoked`.
  - A second request while one is open returns the open one (unique partial key); `GET /v1/deletion-requests/current` returns it.
  - OTP sign-in to an account in `deletion_scheduled` creates no session and gives the same response shape as any sign-in start (M-005). After completion the same phone number or email can register a new, empty account.
  - `deletion-run` is enqueued with a delay until `scheduled_for_at`, and a daily sweep re-enqueues due requests (ARCHITECTURE 1.3).
  - The transition trigger rejects every pair outside DATA_MODEL 3.9. `test:authz` rows: the owner only; staff, guest and capture credentials are refused.
- **Verification:** `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; `pnpm --filter @finly/db test:rls`; `pnpm --filter @finly/api openapi:emit`; `pnpm --filter @finly/api openapi:validate`; `pnpm --filter @finly/api-client generate && git diff --exit-code packages/api-client`
- **Status:** todo (GAP-015 option B: no grace period; T-P7-015 adds one if product chooses it)
- **Notes:** M-087, M-005, M-006, M-007, M-009. Both stores require deletion (facts ios-05-guideline-4-8, android-12-play-prominent-disclosure), so it is not behind a flag.

### T-P7-007 · Deletion job: steps, Apple token revocation and stored objects (M)

- **Slice:** S-P7-01
- **Features:** F19; DATA_MODEL 3.8 `steps`, 3.9; ADR-053, ADR-055; fact ios-05-guideline-4-8 ("Apps that support Sign in with Apple should use the Sign in with Apple REST API to revoke user tokens").
- **Depends on:** T-P7-006, S-P1-06
- **Goal:** Deletion runs as a resumable job whose first steps revoke Sign in with Apple tokens and delete every stored object of the user.
- **Acceptance criteria:**
  - `deletion-run` moves the request `scheduled` → `running` by compare-and-set. Each step sets its flag in `steps` and is skipped when the flag is already set; an error moves the request to `failed` with a `failure_code`, and the job retries with backoff (`failed` → `running`). A test injects a failure at each step and shows the retry resumes without repeating finished steps.
  - Step `apple_revoked` decrypts `apple_refresh_token_enc` for each Apple identity and calls an `AppleTokenRevoker` interface. The mock records calls. The real adapter's endpoint and parameters are not in VERIFIED_FACTS (unverified), so it stays behind `auth.apple` and is confirmed from Apple's documentation before that flag is enabled in staging. Test: exactly one revocation per Apple identity, even across retries.
  - Step `objects_deleted` deletes every object the registry assigns to the user (attachments of every purpose, raw capture objects, export files); a test against the local S3-compatible store finds none left.
  - Job payloads and logs carry the request id and step names only.
- **Verification:** `pnpm turbo run test --filter=@finly/worker`; `pnpm --filter @finly/api test:integration`; `pnpm turbo run test:scrub`
- **Status:** todo
- **Notes:** M-014, M-047, M-087, ADR-056 (the mock refuses to start in production). Receipt images of shared bills follow the registry's provisional rule and are revisited in T-P7-017.

### T-P7-008 · Schema and trigger changes for pseudonymization (M)

- **Slice:** S-P7-01
- **Features:** F19; DATA_MODEL 1.2, 1.7, section 4 (deletion exception); ADR-058; GAP-015 option B.
- **Depends on:** T-P7-001
- **Goal:** Make every `pseudonymize` and `delete_with_owner` rule of the registry possible without weakening the ledger and append-only protections for any other purpose.
- **Acceptance criteria:**
  - Expand migrations let each pseudonymized reference that is NOT NULL today (for example `settlements.creditor_user_id`, `debt_simplifications.applied_by_user_id`, `circle_challenges.created_by_user_id`) become NULL, with a CHECK that it is NULL only when the row's marker is set; `settlements` gains `party_deleted_at`.
  - The I-4 trigger and the append-only triggers allow one extra change: setting a user reference (for example `journal_entries.created_by_user_id`, `bill_events.actor_user_id`, `bill_versions.created_by_user_id`) to NULL together with its marker, by `finly_worker`, while that user's `deletion_requests` row is `running`. Money columns, other columns and other roles still raise.
  - `bills_delete_draft_only_check` also allows `finly_worker` to delete a bill while its creator's deletion request is `running`.
  - `deletion_requests.steps` gains the flag `references_pseudonymized`. DATA_MODEL 1.7, 3.6, 3.8 and section 4 are updated, and a new ADR amends ADR-058.
  - `test:invariants` covers each allowed change and a rejected neighbour on every table touched; `test:rls` runs as all five roles.
- **Verification:** `pnpm --filter @finly/db db:generate`; `pnpm --filter @finly/db db:check`; `pnpm --filter @finly/db test:invariants`; `pnpm --filter @finly/db test:rls`
- **Status:** todo
- **Notes:** M-028, M-033, M-018. Expand-only migrations (DATA_MODEL 7.1).

### T-P7-009 · Pseudonymize the user in other users' records (M)

- **Slice:** S-P7-01
- **Features:** F19; GAP-015 option B ("pseudonymized counterparty snapshots on other users' ledgers"); DATA_MODEL 1.7, 3.5 `counterparties`, section 4; F7 and F10 acceptance.
- **Depends on:** T-P7-007, T-P7-008
- **Goal:** Remove the deleted user's identity from every shared record while other users' books, balances and obligations stay exactly as they were.
- **Acceptance criteria:**
  - Step `references_pseudonymized` applies every `pseudonymize` and `delete_row` rule of the registry, switching `app.user_id` per affected owner (ADR-012). It posts no journal entry.
  - The deleted user's display name is replaced by a neutral localized label (draft wording for product review) in `counterparties.name_snapshot`, `bill_participants.display_name_snapshot` and inside `bill_versions.snapshot`; `counterparties.linked_user_id` becomes NULL with `pseudonymized_at`.
  - Shared objects stay for the others: circles with other members keep working with their admins (ownership waits for T-P7-017), and published bills with other Finly users keep their data with the creator pseudonymized.
  - Every changed shared object gets `change_feed` rows for the other members and a realtime hint, so their devices pull the new state (ADR-059).
  - An action on an obligation whose other party was deleted returns `409 invalid_state` until T-P7-017. The nightly obligations-versus-ledger check still pairs each such obligation with the other user's pseudonymized counterparty (mechanism chosen here, for example a per-owner pseudonym, and recorded in DATA_MODEL section 4) and reports it as a known state, not an alert.
  - Property test on random worlds (users, circles, single- and multi-payer bills, guests, settlements, simplifications): after one user is pseudonymized, every other user's entries still balance (I-1), every account balance and daily aggregate is unchanged (I-6, I-7), circle balances equal open obligations (F7), and no row outside the deleted user's own rows holds their user id.
- **Verification:** `pnpm turbo run test --filter=@finly/backend --filter=@finly/worker`; `pnpm --filter @finly/db test:invariants`; `pnpm --filter @finly/api test:integration`
- **Status:** todo (GAP-015 option B)
- **Notes:** M-028, M-087, ADR-008, ADR-035. Money correctness: this step never touches `journal_lines` or `ledger_daily_aggregates`.

### T-P7-010 · Hard delete, crypto-shredding and the deletion log (M)

- **Slice:** S-P7-01
- **Features:** F19; ADR-013 (crypto-shredding), ADR-053, ADR-058; DATA_MODEL 1.7, section 4, 7.3.
- **Depends on:** T-P7-009
- **Goal:** Finish deletion: remove the user's own rows, destroy their data key and record the completion outside the database for restore replay.
- **Acceptance criteria:**
  - Step `rows_deleted` deletes every `delete_with_owner` row, as `finly_worker` under the running request, in an order derived from the foreign-key graph rather than a hand-kept list. Bills whose only Finly user was the deleted user are deleted with their guest participants and guest tokens. The same DELETE as `finly_app`, or as `finly_worker` without a running request, raises.
  - Step `data_key_destroyed` deletes the user's `data_keys` rows; afterwards the crypto service cannot decrypt any ciphertext captured from the user's rows before deletion (mock KMS test).
  - Step `deletion_log_written` appends the user id and completion time through a `DeletionLogWriter` interface (local S3 mock; the protection mechanism is chosen in S-P8-01). The request becomes `completed` and keeps only the user id, times and step flags.
  - After completion a test queries every table: no row holds the user id except `deletion_requests` and the ids in `audit_logs`.
  - `db:seed` adds a DEMO user prepared for deletion (circles, bills, obligations, messages, an Apple identity through the mock), and deleting it completes end to end on the local stack.
- **Verification:** `pnpm turbo run test --filter=@finly/worker`; `pnpm --filter @finly/db test:invariants`; `pnpm --filter @finly/db test:rls`; `pnpm --filter @finly/api test:integration`
- **Status:** todo
- **Notes:** M-074, M-085, M-086 (P8 restore replay reads the log), M-028.

### T-P7-011 · Account deletion in the app (M)

- **Slice:** S-P7-01
- **Features:** F19; F9; fact ios-05-guideline-4-8 (5.1.1(v) in-app deletion); fact android-12-play-prominent-disclosure; DATA_MODEL 6.1 (local wipe).
- **Depends on:** T-P7-010, T-P7-004
- **Goal:** A user deletes their account from the Privacy Center on Android and iOS, and nothing of it remains on the phone.
- **Acceptance criteria:**
  - The flow explains what deletion does (wording for product review under GAP-015), runs step-up, asks for explicit confirmation and sends the request online only; offline it shows an error and changes nothing.
  - On `202` the app wipes the SQLCipher database and its key, every `expo-secure-store` item, the Android capture queue through the `notification-capture` module and the App Group inbox files, stops the listener, then shows the signed-out screen.
  - Mobile E2E on Android and iOS: delete a DEMO account, see the request complete with the local worker, and sign in again with the same number to a fresh first-run flow.
  - An Android instrumentation test shows no capture-queue file remains after deletion.
- **Verification:** `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/mobile test:android`; `pnpm --filter @finly/mobile test:ios`
- **Status:** todo
- **Notes:** M-087, M-068, M-039.

### T-P7-012 · Account deletion on the web (S)

- **Slice:** S-P7-01
- **Features:** F19; fact android-12-play-prominent-disclosure (deletion "from within your app and outside of your app (for example, by visiting your website)"); ADR-053.
- **Depends on:** T-P7-010, T-P7-005
- **Goal:** A public web path where a user signs in and deletes their account without the app.
- **Acceptance criteria:**
  - A stable public path in `apps/web` leads to sign-in, then the same explanation, PIN step-up and confirmation, and sends `requestedVia: web`.
  - After `202` the web app drops the in-memory token and the refresh cookie and shows a signed-out confirmation; the pages are `noindex` and `no-store`.
  - Web E2E: a DEMO user signs in with a method the web offers and deletes the account.
  - The path works on the dev domain; the production URL waits for GAP-044 and is recorded for the Play Data safety form (S-P8-05).
- **Verification:** `pnpm --filter @finly/web test:e2e`
- **Status:** todo
- **Notes:** M-087, M-090.

### T-P7-013 · Consent withdrawal for every purpose (M)

- **Slice:** S-P7-01
- **Features:** F19 consent withdrawal; §5 ConsentRecord; F1.10; UU PDP withdrawal of consent (fact LEG-01); ARCHITECTURE 4.16; DATA_MODEL 3.1 `consent_records`.
- **Depends on:** S-P2-07, S-P2-02, S-P4-07
- **Goal:** Withdrawing any consent takes effect at once on the server and on every device of the user.
- **Acceptance criteria:**
  - `POST /v1/me/consents/{consentId}/withdraw` sets `withdrawn_at` once (trigger), runs the purpose's withdrawal handler, writes `change_feed` and a realtime hint, and returns the record. It needs no step-up, because withdrawal only reduces processing (API 2.3.1).
  - A handler registry keyed by the zod consent purposes has a completeness test: a purpose without a handler fails CI.
  - Handlers: `notification_capture` reuses S-P2-07 (listener stops, capture credential refused, raw payloads purged on the phone and the server); `sample_donation` deletes the user's pending samples, and samples already in the corpus are dropped by their consent reference at the next corpus build (provisional, confirmed under GAP-015); `contact_discovery` refuses further matching, with nothing stored to purge (ADR-044); `ai_fallback` refuses the fallback (M-050; it stays off under GAP-006); `analytics` tells clients to stop sending events (ADR-047).
  - An integration test per purpose; `pnpm conformance` still passes after a donor withdraws; an Android test shows the listener drops everything after withdrawal.
- **Verification:** `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; `pnpm conformance`; `pnpm --filter @finly/mobile test:android`
- **Status:** todo
- **Notes:** M-087, M-091, M-050, M-060, M-065.

### T-P7-014 · Consent screens in the Privacy Center (M)

- **Slice:** S-P7-01
- **Features:** F19; F1.10; §1 Privacy first.
- **Depends on:** T-P7-013, T-P7-004, T-P7-005
- **Goal:** On mobile and web the user sees every consent they gave, with its disclosure version and times, and can withdraw it.
- **Acceptance criteria:**
  - The list comes from `GET /v1/me/consents`; each purpose explains what withdrawal stops (wording for product review); withdrawal asks for confirmation.
  - On Android, withdrawing `notification_capture` updates the listener state and the Beranda capture status on the same screen visit.
  - Mobile and web E2E; screen-reader labels; `id` and `en` copy.
- **Verification:** `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`
- **Status:** todo
- **Notes:** M-091, M-087.

### T-P7-015 · Deletion grace period and cancellation (M)

- **Slice:** S-P7-01
- **Features:** F19; §5 DeletionRequest; DATA_MODEL 3.9 (`scheduled`, `cancelled`); API `cancelAccountDeletion`.
- **Depends on:** T-P7-010
- **Goal:** If product chooses a grace period, deletion waits for it and the user can cancel inside it.
- **Acceptance criteria:**
  - `scheduled_for_at` is the request time plus the chosen period; `deletion-run` waits for it; `POST /v1/deletion-requests/{requestId}/cancel` cancels inside it and returns `409 invalid_state` afterwards.
  - What the account can do during the period (sign-in, how other users see it) follows the answer, and notices go to every verified channel.
  - Fake-clock integration tests at the boundary; cancel E2E on mobile and web.
- **Verification:** `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`
- **Status:** blocked (GAP-015)
- **Notes:** Play says deactivation is not deletion (fact android-12-play-prominent-disclosure), so any period must end in deletion.

### T-P7-016 · Final export contents and format (S)

- **Slice:** S-P7-01
- **Features:** F19 export; §5 DataExportJob; UU PDP portability (fact LEG-01).
- **Depends on:** T-P7-003
- **Goal:** Align the registry's export rules and the archive format with the answer to GAP-015.
- **Acceptance criteria:**
  - The provisional exclusions (raw payloads, other participants' shares) are resolved, and the export ADR is confirmed or superseded.
  - The retention of export files changes only if the answer says so (DATA_MODEL 1.11).
  - The API 5.4 export authorization test still passes.
- **Verification:** `pnpm turbo run test --filter=@finly/backend`; `pnpm --filter @finly/api test:authz`
- **Status:** blocked (GAP-015)
- **Notes:** M-087, M-019.

### T-P7-017 · Shared records after a deletion (S)

- **Slice:** S-P7-01
- **Features:** F19; F4, F7, F8 (obligations, circles and bills shared with a deleted user).
- **Depends on:** T-P7-009
- **Goal:** Apply product's rules for what remaining users can do with records they shared with a deleted user.
- **Acceptance criteria:**
  - Settling, forgiving or cancelling an open obligation with a deleted party follows the answer and replaces the `409 invalid_state` default; any posting keeps every ledger balanced.
  - Circle ownership after the owner's deletion, bills created by a deleted user, receipt images of shared bills, and the neutral label wording follow the answer.
  - The reconciliation check and the T-P7-009 property test are updated.
- **Verification:** `pnpm turbo run test --filter=@finly/backend --filter=@finly/worker`; `pnpm --filter @finly/db test:invariants`
- **Status:** blocked (GAP-015)
- **Notes:** M-028. Any posting on these obligations touches only the remaining user's ledger, because the deleted user's ledger no longer exists.

## S-P7-02 Settings and help

### T-P7-018 · Settings hub over existing settings (S)

- **Slice:** S-P7-02
- **Features:** §2 F19 settings (scope line only); F2 privacy settings; F9; F1.10; ADR-010 (timezone change).
- **Depends on:** T-P7-004, T-P7-005, S-P2-07, S-P4-01
- **Goal:** One settings entry on mobile and web that links the settings built in earlier phases and the Privacy Center, without adding a setting.
- **Acceptance criteria:**
  - Links: profile; language and timezone (a timezone change still starts `aggregates-rebuild`, S-P6-01); privacy settings (F2); "Mode privasi" and app lock (F9); devices and sign-in identities (F9); capture channels and "Yang kami baca" (F1.10); the Privacy Center.
  - No new setting or stored field is introduced; mobile and web E2E open every entry and land on an existing screen.
  - Keyboard navigation on web, screen-reader labels, `id` and `en` copy.
- **Verification:** `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`
- **Status:** todo
- **Notes:** ADR-050.

### T-P7-019 · Remaining F19 settings (M)

- **Slice:** S-P7-02
- **Features:** §2 F19 settings.
- **Depends on:** T-P7-018
- **Goal:** Build the settings F19 lists once GAP-015 supplies them.
- **Acceptance criteria:**
  - Each setting is a field validated by zod in `packages/validation`, synced through `change_feed`, editable on mobile and web, with `id` and `en` copy and E2E coverage.
  - The task is split into S or M tasks when the list is known.
- **Verification:** `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`
- **Status:** blocked (GAP-015)
- **Notes:** None until the list exists.

### T-P7-020 · Help content (S)

- **Slice:** S-P7-02
- **Features:** §2 F19 help.
- **Depends on:** T-P7-018
- **Goal:** A help entry in the settings hub with the content GAP-015 supplies.
- **Acceptance criteria:**
  - Content is in the `id` catalog with `en` translations, delivered statically or through remote config as the answer implies.
  - Existing guides (per-OEM battery guides, email forwarding guides) are linked, not copied.
  - Mobile and web E2E open the help entry.
- **Verification:** `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`
- **Status:** blocked (GAP-015)
- **Notes:** None.

## S-P7-03 Notification preferences and quiet hours

### T-P7-021 · Push preview privacy setting (M)

- **Slice:** S-P7-03
- **Features:** F2 ("Push previews follow a privacy setting. Default: hide balances and insight numbers, show bill amounts"); F17; §5 NotificationPreference; API 4.1 to 4.3; ADR-041.
- **Depends on:** S-P4-03, T-P7-018
- **Goal:** Users choose how much a push preview shows, applied only in the device-rendered layer that GAP-019 option A allows.
- **Acceptance criteria:**
  - `GET` and `PUT /v1/notification-preferences` store `pushPreview` (`hide_all`, `hide_amounts`, `show_bill_amounts`; default `show_bill_amounts`). Category settings and quiet-hour fields are refused until T-P7-022 and T-P7-023.
  - The Android data-message handler and the iOS Notification Service Extension (flag `push.device_rendered_previews`) render each value as the API 4.2 table says. A pure renderer in a shared package has unit tests with PII fixtures: no value ever shows account numbers, holder names, balances, insight, recap or budget figures (API 4.3).
  - `test:scrub`: provider-visible payloads are identical for all three values (only `nid`, `cat` and neutral text).
  - The setting screen on mobile and web opens from the settings hub; E2E on both.
- **Verification:** `pnpm turbo run test:scrub`; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`
- **Status:** blocked (GAP-019)
- **Notes:** M-063, M-064. The iOS Notification Service Extension's fit is unverified and stays behind the flag (GAP-019 option A).

### T-P7-022 · Per-category and per-channel notification preferences (M)

- **Slice:** S-P7-03
- **Features:** F17; §5 NotificationPreference; DATA_MODEL 3.8 `notification_preferences.category_settings`.
- **Depends on:** S-P4-03, T-P7-018
- **Goal:** Users turn notification categories on or off per channel once GAP-013 names them.
- **Acceptance criteria:**
  - `category_settings` is validated by a zod schema of the answered categories and channels (today's `notifications.category` list is provisional).
  - `push-send` records `suppressed_by_preference` for suppressed pushes; whether the in-app item is still created follows the answer.
  - Integration tests per category and channel; `test:scrub`; mobile and web E2E.
- **Verification:** `pnpm --filter @finly/api test:integration`; `pnpm turbo run test --filter=@finly/worker`; `pnpm turbo run test:scrub`; `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`
- **Status:** blocked (GAP-013)
- **Notes:** M-063.

### T-P7-023 · Editable quiet hours and which pushes respect them (S)

- **Slice:** S-P7-03
- **Features:** F4 quiet hours 21:00 to 08:00; F12 budget alerts "respecting quiet hours"; F17; ADR-011.
- **Depends on:** T-P7-022
- **Goal:** Apply the answers on whether users can change quiet hours and which push categories respect them.
- **Acceptance criteria:**
  - If users may edit quiet hours, `quiet_hours_start` and `quiet_hours_end` are validated and applied in the user's timezone; otherwise they stay 21:00 to 08:00 (F4).
  - The categories that respect quiet hours follow the GAP-061 answer (P4 applies default A).
  - Fake-clock tests in Asia/Jakarta, Asia/Makassar and Asia/Jayapura, including a window that crosses midnight; a budget alert still fires once per threshold per period (F12).
- **Verification:** `pnpm turbo run test --filter=@finly/domain --filter=@finly/worker`; `pnpm --filter @finly/api test:integration`
- **Status:** blocked (GAP-013, GAP-061)
- **Notes:** M-057.

### T-P7-024 · Notification center retention, digests and badges (S)

- **Slice:** S-P7-03
- **Features:** F17; DATA_MODEL 1.11 (`notifications`: no automatic purge until GAP-013).
- **Depends on:** S-P4-03
- **Goal:** Extend the P4 notification center with the retention, digest and badge rules GAP-013 defines.
- **Acceptance criteria:**
  - Retention runs in `retention-purge` as answered; digests, if chosen, batch in `push-send` with neutral payloads; badge counts follow the answer on mobile and web, using the Badging API only on iOS 16.4 Home Screen web apps (fact ios-09-web-push).
  - Fake-clock tests for retention and digests; `test:scrub` for digest payloads.
- **Verification:** `pnpm turbo run test --filter=@finly/worker`; `pnpm turbo run test:scrub`; `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`
- **Status:** blocked (GAP-013)
- **Notes:** M-063.

## S-P7-04 Search

### T-P7-025 · Search API over the user's own records (M)

- **Slice:** S-P7-04
- **Features:** §2 F18 search; F10 filters; ADR-013 (encrypted fields support exact lookup only); API 2.3.6 `search`; GAP-014 option B.
- **Depends on:** S-P6-01
- **Goal:** Search the caller's own transactions and bills over fields that are not field-encrypted.
- **Acceptance criteria:**
  - `GET /v1/search` with `q` and `types` covers the caller's transactions and bills on description, note, merchant name, tags and bill title (option B unless answered otherwise); encrypted fields are never searched or partly matched.
  - The index approach is chosen and recorded as an ADR; any PostgreSQL extension it needs is unverified on RDS in ap-southeast-3 until confirmed as in the P0 cloud spike.
  - Cursor pagination (API 1.6); the query text is never logged (`test:scrub`); per-user rate limit.
  - `test:authz` and `test:rls`: another user's records never match. The route stays behind a default-off flag until this task ships (API 1.12).
- **Verification:** `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; `pnpm --filter @finly/db test:rls`; `pnpm turbo run test:scrub`
- **Status:** blocked (GAP-014)
- **Notes:** M-017, M-018, M-064.

### T-P7-026 · Search screens on mobile and web (M)

- **Slice:** S-P7-04
- **Features:** §2 F18 search; F10 list and detail.
- **Depends on:** T-P7-025
- **Goal:** Search from the transaction list and bills on both clients.
- **Acceptance criteria:**
  - Results open the transaction or bill detail; offline behaviour follows the answer.
  - Keyboard navigation on web, screen-reader labels, `id` and `en` copy; mobile and web E2E.
- **Verification:** `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`
- **Status:** blocked (GAP-014)
- **Notes:** None.

### T-P7-027 · F18 import and export beyond e-statements and report CSV (S)

- **Slice:** S-P7-04
- **Features:** §2 F18 import and export (remainder); F1 e-statement import (S-P3-06); F14 CSV export (S-P6-02).
- **Depends on:** S-P3-06, S-P6-02
- **Goal:** Plan and build the import and export formats GAP-014 adds.
- **Acceptance criteria:**
  - Each new import format reuses the S-P3-06 pipeline and keeps its reconciliation (fills gaps without duplicates; a re-import changes nothing).
  - Each new export kind is a `data_export_jobs` kind with step-up, the `data_export` lock and `test:authz` rows.
  - Each format becomes its own S or M task.
- **Verification:** `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`
- **Status:** blocked (GAP-014)
- **Notes:** M-047 (statement files deleted after extraction), M-087.

## S-P7-05 Personal debts

### T-P7-028 · Personal debt posting rules (S)

- **Slice:** S-P7-05
- **Features:** §2 F16; §5 receivable and payable subtypes; DATA_MODEL 3.7 "Personal debts", 5.3; ADR-008.
- **Depends on:** S-P1-02
- **Goal:** Pure posting functions for personal debts in `packages/domain`.
- **Acceptance criteria:**
  - Lend (`Dr Rcv[p] a`, `Cr Acct[x] a`), borrow (`Dr Acct[x] a`, `Cr Pay[p] a`), repayment (the reverse) and forgiveness by the owner as creditor (`Dr Exp[sosial_traktiran] a`, `Cr Rcv[p] a`), as in DATA_MODEL 5.3.
  - Property tests: every entry balances per currency; lend, borrow and repayment never touch income or expense accounts; amounts are whole rupiah.
- **Verification:** `pnpm turbo run test --filter=@finly/domain`
- **Status:** blocked (GAP-012)
- **Notes:** M-028, ADR-006.

### T-P7-029 · Create and list personal debts (M)

- **Slice:** S-P7-05
- **Features:** §2 F16; API 2.3.6 `debts`, `counterparties`; DATA_MODEL 3.6 `obligations`, 3.5 `counterparties`.
- **Depends on:** T-P7-028, S-P5-06
- **Goal:** A user records money lent to or borrowed from a friend or a named person, in their own ledger only.
- **Acceptance criteria:**
  - `POST /v1/debts`, `GET /v1/debts` and `GET /v1/counterparties`. One transaction creates an `obligations` row of kind `personal_debt` with one user side and `personal_counterparty_id` (`obligations_parties_check`), the `counterparties` row of kind `user` or `named`, and the posting through `postEntries()` with a deterministic key.
  - A Finly user named as the counterparty gets no obligation, entry, notification, realtime hint or sync row (`test:authz` across REST, realtime, push and sync). Whether the counterparty must be a friend follows the answer.
  - Ledger invariant tests; the nightly obligations-versus-ledger check covers `personal_debt`; `db:seed` adds DEMO personal debts.
- **Verification:** `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; `pnpm --filter @finly/db test:invariants`; `pnpm --filter @finly/api openapi:emit`; `pnpm --filter @finly/api openapi:validate`
- **Status:** blocked (GAP-012)
- **Notes:** M-017, M-028, M-029.

### T-P7-030 · Settle a personal debt (S)

- **Slice:** S-P7-05
- **Features:** §2 F16; DATA_MODEL 3.9 settlement, 5.3.
- **Depends on:** T-P7-029
- **Goal:** The owner records a repayment through the existing settlement path.
- **Acceptance criteria:**
  - Because the other side has no Finly record, the owner's settlement goes straight to `confirmed`; DATA_MODEL 3.9 gains this transition for `personal_debt` only.
  - The repayment posts the reverse lines of T-P7-028; the reconciliation property test passes.
- **Verification:** `pnpm turbo run test --filter=@finly/backend`; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/db test:invariants`
- **Status:** blocked (GAP-012)
- **Notes:** M-028, M-033.

### T-P7-031 · Forgive a personal debt as creditor (S)

- **Slice:** S-P7-05
- **Features:** §2 F16; F4 "Traktir"; DATA_MODEL 5.2 (forgiveness by obligation kind), section 4.
- **Depends on:** T-P7-029, S-P5-07
- **Goal:** The owner as creditor forgives a personal debt with "Traktir".
- **Acceptance criteria:**
  - `POST /v1/obligations/{obligationId}/forgive` on a `personal_debt` works only when the owner is the creditor (GAP-066 option A) and returns `409 invalid_state` when the owner is the debtor.
  - It posts only the creditor-side lines and sets "Ditraktir"; the reconciliation property test covers the `personal_debt` forgive path (DATA_MODEL section 4); the mobile and web buttons appear only where allowed.
- **Verification:** `pnpm turbo run test --filter=@finly/backend`; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`
- **Status:** blocked (GAP-012, GAP-066)
- **Notes:** M-028.

### T-P7-032 · Personal debt screens and Beranda cards (M)

- **Slice:** S-P7-05
- **Features:** §2 F16; F4 Beranda Piutang and Utang cards; F8 (receivables and payables in Piutang and Utang); F10 amount keypad.
- **Depends on:** T-P7-029, T-P7-030
- **Goal:** Record, list and settle personal debts on mobile and web.
- **Acceptance criteria:**
  - List, create with the amount keypad and shorthand (S-P0-03), a counterparty picker of friends and named people, and settle.
  - Create works offline through the outbox and exists once after reconnect (ADR-016).
  - Beranda Piutang and Utang totals include personal debts through `GET /v1/obligations/summary`.
  - Mobile and web E2E; screen-reader labels; `id` and `en` copy.
- **Verification:** `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`
- **Status:** blocked (GAP-012)
- **Notes:** M-029.

## S-P7-06 Admin: PDP requests, support access and takedown SLAs

### T-P7-033 · PDP requests from users: API (S)

- **Slice:** S-P7-06
- **Features:** §1 Privacy first; UU PDP rights on a 3x24-hour clock (fact LEG-01); DATA_MODEL 3.8 `data_subject_requests`; API 2.3.6.
- **Depends on:** S-P0-06, S-P1-01
- **Goal:** A user files a PDP request, and it gets its legal due time.
- **Acceptance criteria:**
  - Adds `data_subject_requests` (DATA_MODEL 3.8) with its status transition trigger; `POST /v1/data-subject-requests` and `GET` for the caller's own requests, with `Idempotency-Key`.
  - `due_at` is `received_at` plus 72 hours for `access`, `correction`, `restriction` and `consent_withdrawal` (fact LEG-01); other kinds keep `due_at` NULL until counsel sets them (GAP-035).
  - The optional free text is untrusted: stored field-encrypted under the system key, never logged, and rendered only as plain text.
  - Fake-clock integration test for `due_at`; `test:authz` rows (the owner; staff only through `/admin/v1`); `test:scrub`.
- **Verification:** `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; `pnpm turbo run test:scrub`; `pnpm --filter @finly/db db:check`; `pnpm --filter @finly/api openapi:emit`; `pnpm --filter @finly/api openapi:validate`
- **Status:** todo
- **Notes:** M-088, M-048, M-074.

### T-P7-034 · PDP requests from users: screens (M)

- **Slice:** S-P7-06
- **Features:** §1; fact LEG-01; F19 Privacy Center.
- **Depends on:** T-P7-033, T-P7-004, T-P7-005
- **Goal:** File a PDP request and follow its status and due time from the Privacy Center on mobile and web.
- **Acceptance criteria:**
  - Choose a kind, add optional text, submit, and see status and due time.
  - Mobile and web E2E; screen-reader labels; `id` and `en` copy (wording for product review).
- **Verification:** `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`
- **Status:** todo
- **Notes:** M-088.

### T-P7-035 · Admin PDP queue with 3x24-hour timers (M)

- **Slice:** S-P7-06
- **Features:** F20 (PDP queue, ADR-051); fact LEG-01; API 2.3.8 admin-compliance; ADR-057.
- **Depends on:** T-P7-033, S-P2-03
- **Goal:** Compliance staff work PDP requests in a queue that shows each legal deadline.
- **Acceptance criteria:**
  - `/admin/v1/data-subject-requests`: list ordered by `due_at`, get, patch (assign, status, notes) and create (intake for requests that arrive by email or another channel), for role `compliance` only. Writes go through `finly_admin_rw`, reads through audited views, and every read and change writes `audit_logs`.
  - The admin screen shows time left to `due_at`, overdue items first and highlighted; notes are stored in `notes_enc`; user text renders as plain text and passes the admin XSS corpus.
  - `test:authz` staff rows: `support`, `parser_ops` and `admin` are refused; user tokens are refused on `/admin/v1` (M-015). `test:rls` as `finly_admin_ro` and `finly_admin_rw`.
  - Admin E2E: a request filed in the app appears with a 72-hour timer and a compliance user completes it. `db:seed` adds DEMO requests in each status.
- **Verification:** `pnpm --filter @finly/admin test:e2e`; `pnpm --filter @finly/api test:authz`; `pnpm --filter @finly/db test:rls`
- **Status:** todo (ADR-051 while GAP-016 is open)
- **Notes:** M-088, M-084, M-085, M-048.

### T-P7-036 · Due-time alerts for the PDP and takedown queues (S)

- **Slice:** S-P7-06
- **Features:** F20; facts LEG-01 (3x24 hours) and LEG-05 (1x24 hours, 4 hours when urgent); S-P4-05 timers.
- **Depends on:** T-P7-035, S-P4-05, S-P0-09
- **Goal:** Staff are alerted before a PDP request or an authority takedown request passes its due time.
- **Acceptance criteria:**
  - A scheduled worker job raises one alert per item per threshold (thresholds in remote config, engineering default) and one when overdue, for open `data_subject_requests` with a `due_at` and `abuse_reports` of origin `authority_request`.
  - Alerts carry ids and counts only.
  - Fake-clock tests: each alert fires once and stops after the item is completed; `test:scrub`.
- **Verification:** `pnpm turbo run test --filter=@finly/worker`; `pnpm turbo run test:scrub`
- **Status:** todo
- **Notes:** M-089, M-059, M-088.

### T-P7-037 · Staff access grants and audited support reads (M)

- **Slice:** S-P7-06
- **Features:** F20; ADR-051, ADR-057; DATA_MODEL 1.12 `staff` policy, 3.8 `audit_logs`; API 2.3.8 admin-support.
- **Depends on:** S-P2-03, S-P0-05
- **Goal:** Support staff see a user's non-financial account state only with a reasoned, time-limited, audited grant enforced in the database.
- **Acceptance criteria:**
  - `POST /admin/v1/staff-access-grants` (role `support`) takes a subject user, a required reason and a duration capped by remote config; it writes `staff_access.granted` with `access_expires_at` and emits a monitoring event.
  - Audited views for `finly_admin_ro` return a subject's rows only while an unexpired grant exists for that staff id and subject, checked in the database.
  - `GET /admin/v1/users/{userId}/support-view` returns account status, devices, capture channel health and deletion state only; each read writes `audit_logs`; a schema check fails if `SupportView` gains a money, account-number, holder-name or raw-payload field.
  - `test:rls` as `finly_admin_ro`: nothing without a grant, the support columns with a live grant, nothing after expiry (fake clock). `test:authz` staff rows for every role.
- **Verification:** `pnpm --filter @finly/db test:rls`; `pnpm --filter @finly/api test:authz`; `pnpm --filter @finly/api test:integration`
- **Status:** todo (ADR-051 while GAP-016 is open)
- **Notes:** M-084, M-085, M-089, M-018.

### T-P7-038 · Support view in the admin console (S)

- **Slice:** S-P7-06
- **Features:** F20; ADR-051.
- **Depends on:** T-P7-037
- **Goal:** Admin screens to request access with a reason and read the support view.
- **Acceptance criteria:**
  - Request access with reason and duration; the view shows its expiry; after expiry the next request is refused and the screen closes the view.
  - All user-derived text renders as plain text; admin E2E covers grant, view and expiry.
- **Verification:** `pnpm --filter @finly/admin test:e2e`
- **Status:** todo
- **Notes:** M-084, M-048.

### T-P7-039 · Account deletion status in the admin console (S)

- **Slice:** S-P7-06
- **Features:** F20 deletion status (ADR-051); API 2.3.8 `adminListDeletionRequests`, 5.2 note (b).
- **Depends on:** T-P7-010, S-P2-03
- **Goal:** Compliance and support staff see where each account deletion stands.
- **Acceptance criteria:**
  - `GET /admin/v1/deletion-requests` for `compliance` and `support` returns user id, status, step flags and times only.
  - The admin list filters by status with failed requests first; a failed request also raises a monitoring alert.
  - Admin E2E; `test:authz` rows.
- **Verification:** `pnpm --filter @finly/admin test:e2e`; `pnpm --filter @finly/api test:authz`
- **Status:** todo
- **Notes:** M-087, M-089.

### T-P7-040 · Audit log review (S)

- **Slice:** S-P7-06
- **Features:** F20; M-084 (periodic access review); API 2.3.8 `adminListAuditLogs`.
- **Depends on:** T-P7-037, S-P2-03
- **Goal:** Compliance and admin staff review security and staff-access events.
- **Acceptance criteria:**
  - Filters by subject, actor, action and time with cursor paging; ids and enums only.
  - Staff-access grants and support-view reads appear.
  - Admin E2E; `test:authz`: `support` and `parser_ops` are refused.
- **Verification:** `pnpm --filter @finly/admin test:e2e`; `pnpm --filter @finly/api test:authz`
- **Status:** todo
- **Notes:** M-084, M-085.

### T-P7-041 · Admin console beyond ADR-051 (M)

- **Slice:** S-P7-06
- **Features:** §2 F20; §4 apps/admin.
- **Depends on:** T-P7-035, T-P7-038
- **Goal:** Build what F20 adds beyond ADR-051 once GAP-016 is answered.
- **Acceptance criteria:**
  - Staff roles and permissions, support tools, moderation rules and the SLA for user abuse reports (`abuse_reports.due_at`) follow the answer; account recovery through support, which GAP-055 and GAP-056 route here, is included if the answer says so.
  - Every new admin route has `test:authz` staff rows and writes `audit_logs`; the work is split into S or M tasks when known.
- **Verification:** `pnpm --filter @finly/admin test:e2e`; `pnpm --filter @finly/api test:authz`; `pnpm --filter @finly/db test:rls`
- **Status:** blocked (GAP-016)
- **Notes:** M-084, M-085.

## S-P7-07 Guest actions beyond viewing

### T-P7-042 · Guest "Tandai sudah bayar" (M)

- **Slice:** S-P7-07
- **Features:** F21; F4 participant actions; F8 row 4; ADR-043; API 2.3.7 `markPaidAsGuest`.
- **Depends on:** S-P5-12
- **Goal:** A guest marks their share as paid from the guest page, and the payer confirms it in the app.
- **Acceptance criteria:**
  - `POST /v1/guest/bill/settlements` behind `bills.guest_mark_paid` accepts only a guest token, with an `Idempotency-Key` scoped to the guest principal and the `guest` rate limit. It creates a `marked` settlement with `marked_by_participant_id` and moves the obligation to "Menunggu konfirmasi".
  - Guests have no ledger, so marking posts nothing; the payer's confirmation posts F8 row 4 in the payer's ledger only; a mark never settles by itself (M-032).
  - The payer gets a `settlement` notification with a neutral push and a realtime hint; `bill_events` records the participant.
  - `test:authz` guest rows: another participant's token, another bill, and expired or revoked tokens get `404`. The reconciliation check counts the guest's `marked_paid` obligation on the creditor side.
- **Verification:** `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; `pnpm --filter @finly/web test:e2e`
- **Status:** blocked (GAP-017)
- **Notes:** M-025, M-032, M-033, M-063.

### T-P7-043 · Guest proof and correction request (M)

- **Slice:** S-P7-07
- **Features:** F21; F4 ("Tandai sudah bayar" with optional proof; "Ajukan koreksi").
- **Depends on:** T-P7-042
- **Goal:** A guest attaches a transfer proof and raises a correction, if GAP-017 allows it.
- **Acceptance criteria:**
  - Proof upload goes through a signed URL scoped to the guest token, with the content-type allowlist and size cap, re-encoded in the browser before upload. `attachments.owner_user_id` is NOT NULL, so the owner rule for guest uploads is a DATA_MODEL change made with the answer.
  - "Ajukan koreksi" from the guest page uses `disputes.raised_by_participant_id`; comments render as plain text.
  - `test:authz` guest rows; web E2E.
- **Verification:** `pnpm --filter @finly/api test:authz`; `pnpm --filter @finly/web test:e2e`
- **Status:** blocked (GAP-017)
- **Notes:** M-027, M-048, M-052.

### T-P7-044 · Guest link delivery, expiry and reveal check (M)

- **Slice:** S-P7-07
- **Features:** F21; F6 (no unmasked details from a guest page without a grant); ADR-043; THREAT_MODEL abuse case 4.
- **Depends on:** S-P5-12
- **Goal:** Guest links are delivered, expire and are protected as GAP-017 decides.
- **Acceptance criteria:**
  - The expiry rule of the answer (option B: when the bill settles; option C: a shorter period product sets) is enforced on `guest_access_tokens.expires_at`.
  - Under option C, a check of the last digits of the guest's phone number runs before a reveal, rate-limited per token.
  - Delivery is the creator's share sheet (ADR-043); the privacy notice for the guest's phone number shows where the creator enters it.
  - Fake-clock tests for expiry; `test:authz` guest rows.
- **Verification:** `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; `pnpm --filter @finly/web test:e2e`
- **Status:** blocked (GAP-017)
- **Notes:** M-025. Closes the Medium residual risk of forwarded guest links (THREAT_MODEL 9.1).

### T-P7-045 · Receipt image on the guest page (S)

- **Slice:** S-P7-07
- **Features:** F21; API 5.2 note (f).
- **Depends on:** S-P5-12
- **Goal:** Show or keep hiding the receipt image on the guest page as GAP-017 decides.
- **Acceptance criteria:**
  - If allowed, the image loads through a short-lived signed URL authorized by the guest token; otherwise the task closes and the exclusion stays.
  - `test:authz` guest rows.
- **Verification:** `pnpm --filter @finly/api test:authz`; `pnpm --filter @finly/web test:e2e`
- **Status:** blocked (GAP-017)
- **Notes:** M-025, M-027.

### T-P7-046 · Guest to user account conversion (M)

- **Slice:** S-P7-07
- **Features:** F21.
- **Depends on:** T-P7-042
- **Goal:** Convert a guest into a Finly user as GAP-017 decides.
- **Acceptance criteria:**
  - The guest participant links to the new user as the answer describes, and the guest's tokens are revoked.
  - If obligations move into the new user's ledger, the move posts balanced entries covered by property tests and the reconciliation check.
- **Verification:** `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/db test:invariants`; `pnpm --filter @finly/api test:authz`
- **Status:** blocked (GAP-017)
- **Notes:** M-028, M-025.

### T-P7-047 · Guest E2E beyond viewing (S)

- **Slice:** S-P7-07
- **Features:** F4 acceptance ("E2E tests cover a payer, a participant, a person who is the payer on one bill and a participant on another, and a guest").
- **Depends on:** T-P7-042, T-P7-043, T-P7-044, T-P7-045, T-P7-046
- **Goal:** Extend the S-P5-13 guest scenario to every guest action GAP-017 allows.
- **Acceptance criteria:**
  - Web E2E covers each allowed guest action end to end, with the payer confirming in the app.
  - `test:authz` has a row for every new guest route (M-017 registry).
- **Verification:** `pnpm --filter @finly/web test:e2e`; `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/api test:authz`
- **Status:** blocked (GAP-017)
- **Notes:** M-017, M-025.

## Checkpoint

### T-P7-999 · Checkpoint (S)

- **Slice:** P7 (all slices)
- **Features:** Checkpoint P7 in plan.md section 3.
- **Depends on:** T-P7-001, T-P7-002, T-P7-003, T-P7-004, T-P7-005, T-P7-006, T-P7-007, T-P7-008, T-P7-009, T-P7-010, T-P7-011, T-P7-012, T-P7-013, T-P7-014, T-P7-018, T-P7-033, T-P7-034, T-P7-035, T-P7-036, T-P7-037, T-P7-038, T-P7-039, T-P7-040
- **Goal:** Demonstrate and verify Checkpoint P7, and record it before any P8 work starts.
- **Acceptance criteria:**
  - Account deletion works in the app and on the web, revokes Sign in with Apple tokens (the revoker mock records one call per Apple identity; the real adapter stays behind `auth.apple` until verified), and leaves other users' ledgers balanced with a pseudonymized counterparty.
  - Export runs only after step-up and outside the 24-hour lock.
  - PDP request timers are visible in admin.
  - Every F16 to F21 task in this file is done or marked blocked with its GAP id; the blocked tasks are listed in `tasks/todo.md` with their gaps.
  - `docs/PROGRESS.md` records the date, the commands run, their results and who approved the checkpoint.
- **Verification:**

  ```text
  pnpm verify
  pnpm --filter @finly/db db:check
  pnpm --filter @finly/db test:invariants
  pnpm --filter @finly/db test:rls
  pnpm turbo run test --filter=@finly/domain --filter=@finly/backend --filter=@finly/worker
  pnpm --filter @finly/api test:integration
  pnpm --filter @finly/api test:authz
  pnpm turbo run test:scrub
  pnpm conformance
  pnpm --filter @finly/api openapi:emit
  pnpm --filter @finly/api openapi:validate
  pnpm --filter @finly/api-client generate && git diff --exit-code packages/api-client
  pnpm --filter @finly/admin test:e2e
  pnpm --filter @finly/mobile test:e2e
  pnpm --filter @finly/web test:e2e
  ```

- **Status:** todo
- **Notes:** Blocked tasks at this checkpoint: T-P7-015 to T-P7-017 and T-P7-019 to T-P7-020 (GAP-015); T-P7-021 (GAP-019); T-P7-022 (GAP-013); T-P7-023 (GAP-013, GAP-061); T-P7-024 (GAP-013); T-P7-025 to T-P7-027 (GAP-014); T-P7-028 to T-P7-030 and T-P7-032 (GAP-012); T-P7-031 (GAP-012, GAP-066); T-P7-041 (GAP-016); T-P7-042 to T-P7-047 (GAP-017).
