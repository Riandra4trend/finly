# P3 tasks: Email, iOS and import capture

Status: Draft for approval (2026-09-28)

**Scope.** This is the P3 task file named in `tasks/plan.md` (ADR-002). It breaks slices S-P3-01 to S-P3-08 into tasks for F1 email forwarding, the iOS Share Extension and App Intent, Android sharing and web upload, e-statement import (the F1 part of F18), the F10 balance check, F9 step 6 on iOS and the web, and §3.1, §3.3 and §3.4. Design comes from ARCHITECTURE 4.1, DATA_MODEL 3.4 and 6.5, API 2.3.2 and 2.5, and THREAT_MODEL M-032, M-034, M-045 to M-047, M-052 and M-070. Missing inputs become blocked tasks and are never guessed: §17 source priorities (GAP-010), verified bank sender domains, Gmail's confirmation sender and real statements (GAP-045), the production inbound domain (GAP-044), and F18 beyond e-statement import (GAP-014). The §8 OCR model (GAP-004) blocks no P3 task: P3 builds image capture on the ML mock with `ml.ocr` off outside local runs, and T-P8-018 enables real OCR. VERIFIED_FACTS verifies no bank sender domain, Gmail address, Shortcuts trigger input or PDF library, so each stays behind an interface, a default-off flag and a mock until a task here or a closed gap verifies it.

**How to read.**

- `todo` means buildable now on mocks and DEMO data; `blocked` names the gaps that must close first.
- Every task meets the definition of done in plan.md section 2, and its verification starts with `pnpm verify:affected`; the lists below name the extra gates. Commands are the planned ones (plan.md, ARCHITECTURE 3.4 and 3.6); P0 records their final form in `AGENTS.md`.
- **Contract gate** means `pnpm --filter @finly/api openapi:emit`, `pnpm --filter @finly/api openapi:validate` and `pnpm --filter @finly/api-client generate && git diff --exit-code packages/api-client`.
- Realtime arrives in S-P4-01. Until then P3 clients refetch on focus and through the sync pull, and import screens poll with backoff while a job is parsing.
- "Depends on" names tasks in this file or slices of earlier phases.

## Goal

iOS and web users capture transactions through email forwarding, sharing and statement import, and every channel dedupes into one entry.

## Slices

| Slice | Title | Tasks | Depends on | Blocked by |
|---|---|---|---|---|
| S-P3-01 | Email forwarding with the SES mock | T-P3-001 to T-P3-015 | S-P2-02, S-P2-04, S-P2-05 | GAP-044 (T-P3-014); GAP-045, GAP-010 (T-P3-015) |
| S-P3-02 | Cross-channel dedupe | T-P3-016, T-P3-017 | S-P3-01, S-P2-04 | none |
| S-P3-03 | Gmail forwarding-confirmation detection | T-P3-018 to T-P3-020 | S-P3-01 | GAP-045 (T-P3-020) |
| S-P3-04 | Share and upload capture | T-P3-021 to T-P3-026 | S-P0-11, S-P2-04, S-P3-01 | none in P3; real OCR waits for GAP-004 in T-P8-018 |
| S-P3-05 | App Intent capture | T-P3-028 to T-P3-031 | S-P3-04 | none |
| S-P3-06 | E-statement import | T-P3-032 to T-P3-043 | S-P2-04, S-P3-01 | GAP-010, GAP-045 (T-P3-043) |
| S-P3-07 | Balance check | T-P3-044 to T-P3-046 | S-P2-04, S-P1-07, S-P3-01, S-P3-06 | none |
| S-P3-08 | Capture onboarding for iOS and web | T-P3-047, T-P3-048 | S-P3-01, S-P3-04, S-P1-09 | none |
| Checkpoint | Checkpoint P3 | T-P3-999 | all of the above | none |

The table includes cross-slice edges that plan.md does not draw, taken from task dependencies: S-P3-04 and S-P3-06 reuse `capture-parse` and the raw purge from S-P3-01 (T-P3-005, T-P3-007), web upload needs the web Review Inbox (T-P3-011), the balance check uses the DEMO balance-after sample (T-P3-002), and the import balance check needs the import commit (T-P3-037). T-P3-027 is retired: enabling screenshot capture with a real OCR model needs GAP-004 and the later OCR adapter, so its acceptance is part of T-P8-018.

## Flags and remote config introduced in P3

| Flag or setting | Default | Tasks |
|---|---|---|
| `capture.template.<template_id>` for `email`, `share_text`, `import_csv` and `import_pdf` templates | Off until the corpus gate passes on real samples; synthetic DEMO templates run locally only | T-P3-005, T-P3-021, T-P3-035 |
| `capture.gmail_confirmation_detection` | Off | T-P3-018 |
| `capture.ios_app_intent` | Off; later limited to the iOS versions and triggers that pass device tests | T-P3-028, T-P3-029 |
| `ml.ocr` | Off, except locally with the fixture mock (API 1.12) | T-P3-021, T-P3-022 |
| `imports.pdf_device_unlock` (client flag) | Off, except locally with the mock | T-P3-038 |
| Raw capture retention | 7 days (F1) | T-P3-004, T-P3-007 |
| Trusted ARC sealers | Empty | T-P3-004 |
| Gmail confirmation sender, extraction rules and link-host allowlist | Empty | T-P3-018 |
| Per-address mail limit, image and statement size caps, image and import quotas | Engineering defaults | T-P3-003, T-P3-021, T-P3-034 |

## Tasks

### S-P3-01 Email forwarding with the SES mock

### T-P3-001 · Inbound addresses: schema, API and rotation (M)

- **Slice:** S-P3-01
- **Spec:** F1 Email forwarding ("Every user gets a random inbound address that can be rotated."); §3.3; ADR-013, ADR-028; DATA_MODEL `inbound_addresses`, `email_forwarding_setups` and section 8 item 2; API `GET /v1/me/inbound-address`, `POST /v1/me/inbound-address/rotate`; M-045.
- **Depends on:** S-P1-01
- **Goal:** Every user has exactly one active, unguessable forwarding address that they can see on any device and rotate.
- **Acceptance criteria:**
  - Migration adds `inbound_addresses` and `email_forwarding_setups` as in DATA_MODEL 3.4, with RLS `own`, UNIQUE `local_part_hash`, one `active` row per user, and the definer function `resolve_inbound_address(hash)`, executable only by `finly_worker` and returning only the user id and status.
  - The local part is lowercase base32 from at least 128 random bits (engineering default, recorded in an ADR-028 amendment). Only its SHA-256 and its encryption under the owner's data key are stored.
  - `GET` creates the address on first call and returns the same address afterwards; two concurrent first calls leave one active row.
  - `rotate` marks the old row `rotated` with `rotated_at` and creates the new active row in one transaction; a replay with the same `Idempotency-Key` returns the same new address; `resolve_inbound_address` returns `rotated` for the old hash.
  - The domain comes from configuration: a DEMO domain locally and in dev. Production refuses to start without a configured domain (GAP-044).
  - `test:authz` rows for both routes refuse other users and capture, guest and staff credentials; `test:scrub` fixtures show the address never reaches logs, traces, analytics or error bodies.
- **Verification:** `pnpm --filter @finly/db db:check`; `pnpm --filter @finly/db test:rls`; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; contract gate; `pnpm turbo run test:scrub`.
- **Status:** todo. The production domain (GAP-044) is handled in T-P3-014 and does not block this task.
- **Notes:** The address is a bearer capability; rotation is the user's remedy for a leaked address (M-045).

### T-P3-002 · DEMO email source, template and `.eml` fixtures (S)

- **Slice:** S-P3-01
- **Spec:** F1.1, F1.2; §0.5, §0.10; ADR-025, ADR-026, ADR-056; DATA_MODEL 7.2; M-082.
- **Depends on:** S-P2-02, S-P2-03
- **Goal:** The synthetic `demo_bank` source gets an email sender and an `email` template, so the email pipeline runs end to end locally without any real bank identifier.
- **Acceptance criteria:**
  - `db:seed` adds a synthetic `email_sender_domain` identifier for `demo_bank`. It enters only registry releases signed with the local test key, the same way S-P2-01 ships the synthetic notification source, and services configured with production keys reject such a release (test).
  - A synthetic `email` template for `demo_bank` (`is_synthetic_only = true`) passes `templates:check`. The corpus gains synthetic email samples, including one for the same transaction as an existing synthetic `demo_bank` notification sample (used by T-P3-016) and one with a balance-after (used by T-P3-044).
  - Both interpreters run every new sample and stay identical on 100% of the corpus.
  - `.eml` fixtures, each labelled DEMO: direct mail with valid DKIM; forwarded with DKIM intact; forwarded with DKIM broken and an ARC chain from a DEMO sealer; spoofed `From`; failing DMARC; unknown recipient; rotated recipient; sender not in the registry; SES spam or virus verdict FAIL; HTML-only body; oversized message; injection strings in the body.
  - Fixture DKIM keys and DNS answers are local test data served by a stub resolver, so no test touches the network. How mailauth accepts a custom resolver is confirmed from its documentation in this task (unverified).
