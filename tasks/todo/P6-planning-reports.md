# P6 tasks: planning, reports and insights

Status: Draft for approval (2026-09-28)

**Scope.** This file breaks phase P6 of [tasks/plan.md](../plan.md) into S and M tasks. It covers F12, F13 and F14 in full; from F2 the savings insights, the share composer, the monthly recap and circle challenges; F15 up to where the spec text stops ("reminders three days before, one day before and on the"); the F10 "Berulang" toggle; the F11 acceptance criterion for budgets and insights; the report CSV part of F18; and the Budget, Goal, GoalContribution, RecurringRule, Reminder and DataExportJob entities of §5. Missing text that blocks work: the rest of F15 (GAP-011), §12 and its reference phone (GAP-009), and the F18 export formats (GAP-014, built on option B meanwhile). Two product gaps have defaults applied: reimbursements (GAP-046 option A) and insight audience (GAP-057 option A). §7, §8, §11 and §17 are not needed by this phase. Writing these tasks raised five product questions, listed below as proposed gaps P6-Q1 to P6-Q5 until they are numbered in `docs/OPEN_QUESTIONS.md`.

## Phase goal

Users know whether they spent more or less than last month, plan with budgets, goals and recurring items, and share progress without exposing numbers. P6 starts after the P5 checkpoint is recorded in `docs/PROGRESS.md` and ends with T-P6-999, which demonstrates Checkpoint P6 of plan.md.

## Slices

| Slice | Title | Features | Depends on | Blocked by | Tasks | Unblocked now |
|---|---|---|---|---|---|---|
| S-P6-01 | Reports with drill-down and nightly verification | F14 reports, F14 acceptance (reconcile), ADR-010 | S-P5-01, S-P5-06 | none | T-P6-001 to T-P6-013 | all |
| S-P6-02 | Web tables and CSV export | F14 web tables and CSV export, F18 export (part), ADR-061 | S-P6-01 | none (columns per GAP-014 option B) | T-P6-014 to T-P6-016 | all |
| S-P6-03 | Budgets and "Aman dibelanjakan hari ini" | F12 | S-P6-01, S-P6-07, S-P5-07 | GAP-011 (recurring input) | T-P6-017 to T-P6-023 | T-P6-017 to T-P6-022 |
| S-P6-04 | Savings goals | F13 | S-P6-01 | none | T-P6-024 to T-P6-027 | all |
| S-P6-05 | Savings insights and the share composer | F2 savings insights, share composer, acceptance; M-061 | S-P6-01, S-P6-03, S-P6-04, S-P4-02 | GAP-046, GAP-057 (defaults applied), P6-Q1 | T-P6-028 to T-P6-036 | T-P6-028 to T-P6-033 |
| S-P6-06 | Monthly recap and circle challenges | F2 and F14 monthly recap, F2 circle challenges | S-P6-05, S-P4-03 | none (GAP-059 option A applied) | T-P6-037 to T-P6-043 | all |
| S-P6-07 | Recurring rules and reminders to the visible text | F15 (visible text), F10 "Berulang" toggle | S-P6-01, S-P4-03 | GAP-011 | T-P6-044 to T-P6-050 | T-P6-044 to T-P6-049 |
| S-P6-08 | Report performance on the reference phone | F14 acceptance (5,000 transactions under 1 s) | S-P6-01 | GAP-009 | T-P6-051, T-P6-052 | T-P6-051 |

## How to read

- Every task also meets the definition of done in plan.md section 2: `pnpm verify:affected`, the gates for everything it touches, one PR of about 300 changed lines, a justified dependency-register row for any new dependency, DEMO seed coverage, and updates to `docs/PROGRESS.md`, this file and `tasks/todo.md`. The Verification field lists only the task's own commands.
- **Schema gate** means `pnpm --filter @finly/db db:generate`, `pnpm --filter @finly/db db:check`, `pnpm --filter @finly/db db:migrate`, `pnpm --filter @finly/db test:rls` and `pnpm --filter @finly/db test:invariants`. **Contract gate** means `pnpm --filter @finly/api openapi:emit`, `pnpm --filter @finly/api openapi:validate` and `pnpm --filter @finly/api-client generate && git diff --exit-code packages/api-client`.
- Money is bigint minor units; IDR fixtures are in sen (ADR-007, pending GAP-020); planning amounts a user types are whole rupiah (DATA_MODEL 1.5); percentages are integer basis points (`*Bps`). No floating point anywhere.
- Local days, periods, schedules and quiet hours come from `profiles.timezone` through `packages/domain` (ADR-011). Time-dependent tests use a fake clock and cover Asia/Jakarta, Asia/Makassar and Asia/Jayapura.
- Every new route gets `test:authz` rows (M-017); every new push template gets `test:scrub` and `test:authz` rows and carries only the notification id, category and neutral text (ADR-041, M-063). A table that an earlier phase already created is extended, not recreated.
- UI tasks: copy in the `id` catalog with `en`; screen-reader labels; "Mode privasi" hides amounts until tapped (F9, M-013); money formatted `id-ID` ("Rp 1.250.000"); web from 360 px to 1440 px (§4); offline reads of what DATA_MODEL 6.2 caches. Only copy quoted from the spec or API 4.2 is fixed; other strings are drafts for product review.
- New flags fail closed (ADR-048, M-083): `reports.charts`, `insights.share_image_export`, `recurring.circle_bills`.
- "todo (X default)" means the task proceeds on that default; "blocked (GAP-NNN)" means it waits for the answer and is rewritten, and split again if it grows beyond M, when the answer arrives.

## Proposed gaps raised by these tasks

These are product decisions, so they need numbers in `docs/OPEN_QUESTIONS.md` (owner: product). Until answered, the named tasks apply the recommendation, except P6-Q1, whose task is blocked.

- **P6-Q1, MISSING REQUIREMENT: "streaks" in savings insights.** F2 lists streaks among the insight figures without defining them. Options: A. consecutive months in which spending was lower than the month before; B. consecutive weeks with at least one confirmed transaction; C. drop streaks from v1. Recommendation: A, because it measures F2's own promise and comes from aggregates. Blocks T-P6-034 only.
- **P6-Q2, MISSING REQUIREMENT: how budget rollover accumulates.** F12 offers "carry over the surplus" and "carry over the overspend" but does not say whether a carried amount carries on into later periods. Options: A. carry only the previous period's remainder, measured against its base amount; B. carry the previous period's remainder measured against its effective amount, so the "remaining" shown at period end is what moves forward, restarting when the amount, start day or rollover setting changes. Recommendation: B. Applied in T-P6-017 and T-P6-018.
- **P6-Q3, MISSING REQUIREMENT: inputs to "Aman dibelanjakan hari ini".** F12 subtracts "bills and recurring payments due before the period ends" from the "remaining budget". Split-bill shares and card purchases already count as spending when posted (F8), so subtracting them again counts them twice. Options: A. use the overall budget only; subtract only expense items not yet in the ledger (pending recurring expense occurrences due before the period ends); divide by the days left including today; round down to whole rupiah; without an overall budget, ask the user to create one; B. as A, and also subtract open Utang obligations due before the period ends (a cash view that counts those shares twice); C. as A, but without an overall budget use the sum of the category budgets. Recommendation: A. Applied in T-P6-020.
- **P6-Q4, MISSING REQUIREMENT: goal on-track status.** F13 asks for "the suggested monthly amount and an on-track status" without defining on track. Options: A. on track when progress is at least the target times the share of time elapsed between goal creation and the target date; B. on track when the last full month added at least the suggested monthly amount. Recommendation: A. Applied in T-P6-025.
- **P6-Q5, MISSING REQUIREMENT: circle challenge baseline.** F2 scores challenges "as percent improvement against each person's own baseline" without defining the baseline. Options: A. the same number of days immediately before the challenge starts, compared as average daily spending; B. the previous calendar month; C. the average of the last three complete months. Recommendation: A, which works for any challenge length. Applied in T-P6-041.

## Design changes this phase makes

Each change is recorded in the named document in the same PR as its task.

| Change | Task | Recorded in |
|---|---|---|
| Top merchants and tag filters read journal lines, because daily aggregates have no merchant or tag dimension; split-bill summary definitions | T-P6-006, T-P6-007 | ADR-010 amendment; DATA_MODEL section 4 |
| Chart libraries for mobile and web behind `ReportChart` wrappers | T-P6-011, T-P6-013 | New ADR; dependency register |
| Report CSV format (RFC 4180, formula neutralization, columns until GAP-014) | T-P6-014 | New ADR |
| `budgets.rollover_since_on` for the P6-Q2 default | T-P6-018 | DATA_MODEL 3.7 |
| `SafeToSpend.hasOverallBudget` for the P6-Q3 default | T-P6-020 | API 2.4 |
| `goals.progress_source` (`linked_balance` or `contributions`); reached milestones stay reached | T-P6-024, T-P6-025 | New ADR; DATA_MODEL 3.7 |
| On-device share image capture behind `ShareImageRenderer` | T-P6-031 | New ADR; dependency register |
| New queue `challenges-score`: the API cannot compute scores under the viewer's RLS context | T-P6-041 | ARCHITECTURE 1.3; ADR-019 amendment |
| Render-time harness for the F14 performance target | T-P6-051 | New ADR; `AGENTS.md` commands |
| T-P6-020 (S-P6-03) depends on T-P6-046 (S-P6-07), because the recurring input needs occurrences | T-P6-020 | This file |

