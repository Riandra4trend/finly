# Finly architecture

Status: Draft for approval (2026-09-28)

This document is the §0.1 system diagram, module boundaries and data flow per feature. It covers §1 to §6, F1 to F14, F15 up to the point where the spec text stops, and F16 to F21 only at the depth of their one-line scope in §2 and the cross-references elsewhere (guests in F3, F4 and F6; DataExportJob and DeletionRequest in §5; the admin console in §4 and F1). The following sections are missing from the spec and are not designed here beyond how they are referenced: §7 (split algorithm, the Andi, Budi and Citra worked example, the multi-payer settlement plan), §8.1, §8.3 and §8.4 (receipt processing, AI parsing fallback, classifier), §11 (licensing and legal), §12 (reference phone and non-functional targets) and §17 (priority banks and e-wallets). Flows that depend on them use the provisional ADRs named in the text and point to their GAP entries (GAP-001 to GAP-018 in [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md)). Table definitions are in [DATA_MODEL.md](DATA_MODEL.md), endpoint contracts in [API.md](API.md), threats and mitigations in [THREAT_MODEL.md](THREAT_MODEL.md), and every decision cited here in [DECISIONS.md](DECISIONS.md). The diagrams show the shape of each flow; exact paths, fields and error codes are defined in API.md.

## Contents