- **Verification:** `pnpm --filter @finly/parsers templates:check`; `pnpm conformance`; `pnpm --filter @finly/db db:seed`; `pnpm turbo run test --filter=@finly/inbound-email --filter=@finly/parsers`.
- **Status:** todo.
- **Notes:** Synthetic samples never count toward the 99% gate (ADR-026).

### T-P3-003 · Inbound queue consumer: envelope checks, recipient resolution and drops (M)

- **Slice:** S-P3-01
- **Spec:** F1 Email forwarding ("Drop everything else immediately."); §4 services/inbound-email; ADR-028, ADR-057; API 2.5 steps 1 to 4 and 6; M-045, M-047, M-077, M-082.
- **Depends on:** T-P3-001, T-P3-002, S-P0-07
- **Goal:** `services/inbound-email` trusts a receipt notification only after its envelope, object and recipient checks pass, and deletes mail for unknown or rotated addresses at once.
- **Acceptance criteria:**
  - The SNS signature procedure (signature version, certificate host check, certificate caching) is confirmed from AWS documentation and recorded as an ADR-028 amendment with sources, as API 2.5 step 2 requires. A bad signature, a certificate URL outside the confirmed host rule, a foreign topic ARN or an object outside the configured bucket and prefix is rejected, removed from the queue and counted.
  - Locally the mock signs fixture envelopes with a test certificate and delivers them through the same S3-to-queue path; the mock signer refuses to start in production (M-082).
  - The recipient's local part is lowercased, hashed and resolved through `resolve_inbound_address`. Unknown or `rotated` means the S3 object is deleted and a counter increments: no row, and no log line with the address, sender or subject.
  - `client_capture_id` is a UUIDv5 of the SES message id; delivering the same message twice creates one capture event.
  - A per-address rate limit (remote config) drops and counts excess mail.
  - Database access runs as `finly_worker` (ADR-057).
- **Verification:** `pnpm turbo run test --filter=@finly/inbound-email`; `pnpm --filter @finly/api test:integration`; `pnpm turbo run test:scrub`.
- **Status:** todo.

### T-P3-004 · Mail authentication and sender acceptance (M)

- **Slice:** S-P3-01
- **Spec:** F1 Email forwarding ("Accept mail only from verified bank sender domains. Check DKIM/ARC where available and mark mail that cannot be verified as "unverified" (it is never auto-confirmed). Drop everything else immediately."); ADR-025, ADR-028; API 2.5 step 5; M-043, M-045, M-048; facts INF-03, LIB-01.
- **Depends on:** T-P3-003, S-P2-03
- **Goal:** Only mail from sender domains verified in the signed registry becomes a capture event, with authentication verdicts computed in house.
- **Acceptance criteria:**
  - `mailauth` pinned to exactly 7.1.0 and `postal-mime` 4.0.0 (fact LIB-01), justified in the PR and added to the dependency register with a note on mailauth's non-standard MIT text.
  - Sender domains come from the latest signed registry release, verified against the pinned keys. Only `verified` `email_sender_domain` identifiers count; a tampered or rolled-back release is rejected and the last good one kept (M-043).
  - SES `spamVerdict` or `virusVerdict` FAIL (fact INF-03), or a sender domain that is not verified: the object is deleted at once and counted, and no `capture_events` row is written.
  - Accepted mail writes one `capture_events` row (channel `email`, `capture_source_id`, `raw_object_key`, `email_auth_results`, `is_auth_verified`, `raw_retention_expires_at` from the retention setting) and an outbox `capture.received` event that carries ids only (M-047).
  - Verification rule, recorded in the ADR-028 amendment: verified when DKIM passes aligned with the sender domain, or when a valid ARC chain from a sealer on the trusted-sealer list records a DKIM pass. The list is empty by default because VERIFIED_FACTS names no forwarder's sealer; tests trust the DEMO sealer.
  - Fixture outcomes: valid → verified; forwarded with DKIM intact → verified; broken DKIM with DEMO ARC → verified only while the DEMO sealer is trusted; spoofed `From` and failing DMARC → unverified; unknown sender → deleted.
  - HTML is never rendered and attachments are ignored. Capture coverage counts accepted, unverified and dropped mail by channel and source code only (§1).
- **Verification:** `pnpm turbo run test --filter=@finly/inbound-email`; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/db test:rls`; `pnpm turbo run test:scrub`.
- **Status:** todo.
- **Notes:** A regression corpus of consented bank emails guards against mailauth verdict changes once samples exist (T-P3-015).

### T-P3-005 · Email parsing in `capture-parse` (M)

- **Slice:** S-P3-01
- **Spec:** F1 pipeline (normalize, parse), F1.4, F1.5; ADR-026; ARCHITECTURE 4.1 and 5.12; M-041, M-042, M-048, M-078; §0.8.
- **Depends on:** T-P3-004, S-P2-04, S-P2-05
- **Goal:** The worker turns accepted mail into a candidate with the TypeScript interpreter and hands it to enrichment; unknown formats become quick-fill items.
- **Acceptance criteria:**
  - The `capture-parse` job, idempotent on the outbox event id, reads the object, parses MIME in memory, and uses the `text/plain` part or text stripped from HTML (never rendered), capped at 4 KB (M-042).
  - It runs `email` templates matched by sender domain and subject from the signed registry, only while `capture.template.<template_id>` is on; a killed template yields an unparsed item.
  - Parsed mail becomes a `parsed_candidates` row (`parser_kind = template`, `is_unverified = NOT is_auth_verified`, per-field confidence and provenance) and goes through the existing `capture-enrich` (dedupe, F1.7 order) to the Review Inbox.
  - Unparsed mail gets capture status `unparsed`. `GET /v1/captures/{captureEventId}/raw` returns its decrypted text with `Cache-Control: no-store` until `raw_retention_expires_at`, and no text after the purge; quick-fill through `POST /v1/captures/{captureEventId}/candidates` works for email.
  - Malformed mail ends `failed` after bounded retries and a dead letter (M-078); injection strings in bodies stay data (§0.8).
  - DEMO: dropping the valid fixture for the DEMO user produces a pending entry in the Review Inbox.
- **Verification:** `pnpm turbo run test --filter=@finly/worker --filter=@finly/parsers`; `pnpm conformance`; `pnpm --filter @finly/api test:integration`; `pnpm turbo run test:scrub`.
- **Status:** todo.

### T-P3-006 · Unverified mail is labelled and never auto-confirmed (S)

- **Slice:** S-P3-01
- **Spec:** F1 Email forwarding ("mark mail that cannot be verified as "unverified" (it is never auto-confirmed)"); F1.8; M-032; DATA_MODEL `parsed_candidates_auto_confirm_check`.
- **Depends on:** T-P3-005
- **Goal:** Unverified email candidates are visibly marked and only the user can confirm them, one at a time.
- **Acceptance criteria:**
  - With an enabled auto-confirm rule matching the DEMO source, direction and amount, an unverified candidate stays `pending_review`; a direct update that sets its `confirmed_by_rule_id` is rejected by the database check.
  - `bulk-confirm` fails unverified candidates per item and confirms the others (API 2.3.2); a single confirm by the user succeeds.
  - The mobile Review Inbox card, candidate detail and provenance line carry an "unverified" label (copy in the `id` catalog reviewed by product, with `en`) that screen readers announce. The web gets it in T-P3-011.
- **Verification:** `pnpm --filter @finly/db test:invariants`; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/mobile test:e2e`.
- **Status:** todo.

### T-P3-007 · Raw capture retention purge with a time-travel test (M)