## Order of the unblocked work

```mermaid
flowchart LR
  T001["T-P6-001 report math"] --> T002["T-P6-002 cash flow"] --> T003["T-P6-003 categories, MTD"]
  T002 --> T004["T-P6-004 trends"]
  T002 --> T005["T-P6-005 net worth"]
  T002 --> T007["T-P6-007 split-bill"]
  T003 --> T006["T-P6-006 merchants, tags"]
  T002 --> T008["T-P6-008 nightly verify"] --> T009["T-P6-009 repair"]
  T003 --> T011["T-P6-011 mobile reports"] --> T012["T-P6-012 more screens"] --> T051["T-P6-051 perf harness"]
  T003 --> T014["T-P6-014 CSV job"] --> T015["T-P6-015 download"] --> T016["T-P6-016 web export"]
  T001 --> T017["T-P6-017 budget math"] --> T018["T-P6-018 budgets API"] --> T019["T-P6-019 alerts"]
  T044["T-P6-044 schedule adapters"] --> T045["T-P6-045 rules API"] --> T046["T-P6-046 generate, remind"]
  T018 --> T020["T-P6-020 safe to spend"]
  T046 --> T020
  T005 --> T024["T-P6-024 goals"] --> T025["T-P6-025 on track"]
  T018 --> T028["T-P6-028 insights"]
  T025 --> T028 --> T029["T-P6-029 cards"] --> T030["T-P6-030 share to chat"]
  T029 --> T031["T-P6-031 share image"]
  T030 --> T032["T-P6-032 mobile composer"]
  T031 --> T032
  T028 --> T037["T-P6-037 recaps"]
  T040["T-P6-040 challenges"] --> T041["T-P6-041 scoring"]
```

## S-P6-01 Reports with drill-down and nightly verification

### T-P6-001 · Report definitions in the domain package (M)

- **Slice:** S-P6-01
- **Features:** F14 reports and filters; F2 spending exclusions; F12 pay-cycle periods; §5 Money; DATA_MODEL section 4 (spending and income definitions); ADR-006, ADR-010, ADR-011
- **Depends on:** S-P0-03, S-P1-02
- **Goal:** One pure definition of periods, spending, income, refunds, balances and percentages in `packages/domain`, shared by reports, budgets, insights, recaps and mobile.
- **Acceptance criteria:**
  - `resolveReportPeriods` returns inclusive local date ranges for calendar months, pay-cycle periods with any start day and the last-day fallback (F12), custom ranges, 6- and 12-month windows, and the month-to-date pair: this month through today against the same day range of the previous month, capped at that month's last day (F14).
  - Spending is debit minus credit on expense category accounts without system categories; income is credit minus debit on income accounts; refunds are the sum of `refund_credit_minor`. Asset-to-asset, receivable and payable movements never count as income or spending (DATA_MODEL section 4, F8).
  - Savings rate in bps only when income is above zero (F2); a change in bps is null when its base is zero; one rounding rule (half away from zero on bigint) is used everywhere.
  - Cumulative balance series and net-worth composition (assets including receivables, liabilities including payables) come from aggregate rows; amounts in different currencies are never added together (ADR-006).
  - Table-driven tests: a pay cycle starting on the 31st through February 2026 and February 2028; month-to-date on the 29th, 30th and 31st; local-midnight boundaries in the three timezones. Property tests: transfers and receivable or payable movements never change spending; per-account sums equal a naive sum of the rows.
- **Verification:** `pnpm turbo run test --filter=@finly/domain`
- **Status:** todo
- **Notes:** Money correctness: bigint through the ADR-006 wrapper only. Lint keeps the package free of I/O (ADR-004).

### T-P6-002 · Reporting service and the cash-flow report (M)

- **Slice:** S-P6-01
- **Features:** F14 cash flow and acceptance; F1 and F10 acceptance (top-ups, refunds); F8 rules; API 2.3.6 reports; ADR-010, ADR-012; M-018, M-022, M-077
- **Depends on:** T-P6-001, S-P1-07, S-P1-08, S-P5-06
- **Goal:** A `reporting` module in `packages/backend` reads `ledger_daily_aggregates` inside the RLS transaction, serves `GET /v1/reports/cash-flow`, and owns the random-ledger reconciliation test that every later report extends.
- **Acceptance criteria:**
  - `GET /v1/reports/cash-flow` accepts ReportFilter (calendar or `pay_cycle` with `startDay`, `fromOn` and `toOn`, `monthOn`, `months`, `accountId`, `categoryId`, `currency`) and returns income, spending and net per period, each with a `drillDown` TransactionFilter.
  - Property test for F14's criterion "reports reconcile with the ledger for randomly generated ledgers": ledgers built through the real posting code with expenses, income, transfers with fees, e-wallet top-ups, card purchases and repayments, refunds, reversals, adjustments, reclassifications, published and edited bills, settlements, Traktir, `pending_review` entries, entries near local midnight and a second currency. Every figure equals a naive recompute from counted `journal_lines`.
  - The same test asserts that an own-account top-up "never appears as spending in reports" (F1), that "a refund and its original purchase net to zero in category reports" (F10), that receivables and payables are never income or spending (F8), and that `pending_review` entries never count.
  - Drill-down integration test: `GET /v1/transactions` with a figure's `drillDown` returns entries whose counted lines on the figure's accounts sum exactly to the figure.
  - A range longer than the remote-config maximum returns `422 limit_exceeded`; unknown parameters return `422 validation_failed`; no error body echoes a value (M-022). A per-user rate limit applies (M-077).
  - `test:authz` rows: the owner only; staff tokens are refused (API 5.2 note a).
- **Verification:** `pnpm turbo run test --filter=@finly/domain --filter=@finly/backend`; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; contract gate; `pnpm turbo run test:scrub`
- **Status:** todo
- **Notes:** Reports read aggregates; drill-down reads lines (DATA_MODEL section 4). The ledger generator lives in a `packages/backend` test-utils module so T-P6-003 to T-P6-007, T-P6-018, T-P6-028 and T-P6-051 reuse it.

### T-P6-003 · Spending by category and month-to-date (M)

- **Slice:** S-P6-01
- **Features:** F14 spending by category with drill-down and month-to-date comparisons; F11 acceptance and system categories
- **Depends on:** T-P6-002
- **Goal:** Category spending with parent-to-child drill-down, and the fair month-to-date comparison.
- **Acceptance criteria:**
  - `GET /v1/reports/spending-by-category` returns total, refunds and, per category, amount, pct bps, `hasChildren` and `drillDown`; `parentCategoryId` returns that category's children; a parent's amount equals its own account plus its children.
  - `GET /v1/reports/month-to-date` returns `throughDayOfMonth`, current, previous, change and pct bps from the T-P6-001 month-to-date pair (F14).
  - System categories (Transfer antar akun, Utang & Piutang, Penyesuaian saldo) never appear; archived categories keep their history.
  - A recategorization changes both reports on the next request, with no job in between (F11: "recategorizing updates reports, budgets and insights immediately"; budgets in T-P6-018, insights in T-P6-028).
  - The T-P6-002 property and drill-down tests cover both endpoints.
- **Verification:** `pnpm turbo run test --filter=@finly/backend`; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; contract gate
- **Status:** todo

### T-P6-004 · Trends and savings-rate history (S)

- **Slice:** S-P6-01
- **Features:** F14 6- and 12-month trends and savings rate history; F2 savings rate
- **Depends on:** T-P6-002
- **Goal:** Month series for trends and for the savings rate.
- **Acceptance criteria:**
  - `GET /v1/reports/trends` with `months` 6 or 12 returns income and spending per local month with `drillDown`; pay-cycle periods are supported.
  - `GET /v1/reports/savings-rate` returns `savingsRateBps` per month, null when income is zero or less.
  - Both are in the T-P6-002 property test.
- **Verification:** `pnpm turbo run test --filter=@finly/backend`; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; contract gate
- **Status:** todo

### T-P6-005 · Account balances over time and net worth (M)

- **Slice:** S-P6-01
- **Features:** F14 account balances over time and net worth including receivables and payables; F8; F10 account types; ADR-009; DATA_MODEL section 4 (I-6)
- **Depends on:** T-P6-002
- **Goal:** Balance series per account and net worth, derived from counted lines through aggregates.
- **Acceptance criteria:**
  - `GET /v1/reports/account-balances` returns a sparse daily series per account (days with counted activity plus both range ends); every point equals the sum of counted lines on that account up to that local day (I-6).
  - `GET /v1/reports/net-worth` returns assets, liabilities, receivables, payables and net worth as of a date, with an optional series. Receivables and payables appear here and "never as income or spending" (F8).
  - Credit cards, paylater and loans are liabilities; `investment` accounts include their "Penyesuaian saldo" value changes; `emoney_card` is an asset (ADR-009); archived accounts keep their history.
  - The T-P6-002 property test covers both endpoints.
- **Verification:** `pnpm turbo run test --filter=@finly/backend`; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; contract gate
- **Status:** todo

