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