- **Slice:** S-P3-01
- **Spec:** F1 Email forwarding ("Keep encrypted raw email for at most 7 days by default (configurable), then keep only the structured data."); F1.10 "Hapus data mentah"; ADR-053; DATA_MODEL 1.11; ARCHITECTURE 5.13; M-047.
- **Depends on:** T-P3-004, S-P2-07
- **Goal:** Raw server payloads disappear at their retention time and on "Hapus data mentah", while structured data stays.
- **Acceptance criteria:**
  - A raw-capture handler in the daily `retention-purge` job (registering the Job Scheduler if no earlier task did) deletes raw objects and clears `raw_payload_enc` for capture events past `raw_retention_expires_at`, sets `raw_purged_at`, and runs in bounded, idempotent batches. It covers every raw capture kind: email here, and share text, screenshots and statement files as T-P3-021 and T-P3-034 add them.
  - Retention comes from remote config, default 7 days, and is stamped at receipt.
  - Time-travel test with a fake clock: before expiry the raw email is readable through `/raw`; after the purge the object is gone from the store, `/raw` returns no text, and the candidate, entry and capture links are unchanged.
  - "Hapus data mentah" (`POST /v1/me/raw-data/purge`, S-P2-07) also deletes the user's raw email objects at once.
  - The bucket lifecycle from T-P3-013 is only a backstop.
- **Verification:** `pnpm turbo run test --filter=@finly/worker`; `pnpm --filter @finly/api test:integration`; `pnpm turbo run test:scrub`.
- **Status:** todo.

### T-P3-008 · Email channel in "Yang kami baca", with pause and resume (S)

- **Slice:** S-P3-01
- **Spec:** F1.10 ("A "Yang kami baca" screen (sources, channels, last event, retention), per-channel pause and resume"); M-091; DATA_MODEL `capture_channel_states`; API `GET /v1/capture-channels`, `PATCH /v1/capture-channels/{channel}`.
- **Depends on:** T-P3-004, S-P2-07
- **Goal:** Users see and control the email channel like the notification channel.
- **Acceptance criteria:**
  - Accepted mail updates the `email` channel state's `last_captured_at`. "Yang kami baca" lists the email channel with its verified sources, last event and raw retention.
  - While the user has paused the email channel, inbound-email deletes that user's mail at once and counts it, with no row; resuming restores acceptance.
  - The screen is driven by `capture_channel_states`, so channels that later P3 tasks start filling appear without UI changes.
- **Verification:** `pnpm turbo run test --filter=@finly/inbound-email`; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/mobile test:e2e`.
- **Status:** todo.

### T-P3-009 · MIME fuzzing (S)

- **Slice:** S-P3-01
- **Spec:** THREAT_MODEL 8.4 ("MIME handling in inbound-email: No crash or unbounded memory on malformed or oversized mail"), 8.8 P3 gates, TB5 elevation threat.
- **Depends on:** T-P3-004, S-P0-10
- **Goal:** Crafted mail cannot crash or exhaust `services/inbound-email`.
- **Acceptance criteria:**
  - A fuzz target over MIME parsing and authentication, using the P0 fuzzing setup, with a short budget on every PR and a longer nightly run.
  - A size cap (config) rejects oversized mail before parsing; memory stays within the task limit during the fuzz run.
  - Every crash found becomes a synthetic `.eml` fixture with a regression test.
- **Verification:** `pnpm --filter @finly/inbound-email fuzz` (command form recorded in `AGENTS.md` by S-P0-10); `pnpm turbo run test --filter=@finly/inbound-email`.
- **Status:** todo.

### T-P3-010 · Email forwarding setup with Gmail and Outlook guides (M)

- **Slice:** S-P3-01
- **Spec:** F1 Email forwarding ("Guided Gmail and Outlook filter setup with screenshots in Bahasa Indonesia."); §3.3 (mailbox access stays out of v1, fact EMAIL-02); §3.4.
- **Depends on:** T-P3-001
- **Goal:** On mobile and web a user can copy their address, rotate it and follow a Gmail or Outlook guide.
- **Acceptance criteria:**
  - The setup screen on mobile and web shows the address with one-tap copy, a rotate action whose confirmation says mail to the old address will be dropped, and entries for the Gmail and Outlook guides.
  - Guides exist in Bahasa Indonesia (source) and English, with screenshots taken in each mail client's Bahasa Indonesia interface on a DEMO mailbox. No VERIFIED_FACTS entry describes these interfaces, so the steps are captured from the live products during this task, dated in `docs/PROGRESS.md`, and re-checked before each store release.
  - Guides name only sender domains that are `verified` in the registry: none in production until GAP-045, the DEMO domain locally.
  - Screen-reader labels throughout; usable at 360 px on the web.
- **Verification:** `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`.
- **Status:** todo.

### T-P3-011 · Web Review Inbox: list, confirm, edit, ignore and undo (M)

- **Slice:** S-P3-01
- **Spec:** F1.8; F1.9 and F11 rules from corrections; F10 web list behaviour; §3.4; M-048.
- **Depends on:** T-P3-005, S-P2-05
- **Goal:** Web users review captured transactions with the same API as mobile. S-P2-05 built and verified the Review Inbox on mobile only; P2's checkpoint runs no web E2E.
- **Acceptance criteria:**
  - Cards grouped by day with confidence indicators, provenance and the "unverified" label; confirm with account mapping (asked once, then remembered) and category; edit; ignore; undo.
  - After a correction, the API's offers appear: "Selalu kategorikan [merchant] sebagai [kategori]?" and "Terapkan juga ke 12 transaksi serupa?".
  - Keyboard navigation and screen-reader labels; captured text renders as plain text (XSS payload corpus in the E2E, M-048).
- **Verification:** `pnpm --filter @finly/web test:e2e`.
- **Status:** todo.

### T-P3-012 · Web Review Inbox: merge, bulk confirm and quick-fill (M)

- **Slice:** S-P3-01
- **Spec:** F1.4, F1.6, F1.8; M-090.
- **Depends on:** T-P3-011
- **Goal:** The web Review Inbox reaches parity with mobile.
- **Acceptance criteria:**
  - Merging into another candidate keeps both provenance records; undo splits them again.
  - Keyboard multi-select and bulk confirm of up to 200 items, showing per-item failures (unverified, incomplete).
  - Unknown formats show the raw text from `/raw` beside the quick-fill form while it is within retention; the service worker never caches it (M-090).
- **Verification:** `pnpm --filter @finly/web test:e2e`.
- **Status:** todo.

### T-P3-013 · Inbound and upload storage in Terraform for dev (M)

- **Slice:** S-P3-01
- **Spec:** ADR-020, ADR-028, ADR-053; DATA_MODEL 7.3; API 2.5 step 1; M-047, M-075, M-076; facts INF-01, INF-03.
- **Depends on:** T-P3-003, S-P0-12
- **Goal:** dev has the raw-capture storage, notification path and service roles, ready for a receiving domain.
- **Acceptance criteria:**
  - A private raw-capture bucket, SSE-KMS under its own key, not versioned, with separate prefixes for inbound mail and for share and statement uploads, and a lifecycle rule that deletes objects after the configured maximum retention (7 days).
  - An SNS topic that accepts publishes only from SES in Finly's account, with raw message delivery off; an SQS queue whose policy accepts only that topic; a dead-letter queue with an alarm.
  - The inbound-email task role can only read and delete objects under the inbound prefix, receive and delete messages on that queue, and decrypt with the bucket key. The api role can only sign PUTs to the upload prefix. No egress beyond AWS endpoints (M-076).
  - The Terraform plan is reviewed in the PR, and the configuration scanner chosen in S-P0-10 passes.
- **Verification:** `terraform -chdir=infra/terraform/envs/dev plan`; `pnpm security:iac`.
- **Status:** todo.

### T-P3-014 · SES receipt rule on the inbound subdomain (S)

- **Slice:** S-P3-01
- **Spec:** F1 Email forwarding; ADR-028; facts INF-01 (receiving endpoint `inbound-smtp.ap-southeast-3.amazonaws.com`), INF-03.
- **Depends on:** T-P3-013
- **Goal:** Real mail reaches the dev pipeline once the product domain exists.
- **Acceptance criteria:**
  - The inbound subdomain named by GAP-044 is verified in SES `ap-southeast-3`, its MX points at the receiving endpoint, and a receipt rule with spam and virus scanning writes to the inbound prefix and notifies the SNS topic.
  - Dev smoke test: mail to an unknown address is deleted and counted; mail to a DEMO user's address from a DEMO sender identifier in the dev registry yields a capture event.
- **Verification:** `terraform -chdir=infra/terraform/envs/dev plan`; `pnpm security:iac`; `FINLY_TARGET=dev pnpm --filter @finly/api test:smoke -- inbound-email`.
- **Status:** blocked (GAP-044).

### T-P3-015 · First verified bank sender domains and email templates (M)

- **Slice:** S-P3-01
- **Spec:** F1.1 (verified sender email domains), F1.2, F1.9; F1 acceptance ("Amount, direction and account are correct for at least 99% of the conformance corpus."); §0.5; ADR-025, ADR-026, ADR-065; M-044; fact LIB-01.
- **Depends on:** T-P3-005, S-P2-03
- **Goal:** Enable real email sources, one at a time, from evidence.
- **Acceptance criteria:**
  - Per source in §17 order, a sender domain is marked `verified` in admin only with evidence from real, consented samples; otherwise it stays "unverified" and ships in no release.
  - Email templates built from those samples pass `templates:check` and the per-source 99% amount, direction and account gate on real samples.
  - A mailauth regression corpus of consented bank emails, including Gmail- and Outlook-forwarded ones, runs in CI (fact LIB-01); trusted ARC sealers are added only from that evidence.
  - Rollout per `capture.template.<template_id>` with two-person approval (ADR-065); sources without real samples stay off.
- **Verification:** `pnpm conformance`; `pnpm --filter @finly/parsers templates:check`; `pnpm turbo run test --filter=@finly/inbound-email`; `pnpm --filter @finly/admin test:e2e`.
- **Status:** blocked (GAP-045, GAP-010).

### S-P3-02 Cross-channel dedupe

### T-P3-016 · Cross-channel merge: one entry per transaction (M)

- **Slice:** S-P3-02
- **Spec:** F1.6; F1 acceptance ("The same transaction arriving by notification and by email produces exactly one entry."); ADR-027; M-032.
- **Depends on:** T-P3-002, T-P3-005, S-P2-04
- **Goal:** One transaction captured by notification and by email always yields one entry with two provenance records.
- **Acceptance criteria:**
  - Integration tests with the synthetic pair from T-P3-002 in four orders: notification then email; email then notification; email after the notification's entry was confirmed (links to it with `match_kind = posted_entry`); email after an auto-confirm rule posted the notification. Each ends with one journal entry, one DedupeGroup, two active `capture_links`, and the amount counted once in balances and daily aggregates.
  - Never merged: different amounts, directions or account hints; conflicting references; more than 15 minutes apart without an exact fingerprint match.
  - A fuzzy merge can be undone from the Review Inbox (F1.8 undo), leaving two candidates.
  - An unverified email never makes its group auto-confirmable: when it merges with a verified candidate, the verified one is canonical, and auto-confirm evaluates only the canonical candidate (M-032). If S-P2-04 chose otherwise, ADR-027 is amended.
  - Property test in `packages/domain`: candidates generated from one transaction across channels, with times jittered within 15 minutes, always match; independent transactions with distinct references never match.
- **Verification:** `pnpm turbo run test --filter=@finly/domain --filter=@finly/worker`; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/db test:invariants`.
- **Status:** todo.