### T-P6-006 · Top merchants and tag filters from journal lines (S)

- **Slice:** S-P6-01
- **Features:** F14 top merchants and tag filters; F11 tags (#bali2026); ADR-010
- **Depends on:** T-P6-003
- **Goal:** Serve the two report inputs that daily aggregates cannot.
- **Acceptance criteria:**
  - `GET /v1/reports/top-merchants` ranks merchants by spending in the period with a count and a `drillDown` on `merchantId`, reading counted lines through the `(owner_user_id, merchant_id)` index.
  - `tagId` works on every report by reading lines (API ReportFilter note). The property test shows tag-filtered figures equal the naive recompute, and equal the aggregate path when every entry carries the selected tag.
  - ADR-010 is amended to say that top merchants and tag filters read lines.
- **Verification:** `pnpm turbo run test --filter=@finly/backend`; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; contract gate
- **Status:** todo
- **Notes:** Their cost on a 5,000-transaction year is measured in T-P6-051.

### T-P6-007 · Split-bill summary (S)

- **Slice:** S-P6-01
- **Features:** F14 split-bill summary ("money fronted for friends, still owed to you, average days until friends pay back"); F4 Beranda Piutang; F8; DATA_MODEL 5.2
- **Depends on:** T-P6-002, S-P5-06
- **Goal:** The split-bill summary report from the user's own bill entries and obligations.
- **Acceptance criteria:**
  - Fronted: net receivable debits of the user's bill entries (DATA_MODEL 5.2 rows 1, 7 and 10) in the period, guests included.
  - Still owed: obligations with the user as creditor in `open`, `marked_paid` or `disputed` at the period end; for a period ending today it equals the Beranda Piutang total in the same currency (F4).
  - Average days: from publish to `confirmed_at` for obligations confirmed in the period, forgiven and cancelled excluded; absent when there are none.
  - The definitions go into the ADR-010 amendment; `drillDown` uses `type bill_share`.
  - Property test over generated bills with settlements, Traktir, edits and voids.
- **Verification:** `pnpm turbo run test --filter=@finly/backend`; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; contract gate
- **Status:** todo
- **Notes:** Reads obligations under the `party` policy only, so no amount from another user's books is used (M-017, M-018).

### T-P6-008 · Nightly aggregates-verify with the obligation check (M)

- **Slice:** S-P6-01
- **Features:** F14 "A nightly job verifies them against the ledger and alerts on any difference"; DATA_MODEL section 4 (I-7, obligations against ledgers); ADR-010, ADR-019; M-028, M-089
- **Depends on:** T-P6-002, S-P0-09, S-P1-02 (T-P1-027), S-P5-06
- **Goal:** Detect every night any drift between aggregates, lines and obligations, and alert.
- **Acceptance criteria:**
  - Uses `aggregate_verification_runs` as created by T-P1-027 (RLS `system` write, `staff` read). A column the nightly run needs that T-P1-027 left out (`mismatches` with ids only, `alerted_at`) is added by an additive migration, never a second table definition.
  - The `aggregates-verify` Job Scheduler runs nightly as `finly_worker` over users with entries counted since the last run plus a rolling sweep. It recomputes `debit_minor`, `credit_minor`, `refund_credit_minor` and `entry_count` per account and local day from counted lines, and writes a run whose `mismatches` hold ids only.
  - The same run performs the obligations-versus-ledgers check; the three known transient differences in DATA_MODEL section 4 are reported separately and not alerted.
  - Any other difference sets `mismatch`, emits an alert (a metric and a structured log with ids only) and sets `alerted_at` (M-089).
  - Tests: an aggregate row corrupted by the test as `finly_migrator` and an obligation without its receivable are both detected; the clean DEMO seed passes; a rerun over the same window gives the same result and no second alert.
- **Verification:** `pnpm turbo run test --filter=@finly/worker --filter=@finly/backend`; schema gate; `pnpm turbo run test:scrub`
- **Status:** todo
- **Notes:** Staging alert rules and runbooks come in P8 (S-P8-03).

### T-P6-009 · Operator repair and the rebuild race test (S)

- **Slice:** S-P6-01
- **Features:** ADR-010, ADR-011; DATA_MODEL section 4 (repair); M-085
- **Depends on:** T-P6-008, T-P1-027
- **Goal:** Operators have a repair path, and the `aggregates-rebuild` job from T-P1-027 stays exact under concurrent postings.
- **Acceptance criteria:**
  - The timezone-change path (outbox event, `aggregates-rebuild`, `timezone_change` run) is T-P1-027's and is not rebuilt here.
  - An operator command (planned `pnpm --filter @finly/worker job:aggregates-rebuild -- --user <id> --reason <text>`, recorded in `AGENTS.md`) starts the same job with trigger `manual` and writes an `audit_logs` row with the reason; it prints no amounts.
  - Test: a posting that races the rebuild is counted exactly once; after a rebuild, reports and the T-P6-008 nightly check agree.
  - Stored `monthly_recaps` are not rewritten.
- **Verification:** `pnpm turbo run test --filter=@finly/worker`; `pnpm --filter @finly/api test:integration`
- **Status:** todo

### T-P6-010 · Admin list of aggregate verification runs (S)

- **Slice:** S-P6-01
- **Features:** F20 at available depth; API `/admin/v1/aggregate-verification-runs`; ADR-051; M-015, M-084
- **Depends on:** T-P6-008, S-P2-03
- **Goal:** Staff with the `admin` role see nightly results without seeing money.
- **Acceptance criteria:**
  - `GET /admin/v1/aggregate-verification-runs` returns AggregateRunPage (ids, counts, status and times) to `admin` only; other staff roles, user tokens, and staff tokens on `/v1` are refused.
  - An admin page lists runs with a status filter; no amount is reachable from it.
  - Admin E2E with mock OIDC and MFA.
- **Verification:** `pnpm --filter @finly/api test:authz`; contract gate; `pnpm --filter @finly/admin test:e2e`
- **Status:** todo

### T-P6-011 · Chart choice and the first mobile report screens (M)

- **Slice:** S-P6-01
- **Features:** F14 "Mobile shows charts with a table view for screen readers", filters and drill-down; ARCHITECTURE 5.15; ADR-022; fact MOB-17; M-012, M-013
- **Depends on:** T-P6-003, S-P0-08, S-P1-07
- **Goal:** A Reports tab on mobile with cash flow, spending by category and month-to-date, each with a chart, a table view and drill-down.
- **Acceptance criteria:**
  - A spike picks the React Native chart library (unverified: not in VERIFIED_FACTS) on licence, size, maintenance, SDK 57 New Architecture support and accessibility; the choice is a new ADR and a dependency-register row, and screens use it only through a `ReportChart` wrapper.
  - Flag `reports.charts` (compiled default off): when off, or when a chart fails, the table view shows. The table view is always one tap away and is what screen readers get, with row and column labels.
  - Filters: month, pay cycle with a start day, custom range, accounts and categories. Tapping any figure opens the transaction list with its `drillDown`.
  - The last response per report and filter is kept in the SQLCipher cache through `@tanstack/react-query-persist-client` (fact MOB-17) and shown on a revisit or offline with its time; nothing financial goes into Zustand `persist` (M-012).
  - Mobile E2E on the DEMO seed: open Reports, switch to the table view, drill down from a category to its transactions.
- **Verification:** `pnpm turbo run test --filter=@finly/mobile`; `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/mobile check:android-manifest`; `pnpm --filter @finly/mobile check:16kb`
- **Status:** todo

### T-P6-012 · Remaining mobile report screens (M)

- **Slice:** S-P6-01
- **Features:** F14 trends, top merchants, account balances over time, net worth, savings rate history and split-bill summary
- **Depends on:** T-P6-011, T-P6-004, T-P6-005, T-P6-006, T-P6-007
- **Goal:** The other F14 reports on mobile with the same chart, table, filter, drill-down and cache rules.
- **Acceptance criteria:**
  - Screens for trends (6 and 12 months), top merchants, account balances over time, net worth with receivables and payables shown separately, savings-rate history (months without income show no rate) and the split-bill summary.
  - Every figure drills down and every chart has its table view.
  - E2E on the DEMO seed: net worth equals assets minus liabilities on the accounts screen; "still owed to you" equals the Beranda Piutang card.
- **Verification:** `pnpm turbo run test --filter=@finly/mobile`; `pnpm --filter @finly/mobile test:e2e`
- **Status:** todo

### T-P6-013 · Web reports with sortable tables (M)

- **Slice:** S-P6-01
- **Features:** F14 "web adds sortable tables"; F10 keyboard navigation; §4 apps/web; ADR-049; M-090
- **Depends on:** T-P6-004, T-P6-005, T-P6-006, T-P6-007, S-P0-08
- **Goal:** Every F14 report on the web with a chart and a sortable, keyboard-operable table.
- **Acceptance criteria:**
  - Each report page has a chart (web library chosen in the same kind of spike, unverified, added to the T-P6-011 ADR) and a table; `reports.charts` behaves as on mobile.
  - Tables sort by any column over the loaded rows (API 1.6 has no server-side sort), work from the keyboard and expose `aria-sort`.
  - Filters and drill-down work as on mobile.
  - Report responses are `no-store`, and the service worker caches only the app shell (M-090).
  - Web E2E with the automated accessibility check at 360 px and 1440 px.
- **Verification:** `pnpm turbo run test --filter=@finly/web`; `pnpm --filter @finly/web test:e2e`
- **Status:** todo

## S-P6-02 Web tables and CSV export

### T-P6-014 · Report CSV export: request, build and notify (M)

- **Slice:** S-P6-02
- **Features:** F14 CSV export; F18 export (part, GAP-014 option B); F9 re-authentication before exporting and the 24-hour lock; §5 DataExportJob; API 1.3, 2.3.6, 4.2, 5.3; ADR-019, ADR-053, ADR-061; M-009, M-011, M-027, M-077, M-085
- **Depends on:** T-P6-003, S-P1-04, S-P1-05, S-P4-03
- **Goal:** Export the transactions behind a report view as CSV through a DataExportJob.
- **Acceptance criteria:**
  - `POST /v1/data-exports` with `kind: report_csv` and a TransactionFilter returns `403 recent_auth_required` without a live grant, `423 security_locked` with `lockedUntil` under a `data_export` lock, and `202` otherwise; it stores `reauth_grant_id` and applies a per-user quota (`429 rate_limited`, M-077). F9 acceptance: "Sensitive actions fail at the API without a fresh re-authentication."
  - `exports-build` moves the job `requested` → `running` → `ready` or `failed` by compare-and-set, and writes a UTF-8 RFC 4180 CSV to the private exports bucket (SSE-KMS) as an `export_file` attachment. Columns follow the F10 list fields until GAP-014 defines formats: date, description, merchant, category, account name, type, signed amount as plain rupiah digits (with sen only when captured, ADR-007), currency and tags.
  - Cells that start with `=`, `+`, `-`, `@`, a tab or a carriage return are neutralized so spreadsheets never evaluate captured or typed text as formulas; tested with such descriptions.
  - The file never holds payment-method fields, account numbers or other users' data (API 5.3).
  - When ready: a `security` notification with the neutral text "Ada aktivitas baru di akunmu" (API 4.2), sent at once (GAP-061 option A); a `data_export_job.updated` hint; `audit_logs` rows with ids only for the request and for ready (M-085). Re-dispatching the outbox event produces one file.
  - `db:seed` adds a DEMO user with a ready report export.
- **Verification:** `pnpm --filter @finly/api test:integration`; `pnpm turbo run test --filter=@finly/worker`; schema gate; contract gate; `pnpm turbo run test:scrub`
- **Status:** todo
- **Notes:** The CSV writer is a small hand-written module in `packages/backend` (no new dependency, §0.7); the format is a new ADR. Where S-P1-05 left a guarded stub route or table, this task completes it. P7 adds `privacy_export` to the same path (S-P7-01). Exporting aggregated report rows rather than transactions would need a ReportFilter in DataExportCreate and belongs to GAP-014.

### T-P6-015 · Guarded download, expiry and the export authorization rows (S)

- **Slice:** S-P6-02
- **Features:** F6 acceptance; F9; ADR-061; THREAT_MODEL 8.1; DATA_MODEL 1.11; M-009, M-011, M-027
- **Depends on:** T-P6-014
- **Goal:** Only the owner, freshly re-authenticated and outside the lock, downloads the file, and the file disappears after its retention.
- **Acceptance criteria:**
  - `GET /v1/data-exports/{exportId}/download-url` needs a live grant and no `data_export` lock, returns a short-lived signed URL to the owner only with `Cache-Control: no-store`, sets `downloaded_at` and writes an `audit_logs` row.
  - Seven days after `ready_at` the job becomes `expired`, `retention-purge` and the bucket lifecycle delete the object, and a download-url request returns `409 invalid_state` (time-travel test).
  - `GET /v1/data-exports` and `GET /v1/data-exports/{exportId}` return status to the owner only; others get `404`.
  - `test:authz` has `report_csv` rows for every viewer in THREAT_MODEL 8.1. A CSV built for a user who is a grantee of another user's payment method contains no unmasked details (F6: "people without a grant never receive unmasked details from any endpoint, realtime event, push payload, export or guest page").
- **Verification:** `pnpm --filter @finly/api test:authz`; `pnpm --filter @finly/api test:integration`; contract gate
- **Status:** todo

### T-P6-016 · Web CSV export with step-up (S)

- **Slice:** S-P6-02
- **Features:** F14 web CSV export; F9 re-authentication and 24-hour lock; M-011
- **Depends on:** T-P6-013, T-P6-015
- **Goal:** Export from any report page or drill-down list on the web.
- **Acceptance criteria:**
  - An export action on each report page and on drill-down transaction lists requests the job, runs the PIN step-up when the API answers `403 recent_auth_required`, waits for `data_export_job.updated` and offers the download.
  - Under a SecurityLock the page shows when the lock ends (`lockedUntil`) and does not retry.
  - Web E2E: `403` → step-up → download; the locked case with a fake clock.
- **Verification:** `pnpm turbo run test --filter=@finly/web`; `pnpm --filter @finly/web test:e2e`
- **Status:** todo

## S-P6-03 Budgets and "Aman dibelanjakan hari ini"

### T-P6-017 · Budget periods, rollover and suggestions (M)

- **Slice:** S-P6-03
- **Features:** F12 periods, rollover, suggestions and alerts; ADR-011; P6-Q2
- **Depends on:** T-P6-001
- **Goal:** Pure budget math in `packages/domain`.
- **Acceptance criteria:**
  - Periods start on `period_start_day` with the last-day fallback. Start day 31 gives 31 Jan–27 Feb, 28 Feb–30 Mar and 31 Mar–29 Apr in 2026, and 31 Jan–28 Feb and 29 Feb–30 Mar in 2028 (F12: "a period that starts on the 31st behaves correctly in February").
  - Effective amount = amount + carry: `none` carries nothing, `surplus` only a positive remainder, `overspend` only a negative one; carries chain from `rollover_since_on` (P6-Q2 option B).
  - Suggested amount: the average spending of up to the last 3 complete periods, offered once at least one complete period of data exists (F12), rounded to whole rupiah.
  - `thresholdsCrossed(before, after, thresholdsBps)` returns only thresholds newly reached.
  - Table-driven and property tests: with `none` the effective amount always equals the amount; a chained carry equals the sum of per-period remainders since `rollover_since_on`.
- **Verification:** `pnpm turbo run test --filter=@finly/domain`
- **Status:** todo (P6-Q2 option B default)

### T-P6-018 · Budgets API with progress equal to Reports (M)

- **Slice:** S-P6-03
- **Features:** F12 and its acceptance; F8 "Budgets and insights use only each person's own share"; F11 acceptance; DATA_MODEL 3.7 `budgets`; API 2.3.6; ADR-017; M-029
- **Depends on:** T-P6-017, T-P6-003, S-P1-03
- **Goal:** Budgets with progress read from the same reporting module as Reports.
- **Acceptance criteria:**
  - Migration for `budgets` with `rollover_since_on` (DATA_MODEL amended in the PR): RLS `own`, whole-rupiah check, one active budget per category and one overall budget.
  - Routes per API 2.3.6: list with progress for the period containing `onDate`, create, get, patch with `If-Match` (`409 version_conflict`), archive, and suggestions. Only expense categories; a parent category's budget includes its children.
  - Property test for F12's criterion "budget progress equals Reports for the same categories and period": random ledgers and budgets with random start days; `spent` equals the T-P6-003 category figure for the same period and categories.
  - A published bill counts only the user's own share, for payer and participant alike (F8); a recategorization changes progress on the next request (F11).
  - Budgets sync through `change_feed` into the mobile cache; an offline create retried after a lost response exists once (M-029).
  - DEMO seed: an overall budget starting on the 25th, a category budget starting on the 31st, one budget with `surplus` rollover.
  - `test:authz` rows: the owner; other users get `404`.
- **Verification:** `pnpm turbo run test --filter=@finly/backend`; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; schema gate; contract gate; `pnpm --filter @finly/db db:seed`
- **Status:** todo (P6-Q2 option B default)

### T-P6-019 · budget-check alerts once per threshold per period (M)

- **Slice:** S-P6-03
- **Features:** F12 alerts "at 80% and 100% (configurable), at most once per threshold per period, respecting quiet hours"; F4 quiet hours 21:00–08:00; API 4.2 and 4.3; GAP-061 option A; ADR-041; M-057, M-063
- **Depends on:** T-P6-018, S-P4-03, S-P5-07
- **Goal:** Threshold alerts that never repeat within a period and never arrive in quiet hours.
- **Acceptance criteria:**
  - `budget-check` runs on every posting that starts to count (reclassifications, adjustments and reversals included), computes progress against the effective amount and inserts `budget_alert_events` for thresholds newly reached. UNIQUE (budget, period start, threshold) keeps "at most once per threshold per period" under retries and races.
  - Each alert creates a `budget` notification. The push says only "Ada kabar tentang anggaranmu"; the device-rendered detail is the category name only; spent, remaining and percent stay in the app (API 4.2, 4.3).
  - An alert reached at 22:00 local is scheduled through `reminders` (kind `budget_alert`) for 08:00 local, and the notification records `deferred_quiet_hours`.
  - Fake-clock tests: 80% then 100% gives two alerts; dropping below and crossing again in the same period gives none; the next period alerts again; per-budget thresholds are honoured.
- **Verification:** `pnpm turbo run test --filter=@finly/worker`; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; `pnpm turbo run test:scrub`
- **Status:** todo

### T-P6-020 · "Aman dibelanjakan hari ini" with "cara hitung" (S)

- **Slice:** S-P6-03
- **Features:** F12 "Aman dibelanjakan hari ini"; F8; API `getSafeToSpend`; P6-Q3; GAP-011 (partial input)
- **Depends on:** T-P6-018, T-P6-046
- **Goal:** The safe daily amount with every input shown.
- **Acceptance criteria:**
  - `GET /v1/budgets/safe-to-spend` returns (remaining overall budget minus pending recurring expense occurrences due from today to the period end) divided by the days left including today, rounded down to whole rupiah (P6-Q3 option A). `explanation` lists each input for "cara hitung".
  - Obligations the user owes are not subtracted, because their share is already spending (F8); a recorded occurrence counts as spent and is not subtracted again.
  - Without an active overall budget the response says so (`hasOverallBudget: false`, amounts omitted; API amended). `isRecurringInputPartial` stays true until GAP-011 closes.
  - Tests: the last day of a period, a period starting on the 31st, an overspent budget (the negative result is returned as is), and a variable occurrence without an estimate (counted as zero and flagged in `explanation`).
- **Verification:** `pnpm turbo run test --filter=@finly/backend`; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; contract gate
- **Status:** todo (P6-Q3 option A default)

### T-P6-021 · Budgets on mobile (M)

- **Slice:** S-P6-03
- **Features:** F12; F10 keypad and shorthand; ADR-016
- **Depends on:** T-P6-019, T-P6-020
- **Goal:** Create, follow and adjust budgets on the phone, online or offline.
- **Acceptance criteria:**
  - Budget list with progress, period dates, remaining and carried amount; create and edit (overall or category, amount keypad with the F10 shorthand, start day, rollover, thresholds); suggestions shown once available.
  - An "Aman dibelanjakan hari ini" card with a "cara hitung" sheet listing each input.
  - Progress drills down to the transaction list. Creates and edits work offline through the outbox, and `409 version_conflict` opens the conflict screen (ADR-016).
  - E2E on DEMO data: the budget starting on the 31st shows the same spent amount as the Reports category figure for its period.
- **Verification:** `pnpm turbo run test --filter=@finly/mobile`; `pnpm --filter @finly/mobile test:e2e`
- **Status:** todo

### T-P6-022 · Budgets on the web (S)

- **Slice:** S-P6-03
- **Features:** F12; F10 keyboard navigation
- **Depends on:** T-P6-019, T-P6-020
- **Goal:** The T-P6-021 scope on the web.
- **Acceptance criteria:**
  - Budget list, create, edit, archive, suggestions and the "Aman dibelanjakan hari ini" card with "cara hitung", operable from the keyboard.
  - Web E2E: create a category budget, record an expense, see progress change and equal the Reports figure.
- **Verification:** `pnpm turbo run test --filter=@finly/web`; `pnpm --filter @finly/web test:e2e`
- **Status:** todo

### T-P6-023 · Final recurring input for "Aman dibelanjakan hari ini" (S)

- **Slice:** S-P6-03
- **Features:** F12; F15 (missing part); P6-Q3
- **Depends on:** T-P6-020, T-P6-050
- **Goal:** Once F15 is restored, the recurring input is complete and never counted twice.
- **Acceptance criteria:**
  - Occurrences that F15 posts automatically are subtracted until they post and never after; variable amounts follow F15's confirmation rule; `isRecurringInputPartial` becomes false.
  - The P6-Q3 answer is applied if it differs from option A, with tests updated.
- **Verification:** `pnpm turbo run test --filter=@finly/backend`; `pnpm --filter @finly/api test:integration`
- **Status:** blocked (GAP-011)

## S-P6-04 Savings goals

### T-P6-024 · Goals and earmark contributions with exact progress (M)

- **Slice:** S-P6-04
- **Features:** F13 and its acceptance; DATA_MODEL 3.7 `goals` and `goal_contributions`; API 2.3.6; ADR-053; M-027, M-029
- **Depends on:** T-P6-005, S-P1-03, S-P4-02
- **Goal:** Goals whose progress matches the linked balance or the earmarks exactly, and never moves money.
- **Acceptance criteria:**
  - Migrations for `goals`, with `progress_source` (`linked_balance` or `contributions`; DATA_MODEL amended, new ADR), and for `goal_contributions`: RLS `own`, whole-rupiah checks, and a linked account that is the owner's asset account in the goal's currency.
  - Routes per API 2.3.6 with `If-Match`; emoji or a `goal_photo` attachment in the private bucket (M-027).
  - Progress is the linked account's derived balance or the sum of contributions. Property test for F13's criterion "goal progress matches the linked balance or the contributions exactly".
  - Adding a contribution posts no journal entry and moves no money (F13): entry and line counts are unchanged.
  - `isOverEarmarked` is true when contributions across goals held in one linked account exceed that account's balance (F13 warning).
  - Archived goals keep contributions, milestones and progress readable through `includeArchived` (F13: "archived goals keep their history").
  - Goals and contributions sync to the mobile cache; offline creates exist once (M-029).
  - DEMO seed: one linked goal and two contribution goals sharing one account, over-earmarked.
  - `test:authz` rows: the owner; other users get `404`.
- **Verification:** `pnpm turbo run test --filter=@finly/backend`; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; schema gate; contract gate; `pnpm --filter @finly/db db:seed`
- **Status:** todo

### T-P6-025 · Suggested monthly amount, on-track status and milestones (S)

- **Slice:** S-P6-04
- **Features:** F13 target date, suggested monthly amount, on-track status and milestones; P6-Q4
- **Depends on:** T-P6-024
- **Goal:** Guidance toward the target date and milestone tracking.
- **Acceptance criteria:**
  - With a target date: `suggestedMonthly` is the remaining amount divided by the whole months left (at least 1), rounded up to whole rupiah; `isOnTrack` follows P6-Q4 option A. Both are absent without a target date or once the target is reached.
  - Milestones at 25, 50, 75 and 100% are recorded once in `milestones_reached_bps` when first reached: on contribution adds and, for linked goals, by a worker handler on postings to the linked account. A reached milestone stays reached (recorded in the T-P6-024 ADR).
  - Reaching a milestone lets the app offer the share card (T-P6-032); no push is sent, since none is specified.
  - Fake-clock tests.
- **Verification:** `pnpm turbo run test --filter=@finly/domain --filter=@finly/backend --filter=@finly/worker`; `pnpm --filter @finly/api test:integration`
- **Status:** todo (P6-Q4 option A default)

### T-P6-026 · Goals on mobile (M)

- **Slice:** S-P6-04
- **Features:** F13
- **Depends on:** T-P6-025
- **Goal:** Create and follow goals on the phone.
- **Acceptance criteria:**
  - List and detail with progress, target date, suggested monthly amount, on-track status, milestones and the over-earmark warning.
  - Create and edit with emoji or photo and an optional linked account; add contributions offline; archive with history kept.
  - E2E on DEMO data: adding a contribution raises progress by exactly that amount; the linked goal shows the account's balance.
- **Verification:** `pnpm turbo run test --filter=@finly/mobile`; `pnpm --filter @finly/mobile test:e2e`
- **Status:** todo

### T-P6-027 · Goals on the web (S)

- **Slice:** S-P6-04
- **Features:** F13
- **Depends on:** T-P6-025
- **Goal:** The T-P6-026 scope on the web.
- **Acceptance criteria:**
  - Goal list, detail, create, edit, contributions and archive, operable from the keyboard.
  - Web E2E as on mobile.
- **Verification:** `pnpm turbo run test --filter=@finly/web`; `pnpm --filter @finly/web test:e2e`
- **Status:** todo

## S-P6-05 Savings insights and the share composer

### T-P6-028 · Monthly insights from the reporting module (M)

- **Slice:** S-P6-05
- **Features:** F2 savings insights and acceptance; F11 acceptance; F8; ARCHITECTURE 4.2; API `getMonthlyInsights`; GAP-046
- **Depends on:** T-P6-003, T-P6-018, T-P6-025
- **Goal:** The F2 monthly figures, computed by the same code as Reports.
- **Acceptance criteria:**
  - `GET /v1/insights/monthly` returns income, spending, net saved, savings rate only when income is above zero, change versus last month in rupiah and percent, the month-to-date comparison, biggest category changes (top-level categories; count from remote config), refunds shown separately, budget adherence (budgets within or over their effective amount at the month's last day, or today for the current month), goal progress per active goal, and `drillDown`. `streaks` is omitted until P6-Q1 (T-P6-034).
  - Spending excludes "own-account transfers, receivable and payable movements, reimbursements", with reimbursements read as GAP-046 option A; "Refunds are shown separately" (F2).
  - Property test for F2's criterion "Insight numbers equal the Reports numbers for the same period and filters", refunds included, against T-P6-002 and T-P6-003.
  - A recategorization changes insights on the next request (F11).
  - ICU templates render the F2 examples from fixtures: "Pengeluaranmu bulan ini turun 12% dibanding Agustus." and "Pengeluaran naik 8% dari bulan lalu, paling banyak di Makan & Minum."; `en` translations exist.
  - `test:authz` rows: the owner only.
- **Verification:** `pnpm turbo run test --filter=@finly/backend --filter=@finly/i18n`; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; contract gate
- **Status:** todo (GAP-046 option A default)

### T-P6-029 · Insight cards with server-built metrics and the amounts opt-in (M)

- **Slice:** S-P6-05
- **Features:** F2 share composer and acceptance; F13 milestone share card; DATA_MODEL `insight_cards`; API 2.3.4; M-061
- **Depends on:** T-P6-028
- **Goal:** Share cards whose numbers come only from the server and carry rupiah only when the sender asked for it.
- **Acceptance criteria:**
  - Migration for `insight_cards` with `insight_cards_amounts_opt_in_check`; a database test inserting amounts with `show_amounts` false is rejected.
  - A strict zod metric catalog in `packages/validation`: percentages, trend directions, category names and goal percent, with amounts only inside `amounts`. It has no field for account names, account numbers or balances.
  - `GET /v1/insight-cards/preview` and `POST /v1/insight-cards` build metrics from the server's own figures (clients send metric keys, never values), with `showAmounts` false by default; a card is a snapshot. Sources: `monthly_insight` and `goal_milestone`.
  - A goal-milestone card for a goal with a linked account never carries amounts, because its progress is that account's balance (F2: the image "never includes account names or balances").
  - Property test for F2's criterion "A shared card never contains rupiah amounts unless the sender enabled them for that card", over random metric selections, on stored rows and responses.
  - `DELETE /v1/insight-cards/{cardId}` soft-deletes.
- **Verification:** `pnpm turbo run test --filter=@finly/validation --filter=@finly/backend`; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; schema gate; contract gate
- **Status:** todo

### T-P6-030 · Sharing insight cards to chats, visibility and blocks (S)

- **Slice:** S-P6-05
- **Features:** F2 "send to a friend or circle chat", "report and block" and acceptance on blocked users; API 3.4, 4.2, 5.2; GAP-057, GAP-067 (option A); M-024, M-059, M-061
- **Depends on:** T-P6-029, S-P4-02, S-P4-05
- **Goal:** Cards reach the chosen chat and no one a block excludes.
- **Acceptance criteria:**
  - `shareToThreadId` posts an `insight_card` message into a direct or circle thread the sender belongs to; a direct thread across a block refuses the send.
  - `GET /v1/insight-cards/{cardId}` serves the owner, or a member of a thread where the card was shared with no block either way (GAP-057 option A). In a shared circle thread, where messages still reach both users under GAP-067 option A, a blocked user gets `404` for the card (F2: "Blocked users cannot ... see their shared insights").
  - After deletion, recipients get `404` and the message shows the card as removed.
  - A recipient's push uses the neutral `social` text and never numbers (API 4.2).
  - `test:authz` extends the P4 blocked-user matrix with insight-card rows.
  - `POST /v1/abuse-reports` accepts target `insight_card` when the reporter passes `can_view_insight_card` under the rule above, and returns `404` otherwise (hand-off from T-P4-037). The takedown queue list shows the card id only; the card is returned only by the reasoned, audited report GET, and `take_down_content` soft-deletes the card (API 5.2 note c). `test:authz` rows for the owner, a thread member, a blocked user and a stranger; `test:scrub` for the report `detail`.
  - DEMO seed: one card shared in a DEMO circle thread.
- **Verification:** `pnpm --filter @finly/api test:authz`; `pnpm --filter @finly/api test:integration`; `pnpm turbo run test:scrub`; contract gate; `pnpm --filter @finly/admin test:e2e`
- **Status:** todo (GAP-057 option A default)

### T-P6-031 · Share image rendered on the device (S)

- **Slice:** S-P6-05
- **Features:** F2 image export "through the share sheet (WhatsApp, Instagram Stories) that never includes account names or balances"; §0.5; fact MOB-13 (expo-sharing 57.0.22); M-061
- **Depends on:** T-P6-029, S-P0-08
- **Goal:** A card image made on the phone from the card alone.
- **Acceptance criteria:**
  - A spike chooses how to capture a React Native view as an image on SDK 57 (library unverified); the choice is a new ADR with licence and size. The capture sits behind a `ShareImageRenderer` interface with a mock for tests and the flag `insights.share_image_export` (compiled default off) until it works on Android and iOS devices.
  - The renderer takes only the InsightCard DTO. A snapshot test (M-061) and a fixture test with account names and balances in the ledger show neither in the output.
  - The image goes to the system share sheet through expo-sharing; no app-specific URL scheme for WhatsApp or Instagram is used (§0.5); the temporary file is deleted afterwards.
- **Verification:** `pnpm turbo run test --filter=@finly/mobile`; `pnpm --filter @finly/mobile check:android-manifest`; `pnpm --filter @finly/mobile check:16kb`; `eas build --profile development --platform android`; `eas build --profile development --platform ios`
- **Status:** todo

### T-P6-032 · Insights and the share composer on mobile (M)

- **Slice:** S-P6-05
- **Features:** F2 savings insights and share composer; F13 milestone share card; §1 metric "insight share rate"; ADR-047; M-061, M-065
- **Depends on:** T-P6-028, T-P6-030, T-P6-031
- **Goal:** See the month's insights and share them safely from the phone.
- **Acceptance criteria:**
  - An insights screen per month with the T-P6-028 figures, drill-down and the F2 copy.
  - Composer: choose metrics; rupiah off by default and switched on per card; a preview identical to what recipients see; send to a friend or a circle chat; export the image (T-P6-031). A goal milestone opens the composer with a percent-only card (F13).
  - Insight cards render in chat, and their sender can delete them.
  - A catalogued `insight_shared` event with enums and booleans only (destination, source, amounts shown) through the analytics wrapper (ADR-047).
  - E2E: a default card shows percentages and no rupiah to a circle member; enabling rupiah affects only that card; a blocked member cannot open it.
- **Verification:** `pnpm turbo run test --filter=@finly/mobile`; `pnpm --filter @finly/mobile test:e2e`; `pnpm turbo run test:scrub`
- **Status:** todo

### T-P6-033 · Insights and the share composer on the web (M)

- **Slice:** S-P6-05
- **Features:** F2 savings insights and share composer; ADR-049; M-061
- **Depends on:** T-P6-028, T-P6-030
- **Goal:** The T-P6-032 scope on the web.
- **Acceptance criteria:**
  - Insights page and composer as on mobile; cards render in web chat.
  - The image export draws the card DTO on a canvas in the browser. The Web Share API with files is used only when feature detection finds it (browser support unverified); otherwise the image downloads. `insights.share_image_export` applies.
  - Web E2E as on mobile.
- **Verification:** `pnpm turbo run test --filter=@finly/web`; `pnpm --filter @finly/web test:e2e`; `pnpm turbo run test:scrub`
- **Status:** todo

### T-P6-034 · Streaks (S)

- **Slice:** S-P6-05
- **Features:** F2 "streaks"; P6-Q1
- **Depends on:** T-P6-028
- **Goal:** Add streaks once product defines them.
- **Acceptance criteria:**
  - The P6-Q1 definition is implemented in `packages/domain` from aggregates, with table-driven tests.
  - `streaks` is returned by `GET /v1/insights/monthly` and offered as a card metric without amounts.
- **Verification:** `pnpm turbo run test --filter=@finly/domain --filter=@finly/backend`; `pnpm --filter @finly/api test:integration`; contract gate
- **Status:** blocked (P6-Q1, proposed)

### T-P6-035 · Apply the GAP-046 answer to the spending definition (S)

- **Slice:** S-P6-05
- **Features:** F2 "Excluded from spending: ... reimbursements"; GAP-046
- **Depends on:** T-P6-028
- **Goal:** Settle what counts as a reimbursement.
- **Acceptance criteria:**
  - Option A: the spending-definition tests are marked final.
  - Option B: a reimbursement link to the original expense, like refunds; linked reimbursements are excluded from spending in `packages/domain`, reports, budgets and insights, and the property tests cover them.
- **Verification:** `pnpm turbo run test --filter=@finly/domain --filter=@finly/backend`; `pnpm --filter @finly/api test:integration`
- **Status:** blocked (GAP-046)

### T-P6-036 · Apply the GAP-057 answer to insight-card visibility (S)

- **Slice:** S-P6-05
- **Features:** F2 privacy setting "who sees my shared insights" and share composer; GAP-057; M-024
- **Depends on:** T-P6-030
- **Goal:** Settle whether the audience setting caps cards sent to a chat.
- **Acceptance criteria:**
  - Option A: the `test:authz` rows are marked final. No other surface exposes insights in P6; the policy layer reads `insightsAudience` so a later surface honours it.
  - Option B: `can_view_insight_card` also requires the viewer to be in the owner's `insightsAudience`; the composer says who will see the card; `test:authz` rows are updated.
- **Verification:** `pnpm --filter @finly/api test:authz`; `pnpm --filter @finly/db test:rls`
- **Status:** blocked (GAP-057)

## S-P6-06 Monthly recap and circle challenges

### T-P6-037 · recap-generate on the 1st in each timezone (M)

- **Slice:** S-P6-06
- **Features:** F2 "Monthly recap on the 1st (push notification plus in-app recap screens)"; F14 monthly recap; API 4.2 `recap` row; DATA_MODEL `monthly_recaps`; ADR-011, ADR-019; M-063
- **Depends on:** T-P6-028, T-P6-007, T-P6-025, S-P4-03
- **Goal:** A frozen recap per user and month, announced by a neutral push.
- **Acceptance criteria:**
  - Migration for `monthly_recaps`, UNIQUE per user and month.
  - One Job Scheduler per supported timezone fires after local midnight on the 1st and enqueues one job per user of that timezone with counted entries in the previous month.
  - The payload covers "spending versus last month, top categories, the biggest change, savings rate, goals and split-bill stats" (F14), is computed by the reporting module and frozen with `computation_version`; later corrections do not change it.
  - A `recap` notification with the neutral text "Rekap bulananmu sudah siap", delivered after 08:00 local on the 1st, with no figures in any push layer (API 4.2, 4.3).
  - `GET /v1/recaps`, `GET /v1/recaps/{monthOn}` and `POST /v1/recaps/{monthOn}/viewed`.
  - Fake-clock test: October 2026 recaps are generated at 15:00, 16:00 and 17:00 UTC on 31 October for Asia/Jayapura, Asia/Makassar and Asia/Jakarta; retries give one recap and one notification per user and month.
- **Verification:** `pnpm turbo run test --filter=@finly/worker --filter=@finly/backend`; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; `pnpm turbo run test:scrub`; schema gate; contract gate
- **Status:** todo

### T-P6-038 · Recap screens on mobile (M)

- **Slice:** S-P6-06
- **Features:** F2 monthly recap "with one-tap share"; F14 "story-style screens ... ending with the privacy-safe share card"
- **Depends on:** T-P6-037, T-P6-032
- **Goal:** The recap as story screens that end in a safe share card.
- **Acceptance criteria:**
  - Opening the push or the notification-center item shows story-style screens with pause, next and back controls, readable by screen readers, and marks the recap viewed.
  - The last screen is the share card: one tap opens the composer pre-filled with the recap's month, percentages only.
  - Past recaps are listed.
  - E2E with a fake clock: the recap appears on the 1st and shares a card without rupiah.
- **Verification:** `pnpm turbo run test --filter=@finly/mobile`; `pnpm --filter @finly/mobile test:e2e`
- **Status:** todo

### T-P6-039 · Recap screens on the web (S)

- **Slice:** S-P6-06
- **Features:** F2 and F14 monthly recap
- **Depends on:** T-P6-037, T-P6-033
- **Goal:** The T-P6-038 scope on the web.
- **Acceptance criteria:**
  - Recap screens operable from the keyboard, ending with the share card; past recaps listed.
  - Web E2E with a fake clock.
- **Verification:** `pnpm turbo run test --filter=@finly/web`; `pnpm --filter @finly/web test:e2e`
- **Status:** todo

### T-P6-040 · Circle challenges: create, join and leave (M)

- **Slice:** S-P6-06
- **Features:** F2 "Optional circle challenges (opt in, leave anytime) ... Never absolute amounts, never a public ranking by money"; F2 acceptance on blocked users; API 2.3.4, 3.3, 5.2; DATA_MODEL `circle_challenges`; GAP-059 option A; M-024, M-062
- **Depends on:** S-P4-04, S-P4-05
- **Goal:** Opt-in challenges inside a circle that show percentages only.
- **Acceptance criteria:**
  - Migrations for `circle_challenges` and `circle_challenge_members`, with no amount columns.
  - Routes per API 2.3.4: list, create (any active member, GAP-059 option A), get, join and leave; `circle_challenge.updated` hints only.
  - Joining is opt-in and leaving works at any time; a member who left the circle ("Sudah keluar") loses access (M-062).
  - Responses carry percentages only, no amounts and no rank positions; members are listed by join time. A schema test fails if a challenge schema has a money field.
  - Between blocked users the other's score is omitted (F2 acceptance on shared insights, M-024).
  - `test:authz` rows: owner, admin, member, left member, non-member and blocked user.
  - DEMO seed: one challenge in a DEMO circle.
- **Verification:** `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; schema gate; contract gate
- **Status:** todo (GAP-059 option A default)

### T-P6-041 · challenges-score against each member's own baseline (S)

- **Slice:** S-P6-06
- **Features:** F2 "scored as percent improvement against each person's own baseline"; P6-Q5; ADR-012, ADR-019
- **Depends on:** T-P6-040, T-P6-002
- **Goal:** Scores computed per member inside that member's own RLS context.
- **Acceptance criteria:**
  - A new `challenges-score` queue (ARCHITECTURE 1.3 updated in the PR) runs nightly per timezone and on join, as `finly_worker` with each member's own `app.user_id`.
  - `score_bps` is the member's improvement in average daily spending during the challenge so far against their baseline (P6-Q5 option A: the same number of days immediately before the start, stored as `baseline_start_on` and `baseline_end_on`), using the T-P6-001 spending definition; null when baseline spending is zero.
  - After `ends_on` the challenge becomes `ended` and scores freeze.
  - Fake-clock tests; a test shows no score is computed with another user's RLS context.
- **Verification:** `pnpm turbo run test --filter=@finly/worker`; `pnpm --filter @finly/db test:rls`
- **Status:** todo (P6-Q5 option A default)

### T-P6-042 · Circle challenges on mobile (S)

- **Slice:** S-P6-06
- **Features:** F2 circle challenges; F7 circle home
- **Depends on:** T-P6-041
- **Goal:** Start, join, follow and leave a challenge from the circle home.
- **Acceptance criteria:**
  - Create with start and end dates, join, leave, and a member list with percent scores only.
  - E2E: two DEMO members join; neither sees an amount or a rank; leaving hides the leaver's score.
- **Verification:** `pnpm turbo run test --filter=@finly/mobile`; `pnpm --filter @finly/mobile test:e2e`
- **Status:** todo

### T-P6-043 · Circle challenges on the web (S)

- **Slice:** S-P6-06
- **Features:** F2 circle challenges
- **Depends on:** T-P6-041
- **Goal:** The T-P6-042 scope on the web.
- **Acceptance criteria:**
  - Same flows, operable from the keyboard; web E2E as on mobile.
- **Verification:** `pnpm turbo run test --filter=@finly/web`; `pnpm --filter @finly/web test:e2e`
- **Status:** todo

## S-P6-07 Recurring rules and reminders to the visible text

### T-P6-044 · Recurring schedule adapters over T-P0-017 (S)

- **Slice:** S-P6-07
- **Features:** F15 schedules "monthly on a given day (safe at month end), weekly, yearly or every N days"; F4 quiet hours; ADR-011
- **Depends on:** T-P0-017
- **Goal:** Map `recurring_rules` rows and reminder offsets onto the schedule and quiet-hour functions T-P0-017 already provides in `packages/domain`.
- **Acceptance criteria:**
  - `occurrencesBetween(rule, fromOn, toOn, timezone)` and `reminderInstants(dueOn, offsetsDays, timezone)` are thin wrappers over `nextOccurrences`, `isQuietHours` and `nextAllowedAt`. They add only the rule-row mapping, the window and `end_on` bounds, and the local reminder send time from remote config; there is no second implementation of month-end, 29 February or quiet-hour rules.
  - Table-driven tests cover only the wrappers: rule-row mapping for each schedule kind, window and `end_on` bounds, offsets [3, 1], and the remote-config send time. Month-end, 29 February and quiet-hour cases stay in the T-P0-017 tests.
- **Verification:** `pnpm turbo run test --filter=@finly/domain`
- **Status:** todo

### T-P6-045 · Recurring rules API (M)

- **Slice:** S-P6-07
- **Features:** F15 visible text; F7 recurring bills (rejected until GAP-011); DATA_MODEL 3.7 `recurring_rules` and `recurring_occurrences`; API 2.3.6; M-029
- **Depends on:** T-P6-044, S-P1-03, S-P1-08
- **Goal:** Recurring expense and income rules stored, synced and edited.
- **Acceptance criteria:**
  - Migrations with `recurring_rules_schedule_fields_check`, whole-rupiah checks and RLS `own`.
  - Routes: list, create, get, patch (including pause) with `If-Match`, archive, and the occurrences list.
  - Kinds `expense` and `income` for F15's examples (kos or rent, cicilan, electricity, water, internet, BPJS, insurance, subscriptions, salary). `circle_bill` returns `403 feature_disabled` behind `recurring.circle_bills` (default off) until GAP-011 closes.
  - Fixed or variable amounts; a variable rule may carry an estimate.
  - `reminderOffsetsDays` defaults to [3, 1] from the visible text; the third offset ("and on the …") waits for GAP-011.
  - Rules and upcoming occurrences sync to the mobile cache; offline creates exist once (M-029).
  - DEMO seed: kos monthly on the 31st, BPJS monthly, salary on the 25th, one weekly rule and one every-N-days rule.
  - `test:authz` rows: the owner; other users get `404`.
- **Verification:** `pnpm turbo run test --filter=@finly/backend`; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; schema gate; contract gate; `pnpm --filter @finly/db db:seed`
- **Status:** todo

### T-P6-046 · recurring-generate and reminders-send (M)

- **Slice:** S-P6-07
- **Features:** F15 reminders to the visible text; F4 quiet hours; API 4.2 `reminder` row; ARCHITECTURE 1.3; ADR-019; M-057, M-063
- **Depends on:** T-P6-045, S-P4-03, S-P5-07
- **Goal:** Occurrences appear on schedule and remind without ever posting by themselves.
- **Acceptance criteria:**
  - `recurring-generate` Job Schedulers per timezone create occurrences over a horizon from remote config; UNIQUE (rule, `due_on`) makes retries harmless; `next_due_on` is maintained.
  - Occurrences only remind: they stay `pending` until the user records them (T-P6-047); nothing posts automatically (GAP-011).
  - `reminders-send` creates `recurring_due` reminders, unique per occurrence and offset and scheduled out of quiet hours, and sends a `reminder` notification: the push says "Ada pengingat pembayaran" and the device-rendered detail is the rule name only (API 4.2).
  - Pausing, archiving or rescheduling a rule cancels its unsent reminders and regenerates its occurrences.
  - Fake-clock tests in the three timezones.
- **Verification:** `pnpm turbo run test --filter=@finly/worker`; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; `pnpm turbo run test:scrub`
- **Status:** todo

### T-P6-047 · Record an occurrence and the "Berulang" toggle (S)

- **Slice:** S-P6-07
- **Features:** F10 manual entry toggle "Berulang" (F15); F10 detail "links to the related bill, settlement or recurring rule"; API `recordOccurrence`; ADR-008; M-029
- **Depends on:** T-P6-046, S-P1-07
- **Goal:** A user records a due payment in one step and can make any manual entry recurring.
- **Acceptance criteria:**
  - `POST /v1/recurring-occurrences/{occurrenceId}/record` posts a normal transaction through the standard posting path with `recurring_occurrence_id`, requires the amount for variable rules, marks the occurrence `recorded` and cancels its remaining reminders; a retried request posts once.
  - The "Berulang" toggle in manual entry on mobile and web creates a rule from the entry (amount, account, category and the chosen schedule) and links the entry as its first recorded occurrence.
  - The transaction detail links to the rule (F10).
  - Skipping an occurrence waits for GAP-011 (T-P6-050).
  - Tests: every entry balances; a recorded occurrence sends no further reminders.
- **Verification:** `pnpm turbo run test --filter=@finly/backend`; `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; contract gate; `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`
- **Status:** todo

### T-P6-048 · Recurring rules on mobile (M)

- **Slice:** S-P6-07
- **Features:** F15 visible text
- **Depends on:** T-P6-047
- **Goal:** Manage recurring items and act on reminders from the phone.
- **Acceptance criteria:**
  - List with next due dates; create and edit with schedule pickers, fixed or variable amount, account, category and reminder offsets; pause and archive; offline through the outbox.
  - Upcoming occurrences with a record action that opens a pre-filled entry.
  - E2E with a fake clock and the push mock: reminders arrive three days and one day before the due date, never in quiet hours.
- **Verification:** `pnpm turbo run test --filter=@finly/mobile`; `pnpm --filter @finly/mobile test:e2e`
- **Status:** todo

### T-P6-049 · Recurring rules on the web (S)

- **Slice:** S-P6-07
- **Features:** F15 visible text
- **Depends on:** T-P6-047
- **Goal:** The T-P6-048 scope on the web.
- **Acceptance criteria:**
  - Rule list, create, edit, pause, archive and recording upcoming occurrences, operable from the keyboard.
  - Web E2E: create a monthly rule on the 31st and see its next due date fall on 30 April in April.
- **Verification:** `pnpm turbo run test --filter=@finly/web`; `pnpm --filter @finly/web test:e2e`
- **Status:** todo

### T-P6-050 · Rest of F15 (M)

- **Slice:** S-P6-07
- **Features:** F15 after "on the"; F7 "Recurring shared expenses (kos wifi, electricity, shared subscriptions) as recurring bills"; GAP-011
- **Depends on:** T-P6-047
- **Goal:** Build what the restored F15 defines.
- **Acceptance criteria:**
  - Written from the restored text: the remaining reminder rules, including the cut-off third offset; whether occurrences post automatically or are confirmed; variable-amount confirmation; prepaid tokens; skipping; circle recurring bills behind `recurring.circle_bills`; and F15's own acceptance criteria.
  - Split into S and M tasks when GAP-011 closes.
- **Verification:** `pnpm turbo run test --filter=@finly/domain --filter=@finly/backend --filter=@finly/worker`; `pnpm --filter @finly/api test:integration`
- **Status:** blocked (GAP-011)

## S-P6-08 Report performance on the reference phone

### T-P6-051 · DEMO 5,000-transaction year and the render-time harness (M)

- **Slice:** S-P6-08
- **Features:** F14 acceptance (5,000 transactions); ARCHITECTURE 5.15; ADR-010; M-082
- **Depends on:** T-P6-012, T-P6-006
- **Goal:** Measure the F14 target on any Android phone now, so only the pass on the reference phone waits for GAP-009.
- **Acceptance criteria:**
  - A seed profile creates one DEMO user with 5,000 counted transactions over 12 months through the real posting code (expenses, income, transfers, bills, settlements, refunds, tags), labelled DEMO and refused in staging and production (M-082).
  - A harness, chosen in a spike and recorded as a new ADR (tool unverified), measures on an Android release-profile build the time from opening Reports for that year to the chart and table being rendered, cold (API) and warm (SQLCipher cache), over repeated runs with median and p90; its output holds no amounts.
  - Results from at least one mid- or low-end Android device are recorded in `docs/PROGRESS.md`; the commands are recorded in `AGENTS.md`.
- **Verification:** `pnpm --filter @finly/db db:seed -- --profile perf-year` (planned); `pnpm --filter @finly/mobile test:e2e -- perf` (planned); `eas build --profile preview --platform android`
- **Status:** todo

### T-P6-052 · A 5,000-transaction year under 1 second on the reference phone (S)

- **Slice:** S-P6-08
- **Features:** F14 acceptance "a year with 5,000 transactions renders in under 1 second on the reference mid-range Android phone (Section 12)"; GAP-009
- **Depends on:** T-P6-051
- **Goal:** Meet F14's performance criterion on the phone §12 names.
- **Acceptance criteria:**
  - The harness on the reference phone shows the year rendering in under 1 second by the statistic §12 sets (the median, if GAP-009 option B leaves the choice to engineering).
  - Any optimization stays within the ADR-010 design; the result is recorded in `docs/PROGRESS.md`. P8 repeats the check on production builds (T-P8-036).
- **Verification:** `pnpm --filter @finly/mobile test:e2e -- perf`; `eas build --profile preview --platform android`
- **Status:** blocked (GAP-009)

## Checkpoint

### T-P6-999 · Checkpoint (S)

- **Slice:** all P6 slices
- **Features:** Checkpoint P6 in plan.md
- **Depends on:** T-P6-001 to T-P6-022, T-P6-024 to T-P6-033, T-P6-037 to T-P6-049, T-P6-051. The blocked tasks (T-P6-023, T-P6-034, T-P6-035, T-P6-036, T-P6-050, T-P6-052) are reported with their gaps instead.
- **Goal:** Demonstrate and verify P6, and record the result before P7 starts.
- **Acceptance criteria:**
  1. Reports reconcile with the ledger on random ledgers, and insight figures equal report figures for the same period and filters.
  2. A budget starting on the 31st behaves correctly in February; an alert fires once per threshold per period and waits for quiet hours to end.
  3. A share card contains no rupiah unless enabled for that card; the exported image has no account names or balances.
  4. The monthly recap appears on the 1st in each supported timezone (fake clock).
  5. The 5,000-transaction year renders under 1 second on the reference phone once GAP-009 names it; until then S-P6-08 is reported blocked, with the T-P6-051 measurements attached.
  6. Every blocked task is listed in `tasks/todo.md` with its gap id; P6-Q1 to P6-Q5 are numbered in `docs/OPEN_QUESTIONS.md`; `docs/PROGRESS.md` records the date, the commands run, their results and who approved the checkpoint.
- **Verification:**

  ```text
  pnpm verify
  pnpm turbo run test --filter=@finly/domain --filter=@finly/backend --filter=@finly/worker
  pnpm --filter @finly/db db:check
  pnpm --filter @finly/db test:rls
  pnpm --filter @finly/db test:invariants
  pnpm --filter @finly/api openapi:emit
  pnpm --filter @finly/api openapi:validate
  pnpm --filter @finly/api-client generate && git diff --exit-code packages/api-client
  pnpm --filter @finly/api test:integration
  pnpm --filter @finly/api test:authz
  pnpm turbo run test:scrub
  pnpm --filter @finly/mobile test:e2e
  pnpm --filter @finly/web test:e2e
  pnpm --filter @finly/admin test:e2e
  pnpm --filter @finly/mobile test:e2e -- perf
  ```

- **Status:** todo
