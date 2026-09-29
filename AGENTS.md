# Finly agent rules

Status: Draft for approval (2026-09-28)

## MVP build profile (active; overrides the per-task process below)

- The product owner chose an MVP build of P1 to P5 (2026-09-28). **`docs/MVP.md` is the binding contract**: stack deviations (one Expo app, Fastify, PGlite, in-process jobs, tesseract.js, no Valkey), paths, conventions, cross-stream interfaces, stream ownership and how to extend each registry.
- While it is active, the MVP profile overrides the task-per-PR process in `tasks/` and production-only requirements where they conflict: work in the MVP streams, keep code clean and simple, write only the critical tests listed in `docs/MVP.md` section 1, and verify with `pnpm typecheck` and `pnpm test`.
- Out of scope: chat, Flip and payment handoff, per-friend or per-bill grants, separate web/admin apps, infra, analytics, iOS extensions. Security basics, money rules and "never invent external facts" still apply.
- Commands: `pnpm dev` (API on :4000 and the app), `pnpm seed`, `pnpm test`, `pnpm typecheck`. DEMO sign-in: phone `081100000001` (Andi), OTP `123456`, PIN `123456`.

**Scope.** The single agent rules file (§0.2, ADR-001): stack, commands, layout, conventions, boundaries and pointers. It points to the documents rather than copying them. `docs/SPEC.md` is complete for §0–§6 and F1–F14; F15 stops mid-sentence; F16–F21 exist only as §2 scope lines and cross-references; §7, §8.1, §8.3, §8.4, §11, §12 and §17 are missing (GAP-001 to GAP-018).

## How to work

- Planning is done and awaits product-owner approval. Write no application code until the plan is approved (§0.1).
- Per task, load `tasks/todo.md`, the one phase file under `tasks/todo/`, and only the spec sections, ADRs and fact ids the task lists (§0.2).
- In the task's PR, update its status in `tasks/todo.md` and in its phase file, and add a dated entry to `docs/PROGRESS.md` saying how it was verified (§0.3). The definition of done is `tasks/plan.md` section 2.
- An engineering choice becomes an ADR in `docs/DECISIONS.md`. A product, legal or partnership question becomes a MISSING REQUIREMENT or CONFLICT in `docs/OPEN_QUESTIONS.md` with 2–3 options and a recommendation (§0.4).

## Gap policy

- The spec is incomplete. Before touching anything near a missing section, check `docs/OPEN_QUESTIONS.md`.
- Never invent product requirements, expected numbers, bank or app identifiers, sender domains, URL schemes, model names or licences.
- A task marked `blocked (GAP-NNN)` waits for the answer. `todo (GAP-NNN X default)` proceeds on option X and is revisited when the gap is answered.
- External facts (versions, package names, policies, regulations) come only from `docs/research/VERIFIED_FACTS.md`, cited by id. Anything missing there, or marked unverified there, is "unverified" and ships behind an interface, a default-off flag and a mock (§0.5).
- When the full spec arrives, stop at the next task boundary and run T-P0-079 (reconcile every planning document).

## Stack and pins

Pins are from VERIFIED_FACTS "Recommended version pins" (2026-09-28) and ADR-003. "Pin at build time" means no verified version exists: choose it in the named task, justify it in the dependency register and record an ADR.