### T-P3-017 · Provenance records on the transaction detail (S)

- **Slice:** S-P3-02
- **Spec:** F10 detail ("The detail screen shows provenance ("Dari notifikasi BCA, 28 Sep 19:42")"); §1 "Automation proposes, the user decides"; ADR-027, ADR-064.
- **Depends on:** T-P3-016, S-P1-07
- **Goal:** Users see every channel that reported a transaction.
- **Acceptance criteria:**
  - The mobile and web detail lists every active capture link with channel, source display name and received time in the user's timezone, in the pattern of "Dari notifikasi BCA, 28 Sep 19:42"; email links carry the "unverified" label when it applies.
  - The `id` and `en` catalogs have an entry for every capture channel: `android_notification`, `email`, `ios_share`, `android_share`, `web_upload`, `shortcut`, `import`.
  - E2E on mobile and web: the DEMO pair shows two records on one entry.
- **Verification:** `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`.
- **Status:** todo.

### S-P3-03 Gmail forwarding-confirmation detection

### T-P3-018 · Confirmation detection behind a default-off flag (M)

- **Slice:** S-P3-03
- **Spec:** F1 Email forwarding ("Detect Gmail's forwarding-confirmation email and show its code or link in the app so setup finishes without leaving."); §0.5; ADR-028; M-046; DATA_MODEL `email_forwarding_setups` and 1.11; API `GET /v1/me/email-forwarding/confirmation`.
- **Depends on:** T-P3-004, T-P3-007, S-P0-09
- **Goal:** Build the detection dark and data-driven, so it can be enabled as soon as Gmail's sender identity is verified.
- **Acceptance criteria:**
  - `capture.gmail_confirmation_detection` defaults off with a fail-closed compiled default. While off, confirmation mail is handled like any mail from an unverified sender (deleted), and the route returns `403 feature_disabled`.
  - The sender identity, the code and link extraction rules and the link-host allowlist are remote config, empty by default. No Gmail address, domain, subject or URL appears in code, because none is in VERIFIED_FACTS.
  - With the flag on and a DEMO identity configured, mail to an active inbound address from that sender, with DKIM passing for its domain, stores the code, and the link only when its host is on the allowlist, encrypted under the user's key, with `expires_at` 24 hours later. No capture event is created. Failing DKIM means the mail is deleted.
  - `retention-purge` deletes these rows 24 hours after detection.
  - The route returns the latest unexpired row; `test:authz` rows; `test:scrub` shows the code and link are never logged.
- **Verification:** `pnpm turbo run test --filter=@finly/inbound-email`; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; contract gate; `pnpm turbo run test:scrub`.
- **Status:** todo.

### T-P3-019 · Confirmation code and link in the setup screens (S)

- **Slice:** S-P3-03
- **Spec:** F1 Email forwarding (detection); M-046, M-048.
- **Depends on:** T-P3-018, T-P3-010
- **Goal:** Setup finishes without leaving Finly when detection is enabled.
- **Acceptance criteria:**
  - With the flag on, the setup screen on mobile and web refetches the confirmation while the user sets up forwarding and shows the code with one-tap copy. An "open" action appears only when the API returned a link, and it opens the system browser.
  - Code and link render as plain text; with the flag off, nothing extra appears.
  - E2E runs with the DEMO identity and the flag on in the local stack.
- **Verification:** `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`.
- **Status:** todo.

### T-P3-020 · Verify Gmail's confirmation sender and enable detection (S)

- **Slice:** S-P3-03
- **Spec:** F1 Email forwarding; §0.5; M-046.
- **Depends on:** T-P3-019
- **Goal:** Turn detection on from evidence only.
- **Acceptance criteria:**
  - Gmail's confirmation sender identity and link host are recorded with evidence from real, consented samples, and remote config is filled from that evidence only.
  - A redacted sample becomes a regression fixture; the flag is enabled per environment after the fixture passes.
- **Verification:** `pnpm turbo run test --filter=@finly/inbound-email`; `pnpm --filter @finly/web test:e2e`.
- **Status:** blocked (GAP-045).

### S-P3-04 Share and upload capture

### T-P3-021 · Capture create API for share, upload and shortcut channels (M)

- **Slice:** S-P3-04
- **Spec:** F1 channels table (share a screenshot or text, App Intent text capture, upload); §3.4; F10 acceptance ("Retrying a sync after a network failure never duplicates a transaction."); ADR-064; API `POST /v1/captures`, `POST /v1/captures/{captureEventId}/upload-complete`; M-027, M-041, M-047, M-052, M-077.
- **Depends on:** T-P3-005, T-P3-007, S-P2-04
- **Goal:** One endpoint accepts shared or uploaded text and images from every channel except the Android listener, idempotently and within safe limits.
- **Acceptance criteria:**
  - `CaptureCreate` accepts channels `ios_share`, `android_share`, `web_upload` and `shortcut`; entries posted from these captures carry the same journal source (ADR-064).
  - Text (at most 4 KB) is stored encrypted in `raw_payload_enc` with raw retention. A `parsedOnDevice` candidate is validated against the bounded schema (M-041) and accepted only when its template id and semver are enabled for that channel. Text without one is parsed in `capture-parse` with `share_text` templates. A synthetic `demo_bank` `share_text` template and samples are added, and both interpreters stay identical on 100% of the corpus.
  - Images declare content type (allowlist), size (cap) and SHA-256, and get a short-lived signed PUT to the upload prefix (M-027). `upload-complete` checks the stored object's size, type and magic bytes and queues `capture-parse`; with `ml.ocr` off it returns `403 feature_disabled` and deletes the object.
  - The same `clientCaptureId` twice yields one capture event; an `Idempotency-Key` replay returns the stored response.
  - A per-user quota on image captures (M-077); capture coverage counts by channel and source.
  - The T-P3-007 time-travel test is extended to share text and images.
  - `test:authz` rows: the capture credential is refused on both routes.
