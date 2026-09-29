# P0 Foundations and spikes: tasks

Status: Draft for approval (2026-09-28)

**Scope.** This file breaks phase P0 of [tasks/plan.md](../plan.md) into tasks T-P0-001 to T-P0-079 and the checkpoint T-P0-999. It covers §0.2, §0.5, §0.6, §0.7, §0.9 and §0.10; the §4 skeletons of every app and service; §5 Money and Ledger; the F10 amount shorthand; the F3, F7 and F8 calculations at the domain level; and the §4 observability, analytics and flag baseline behind the §1 metrics. Missing sections limit it in four places: §7 is needed for the worked-example tests (T-P0-024, blocked by GAP-002 and GAP-003); §8 is missing, so the ML service gets only a health route and fixture machinery (GAP-004); §12 is missing, so P0 sets no performance budgets (GAP-009); §11 is missing, so the dependency register records licences for counsel without deciding them (GAP-008, GAP-042). Reconciling the plan with the restored spec is the standing task T-P0-079, blocked by GAP-001 and GAP-018. Parser conformance, the Android allowlist instrumentation test and the F4 role E2E tests belong to P2 and P5; P0 builds the harnesses they run in. Every command is planned until the task that creates it is merged, and is then recorded in `AGENTS.md` (ADR-001). The definition of done in plan section 2 applies to every task and is not repeated here.

## Phase goal

A runnable, always-green empty product with the money, split and ledger foundations in place, and every high-risk platform question answered by a spike before feature work starts.

## Slices

| Slice | Title | Tasks | Depends on | Blocked by |
|---|---|---|---|---|
| S-P0-01 | Workspace, toolchain and the always-green gate | T-P0-001 to T-P0-008; T-P0-079 (standing) | none | GAP-001, GAP-018 (T-P0-079 only) |
| S-P0-02 | Local stack and mock framework | T-P0-009 to T-P0-011 | S-P0-01 | none |
| S-P0-03 | Domain core: money, identifiers and time | T-P0-012 to T-P0-017 | S-P0-01 | none (GAP-020 pending; work proceeds on ADR-007) |
| S-P0-04 | Split engine and debt simplification core | T-P0-018 to T-P0-024 | S-P0-03 | GAP-002, GAP-003 (T-P0-024 only) |
| S-P0-05 | Database baseline, roles, RLS and ledger invariants | T-P0-025 to T-P0-034 | S-P0-02, S-P0-03 | none |
| S-P0-06 | API skeleton and OpenAPI 3.1 contract pipeline | T-P0-035 to T-P0-042 | S-P0-05 | none |
| S-P0-07 | Worker, outbox relay, inbound-email and ML skeletons | T-P0-043 to T-P0-048 | S-P0-05, S-P0-06 | none |
| S-P0-08 | Client shells | T-P0-049 to T-P0-058 | S-P0-06 | none |
| S-P0-09 | Observability, analytics catalog and feature flags | T-P0-059 to T-P0-064 | S-P0-06, S-P0-07 | none |
| S-P0-10 | Security scanning gates | T-P0-065 to T-P0-068 | S-P0-01 | none |
| S-P0-11 | iOS extension spikes | T-P0-070 to T-P0-072 | S-P0-08 | none |
| S-P0-12 | Cloud spike and dev environment | T-P0-069; T-P0-073 to T-P0-078 | S-P0-06, S-P0-07 | none |
| Checkpoint | Phase P0 checkpoint | T-P0-999 | all of the above | T-P0-024 and T-P0-079 may stay blocked |

**How to read a task.** "Refs" lists spec sections, ADRs, mitigations (M-NNN) and VERIFIED_FACTS ids. "Depends on" lists task ids in this phase; task dependencies are finer than the plan's slice dependencies and occasionally cross them. "Unverified" marks a tool, version or behaviour with no VERIFIED_FACTS entry: the task chooses it, justifies it in the dependency register (ADR-003) and records the choice as an ADR or ADR amendment.

**Prerequisites outside the spec.** These are access needs, not gaps, and the product owner decides which accounts are used: an AWS account for ap-southeast-3 (T-P0-073 onward); an EAS project and developer access that can sign development builds, including an App Group identifier on iOS (T-P0-049, T-P0-070 to T-P0-072; store publishing accounts are GAP-040); one physical Android phone and two iPhones, one of them the oldest model that runs the iOS 16.4 floor (T-P0-051, T-P0-071, T-P0-072).

---

## S-P0-01 Workspace, toolchain and the always-green gate

### T-P0-001 · Root workspace and pinned toolchain (S)

- **Slice:** S-P0-01
- **Refs:** §0.2, §0.6, §0.9, §4 Monorepo; ADR-001, ADR-002, ADR-003; M-080; facts S4-01, S4-02, S4-03
- **Depends on:** none
- **Status:** done
- **Goal:** Create the workspace root with pinned Node, pnpm and turbo, so every later task installs and runs the same way.
- **Acceptance criteria:**
  - Root `package.json` pins pnpm 12.x through `packageManager` and `devEngines`, and Node 24.21.0 through `engines` and `.nvmrc`; an install on Node 20 is refused (fact S4-01).
  - `pnpm-workspace.yaml` lists `apps/*`, `services/*`, `packages/*` and `tooling/*`, holds every workspace setting, keeps `minimumReleaseAge`, and starts an empty `allowBuilds` allowlist that later tasks extend with a reason per entry; `.npmrc` holds registry and auth settings only (fact S4-02).
  - `turbo.json` on turbo 2.11.x defines `build`, `typecheck`, `lint`, `test`, `test:scrub` and a persistent `dev` task, with no option deprecated in 2.9 (fact S4-03).
  - `pnpm verify` runs typecheck, lint, test and build for every package; `pnpm verify:affected` does the same for changed packages and their dependents; `pnpm dev` runs every package's `dev` script. All pass on the empty workspace.
  - `AGENTS.md` gets a Commands section with install, `verify`, `verify:affected` and `dev` (ADR-001). ADR-002 is amended with the file names `tasks/todo/Pn-<name>.md` (plan deviation 1).
- **Verify:** `pnpm install --frozen-lockfile`; `pnpm verify`; `pnpm verify:affected`
- **Notes:** `minimumReleaseAge` and `allowBuilds` are M-080 supply-chain controls. Never lower them globally; T-P0-007 defines the dated exception for security releases.

### T-P0-002 · Strict tsconfig presets, two TypeScript compilers and vitest (S)

- **Slice:** S-P0-01
- **Refs:** §4 strict TypeScript; ADR-003; facts S4-01, S4-04
- **Depends on:** T-P0-001
- **Status:** done
- **Goal:** One strict ESM TypeScript configuration and one test runner for every TypeScript package.
- **Acceptance criteria:**
  - `tooling/tsconfig` (`@finly/tsconfig`) exports `base`, `library` and `node-service` presets: `strict`, ESM resolution, no `baseUrl`, no node10 resolution (fact S4-04). The React Native and Next.js presets are added by T-P0-049 and T-P0-054.
  - `typescript` 6.0.x is the resolvable package and runs `typecheck`, which is authoritative in `pnpm verify`. TypeScript 7.0.2 is installed under an npm alias and runs `typecheck:fast` with `--noEmit` only (ADR-003).
  - vitest 5.0.2 with one shared config; a failing assertion in a sample test fails `pnpm verify`.
- **Verify:** `pnpm turbo run typecheck typecheck:fast test`

### T-P0-003 · Shared and server package skeletons (S)

- **Slice:** S-P0-01
- **Refs:** §4 Shared packages; ADR-004; ARCHITECTURE 2.1, 2.2, 2.3
- **Depends on:** T-P0-002
- **Status:** todo
- **Goal:** Create the eight shared and server-only packages with exactly the workspace edges ARCHITECTURE 2.2 allows.
- **Acceptance criteria:**
  - `@finly/domain`, `@finly/parsers`, `@finly/validation`, `@finly/api-client`, `@finly/i18n`, `@finly/design-tokens`, `@finly/db` and `@finly/backend` exist as ESM packages, each with an entry file and one test.
  - Declared workspace dependencies match ARCHITECTURE 2.2; `@finly/domain` declares no dependencies at all (ARCHITECTURE 2.3).
  - Apps and services are created by the tasks that give them content (T-P0-035, T-P0-043, T-P0-046, T-P0-047, T-P0-049, T-P0-054, T-P0-056), so no placeholder is rewritten; by T-P0-999 every module in ARCHITECTURE 2.1 exists. This is a deliberate reading of the plan's "empty packages for every module" (§0.7).
- **Verify:** `pnpm verify`

### T-P0-004 · ESLint config with boundary rules and security bans (M)

- **Slice:** S-P0-01
- **Refs:** §0.7; ADR-004, ADR-021, ADR-047; M-048, M-079; ARCHITECTURE 2.3; THREAT_MODEL 8.5; fact MOB-07
- **Depends on:** T-P0-003
- **Status:** todo
- **Goal:** Make module boundaries and the security lint rules fail the build instead of relying on review.
- **Acceptance criteria:**
  - `tooling/eslint-config` (flat config, typescript-eslint 8.70.1 on typescript 6.0.x) is used by every TypeScript package.
  - Boundary rules fail lint when an app or service imports another app or service; a package imports an app or service; `@finly/domain` imports a Node built-in, a network, storage or database library, or any workspace package; `apps/mobile`, `apps/web` or `apps/admin` import `@finly/db` or `@finly/backend`.
  - Bans: `@react-navigation/*` in app code (fact MOB-07); `sql.raw` and SQL built from strings outside `packages/db/migrations` (M-079); analytics vendor SDKs outside the analytics wrapper path (ADR-047); `dangerouslySetInnerHTML` and other raw HTML rendering (M-048).
  - A fixture test per rule shows it fires on a violating file and stays quiet on a compliant one.
- **Verify:** `pnpm turbo run lint`; `pnpm --filter @finly/eslint-config test`
- **Notes:** The ban on network clients in handoff code (M-053) is added with that code in S-P5-06.

### T-P0-005 · Workspace dependency graph check (S)

- **Slice:** S-P0-01
- **Refs:** ADR-004; ARCHITECTURE 2.2, 2.3 ("a CI check compares the declared graph with this table")
- **Depends on:** T-P0-003
- **Status:** todo
- **Goal:** Fail the gate when a `package.json` declares a workspace edge that ARCHITECTURE 2.2 does not allow.
- **Acceptance criteria:**
  - `pnpm check:graph` reads every workspace `package.json` and fails on a forbidden edge, naming it and pointing to ADR-004.
  - The allowed edges live in one data file that ARCHITECTURE 2.2 references.
  - The check runs inside `pnpm verify`; a test with a fixture workspace containing a forbidden edge sees the failure.
- **Verify:** `pnpm check:graph`; `pnpm verify`

### T-P0-006 · CI pipeline and protected main (M)

- **Slice:** S-P0-01
- **Refs:** §0.6; ADR-003; M-081; ARCHITECTURE 3.4; fact S4-10
- **Depends on:** T-P0-004, T-P0-005
- **Status:** todo
- **Goal:** Run the always-green gate on every pull request and protect `main`.
- **Acceptance criteria:**
  - The CI provider is chosen and recorded as an ADR (unverified; VERIFIED_FACTS names none).
  - Every pull request runs `pnpm install --frozen-lockfile` and `pnpm verify` on Node 24.21.0, which meets the Nest 12 CLI floor of 24.15+ (fact S4-10); the turbo cache is keyed on the lockfile.
  - The pipeline has the stages of ARCHITECTURE 3.4 (verify; contract and safety gates; integration and E2E; deploy). Each gate job is added by the task that creates its command, never as an empty placeholder.
  - `main` accepts merges only with review and a green pipeline (M-081).
  - A pull request with a failing test is shown to fail the pipeline once; the run is linked in `docs/PROGRESS.md`.
- **Verify:** a CI run on a test pull request; `pnpm verify`

### T-P0-007 · Renovate, security fast lane and dependency register (S)

- **Slice:** S-P0-01
- **Refs:** §0.7, §0.9; ADR-003, ADR-018; M-080; GAP-042; facts S4-02, S4-05, S4-10
- **Depends on:** T-P0-006
- **Status:** todo
- **Goal:** Keep pinned versions current and make every dependency justified and traceable.
- **Acceptance criteria:**
  - Renovate opens grouped update PRs and has a security fast lane that opens a PR at once for security releases, including Next.js scheduled security releases (fact S4-05). The lane documents how a security release is admitted before `minimumReleaseAge` passes: a per-package exception with a date and reason (fact S4-02).
  - `docs/DEPENDENCIES.md` has one row per direct dependency: version, licence, size, maintenance signal, justification, and the fact id or "unverified". It covers everything installed so far; later tasks add their rows.
  - The pull-request template asks for licence, size and maintenance of any new dependency (§0.7).
  - ADR-018's P0 check is done and recorded: whether socket.io 4.8.4 contains a security fix that needs a pnpm override of the 4.8.3 pinned by `@nestjs/platform-socket.io` 12.1.1 (fact S4-10). Any override lands with the gateway in S-P4-01.
- **Verify:** Renovate configuration check (command recorded in `AGENTS.md`); `pnpm verify`
- **Notes:** The register is the engineering input to GAP-042 and GAP-008; it records licences, it does not decide them.

### T-P0-008 · Property-test library (S)