1. [System context and containers](#1-system-context-and-containers)
2. [Monorepo layout and module boundaries](#2-monorepo-layout-and-module-boundaries)
3. [Deployment, environments and delivery](#3-deployment-environments-and-delivery)
4. [Data flow per feature](#4-data-flow-per-feature)
5. [Cross-cutting concerns](#5-cross-cutting-concerns)
6. [Platform constraints (§3)](#6-platform-constraints-3)

---

## 1. System context and containers

### 1.1 System context

Finly never connects to a bank, an e-wallet or Flip. Banks and e-wallets reach Finly only as notifications on the user's own Android phone and as emails the user forwards. Flip and other payment apps are only targets that the Finly app opens on the phone (§1 Non-custodial, §3.5, §3.6, ADR-037).

```mermaid
flowchart LR
  subgraph people["People"]
    user["Finly user<br/>Android, iOS, web"]
    guest["Guest without the app<br/>browser, F21"]
    staff["Finly staff<br/>admin console"]
  end
  subgraph phone["User's phone, outside Finly's control"]
    bankapps["Bank and e-wallet apps<br/>post notifications"]
    payapps["Flip and other payment apps<br/>handoff targets only"]
  end
  senders["Bank and e-wallet email senders"]
  mailbox["User's mailbox<br/>forwarding filter"]
  finly["Finly system<br/>apps, services, data in AWS Jakarta"]
  otp["OTP provider<br/>WhatsApp then SMS, GAP-043"]
  ses["Amazon SES in ap-southeast-3<br/>inbound and outbound email"]
  idp["Google and Apple sign-in"]
  push["FCM, APNs, Web Push services"]
  stores["Google Play and App Store<br/>distribution and store pages"]

  user --> finly
  guest -->|"guest link, one bill"| finly
  staff -->|"SSO with MFA"| finly
  bankapps -->|"notification text, Android only, after consent,<br/>allowlisted packages only"| finly
  senders --> mailbox
  mailbox -->|"forwarded mail"| ses
  ses --> finly
  finly -->|"opens app or store page,<br/>no data sent"| payapps
  finly --> otp
  finly --> idp
  finly -->|"neutral payloads, no amounts"| push
  finly -->|"store links"| stores
```

### 1.2 Containers

```mermaid
flowchart TB
  subgraph clients["Clients"]
    android["Android app<br/>Expo SDK 57, React Native<br/>notification-capture, document-scanner"]
    ios["iOS app<br/>Expo SDK 57, React Native<br/>share extension, App Intent, document-scanner"]
    webapp["Web app and PWA<br/>Next.js, includes the guest bill page"]
    adminapp["Admin console<br/>Next.js, own domain"]
  end
  subgraph edge["Edge"]
    cdn["CloudFront and WAF"]
    lb["Load balancer<br/>sticky sessions"]
  end
  subgraph services["Finly services on ECS, ap-southeast-3"]
    api["services/api<br/>NestJS on Fastify, REST /v1 and /admin/v1"]
    rt["Realtime gateway<br/>Socket.IO, inside services/api"]
    relay["Outbox relay<br/>inside services/api"]
    worker["services/worker<br/>BullMQ jobs"]
    inbound["services/inbound-email"]
    ml["services/ml<br/>FastAPI, internal only"]
    unleash["Unleash server<br/>unmodified official image"]
  end
  subgraph data["Data, ap-southeast-3"]
    pg[("PostgreSQL 18 on RDS<br/>finly and unleash databases")]
    vk[("Valkey, the spec's Redis<br/>node-based ElastiCache, noeviction")]
    s3[("S3 private buckets<br/>attachments, inbound mail, exports")]
    kms["AWS KMS"]
  end
  subgraph ext["External services"]
    sesin["SES receiving, SNS to SQS"]
    sesout["SES v2 API, outbound"]
    otp["OTP provider, GAP-043"]
    push["FCM, APNs, Web Push"]
    idp["Google and Apple sign-in"]
    staffidp["Staff OIDC provider, unverified"]
  end
  subgraph obs["Observability and analytics"]
    otel["OpenTelemetry backend<br/>pin at build time"]
    sentry["Sentry"]
    sink["Analytics sink, GAP-022"]
  end

  android & ios & webapp & adminapp --> cdn
  cdn --> lb
  lb --> api
  lb --> rt
  adminapp --> staffidp
  api --> pg & vk & s3 & kms & unleash
  api --> otp & idp & sesout
  api -->|"catalogued events only"| sink
  relay -->|"jobs"| vk
  relay -->|"hints"| rt
  rt <-->|"streams adapter"| vk
  worker --> pg & vk & s3 & kms & unleash
  worker --> ml
  worker --> push & sesout
  sesin -->|"raw MIME"| s3
  sesin -->|"notification"| inbound
  inbound --> s3 & pg
  unleash --> pg
  api & worker & inbound & ml --> otel
  api & worker & inbound & android & ios & webapp --> sentry
```

| Container | Responsibility | Decisions |
|---|---|---|
| Android app | UI, local encrypted SQLite cache, drafts and outbox, notification listener, document scanner, handoff intents, push client | ADR-016, ADR-021, ADR-022, ADR-024, ADR-031 |
| iOS app | Same app code; native share extension target, App Intent in the app target, App Group drain module | ADR-029, ADR-030 |
| Web app and PWA | Responsive app from 360 px to 1440 px and wider, email and upload capture, imports, CSV export, web push, guest bill page | ADR-049, ADR-043 |
| Admin console | Staff tools on a separate domain: source registry and templates, flags overview, PDP request queue, takedown queue, audited support views | ADR-051 |
| services/api | REST contract, authentication, authorization, step-up, synchronous money postings, `/v1/config`, signed registry releases, realtime gateway, outbox relay | ADR-014, ADR-015, ADR-018, ADR-019 |
| services/worker | Everything asynchronous (queues in 1.3) | ADR-019 |
| services/inbound-email | SES receipt consumer: authenticates, filters, stores or drops mail | ADR-028 |
| services/ml | Receipt extraction, parsing fallback and categorization behind provider interfaces; fixture mock until §8 is restored | ADR-032, GAP-004 |
| PostgreSQL | System of record, invariants, row-level security | ADR-008, ADR-012, ADR-020 |
| Valkey | BullMQ queues, Socket.IO streams adapter, rate-limit counters; never a system of record | ADR-019 |
| S3 | Receipt images, proofs, avatars, QRIS images, raw inbound mail, export files | ADR-013, ADR-053 |
| KMS | Wrapping of per-user data keys, blind-index and fingerprint keys, registry signing key, bucket keys | ADR-013, ADR-025 |
| Unleash | Feature flags, staged template rollout, kill switches | ADR-048 |

### 1.3 Worker queues

Queue names follow `<area>-<job>`. Every handler is idempotent on the outbox event id (ADR-019). Scheduled jobs use BullMQ Job Schedulers with one schedule per supported timezone (Asia/Jakarta, Asia/Makassar, Asia/Jayapura).

| Queue | Trigger | Work |
|---|---|---|
| capture-parse | `capture.received` (email, image shares, uploads) | Decrypt raw payload, OCR through the ML provider for images, TypeScript interpreter |
| capture-enrich | Parsed candidate from any channel | Dedupe, enrichment in F1.7 order, Review Inbox item or auto-confirm |
| import-parse | `import.uploaded` | Statement extraction, import templates, reconciliation preview |
| receipt-extract | `receipt_extraction.requested` | ML provider call, schema validation, reconciliation |
| push-send | `notification.created` | Quiet hours, preferences, provider payloads |
| reminders-send | Scheduler | Circle reminder schedules, recurring reminders |
| recurring-generate | Scheduler | Due occurrences of recurring rules (GAP-011) |
| budget-check | `journal_entry.posted` | Threshold alerts once per threshold per period |
| recap-generate | Scheduler, 1st of the month local | Monthly recap per user |
| aggregates-verify | Scheduler, nightly | Recompute daily aggregates from lines and alert on differences |
| aggregates-rebuild | Timezone change | Recompute one user's daily aggregates |
| exports-build | `data_export_job.requested` | Privacy export and report CSV |
| deletion-run | `deletion_request.scheduled`, delayed until `scheduled_for_at`; a daily sweep re-enqueues due requests | Moves the request from `scheduled` to `running` (DATA_MODEL 3.9), then account deletion and crypto-shredding |
| retention-purge | Scheduler, daily | Raw payloads, expired tokens and keys, export files |

---

## 2. Monorepo layout and module boundaries

### 2.1 Layout

```text
finly/
  AGENTS.md                        single agent rules file (ADR-001)
  apps/
    mobile/                        @finly/mobile
      modules/notification-capture/  Kotlin local Expo module
      modules/document-scanner/      Swift and Kotlin local Expo module
      modules/app-group-inbox/       Swift local Expo module
      targets/share-extension/       Swift extension target (@bacons/apple-targets)
      app-intents/                   Swift App Intents in the app target
    web/                           @finly/web
    admin/                         @finly/admin
  services/
    api/                           @finly/api
    worker/                        @finly/worker
    inbound-email/                 @finly/inbound-email
    ml/                            Python package finly_ml (uv)
  packages/
    domain/ parsers/ validation/ api-client/ i18n/ design-tokens/   shared
    db/ backend/                                                    server only
  tooling/
    tsconfig/ eslint-config/
  infra/
    terraform/ local/
  docs/ tasks/
```

### 2.2 Modules and allowed dependencies

`tooling/tsconfig` and `tooling/eslint-config` are allowed everywhere as dev dependencies and are omitted from the "May depend on" column except where a module has none.

| Module | Responsibility | May depend on |
|---|---|---|
| `apps/mobile` | Expo SDK 57 app: Expo Router screens, TanStack Query server state, Zustand UI state, SQLCipher SQLite cache, drafts and outbox, secure storage, biometrics UX, push client; hosts the native modules below | domain, parsers, validation, api-client, i18n, design-tokens |
| `apps/mobile/modules/notification-capture` | NotificationListenerService, in-memory allowlist, Kotlin template interpreter, encrypted local queue, WorkManager sync, health and rebind, "Buka Flip" launch intent (ADR-024, ADR-037) | parsers, as build and test inputs only (JSON Schema, corpus) |
| `apps/mobile/modules/document-scanner` | VisionKit document camera on iOS, ML Kit Document Scanner on Android, camera or gallery fallback (ADR-031) | none |
| `apps/mobile/modules/app-group-inbox` | Drains the iOS App Group inbox into the outbox (ADR-029) | none |
| `apps/mobile/targets/share-extension` | Native Swift share extension, no JavaScript runtime, downscales images, writes to the App Group (ADR-029) | none |
| `apps/mobile/app-intents` | Swift "Catat transaksi" App Intent in the app target, behind `capture.ios_app_intent` (ADR-030) | none |
| `apps/web` | Next.js App Router web app and PWA, Tailwind, Radix via shadcn, web push, guest bill page | domain, validation, api-client, i18n, design-tokens |
| `apps/admin` | Separate Next.js staff console with OIDC SSO and MFA (ADR-051) | domain, validation, api-client, i18n, design-tokens |
| `services/api` | NestJS on Fastify: `/v1` and `/admin/v1`, OpenAPI 3.1, authn and authz, step-up, Socket.IO gateway, outbox relay | backend, db, domain, parsers, validation, i18n |
| `services/worker` | BullMQ workers (1.3) | backend, db, domain, parsers, validation, i18n |
| `services/inbound-email` | SES receipt consumer, mail authentication, sender checks, CaptureEvent creation | backend, db, domain, parsers, validation |
| `services/ml` | Python FastAPI internal service behind provider interfaces with a fixture mock | none (shares contracts only through its exported OpenAPI snapshot) |
| `packages/domain` | Pure TypeScript, no I/O: money, allocation, split engine, posting rules, obligations and settlements, debt simplification, dedupe fingerprints and matching, QRIS EMVCo validator, period and timezone math, id helper | none |
| `packages/parsers` | Template schema (zod, exported as JSON Schema), TypeScript interpreter, Indonesian normalizers, redaction helpers, conformance corpus | domain |
| `packages/validation` | zod 4 schemas for DTOs, realtime payloads, ML and parser outputs, remote config, analytics catalog; source of database enum CHECK values | domain |
| `packages/api-client` | Generated OpenAPI types, openapi-fetch runtime, thin TanStack Query helpers (generated code committed) | none |
| `packages/i18n` | ICU catalogs `id` (source) and `en`, formatting helpers, gated FormatJS polyfills | none |
| `packages/design-tokens` | Tokens compiled to a Tailwind v4 `@theme` block and a React Native object | none |
| `packages/db` | Drizzle PostgreSQL schema, SQL migrations, RLS policies and roles, invariant triggers, DEMO seed | domain, validation |
| `packages/backend` | Server application layer: repositories and the transaction wrapper that sets RLS context, posting persistence, KMS envelope crypto and blind indexes, payment-method visibility policy, outbox writer, notification composition, provider interfaces and mocks | db, domain, parsers, validation, i18n |
| `tooling/tsconfig` | Strict ESM tsconfig presets, no `baseUrl`, no node10 resolution; the `tsc7` command for TypeScript 7 (ADR-070) | none |
| `tooling/eslint-config` | Lint config including the boundary rules in 2.3 | none |
| `infra/terraform` | AWS ap-southeast-3 dev, staging and prod | none |
| `infra/local` | docker compose stack and mock wiring (§0.10, ADR-056) | none |

```mermaid
flowchart LR
  subgraph appsG["apps"]
    mobile["apps/mobile"]
    web["apps/web"]
    admin["apps/admin"]
  end
  subgraph nativeG["native code in apps/mobile"]
    ncap["notification-capture, Kotlin"]
  end
  subgraph svcG["services"]
    api["services/api"]
    worker["services/worker"]
    inbound["services/inbound-email"]
    ml["services/ml, Python"]
  end
  subgraph serverG["server-only packages"]
    backend["packages/backend"]
    db["packages/db"]
  end
  subgraph sharedG["shared packages"]
    parsers["packages/parsers"]
    validation["packages/validation"]
    domain["packages/domain, pure"]
    apiclient["packages/api-client"]
    i18n["packages/i18n"]
    tokens["packages/design-tokens"]
  end
  mobile --> domain & parsers & validation & apiclient & i18n & tokens
  web --> domain & validation & apiclient & i18n & tokens
  admin --> domain & validation & apiclient & i18n & tokens
  api --> backend & db & domain & parsers & validation & i18n
  worker --> backend & db & domain & parsers & validation & i18n
  inbound --> backend & db & domain & parsers & validation
  backend --> db & domain & parsers & validation & i18n
  db --> domain & validation
  parsers --> domain
  validation --> domain
  ncap -.->|"JSON Schema and corpus at build and test time"| parsers
  worker -.->|"OpenAPI snapshot only"| ml
```

### 2.3 How the boundaries are enforced

The boundaries and the two server-only packages come from ADR-004.

| Rule | Enforcement |
|---|---|
| Apps and services never import each other; packages never import apps or services | Import-boundary rules in `tooling/eslint-config`, run by `pnpm turbo run lint` in the `pnpm verify` gate |
| `packages/domain` has no I/O and no internal dependencies | Lint bans Node built-ins, network, storage and database libraries in `packages/domain`; its `package.json` has no workspace dependencies |
| Mobile, web and admin never import `packages/db` or `packages/backend` | Lint rule, and neither package is declared in the client apps' `package.json` |
| Every workspace edge is declared | Each `package.json` lists only the workspace dependencies in 2.2; a CI check compares the declared graph with this table (added in P0) |
| No `@react-navigation/*` imports in app code | Lint rule (fact MOB-07) |
| Analytics vendor SDKs only inside the analytics wrapper | Lint rule (ADR-047) |
| Kotlin interpreter matches the TypeScript interpreter | Both run the shared corpus; `pnpm conformance` requires identical outputs (ADR-026) |
| `services/ml` shares contracts, not code | The worker validates ML responses with zod schemas reconciled against the exported OpenAPI snapshot (`uv run python -m finly_ml.export_openapi`) |
| API contract matches clients | OpenAPI emit, 3.1 validation and client regeneration fail CI on drift (ADR-015) |
| Restricted Android permissions never ship | Merged-manifest check (ADR-052) |

### 2.4 Extension points for §2 "Later"

These are the only forward-looking seams. Nothing behind them is built.

| Later item | Existing seam |
|---|---|
| Trip mode with multi-currency | Every amount carries its currency; entries balance per currency; allocation never mixes currencies (ADR-006) |
| Arisan tracker | Circles, obligations and recurring rules |
| Bank-account aggregation through a licensed provider | A new capture channel feeding the same capture pipeline (4.1) |
| Home-screen widgets | Report and Beranda endpoints; neutral, amount-free push text |
| Premium subscription | Feature flags evaluated server-side (ADR-048) |
| Flip for Business collection flow | `PaymentHandoffProvider` interface (ADR-037); needs legal approval (GAP-038) |
| On-device OCR preview | Scan interface in the document-scanner module; `ReceiptExtractionProvider` (ADR-031, ADR-032) |
| Passkeys | `auth_identities.provider` |
| Mailbox OAuth connection | A new capture channel feeding the same capture pipeline |

---

## 3. Deployment, environments and delivery

### 3.1 Topology in the Jakarta region

All primary data and services run in AWS `ap-southeast-3` (ADR-020, facts INF-01, Q7). GCP `asia-southeast2` is the documented fallback for the data tier only (fact INF-02). Jakarta hosting is a PDP-risk and business choice, not a PP 71/2019 requirement (fact LEG-05). Services that fact INF-01 does not list for the region (load balancer, NAT gateway, SNS, SQS, container registry, Fargate) are confirmed by the P0 region spike before Terraform pins them.

```mermaid
flowchart TB
  people["Users, guests, staff"] --> cf["CloudFront and WAF<br/>web, admin and API hostnames"]
  subgraph region["AWS ap-southeast-3, one isolated stack per environment"]
    subgraph pub["Public subnets"]
      lb["Load balancer, sticky sessions for Socket.IO"]
      nat["NAT gateway, static egress IPs"]
    end
    subgraph priv["Private subnets, ECS services"]
      apiT["api tasks: REST, Socket.IO, outbox relay"]
      wrkT["worker tasks"]
      inbT["inbound-email tasks"]
      mlT["ml tasks, reachable from worker only"]
      webT["web tasks, Next.js"]
      admT["admin tasks, Next.js, admin hostname only"]
      unlT["Unleash, official image"]
    end
    subgraph dataS["Data subnets"]
      rds[("RDS PostgreSQL 18")]
      vk[("ElastiCache Valkey, node-based, noeviction")]
    end
    s3[("S3: attachments, inbound mail with 7-day lifecycle, exports")]
    kms["KMS"]
    sm["Secrets Manager"]
    ses["SES receiving and SES v2 API"]
    q["SNS to SQS"]
  end
  extp["FCM, APNs, Web Push, OTP provider, Sentry,<br/>Google and Apple identity"]
  cf --> lb
  lb --> apiT & webT & admT
  apiT & wrkT & inbT --> rds
  apiT & wrkT --> vk
  apiT & wrkT & inbT --> s3
  apiT & wrkT & inbT --> kms
  apiT & wrkT --> unlT
  unlT --> rds
  wrkT --> mlT
  ses --> s3
  ses --> q --> inbT
  apiT & wrkT --> nat --> extp
```

- **Network.** Only the load balancer is public. The ML service accepts calls only from the worker, with service-to-service authentication (ADR-032). Staff routes (`/admin/v1`) are served by the api tasks under the admin hostname with their own WAF rules, and staff tokens are rejected on `/v1` and the reverse (ADR-051). Egress leaves through NAT with static IPs; destinations are limited to the processors in the transfer register (GAP-037).
- **Database.** One RDS instance per environment holds the `finly` database and Unleash's own database (ADR-048). Confirm the creatable PostgreSQL version with `describe-db-engine-versions` before pinning; 17 is acceptable (ADR-020, fact INF-01). The redundancy level (Multi-AZ) follows the availability target that §12 would set (GAP-009).
- **Valkey.** One node-based cluster with a custom parameter group `maxmemory-policy=noeviction`; ElastiCache Serverless cannot be used (facts INF-04, S4-13). Keys used for rate limits have TTLs. No evicting cache exists in v1.
- **Secrets.** Provider credentials live in Secrets Manager and are injected at task start. Encryption keys never leave KMS except as wrapped data keys (ADR-013).
- **Migrations.** A one-off task running as `finly_migrator` applies migrations before services roll. Migrations are expand-then-contract so the previous and the new service version run against the same schema during a deploy.

### 3.2 Version pins for deployed components

Only pins recorded in [VERIFIED_FACTS.md](research/VERIFIED_FACTS.md) are listed; everything else says "pin at build time".

| Component | Pin | Fact |
|---|---|---|
| Node.js | 24 LTS (24.21.0); Node 26 after it becomes LTS on 2026-10-28 | S4-01 |
| pnpm, turbo | 12.x, 2.11.x | S4-02, S4-03 |
| TypeScript | 6.0.x resolvable; 7.0.2 aliased for fast noEmit checks only | S4-04 |
| NestJS, Fastify | @nestjs/core and platform-fastify 12.1.1, fastify 5.12.5 | S4-10 |
| @nestjs/swagger, zod, zod-openapi | 12.0.2, 4.6.5, 6.0.2 | S4-11, S4-17 |
| socket.io, streams adapter | 4.8.x (platform-socket.io 12.1.1 pins 4.8.3), @socket.io/redis-streams-adapter 0.3.1 | S4-10, S4-12 |
| BullMQ, bullmq-otel | 6.x (6.3.9), 2.0.1 | S4-13 |
| PostgreSQL | 18 (18.6) | S4-15, INF-01 |
| Valkey | Node-based ElastiCache Valkey; exact version pin at build time (7.2 to 9.1 offered) | INF-01, S4-16 |
| drizzle-orm, drizzle-kit | >=0.45.3, 0.31.x | S4-14, MOB-10 |
| Next.js, React (web) | 16.3.6, then 16.3.7 on release (2026-09-30); React 19.3.0 | S4-05 |
| Expo, React Native, React (mobile) | expo ~57.0.25 (at least 57.0.23), RN 0.86.3, React 19.2.3 | MOB-01, MOB-06 |
| EAS build images | macos-tahoe-26.5-xcode-26.6, ubuntu-26.04-jdk-17-ndk-r27b-sdk-57 | MOB-08 |
| Python, FastAPI, Pydantic, uvicorn | 3.14, 0.141.x, 2.13.x, 0.54.0 | S4-20 |
| Unleash server, client | v8.2.0 official image, unleash-client 6.12.1 | S4-24 |
| mailauth, postal-mime | 7.1.0 exact, 4.0.0 | LIB-01 |
| Sentry | @sentry/nestjs and @sentry/nextjs 11.0.0, @sentry/react-native 8.28.0 | S4-22 |
| OpenTelemetry | @opentelemetry/sdk-node 0.222.0; Python opentelemetry-sdk 1.45.0; collector and backend pin at build time | S4-21, S4-20 |
| Local S3-compatible store, container registry, ECS launch type, logger, E2E tools | Pin at build time (unverified) | none |

### 3.3 Environments

| Environment | Where | Data | Providers | Deploys |
|---|---|---|---|---|
| local | Developer machine, `infra/local` compose | DEMO seed | All mocks (ADR-056) | `pnpm stack:up`, `pnpm dev` |
| dev | ap-southeast-3, own network and Terraform state | DEMO seed | Mocks, except where a slice tests a provider sandbox | Every merge to `main` |
| staging | ap-southeast-3, production-shaped | Synthetic and staff test accounts | Real providers in test or sandbox modes where approved | After dev smoke tests pass |
| prod | ap-southeast-3 | Real users | Real providers only; mocks refuse to start (ADR-056) | Manual approval |

No production data is copied to another environment. Each environment has its own KMS keys, so a dev key can never decrypt production data. Flags default to off for every unverified integration in every environment.

### 3.4 CI/CD

All commands are planned; P0 creates them and records the final forms in `AGENTS.md`.

```mermaid
flowchart LR
  pr["Pull request"] --> v["pnpm verify<br/>typecheck, lint, test, build"]
  v --> g["Contract and safety gates<br/>db:check, openapi validate and client diff,<br/>conformance, test:rls, test:invariants,<br/>test:authz, test:scrub, Android manifest check"]
  g --> it["test:integration and E2E<br/>against the local stack"]
  it --> m["Merge to main"]
  m --> img["Build images tagged by commit"]
  img --> dev["dev: migrate, roll services, smoke"]
  dev --> stg["staging: migrate, roll, E2E"]
  stg --> ok{"Manual approval"}
  ok --> prod["prod: migrate, roll"]
  m --> eas["EAS preview builds<br/>Kotlin conformance, 16 KB check"]
```

- Terraform plans run on every infrastructure PR; applies to staging and prod need approval.
- Renovate opens dependency PRs, with a fast lane for security releases (ADR-003); Next.js runs scheduled monthly security releases (fact S4-05).
- Every new dependency is justified in its PR (licence, size, maintenance) and added to the dependency register (§0.7, ADR-003, GAP-042).

### 3.5 Mobile delivery with EAS

| Profile | Purpose | API environment | Distribution |
|---|---|---|---|
| development | Development client (Expo Go cannot load the native modules, fact MOB-11) | local or dev | Internal |
| preview | Internal testers | staging | Internal |
| production | Store builds | prod | EAS Submit |

- **EAS Submit.** The first Play submission goes to the internal testing track; iOS builds go to App Store Connect and TestFlight, and App Review submission stays manual (fact MOB-08). Play publishing needs the Financial features declaration (GAP-024), a PT organization account with D-U-N-S (GAP-040) and developer verification for Indonesia, which starts 2026-09-30 (GAP-041, fact android-21-developer-verification-indonesia).
- **EAS Update** is off in production until signed updates are approved (ADR-054, GAP-021); it is used only on development and preview channels. If it is enabled later, CI uploads Sentry source maps for update bundles (fact S4-22).
- **Release checks.** 16 KB page alignment on every release build before 2027-02-01 (fact MOB-05); UIScene support enabled from P0 (`ios.enableSceneSupport`, expo 57.0.23 or later, fact MOB-06); target API 36 (fact MOB-04).

### 3.6 Running everything locally (§0.10)

```text
pnpm install --frozen-lockfile
pnpm stack:up                         PostgreSQL 18, Valkey, Unleash, S3-compatible store, mail drop
pnpm --filter @finly/db db:migrate
pnpm --filter @finly/db db:seed       every record labelled DEMO
pnpm dev                              api, worker, inbound-email, ml mock, web, admin
pnpm --filter @finly/mobile start     development build, not Expo Go
```

Mocks sit behind the production interfaces and are selected by environment (ADR-056):

| Interface | Local mock |
|---|---|
| OtpProvider | Codes shown on a dev inbox page |
| PushSender | Writes to the dev inbox page |
| Inbound email | Drops `.eml` fixtures into the same S3-to-queue pipeline |
| Outbound email | Local mail drop |
| Kms | File-based key |
| ML providers | Fixture responses, including failures and timeouts |
| PaymentHandoffProvider | No network; the Android and iOS open calls are real |
| Staff OIDC | Mock identity provider for admin |
| Analytics sink | Schema-checked console |
| Source registry | Registry release signed with a local key; corpus samples for parser tests |

---

## 4. Data flow per feature

### 4.0 Common write and read paths

Every state change follows one path, so side effects are never lost or duplicated:

```mermaid
flowchart LR
  client["Client<br/>Idempotency-Key, If-Match"] --> guard["API guards<br/>auth, recent auth, lock, flag, rate limit"]
  guard --> svc["Service in packages/backend<br/>policy checks, packages/domain rules"]
  svc --> tx["One database transaction<br/>rows, ledger entries, daily aggregates,<br/>change_feed, outbox_events, idempotency record"]
  tx --> commit["COMMIT<br/>deferred balance trigger"]
  commit --> relay["Outbox relay"]
  relay --> jobs["BullMQ jobs"]
  relay --> hints["Realtime hints"]
  hints --> refetch["Clients refetch over REST"]
```

Reads go through REST with TanStack Query. Mobile also keeps a local SQLite cache fed by `GET /v1/sync/changes` (ADR-016). Realtime events never carry data, only `{ type, entityId, version }` (ADR-018).

### 4.1 F1 Automatic transaction capture

The pipeline is capture, normalize, parse, dedupe, enrich, review, post, learn (F1). Where each stage runs depends on the channel:

| Stage | Android notification | Email forwarding | iOS share, App Intent, web upload | E-statement import |
|---|---|---|---|---|
| Capture | Listener on the phone | SES to S3 to inbound-email | Extension or intent to App Group to app; web uploads to S3 | Protected PDFs decrypted on the device, then upload to S3 |
| Normalize and parse | Kotlin interpreter on the phone | TypeScript interpreter in the worker | Text: TypeScript interpreter on the device. Images: OCR through the ML provider, then the TypeScript interpreter in the worker | Import templates in the worker |
| Dedupe | Repost check on the phone, then server fingerprint and fuzzy match (ADR-027) | Server | Server | Reconciliation in the preview |
| Enrich | Worker, F1.7 order | Worker | Worker | Worker |
| Review | Review Inbox; raw text only on the phone | Review Inbox | Review Inbox | Import preview |
| Post | On confirm or an auto-confirm rule | Same | Same | On preview confirmation |
| Learn | User rules at once; global templates only from donated, redacted samples (GAP-045) | Same | Same | Same |

**Enrichment order (F1.7).** Account mapping ("ask once, then remember"), own-account transfers and top-ups and card or paylater repayments as transfers, fee lines, split-bill link to a bill the user paid (F8), settlement match ("Tandai sudah diterima?"), merchant normalization and category prediction (F11). When mapping and category (or transfer counterpart) are resolved, the worker creates a `pending_review` JournalEntry, which is balanced but excluded from balances and aggregates (ADR-008); otherwise the candidate waits in the Review Inbox for the missing answer. Auto-confirm rules never apply to unverified or redacted candidates.

**Android notification capture** (ADR-024, ADR-026, ADR-027):

```mermaid
sequenceDiagram
  autonumber
  participant BA as Bank or e-wallet app
  participant OS as Android system
  participant L as Listener service, Kotlin
  participant Q as Encrypted local queue
  participant JS as Finly app, React Native
  participant WM as WorkManager
  participant API as services/api
  participant DB as PostgreSQL
  participant W as services/worker
  BA->>OS: post notification
  OS->>L: onNotificationPosted
  alt package not in the verified allowlist
    L-->>L: return at once, nothing stored, logged or sent
  else allowlisted package
    L->>L: skip reposts and updates by package, key and content hash
    L->>L: Kotlin interpreter runs the enabled templates for this package
    Note right of L: OTP-redacted text gives a partial candidate<br/>no match gives an unparsed item for quick-fill
    L->>Q: write candidate and raw text, AES-GCM with a Keystore key, raw text TTL
    L-->>JS: local event if the app process is alive
    JS->>Q: read pending items
    JS-->>JS: Review Inbox shows the pending entry, F1 target 5 seconds
    L->>WM: enqueue unique batch sync with a network constraint
  end
  WM->>Q: read unsent candidates, never raw text
  WM->>API: POST /v1/captures:batch with Idempotency-Key and a client id per item
  API->>API: capture credential check, zod validation of each item
  API->>DB: one transaction: capture_events, parsed_candidates, fingerprint HMAC, outbox
  API-->>WM: per-item results
  WM->>Q: mark synced, raw text stays on the phone until its TTL
  API-)W: outbox relay enqueues capture-enrich
  W->>DB: dedupe, then enrichment in F1.7 order
  W->>DB: pending_review entry, or posted under an auto-confirm rule
  W-)JS: realtime hint, app refetches
  JS->>API: user confirms, edits, merges or ignores
  API->>DB: post, update daily aggregates, create or update user rules
```

- **Allowlist and templates.** Staff publish a signed SourceRegistryRelease (ADR-025). The app fetches it with ETag, verifies the ECDSA signature against pinned public keys and hands it to the native module, which verifies it again and keeps the package allowlist in memory. The initial allowlist is exactly the `pkg-*` and `flip-android-package` facts; the Gojek app package is unverified and excluded. Each template has its own flag `capture.template.<template_id>` and cannot be enabled without passing the corpus gate.
- **Credential for background upload.** WorkManager may run without the JavaScript runtime, so the module holds a device-bound upload credential that reaches only `POST /v1/captures:batch` and `PUT /v1/devices/{deviceId}/listener-health` (API.md 1.2), stored under a Keystore key and revoked with the session. This is an implementation detail of ADR-024 that the threat model covers.
- **Health.** The module reports last captured time, `isNotificationListenerAccessGranted` and disconnects; it calls `requestRebind` on disconnect. Beranda shows a warning when access is revoked or the listener is dead (F1 acceptance, fact android-10-nls-lowram-rebind). Low-RAM devices on API 29 and below are routed to email setup; work-profile listeners are documented as unsupported.
- **Privacy guarantees.** Non-allowlisted notifications are dropped before any read beyond the package name; an instrumentation test proves nothing is persisted, logged or transmitted (F1 acceptance). Raw text leaves the phone only for opted-in AI fallback (off, GAP-006) or consented sample donation (GAP-045).

**Email forwarding ingestion** (ADR-028, facts INF-03, LIB-01):

```mermaid
sequenceDiagram
  autonumber
  participant BK as Bank mail server
  participant MB as User mailbox, forwarding filter
  participant SES as SES receiving, Jakarta
  participant S3 as S3 inbound bucket, SSE-KMS
  participant SQ as SNS then SQS
  participant IE as services/inbound-email
  participant DB as PostgreSQL
  participant W as services/worker
  participant APP as Finly app or web
  BK->>MB: transaction email
  MB->>SES: forward to the user's random address at the inbound subdomain, GAP-044
  SES->>S3: raw MIME through the S3 action
  SES->>SQ: receipt notification
  SQ->>IE: message with the object key
  IE->>DB: look up the SHA-256 of the local part in inbound_addresses
  alt unknown or rotated address
    IE->>S3: delete the object, count only
  else active address
    IE->>S3: read raw MIME
    IE->>IE: mailauth checks DKIM, ARC, SPF, DMARC, postal-mime parses
    alt Gmail forwarding confirmation, behind a flag until its sender is verified
      IE->>DB: email_forwarding_setups, code or link encrypted, short retention
      IE-)APP: hint, setup screen shows the code or link
    else sender domain verified in the registry
      IE->>DB: capture_event with object key, verdicts and retention_expires_at, outbox
      IE-)W: capture-parse through the outbox relay
      W->>S3: read and decrypt in memory
      W->>W: TypeScript interpreter with email templates
      W->>W: failed authentication sets is_unverified, never auto-confirmed
      W->>DB: dedupe and enrichment as for Android
      W-)APP: realtime hint, Review Inbox item
    else any other sender
      IE->>S3: delete at once, drop
    end
  end
  Note over S3,W: retention-purge job and the bucket lifecycle remove raw mail after 7 days by default, configurable
```

- Each user has one active random inbound address; rotating it marks the old one `rotated`, after which its mail is dropped (F1).
- No bank sender domain is verified yet (GAP-045), so production accepts no bank mail until real, consented samples verify a domain; the pipeline is exercised end to end with `.eml` fixtures.
- Unknown formats from verified senders reach the Review Inbox, where the owner's app fetches the decrypted text for the quick-fill form during the retention window.

**iOS Share Extension and App Intent** (ADR-029, ADR-030, facts MOB-13, ios-02-shortcuts-triggers, ios-04-share-extension-memory):

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant SRC as Bank app, Photos or Shortcuts
  participant EXT as Share extension, Swift, no JS
  participant AI as Catat transaksi App Intent, app target
  participant AG as App Group inbox
  participant APP as Finly app, app-group-inbox module
  participant API as services/api
  participant W as services/worker and ML provider
  alt Share extension
    U->>SRC: share a screenshot or text
    SRC->>EXT: items
    EXT->>EXT: downscale images, no parsing
    EXT->>AG: write item file and metadata
    EXT-->>U: done, review happens in Finly
  else App Intent, flag capture.ios_app_intent default off
    SRC->>AI: automation passes text or a file, input format unverified
    AI->>AG: enqueue only, authentication policy alwaysAllowed
    AI-->>SRC: returns, background on iOS 26 and later, opens the app below 26
  end
  U->>APP: open Finly
  APP->>AG: drain into the local outbox, delete drained files
  alt text item
    APP->>APP: TypeScript interpreter parses on the device
    APP->>API: POST capture with source ios_share or shortcut and an Idempotency-Key
  else image item
    APP->>API: upload the image by signed URL, POST capture with the image reference
    API-)W: capture-parse: OCR, then TypeScript interpreter
  end
  W-)APP: realtime hint, candidate in the Review Inbox
  U->>APP: confirm in the app
```

- The extension's memory budget is set by measuring on the oldest supported iPhone; Apple publishes no number (fact ios-04-share-extension-memory).
- Screenshots are raw capture payloads: they follow the raw-payload retention default and "Hapus data mentah" (ADR-053). OCR has no production provider until GAP-004 closes, so the image path stays behind a flag in production and the text path works regardless.
- Setup guides target iOS 17 and later Message and Email automations. The iOS 27 Notification trigger is not promised until a device test confirms it runs without confirmation and what it passes (fact ios-02-shortcuts-triggers).
- The web "Upload" entry uses the same image path.

**E-statement import** (F1, part of F18):

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant C as App or web
  participant API as services/api
  participant S3 as S3 attachments
  participant W as services/worker
  participant DB as PostgreSQL
  U->>C: choose a PDF or CSV and the account it belongs to
  opt password-protected PDF
    U->>C: enter the file password
    C->>C: decrypt on the device or in the browser, library chosen in P3
    Note right of C: the password never leaves the device and is never stored
  end
  C->>API: POST import job with Idempotency-Key
  API-->>C: signed upload URL
  C->>S3: upload the CSV, the unprotected or decrypted PDF, or text extracted on the device
  C->>API: upload complete
  API->>DB: outbox import.uploaded
  API-)W: import-parse
  W->>W: extract if needed, per-bank import template, flag-gated
  W->>DB: rows become capture_events with channel import, and candidates
  W->>DB: reconcile each row with existing entries: match, gap or ambiguous
  W-)C: hint, preview ready
  C->>API: GET preview
  U->>C: resolve ambiguous rows, confirm
  C->>API: POST confirm with Idempotency-Key
  API->>DB: matches linked as provenance, gaps posted, balance-after rows feed the F10 balance check
```

- Statement rows usually carry a date without a time, so reconciliation matches on local date, amount, direction, account and reference, and asks the user about ambiguous rows instead of guessing. Re-importing the same file changes nothing.
- The original file is deleted after extraction; extracted rows follow the raw-payload retention (ADR-053).
- F1 says the file password "is entered locally and never stored", and §1 asks to process on the device where possible, so the client decrypts protected PDFs and the server never receives the password; the API therefore has no unlock operation. Where a platform's library can decrypt but not re-save a PDF, the client uploads the extracted text instead of the file. The decryption libraries for mobile and the browser and the server extraction library are unverified and chosen in a P3 spike, where this flow is recorded as an ADR.
- If the spike finds no workable on-device decryption for a platform, the fallback is a product decision, recorded as a CONFLICT in OPEN_QUESTIONS.md before any password is sent to the server. Options: A. on that platform, ask for a CSV or for the PDF to be imported where it can be decrypted; B. send the password to the API, which decrypts in request memory and never stores, logs or queues it. Recommendation: A, which keeps F1's "locally". No import template is verified yet (GAP-010, GAP-045).

**Transparency and control (F1.10).** "Yang kami baca" reads `capture_channel_states`, the source registry and retention settings. Pause and resume per channel is a server setting mirrored to the phone; a paused Android listener drops allowlisted notifications in memory too. "Hapus data mentah" deletes the phone queue's raw text and enqueues deletion of the user's server raw payloads. Per-OEM battery guides are remote data that link to the battery optimization settings list, never a direct exemption request (fact android-19-oem-background-killing). The AI parsing fallback (`ParsingFallbackProvider`) exists only as an interface with a mock and a default-off flag (GAP-006).

### 4.2 F2 Friends, messaging and savings insights

- **Friends.** Add by username, QR code, invite link (4.7 and 5.14) or contact discovery. Discovery is picker-first: selected numbers are normalized to E.164 on the device, sent over TLS, matched on the server as HMAC-SHA256 against `phone_lookup_hashes`, and discarded; non-users are never stored (ADR-044). Privacy settings are checked in the service layer on every search and circle add.
- **Messaging.** A message write stores the row and an outbox event; the relay sends `message.created` hints to the thread room and a push job for offline members (neutral text, 5.7). Bill cards reference the bill id and re-render on `bill.updated`. Edit and delete windows use a remote-config limit; the spec gives no value. Blocks are enforced in the service layer for messaging, insight visibility and circle adds (F2 acceptance). Reports create AbuseReports for the admin takedown queue.
- **Insights.** Computed on the server from `ledger_daily_aggregates` by the same reporting module that serves F14, so insight numbers equal report numbers by construction (F2 acceptance, ADR-010). Spending excludes own-account transfers and receivable and payable movements; "reimbursements" awaits GAP-046. Refunds reduce the original category's spending (F10) and are also shown as a separate figure (F2), so the daily aggregates keep refund amounts apart from other credits (DATA_MODEL `ledger_daily_aggregates`). A property test over generated ledgers, refunds included, checks that insight figures equal report figures.
- **Share composer.** The client picks metrics; the server builds the InsightCard from its own figures with `show_amounts` false by default. The image export is rendered on the device from the card and never includes account names or balances. Cards are soft-deletable.
- **Monthly recap and challenges.** `recap-generate` runs on the 1st in each supported timezone; the push is neutral. Challenge scores are percent improvement against each member's own baseline, computed on the server; members see percentages only.

### 4.3 F3 Bill scanning and splitting

**Receipt scan to published bill:**

```mermaid
sequenceDiagram
  autonumber
  actor U as Creator
  participant APP as Finly app
  participant DS as document-scanner module
  participant API as services/api
  participant S3 as S3 attachments
  participant W as services/worker
  participant ML as services/ml
  participant DB as PostgreSQL
  U->>APP: Scan struk
  APP->>DS: scan with VisionKit or ML Kit, camera or gallery fallback
  DS-->>APP: page images, several for long receipts
  APP->>APP: blur and glare check, retake if needed
  APP->>APP: keep images and the draft locally, outbox works offline
  APP->>API: create attachments, upload by signed URL to S3
  APP->>API: POST receipt extraction with Idempotency-Key
  API->>DB: extraction queued, duplicate warning by image hash
  API-)W: receipt-extract
  W->>ML: ReceiptExtractionProvider, mock until GAP-004, stages per GAP-005
  ML-->>W: extraction
  W->>W: zod validation, reconcile items against the printed total
  W->>DB: normalized items with bounding boxes, validation report, latency
  W-)APP: progress hints, then ready
  opt user cancels
    APP->>API: cancel, the job stops and the draft is untouched
  end
  APP->>API: create the draft bill from the extraction
  U->>APP: review items, charges, participants, payers, assignment
  APP->>APP: split preview with packages/domain, ADR-033
  APP->>API: PATCH draft with If-Match, or claim operations in self-claim mode
  U->>APP: Publish
  APP->>API: POST publish with If-Match and Idempotency-Key
  Note over API,DB: continues in the F8 publish diagram
```

- **Split engine.** One pure function in `packages/domain` runs on the device for the live summary and "kenapa segini?", and on the server at publish, where its result is authoritative. The calculation order is provisional (ADR-033) and the allocation is largest remainder with a deterministic tie-break (ADR-006). The §7 worked-example tests stay blocked (GAP-002).
- **Self-claim.** Members send claim and unclaim operations; the server applies them as set operations under a row lock on the bill, bumps `bills.version` and emits `bill.updated`, and clients refetch. Five simultaneous claimers lose nothing (F3 acceptance, ADR-017).
- **Rules.** Rates are always data read from the receipt or entered; limits of 200 items and 50 participants are configurable; unassigned items block publish unless "bagi rata sisanya"; the reconciliation badge reads "Cocok dengan total struk" or the difference, which the creator must accept before publishing.
- **Creating from a transaction.** "Split tagihan ini" pre-fills the amount and paying account from the entry, which publish then converts (4.8).
- **Edits after publishing** create a BillVersion, recompute, post adjusting entries for differences only, create adjustment obligations where someone already paid another amount, and notify affected people.
- **Without an extraction provider** (production until GAP-004 closes) the scan flow keeps the receipt image and opens manual item entry.

### 4.4 F4 Payer and participant experiences

- **Role projection.** `GET` on a bill returns the viewer's roles on that bill (creator, payer, participant, guest) and a projection for those roles; "Kamu yang bayar" and "Kamu perlu bayar" differ in header, primary action and role label (F4).
- **Beranda.** Piutang and Utang cards are sums and counts of open obligations per direction for the viewer.
- **Nudges and reminders.** "Ingatkan" inserts an ObligationNudge; the server rejects a second one within 12 hours for the same obligation. Circle reminder schedules (default day 1, 3 and 7) run in `reminders-send` and defer anything that falls in 21:00 to 08:00 local time.
- **Disputes.** "Ajukan koreksi" creates a Dispute on a line or share and notifies the creator; the obligation shows "Ada koreksi".
- **Traktir, Terima tunai.** Traktir posts the F8 forgiveness entries on both ledgers; Terima tunai confirms a settlement into the payer's cash account.

**Settlement marking and auto-match** (F1.7, F4, F8):

```mermaid
sequenceDiagram
  autonumber
  actor PT as Participant Budi
  participant PA as Participant app
  participant API as services/api
  participant DB as PostgreSQL
  participant W as services/worker
  participant YA as Payer app
  actor PY as Payer Andi
  PT->>PA: Tandai sudah bayar, optional proof screenshot
  opt proof screenshot
    PA->>API: upload proof, OCR pre-fills amount, time and reference
  end
  PA->>API: POST settlement on the obligation with Idempotency-Key
  API->>DB: settlement marked, obligation marked_paid
  API->>DB: Budi's entry: debit Payable to Andi, credit source account, plus a captured fee
  API->>DB: link Budi's captured outgoing transfer if one matches, no new spending
  API-)YA: hint and notification, status Menunggu konfirmasi
  Note over W,DB: separately, Andi's incoming credit arrives through capture
  W->>DB: settlement match: counterparty name fuzzy-matches Budi, amount equals the open obligation
  W-)YA: suggestion
  YA-->>PY: Sepertinya Budi sudah transfer Rp 44.275 ke BCA kamu. Konfirmasi?
  PY->>YA: Konfirmasi diterima
  YA->>API: POST confirm with the capture link and Idempotency-Key
  API->>DB: Andi's entry: debit receiving account, credit Receivable from Budi
  API->>DB: capture linked, never income, obligation confirmed, bill settling or settled
  API-)PA: hint, status Lunas
```

- When the payer confirms a matched credit before the participant marks anything, the confirmation creates the settlement with `marked_by` set to the payer.
- F1.7 describes the match as a suggestion, while F4 says an auto-match can confirm a payment. The design stores every match as a suggestion that the payer confirms with one tap; confirming without a tap would need a product decision. This CONFLICT is proposed for OPEN_QUESTIONS.md and not yet numbered; cite its GAP id here once it is.
- A payer rejection of a marked payment reverses the participant's settlement entry.

### 4.5 F5 Paying through Flip and other methods

**Payment handoff Level 1** (ADR-037, facts flip-android-package, flip-ios-appstore-id, flip-deeplink, android-open-installed-app):

```mermaid
sequenceDiagram
  autonumber
  actor U as Participant
  participant APP as Finly app
  participant API as services/api
  participant OS as Android or iOS
  participant FL as Flip app or store page
  U->>APP: open Kamu perlu bayar
  APP->>API: GET the obligation with masked granted methods, and GET /v1/config
  API-->>APP: masked methods such as BCA •••• 4821, enabled providers only
  U->>APP: choose a method
  APP->>API: reveal, see the F6 diagram, needs a grant and recent authentication
  opt method changed in the last 72 hours
    APP-->>U: Rekening pembayar berubah, acknowledge before copying
    APP->>API: POST acknowledgement
  end
  APP-->>U: pay sheet with bank, account number, holder name, exact amount, copy buttons
  U->>APP: copy account number, then amount as plain digits equal to the obligation
  U->>APP: Buka Flip
  alt Android
    APP->>OS: getLaunchIntentForPackage id.flip, declared in the queries list
    OS-->>FL: Flip opens, or the https Play listing through com.android.vending if absent
  else iOS
    APP->>OS: open https://apps.apple.com/app/id1439301290
    OS-->>FL: App Store page
  end
  U->>FL: transfer inside Flip, Finly sees nothing
  U->>APP: return to Finly
  APP-->>U: Sudah transfer?
  U->>APP: Ya
  APP->>API: Tandai sudah bayar, settlement diagram in 4.4
```

- **Providers.** `flip_level1`, `bank_transfer`, `ewallet`, `qris_image` and `cash` implement `PaymentHandoffProvider`, each with a remote flag that removes it from the pay sheet without an app release (F5 acceptance). The pay sheet reads enabled providers from `/v1/config`, with compiled-in defaults that fail closed.
- **Not built.** Level 2 has no documented Flip parameters (GAP-029); Level 3 needs Flip for Business and legal approval (GAP-030, GAP-038). Saved Flip request links stay behind `payments.flip_request_link`, default off, with an empty domain allowlist (ADR-038, GAP-028). flip.id universal-link paths are not used (fact flip-deeplink).
- **Other methods.** Bank transfer copies details and offers the Android app chooser; e-wallets open the wallet app when its verified package is installed; QRIS shows the original uploaded image full screen or saves it to the gallery, never modified (ADR-039), and warns when the share exceeds the Rp10.000.000 limit held in remote config (fact qris-limits-fees). The bank registry powers pickers with neutral monograms (ADR-040, GAP-031).

### 4.6 F6 Payment methods with circle-level sharing

**Reveal with grant check and re-authentication** (ADR-023, ADR-036):

```mermaid
sequenceDiagram
  autonumber
  actor V as Viewer
  participant APP as Finly app
  participant SS as expo-secure-store, biometric-bound secret
  participant API as services/api
  participant POL as PaymentMethodVisibility policy
  participant DB as PostgreSQL
  participant KMS as AWS KMS
  V->>APP: tap the masked method
  alt no reauth grant within the window
    APP->>API: POST reauth challenge
    API-->>APP: nonce
    alt biometrics
      APP->>SS: read the device secret with requireAuthentication, BIOMETRIC_STRONG
      SS-->>APP: secret after the system prompt
      APP->>API: POST reauth with the HMAC of the nonce
    else PIN
      APP->>API: POST reauth with the PIN
    end
    API->>DB: verify, apply the 5 and 10 wrong-PIN rules, create reauth_grant for this session
  end
  APP->>API: POST reveal with context bill or circle
  API->>API: recent-authentication guard, else 403 recent_auth_required
  API->>POL: canReveal for viewer, method and context
  POL->>DB: live grant, not revoked, no block, method not archived
  alt no grant covers the viewer
    API-->>APP: 403 forbidden, or 404 when the viewer cannot see the method at all
  else grant covers the viewer
    API->>KMS: unwrap the owner's data key, short in-memory cache
    API->>API: decrypt account number and holder name
    API->>DB: audit_logs entry with ids only
    API-->>APP: PaymentMethodRevealed, Cache-Control no-store
    APP-->>V: full details on a FLAG_SECURE screen with copy buttons
  end
```

- Lists return only the masked schema; the revealed schema exists on one endpoint, so the serializer cannot leak it elsewhere (ADR-014, ADR-036). Realtime events, push payloads, notifications, messages and other users' exports never contain revealed details.
- Adding, editing or archiving a method needs recent authentication and no active SecurityLock (security_locked 423 during the 24 hours after a phone or email change, F9). Account-number and holder-name changes create a new version and a PaymentMethodChangeLog row, which drives the 72-hour "Rekening pembayar berubah" acknowledgement.
- Grants (private by default, all friends, circles, users, one bill) are checked without caching, so revocation is immediate. If no granted method remains on an open bill, participants see "Minta info pembayaran", which sends a message to the payer.
- Account numbers are validated per registry format; QRIS images pass the EMVCo validator in `packages/domain` (ADR-039).
- The authorization matrix test (`test:authz`) enumerates every endpoint, realtime event, push template, export and guest route against viewer roles (F6 acceptance).

### 4.7 F7 Circles

- **Membership.** Invites by link or QR carry a 256-bit token stored as a hash with expiry, maximum uses and optional approval (ADR-005). Deep links land in the circle; deferred links are covered in 5.14. Roles owner, admin and member gate settings, removals and bill creation.
- **Balances.** Per circle and currency, each member's net is the sum of open obligations; "who owes whom" is the obligation list. Circle balances equal open obligations by construction (F7 acceptance).
- **Simplify debts.** `GET` returns a before-and-after preview computed by `packages/domain` (ADR-035). Applying it (If-Match on the circle version) cancels the included obligations, creates the new ones, and posts reclassification entries that move receivable and payable balances between counterparties without touching income or expense. "Lunasi semua" lists one transfer per pair from the result.
- **Leaving and deleting.** A member who leaves with open balances stays as "Sudah keluar" on those bills. The UI's "Hapus" archives the circle (`archived_at`, history kept, DATA_MODEL `circles`); circles are never hard-deleted. Only the owner archives (API.md), and only when every member's balance in the circle is zero; otherwise the API returns `409 circle_has_open_balances` (API.md 1.7). An archived circle therefore has no open obligations: members still read its history (lists with `includeArchived`), and its realtime room closes.
- **Recurring bills** are RecurringRules of kind circle bill, limited to the schedule engine until GAP-011 closes.

### 4.8 F8 Split bills in each person's finances

**Bill publish to ledger posting** (ADR-008, ADR-033, ADR-034):

```mermaid
sequenceDiagram
  autonumber
  participant APP as Creator app
  participant API as services/api
  participant D as packages/domain
  participant B as Posting service, packages/backend
  participant DB as PostgreSQL
  participant R as Outbox relay
  participant W as services/worker
  participant P as Participants' apps
  APP->>API: POST publish with If-Match and Idempotency-Key
  API->>DB: BEGIN, lock the bill row, check version and draft status
  API->>API: totals reconcile or difference accepted, no unassigned items, limits
  API->>D: compute shares, ADR-033, provisional until GAP-002
  D-->>API: BillShares that sum exactly to the total
  API->>D: obligations, single payer or ADR-034 for several payers, GAP-003
  API->>D: F8 posting rules for bill published
  D-->>API: balanced entry drafts for each affected user
  API->>B: persist
  B->>DB: per user, with SET LOCAL app.user_id: entries with deterministic keys, lines, aggregates, change_feed
  B->>DB: capture linking: link the payer's pending debit, or reverse and repost a posted expense
  B->>DB: bill_shares, obligations, bill_versions, bill_events, status published, version plus 1
  B->>DB: outbox bill.published
  API->>DB: COMMIT, deferred trigger checks every entry balances per currency
  API-->>APP: new bill version, stored for Idempotency-Key replay
  R->>DB: claim outbox rows with FOR UPDATE SKIP LOCKED
  R-)P: bill.updated hints to bill and circle rooms
  R-)W: jobs: notifications and push, bill card in the circle thread, budget checks
```

- **Posting rules** (F8 table) are pure functions in `packages/domain` that return balanced drafts; `packages/backend` persists all entries of one business event in one transaction with deterministic idempotency keys (`<event>:<source id>:<version>:<user id>`), so a retried publish or settlement never posts twice (ADR-008).
- Publish is atomic: every ledger, share and obligation exists, or none does. Guests have no ledger; the payer holds a receivable from the guest's counterparty.
- **Participants** see their entry at once with the "Split bill" badge and can recategorize or dispute. "Bukan tagihanku" voids their entries through reversals after the creator is notified.
- **Capture links** replace duplicates everywhere: the payer's restaurant debit links to the bill payment, each participant's transfer links to their settlement, the payer's incoming credits link to settlements and never count as income. A payer debit that was already posted as a normal expense is converted by reversal and repost.
- **Reports and budgets** see only each person's own share because receivable and payable lines never hit income or expense accounts.
- **Edits** post adjusting entries for differences only; **voids** post reversals for everyone.
- Tables for entries, lines, shares and obligations are in DATA_MODEL.md under the ledger and bills domains.

### 4.9 F9 Onboarding, sign-in and app security

- **Sign-in.** Phone OTP through `OtpProvider` (WhatsApp first, SMS fallback; mock until GAP-043), email OTP through SES, Google and Apple behind flags (offering Google on iOS requires an equivalent option, fact ios-05-guideline-4-8). OTP rules from F9 are enforced in the API with Valkey counters per number, device and IP; Play Integrity and App Attest are soft signals only (ADR-045). One account links several AuthIdentities; Apple identities are keyed on `sub` (ADR-055).
- **First run** is a resumable server-side state per user; each step emits a catalogued analytics event. Step 6 on Android shows the prominent disclosure with an explicit "Setuju", stores a ConsentRecord, then opens Notification Access, the brand's battery guide and the self-test, during which only the app's own package is allowlisted (fact android-12-play-prominent-disclosure). Minimum age handling waits for GAP-034.
- **App lock.** A 6-digit PIN with a local verifier for offline unlock and a server verifier for step-up; biometrics through `expo-secure-store` `requireAuthentication` for the step-up secret, and `expo-local-authentication` with `biometricsSecurityLevel: 'strong'` and `disableDeviceFallback` as the UI gate (ADR-023, facts MOB-15, MOB-16). Auto-lock after 1 minute in the background by default.
- **Screen protection.** App-switcher protection on iOS; FLAG_SECURE only on the PIN pad and full account-number screens (fact android-18-biometric-flag-secure). "Mode privasi" is a per-user setting (`profiles.is_privacy_mode`) applied on the client, which masks amounts until tapped.
- **Sessions.** Device list with last activity and remote sign-out; new-device sign-ins alert other devices and the verified channel. A phone or email change requires step-up, notifies the old channel and creates a 24-hour SecurityLock on payment-method changes and data export.

### 4.10 F10 Accounts and transactions

- **Accounts** are LedgerAccounts with the §5 subtypes plus `emoney_card`, `investment` and `loan` (ADR-009). Opening balances post against the opening-balance account. Balances are always derived from posted lines, never stored (ADR-008).
- **Manual entry** parses shorthand ("50rb", "1,2jt") with the `packages/domain` money parser and works offline through the outbox. Quick actions from the app icon use a library chosen in P1 (unverified).
- **Edits and deletes** post reversing or adjusting entries. Delete holds the reversal on the client for the 5-second undo, so an undone delete creates nothing.
- **Refunds** link to the original entry and credit its category; they never count as income. Credit card and paylater repayments are transfers.
- **Balance check.** When a capture carries a balance-after, the worker compares it with the derived balance at that time; a mismatch shows "Saldo tidak cocok" with "Sesuaikan", which posts a "Penyesuaian saldo" adjustment. "Update saldo" posts the same kind of entry. Nothing changes silently.
- **Provenance.** The detail screen reads CaptureLinks ("Dari notifikasi BCA, 28 Sep 19:42"), the entry's reversal chain as edit history, and links to bills, settlements and recurring rules.

**Offline outbox sync** (ADR-016, F10 acceptance "retrying a sync never duplicates a transaction"):

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant UI as Mobile UI
  participant LDB as SQLite with SQLCipher
  participant DR as Outbox drainer
  participant API as services/api
  participant DB as PostgreSQL
  U->>UI: save an expense while offline
  UI->>UI: validate with packages/validation, newId gives a UUIDv7
  UI->>LDB: one local transaction: row marked pending sync, outbox row with Idempotency-Key
  UI-->>U: shown at once with a pending-sync marker
  Note over DR: runs on foreground, on reconnect and on realtime reconnect, FIFO per entity
  loop until the outbox is empty or offline
    DR->>API: POST the entry with its Idempotency-Key
    alt first attempt
      API->>DB: record the key in progress, post the entry, store the response
      API-->>DR: 201 canonical entry
    else retry after a lost response
      API-->>DR: stored response, no second entry
    else same key still in flight
      API-->>DR: 409 request_in_progress, retry with backoff
    else versioned aggregate changed on the server
      API-->>DR: 409 version_conflict with the current version
      DR->>LDB: mark the draft conflicted, the user chooses
    end
    DR->>LDB: replace the local row with the canonical row, delete the outbox row
  end
  DR->>API: GET /v1/sync/changes?cursor=seq
  API-->>DR: changes since the cursor, with tombstones
  DR->>LDB: apply changes, store the new cursor
  Note over DR,LDB: after a bounded number of failures an item moves to Gagal disinkronkan, never dropped
```

### 4.11 F11 Categories and auto-categorization

- **Prediction order** in the enrichment step: user rules, the user's history with the merchant, the global merchant directory (merchants and aliases), `CategoryClassifier` (mock until GAP-007), then Lainnya with a prompt. Low-confidence predictions stay in the Review Inbox. Transfers to people never go to the global directory or classifier.
- **Corrections** create or update CategoryRules at once; "Terapkan juga ke 12 transaksi serupa?" runs a bulk recategorization that posts adjusting entries, so reports, budgets and insights update from the aggregates immediately (F11 acceptance).
- **System categories** (Transfer antar akun, Utang & Piutang, Penyesuaian saldo) are excluded from pickers and spending queries.

### 4.12 F12 Budgets

- Budget progress reads the same daily aggregates as reports for the same categories and period (F12 acceptance). Periods come from `packages/domain` period math with the last-day fallback (a period starting on the 31st in February, ADR-011).
- `budget-check` runs after postings and records a BudgetAlertEvent once per threshold per period; delivery respects quiet hours.
- Suggested amounts average the last three months once one full month exists. Only the user's own share of split bills counts (F8).
- "Aman dibelanjakan hari ini" subtracts bills and recurring payments due before the period ends from the remaining budget and divides by the days left; its recurring inputs depend on F15 (GAP-011).

### 4.13 F13 Savings goals

- Progress is the linked account's derived balance, or the sum of GoalContributions, which only earmark money. A warning appears when earmarks across goals exceed the linked balance. Milestone share cards use the F2 composer with percentages only by default. Archived goals keep their history.

### 4.14 F14 Reports and monthly recap

- Reports read `ledger_daily_aggregates` and sum days into months, pay-cycle periods and month-to-date ranges (ADR-010). Each figure carries the filter that reproduces it, and the transaction list accepts that filter, so every number drills down.
- `aggregates-verify` recomputes nightly from `journal_lines` and alerts on any difference; a timezone change triggers `aggregates-rebuild`.
- Web CSV export is a DataExportJob of kind `report_csv`, so it needs step-up and no active SecurityLock (F9).
- Mobile shows charts with a table view for screen readers; web adds sortable tables.
- The "5,000 transactions in under 1 second" target needs the §12 reference phone (GAP-009); see 5.15.

### 4.15 F15 Reminders and recurring payments (partial, GAP-011)

- RecurringRules hold kind, schedule (monthly on a day with month-end safety, weekly, yearly, every N days), fixed or variable amount, and reminder offsets as data (three days before, one day before, and on the due day as far as the text shows).
- `recurring-generate` creates RecurringOccurrences in the user's timezone; `reminders-send` delivers reminders with quiet hours.
- Whether an occurrence posts automatically, how variable amounts are confirmed, and prepaid token handling are missing (GAP-011); occurrences only remind until then.

### 4.16 F16 to F21 at available depth

| Feature | Available depth | Data flow | Gap |
|---|---|---|---|
| F16 Personal debts | Scope line; receivable and payable subtypes in §5 | If option 2 is approved: an Obligation without a bill between the user and a Counterparty, settled or forgiven with the same settlement and posting paths as bills | GAP-012 |
| F17 Notification center and preferences | Notification and NotificationPreference in §5; quiet hours; push preview privacy | Every notification is a row; push carries its id only (5.7); a minimal inbox ships in P4 | GAP-013, GAP-019 |
| F18 Search, import and export | E-statement import (4.1), CSV export (4.14), F10 filters | Search over non-encrypted fields of the user's own records; encrypted fields are never searchable | GAP-014 |
| F19 Settings, help, Privacy Center | DataExportJob, DeletionRequest in §5; F9 lock | Export and deletion flows below | GAP-015 |
| F20 Admin console | §4 apps/admin, §0.5 unverified marking, F1 | Below, 5.2, 5.3 and ADR-051 | GAP-016 |
| F21 Guest bill links | Guests in F3, F4, F6 | Diagram below | GAP-017 |

**F19 Privacy Center.**

- **Export.** Needs step-up and no SecurityLock. `exports-build` writes a machine-readable archive to the exports bucket and notifies the user; the download is a short-lived signed URL, and the file is purged by retention. Contents and format wait for GAP-015.
- **Account deletion** is available in the app and on the web (fact android-12-play-prominent-disclosure, fact ios-05-guideline-4-8). After step-up, a DeletionRequest is scheduled, and when its grace period ends (GAP-015) `deletion-run` revokes Sign in with Apple tokens, hard-deletes the user's rows, destroys the user's data key (crypto-shredding, including backups as they age out) and leaves other users' ledgers with a pseudonymized counterparty snapshot (ADR-053, GAP-015).
- **Consent withdrawal** sets `withdrawn_at` on the ConsentRecord and applies at once: the Android listener stops, raw payloads are purged, and sample donations are withdrawn.

**F20 Admin console.** Staff sign in through OIDC with MFA and call `/admin/v1` with admin-audience tokens. Available tools: source registry and templates with verified or unverified status and signed release publishing, flags and kill-switch overview, the PDP request queue with 3x24-hour timers (fact LEG-01), the abuse and takedown queue with 24-hour and 4-hour SLAs (fact LEG-05), and deletion status. Access to a user's records needs a reason, is time-limited, and is written to `audit_logs` (ADR-051).

**Guest bill link** (ADR-043):

```mermaid
sequenceDiagram
  autonumber
  actor C as Creator
  participant APP as Creator app
  participant API as services/api
  participant DB as PostgreSQL
  actor G as Guest
  participant WEB as Guest page in apps/web, noindex
  C->>APP: share the bill with a guest participant
  APP->>API: POST guest link for the participant, creator only, Idempotency-Key
  API->>API: generate a 256-bit random token
  API->>DB: guest_access_tokens with SHA-256 hash, participant, expires_at per GAP-017
  API-->>APP: guest page link with the token in the URL fragment, domain per GAP-044
  APP->>C: system share sheet
  C-->>G: link, for example through WhatsApp
  G->>WEB: open the link, the browser does not send the fragment
  WEB->>WEB: read the token from the fragment, remove it from the address bar
  WEB->>API: GET guest bill view with the token in the Authorization header
  API->>API: rate limit per IP and token, hash lookup, not expired or revoked
  API->>DB: this participant's share and breakdown, methods granted to this bill only
  API-->>WEB: guest view without other participants' amounts
  WEB-->>G: amount and recipient, copy buttons, store links for Flip
  opt actions beyond viewing
    G->>WEB: only if GAP-017 is decided, for example Tandai sudah bayar
  end
  C->>APP: revoke the link
  APP->>API: revoke, later guest requests get 404
```

---

## 5. Cross-cutting concerns

### 5.1 Money, identifiers and time

- Amounts are BIGINT minor units with a currency; IDR is stored in sen (Rp 50.000 is 5000000), shown with no fraction digits, and entered in whole rupiah (ADR-007, GAP-020, fact S4-19). JSON carries amounts as strings; `packages/domain` uses bigint through `dinero.js/bigint` (ADR-006). BigInt and `id-ID` formatting on Hermes are confirmed by the P0 device spike (fact S4-09).
- Primary keys are UUIDv7 from `newId` in `packages/domain`, so mobile creates ids offline; bearer capabilities are separate random tokens stored as hashes (ADR-005).
- Instants are UTC; days, months, periods, recaps and quiet hours are computed in the user's IANA timezone (ADR-011).

### 5.2 Authentication, sessions and recent authentication

- **User tokens.** A short-lived access token bound to a session, and a rotating refresh token stored as a hash in `sessions`; reuse of an old refresh token revokes the session. Tokens live in `expo-secure-store` with `WHEN_UNLOCKED_THIS_DEVICE_ONLY`; on Android the values are Keystore-encrypted in SharedPreferences, not stored in Keystore (fact MOB-16, C5). Leftover Keychain items are wiped on first launch after a reinstall (ADR-023). Formats and lifetimes are in API.md.
- **Recent authentication.** F9's "recent-authentication claim" is a server-side `reauth_grant` bound to the session (default 5 minutes, configurable) rather than a claim inside the access token, so it can be revoked at once and needs no token reissue. The guard protects the actions in API.md 1.3: F9's list in ADR-023 (reveal, payment-method changes, export, phone or email change, account deletion, new-device approval) plus the engineering additions that ADR-023 does not list yet (API.md section 6, deviation 5).
- **Other credential types.** Staff tokens have a separate audience (ADR-051). Guest tokens reach guest routes only (ADR-043). The Android capture credential reaches `POST /v1/captures:batch` and `PUT /v1/devices/{deviceId}/listener-health` only (4.1, API.md 1.2). The ML service accepts service-to-service credentials from the worker only.
- **Realtime.** The Socket.IO handshake carries the access token; the gateway disconnects sockets whose session is revoked.

### 5.3 Authorization layers

```mermaid
flowchart TB
  req["Request, socket join, job or guest call"] --> e["Edge: WAF rules, TLS, size limits, IP rate limits"]
  e --> a["Authentication: user, staff, guest, capture or service credential"]
  a --> gd["Route guards: recent auth, SecurityLock, feature flag, per-route rate limits in Valkey"]
  gd --> p["Service policies in packages/backend: ownership, circle role, bill role,<br/>blocks, PaymentMethodVisibility"]
  p --> s["Response schemas: masked and revealed DTOs are different types"]
  p --> rls["PostgreSQL RLS with app.user_id: defense in depth"]
```

- Application authorization in `packages/backend` is primary; every repository call runs inside a transaction that sets `app.user_id` with `SET LOCAL`, and RLS rejects anything the service layer missed (ADR-012). Roles (DATA_MODEL 1.12): `finly_migrator`, `finly_app` (api requests, no BYPASSRLS), `finly_worker` (worker, inbound-email, and the outbox relay inside the api tasks; RLS on, sets the user per affected ledger), `finly_admin_ro` (audited views only), `finly_admin_rw` (admin writes to registry and workflow tables; not yet in ADR-012, DATA_MODEL section 8, deviation 1).
- Cross-user writes of one business event (bill publish, settlement confirmation, simplification) switch `app.user_id` per affected ledger inside the one transaction.
- Realtime rooms per user, thread, circle and bill are joined only after a server-side membership check. Push, analytics, logs and errors carry no financial data by construction (5.7, 5.10, 5.11).
- `not_found` is returned when the caller may not know that a resource exists (API.md error model).
- Policy definitions per role are in DATA_MODEL.md under row-level security; threats and mitigations per layer are in THREAT_MODEL.md.

### 5.4 Encryption and key management

| Data | Protection | Key |
|---|---|---|
| Account numbers, e-wallet ids, holder names, auth phones and emails, guest phones, OTP destinations, settlement destination snapshots, raw capture payloads in the database, forwarding confirmation codes, device step-up secrets, web push subscription keys | AES-256-GCM field encryption with versioned ciphertext | Owning user's data key, wrapped by KMS (ADR-013) |
| Lookups on encrypted fields | HMAC-SHA256 blind index over normalized values, plus plaintext last4 for masking | Separate KMS-protected index key |
| Dedupe fingerprints | HMAC-SHA256 | Server fingerprint key (ADR-027) |
| Contact discovery | HMAC-SHA256 of E.164 | Discovery key (ADR-044) |
| Source registry releases | ECDSA P-256 signature, public keys pinned in apps with a rotation list | KMS asymmetric key (ADR-025) |
| S3 objects | SSE-KMS, private buckets, short-lived signed URLs | Bucket keys |
| RDS and backups | Storage encryption | KMS |
| Mobile cache | SQLCipher | Random key in `expo-secure-store` (ADR-022) |
| Android capture queue | AES-GCM | Android Keystore key (ADR-024) |

Amounts, descriptions and merchants are not field-encrypted so they stay searchable and aggregatable; they rely on storage encryption and RLS. Destroying a user's data key makes their encrypted fields unreadable everywhere, including backups. Local development uses a file-based mock KMS; every environment has its own keys.

### 5.5 Idempotency, outbox and sync

- **Client retries.** Every POST, PUT, PATCH and DELETE made by a user, guest or staff principal carries an `Idempotency-Key`, with the exceptions in API.md 1.4, and a missing key returns 428 `idempotency_key_missing`. The stored response is replayed, a different body with the same key returns 422 `idempotency_key_reused`, and a key in flight returns 409 `request_in_progress` (ADR-014, widened by API.md section 6, deviation 1, until DECISIONS.md records it).
- **Server postings** use deterministic keys unique per owner, so a retried job or relay cannot post twice (ADR-008).
- **Outbox.** Every state change with side effects writes `outbox_events` in the same transaction; the relay in the api tasks claims rows with `FOR UPDATE SKIP LOCKED`, enqueues BullMQ jobs and emits realtime hints; handlers are idempotent on the outbox event id (ADR-019).
- **Change feed.** Each transaction appends `(entity, id, version, op)` to the per-user `change_feed` for mobile pull sync (ADR-016).
- **Concurrency.** Versioned aggregates need If-Match and return 409 `version_conflict`; self-claim uses commutative operations (ADR-017). The ledger is append-only, so it never conflicts.
- Header, retry and error semantics are in API.md under the idempotency and concurrency conventions.

### 5.6 Realtime events

- Socket.IO in the api tasks with the Valkey streams adapter and connection state recovery, behind sticky sessions (ADR-018, fact S4-12). Events are hints `{ type, entityId, version }` named `<entity>.<verb>`; clients refetch through REST.
- On reconnect after a gap longer than recovery covers, clients refetch visible screens and run a sync pull. P4's checkpoint proves no events are lost across a Valkey restart.

### 5.7 Push and privacy of previews

```mermaid
flowchart LR
  ev["Domain event through the outbox"] --> n["notifications row<br/>full details stay in PostgreSQL"]
  n --> pref["Preferences and quiet hours<br/>21:00 to 08:00 local"]
  pref --> job["push-send job"]
  job --> prov["FCM, APNs or Web Push<br/>payload: notification id, category, neutral text"]
  prov --> dev["Device shows neutral text"]
  dev --> fetch["App opens and fetches details after authentication"]
```

- The worker sends directly to FCM and APNs with native device tokens and to Web Push with VAPID; the Expo push service is not used (ADR-041, fact MOB-20). Provider-visible payloads never carry amounts, balances, account numbers, merchants or names.
- F2 wants bill amounts in previews by default. Whether amounts may appear when rendered on the device is GAP-019; if option 1 is approved, device-side rendering needs an Android data-message handler and an iOS Notification Service Extension target, behind a flag.
- iOS web push works only for Home Screen web apps, asks from a user gesture, and every push must be visible (fact ios-09-web-push). Egress allows `*.push.apple.com`.

### 5.8 Internationalization

- ICU catalogs in `packages/i18n` with `id` as the source and `en`; `next-intl` on web and `use-intl` on mobile with the same API (ADR-050). FormatJS polyfills load only when `shouldPolyfill` says so, with `id` and `en` data only (fact S4-09).
- The server localizes push text, emails and recap copy with the user's locale from `profiles`. API errors carry stable codes that clients localize (ADR-014). Money formats as `id-ID` ("Rp 1.250.000").

### 5.9 Accessibility

- Requirements from the spec: payer and participant screens differ in header, primary action and role label, not only color (F4); charts have table views for screen readers (F14); web lists support keyboard navigation and multi-select (F10); the receipt review has an editable list next to the zoomable image (F3).
- Web uses Radix primitives through shadcn (ADR-049); mobile screens set accessibility labels and roles and respect system font scaling. The E2E suites include automated accessibility checks with a tool chosen in P0 (unverified). The spec names no conformance level.

### 5.10 Observability with PII redaction

- OpenTelemetry SDK in api, worker (with `bullmq-otel`) and ml; Fastify instrumentation is added separately. Mobile only propagates W3C `traceparent`, and outbox events carry trace context, so one trace follows a request from phone to API, worker and ML (ADR-046, fact S4-21).
- Sentry v11 runs with `dataCollection` set explicitly to collect no user info, cookies, HTTP bodies, database query data, queue payloads or genAI data, plus a `beforeSend` scrubber in every SDK (fact S4-22, Q10).
- Logs are structured JSON through an allowlist redactor that also masks digit runs, phones, emails and Rp amounts. `pnpm turbo run test:scrub` proves the scrubbing with PII fixtures.
- Dashboards and alerts cover queue depth, outbox lag, capture sync failures, listener health rates, aggregate verification differences, OTP conversion and error rates (P8). Where traces and errors are stored is part of GAP-037.

### 5.11 Analytics PII policy

- One typed event catalog in `packages/validation` is the only way to emit events; properties are enums, booleans, bounded counts and durations only. Events use a random, rotatable analytics id, go to the Finly API relay, which validates against the catalog, drops unknown properties and strips IPs (ADR-047). The sink is GAP-022.

| §1 metric | Source |
|---|---|
| Activation: first confirmed auto-captured transaction, first published bill | Server, from ledger and bill state |
| Capture coverage per channel and source | Server counts by channel and source code |
| Review Inbox confirm and edit rates | Server |
| Median time from publish to fully settled; share settled within 7 days | Server, from bill and obligation timestamps, never amounts |
| Insight share rate | Client event `insight_shared` |
| Crash-free sessions | Sentry |
| D1, D7, D30 retention | Analytics id activity |

### 5.12 Feature flags, remote config and kill switches

- Unleash v8.2.0 from the unmodified official image, `unleash-client` in api and worker (ADR-048). Clients never talk to Unleash: they get evaluated flags and remote config from `GET /v1/config` with ETag caching, and compiled-in defaults that fail closed for unverified integrations.
- **Parser templates.** `capture.template.<template_id>` gives staged rollout and a kill switch per template; a killed template turns its notifications into unparsed items for quick-fill, never into guesses.
- **Payment providers.** One flag per `PaymentHandoffProvider`; `payments.flip_request_link` stays off (ADR-038).
- **Unverified integrations** (App Intent, Gmail confirmation detection, AI fallback, OCR in production, QRIS-specific checks) default to off.
- Remote config also holds limits (the QRIS cap, bill limits, message edit window) and the OEM guide pointer. Flag changes are mirrored into `audit_logs`.

### 5.13 Retention and deletion jobs

| Data | Rule | Mechanism |
|---|---|---|
| Raw inbound email | 7 days by default, configurable | S3 lifecycle and `retention-purge` (ADR-053) |
| Raw capture payloads on the server (screenshots, extracted statement rows) | Raw-payload retention setting | `retention-purge` |
| Raw notification text on the phone | Device TTL; never uploaded by default | Native queue cleanup |
| "Hapus data mentah" | Immediate | Phone queue wipe and a server purge job |
| Forwarding confirmation codes, OTP challenges | Short retention, then deleted | `retention-purge` |
| Idempotency keys | 30 days | `retention-purge` |
| Expired or revoked tokens | Deleted after expiry | `retention-purge` |
| Export files | Short-lived signed URL, then deleted | Bucket lifecycle and `retention-purge` |
| Ledger | Account lifetime | Never deleted while the account exists |
| Receipt images | Waits for §8.1 and §11 | GAP-005, GAP-008 |
| Account deletion | Hard delete and crypto-shred | `deletion-run` (GAP-015) |

### 5.14 Deep links and deferred deep links

- Universal Links and App Links from a Finly-owned domain (GAP-044) with `apple-app-site-association` and `assetlinks.json`, and a web fallback for every link (ADR-042). Router targets are full hrefs with `Redirect` and `unstable_settings.anchor` (fact MOB-07).
- **Deferred links.** On Android the Play listing link carries an opaque, short-lived token in the install referrer, read once on first run (fact android-16-install-referrer). On iOS the web landing page shows an invite code with a copy button and the app offers "Punya kode undangan?", reading the clipboard only on user action. No attribution vendor SDKs (fact android-20-firebase-dynamic-links, Q8).
- Guest links open only on the web (4.16); invite tokens are hashed, expire and have maximum uses.

### 5.15 Performance on low-end Android

§12 is missing, so the reference phone and most budgets are unknown (GAP-009). The spec's own numbers are the 5-second capture-to-pending time (F1), the 1-second report render for 5,000 transactions a year (F14) and the 3-minute onboarding-to-first-capture target (F9). Budgets for cold start, app size, API latency, bandwidth and offline duration are set when GAP-009 closes. The design already avoids known costs:

- The listener does an allowlist check, a parse and one encrypted write, then returns; Android 17 introduces RAM-based app memory limits (fact android-11-sensitive-notifications). Sync is batched through WorkManager with a network constraint.
- Reports return pre-aggregated daily series; the mobile cache keeps the last response so a revisit renders from SQLite.
- Images are downscaled on the device before upload; sync pulls deltas by cursor; lists are cursor-paginated (default 50, maximum 200).
- Polyfills load only when needed; there is no on-device ML in v1; the ML Kit scanner needs 1.7 GB of RAM and falls back to the camera below that (fact android-17-mlkit-doc-scanner).
- The PWA serves devices below the iOS 16.4 and Android 7.0 floor (fact MOB-03).

---

## 6. Platform constraints (§3)

| Constraint | How the design respects it | Where it is enforced |
|---|---|---|
| §3.1 iOS cannot read other apps' notifications or SMS | No notification or SMS reading on iOS; no Message Filter extension misuse (fact ios-01-no-notification-sms-api). iOS capture uses email forwarding (primary), the share extension, an optional App Intent behind a flag, and e-statement import. Onboarding says so plainly | ADR-028, ADR-029, ADR-030; onboarding copy |
| §3.1 Verify Shortcuts triggers per iOS version | Guides for iOS 17 and later Message and Email automations; iOS 27 Notification trigger only after a device test | Fact ios-02-shortcuts-triggers; P3 device test |
| §3.2 Prominent disclosure before Notification Access | Disclosure screen with explicit "Setuju", shown immediately before the settings screen, ConsentRecord with version and time | ADR-024; fact android-12-play-prominent-disclosure |
| §3.2 Allowlist inside the listener; drop everything else in memory | Verified signed allowlist held in memory; early return before any read; instrumentation test | ADR-024, ADR-025 |
| §3.2 OEM background killers | Remote per-brand guides verified on devices, "last captured" health, `requestRebind`, Beranda warning, link to battery settings list only | Fact android-19-oem-background-killing; P2 device tests |
| §3.2 Low-RAM devices on Android 10 and lower | Detected with `isLowRamDevice` at API 29 and below; routed to email setup | Fact android-10-nls-lowram-rebind |
| §3.2 Hidden sensitive content | Redacted text yields partial candidates, never auto-confirmed; redacted samples in the corpus | Fact android-11-sensitive-notifications; ADR-026 |
| §3.2 No AccessibilityService; SMS out of the default build | Merged-manifest check forbids SMS permissions, AccessibilityService and QUERY_ALL_PACKAGES; `<queries>` lists packages instead; no SMS flavor unless GAP-023 decides otherwise. Sideloaded builds also hit Restricted Settings for notification access | ADR-052; facts android-13-play-sms-policy, android-24-sms-hard-restricted, android-21-developer-verification-indonesia |
| §3.3 Mailbox APIs need restricted-scope verification | Forwarding to a per-user inbound address; mailbox OAuth is a §2 "Later" capture channel | ADR-028; fact EMAIL-02 |
| §3.4 The web cannot capture notifications | Web offers email forwarding, uploads, imports and manual entry; installable PWA with web push | ADR-049; fact S4-08 |
| §3.5 No documented deep link pre-fills a Flip transfer | Level 1 only; Android opens `id.flip` or its https Play listing; iOS opens the App Store link; no guessed schemes or flip.id paths; questions to Flip recorded | ADR-037, ADR-038; GAP-028, GAP-029 |
| §3.6 Never ask for bank credentials or scrape banks | No component connects to a bank, e-wallet or Flip system; the only bank data is what the user's phone shows or the user forwards | Context diagram (1.1); THREAT_MODEL.md; code review |
