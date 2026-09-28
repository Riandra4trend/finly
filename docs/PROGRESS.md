# Progress

## Current state

- Repository has no commits or application code. The only source document is `docs/SPEC.md`.
- Read and inventoried the available specification through F14 and the opening of F15.
- Confirmed the specification is incomplete at line 479 and recorded the missing requirement in `docs/OPEN_QUESTIONS.md`.
- Requested the complete source specification from the product owner.
- 2026-09-28: the product owner said "continue" without supplying the missing text. Planning proceeds from the excerpt under option 2 in `docs/OPEN_QUESTIONS.md`; dependent tasks are marked blocked.
- 2026-09-28: a research run is checking external facts (stack versions, platform and store policies, Flip and payment facts, Indonesian compliance, hosting) against primary sources. Output: `docs/research/VERIFIED_FACTS.md`. The first attempt produced nothing because it hit the account's usage limit, so it was re-run.
- 2026-09-28: `docs/research/VERIFIED_FACTS.md` is complete. It holds 120 facts, each researched and then independently re-checked; 31 were corrected by the re-check. It lists 7 direct conflicts with the spec (C1–C7), 12 spec claims that need a different build approach (Q1–Q12), and version pins. Verified by checking that every fact ID from the run appears in the file.
- 2026-09-28: the §0.1 planning run has started. The planning documents will resolve every C and Q item as an ADR or a GAP.
- 2026-09-28: the §0.1 planning deliverables are drafted and awaiting product-owner approval. No application code has been written (§0.1). The documents:
  - `docs/ARCHITECTURE.md`: system context and containers, monorepo layout and module boundaries, deployment in AWS Jakarta, data flow per feature (F1 to F21 at available depth), cross-cutting concerns.
  - `docs/DATA_MODEL.md`: ERDs, table definitions, ledger invariants I-1 to I-5, row-level security, retention.
  - `docs/API.md`: REST conventions and the OpenAPI 3.1 outline for `/v1`, `/admin/v1`, guest routes and realtime events.
  - `docs/THREAT_MODEL.md`: STRIDE, UU 27/2022 privacy threats, abuse cases, mitigations M-001 to M-091, security testing plan, residual risks.
  - `docs/DECISIONS.md`: ADR-001 to ADR-067.
  - `docs/OPEN_QUESTIONS.md`: GAP-001 to GAP-072, including GAP-068 to GAP-072 numbered from the proposed P6-Q1 to P6-Q5 in the P6 task file.
  - `tasks/plan.md`: phases P0 to P8, 78 slices, checkpoints and the definition of done.
  - `tasks/todo.md` and `tasks/todo/P0-foundations.md` to `tasks/todo/P8-launch-hardening.md`: 611 S/M tasks, 521 todo and 90 blocked on GAP ids.
  - `AGENTS.md`: rewritten as the single agent rules file (ADR-001) with the pinned stack, planned commands, layout, conventions, boundaries, gap policy and document pointers.

## Next

1. The product owner reviews the documents above and answers the product questions in `docs/OPEN_QUESTIONS.md` (reply with the gap id and option letter, for example "GAP-020 A"). Legal and partnership questions go to counsel and to Flip in parallel.
2. Restore the missing spec sections (the rest of F15, F16 to F21, §7, §8.1, §8.3, §8.4, §11, §12, §17; GAP-001), then reconcile every planning document against them (T-P0-079).
3. After approval, start with the first task of P0: T-P0-001 (root workspace and pinned toolchain), then follow `tasks/todo.md`.

## Verification

