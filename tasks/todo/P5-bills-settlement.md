# P5 tasks: Bills, splitting and settlement

Status: Draft for approval (2026-09-28)

**Scope.** This file breaks phase P5 of [tasks/plan.md](../plan.md) into tasks T-P5-001 to T-P5-106 plus the checkpoint T-P5-999; T-P5-099 to T-P5-106 were added in review and sit at the end of their slices. It covers F3, F4, F5 (Level 1 and the other methods; Level 2 and Level 3 only as blocked tasks), F6, F7 balances, simplification, "Lunasi semua" and the open-balance rule for archiving, F8, the F10 "Split" toggle and the "Scan struk" and "Split bill" quick actions, the §4 bill links, and F21 only to the depth that guests have in F3, F4 and F6. Missing from `docs/SPEC.md` and therefore not designed here: §7 (the split algorithm, the Andi, Budi and Citra worked example and the multi-payer settlement plan; work follows provisional ADR-033 and ADR-034, and the worked-example tests are blocked by GAP-002 and GAP-003), §8.1 (receipt processing; a fixture mock serves, GAP-004, GAP-005), §11 (licensing and receipt retention, GAP-008) and the detail of F21 (GAP-017). No task invents a product rule. Where DATA_MODEL, API or an ADR already applies an engineering default for a gap, the build task uses it and a separate "Confirm" task, blocked by that gap, holds the final decision. Design references: ARCHITECTURE 4.3 to 4.8, 4.16 and 5.14; DATA_MODEL 3.3, 3.6, 3.9, 4 and 5; API 1, 2.3.5, 2.3.7, 3, 4 and 5; THREAT_MODEL 7.2 to 7.6 and 8.1.

## Phase goal

Scan or enter a bill, split it fairly, publish it into everyone's books and collect through Level 1 handoffs, with payment-method grants enforced on every surface.

## Slices

| Slice | Title | Depends on | Blocked by (plan) | Tasks |
|---|---|---|---|---|
| S-P5-01 | Manual bill, equal split, published into every ledger | S-P0-04, S-P1-02, S-P4-04 | none | T-P5-001 to 014, 099 to 102 |
| S-P5-02 | Itemized split with charges and discounts | S-P5-01 | GAP-002 | T-P5-015 to 021 |
| S-P5-03 | Self-claim in realtime | S-P5-02, S-P4-01 | none | T-P5-022 to 024 |
| S-P5-04 | Receipt scan and upload with the ML mock | S-P5-02 | GAP-004, GAP-005 | T-P5-025 to 031 |
| S-P5-05 | Payment methods, grants and reveal | S-P1-04, S-P1-05, S-P4-04 | GAP-064, GAP-028 | T-P5-032 to 042, 104 |
| S-P5-06 | Level 1 pay sheet and the settlement loop | S-P5-01, S-P5-05 | GAP-053 | T-P5-043 to 054, 103 |
| S-P5-07 | Payer and participant views, nudges, Traktir and disputes | S-P5-06, S-P4-03 | GAP-049, GAP-066 | T-P5-055 to 066, 105, 106 |
| S-P5-08 | Capture linking inside bills | S-P5-06, S-P5-07, S-P2-04, S-P3-02 | GAP-065 | T-P5-067 to 073 |
| S-P5-09 | Edits after publishing, declines and voids | S-P5-07 | GAP-050, GAP-051 | T-P5-074 to 080 |
| S-P5-10 | Multi-payer bills | S-P5-02, S-P5-06 | GAP-003 | T-P5-081 to 083 |
| S-P5-11 | Circle balances, simplification and "Lunasi semua" | S-P5-06, S-P5-07, S-P5-10 | none | T-P5-084 to 088 |
| S-P5-12 | Guest participants and the guest page | S-P5-02, S-P5-05, S-P5-06 | GAP-017, GAP-044 | T-P5-089 to 093 |
| S-P5-13 | F6 authorization matrix and role E2E | S-P5-01 to S-P5-12 | GAP-017 | T-P5-094 to 098 |

```mermaid
flowchart LR
  S01["S-P5-01 Equal split"] --> S02["S-P5-02 Itemized"]
  S02 --> S03["S-P5-03 Self-claim"]
  S02 --> S04["S-P5-04 Receipt scan"]
  S05["S-P5-05 Payment methods"] --> S06["S-P5-06 Level 1 and settlement"]
  S01 --> S06
  S06 --> S07["S-P5-07 Views and Traktir"]
  S07 --> S09["S-P5-09 Edits and voids"]
  S06 --> S08["S-P5-08 Capture linking"]
  S07 --> S08
  S06 --> S10["S-P5-10 Multi-payer"]
  S02 --> S10
  S10 --> S11["S-P5-11 Balances and simplification"]
  S06 --> S11
  S07 --> S11
  S05 --> S12["S-P5-12 Guests"]
  S06 --> S12
  S02 --> S12
  S03 & S04 & S08 & S09 & S11 & S12 --> S13["S-P5-13 Matrix and E2E"]
```

## Conventions for this file

- The slice table's "Depends on" column holds the plan's slice dependencies plus every other P5 slice that one of the slice's tasks depends on; tasks name their dependencies on earlier phases themselves.
- Every task also meets the definition of done in plan section 2: `pnpm verify:affected` green, PR of about 300 changed lines or fewer, `docs/PROGRESS.md` and `tasks/todo.md` updated, copy in the `id` catalog with an `en` translation, screen-reader support, no money, name, account number or captured text in logs, analytics, push payloads or error bodies.
- **DB gate:** `pnpm --filter @finly/db db:generate`, `pnpm --filter @finly/db db:check`, `pnpm --filter @finly/db test:rls`, `pnpm --filter @finly/db test:invariants`.
- **Contract gate:** `pnpm --filter @finly/api openapi:emit`, `pnpm --filter @finly/api openapi:validate`, `pnpm --filter @finly/api-client generate && git diff --exit-code packages/api-client`.
- Every new route, realtime event and push template gets its `test:authz` row in the same task (M-017); T-P5-094 completes the F6 matrix. Every mutating request carries `Idempotency-Key` (ADR-060); versioned writes carry `If-Match` (ADR-017).
- Amounts in tests are IDR in sen (ADR-007, pending GAP-020); bill, obligation and settlement amounts are whole rupiah.
- Each slice seeds DEMO data through the real services, never by inserting ledger rows directly (DATA_MODEL 7.2).
- Flags used in P5 (API 1.12): `ml.receipt_extraction` and `ml.ocr` (off in production, on locally with the fixture mock); `payments.flip_level1`, `payments.bank_transfer`, `payments.ewallet`, `payments.qris_image`, `payments.cash` (on; remote kill switches); `payments.flip_request_link` (off, empty domain allowlist); `payments.qris_specific_checks` (off); `bills.guest_mark_paid` (off). T-P5-089 adds `bills.guest_phone` (off).
- Status "blocked" means the task cannot be finished until the named gap is answered. "Confirm" tasks close a gap whose engineering default earlier tasks already apply; when the answer differs from the default they change the code, tests, ADR and DATA_MODEL together.
- Commands are the planned ones from P0 (plan section 1); P0 records their final form in `AGENTS.md`.

---

## S-P5-01 Manual bill, equal split, published into every ledger

### T-P5-001 · Bill draft tables and the `bill` policy (M)