- **Verification:** `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; contract gate; `pnpm conformance`; `pnpm turbo run test:scrub`.
- **Status:** todo.
- **Notes:** The web sends pasted text without `parsedOnDevice` because it keeps no signed registry cache. This narrows ARCHITECTURE 4.1 ("Text: TypeScript interpreter on the device") for the web and is recorded as an ADR-064 amendment.

### T-P3-022 · Screenshot OCR in `capture-parse` with the ML mock (M)

- **Slice:** S-P3-04
- **Spec:** F1 channels ("Share a screenshot or text (OCR, then parse)"); ADR-032; M-032, M-049, M-051, M-052; THREAT_MODEL 8.4 (image decode path); GAP-004.
- **Depends on:** T-P3-021, S-P0-07
- **Goal:** An uploaded screenshot becomes a pending candidate through the ML mock's OCR and the TypeScript interpreter.
- **Acceptance criteria:**
  - The worker decodes images with pixel, memory and time limits and rejects decompression bombs. The decoder library is unverified; it is chosen and justified here (ADR-003).
  - OCR goes to the ML service through its provider interface with service authentication. The fixture mock covers success, failure and timeout; responses are validated with zod against the ML OpenAPI snapshot (M-049); a failure leaves an item the user can enter by hand.
  - OCR text runs through `share_text` templates (4 KB cap). The candidate has `parser_kind = ocr_template`, and the database check keeps auto-confirm away from it (M-032).
  - Injection strings in OCR fixtures stay data.
  - DEMO: a DEMO transfer-receipt screenshot and its OCR fixture yield a correct pending `demo_bank` candidate.
  - `ml.ocr` is on locally with the mock and off by default elsewhere (API 1.12). A short fuzz run over the decode path passes.
- **Verification:** `pnpm turbo run test --filter=@finly/worker`; `pnpm --filter @finly/worker fuzz`; `pnpm --filter @finly/api test:integration`; `uv run pytest` in `services/ml` when its fixtures change.
- **Status:** todo.

### T-P3-023 · Production iOS share extension (M)

- **Slice:** S-P3-04
- **Spec:** F1 iOS Share Extension ("Accept images and text. Run OCR and parsing in the main app or on the server, because extensions have tight memory limits. Pass data through the App Group and confirm inside the app."); §3.1; ADR-029; M-052, M-070; facts MOB-06, MOB-13, MOB-21, ios-04-share-extension-memory.
- **Depends on:** S-P0-11
- **Goal:** Turn the P0 spike into a shippable extension.
- **Acceptance criteria:**
  - Native Swift target through `@bacons/apple-targets` 5.0.0 (fact MOB-13) with `ios.enableSceneSupport` on (expo 57.0.23 or later, fact MOB-06). No JavaScript runtime, no network, no tokens, and no `UIBackgroundModes` key (fact ios-04-share-extension-memory).
  - Activation accepts images and plain text only, with an item-count limit; text over 4 KB is refused with a short message.
  - Images are downscaled (maximum dimension as an engineering default) and re-encoded, dropping metadata including location; a unit test reads the output's metadata (M-052).
  - It writes one JSON item file and the image into the App Group inbox with the file protection class chosen here (unverified today; recorded as an ADR-029 amendment with its source), then completes and tells the user that review happens in Finly.
  - Peak memory, measured on the oldest supported iPhone, stays within the budget from the S-P0-11 spike; the measurement is recorded in `docs/PROGRESS.md`.
- **Verification:** `pnpm --filter @finly/mobile test:ios`; `eas build --profile preview --platform ios`; device measurement.
- **Status:** todo.

### T-P3-024 · App Group drain into the outbox (M)

- **Slice:** S-P3-04
- **Spec:** F1 iOS Share Extension ("confirm inside the app"); §4 local-first; ADR-016, ADR-029; DATA_MODEL 6.1, 6.2, 6.5; M-070.
- **Depends on:** T-P3-021, T-P3-023, S-P1-03
- **Goal:** The app moves each shared item into its outbox exactly once and removes the files.
- **Acceptance criteria:**
  - `app-group-inbox` drains on start and on foreground. Per item, one local transaction writes the `drafts` row (kind `capture`), the `outbox` row with its `Idempotency-Key` and, for an image, an `attachment_uploads` row; the files are deleted only after it commits.
  - The item id is the `clientCaptureId`, so a crash between commit and delete, or a second drain, never creates a second capture (test).
  - Text is parsed on the device with the cached signed registry's `share_text` templates and sent as `parsedOnDevice`; unmatched text is sent as is.
  - Images upload by signed URL, resuming after network loss, then call `upload-complete`. With `ml.ocr` off (production until GAP-004), images are not uploaded, the user is offered manual entry, and the file is deleted.
  - Items captured offline sync later. Draft and outbox rows holding captured text are deleted once the server acknowledges them (DATA_MODEL 6.1, 6.5).
  - Sign-out and "Hapus data mentah" also delete undrained App Group files (M-070).
  - The capture-draft path is shared code that T-P3-025 and T-P3-028 reuse.
- **Verification:** `pnpm --filter @finly/mobile test:ios`; `pnpm --filter @finly/mobile test:e2e`.
- **Status:** todo.

### T-P3-025 · Android share target (M)

- **Slice:** S-P3-04
- **Spec:** F1 channels (share a screenshot or text on Android); ADR-029, ADR-052, ADR-064; M-052, M-072; fact MOB-13 (`expo-sharing` 57.0.22).
- **Depends on:** T-P3-024
- **Goal:** Android users can share a screenshot or text into Finly.
- **Acceptance criteria:**
  - `expo-sharing` 57.0.22 intent filters for single images and plain text; its experimental iOS receive-share stays off (fact MOB-13).
  - Received images are downscaled and re-encoded on the device, dropping metadata. The library is unverified; it is chosen and justified here (M-052).
  - Items go through the capture-draft path of T-P3-024 with channel `android_share`; text is parsed on the device.
  - `check:android-manifest` passes: no storage, SMS or contacts permission is added (M-072).
  - A test shares a DEMO image and DEMO text from another app and sees pending entries.
- **Verification:** `pnpm --filter @finly/mobile test:android`; `pnpm --filter @finly/mobile check:android-manifest`; `pnpm --filter @finly/mobile test:e2e`.
- **Status:** todo.

### T-P3-026 · Web upload with drag and drop (M)

- **Slice:** S-P3-04
- **Spec:** F1 channels (web "Upload"); §3.4 ("It supports email forwarding, uploads, imports and manual entry"); M-048, M-052, M-090.
- **Depends on:** T-P3-021, T-P3-011
- **Goal:** Web users capture from a screenshot or pasted text.
- **Acceptance criteria:**
  - An "Upload" entry with a file picker, a keyboard-accessible drop zone and a paste-text box (at most 4 KB).
  - Images are downscaled and re-encoded in the browser through canvas, a platform feature with no new dependency, which drops metadata (test); signed upload with SHA-256; channel `web_upload`.
  - Clear errors for unsupported types, oversize files and `ml.ocr` off; results appear in the web Review Inbox.
  - The service worker never caches uploads or captured text (M-090); the layout works from 360 px.
- **Verification:** `pnpm --filter @finly/web test:e2e`.
- **Status:** todo.

### S-P3-05 App Intent capture

### T-P3-028 · "Catat transaksi" App Intent (M)

- **Slice:** S-P3-05
- **Spec:** §3.1 ("an App Intent that accepts text so users can build Shortcuts personal automations where iOS allows it"); F1 channels ("App Intent text capture (Shortcuts)", optional on iOS); ADR-030; M-070; facts MOB-12, ios-03-app-intents-text.
- **Depends on:** T-P3-024, S-P0-11
- **Goal:** Ship the intent dark, enqueue-only, on the same path as the share extension.
- **Acceptance criteria:**
  - A Swift intent in the app target, as an inline module on SDK 57 and never a pod-based module (fact MOB-12), with a `String` parameter and an optional `IntentFile` (fact ios-03-app-intents-text).
  - It only enqueues an item in the App Group inbox format with source `shortcut`; authentication policy `alwaysAllowed`; `supportedModes` background on iOS 26 and later, and `openAppWhenRun` only below 26.
  - It reads the evaluated `capture.ios_app_intent` value that the app caches in the App Group. The flag is off by default; when off, the intent enqueues nothing and returns a short message.
  - Text over 4 KB, and files outside the extension's type and size limits, are refused.
  - The drain posts these items with channel `shortcut`. XCTest covers enqueueing and flag-off behaviour; an E2E test drains an intent item.
- **Verification:** `pnpm --filter @finly/mobile test:ios`; `pnpm --filter @finly/mobile test:e2e`; `eas build --profile preview --platform ios`.
- **Status:** todo.

### T-P3-029 · Device test of iOS 17+ Message and Email automations (S)

- **Slice:** S-P3-05
- **Spec:** §3.1 ("verify the available triggers per iOS version"); ADR-030; fact ios-02-shortcuts-triggers (partially verified; VERIFIED_FACTS engineering question 24).
- **Depends on:** T-P3-028
- **Goal:** Replace assumptions about Shortcuts triggers with device results.
- **Acceptance criteria:**
  - On physical devices from iOS 17 to the newest available version, automations with the Message trigger and with the Email trigger call "Catat transaksi" with DEMO content.
  - Recorded per iOS version as an ADR-030 amendment: whether each runs without asking, what Shortcut Input reaches the intent, and whether the Message trigger fires for alphanumeric sender IDs.
  - `capture.ios_app_intent` is limited in remote config to the iOS versions and triggers that passed; the rest stay off.
- **Verification:** device test report in `docs/PROGRESS.md`; `pnpm --filter @finly/mobile test:ios`.
- **Status:** todo.

### T-P3-030 · Automation setup guides (S)

- **Slice:** S-P3-05
- **Spec:** §3.1; ADR-030.
- **Depends on:** T-P3-029
- **Goal:** Users can build the automations that are known to work.
- **Acceptance criteria:**
  - Guides in Bahasa Indonesia and English only for the triggers T-P3-029 confirmed, with steps and screenshots from the tested iOS versions.
  - Shown only when `capture.ios_app_intent` is on for the device's iOS version; no guide promises automatic capture from an unconfirmed trigger.
- **Verification:** `pnpm --filter @finly/mobile test:e2e`.
- **Status:** todo.

### T-P3-031 · iOS 27 Notification trigger device test (S)

- **Slice:** S-P3-05
- **Spec:** §3.1; ADR-030; fact ios-02-shortcuts-triggers (iOS 27 Notification trigger with "App" and "Add Filter" options).
- **Depends on:** T-P3-030
- **Goal:** Decide from a device test whether the iOS 27 Notification trigger can be offered.
- **Acceptance criteria:**
  - On an iOS 27 device, a Notification-trigger automation filtered to a DEMO app posting a DEMO notification is tested for two things: whether it runs without confirmation, and what input reaches "Catat transaksi".
  - If both are confirmed, a guide variant is added behind the flag's iOS 27 constraint. Otherwise ADR-030 records the trigger as unsupported and no guide mentions it.
- **Verification:** device test report in `docs/PROGRESS.md`; `pnpm --filter @finly/mobile test:e2e` when a guide is added.
- **Status:** todo.

### S-P3-06 E-statement import

### T-P3-032 · Statement library spike (M)

- **Slice:** S-P3-06
- **Spec:** F1 E-statement import ("PDF (the file password is entered locally and never stored) and CSV"); ARCHITECTURE 4.1; API 2.3.2 "Protected statement PDFs"; ADR-003.
- **Depends on:** S-P0-08
- **Goal:** Choose, with evidence, how each platform unlocks protected PDFs on the device and how the worker extracts statements.
- **Acceptance criteria:**
  - For iOS, Android and the browser: a library or platform API that opens a password-protected PDF in memory and either re-saves it unprotected or extracts its text, tested with a DEMO protected statement, with licence, size and maintenance recorded, and memory and time measured on a low-end Android phone (the reference phone waits for GAP-009).
  - For the worker: the PDF text extraction library and the CSV parser (or a hand-written parser if simpler), each justified.
  - One new ADR records the choices, sources and measurements; each stays unverified until then.
  - A platform that can decrypt but not re-save uploads device-extracted text; T-P3-034 adds that `format` value as an additive change (API 1.1).
  - A platform with no workable on-device decryption gets a CONFLICT in `docs/OPEN_QUESTIONS.md` before any password reaches the server, with options A (CSV, or import the PDF where it can be decrypted) and B (send the password to the API, decrypt in request memory, never store, log or queue it), recommending A. That platform keeps `imports.pdf_device_unlock` off.
- **Verification:** `pnpm verify`; spike report in `docs/DECISIONS.md`.
- **Status:** todo.

### T-P3-033 · Statement reconciliation in `packages/domain` (M)

- **Slice:** S-P3-06
- **Spec:** F1 E-statement import ("reconciliation against existing entries that fills gaps without creating duplicates"); ARCHITECTURE 4.1; ADR-006, ADR-011.
- **Depends on:** S-P0-03, S-P2-04
- **Goal:** A pure function classifies each statement row as match, gap or ambiguous without guessing.
- **Acceptance criteria:**
  - Input: one account's rows (local date, direction, amount in minor units, optional reference and balance-after) and that account's posted and pending entries in the date range. Output per row: `match` with exactly one entry, `gap`, or `ambiguous` with its possible matches.
  - A match needs the same local date in the user's timezone, the same amount and the same direction. References must be equal when both exist, conflicting references never match, and more than one possible entry makes the row ambiguous.
  - No entry is matched to two rows.
  - Property tests: re-running on a statement whose gaps were all posted gives only matches (re-import changes nothing); results are deterministic; identical rows on one day never share an entry.
  - Table-driven cases: identical amounts on one day, rows near midnight in each supported timezone, captured amounts with sen.
- **Verification:** `pnpm turbo run test --filter=@finly/domain`.
- **Status:** todo.

### T-P3-034 · Import jobs: schema, create, upload and cancel (M)

- **Slice:** S-P3-06
- **Spec:** F1 E-statement import; F18 import (part); API 2.3.2 imports; DATA_MODEL `import_jobs`, 3.9; M-047, M-052, M-077.
- **Depends on:** T-P3-007, T-P3-032, S-P2-04
- **Goal:** Users can start, upload and cancel a statement import, and no password can ever travel to the server.
- **Acceptance criteria:**
  - Migration: `import_jobs` as in DATA_MODEL 3.4 with RLS `own`, `capture_events.import_job_id`, and the fields the API's `ImportRow` and `ImportJob` need but DATA_MODEL lacks (row reconciliation, resolution, matched and possible entries; `ambiguous_count`), plus an `import_jobs` transition trigger. Recorded as a DATA_MODEL amendment ADR.
  - Routes: create (returns a signed upload), upload-complete, get, list and cancel, with compare-and-set status changes (`409 invalid_state` for disallowed transitions).
  - No request schema carries a password: a contract test fails if any imports schema in the emitted document gains a password-like field (M-047).
  - An encrypted PDF at `upload-complete` ends `failed` with `errorCode pdf_encrypted`; the server never tries to decrypt.
  - File size cap, content type and magic-byte check (M-052); a per-user import quota (M-077).
  - The uploaded file follows raw retention and the T-P3-007 purge; `test:authz` rows for each route.
- **Verification:** `pnpm --filter @finly/db db:check`; `pnpm --filter @finly/db test:rls`; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; contract gate.
- **Status:** todo.

### T-P3-035 · `import-parse`: extraction, DEMO templates and row validation (M)

- **Slice:** S-P3-06
- **Spec:** F1 E-statement import ("per-bank templates, a preview"); F1.7; ADR-026 (`import_csv`, `import_pdf`); M-041, M-047; THREAT_MODEL 8.4.
- **Depends on:** T-P3-033, T-P3-034
- **Goal:** An uploaded statement becomes validated, enriched and reconciled preview rows.
- **Acceptance criteria:**
  - The job, idempotent on the outbox event id, extracts rows from CSV or PDF text with the T-P3-032 libraries under size, row-count and time caps, and applies the account's `import_csv` or `import_pdf` template, gated by `capture.template.<template_id>`.
  - Every row is validated with zod (bounded fields, M-041) before it becomes a `capture_events` row (channel `import`) and a `parsed_candidates` row. The original file is deleted from storage once extraction succeeds (M-047).
  - Rows get F1.7 enrichment for the import's account (fees, own-account transfer pairs, merchant and category) without auto-confirm, then the T-P3-033 reconciliation; the job ends `preview_ready` with its counts.
  - An unknown layout ends `failed` with a stable `errorCode`, never a guess.
  - Seed: synthetic DEMO CSV and PDF templates (`is_synthetic_only`) and DEMO statements, one protected with a DEMO password. No real bank template exists.
  - Capture coverage counts the `import` channel by source.
- **Verification:** `pnpm turbo run test --filter=@finly/worker`; `pnpm --filter @finly/parsers templates:check`; `pnpm conformance`; `pnpm --filter @finly/api test:integration`; `pnpm turbo run test:scrub`.
- **Status:** todo.

### T-P3-036 · Import preview rows and ambiguous-row resolution (S)

- **Slice:** S-P3-06
- **Spec:** F1 E-statement import ("a preview"); API `GET /v1/imports/{importId}/rows`, `PATCH /v1/imports/{importId}/rows/{rowId}`.
- **Depends on:** T-P3-035
- **Goal:** The user sees each row's classification and decides ambiguous ones.
- **Acceptance criteria:**
  - Rows are listed with the `reconciliation` filter and cursor pagination (day desc, id desc).
  - Resolution is `use_match` (only with one of that row's possible matches), `create` or `skip`, and is allowed only while the job is `preview_ready`.
  - `test:authz` rows for both routes.
- **Verification:** `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; contract gate.
- **Status:** todo.