- **Workspace:** Node 24.21.0 LTS (Node 26 after it becomes LTS on 2026-10-28; Node 20 refused); pnpm 12.5.1 via `packageManager`/`devEngines` with `minimumReleaseAge` and `allowBuilds`; turbo 2.11.4 (ADR-069); `typescript` 6.0.3 (authoritative, `tsc`) plus TypeScript 7.0.2 as `tsc7` from `@finly/tsconfig` for `--noEmit` checks only (ADR-070); typescript-eslint 8.70.1; vitest 5.0.2 with vite 8.3.1; @types/node 24.19.0; ESM everywhere (CJS fallback for `services/api` only if the P0 spike fails). Property-test library: pin at build time (T-P0-008).
- **Mobile:** expo ~57.0.25 (at least 57.0.23); react-native 0.86.3; react 19.2.3; Hermes V1, no JSC fallback; expo-router 57.0.23 (`@react-navigation/*` imports banned); expo-sqlite 57.0.3 with SQLCipher; expo-secure-store 57.0.4; expo-local-authentication 57.0.3; expo-notifications 57.0.21 (send through FCM/APNs directly); @bacons/apple-targets 5.0.0; @tanstack/react-query ^5.104; zustand ^5.0.15; eas-cli 24.8.0; Android min/compile/target SDK 24/36/36; iOS 16.4. expo-app-intents: do not pin yet.
- **Web and admin:** next 16.3.6 (16.3.7 when released); react 19.3.0; tailwindcss 4.x; radix-ui 1.6.7 through shadcn CLI 4.21.0 (`-b radix`); serwist 9.5.12; next-intl/use-intl 4.14.7.
- **API, worker, email:** @nestjs/core and @nestjs/platform-fastify 12.1.1 (fastify 5.12.5); @nestjs/swagger 12.0.2 with `setOpenAPIVersion('3.1.0')`; zod 4.6.5; zod-openapi 6.0.2; openapi-typescript 7.13.0 and openapi-fetch 0.17.0 (orval 8.38.0 fallback); bullmq 6.x with @nestjs/bullmq 12.0.0; socket.io 4.8.x with @socket.io/redis-streams-adapter 0.3.1; dinero.js 2.0.2 (`dinero.js/bigint`); drizzle-orm >=0.45.3 and drizzle-kit 0.31.x; mailauth 7.1.0 (exact); postal-mime 4.0.0.
- **Data and hosting:** PostgreSQL 18; Valkey on node-based ElastiCache with `noeviction`; private S3; KMS; SES; AWS ap-southeast-3 with Terraform (ADR-020); Unleash official image v8.2.0 with unleash-client 6.12.1 (licence review GAP-042).
- **Observability:** OpenTelemetry (@opentelemetry/sdk-node 0.222.0); Sentry 11.0.0 on web and Nest, @sentry/react-native 8.28.0, `dataCollection` always explicit. Analytics sink: not chosen (GAP-022).
- **ML:** Python 3.14 (3.13 only if wheels are missing), uv, fastapi 0.141.x, pydantic 2.13.x. Models and hosting: unverified (GAP-004).
- **Pin at build time (ADR-067 and P0 spikes):** SCA, secret scanner, fuzzing, Terraform scanner, DAST, log redactor, local S3-compatible store, SQL migration mechanism.

## Commands

Run from the repository root. pnpm refuses Node outside `^24.15.0` (ADR-069); CI uses `.nvmrc` (24.21.0). turbo needs `pnpm` on `PATH`: with corepack, run `corepack enable pnpm` once.

```text
pnpm install --frozen-lockfile   install exactly what pnpm-lock.yaml records
pnpm verify                      typecheck, lint, test, build in every package (the always-green gate, §0.6)
pnpm verify:affected             same, for packages changed against main and their dependents
pnpm turbo run typecheck:fast    TypeScript 7 `--noEmit` check in every package (not part of verify)
pnpm --filter <package> test     one package's tests (vitest run)
pnpm dev                         every package's dev script
pnpm --filter mobile dev         Expo app on web, port 8081 (CI=1 for non-interactive); docs/MVP-app.md
pnpm --filter mobile e2e         Playwright smoke on Expo web (API mocked; E2E_REAL_API=1 for a live API)
pnpm --filter mobile lint | typecheck | test
pnpm --filter @finly/i18n check  id and en locale files have the same keys
```

## Commands (planned)

These do not exist yet. Each task that adds one moves its line to Commands in its real form (ADR-001).

```text
pnpm stack:up | pnpm stack:down  local PostgreSQL, Valkey, Unleash, S3-compatible store, mail drop
pnpm --filter @finly/db db:generate | db:migrate | db:seed | db:check | db:reset
pnpm --filter @finly/db test:rls | test:invariants
pnpm --filter @finly/api openapi:emit | openapi:validate
pnpm --filter @finly/api-client generate && git diff --exit-code packages/api-client
pnpm --filter @finly/api test:authz | test:integration
pnpm turbo run test:scrub
pnpm conformance                 TypeScript and Kotlin parsers on the shared corpus
pnpm --filter @finly/<app> test:e2e         web, admin, mobile
pnpm --filter @finly/mobile check:android-manifest | check:16kb
eas build --profile development|preview|production --platform android|ios
```

## Layout and module boundaries

Full table in `docs/ARCHITECTURE.md` 2.1–2.3 (ADR-004).