- `rg -n 'SPEC INCOMPLETE' docs/SPEC.md` confirmed that the file ends in F15.
- `git status --short --branch` confirmed there is no existing implementation.
- Planning deliverables (2026-09-28): the design documents (ARCHITECTURE, DATA_MODEL, API, THREAT_MODEL, DECISIONS) had an independent consistency, correctness and security review; the task plan (`tasks/plan.md` and the phase files) had a spec-coverage review against §0 to §6, F1 to F15 and the F16 to F21 scope lines, and a task-quality review (S/M size, acceptance criteria, verification commands, dependencies, GAP blocks). Findings were fixed in the documents; product decisions they surfaced are recorded as gaps with options and a recommendation.
- `tasks/todo.md` was generated from the task headings and **Status** lines of every file in `tasks/todo/`: 611 tasks, each id listed exactly once (T-P3-027 is retired into T-P8-018).
- Every GAP id referenced in `docs/` and `tasks/` has an entry in `docs/OPEN_QUESTIONS.md` (checked by listing the referenced ids with `rg -o 'GAP-[0-9]{3}'` and comparing them with the file's headings).

## Open questions

- See `docs/OPEN_QUESTIONS.md`: 69 questions need an answer (53 product, 12 legal, 4 partnership); 3 engineering gaps are already applied as ADRs. GAP-001 (the complete source specification) comes first.

## Task log

- 2026-09-28 T-P0-001 done: root workspace (`package.json`, `pnpm-workspace.yaml`, `.npmrc`, `.nvmrc`, `turbo.json`, `.gitignore`, `pnpm-lock.yaml`) on pnpm 12.5.1, turbo 2.11.4 and Node 24.21.0 in `.nvmrc`, with `pnpm verify`, `pnpm verify:affected` and `pnpm dev`; ADR-068 and ADR-069 record the task file names and why pnpm 12.6.0, turbo 2.11.5 and a `^24.21.0` runtime check could not be used on this machine (Smart App Control, `minimumReleaseAge`, Node 24.19.0). Verified: `pnpm install --frozen-lockfile`, `pnpm verify`, `pnpm verify:affected` and `pnpm dev` pass on the empty workspace; in a scratch copy with two probe packages, `verify` ran 8 tasks, `verify:affected` selected a changed package and its dependent, and `dev` ran both `dev` scripts; a frozen install on a portable Node 20.20.2 fails with `ERR_PNPM_BAD_RUNTIME_VERSION`, and on Node 24.21.0 it passes; `turbo@2.11.5` is refused by `minimumReleaseAge`. Machine setup: `corepack enable pnpm --install-directory "$APPDATA/npm"` (user scope; the directory was created). Deferred: CI runs on Node 24.21.0 (T-P0-006).
- 2026-09-28 T-P0-002 done: `tooling/tsconfig` (`@finly/tsconfig`) with the strict ESM presets `base`, `library` and `node-service` (no `baseUrl`, no node10 resolution, `outDir` through `${configDir}`); `typescript` 6.0.3 runs `typecheck`, and TypeScript 7.0.2 is installed only in `@finly/tsconfig` and runs `typecheck:fast` as `tsc7`, because both compilers publish a `tsc` bin and pnpm links the higher version; vitest 5.0.2 with its required peer vite 8.3.1 and one shared config, `vitest.shared.ts`; versions in the pnpm catalog; ADR-070 amends ADR-003. Verified: `pnpm turbo run typecheck typecheck:fast test` and `pnpm verify` pass (11 tests: each preset parses as strict ESM without `baseUrl`, and both compilers report the same two strict errors on a fixture); an assertion flipped to fail made `pnpm verify` exit 1; a clean `pnpm install --frozen-lockfile` passes with no build scripts; editing `vitest.shared.ts` makes turbo rerun `test` and keeps `typecheck` cached; in a temporary probe package (removed), `tsc` was 6.0.3 and `tsc7` 7.0.2, `@finly/tsconfig/library.json` resolved through the package exports under both compilers, a type error failed `typecheck` and `typecheck:fast`, and `.only` failed `vitest run`. Deferred: CI runs `typecheck:fast` (T-P0-006).
- 2026-09-29 MVP foundation (backend) done on branch `mvp/foundation-api` under the MVP build profile (`docs/MVP.md`, ADR-071): `@finly/domain` (money, allocation, split engine, settlement plans, simplification, ledger posting builders for every F8 row), `@finly/validation` (zod DTOs incl. `BillDraftInput`, `CaptureCandidateInput`, `CircleSettings`), `@finly/db` (Drizzle schema for every MVP area, PGlite runtime, schema bootstrap, ledger triggers, reference data with verified Android packages only), `services/api` (Fastify 5, OTP sign-in with limits, sessions with refresh rotation, step-up guard, notify, activity feed, files, crypto, ledger service, Socket.IO rooms, scheduler, idempotency, payment-method visibility, registries, DEMO seed). Verified: `pnpm typecheck`; `pnpm test` (domain 63 incl. property tests, validation 4, db 3, api 22: OTP limits, sessions, balanced postings, idempotency, step-up, files, notifications, realtime rooms, payment-method visibility, transaction deadlock guard); manual run of the dev server with a DEMO OTP sign-in and `pnpm seed`.
- 2026-09-29 MVP foundation (app shell, branch `mvp/foundation-app`): Expo SDK 57 app in `apps/mobile` (Expo Router in `src/app`, runs on web through react-native-web; Android and iOS verification deferred, commands in `docs/MVP-app.md`), phone or email OTP sign-in with the dev code shown, token refresh and sign-out, auth gate with deep-link return, tabs Beranda/Transaksi/Patungan/Circle/Akun, circle home, placeholders for `/onboarding` and `/lock`, step-up PIN prompt (`useStepUp`), registries for Beranda widgets, Akun sections and circle tabs, the UI kit in `src/ui`, TanStack Query, Zustand stores and Socket.IO hooks; packages `@finly/api-client`, `@finly/i18n` (id default, en) and `@finly/design-tokens`; the Expo modules the feature streams need are pre-installed. Contract for streams: `docs/MVP-app.md`. Verified: `pnpm verify` (9 tasks), `pnpm --filter mobile e2e` (3 Playwright tests on Expo web with the API mocked in the browser: dev-OTP sign-in, wrong code, onboarding, all tabs, language switch, reload, sign-out, amount keypad and shorthand, Mode privasi), `pnpm --filter mobile lint`, `expo install --check` and `expo export --platform web`.