### T-P3-037 · Import commit: post gaps, link matches (M)

- **Slice:** S-P3-06
- **Spec:** F1 E-statement import ("fills gaps without creating duplicates"); F10 acceptance ("Every account balance equals the sum of its posted lines at all times", "Retrying a sync after a network failure never duplicates a transaction."); F1 acceptance ("An own-account transfer, such as a BCA to GoPay top-up, never appears as spending in reports."); ADR-008, ADR-027; API `POST /v1/imports/{importId}/commit`.
- **Depends on:** T-P3-036, S-P1-02
- **Goal:** Committing an import fills exactly the gaps and changes nothing on a repeat.
- **Acceptance criteria:**
  - Commit is refused while any ambiguous row is unresolved. In one transaction it posts each `gap` row and each row resolved `create` through `postEntries` with source `import` and deterministic keys, links each `match` and `use_match` row to its entry as provenance (`capture_links`, `link_kind = matched`), and skips `skip` rows.
  - A matched `pending_review` entry stays pending for the user to confirm; only its provenance is added.
  - A commit retried after a lost response, and a second commit, post nothing. Re-importing the same statement gives only matches, and its commit posts nothing.
  - Synthetic top-up: a DEMO bank statement debit that pairs with a DEMO e-wallet credit posts as a transfer and never counts as spending.
  - `test:invariants` and the P1 property test (balances equal counted lines, aggregates equal lines) pass on random ledgers that include imports.