- **Slice:** S-P0-01
- **Refs:** §5 Money; ADR-003, ADR-067; THREAT_MODEL 8.4
- **Depends on:** T-P0-003, T-P0-006
- **Status:** todo
- **Goal:** Choose the property-based testing library that the money, split, ledger and simplification tests use.
- **Acceptance criteria:**
  - A library is chosen (unverified), justified in the register and recorded in ADR-003 and ADR-067.
  - It runs under vitest in `@finly/domain`; a failing property prints the seed and the shrunk counterexample, and a seed can be replayed from an environment variable.
  - Pull requests run a bounded number of cases and a nightly CI job runs more (THREAT_MODEL 8.4).
- **Verify:** `pnpm turbo run test --filter=@finly/domain`

### T-P0-079 · Reconcile the plan with the restored spec (M)

- **Slice:** S-P0-01 (standing; runs in whichever phase GAP-001 closes)
- **Refs:** §0.1, §0.4; GAP-001, GAP-018; plan section 1 "Spec restoration", plan 5.2
- **Depends on:** none
- **Status:** blocked (GAP-001, GAP-018)
- **Goal:** When the complete spec arrives, every planning document matches it before feature work continues.
- **Acceptance criteria:**
  - Feature work stops at the next task boundary, and `docs/PROGRESS.md` records the pause.
  - For each restored part (the rest of F15, F16 to F21, §7, §8.1, §8.3, §8.4, §11, §12, §17, and any section GAP-018 lists), ARCHITECTURE, DATA_MODEL, API, THREAT_MODEL, DECISIONS, OPEN_QUESTIONS, `tasks/plan.md`, `tasks/todo.md` and the phase files are updated in one reviewed change set.
  - Each gap the text answers is closed with its date. Proposed ADRs that stand in for missing text (ADR-033, ADR-034) are confirmed or superseded. Every task blocked by an answered gap is rewritten, and new tasks get S or M sizes.
  - No phase file still lists GAP-001 or GAP-018 as a blocker afterwards.
- **Verify:** `pnpm verify`; review of the change set by the product owner
- **Notes:** Listed in P0 so the work is scheduled and visible; T-P0-999 reports it as blocked, not as required. T-P8-999 needs GAP-001 and GAP-018 closed or waived.

---

## S-P0-02 Local stack and mock framework

### T-P0-009 · Local compose stack (M)

- **Slice:** S-P0-02
- **Refs:** §0.10, §4 Data; ADR-019, ADR-020, ADR-048, ADR-056; M-080; GAP-042; facts S4-13, S4-15, S4-24, INF-04
- **Depends on:** T-P0-001
- **Status:** todo
- **Goal:** One command starts every backing service the product needs locally.
- **Acceptance criteria:**
  - `infra/local/compose.yaml` runs PostgreSQL 18.6, Valkey (version pinned at build time, unverified) configured with `maxmemory-policy noeviction`, Unleash v8.2.0 from the unmodified official image in its own `unleash` database on the same PostgreSQL, an S3-compatible object store and a local mail drop. Every image is pinned by version and digest (M-080).
  - The object store and mail-drop tools are chosen (unverified), justified in the register and recorded as an ADR-056 amendment.
  - A bootstrap script run by the database superuser creates the `finly` database owned by `finly_migrator` (roles: T-P0-027).
  - `pnpm stack:up` starts the stack and fails unless every service is healthy and Valkey reports `noeviction` (fact INF-04); `pnpm stack:down` stops it; a documented reset removes the volumes.
  - Ports and local-only credentials are listed in `AGENTS.md`; no other environment accepts them.
  - The register row for the Unleash image reads "licence review pending, GAP-042; blocks production only" (fact S4-24).
- **Verify:** `pnpm stack:up`; `pnpm stack:down`

### T-P0-010 · Provider selection, production mock guard and DEMO patterns (S)

- **Slice:** S-P0-02
- **Refs:** §0.5, §0.10; ADR-056; M-082; DATA_MODEL 7.2
- **Depends on:** T-P0-003
- **Status:** todo
- **Goal:** Select adapters by environment and make it impossible to run a mock or message a DEMO contact in production.
- **Acceptance criteria:**
  - `@finly/backend` reads `FINLY_APP_ENV` (`local`, `dev`, `staging`, `production`) and picks each provider adapter from one registry; any other value stops the process.
  - At startup, an adapter marked mock stops the process when the environment is `production` (M-082); a unit test proves it with a sample mock.
  - `@finly/validation` defines the reserved DEMO email and phone patterns. Emails use the `.invalid` placeholder domain already used in API.md. The phone pattern is chosen here and recorded as an ADR-056 amendment; no VERIFIED_FACTS entry says which Indonesian ranges are unassigned, so the guard is the protection: `assertMayMessage(destination, env)` accepts only DEMO patterns in `local` and `dev` and refuses them in `production`, with unit tests for each case.
  - Only the mechanism is built here. Each provider interface arrives with its first consumer: object store T-P0-011, ML T-P0-048, analytics sink T-P0-062, staff OIDC T-P0-056; OTP, KMS, push and payment handoff in P1, P4 and P5 (§0.7).
- **Verify:** `pnpm turbo run test --filter=@finly/backend --filter=@finly/validation`
- **Notes:** The seed guard half of M-082 is T-P0-034.

### T-P0-011 · Object storage adapter (S)

- **Slice:** S-P0-02
- **Refs:** §4 Data (private buckets); ADR-013, ADR-056; M-027
- **Depends on:** T-P0-009, T-P0-010
- **Status:** todo
- **Goal:** One object storage interface that works against the local store and S3.
- **Acceptance criteria:**
  - An `ObjectStore` interface in `@finly/backend` with get, put, delete and list-by-prefix, and an S3 adapter whose client library is chosen and justified (unverified).
  - Buckets are private; the adapter never produces public URLs. Signed URLs are added with their first consumer (attachments, P1).
  - One interface test suite runs against the local store, the pattern every later adapter follows (ADR-056).
  - Object keys are random; object content is never logged.
- **Verify:** `pnpm stack:up`; `pnpm --filter @finly/backend test:integration`

---

## S-P0-03 Domain core: money, identifiers and time

### T-P0-012 · `newId()` with UUIDv7 (S)

- **Slice:** S-P0-03
- **Refs:** §4 local-first; ADR-005; DATA_MODEL 1.3
- **Depends on:** T-P0-003, T-P0-008
- **Status:** todo
- **Goal:** One identifier helper that mobile, web and server use, including offline.
- **Acceptance criteria:**
  - `newId()` in `@finly/domain` returns lowercase UUIDv7 strings; `isUuidV7()` checks version and variant.
  - The random source is injected by the caller, so the package stays free of I/O; T-P0-051 checks that Hermes provides a secure source (unverified).
  - Property tests: generated ids are unique, well formed, and ordered by creation time across different milliseconds. Server code never trusts the embedded time for ordering or security (ADR-005).
- **Verify:** `pnpm turbo run test --filter=@finly/domain`

### T-P0-013 · Money type on dinero.js bigint (M)

- **Slice:** S-P0-03
- **Refs:** §5 Money; ADR-006, ADR-007; GAP-020 (pending, not blocking); API 1.10; DATA_MODEL 1.5; facts S4-19, Q6
- **Depends on:** T-P0-003, T-P0-008
- **Status:** todo
- **Goal:** Integer money with an explicit currency, never floating point, shared by every runtime.
- **Acceptance criteria:**
  - `Money` is `{ amountMinor: bigint, currency }` over dinero.js 2.0.2 through `dinero.js/bigint`; IDR has exponent 2, so Rp 50.000 is `5000000n` (fact S4-19).
  - Add, subtract, negate, compare and sum refuse mixed currencies with a typed error; no function takes a JavaScript number as an amount.
  - JSON codec: `amountMinor` is a string matching `^-?[0-9]{1,18}$`; anything else is rejected.
  - Formatting is `id-ID`: whole rupiah shows no fraction digits, matching "Rp 1.250.000" (§5, whitespace normalized); a captured amount with a non-zero sen part shows two fraction digits; `amountDigits()` returns plain whole-rupiah digits for copying (ADR-007, F5).
  - `isWholeRupiah()` and the `not_whole_rupiah` validation code cover user-entered IDR amounts (API 1.10).
  - Table-driven tests cover zero, negatives, the 18-digit bounds, sen remainders and currency mismatch; property tests show subtract undoes add and sums are order-independent.
- **Verify:** `pnpm turbo run test --filter=@finly/domain`
- **Notes:** Money correctness (§5, AGENTS.md): no floats anywhere. If GAP-020 chooses option B, only this wrapper changes, plus a data migration (ADR-007). Formatting on Hermes is confirmed in T-P0-051.

### T-P0-014 · Keypad amount and shorthand parser (S)

- **Slice:** S-P0-03
- **Refs:** F10 Manual entry; §5 Money; ADR-007; THREAT_MODEL 8.4
- **Depends on:** T-P0-013
- **Status:** todo
- **Goal:** Turn what users type on the keypad into exact whole-rupiah amounts.
- **Acceptance criteria:**
  - `parseAmountInput(text, currency)` returns Money in sen or a typed error: "50rb" becomes Rp 50.000 and "1,2jt" becomes Rp 1.200.000 (F10); the "000" key appends three zeros.
  - `id-ID` thousands separators ("1.250.000") are accepted; negatives, sub-rupiah input, empty input and values above the 18-digit bound are rejected; ambiguous forms are rejected rather than guessed.
  - Property tests (THREAT_MODEL 8.4 money-parser target): every formatted whole-rupiah amount parses back to itself; no input produces a non-integer, negative or out-of-range amount; the parser never throws an untyped error.
- **Verify:** `pnpm turbo run test --filter=@finly/domain`
- **Notes:** Captured bank formats ("Rp1.250.000,00", "IDR 1,250,000.00") belong to the `amount_id` normalizer in `packages/parsers` (S-P2-02), not here. T-P0-067 adds this parser as the first fuzzing target.

### T-P0-015 · `allocateLargestRemainder` (S)

- **Slice:** S-P0-03
- **Refs:** §5 Money (split unit); ADR-006; GAP-002 (residue rule provisional); DATA_MODEL 1.5
- **Depends on:** T-P0-013, T-P0-008
- **Status:** todo
- **Goal:** Split a total into shares that always sum exactly, the same way on every device.
- **Acceptance criteria:**
  - `allocateLargestRemainder(total, weights, unit, order)` on bigint floors each share to the unit, then gives the remaining units one at a time to the largest fractional remainders, ties broken by position ascending and then participant id (ADR-006).
  - Units Rp 1, Rp 100, Rp 500 and Rp 1.000 are `100n`, `10000n`, `50000n` and `100000n` (DATA_MODEL 1.5).
  - A total that is not a multiple of the unit sends the sub-unit residue through the same order; its test is labelled "provisional, GAP-002".
  - Empty, all-zero or negative weights and mixed currencies are rejected.
  - Property tests: shares sum exactly to the total; results are deterministic; each share differs from its exact proportional share by less than one unit.
- **Verify:** `pnpm turbo run test --filter=@finly/domain`

### T-P0-016 · Local days, months and pay-cycle periods (S)

- **Slice:** S-P0-03
- **Refs:** §5 time; F12 start day; F14 month-to-date; ADR-010, ADR-011; DATA_MODEL 1.4
- **Depends on:** T-P0-003
- **Status:** todo
- **Goal:** Compute calendar values in the user's timezone from UTC instants with pure functions.
- **Acceptance criteria:**
  - Pure functions give the local day (`YYYY-MM-DD`) and month start of a UTC instant in Asia/Jakarta, Asia/Makassar and Asia/Jayapura through `Intl`; other zones are rejected (§5, ADR-011).
  - `periodFor(instant, startDay, tz)` returns the pay-cycle period for any start day from 1 to 31; a start day that does not exist in a month falls back to that month's last day (F12).
  - `monthToDateRange(instant, tz)` returns the same day range of the previous month, clamped at month end (F14).
  - Table-driven tests include a period starting on the 31st across February in a leap and a non-leap year, instants one minute either side of local midnight in each zone, and 31 March compared with February.
- **Verify:** `pnpm turbo run test --filter=@finly/domain`
- **Notes:** Timezone support on Hermes is unverified (ADR-011) and checked in T-P0-051.

### T-P0-017 · Recurring schedules and quiet hours (S)