```text
apps/      mobile (Expo; native modules under modules/, share extension under targets/), web, admin
services/  api (NestJS), worker (BullMQ), inbound-email, ml (Python, uv)
packages/  domain, parsers, validation, api-client, i18n, design-tokens   shared
           db, backend                                                    server only
tooling/   tsconfig, eslint-config        infra/  terraform, local
```

- Apps and services never import each other; packages never import apps or services.
- `packages/domain` is pure: no I/O, no workspace dependencies.
- Mobile, web and admin never import `packages/db` or `packages/backend`.
- `services/ml` shares contracts only through its exported OpenAPI snapshot; the worker validates every ML response with zod.
- Analytics SDKs only inside the analytics wrapper (ADR-047). A new package needs ADR-004 updated.

## Conventions

- **Ids:** UUIDv7 primary keys from `newId()` in `packages/domain`, created on the client for offline creates (ADR-005). Bearer tokens are separate 256-bit random values stored as SHA-256 hashes.
- **Money:** integer minor units plus currency; IDR is stored in sen (ADR-007, GAP-020); JSON `{ amountMinor: string, currency }`; splits use `allocateLargestRemainder` (ADR-006); display `id-ID` ("Rp 1.250.000"). Never floats.
- **Time:** instants in UTC (`*_at`), local dates as `*_on`, local periods computed in the user's IANA timezone in `packages/domain` (ADR-011).
- **Database:** snake_case plural tables, enum CHECKs generated from zod, `ON DELETE RESTRICT` by default (DATA_MODEL 1.1).
- **API:** `/v1` and `/admin/v1`, camelCase JSON, zod schemas from `packages/validation` for validation and serialization, `Idempotency-Key` on every mutating request, ETag/If-Match, cursor pagination (ADR-014, ADR-060).
- **Errors:** `application/problem+json` with stable snake_case codes; no amounts, names, account numbers or captured text in error bodies (M-022).
- **Flags:** new flags fail closed (ADR-048); unverified integrations default off and show "unverified" in admin.
- **Commits and PRs:** conventional commits; one logical change per PR, about 300 changed lines or fewer; every new dependency justified (licence, size, maintenance) and added to the dependency register (§0.6, §0.7).
- **TypeScript packages:** extend `@finly/tsconfig/library.json` (shared code) or `node-service.json` (Node); declare `@finly/tsconfig` as `workspace:*`, and `typescript`, `vitest` and (with `node-service`) `@types/node` as `catalog:`; scripts `typecheck` (`tsc --noEmit`), `typecheck:fast` (`tsc7 --noEmit`) and `test` (`vitest run`); a `vitest.config.ts` that re-exports `../../vitest.shared.ts`. Never depend on `typescript-7` directly: its `tsc` would replace TypeScript 6 (ADR-070).
- **Copy:** Bahasa Indonesia is the source catalog (`id`), with `en`; screens work with a screen reader.

## Boundaries

- Money uses integer minor units and a currency code. Every posted journal entry balances by currency; corrections use reversals or adjustments.
- Validate all untrusted capture, OCR, email, guest, and model output. Keep unverified source parsers and payment handoffs behind flags and mocks.
- Enforce payment-method grants server-side. Never expose raw financial data in analytics, logs, push messages, or unauthorized responses.
- iOS cannot read other apps' notifications. Android notification capture requires explicit consent and a verified package allowlist. Never use bank credentials, AccessibilityService, or guessed Flip deep links.
- Prefer Bahasa Indonesia UI, accessible flows, and low-bandwidth behavior.

## Documents

| Document | Read it when |
|---|---|
| `docs/SPEC.md` | You need the product requirement a task cites (load only those sections) |
| `docs/OPEN_QUESTIONS.md` | Before work near a missing section, or when a task is blocked by a GAP |
| `docs/research/VERIFIED_FACTS.md` | You need any external fact or version (summary and pins first, then by fact id) |
| `docs/ARCHITECTURE.md` | You add a module, dependency edge, queue, provider or data flow |
| `docs/DATA_MODEL.md` | You touch tables, RLS, invariants, retention or encryption |
| `docs/API.md` | You add or change a route, error code, realtime event or push template |
| `docs/THREAT_MODEL.md` | Your change touches a trust boundary; cite the M-NNN it implements |
| `docs/DECISIONS.md` | Before changing an engineering choice; add an ADR for a new one |
| `tasks/plan.md` | Phase goals, slices, checkpoints and the definition of done |
| `tasks/todo.md` | To pick the next task and update its status |
| `docs/PROGRESS.md` | To see what was done and verified, and what is next |