- **Verification:** `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/db test:invariants`; `pnpm turbo run test --filter=@finly/backend`.
- **Status:** todo.
- **Notes:** Money correctness: every posting goes through `postEntries`; nothing edits posted lines (ADR-008).

### T-P3-038 · On-device PDF unlock interface, mock and flag (S)

- **Slice:** S-P3-06
- **Spec:** F1 E-statement import ("the file password is entered locally and never stored"); API 2.3.2; M-047, M-083.
- **Depends on:** T-P3-032, S-P0-09
- **Goal:** Clients can unlock a protected PDF behind a mock, and the password provably stays on the device.
- **Acceptance criteria:**
  - An unlock interface in mobile and in web, each with a fixture mock. The client flag `imports.pdf_device_unlock` comes from `/v1/config`, defaults off with a fail-closed compiled default, and is on locally with the mock.
  - While the flag is off, the import flow offers only CSV or an unprotected PDF.
  - The password lives in memory only for the unlock call and is cleared afterwards. Tests assert it never appears in SQLite, the outbox, drafts, secure storage, logs, analytics, Sentry events or requests to the mock API.
- **Verification:** `pnpm turbo run test --filter=@finly/mobile --filter=@finly/web`; `pnpm turbo run test:scrub`.
- **Status:** todo.

### T-P3-039 · Platform PDF unlock adapters (M)

- **Slice:** S-P3-06
- **Spec:** F1 E-statement import; API 2.3.2; M-047.
- **Depends on:** T-P3-032, T-P3-038
- **Goal:** Real on-device unlocking on each platform the spike cleared.
- **Acceptance criteria:**
  - An adapter for each platform where T-P3-032 succeeded. The DEMO protected statement unlocks with its DEMO password on iOS, Android and the web; a wrong password shows an error and uploads nothing.
  - The output is the unprotected PDF or device-extracted text, as T-P3-032 decided, uploaded through the normal signed upload; decrypted bytes stay in memory or in temporary files deleted after upload.
  - The flag turns on per platform only after its adapter passes. A platform without an adapter stays off under the T-P3-032 CONFLICT.
- **Verification:** `pnpm --filter @finly/mobile test:ios`; `pnpm --filter @finly/mobile test:android`; `pnpm --filter @finly/web test:e2e`.
- **Status:** todo.

### T-P3-040 · Import on mobile (M)

- **Slice:** S-P3-06
- **Spec:** F1 E-statement import; §3.1 (import is an iOS capture channel); F18 import (part).
- **Depends on:** T-P3-037, T-P3-038
- **Goal:** Mobile users import a statement from file to committed entries.
- **Acceptance criteria:**
  - Choose a file (document picker library unverified; chosen and justified here) and its account; a password prompt only for a protected PDF and only while the flag is on; upload with progress and resume.
  - The preview shows match, gap and ambiguous counts and rows; the user resolves ambiguous rows, then confirms or cancels.
  - `pdf_encrypted` and unsupported layouts are explained; screen-reader labels throughout.
  - E2E: the DEMO CSV fills gaps; importing it again changes nothing.
- **Verification:** `pnpm --filter @finly/mobile test:e2e`.
- **Status:** todo.

### T-P3-041 · Import on the web (M)

- **Slice:** S-P3-06
- **Spec:** F1 E-statement import; §3.4.
- **Depends on:** T-P3-037, T-P3-038
- **Goal:** Web users import a statement with the same flow.
- **Acceptance criteria:**
  - The same flow as T-P3-040 with drag and drop and full keyboard use, responsive from 360 px.
  - E2E with the DEMO CSV and the DEMO PDF: gaps filled, a second import changes nothing.
- **Verification:** `pnpm --filter @finly/web test:e2e`.
- **Status:** todo.

### T-P3-042 · Statement extraction fuzzing (S)

- **Slice:** S-P3-06
- **Spec:** THREAT_MODEL 8.4 ("CSV and PDF statement extraction ... No crash; rows validated before becoming captures"), 8.8 P3 gates.
- **Depends on:** T-P3-035, S-P0-10
- **Goal:** Crafted statements cannot crash the worker or smuggle invalid rows in.
- **Acceptance criteria:**
  - Fuzz targets for CSV extraction, PDF extraction and row validation, using the P0 setup, with short PR budgets and a longer nightly run.
  - No crash within the caps; invalid rows never become captures; every crash becomes a synthetic fixture with a regression test.
- **Verification:** `pnpm --filter @finly/worker fuzz`; `pnpm turbo run test --filter=@finly/worker`.
- **Status:** todo.

### T-P3-043 · Per-bank import templates from real statements (M)

- **Slice:** S-P3-06
- **Spec:** F1 E-statement import ("per-bank templates"); F1 acceptance (99% of the conformance corpus); ADR-026, ADR-065; M-044.
- **Depends on:** T-P3-035
- **Goal:** Enable real bank statement formats from evidence.
- **Acceptance criteria:**
  - In §17 order, templates are built from real, consented, redacted statements with a consent reference per sample.
  - Each passes the per-source 99% amount, direction and account gate on real samples, and rolls out per `capture.template.<template_id>` with two-person approval; banks without samples stay off.
- **Verification:** `pnpm conformance`; `pnpm --filter @finly/parsers templates:check`; `pnpm turbo run test --filter=@finly/worker`.
- **Status:** blocked (GAP-010, GAP-045).

### S-P3-07 Balance check

### T-P3-044 · Balance check on a captured balance-after (M)

