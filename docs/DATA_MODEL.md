# Finly data model

Status: Draft for approval (2026-09-28)

**Scope.** This document is the §0.1 `docs/DATA_MODEL.md`: conventions, one ERD per domain, table definitions for every entity in §5 and in the planning brief, state machines, ledger invariants, the F8 posting rules as concrete journal lines, the mobile local schema, and migration, seed and backup rules. It covers §4 (Data), §5, F1 to F14, F15 up to where the text stops, and F16 to F21 only as far as their one-line scope in §2 and the cross-references elsewhere (guests in F3, F4 and F6; DataExportJob and DeletionRequest in §5; the admin console in §4 and F1; Notification and NotificationPreference in §5; receivable and payable subtypes in §5). Missing sections are not designed here: §7 (split algorithm, the Andi, Budi and Citra worked example and the multi-payer settlement plan; this document uses provisional ADR-033 and ADR-034, GAP-002 and GAP-003), §8 (receipt pipeline, AI fallback and classifier details, GAP-004 to GAP-007), §11 (GAP-008), §12 (backup and performance targets, GAP-009), §17 (source priorities, GAP-010), the rest of F15 (GAP-011) and the detail of F16 to F21 (GAP-012 to GAP-017). Where a column depends on a gap, the table says so. Deviations from the planning brief are listed in section 8.

**Contents**