- **Slice:** S-P0-03
- **Refs:** F15 (visible text), F4 quiet hours, F12 alerts; ADR-011; GAP-011, GAP-061
- **Depends on:** T-P0-016
- **Status:** todo
- **Goal:** Month-end-safe schedules and quiet-hour checks as pure, tested functions.
- **Acceptance criteria:**
  - `nextOccurrences(rule, from, tz, n)` supports monthly on a given day (the 31st falls back to the month's last day), weekly, yearly and every N days (F15 visible text); yearly on 29 February uses the same last-day fallback, recorded in ADR-011 as an engineering default.
  - Reminder offsets are data passed in (the visible F15 text gives three days before and one day before; the third offset is cut off after "and on the", GAP-011); the function applies offsets and never chooses them.
  - `isQuietHours(instant, tz)` is true from 21:00 to 08:00 local (F4); `nextAllowedAt()` returns the next 08:00 local.
  - Table-driven tests: monthly on the 31st through a year, yearly on 29 February, every N days across month ends, and quiet-hour edges at 20:59, 21:00, 07:59 and 08:00 in each zone.
- **Verify:** `pnpm turbo run test --filter=@finly/domain`
- **Notes:** What the rest of F15 does with occurrences is GAP-011, and which pushes respect quiet hours is GAP-061; neither affects this pure math.

---

## S-P0-04 Split engine and debt simplification core

### T-P0-018 · Exact rational arithmetic (S)

- **Slice:** S-P0-04
- **Refs:** ADR-033
- **Depends on:** T-P0-003, T-P0-008
- **Status:** todo
- **Goal:** Exact fractions so the split engine never rounds before the final allocation.
- **Acceptance criteria:**
  - `Rational` with a bigint numerator and a positive bigint denominator, always reduced; add, subtract, multiply, divide by non-zero, compare, and floor to a unit.
  - Property tests: arithmetic identities hold on random values; the reduced form is canonical; flooring to a unit gives a value at most the input and within one unit of it.
- **Verify:** `pnpm turbo run test --filter=@finly/domain`

### T-P0-019 · Split engine: items, weights and discounts (M)

- **Slice:** S-P0-04
- **Refs:** F3 Review, Assignment modes, Rules; ADR-033 steps 1 to 3; GAP-002; DATA_MODEL `bill_items`, `item_assignments`, `bill_discounts`, `bill_participants`
- **Depends on:** T-P0-015, T-P0-018
- **Status:** todo
- **Goal:** Compute each participant's exact item subtotal after line and bill discounts.
- **Acceptance criteria:**
  - Input types mirror DATA_MODEL: items (`qtyMilli`, unit price, line total, line discount, tax-inclusive flag, position), assignments with positive integer weights, line- and bill-scope discounts as rate (bps) or amount, participants with position.
  - Step 1: item line totals after line discounts. Step 2: each participant's item subtotal, shared lines split by weight. Step 3: bill-scope discounts prorated by item subtotal. All in exact rationals (ADR-033).
  - Unassigned items are reported; with "bagi rata sisanya" they are split equally among all participants (F3).
  - Property tests: subtotals sum exactly to the discounted item total; doubling a weight doubles that participant's part of the line; a line assigned to one person goes wholly to them.
- **Verify:** `pnpm turbo run test --filter=@finly/domain`
- **Notes:** Money correctness: no rounding per item (ADR-033 rejects it). The order is provisional until §7 (GAP-002); only this module and its tests change if §7 differs.

### T-P0-020 · Split engine: charges and tax bases (M)

- **Slice:** S-P0-04
- **Refs:** F3 Rules ("Never hardcode tax or service rates"); ADR-033 steps 4 and 5; DATA_MODEL `bill_charges`; facts tax-pbjt, tax-ppn
- **Depends on:** T-P0-019
- **Status:** todo
- **Goal:** Apply service, taxes and other charges in bill order on their stated base, and allocate each one to participants.
- **Acceptance criteria:**
  - Charges of kind `service`, `tax_pb1`, `tax_ppn`, `packaging`, `delivery`, `tip` and `other` apply in position order, each as a rate in basis points or a fixed amount, on `subtotal` or `subtotal_plus_service` as the charge says (F3).
  - Tax-inclusive lines add no tax; the included tax is computed for explanation only (ADR-033).
  - Each charge is allocated in proportion to each participant's base, in exact rationals.
  - No rate is a constant in code (F3). A food-and-beverage tax above 10% sets a review flag (fact tax-pbjt); a PPN line is kept exactly as given (fact tax-ppn).
  - Table-driven tests: service then PB1 on subtotal plus service, PB1 on subtotal only, fixed delivery, a tax-inclusive line, and a charge with neither rate nor amount rejected; a property test shows allocated charges sum exactly to each charge's total.
- **Verify:** `pnpm turbo run test --filter=@finly/domain`

### T-P0-021 · Split engine: modes, rounding and exact shares (M)

- **Slice:** S-P0-04
- **Refs:** F3 Assignment modes, Summary, acceptance ("Totals reconcile"); §5 split unit; ADR-006, ADR-033 step 6; DATA_MODEL `bill_shares`; GAP-002
- **Depends on:** T-P0-020
- **Status:** todo
- **Goal:** Turn exact per-person amounts into whole-unit shares that sum exactly to the bill total, for every assignment mode.
- **Acceptance criteria:**
  - By-item, equal, custom-amount and percentage modes all feed the same final allocation (ADR-033); custom amounts that do not sum to the bill total, or percentages that do not sum to 10000 bps, are rejected with a typed error (how F3 resolves a remainder in those modes is part of GAP-002).
  - Final shares come from `allocateLargestRemainder` with the bill's rounding unit (Rp 1, 100, 500 or 1.000).
  - Output per participant matches `bill_shares`: items subtotal, discounts, charges, rounding adjustment and direction, total.
  - `reconcile(computedTotal, printedTotal)` returns a match or the difference for the badge ("Cocok dengan total struk" or "Selisih Rp 1.200"); a missing printed total is not a mismatch.
  - A skipped test file for the §7 worked example exists, with each case labelled "Blocked by GAP-002" or "Blocked by GAP-003" and no expected numbers (see T-P0-024).
  - Property tests over random bills: shares sum exactly to the bill total; the result is deterministic; each share is within one unit of its exact amount; totals equal items minus discounts plus charges plus or minus rounding per participant.
- **Verify:** `pnpm turbo run test --filter=@finly/domain`
- **Notes:** The server recomputes at publish and its result is authoritative (M-031, S-P5-01); the same function renders the live preview on devices.

### T-P0-022 · "kenapa segini?" breakdown (S)

- **Slice:** S-P0-04
- **Refs:** F3 Summary ("kenapa segini?"); ADR-033; DATA_MODEL `bill_shares.breakdown`
- **Depends on:** T-P0-021
- **Status:** todo
- **Goal:** Explain each share from the same computation that produced it.
- **Acceptance criteria:**
  - For each participant the engine returns a breakdown: each item with its weight and amount, the share of each discount and charge (service, tax), and the rounding adjustment.
  - The breakdown is a serializable value suitable for `bill_shares.breakdown`, so later engine changes never rewrite history.
  - Property test: every breakdown sums exactly to its share total.
- **Verify:** `pnpm turbo run test --filter=@finly/domain`

### T-P0-023 · Per-bill nets, circle balances and debt simplification (M)

- **Slice:** S-P0-04
- **Refs:** F3 Payers, F7 Simplify debts and acceptance, F8 Rules (multi-payer); ADR-034, ADR-035; DATA_MODEL 4 (reconciliation), 5.1, 5.2 row 10; GAP-002, GAP-003
- **Depends on:** T-P0-021
- **Status:** todo
- **Goal:** Derive obligations from what people paid and owe, and simplify open debts without changing anyone's net.
- **Acceptance criteria:**
  - Per bill and currency, each participant's net is N = amount paid − share − D_u, where D is the gap between what the payers paid and the sum of shares, split over payers in proportion to what they paid with `allocateLargestRemainder` (DATA_MODEL 5.1; provisional, GAP-002). Nets sum to zero.
  - Obligations come from the nets with the ADR-035 algorithm restricted to the bill (ADR-034, provisional until GAP-003); with a single payer each participant owes the payer exactly their share.
  - `netsFromObligations()` computes each member's balance per circle and currency from open obligations only.
  - ADR-035 simplification over `open` obligations per circle and currency repeatedly matches the largest debtor with the largest creditor, ties by user id, for the smaller amount; "Lunasi semua" is the resulting list of one transfer per pair (F7).
  - Property tests, including F7's acceptance "simplification preserves every member's net amount (property test)": nets and totals preserved, at most n−1 transfers, deterministic; circle balances equal the sum of open obligations; single-payer bills reduce to shares.
- **Verify:** `pnpm turbo run test --filter=@finly/domain`
- **Notes:** Guests are not circle members, so callers never pass their obligations to simplification (DATA_MODEL 5.3). Applying a simplification to ledgers is S-P5-11.

### T-P0-024 · §7 worked-example golden tests (S)

- **Slice:** S-P0-04
- **Refs:** F3 acceptance ("The worked example in Section 7 produces exactly the expected shares and obligations"); F8 acceptance (worked example ledgers, P5); ADR-033, ADR-034; GAP-002, GAP-003
- **Depends on:** T-P0-021, T-P0-023
- **Status:** blocked (GAP-002, GAP-003)
- **Goal:** Turn the skipped §7 cases into golden tests once §7 is restored.
- **Acceptance criteria:**
  - The Andi, Budi and Citra example from §7 runs through the engine and produces exactly the expected shares and obligations from the restored text.
  - The multi-payer settlement plan of §7 produces exactly its expected obligations.
  - Where §7 differs from ADR-033 or ADR-034, those ADRs are superseded or amended and only the split engine and nets functions change.
  - The ledger half of F8's acceptance stays with S-P5-01 and S-P5-10.
- **Verify:** `pnpm turbo run test --filter=@finly/domain`
- **Notes:** No expected numbers are invented before §7 returns. Until then the test report lists these cases as blocked, which the P0 and P5 checkpoints accept.

---

## S-P0-05 Database baseline, roles, RLS and ledger invariants

### T-P0-025 · `packages/db`, migration commands and the SQL-migration spike (M)

- **Slice:** S-P0-05
- **Refs:** §4 Data ("Drizzle ORM with SQL migrations"); ADR-022, ADR-012; M-079; DATA_MODEL 7.1; facts S4-14, S4-15, MOB-10
- **Depends on:** T-P0-003, T-P0-009
- **Status:** todo
- **Goal:** A reviewed, forward-only migration pipeline that can carry both Drizzle schema and hand-written SQL.
- **Acceptance criteria:**
  - drizzle-orm 0.45.3 or later and drizzle-kit 0.31.x (fact S4-14); schema in one file per domain.
  - `db:generate` writes SQL under `packages/db/migrations` for review; `db:migrate` applies it as `finly_migrator`; `db:check` fails on drift; `db:reset` refuses unless `FINLY_APP_ENV=local`.
  - Spike, recorded as an ADR-022 amendment: how hand-written SQL (triggers, constraint triggers, definer functions, views, grants) joins the same migration sequence with drizzle-kit 0.31.x, and whether each migration runs in a transaction (both unverified, DATA_MODEL 7.1). A throwaway migration with a trigger proves it and is then removed.
  - No down migrations; a test migrates an empty PostgreSQL 18 database from zero.
  - The team uses the 0.x docs or source, because Drizzle's default docs describe v1 (fact MOB-10).
- **Verify:** `pnpm stack:up`; `pnpm --filter @finly/db db:migrate`; `pnpm --filter @finly/db db:check`; `pnpm --filter @finly/db test`
- **Notes:** The 0.45.3 floor is a security control: 0.45.2 fixed an SQL-injection bug (M-079, fact S4-14).

### T-P0-026 · Standard columns and enum CHECKs from zod (S)

- **Slice:** S-P0-05
- **Refs:** DATA_MODEL 1.1, 1.2, 7.1; ADR-004, ADR-005
- **Depends on:** T-P0-025
- **Status:** todo
- **Goal:** Every table gets its standard columns and enum checks from one source.
- **Acceptance criteria:**
  - Helpers for `[id]` (uuid primary key filled by `newId()`, no database default), `[ts]` with the shared `set_updated_at()` trigger, `[c]`, `[v]` (`version >= 1`) and `[arch]`.
  - Enum columns are `text` with a CHECK generated from the zod enum in `@finly/validation`, named `<table>_<col>_check`; a changed enum yields a migration that replaces the CHECK as `NOT VALID` and then validates it (DATA_MODEL 7.1).
  - A test changes a fixture zod enum and sees `db:check` report drift.
- **Verify:** `pnpm --filter @finly/db test`; `pnpm --filter @finly/db db:check`
- **Notes:** No native PostgreSQL UUIDv7 default is relied on (ADR-005, unverified).

### T-P0-027 · Database roles, RLS helpers and the `test:rls` harness (M)

- **Slice:** S-P0-05
- **Refs:** §4 Data ("row-level security as defense in depth"); ADR-012, ADR-057; M-018; DATA_MODEL 1.12; fact S4-14
- **Depends on:** T-P0-026
- **Status:** todo
- **Goal:** Five least-privilege roles and a test harness that runs every policy as every role.
- **Acceptance criteria:**
  - Roles `finly_migrator` (owner, migrations only), `finly_app` (no BYPASSRLS), `finly_worker`, `finly_admin_ro` and `finly_admin_rw` exist locally and in CI; application roles have no DDL rights (M-018). Where roles are created (bootstrap script or drizzle-kit role management) is recorded as an ADR-057 amendment.
  - `app_user_id()` and readers for `app.guest_participant_id`, `app.staff_id` and `app.staff_role` are `SECURITY DEFINER`, `STABLE`, with a pinned `search_path`, owned by `finly_migrator`.
  - Policies are declared with `pgPolicy` and `pgRole` in schema code (fact S4-14), and the generated SQL is reviewed.
  - `test:rls` connects as each of the five roles and checks a table of expected outcomes per policy code in DATA_MODEL 1.12; a policy code without cases fails the suite. Here it covers a test-only fixture table with `own` and `system` policies.
  - As `finly_app` without `app.user_id`, queries return no rows (fail closed, ADR-012).
- **Verify:** `pnpm --filter @finly/db db:migrate`; `pnpm --filter @finly/db test:rls`
- **Notes:** Membership helpers (`is_circle_member`, `can_view_bill` and others) arrive with their tables.

### T-P0-028 · Repository transaction wrapper with `SET LOCAL` context (S)

- **Slice:** S-P0-05
- **Refs:** ADR-012, ADR-057; M-018; ARCHITECTURE 5.3
- **Depends on:** T-P0-027, T-P0-010
- **Status:** todo
- **Goal:** Every database call runs in a transaction with the right role and context, and nothing can bypass it.
- **Acceptance criteria:**
  - `@finly/backend` offers `withUserTx`, `withGuestTx`, `withStaffTx` and `withSystemTx`, each on the pool of its role, setting context with `SET LOCAL` (ADR-057); a test runs two transactions on one pooled connection and shows no setting leaks.
  - `switchUser(tx, userId)` changes `app.user_id` inside one transaction for cross-user business events (ARCHITECTURE 5.3).
  - Pools are private to the module and take credentials from environment configuration only; a test shows repository code cannot obtain a raw pool.
- **Verify:** `pnpm --filter @finly/backend test:integration`

### T-P0-029 · `users` and `profiles` stubs (S)

- **Slice:** S-P0-05
- **Refs:** §5 Identity; DATA_MODEL 3.1 `users`, `profiles`; ADR-016 (`change_seq`)
- **Depends on:** T-P0-027
- **Status:** todo
- **Goal:** The identity rows that ledger, feed and seed tables need.
- **Acceptance criteria:**
  - `users` with `status`, `change_seq`, `is_demo` and `last_active_at` as in DATA_MODEL; RLS `own` on `id`. `date_of_birth` is added only if GAP-034 chooses it.
  - `profiles` with `user_id` (unique), `display_name`, `username` unique on `lower(username)`, `locale` (`id` default, `en`), `timezone` (Asia/Jakarta default, Asia/Makassar, Asia/Jayapura) and `[v]`; RLS `own`. Privacy settings, privacy mode, onboarding state and avatar are added by the P1 and P4 slices that use them.
  - `test:rls` shows a user reads and updates only their own rows as `finly_app`.
- **Verify:** `pnpm --filter @finly/db db:migrate`; `pnpm --filter @finly/db test:rls`

### T-P0-030 · Ledger tables (M)

- **Slice:** S-P0-05
- **Refs:** §5 Ledger; ADR-008, ADR-009, ADR-010, ADR-064; DATA_MODEL 3.5, 1.5; invariants I-2, I-8
- **Depends on:** T-P0-029
- **Status:** todo
- **Goal:** Per-user double-entry tables whose keys make cross-user and cross-currency lines impossible.
- **Acceptance criteria:**
  - `ledger_accounts` with the §5 types and subtypes plus `emoney_card`, `investment` and `loan` (ADR-009), `ledger_accounts_type_subtype_check`, credit-card and paylater fields only on their subtypes, UNIQUE (`id`, `owner_user_id`, `currency`), the partial uniques of DATA_MODEL 3.5, and no balance column. The `category` subtype and its `category_id` check arrive with `categories` in S-P1-02.
  - `counterparties` (kinds `user`, `guest`, `named`); the FK to `bill_participants` arrives in P5.
  - `journal_entries` with kind, status, source (including `android_share` and `web_upload`, ADR-064), `occurred_at`, `posted_at`, `voided_at`, `void_reason`, `description`, `note`, `reverses_entry_id` (unique), `adjusts_entry_id`, `supersedes_entry_id`, `refund_of_entry_id`, `created_by_user_id`, `created_xact`, `idempotency_key` unique per owner (I-8), the status and reversal checks, and UNIQUE (`id`, `owner_user_id`).
  - `journal_lines` with non-zero `amount_minor` and the composite FKs to entry and account (I-2); `ledger_daily_aggregates` with non-negative sums, `refund_credit_minor <= credit_minor` and UNIQUE (`ledger_account_id`, `day_on`).
  - Link and annotation columns whose tables do not exist yet (`merchant_id`, `attachment_id`, `bill_id`, `settlement_id`, `obligation_id`, `debt_simplification_id`, `recurring_occurrence_id`, `bank_registry_entry_id`) are added with their FKs by the tasks that create those tables.
  - RLS `own` on all five tables, covered by `test:rls`. Tests: a line on another user's account fails, and a line whose currency differs from its account's fails (I-2).
- **Verify:** `pnpm --filter @finly/db db:migrate`; `pnpm --filter @finly/db test:rls`; `pnpm --filter @finly/db db:check`

### T-P0-031 · Invariants I-1 and I-3: balanced entries, immutable lines (M)

- **Slice:** S-P0-05
- **Refs:** §5 Ledger ("the lines of every entry sum to zero per currency. Posted lines are never edited"); ADR-008; M-028; DATA_MODEL 4 (I-1, I-3)
- **Depends on:** T-P0-030
- **Status:** todo
- **Goal:** The database rejects any unbalanced entry at commit and any change to a line.
- **Acceptance criteria:**
  - Deferred constraint triggers `journal_lines_balanced_check` and `journal_entries_has_lines_check` raise `journal_entry_unbalanced` at COMMIT when an entry's lines do not sum to zero per currency or it has fewer than two lines (DATA_MODEL I-1).
  - `journal_lines_immutable_check` raises `journal_lines_immutable` on UPDATE or DELETE of a line; a line may be inserted only in the transaction that inserted its entry (`created_xact = pg_current_xact_id()`). The `xid8` approach is confirmed by this spike and recorded in ADR-008.
  - `test:invariants`: an unbalanced entry fails at commit, not at insert; an entry balanced per currency across two currencies commits; a single-line entry fails; UPDATE of a posted line raises; adding a line to an entry committed earlier raises. Each case runs as `finly_app` and `finly_worker`.
- **Verify:** `pnpm --filter @finly/db test:invariants`
- **Notes:** This is the P0 checkpoint's "unbalanced entry rejected at commit, posted line immutable". The balance-equals-lines property test (F10, I-6, I-7) comes with `postEntries()` in S-P1-02.

### T-P0-032 · Invariants I-4 and I-5, append-only tables and the deletion exception (M)

- **Slice:** S-P0-05
- **Refs:** §5 Ledger ("corrections are reversing or adjusting entries"); ADR-008, ADR-053, ADR-058; M-028; DATA_MODEL 1.2, 3.8 `deletion_requests`, 3.9, 4 (I-4, I-5, exception for account deletion)
- **Depends on:** T-P0-031
- **Status:** todo
- **Goal:** Entries change only along allowed transitions, corrections go through reversals, and only the account-deletion job can delete ledger rows.
- **Acceptance criteria:**
  - `journal_entries_transition_check` allows only the DATA_MODEL 3.9 transitions; `posted` to `void` only when a reversal with `reverses_entry_id = OLD.id` exists in the same transaction.
  - On a posted entry only annotation columns may change (`description`, `note` now; `merchant_id`, `attachment_id` when added) (ADR-058). The trigger compares the whole row except an explicit allowlist, so a column added later is immutable by default; `test:invariants` enumerates columns from the catalog and asserts that every non-allowlisted column raises.
  - A reversal has the same owner as its target and the target counts (I-5); UNIQUE `reverses_entry_id` blocks a second reversal.
  - `deletion_requests` exists as in DATA_MODEL 3.8 with its 3.9 transition trigger. DELETE on entries and lines raises except as `finly_worker` while the owner's request is `running`.
  - A shared append-only trigger for `[c]` tables rejects UPDATE and DELETE, except DELETE by `finly_worker` during account deletion or a retention purge; the purge marker is a `SET LOCAL` setting that only the worker wrapper sets, and the check also requires `current_user = 'finly_worker'` (recorded in ADR-058).
- **Verify:** `pnpm --filter @finly/db test:invariants`; `pnpm --filter @finly/db test:rls`
- **Notes:** The deletion job itself is S-P7-01 (M-087).

### T-P0-033 · Platform tables: idempotency keys, outbox, change feed, audit log, data keys (M)

- **Slice:** S-P0-05
- **Refs:** ADR-013, ADR-016, ADR-019, ADR-048, ADR-059, ADR-060; M-028, M-085; DATA_MODEL 3.8
- **Depends on:** T-P0-029, T-P0-032
- **Status:** todo
- **Goal:** The tables behind safe retries, side effects, sync and audit exist with their policies.
- **Acceptance criteria:**
  - `idempotency_keys` as in DATA_MODEL 3.8: principal types `user`, `guest`, `staff`; the key format CHECK; UNIQUE (`principal_type`, `principal_id`, `key`); `expires_at` 30 days after creation. RLS: `own` for user rows, staff rows only through `finly_admin_rw`, `system` for the purge.
  - `outbox_events` with an ids-only payload under a size CHECK, `trace_context`, dispatch columns and the partial index on undispatched rows; RLS `system`, with INSERT only for `finly_app`.
  - `change_feed` with UNIQUE (`user_id`, `seq`) and UNIQUE (`user_id`, `source_event_id`, `entity_type`, `entity_id`), and a function that issues the next `seq` under a lock on the user's row (`users.change_seq`). A test with parallel transactions shows sequence numbers commit in order and none is skipped (ADR-059).
  - `audit_logs` append-only with size-capped `metadata`, INSERT only for `finly_app` (M-085); `data_keys` reachable only through definer functions.
  - `test:rls` covers every table for every role; `test:invariants` shows UPDATE and DELETE on `audit_logs` raise.
- **Verify:** `pnpm --filter @finly/db db:migrate`; `pnpm --filter @finly/db test:rls`; `pnpm --filter @finly/db test:invariants`

### T-P0-034 · DEMO seed and database CI gates (S)

- **Slice:** S-P0-05
- **Refs:** §0.10; ADR-056; M-082; DATA_MODEL 7.1, 7.2
- **Depends on:** T-P0-006, T-P0-010, T-P0-032, T-P0-033
- **Status:** todo
- **Goal:** Clearly labelled demo data locally, and the database gates on every relevant pull request.
- **Acceptance criteria:**
  - `db:seed` refuses to start when `FINLY_APP_ENV` is `staging` or `production` (M-082) and a second run changes nothing.
  - It creates DEMO users (`is_demo = true`, display names starting "DEMO") with profiles in each supported timezone. Contact data waits for `auth_identities` (S-P1-01) and uses only DEMO patterns; ledger data waits for the real posting code (S-P1-02), so every seeded ledger comes from it (DATA_MODEL 7.2).
  - A CI job for pull requests touching `packages/db` or `packages/validation` runs, on a fresh PostgreSQL 18: `db:migrate`, `db:check`, `db:seed`, `test:rls`, `test:invariants`.
- **Verify:** `pnpm --filter @finly/db db:reset`; `pnpm --filter @finly/db db:migrate`; `pnpm --filter @finly/db db:seed`; `FINLY_APP_ENV=production pnpm --filter @finly/db db:seed` (must fail)

---

## S-P0-06 API skeleton and OpenAPI 3.1 contract pipeline

### T-P0-035 · NestJS 12 on Fastify 5, the ESM spike and `/v1/health` (M)

- **Slice:** S-P0-06
- **Refs:** §4 services/api; ADR-003, ADR-014; API 1.1, 2.2; facts S4-01, S4-10
- **Depends on:** T-P0-028, T-P0-009
- **Status:** todo
- **Goal:** A running API process with a health route, built in the module format the spike proves.
- **Acceptance criteria:**
  - `services/api` (`@finly/api`) on `@nestjs/core` and `@nestjs/platform-fastify` 12.1.1 with fastify 5.12.5 on Node 24 (fact S4-10).
  - ESM spike: the app and the `@nestjs/swagger` 12.0.2 plugin build and run as ESM; otherwise the service builds as CJS and consumes ESM packages through `require(esm)`. The result is an ADR-003 amendment.
  - `GET /v1/health` (auth none) returns 200 when PostgreSQL and Valkey answer and 503 `unavailable` otherwise, with no versions, hostnames or error text. `getHealth` is added to API.md 2.3.1, which does not list it today.
  - The local port is fixed and recorded in API.md 1.1 and 2.2 (the outline's default is 3000) and in `AGENTS.md`.
  - Shutdown closes pools cleanly; `pnpm dev` starts the API against the local stack.
- **Verify:** `pnpm --filter @finly/api test`; `pnpm --filter @finly/api test:integration`; `pnpm dev`

### T-P0-036 · OpenAPI 3.1 emit and validate (M)

- **Slice:** S-P0-06
- **Refs:** §4 ("REST with OpenAPI 3.1 as the contract"); ADR-015; API 2.1; conflict C4; facts S4-11, S4-17
- **Depends on:** T-P0-035
- **Status:** todo
- **Goal:** Prove that the routes emit a valid OpenAPI 3.1 document and make drift fail CI.
- **Acceptance criteria:**
  - `DocumentBuilder.setOpenAPIVersion('3.1.0')` with an explicit `standardSchemaConverter` that calls zod-openapi 6.0.2 with `openapiVersion: '3.1.0'`; Nest's built-in zod conversion and `nestjs-zod` are not used (fact S4-11).
  - Route decorators carry the `x-api` object of API 2.1. `openapi:emit` writes the document to a committed file; `openapi:validate` validates it as OpenAPI 3.1 with a validator chosen here (unverified) and fails on a 3.0-dialect fixture such as `nullable: true`.
  - CI fails when the committed document differs from a fresh emit.
  - The spike result, and the fallback to `@asteasolutions/zod-to-openapi` 9.1.0 with its 3.1 generator outside Nest if needed, are recorded as an ADR-015 amendment.
- **Verify:** `pnpm --filter @finly/api openapi:emit`; `pnpm --filter @finly/api openapi:validate`; `git diff --exit-code services/api`

### T-P0-037 · Generated api-client (S)

- **Slice:** S-P0-06
- **Refs:** §4 packages/api-client; ADR-015; facts S4-04, S4-18
- **Depends on:** T-P0-036
- **Status:** todo
- **Goal:** Typed client code generated from the contract and shared by mobile and web.
- **Acceptance criteria:**
  - `packages/api-client` generates types with openapi-typescript 7.13.0 running on TypeScript 6.0.x (its peer range says `^5.x`, fact S4-18) and exposes an openapi-fetch 0.17.0 client with thin TanStack Query helpers; generated code is committed.
  - If openapi-typescript fails on TypeScript 6.0.x, orval 8.38.0 replaces it; the result is an ADR-015 amendment.
  - A type-level test calls `GET /v1/health` through the client.
  - CI regenerates the client and fails on any diff.
- **Verify:** `pnpm --filter @finly/api-client generate && git diff --exit-code packages/api-client`

### T-P0-038 · zod validation, response serialization and problem+json errors (M)

- **Slice:** S-P0-06
- **Refs:** §0.8; ADR-014, ADR-060; M-022; API 1.7, 1.10; facts S4-10, S4-17
- **Depends on:** T-P0-036, T-P0-013
- **Status:** todo
- **Goal:** One set of zod schemas validates input, shapes output and keeps errors free of personal and financial data.
- **Acceptance criteria:**
  - `@finly/validation` on zod 4.6.5 exports `Money` (the `amountMinor` string pattern and currency), UUID ids, RFC 3339 instants, local dates, `Problem` and the API 1.7 error-code enum.
  - Nest 12's `StandardSchemaValidationPipe` validates requests and strips unknown fields; `StandardSchemaSerializerInterceptor` serializes each response through the route's schema, so fields outside it never leave (M-022, fact S4-10).
  - Every error is `application/problem+json` with `type`, `title`, `status`, `code`, `detail`, `traceId`, `errors[]` (JSON Pointer paths) and only the extensions API 1.7 allows; unexpected errors become `500 internal_error` with no message or stack.
  - Tests: an invalid body yields `422 validation_failed` whose body contains none of the submitted values; a thrown error containing an amount and a phone number yields a body with neither.
- **Verify:** `pnpm --filter @finly/api test`; `pnpm --filter @finly/validation test`
- **Notes:** These error-body cases join `test:scrub` in T-P0-059.

### T-P0-039 · `Idempotency-Key` on every mutating request (M)

- **Slice:** S-P0-06
- **Refs:** §4 local-first; F10 acceptance ("Retrying a sync after a network failure never duplicates a transaction"); ADR-014, ADR-060; M-029; API 1.4
- **Depends on:** T-P0-038, T-P0-033, T-P0-028
- **Status:** todo
- **Goal:** Retried writes replay the first result instead of applying twice.
- **Acceptance criteria:**
  - POST, PUT, PATCH and DELETE by a user, guest or staff principal need an `Idempotency-Key` (UUIDv7, or 16 to 64 characters of `[A-Za-z0-9-]`); a missing key returns `428 idempotency_key_missing`. Routes marked `idem: none` in `x-api` are exempt and never write `idempotency_keys`.
  - Keys are scoped per principal and stored with the route, the request hash and the final status and body for 30 days. For routes marked `sensitive` the hash covers route and path parameters only, never the body.
  - A completed repeat replays status and body with `Idempotent-Replayed: true`; a repeat while the first runs gets `409 request_in_progress` with `Retry-After`; the same key with a different request gets `422 idempotency_key_reused`. Status 500 and above, 401, `403 recent_auth_required`, 423 and 429 are not stored.
  - Integration tests with test-only routes and a test principal cover every rule above, show the handler ran once on replay, and show two principals using the same key do not collide.
- **Verify:** `pnpm --filter @finly/api test:integration`
- **Notes:** M-029. Revealed payment details can never land in stored responses because reveal routes are `idem: none` (API 1.4). The 30-day purge joins the `retention-purge` job when it is built.

### T-P0-040 · Request transaction, ETag/If-Match and cursor pagination (M)

- **Slice:** S-P0-06
- **Refs:** ADR-012, ADR-014, ADR-017, ADR-060; API 1.5, 1.6, 1.11
- **Depends on:** T-P0-038, T-P0-028
- **Status:** todo
- **Goal:** Shared request plumbing for RLS context, optimistic concurrency and paging.
- **Acceptance criteria:**
  - Each request's service work runs in one transaction through the repository wrapper; an authenticated principal sets `app.user_id`, and unauthenticated routes run without user context.
  - Versioned resources return `ETag: "<version>"`; writes without `If-Match` get `428 precondition_required`; a mismatch gets `409 version_conflict` with `currentVersion` and the current ETag, never the representation (ADR-060); a matching `If-None-Match` on GET gets 304.
  - `Cache-Control` follows API 1.11.
  - Cursor pagination: an opaque base64url cursor of sort key plus id, `limit` 50 by default and at most 200, `{ data, nextCursor }` responses; an invalid cursor gets `422 validation_failed`.
  - Tests with fixture routes cover each rule.
- **Verify:** `pnpm --filter @finly/api test`; `pnpm --filter @finly/api test:integration`

### T-P0-041 · Rate limits in Valkey (S)

- **Slice:** S-P0-06
- **Refs:** API 1.8; ADR-019; M-077
- **Depends on:** T-P0-035
- **Status:** todo
- **Goal:** Per-route limits by id, enforced with counters that always expire.
- **Acceptance criteria:**
  - A guard applies the limit named in a route's `x-api.rate`, or the default per-user ceiling, with Valkey counters that always carry a TTL (ADR-019).
  - A limited request gets `429 rate_limited` with `Retry-After` and `limit`.
  - The client IP comes only from the trusted proxy header configured per environment; a test shows a spoofed header from an untrusted peer is ignored.
  - Values use the API 1.8 engineering defaults as compiled values; T-P0-063 makes them remote config.
- **Verify:** `pnpm --filter @finly/api test:integration`

### T-P0-042 · `test:authz` registry skeleton (S)

- **Slice:** S-P0-06
- **Refs:** F6 acceptance (the matrix test starts here); ADR-036; M-015, M-017; API 5.4; THREAT_MODEL 8.1
- **Depends on:** T-P0-036
- **Status:** todo
- **Goal:** No route can ship without an authorization row.
- **Acceptance criteria:**
  - `test:authz` builds its cases from the emitted OpenAPI document and fails when an operation lacks `x-api.who` (or `auth: none`) or has no matrix row (M-017); a fixture operation without a row proves the failure.
  - The THREAT_MODEL 8.1 viewer roles exist as fixture data; `getHealth` has its row now, and each later route task adds its own.
  - A schema check fails if any response schema other than `PaymentMethodRevealed` contains `accountNumber`, `holderName`, `qrisImage` or `flipRequestUrl` (API 5.4).
  - The suite runs in the CI contract-and-safety stage.
- **Verify:** `pnpm --filter @finly/api test:authz`
- **Notes:** Realtime events, push templates, export kinds and guest routes join the registry when they exist (P4, P5); the full F6 matrix is S-P5-13.

---

## S-P0-07 Worker, outbox relay, inbound-email and ML skeletons

### T-P0-043 · Worker on BullMQ 6 and Valkey (S)

- **Slice:** S-P0-07
- **Refs:** §4 services/worker; ADR-019; M-078; ARCHITECTURE 1.3; facts S4-13, INF-04
- **Depends on:** T-P0-028, T-P0-009
- **Status:** todo
- **Goal:** A worker process that only runs on a Valkey configured for queues.
- **Acceptance criteria:**
  - `services/worker` (`@finly/worker`) is a Nest application context with `@nestjs/bullmq` 12.0.0 and bullmq 6.3.x (fact S4-13).
  - At startup it reads `maxmemory-policy` and refuses to start unless it is `noeviction` (fact INF-04); a test starts it against a Valkey with another policy.
  - Queue names follow `<area>-<job>` (ARCHITECTURE 1.3); each queue has a concurrency limit, a job timeout and bounded retries with backoff (M-078 baseline).
  - Database access goes only through the repository wrapper as `finly_worker`; `pnpm dev` starts the worker.
- **Verify:** `pnpm --filter @finly/worker test`; `pnpm --filter @finly/worker test:integration`

### T-P0-044 · Outbox writer and relay (M)

- **Slice:** S-P0-07
- **Refs:** ADR-019, ADR-057; M-029; ARCHITECTURE 4.0, 5.5; DATA_MODEL 3.8 `outbox_events`
- **Depends on:** T-P0-033, T-P0-035, T-P0-043
- **Status:** todo
- **Goal:** Side effects leave the database only after the transaction that caused them commits.
- **Acceptance criteria:**
  - `writeOutbox(tx, event)` in `@finly/backend` inserts into `outbox_events` in the caller's transaction; each event type has a zod payload schema holding ids and versions only; `type` is `<entity>.<past_verb>`.
  - The relay runs in the API process on the `finly_worker` pool (ADR-057), claims undispatched rows whose `available_at` has passed with `SELECT ... FOR UPDATE SKIP LOCKED`, enqueues one job per event carrying the event id, and sets `dispatched_at`; on enqueue failure it increments `attempts`, records `last_error_code` and backs off.
  - Tests: a rolled-back transaction leaves no outbox row and no job; two relays running at once never enqueue the same event twice in one pass.
  - Realtime hints from the relay are added with the gateway in S-P4-01.
- **Verify:** `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/worker test:integration`

### T-P0-045 · Idempotent handlers and the DEMO outbox job (S)

- **Slice:** S-P0-07
- **Refs:** ADR-019; M-029, M-078; DATA_MODEL 7.3 (re-dispatch after Valkey loss)
- **Depends on:** T-P0-044
- **Status:** todo
- **Goal:** Prove that a re-dispatched event has its effect exactly once.
- **Acceptance criteria:**
  - Handlers record completion keyed UNIQUE on (handler name, outbox event id) in the same transaction as their effect, so a duplicate delivery commits nothing new. ADR-019 names no mechanism, so this is recorded as an ADR-019 amendment and the table is added to DATA_MODEL 3.8.
  - A DEMO event type (`system.demo_pinged`), registered only when `FINLY_APP_ENV` is `local` or `dev`, has a handler that writes one `audit_logs` row with ids only.
  - Integration test: the event is dispatched, then re-dispatched by clearing `dispatched_at` (the DATA_MODEL 7.3 path after Valkey loss); exactly one audit row exists and the second job completes as a no-op.
- **Verify:** `pnpm --filter @finly/worker test:integration`

### T-P0-046 · inbound-email skeleton with `.eml` fixtures (S)

- **Slice:** S-P0-07
- **Refs:** §4 services/inbound-email; F1 Email forwarding ("Drop everything else immediately"); ADR-028, ADR-056, ADR-057; M-045, M-047
- **Depends on:** T-P0-011, T-P0-028
- **Status:** todo
- **Goal:** The inbound-email process reads a fixture message from the local store and deletes it without keeping or logging anything.
- **Acceptance criteria:**
  - `services/inbound-email` (`@finly/inbound-email`) consumes messages from an `InboundMessageSource` interface. The local adapter reads object keys from a local queue that a fixture command fills after uploading a `.eml` to the local bucket, the same shape as ADR-028's S3-then-queue path; the SQS adapter comes in S-P3-01.
  - With no inbound addresses yet, every message counts as mail to an unknown address: the object is deleted at once and a counter increments (F1, M-045). No header, address or body is logged or stored.
  - Integration test: a fixture `.eml` is read and deleted, the counter is 1, and the process log contains no string from the fixture.
  - Runs as `finly_worker` (ADR-057); `pnpm dev` starts it.
- **Verify:** `pnpm --filter @finly/inbound-email test:integration`
- **Notes:** mailauth 7.1.0 and postal-mime 4.0.0 arrive in S-P3-01, where they are first used; mailauth's licence is GAP-042.

### T-P0-047 · ML service skeleton on Python 3.14 (M)

- **Slice:** S-P0-07
- **Refs:** §4 services/ml; ADR-003, ADR-032; M-051; GAP-004; facts S4-03, S4-20
- **Depends on:** T-P0-006
- **Status:** todo
- **Goal:** An internal FastAPI service that only the worker can call, built and tested in the same gate as everything else.
- **Acceptance criteria:**
  - `services/ml` is the Python package `finly_ml`, managed with uv on Python 3.14 with FastAPI 0.141.x, Pydantic 2.13.x and uvicorn 0.54.0 pinned in the uv lockfile (fact S4-20).
  - `GET /health` is open; every other route requires the worker's service credential and returns 401 without it. The mechanism is recorded as an ADR-032 amendment (M-051).
  - Lint, type check and pytest run inside `pnpm verify` through turbo (turbo 2.11's uv support evaluated, fact S4-03, otherwise a package script); `pnpm dev` starts the service in fixture mode.
  - Wheel spike: every dependency installs from wheels on Python 3.14 in the CI image and the container base image, recorded in ADR-003. OCR and model libraries are not chosen until GAP-004 closes, so their wheel check repeats then, with 3.13 as the fallback (ADR-003).
  - `uv run python -m finly_ml.export_openapi` writes the service's OpenAPI snapshot to a committed file.
  - Tests make no network calls and load no model files.
- **Verify:** `(cd services/ml && uv run pytest)`; `(cd services/ml && uv run python -m finly_ml.export_openapi)`; `pnpm verify`

### T-P0-048 · ML contract check and fixture client (S)

- **Slice:** S-P0-07
- **Refs:** §0.8; ADR-032, ADR-056; M-049; ARCHITECTURE 2.3
- **Depends on:** T-P0-047, T-P0-043
- **Status:** todo
- **Goal:** The worker treats every ML response as untrusted and can run end to end against fixtures.
- **Acceptance criteria:**
  - The worker's `MlClient` validates every response with zod schemas in `@finly/validation`; a CI check reconciles those schemas with the exported snapshot and fails on drift (ARCHITECTURE 2.3).
  - Fixture mode (local and dev, ADR-056) serves recorded responses including a failure, a malformed body and a timeout; malformed bodies are rejected and never partly applied (M-049); timeouts are bounded.
  - The client sends the service credential; the production guard refuses the fixture mode (T-P0-010).
  - The `ReceiptExtractionProvider`, `ParsingFallbackProvider` and `CategoryClassifier` interfaces are added by S-P3-04, S-P5-04 and S-P2-04 when first used (§0.7).
- **Verify:** `pnpm --filter @finly/worker test`; `pnpm --filter @finly/worker test:integration`

---

## S-P0-08 Client shells

### T-P0-049 · Mobile shell on Expo SDK 57 (M)

- **Slice:** S-P0-08
- **Refs:** §4 apps/mobile; ADR-021, ADR-054; facts MOB-01, MOB-02, MOB-03, MOB-04, MOB-06, MOB-07, MOB-08, MOB-11, MOB-19
- **Depends on:** T-P0-003, T-P0-006
- **Status:** todo
- **Goal:** A development build on Android and iOS that opens to the signed-out screen.
- **Acceptance criteria:**
  - `apps/mobile` (`@finly/mobile`) on expo ~57.0.25 (at least 57.0.23), React Native 0.86.3 and React 19.2.3, with the New Architecture and Hermes V1 and no JSC fallback (facts MOB-01, MOB-02, MOB-19).
  - iOS deployment target 16.4; Android minSdk 24 and compile and target SDK 36 (facts MOB-03, MOB-04); `ios.enableSceneSupport` set through `expo-build-properties` (fact MOB-06).
  - expo-router 57.0.23 with full hrefs; a signed-out route renders; the `@react-navigation/*` ban passes (fact MOB-07). The React Native tsconfig preset is added.
  - `eas.json` has development, preview and production profiles on the images `macos-tahoe-26.5-xcode-26.6` and `ubuntu-26.04-jdk-17-ndk-r27b-sdk-57` (fact MOB-08); EAS Update is not configured for production (ADR-054).
  - Whether native directories are generated at build time or committed is decided and recorded as an ADR-021 amendment.
  - Development builds run on an Android emulator and an iOS simulator; `pnpm --filter @finly/mobile start` serves them. Expo Go is not used (fact MOB-11).
- **Verify:** `pnpm --filter @finly/mobile test`; `eas build --profile development --platform android`; `eas build --profile development --platform ios`

### T-P0-050 · i18n catalogs and use-intl on mobile (S)

- **Slice:** S-P0-08
- **Refs:** §1 Languages; §4 packages/i18n; ADR-050; API 1.9; fact S4-09
- **Depends on:** T-P0-049
- **Status:** todo
- **Goal:** Bahasa Indonesia first, English second, from one catalog.
- **Acceptance criteria:**
  - `packages/i18n` holds ICU catalogs with `id` as the source and `en`, keys `<feature>.<screen>.<element>` (API 1.9); a test fails when an `id` key has no `en` message or a message does not parse as ICU.
  - Mobile uses use-intl 4.14.7; FormatJS polyfills load only when `shouldPolyfill` says so, with `id` and `en` data only (fact S4-09).
  - The signed-out screen is in Bahasa Indonesia by default with a switch to English; its accessibility labels come from the catalog.
  - Money and dates are formatted only through the `@finly/domain` and `@finly/i18n` helpers.
- **Verify:** `pnpm --filter @finly/i18n test`; `pnpm --filter @finly/mobile test`

### T-P0-051 · Hermes device spike: Intl, BigInt, time zones and secure random (S)

- **Slice:** S-P0-08
- **Refs:** ADR-005, ADR-006, ADR-011, ADR-050; facts S4-09 (partially verified), MOB-19
- **Depends on:** T-P0-050, T-P0-012, T-P0-013, T-P0-016
- **Status:** todo
- **Goal:** Confirm on real phones what the money, time and id code needs from Hermes.
- **Acceptance criteria:**
  - A diagnostics screen in development builds only runs the `@finly/domain` money and time table tests on a physical Android phone, an iPhone and the iOS 16.4 simulator, and reports which of `Intl.PluralRules`, `Intl.Locale`, `RelativeTimeFormat`, `ListFormat`, `NumberFormat` (`id-ID` currency) and `DateTimeFormat` with Asia/Jakarta, Asia/Makassar and Asia/Jayapura are native, whether `BigInt` works for `dinero.js/bigint`, and whether a secure random source exists for `newId()`.
  - "Rp 1.250.000" formats the same on both platforms and in Node (whitespace normalized).
  - The polyfill list is adjusted to the findings, and the result, with device models and OS versions, is recorded as amendments to ADR-050 and ADR-011.
  - The diagnostics screen is excluded from preview and production builds.
- **Verify:** `eas build --profile development --platform all`; the diagnostics run on each device, attached to the ADR

### T-P0-052 · SQLCipher and Drizzle on the device, and the secure-store wrapper (M)

- **Slice:** S-P0-08
- **Refs:** §4 local-first; ADR-016, ADR-022, ADR-023; M-012, M-068; DATA_MODEL 6.1, 6.2; facts MOB-09, MOB-10, MOB-16, MOB-18
- **Depends on:** T-P0-049
- **Status:** todo
- **Goal:** Prove an encrypted local database with on-device migrations before any feature stores data in it.
- **Acceptance criteria:**
  - A `secureStore` wrapper over expo-secure-store 57.0.4 stores values with `WHEN_UNLOCKED_THIS_DEVICE_ONLY` and is the only way the app reaches secure storage (fact MOB-16).
  - expo-sqlite 57.0.3 with `useSQLCipher`; a 256-bit random key is created on first launch, kept through the wrapper, and applied with `PRAGMA key` before any query (fact MOB-09).
  - drizzle-orm 0.45.3 with the expo driver and on-device `useMigrations` creates `sync_state` (DATA_MODEL 6.2); a second launch runs no migration (fact MOB-10).
  - Device test on Android and iOS: the database file copied off the device does not open without the key, and a wrong key fails.
  - The spike result is recorded as an ADR-022 amendment.
- **Verify:** `pnpm --filter @finly/mobile test`; `eas build --profile development --platform all`
- **Notes:** Keychain wipe after reinstall and backup exclusion are S-P1-04 (M-012, M-068). No financial data may ever go into Zustand `persist` (fact MOB-18).

### T-P0-053 · Design tokens for web and React Native (S)

- **Slice:** S-P0-08
- **Refs:** §4 packages/design-tokens; ADR-049; fact S4-06
- **Depends on:** T-P0-003
- **Status:** todo
- **Goal:** One token source compiled for Tailwind and React Native.
- **Acceptance criteria:**
  - Colour, spacing, radius and type-scale tokens are defined once and compiled to a Tailwind v4 `@theme` CSS block and a React Native object (fact S4-06).
  - A test checks both outputs have the same token names and values.
- **Verify:** `pnpm --filter @finly/design-tokens test`

### T-P0-054 · Web shell on Next.js 16.3 (M)

- **Slice:** S-P0-08
- **Refs:** §4 apps/web; §3.4; ADR-049, ADR-050; facts S4-05, S4-06, S4-07, S4-09
- **Depends on:** T-P0-053, T-P0-050
- **Status:** todo
- **Goal:** A responsive, localized web shell on the pinned stack.
- **Acceptance criteria:**
  - `apps/web` (`@finly/web`) on Next.js 16.3.6, moving to 16.3.7 once it is published on 2026-09-30 through the security fast lane (fact S4-05), with the App Router and React 19.3.0. The Next.js tsconfig preset is added.
  - Tailwind CSS 4.3.x configured CSS-first with the design-token `@theme` (fact S4-06); shadcn initialised with `-b radix` and `radix-ui` 1.6.7 behind the shadcn component layer (fact S4-07).
  - next-intl 4.14.7 with the shared catalogs; `id` by default, `en` by switch (fact S4-09).
  - The signed-out page works from 360 px to 1440 px and wider (§4); browsers below Chrome 111, Safari 16.4 or Firefox 128 get a plain unsupported notice (ADR-049).
  - `pnpm dev` serves the web app; its production build passes.
- **Verify:** `pnpm --filter @finly/web test`; `pnpm --filter @finly/web build`

### T-P0-055 · PWA manifest, offline shell and web security headers (S)

- **Slice:** S-P0-08
- **Refs:** §4 apps/web ("Installable PWA"); ADR-049; M-090; fact S4-08
- **Depends on:** T-P0-054
- **Status:** todo
- **Goal:** An installable web app whose service worker can never cache personal data.
- **Acceptance criteria:**
  - `app/manifest.ts` makes the app installable; `@serwist/turbopack` 9.5.12 precaches the app shell and serves an offline page (fact S4-08).
  - The service worker caches only the app shell and static assets, never API responses (M-090).
  - Responses carry CSP, HSTS, `frame-ancestors 'none'`, `Referrer-Policy` and `X-Content-Type-Options: nosniff` (M-090); a test asserts each header.
  - The `push` and `notificationclick` handlers are added in S-P4-03.
- **Verify:** `pnpm --filter @finly/web test`; `pnpm --filter @finly/web build`

### T-P0-056 · Admin shell with mock OIDC and the MFA check (M)

- **Slice:** S-P0-08
- **Refs:** §4 apps/admin; F20 (shell only); ADR-049, ADR-051; M-016; GAP-016, GAP-044
- **Depends on:** T-P0-054, T-P0-009
- **Status:** todo
- **Goal:** A separate staff app that refuses sign-in without MFA.
- **Acceptance criteria:**
  - `apps/admin` (`@finly/admin`) is a separate Next.js app on the web stack with its own local port and origin; its production domain waits for GAP-044.
  - A mock OIDC provider (tool chosen and justified, unverified) runs in `infra/local`; staff sign in through it and reach an empty signed-in shell.
  - The admin server refuses an ID token without an MFA assertion with a clear message; the production guard refuses the mock (T-P0-010).
  - The security headers of T-P0-055 apply.
- **Verify:** `pnpm --filter @finly/admin test`; `pnpm --filter @finly/admin build`
- **Notes:** The API-side token exchange (`POST /admin/v1/auth/token`) and `staff_accounts` arrive with S-P2-03, which completes M-016 ("checked at the API"). The staff identity provider for real environments is unverified (ADR-051).

### T-P0-057 · E2E and accessibility harness (M)

- **Slice:** S-P0-08
- **Refs:** F4 acceptance (E2E suites, filled in P5); ARCHITECTURE 5.9; ADR-003; M-090
- **Depends on:** T-P0-055, T-P0-056, T-P0-050
- **Status:** todo
- **Goal:** The E2E suites that P1 to P5 fill in exist and run in CI.
- **Acceptance criteria:**
  - A web and admin E2E tool and a mobile E2E tool are chosen and justified (both unverified) and recorded as an ADR; `test:e2e` exists for `@finly/web`, `@finly/admin` and `@finly/mobile`.
  - An automated accessibility checker (unverified) runs inside the web and admin suites (ARCHITECTURE 5.9); a mobile check covers labels and roles on the signed-out screen. No conformance level is asserted, because the spec names none.
  - Smoke cases: the web signed-out page in `id` and `en` at 360 px and 1440 px with the T-P0-055 headers; admin sign-in with and without MFA; the mobile development build reaches the signed-out screen in `id` and `en`.
  - The suites run in the CI integration-and-E2E stage against the local stack.
- **Verify:** `pnpm --filter @finly/web test:e2e`; `pnpm --filter @finly/admin test:e2e`; `pnpm --filter @finly/mobile test:e2e`

### T-P0-058 · Android manifest guard and 16 KB alignment check (M)

- **Slice:** S-P0-08
- **Refs:** §3.2; ADR-021, ADR-052; M-072, M-081; facts MOB-05, android-13-play-sms-policy, android-14-play-accessibility, android-24-sms-hard-restricted, STORE-01
- **Depends on:** T-P0-052, T-P0-006
- **Status:** todo
- **Goal:** Restricted permissions and misaligned native libraries fail the build, from the first build.
- **Acceptance criteria:**
  - `check:android-manifest` reads the merged manifest of the Android build and fails if it contains READ_SMS, RECEIVE_SMS, RECEIVE_MMS, RECEIVE_WAP_PUSH, BIND_ACCESSIBILITY_SERVICE, QUERY_ALL_PACKAGES, READ_CONTACTS or READ_PHONE_NUMBERS (ADR-052); a fixture manifest with each permission fails the check.
  - `check:16kb` runs `zipalign -v -c -P 16 4` or `check_elf_alignment` over the built APK, third-party `.so` files such as SQLCipher's included, and fails on any misaligned library (fact MOB-05); the first result is recorded in ADR-021.
  - CI starts EAS development builds for Android and iOS from `main` (M-081) and runs both checks on the Android artifact.
- **Verify:** `pnpm --filter @finly/mobile check:android-manifest`; `pnpm --filter @finly/mobile check:16kb`
- **Notes:** 16 KB support is required from 2027-02-01; native code Finly compiles itself needs the NDK r27 linker flags (fact MOB-05).

---

## S-P0-09 Observability, analytics catalog and feature flags

### T-P0-059 · Structured logs, the allowlist redactor and `test:scrub` (M)

- **Slice:** S-P0-09
- **Refs:** §4 Observability; AGENTS.md boundaries; ADR-046; M-022, M-064; THREAT_MODEL 8.6
- **Depends on:** T-P0-035, T-P0-043, T-P0-046
- **Status:** todo
- **Goal:** Logs never carry money, names, account numbers or captured text, and a test proves it.
- **Acceptance criteria:**
  - A structured JSON logger (library chosen and justified, unverified) with an allowlist redactor: only named fields pass, and digit runs, phone numbers, emails and Rp amounts inside passed strings are masked (ADR-046).
  - api, worker and inbound-email log only through it; request and job logs carry route, status, duration and trace id, never bodies. Debug logging is off outside `local` (M-064).
  - Shared PII fixtures (DEMO-pattern phones and emails, account numbers, names, Rp amounts, captured-text samples) live in one place.
  - `test:scrub` in each service sends the fixtures through logs and problem+json errors (T-P0-038) and fails on any leak; `pnpm turbo run test:scrub` runs in CI.
- **Verify:** `pnpm turbo run test:scrub`

### T-P0-060 · OpenTelemetry traces from API through worker and ML (M)

- **Slice:** S-P0-09
- **Refs:** §4 Observability; ADR-046; conflict Q10; facts S4-13, S4-20, S4-21
- **Depends on:** T-P0-059, T-P0-044, T-P0-048
- **Status:** todo
- **Goal:** One trace follows a request through the API, the outbox, a job and an ML call.
- **Acceptance criteria:**
  - `@opentelemetry/sdk-node` 0.222.0 in api, worker and inbound-email, with Fastify instrumentation added separately because auto-instrumentations-node has none (fact S4-21; the package is unverified); bullmq-otel 2.0.1 in the worker (fact S4-13); Python opentelemetry-sdk 1.45.0 in ml (fact S4-20).
  - An incoming `traceparent` is honoured; `writeOutbox` stores the trace context in `trace_context`; relay and worker continue that trace; the ML client propagates it; the api-client fetch wrapper sends `traceparent` from mobile and web, which only propagate (ADR-046).
  - Span attributes pass an allowlist: no bodies, SQL parameters, queue payloads or identifiers other than opaque ids.
  - An integration test follows one trace id from an API request through an outbox event, a worker job and an ML fixture call; `test:scrub` covers exported spans.
  - The local exporter and collector choice is recorded (the backend is pinned at build time, ARCHITECTURE 3.2).
- **Verify:** `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/worker test:integration`; `pnpm turbo run test:scrub`

### T-P0-061 · Sentry with explicit `dataCollection` and a shared scrubber (M)

- **Slice:** S-P0-09
- **Refs:** §4 Observability; ADR-046; M-064, M-066; GAP-037; conflict Q10; fact S4-22
- **Depends on:** T-P0-059, T-P0-049, T-P0-054, T-P0-056
- **Status:** todo
- **Goal:** Error tracking that collects nothing personal on any runtime.
- **Acceptance criteria:**
  - `@sentry/nestjs` 11.0.0 in api, worker and inbound-email; `@sentry/nextjs` 11.0.0 in web and admin; `@sentry/react-native` 8.28.0 in mobile (fact S4-22).
  - Every v11 SDK sets `dataCollection` explicitly so that no user info, cookies, HTTP bodies, database query data, queue payloads or genAI data are collected; React Native runs with PII collection off (fact S4-22).
  - One `beforeSend` scrubber with the log redactor's rules runs in every SDK.
  - `test:scrub` sends PII-fixture errors through each SDK to a stub transport and asserts nothing sensitive leaves.
  - No DSN is configured locally; an environment holding real data gets a DSN only after GAP-037 records Sentry's transfer basis (M-066).
- **Verify:** `pnpm turbo run test:scrub`
- **Notes:** Source maps for EAS Update bundles matter only if EAS Update is ever enabled (ADR-054).

### T-P0-062 · Analytics catalog and relay (M)

- **Slice:** S-P0-09
- **Refs:** §1 Product metrics ("never with PII or amounts"); §4 analytics; ADR-047; M-065; GAP-022; API 1.8, 2.3.7 `ingestAnalyticsEvents`; ARCHITECTURE 5.11; fact S4-23
- **Depends on:** T-P0-038, T-P0-041, T-P0-059, T-P0-049, T-P0-054
- **Status:** todo
- **Goal:** Product events can only be emitted in a shape that cannot carry personal or financial data.
- **Acceptance criteria:**
  - `@finly/validation` holds the event catalog as a discriminated union; properties are limited to enums, booleans, bounded counts and durations (ADR-047); a test rejects any catalog entry with a string, amount or free-text property.
  - The first entry serves D1, D7 and D30 retention from analytics-id activity (ARCHITECTURE 5.11); other §1 metrics are added with their features or computed server-side from the database.
  - A client wrapper in mobile and web is the only emitter; the analytics id is random, rotatable and never the user id.
  - `POST /v1/analytics/events` (auth optional, `idem: none`, rate `analytics`) accepts batches of at most 50 events, drops unknown events and properties, never forwards an IP address, and hands events to a sink interface; the local and dev sink is a schema-checked console (GAP-022). Its `test:authz` row is added.
  - `test:scrub` shows PII fixtures in event properties never reach the sink.
- **Verify:** `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; `pnpm turbo run test:scrub`

### T-P0-063 · Unleash and `GET /v1/config` with fail-closed defaults (M)

- **Slice:** S-P0-09
- **Refs:** §0.5; §4 Feature flags; ADR-048; M-083; API 1.12, 2.3.1 `getClientConfig`, 2.4 `ClientConfig`; fact S4-24
- **Depends on:** T-P0-040, T-P0-037, T-P0-049, T-P0-054, T-P0-009
- **Status:** todo
- **Goal:** Clients get evaluated flags and limits from the API, and unverified integrations stay off even when Unleash is down.
- **Acceptance criteria:**
  - unleash-client 6.12.1 in api and worker (fact S4-24); clients never call Unleash.
  - A typed flag catalog in `@finly/validation` lists every flag in API 1.12 with its compiled default; every unverified integration defaults to off (M-083). A script creates the catalog's flags in the local Unleash.
  - `GET /v1/config` (auth optional) returns `ClientConfig` with evaluated flags and the limits that exist today, with an `ETag`; a matching `If-None-Match` gets 304. Fields for features not built yet are added by their slices (additive, API 1.1). Rate-limit values move to remote config.
  - With Unleash stopped, or on an unknown flag state, the response equals the compiled defaults (integration test).
  - Mobile and web read `/v1/config` through the api-client with ETag caching and fall back to their compiled defaults when offline or on error.
  - No security control (allowlist, scrubbing, authorization, step-up) is behind a flag (M-083). Its `test:authz` row is added.
- **Verify:** `pnpm --filter @finly/api test:integration`; `pnpm --filter @finly/api test:authz`; `pnpm dev` then `curl localhost:<port>/v1/config` with Unleash stopped

### T-P0-064 · Flag changes mirrored into `audit_logs` (S)

- **Slice:** S-P0-09
- **Refs:** ADR-048, ADR-065; M-083, M-085
- **Depends on:** T-P0-063, T-P0-033
- **Status:** todo
- **Goal:** Every flag change leaves an audit record.
- **Acceptance criteria:**
  - Each flag change in Unleash produces one `audit_logs` row (`feature_flag.changed`) with the flag name, environment, new enabled state, a strategy summary and the actor where Unleash provides it, and no user data.
  - The mechanism (Unleash webhook or event polling; unverified) is chosen and recorded as an ADR-048 amendment; a duplicate delivery adds no second row.
  - Integration test: toggling a flag in the local Unleash writes exactly one row.
- **Verify:** `pnpm --filter @finly/api test:integration`
- **Notes:** The second-person confirmation and the alert on unconfirmed template-flag changes come in S-P2-03 (ADR-065, M-089).

---

## S-P0-10 Security scanning gates

### T-P0-065 · SCA on every pull request and nightly (S)

- **Slice:** S-P0-10
- **Refs:** §0.7, §0.9; ADR-003, ADR-067; M-080; GAP-042; THREAT_MODEL 8.5
- **Depends on:** T-P0-006, T-P0-007
- **Status:** todo
- **Goal:** Known vulnerable dependencies block merges.
- **Acceptance criteria:**
  - An SCA tool is chosen and justified (unverified) and recorded in ADR-067 with its source.
  - Every pull request scans the pnpm lockfile; a known critical or high issue with an available fix blocks merge (M-080); an accepted exception needs a reason and an expiry date in the register.
  - A nightly job repeats the scan and reports new findings.
  - A licence report compares installed licences with the register and flags anything missing (THREAT_MODEL 8.5, GAP-042).
  - The command is `pnpm security:sca`, used by the pull-request and nightly jobs and added to `AGENTS.md`.
- **Verify:** `pnpm security:sca`, run locally and in CI

### T-P0-066 · Secret scanning (S)

- **Slice:** S-P0-10
- **Refs:** §0.7; ADR-067; M-075; THREAT_MODEL 8.5
- **Depends on:** T-P0-006
- **Status:** todo
- **Goal:** No secret reaches the repository, and any that did is rotated.
- **Acceptance criteria:**
  - A secret scanner is chosen and justified (unverified) and recorded in ADR-067.
  - It runs on every push and pull request and blocks on findings.
  - A one-time scan of the full history runs and its result is recorded in `docs/PROGRESS.md`; any secret found is rotated, not only deleted (M-075).
  - Local-only test credentials in `infra/local` are allowlisted with a stated reason.
  - The command is `pnpm security:secrets`, used by CI and added to `AGENTS.md`.
- **Verify:** `pnpm security:secrets`

### T-P0-067 · TypeScript fuzzing setup and the first target (S)

- **Slice:** S-P0-10
- **Refs:** ADR-067; THREAT_MODEL 8.4
- **Depends on:** T-P0-008, T-P0-014, T-P0-006
- **Status:** todo
- **Goal:** A fuzzing harness that every later parser and decoder target plugs into.
- **Acceptance criteria:**
  - A coverage-guided fuzzing setup for TypeScript is chosen and justified (unverified) and recorded in ADR-067; property-based fuzzing uses the T-P0-008 library.
  - The first target is the money parser and shorthand from T-P0-014: no crash, and never a non-integer, negative or out-of-range amount (THREAT_MODEL 8.4).
  - Short budgets on pull requests, longer ones nightly; every crash becomes a regression test.
  - The command is `pnpm security:fuzz`, with `-- --budget pr` or `-- --budget nightly` selecting the budget; it runs every registered target and is added to `AGENTS.md`.
  - Later targets (template interpreter, QRIS, MIME, statements, image decode, ML schemas) register with the same harness in their phases.
- **Verify:** `pnpm security:fuzz -- --budget pr`; `pnpm turbo run test --filter=@finly/domain`

### T-P0-068 · Terraform configuration scanner (S)

- **Slice:** S-P0-10
- **Refs:** ADR-067; M-027, M-076
- **Depends on:** T-P0-006
- **Status:** todo
- **Goal:** Infrastructure changes are scanned before review.
- **Acceptance criteria:**
  - A Terraform configuration scanner is chosen and justified (unverified) and recorded in ADR-067.
  - It runs on every pull request touching `infra/terraform` and blocks public buckets, open security groups and unencrypted storage; each exception needs a stated reason.
  - The command is `pnpm security:iac`, used by CI and added to `AGENTS.md`.
- **Verify:** `pnpm security:iac`, also run against a fixture with a public bucket (must fail)

---

## S-P0-11 iOS extension spikes

### T-P0-070 · Native share extension target (M)

- **Slice:** S-P0-11
- **Refs:** §3.1; F1 iOS Share Extension; ADR-029; M-070; conflict C7; facts MOB-06, MOB-13, MOB-21, ios-04-share-extension-memory
- **Depends on:** T-P0-049
- **Status:** todo
- **Goal:** Prove a Swift share extension with an App Group builds on EAS with UIScene enabled.
- **Acceptance criteria:**
  - A native Swift share extension created with `@bacons/apple-targets` 5.0.0 (MIT) under `apps/mobile/targets/share-extension`, with no JavaScript runtime and no network access (fact MOB-13, M-070).
  - It accepts one image or text, downscales images, writes one item file with metadata into the App Group container, and returns.
  - It builds on EAS with the SDK 57 image and `ios.enableSceneSupport` on (facts MOB-06, MOB-21); its Info.plist has no `UIBackgroundModes` (fact ios-04-share-extension-memory).
- **Verify:** `eas build --profile development --platform ios`
- **Notes:** Needs an Apple developer team with an App Group identifier (see prerequisites).

### T-P0-071 · `app-group-inbox` module and extension memory measurement (M)

- **Slice:** S-P0-11
- **Refs:** ADR-029; M-070; DATA_MODEL 6.5; facts ios-04-share-extension-memory, MOB-11
- **Depends on:** T-P0-070
- **Status:** todo
- **Goal:** The app drains what the extension wrote, and the extension's memory budget is measured, not guessed.
- **Acceptance criteria:**
  - A local Expo module `app-group-inbox` (Swift, stable Modules DSL, fact MOB-11) lists and reads App Group items and deletes each after reading.
  - On a device, sharing a screenshot from Photos and text from Notes produces items that a development-only screen lists; after draining, the App Group holds no files.
  - Peak extension memory for the largest expected screenshot is measured on the oldest iPhone that runs iOS 16.4, and a budget with margin is set; model, OS and numbers go into an ADR-029 amendment (Apple publishes no number, fact ios-04-share-extension-memory).
  - `pnpm --filter @finly/mobile test:ios` runs XCTest for `app-group-inbox` and the share-extension target on a macOS CI runner (runner and invocation unverified; recorded in ADR-029), with one smoke test; it is added to `AGENTS.md`.
- **Verify:** `pnpm --filter @finly/mobile test:ios`; `eas build --profile development --platform ios`; the device run and measurement attached to the ADR
- **Notes:** Moving items into drafts, the outbox and uploads is S-P3-04.

### T-P0-072 · "Catat transaksi" App Intent stub (M)

- **Slice:** S-P0-11
- **Refs:** §3.1; ADR-030; M-070; conflict C7; facts MOB-11, MOB-12, ios-02-shortcuts-triggers, ios-03-app-intents-text
- **Depends on:** T-P0-070, T-P0-063
- **Status:** todo
- **Goal:** Prove an App Intent compiled into the app target is picked up by iOS, shipped dark behind a flag.
- **Acceptance criteria:**
  - A Swift "Catat transaksi" App Intent with a `String` parameter and an optional `IntentFile`, compiled into the app target as an inline module on SDK 57, never in a pod (ADR-030, fact MOB-12).
  - Authentication policy `alwaysAllowed`; the intent only enqueues into the App Group; `supportedModes` on iOS 26 and later, `openAppWhenRun` only below 26 (fact ios-03-app-intents-text).
  - The app writes the evaluated `capture.ios_app_intent` flag (default off) into the App Group; with the flag off the intent enqueues nothing.
  - Device test on an iOS 16.4-era iPhone and a current one: the intent appears in the Shortcuts app, and a manual run with text enqueues one item when the flag is on. The result is an ADR-030 amendment (fact MOB-12 is partially verified).
- **Verify:** `eas build --profile development --platform ios`; the device run attached to the ADR
- **Notes:** Inline modules are experimental (fact MOB-11). Automation triggers (Message, Email, the iOS 27 Notification trigger) are tested in S-P3-05 (fact ios-02-shortcuts-triggers).

---

## S-P0-12 Cloud spike and dev environment

### T-P0-073 · Region spike in ap-southeast-3 (M)

- **Slice:** S-P0-12
- **Refs:** §4 Data and infrastructure; ADR-013, ADR-019, ADR-020, ADR-028; M-075, M-076; ARCHITECTURE 3.1; THREAT_MODEL 9.3; facts INF-01 (partially verified), INF-03, INF-04, S4-15
- **Depends on:** none (needs AWS account access)
- **Status:** todo
- **Goal:** Confirm with a real account what the region offers before Terraform pins anything.
- **Acceptance criteria:**
  - Recorded as an ADR-020 amendment, with the CLI outputs attached and no secrets: the RDS PostgreSQL versions creatable in ap-southeast-3 (18 preferred, 17 acceptable) and whether automated backups with point-in-time recovery are available (DATA_MODEL 7.3); the ElastiCache Valkey versions and that a node-based cluster accepts a custom parameter group with `maxmemory-policy=noeviction` (fact INF-04); ECS Fargate availability (unverified); SES receiving (fact INF-03); and the load balancer, NAT gateway, SNS, SQS and container registry (ARCHITECTURE 3.1).
  - In-transit TLS and authentication settings for RDS and Valkey are confirmed (M-076, unverified today).
  - KMS options for per-service least-privilege key policies and for restricting key disable and deletion (break-glass, alarm, deletion waiting period) are confirmed (M-075, unverified today), and the ADR-013 addition proposed in THREAT_MODEL 9.3 is written.
  - Any missing service is recorded as a CONFLICT with options before Terraform depends on it.
- **Verify:** the recorded `aws` CLI outputs (`describe-db-engine-versions`, `describe-cache-engine-versions` and the service checks) attached to the ADR

### T-P0-074 · Terraform foundation for dev: state, network, KMS and secrets (M)

- **Slice:** S-P0-12
- **Refs:** §4 Terraform and environments; ADR-013, ADR-020, ADR-066; M-066, M-075, M-076; ARCHITECTURE 3.1, 3.3; GAP-037
- **Depends on:** T-P0-073, T-P0-068
- **Status:** todo
- **Goal:** A secure network and key base for the dev environment.
- **Acceptance criteria:**
  - Layout: `infra/terraform/modules/<concern>` and one root per environment at `infra/terraform/envs/dev` (staging and prod are added in S-P8-01); dev has remote state; `terraform validate` and `pnpm security:iac` pass.
  - A VPC with public subnets (load balancer, NAT gateway with static egress IPs), private subnets for services and data subnets.
  - Dev-only KMS keys (each environment has its own, ARCHITECTURE 3.3) with the least-privilege policies and deletion restrictions from T-P0-073 (M-075).
  - Secrets Manager entries for the database role credentials; no secret in outputs, state outputs or the repository.
  - Egress from private subnets leaves only through NAT, limited to AWS endpoints until processors are approved in the transfer register (M-066, GAP-037).
- **Verify:** `terraform -chdir=infra/terraform/envs/dev validate`; `terraform -chdir=infra/terraform/envs/dev plan`; `pnpm security:iac`

### T-P0-075 · Terraform data tier for dev (M)

- **Slice:** S-P0-12
- **Refs:** ADR-012, ADR-019, ADR-020, ADR-048, ADR-053, ADR-057; M-027, M-076, M-086; GAP-009; facts INF-01, INF-04, S4-15
- **Depends on:** T-P0-074
- **Status:** todo
- **Goal:** Encrypted database, queue store and buckets for dev, configured as production will be.
- **Acceptance criteria:**
  - RDS PostgreSQL at the version confirmed in T-P0-073, encrypted with the dev KMS key, TLS required, in the data subnets, with automated backups and point-in-time recovery on; the retention value is a placeholder until GAP-009, and no cross-region copy exists (DATA_MODEL 7.3).
  - The bootstrap creates the five database roles with credentials in Secrets Manager, and the `unleash` database on the same instance (ADR-048, ADR-057).
  - Node-based ElastiCache Valkey with a custom parameter group `maxmemory-policy=noeviction` and in-transit encryption and authentication on (fact INF-04, M-076).
  - Private S3 buckets with public access blocked and SSE-KMS for what P0 uses, including the inbound-mail bucket with a 7-day lifecycle (M-027, ADR-053); other buckets come with their slices.
  - `terraform plan` and `pnpm security:iac` are clean.
- **Verify:** `terraform -chdir=infra/terraform/envs/dev validate`; `terraform -chdir=infra/terraform/envs/dev plan`; `pnpm security:iac`

### T-P0-076 · Terraform compute and edge for dev (M)

- **Slice:** S-P0-12
- **Refs:** ARCHITECTURE 3.1; ADR-018, ADR-020, ADR-032, ADR-048, ADR-051; M-051, M-076, M-083, M-090; GAP-044
- **Depends on:** T-P0-075
- **Status:** todo
- **Goal:** Run every service in private subnets behind a single public entry.
- **Acceptance criteria:**
  - Container services for api, worker, inbound-email, ml, web, admin and Unleash on ECS with the launch type confirmed in T-P0-073, in private subnets, each with a task role limited to what it uses.
  - A load balancer with sticky sessions (ADR-018) is the only public entry, behind CloudFront and WAF; admin and `/admin/v1` use a separate hostname, a placeholder until GAP-044.
  - ml accepts traffic only from worker tasks (M-051); the Unleash admin interface is not reachable from the internet (M-083).
  - A one-off migration task definition runs as `finly_migrator`.
  - `terraform plan` and `pnpm security:iac` are clean.
- **Verify:** `terraform -chdir=infra/terraform/envs/dev validate`; `terraform -chdir=infra/terraform/envs/dev plan`; `pnpm security:iac`

### T-P0-077 · Container images built by CI (M)

- **Slice:** S-P0-12
- **Refs:** §4 Containers; ADR-003; M-080, M-081; facts S4-01, S4-20
- **Depends on:** T-P0-035, T-P0-043, T-P0-046, T-P0-047, T-P0-054, T-P0-056, T-P0-006
- **Status:** todo
- **Goal:** Reproducible images for every service, built only by CI.
- **Acceptance criteria:**
  - Images for api, worker, inbound-email, ml, web and admin on Node 24.21 and Python 3.14 base images pinned by digest, running as non-root, with production dependencies only.
  - Built only by CI from `main` and tagged with the commit SHA (M-081); pushed to the dev registry.
  - Each image starts against the local stack and passes its health check.
  - Each image's size is recorded for the budgets GAP-009 will set.
- **Verify:** the CI image job; a local run of each image with `pnpm stack:up`

### T-P0-069 · SCA for uv, Gradle, CocoaPods and container images (S)

- **Slice:** S-P0-12
- **Refs:** ADR-067; M-080; THREAT_MODEL 8.5
- **Depends on:** T-P0-065, T-P0-047, T-P0-058, T-P0-077
- **Status:** todo
- **Goal:** Every lockfile and image, not only the pnpm lockfile, is scanned.
- **Acceptance criteria:**
  - `pnpm security:sca` also covers the uv lockfile, the Gradle and CocoaPods dependencies of the prebuilt native projects, and the container images from T-P0-077, in the nightly job.
  - Pull requests that change any of these run the matching scan with the same blocking rule as T-P0-065.
- **Verify:** `pnpm security:sca`
- **Notes:** It sits in S-P0-12 rather than S-P0-10 because it scans the images T-P0-077 builds; keeping it in S-P0-10 made the two slices depend on each other.

### T-P0-078 · Deploy `main` to dev with migration and smoke test (M)

- **Slice:** S-P0-12
- **Refs:** §0.6, §0.10; ARCHITECTURE 3.3, 3.4; ADR-020, ADR-056, ADR-057; M-081, M-082
- **Depends on:** T-P0-076, T-P0-077, T-P0-034, T-P0-045, T-P0-063
- **Status:** todo
- **Goal:** Every merge to `main` reaches dev safely and is smoke-tested.
- **Acceptance criteria:**
  - On merge to `main`, CI runs migrations with the one-off `finly_migrator` task and then rolls the services; a failed migration stops the rollout.
  - `db:seed` runs in dev with DEMO data only (DATA_MODEL 7.2); dev uses mocks (ADR-056). Starting one service with `FINLY_APP_ENV=production` and a mock configured is shown to fail (M-082).
  - A smoke test checks `/v1/health`, `/v1/config` returning fail-closed defaults with flags absent, the DEMO outbox job running once after a forced re-dispatch, and that web and admin load.
  - The smoke suite is `pnpm --filter @finly/api test:smoke`; it targets the local stack by default and a deployed environment through `FINLY_TARGET=<env>`.
  - A failed smoke test marks the deploy failed and notifies the team; the mechanism is recorded.
  - Deploy and smoke-test commands are in `AGENTS.md`.
- **Verify:** a merge to `main` and its CI run; `FINLY_TARGET=dev pnpm --filter @finly/api test:smoke`

---

## Checkpoint

### T-P0-999 · Checkpoint (M)

- **Slice:** Phase P0 checkpoint
- **Refs:** plan section 1 and "Checkpoint P0"; §0.1, §0.3, §0.6
- **Depends on:** every T-P0 task except T-P0-024 and T-P0-079
- **Status:** todo
- **Goal:** Demonstrate and verify the P0 checkpoint and record it before P1 starts.
- **Acceptance criteria:**
  - On a clean clone, `pnpm install --frozen-lockfile` and `pnpm verify` are green.
  - `pnpm stack:up`, `db:migrate` and `db:seed` succeed, and `pnpm dev` serves: api (`/v1/health`; `/v1/config` fail-closed with Unleash stopped); worker (the DEMO outbox job runs once even when re-dispatched); inbound-email (a fixture `.eml` is read and deleted); the ml fixture mock; web; and admin (mock OIDC sign-in, refused without MFA).
  - Mobile development builds on Android and iOS reach the signed-out screen in Bahasa Indonesia and English.
  - `openapi:emit` and `openapi:validate` pass as OpenAPI 3.1, and `api-client generate` leaves no git diff.
  - `db:check`, `test:rls` and `test:invariants` pass: an unbalanced entry is rejected at commit, an UPDATE of a posted line raises, and each role sees only what its policies allow.
  - Domain property tests (allocation, split, simplification) and `test:scrub` pass.
  - `check:android-manifest`, `check:16kb` and `test:ios` pass.
  - `main` is deployed to dev and its smoke test passes.
  - Every spike result is recorded in `docs/DECISIONS.md`: Nest ESM (T-P0-035), OpenAPI 3.1 emit (T-P0-036), openapi-typescript on TypeScript 6 (T-P0-037), SQL migration mechanism (T-P0-025), `xid8` line guard (T-P0-031), Hermes Intl and BigInt (T-P0-051), SQLCipher with Drizzle (T-P0-052), 16 KB check (T-P0-058), share extension with UIScene and its memory budget (T-P0-070, T-P0-071), App Intent (T-P0-072), cloud versions (T-P0-073), Python 3.14 wheels (T-P0-047), flag mirror (T-P0-064).
  - T-P0-024 is reported as blocked by GAP-002 and GAP-003, and T-P0-079 as blocked by GAP-001 and GAP-018; neither is required for the checkpoint, and nothing else is open.
  - `AGENTS.md` lists every command created in P0 and stays within about 150 lines; `docs/PROGRESS.md` records the date, the commands run, their results and who approved the checkpoint (plan section 1); `tasks/todo.md` points to P1.
- **Verify:**
  ```text
  pnpm install --frozen-lockfile
  pnpm verify
  pnpm stack:up
  pnpm --filter @finly/db db:migrate
  pnpm --filter @finly/db db:seed
  pnpm --filter @finly/db db:check
  pnpm --filter @finly/db test:rls
  pnpm --filter @finly/db test:invariants
  pnpm turbo run test --filter=@finly/domain
  pnpm --filter @finly/api openapi:emit
  pnpm --filter @finly/api openapi:validate
  pnpm --filter @finly/api-client generate && git diff --exit-code packages/api-client
  pnpm --filter @finly/api test:authz
  pnpm turbo run test:scrub
  pnpm --filter @finly/mobile check:android-manifest
  pnpm --filter @finly/mobile check:16kb
  pnpm --filter @finly/mobile test:ios
  FINLY_TARGET=dev pnpm --filter @finly/api test:smoke
  eas build --profile development --platform android
  eas build --profile development --platform ios
  pnpm dev
  ```