- **Slice:** S-P3-07
- **Spec:** F10 Balance check ("When a captured event includes the balance after the transaction, compare it with the ledger balance. ... Never change balances silently."); ADR-007, ADR-008; M-034; API `Account.balanceCheck`.
- **Depends on:** T-P3-002, S-P2-04, S-P1-07
- **Goal:** Every posted capture that carries a balance-after is compared with the derived balance, and the result is stored without touching the ledger.
- **Acceptance criteria:**
  - DATA_MODEL has no place for the result, so a new table holds the account, capture event, captured balance, derived balance, difference, status (`match`, `mismatch`, `adjusted`) and the adjustment entry, with RLS `own`. The choice is recorded as a new ADR; computing on read was rejected because a "Sesuaikan" entry dated now cannot resolve a check taken earlier.
  - The check runs when a candidate with `balance_after_minor` is confirmed or linked and its entry is posted, against the account's posted lines up to and including its `occurred_at`; `pending_review` entries never count.
  - Posting or reversing an entry dated at or before an open mismatch re-runs that check, so a late capture clears a false mismatch.
  - The check writes no journal rows (test); amounts compare exactly in minor units, sen included.
  - `Account.balanceCheck` shows each account's latest check.
  - Tests: a matching DEMO capture gives `match`; after a transaction is deleted, the next capture gives `mismatch` with the exact difference; a late capture clears it.
- **Verification:** `pnpm --filter @finly/db db:check`; `pnpm --filter @finly/db test:rls`; `pnpm turbo run test --filter=@finly/backend --filter=@finly/worker`; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/db test:invariants`; contract gate.
- **Status:** todo.

### T-P3-045 · "Saldo tidak cocok" and "Sesuaikan" (M)

- **Slice:** S-P3-07
- **Spec:** F10 Balance check ("On a mismatch show "Saldo tidak cocok" with the difference and a one-tap "Sesuaikan" that posts an adjustment entry."); F9 "Mode privasi"; F11 system category Penyesuaian saldo; DATA_MODEL 5.3; API `POST /v1/accounts/{accountId}/balance-adjustments`; M-034.
- **Depends on:** T-P3-044
- **Goal:** The user sees a mismatch and fixes it with one tap, and only by that tap.
- **Acceptance criteria:**
  - The account list and detail on mobile and web show "Saldo tidak cocok" with the difference in `id-ID` format; "Mode privasi" masks the difference like any amount.
  - "Sesuaikan" sends `captureCandidateId`. The server posts a "Penyesuaian saldo" adjustment of exactly the recorded difference, ignoring client arithmetic and later entries, and marks the check `adjusted`; an `Idempotency-Key` replay posts nothing.
  - The account balance changes by exactly the difference, the entry balances, and Penyesuaian saldo stays out of spending and pickers.
  - Nothing is adjusted without the tap (M-034).
  - E2E on mobile and web with the DEMO mismatch.
- **Verification:** `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/db test:invariants`; `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`.
- **Status:** todo.

### T-P3-046 · Balance check from statement imports (S)

- **Slice:** S-P3-07
- **Spec:** F10 Balance check; API commit ("balance-after rows feed the F10 balance check").
- **Depends on:** T-P3-037, T-P3-044
- **Goal:** A statement's closing balance is checked like a captured balance.
- **Acceptance criteria:**
  - At commit, the last committed row in statement order that carries a balance-after is checked against the derived balance at the end of that row's local day, because statement rows carry dates, not times. The rule is added to the T-P3-044 ADR.
  - A DEMO statement whose closing balance disagrees shows "Saldo tidak cocok" after commit; the correct DEMO statement shows no warning.
- **Verification:** `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/mobile test:e2e`.
- **Status:** todo.

### S-P3-08 Capture onboarding for iOS and web

### T-P3-047 · Capture setup step on iOS (M)

- **Slice:** S-P3-08
- **Spec:** F9 step 6 ("iOS and web: email forwarding setup and a short Share Extension demo, with a plain explanation that iOS does not let apps read notifications (Section 3.1)"); §3.1 ("Say this plainly during onboarding."); F9 first-run ("resumable, skippable where it makes sense, each step measured"); ADR-047; M-091; fact ios-01-no-notification-sms-api.
- **Depends on:** T-P3-010, T-P3-023, S-P1-09
- **Goal:** New iOS users learn what Finly can capture on iOS and set up forwarding in the first run.
- **Acceptance criteria:**
  - On iOS the `capture_setup` step shows the plain explanation (copy in `id` and `en`, reviewed by product), the T-P3-010 email forwarding setup inline, and a short Share Extension demo made of illustrated steps bundled with the app, with no video download.
  - The "Catat transaksi" guide appears only when `capture.ios_app_intent` is on for that iOS version; no Android capture content appears on iOS.
  - The step follows the goal-choice order (F9 step 4), can be skipped, resumes after an app restart, and records done or skipped server-side with one catalogued analytics event (enum properties only).
- **Verification:** `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/mobile test:ios`; `pnpm turbo run test:scrub`.
- **Status:** todo.

### T-P3-048 · Capture setup step on the web (S)

- **Slice:** S-P3-08
- **Spec:** F9 step 6 (web); §3.1; §3.4.
- **Depends on:** T-P3-010, T-P3-026, S-P1-09
- **Goal:** New web users set up forwarding and find upload in the first run.
- **Acceptance criteria:**
  - The web `capture_setup` step shows the email forwarding setup, the Share Extension demo and the plain iOS explanation that F9 step 6 lists for the web, plus a pointer to Upload (§3.4).
  - Skippable and resumable, with one catalogued analytics event; keyboard and screen-reader accessible.
- **Verification:** `pnpm --filter @finly/web test:e2e`; `pnpm turbo run test:scrub`.
- **Status:** todo.

### Checkpoint

### T-P3-999 · Checkpoint (S)

- **Slice:** all P3 slices
- **Spec:** plan.md "Checkpoint P3"; §0.3.
- **Depends on:** T-P3-001 to T-P3-013, T-P3-016 to T-P3-019, T-P3-021 to T-P3-026, T-P3-028 to T-P3-042, T-P3-044 to T-P3-048
- **Goal:** Demonstrate and verify P3, then record the result so P4 can start.
- **Acceptance criteria (demonstration):**
  1. The same DEMO transaction sent as a replayed notification and as a fixture email yields exactly one entry with both provenance records.
  2. A fixture failing DKIM or ARC is marked "unverified" and is never auto-confirmed; mail to an unknown or rotated address is deleted.
  3. A time-travel test shows raw email gone after the retention period.
  4. The share extension builds on EAS with UIScene enabled and hands a screenshot to the app, which shows a pending entry from the OCR mock (development build against the local stack with `ml.ocr` on).
  5. Importing a DEMO statement fills gaps without duplicates; re-importing it changes nothing; a balance mismatch shows "Saldo tidak cocok".
  6. `docs/DECISIONS.md` holds the P3 decisions: the SNS signature procedure and mail verification rule (ADR-028), the App Group file protection class (ADR-029), the Shortcuts device results (ADR-030), the web text-parsing amendment (ADR-064), the statement libraries, the import fields and the balance-check storage.
  7. Blocked tasks T-P3-014, T-P3-015, T-P3-020 and T-P3-043 are listed with their GAP ids in `tasks/todo.md`, and `docs/PROGRESS.md` records the date, commands, results and approver.
- **Verification:**

  ```text
  pnpm verify
  pnpm conformance
  pnpm --filter @finly/parsers templates:check
  pnpm --filter @finly/db db:check
  pnpm --filter @finly/db test:rls
  pnpm --filter @finly/db test:invariants
  pnpm --filter @finly/api openapi:emit
  pnpm --filter @finly/api openapi:validate
  pnpm --filter @finly/api-client generate && git diff --exit-code packages/api-client
  pnpm --filter @finly/api test:integration
  pnpm --filter @finly/api test:authz
  pnpm turbo run test --filter=@finly/inbound-email --filter=@finly/worker
  pnpm turbo run test:scrub
  pnpm --filter @finly/mobile test:ios
  pnpm --filter @finly/mobile test:android
  pnpm --filter @finly/mobile check:android-manifest
  pnpm --filter @finly/mobile test:e2e
  pnpm --filter @finly/web test:e2e
  eas build --profile preview --platform ios
  ```

- **Status:** todo.
- **Notes:** Production accepts no bank mail and no real statement template until GAP-044, GAP-045 and GAP-010 close; the checkpoint proves the machinery on DEMO data only.