1. [Conventions](#1-conventions)
2. [ERDs](#2-erds)
3. [Table definitions](#3-table-definitions)
4. [Ledger invariants](#4-ledger-invariants)
5. [F8 posting rules as journal lines](#5-f8-posting-rules-as-journal-lines)
6. [Mobile local schema](#6-mobile-local-schema)
7. [Migrations, seed data, backup and restore](#7-migrations-seed-data-backup-and-restore)
8. [Deviations and questions](#8-deviations-and-questions)

---

## 1. Conventions

### 1.1 Naming

- Tables are snake_case plural nouns (`journal_entries`); join tables are `<a>_<b>` plural (`journal_entry_tags`). Prose uses the spec's PascalCase entity names (JournalEntry).
- Columns are snake_case. Foreign keys are `<singular>_id`. Per-user ledger and planning rows use `owner_user_id`; identity rows about the user themselves use `user_id`.
- Booleans are `is_*` or `has_*`. Enums are `text` columns with a CHECK generated from the zod enum in `packages/validation`; values are lower snake_case exactly as the spec spells them (`pending_review`, `tax_pb1`, `flip_request_link`).
- Constraint and index names: `<table>_pkey`, `<table>_<cols>_key` (unique), `<table>_<cols>_idx`, `<table>_<col>_fkey`, `<table>_<rule>_check`.
- Foreign keys are `ON DELETE RESTRICT`. The only `CASCADE` is from child rows of a bill to `bills`, and a trigger (`bills_delete_draft_only_check`) allows deleting a bill only while it is a draft.

### 1.2 Standard columns

Table definitions below list only the table's own columns. These markers stand for the standard ones:

| Marker | Columns |
|---|---|
| `[id]` | `id uuid PRIMARY KEY`, a UUIDv7 from `newId()` in `packages/domain` (ADR-005). Every table has it, including join and aggregate tables, which also get a unique natural key. |
| `[ts]` | `created_at timestamptz NOT NULL DEFAULT now()`, `updated_at timestamptz NOT NULL DEFAULT now()`, the latter maintained by the shared trigger `set_updated_at()`. |
| `[c]` | `created_at` only, for rows that are never updated. Tables described as append-only also reject UPDATE and DELETE by trigger; the trigger lets `finly_worker` delete only during account deletion or a retention purge. |
| `[v]` | `version integer NOT NULL DEFAULT 1 CHECK (version >= 1)`, incremented on every update with `UPDATE ... WHERE id = $1 AND version = $2` (ADR-017). |
| `[arch]` | `archived_at timestamptz NULL`. User-visible "delete" of the row is archival (ADR-053). |

Column tables use `NN` for NOT NULL; anything not marked `NN` is nullable. `FK x` means a foreign key to `x.id`.

### 1.3 Identifiers

- Primary keys are UUIDv7 generated in application code, on the phone for offline creates, so a retried create is naturally idempotent (ADR-005). The server validates the format and never trusts the embedded time for ordering or security. The API exposes plain lowercase UUID strings.
- Bearer capabilities are not ids: circle invite tokens, guest bill tokens, inbound email local parts, refresh tokens and step-up nonces are 256-bit random values (base64url; inbound local parts in lowercase base32), stored as SHA-256 hashes in `bytea` with `expires_at` and `revoked_at` where they expire. Section 8 lists one exception for inbound addresses.
- Usernames are unique on `lower(username)`; the reserved-word list lives in `packages/validation`.

### 1.4 Time

- Instants are `timestamptz` in UTC named `*_at`: `occurred_at` for when money moved, `posted_at`, `voided_at`, `revoked_at`, `archived_at`, `deleted_at` (ADR-011).
- Local calendar values are `date` columns named `*_on` (`due_on`, `period_start_on`). A month is stored as its first local day in `month_on`.
- Local days and months are computed in the owner's IANA timezone from `profiles.timezone` (`Asia/Jakarta` by default; `Asia/Makassar` and `Asia/Jayapura` supported, §5) by pure functions in `packages/domain`. Aggregates store the local day at posting time (`ledger_daily_aggregates.day_on`); a timezone change starts the `aggregates-rebuild` job for that user (ADR-010, section 4).
- JSON carries instants as RFC 3339 UTC with `Z` and milliseconds, and local dates as `YYYY-MM-DD`.

### 1.5 Money

- Every amount is `<name>_minor bigint` in ISO 4217 minor units with `currency char(3) NOT NULL` on the same row; a row with several amounts has one currency that they all share. Child rows repeat the parent's currency and a composite foreign key (`(bill_id, currency) REFERENCES bills (id, currency)`, `(ledger_account_id, owner_user_id, currency) REFERENCES ledger_accounts (id, owner_user_id, currency)`) makes a currency mismatch impossible.
- IDR has exponent 2, so amounts are stored in sen: Rp 50.000 is `5000000` (fact S4-19; ADR-007, proposed pending GAP-020). The UI formats `id-ID` with 0 fraction digits.
- Whole-rupiah rule: user-entered and bill amounts must be whole rupiah, enforced by `<table>_idr_whole_rupiah_check`: `currency <> 'IDR' OR <col> % 100 = 0`. It applies to `bills` and its child tables, `obligations`, `settlements`, `budgets`, `goals`, `goal_contributions`, `recurring_rules`, `recurring_occurrences`, `auto_confirm_rules` and the credit-card fields on `ledger_accounts`. It does not apply to `journal_lines`, `parsed_candidates` or `ledger_daily_aggregates`, because captured and imported amounts keep sen as printed. When a captured payment with sen becomes a bill payment, `bill_payers` stores it truncated to whole rupiah and the ledger still credits the exact captured amount, with the sen on the payer's own expense line (5.1).
- Rates are `<name>_bps integer` (basis points). Quantities are `qty_milli bigint` (thousandths). Assignment weights are `weight integer > 0`. The split allocation unit is `rounding_unit_minor bigint` (Rp 1 = `100`; §5 options Rp 1, Rp 100, Rp 500 and Rp 1.000 are `100`, `10000`, `50000`, `100000`).
- Only `journal_lines.amount_minor` is signed (debit positive, credit negative). Every other amount column has `CHECK (<col> >= 0)` and a separate direction column where direction matters. Amounts that are absent by nature (a printed total not found on the receipt, a balance-after not present in the notification) are NULL, never zero (section 8).
- JSON money is `{ "amountMinor": "5000000", "currency": "IDR" }` with `amountMinor` matching `^-?[0-9]{1,18}$`. Domain code uses `bigint` through the `dinero.js/bigint` wrapper in `packages/domain` (ADR-006). SQL never sums money into floating point; the mobile SQLite stores amounts as text for the same reason (section 6).

### 1.6 Versioning and concurrency

- Versioned aggregate roots carry `[v]`: `bills`, `payment_methods`, `circles`, `profiles`, `budgets`, `goals`, `recurring_rules`, `categories`, `category_rules`, `ledger_accounts`. The API returns `ETag: "<version>"` and requires `If-Match` on PATCH, PUT and DELETE; a mismatch is `409 version_conflict` (ADR-014, ADR-017).
- Self-claim (F3) does not write the whole bill: claim and unclaim are set operations on `item_assignments` applied under `SELECT ... FOR UPDATE` on the bill row, each bumping `bills.version` (ADR-017).
- Status machines that are not versioned roots (`obligations`, `settlements`, `parsed_candidates`, `deletion_requests`, `data_export_jobs`) change state by compare-and-set: `UPDATE ... SET status = $new WHERE id = $1 AND status = $expected`. Zero rows updated means the transition lost a race and the API returns `409 version_conflict` with the current row. The allowed transitions are in section 3.9 and are also checked by a `BEFORE UPDATE` trigger per table.

### 1.7 Deletion

Per ADR-053:

- **Ledger rows are never deleted** while the account exists. Corrections are reversing or adjusting entries (section 4).
- **Archival** (`[arch]`, history kept) for ledger accounts, payment methods, goals, categories, circles, budgets and recurring rules.
- **Soft delete** (`deleted_at`, content cleared, tombstone kept) only for `messages`, `reactions`, `insight_cards` and user-scope `category_rules`.
- **Hard delete** for raw capture payloads after retention, "Hapus data mentah", expired tokens and idempotency keys, discarded bill drafts, and full account deletion. Account deletion hard-deletes the user's rows in dependency order under a running `deletion_requests` row and destroys the user's data key (crypto-shredding, ADR-013). The user's friendships and blocks are deleted. Rows in other users' records that point at the deleted user (circle memberships, bill participants, obligations, counterparties, messages) are pseudonymized: the user reference becomes NULL and `party_deleted_at` or `pseudonymized_at` is set. What happens to open obligations with a deleted user is GAP-015.

### 1.8 Audit trail

- `[ts]` on mutable rows; `[c]` on append-only rows. Rows written by someone other than the owner carry the actor (`created_by_user_id`, `marked_by_user_id`, `confirmed_by_user_id`).
- Money history is the ledger itself: reversals and adjustments reference what they correct, so edit history is the entry chain (F10).
- Domain audit trails are append-only tables: `bill_events`, `bill_versions`, `payment_method_change_logs`, `consent_records`, `debt_simplifications`.
- Security and staff audit is `audit_logs` (append-only, no financial values): sign-ins, new-device approvals, re-authentication, payment-method reveals (viewer, method, context, never the number), phone or email changes, exports, deletion steps, staff access with reason and expiry, registry releases, and feature-flag changes mirrored from Unleash (ADR-048).

### 1.9 Encryption at rest

All storage is encrypted by RDS and S3 with KMS keys in ap-southeast-3 (ADR-013, ADR-020; fact INF-01). On top of that, these columns are field-encrypted with AES-256-GCM under the data key of the user the value belongs to, wrapped by KMS and stored in `data_keys`:

| Table | Encrypted columns (`*_enc bytea`) | Lookup or masking columns |
|---|---|---|
| `payment_methods` | `account_number_enc` (bank account number, or e-wallet phone or ID), `holder_name_enc`, `flip_request_url_enc` | `account_number_bidx`, `account_last4`, `holder_initials` |
| `payment_method_change_logs` | `account_number_enc`, `holder_name_enc` | `account_last4` |
| `settlements` | `destination_snapshot_enc` (creditor's key) | `destination_last4` |
| `auth_identities` | `phone_enc`, `email_enc`, `apple_refresh_token_enc` | `phone_bidx`, `email_bidx` |
| `otp_challenges` | `destination_enc` (system key, because the user may not exist yet) | `destination_bidx` |
| `bill_participants` | `guest_phone_enc` (bill creator's key) | none |
| `capture_events` | `raw_payload_enc` (small payloads; large ones are S3 objects under SSE-KMS with a 7-day lifecycle) | `fingerprint_hmac` on candidates |
| `email_forwarding_setups` | `confirmation_code_enc`, `confirmation_link_enc` | none |
| `inbound_addresses` | `local_part_enc` (section 8) | `local_part_hash` |
| `devices` | `step_up_secret_enc` | none |
| `web_push_subscriptions` | `endpoint_enc`, `p256dh_enc`, `auth_enc` | `endpoint_hash` |
| `template_samples` | `redacted_text_enc` (donor's key, so it is shredded with the donor) | none |
| `data_subject_requests` | `notes_enc` (system key) | none |

- **Ciphertext format:** `version (1 byte) | key_version (4 bytes) | nonce (12 bytes) | ciphertext | tag (16 bytes)`, with additional authenticated data `<table>.<column>:<row id>` so a ciphertext copied to another row or column fails to decrypt.
- **Blind indexes** are HMAC-SHA256 under KMS-protected keys that are separate per purpose and versioned; a rotation job recomputes them.
  - `payment_methods.account_number_bidx` = HMAC(k_account, `owner_user_id:provider_code:digits`). It is scoped to the owner, which is all the uniqueness check needs, so the same number held by two users does not produce the same index.
  - `auth_identities.phone_bidx` and `otp_challenges.destination_bidx` = HMAC(k_phone, E.164); `email_bidx` = HMAC(k_email, trimmed lower-case address). These are global because sign-in must find the user.
  - `phone_lookup_hashes.phone_hmac` = HMAC(k_discovery, E.164), a separate key (ADR-044).
  - `parsed_candidates.fingerprint_hmac` = HMAC(k_fingerprint, canonical tuple) (ADR-027).
- **Keyed verifiers:** `otp_challenges.code_hmac` and `pin_credentials.verifier` are HMAC-SHA256 values under their own KMS-protected, versioned keys (`k_otp`, `k_pin`). A 6-digit code or PIN has only 10^6 values, so an unkeyed hash, however slow, can be brute-forced offline from a database dump or backup; without the key the stored value cannot be checked (3.1).
- **Not field-encrypted:** amounts, descriptions, merchant names and counterparty names stay searchable and aggregatable under storage encryption plus RLS (ADR-013).
- **Mobile:** SQLCipher with a random key in `expo-secure-store` (ADR-022; fact MOB-09). The Android capture queue uses AES-GCM under an Android Keystore key (ADR-024).

### 1.10 Data classification

| Class | Meaning | Handling |
|---|---|---|
| `public` | Reference data meant to be shown to any user | May be cached on devices and CDN |
| `internal` | Operational data with no personal content | Never exported to users |
| `personal` | Identifies or describes a person (UU 27/2022) | RLS, no raw values in logs, analytics or push |
| `specific` | Specific personal data: "data keuangan pribadi" under UU 27/2022 Pasal 4(2)(f) (fact LEG-01) | As personal, plus DPIA scope (GAP-035), field encryption where listed in 1.9, never in error bodies |

Every table in section 3 states its class. Chat messages are `personal`, but because free text may contain financial details they are handled like `specific` in logs and push.

### 1.11 Retention

The defaults below come from F1, ADR-053 and the brief. Values marked "engineering default" are operational choices that change no product behaviour; values tied to a gap wait for that gap.

| Data | Retention | Mechanism |
|---|---|---|
| Raw capture payloads on the server (`capture_events.raw_payload_enc`, S3 raw objects: email, shared screenshots and text, App Intent text, statement files) | At most 7 days by default, configurable (F1) | S3 lifecycle plus the daily `retention-purge` job; `raw_purged_at` is set |
| Raw notification text on Android | On the phone only, 7 days by default (engineering default mirroring F1; remote config) | Native queue cleanup (section 6.4) |
| "Hapus data mentah" | Immediate, on device and server | Job deletes raw payloads and clears `raw_payload_enc` |
| Ledger, bills, obligations, settlements, planning rows | Lifetime of the account | Hard delete on account deletion |
| Structured capture data (`parsed_candidates`, `capture_links`) | Lifetime of the account ("then keep only the structured data", F1); a shorter period for ignored candidates is a Privacy Center question (GAP-015) | Hard delete on account deletion |
| Receipt images and `receipt_extractions` | Lifetime of the bill until §8.1 and §11 say otherwise (GAP-005, GAP-008) | Hard delete on account deletion |
| `email_forwarding_setups` | 24 hours after detection (engineering default) | Purge job |
| `otp_challenges` | 24 hours after expiry (engineering default) | Purge job |
| `reauth_grants` | 24 hours after expiry (engineering default) | Purge job |
| `sessions` | 30 days after revocation or expiry (engineering default) | Purge job |
| `circle_invites`, `guest_access_tokens` | 30 days after expiry or revocation (engineering default); guest link expiry itself is GAP-017 | Purge job |
| `idempotency_keys` | 30 days (brief) | Purge job |
| `outbox_events` | 7 days after dispatch (engineering default) | Purge job |
| `change_feed` | 90 days (engineering default); a device whose cursor is older does a full resync | Purge job |
| `notifications` | No automatic purge until GAP-013 is decided | None yet |
| `data_export_jobs` files | 7 days after the file is ready (engineering default; GAP-015 may change it) | S3 lifecycle plus status `expired` |
| `consent_records`, `audit_logs`, `data_subject_requests`, `abuse_reports` | Period set with counsel (GAP-035); no automatic purge until then | None yet |
| `deletion_requests` | Kept as a tombstone with no personal data other than the user id, for restore replay (section 7.3) | None |
| Backups | Retention window set with GAP-009; it also bounds how long shredded data survives in backups | RDS configuration |

### 1.12 Row-level security

Application authorization in `packages/backend` is primary; RLS is defense in depth (ADR-012). Policies are declared in Drizzle schema code with `pgPolicy` and `pgRole` (fact S4-14) and read settings that the repository wrapper sets with `SET LOCAL` inside every transaction:

- `app.user_id` for user requests and per-user jobs; a cross-user business event (bill publish, settlement confirmation, simplification) switches it per affected ledger inside the one transaction.
- `app.guest_participant_id` for guest routes.
- `app.staff_id` and `app.staff_role` for `/admin/v1` routes.

**Roles.** `finly_migrator` owns the schema and runs migrations. `finly_app` (api, no BYPASSRLS). `finly_worker` (worker, inbound-email and the outbox relay; RLS on, sets `app.user_id` per affected user, plus system policies). `finly_admin_ro` (admin reads through audited views only). `finly_admin_rw` (admin writes to registry and workflow tables; added by this document, see section 8).

**Helper functions** are `SECURITY DEFINER`, `STABLE`, with a pinned `search_path`: `app_user_id()`, `is_circle_member(circle_id)` (active members), `circle_role(circle_id)`, `is_thread_member(thread_id)`, `can_view_bill(bill_id)` (creator, participant, payer, or active member of the bill's circle; drafts only for the creator, plus participants when `is_self_claim`), `is_blocked_between(a, b)`, `are_friends(a, b)`.

**Policy catalogue.** Each table in section 3 names one of these:

| Code | Rule |
|---|---|
| `own` | `owner_user_id = app_user_id()` (or `user_id` on identity tables) for SELECT, INSERT, UPDATE, DELETE, subject to the table's append-only or immutability triggers |
| `circle` | SELECT when `is_circle_member(circle_id)`; writes also need the role that F7 requires (`circle_role()` in `WITH CHECK`) |
| `thread` | SELECT when `is_thread_member(thread_id)`; INSERT also requires `NOT is_blocked_between` with the other member of a direct thread |
| `bill` | SELECT when `can_view_bill(bill_id)`; INSERT, UPDATE, DELETE by the bill creator. Other participants write only through definer functions: `claim_bill_item()` and `unclaim_bill_item()` (self-claim), `decline_bill()` ("Bukan tagihanku") and `set_bill_payer_account()` (a payer's own paying account) |
| `party` | SELECT when the viewer is debtor or creditor, or `can_view_bill(bill_id)`; writes by the party the transition belongs to |
| `pm` | Owner only. Other users reach payment methods only through `visible_payment_methods(context)` (masked columns) and `reveal_payment_method(id, context)` (grant plus recent authentication), both definer functions that apply the grant rules of ADR-036 |
| `public_view` | Other users' rows are readable only through an owner-rights view with a fixed column list (`public_profiles`: user id, display name, username, avatar; rows between blocked users excluded) |
| `ref` | SELECT for any `finly_app` or `finly_worker` session; writes only by `finly_admin_rw` |
| `definer` | No direct grant to `finly_app`; access only through named definer functions (for example `is_username_available()`, `match_phone_hashes()`, `resolve_inbound_address()`, `guest_bill_view(token)`) |
| `staff` | `finly_admin_ro` through audited views that require an unexpired staff-access row in `audit_logs`; `finly_admin_rw` writes; no `finly_app` grant |
| `system` | `finly_worker` only; `finly_app` may INSERT where the table says so |

Guests never get table policies: every guest read and write goes through `guest_bill_view(token)` and the guest action functions allowed by GAP-017, which return only that guest's share, its breakdown and methods granted to that bill (ADR-043).

`test:rls` runs every policy as each role (`pnpm --filter @finly/db test:rls`).

---

## 2. ERDs

One diagram per domain. Diagrams show tables and relationships; columns are in section 3. A table that belongs to another domain appears where it anchors a relationship.

### 2.1 Identity

```mermaid
erDiagram
  users ||--|| profiles : "has"
  users ||--o{ auth_identities : "signs in with"
  users ||--o{ devices : "uses"
  users ||--o{ sessions : "owns"
  devices ||--o{ sessions : "holds"
  sessions ||--o{ reauth_grants : "gains"
  users ||--o{ consent_records : "grants"
  users |o--o{ otp_challenges : "receives"
  users ||--o| pin_credentials : "sets"
  users ||--o{ security_locks : "is limited by"
  users ||--o| phone_lookup_hashes : "discoverable by"
  users ||--|{ data_keys : "encrypted with"
```

### 2.2 Social and messaging

```mermaid
erDiagram
  users ||--o{ friendships : "requests or receives"
  users ||--o{ blocks : "blocks"
  circles ||--|{ circle_members : "has"
  users ||--o{ circle_members : "joins"
  circles ||--o{ circle_invites : "invites through"
  circle_invites |o--o{ circle_members : "admitted"
  circles ||--o| threads : "chats in"
  threads ||--|{ thread_members : "has"
  users ||--o{ thread_members : "reads"
  threads ||--o{ messages : "contains"
  messages |o--o{ messages : "replied to by"
  messages ||--o{ reactions : "gets"
  users ||--o{ insight_cards : "shares"
  insight_cards |o--o{ messages : "shared as"
  bills |o--o{ messages : "shown as bill card"
  users |o--o{ abuse_reports : "files"
  circles ||--o{ circle_challenges : "runs"
  circle_challenges ||--o{ circle_challenge_members : "has"
```

### 2.3 Payment methods and grants

```mermaid
erDiagram
  users ||--o{ payment_methods : "owns"
  bank_registry_entries |o--o{ payment_methods : "provider"
  attachments |o--o| payment_methods : "QRIS image"
  payment_methods ||--o{ payment_method_grants : "shared through"
  circles |o--o{ payment_method_grants : "grantee"
  users |o--o{ payment_method_grants : "grantee"
  bills |o--o{ payment_method_grants : "grantee"
  payment_methods ||--o{ payment_method_change_logs : "detail versions"
  payment_methods ||--o{ payment_method_acknowledgements : "acknowledged in"
  users ||--o{ payment_method_acknowledgements : "acknowledges"
  payment_methods |o--o{ settlements : "paid to"
```

### 2.4 Capture and categorization

```mermaid
erDiagram
  bank_registry_entries |o--o{ capture_sources : "is"
  capture_sources ||--o{ source_identifiers : "identified by"
  capture_sources ||--o{ parser_templates : "parsed by"
  source_registry_releases }o--o{ parser_templates : "bundles"
  users ||--o{ capture_events : "captures"
  import_jobs |o--o{ capture_events : "produces"
  capture_events ||--o{ parsed_candidates : "yields"
  dedupe_groups ||--|{ parsed_candidates : "merges"
  parsed_candidates |o--o| journal_entries : "proposes"
  capture_events ||--o{ capture_links : "provenance"
  capture_links }o--o| journal_entries : "links"
  capture_links }o--o| bill_payers : "links"
  capture_links }o--o| settlements : "links"
  users ||--o{ inbound_addresses : "forwards to"
  inbound_addresses ||--o{ email_forwarding_setups : "confirms"
  users ||--o{ account_mappings : "remembers"
  account_mappings }o--|| ledger_accounts : "maps to"
  users ||--o{ auto_confirm_rules : "sets"
  users ||--o{ capture_channel_states : "tracks"
  consent_records ||--o{ template_samples : "authorizes"
  users ||--o{ categories : "owns"
  categories |o--o{ categories : "parent of"
  categories |o--o{ category_rules : "outcome of"
  merchants ||--o{ merchant_aliases : "spelled as"
  users ||--o{ tags : "owns"
  tags ||--o{ journal_entry_tags : "labels"
  journal_entries ||--o{ journal_entry_tags : "has"
```

### 2.5 Ledger and reporting

```mermaid
erDiagram
  users ||--o{ ledger_accounts : "owns"
  users ||--o{ counterparties : "knows"
  counterparties |o--o{ ledger_accounts : "receivable or payable of"
  categories |o--o{ ledger_accounts : "category account of"
  users ||--o{ journal_entries : "owns"
  journal_entries ||--|{ journal_lines : "has"
  ledger_accounts ||--o{ journal_lines : "posted to"
  journal_entries |o--o| journal_entries : "reversed by"
  merchants |o--o{ journal_entries : "at"
  bills |o--o{ journal_entries : "posts"
  settlements |o--o{ journal_entries : "posts"
  ledger_accounts ||--o{ ledger_daily_aggregates : "summarized in"
  users ||--o{ monthly_recaps : "receives"
  aggregate_verification_runs }o--o{ ledger_daily_aggregates : "checks"
```

### 2.6 Bills, obligations and settlements

```mermaid
erDiagram
  circles |o--o{ bills : "hosts"
  bills ||--o{ bill_items : "has"
  bills ||--o{ bill_charges : "has"
  bills ||--o{ bill_discounts : "has"
  bill_items |o--o{ bill_discounts : "item scope"
  bills ||--|{ bill_participants : "includes"
  bill_items ||--o{ item_assignments : "assigned through"
  bill_participants ||--o{ item_assignments : "claims"
  bill_participants ||--o| bill_payers : "pays as"
  bill_participants ||--o| bill_shares : "owes"
  bills ||--o{ obligations : "creates"
  obligations ||--o{ settlements : "settled by"
  obligations ||--o{ obligation_nudges : "nudged by"
  obligations |o--o{ obligations : "adjusted by"
  bills ||--o{ disputes : "disputed in"
  bills ||--o{ bill_versions : "versioned as"
  bills ||--o{ bill_events : "logs"
  receipt_extractions |o--o{ bills : "feeds"
  receipt_extractions ||--o{ receipt_extraction_images : "reads"
  bill_participants ||--o{ guest_access_tokens : "guest link"
  circles ||--o{ debt_simplifications : "applies"
  debt_simplifications ||--o{ obligations : "creates"
```

### 2.7 Planning and personal debts

```mermaid
erDiagram
  users ||--o{ budgets : "sets"
  categories |o--o{ budgets : "limits"
  budgets ||--o{ budget_alert_events : "alerts"
  users ||--o{ goals : "saves for"
  ledger_accounts |o--o{ goals : "linked to"
  goals ||--o{ goal_contributions : "earmarked by"
  users ||--o{ recurring_rules : "schedules"
  recurring_rules ||--o{ recurring_occurrences : "generates"
  recurring_occurrences |o--o| journal_entries : "recorded as"
  recurring_occurrences ||--o{ reminders : "reminds"
  obligations ||--o{ reminders : "reminds"
  counterparties |o--o{ obligations : "personal debt with"
```

Personal debts (F16) reuse `obligations` without a bill (GAP-012 option B, provisional).

### 2.8 Platform, admin and registries

```mermaid
erDiagram
  users ||--o{ notifications : "receives"
  users ||--o| notification_preferences : "sets"
  users ||--o{ web_push_subscriptions : "subscribes"
  users ||--o{ attachments : "uploads"
  users ||--o{ data_export_jobs : "requests"
  data_export_jobs |o--o| attachments : "produces"
  users ||..o{ deletion_requests : "tombstone"
  users |o--o{ data_subject_requests : "files"
  staff_accounts |o--o{ data_subject_requests : "handles"
  staff_accounts |o--o{ abuse_reports : "handles"
  staff_accounts |o--o{ audit_logs : "acts in"
  users |o--o{ audit_logs : "acts in"
  users |o--o{ idempotency_keys : "replays"
  staff_accounts |o--o{ idempotency_keys : "replays"
  users ||--o{ change_feed : "syncs from"
  outbox_events }o..o{ change_feed : "fans out"
  staff_accounts |o--o{ source_registry_releases : "publishes"
  staff_accounts |o--o{ oem_setup_guides : "maintains"
  bank_registry_entries |o--o{ capture_sources : "backs"
  UNLEASH_DATABASE ||..o{ audit_logs : "flag changes mirrored"
```

`UNLEASH_DATABASE` is Unleash's own database on the same PostgreSQL instance; the spec's FeatureFlag entity has no Finly table (ADR-048).

---

## 3. Table definitions

Each table lists its class (1.10), retention (1.11), RLS policy (1.12) and standard columns (1.2), then its own columns, keys and checks. Enum lists are generated from `packages/validation`.

### 3.1 Identity

#### `users` (User)

Class personal · Retention: account lifetime · RLS `own` (on `id`) · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `status` | text | NN, DEFAULT `active`, CHECK in (`active`, `suspended`, `deletion_scheduled`) |
| `date_of_birth` | date | Collected only if GAP-034 chooses it; the under-18 block is then enforced by the sign-up service |
| `change_seq` | bigint | NN, DEFAULT 0. Last issued `change_feed.seq` for this user, incremented under the row lock (ADR-016) |
| `is_demo` | boolean | NN, DEFAULT false. Set only by `db:seed` (section 7.2) |
| `last_active_at` | timestamptz | |

#### `profiles` (Profile)

Class personal · Retention: account lifetime · RLS `own` for the owner, `public_view` for others · `[id] [ts] [v]`

| Column | Type | Constraints and notes |
|---|---|---|
| `user_id` | uuid | NN, FK users, UNIQUE |
| `display_name` | text | NN, bounded length (packages/validation) |
| `username` | text | NN, format and reserved words per packages/validation; UNIQUE on `lower(username)` (`profiles_username_lower_key`) |
| `avatar_attachment_id` | uuid | FK attachments |
| `locale` | text | NN, DEFAULT `id`, CHECK in (`id`, `en`) |
| `timezone` | text | NN, DEFAULT `Asia/Jakarta`, CHECK in (`Asia/Jakarta`, `Asia/Makassar`, `Asia/Jayapura`) |
| `find_by_username` | boolean | NN, DEFAULT true (F2 privacy setting; product confirms defaults in P4) |
| `find_by_phone` | boolean | NN, DEFAULT false (most private value until product confirms) |
| `circle_add_policy` | text | NN, DEFAULT `friends_only` (F2 default), CHECK in (`friends_only`, `nobody`) |
| `insights_audience` | text | NN, DEFAULT `nobody`, CHECK in (`nobody`, `friends`, `circles`) (F2 "who sees my shared insights") |
| `is_privacy_mode` | boolean | NN, DEFAULT false ("Mode privasi", F9) |
| `onboarding_state` | jsonb | NN, DEFAULT `'{"steps": []}'`. Resumable first-run state (F9, ARCHITECTURE 4.9): the step list of the zod `OnboardingState` schema in packages/validation (steps `language` to `contacts_or_circle`, each `pending`, `done` or `skipped`). `PUT /v1/me/onboarding` replaces it whole without `If-Match` and does not bump `version`, which guards only the profile fields |
| `goal_choice` | text | CHECK in (`auto_capture`, `split_bill`, `both`); NULL until F9 step 4 ("Catat keuangan otomatis", "Split bill bareng teman", or both). The API returns it inside `OnboardingState` |

#### `auth_identities` (AuthIdentity)

Class personal · Retention: account lifetime · RLS `own`; sign-in lookup through `definer` functions · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `user_id` | uuid | NN, FK users |
| `provider` | text | NN, CHECK in (`phone`, `email`, `google`, `apple`) |
| `subject` | text | Provider subject for `google` and `apple`; Apple is keyed on `sub`, never the relay email (ADR-055) |
| `phone_enc`, `phone_bidx` | bytea | For `phone`; E.164 |
| `email_enc`, `email_bidx` | bytea | For `email`, and the email a provider returned |
| `is_private_relay` | boolean | NN, DEFAULT false (Apple private relay address) |
| `apple_refresh_token_enc` | bytea | Kept so Sign in with Apple can be revoked on deletion (ADR-053) |
| `verified_at` | timestamptz | NN |
| `last_used_at` | timestamptz | |

Keys: UNIQUE (`provider`, `subject`) WHERE `subject` IS NOT NULL; UNIQUE (`phone_bidx`) WHERE `provider = 'phone'`; UNIQUE (`email_bidx`) WHERE `provider = 'email'`. Check `auth_identities_provider_fields_check` requires the columns that match `provider`.

#### `devices` (Device)

Class personal · Retention: until revoked, then 30 days (engineering default) · RLS `own` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `user_id` | uuid | NN, FK users |
| `installation_id` | uuid | NN, random per install, generated on the device |
| `platform` | text | NN, CHECK in (`ios`, `android`, `web`) |
| `app_version`, `os_version` | text | |
| `push_provider` | text | CHECK in (`fcm`, `apns`); web push lives in `web_push_subscriptions` |
| `push_token` | text | Native token (ADR-041); removed when the provider reports it invalid |
| `trust_state` | text | NN, DEFAULT `pending_approval`, CHECK in (`trusted`, `pending_approval`, `revoked`); the first device of a new account starts `trusted` |
| `approved_by_device_id` | uuid | FK devices |
| `approved_at`, `revoked_at`, `last_seen_at` | timestamptz | |
| `step_up_secret_enc` | bytea | Device secret for biometric step-up (ADR-023); cleared when biometric enrolment changes |
| `is_listener_supported` | boolean | False on low-RAM devices on Android 10 and lower (fact android-10-nls-lowram-rebind) |
| `last_integrity_verdict` | jsonb | Soft signal, log-only (ADR-045); enum fields only |

Keys: UNIQUE (`user_id`, `installation_id`); UNIQUE (`push_provider`, `push_token`) WHERE `push_token` IS NOT NULL, so a token moves to the account that signed in last.

#### `sessions` (Session)

Class personal · Retention: 30 days after revocation or expiry · RLS `own` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `user_id` | uuid | NN, FK users |
| `device_id` | uuid | NN, FK devices |
| `refresh_token_hash` | bytea | NN, UNIQUE, SHA-256 of the current refresh token |
| `previous_refresh_token_hash` | bytea | SHA-256 of the token the last rotation replaced |
| `rotated_at` | timestamptz | Time of the last rotation; starts the grace window below |
| `family_id` | uuid | NN; reuse of a rotated token revokes the whole family |
| `last_active_at` | timestamptz | NN |
| `expires_at` | timestamptz | NN |
| `revoked_at` | timestamptz | |
| `revoke_reason` | text | CHECK in (`sign_out`, `remote_sign_out`, `token_reuse`, `pin_lockout`, `device_revoked`, `account_deleted`) |

Index: (`user_id`, `revoked_at`); UNIQUE (`previous_refresh_token_hash`) WHERE it is NOT NULL.

Refresh rotation (API 1.2), under a row lock on the session: a token matching `refresh_token_hash` moves that hash to `previous_refresh_token_hash`, sets `rotated_at` and stores the new hash. A token matching `previous_refresh_token_hash` is accepted once, only from the session's own installation (`devices.installation_id`) and within 30 seconds of `rotated_at` (engineering default), so a lost response does not sign the user out; it rotates again, which overwrites `previous_refresh_token_hash`, so the same old token cannot be used a second time. Presenting it at any other time or from another installation is reuse: every session with the same `family_id` is revoked with `token_reuse`. Hashes older than the previous one are not kept, so such a token fails as unknown.

#### `consent_records` (ConsentRecord)

Class personal · Retention: period set with counsel (GAP-035) · RLS `own` (SELECT and INSERT) · `[id] [c]`, append-only except the one-time set of `withdrawn_at`

| Column | Type | Constraints and notes |
|---|---|---|
| `user_id` | uuid | NN, FK users |
| `purpose` | text | NN, CHECK in (`notification_capture`, `ai_fallback`, `sample_donation`, `contact_discovery`, `analytics`) |
| `version` | text | NN, version of the disclosure text shown |
| `granted_at` | timestamptz | NN, set only by an explicit "Setuju" action (fact android-12-play-prominent-disclosure) |
| `withdrawn_at` | timestamptz | Set once; trigger `consent_records_withdraw_only_check` rejects any other UPDATE |
| `device_id` | uuid | FK devices |
| `surface` | text | NN, id of the screen where consent was given |

Keys: UNIQUE (`user_id`, `purpose`, `version`) WHERE `withdrawn_at` IS NULL. Consent to a new disclosure version is a new row; the current consent for a purpose is its newest active row.

#### `otp_challenges` (OtpChallenge)

Class personal · Retention: 24 hours after expiry · RLS `definer` (auth service functions) · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `user_id` | uuid | FK users; NULL before sign-up completes |
| `purpose` | text | NN, CHECK in (`sign_in`, `link_identity`, `change_phone`, `change_email`) |
| `channel` | text | NN, CHECK in (`whatsapp`, `sms`, `email`) |
| `destination_enc`, `destination_bidx` | bytea | NN |
| `code_hmac` | bytea | NN; HMAC under `k_otp` (1.9), because a plain hash of a 6-digit code is trivially reversible |
| `attempts` | smallint | NN, DEFAULT 0, CHECK (`attempts` <= 5) (F9) |
| `expires_at` | timestamptz | NN, `created_at` plus 5 minutes (F9) |
| `resend_count` | smallint | NN, DEFAULT 0 |
| `next_resend_at` | timestamptz | NN; backoff 30 s, 60 s, then 5 min (F9) |
| `consumed_at` | timestamptz | |
| `device_id` | uuid | FK devices |
| `provider_ref` | text | Provider message id (mock until GAP-043) |

Per-number, per-device and per-IP rate counters live in Valkey with TTLs (ADR-045).

#### `pin_credentials` (PinCredential)

Class personal · Retention: account lifetime · RLS `definer` (the verifier never leaves the database layer) · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `user_id` | uuid | NN, FK users, UNIQUE |
| `verifier` | bytea | NN. HMAC-SHA256 under `k_pin` (1.9) of a slow hash of the 6-digit app PIN with `salt`. The slow hash alone would not protect 10^6 PINs from offline guessing after a dump or backup leak; the key, which never sits in the database, does. A unit test shows a stored verifier cannot be matched without `k_pin` |
| `salt` | bytea | NN, random per PIN |
| `kdf_params` | text | NN; slow-hash algorithm and parameters in PHC string form, so they can be raised. The algorithm is chosen in P1 (unverified) |
| `pin_key_version` | smallint | NN; version of `k_pin`. After a key rotation a verifier is re-keyed at the next correct PIN, and old key versions stay until no row uses them |
| `failed_attempts` | smallint | NN, DEFAULT 0 |
| `locked_until` | timestamptz | Increasing delays after 5 failures (F9) |
| `requires_full_sign_in` | boolean | NN, DEFAULT false; set at 10 failures (F9), which also revokes the sessions |
| `last_failed_at` | timestamptz | |

#### `reauth_grants` (ReauthGrant)

Class personal · Retention: 24 hours after expiry · RLS `own` · `[id] [c]`

| Column | Type | Constraints and notes |
|---|---|---|
| `user_id` | uuid | NN, FK users |
| `session_id` | uuid | NN, FK sessions |
| `method` | text | NN, CHECK in (`pin`, `biometric`) |
| `verified_at` | timestamptz | NN |
| `expires_at` | timestamptz | NN, default `verified_at` plus 5 minutes, configurable (ADR-023) |

Index: (`session_id`, `expires_at`). The `@RequiresRecentAuth` guard reads the newest unexpired grant for the session.

#### `security_locks` (SecurityLock)

Class personal · Retention: account lifetime · RLS `own` (SELECT only; written by the identity service) · `[id] [c]`

| Column | Type | Constraints and notes |
|---|---|---|
| `user_id` | uuid | NN, FK users |
| `reason` | text | NN, CHECK in (`phone_changed`, `email_changed`) |
| `scopes` | text[] | NN, DEFAULT `{payment_methods,data_export}`, CHECK subset of those two values (F9) |
| `starts_at` | timestamptz | NN |
| `ends_at` | timestamptz | NN, CHECK (`ends_at = starts_at + interval '24 hours'`) |

Index: (`user_id`, `ends_at`). Payment-method changes and exports return `423 security_locked` while a lock covers them.

#### `phone_lookup_hashes` (PhoneLookupHash)

Class personal · Retention: while `profiles.find_by_phone` is true · RLS `definer` (`match_phone_hashes()` only) · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `user_id` | uuid | NN, FK users, UNIQUE |
| `phone_hmac` | bytea | NN, UNIQUE (1.9) |
| `key_version` | smallint | NN |

Numbers of contacts who are not users are never stored (F2, ADR-044).

### 3.2 Social and messaging

#### `friendships` (Friendship)

Class personal · Retention: while the relationship exists; declined, cancelled and removed rows are deleted · RLS `own` on either side (`requester_user_id` or `addressee_user_id` is `app_user_id()`) · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `requester_user_id` | uuid | NN, FK users |
| `addressee_user_id` | uuid | NN, FK users, CHECK different from the requester |
| `status` | text | NN, DEFAULT `pending`, CHECK in (`pending`, `accepted`, `blocked`) |
| `accepted_at` | timestamptz | |

Keys: UNIQUE on (least(requester, addressee), greatest(requester, addressee)). Transitions in 3.9.

#### `blocks` (Block)

Class personal · Retention: until unblocked · RLS `own` on `blocker_user_id`; `is_blocked_between()` reads both directions · `[id] [c]`

| Column | Type | Constraints and notes |
|---|---|---|
| `blocker_user_id` | uuid | NN, FK users |
| `blocked_user_id` | uuid | NN, FK users, CHECK different from the blocker |

Keys: UNIQUE (`blocker_user_id`, `blocked_user_id`). Enforced in messaging (`thread` policy), insights (`can_view_insight_card()`) and circle adds (the `circle_members` insert trigger) (F2).

#### `circles` (Circle)

Class personal · Retention: circle lifetime; archival only · RLS `circle` · `[id] [ts] [v] [arch]`

| Column | Type | Constraints and notes |
|---|---|---|
| `name` | text | NN, bounded length |
| `emoji` | text | |
| `photo_attachment_id` | uuid | FK attachments |
| `type` | text | NN, CHECK in (`friends`, `trip`, `household`, `office`, `other`) (UI: Teman, Trip, Kos/Rumah, Kantor, Lainnya) |
| `owner_user_id` | uuid | NN, FK users; mirrors the single active `owner` member |
| `default_split_mode` | text | NN, CHECK in (`by_item`, `equal`, `custom_amount`, `percentage`); no DB default, the create flow supplies it from remote config |
| `rounding_unit_minor` | bigint | NN, DEFAULT 100 (Rp 1, §5), CHECK in (100, 10000, 50000, 100000) |
| `bill_creation_policy` | text | NN, CHECK in (`all_members`, `admins_only`); no DB default |
| `is_self_claim_default` | boolean | NN; no DB default |
| `reminder_schedule_days` | integer[] | NN, DEFAULT `{1,3,7}` (F4) |
| `is_simplify_debts_enabled` | boolean | NN, DEFAULT false (F7 "optional per circle") |

Archiving (the UI's "delete") is allowed only when every member's balance in the circle is zero (F7); the service checks open obligations under a row lock on the circle.

#### `circle_members` (CircleMember)

Class personal · Retention: kept after leaving (shown as "Sudah keluar" while balances are open) · RLS `circle`; a member can always read their own row · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `circle_id` | uuid | NN, FK circles |
| `user_id` | uuid | FK users; NULL only after the user's account is deleted (`party_deleted_at` set) |
| `role` | text | NN, CHECK in (`owner`, `admin`, `member`) |
| `status` | text | NN, CHECK in (`active`, `pending_approval`, `rejected`, `left`, `removed`) |
| `invited_by_user_id` | uuid | FK users |
| `circle_invite_id` | uuid | FK circle_invites |
| `joined_at`, `left_at` | timestamptz | |
| `removed_by_user_id` | uuid | FK users |
| `party_deleted_at` | timestamptz | |

Keys: UNIQUE (`circle_id`, `user_id`); UNIQUE (`circle_id`) WHERE `role = 'owner' AND status = 'active'`. An insert trigger rejects adding a user who blocked the adder, or whose `circle_add_policy` does not allow the add (F2).

#### `circle_invites` (CircleInvite)

Class internal · Retention: 30 days after expiry or revocation · RLS `circle` (admins create); redemption through the `definer` function `redeem_circle_invite(token)` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `circle_id` | uuid | NN, FK circles |
| `created_by_user_id` | uuid | NN, FK users |
| `token_hash` | bytea | NN, UNIQUE |
| `expires_at` | timestamptz | NN; default lifetime from remote config (the spec gives none) |
| `max_uses` | integer | NN, CHECK (`max_uses` > 0) |
| `use_count` | integer | NN, DEFAULT 0, CHECK (`use_count` <= `max_uses`) |
| `requires_approval` | boolean | NN |
| `revoked_at` | timestamptz | |

#### `threads` (Thread)

Class personal · Retention: while any member remains · RLS `thread` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `kind` | text | NN, CHECK in (`direct`, `circle`) |
| `circle_id` | uuid | FK circles, UNIQUE; NN when `kind = 'circle'` |
| `direct_user_low_id`, `direct_user_high_id` | uuid | FK users; NN when `kind = 'direct'`, CHECK low < high |

Keys: UNIQUE (`direct_user_low_id`, `direct_user_high_id`) WHERE `kind = 'direct'`.

#### `thread_members` (supporting)

Class personal · Retention: with the thread · RLS `thread` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `thread_id` | uuid | NN, FK threads |
| `user_id` | uuid | NN, FK users |
| `last_read_message_id` | uuid | FK messages |
| `muted_until` | timestamptz | |
| `joined_at` | timestamptz | NN |
| `left_at` | timestamptz | |

Keys: UNIQUE (`thread_id`, `user_id`). Circle thread membership follows active circle membership.

#### `messages` (Message)

Class personal (handled as specific in logs and push) · Retention: account lifetime; soft delete clears content · RLS `thread` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `thread_id` | uuid | NN, FK threads |
| `sender_user_id` | uuid | FK users; NULL for `system` messages and after the sender's account is deleted |
| `type` | text | NN, CHECK in (`text`, `image`, `bill_card`, `payment_request`, `insight_card`, `system`) |
| `body` | text | Text or caption, bounded length |
| `attachment_id` | uuid | FK attachments; NN for `image` |
| `bill_id` | uuid | FK bills; NN for `bill_card` (the card renders live from the bill) |
| `obligation_id` | uuid | FK obligations; NN for `payment_request` |
| `insight_card_id` | uuid | FK insight_cards; NN for `insight_card` |
| `system_event` | jsonb | For `system`: an event code and ids only |
| `reply_to_message_id` | uuid | FK messages |
| `client_message_id` | uuid | NN; UNIQUE (`sender_user_id`, `client_message_id`) makes sends idempotent |
| `edited_at`, `deleted_at` | timestamptz | Only the sender, within a remote-config window (F2 gives no value) |

Index: (`thread_id`, `created_at` DESC, `id` DESC). Check `messages_type_fields_check`. Soft delete clears `body`, `attachment_id` and the entity references.

#### `reactions` (Reaction)

Class personal · Retention: with the message; soft delete · RLS `thread` (through the message) · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `message_id` | uuid | NN, FK messages |
| `user_id` | uuid | NN, FK users |
| `emoji` | text | NN, bounded length |
| `deleted_at` | timestamptz | |

Keys: UNIQUE (`message_id`, `user_id`, `emoji`) WHERE `deleted_at` IS NULL.

#### `abuse_reports` (AbuseReport)

Class personal · Retention: set with counsel · RLS `own` for the reporter (INSERT and SELECT own rows), `staff` for the queue · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `origin` | text | NN, CHECK in (`user_report`, `authority_request`) |
| `reporter_user_id` | uuid | FK users; NULL for authority requests |
| `target_type` | text | NN, CHECK in (`user`, `message`, `circle`, `insight_card`, `bill`) |
| `target_id` | uuid | NN |
| `reason` | text | NN, CHECK list in packages/validation |
| `detail` | text | The reporter's words; untrusted content |
| `priority` | text | NN, DEFAULT `normal`, CHECK in (`normal`, `urgent`) |
| `due_at` | timestamptz | For `authority_request`: 24 hours, or 4 hours when urgent (fact LEG-05). The SLA for user reports is part of F20 (GAP-016) |
| `status` | text | NN, DEFAULT `open`, CHECK in (`open`, `in_review`, `actioned`, `dismissed`) |
| `assigned_staff_id` | uuid | FK staff_accounts |
| `resolved_at` | timestamptz | |
| `resolution` | text | |

Index: (`status`, `due_at`).

#### `insight_cards` (supporting: a shared savings insight)

Class specific (derived from ledger data) · Retention: until the owner deletes it (soft delete) · RLS `own`; recipients read through `can_view_insight_card(id)`: thread membership of a message that carries the card, and no block · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `owner_user_id` | uuid | NN, FK users |
| `period_month_on` | date | NN, first local day of the month |
| `metrics` | jsonb | NN, shape `{ "percentages": {...}, "trends": {...}, "amounts": {...} }` validated by zod |
| `show_amounts` | boolean | NN, DEFAULT false (F2) |
| `deleted_at` | timestamptz | |

Check `insight_cards_amounts_opt_in_check`: `show_amounts OR NOT (metrics ? 'amounts')`, so a card cannot carry rupiah amounts unless the sender turned them on for that card (F2 acceptance).

#### `circle_challenges` and `circle_challenge_members` (supporting, F2 optional challenges)

Class specific (scores derive from ledgers) · Retention: circle lifetime · RLS `circle` · `[id] [ts]` each

`circle_challenges`: `circle_id` uuid NN FK circles; `created_by_user_id` uuid NN FK users; `metric` text NN CHECK in (`spending_change_pct`); `starts_on` date NN; `ends_on` date NN, CHECK after `starts_on`; `status` text NN CHECK in (`active`, `ended`, `cancelled`).

`circle_challenge_members`: `circle_challenge_id` uuid NN FK circle_challenges; `user_id` uuid NN FK users; `joined_at` timestamptz NN; `left_at` timestamptz; `baseline_start_on`, `baseline_end_on` date NN (a period reference, never an amount); `score_bps` integer (percent improvement against the member's own baseline); `score_updated_at` timestamptz. UNIQUE (`circle_challenge_id`, `user_id`). No amount column exists, so absolute amounts and rankings by money cannot be stored (F2).

### 3.3 Payment methods and grants

#### `payment_methods` (PaymentMethod)

Class specific · Retention: account lifetime; archival only · RLS `pm` · `[id] [ts] [v] [arch]`

| Column | Type | Constraints and notes |
|---|---|---|
| `owner_user_id` | uuid | NN, FK users |
| `kind` | text | NN, CHECK in (`bank_account`, `ewallet`, `qris_image`, `flip_request_link`). The API rejects `flip_request_link` while flag `payments.flip_request_link` is off, which is its default (ADR-038, GAP-028) |
| `bank_registry_entry_id` | uuid | FK bank_registry_entries; NN for `bank_account` and `ewallet` |
| `label` | text | NN, bounded length |
| `account_number_enc` | bytea | Bank account number, or e-wallet phone number or id; NN for `bank_account` and `ewallet` |
| `account_number_bidx` | bytea | NN when `account_number_enc` is set (1.9) |
| `account_last4` | text | CHECK `^[0-9]{4}$`; masked display "BCA •••• 4821" (F6) |
| `holder_name_enc` | bytea | NN for `bank_account` and `ewallet` |
| `holder_initials` | text | For the masked DTO (ADR-036) |
| `qris_attachment_id` | uuid | FK attachments; NN for `qris_image`. The original image is stored and shown unmodified (ADR-039) |
| `qris_validation` | jsonb | EMVCo-level result only: TLV parse, CRC-16 in tag 63, tag order, currency and country (fact qris-payload-validation) |
| `flip_request_url_enc` | bytea | NN for `flip_request_link`; validated against the remote-config domain allowlist, which is empty (GAP-028) |
| `details_version` | integer | NN, DEFAULT 1; incremented only when the account number or holder name changes, with a new `payment_method_change_logs` row |
| `details_changed_at` | timestamptz | Starts the 72-hour "Rekening pembayar berubah" window (F6) |
| `verification_status` | text | NN, DEFAULT `unverified`, CHECK in (`unverified`, `name_verified`). `name_verified` needs Level 3 and stays unused (GAP-030) |
| `verification_source` | text | CHECK in (`flip_inquiry`); NULL while unverified |
| `sort_order` | integer | NN, DEFAULT 0 |

Keys: UNIQUE (`owner_user_id`, `account_number_bidx`) WHERE `archived_at` IS NULL. Check `payment_methods_kind_fields_check`. Adding, editing and archiving require recent authentication and no active `security_locks` scope `payment_methods` (F6, F9).

#### `payment_method_grants` (PaymentMethodGrant)

Class personal · Retention: account lifetime (revoked rows kept) · RLS `own` (on `owner_user_id`, the method owner); grantees see effects only through `visible_payment_methods()` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `payment_method_id` | uuid | NN, FK payment_methods |
| `owner_user_id` | uuid | NN, FK users; equals the method owner (composite FK with `payment_method_id`) |
| `grantee_type` | text | NN, CHECK in (`all_friends`, `circle`, `user`, `bill`) |
| `grantee_circle_id` | uuid | FK circles; NN iff `circle` |
| `grantee_user_id` | uuid | FK users; NN iff `user` |
| `grantee_bill_id` | uuid | FK bills; NN iff `bill` |
| `is_circle_default` | boolean | NN, DEFAULT false; only for `circle` grants ("default for a circle", F6) |
| `granted_at` | timestamptz | NN |
| `revoked_at` | timestamptz | Takes effect on the next request; there is no cache (ADR-036) |

Keys: one active grant per method and grantee, as partial UNIQUE indexes per `grantee_type` WHERE `revoked_at` IS NULL; UNIQUE (`owner_user_id`, `grantee_circle_id`) WHERE `is_circle_default AND revoked_at IS NULL`. A `bill` grant also marks which methods the payer shows on that bill's pay sheet, both one-off methods and methods already granted to the circle (F4).

#### `payment_method_change_logs` (PaymentMethodChangeLog)

Class specific · Retention: lifetime of the method · RLS `own` · `[id] [c]`, append-only

| Column | Type | Constraints and notes |
|---|---|---|
| `payment_method_id` | uuid | NN, FK payment_methods |
| `owner_user_id` | uuid | NN, FK users |
| `details_version` | integer | NN; UNIQUE (`payment_method_id`, `details_version`) |
| `account_number_enc`, `holder_name_enc` | bytea | The values of this version |
| `account_last4` | text | |
| `changed_by_user_id` | uuid | NN, FK users |
| `reauth_grant_id` | uuid | NN; proof of step-up, kept without a FK because grants are purged after 24 hours |

#### `payment_method_acknowledgements` (supporting)

Class personal · Retention: account lifetime · RLS `own` on `user_id` (the acknowledging participant) · `[id] [c]`

| Column | Type | Constraints and notes |
|---|---|---|
| `payment_method_id` | uuid | NN, FK payment_methods |
| `details_version` | integer | NN |
| `user_id` | uuid | NN, FK users |

Keys: UNIQUE (`payment_method_id`, `details_version`, `user_id`). The reveal and copy functions refuse a method whose `details_changed_at` is within 72 hours unless this row exists for the viewer (F6).

#### `bank_registry_entries` (supporting: bank and e-wallet registry)

Class public · Retention: permanent reference data · RLS `ref` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `kind` | text | NN, CHECK in (`bank`, `ewallet`) |
| `name` | text | NN |
| `short_name` | text | |
| `aliases` | text[] | NN, DEFAULT `{}` |
| `bi_code` | char(3) | CHECK `^[0-9]{3}$`; with `bi_code_source` text and `bi_code_verified_on` date |
| `bic` | text | With `bic_source` and `bic_verified_on` |
| `flip_code` | text | Flip's own slug, kept as a string; with `flip_code_source` and `flip_code_verified_on` (fact flip-business-apis) |
| `verification_status` | text | NN, DEFAULT `unverified`, CHECK in (`unverified`, `verified`); a row becomes `verified` only after a cross-check (ADR-040, GAP-027) |
| `account_number_rule` | jsonb | Per-bank format rule; NULL until sourced (generic digits-only check meanwhile) |
| `monogram` | text | NN; neutral monogram shown instead of logos (fact brand-guidelines) |
| `status` | text | NN, DEFAULT `active`, CHECK in (`active`, `inactive`) |

Seeded from the BCA "TABEL SANDI BANK" and Flip's destination-bank list as `unverified` (fact bank-codes-source; ADR-040).

### 3.4 Capture and categorization

#### `capture_sources` (supporting: source registry)

Class public · Retention: permanent · RLS `ref` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `source_code` | text | NN, UNIQUE, lower snake (`bca_mobile`, `gopay`) |
| `display_name` | text | NN |
| `bank_registry_entry_id` | uuid | FK bank_registry_entries |
| `channels` | text[] | NN, subset of (`android_notification`, `email`, `share_text`, `import_csv`, `import_pdf`) |
| `priority` | integer | NULL until §17 is restored (GAP-010) |
| `status` | text | NN, DEFAULT `draft`, CHECK in (`draft`, `active`, `disabled`) |

#### `source_identifiers` (supporting)

Class public · Retention: permanent · RLS `ref` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `capture_source_id` | uuid | NN, FK capture_sources |
| `kind` | text | NN, CHECK in (`android_package`, `email_sender_domain`) |
| `value` | text | NN; UNIQUE (`kind`, `value`) |
| `verification_status` | text | NN, DEFAULT `unverified`, CHECK in (`unverified`, `verified`); shown as "unverified" in the admin console (§0.5) |
| `evidence_url` | text | Official store listing or equivalent |
| `evidence_sample_id` | text | Corpus sample id (`CS-<source_code>-<channel>-NNNN`) |
| `fact_id` | text | VERIFIED_FACTS id, for example `pkg-bca-mobile` |
| `verified_on` | date | |
| `verified_by_staff_id` | uuid | FK staff_accounts |
| `signing_cert_sha256` | bytea | CHECK `octet_length` = 32, and NULL unless `kind = 'android_package'`. SHA-256 of the posting app's signing certificate; the listener drops a notification whose posting package does not match it (M-037), and the signed release carries it with the identifier. How digests are collected and read on the phone, and whether one digest per package survives signing-key rotation, are unverified until the P2 spike, so the column is nullable for now |

Check `source_identifiers_verified_evidence_check`: `verified` requires `verified_on` and `evidence_url` or `evidence_sample_id`. After the P2 spike confirms the mechanism, a migration extends it to require `signing_cert_sha256` on verified `android_package` rows, added `NOT VALID` and validated once the verified packages have digests (7.1). Only `verified` rows enter a signed release (ADR-025). The initial verified Android packages are exactly the `pkg-*` and `flip-android-package` facts; no email sender domain is verified yet (GAP-045).

#### `parser_templates` (supporting)

Class internal · Retention: permanent (retired rows kept) · RLS `ref` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `template_id` | text | NN, `<source_code>.<channel>.<name>` |
| `semver` | text | NN; UNIQUE (`template_id`, `semver`) |
| `capture_source_id` | uuid | NN, FK capture_sources |
| `channel` | text | NN, CHECK in (`android_notification`, `email`, `share_text`, `import_csv`, `import_pdf`) (ADR-026) |
| `body` | jsonb | NN, validated against the template zod schema; immutable once `approved` |
| `body_sha256` | bytea | NN |
| `min_interpreter_version` | text | NN |
| `is_synthetic_only` | boolean | NN; true while only synthetic samples exist (it can never be enabled for real users) |
| `corpus_report` | jsonb | Latest conformance result: TS and Kotlin agreement, per-field accuracy on real samples |
| `rollout_flag_key` | text | NN, `capture.template.<template_id>` |
| `status` | text | NN, DEFAULT `draft`, CHECK in (`draft`, `approved`, `retired`) |
| `approved_by_staff_id` | uuid | FK staff_accounts |

Trigger `parser_templates_approval_check`: `approved` requires a passing `corpus_report` and `is_synthetic_only = false` (F1 99% gate, ADR-026).

#### `source_registry_releases` (supporting)

Class internal · Retention: permanent · RLS `ref` (published rows) · `[id] [c]`, append-only

| Column | Type | Constraints and notes |
|---|---|---|
| `release_no` | integer | NN, UNIQUE |
| `bundle_object_key` | text | NN; S3 key of the JSON bundle of verified identifiers and approved templates |
| `bundle_sha256` | bytea | NN |
| `signature` | bytea | NN; KMS asymmetric ECDSA P-256 (ADR-025) |
| `signing_key_id` | text | NN |
| `published_by_staff_id` | uuid | NN, FK staff_accounts |

#### `capture_events` (CaptureEvent)

Class specific · Retention: row for the account lifetime; raw payload at most 7 days by default (F1) · RLS `own`; inbound-email and the worker write as `finly_worker` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `owner_user_id` | uuid | NN, FK users |
| `channel` | text | NN, CHECK in (`android_notification`, `email`, `ios_share`, `android_share`, `web_upload`, `shortcut`, `import`). `sms` is absent until GAP-023 decides otherwise (ADR-052) |
| `capture_source_id` | uuid | FK capture_sources; NULL when unknown |
| `device_id` | uuid | FK devices |
| `client_capture_id` | uuid | Device-generated id; UNIQUE (`owner_user_id`, `client_capture_id`) makes `captures:batch` idempotent |
| `import_job_id` | uuid | FK import_jobs |
| `received_at` | timestamptz | NN |
| `raw_payload_enc` | bytea | Small payloads only (share text, App Intent text, extracted statement rows). Android notification text is not uploaded (ADR-024) except for opted-in AI fallback or sample donation |
| `raw_object_key` | text | S3 key for raw MIME, screenshots or statement files (SSE-KMS, lifecycle) |
| `raw_retention_expires_at` | timestamptz | NN when a raw payload exists |
| `raw_purged_at` | timestamptz | |
| `parser_kind` | text | CHECK in (`template`, `ai_fallback`, `ocr_template`, `manual`) |
| `template_id`, `template_semver` | text | Template that produced the candidate |
| `is_parsed_on_device` | boolean | NN, DEFAULT false |
| `email_auth_results` | jsonb | DKIM, ARC, SPF and DMARC verdicts from mailauth (ADR-028; fact INF-03: SES gives no ARC verdict) |
| `is_auth_verified` | boolean | Email: false means "unverified", never auto-confirmed (F1) |
| `status` | text | NN, CHECK in (`received`, `parsed`, `unparsed`, `failed`) |

Index: (`owner_user_id`, `received_at` DESC); (`raw_retention_expires_at`) WHERE `raw_purged_at` IS NULL. Mail from unverified senders or unknown inbound addresses never gets a row (ADR-028).

#### `parsed_candidates` (ParsedCandidate)

Class specific · Retention: account lifetime (1.11) · RLS `own` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `owner_user_id` | uuid | NN, FK users |
| `capture_event_id` | uuid | NN, FK capture_events |
| `parser_kind` | text | NN, CHECK in (`template`, `ai_fallback`, `ocr_template`, `manual`). Copied from `capture_events.parser_kind` at insert (`manual` for a quick-fill candidate on an `unparsed` event); immutable (trigger `parsed_candidates_parser_kind_immutable_check`) |
| `direction` | text | CHECK in (`outflow`, `inflow`). The words avoid confusion with ledger debit and credit |
| `amount_minor` | bigint | CHECK >= 0; keeps sen as printed |
| `currency` | char(3) | NN, DEFAULT `IDR` |
| `occurred_at` | timestamptz | |
| `account_hint` | text | Normalized, for example last 4 digits |
| `counterparty_name` | text | As printed; plaintext so settlement matching can fuzzy-match (F1.7) |
| `merchant_raw` | text | |
| `merchant_id` | uuid | FK merchants |
| `channel_type` | text | CHECK in (`transfer`, `qris`, `virtual_account`, `debit_card`, `ewallet`, `fee`) |
| `reference` | text | |
| `balance_after_minor` | bigint | CHECK >= 0; NULL when not printed |
| `fee_minor` | bigint | CHECK >= 0; detected fee (F1.7) |
| `field_confidence` | jsonb | NN, per field 0 to 10000 bps |
| `provenance` | jsonb | NN, per field: template rule, OCR region or user edit |
| `is_redacted_input` | boolean | NN, DEFAULT false (OTP redaction, fact android-11-sensitive-notifications) |
| `is_unverified` | boolean | NN, DEFAULT false (unauthenticated email) |
| `fingerprint_hmac` | bytea | NN when amount, direction and currency are known (ADR-027) |
| `fingerprint_bucket_at` | timestamptz | Start of the 10-minute UTC bucket |
| `dedupe_group_id` | uuid | FK dedupe_groups |
| `status` | text | NN, DEFAULT `pending_review`, CHECK in (`pending_review`, `confirmed`, `ignored`, `merged`, `linked`) |
| `journal_entry_id` | uuid | FK journal_entries; the `pending_review` or posted entry it produced |
| `ledger_account_id` | uuid | FK ledger_accounts; from `account_mappings` |
| `paired_candidate_id` | uuid | FK parsed_candidates; the other side of an own-account transfer |
| `suggested_bill_id` | uuid | FK bills; split-bill link (F1.7) |
| `suggested_obligation_id` | uuid | FK obligations; "Tandai sudah diterima?" (F1.7) |
| `predicted_category_id` | uuid | FK categories |
| `prediction_confidence_bps` | integer | 0 to 10000 |
| `confirmed_by_rule_id` | uuid | FK auto_confirm_rules |
| `reviewed_at` | timestamptz | |

Checks: `parsed_candidates_complete_check`: `confirmed`, `merged` and `linked` require `direction`, `amount_minor` and `occurred_at` (an incomplete redacted candidate can still be ignored); `parsed_candidates_auto_confirm_check`: `confirmed_by_rule_id` IS NULL when `is_unverified`, `is_redacted_input`, or `parser_kind` IN (`ai_fallback`, `ocr_template`) (M-032; the `parser_kind` part is an engineering default pending GAP-006). Indexes: (`owner_user_id`, `status`, `occurred_at` DESC); (`owner_user_id`, `fingerprint_hmac`, `fingerprint_bucket_at`).

#### `dedupe_groups` (DedupeGroup)

Class specific · Retention: account lifetime · RLS `own` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `owner_user_id` | uuid | NN, FK users |
| `canonical_candidate_id` | uuid | NN, FK parsed_candidates |
| `match_kind` | text | NN, CHECK in (`exact`, `fuzzy`, `posted_entry`) (ADR-027) |

#### `capture_links` (CaptureLink)

Class specific · Retention: account lifetime · RLS `own` · `[id] [c]`, append-only except the one-time set of `unlinked_at` (a relink adds a row with `link_kind = 'converted'`)

| Column | Type | Constraints and notes |
|---|---|---|
| `owner_user_id` | uuid | NN, FK users |
| `capture_event_id` | uuid | NN, FK capture_events |
| `parsed_candidate_id` | uuid | FK parsed_candidates |
| `journal_entry_id` | uuid | FK journal_entries |
| `bill_payer_id` | uuid | FK bill_payers |
| `settlement_id` | uuid | FK settlements |
| `link_kind` | text | NN, CHECK in (`created`, `deduped`, `matched`, `converted`) |
| `unlinked_at` | timestamptz | Set when the user unlinks (candidate `linked` → `pending_review`); the row stays as history |

Check: at least one of `journal_entry_id`, `bill_payer_id`, `settlement_id`. This table drives provenance ("Dari notifikasi BCA, 28 Sep 19:42", F10).

#### `inbound_addresses` (supporting)

Class personal · Retention: account lifetime; rotated rows kept so their mail is recognized and dropped · RLS `own`; recipient resolution through `definer` `resolve_inbound_address(hash)` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `user_id` | uuid | NN, FK users |
| `local_part_hash` | bytea | NN, UNIQUE, SHA-256 of the lowercase base32 local part |
| `local_part_enc` | bytea | NN, so the owner can view the address again (section 8) |
| `status` | text | NN, DEFAULT `active`, CHECK in (`active`, `rotated`) |
| `rotated_at` | timestamptz | |

Keys: UNIQUE (`user_id`) WHERE `status = 'active'`. The domain waits for GAP-044.

#### `email_forwarding_setups` (supporting)

Class personal · Retention: 24 hours after detection · RLS `own` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `user_id` | uuid | NN, FK users |
| `inbound_address_id` | uuid | NN, FK inbound_addresses |
| `confirmation_code_enc`, `confirmation_link_enc` | bytea | Detected Gmail confirmation (behind a flag until the sender is verified, ADR-028) |
| `detected_at` | timestamptz | NN |
| `expires_at` | timestamptz | NN |
| `consumed_at` | timestamptz | |

#### `account_mappings` (supporting)

Class specific · Retention: account lifetime · RLS `own` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `owner_user_id` | uuid | NN, FK users |
| `capture_source_id` | uuid | NN, FK capture_sources |
| `account_hint` | text | NN, normalized |
| `ledger_account_id` | uuid | NN, FK ledger_accounts (same owner, composite FK) |

Keys: UNIQUE (`owner_user_id`, `capture_source_id`, `account_hint`) ("ask once, then remember", F1.7).

#### `auto_confirm_rules` (supporting)

Class specific · Retention: account lifetime · RLS `own` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `owner_user_id` | uuid | NN, FK users |
| `capture_source_id` | uuid | NN, FK capture_sources |
| `direction` | text | NN, CHECK in (`outflow`, `inflow`) |
| `max_amount_minor` | bigint | NN, CHECK > 0, whole rupiah for IDR |
| `currency` | char(3) | NN |
| `is_enabled` | boolean | NN, DEFAULT true |

Example: "always confirm GoPay under Rp 100.000" (F1.8).

#### `capture_channel_states` (supporting)

Class personal · Retention: account lifetime · RLS `own` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `user_id` | uuid | NN, FK users |
| `channel` | text | NN, same values as `capture_events.channel` |
| `device_id` | uuid | FK devices; set for `android_notification` |
| `is_paused` | boolean | NN, DEFAULT false (F1.10 pause and resume) |
| `paused_at`, `last_captured_at`, `last_health_report_at` | timestamptz | |
| `listener_status` | text | CHECK in (`bound`, `unbound`, `access_revoked`, `unsupported_low_ram`, `unknown`); drives the Beranda warning (F1) |

Keys: UNIQUE (`user_id`, `channel`, `device_id`) with NULLS NOT DISTINCT.

#### `import_jobs` (supporting: e-statement import)

Class specific · Retention: account lifetime; the uploaded file is a raw payload (7 days) · RLS `own` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `owner_user_id` | uuid | NN, FK users |
| `ledger_account_id` | uuid | NN, FK ledger_accounts |
| `format` | text | NN, CHECK in (`pdf`, `csv`) |
| `template_id`, `template_semver` | text | |
| `file_object_key` | text | S3 key, 7-day lifecycle. There is no password column: the PDF password is entered on the device and never stored (F1) |
| `status` | text | NN, CHECK in (`uploaded`, `parsing`, `preview_ready`, `committed`, `cancelled`, `failed`) |
| `row_count`, `matched_count`, `new_count` | integer | Reconciliation preview counts |
| `error_code` | text | |
| `committed_at` | timestamptz | |

#### `template_samples` (supporting: donated samples)

Class specific · Retention: until consent is withdrawn or the donor deletes the account · RLS `own` for the donor; `staff` for review · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `donor_user_id` | uuid | NN, FK users |
| `consent_record_id` | uuid | NN, FK consent_records (purpose `sample_donation`) |
| `capture_source_id` | uuid | FK capture_sources |
| `channel` | text | NN |
| `redacted_text_enc` | bytea | NN |
| `review_status` | text | NN, DEFAULT `pending`, CHECK in (`pending`, `approved`, `rejected`) (manual redaction review, GAP-045) |
| `reviewed_by_staff_id` | uuid | FK staff_accounts |
| `corpus_sample_id` | text | UNIQUE when set |
| `withdrawn_at` | timestamptz | |

#### `oem_setup_guides` (supporting)

Class public · Retention: permanent · RLS `ref` · `[id] [ts] [v]`

| Column | Type | Constraints and notes |
|---|---|---|
| `brand` | text | NN |
| `os_family` | text | NN |
| `min_os_version`, `max_os_version` | text | |
| `locale` | text | NN, CHECK in (`id`, `en`) |
| `content` | jsonb | NN, steps with image keys in a public assets bucket; guides open the battery optimization list and never request a direct exemption (ADR-024) |
| `is_device_verified` | boolean | NN, DEFAULT false (fact android-19-oem-background-killing: paths unverified) |
| `verified_on` | date | |
| `status` | text | NN, CHECK in (`draft`, `published`) |

#### `categories` (Category)

Class personal · Retention: account lifetime; archival only · RLS `own` · `[id] [ts] [v] [arch]`

Every user gets their own copy of the default catalogue at sign-up, so defaults are editable (F11). The catalogue itself (codes, `id` and `en` names, icons, colors) is code in `packages/domain` and `packages/i18n`.

| Column | Type | Constraints and notes |
|---|---|---|
| `owner_user_id` | uuid | NN, FK users |
| `code` | text | Stable code of a default category (`makan_minum`, `sosial_traktiran`, `biaya_bank_admin`, `penyesuaian_saldo`, `transfer_antar_akun`, `utang_piutang`, `lainnya`); NULL for user-made categories; UNIQUE (`owner_user_id`, `code`) |
| `kind` | text | NN, CHECK in (`expense`, `income`, `system`) |
| `parent_id` | uuid | FK categories (same owner) |
| `name` | text | NN for user-made; NULL means use the i18n name of `code` |
| `icon`, `color` | text | NN |
| `sort_order` | integer | NN, DEFAULT 0 |

`system` categories (Transfer antar akun, Utang & Piutang, Penyesuaian saldo) never appear in pickers or in spending (F11). Bills, global rules and the merchant directory refer to categories by `code`, so each user's ledger uses that user's own category row.

#### `category_rules` (CategoryRule)

Class personal (user scope) or internal (global scope) · Retention: account lifetime; user rules are soft-deleted · RLS `own` for user scope; `ref` for global scope · `[id] [ts] [v]`

| Column | Type | Constraints and notes |
|---|---|---|
| `scope` | text | NN, CHECK in (`user`, `global`) |
| `owner_user_id` | uuid | FK users; NN iff `user` |
| `priority` | integer | NN, DEFAULT 0 |
| `conditions` | jsonb | NN, zod-validated: merchant id, description contains, source, ledger account, direction, amount range, counterparty (user scope only: global rules never match personal names, F11) |
| `outcome_category_id` | uuid | FK categories; user scope |
| `outcome_category_code` | text | Global scope |
| `outcome_tag_ids` | uuid[] | User scope |
| `is_transfer` | boolean | NN, DEFAULT false ("this is a transfer") |
| `is_enabled` | boolean | NN, DEFAULT true |
| `created_from_entry_id` | uuid | FK journal_entries (the correction that created it) |
| `deleted_at` | timestamptz | |

Check: exactly one outcome kind is set.

#### `merchants` (Merchant) and `merchant_aliases` (supporting)

Class public · Retention: permanent · RLS `ref` · `[id] [ts]` each. The source of the global directory is GAP-007.

`merchants`: `normalized_name` text NN UNIQUE; `default_category_code` text; `status` text NN CHECK in (`active`, `hidden`).

`merchant_aliases`: `merchant_id` uuid NN FK merchants; `alias_normalized` text NN UNIQUE; `source` text NN CHECK in (`staff`, `template`, `import`).

#### `tags` (supporting) and `journal_entry_tags`

Class personal · Retention: account lifetime · RLS `own` · `[id] [ts]` and `[id] [c]`

`tags`: `owner_user_id` uuid NN FK users; `name` text NN; UNIQUE (`owner_user_id`, lower(`name`)).

`journal_entry_tags`: `owner_user_id` uuid NN; `journal_entry_id` uuid NN; `tag_id` uuid NN; composite FKs keep all three on the same owner; UNIQUE (`journal_entry_id`, `tag_id`). Tags are metadata, so they can change on posted entries (F11 "Tags work across categories").

### 3.5 Ledger and reporting

Notation used in 3.5, section 4 and section 5: `Acct[x]` is one of the user's own asset or liability accounts (bank, e-wallet, cash, card, paylater, loan). `Exp[c]` and `Inc[c]` are category accounts for category code `c`. `Rcv[p]` and `Pay[p]` are the receivable from, and payable to, counterparty `p`. `Eq[opening]` is the opening-balance account, and `Eq[adj]` is the "Penyesuaian saldo" account.

#### `ledger_accounts` (LedgerAccount)

Class specific · Retention: account lifetime; archival only · RLS `own` · `[id] [ts] [v] [arch]`

| Column | Type | Constraints and notes |
|---|---|---|
| `owner_user_id` | uuid | NN, FK users |
| `type` | text | NN, CHECK in (`asset`, `liability`, `income`, `expense`, `equity`) |
| `subtype` | text | NN, CHECK in (`bank`, `ewallet`, `cash`, `credit_card`, `paylater`, `receivable`, `payable`, `category`, `opening_balance`, `emoney_card`, `investment`, `loan`) (§5 plus ADR-009) |
| `name` | text | NN for user-facing subtypes; NULL for system accounts, whose name derives from the counterparty or category |
| `currency` | char(3) | NN, DEFAULT `IDR`; an account holds one currency |
| `bank_registry_entry_id` | uuid | FK bank_registry_entries (bank, e-wallet, card issuer) |
| `account_hint` | text | For example last 4 digits, shown in account mapping |
| `counterparty_id` | uuid | FK counterparties; NN iff `receivable` or `payable` |
| `category_id` | uuid | FK categories; NN iff `category` |
| `credit_limit_minor` | bigint | CHECK >= 0; `credit_card` only |
| `statement_day`, `due_day` | smallint | CHECK 1 to 31; `credit_card` (both) and `paylater` (`due_day`) (F10) |
| `is_system` | boolean | NN, DEFAULT false; true for accounts the posting code creates (receivable, payable, category, opening balance) |
| `sort_order` | integer | NN, DEFAULT 0 |

Checks:

- `ledger_accounts_type_subtype_check`: `asset` with `bank`, `ewallet`, `cash`, `emoney_card`, `investment` or `receivable`; `liability` with `credit_card`, `paylater`, `loan` or `payable`; `income` and `expense` with `category`; `equity` with `opening_balance` or `category`. An equity `category` account must point at the `system` category `penyesuaian_saldo`, and an income or expense account at a category of the same kind (trigger `ledger_accounts_category_kind_check`).
- Credit fields only on the subtypes named above.

Keys: UNIQUE (`id`, `owner_user_id`, `currency`) as the composite FK target for lines and aggregates; UNIQUE (`owner_user_id`, `subtype`, `counterparty_id`, `currency`) WHERE `subtype` IN (`receivable`, `payable`); UNIQUE (`owner_user_id`, `category_id`, `currency`) WHERE `subtype = 'category'`; UNIQUE (`owner_user_id`, `currency`) WHERE `subtype = 'opening_balance'`. There is no balance column: balances are derived (section 4).

#### `counterparties` (supporting)

Class personal (another person's name in this user's books) · Retention: account lifetime · RLS `own` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `owner_user_id` | uuid | NN, FK users |
| `kind` | text | NN, CHECK in (`user`, `guest`, `named`) |
| `linked_user_id` | uuid | FK users; NN for `user` until that user is deleted |
| `bill_participant_id` | uuid | FK bill_participants; NN for `guest` |
| `name_snapshot` | text | NN; display name when last seen |
| `pseudonymized_at` | timestamptz | Set when the linked user deletes their account (GAP-015) |

Keys: UNIQUE (`owner_user_id`, `linked_user_id`) WHERE `linked_user_id` IS NOT NULL; UNIQUE (`owner_user_id`, `bill_participant_id`) WHERE `bill_participant_id` IS NOT NULL. `named` exists for personal debts with people outside Finly (GAP-012).

#### `journal_entries` (JournalEntry)

Class specific · Retention: account lifetime, never deleted before that · RLS `own` · `[id] [ts]` plus immutability triggers (section 4)

| Column | Type | Constraints and notes |
|---|---|---|
| `owner_user_id` | uuid | NN, FK users |
| `kind` | text | NN, DEFAULT `standard`, CHECK in (`standard`, `reversal`, `adjustment`, `reclassification`) |
| `status` | text | NN, CHECK in (`pending_review`, `posted`, `void`) |
| `source` | text | NN, CHECK in (`manual`, `android_notification`, `email`, `ios_share`, `android_share`, `web_upload`, `shortcut`, `sms`, `receipt`, `import`, `split_bill`, `settlement`, `system`). `android_share` and `web_upload` are added (section 8); `sms` has no producer in v1 (ADR-052) |
| `occurred_at` | timestamptz | NN; when money moved. Reversals and fact-correcting adjustments copy the original's value (section 5) |
| `posted_at` | timestamptz | Set when the entry first counts; never cleared |
| `voided_at` | timestamptz | |
| `void_reason` | text | CHECK in (`reversed`, `ignored`, `superseded`) |
| `description` | text | NN; display text, bounded length |
| `note` | text | User note |
| `merchant_id` | uuid | FK merchants |
| `attachment_id` | uuid | FK attachments (photo, F10) |
| `bill_id` | uuid | FK bills |
| `settlement_id` | uuid | FK settlements |
| `obligation_id` | uuid | FK obligations (forgiveness, personal debts) |
| `debt_simplification_id` | uuid | FK debt_simplifications |
| `recurring_occurrence_id` | uuid | FK recurring_occurrences |
| `reverses_entry_id` | uuid | FK journal_entries; UNIQUE when set (at most one reversal per entry) |
| `adjusts_entry_id` | uuid | FK journal_entries |
| `supersedes_entry_id` | uuid | FK journal_entries; a `pending_review` entry replaced by an edit before confirmation |
| `refund_of_entry_id` | uuid | FK journal_entries (F10 refunds). Reversals and adjustments of a refund copy it, so refund totals stay net (`ledger_daily_aggregates.refund_credit_minor`) |
| `idempotency_key` | text | NN; UNIQUE (`owner_user_id`, `idempotency_key`). Client key for user-created entries; `<event>:<source id>:<version>:<user id>` for server postings |
| `created_by_user_id` | uuid | FK users; the actor when not the owner (for example the bill creator) |
| `created_xact` | xid8 | NN, DEFAULT `pg_current_xact_id()`; lets triggers tell whether lines are being added in the entry's own transaction (confirm in the P0 invariant spike) |

Checks:

- `journal_entries_status_check`: `pending_review` has `posted_at` NULL; `posted` has `posted_at` set; `void` has `voided_at` and `void_reason` set, and `void_reason = 'reversed'` exactly when `posted_at` is set.
- `journal_entries_reversal_check`: `kind = 'reversal'` iff `reverses_entry_id` IS NOT NULL.
- Composite UNIQUE (`id`, `owner_user_id`) as the FK target for lines.

Indexes: (`owner_user_id`, `occurred_at` DESC, `id` DESC) for the transaction list; (`owner_user_id`, `status`) WHERE `status = 'pending_review'`; (`bill_id`); (`settlement_id`); (`owner_user_id`, `merchant_id`).

#### `journal_lines` (JournalLine)

Class specific · Retention: account lifetime · RLS `own` · `[id] [c]`, insert-only

| Column | Type | Constraints and notes |
|---|---|---|
| `journal_entry_id` | uuid | NN |
| `owner_user_id` | uuid | NN (copied from the entry for RLS and indexes) |
| `ledger_account_id` | uuid | NN |
| `amount_minor` | bigint | NN, CHECK (`amount_minor` <> 0); debit positive, credit negative |
| `currency` | char(3) | NN |

Keys: FK (`journal_entry_id`, `owner_user_id`) REFERENCES journal_entries (`id`, `owner_user_id`); FK (`ledger_account_id`, `owner_user_id`, `currency`) REFERENCES ledger_accounts (`id`, `owner_user_id`, `currency`). Together they guarantee that a line's account and entry belong to the same user and that the line's currency is its account's currency. Indexes: (`journal_entry_id`); (`ledger_account_id`, `journal_entry_id`). Balance and immutability triggers are in section 4.

#### `ledger_daily_aggregates` (supporting: report aggregates at daily grain)

Class specific · Retention: account lifetime · RLS `own` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `owner_user_id` | uuid | NN |
| `ledger_account_id` | uuid | NN; FK (`ledger_account_id`, `owner_user_id`, `currency`) as for lines |
| `day_on` | date | NN; local day of `occurred_at` in the owner's timezone |
| `currency` | char(3) | NN |
| `debit_minor` | bigint | NN, DEFAULT 0, CHECK >= 0; sum of positive lines |
| `credit_minor` | bigint | NN, DEFAULT 0, CHECK >= 0; absolute sum of negative lines |
| `refund_credit_minor` | bigint | NN, DEFAULT 0, CHECK >= 0 and <= `credit_minor`. Category accounts only (0 elsewhere): the net credit of lines from entries with `refund_of_entry_id` set, which includes reversals and adjustments of refunds. It never goes negative on a day because corrections copy the refund's `occurred_at`. Serves F2's separate refund figure |
| `entry_count` | integer | NN, DEFAULT 0, CHECK >= 0 |

Keys: UNIQUE (`ledger_account_id`, `day_on`); index (`owner_user_id`, `day_on`). How it stays in sync: section 4.

#### `aggregate_verification_runs` (supporting)

Class internal · Retention: 1 year (engineering default) · RLS `system` (write), `staff` (read) · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `trigger` | text | NN, CHECK in (`nightly`, `timezone_change`, `manual`) |
| `owner_user_id` | uuid | FK users; set for single-user runs |
| `started_at`, `finished_at` | timestamptz | |
| `users_checked` | integer | NN, DEFAULT 0 |
| `mismatch_count` | integer | NN, DEFAULT 0 |
| `mismatches` | jsonb | Owner, account and day ids only; never amounts |
| `status` | text | NN, CHECK in (`running`, `passed`, `mismatch`, `error`) |
| `alerted_at` | timestamptz | |

#### `monthly_recaps` (supporting)

Class specific · Retention: account lifetime · RLS `own` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `owner_user_id` | uuid | NN, FK users |
| `month_on` | date | NN; UNIQUE (`owner_user_id`, `month_on`) |
| `payload` | jsonb | NN; the recap figures (F2, F14) computed from aggregates, stored so the recap does not change after later corrections |
| `computation_version` | text | NN |
| `generated_at` | timestamptz | NN |
| `notified_at`, `viewed_at` | timestamptz | |

### 3.6 Bills, obligations and settlements

Every child table of `bills` carries `currency` with FK (`bill_id`, `currency`) REFERENCES bills (`id`, `currency`) and `ON DELETE CASCADE`; the `bills` delete trigger allows deletion only of drafts. All amounts here are whole rupiah for IDR (1.5). Limits of 200 items and 50 participants per bill (F3) come from remote config and are checked by the API, not by fixed CHECKs.

#### `bills` (Bill)

Class specific · Retention: account lifetime of the creator (shared history; handling after deletion is GAP-015) · RLS `bill` · `[id] [ts] [v]`

| Column | Type | Constraints and notes |
|---|---|---|
| `circle_id` | uuid | FK circles; NULL for a bill among friends |
| `creator_user_id` | uuid | FK users; NN until the creator is deleted |
| `title` | text | NN, bounded length |
| `merchant_id` | uuid | FK merchants |
| `merchant_name` | text | As printed or typed |
| `category_code` | text | NN; each participant's ledger uses their own category with this code (3.4) |
| `occurred_at` | timestamptz | NN |
| `due_on` | date | Optional due date shown to participants (F4) |
| `currency` | char(3) | NN, DEFAULT `IDR`; UNIQUE (`id`, `currency`) for child FKs |
| `status` | text | NN, DEFAULT `draft`, CHECK in (`draft`, `published`, `settling`, `settled`, `void`) |
| `published_version_no` | integer | NN, DEFAULT 0; number of the latest `bill_versions` row |
| `split_mode` | text | NN, CHECK in (`by_item`, `equal`, `custom_amount`, `percentage`) |
| `is_self_claim` | boolean | NN, DEFAULT false |
| `is_remainder_split_equally` | boolean | NN, DEFAULT false ("bagi rata sisanya", F3) |
| `rounding_unit_minor` | bigint | NN, DEFAULT 100, CHECK in (100, 10000, 50000, 100000) |
| `printed_total_minor` | bigint | CHECK >= 0; NULL when no printed total was read |
| `computed_total_minor` | bigint | NN, DEFAULT 0, CHECK >= 0 |
| `is_difference_accepted` | boolean | NN, DEFAULT false; with `difference_accepted_by_user_id` and `difference_accepted_at` (F3). Which total governs is GAP-002 |
| `receipt_extraction_id` | uuid | FK receipt_extractions |
| `source_journal_entry_id` | uuid | FK journal_entries; the creator's transaction behind "Split tagihan ini" (F3), converted on publish (section 5) |
| `published_at`, `settled_at`, `closed_at`, `voided_at` | timestamptz | `closed_at` records the payer's "close" action (F4) |

Checks: `bills_status_timestamps_check` (each status has its timestamp); `bills_difference_check` (publishing requires `printed_total_minor` IS NULL, or equal to `computed_total_minor`, or `is_difference_accepted`). Indexes: (`circle_id`, `status`); (`creator_user_id`, `created_at` DESC).

#### `bill_items` (BillItem)

Class specific · Retention: with the bill · RLS `bill` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `bill_id` | uuid | NN, FK bills, CASCADE |
| `currency` | char(3) | NN |
| `position` | integer | NN |
| `name` | text | NN, bounded length; untrusted OCR text |
| `qty_milli` | bigint | NN, DEFAULT 1000, CHECK > 0 |
| `unit_price_minor` | bigint | NN, CHECK >= 0 |
| `line_discount_minor` | bigint | NN, DEFAULT 0, CHECK >= 0 |
| `line_total_minor` | bigint | NN, CHECK >= 0; as printed or computed; mismatches surface in the reconciliation badge |
| `is_tax_inclusive` | boolean | NN, DEFAULT false |
| `source_bbox` | jsonb | `{ attachmentId, page, x, y, w, h }` normalized 0 to 1, for tap-to-highlight (F3) |

Index: (`bill_id`, `position`).

#### `bill_charges` (BillCharge)

Class specific · Retention: with the bill · RLS `bill` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `bill_id` | uuid | NN, FK bills, CASCADE |
| `currency` | char(3) | NN |
| `position` | integer | NN; charges apply in this order (ADR-033) |
| `kind` | text | NN, CHECK in (`service`, `tax_pb1`, `tax_ppn`, `packaging`, `delivery`, `tip`, `other`). PB1, PBJT and "Pajak Resto" map to `tax_pb1`; a PPN line on a restaurant receipt stays `tax_ppn` as printed (facts tax-pbjt, tax-ppn) |
| `label` | text | As printed |
| `rate_bps` | integer | CHECK >= 0 |
| `amount_minor` | bigint | CHECK >= 0 |
| `base` | text | NN, DEFAULT `subtotal`, CHECK in (`subtotal`, `subtotal_plus_service`) |
| `is_flagged_for_review` | boolean | NN, DEFAULT false; set for a food and beverage tax above 10% (fact tax-pbjt) |
| `computed_amount_minor` | bigint | NN, DEFAULT 0, CHECK >= 0; the engine's value (rounding per ADR-033, GAP-002) |

Check: `rate_bps` IS NOT NULL OR `amount_minor` IS NOT NULL. No rate is hardcoded anywhere (F3).

#### `bill_discounts` (BillDiscount)

Class specific · Retention: with the bill · RLS `bill` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `bill_id` | uuid | NN, FK bills, CASCADE |
| `currency` | char(3) | NN |
| `scope` | text | NN, CHECK in (`bill`, `item`) |
| `bill_item_id` | uuid | FK bill_items; NN iff `item` |
| `label` | text | |
| `rate_bps` | integer | CHECK >= 0 |
| `amount_minor` | bigint | CHECK >= 0 |
| `computed_amount_minor` | bigint | NN, DEFAULT 0, CHECK >= 0 |

Check: `rate_bps` IS NOT NULL OR `amount_minor` IS NOT NULL. A discount printed on the item line itself is `bill_items.line_discount_minor`.

#### `bill_participants` (BillParticipant)

Class personal (guest phone: personal, encrypted) · Retention: with the bill · RLS `bill`; guests only through `guest_bill_view()` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `bill_id` | uuid | NN, FK bills, CASCADE |
| `currency` | char(3) | NN |
| `user_id` | uuid | FK users |
| `guest_name` | text | For guests (F3, F21) |
| `guest_phone_enc` | bytea | Optional; purpose and notice are GAP-017 |
| `display_name_snapshot` | text | NN |
| `position` | integer | NN; deterministic tie-break for rounding (ADR-006) |
| `custom_amount_minor` | bigint | CHECK >= 0; `custom_amount` mode |
| `percentage_bps` | integer | CHECK 0 to 10000; `percentage` mode |
| `declined_at` | timestamptz | "Bukan tagihanku" (F8) |
| `party_deleted_at` | timestamptz | |

Keys: UNIQUE (`bill_id`, `user_id`) WHERE `user_id` IS NOT NULL; UNIQUE (`bill_id`, `position`). Check `bill_participants_identity_check`: exactly one of `user_id` or `guest_name`, unless `party_deleted_at` is set.

#### `item_assignments` (ItemAssignment)

Class specific · Retention: with the bill · RLS `bill`; self-claims through `claim_bill_item()` and `unclaim_bill_item()` · `[id] [c]`

| Column | Type | Constraints and notes |
|---|---|---|
| `bill_item_id` | uuid | NN, FK bill_items, CASCADE |
| `bill_participant_id` | uuid | NN, FK bill_participants, CASCADE |
| `weight` | integer | NN, DEFAULT 1, CHECK > 0 |
| `claimed_by_user_id` | uuid | FK users; the user who tapped |

Keys: UNIQUE (`bill_item_id`, `bill_participant_id`). A claim is an idempotent insert and an unclaim a delete, both under the bill row lock (ADR-017).

#### `bill_payers` (BillPayer)

Class specific · Retention: with the bill · RLS `bill` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `bill_id` | uuid | NN, FK bills, CASCADE |
| `currency` | char(3) | NN |
| `bill_participant_id` | uuid | NN, FK bill_participants; UNIQUE (`bill_id`, `bill_participant_id`) |
| `amount_paid_minor` | bigint | NN, CHECK > 0, whole rupiah (1.5). When a captured debit with sen supplies the payment (5.2 rows 11 and 12), this is the captured principal truncated to whole rupiah; the ledger credits the exact captured amount (5.1) |
| `paying_ledger_account_id` | uuid | FK ledger_accounts; set only by that payer. It is an opaque id to others (ledger RLS hides the account) and API DTOs omit it for non-owners |

Checks: a trigger rejects guests as payers (guests have no ledger or payment methods). Publishing requires the payers' amounts to sum to the bill total, subject to the accepted-difference rule (GAP-002); any gap between the payers' sum and the shares' sum is the payers' own cost `D` (5.1, provisional).

#### `bill_shares` (BillShare)

Class specific · Retention: with the bill (history in `bill_versions`) · RLS `bill` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `bill_id` | uuid | NN, FK bills, CASCADE |
| `currency` | char(3) | NN |
| `bill_participant_id` | uuid | NN, FK bill_participants; UNIQUE (`bill_id`, `bill_participant_id`) |
| `computed_for_version_no` | integer | NN |
| `items_subtotal_minor` | bigint | NN, CHECK >= 0 |
| `discounts_minor` | bigint | NN, CHECK >= 0 |
| `charges_minor` | bigint | NN, CHECK >= 0 |
| `rounding_adjustment_minor` | bigint | NN, CHECK >= 0 |
| `rounding_direction` | text | NN, CHECK in (`none`, `up`, `down`) |
| `total_minor` | bigint | NN, CHECK >= 0 |
| `breakdown` | jsonb | NN; per-item and per-charge amounts for "kenapa segini?", stored so later engine changes do not rewrite history |

Check `bill_shares_total_check`: `total = items_subtotal - discounts + charges ± rounding_adjustment` by direction. The domain guarantees that the shares sum to the bill total (ADR-006).

#### `obligations` (Obligation)

Class specific · Retention: account lifetime of the parties · RLS `party` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `kind` | text | NN, CHECK in (`bill_share`, `bill_adjustment`, `simplified`, `personal_debt`) |
| `bill_id` | uuid | FK bills; NULL for `personal_debt` (GAP-012) and `simplified` |
| `bill_version_no` | integer | Version that created it |
| `circle_id` | uuid | FK circles; copied from the bill, used for circle balances |
| `debtor_user_id` | uuid | FK users |
| `debtor_participant_id` | uuid | FK bill_participants; a guest debtor |
| `creditor_user_id` | uuid | FK users |
| `personal_counterparty_id` | uuid | FK counterparties; the other side of a `personal_debt` who is not a Finly user |
| `amount_minor` | bigint | NN, CHECK > 0; immutable (trigger `obligations_amount_immutable_check`) |
| `currency` | char(3) | NN |
| `status` | text | NN, DEFAULT `open`, CHECK in (`open`, `marked_paid`, `confirmed`, `disputed`, `forgiven`, `cancelled`) |
| `cancel_reason` | text | CHECK in (`superseded`, `simplified`, `declined`, `voided`, `removed`); NN iff `cancelled` |
| `parent_obligation_id` | uuid | FK obligations; the obligation a `bill_adjustment` corrects (F3 step 9) |
| `simplification_id` | uuid | FK debt_simplifications; creator of a `simplified` obligation |
| `superseded_by_simplification_id` | uuid | FK debt_simplifications |
| `due_on` | date | |
| `marked_paid_at`, `confirmed_at`, `disputed_at`, `forgiven_at`, `cancelled_at` | timestamptz | |
| `party_deleted_at` | timestamptz | GAP-015 |

Checks: `obligations_parties_check`: for `bill_share`, `bill_adjustment` and `simplified`, exactly one of `debtor_user_id` and `debtor_participant_id`, and `creditor_user_id` NN, unless `party_deleted_at` is set; for `personal_debt`, exactly one user side plus `personal_counterparty_id`. Debtor and creditor differ. Indexes: (`creditor_user_id`, `status`); (`debtor_user_id`, `status`); (`circle_id`, `currency`, `status`); (`bill_id`). Circle balances and the Beranda Piutang and Utang cards are queries over these rows, never stored numbers (F4, F7).

#### `settlements` (Settlement)

Class specific · Retention: account lifetime of the parties · RLS `party` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `obligation_id` | uuid | NN, FK obligations; UNIQUE WHERE `status` <> `cancelled` |
| `debtor_user_id` | uuid | FK users (NULL for a guest) |
| `debtor_participant_id` | uuid | FK bill_participants (guest) |
| `creditor_user_id` | uuid | NN, FK users |
| `amount_minor` | bigint | NN, CHECK > 0; equals the obligation amount (partial payments are not in the visible spec) |
| `currency` | char(3) | NN |
| `method` | text | NN, CHECK in (`flip_level1`, `bank_transfer`, `ewallet`, `qris_image`, `cash`) (ADR-037) |
| `payment_method_id` | uuid | FK payment_methods (the creditor's) |
| `payment_method_details_version` | integer | Version the debtor saw |
| `destination_snapshot_enc` | bytea | Bank, number and holder at the time, under the creditor's key |
| `destination_last4` | text | |
| `proof_attachment_id` | uuid | FK attachments; optional proof screenshot (F4) |
| `status` | text | NN, CHECK in (`marked`, `confirmed`, `cancelled`) |
| `marked_by_user_id` | uuid | FK users; the payer when they confirm first (ARCHITECTURE 4.4) |
| `marked_by_participant_id` | uuid | FK bill_participants; a guest mark, only if GAP-017 allows it |
| `marked_at` | timestamptz | NN |
| `confirmed_by_user_id` | uuid | FK users |
| `confirmed_at` | timestamptz | |
| `confirmed_via` | text | CHECK in (`manual`, `cash`, `auto_match`) |
| `cancelled_at` | timestamptz | |
| `cancel_reason` | text | CHECK in (`withdrawn_by_debtor`, `rejected_by_creditor`) |

Matched captures are `capture_links.settlement_id`.

#### `bill_versions` (BillVersion)

Class specific · Retention: with the bill · RLS `bill` · `[id] [c]`, append-only

| Column | Type | Constraints and notes |
|---|---|---|
| `bill_id` | uuid | NN, FK bills |
| `version_no` | integer | NN; UNIQUE (`bill_id`, `version_no`) |
| `reason` | text | NN for versions after the first |
| `snapshot` | jsonb | NN; items, charges, discounts, participants (without encrypted fields), payers, shares and obligation ids at publish |
| `created_by_user_id` | uuid | FK users |

#### `bill_events` (BillEvent)

Class personal · Retention: with the bill · RLS `bill` · `[id] [c]`, append-only

| Column | Type | Constraints and notes |
|---|---|---|
| `bill_id` | uuid | NN, FK bills |
| `actor_user_id` | uuid | FK users |
| `actor_participant_id` | uuid | FK bill_participants (guest actions) |
| `type` | text | NN, CHECK list in packages/validation (`created`, `item_claimed`, `item_unclaimed`, `published`, `edited`, `voided`, `declined`, `marked_paid`, `confirmed`, `rejected`, `forgiven`, `disputed`, `dispute_resolved`, `nudged`, `closed`, `receiving_methods_changed`) |
| `data` | jsonb | Ids and enum values only |

Index: (`bill_id`, `created_at`).

#### `receipt_extractions` (ReceiptExtraction) and `receipt_extraction_images`

Class specific · Retention: with the bill until GAP-005 and GAP-008 decide · RLS `own` · `[id] [ts]` and `[id] [c]`

`receipt_extractions`:

| Column | Type | Constraints and notes |
|---|---|---|
| `owner_user_id` | uuid | NN, FK users |
| `bill_id` | uuid | FK bills |
| `status` | text | NN, CHECK in (`queued`, `processing`, `succeeded`, `failed`, `cancelled`) (async job with cancel, F3; stages per §8.1, GAP-005) |
| `progress_pct` | smallint | CHECK 0 to 100 |
| `provider` | text | NN; `mock` until GAP-004 |
| `model_versions` | jsonb | |
| `raw_output` | jsonb | Untrusted model output as received |
| `normalized_output` | jsonb | After zod validation and domain reconciliation (ADR-032) |
| `validation_report` | jsonb | |
| `latency_ms` | integer | |
| `user_corrections` | jsonb | Field-level diffs made in review |
| `error_code` | text | |
| `started_at`, `finished_at`, `cancelled_at` | timestamptz | |

`receipt_extraction_images`: `receipt_extraction_id` uuid NN FK; `attachment_id` uuid NN FK attachments; `page_no` smallint NN; UNIQUE (`receipt_extraction_id`, `page_no`) (several photos for long receipts, F3).

#### `guest_access_tokens` (supporting)

Class internal · Retention: 30 days after expiry or revocation · RLS `definer` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `bill_participant_id` | uuid | NN, FK bill_participants (a guest) |
| `token_hash` | bytea | NN, UNIQUE; the token travels in the URL fragment (ADR-043) |
| `created_by_user_id` | uuid | NN, FK users |
| `expires_at` | timestamptz | NN; the lifetime is GAP-017 |
| `revoked_at`, `last_used_at` | timestamptz | |

#### `obligation_nudges` (supporting)

Class personal · Retention: with the obligation · RLS `party` · `[id] [c]`

| Column | Type | Constraints and notes |
|---|---|---|
| `obligation_id` | uuid | NN, FK obligations |
| `sent_by_user_id` | uuid | NN, FK users |
| `notification_id` | uuid | FK notifications |

The API inserts a nudge only if none exists for the obligation in the last 12 hours, checked under a row lock on the obligation (F4 "Ingatkan").

#### `disputes` (supporting)

Class personal · Retention: with the bill · RLS `party` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `bill_id` | uuid | NN, FK bills |
| `obligation_id` | uuid | FK obligations |
| `raised_by_user_id` | uuid | FK users |
| `raised_by_participant_id` | uuid | FK bill_participants (guest, only if GAP-017 allows) |
| `bill_item_id` | uuid | FK bill_items; the disputed line, if any |
| `obligation_prior_status` | text | NN, CHECK in (`open`, `marked_paid`); restored or resolved from here |
| `comment` | text | NN, bounded length; untrusted content |
| `status` | text | NN, DEFAULT `open`, CHECK in (`open`, `resolved`, `withdrawn`) |
| `resolution_note` | text | |
| `resolved_by_user_id` | uuid | FK users |
| `resolved_in_version_no` | integer | Bill version that resolved it, if any |
| `resolved_at` | timestamptz | |

#### `debt_simplifications` (supporting)

Class specific · Retention: circle lifetime · RLS `circle` · `[id] [c]`, append-only

| Column | Type | Constraints and notes |
|---|---|---|
| `circle_id` | uuid | NN, FK circles |
| `currency` | char(3) | NN |
| `applied_by_user_id` | uuid | NN, FK users |
| `before_snapshot` | jsonb | NN; cancelled obligation ids, amounts and nets |
| `after_snapshot` | jsonb | NN; created obligation ids, amounts and nets |

The domain property test proves that nets are preserved and the transfer count is at most n-1 (ADR-035); a trigger re-checks net preservation on insert.

### 3.7 Planning and personal debts

#### `budgets` (Budget)

Class specific · Retention: account lifetime; archival only · RLS `own` · `[id] [ts] [v] [arch]`

| Column | Type | Constraints and notes |
|---|---|---|
| `owner_user_id` | uuid | NN, FK users |
| `category_id` | uuid | FK categories (kind `expense`); NULL means the overall budget |
| `amount_minor` | bigint | NN, CHECK > 0 |
| `currency` | char(3) | NN |
| `period_start_day` | smallint | NN, DEFAULT 1, CHECK 1 to 31; a day that does not exist in a month falls back to that month's last day (F12) |
| `rollover` | text | NN, DEFAULT `none`, CHECK in (`none`, `surplus`, `overspend`) (F12) |
| `alert_thresholds_bps` | integer[] | NN, DEFAULT `{8000,10000}` (80% and 100%, configurable, F12) |

Keys: UNIQUE (`owner_user_id`, `category_id`, `currency`) NULLS NOT DISTINCT WHERE `archived_at` IS NULL. Suggested amounts (the average of the last 3 months) and "Aman dibelanjakan hari ini" are computed, not stored. Progress reads the category accounts' daily aggregates, which hold only the user's own share of split bills (F8, F12).

#### `budget_alert_events` (supporting)

Class specific · Retention: account lifetime · RLS `own` · `[id] [c]`

| Column | Type | Constraints and notes |
|---|---|---|
| `budget_id` | uuid | NN, FK budgets |
| `owner_user_id` | uuid | NN, FK users |
| `period_start_on` | date | NN |
| `threshold_bps` | integer | NN |
| `notification_id` | uuid | FK notifications |

Keys: UNIQUE (`budget_id`, `period_start_on`, `threshold_bps`), which is the F12 rule "at most once per threshold per period". Delivery respects quiet hours through `reminders` scheduling.

#### `goals` (Goal)

Class specific · Retention: account lifetime; archived goals keep their history (F13) · RLS `own` · `[id] [ts] [v] [arch]`

| Column | Type | Constraints and notes |
|---|---|---|
| `owner_user_id` | uuid | NN, FK users |
| `name` | text | NN |
| `target_minor` | bigint | NN, CHECK > 0 |
| `currency` | char(3) | NN |
| `target_on` | date | Optional target date |
| `emoji` | text | |
| `photo_attachment_id` | uuid | FK attachments |
| `linked_ledger_account_id` | uuid | FK ledger_accounts (same owner and currency, an asset account) |
| `milestones_reached_bps` | integer[] | NN, DEFAULT `{}`; subset of 2500, 5000, 7500, 10000 (F13) |

Progress is the linked account's balance or the sum of contributions (F13). The warning when earmarks across goals exceed the linked balance is computed.

#### `goal_contributions` (GoalContribution)

Class specific · Retention: with the goal · RLS `own` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `goal_id` | uuid | NN, FK goals |
| `owner_user_id` | uuid | NN, FK users |
| `amount_minor` | bigint | NN, CHECK > 0 |
| `currency` | char(3) | NN |
| `contributed_on` | date | NN |
| `note` | text | |

An earmark moves no money and posts no journal entry (F13).

#### `recurring_rules` (RecurringRule)

Class specific · Retention: account lifetime; archival only · RLS `own` (and `circle` for `circle_bill` rules) · `[id] [ts] [v] [arch]`

| Column | Type | Constraints and notes |
|---|---|---|
| `owner_user_id` | uuid | NN, FK users |
| `kind` | text | NN, CHECK in (`expense`, `income`, `circle_bill`). `circle_bill` (F7 recurring shared expenses) is modeled but blocked by GAP-011 |
| `name` | text | NN (kos, cicilan, listrik, BPJS, gaji, F15) |
| `schedule_kind` | text | NN, CHECK in (`monthly_day`, `weekly`, `yearly`, `every_n_days`) |
| `day_of_month` | smallint | CHECK 1 to 31; month-end safe with the F12 fallback rule |
| `weekday` | smallint | CHECK 1 to 7 (ISO) |
| `month_of_year` | smallint | CHECK 1 to 12 |
| `interval_days` | integer | CHECK > 0 |
| `anchor_on` | date | NN |
| `end_on` | date | |
| `amount_kind` | text | NN, CHECK in (`fixed`, `variable`) |
| `amount_minor` | bigint | CHECK > 0; NN when `fixed`; an estimate or NULL when `variable` |
| `currency` | char(3) | NN |
| `ledger_account_id` | uuid | FK ledger_accounts (paying or receiving account) |
| `category_id` | uuid | FK categories |
| `circle_id` | uuid | FK circles; NN iff `circle_bill` |
| `reminder_offsets_days` | integer[] | NN; no DB default. The visible text gives 3 days and 1 day before; the third offset is cut off (GAP-011) |
| `next_due_on` | date | Maintained by the scheduler |
| `is_paused` | boolean | NN, DEFAULT false |

Check `recurring_rules_schedule_fields_check`: the fields required by `schedule_kind` are set and the others are NULL.

#### `recurring_occurrences` (supporting)

Class specific · Retention: with the rule · RLS `own` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `recurring_rule_id` | uuid | NN, FK recurring_rules |
| `owner_user_id` | uuid | NN, FK users |
| `due_on` | date | NN; UNIQUE (`recurring_rule_id`, `due_on`) |
| `amount_minor` | bigint | CHECK > 0; the confirmed amount for variable rules |
| `currency` | char(3) | NN |
| `status` | text | NN, DEFAULT `pending`, CHECK in (`pending`, `recorded`, `skipped`). Whether an occurrence records itself or only reminds is GAP-011 |
| `journal_entry_id` | uuid | FK journal_entries |
| `bill_id` | uuid | FK bills (circle bills, GAP-011) |
| `resolved_at` | timestamptz | |

#### `reminders` (Reminder)

Class personal · Retention: 90 days after sending or cancellation (engineering default) · RLS `own` on the recipient; written by the worker · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `owner_user_id` | uuid | NN, FK users (recipient) |
| `kind` | text | NN, CHECK in (`recurring_due`, `obligation_schedule`, `budget_alert`) |
| `recurring_occurrence_id` | uuid | FK recurring_occurrences |
| `obligation_id` | uuid | FK obligations; circle reminder schedule, default day 1, 3 and 7 (F4) |
| `budget_alert_event_id` | uuid | FK budget_alert_events |
| `offset_days` | integer | NN; days relative to the due or publish date |
| `scheduled_for_at` | timestamptz | NN; already moved out of 21:00 to 08:00 local time (F4, ADR-011) |
| `status` | text | NN, DEFAULT `scheduled`, CHECK in (`scheduled`, `sent`, `cancelled`) |
| `sent_at` | timestamptz | |
| `notification_id` | uuid | FK notifications |

Keys: UNIQUE (`kind`, `recurring_occurrence_id`, `obligation_id`, `budget_alert_event_id`, `offset_days`) NULLS NOT DISTINCT, so a retried scheduler never sends a reminder twice. Manual "Ingatkan" nudges are `obligation_nudges`.

#### Personal debts (F16, provisional)

Only the scope line exists (GAP-012). Under GAP-012 option B, a personal debt is an `obligations` row with `kind = 'personal_debt'`, no bill, one Finly user side (the owner) and a counterparty (`counterparties` of kind `user` or `named`), settled through `settlements` or forgiven by the owner as creditor. It posts only in the owner's ledger (5.3): the counterparty gets no entry and no obligation, even when it is a Finly user. Forgiveness of a debt the owner owes, and tasks beyond create, settle and forgive, are blocked by GAP-012.

### 3.8 Platform

#### `notifications` (Notification)

Class specific (parameters may carry amounts for in-app rendering) · Retention: no automatic purge until GAP-013 · RLS `own` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `user_id` | uuid | NN, FK users |
| `category` | text | NN, CHECK in (`bill`, `settlement`, `reminder`, `budget`, `capture`, `social`, `security`, `recap`, `system`); the final list is GAP-013 |
| `template_key` | text | NN, i18n key `<feature>.<screen>.<element>` |
| `params` | jsonb | NN; never copied into provider payloads, which carry only the notification id, the category and neutral text (ADR-041) |
| `entity_type` | text | |
| `entity_id` | uuid | |
| `read_at` | timestamptz | |
| `push_status` | text | NN, DEFAULT `not_applicable`, CHECK in (`not_applicable`, `queued`, `sent`, `failed`, `deferred_quiet_hours`, `suppressed_by_preference`) |
| `push_sent_at` | timestamptz | |

Index: (`user_id`, `created_at` DESC, `id` DESC); (`user_id`) WHERE `read_at` IS NULL.

#### `notification_preferences` (NotificationPreference)

Class personal · Retention: account lifetime · RLS `own` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `user_id` | uuid | NN, FK users, UNIQUE |
| `push_preview` | text | NN, DEFAULT `show_bill_amounts` (F2 default), CHECK in (`hide_all`, `hide_amounts`, `show_bill_amounts`). Amounts are rendered on the device after fetching, never placed in provider payloads (GAP-019 option 1) |
| `quiet_hours_start` | time | NN, DEFAULT `21:00` (F4) |
| `quiet_hours_end` | time | NN, DEFAULT `08:00` (F4) |
| `category_settings` | jsonb | NN, DEFAULT `{}`; per-category, per-channel toggles validated by zod. The categories and whether users can edit quiet hours are GAP-013 |

#### `web_push_subscriptions` (supporting)

Class personal · Retention: until revoked or rejected by the push service · RLS `own` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `user_id` | uuid | NN, FK users |
| `device_id` | uuid | FK devices (platform `web`) |
| `endpoint_enc` | bytea | NN |
| `endpoint_hash` | bytea | NN, UNIQUE |
| `p256dh_enc`, `auth_enc` | bytea | NN |
| `last_success_at`, `revoked_at` | timestamptz | |

#### `attachments` (Attachment)

Class specific for `receipt_image`, `transaction_photo`, `settlement_proof`, `qris_image` and `export_file`; personal otherwise · Retention: with the owning record; receipts per GAP-005 · RLS `own`; other users get signed URLs only after the API authorizes the record that references the file · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `owner_user_id` | uuid | NN, FK users |
| `purpose` | text | NN, CHECK in (`avatar`, `circle_photo`, `receipt_image`, `transaction_photo`, `settlement_proof`, `message_image`, `qris_image`, `goal_photo`, `export_file`) |
| `bucket` | text | NN; private, SSE-KMS |
| `object_key` | text | NN, UNIQUE |
| `content_type` | text | NN, CHECK against an allowlist in packages/validation |
| `size_bytes` | bigint | NN, CHECK > 0; per-purpose limits in remote config |
| `image_sha256` | bytea | For the duplicate-receipt warning (F3) |
| `width`, `height` | integer | |
| `status` | text | NN, DEFAULT `pending_upload`, CHECK in (`pending_upload`, `ready`, `deleted`) |
| `retention_expires_at` | timestamptz | |
| `deleted_at` | timestamptz | |

Index: (`owner_user_id`, `purpose`, `image_sha256`). Raw capture uploads (shared screenshots, statement files) are not attachments; they are `capture_events.raw_object_key` with raw-payload retention.

#### `audit_logs` (AuditLog)

Class personal (actor and target ids; no financial values) · Retention: set with counsel (GAP-035) · RLS `system`; `finly_app` may INSERT; `staff` reads · `[id] [c]`, append-only

| Column | Type | Constraints and notes |
|---|---|---|
| `actor_type` | text | NN, CHECK in (`user`, `staff`, `system`, `guest`) |
| `actor_id` | uuid | |
| `action` | text | NN, dotted code (`payment_method.revealed`, `staff_access.granted`, `feature_flag.changed`) |
| `target_type` | text | |
| `target_id` | uuid | |
| `subject_user_id` | uuid | Whose data the action touched (no FK, so the log outlives the user) |
| `reason` | text | NN for staff access (ADR-051) |
| `access_expires_at` | timestamptz | For `staff_access.granted`; audited admin views require an unexpired row |
| `trace_id` | text | |
| `metadata` | jsonb | Enums and ids only, size-capped |

Indexes: (`subject_user_id`, `created_at`); (`actor_type`, `actor_id`, `created_at`).

#### `data_export_jobs` (DataExportJob)

Class specific · Retention: file 7 days after ready (1.11) · RLS `own` · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `user_id` | uuid | NN, FK users |
| `kind` | text | NN, CHECK in (`privacy_export`, `report_csv`); contents and formats are GAP-015 and GAP-014 |
| `status` | text | NN, DEFAULT `requested`, CHECK in (`requested`, `running`, `ready`, `expired`, `failed`) |
| `params` | jsonb | Report filters for `report_csv` |
| `reauth_grant_id` | uuid | NN; the step-up behind the request (F9), without a FK because grants are purged after 24 hours |
| `file_attachment_id` | uuid | FK attachments |
| `ready_at`, `expires_at`, `downloaded_at` | timestamptz | |
| `error_code` | text | |

The API rejects a new job while a `security_locks` row covers `data_export` (F9).

#### `deletion_requests` (DeletionRequest)

Class personal (a user id only) · Retention: kept as a tombstone (section 7.3) · RLS `own` while the user exists (SELECT, INSERT); `system` for the job; `staff` reads status · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `user_id` | uuid | NN; deliberately no FK, so the row outlives the user |
| `requested_via` | text | NN, CHECK in (`app`, `web`) (both stores require both paths, ADR-053) |
| `reauth_grant_id` | uuid | No FK (the grant is deleted with the user) |
| `status` | text | NN, DEFAULT `requested`, CHECK in (`requested`, `scheduled`, `running`, `completed`, `cancelled`, `failed`) |
| `scheduled_for_at` | timestamptz | Grace period is GAP-015; equal to the request time if GAP-015 chooses immediate deletion |
| `started_at`, `completed_at`, `cancelled_at` | timestamptz | |
| `steps` | jsonb | NN, DEFAULT `{}`; progress flags: `apple_revoked`, `objects_deleted`, `rows_deleted`, `data_key_destroyed`, `deletion_log_written` |
| `failure_code` | text | |

Keys: UNIQUE (`user_id`) WHERE `status` IN (`requested`, `scheduled`, `running`). Ledger immutability triggers allow deletes only for `finly_worker` while this row is `running` (section 4).

#### `data_subject_requests` (supporting: UU PDP requests)

Class personal · Retention: set with counsel · RLS `own` (SELECT, INSERT); `staff` for the queue · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `user_id` | uuid | FK users; NULL when the requester cannot be matched to an account |
| `channel` | text | NN, CHECK in (`in_app`, `web`, `email`, `other`) |
| `kind` | text | NN, CHECK in (`access`, `correction`, `restriction`, `consent_withdrawal`, `objection`, `portability`, `other`) |
| `status` | text | NN, DEFAULT `received`, CHECK in (`received`, `in_progress`, `completed`, `rejected`) |
| `received_at` | timestamptz | NN |
| `due_at` | timestamptz | NN for `access`, `correction`, `restriction` and `consent_withdrawal`: `received_at` plus 72 hours (fact LEG-01). Other kinds wait for counsel (GAP-035) |
| `completed_at` | timestamptz | |
| `handled_by_staff_id` | uuid | FK staff_accounts |
| `notes_enc` | bytea | |

Index: (`status`, `due_at`).

#### `idempotency_keys` (supporting)

Class specific (stored responses can carry amounts) · Retention: 30 days · RLS `own` for `user` rows (`principal_id = app_user_id()`); `guest` rows only through the guest definer functions (1.12); `staff` for `staff` rows, which `finly_admin_rw` reads and writes where `principal_id` = `app.staff_id`, with no `finly_app` grant; `system` for the purge · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `principal_type` | text | NN, CHECK in (`user`, `guest`, `staff`). `staff` covers every mutating `/admin/v1` request (API 1.4) |
| `principal_id` | uuid | NN, no FK; the user id, the guest's bill participant id, or the staff account id |
| `key` | text | NN, CHECK UUIDv7 or `^[A-Za-z0-9-]{16,64}$` |
| `route` | text | NN; method plus route template |
| `request_hash` | bytea | NN |
| `status` | text | NN, CHECK in (`in_progress`, `completed`) |
| `response_status` | smallint | |
| `response_body` | jsonb | |
| `expires_at` | timestamptz | NN, `created_at` plus 30 days |

Keys: UNIQUE (`principal_type`, `principal_id`, `key`). The same key with a different hash returns `422 idempotency_key_reused`; a key `in_progress` returns `409 request_in_progress` (ADR-014).

#### `outbox_events` (supporting)

Class internal (ids only) · Retention: 7 days after dispatch · RLS `system`; `finly_app` INSERT only · `[id] [c]` plus relay columns

| Column | Type | Constraints and notes |
|---|---|---|
| `type` | text | NN, `<entity>.<past_verb>` (`bill.published`) |
| `aggregate_type` | text | NN |
| `aggregate_id` | uuid | NN |
| `owner_user_id` | uuid | Per-user events |
| `payload` | jsonb | NN; ids and versions only, CHECK on size |
| `trace_context` | text | W3C `traceparent` (ADR-046) |
| `available_at` | timestamptz | NN, DEFAULT now() |
| `dispatched_at` | timestamptz | |
| `attempts` | integer | NN, DEFAULT 0 |
| `last_error_code` | text | |

Index: (`available_at`, `id`) WHERE `dispatched_at` IS NULL, claimed with `FOR UPDATE SKIP LOCKED` (ADR-019). The event id is `id`; handlers are idempotent on it.

#### `change_feed` (supporting)

Class internal (ids only) · Retention: 90 days · RLS `own` (SELECT); INSERT by `finly_app` and `finly_worker` · `[id] [c]`

| Column | Type | Constraints and notes |
|---|---|---|
| `user_id` | uuid | NN, FK users |
| `seq` | bigint | NN; from `users.change_seq`; UNIQUE (`user_id`, `seq`) |
| `entity_type` | text | NN |
| `entity_id` | uuid | NN |
| `entity_version` | integer | For versioned entities |
| `op` | text | NN, CHECK in (`upsert`, `delete`) |
| `source_event_id` | uuid | Outbox event that fanned this out; UNIQUE (`user_id`, `source_event_id`, `entity_type`, `entity_id`) keeps fan-out idempotent |

Rows for the acting user's own records are written in the same transaction as the change. Rows for other members of a shared object (bill, circle, thread) are fanned out by the outbox handler. Because each user's `seq` is issued under a lock on that user's row, rows commit in `seq` order per user, and a reader never skips a row that commits late. The sync endpoint returns the current state of each changed entity rather than a stored snapshot (section 8).

#### `data_keys` (supporting)

Class internal (wrapped key material) · Retention: destroyed on account deletion (crypto-shredding) · RLS `definer` (crypto service) · `[id] [c]`

| Column | Type | Constraints and notes |
|---|---|---|
| `user_id` | uuid | NN, FK users |
| `key_version` | integer | NN; UNIQUE (`user_id`, `key_version`) |
| `kms_key_id` | text | NN |
| `wrapped_key` | bytea | NN |
| `retired_at` | timestamptz | Old versions stay until re-encryption finishes |

#### `staff_accounts` (supporting)

Class personal (staff) · Retention: while employed plus the audit period · RLS `staff` (`finly_admin_rw` with role `admin` manages) · `[id] [ts]`

| Column | Type | Constraints and notes |
|---|---|---|
| `oidc_subject` | text | NN, UNIQUE |
| `email` | text | NN (work address) |
| `display_name` | text | NN |
| `roles` | text[] | NN, CHECK subset of (`support`, `compliance`, `parser_ops`, `admin`) (ADR-051) |
| `mfa_asserted_at`, `last_login_at`, `disabled_at` | timestamptz | |

#### FeatureFlag

No Finly table. Unleash keeps flags in its own database on the same PostgreSQL instance; flag changes are mirrored into `audit_logs` (ADR-048).

### 3.9 State machines

Each machine is enforced twice: the service changes state by compare-and-set (1.6), and a `BEFORE UPDATE` trigger (`<table>_transition_check`) rejects any pair not listed.

#### Journal entry status

| From | To | When | Effect |
|---|---|---|---|
| (insert) | `pending_review` | Capture enrichment, or a payment confirmed for the debtor who did not mark it (section 5) | Not counted |
| (insert) | `posted` | Manual entry, server postings, auto-confirm | `posted_at` set; aggregates updated |
| `pending_review` | `posted` | User confirms in the Review Inbox | `posted_at` set; aggregates updated |
| `pending_review` | `void` | Ignore, merge, or edit before confirming (`superseded`, the replacement sets `supersedes_entry_id`) | Never counted |
| `posted` | `void` | Only when a reversal referencing it is inserted in the same transaction | Still counted; the reversal offsets it (section 4) |

#### Bill

```mermaid
stateDiagram-v2
  [*] --> draft : create
  draft --> [*] : discard, hard delete
  draft --> published : publish
  published --> published : edit, new version
  published --> settling : an obligation is paid or forgiven
  published --> settled : all obligations terminal
  settling --> settling : edit, new version
  settling --> settled : all obligations terminal
  settled --> settling : edit adds an open obligation
  published --> void : void
  settling --> void : void
  settled --> void : void
```

"Terminal" obligations are `confirmed`, `forgiven` and `cancelled`. Publish requires `If-Match`, no unassigned items unless "bagi rata sisanya" is on, the reconciliation rule in `bills_difference_check`, and payers that sum to the total; it writes version 1, shares, obligations, the postings of section 5, a bill card and `bill.published`. A bill whose obligations are all terminal at publish (for example the payer is the only participant) goes straight to `settled`. Only the creator edits, voids or discards. The reading of `settling` as "partly paid" is an interpretation; §7 may define it (GAP-002).

#### Obligation

```mermaid
stateDiagram-v2
  [*] --> open : bill published or edited
  open --> marked_paid : debtor marks paid
  open --> confirmed : creditor confirms or Terima tunai
  marked_paid --> confirmed : creditor confirms or accepts auto-match
  marked_paid --> open : debtor withdraws or creditor rejects
  open --> disputed : Ajukan koreksi
  marked_paid --> disputed : Ajukan koreksi
  disputed --> open : resolved, prior status open
  disputed --> marked_paid : resolved, prior status marked_paid
  disputed --> confirmed : resolved as received
  open --> forgiven : Traktir
  disputed --> forgiven : Traktir
  open --> cancelled : superseded, simplified, declined, voided or removed
  disputed --> cancelled : superseded by an edit, prior status open
  confirmed --> [*]
  forgiven --> [*]
  cancelled --> [*]
```

- UI labels: `open` is "Belum bayar", `marked_paid` is "Menunggu konfirmasi", `confirmed` is "Lunas", `disputed` is "Ada koreksi", `forgiven` is "Ditraktir" (F4).
- Only `open` obligations are cancelled and reissued by a bill edit. Obligations that are `marked_paid`, `confirmed` or `forgiven` keep their amount, and the difference becomes a `bill_adjustment` obligation (section 5).
- Simplification touches only `open` obligations (ADR-035).
- "Traktir" on a `simplified` obligation is refused with `409 invalid_state` (provisional, 5.2 forgiveness rules and section 8).
- A creditor rejecting a marked payment reverses the debtor's payment entry (ARCHITECTURE 4.4). The debtor withdrawing their own mark is an engineering addition that product may drop.

#### Settlement

```mermaid
stateDiagram-v2
  [*] --> marked : debtor marks paid
  [*] --> confirmed : creditor confirms first or records cash
  marked --> confirmed : creditor confirms or accepts auto-match
  marked --> cancelled : debtor withdraws or creditor rejects
  confirmed --> [*]
  cancelled --> [*]
```

`marked` posts the debtor's payment entry. `confirmed` posts the creditor's receipt entry, plus a `pending_review` entry for a debtor who never marked. `cancelled` from `marked` reverses the debtor's payment entry. The obligation moves in the same transaction.

#### Friendship

```mermaid
stateDiagram-v2
  [*] --> pending : request sent
  pending --> accepted : addressee accepts
  pending --> [*] : declined or cancelled, row deleted
  accepted --> [*] : removed, row deleted
  [*] --> blocked : block a non-friend
  pending --> blocked : block
  accepted --> blocked : block
  blocked --> [*] : unblock, row deleted
```

A request is refused when either user has blocked the other. Blocking also inserts a `blocks` row; unblocking deletes both.

#### Circle invite and join approval

```mermaid
stateDiagram-v2
  [*] --> active : admin creates link or QR
  active --> active : redeemed, use_count plus one
  active --> exhausted : use_count equals max_uses
  active --> expired : expires_at passed
  active --> revoked : admin revokes
  exhausted --> [*]
  expired --> [*]
  revoked --> [*]
```

`exhausted` and `expired` are derived from the columns; only `revoked_at` is written. When `requires_approval` is true, redemption creates `circle_members.status = 'pending_approval'`, which an admin moves to `active` or `rejected`.

#### Capture candidate

```mermaid
stateDiagram-v2
  [*] --> pending_review : parsed and enriched
  pending_review --> confirmed : user confirms or auto-confirm rule
  pending_review --> ignored : user ignores
  pending_review --> merged : duplicate of the canonical candidate
  pending_review --> linked : matches a posted entry, bill payment or settlement
  confirmed --> pending_review : undo, entry reversed
  ignored --> pending_review : undo
  linked --> pending_review : unlink
  merged --> [*]
```

Auto-confirm never applies to `is_unverified` or `is_redacted_input` candidates (F1, ADR-024), nor, pending GAP-006, to `ai_fallback` or `ocr_template` candidates (M-032); `parsed_candidates_auto_confirm_check` enforces all three. `confirmed` posts the candidate's `pending_review` entry (or a new posted entry after an edit). Undo reverses it and builds a new `pending_review` entry. `linked` adds `capture_links` rows and posts nothing new (F8).

#### Deletion request

```mermaid
stateDiagram-v2
  [*] --> requested : step-up in app or on web
  requested --> scheduled : grace period starts
  requested --> cancelled : user cancels
  scheduled --> cancelled : user cancels in grace period
  scheduled --> running : grace period over
  running --> completed : rows deleted and data key destroyed
  running --> failed : step error
  failed --> running : retry
  completed --> [*]
  cancelled --> [*]
```

The grace period and cancellation window are GAP-015. The job is idempotent per step (`steps`), so a retry resumes where it failed.

#### Data export job

`requested` → `running` → `ready` → `expired`, with `running` → `failed`. Creation requires a fresh `reauth_grants` row and no `data_export` security lock (F9).

---

## 4. Ledger invariants

Each user has their own double-entry books (§5). Enforcement is layered: pure posting functions in `packages/domain` build only balanced drafts; `postEntries()` in `packages/backend` re-checks them and writes entries, lines, aggregates, `change_feed` and `outbox_events` in one transaction; the database rejects anything that slips through (ADR-008). Verification: `pnpm --filter @finly/db test:invariants` plus property tests in `@finly/domain` and `@finly/backend`.

| # | Invariant | Domain and backend | Database |
|---|---|---|---|
| I-1 | The lines of every entry sum to zero per currency, and every entry has at least two lines (§5) | `balancedEntry()` throws on imbalance; property tests over random events | Deferred constraint triggers checked at commit: `journal_lines_balanced_check` and `journal_entries_has_lines_check` (below) |
| I-2 | A line's account and entry belong to the same user, and the line's currency is its account's currency | Posting functions take accounts from the owner's chart | Composite FKs on `journal_lines` (3.5); no trigger needed |
| I-3 | Posted lines are never edited or deleted | No update path exists in repositories | `journal_lines_immutable_check`: BEFORE UPDATE OR DELETE raises `journal_lines_immutable`. A line may be inserted only in the transaction that inserted its entry (`created_xact = pg_current_xact_id()`), so nothing can be added to an existing entry |
| I-4 | Entries change only along the 3.9 transitions; money columns never change | Status changes by compare-and-set | `journal_entries_transition_check`: owner, kind, source, `occurred_at`, links and idempotency key are immutable; `posted` → `void` only if a reversal with `reverses_entry_id = OLD.id` already exists in the transaction; only the annotation columns `description`, `note`, `merchant_id`, `attachment_id` may change on a posted entry (section 8); DELETE raises |
| I-5 | Corrections are reversals or adjustments | A reversal negates every line of the original and copies its `occurred_at`; an adjustment posts only the differences | UNIQUE `reverses_entry_id`; the reversed entry must be counted and have the same owner (trigger) |
| I-6 | An account balance equals the sum of its counted lines | Balances are computed, never stored | No balance column exists anywhere |
| I-7 | Daily aggregates equal the lines they summarize | Updated in the posting transaction; nightly verification | UNIQUE (`ledger_account_id`, `day_on`); CHECK non-negative sums |
| I-8 | One business event posts at most once per user | Deterministic keys `<event>:<source id>:<version>:<user id>`; client keys for user entries | UNIQUE (`owner_user_id`, `idempotency_key`) |

Sketch of I-1 (final SQL is written in the P0 invariant task):

```sql
CREATE CONSTRAINT TRIGGER journal_lines_balanced_check
  AFTER INSERT ON journal_lines
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION assert_journal_entry_balanced();
-- assert_journal_entry_balanced(): RAISE 'journal_entry_unbalanced' when
--   SELECT currency, sum(amount_minor) FROM journal_lines
--   WHERE journal_entry_id = NEW.journal_entry_id
--   GROUP BY currency HAVING sum(amount_minor) <> 0
-- returns a row, or when the entry has fewer than two lines.
```

**Exception for account deletion.** The immutability triggers allow DELETE only when `current_user = 'finly_worker'` and a `deletion_requests` row for the owner has status `running`. No other path deletes ledger rows.

**Which lines count (I-6).** An entry counts when `posted_at IS NOT NULL`. A voided original still counts and is offset by its reversal, so voiding changes no balance and no aggregate at the moment the status flips. `pending_review` entries never count. The balance of account `a` is the sum of `amount_minor` over counted lines on `a`. Assets and expenses are debit-positive; the UI shows liabilities, income and equity negated. The F10 acceptance test ("every account balance equals the sum of its posted lines at all times") is a property test that compares this sum with the aggregates on randomly generated ledgers.

**Aggregates and the nightly check (I-7, F14, ADR-010).**

- `postEntries()` upserts `ledger_daily_aggregates` for every entry that starts to count (inserted as `posted`, or `pending_review` → `posted`). The day is the local date of `occurred_at` in the owner's timezone, read in the same transaction. Positive lines add to `debit_minor`, negative lines to `credit_minor`, and `entry_count` increases. Lines of entries with `refund_of_entry_id` set on category accounts also add their net credit to `refund_credit_minor`.
- Monthly, pay-cycle (F12 start day) and month-to-date figures are sums over `day_on` ranges. That is how F14's "per-user monthly aggregates" are served (GAP-048). Because corrections copy the corrected entry's `occurred_at`, they update the day and month they correct.
- The `aggregates-verify` Job Scheduler (ARCHITECTURE 1.3) runs nightly. For every user with entries counted since the last run, plus a rolling sweep of all users, it recomputes every aggregate column, `refund_credit_minor` included, from `journal_lines` and their entries by account and local day, compares them, writes `aggregate_verification_runs`, and alerts on any difference (F14). Repair is an operator-started `aggregates-rebuild` job for that user, which rebuilds the aggregates from lines in one transaction under a lock on the user row. A timezone change starts the same `aggregates-rebuild` job.
- Reports read aggregates; only drill-down reads lines.

**Spending and income definitions (F2, F8, F10, F12, F14).** Spending is the sum of `debit_minor − credit_minor` over `expense` category accounts, excluding `system` categories; income is the sum of `credit_minor − debit_minor` over `income` accounts. Consequences:

- Own-account transfers and top-ups move money between asset accounts, so they never touch a category and never count as spending (F1 acceptance: a BCA to GoPay top-up).
- Receivable and payable movements are asset or liability lines and never count as income or spending (F8).
- Refunds credit the original expense category, so spending already nets them and a refund and its purchase net to zero in category reports (F10). The separate refund figure (F2) is the sum of `refund_credit_minor` over the same accounts and days, so it also comes from aggregates.
- Each person's expense lines hold only their own share of a bill, so budgets and insights see only their own share (F8, F12).
- What counts as a reimbursement is GAP-046.

**Obligations against ledgers (reconciliation check).** Obligations and ledgers are separate records, so the nightly job also checks, for each user `u` and counterparty `p`:

`balance(Rcv[p]) + balance(Pay[p])` = (sum of obligations with creditor `u`, debtor `p`, status `open`, `marked_paid` or `disputed`) − (sum of obligations with debtor `u`, creditor `p`, status `open`, or `disputed` from a prior `open`).

Here `p` is the counterparty on the other side: a user, a guest participant, or the `personal_counterparty_id` of a personal debt. The creditor side still counts `marked_paid` (not yet received); the debtor side does not, because the debtor posted the payment when marking. A property test runs this check after every forgive path (`bill_share`, `bill_adjustment` in both directions, `personal_debt`) and checks that forgiving a `simplified` obligation is refused. Known transient differences are reported separately and not alerted: a debtor entry waiting in the Review Inbox after a creditor-first confirmation, a payer entry waiting for a paying account, and a declined share waiting for the creator's next version (section 5). Circle balances and the Piutang and Utang cards are computed from obligations, so F7's "circle balances always equal the sum of open obligations" holds by construction and is tested as a property of the domain functions.

---

## 5. F8 posting rules as journal lines

### 5.1 Rules shared by every posting

- Notation as in 3.5. `Dr X a` is a line of `+a` on account X; `Cr X a` is `-a`. `S_u` is the share of user `u` (`bill_shares.total_minor`), `A_u` what `u` paid (`bill_payers.amount_paid_minor`, 0 for a non-payer), `o` the amount of one obligation, and `F` a captured fee.
- `D = ΣA − ΣS` is the gap between what the payers paid and what the shares add up to. It is non-zero only when the creator accepted a difference from the printed total (`is_difference_accepted`, F3). Until §7 says which total governs, `D` is the payers' own cost: payer `u` carries `D_u`, the split of `D` over the payers in whole rupiah in proportion to `A_u` (ADR-006 allocation; a single payer carries all of it). Provisional, Blocked by GAP-002.
- `P_u` is what payer `u`'s paying account is credited, which is the amount paid (F8): `A_u`, or the exact principal of the captured debit that supplies the payment (rows 11 and 12), whose whole-rupiah truncation is `A_u`. The sen remainder `r_u = P_u − A_u` (0 to 99 sen) is also the payer's own cost. Payer `u`'s own expense line is therefore `S_u + D_u + r_u`, and every payer entry balances by construction.
- One entry per affected user per business event. All entries of one event are written in one database transaction, switching `app.user_id` per ledger (1.12).
- `occurred_at`: an entry that records a new economic event uses that event's time. A reversal or an adjustment that corrects an earlier fact copies the corrected entry's `occurred_at`, so the correction lands in the period it corrects.
- `c` is the bill's `category_code` resolved to the user's own category. When a participant recategorizes their share (a reclassification entry), later adjustments target the expense account that currently holds their share of that bill, derived from their bill-linked lines.
- Guests have no ledger. They appear only as the payer's `Rcv[guest counterparty]`.
- Receivable and payable accounts and category accounts are created on first use inside the posting transaction.
- `source` is `split_bill` for bill events and `settlement` for settlement events. Capture provenance is kept in `capture_links`, never by creating a second entry.

### 5.2 The F8 table, row by row

§7 is missing, so the worked example (Andi, Budi and Citra) and its exact numbers are not reproduced; the F3 and F8 acceptance tests stay blocked by GAP-002. Every row below gets its own ledger test with generated amounts, including single-payer and multi-payer bills with an accepted difference (`D ≠ 0`), and the conversion of a captured debit whose principal carries sen.

| # | F8 event | Ledger | When it posts | Journal lines | `occurred_at`, key and links |
|---|---|---|---|---|---|
| 1 | Bill published (single payer) | Payer `p` | At publish, if the paying account `x` is known. Otherwise no entry exists until the payer picks `x` or a captured debit supplies it; the Review Inbox shows "Pilih akun pembayaran" | `Dr Exp[c] S_p + D + r_p` (a credit if negative; omitted when zero)<br>`Dr Rcv[d] S_d` for each other participant `d` with a non-zero share, guests included<br>`Cr Acct[x] P_p`, the amount paid (F8).<br>`D` and `r_p` (5.1) are zero unless a difference was accepted or a captured debit with sen supplied the payment; putting `D` on the payer is provisional, Blocked by GAP-002 | Bill `occurred_at`; `bill.published:<bill>:<version>:<user>`; `bill_id` |
| 2 | Bill published | Participant `d` | At publish, immediately, with the "Split bill" badge (F8) | `Dr Exp[c] S_d`<br>`Cr Pay[p] S_d` | As row 1 |
| 3 | Participant pays | Participant `d` | When `d` marks paid naming source account `y` (settlement `marked`), or when a captured outflow is linked to the settlement | `Dr Pay[p] o`<br>`Cr Acct[y] o + F`<br>`Dr Exp[biaya_bank_admin] F`, only if a fee was captured | Transfer time (capture, proof OCR, else mark time); `settlement.marked:<settlement>:1:<user>`; `settlement_id`, `bill_id`, `capture_links` |
| 4 | Payment received | Payer `p` | When `p` confirms: "Konfirmasi diterima", an accepted auto-match, or "Terima tunai" (`z` is the payer's cash account) | `Dr Acct[z] o`<br>`Cr Rcv[d] o`<br>The captured credit links here and never counts as income | Receipt time; `settlement.confirmed:<settlement>:1:<user>` |
| 4a | Payment confirmed before the participant marked it | Participant `d` | With row 4, as a `pending_review` entry for `d` to confirm. `y*` is `d`'s cash account for "Terima tunai", otherwise the account `d` last used to pay `p`. Without a suggestion there is only a Review Inbox task | `Dr Pay[p] o`<br>`Cr Acct[y*] o` | Receipt time; `settlement.confirmed:<settlement>:1:<user>` |
| 5 | Payer forgives ("Traktir") | Payer `p` | At forgiveness | `Dr Exp[sosial_traktiran] o`<br>`Cr Rcv[d] o` | Forgiveness time; `obligation.forgiven:<obligation>:1:<user>`; `obligation_id`, `bill_id` |
| 6 | Payer forgives ("Traktir") | Participant `d` | Same transaction as row 5 | `Dr Pay[p] o`<br>`Cr Exp[c'] o`, where `c'` is the account that currently holds `d`'s share of that bill (5.1)<br>Kind `adjustment`, `adjusts_entry_id` = `d`'s row 2 entry (row 1 or 10 when the debtor is a payer), description with the payer's display name, as in the F8 memo "Ditraktir Andi" | Bill `occurred_at`, because it reverses the participant's own share (section 8); same key pattern |
| 7 | Bill edited | Everyone affected | At publish of the new version | For each user, the bill posting vector (account → amount over that user's row 1, row 2 and earlier row 7 entries for the bill; forgiveness and settlement entries excluded) is computed before and after. One `adjustment` entry posts the per-account differences; zero lines are dropped, and no entry is posted if nothing changed.<br>Receivable and payable differences follow the obligations: an `open` obligation is cancelled (`superseded`) and reissued at the new amount; a `marked_paid`, `confirmed` or `forgiven` obligation keeps its amount and a `bill_adjustment` obligation carries the difference. When that difference runs from payer to participant (a refund), the lines use `Pay[d]` for the payer and `Rcv[p]` for the participant.<br>A user added by the edit gets a row 1 or row 2 entry. If `occurred_at` or the currency changed, every user's bill entries are reversed and rows 1 and 2 are posted afresh | Bill `occurred_at`; `bill.edited:<bill>:<version>:<user>`; `adjusts_entry_id` = the user's row 1 or row 2 entry |
| 8 | Bill voided | Everyone | At void | One reversal per counted bill-linked entry of each user (rows 1, 2, 5, 6, 7, 10 and reclassifications); settlement entries (rows 3, 4, 4a) are not reversed because the money moved.<br>`open` and `disputed` obligations are cancelled (`voided`). For `marked_paid` and `confirmed` obligations a refund `bill_adjustment` obligation runs from creditor to debtor, and each side posts a `reclassification` moving the settled amount (payer: `Dr Rcv[d] o`, `Cr Pay[d] o`; participant: `Dr Rcv[p] o`, `Cr Pay[p] o`).<br>The payer's payment to the merchant also moved money, whether or not Finly captured it. So each payer whose row 1 or row 10 entry counted also gets one standard entry that keeps that payment as their own expense: per paying account `x`, `Cr Acct[x] P`, `Dr Exp[biaya_bank_admin] F` if row 12 carried a fee, and `Dr Exp[c'] P − F`, where `P` is the net amount the reversed bill entries had credited to `x` and `c'` is the account holding the payer's share. It links to the same captures. If the payment never happened, the payer deletes that entry like any other transaction. This goes beyond F8's plain "Reversing entries": provisional, Blocked by the "Voiding a bill" question in section 8 | Reversals copy each reversed entry's `occurred_at` and use `entry.reversed:<entry>:1:<user>`; the reclassification uses `bill.voided:<bill>:<version>:<user>`; the kept payment uses the bill `occurred_at` and `bill.voided:<bill payer>:<version>:<user>` |
| 9 | Participant declines ("Bukan tagihanku", F8 rule) | Participant `d` | After the creator is notified | Reversal of `d`'s row 2 and row 7 entries; `d`'s obligation is cancelled (`declined`). The payer's receivable for that share stays until the creator publishes a new version that reallocates it (row 7); the reconciliation check reports it as awaiting reallocation | Copied; reversals use `entry.reversed:<entry>:1:<user>`, one key per reversed entry |
| 10 | Multi-payer bill published (F8 rule; provisional ADR-034 because §7 is missing, GAP-003) | Each payer `p` and each participant | At publish; each payer's entry waits for their own paying account as in row 1 | Obligations come from nets `N_u = A_u − S_u − D_u` (ADR-035 within the bill; `D_u` per 5.1, zero for non-payers), which sum to zero.<br>Payer `p`: `Dr Exp[c] S_p + D_p + r_p`, `Cr Acct[x_p] P_p`, `Dr Rcv[q] o` for each obligation where `p` is creditor, `Cr Pay[q] o` for each where `p` is debtor.<br>Participant who paid nothing: `Dr Exp[c] S_d`, `Cr Pay[q] o` for each creditor `q`.<br>Each entry balances because a user's obligations net to `N_u`. Payments and forgiveness then follow rows 3 to 6 per obligation | As row 1 |
| 11 | Captured bank events for bill money (F8 rule) | Payer and participants | Whenever the capture arrives after the entry exists | No new entry. The payer's restaurant debit links to the row 1 entry. If row 1 was waiting, the debit supplies `x` when its principal truncated to whole rupiah equals `A_p`, and row 1 then credits the exact captured principal (`P_p`, 5.1). A participant's outgoing transfer links to row 3, or becomes the suggestion to mark paid. The payer's incoming credit links to row 4 through "Sepertinya Budi sudah transfer ... Konfirmasi?". `capture_links.link_kind = 'matched'` | Not applicable |
| 12 | Converting a captured expense into a bill payment (F8 rule) | Payer `p` | In the publish transaction, when the payer's debit was already posted as a normal expense `E0` (`Dr Exp[c0] A`, `Cr Acct[x] A`, plus any fee line) | A reversal `R0` of `E0` (`E0` becomes `void`), then the row 1 entry `E1` using `x` from `E0` and `P_p` = `E0`'s principal `A`, and `E0`'s fee line repeated unchanged. `bill_payers.amount_paid_minor` is `A` truncated to whole rupiah, and the sen remainder `r_p` stays on the payer's own expense line, so `E1` credits `Acct[x]` exactly `A`, as `E0` did. `capture_links` rows are added for `E1` with `link_kind = 'converted'`. The same conversion applies when a participant's transfer was posted as an expense before marking (reposted as row 3), and when a payer's incoming credit was posted as income before confirming (reposted as row 4), so no income or spending is duplicated | `R0` copies `E0`'s `occurred_at` and uses `entry.reversed:<E0>:1:<user>`; `E1` as row 1 |

**Forgiveness by obligation kind** (rows 5 and 6 name the bill-share case):

- `bill_share`: rows 5 and 6; a guest debtor has no ledger, so only row 5 posts.
- `bill_adjustment`: rows 5 and 6 with the obligation's creditor in place of `p` and its debtor in place of `d`. A forgiven refund that the payer owes a participant (row 7 or 8) therefore credits the payer's own share account for that bill.
- `simplified`: refused with `409 invalid_state`. The debt spans several bills and can run to a creditor who never paid for the debtor, so no single share account backs row 6. Members can still settle it. Provisional until product decides (section 8).
- `personal_debt`: the creditor-side line of 5.3 only, because a personal debt posts in its owner's ledger alone (3.7).

### 5.3 Other postings on the same books

These are not in the F8 table but share its accounts and invariants (F7, F10, F16).

| Event | Journal lines | Notes |
|---|---|---|
| Expense (manual or captured) | `Dr Exp[c] a`, `Cr Acct[x] a`, plus a fee line | A card or paylater purchase credits the liability account, which grows (F10) |
| Income | `Dr Acct[x] a`, `Cr Inc[c] a` | |
| Own-account transfer, e-wallet or e-money top-up | `Dr Acct[to] a`, `Cr Acct[from] a + f`, `Dr Exp[biaya_bank_admin] f` | Never spending or income (F1.7, F10) |
| Card or paylater repayment | `Dr Acct[card] a`, `Cr Acct[bank] a` | A transfer (F10); interest and fees are `Exp[biaya_bank_admin]` |
| Opening balance | Asset: `Dr Acct[x] b`, `Cr Eq[opening] b`. Liability: `Dr Eq[opening] b`, `Cr Acct[x] b` | Never income (F10) |
| "Sesuaikan", "Update saldo", investment value change | `Dr Acct[x] d`, `Cr Eq[adj] d`, or the reverse | Kind `adjustment`; dated now; never silent (F10) |
| Refund | `Dr Acct[x] r`, `Cr Exp[c] r`, where `c` is the original's category | `refund_of_entry_id`; never income (F10) |
| Recategorize | `Dr Exp[new] a`, `Cr Exp[old] a` | Kind `reclassification`; original `occurred_at` (F11 "updates reports immediately") |
| Edit amount or account | Adjustment of the differences; a date change is reversal plus a new entry | Original `occurred_at` |
| Delete | Reversal | The 5-second undo happens before the delete is sent (section 6.3) |
| Debt simplification (F7, ADR-035) | Per member, one `reclassification` moving balances between `Rcv[...]` and `Pay[...]` of different counterparties so they match the new obligations; no expense or income lines | `circle.simplified:<simplification>:1:<user>`; `debt_simplification_id`. Guests are not circle members, so their obligations are never simplified |
| Personal debt (F16, provisional, GAP-012) | Lend: `Dr Rcv[p] a`, `Cr Acct[x] a`. Borrow: `Dr Acct[x] a`, `Cr Pay[p] a`. Repayment: the reverse on settlement. Forgive (owner as creditor): `Dr Exp[sosial_traktiran] a`, `Cr Rcv[p] a` | Owner's ledger only: the counterparty gets no entry, even when it is a Finly user (3.7). Blocked beyond these by GAP-012 |

---

## 6. Mobile local schema

### 6.1 Rules

- One SQLCipher database per signed-in user, opened with a random 256-bit key held in `expo-secure-store` (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`). It is wiped on sign-out and account deletion, and on first launch after a reinstall (ADR-022, ADR-023; facts MOB-09, MOB-16).
- Schema in Drizzle (dialect `sqlite`, driver `expo`), migrated on the device with `useMigrations` (fact MOB-10).
- Ids are the server's UUIDv7 values; local rows created offline use `newId()`, so the server keeps the same id. Column names match the server columns, so mapping is one to one; local-only columns start with `local_` (`local_sync_state` in `synced`, `pending`, `conflicted`; `local_server_version`).
- Money is stored as TEXT holding the canonical integer string and parsed to `bigint` in `packages/domain`; SQLite never sums money. Every money column `<col>` has the digits-only check that matches the JSON pattern `^-?[0-9]{1,18}$` (1.5): `CHECK ((<col> GLOB '[0-9]*' AND <col> NOT GLOB '*[^0-9]*' AND length(<col>) <= 18) OR (<col> GLOB '-[0-9]*' AND substr(<col>, 2) NOT GLOB '*[^0-9]*' AND length(<col>) <= 19))`. A bare `*` would accept "12abc" or "1.5". A migration test inserts invalid strings (empty, `-`, `12abc`, `1.5`, `--5`, 19 digits) and expects each to fail. Instants are TEXT in RFC 3339 UTC; dates are TEXT `YYYY-MM-DD`.
- Never stored locally: revealed payment-method details (only the masked DTO), other users' ledgers, auth tokens and the PIN verifier (both in `expo-secure-store`), and raw capture text outside the Android capture queue. Zustand `persist` holds no financial data (ADR-022).

### 6.2 Tables

| Local table | Server source | What is cached |
|---|---|---|
| `sync_state` | `GET /v1/sync/changes` cursor | Cursor, last pull time, `full_resync_required` |
| `ledger_accounts`, `counterparties`, `categories`, `tags` | Same tables | All of the user's rows |
| `journal_entries`, `journal_lines`, `journal_entry_tags` | Same tables | Every `pending_review` entry, posted entries in the current and previous 3 months (window in remote config), and anything an open draft references. Older pages load online |
| `ledger_daily_aggregates` | Same table | Last 13 months, for Beranda, budgets and month-over-month views offline |
| `review_candidates` | `parsed_candidates` (structured fields only) | `pending_review` candidates |
| `bills` and child tables (`bill_items`, `bill_charges`, `bill_discounts`, `bill_participants`, `item_assignments`, `bill_payers`, `bill_shares`) | Same tables | Drafts, and bills the user is on that are not `settled` or `void` |
| `obligations`, `settlements` | Same tables | Non-terminal obligations and the last 90 days of settled ones (Piutang and Utang cards) |
| `circles`, `circle_members`, `friendships`, `public_profiles` | Same tables and the `public_profiles` view | The user's circles, friends and co-members |
| `threads`, `messages` | Same tables | Last N messages per thread (remote config) |
| `payment_methods_masked` | `payment_methods` through the masked DTO | The user's own methods, masked columns only |
| `budgets`, `goals`, `goal_contributions`, `recurring_rules`, `recurring_occurrences` | Same tables | All active rows; upcoming occurrences |
| `notifications` | Same table | Recent items |
| `drafts` | None (local) | `id`, `kind` (`transaction`, `bill`, `message`, `capture`), `entity_id`, `payload` (JSON validated by zod), `base_version`, `status` (`editing`, `queued`, `conflicted`), `updated_at` |
| `outbox` | Any mutating endpoint | 6.3 |
| `attachment_uploads` | Attachments and capture uploads | Local file URI, target id, `bytes_sent`, status; resumable uploads for slow networks |

An offline manual expense writes the local `journal_entries` and `journal_lines` rows, computed by the same `packages/domain` posting function the server uses, with `local_sync_state = 'pending'`, plus an outbox row, in one local transaction. When the server responds, the canonical rows replace the local ones.

### 6.3 Outbox

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT PK | UUIDv7; defines FIFO order |
| `entity_type`, `entity_id` | TEXT NN | The entity the mutation touches |
| `op` | TEXT NN | CHECK in (`create`, `update`, `delete`, `action`) |
| `method`, `path` | TEXT NN | The REST call |
| `body` | TEXT NN | JSON |
| `idempotency_key` | TEXT NN UNIQUE | Generated once with the row and reused on every retry, so a retry replays on the server instead of duplicating (F10) |
| `if_match_version` | INTEGER | For versioned aggregates (ADR-017) |
| `status` | TEXT NN | CHECK in (`queued`, `in_flight`, `failed`, `conflicted`) |
| `attempts` | INTEGER NN | DEFAULT 0 |
| `next_attempt_at` | TEXT | Backoff; also holds the 5-second undo delay for deletes (F10) |
| `last_error_code` | TEXT | Problem `code` from the API |
| `created_at` | TEXT NN | |

The drainer sends rows FIFO per `entity_id` and in parallel across entities; a create must succeed before later updates of the same entity are sent. On success it replaces local rows with the canonical response and deletes the outbox row in one local transaction. `409 version_conflict` sets `conflicted` on the row and its draft, and the UI asks the user. After a bounded number of failures (remote config) the row becomes `failed` and appears in "Gagal disinkronkan"; it is never dropped silently (ADR-016).

### 6.4 Android capture queue

The listener can run without the JavaScript runtime, so the `notification-capture` module keeps its own SQLite file (`capture_queue.db`), separate from the SQLCipher database. Candidate and raw text columns are AES-GCM encrypted with an Android Keystore key (ADR-024). Only allowlisted packages ever reach it.

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT PK | UUIDv7; becomes `capture_events.client_capture_id` |
| `package_name` | TEXT NN | Allowlisted package |
| `notification_key_hash`, `content_hash` | BLOB NN | UNIQUE (`package_name`, `notification_key_hash`, `content_hash`) dedupes reposted and updated notifications (ADR-027) |
| `posted_at_ms` | INTEGER NN | |
| `template_id`, `template_semver` | TEXT | NULL for an unknown format |
| `is_redacted_input` | INTEGER NN | OTP redaction (fact android-11-sensitive-notifications) |
| `candidate_enc` | BLOB | Parsed candidate JSON; deleted after the server acknowledges it |
| `raw_text_enc` | BLOB NN | Shown in the on-device Review Inbox; never uploaded by default |
| `raw_expires_at_ms` | INTEGER NN | 7 days by default (1.11) |
| `sync_status` | TEXT NN | CHECK in (`queued`, `uploading`, `synced`, `failed`) |
| `attempts` | INTEGER NN | |
| `server_capture_event_id` | TEXT | |
| `synced_at_ms` | INTEGER | |

Flow: the listener inserts a row and emits an event, so the app shows the pending entry within 5 seconds (F1). WorkManager uploads batches with a network constraint to `POST /v1/captures:batch`. An unknown format is uploaded as an `unparsed` capture event without text, so coverage metrics count it; the raw text stays on the phone for the quick-fill form (F1.4), and the filled-in candidate is uploaded afterwards. Rows are deleted when the raw text expires, on "Hapus data mentah", and on sign-out.

### 6.5 iOS App Group inbox

This is not a database. The share extension writes one JSON file per item, plus a downscaled image, into the App Group container. The `app-group-inbox` module moves each item into `drafts` (kind `capture`) and `outbox`, queues the image in `attachment_uploads` as a raw capture upload, then deletes the files (ADR-029). The file protection class is chosen in P3 (unverified).

---

## 7. Migrations, seed data, backup and restore

### 7.1 Migrations

- **Server schema.** Drizzle schema in `packages/db`, one file per domain, with enum CHECKs generated from the zod enums in `packages/validation` and RLS declared with `pgPolicy` and `pgRole` (fact S4-14). Versions `drizzle-orm >=0.45.3` and `drizzle-kit` 0.31.x on server and mobile; both move to v1 together after GA (ADR-022, fact MOB-10).
- **Generation.** `pnpm --filter @finly/db db:generate` writes SQL files under `packages/db/migrations`, and every generated file is reviewed in its PR. Triggers, constraint triggers, definer functions, views and grants are hand-written SQL migrations in the same sequence (drizzle-kit's custom-migration mechanism; exact command confirmed in P0, unverified).
- **Forward only.** There are no down migrations; a rollback is a new forward migration. Changes are expand-then-contract across at least one release, because old app versions and the previous service version run against the same schema during a deploy: add a nullable or defaulted column, backfill it in batches from a worker job, enforce NOT NULL or VALIDATE it, and drop the old column in a later release.
- **Enums.** A changed enum replaces its CHECK as `NOT VALID`, then `VALIDATE CONSTRAINT`.
- **Large indexes** use `CREATE INDEX CONCURRENTLY` in a migration of their own (whether drizzle-kit wraps migrations in a transaction is confirmed in P0; unverified).
- **Data migrations that need keys** (re-encryption, blind-index rotation) run as worker jobs, not SQL.
- **Deploy.** A one-off task running as `finly_migrator` applies migrations before services roll; the application roles have no DDL rights.
- **CI.** `pnpm --filter @finly/db db:check` fails on drift. `db:migrate` runs against a fresh PostgreSQL 18 (fact S4-15) and against the previous release's schema loaded with seed data. `test:rls` and `test:invariants` run on the result.
- **Mobile.** `pnpm --filter @finly/mobile db:generate` (dialect `sqlite`, driver `expo`); `useMigrations` runs at start-up. Cache tables may be dropped and rebuilt: the migration sets `full_resync_required` and the app pulls again. `outbox`, `drafts` and `attachment_uploads` get explicit, data-preserving migrations, with a test that migrates a populated database from every released schema version. The Android capture queue has its own versioned schema under the same rule: queued captures are never lost.

### 7.2 Seed data

- `pnpm --filter @finly/db db:seed` runs in local and dev only and refuses to start when `FINLY_APP_ENV` is `staging` or `production`. `db:reset` is local only.
- Everything seeded is labelled: `users.is_demo = true`, display names start with "DEMO", and every seeded circle name, bill title, payment-method label and entry description starts with "DEMO". Phone numbers and emails follow a reserved test pattern defined in P0 that the mocks accept and that the production startup check refuses to send to (ADR-056).
- Ledgers are created through the real posting code, so every invariant holds. The data covers every bill and obligation status, a multi-payer bill, guests, transfers, refunds, card repayments, budgets (including one starting on the 31st), goals, recurring rules and messages.
- Capture seed uses one synthetic source, `demo_bank`, with synthetic templates (`is_synthetic_only = true`) and synthetic corpus samples. No real source is enabled by seed.
- Reference data is not demo data. The default category catalogue, the bank registry import (rows `unverified`, ADR-040) and the verified source identifiers (the `pkg-*` and `flip-android-package` facts) are loaded by separate idempotent reference scripts that also run in staging and production.

### 7.3 Backup and restore

- **Database.** RDS automated backups with point-in-time recovery in ap-southeast-3; the capability and its settings are confirmed in the P0 cloud spike (unverified). The retention window, RPO and RTO wait for §12 (GAP-009). The window also bounds how long crypto-shredded data survives in backups.
- **Residency.** Backups and snapshots stay in ap-southeast-3. A cross-region copy would be a transfer question (GAP-037) and is not made in v1. Unleash's database is on the same instance and is covered by the same backups.
- **Object storage.** The attachments bucket is versioned with a short expiry for noncurrent versions (value set in P8). The raw-capture bucket is not versioned, so the 7-day retention holds.
- **Valkey** holds no source of truth. After losing it, the relay re-dispatches outbox events from a recent window (handlers are idempotent on the event id), Job Schedulers are registered again at start-up, and rate-limit counters start over.
- **Deletion and restore.** Completing an account deletion also appends the user id and completion time to a deletion log outside the database (S3; protection mechanism chosen in P8), besides the `deletion_requests` tombstone. The restore runbook replays every deletion completed after the restore point (rows deleted, data keys destroyed) before traffic is re-enabled, so a restore never brings back a deleted account or its readable data.
- **Restore test.** Each restore drill (P8) runs `test:invariants` and the aggregate verification on the restored copy.
- **Devices.** The local database and the capture queue are a cache plus unsent work, not a backup. They should be excluded from OS cloud backups (mechanism confirmed in P1, unverified); the SQLCipher key lives in secure storage and would not restore anyway.

---

## 8. Deviations and questions

**Deviations from the planning brief** (each needs the brief or the named ADR updated, or this document changed):

1. **New role `finly_admin_rw`.** ADR-012 lists only `finly_admin_ro`. Admin writes (registry, templates, releases, OEM guides, the abuse and PDP queues, staff accounts) need a writer role other than `finly_app`, so a flaw in the user API cannot write staff tables.
2. **`inbound_addresses.local_part_enc`.** Convention 2 stores bearer capabilities only as hashes. The inbound address must be shown to its owner again on any device, so it is also kept encrypted under the owner's key; lookup still uses the hash.
3. **Two extra journal sources, `android_share` and `web_upload`** (also capture channels). §5 lists only `ios_share`, but F1's channel table has Android sharing and web upload.
4. **Annotation columns of posted entries are editable** (`description`, `note`, `merchant_id`, `attachment_id`). ADR-008 says any change to a posted entry is rejected; money columns stay immutable, and annotation edits are not versioned.
5. **`consent_records.withdrawn_at` may be set once**, although convention 5 lists the table as append-only.
6. **`change_feed` stores no snapshot.** ADR-016 mentions one; the sync endpoint returns each entity's current state instead, which keeps one copy of financial data. ARCHITECTURE 5.5 already describes the feed as (entity, id, version, op).
7. **Append-only tables have `created_at` only**, where convention 3 asks for `created_at` and `updated_at` on every table.
8. **Optional amounts are nullable** (`printed_total_minor`, `balance_after_minor`, `fee_minor`, `custom_amount_minor`, charge and discount amounts beside a rate, variable recurring amounts, `credit_limit_minor`), where convention 4 says NOT NULL. NULL means absent, never zero.
9. **Categories are per-user copies** of a code catalogue, with system categories as per-user rows of kind `system`. Bills, global rules and the merchant directory refer to category codes. This is a clarification of "Category (system or user)" rather than a change.
10. **Keyed PIN verifier.** `pin_credentials.verifier` is a slow hash peppered with the KMS-protected key `k_pin` (1.9, 3.1). ADR-013 and ADR-023 should record `k_pin`, and THREAT_MODEL M-008 should name the keyed verifier.

**Questions for product raised by this model.** These are not yet numbered; they are proposed for `docs/OPEN_QUESTIONS.md`. Each has the engineering default applied above.

- **Dating of Traktir.** The participant's entry is dated to the bill (it reverses their share) and the payer's to the forgiveness day. The alternative is to date both to the forgiveness day.
- **Voiding a bill.** A partly paid bill can be voided, with refund obligations (row 8), and every payer's merchant payment stays as their own expense, captured or not, because the money left their account; the payer deletes it if it never happened. Alternatives: ask each payer at void time whether the payment stands; reverse it too, as F8's "Reversing entries" reads literally, which overstates the paying account whenever the payment did happen; or block voiding until settlements are resolved.
- **Forgiving a simplified debt.** "Traktir" is refused on `simplified` obligations (5.2), because no single bill share backs them. The alternative is to spread the debtor's credit over the underlying bills' expense accounts pro rata, from `debt_simplifications.before_snapshot`.
- **Input to GAP-002: an accepted difference.** When the payers paid a total that differs from the sum of the shares, the difference is the payers' own cost (5.1). The alternative is to spread it over every participant's share, which changes what they owe.
- **A declined share** waits for the creator's next version. The alternative is automatic reallocation.
- **A payer with no paying account chosen** gets no ledger entry until they choose one. The alternative is to require the account at publish.
- **The debtor withdrawing their own mark** is an added transition.
- **Defaults the spec does not give:** `find_by_phone`, `insights_audience`, circle default split mode, who can create bills, self-claim default, and invite lifetime and maximum uses.