- **Slice:** S-P5-01
- **Spec:** §5 Bills; F3; DATA_MODEL 3.6 (`bills`, `bill_items`, `bill_charges`, `bill_discounts`, `bill_participants`, `item_assignments`, `bill_payers`), 1.12
- **Depends on:** S-P0-05, S-P4-04
- **Status:** todo
- **Goal:** Create the draft side of the bill schema with its checks and row-level security, so later tasks store drafts safely.
- **Acceptance:**
  - Drizzle schema and SQL migrations for the seven tables with the columns, keys and checks of DATA_MODEL 3.6, including the (`bill_id`, `currency`) composite FKs with CASCADE, `bills_status_timestamps_check`, `bills_difference_check`, `bill_participants_identity_check`, `rounding_unit_minor` IN (100, 10000, 50000, 100000) and the trigger that rejects guests as payers.
  - A delete trigger allows deleting `draft` bills only.
  - Enum CHECKs (bill status, split mode, charge kind, charge base, discount scope) are generated from the zod enums in `packages/validation`.
  - IDR amount columns on these tables reject values not divisible by 100 (whole rupiah, ADR-007).
  - `can_view_bill(bill_id)` is a definer helper with a pinned `search_path` (creator, participant, payer or active member of the bill's circle; drafts only to the creator, plus participants when `is_self_claim`), and every table carries the `bill` policy.
  - `test:rls` rows for creator, participant, payer, circle member, member who left, stranger and a guest context, run as `finly_app` and `finly_worker`.
- **Verify:** DB gate
- **Notes:** M-018, ADR-012, ADR-057. The 200-item and 50-participant limits are API checks from remote config, not CHECKs (DATA_MODEL 3.6).

### T-P5-002 · Shares, versions, events, obligations and settlements tables (M)

- **Slice:** S-P5-01
- **Spec:** §5 Bills (BillShare, Obligation, Settlement, BillVersion, BillEvent); DATA_MODEL 3.6, 3.9, 4
- **Depends on:** T-P5-001
- **Status:** todo
- **Goal:** Store published results and the obligation and settlement state machines, enforced by the database as well as the service.
- **Acceptance:**
  - Tables `bill_shares` (with `bill_shares_total_check`), `bill_versions` and `bill_events` (both append-only), `obligations` (with `obligations_parties_check` and `obligations_amount_immutable_check`) and `settlements` (one non-cancelled settlement per obligation), with the DATA_MODEL indexes.
  - `bills_transition_check`, `obligations_transition_check` and `settlements_transition_check` reject every status pair that is not in the DATA_MODEL 3.9 diagrams.
  - Expand migrations add the FKs from `journal_entries` (`bill_id`, `settlement_id`, `obligation_id`), `counterparties.bill_participant_id` and `capture_links` (`bill_payer_id`, `settlement_id`) to the new tables.
  - The `party` policy covers obligations and settlements.
  - `test:invariants`: each forbidden transition raises; an UPDATE of `obligations.amount_minor` raises; UPDATE and DELETE on `bill_versions` and `bill_events` raise.
- **Verify:** DB gate
- **Notes:** M-030 (compare-and-set plus triggers), M-033 (audit trails). `bill_events.data` holds ids and enums only (ADR-046).

### T-P5-003 · Publish postings (F8 rows 1 and 2) and the reconciliation check (M)

- **Slice:** S-P5-01
- **Spec:** F8 table, "Bill published" rows for payer and participant; F8 Rules; DATA_MODEL 5.1, 5.2 rows 1 and 2, section 4 (obligations against ledgers)
- **Depends on:** S-P0-04, S-P1-02
- **Status:** todo
- **Goal:** Pure functions in `packages/domain` turn a computed single-payer split into obligations and balanced entry drafts for every affected user, plus the reconciliation check later tasks use as a test oracle.
- **Acceptance:**
  - The publication builder returns one obligation per participant with a non-zero share (creditor: the payer) and one draft per user: payer `Dr Exp[c] S_p + D + r_p`, `Dr Rcv[d] S_d` for each other participant including guests, `Cr Acct[x] P_p`; participant `Dr Exp[c] S_d`, `Cr Pay[p] S_d`. Zero lines are omitted and keys follow `bill.published:<bill>:<version>:<user>`.
  - Without a paying account the payer draft is marked as waiting and not returned (GAP-052 default A, DATA_MODEL 5.2 row 1).
  - The accepted difference `D` and the captured sen remainder `r_p` stay on the payer only (DATA_MODEL 5.1, provisional under GAP-002).
  - The reconciliation function implements the DATA_MODEL section 4 formula per user and counterparty and reports the known transient differences separately.
  - Property tests over random participants, shares, `D` and `r`: every draft balances per currency (I-1); obligations reconcile with receivable and payable balances; guests produce no ledger.
- **Verify:** `pnpm turbo run test --filter=@finly/domain`
- **Notes:** ADR-006, ADR-007, ADR-008, M-031. Multi-payer row 10 is T-P5-081.

### T-P5-004 · Bill drafts API: create, autosave, read, list and discard (M)

- **Slice:** S-P5-01
- **Spec:** F3 entry points (manual bill), steps 4, 5 and 7; F7 settings (who can create bills, default split mode, rounding unit); API 2.3.5 `createBill`, `saveDraft`, `getBill`, `listBills`, `discardDraft`
- **Depends on:** T-P5-001, S-P0-06, S-P4-04
- **Status:** todo
- **Goal:** A creator can create and autosave a manual equal-split draft among circle members or friends and read back the server's split and reconciliation badge.
- **Acceptance:**
  - `createBill` enforces the circle's `bill_creation_policy` and applies the circle defaults (split mode, rounding unit, self-claim). Outside a circle, user participants must be accepted friends with no block either way (GAP-058 default A, API 5.2 note g). Guest participants arrive in T-P5-089.
  - `saveDraft` requires `If-Match`, stores the whole draft and returns `BillDetail` with the server-computed split (ADR-033 engine), the reconciliation status (`matches`, `difference`, `no_printed_total`) and warnings; a stale version gets `409 version_conflict` with `currentVersion` only (ADR-060).
  - More participants than the remote-config limit (50, F3) returns `422 limit_exceeded` naming the limit; a non-whole-rupiah IDR amount returns `422 validation_failed` with item code `not_whole_rupiah`.
  - `getBill` returns `viewerRoles`; a draft is `404 not_found` to everyone except its creator (the self-claim exception is T-P5-022). `listBills` filters by role, status and circle with cursor paging.
  - `discardDraft` hard-deletes drafts only; a published bill returns `409 invalid_state`.
  - `test:authz` rows for every route.
- **Verify:** Contract gate; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`
- **Notes:** M-017, M-022, M-058 (bill quotas from remote config).

### T-P5-005 · Publish: shares, obligations and every ledger in one transaction (M)

- **Slice:** S-P5-01
- **Spec:** F3 step 8; F3 acceptance "Totals reconcile, or the creator explicitly accepts the difference before publishing."; F8 rows 1 and 2 and Rules; ARCHITECTURE 4.8; DATA_MODEL 3.9 Bill
- **Depends on:** T-P5-002, T-P5-003, T-P5-004
- **Status:** todo
- **Goal:** `POST /v1/bills/{billId}/publish` recomputes on the server and atomically writes version 1, shares, obligations and each user's entries.
- **Acceptance:**
  - Requires `If-Match` and `Idempotency-Key`, locks the bill row and recomputes shares with the domain engine, ignoring client figures (M-031).
  - Refuses with `422 totals_mismatch` when the computed total differs from the printed total and `acceptDifference` is not set, and records `difference_accepted_by_user_id` and `difference_accepted_at` when it is; `422 payers_mismatch` when the payers do not sum to the total; `422 limit_exceeded` over the configured limits.
  - One transaction writes `bill_shares` (with `breakdown`), `obligations`, `bill_versions` version 1, a `published` bill event, the row 1 and row 2 entries through `postEntries()` switching `app.user_id` per ledger, `change_feed` rows and an outbox `bill.published` event. Status becomes `published`, or `settled` when every obligation is already terminal.
  - Participants' entries post at once with source `split_bill` and show the "Split bill" badge in their transaction list (F8 Rules).
  - Replaying the same `Idempotency-Key` returns the stored response and posts nothing twice (I-8); a second publish with a new key returns `409 invalid_state`.
  - An unbalanced draft injected through a test stub fails at commit and leaves no share, obligation or entry behind.
  - The analytics event `bill_published` carries only the split mode and a bounded participant-count bucket (§1 activation "first published bill", ADR-047).
  - `db:seed` publishes DEMO equal-split bills in a DEMO circle through this service.
- **Verify:** Contract gate; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; `pnpm --filter @finly/db test:invariants`; `pnpm turbo run test:scrub`
- **Notes:** ADR-008, ADR-017, ADR-019 (transactional outbox), M-028, M-029, M-031, M-065.

### T-P5-006 · Paying account after publish (S)

- **Slice:** S-P5-01
- **Spec:** F3 step 5 ("optionally from which of their accounts"); DATA_MODEL 5.2 row 1; API `setPayingAccount`
- **Depends on:** T-P5-005
- **Status:** todo
- **Goal:** A payer who published without choosing an account is asked for it and posts their waiting entry when they choose.
- **Acceptance:**
  - Publishing without a paying account posts the participants' entries only and creates the Review Inbox task "Pilih akun pembayaran" for the payer.
  - `PUT /v1/bills/{billId}/payers/me/paying-account` accepts only the caller's own asset or liability account in the bill's currency, posts the row 1 entry under the publish key, and is idempotent.
  - `paying_ledger_account_id` appears only in the payer's own view of the bill.
  - The reconciliation check reports the waiting payer entry as a known transient difference, not an alert.
- **Verify:** Contract gate; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`
- **Notes:** GAP-052 default A (applied in DATA_MODEL; not listed as blocking this slice). A captured debit that supplies the account is T-P5-067.

### T-P5-007 · "Split tagihan ini" and converting the source entry (M)

- **Slice:** S-P5-01
- **Spec:** F3 entry point "Split tagihan ini"; F3 "Creating a bill from an auto-captured payment pre-fills the amount and the paying account."; F8 Rules (convert instead of duplicating); DATA_MODEL 5.2 row 12; ADR-007
- **Depends on:** T-P5-005, S-P1-07
- **Status:** todo
- **Goal:** A bill started from one of the user's transactions pre-fills from it and, on publish, turns that entry into the bill payment instead of duplicating spending.
- **Acceptance:**
  - `createBill` with `sourceJournalEntryId` (the caller's own expense) pre-fills title, merchant, time, total and the payer's paying account; the total and amount paid are the principal rounded down to whole rupiah (ADR-007).
  - On publish, a posted source entry `E0` is reversed (`E0` becomes `void`) and the row 1 entry credits `Acct[x]` with `E0`'s exact principal, repeats `E0`'s fee line unchanged and carries the sen remainder as a payer-only line; a `pending_review` source entry is superseded instead of reversed.
  - Golden test from ADR-007: Rp 125.000,50 captured gives a bill of Rp 125.000, a 50-sen payer-only line and a credit of 12500050 to the paying account; Rp 125.000,00 gives no remainder line.
  - Property test: after conversion the payer's category spending equals their share plus `D` plus `r`, and the paying account moved exactly once.
  - The bill and the transaction detail link to each other.
- **Verify:** `pnpm turbo run test --filter=@finly/domain --filter=@finly/backend`; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/db test:invariants`
- **Notes:** ADR-007 (pending GAP-020), ADR-008, I-5. Matching a captured debit to a bill created some other way is T-P5-068.

### T-P5-008 · Obligation reads and circle balances (S)

- **Slice:** S-P5-01
- **Spec:** F7 Circle home ("balances (net per member, and who owes whom)"); API `listObligations`, `getObligation`, `getCircleBalances`
- **Depends on:** T-P5-005
- **Status:** todo
- **Goal:** Parties and circle members read obligations and per-circle nets that are always computed from obligations, never stored.
- **Acceptance:**
  - A pure balances function in `packages/domain` computes each member's net per circle and currency from obligations that are not terminal (`open`, `marked_paid`, `disputed`); property test: nets sum to zero and match the obligation list.
  - `GET /v1/obligations` (direction, status, kind, circle and bill filters; cursor paging) and `GET /v1/obligations/{obligationId}` serve parties and bill viewers only.
  - `GET /v1/circles/{circleId}/balances` serves active members; a member who left sees only obligations they are party to.
  - `test:authz` rows for each route.
- **Verify:** Contract gate; `pnpm turbo run test --filter=@finly/domain`; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`
- **Notes:** F7 says "open obligations" without defining the statuses; this task records the non-terminal reading above as an engineering note in ADR-035, which keeps simplification on `open` only.

### T-P5-009 · Bill fan-out: realtime hints, notifications and the live bill card (M)

- **Slice:** S-P5-01
- **Spec:** F3 step 8 ("notifies participants, and posts a live bill card to the circle chat"); F2 message type "live bill card (its status updates in place)"; API 3.2, 3.3, 4
- **Depends on:** T-P5-005, S-P4-02, S-P4-03
- **Status:** todo
- **Goal:** Publishing tells every participant and updates circle chats, without any amount, name or payment detail leaving through realtime or push.
- **Acceptance:**
  - Clients may join `bill:{billId}` only after a `can_view_bill` check; `bill.updated` and `obligation.updated` go to the rooms API 3.3 lists and carry exactly `{ type, entityId, version }`.
  - Outbox handlers, idempotent on the event id, create `notifications` rows (category `bill`) for participants and post a `bill_card` message holding only the bill id in the circle thread.
  - Provider push payloads carry only `nid`, `cat` and neutral text such as "Ada tagihan baru untukmu" (API 4.2).
  - `test:scrub` renders the new push template with PII fixtures; `test:authz` rows cover the room join and both events.
- **Verify:** `pnpm turbo run test --filter=@finly/worker`; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; `pnpm turbo run test:scrub`
- **Notes:** ADR-018, ADR-041, M-023, M-063. Device-rendered amounts stay behind `push.device_rendered_previews` (GAP-019).

### T-P5-010 · Bills and obligations on the device: sync and local cache (M)

- **Slice:** S-P5-01
- **Spec:** §4 local-first; DATA_MODEL 6.2 (bills and child tables, `obligations`, `settlements`, `drafts`), 6.3; ADR-016, ADR-059
- **Depends on:** T-P5-005, S-P1-03
- **Status:** todo
- **Goal:** Mobile keeps the user's open bills and obligations offline and autosaves bill drafts locally.
- **Acceptance:**
  - Bill, obligation and settlement writes add `change_feed` rows for every party; `GET /v1/sync/changes` returns their current state with the same DTOs and authorization as REST, and tombstones for discarded drafts.
  - Mobile local tables for bills and child tables, obligations and settlements with the money TEXT digit checks of DATA_MODEL 6.1, and a data-preserving migration test from the previous released schema.
  - Bill drafts are `drafts` rows of kind `bill` with `base_version`; draft saves go through the outbox with `If-Match`, and a `409 version_conflict` marks the draft conflicted and opens the conflict screen.
  - Publishing is online only, because the server recomputes the split (M-031).
- **Verify:** `pnpm turbo run test --filter=@finly/mobile --filter=@finly/backend`; `pnpm --filter @finly/api test:integration`
- **Notes:** M-029, M-068. Only masked payment-method data is ever cached (DATA_MODEL 6.1).

### T-P5-011 · Bill ledger property suite (S)

- **Slice:** S-P5-01
- **Spec:** F7 acceptance "circle balances always equal the sum of open obligations"; F10 acceptance (balances equal counted lines); DATA_MODEL section 4 (I-1 to I-8, reconciliation)
- **Depends on:** T-P5-006, T-P5-007, T-P5-008, T-P5-099
- **Status:** todo
- **Goal:** A reusable generator of random DEMO worlds that later slices extend, proving the money invariants of splitting against the real database.
- **Acceptance:**
  - The generator in `@finly/backend` tests creates users, circles and friendships, then random equal-split bills with and without paying accounts, accepted differences and "Split tagihan ini" sources, published through the real services.
  - Assertions: shares sum exactly to each bill total; every entry balances at commit (I-1); aggregates equal lines (I-7); obligations reconcile with receivables and payables except the known transients; circle balances equal the non-terminal obligations.
  - The generator also tries to archive circles at random points; no archived circle ever holds a non-terminal obligation (T-P5-099).
  - Failing seeds are printed so a failure can be replayed.
- **Verify:** `pnpm turbo run test --filter=@finly/backend`; `pnpm --filter @finly/db test:invariants`
- **Notes:** Extended by T-P5-047, T-P5-075, T-P5-077 and T-P5-081, and completed in T-P5-095.

### T-P5-012 · Mobile: manual equal-split bill to publish (M)

- **Slice:** S-P5-01
- **Spec:** F3 steps 4, 5, 7 and 8; F3 "Review" reconciliation badge; F10 quick action "Split bill"
- **Depends on:** T-P5-004, T-P5-005, T-P5-010, S-P0-08
- **Status:** todo
- **Goal:** On Android and iOS a creator makes a manual bill, splits it equally and publishes it.
- **Acceptance:**
  - Flow from the "Split bill" quick action and the circle screen: pick a circle (members preselected) or friends, title, merchant, category, date and total; payer defaults to "me, the full amount" with an optional paying account. The app-icon quick action "Split bill" (T-P1-075) is now shown and opens this flow.
  - An optional due date (`dueOn`, F4) can be set in the bill form; T-P5-056 shows it to participants in "Kamu perlu bayar".
  - The summary shows each person's share, the rounding setting and "kenapa segini?" computed live by `packages/domain`; the badge reads "Cocok dengan total struk" or the difference (for example "Selisih Rp 1.200"), and publishing with a difference needs an explicit acceptance step.
  - The draft autosaves locally and syncs; a `409 version_conflict` shows the conflict screen; publish errors map from their problem codes.
  - Amounts respect "Mode privasi"; every control has a screen-reader label; copy is in the `id` and `en` catalogs.
- **Verify:** `pnpm turbo run test --filter=@finly/mobile`; `pnpm --filter @finly/mobile test:e2e`
- **Notes:** The client split is a preview only; the server result is authoritative (M-031).

### T-P5-013 · Mobile: bill detail, live bill card and "Split tagihan ini" (M)

- **Slice:** S-P5-01
- **Spec:** F3 entry point "Split tagihan ini"; F2 live bill card; F8 Rules ("Split bill" badge)
- **Depends on:** T-P5-007, T-P5-009, T-P5-012
- **Status:** todo
- **Goal:** Participants see their share and its explanation, and the circle chat card stays current.
- **Acceptance:**
  - A bill detail screen shows every share with "kenapa segini?" and the viewer's role label.
  - The bill card in the circle thread renders from the bill endpoint and refetches on `bill.updated`, so its status updates in place.
  - The transaction detail offers "Split tagihan ini", which opens the bill flow pre-filled from T-P5-007; bill-linked entries show the "Split bill" badge and a link to the bill.
  - Amounts respect "Mode privasi"; screen-reader labels; `id` and `en` copy.
- **Verify:** `pnpm turbo run test --filter=@finly/mobile`; `pnpm --filter @finly/mobile test:e2e`
- **Notes:** FLAG_SECURE is not used on bill screens, so users can screenshot bills to share (F9).

### T-P5-014 · Web: manual equal-split bill, detail and bill card (M)

- **Slice:** S-P5-01
- **Spec:** F3 steps 4 to 8; F10 web "+ Baru" menu ("Split bill"); §4 apps/web
- **Depends on:** T-P5-005, T-P5-007, T-P5-009
- **Status:** todo
- **Goal:** The same manual bill flow, bill detail and bill card on the web, from 360 px phones to laptops.
- **Acceptance:**
  - Create, autosave (online), summary with "kenapa segini?", reconciliation badge with explicit acceptance, publish, and conflict handling on `409 version_conflict`. The web "+ Baru" menu item "Split bill" (T-P1-075) is now shown and opens this flow.
  - An optional due date (`dueOn`, F4) can be set in the bill form; T-P5-057 shows it to participants in "Kamu perlu bayar".
  - Bill detail, "Split tagihan ini" from the transaction detail, and the bill card in circle chat refreshed by `bill.updated`.
  - Keyboard navigation and screen-reader labels; amounts respect "Mode privasi"; `id` and `en` copy.
- **Verify:** `pnpm turbo run test --filter=@finly/web`; `pnpm --filter @finly/web test:e2e`
- **Notes:** Web has no outbox except drafts (ADR-016).

### T-P5-099 · Open-balance check on circle archive (S)

- **Slice:** S-P5-01
- **Spec:** F7 ("archive. Deleting is allowed only when every balance is zero"); ARCHITECTURE 4.7 ("An archived circle therefore has no open obligations"); T-P4-032 hand-off; API `archiveCircle`, `circle_has_open_balances` (API 1.7)
- **Depends on:** T-P5-005
- **Status:** todo
- **Goal:** A circle can never be archived ("Hapus") while any obligation on its bills is still open.
- **Acceptance:**
  - Merges together with T-P5-005 as a stacked PR, so `main` never creates circle obligations without this guard (T-P4-032 hand-off).
  - Archive, under the circle row lock it already takes, returns `409 circle_has_open_balances` when any obligation on the circle's bills is non-terminal (`open`, `marked_paid`, `disputed`, the set T-P5-008 records in ADR-035). This is stricter than zero nets: two members who owe each other equal amounts still settle or forgive first.
  - Publish takes the same circle lock and returns `409 invalid_state` for an archived circle (T-P4-032). The guard is one shared function that the S-P5-09 edit and void paths also call; T-P5-011's assertion catches any path that does not.
  - Concurrency test: archive raced against publish, repeated many times, never ends with an archived circle holding a non-terminal obligation.
  - Integration test: archive is refused with one open obligation and succeeds once it is confirmed or forgiven.
  - Mobile and web map `409 circle_has_open_balances` to a neutral message that balances must be settled first; `id` and `en` copy.
- **Verify:** Contract gate; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`
- **Notes:** M-030 (row locks). The non-terminal reading of "every balance is zero" is recorded with T-P5-008's note in ADR-035.

### T-P5-100 · "Split" toggle in manual entry (S)

- **Slice:** S-P5-01
- **Spec:** F10 manual entry ("toggles for "Berulang" (F15) and "Split" (F3)"); F3 entry point "Split tagihan ini"; T-P1-030 note
- **Depends on:** T-P5-007, T-P5-012, T-P5-014
- **Status:** todo
- **Goal:** A user records an expense and splits it in one flow.
- **Acceptance:**
  - The mobile keypad (T-P1-030) and the web entry form (T-P1-031) show "Split" on the Pengeluaran tab.
  - Saving with it on records the expense as usual (on mobile through the outbox, offline too), then opens the bill flow pre-filled from that entry exactly as "Split tagihan ini" does (T-P5-007). The outbox sends the entry before the bill draft.
  - Publishing converts the source entry through T-P5-007. Test: the payer's category spending equals their own share plus `D` and `r`, and the paying account moved once.
  - Offline, the bill draft stays local and publishing waits for the network (T-P5-010).
  - Screen-reader labels; `id` and `en` copy.
- **Verify:** `pnpm turbo run test --filter=@finly/mobile --filter=@finly/web`; `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`
- **Notes:** Recording first and converting on publish is an engineering reading of F10, recorded in the PR: an abandoned bill flow never loses the expense. "Berulang" stays with S-P6-07.

### T-P5-101 · Bill co-participant profiles and bill abuse reports (S)

- **Slice:** S-P5-01
- **Spec:** F4 ("Bayar Rp 44.275 ke Andi"; one row per person); F2 ("report and block"); hand-offs from T-P4-003 and T-P4-037; API `getPublicProfile`, `reportAbuse`
- **Depends on:** T-P5-001, T-P5-005, T-P4-003, T-P4-037, T-P4-038
- **Status:** todo
- **Goal:** People on the same bill can see each other's public profile and report the bill.
- **Acceptance:**
  - `GET /v1/users/{userId}` also returns `PublicProfile` when the viewer and that user are both creator, payer or participant on a bill the viewer can see (`can_view_bill`), never across a block; otherwise the T-P4-003 rule applies.
  - `POST /v1/abuse-reports` accepts target `bill` when `can_view_bill` passes for the reporter and returns `404` otherwise, replacing the T-P4-037 `422`.
  - The takedown queue lists a bill report by ids only; only the reason-gated report detail of T-P4-038 returns the bill's content (M-084). Staff actions on a bill are `dismiss` and `suspend_user`: removing a bill would change ledgers and is not in the spec (GAP-016).
  - `test:authz` rows: co-participant, participant of another bill, blocked co-participant, member who left. `test:scrub` for the report detail.
- **Verify:** Contract gate; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; `pnpm turbo run test:scrub`
- **Notes:** M-017, M-024.

### T-P5-102 · Bill links and landing in the right bill (M)

- **Slice:** S-P5-01
- **Spec:** §4 Deep links ("a web fallback"; "deferred deep links (invite, install, then land in the right circle or bill)"); ARCHITECTURE 5.14 ("a web fallback for every link"); ADR-042; fact MOB-07
- **Depends on:** T-P5-013, T-P5-014, T-P4-044, T-P4-045, T-P4-046, T-P4-047, T-P4-048
- **Status:** todo
- **Goal:** A bill link opens the bill in the app, on the web, or after an install.
- **Acceptance:**
  - The bill link format (bill id in the path, no token) is added to the `links` module and recorded as an ADR-042 amendment.
  - An Expo Router route for bill links with a full href (fact MOB-07). The link only navigates; the bill opens only when `getBill` authorizes the viewer, and otherwise the app shows Beranda with one neutral message (M-071).
  - `apps/web` serves the same path. Signed-in viewers with access see the bill detail (T-P5-014). Everyone else gets a `noindex`, `no-store`, `Referrer-Policy: no-referrer` page with no bill data that does not reveal whether the bill exists, plus "open in app" and store links from remote config (M-090).
  - The T-P4-046 handoff code gains an optional bill target, rate-limited like invite handoffs; after install and sign-in (Android Install Referrer, iOS "Punya kode undangan?") the app opens that bill only if authorized. API.md and DATA_MODEL.md change in the same PR.
  - The dev-domain association files cover the bill path (T-P4-045); the production domain follows T-P8-042 (GAP-044).
  - Route-table unit tests; web E2E for a participant, an anonymous visitor and a stranger; mobile E2E on Android and iOS development builds.
- **Verify:** Contract gate; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`; `pnpm --filter @finly/mobile check:android-manifest`
- **Notes:** M-026, M-071, M-090.

---

## S-P5-02 Itemized split with charges and discounts

### T-P5-015 · Itemized draft content: items, charges, discounts, modes and rounding (M)

- **Slice:** S-P5-02
- **Spec:** F3 step 3 (items, line and bill discounts, charges), step 6 (assignment modes), F3 Rules ("Never hardcode tax or service rates", "Configurable limits: 200 items and 50 participants per bill"); ADR-033
- **Depends on:** T-P5-004, T-P5-005, S-P0-04
- **Status:** todo
- **Goal:** Drafts carry full receipt content and every assignment mode, and the server computes shares with the provisional ADR-033 order.
- **Acceptance:**
  - `BillContent` validation for items (quantity in thousandths, unit price, line discount, line total, tax-inclusive flag, source box), charges (service, PB1/PBJT as `tax_pb1`, PPN, packaging, delivery, tip, other; rate or amount; base subtotal or subtotal plus service), bill- and item-scope discounts, modes by item with weights, equal, custom amount and percentage, rounding unit Rp 1, Rp 100, Rp 500 or Rp 1.000, and "bagi rata sisanya".
  - Rates exist only as data; a `tax_pb1` rate above 10% sets `is_flagged_for_review` (fact tax-pbjt); a PPN line is kept as printed and never relabelled (fact tax-ppn).
  - Publish returns `422 unassigned_items` when items are unassigned and "bagi rata sisanya" is off; `422 validation_failed` when custom amounts or percentages do not cover the total exactly; `422 limit_exceeded` above 200 items.
  - Computed charge and discount amounts, shares and the per-item and per-charge `breakdown` are stored; line-total mismatches appear in the reconciliation badge.
  - Integration fixtures: service on subtotal and on subtotal plus service, tax-inclusive lines, line and bill discounts, weighted shared items, and each rounding unit, with shares summing exactly to the total.
- **Verify:** Contract gate; `pnpm turbo run test --filter=@finly/domain`; `pnpm --filter @finly/api test:integration`
- **Notes:** ADR-006, ADR-033 (provisional until GAP-002), M-031. Where the rounding residue goes is part of GAP-002.

### T-P5-016 · Duplicate warning by merchant, total and time (S)

- **Slice:** S-P5-02
- **Spec:** F3 Rules ("Warn about duplicates (same image hash, or same merchant, total and time)")
- **Depends on:** T-P5-015
- **Status:** todo
- **Goal:** A creator is warned before publishing a bill that looks like one they already have.
- **Acceptance:**
  - `BillDetail.warnings` includes `possible_duplicate` with the other bill id when the creator has another non-void bill with the same merchant and total within a time window held in remote config.
  - The warning never blocks publishing and names only bills the creator can view.
  - The image-hash case is T-P5-025.
- **Verify:** `pnpm --filter @finly/api test:integration`
- **Notes:** The window is an engineering default in remote config, reviewed with product.

### T-P5-017 · Mobile: items, charges and discounts editor (M)

- **Slice:** S-P5-02
- **Spec:** F3 step 3 ("Quick fixes: merge or split lines, add or delete items, mark prices as tax-inclusive. Drafts autosave.")
- **Depends on:** T-P5-015, T-P5-012
- **Status:** todo
- **Goal:** On mobile the creator edits items, charges and discounts and sees the reconciliation badge update.
- **Acceptance:**
  - Add, delete, merge and split lines; edit name, quantity, unit price, line discount and line total; mark prices tax-inclusive.
  - Charges with a rate or an amount and a base; line and bill discounts; the rounding line shown as computed.
  - The badge and totals update live from `packages/domain`; drafts autosave through T-P5-010.
  - Amount input uses the F10 keypad and shorthand ("50rb", "1,2jt"); screen-reader labels; `id` and `en` copy.
- **Verify:** `pnpm turbo run test --filter=@finly/mobile`; `pnpm --filter @finly/mobile test:e2e`
- **Notes:** Item names are untrusted text and render as plain text (M-048).

### T-P5-018 · Mobile: assignment modes, weights, rounding and the full breakdown (M)

- **Slice:** S-P5-02
- **Spec:** F3 step 6 ("by item (tap avatars on each line; shared lines split equally or by weights), equal, custom amounts, percentages"), step 7 ("kenapa segini?")
- **Depends on:** T-P5-017
- **Status:** todo
- **Goal:** On mobile the creator assigns items and chooses a mode and rounding unit, and every participant's share explains itself.
- **Acceptance:**
  - Tap avatars on each line to assign; weights for shared lines; equal, custom-amount and percentage modes with remaining-amount hints; "bagi rata sisanya".
  - Rounding unit picker (Rp 1, Rp 100, Rp 500, Rp 1.000) defaulting to the circle setting.
  - "kenapa segini?" lists items, share of service, tax and discounts, and rounding for each person.
  - Publishing is disabled with unassigned items unless "bagi rata sisanya" is on; screen-reader labels; `id` and `en` copy.
- **Verify:** `pnpm turbo run test --filter=@finly/mobile`; `pnpm --filter @finly/mobile test:e2e`
- **Notes:** ADR-033 order is provisional (GAP-002).

### T-P5-019 · Web: items, charges and discounts editor (M)

- **Slice:** S-P5-02
- **Spec:** F3 step 3; §4 apps/web
- **Depends on:** T-P5-015, T-P5-014
- **Status:** todo
- **Goal:** The item, charge and discount editor on the web with keyboard-first editing.
- **Acceptance:**
  - The same operations as T-P5-017, with keyboard navigation between cells and screen-reader labels.
  - Live badge and totals from `packages/domain`; online autosave with `If-Match`.
  - Works from 360 px to 1440 px widths; `id` and `en` copy.
- **Verify:** `pnpm turbo run test --filter=@finly/web`; `pnpm --filter @finly/web test:e2e`
- **Notes:** M-048 for item names.

### T-P5-020 · Web: assignment modes, weights, rounding and the full breakdown (M)

- **Slice:** S-P5-02
- **Spec:** F3 steps 6 and 7
- **Depends on:** T-P5-019
- **Status:** todo
- **Goal:** The assignment modes, rounding unit and "kenapa segini?" on the web.
- **Acceptance:**
  - The same behaviour as T-P5-018, operable by keyboard alone.
  - `pnpm --filter @finly/web test:e2e` covers a by-item split with a shared weighted line, service on subtotal plus service, and PB1.
- **Verify:** `pnpm turbo run test --filter=@finly/web`; `pnpm --filter @finly/web test:e2e`
- **Notes:** ADR-033 provisional (GAP-002).

### T-P5-021 · §7 worked-example acceptance tests for F3 and F8 (S)

- **Slice:** S-P5-02
- **Spec:** F3 acceptance "The worked example in Section 7 produces exactly the expected shares and obligations."; F8 acceptance "for the worked example in Section 7, the ledgers of Andi, Budi and Citra match the expected entries exactly"
- **Depends on:** T-P5-005, T-P5-015
- **Status:** blocked (GAP-002)
- **Goal:** Turn the skipped worked-example tests from S-P0-04 into passing API-level golden tests once §7 exists.
- **Acceptance:**
  - With §7 restored (GAP-002 option A) or a replacement example approved (option B), the example is encoded exactly and publishing it yields the expected shares, obligations and journal lines for each of Andi, Budi and Citra.
  - If the expected numbers differ from ADR-033, the engine, ADR-033 and DATA_MODEL 5.1 (where `D` goes) change in the same PR.
  - If product picks option C, by-item and percentage modes are put behind a flag and this task records that instead.
- **Verify:** `pnpm turbo run test --filter=@finly/domain --filter=@finly/backend`; `pnpm --filter @finly/api test:integration`
- **Notes:** Until then the checkpoint reports these tests as blocked (plan P5 demonstration item 8).

---

## S-P5-03 Self-claim in realtime

### T-P5-022 · Claim and unclaim under the bill row lock (M)

- **Slice:** S-P5-03
- **Spec:** F3 step 6 ("In self-claim mode every member taps their own items in realtime and the creator finalizes"); F3 acceptance "Five people claiming items at the same moment lose no updates (version checks)."; ADR-017
- **Depends on:** T-P5-015, T-P5-009, S-P4-01
- **Status:** todo
- **Goal:** Participants claim their own items at the same time without losing each other's changes.
- **Acceptance:**
  - `POST /v1/bills/{billId}/items/{itemId}/claim` and `/unclaim` call the definer functions `claim_bill_item()` and `unclaim_bill_item()`, which lock the bill row, apply an idempotent insert or delete, bump `bills.version` once per effective change, write `item_claimed` or `item_unclaimed` bill events and emit `bill.updated`. No `If-Match` is needed.
  - Participants claim only for themselves; the creator may claim for anyone; a draft in self-claim mode is visible to its participants and joinable as a bill room.
  - The creator finalizes by publishing with `If-Match`; a stale version gets `409 version_conflict`.
  - Concurrency test: five DEMO users claim and unclaim on one draft at the same moment, repeated many times; the final assignments always equal the set of effective operations and no update is lost.
  - `test:authz` rows for both routes and the draft visibility rule.
- **Verify:** Contract gate; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; `pnpm --filter @finly/db test:rls`
- **Notes:** M-030. Claims on one bill are serialized, which the 50-participant limit keeps cheap (ADR-017).

### T-P5-023 · Mobile self-claim screen (M)

- **Slice:** S-P5-03
- **Spec:** F3 step 6 (self-claim)
- **Depends on:** T-P5-022, T-P5-018
- **Status:** todo
- **Goal:** On mobile, participants tap their items and the creator watches claims arrive and finalizes.
- **Acceptance:**
  - Participants see the draft items, tap to claim or unclaim, and see others' avatars appear through `bill.updated` refetches.
  - The creator sees unclaimed items, can claim on behalf of anyone, turn on "bagi rata sisanya" and publish.
  - Offline taps queue in the outbox as claim operations; screen-reader labels; `id` and `en` copy.
- **Verify:** `pnpm turbo run test --filter=@finly/mobile`; `pnpm --filter @finly/mobile test:e2e`
- **Notes:** Mobile holds no socket in the background (API 3.1); it refetches on return.

### T-P5-024 · Web self-claim screen (S)

- **Slice:** S-P5-03
- **Spec:** F3 step 6 (self-claim)
- **Depends on:** T-P5-022, T-P5-020
- **Status:** todo
- **Goal:** The same self-claim experience on the web.
- **Acceptance:**
  - Claim and unclaim by click or keyboard, live updates from `bill.updated`, creator finalize.
  - A web E2E with two browser contexts shows one participant's claim appearing for the other without reload.
- **Verify:** `pnpm turbo run test --filter=@finly/web`; `pnpm --filter @finly/web test:e2e`
- **Notes:** None.

---

## S-P5-04 Receipt scan and upload with the ML mock

### T-P5-025 · Receipt extraction records, API and the image-hash warning (M)

- **Slice:** S-P5-04
- **Spec:** F3 step 2 ("Processing runs as an async job with progress ... The user can cancel."); F3 Rules (same image hash); API `requestReceiptExtraction`, `getReceiptExtraction`, `cancelReceiptExtraction`; DATA_MODEL `receipt_extractions`, `receipt_extraction_images`
- **Depends on:** T-P5-015, S-P3-04, S-P0-09
- **Status:** todo
- **Goal:** A user submits one or more receipt pages for extraction, follows its progress, cancels it, and starts a draft from the result.
- **Acceptance:**
  - Tables `receipt_extractions` and `receipt_extraction_images` with the `own` policy and the status set `queued`, `processing`, `succeeded`, `failed`, `cancelled`.
  - `POST /v1/receipt-extractions` (flag `ml.receipt_extraction`) takes ordered `receipt_image` attachments that passed the upload allowlist, magic-byte check and size caps, queues `receipt-extract` and returns `202`; a per-user quota from remote config applies.
  - `possible_duplicate` is returned when another of the user's receipt images has the same SHA-256 of its uploaded bytes (F3 "same image hash").
  - `cancel` stops the job and leaves any draft untouched; `receipt_extraction.updated` hints go to the owner.
  - `createBill` with `receiptExtractionId` pre-fills the draft from the normalized output only.
  - With the flag off, the route returns `403 feature_disabled`.
- **Verify:** DB gate; Contract gate; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`
- **Notes:** M-027, M-052, M-077. The exact-bytes hash is an engineering choice; a perceptual hash would need an unverified library.

### T-P5-026 · `receipt-extract` job with the fixture provider (M)

- **Slice:** S-P5-04
- **Spec:** §0.8 ("Validate every model output against a schema before using it"); F3 step 2; ADR-032
- **Depends on:** T-P5-025, S-P0-07
- **Status:** todo
- **Goal:** The worker extracts receipts through `ReceiptExtractionProvider`, and only validated, reconciled output reaches a draft.
- **Acceptance:**
  - The job calls `ReceiptExtractionProvider`; locally the fixture mock and the `services/ml` fixture endpoint answer with success, partial output, failure, timeout, oversized output and item names containing injection strings.
  - Output is validated with zod schemas in `packages/validation` reconciled against the exported ML OpenAPI snapshot, then reconciled with the printed total by `packages/domain`; invalid output is never partially applied and falls back to manual review.
  - `raw_output`, `normalized_output`, `validation_report`, `model_versions`, `latency_ms` and progress are stored; items keep their source boxes.
  - Job timeout, bounded retries with backoff and a dead-letter queue with an alert.
  - The zod ML schemas are a fuzzing target: malformed and adversarial outputs are rejected (THREAT_MODEL 8.4).
- **Verify:** `pnpm turbo run test --filter=@finly/worker --filter=@finly/validation`; `uv run pytest` in `services/ml`; `uv run python -m finly_ml.export_openapi` in `services/ml`
- **Notes:** M-049, M-051, M-078. No model is chosen (GAP-004).

### T-P5-027 · Document scanner module (M)

- **Slice:** S-P5-04
- **Spec:** F3 step 1 ("document scanner (edge detection, perspective correction, retake)"); §4 document scanner; ADR-031
- **Depends on:** S-P0-08
- **Status:** todo
- **Goal:** A small local Expo module scans receipts with the platform scanners and falls back cleanly.
- **Acceptance:**
  - `apps/mobile/modules/document-scanner` wraps `VNDocumentCameraViewController` on iOS (fact ios-07-visionkit-doc-camera) and ML Kit Document Scanner `com.google.android.gms:play-services-mlkit-document-scanner:16.0.0` on Android (fact android-17-mlkit-doc-scanner) behind one interface that returns page images.
  - When ML Kit returns `UNSUPPORTED` (devices under 1.7 GB RAM) or Play services are missing, a plain camera or gallery picker is used; that picker library is chosen here, unverified, and justified in the PR.
  - `check:android-manifest` still passes and `check:16kb` passes with the scanner dependency.
  - Device tests on a physical Android phone and iPhone.
- **Verify:** `pnpm --filter @finly/mobile check:android-manifest`; `pnpm --filter @finly/mobile check:16kb`; `pnpm --filter @finly/mobile test:android`; `pnpm --filter @finly/mobile test:ios`; `eas build --profile development --platform android`; `eas build --profile development --platform ios`
- **Notes:** ADR-031; react-native-document-scanner-plugin 2.0.4 stays the named fallback option (fact MOB-14). Google says ML Kit needs no camera permission.

### T-P5-028 · Mobile scan flow: pages, quality checks, offline queue, progress and cancel (M)

- **Slice:** S-P5-04
- **Spec:** F3 entry points (Scan, Upload), steps 1 and 2 ("Long receipts can use several photos. Check for blur and glare.", "Captures taken offline queue and notify when ready.")
- **Depends on:** T-P5-026, T-P5-027, T-P5-010, S-P3-04
- **Status:** todo
- **Goal:** On mobile a user scans or picks a receipt, even offline, and gets a draft when extraction finishes.
- **Acceptance:**
  - "Scan struk" and upload from the gallery or files; several pages per receipt in order. The app-icon quick action "Scan struk" (T-P1-075) is now shown and opens this flow.
  - Blur and glare checks run on each page in the app and prompt a retake; thresholds live in remote config.
  - Images are downscaled and re-encoded on the device (reusing S-P3-04), stored with the draft, and uploaded through resumable `attachment_uploads`.
  - Offline, the extraction request waits in the outbox; a local notification says when the result is ready. Progress and cancel are shown.
  - With `ml.receipt_extraction` off (production until GAP-004), the flow keeps the image and opens manual item entry (ARCHITECTURE 4.3).
- **Verify:** `pnpm turbo run test --filter=@finly/mobile`; `pnpm --filter @finly/mobile test:e2e`
- **Notes:** M-052 (metadata stripped by the re-encode, confirmed by test). The blur and glare method is an engineering choice; any new library is justified and marked unverified.

### T-P5-029 · Mobile receipt review with tap-to-highlight (M)

- **Slice:** S-P5-04
- **Spec:** F3 step 3 ("A zoomable receipt image linked to an editable list; tapping a line highlights its region on the image.")
- **Depends on:** T-P5-028, T-P5-018
- **Status:** todo
- **Goal:** The creator checks extracted items against the receipt image before splitting.
- **Acceptance:**
  - A zoomable, multi-page receipt viewer linked to the item editor of T-P5-017; tapping a line highlights its `sourceBbox`, and tapping a region selects its line.
  - Field edits are recorded as `user_corrections` on the extraction.
  - The reconciliation badge and the image-hash duplicate warning are shown before publishing.
- **Verify:** `pnpm turbo run test --filter=@finly/mobile`; `pnpm --filter @finly/mobile test:e2e`
- **Notes:** Extracted text renders as plain text (M-048).

### T-P5-030 · Web receipt upload with drag and drop, and review (M)

- **Slice:** S-P5-04
- **Spec:** F3 entry point "Upload (gallery or file; drag and drop on web)"; F3 steps 2 and 3
- **Depends on:** T-P5-026, T-P5-020, S-P3-04
- **Status:** todo
- **Goal:** Web users upload receipts and review the extraction side by side with the image.
- **Acceptance:**
  - Drag and drop or file picker for one or more pages; downscale and re-encode in the browser (reusing S-P3-04); progress and cancel. The web "+ Baru" menu item "Scan struk" (T-P1-075) is now shown and opens this upload flow.
  - Side-by-side review with highlight in both directions, keyboard operable.
  - With the flag off, the image is kept and manual entry opens.
- **Verify:** `pnpm turbo run test --filter=@finly/web`; `pnpm --filter @finly/web test:e2e`
- **Notes:** M-052.

### T-P5-031 · Receipt processing per §8.1 and receipt image retention (S)

- **Slice:** S-P5-04
- **Spec:** §8.1 (missing); F3 step 2; ADR-053 ("Receipt image retention waits for §8.1 and §11")
- **Depends on:** T-P5-026
- **Status:** blocked (GAP-004, GAP-005, GAP-008)
- **Goal:** Replace the placeholder job shape with the §8.1 pipeline and apply a receipt retention rule once they are specified.
- **Acceptance:**
  - Stages, progress states, timeouts and cancel semantics match §8.1 (or the approved engineering draft under GAP-005 option B); `receipt_extractions.status` changes by an expand migration if needed.
  - Receipt images follow the retention decided under GAP-005 and GAP-008, with a time-travel test in the `retention-purge` job.
  - The real provider swap itself stays in S-P8-02 (GAP-004).
- **Verify:** `pnpm turbo run test --filter=@finly/worker`; `pnpm --filter @finly/api test:integration`
- **Notes:** ADR-032, ADR-053.

---

## S-P5-05 Payment methods, grants and reveal

### T-P5-032 · Payment-method tables, `pm` policy and definer functions (M)

- **Slice:** S-P5-05
- **Spec:** §5 Payment methods; F6; DATA_MODEL 3.3, 1.12 (`pm` policy)
- **Depends on:** S-P0-05, S-P1-01
- **Status:** todo
- **Goal:** Store payment methods encrypted, with grants and change history, reachable by other users only through definer functions.
- **Acceptance:**
  - Tables `payment_methods` (encrypted number and holder name, owner-scoped blind index, last 4 digits, holder initials, QRIS attachment and validation result, `details_version`, `details_changed_at`, `verification_status` only `unverified` in v1), `payment_method_grants` (partial unique indexes per grantee type, one circle default per circle), `payment_method_change_logs` (append-only) and `payment_method_acknowledgements`.
  - `payment_methods_kind_fields_check`; UNIQUE (`owner_user_id`, `account_number_bidx`) among unarchived rows.
  - `visible_payment_methods(context)` returns masked columns only; `reveal_payment_method(id, context)` requires a live grant and a live `reauth_grants` row.
  - `test:rls`: stranger, friend without a grant, grantee of each type, revoked grant, blocked user, archived method.
- **Verify:** DB gate
- **Notes:** ADR-013, ADR-036, M-018, M-074.

### T-P5-033 · QRIS EMVCo validator (S)

- **Slice:** S-P5-05
- **Spec:** F6 ("a QRIS image (validated as a QRIS code on upload)"); F5 ("never modify QRIS payloads"); ADR-039
- **Depends on:** S-P0-03
- **Status:** todo
- **Goal:** A pure validator in `packages/domain` rejects corrupt or non-EMVCo payloads without claiming more than EMVCo-level validity.
- **Acceptance:**
  - TLV parse; tag 63 must come last; CRC-16/CCITT-FALSE (polynomial 1021, initial FFFF) over all data including "6304", compared case-insensitively while expecting uppercase; the EMVCo structural checks named in fact qris-payload-validation (currency 360, country code).
  - Merchant codes and personal QRIS TUNTAS codes are both accepted (fact qris-tuntas).
  - QRIS-specific checks exist only behind `payments.qris_specific_checks`, off, with an empty rule set.
  - Unit test for the `6304007B` encoding example; property test: changing any byte fails the CRC; the parser is a fuzzing target (THREAT_MODEL 8.4).
- **Verify:** `pnpm turbo run test --filter=@finly/domain`
- **Notes:** Facts qris-payload-validation, qris-standard-basis; M-055.

### T-P5-034 · Add, edit, archive and reorder payment methods (M)

- **Slice:** S-P5-05
- **Spec:** F6 ("bank accounts (bank from the registry, account number with format checks, holder name), e-wallets (provider, phone number or ID, holder name)", "Adding, editing or deleting a method requires PIN or biometric re-authentication.", "Changing an account number or holder name creates a new version."); F5 bank registry; API `addPaymentMethod`, `updatePaymentMethod`, `archivePaymentMethod`, `reorderPaymentMethods`, `listMyPaymentMethods`, `getMyPaymentMethod`
- **Depends on:** T-P5-032, S-P1-04, S-P1-05, S-P1-09
- **Status:** todo
- **Goal:** Owners manage bank-account and e-wallet methods under step-up, and only masked values ever leave the owner endpoints.
- **Acceptance:**
  - Add, edit and archive require a live reauth grant (`403 recent_auth_required`) and no `payment_methods` SecurityLock (`423 security_locked` for 24 hours after a phone or email change); they are `sensitive`, so `idempotency_keys` hash only the route and path parameters (API 1.4).
  - Bank accounts use a `bank_registry_entries` row (rows may be `unverified`, ADR-040) and the row's `account_number_rule`, or a digits-only check while it is NULL; e-wallets use a registry row of kind `ewallet`; pickers show neutral monograms, no logos (fact brand-guidelines).
  - `flip_request_link` input is rejected with `403 feature_disabled` while `payments.flip_request_link` is off (ADR-038).
  - A label change keeps `details_version`; an account-number or holder-name change increments it, sets `details_changed_at` and writes a change-log row with the reauth grant id; `If-Match` is required.
  - Archive stops every grant at once; reorder sets `sort_order`.
  - Every response is `PaymentMethodOwnerView` with masked values ("BCA •••• 4821"); `audit_logs` rows hold ids only.
- **Verify:** Contract gate; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; `pnpm turbo run test:scrub`
- **Notes:** ADR-036, ADR-061, M-009, M-011, M-021, M-074. Level 3 "Nama terverifikasi" is the blocked T-P5-104 (GAP-030).

### T-P5-035 · QRIS image upload: decode, validate and store unmodified (S)

- **Slice:** S-P5-05
- **Spec:** F6 QRIS image; F5 ("never modify QRIS payloads"); ADR-039
- **Depends on:** T-P5-033, T-P5-034, S-P0-07
- **Status:** todo
- **Goal:** A payer adds their QRIS image, which is validated at the EMVCo level and shown later exactly as uploaded.
- **Acceptance:**
  - A `qris_image` attachment passes the upload allowlist; the QR payload is decoded behind a `QrDecoder` interface with a fixture mock, and server-side image decoding runs only in the worker (M-052). The decoder library and where decoding runs are chosen here (unverified) and recorded as an ADR-039 amendment.
  - The T-P5-033 validator result is stored in `qris_validation`; a failing code is rejected with a validation error.
  - The stored image is the upload after the metadata-stripping re-encode, or a re-render of the byte-identical payload, with no overlays, branding or injected amount (fact qris-no-modification); the amendment records which.
  - The UI and API never describe the code as more than EMVCo-valid.
- **Verify:** `pnpm turbo run test --filter=@finly/worker --filter=@finly/domain`; `pnpm --filter @finly/api test:integration`
- **Notes:** M-055.

### T-P5-036 · Grants, the visibility policy and "Siapa yang bisa lihat" (M)

- **Slice:** S-P5-05
- **Spec:** F6 ("Visibility per method: private (default), all friends, selected circles, selected friends, or one-off for a single bill. Each method has a 'Siapa yang bisa lihat' screen, and each circle shows which of my methods it can see.", "Revocation is immediate."); F7 settings; ADR-036, ADR-061
- **Depends on:** T-P5-034, S-P4-04
- **Status:** todo
- **Goal:** Owners share each method with exactly the people they choose, and one server-side policy decides every masked view.
- **Acceptance:**
  - `POST /v1/payment-methods/{methodId}/grants` for `all_friends`, `circle` (optionally as the circle default), `user` and `bill` requires a reauth grant and no `payment_methods` lock (ADR-061); `revoke` takes effect on the next request.
  - `PaymentMethodVisibility` in `packages/backend` decides masked visibility and reveal from live grants, blocks, archive state and current circle membership, with no cache; leaving or removal ends circle-grant visibility at once (M-062).
  - "Siapa yang bisa lihat" lists grants; `listMyPaymentMethods?grantedToCircleId=` answers which of my methods a circle sees.
  - `payment_method.updated` hints follow API 3.3: only the owner and current or just-revoked grantees receive them.
  - `test:authz` rows for each grantee type, a revoked grant and a blocked user.
- **Verify:** Contract gate; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`
- **Notes:** M-019, M-023, M-024.

### T-P5-037 · Reveal and the 72-hour change acknowledgement (M)

- **Slice:** S-P5-05
- **Spec:** F6 ("Lists show masked values ('BCA •••• 4821'); revealing and copying require the grant.", "Participants with open obligations to that user see a highlighted 'Rekening pembayar berubah' warning for 72 hours and must acknowledge it before copying."); F9 re-authentication before revealing full account numbers; API `revealPaymentMethod`, `acknowledgeMethodChange`
- **Depends on:** T-P5-036
- **Status:** todo
- **Goal:** Full details reach only the owner or a covered grantee, after step-up, and never a changed account that the viewer has not acknowledged.
- **Acceptance:**
  - `POST /v1/payment-methods/{methodId}/reveal` with a bill or circle context requires a reauth grant, a live covering grant, an unarchived method and no block; it is rate-limited (`reveal`), writes an `audit_logs` row with ids only, returns `Cache-Control: no-store` and is never stored in `idempotency_keys`.
  - Within 72 hours of `details_changed_at`, reveal returns `409 payment_method_changed` until the viewer posts an acknowledgement for that details version; only users with an open obligation to the owner can acknowledge.
  - Fake-clock tests at 71 h 59 min and 72 h 1 min.
  - A schema check fails if any response other than `PaymentMethodRevealed` has `accountNumber`, `holderName`, `qrisImage` or `flipRequestUrl`.
- **Verify:** Contract gate; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; `pnpm turbo run test:scrub`
- **Notes:** M-020, M-021, M-089 (reveal spikes alert).

### T-P5-038 · Mobile: payment methods list, add, edit, archive and reorder (M)

- **Slice:** S-P5-05
- **Spec:** F6 ("Each method has a label, can be the default for a circle, and can be reordered and archived.")
- **Depends on:** T-P5-034, T-P5-035, S-P0-08
- **Status:** todo
- **Goal:** On mobile, users manage their receiving methods with step-up where F6 requires it.
- **Acceptance:**
  - List of own methods, masked, cached only in `payment_methods_masked`; add a bank account (registry picker with monograms), an e-wallet or a QRIS image; edit label, number or holder name; archive; reorder.
  - Step-up by biometrics or PIN before add, edit and archive; `423 security_locked` is explained with its end time.
  - The QRIS result says only that the code is readable and well-formed (ADR-039).
  - Screen-reader labels; `id` and `en` copy.
- **Verify:** `pnpm turbo run test --filter=@finly/mobile`; `pnpm --filter @finly/mobile test:e2e`
- **Notes:** M-012 (nothing revealed is stored locally).

### T-P5-039 · Mobile: visibility, grants, circle defaults and the reveal screen (M)

- **Slice:** S-P5-05
- **Spec:** F6 visibility and "Siapa yang bisa lihat"; F7 settings ("which of my payment methods this circle can see"); F9 FLAG_SECURE on screens with full account numbers
- **Depends on:** T-P5-037, T-P5-038
- **Status:** todo
- **Goal:** On mobile, users choose who sees each method and view full details safely.
- **Acceptance:**
  - Per-method visibility (private, all friends, circles, friends, one bill) with step-up when widening; "Siapa yang bisa lihat"; circle default; the circle settings list of my methods it can see.
  - The reveal screen shows full details only after step-up, under FLAG_SECURE via `expo-screen-capture` on Android (fact android-18-biometric-flag-secure), with copy buttons.
  - "Rekening pembayar berubah" is highlighted and must be acknowledged before copying.
- **Verify:** `pnpm turbo run test --filter=@finly/mobile`; `pnpm --filter @finly/mobile test:e2e`
- **Notes:** M-067, M-069 (copy only on tap).

### T-P5-040 · Web: payment methods, grants and reveal (M)

- **Slice:** S-P5-05
- **Spec:** F6; §4 apps/web
- **Depends on:** T-P5-037, T-P5-034
- **Status:** todo
- **Goal:** The same management, visibility and reveal on the web, with PIN step-up.
- **Acceptance:**
  - List, add, edit, archive, reorder, visibility, "Siapa yang bisa lihat" and circle defaults; step-up with the PIN (API 1.3).
  - Revealed details render only in memory, are never cached by the service worker, and clear on navigation.
  - Keyboard navigation and screen-reader labels; `id` and `en` copy.
- **Verify:** `pnpm turbo run test --filter=@finly/web`; `pnpm --filter @finly/web test:e2e`
- **Notes:** M-090 (no-store responses; the service worker caches only the app shell).

### T-P5-041 · Warning for newly added or newly granted methods (S)

- **Slice:** S-P5-05
- **Spec:** F6 ("Rekening pembayar berubah"); F4 receiving methods per bill; THREAT_MODEL abuse case 3
- **Depends on:** T-P5-037
- **Status:** blocked (GAP-064)
- **Goal:** Apply the chosen protection when a method is newly added or newly granted while the viewer has open obligations to its owner.
- **Acceptance:**
  - Under GAP-064 option A: the same 72-hour warning and acknowledgement apply to such methods, and affected participants get an in-app notification with a neutral push; fake-clock tests.
  - Under option C: also a reveal history for the owner. Under option B: nothing is built and the task closes with the answer recorded.
- **Verify:** `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; `pnpm turbo run test:scrub`
- **Notes:** M-021, M-063.

### T-P5-042 · Flip request links (S)

- **Slice:** S-P5-05
- **Spec:** F6 ("a Flip Request Money link (validated against Flip's verified domains)"); F5 Level 1 ("Buka Flip" opens a saved link); ADR-038
- **Depends on:** T-P5-034
- **Status:** blocked (GAP-028)
- **Goal:** Enable `flip_request_link` only if Flip confirms the feature and its link domain in writing.
- **Acceptance:**
  - Under GAP-028 option A with a written answer: the domain allowlist in remote config gets the confirmed domain, links are validated against it, the flag is turned on, and "Buka Flip" opens the saved link (facts flip-minta-uang-feature, flip-minta-uang-domain).
  - Under option B: the kind is removed by a migration and ADR-038 is superseded.
- **Verify:** `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/mobile test:e2e`
- **Notes:** No guessed domain or path may ship (§0.5).

### T-P5-104 · Level 3 "Nama terverifikasi" (M)

- **Slice:** S-P5-05
- **Spec:** F5 Level 3 ("Bank account inquiry to verify holder names when users add accounts (badge "Nama terverifikasi")"; "Collect-and-disburse flows would make the company handle funds: do not build them without legal and leadership approval"); §5 PaymentMethod ("verification status and source"); §1; ADR-037; DATA_MODEL 3.3 (`verification_status`, `verification_source`)
- **Depends on:** T-P5-034, T-P5-038, T-P5-040
- **Status:** blocked (GAP-030, GAP-040)
- **Goal:** Show a verified holder name only if product pursues a Flip for Business agreement and it is signed.
- **Acceptance:**
  - Under GAP-030 option A, once the agreement exists: a `HolderNameInquiryProvider` interface with a mock sits behind a new default-off flag (added to API 1.12). Adding or editing a bank account calls it; a match sets `verification_status = 'name_verified'` and `verification_source = 'flip_inquiry'`, and a new details version resets it to `unverified` (engineering default). The method shows "Nama terverifikasi" on mobile and web.
  - The request and response contract comes from Flip's documentation, added to VERIFIED_FACTS and cited in an ADR-037 amendment (facts flip-business-apis, flip-business-onboarding).
  - The integration only reads the holder name; it never initiates disbursement or collection (ADR-037 invariant).
  - Flip is entered in the processor register and the egress allowlist before the flag is enabled in production (M-066).
  - `test:scrub`: account numbers and holder names never reach logs, traces or analytics.
  - Under option B (the GAP-030 recommendation): nothing is built, `name_verified` stays unused, and the task closes with the answer recorded.
- **Verify:** `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; `pnpm turbo run test:scrub`; `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`
- **Notes:** GAP-030 lists what Flip for Business needs: a PT (GAP-040), sandbox and UAT, a production deposit and static IPs.

---

## S-P5-06 Level 1 pay sheet and the settlement loop

### T-P5-043 · Payment handoff providers and kill switches (S)

- **Slice:** S-P5-06
- **Spec:** F5 ("Implement a `PaymentHandoffProvider` interface with one implementation per method, each behind a remote flag"); F5 acceptance "Any provider can be switched off remotely without an app release."; ADR-037
- **Depends on:** T-P5-034, S-P0-09
- **Status:** todo
- **Goal:** Each payment method is a provider that can be removed from every pay sheet remotely.
- **Acceptance:**
  - `PaymentHandoffProvider` with implementations `flip_level1`, `bank_transfer`, `ewallet`, `qris_image` and `cash`; the mock implementation makes no network call.
  - `/v1/config` lists enabled providers and their handoff targets from remote config (API 1.12), with compiled defaults as API 1.12 states.
  - Test: turning a `payments.*` flag off in Unleash removes that provider from `/v1/config` and from mobile and web pay sheets without a new build.
  - A lint rule bans network clients in handoff code.
- **Verify:** `pnpm --filter @finly/api test:integration`; `pnpm turbo run lint`; `pnpm --filter @finly/web test:e2e`
- **Notes:** M-053, M-054, ADR-048. Level 2 and Level 3 are the blocked T-P5-103 and T-P5-104 (GAP-029, GAP-030).

### T-P5-044 · Pay sheet API (S)

- **Slice:** S-P5-06
- **Spec:** F4 participant view ("Bayar Rp 44.275 ke Andi"); F5 Level 1 ("the amount is copied as plain digits"); API `getPaySheet`
- **Depends on:** T-P5-037, T-P5-043, T-P5-008
- **Status:** todo
- **Goal:** The debtor gets everything needed to pay one obligation in one small, fresh response.
- **Acceptance:**
  - `GET /v1/obligations/{obligationId}/pay-sheet` for the debtor only returns the amount, `amountDigits` (plain whole-rupiah digits equal to the obligation), the recipient's public profile, the due date, the creditor's methods whose grant covers the debtor in this bill or circle context (masked, with `changedWithin72h` and `needsAcknowledgement`), enabled handoffs, `exceedsQrisLimit` from the remote-config limit (fact qris-limits-fees) and `hasNoMethod`.
  - `Cache-Control: no-store`; clients always fetch it fresh (M-056).
  - `test:authz`: creditor, circle member, stranger and a revoked grantee get no methods.
- **Verify:** Contract gate; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`
- **Notes:** M-019, ADR-007.

### T-P5-045 · Settlement postings (F8 rows 3, 4 and 4a) in the domain (S)

- **Slice:** S-P5-06
- **Spec:** F8 rows "Participant pays" and "Payment received"; DATA_MODEL 5.2 rows 3, 4 and 4a, 3.9 Settlement
- **Depends on:** T-P5-003
- **Status:** todo
- **Goal:** Pure posting functions for paying, receiving and rejecting settlements.
- **Acceptance:**
  - Row 3: `Dr Pay[p] o`, `Cr Acct[y] o + F`, and `Dr Exp[biaya_bank_admin] F` only when a fee was captured; row 4: `Dr Acct[z] o`, `Cr Rcv[d] o`; row 4a: a `pending_review` draft for a debtor who never marked, using the cash account for "Terima tunai" or the account last used to pay that creditor, otherwise only a Review Inbox task.
  - Rejecting a marked settlement reverses the row 3 entry.
  - Keys `settlement.marked:<settlement>:1:<user>` and `settlement.confirmed:<settlement>:1:<user>`.
  - Property test: random mark, reject and confirm sequences keep every draft balanced and the reconciliation check of T-P5-003 holding.
- **Verify:** `pnpm turbo run test --filter=@finly/domain`
- **Notes:** ADR-008.

### T-P5-046 · "Tandai sudah bayar" and creditor rejection (M)

- **Slice:** S-P5-06
- **Spec:** F4 participant actions ("Tandai sudah bayar (optional proof screenshot ...)"), "After marking as paid, the status stays 'Menunggu konfirmasi' until the payer confirms or an auto-match confirms it."; F8 row 3; API `markPaid`, `rejectSettlement`
- **Depends on:** T-P5-044, T-P5-045
- **Status:** todo
- **Goal:** A debtor records their payment and the creditor can say it did not arrive, with both ledgers kept right.
- **Acceptance:**
  - `POST /v1/obligations/{obligationId}/settlements` (debtor) with method, payment method and the details version the debtor saw, own source account, optional paid time, proof and fee creates a `marked` settlement, moves the obligation to `marked_paid` and posts row 3 in one transaction.
  - A details version changed within 72 hours must have been acknowledged (`409 payment_method_changed`).
  - `destination_snapshot_enc` is stored under the creditor's key with `destination_last4`; the settlement DTO shows only bank name and last 4 digits.
  - `POST /v1/settlements/{settlementId}/reject` (creditor) cancels it with `rejected_by_creditor`, reverses row 3 and returns the obligation to `open`.
  - Marking never confirms by itself (M-032); bill status follows DATA_MODEL 3.9.
  - `settlement.updated` and `obligation.updated` hints and `settlement` notifications with neutral push; `db:seed` covers marked and rejected settlements.
- **Verify:** Contract gate; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; `pnpm turbo run test:scrub`
- **Notes:** M-029, M-032, M-063.

### T-P5-047 · "Konfirmasi diterima" and "Terima tunai" (M)

- **Slice:** S-P5-06
- **Spec:** F4 payer actions ("Konfirmasi diterima, Terima tunai"); F8 rows "Payment received"; DATA_MODEL 5.2 rows 4 and 4a; API `confirmReceived`
- **Depends on:** T-P5-046
- **Status:** todo
- **Goal:** The creditor confirms a transfer or records cash, and the bill settles when every obligation is done.
- **Acceptance:**
  - `POST /v1/obligations/{obligationId}/confirm-received` (creditor) with an own receiving account confirms the marked settlement, or creates a confirmed settlement with `marked_by` set to the creditor, and posts row 4; `method: cash` is "Terima tunai" into the creditor's cash account.
  - When the debtor never marked, row 4a posts a `pending_review` entry for the debtor, or only a Review Inbox task when no account can be suggested.
  - The obligation becomes `confirmed`; the bill becomes `settled` with `settled_at` when all obligations are terminal.
  - The analytics event `bill_settled` carries only a bounded days-to-settle bucket (§1 "median time from bill published to fully settled, share of bills settled within 7 days").
  - T-P5-011's suite now also runs random mark, reject, confirm and cash sequences.
- **Verify:** Contract gate; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; `pnpm turbo run test --filter=@finly/backend`; `pnpm turbo run test:scrub`
- **Notes:** ADR-047, M-065. The captured credit path is T-P5-070.

### T-P5-048 · Transfer-proof screenshot with OCR pre-fill (S)

- **Slice:** S-P5-06
- **Spec:** F4 ("Tandai sudah bayar (optional proof screenshot; OCR pre-fills amount, time and reference)"); API `/v1/attachments/{attachmentId}/text-extraction`
- **Depends on:** T-P5-046, S-P3-04
- **Status:** todo
- **Goal:** A debtor attaches a proof screenshot whose text pre-fills the mark-paid form.
- **Acceptance:**
  - `settlement_proof` attachments pass the upload allowlist; text extraction (flag `ml.ocr`, fixture mock locally) returns amount, time and reference validated by zod as proposals only.
  - The debtor reviews and submits; nothing is marked automatically (M-032).
  - Both parties see the proof through short-lived signed URLs issued after authorization.
- **Verify:** `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; `pnpm turbo run test --filter=@finly/worker`
- **Notes:** M-027, M-049. Real OCR waits for GAP-004; the mock serves.

### T-P5-049 · "Buka Flip" and opening apps on Android and iOS (S)

- **Slice:** S-P5-06
- **Spec:** F5 Level 1 ("'Buka Flip' (opens Flip if installed, otherwise its store page; verify the official way to open it on each platform)"), other methods (e-wallet "open the app if installed"; bank transfer "app chooser on Android"); ADR-037
- **Depends on:** T-P5-043, S-P2-01
- **Status:** todo
- **Goal:** Open Flip, e-wallet apps or store pages only through verified identifiers, never through guessed schemes.
- **Acceptance:**
  - Android: `getLaunchIntentForPackage("id.flip")` with `id.flip` in `<queries>` (facts flip-android-package, android-open-installed-app); when absent, `https://play.google.com/store/apps/details?id=id.flip` opened as `ACTION_VIEW` with `setPackage("com.android.vending")`; never `market://details`.
  - iOS: always `https://apps.apple.com/app/id1439301290` (fact flip-ios-appstore-id; GAP-029 option B until Flip answers); no `canOpenURL`, `flip://` or flip.id paths (fact flip-deeplink).
  - E-wallets open by launch intent on Android only for packages confirmed in VERIFIED_FACTS (pkg-gopay, pkg-ovo, pkg-dana, pkg-shopeepay, pkg-linkaja), declared in `<queries>`; on iOS no wallet app is opened because no scheme or App Store id is verified, so the sheet offers copy only.
  - Generic bank transfer offers the Android app chooser, opened only on tap.
  - "Buka Flip" is a neutral text button without the Flip logo (GAP-031 option B).
  - `check:android-manifest` passes with no `QUERY_ALL_PACKAGES` (M-072).
- **Verify:** `pnpm --filter @finly/mobile check:android-manifest`; `pnpm --filter @finly/mobile test:android`; `pnpm --filter @finly/mobile test:ios`; `eas build --profile development --platform android`
- **Notes:** M-053. Per ARCHITECTURE 2.2 the Android launch intent lives in the `notification-capture` module. `<queries>` entries come from the compiled package list of ADR-062 (M-036), so this task adds no package outside VERIFIED_FACTS.

### T-P5-050 · Mobile pay sheet (M)

- **Slice:** S-P5-06
- **Spec:** F4 participant view; F5 Level 1 ("a pay sheet showing bank, account number, holder name and the exact amount, each copyable with one tap (the amount is copied as plain digits), a three-step guide the first time"), other methods (QRIS "show it full screen for scanning from another phone, or save it to the gallery"); ADR-037
- **Depends on:** T-P5-044, T-P5-049, T-P5-039
- **Status:** todo
- **Goal:** On mobile the debtor goes from "Kamu perlu bayar" to a finished transfer in the fewest taps.
- **Acceptance:**
  - A large amount and recipient ("Bayar Rp 44.275 ke Andi"), masked methods, and reveal after step-up on a FLAG_SECURE screen; "Rekening pembayar berubah" must be acknowledged before any copy.
  - One-tap copy of bank, account number, holder name and amount; the amount copies as plain digits equal to the obligation; copies happen only on tap and are cleared after a timeout if the clipboard still holds them; sensitive marking is used only where a platform API is confirmed on device (unverified).
  - A three-step guide on first use; providers and targets from `/v1/config`.
  - QRIS: the original image full screen or saved to the gallery (library chosen here, unverified), never modified; the limit warning when `exceedsQrisLimit`; a possible QRIS TUNTAS off-us fee shown as the sender's own cost, never part of the obligation (fact qris-tuntas).
  - Amounts respect "Mode privasi"; screen-reader labels; `id` and `en` copy.
- **Verify:** `pnpm turbo run test --filter=@finly/mobile`; `pnpm --filter @finly/mobile test:e2e`
- **Notes:** M-055, M-056, M-067, M-069.

### T-P5-051 · Mobile settlement actions (M)

- **Slice:** S-P5-06
- **Spec:** F5 Level 1 ("When the user returns to the app, ask 'Sudah transfer?' to mark it paid."); F4 actions "Tandai sudah bayar", "Konfirmasi diterima", "Terima tunai"
- **Depends on:** T-P5-047, T-P5-048, T-P5-050
- **Status:** todo
- **Goal:** On mobile both sides close the loop: the debtor marks paid and the creditor confirms or records cash.
- **Acceptance:**
  - Returning to the app after a handoff asks "Sudah transfer?"; yes opens "Tandai sudah bayar" with the last-used source account, the method, an optional proof screenshot with OCR pre-fill, and a fee field.
  - The status then shows "Menunggu konfirmasi".
  - The creditor sees "Konfirmasi diterima" with a receiving-account choice, "Terima tunai", and a reject action whose copy goes to the `id` catalog for product review.
  - The debtor's row 4a entries appear in the Review Inbox; offline actions queue in the outbox.
- **Verify:** `pnpm turbo run test --filter=@finly/mobile`; `pnpm --filter @finly/mobile test:e2e`
- **Notes:** M-032.

### T-P5-052 · Web pay sheet and settlement actions (M)

- **Slice:** S-P5-06
- **Spec:** F4 participant and payer actions; F5 Level 1 and other methods
- **Depends on:** T-P5-044, T-P5-047, T-P5-048, T-P5-040
- **Status:** todo
- **Goal:** The pay sheet and settlement actions on the web.
- **Acceptance:**
  - Amount and recipient, masked methods, reveal after PIN step-up, acknowledgement before copy, copy buttons with the amount as plain digits.
  - Flip store links: the Play https URL and the App Store link (ADR-037); QRIS image shown unmodified; limit warning.
  - "Tandai sudah bayar" with proof upload, "Konfirmasi diterima", "Terima tunai" and reject.
  - Keyboard operable; screen-reader labels; `id` and `en` copy.
- **Verify:** `pnpm turbo run test --filter=@finly/web`; `pnpm --filter @finly/web test:e2e`
- **Notes:** M-056, M-090.

### T-P5-053 · Level 1 device E2E with and without Flip (S)

- **Slice:** S-P5-06
- **Spec:** F5 acceptance "Level 1 works on iOS and Android with and without Flip installed, and the copied amount equals the obligation exactly."
- **Depends on:** T-P5-051
- **Status:** todo
- **Goal:** Prove the F5 acceptance criterion on real devices.
- **Acceptance:**
  - Android with Flip installed opens Flip; without it opens the Play listing; iOS opens the App Store page in both cases.
  - The test reads the clipboard after "copy amount" and compares it with the obligation's `amountDigits`.
  - A provider switched off in Unleash disappears from the sheet on the next config fetch.
- **Verify:** `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/mobile test:android`; `pnpm --filter @finly/mobile test:ios`
- **Notes:** Run on physical devices for the checkpoint.

### T-P5-054 · Debtor withdraws their own mark (S)

- **Slice:** S-P5-06
- **Spec:** F4 participant view; DATA_MODEL 3.9 (engineering addition); API `withdrawSettlement`
- **Depends on:** T-P5-046
- **Status:** blocked (GAP-053)
- **Goal:** Let a debtor undo a mistaken mark only if product keeps this transition.
- **Acceptance:**
  - Under GAP-053 option A: `POST /v1/settlements/{settlementId}/withdraw` (debtor, while `marked`) cancels with `withdrawn_by_debtor`, reverses row 3 and returns the status to "Belum bayar"; mobile and web show the action.
  - Under option B: the route and transition are removed from API.md and DATA_MODEL 3.9, and the debtor is pointed to "Ajukan koreksi".
- **Verify:** `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; `pnpm --filter @finly/db test:invariants`
- **Notes:** None.

### T-P5-103 · Level 2 Flip pre-fill and opening Flip on iOS (S)

- **Slice:** S-P5-06
- **Spec:** F5 Level 2 ("only when Flip provides documented parameters"; "An official deep link with bank code, account number, amount and note pre-filled, falling back to Level 1"); F5 Level 1 ("verify the official way to open it on each platform"); §0.5; ADR-037; fact flip-deeplink
- **Depends on:** T-P5-043, T-P5-049, T-P5-050
- **Status:** blocked (GAP-029)
- **Goal:** Pre-fill a Flip transfer, or open Flip on iOS, only through a link Flip documents in writing.
- **Acceptance:**
  - Under GAP-029 option A with Flip's written documentation: it is added to VERIFIED_FACTS and cited in an ADR-037 amendment. A `flip_level2` `PaymentHandoffProvider` behind a new default-off flag (added to API 1.12) builds the link on the device from the obligation and the method revealed after step-up (T-P5-037) only, with the amount equal to the obligation; any failure falls back to the Level 1 sheet.
  - If Flip also permits its universal links for opening the app, iOS "Buka Flip" uses them and ADR-037's iOS rule is amended; otherwise iOS keeps the App Store link (option B).
  - If Flip documents neither, nothing is built and the task closes with the answer recorded.
  - Device E2E with and without Flip on Android and iOS; `check:android-manifest` passes.
- **Verify:** `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/mobile test:android`; `pnpm --filter @finly/mobile test:ios`; `pnpm --filter @finly/mobile check:android-manifest`
- **Notes:** M-053. No guessed scheme or path ships (§0.5, fact flip-deeplink).

---

## S-P5-07 Payer and participant views, nudges, Traktir and disputes

### T-P5-055 · Role projection and the Beranda Piutang and Utang cards (M)

- **Slice:** S-P5-07
- **Spec:** F4 Roles per bill ("One person can hold several roles, and the UI follows that person's role on that bill."); F4 payer header ("total paid, amount collected, amount remaining and a progress bar"); F4 Everywhere ("Beranda shows two separate cards: Piutang (owed to you) and Utang (you owe), each with a total and a count."); F7 "Sudah keluar"
- **Depends on:** T-P5-047, T-P5-008
- **Status:** todo
- **Goal:** The API tells each viewer which role they hold on a bill and serves the numbers each view needs.
- **Acceptance:**
  - `getBill` returns `viewerRoles` and, for payers, total paid, collected (confirmed settlements), remaining (non-terminal obligations) and progress, computed on the server; definitions are added to API.md `BillDetail`.
  - Obligation statuses map to "Belum bayar", "Menunggu konfirmasi", "Lunas", "Ada koreksi" and "Ditraktir"; a participant who left the circle with open balances shows as "Sudah keluar".
  - `GET /v1/obligations/summary` and `GET /v1/home` return Piutang and Utang totals and counts per currency from non-terminal obligations (reading recorded in T-P5-008).
- **Verify:** Contract gate; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`
- **Notes:** ARCHITECTURE 4.4.

### T-P5-056 · Mobile: "Kamu yang bayar", "Kamu perlu bayar" and Beranda cards (M)

- **Slice:** S-P5-07
- **Spec:** F4 payer view, participant view and Everywhere ("Payer and participant screens differ in header, primary action and role label, not only in color.")
- **Depends on:** T-P5-055, T-P5-051, T-P5-013
- **Status:** todo
- **Goal:** On mobile, payers and participants get different screens for the same bill.
- **Acceptance:**
  - "Kamu yang bayar": header with total paid, collected, remaining and a progress bar; one row per person with status.
  - "Kamu perlu bayar": large amount and recipient, optional due date, item breakdown, receipt image, granted methods masked until tapped, primary action to the pay sheet.
  - The two differ in header, primary action and role label, which the screen reader announces; a person who is payer on one bill and participant on another sees each bill in its role.
  - Beranda shows separate Piutang and Utang cards with a total and a count; amounts respect "Mode privasi".
- **Verify:** `pnpm turbo run test --filter=@finly/mobile`; `pnpm --filter @finly/mobile test:e2e`
- **Notes:** Per-person actions are wired in T-P5-063 and T-P5-105.

### T-P5-057 · Web: payer and participant views and Beranda cards (M)

- **Slice:** S-P5-07
- **Spec:** F4 payer view, participant view and Everywhere
- **Depends on:** T-P5-055, T-P5-052, T-P5-014
- **Status:** todo
- **Goal:** The same role-specific screens and Beranda cards on the web.
- **Acceptance:**
  - Same content and differences as T-P5-056, responsive from 360 px, keyboard operable, with screen-reader role labels.
  - Beranda Piutang and Utang cards with totals and counts.
- **Verify:** `pnpm turbo run test --filter=@finly/web`; `pnpm --filter @finly/web test:e2e`
- **Notes:** None.

### T-P5-058 · "Ingatkan" nudges (S)

- **Slice:** S-P5-07
- **Spec:** F4 payer actions ("Ingatkan (a nudge, at most once per 12 hours per obligation)"); API `nudgeDebtor`; DATA_MODEL `obligation_nudges`
- **Depends on:** T-P5-008, S-P4-03
- **Status:** todo
- **Goal:** A creditor can nudge a debtor, but never more than F4 allows.
- **Acceptance:**
  - `obligation_nudges` table; `POST /v1/obligations/{obligationId}/nudges` (creditor, non-terminal obligation) inserts a nudge only if none exists in the last 12 hours, checked under a row lock on the obligation; otherwise `429 rate_limited` with `Retry-After`; `Nudge.nextAllowedAt` is returned.
  - A per-recipient daily cap from remote config applies.
  - The notification (category `reminder`) sends neutral push text and is deferred out of 21:00 to 08:00 in the debtor's timezone.
  - Fake-clock tests at 11 h 59 min and 12 h 1 min; `test:scrub` for the template.
- **Verify:** DB gate; Contract gate; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; `pnpm turbo run test:scrub`
- **Notes:** M-057, ADR-011.

### T-P5-059 · Circle reminder schedule with quiet hours (M)

- **Slice:** S-P5-07
- **Spec:** F4 Everywhere ("Reminder schedule per circle (default: day 1, 3 and 7), with quiet hours from 21:00 to 08:00 local time."); F7 settings (reminder schedule); DATA_MODEL `reminders`
- **Depends on:** T-P5-058, S-P0-03, S-P0-07
- **Status:** todo
- **Goal:** Debtors on circle bills get scheduled reminders that never arrive at night and never twice.
- **Acceptance:**
  - `reminders` table (DATA_MODEL 3.7) with kind `obligation_schedule`; the columns for the P6 kinds are added without their FKs, which P6 adds.
  - On publish of a circle bill, reminders are scheduled for each user debtor at the circle's `reminder_schedule_days` offsets from the publish date, moved out of 21:00 to 08:00 in the debtor's timezone (ADR-011).
  - `reminders-send` runs as a BullMQ Job Scheduler per supported timezone; the unique key prevents duplicates on retries; reminders are cancelled when the obligation becomes terminal or is superseded.
  - Guests get no reminders (delivery is GAP-017).
  - Fake-clock tests in Asia/Jakarta, Asia/Makassar and Asia/Jayapura, including a reminder due at 21:30 local that is sent at 08:00.
- **Verify:** DB gate; `pnpm turbo run test --filter=@finly/worker --filter=@finly/domain`; `pnpm --filter @finly/api test:integration`; `pnpm turbo run test:scrub`
- **Notes:** M-057. Anchoring the offsets on the publish date is an engineering reading of F4, recorded in the PR.

### T-P5-060 · "Traktir" on bill obligations (M)

- **Slice:** S-P5-07
- **Spec:** F4 payer action "Traktir (forgive)"; F8 rows "Payer forgives (Traktir)" ("credit the original expense (memo 'Ditraktir Andi')"); DATA_MODEL 5.2 rows 5 and 6 and "Forgiveness by obligation kind"
- **Depends on:** T-P5-047
- **Status:** todo
- **Goal:** A creditor forgives an obligation, and both ledgers record it as F8 describes.
- **Acceptance:**
  - `POST /v1/obligations/{obligationId}/forgive` (creditor, from `open` or `disputed`) posts in one transaction row 5 for the creditor (`Dr Exp[sosial_traktiran] o`, `Cr Rcv[d] o`, dated at forgiveness) and row 6 for the debtor (`Dr Pay[p] o`, `Cr Exp[c'] o` on the account currently holding the share, kind `adjustment`, memo with the payer's display name, dated to the bill).
  - `bill_adjustment` obligations use their own creditor and debtor, including refunds from payer to participant; a guest debtor gets row 5 only.
  - A `simplified` obligation returns `409 invalid_state`.
  - Status "Ditraktir"; notification with neutral push; `db:seed` covers a forgiven obligation.
  - Property test: the reconciliation check holds after every forgive path (DATA_MODEL section 4), and the simplified refusal is asserted.
- **Verify:** Contract gate; `pnpm turbo run test --filter=@finly/domain --filter=@finly/backend`; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`
- **Notes:** Provisional on GAP-049 option A (dating) and GAP-066 option A (scope), both applied in DATA_MODEL; T-P5-066 confirms them.

### T-P5-061 · "Ajukan koreksi" disputes (M)

- **Slice:** S-P5-07
- **Spec:** F4 participant action "Ajukan koreksi (dispute a line with a comment)"; F4 status "Ada koreksi"; DATA_MODEL `disputes`, 3.9 Obligation; API `raiseDispute`, `resolveDispute`, `withdrawDispute`, `listDisputes`
- **Depends on:** T-P5-047, T-P5-009
- **Status:** todo
- **Goal:** A participant questions a line or their share, and the creator resolves it.
- **Acceptance:**
  - `disputes` table; raising one on a line or share with a bounded comment moves the obligation to `disputed` and keeps its prior status.
  - The creator resolves by restoring the prior status, or by accepting as received through the T-P5-047 confirmation path; the raiser can withdraw; edits resolve disputes through a new version (T-P5-075).
  - The creator is notified; `bill.updated` and `obligation.updated` hints; comments render as plain text everywhere (M-048).
  - `test:authz` rows; `test:invariants` for the dispute transitions.
- **Verify:** DB gate; Contract gate; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`
- **Notes:** None.

### T-P5-062 · Receiving methods per bill and "Minta info pembayaran" (S)

- **Slice:** S-P5-07
- **Spec:** F4 payer view ("The payer chooses which receiving methods participants see for this bill: methods already granted to the circle, or a one-off grant for this bill only."); F6 ("If no granted method remains on an open bill, participants see 'Minta info pembayaran', which messages the payer."); ADR-061
- **Depends on:** T-P5-036, T-P5-044, S-P4-02
- **Status:** todo
- **Goal:** Payers pick what each bill shows, and participants can ask when nothing is left.
- **Acceptance:**
  - `PUT /v1/bills/{billId}/receiving-methods` (payer or creditor on the bill) writes `bill` grants; a change that widens visibility requires a reauth grant and no `payment_methods` lock; the response is masked; `bill.updated` is emitted.
  - `POST /v1/obligations/{obligationId}/payment-info-requests` (debtor, when the pay sheet has `hasNoMethod`) sends a `payment_request` message holding ids only to the creditor, with a rate limit.
  - `test:authz` rows for both routes, including widening without step-up.
- **Verify:** Contract gate; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`
- **Notes:** M-009, M-019.

### T-P5-063 · Mobile: "Ingatkan", "Traktir" and "Ubah bagian" (S)

- **Slice:** S-P5-07
- **Spec:** F4 payer actions ("Ingatkan (a nudge, at most once per 12 hours per obligation)", "Traktir (forgive)", "Ubah bagian")
- **Depends on:** T-P5-056, T-P5-058, T-P5-060
- **Status:** todo
- **Goal:** The payer's per-person actions in "Kamu yang bayar" work on mobile.
- **Acceptance:**
  - Per-person "Ingatkan", disabled with the next allowed time from `Nudge.nextAllowedAt`; a `429 rate_limited` shows the same time.
  - "Traktir" with a confirmation that names the person and amount; the row then shows "Ditraktir"; a `409 invalid_state` on a simplified obligation is explained.
  - "Ubah bagian" on each row, hidden until T-P5-078 connects it to the edit flow.
  - Offline actions queue in the outbox; screen-reader labels; `id` and `en` copy.
- **Verify:** `pnpm turbo run test --filter=@finly/mobile`; `pnpm --filter @finly/mobile test:e2e`
- **Notes:** Disputes, receiving methods and "Minta info pembayaran" are T-P5-105.

### T-P5-064 · Web: "Ingatkan", "Traktir" and "Ubah bagian" (S)

- **Slice:** S-P5-07
- **Spec:** F4 payer actions ("Ingatkan", "Traktir", "Ubah bagian")
- **Depends on:** T-P5-057, T-P5-058, T-P5-060
- **Status:** todo
- **Goal:** The payer's per-person actions in "Kamu yang bayar" work on the web.
- **Acceptance:**
  - Per-person "Ingatkan", disabled with the next allowed time from `Nudge.nextAllowedAt`; a `429 rate_limited` shows the same time.
  - "Traktir" with a confirmation dialog that names the person and amount; the row then shows "Ditraktir"; a `409 invalid_state` on a simplified obligation is explained.
  - "Ubah bagian" on each row, hidden until T-P5-079 connects it to the edit flow.
  - Keyboard operable, including the dialogs; screen-reader labels; `id` and `en` copy.
- **Verify:** `pnpm turbo run test --filter=@finly/web`; `pnpm --filter @finly/web test:e2e`
- **Notes:** Disputes, receiving methods and "Minta info pembayaran" are T-P5-106.

### T-P5-065 · Close a bill and share the settlement summary (S)

- **Slice:** S-P5-07
- **Spec:** F4 payer view ("Close the bill when everything is settled and share a settlement summary."); API `closeBill`
- **Depends on:** T-P5-055
- **Status:** todo
- **Goal:** The payer or creator closes a fully settled bill and can share a summary.
- **Acceptance:**
  - `POST /v1/bills/{billId}/close` (creator or payer) succeeds only when every obligation is terminal, otherwise `409 invalid_state`; it sets `closed_at` and writes a `closed` bill event.
  - Mobile and web share a summary through the system share sheet or a copy action; it never contains account numbers or balances.
  - The summary's content beyond F4's wording is not specified: the engineering default shows the bill title and each person's status, and this task adds a MISSING REQUIREMENT to `docs/OPEN_QUESTIONS.md` asking whether amounts may appear.
- **Verify:** Contract gate; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`
- **Notes:** §1 "Social without shame".

### T-P5-066 · Confirm Traktir dating and scope (S)

- **Slice:** S-P5-07
- **Spec:** F8 Traktir rows; F7 "Simplify debts"; F16 scope line
- **Depends on:** T-P5-060
- **Status:** blocked (GAP-049, GAP-066)
- **Goal:** Replace the provisional Traktir defaults with product's answers.
- **Acceptance:**
  - GAP-049: with option A, the provisional markers are removed; with option B, row 6 is dated to the forgiveness day and DATA_MODEL 5.2 and the tests change together.
  - GAP-066: with option A, the refusal stays; with B or C, forgiving `simplified` obligations posts the chosen debtor-side line (income "Hadiah" or a system account) with property tests.
- **Verify:** `pnpm turbo run test --filter=@finly/domain --filter=@finly/backend`; `pnpm --filter @finly/api test:integration`
- **Notes:** Personal-debt forgiveness stays in S-P7-05.

### T-P5-105 · Mobile: disputes, receiving methods and "Minta info pembayaran" (M)

- **Slice:** S-P5-07
- **Spec:** F4 participant action "Ajukan koreksi (dispute a line with a comment)"; F4 payer view (receiving methods per bill); F6 ("If no granted method remains on an open bill, participants see 'Minta info pembayaran', which messages the payer.")
- **Depends on:** T-P5-056, T-P5-061, T-P5-062
- **Status:** todo
- **Goal:** Disputes and the per-bill receiving methods work on mobile.
- **Acceptance:**
  - "Ajukan koreksi" on a line or on the viewer's share with a bounded comment; the obligation shows "Ada koreksi"; the creator resolves and the raiser withdraws. Comments render as plain text (M-048).
  - The payer's receiving-methods chooser per bill lists methods already granted to the circle and offers a one-off grant for this bill; widening asks for biometric or PIN step-up first, and `423 security_locked` is explained with its end time.
  - "Minta info pembayaran" appears on the pay sheet when `hasNoMethod` is true and sends the request once; `429 rate_limited` is explained.
  - Screen-reader labels; `id` and `en` copy.
- **Verify:** `pnpm turbo run test --filter=@finly/mobile`; `pnpm --filter @finly/mobile test:e2e`
- **Notes:** M-009, M-048.

### T-P5-106 · Web: disputes, receiving methods and "Minta info pembayaran" (M)

- **Slice:** S-P5-07
- **Spec:** F4 participant action "Ajukan koreksi"; F4 payer view (receiving methods per bill); F6 "Minta info pembayaran"
- **Depends on:** T-P5-057, T-P5-061, T-P5-062, T-P5-040
- **Status:** todo
- **Goal:** Disputes and the per-bill receiving methods work on the web.
- **Acceptance:**
  - "Ajukan koreksi" on a line or on the viewer's share with a bounded comment; the obligation shows "Ada koreksi"; the creator resolves and the raiser withdraws. Comments render as plain text (M-048).
  - The payer's receiving-methods chooser per bill lists methods already granted to the circle and offers a one-off grant for this bill; widening opens the PIN step-up dialog first (API 1.3), and `423 security_locked` is explained with its end time.
  - "Minta info pembayaran" appears on the pay sheet when `hasNoMethod` is true and sends the request once; `429 rate_limited` is explained.
  - Keyboard operable, including the step-up dialog; screen-reader labels; `id` and `en` copy.
- **Verify:** `pnpm turbo run test --filter=@finly/web`; `pnpm --filter @finly/web test:e2e`
- **Notes:** M-009, M-048, M-090.

---

## S-P5-08 Capture linking inside bills

### T-P5-067 · The payer's captured debit links to the bill payment (M)

- **Slice:** S-P5-08
- **Spec:** F1.7 ("Split-bill link: a debit close in time and amount to a bill the user paid attaches to that bill as the payer's payment (F8)"); F8 Rules ("the payer's debit for the restaurant links to the bill payment"); DATA_MODEL 5.2 row 11
- **Depends on:** T-P5-006, S-P2-04, S-P2-05, S-P3-02
- **Status:** todo
- **Goal:** A captured restaurant debit becomes provenance for the bill payment, never a second expense.
- **Acceptance:**
  - `capture-enrich` gains the split-bill link step in F1.7 order (after fee lines, before settlement match): a debit on the payer's mapped account whose principal truncated to whole rupiah equals the payer's amount, within a remote-config time window, becomes a linking suggestion shown with its provenance.
  - Confirming it adds `capture_links` with `link_kind = 'matched'` and sets the candidate to `linked`; if the payer entry was waiting, the capture supplies the account and row 1 posts crediting the exact captured principal (DATA_MODEL 5.1).
  - Unlinking returns the candidate to `pending_review`.
  - Integration tests with synthetic `demo_bank` notifications.
- **Verify:** `pnpm turbo run test --filter=@finly/worker --filter=@finly/backend`; `pnpm --filter @finly/api test:integration`
- **Notes:** M-032 (suggestions confirmed with a tap), ADR-027.

### T-P5-068 · Converting an earlier captured expense into the bill payment (M)

- **Slice:** S-P5-08
- **Spec:** F8 Rules ("If the payer's debit was captured and posted as a normal expense before the bill existed, creating the bill converts that entry (reverse and repost) instead of duplicating it."); DATA_MODEL 5.2 row 12
- **Depends on:** T-P5-067, T-P5-007
- **Status:** todo
- **Goal:** An expense posted before its bill existed is converted, not duplicated.
- **Acceptance:**
  - After publish, a matching posted expense of the payer produces a conversion suggestion; confirming it reuses the T-P5-007 conversion (reversal, row 1 on the same account with the exact principal, fee line repeated) and adds `capture_links` with `link_kind = 'converted'`.
  - A published bill whose payer entry already posted from another account is never converted twice; the suggestion explains the conflict instead.
  - Property test: spending and the paying account move exactly once in every order of capture, confirmation and publish.
- **Verify:** `pnpm turbo run test --filter=@finly/backend`; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/db test:invariants`
- **Notes:** ADR-007, ADR-008.

### T-P5-069 · Participants' transfers link to settlements (M)

- **Slice:** S-P5-08
- **Spec:** F8 Rules ("each participant's transfer links to their settlement"); DATA_MODEL 5.2 rows 3, 11 and 12
- **Depends on:** T-P5-046, S-P2-04
- **Status:** todo
- **Goal:** A participant's captured transfer to the payer settles their share without appearing as spending.
- **Acceptance:**
  - An outgoing transfer equal to an obligation owed to the payer (plus a detected fee) links to the row 3 entry when the settlement is marked, or becomes a "Tandai sudah bayar" suggestion that pre-fills source account and fee.
  - A transfer already posted as an expense before marking is converted into row 3 by reversal and repost.
  - Tests with synthetic captures in both orders.
- **Verify:** `pnpm turbo run test --filter=@finly/worker --filter=@finly/backend`; `pnpm --filter @finly/api test:integration`
- **Notes:** M-032.

### T-P5-070 · Settlement match and the auto-match suggestion (M)

- **Slice:** S-P5-08
- **Spec:** F1.7 ("Settlement match: an incoming credit whose counterparty name fuzzy-matches a debtor and whose amount equals an open obligation produces the suggestion"); F4 payer view ("Sepertinya Budi sudah transfer Rp 44.275 ke BCA kamu. Konfirmasi?"); F8 Rules ("the payer's incoming credits link to settlements and are never counted as income")
- **Depends on:** T-P5-047, S-P2-04
- **Status:** todo
- **Goal:** A captured incoming transfer from a debtor becomes a one-tap confirmation, never income.
- **Acceptance:**
  - `capture-enrich` matches an incoming credit on the payer's mapped account to an obligation of exactly that amount whose debtor's name fuzzy-matches the captured counterparty; several matches ask the payer to pick one.
  - The suggestion uses the F4 banner text; confirming posts row 4 through the T-P5-047 path with `confirmed_via = 'auto_match'` and a `capture_links` row.
  - A credit already posted as income is converted into row 4 by reversal and repost.
  - Name matching runs in memory in the worker; no name reaches logs, traces or analytics (`test:scrub`).
- **Verify:** `pnpm turbo run test --filter=@finly/worker --filter=@finly/backend`; `pnpm --filter @finly/api test:integration`; `pnpm turbo run test:scrub`
- **Notes:** GAP-065 default A (a suggestion the payer confirms); M-032, M-064.

### T-P5-071 · Mobile and web suggestion cards and the auto-match banner (M)

- **Slice:** S-P5-08
- **Spec:** F4 payer view auto-match banner; F1.8 Review Inbox
- **Depends on:** T-P5-068, T-P5-069, T-P5-070, T-P5-056, T-P5-057
- **Status:** todo
- **Goal:** Users see and act on bill-link, conversion and settlement suggestions on both clients.
- **Acceptance:**
  - Review Inbox cards for the three suggestion kinds with provenance ("Dari notifikasi ...") and confirm, dismiss and unlink.
  - The payer view shows the auto-match banner on the matching row.
  - Screen-reader labels; `id` and `en` copy.
- **Verify:** `pnpm turbo run test --filter=@finly/mobile --filter=@finly/web`; `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`
- **Notes:** None.

### T-P5-072 · No duplicate spending or income with capture enabled (S)

- **Slice:** S-P5-08
- **Spec:** F8 acceptance "with capture enabled no duplicate spending or income appears for the bill payment or the settlements"
- **Depends on:** T-P5-068, T-P5-069, T-P5-070
- **Status:** todo
- **Goal:** Prove the capture half of the F8 acceptance criterion.
- **Acceptance:**
  - Integration test with synthetic `demo_bank` notifications and email fixtures (deduped across channels, S-P3-02) for the payer's debit, a participant's transfer and the payer's incoming credit, in every arrival order relative to publish, mark and confirm.
  - Assertions: each user's category spending equals their own share (plus `D` and `r` for the payer); income is unchanged; each account moves once per real transfer.
- **Verify:** `pnpm --filter @finly/api test:integration`; `pnpm turbo run test --filter=@finly/backend`
- **Notes:** The worked-example half stays in T-P5-021.

### T-P5-073 · Confirm whether an auto-match may confirm on its own (S)

- **Slice:** S-P5-08
- **Spec:** F1.7; F4 ("until the payer confirms or an auto-match confirms it")
- **Depends on:** T-P5-070
- **Status:** blocked (GAP-065)
- **Goal:** Apply product's answer on automatic confirmation.
- **Acceptance:**
  - Option A: the provisional marker is removed and F4's wording is recorded as meaning the accepted suggestion.
  - Option B or C: strict automatic confirmation (already marked, exact amount, verified source) with a notice and undo for the payer, per-user opt-in under C, with tests; M-032 and ARCHITECTURE 4.4 are updated.
- **Verify:** `pnpm --filter @finly/api test:integration`
- **Notes:** None.

---

## S-P5-09 Edits after publishing, declines and voids

### T-P5-074 · Edit postings (F8 row 7) in the domain (M)

- **Slice:** S-P5-09
- **Spec:** F3 step 9 ("Edits after publishing create a new version, recalculate, notify the people affected, and create adjustment obligations when someone already paid a different amount."); F8 row "Bill edited" ("Adjusting entries for the differences only"); DATA_MODEL 5.2 row 7
- **Depends on:** T-P5-003, T-P5-045, T-P5-060
- **Status:** todo
- **Goal:** Pure functions compute exactly the adjustments and obligation changes an edit needs.
- **Acceptance:**
  - Per user, the bill posting vector before and after is diffed; one `adjustment` entry posts the non-zero differences, and no entry posts when nothing changed.
  - `open` obligations are cancelled as `superseded` and reissued; `marked_paid`, `confirmed` and `forgiven` ones keep their amount and a `bill_adjustment` obligation carries the difference, with refund lines using `Pay[d]` for the payer and `Rcv[p]` for the participant.
  - Added users get row 1 or row 2 entries; a change of time or currency reverses and reposts every user's bill entries; adjustments target the account that currently holds a recategorized share.
  - Property tests over random edit sequences: every draft balances and the reconciliation check holds.
- **Verify:** `pnpm turbo run test --filter=@finly/domain`
- **Notes:** ADR-008, I-5.

### T-P5-075 · Publishing a new version (M)

- **Slice:** S-P5-09
- **Spec:** F3 step 9; F4 "Ubah bagian"; API `publishBillEdit`, `listBillVersions`, `getBillVersion`
- **Depends on:** T-P5-074, T-P5-061
- **Status:** todo
- **Goal:** The creator edits a published bill and everyone's books and obligations follow.
- **Acceptance:**
  - `POST /v1/bills/{billId}/versions` (creator, `If-Match`, reason required) recomputes, writes a `bill_versions` row, applies T-P5-074 in one transaction and moves the bill as DATA_MODEL 3.9 allows (for example `settled` back to `settling`).
  - Only people whose share, obligation or participation changed are notified ("Ada perubahan pada tagihan"); open disputes resolved by the edit record `resolved_in_version_no`.
  - Version list and snapshot reads for bill viewers.
  - T-P5-011's suite now also runs random edits.
- **Verify:** Contract gate; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; `pnpm turbo run test --filter=@finly/backend`
- **Notes:** ADR-017, M-031.

### T-P5-076 · "Bukan tagihanku" (S)

- **Slice:** S-P5-09
- **Spec:** F8 Rules ("Declining a bill ('Bukan tagihanku') voids their entries after the creator is notified."); DATA_MODEL 5.2 row 9; API `declineBill`
- **Depends on:** T-P5-005, T-P5-009
- **Status:** todo
- **Goal:** A participant declines a bill that is not theirs, and the payer's books show the share waiting for reallocation.
- **Acceptance:**
  - `POST /v1/bills/{billId}/decline` (participant with an `open` obligation) writes the creator's notification first, then reverses the participant's row 2 and row 7 entries and cancels their obligation as `declined` in the same transaction.
  - The payer's receivable for that share stays until the creator publishes a new version; the reconciliation check reports it as awaiting reallocation, and the creator's view shows it.
  - `test:authz` rows.
- **Verify:** Contract gate; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`
- **Notes:** Provisional on GAP-051 option A (DATA_MODEL); T-P5-080 confirms it.

### T-P5-077 · Voiding a bill (M)

- **Slice:** S-P5-09
- **Spec:** F8 row "Bill voided" ("Everyone: Reversing entries"); DATA_MODEL 5.2 row 8; API `voidBill`
- **Depends on:** T-P5-047, T-P5-060
- **Status:** todo
- **Goal:** The creator voids a bill and every ledger returns to the truth, including money that already moved.
- **Acceptance:**
  - `POST /v1/bills/{billId}/void` (creator, `If-Match`, reason) reverses every counted bill-linked entry (rows 1, 2, 5, 6, 7, 10 and reclassifications) and keeps settlement entries.
  - `open` and `disputed` obligations are cancelled as `voided`; for `marked_paid` and `confirmed` ones a refund `bill_adjustment` obligation runs from creditor to debtor, with a reclassification on each side.
  - Each payer whose publish entry counted gets one entry keeping the merchant payment as their own expense, linked to the same captures.
  - Everyone is notified; `db:seed` covers a voided bill; T-P5-011's suite now also voids at random points.
- **Verify:** Contract gate; `pnpm turbo run test --filter=@finly/domain --filter=@finly/backend`; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/db test:invariants`
- **Notes:** Provisional on GAP-050 option A (DATA_MODEL); T-P5-080 confirms it.

### T-P5-078 · Mobile: "Ubah bagian", versions, decline and void (M)

- **Slice:** S-P5-09
- **Spec:** F3 step 9; F4 "Ubah bagian"; F8 "Bukan tagihanku"
- **Depends on:** T-P5-075, T-P5-076, T-P5-077, T-P5-056
- **Status:** todo
- **Goal:** Mobile users edit, decline and void bills and see what changed.
- **Acceptance:**
  - Edit after publishing reuses the editors with a required reason and a preview of changed shares; "Ubah bagian" opens it on one person's row.
  - Version history with snapshots; affected participants see what changed.
  - "Bukan tagihanku" with an optional comment and confirmation; void with a reason and a confirmation that explains refund obligations.
  - Screen-reader labels; `id` and `en` copy.
- **Verify:** `pnpm turbo run test --filter=@finly/mobile`; `pnpm --filter @finly/mobile test:e2e`
- **Notes:** None.

### T-P5-079 · Web: edits, versions, decline and void (S)

- **Slice:** S-P5-09
- **Spec:** F3 step 9; F8 "Bukan tagihanku"
- **Depends on:** T-P5-075, T-P5-076, T-P5-077, T-P5-057
- **Status:** todo
- **Goal:** The same actions on the web.
- **Acceptance:**
  - Same behaviour as T-P5-078, keyboard operable.
- **Verify:** `pnpm turbo run test --filter=@finly/web`; `pnpm --filter @finly/web test:e2e`
- **Notes:** None.

### T-P5-080 · Confirm void and decline rules (S)

- **Slice:** S-P5-09
- **Spec:** F8 "Bill voided"; F8 "Bukan tagihanku"
- **Depends on:** T-P5-076, T-P5-077
- **Status:** blocked (GAP-050, GAP-051)
- **Goal:** Replace the provisional void and decline behaviour with product's answers.
- **Acceptance:**
  - GAP-050: with option A the provisional markers are removed; with option B, voiding returns `409 invalid_state` once any obligation is marked, confirmed or forgiven, and the UI points to editing.
  - GAP-051: with option A the waiting share stays; with option B a new version reallocates the share among the remaining participants automatically and notifies them.
  - DATA_MODEL 5.2 rows 8 and 9 and their tests change in the same PR.
- **Verify:** `pnpm turbo run test --filter=@finly/domain --filter=@finly/backend`; `pnpm --filter @finly/api test:integration`
- **Notes:** None.

---

## S-P5-10 Multi-payer bills

### T-P5-081 · Multi-payer obligations and postings (F8 row 10) (M)

- **Slice:** S-P5-10
- **Spec:** F3 step 5 ("Several payers are allowed."); F8 Rules ("Multi-payer bills post each payer's actual payment; obligations come from the settlement plan (Section 7)."); ADR-034; DATA_MODEL 5.2 row 10
- **Depends on:** T-P5-006, T-P5-047, S-P0-04
- **Status:** todo
- **Goal:** Bills with several payers publish correct obligations and entries under the provisional ADR-034 plan.
- **Acceptance:**
  - Drafts take several payers whose amounts sum to the total (`422 payers_mismatch` otherwise); guests cannot pay.
  - Obligations come from the nets `N_u = A_u − S_u − D_u` settled within the bill with the ADR-035 algorithm; `D_u` is split over payers in proportion to what they paid (DATA_MODEL 5.1).
  - Each payer's entry posts `Dr Exp[c]`, `Cr Acct[x_p] P_p`, `Dr Rcv[q]` per obligation they are owed and `Cr Pay[q]` per obligation they owe, and waits for their own paying account (T-P5-006); non-payers post `Dr Exp[c]` and `Cr Pay[q]`.
  - Property tests: nets sum to zero, every entry balances, obligations reconcile; settlement and Traktir work per obligation; T-P5-011's suite now generates multi-payer bills.
  - `db:seed` includes a DEMO multi-payer bill.
- **Verify:** Contract gate; `pnpm turbo run test --filter=@finly/domain --filter=@finly/backend`; `pnpm --filter @finly/api test:integration`
- **Notes:** ADR-034 and the `D` rule are provisional (GAP-003, GAP-002).

### T-P5-082 · Mobile and web payers editor (M)

- **Slice:** S-P5-10
- **Spec:** F3 step 5 ("Who paid the merchant and how much (default: me, the full amount), and optionally from which of their accounts.")
- **Depends on:** T-P5-081, T-P5-018, T-P5-020
- **Status:** todo
- **Goal:** Creators enter several payers on both clients.
- **Acceptance:**
  - Default "me, the full amount"; add payers from the participants with amounts that must sum to the total, shown live; the creator picks only their own paying account.
  - Other payers are asked for their account through "Pilih akun pembayaran" after publish.
  - Screen-reader labels; `id` and `en` copy.
- **Verify:** `pnpm turbo run test --filter=@finly/mobile --filter=@finly/web`; `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`
- **Notes:** None.

### T-P5-083 · §7 multi-payer settlement plan tests (S)

- **Slice:** S-P5-10
- **Spec:** F8 Rules ("obligations come from the settlement plan (Section 7)")
- **Depends on:** T-P5-081
- **Status:** blocked (GAP-003)
- **Goal:** Confirm or replace ADR-034 once the §7 plan is known.
- **Acceptance:**
  - Under GAP-003 option A: §7's plan is encoded as golden tests; if it differs from ADR-034, only the obligation generator changes, and the treatment of bills already published is decided with product and recorded in ADR-034.
  - Under option B: ADR-034 becomes Accepted. Under option C: multi-payer publishing is put behind a default-off flag.
- **Verify:** `pnpm turbo run test --filter=@finly/domain --filter=@finly/backend`; `pnpm --filter @finly/api test:integration`
- **Notes:** None.

---

## S-P5-11 Circle balances, simplification and "Lunasi semua"

### T-P5-084 · Circle home data: activity, open bills and stats (S)

- **Slice:** S-P5-11
- **Spec:** F7 Circle home ("activity feed (bills, settlements, messages), open bills, balances ..., chat, members, simple stats (spent together this month, most visited places) and settings"); API `listCircleActivity`, `getCircleStats`
- **Depends on:** T-P5-008, S-P4-04
- **Status:** todo
- **Goal:** Circle members get the data the circle home needs in few, small requests.
- **Acceptance:**
  - `GET /v1/circles/{circleId}/activity` pages bills, settlements and messages in one fixed order.
  - `GET /v1/circles/{circleId}/stats` returns the sum of non-void bill totals for the month in the viewer's timezone and the most frequent merchants.
  - Open bills come from `listBills` with the circle filter; members who left see only what they are party to.
  - `test:authz` rows.
- **Verify:** Contract gate; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`
- **Notes:** None.

### T-P5-085 · Applying a debt simplification (M)

- **Slice:** S-P5-11
- **Spec:** F7 ("Simplify debts (optional per circle) minimizes the number of transfers across open obligations, always with a before-and-after preview. Each member's net position never changes."); F7 acceptance "simplification preserves every member's net amount (property test)"; ADR-035; DATA_MODEL 5.3
- **Depends on:** T-P5-008, T-P5-060, S-P0-04
- **Status:** todo
- **Goal:** Admins of circles that enable it replace open obligations with fewer transfers, and every ledger follows without touching income or spending.
- **Acceptance:**
  - `debt_simplifications` table (append-only) with a trigger that re-checks net preservation.
  - `GET /v1/circles/{circleId}/simplification-preview` (any member) computes the ADR-035 plan over `open` obligations per currency and returns before, after and a preview hash.
  - `POST /v1/circles/{circleId}/simplifications` (owner or admin, only when `is_simplify_debts_enabled`, `If-Match` on the circle) returns `409 preview_stale` when the hash no longer matches, cancels the originals as `simplified`, creates `simplified` obligations and posts one `reclassification` per member moving receivable and payable balances between counterparties; guests' obligations are left out.
  - `circle.updated` and `obligation.updated` hints; members are notified.
  - Backend property test on random circles: every member's net is unchanged, transfers are at most n−1, entries balance, reconciliation holds, and circle balances equal the non-terminal obligations.
- **Verify:** DB gate; Contract gate; `pnpm turbo run test --filter=@finly/domain --filter=@finly/backend`; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`
- **Notes:** Rights follow GAP-059 default A (API 5.2 note e). Traktir on the result is refused (T-P5-060).

### T-P5-086 · "Lunasi semua" plan (S)

- **Slice:** S-P5-11
- **Spec:** F7 ("'Lunasi semua' proposes one transfer per pair after simplification."); API `getSettleAllPlan`
- **Depends on:** T-P5-085, T-P5-044
- **Status:** todo
- **Goal:** A member sees one transfer per creditor and pays each through the pay sheet.
- **Acceptance:**
  - `GET /v1/circles/{circleId}/settle-all-plan` returns the caller's transfers per creditor with their obligation ids, based on the simplified obligations when a simplification was applied, and on the preview otherwise.
  - Each transfer opens the pay sheet of its obligations; marking stays per obligation.
- **Verify:** Contract gate; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`
- **Notes:** None.

### T-P5-087 · Mobile circle home, balances, simplification and "Lunasi semua" (M)

- **Slice:** S-P5-11
- **Spec:** F7 Circle home, Simplify debts, "Lunasi semua", "Sudah keluar"
- **Depends on:** T-P5-084, T-P5-085, T-P5-086, T-P5-056
- **Status:** todo
- **Goal:** Mobile circle members see where the circle stands and settle up.
- **Acceptance:**
  - Circle home with activity, open bills, per-member balances, who owes whom, stats, chat and members; members who left show "Sudah keluar" on bills with open balances.
  - Admins turn simplification on in settings; everyone sees the before-and-after preview; admins apply or cancel it.
  - "Lunasi semua" lists one transfer per creditor with links to pay sheets.
  - Amounts respect "Mode privasi"; screen-reader table view of balances; `id` and `en` copy.
- **Verify:** `pnpm turbo run test --filter=@finly/mobile`; `pnpm --filter @finly/mobile test:e2e`
- **Notes:** None.

### T-P5-088 · Web circle home, balances, simplification and "Lunasi semua" (M)

- **Slice:** S-P5-11
- **Spec:** F7 Circle home, Simplify debts, "Lunasi semua"
- **Depends on:** T-P5-084, T-P5-085, T-P5-086, T-P5-057
- **Status:** todo
- **Goal:** The same circle home on the web.
- **Acceptance:**
  - Same content as T-P5-087, keyboard operable, responsive from 360 px.
- **Verify:** `pnpm turbo run test --filter=@finly/web`; `pnpm --filter @finly/web test:e2e`
- **Notes:** None.

---

## S-P5-12 Guest participants and the guest page

### T-P5-089 · Guest participants and guest links (M)

- **Slice:** S-P5-12
- **Spec:** F3 step 4 ("add guests by name, with an optional phone number, for people without the app (F21)"); F21 scope line; ADR-043; API `createGuestLink`, `listGuestLinks`, `revokeGuestLink`
- **Depends on:** T-P5-015, T-P5-005
- **Status:** todo
- **Goal:** Creators add guests to bills and give each one a revocable link.
- **Acceptance:**
  - Drafts accept guest participants by name; the payer's ledger holds `Rcv[guest counterparty]` for them (DATA_MODEL 5.1).
  - The optional guest phone is behind the new flag `bills.guest_phone` (default off) until GAP-017 names its purpose and notice, and is stored encrypted when on (§1 "Collect the minimum"; recorded as an ADR-043 amendment).
  - `guest_access_tokens` table (definer access only); the creator creates a 256-bit random token stored as SHA-256 and gets once a link on the configured web host with the token in the URL fragment; lists show no tokens; revocation makes later guest requests return 404.
  - `expires_at` comes from a remote-config lifetime whose value is GAP-017's; until then links are also revoked when the bill becomes `settled` or `void` (GAP-017 option B's rule), and the placeholder is recorded as provisional in ADR-043.
  - `test:authz` rows for each route.
- **Verify:** DB gate; Contract gate; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`
- **Notes:** M-025, ADR-005. Links work on the dev domain; the production domain waits for GAP-044.

### T-P5-090 · Guest API: bill view and reveal (M)

- **Slice:** S-P5-12
- **Spec:** F6 ("the guest page"); F6 acceptance (no unmasked details "from any ... guest page" without a grant); API 2.3.7 `getGuestBill`, `revealGuestPaymentMethod`, `markPaidAsGuest`; API 5.2 note f
- **Depends on:** T-P5-089, T-P5-037, T-P5-043
- **Status:** todo
- **Goal:** A guest token reads only that guest's share and the methods granted to that bill.
- **Acceptance:**
  - Guest credentials (own audience, Authorization header) are accepted only on `/v1/guest/*` (M-015); reads go through `guest_bill_view(token)` with `app.guest_participant_id` set.
  - `GET /v1/guest/bill` returns `GuestBillView`: this guest's share, breakdown and items, the recipient's display name only, the obligation amount and `amountDigits`, masked methods with a live `bill` grant, handoffs and the link expiry; no receipt image and no other participant's name or amount.
  - `POST /v1/guest/bill/payment-methods/{methodId}/reveal` works only for `bill`-granted methods and needs `acknowledgedDetailsVersion` when the method changed within 72 hours; audited with ids only; `no-store`.
  - `POST /v1/guest/bill/settlements` is reserved behind `bills.guest_mark_paid` (off) and returns `403 feature_disabled`.
  - Rate limits `guest` (per token and per IP) with failed lookups counted per IP; bad, expired and revoked tokens get a uniform 404.
  - `test:authz` guest rows: another participant's token, another bill, a method without a `bill` grant, expired and revoked tokens.
- **Verify:** DB gate; Contract gate; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`
- **Notes:** M-019, M-025, M-089 (guest 404 bursts alert). Guest actions are S-P7-07.

### T-P5-091 · Web guest page (M)

- **Slice:** S-P5-12
- **Spec:** F21 scope line; F4 guest role; ARCHITECTURE 4.16 guest bill link; ADR-043
- **Depends on:** T-P5-090, S-P0-08
- **Status:** todo
- **Goal:** A guest without the app opens the link on a phone browser and can pay.
- **Acceptance:**
  - The page reads the token from the fragment, removes it from the address bar and sends it only in the Authorization header.
  - Served with `noindex`, `Referrer-Policy: no-referrer` and `no-store`; the service worker never caches it.
  - Shows amount and recipient, the breakdown, masked methods, reveal and copy (amount as plain digits), QRIS images unmodified, and Flip store links (the Play https URL and the App Store link).
  - All text renders as plain text; usable at 360 px on slow networks; `id` by default with `en`.
- **Verify:** `pnpm turbo run test --filter=@finly/web`; `pnpm --filter @finly/web test:e2e`
- **Notes:** M-025, M-048, M-090.

### T-P5-092 · Mobile and web: add guests and share guest links (S)

- **Slice:** S-P5-12
- **Spec:** F3 step 4; F21 scope line
- **Depends on:** T-P5-089, T-P5-017, T-P5-019
- **Status:** todo
- **Goal:** Creators add guests and send each one their link.
- **Acceptance:**
  - The participant picker adds a guest by name; the phone field appears only when `bills.guest_phone` is on.
  - After publish, the creator shares each guest's link through the system share sheet (web: copy link), and can revoke and reissue it.
  - Screen-reader labels; `id` and `en` copy.
- **Verify:** `pnpm turbo run test --filter=@finly/mobile --filter=@finly/web`; `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`
- **Notes:** Other delivery channels are GAP-017.

### T-P5-093 · Confirm guest link lifetime, delivery, phone notice and domain (S)

- **Slice:** S-P5-12
- **Spec:** F21 scope line; §4 Deep links
- **Depends on:** T-P5-089
- **Status:** blocked (GAP-017, GAP-044)
- **Goal:** Replace the provisional guest-link defaults with product's answers and the production domain.
- **Acceptance:**
  - GAP-017: the lifetime value, delivery channels, any check before reveal (option C), whether the receipt image is shown, and the phone purpose and notice are applied; `bills.guest_phone` is turned on only with that notice.
  - GAP-044: guest links use the production web domain.
  - ADR-043, API.md and THREAT_MODEL abuse case 4 are updated in the same PR.
- **Verify:** `pnpm --filter @finly/api test:authz`; `pnpm --filter @finly/web test:e2e`
- **Notes:** Guest actions beyond viewing are S-P7-07.

---

## S-P5-13 F6 authorization matrix and role E2E

### T-P5-094 · The F6 authorization matrix for every P5 surface (M)

- **Slice:** S-P5-13
- **Spec:** F6 acceptance "an authorization matrix test proves that people without a grant never receive unmasked details from any endpoint, realtime event, push payload, export or guest page."; THREAT_MODEL 8.1; API 5
- **Depends on:** T-P5-010, T-P5-011, T-P5-022, T-P5-025, T-P5-035, T-P5-037, T-P5-044, T-P5-046, T-P5-047, T-P5-048, T-P5-058, T-P5-059, T-P5-060, T-P5-061, T-P5-062, T-P5-065, T-P5-072, T-P5-075, T-P5-076, T-P5-077, T-P5-081, T-P5-084, T-P5-085, T-P5-086, T-P5-090, T-P5-101
- **Status:** todo
- **Goal:** Complete `test:authz` so every P5 surface is proven against every viewer in THREAT_MODEL 8.1.
- **Acceptance:**
  - Rows for every bill, obligation, settlement, payment-method, receipt, circle-home, circle-balance and guest route, the `bill` abuse-report target and co-participant profiles (T-P5-101), and `GET /v1/sync/changes` on the new entities (masked methods only, API 5.3); the events `bill.updated`, `obligation.updated`, `settlement.updated`, `payment_method.updated`, `receipt_extraction.updated` and `circle.updated`; the `bill`, `settlement` and `reminder` push templates; and the `bill` room join.
  - Viewers: owner; grantee through `all_friends`, `circle`, `user` and `bill`; circle member without a grant; member who left; friend; stranger; blocked user; just-revoked grantee; no recent authentication; under a SecurityLock; pending device; guest with the right token, another participant's token, expired and revoked tokens; each staff role; user token on `/admin/v1`.
  - No response, event, push payload or `bill_card`/`payment_request` message for an unauthorized viewer contains a revealed-schema field, an account number, a holder name or another user's amounts.
  - Export kinds: none exists in P5; the completeness check fails when P6 or P7 adds one without rows.
  - The completeness check passes with no route, event, template or guest route missing a row (M-017).
- **Verify:** `pnpm --filter @finly/api test:authz`; `pnpm --filter @finly/db test:rls`; `pnpm turbo run test:scrub`
- **Notes:** M-017, M-019, M-023, M-025, M-063; THREAT_MODEL 8.8 (full F6 matrix is the P5 gate).

### T-P5-095 · Full bill-lifecycle property suite and seed coverage (S)

- **Slice:** S-P5-13
- **Spec:** F7 acceptance (balances and nets, property test); F8 Rules; F10 acceptance; DATA_MODEL section 4 and 7.2
- **Depends on:** T-P5-011, T-P5-026, T-P5-036, T-P5-061, T-P5-072, T-P5-075, T-P5-076, T-P5-077, T-P5-081, T-P5-085, T-P5-089
- **Status:** todo
- **Goal:** One suite that runs every bill path in random order against the real database, and a check that the seed shows every state.
- **Acceptance:**
  - Random worlds with single- and multi-payer bills, guests, accepted differences and captured payments with sen run publish, paying-account choice, mark, reject, confirm, cash, Traktir, dispute, edit, decline, void and simplification in random order.
  - Assertions: I-1 to I-8 hold; the reconciliation check holds apart from the known transients; circle balances equal non-terminal obligations; simplification preserves nets; aggregates equal lines; each user's spending equals their own shares.
  - A seed test asserts that DEMO data covers every bill, obligation and settlement status, a multi-payer bill, a guest with a link, a simplification, a receipt extraction and payment methods of each enabled kind with grants.
- **Verify:** `pnpm turbo run test --filter=@finly/backend`; `pnpm --filter @finly/db test:invariants`; `pnpm --filter @finly/db db:seed`
- **Notes:** M-028, M-031.

### T-P5-096 · Mobile E2E: payer, participant and mixed role (M)

- **Slice:** S-P5-13
- **Spec:** F4 acceptance "E2E tests cover a payer, a participant, a person who is the payer on one bill and a participant on another, and a guest."
- **Depends on:** T-P5-051, T-P5-063, T-P5-071, T-P5-078, T-P5-082, T-P5-087, T-P5-092, T-P5-105
- **Status:** todo
- **Goal:** Prove the F4 roles end to end on Android and iOS.
- **Acceptance:**
  - Payer: publishes an itemized bill, sees "Kamu yang bayar", nudges, confirms a transfer, records cash and forgives one share.
  - Participant: sees "Kamu perlu bayar", "kenapa segini?" and the pay sheet, copies the amount, marks paid and sees "Menunggu konfirmasi" then "Lunas".
  - Mixed role: one DEMO user is payer on bill A and participant on bill B; each screen shows the right header, primary action and role label.
  - Runs on Android and iOS development builds.
- **Verify:** `pnpm --filter @finly/mobile test:e2e`; `eas build --profile development --platform android`; `eas build --profile development --platform ios`
- **Notes:** The guest scenario is on the web (T-P5-097).

### T-P5-097 · Web E2E: payer, participant, mixed role and guest viewing (M)

- **Slice:** S-P5-13
- **Spec:** F4 acceptance (as T-P5-096)
- **Depends on:** T-P5-052, T-P5-064, T-P5-079, T-P5-082, T-P5-088, T-P5-091, T-P5-092, T-P5-106
- **Status:** todo
- **Goal:** Prove the F4 roles, and guest viewing, on the web.
- **Acceptance:**
  - The payer, participant and mixed-role scenarios of T-P5-096 on the web.
  - Guest: opens the link, sees only their own share and the methods granted to that bill, reveals and copies the amount; another guest's share is never shown; a revoked link shows the not-found page.
- **Verify:** `pnpm --filter @finly/web test:e2e`
- **Notes:** Guest actions beyond viewing are T-P5-098.

### T-P5-098 · Guest scenario beyond viewing (S)

- **Slice:** S-P5-13
- **Spec:** F4 acceptance (guest); F21
- **Depends on:** T-P5-097
- **Status:** blocked (GAP-017)
- **Goal:** Extend the guest E2E and authorization rows to whatever guest actions GAP-017 allows.
- **Acceptance:**
  - Once GAP-017 is answered and S-P7-07 builds the actions, the guest scenario covers them (for example "Tandai sudah bayar") and `test:authz` rows are rewritten from "blocked" to the decided behaviour.
- **Verify:** `pnpm --filter @finly/web test:e2e`; `pnpm --filter @finly/api test:authz`
- **Notes:** None.

---

## Checkpoint

### T-P5-999 · Checkpoint (S)

- **Slice:** all P5 slices
- **Spec:** plan "Checkpoint P5"
- **Depends on:** T-P5-016, T-P5-023, T-P5-024, T-P5-029, T-P5-030, T-P5-053, T-P5-065, T-P5-071, T-P5-094, T-P5-095, T-P5-096, T-P5-097, T-P5-099, T-P5-100, T-P5-101, T-P5-102
- **Status:** todo
- **Goal:** Demonstrate and verify P5, record the result in `docs/PROGRESS.md`, and only then start P6.
- **Acceptance:**
  1. On Android and iOS, a DEMO user scans a receipt (mock extraction), splits it by item with service and PB1, publishes to a circle, and each participant sees their share, "kenapa segini?" and the pay sheet.
  2. Level 1 works on iOS and Android with and without Flip installed, and the copied amount equals the obligation exactly.
  3. Marking paid, confirming, "Terima tunai", "Traktir", an edit after publishing and a void each leave every ledger balanced and consistent with the obligations.
  4. Five concurrent claimers lose no updates.
  5. With capture enabled, the payer's debit and the settlements create no duplicate spending or income.
  6. Circle balances equal open obligations, and simplification preserves every net.
  7. A guest opens the guest page and sees only their own share and the methods granted to that bill.
  8. The §7 worked-example tests are still reported as blocked unless GAP-002 and GAP-003 are closed.
  - The blocked tasks (T-P5-021, 031, 041, 042, 054, 066, 073, 080, 083, 093, 098, 103, 104) are listed in `docs/PROGRESS.md` with their gap ids, and provisional defaults (GAP-049, GAP-050, GAP-051, GAP-052, GAP-058, GAP-065, GAP-066, GAP-017 link lifetime) are named as such.
  - `docs/PROGRESS.md` records the date, the commands run, their results and who approved the checkpoint (plan section 1).
- **Verify:**
  ```text
  pnpm verify
  pnpm turbo run test --filter=@finly/domain --filter=@finly/backend
  pnpm --filter @finly/db test:invariants
  pnpm --filter @finly/api test:authz
  pnpm --filter @finly/api test:integration
  pnpm turbo run test:scrub
  pnpm --filter @finly/mobile test:e2e
  pnpm --filter @finly/web test:e2e
  pnpm --filter @finly/db test:rls
  pnpm turbo run test --filter=@finly/worker
  pnpm --filter @finly/mobile check:android-manifest
  pnpm --filter @finly/mobile check:16kb
  ```
  The first eight commands are the plan's P5 verification; the last four cover the P5 changes to RLS, the worker and the Android build.
- **Notes:** Demonstration items 1, 2 and 4 run on physical devices.
