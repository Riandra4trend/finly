# Finly API contract

Status: Draft for approval (2026-09-28)

**Scope.** This is the §0.1 `docs/API.md`: the OpenAPI 3.1 outline of the Finly REST contract, plus the conventions, realtime events, push payload rules and authorization matrix that the emitted document must satisfy. It covers §4 (services/api, realtime, push, deep links), §5, and F1 to F14 in full, F15 up to where the spec text stops, and F16 to F21 only at the depth of their one-line scope in §2 and their cross-references (guests in F3, F4 and F6; DataExportJob and DeletionRequest in §5; the admin console in §4 and F1; Notification and NotificationPreference in §5; e-statement import in F1; CSV export in F14; receivable and payable subtypes in §5). Missing sections are not designed here: §7 (the split algorithm, the Andi, Budi and Citra worked example and the multi-payer settlement plan; bill endpoints follow provisional ADR-033 and ADR-034, GAP-002 and GAP-003), §8.1, §8.3 and §8.4 (receipt pipeline, AI parsing fallback, classifier; mock providers, GAP-004 to GAP-007), §11 (GAP-008), §12 (latency and availability targets, GAP-009), §17 (GAP-010), the rest of F15 (GAP-011) and the detail of F16 to F21 (GAP-012 to GAP-017). Operations that depend on a gap name it. Tables are defined in [DATA_MODEL.md](DATA_MODEL.md), flows in [ARCHITECTURE.md](ARCHITECTURE.md), decisions in [DECISIONS.md](DECISIONS.md), and threats and mitigations (M-NNN) in THREAT_MODEL.md. External facts are cited by their id in [VERIFIED_FACTS.md](research/VERIFIED_FACTS.md). Deviations from the planning brief are listed in section 6.

**Contents**

1. [Conventions](#1-conventions)
2. [OpenAPI 3.1 outline](#2-openapi-31-outline)
3. [Realtime events](#3-realtime-events)
4. [Push payload rules](#4-push-payload-rules)
5. [Authorization matrix](#5-authorization-matrix)
6. [Deviations and questions](#6-deviations-and-questions)

---

## 1. Conventions

### 1.1 Base URLs, versioning and the contract

| API | Base | Credentials accepted |
|---|---|---|
| User, capture and guest API | `https://{apiHost}/v1` | User, capture and guest (1.2) |
| Admin API | `https://{adminApiHost}/admin/v1`, a separate hostname with its own WAF rules (ARCHITECTURE 3.1) | Staff only |
| Realtime | Socket.IO at `https://{apiHost}`, namespace `/v1` (section 3) | User only |
| Local | `http://localhost:{port}` with the same paths; port fixed in P0; every provider mocked (ADR-056) | All |

- Hostnames wait for GAP-044. The outline uses `.invalid` placeholders.
- **Versioning.** The major version is in the path. Changes inside `/v1` are additive only: new endpoints, new optional request fields, new response fields and new enum values. Installed apps lag behind the server, so clients ignore unknown fields and show unknown enum values with a generic label. Removing or changing anything needs `/v2`, which runs beside `/v1` until app versions that use `/v1` fall below the supported floor.
- **Contract source.** Route decorators carry zod schemas from `packages/validation`. `@nestjs/swagger` 12.0.2 emits the document with `setOpenAPIVersion('3.1.0')` and an explicit zod-openapi 6.0.2 converter set to `openapiVersion: '3.1.0'`; Nest's built-in zod conversion targets OpenAPI 3.0 and is not used (ADR-015; facts S4-11, S4-17). The same schemas validate requests and serialize responses, so masked and revealed DTOs cannot be mixed (ADR-014). CI runs `pnpm --filter @finly/api openapi:emit`, `pnpm --filter @finly/api openapi:validate` and `pnpm --filter @finly/api-client generate`, and fails on drift. The client is openapi-typescript 7.13.0 with openapi-fetch 0.17.0 (fact S4-18); whether openapi-typescript runs with TypeScript 6.0.x is a P0 spike.
- **Format.** JSON bodies in camelCase and UTF-8; errors as `application/problem+json` (1.7). Paths are plural kebab-case and actions are sub-resources (`POST /v1/bills/{billId}/publish`). The one exception is `POST /v1/captures:batch`, named in ADR-016.
- **Files never pass through the API.** Clients upload to and download from private S3 buckets through short-lived signed URLs (ADR-013).
- The internal ML API (worker to `services/ml`) is not part of this contract; it has its own exported OpenAPI snapshot (ADR-032).

### 1.2 Authentication

| Principal | Credential | Sent as | Lifetime | Accepted on |
|---|---|---|---|---|
| User | Access token: JWS signed ES256 with a KMS asymmetric key, `kid` for rotation. Claims `iss`, `aud=finly-app`, `sub` (user id), `sid` (session id), `did` (device id), `iat`, `exp`, `jti` | `Authorization: Bearer` | 10 minutes (engineering default) | `/v1`, except `/v1/guest/*` and `/v1/webhooks/*` |
| User | Refresh token: 256-bit random, base64url; only its SHA-256 is stored (`sessions.refresh_token_hash`) | Body of `POST /v1/auth/token` on mobile; on web an HttpOnly, Secure, SameSite=Strict cookie limited to that path | Sliding; expires after 60 days without use (engineering default, GAP-062) | `POST /v1/auth/token` only |
| Capture (Android) | JWS with `aud=finly-capture`, `scope=captures.batch`, `sid`, `did` | `Authorization: Bearer` | Until its session ends; reissued when the app starts | `POST /v1/captures:batch`, `PUT /v1/devices/{deviceId}/listener-health` |
| Guest | 256-bit random token that the guest page reads from the link's URL fragment; SHA-256 stored in `guest_access_tokens` | `Authorization: Bearer` | Until `expires_at` (lifetime is GAP-017) or revocation | `/v1/guest/*` only |
| Staff | JWS with `aud=finly-admin`, `sub` (staff id), `roles`; obtained by exchanging an ID token from the staff OIDC provider that asserts MFA | `Authorization: Bearer` | 15 minutes; renewed through OIDC | `/admin/v1` only |
| Apple | Signed JWS in the body (fact ios-06-siwa-private-relay) | Body | Per notification | `POST /v1/webhooks/apple/sign-in-notifications` |

- **The session is checked on every request.** Tokens are self-contained, but the request transaction, which already sets `app.user_id` for RLS (ADR-012), also loads the session by `sid` and rejects it if it is revoked or expired. Remote sign-out, device revocation, the 10-wrong-PIN lockout, refresh-token reuse and account deletion therefore take effect on the next request. JWS access tokens let the realtime gateway and the capture credential share one verifiable format, and no access-token table is needed.
- **Audience separation.** Each route accepts exactly one audience. A staff token on `/v1`, a user token on `/admin/v1`, a capture token outside its two routes, or a guest token outside `/v1/guest/*` gets `401 unauthenticated` (ADR-043, ADR-051).
- **Device binding.** Every session belongs to one `devices` row, identified by an installation id the app generates at install. A refresh must present the same `installationId`; a mismatch revokes the session family. Refresh tokens rotate on every use, and presenting an already rotated token revokes the whole family (`sessions.family_id`) and returns `401 full_sign_in_required`. The single previous token is still accepted once within 30 seconds from the same installation (engineering default), so a lost response does not sign the user out.
- **Storage.** Mobile keeps tokens in `expo-secure-store` with `WHEN_UNLOCKED_THIS_DEVICE_ONLY`; on Android these values are encrypted with a Keystore key and stored in SharedPreferences, not inside Keystore (fact MOB-16, ADR-023). The web app keeps the access token in memory and the refresh token in the cookie above. That cookie needs the web and API hosts under one registrable domain (GAP-044), and the refresh route also requires the header `X-Finly-Refresh: 1`, which a cross-site form cannot send.
- **Sign-in methods (F9).** Phone OTP by WhatsApp with SMS fallback, email OTP, Google (flag `auth.google`) and Apple (flag `auth.apple`). On iOS, `/v1/config` enables Google only together with Apple (fact ios-05-guideline-4-8). Phone numbers are `+62` only by default (ADR-045). Play Integrity and App Attest evidence is a soft, log-only signal (facts android-15-play-integrity, ios-08-app-attest).
- **App lock** (PIN or biometrics when the app opens, auto-lock after 1 minute in the background) is local to the device and does not touch server tokens (F9, ADR-023).
- **New devices.** The first device of a new account starts `trusted`. A later sign-in creates a `pending_approval` device and alerts the user's other devices and verified channel (F9). A pending device gets `403 device_not_trusted` on the actions in 1.3 until a trusted device approves it with step-up or, when no other trusted device is active, the user approves it with the server-verified PIN (engineering default, M-007; GAP-055).

### 1.3 Recent authentication and security locks

F9's "recent-authentication claim" is implemented as a server-side `reauth_grants` row bound to the session, not as a claim inside the access token, so it can be revoked at once and needs no token reissue (ADR-023, ARCHITECTURE 5.2).

- `POST /v1/auth/reauth` verifies either the 6-digit PIN against `pin_credentials`, or an HMAC of a server nonce computed with the device's step-up secret, which `expo-secure-store` releases only after a BIOMETRIC_STRONG prompt (`requireAuthentication`; facts MOB-15, MOB-16). The web app uses the PIN.
- A grant lasts 5 minutes by default (remote config). A guarded operation (`reauth` in the outline) without a live grant returns `403 recent_auth_required` with the extension `reauthMethods`.
- Wrong PINs (F9): after 5, increasing delays (`423 pin_locked` with `Retry-After`); after 10, every session is revoked and the next call gets `401 full_sign_in_required`.
- A biometric enrolment change invalidates the step-up secret, and the user re-enrols with the PIN.

| Action | Source | Endpoints | SecurityLock scope |
|---|---|---|---|
| Reveal a full account number | F6, F9 | `POST /v1/payment-methods/{methodId}/reveal` | none |
| Add, edit or archive a payment method | F6, F9 | `POST /v1/payment-methods`, `PATCH /v1/payment-methods/{methodId}`, `POST /v1/payment-methods/{methodId}/archive` | `payment_methods` |
| Export data | F9, F14, F19; the download URL by ADR-061 | `POST /v1/data-exports`, `GET /v1/data-exports/{exportId}/download-url` | `data_export` |
| Change the phone number or email | F9 | `POST /v1/me/change-phone`, `POST /v1/me/change-email` (these create the lock) | none |
| Delete the account | F9, F19 | `POST /v1/deletion-requests` | none |
| Approve a new device | F9 | `POST /v1/devices/{deviceId}/approve` | none |
| Make a payment method visible to more people | ADR-061: without it, a stolen session could grant the victim's method to another account and reveal it there | `POST /v1/payment-methods/{methodId}/grants`, and `PUT /v1/bills/{billId}/receiving-methods` when it widens visibility | `payment_methods` |
| Change the PIN, enrol biometric step-up, link or unlink a sign-in identity | ADR-061: these create or replace credentials | `PUT /v1/me/pin` when a PIN exists, `POST /v1/devices/{deviceId}/step-up-secret`, `POST /v1/me/identities`, `DELETE /v1/me/identities/{identityId}` | none |

A phone or email change creates a 24-hour SecurityLock. While a lock covers a scope, the endpoints in that row return `423 security_locked` with the extension `lockedUntil` (F9, `security_locks`).

### 1.4 Idempotency

- **Header.** `Idempotency-Key`: a UUIDv7 or 16 to 64 characters of `[A-Za-z0-9-]`. It is required on every POST, PUT, PATCH and DELETE made by a user, guest or staff principal, including batch endpoints, where each item also carries its own client id (ADR-060). A missing key returns `428 idempotency_key_missing`.
- **Storage.** `idempotency_keys` holds (principal type, principal id, key), the route, the SHA-256 of the canonical request, and the final status and body, for 30 days (ADR-014, ADR-060).
- **Sensitive requests.** For operations marked `sensitive` (2.1), `request_hash` is the SHA-256 of the route and path parameters only, never of the body. A PIN, account number, OTP code or token therefore never reaches `idempotency_keys` in any form; even an unsalted hash of a low-entropy secret such as a PIN is easily brute-forced. On these routes a key reused with a different body replays the first result instead of returning `422 idempotency_key_reused`, so clients generate a new key for every submission.
- **Behaviour.** A repeat of a completed request with the same key and hash replays the stored status and body with the header `Idempotent-Replayed: true`. The same key while the first request runs returns `409 request_in_progress` with `Retry-After`. The same key with a different request returns `422 idempotency_key_reused`. Responses with status 500 or above, and 401, 403 `recent_auth_required`, 423 and 429, are not stored: the key is released so the client can retry after fixing the cause.
- **Client ids.** Creates carry a client-generated UUIDv7 `id` (ADR-005), so offline creates have ids before the server sees them. A create whose id already exists returns `409 already_exists` with `resourceId`; the key, not the id, drives replays.
- **The mobile outbox** generates the key once with the outbox row and reuses it on every retry (ADR-016, DATA_MODEL 6.3).
- **Server postings** use deterministic keys `<event>:<source id>:<version>:<user id>`, unique per owner (ADR-008), and worker handlers are idempotent on the outbox event id (ADR-019).
- **Exceptions**, marked `idem: none` in the outline:

| Operations | Why no key |
|---|---|
| OTP start, resend and verify; Google and Apple sign-in; token refresh; integrity challenge; staff token exchange | No principal exists yet to scope a key. Challenge ids, the resend schedule and refresh rotation make retries safe |
| Sign-out | A retry after success fails authentication, which the client treats as done |
| Reauth and reauth challenge | Every PIN attempt must reach the wrong-PIN counter |
| Read-only POSTs: category prediction, contact matching, circle invite preview, payment-method reveal, guest reveal | Nothing is created. Reveal responses must never be stored, so revealed details never land in `idempotency_keys` |
| Analytics relay | The batch carries its own `batchId` for dedupe |
| Apple webhook | Deduplicated by the SHA-256 of the signed payload |

### 1.5 Concurrency and state changes

- **Versioned aggregates** (`bills`, `payment_methods`, `circles`, `profiles`, `budgets`, `goals`, `recurring_rules`, `categories`, `category_rules`, `ledger_accounts`, and `oem_setup_guides` on the admin API) return `ETag: "<version>"` and a `version` field. PATCH, PUT and DELETE, and actions that change the version (publish, edit after publish, void, archive, apply a simplification, transfer ownership), require `If-Match: "<version>"` (ADR-014, ADR-017). A missing header returns `428 precondition_required`. A mismatch returns `409 version_conflict` with the extension `currentVersion` and the current `ETag` header; the client refetches the resource to show its conflict screen (ADR-016). The error body does not carry the current representation (ADR-060).
- **Self-claim** (F3). Claim and unclaim are commutative set operations applied under a row lock on the bill. They need no `If-Match`, bump `bills.version` and emit `bill.updated`, so five people claiming at once lose nothing (ADR-017).
- **State machines** (obligations, settlements, capture candidates, disputes, deletion requests, export jobs; DATA_MODEL 3.9) change by compare-and-set on the status. A lost race returns `409 version_conflict` with `currentStatus`; a transition that the current state does not allow returns `409 invalid_state`.
- **The ledger is append-only.** Edits and deletes post adjustments or reversals (ADR-008), so ledger writes never conflict. Editing an entry that has already been reversed returns `409 invalid_state`.

### 1.6 Pagination, filtering and ordering

- **Cursor pagination only.** Query `limit` (default 50, maximum 200) and `cursor`; response `{ "data": [...], "nextCursor": string | null }`. The cursor is opaque base64url of the sort key plus the id. Each list has one fixed order, given in its summary (transactions: `occurred_at` descending, then `id` descending). There is no offset pagination and no sort parameter; web tables sort the rows they have loaded. An invalid cursor returns `422 validation_failed`.
- **Filters** are camelCase query parameters. Multi-valued filters repeat the parameter (`accountId=a&accountId=b`). Local date ranges are `fromOn` and `toOn`, inclusive, in the user's timezone. Amount bounds are `amountMinMinor` and `amountMaxMinor` as digit strings. Enum values are exactly the data model's. Unknown parameters return `422 validation_failed`.
- **One filter shape for drill-down.** `TransactionFilter` is shared by the transaction list, every report figure's `drillDown` object and the CSV export, so every number in a report opens the transactions behind it (F14).
- **Sync** is the exception: `GET /v1/sync/changes?cursor=<seq>` pages the per-user `change_feed` by sequence number (ADR-016).

### 1.7 Errors

Errors use RFC 9457 problem details (`application/problem+json`), as ADR-014 specifies:

| Field | Content |
|---|---|
| `type` | `https://{apiHost}/problems/<code>` (host per GAP-044) |
| `title` | Short English title |
| `status` | HTTP status |
| `code` | Stable snake_case code; clients localize by this code |
| `detail` | English, for developers |
| `traceId` | W3C trace id of the request (ADR-046) |
| `errors[]` | For validation: `{ path, code, message }`, where `path` is a JSON Pointer and `message` is generic English |
| Extensions | Only `currentVersion`, `currentStatus`, `lockedUntil`, `reauthMethods`, `limit`, `attemptsRemaining`, `resourceId` |

Error bodies never contain amounts, account numbers, names, phone numbers, email addresses, captured text or any part of the request body.

| Code | Status | When |
|---|---|---|
| `validation_failed` | 422 | Body, query or header fails its schema. Item codes include `not_whole_rupiah` (1.10) |
| `unauthenticated` | 401 | Missing, invalid or expired token, wrong audience, or a revoked session |
| `full_sign_in_required` | 401 | Refresh-token reuse or device mismatch, or 10 wrong PINs |
| `forbidden` | 403 | Not allowed, where the caller may know the resource exists |
| `recent_auth_required` | 403 | Guarded action without a live reauth grant |
| `device_not_trusted` | 403 | Guarded action from a device still pending approval |
| `feature_disabled` | 403 | The route's flag is off (1.12) |
| `account_suspended` | 403 | The account was suspended by a staff action |
| `not_found` | 404 | Unknown, or the caller may not know it exists (for example another user's payment method without a grant) |
| `version_conflict` | 409 | `If-Match` mismatch, or a lost compare-and-set race |
| `request_in_progress` | 409 | The same Idempotency-Key is still running |
| `invalid_state` | 409 | Transition not allowed from the current state |
| `already_exists` | 409 | A create reused an existing client id |
| `payment_method_changed` | 409 | Details changed in the last 72 hours and the viewer has not acknowledged this version (F6) |
| `circle_has_open_balances` | 409 | Archiving a circle while a balance is not zero (F7) |
| `preview_stale` | 409 | The simplification preview no longer matches the open obligations |
| `idempotency_key_reused` | 422 | Same key, different request |
| `otp_invalid` | 422 | Wrong code; `attemptsRemaining` |
| `otp_expired` | 422 | Code expired or all 5 attempts used |
| `totals_mismatch` | 422 | Publishing while the computed total differs from the printed total and the difference is not accepted (F3) |
| `unassigned_items` | 422 | Publishing with unassigned items without "bagi rata sisanya" (F3) |
| `payers_mismatch` | 422 | Payers do not sum to the bill total (rule provisional, GAP-002) |
| `limit_exceeded` | 422 | A configured limit, such as 200 items or 50 participants per bill (F3); `limit` names it |
| `payload_too_large` | 413 | Body over the route's limit |
| `unsupported_media_type` | 415 | Upload type outside the allowlist in `packages/validation` |
| `security_locked` | 423 | Within 24 hours of a phone or email change (F9); `lockedUntil` |
| `pin_locked` | 423 | Wrong-PIN delay in force; `Retry-After` |
| `precondition_required` | 428 | `If-Match` missing on a versioned resource |
| `idempotency_key_missing` | 428 | `Idempotency-Key` missing where required |
| `rate_limited` | 429 | `Retry-After`; `limit` names the limit from 1.8 |
| `internal_error` | 500 | Unexpected failure; `traceId` for support |
| `unavailable` | 503 | Maintenance or a failed dependency; `Retry-After` |

### 1.8 Rate limits

Counters live in Valkey with TTLs (ADR-019), and the WAF applies per-IP ceilings at the edge (ARCHITECTURE 5.3). A limited request gets `429 rate_limited` with `Retry-After` and the limit's id in `limit`. Values marked "engineering default" live in remote config and are reviewed with THREAT_MODEL.md.

| Id | Scope | Rule | Source |
|---|---|---|---|
| `otp-send` | Destination number or email, device installation, IP | Resend backoff 30 s, 60 s, then 5 min; hourly and daily caps per scope (engineering default); `+62` numbers only by default; alarm when the OTP conversion rate drops | F9, ADR-045, fact OTP-02 |
| `otp-verify` | Challenge, IP | At most 5 attempts per code, then the challenge is dead; codes expire after 5 minutes | F9 |
| `sign-in` | Device installation, IP | Google and Apple exchanges: 20 per hour per installation (engineering default) | F9 |
| `pin` | User | After 5 wrong PINs, increasing delays; after 10, sessions revoked | F9 |
| `username` | User or IP | Availability checks: 30 per minute (engineering default) | F9 step 2 |
| `username-lookup` | User | Exact-match lookups only, 30 per hour (engineering default), so usernames cannot be enumerated | F2 |
| `contact-discovery` | User, device, IP | Needs `contact_discovery` consent; at most 20 picked numbers per request and 100 per day per user (engineering default); numbers are never stored or logged | F2, ADR-044 |
| `nudge` | Obligation | One "Ingatkan" per 12 hours | F4 |
| `reminders` | Obligation, recurring occurrence | Circle schedule (default day 1, 3 and 7) and recurring offsets; moved out of 21:00 to 08:00 local; the unique key on `reminders` stops duplicates | F4, F15 |
| `budget-alert` | Budget, threshold, period | At most once | F12 |
| `reveal` | Viewer | 30 reveals per hour (engineering default); spikes alert | F6 |
| `guest` | Guest token, IP | 60 requests per minute per token and 300 per IP (engineering default); failed token lookups count per IP | ADR-043 |
| `capture-batch` | Device | 100 items per request, 60 requests per hour (engineering default) | ADR-016 |
| `invite` | User, IP | Invite preview and redeem: 30 per hour (engineering default) | F7 |
| `analytics` | IP, analytics id | 60 batches per minute (engineering default) | ADR-047 |
| `staff-sign-in` | IP | 10 exchanges per minute (engineering default) | ADR-051 |
| default | User | Every other route has a per-user ceiling in remote config | ARCHITECTURE 5.3 |

### 1.9 Localisation

- Clients send `Accept-Language: id` (default) or `en`. The API returns no formatted UI text except where noted below.
- Clients localize errors by `code`; `detail` and `errors[].message` stay in English for developers (ADR-014).
- Notification-center items are stored as a template key (`<feature>.<screen>.<element>`) plus parameters, and clients render them from the ICU catalogs in `packages/i18n` (ADR-050), so a language change re-renders old items.
- Text rendered on the server (push titles and bodies, emails, OTP messages, recap copy) uses `profiles.locale`, and responses that contain it carry `Content-Language`.
- Clients format money as `id-ID` ("Rp 1.250.000") and dates in the user's locale. The only preformatted value is `amountDigits`, the plain digits copied on the pay sheet (1.10).

### 1.10 Money, numbers and time in JSON

- **Money** is `{ "amountMinor": "5000000", "currency": "IDR" }`. `amountMinor` is a string matching `^-?[0-9]{1,18}$` in ISO 4217 minor units; domain code parses it to `bigint` (ADR-006). IDR has exponent 2, so Rp 50.000 is `"5000000"` (fact S4-19; ADR-007, proposed pending GAP-020).
- **Whole rupiah.** User-entered IDR amounts and every bill, obligation, settlement, budget, goal and recurring amount must be whole rupiah; otherwise `422 validation_failed` with item code `not_whole_rupiah`. Captured and imported amounts keep sen as printed.
- **Signs.** API amounts are non-negative, with direction carried by a separate field (`direction`, `type`, debtor and creditor). The one exception is `TransactionDetail.lines[].amount`, which is signed like `journal_lines` (debit positive).
- **Copy values.** `amountDigits` is the plain whole-rupiah digit string of an obligation (`"44275"`), which the pay sheet copies with one tap (F5, ADR-007).
- **Other numbers.** Rates are `*Bps` integers (basis points), quantities `qtyMilli` integers (thousandths, at most 10^9), weights positive integers. `roundingUnitMinor` is a digit string in the bill's currency (`"100"` is Rp 1).
- **Time.** Instants are RFC 3339 in UTC with `Z` and milliseconds (`occurredAt`, `createdAt`). Local calendar values are `YYYY-MM-DD` in fields ending in `On`; a month is its first local day (`monthOn`). The server computes days, months, pay-cycle periods and quiet hours in the user's IANA timezone from `profiles.timezone` (ADR-011).
- **Ids** are lowercase UUID strings; creates carry client-generated UUIDv7 ids (ADR-005).

### 1.11 Headers, caching and low bandwidth

| Header | Direction | Use |
|---|---|---|
| `Authorization` | Request | Bearer credential (1.2) |
| `Idempotency-Key` | Request | 1.4 |
| `If-Match`, `ETag` | Both | Versioned aggregates (1.5) |
| `If-None-Match`, `ETag` | Both | `/v1/config`, registry release, bank registry and OEM guides return `304` when unchanged |
| `Accept-Language`, `Content-Language` | Both | 1.9 |
| `traceparent` | Request | W3C trace context; the mobile app propagates it (ADR-046) |
| `Retry-After` | Response | 409 `request_in_progress`, 423 `pin_locked`, 429, 503 |
| `Idempotent-Replayed` | Response | `true` on a replay |
| `Cache-Control: no-store` | Response | Every authenticated response; reveal and raw-capture responses in particular |
| `X-Finly-Refresh: 1` | Request | Web refresh only (1.2) |

- Responses are compressed (br or gzip). Uploads go straight to S3 by signed URL, and mobile resumes them after network loss (DATA_MODEL 6.2). Lists are cursor-paged, reference data is ETag-cached, `GET /v1/home` serves Beranda in one round trip, and mobile pulls deltas from `/v1/sync/changes` instead of refetching lists.
- CORS allows only the web and admin origins (GAP-044), and the admin origin only on the admin host.
- Bearer tokens never appear in a URL path or query. Guest tokens travel in the link's fragment, and invite tokens reach the API only in request bodies. The exact invite link format is fixed in P4 under ADR-042.

### 1.12 Flags and unverified integrations

`GET /v1/config` returns evaluated flags, limits and handoff targets with ETag caching; clients ship compiled-in defaults that fail closed for unverified integrations (ADR-048). An operation marked `flag` returns `403 feature_disabled` while the flag is off. Flags the API enforces:

| Flag | Default | Why |
|---|---|---|
| `auth.google`, `auth.apple` | Off until the provider setup is verified in P1 | F9; Google on iOS only with Apple (fact ios-05-guideline-4-8) |
| `capture.template.<template_id>` | Off until the template passes the corpus gate on real samples | F1.2, ADR-026, GAP-045 |
| `capture.ios_app_intent` | Off | ADR-030, fact ios-02-shortcuts-triggers |
| `capture.gmail_confirmation_detection` | Off until the sender is verified from real samples | ADR-028 |
| `capture.ai_fallback` | Off | GAP-006 |
| `ml.ocr`, `ml.receipt_extraction` | Off in production; on locally with the fixture mock | GAP-004, GAP-005 || `payments.flip_level1`, `payments.bank_transfer`, `payments.ewallet`, `payments.qris_image`, `payments.cash` | On; each is a remote kill switch | F5 acceptance, ADR-037 |
| `payments.flip_request_link` | Off, with an empty domain allowlist | ADR-038, GAP-028, facts flip-minta-uang-feature, flip-minta-uang-domain |
| `payments.qris_specific_checks` | Off | ADR-039, fact qris-payload-validation |
| `push.device_rendered_previews` | Off | GAP-019 |
| `bills.guest_mark_paid` | Off | GAP-017 |

Operations marked `blocked` are not built until their gap closes; the route stays behind a default-off flag so the contract can reserve it.

Handoff targets also come from remote config, so a changed store link needs no release. For `flip_level1` they are: on Android, launch package `id.flip` (declared in `<queries>`), falling back to `https://play.google.com/store/apps/details?id=id.flip` opened through `com.android.vending`; on iOS, always `https://apps.apple.com/app/id1439301290`, because Flip publishes no URL scheme and its universal-link paths are undocumented for third parties (ADR-037; facts flip-android-package, android-open-installed-app, flip-ios-appstore-id, flip-deeplink; GAP-029). The API never returns a guessed scheme or a flip.id path. The pay sheet sets `exceedsQrisLimit` when a share is above the QRIS per-transaction limit held in remote config, currently Rp 10.000.000 (fact qris-limits-fees).

---

## 2. OpenAPI 3.1 outline

### 2.1 How to read the outline

The emitted document expands this outline. To keep it readable, each operation has an `operationId`, a `summary` and one `x-api` object with these keys:

| Key | Meaning |
|---|---|
| `auth` | Omitted means `user` (userBearer). Other values: `none`, `optional`, `capture` (captureBearer or userBearer), `guest`, `staff` |
| `who` | Authorization rule enforced in `packages/backend`, with RLS as defense in depth (ADR-012). Role names are defined in 5.1; `self` means the caller's own records |
| `role` | Staff roles allowed on the admin API |
| `reauth` | Recent authentication required (1.3) |
| `lock` | SecurityLock scope checked (1.3) |
| `idem` | Omitted means `Idempotency-Key` is required on POST, PUT, PATCH and DELETE and unused on GET. `none` marks an exception from 1.4 |
| `ifMatch` | The versioned aggregate whose ETag must be sent (1.5) |
| `flag` | Remote flag; while off, the route returns `feature_disabled` (1.12) |
| `gap` | Behaviour is limited or provisional because of that gap |
| `blocked` | Not built until that gap closes (1.12) |
| `rate` | Rate-limit id from 1.8; otherwise the default per-user ceiling applies |
| `sensitive` | The request body is never logged, traced, queued or stored, and is left out of the idempotency hash (1.4) |
| `query` | Query parameters; `cursor` and `limit` follow 1.6 |
| `in`, `out` | Request body schema and response schemas by status, named in 2.4. `[X]` is an array; `none` is an empty body |

Every authenticated operation can also return 401, 403, 404, 422 and 429 as described in 1.7; these are not repeated. Tags are the comment headings in the paths blocks, and every operation under a heading carries that tag.

### 2.2 Document head

```yaml
openapi: 3.1.0
info:
  title: Finly API
  version: 1.0.0-draft.1
  description: Outline for approval. Emitted from the NestJS routes and zod schemas (ADR-015).
servers:
  - url: https://{apiHost}
    description: User, capture and guest API; the production host waits for GAP-044
    variables:
      apiHost: { default: api.example.invalid }
  - url: http://localhost:{port}
    description: Local stack with mock providers (ADR-056); port fixed in P0
    variables:
      port: { default: '3000' }
# Every /admin/v1 path overrides servers with https://{adminApiHost} (default admin-api.example.invalid).
security:
  - userBearer: []
tags:
  - { name: auth, description: 'Sign-in, tokens and step-up (F9)' }
  - { name: me, description: 'Profile, privacy settings, identities, PIN, Beranda summary (F2, F9)' }
  - { name: devices, description: 'Devices, sessions, push tokens, capture credential (F1, F9)' }
  - { name: consents, description: 'Consent records (F1, F2, F9, F19)' }
  - { name: config, description: 'Remote config, source and bank registries, OEM guides, merchants (§4, F1, F5, F11)' }
  - { name: sync, description: 'Mobile pull sync (ADR-016)' }
  - { name: attachments, description: 'Signed uploads and downloads, OCR pre-fill' }
  - { name: capture, description: 'Captures, Review Inbox, channels, email forwarding (F1)' }
  - { name: imports, description: 'E-statement import (F1, part of F18)' }
  - { name: accounts, description: 'Accounts, balances, adjustments (F10)' }
  - { name: transactions, description: 'Transactions, edits, refunds, bulk edit (F10, F11)' }
  - { name: categories, description: 'Categories, rules, tags, prediction (F11)' }
  - { name: friends, description: 'Users, friends, blocks, reports, contact discovery (F2)' }
  - { name: messaging, description: 'Threads, messages, reactions, read state (F2)' }
  - { name: insights, description: 'Insights, share cards, recaps, circle challenges (F2, F13, F14)' }
  - { name: circles, description: 'Circles, members, invites, balances, simplification (F7)' }
  - { name: bills, description: 'Bills, claims, versions, disputes, guest links, receipt extraction (F3, F4, F8, F21)' }
  - { name: obligations, description: 'Obligations, pay sheet, settlements, nudges (F4, F5, F8, F16)' }
  - { name: payment-methods, description: 'Payment methods, grants, reveal, acknowledgements (F5, F6)' }
  - { name: budgets, description: 'Budgets and safe-to-spend (F12)' }
  - { name: goals, description: 'Savings goals and contributions (F13)' }
  - { name: reports, description: 'Reports with drill-down (F14)' }
  - { name: recurring, description: 'Recurring rules and occurrences (F15, partial per GAP-011)' }
  - { name: debts, description: 'Personal debts at available depth (F16, GAP-012)' }
  - { name: notifications, description: 'Notification center, preferences, web push (F17, GAP-013)' }
  - { name: search, description: 'Search at available depth (F18, GAP-014)' }
  - { name: privacy, description: 'Exports, account deletion, PDP requests (F19, GAP-015)' }
  - { name: guest, description: 'Guest bill page API (F21, GAP-017)' }
  - { name: analytics, description: 'Catalogued analytics relay (§1, ADR-047)' }
  - { name: webhooks, description: 'Provider callbacks' }
  - { name: admin-registry, description: 'Sources, identifiers, templates, releases, reference data (F20, §0.5)' }
  - { name: admin-compliance, description: 'PDP requests, abuse and takedown, deletion status, audit (F20)' }
  - { name: admin-support, description: 'Audited support access (F20)' }
  - { name: admin-staff, description: 'Staff session and accounts (F20, ADR-051)' }
components:
  securitySchemes:
    userBearer:    { type: http, scheme: bearer, bearerFormat: 'JWS ES256, aud finly-app' }
    captureBearer: { type: http, scheme: bearer, bearerFormat: 'JWS ES256, aud finly-capture' }
    guestToken:    { type: http, scheme: bearer, bearerFormat: 'opaque 256-bit token for one guest participant' }
    staffBearer:   { type: http, scheme: bearer, bearerFormat: 'JWS ES256, aud finly-admin' }
    refreshCookie: { type: apiKey, in: cookie, name: finly_refresh, description: 'Web only; path /v1/auth/token' }
  parameters:
    IdempotencyKey: { name: Idempotency-Key, in: header, schema: { type: string, pattern: '^[A-Za-z0-9-]{16,64}$' } }
    IfMatch:        { name: If-Match, in: header, schema: { type: string } }
    AcceptLanguage: { name: Accept-Language, in: header, schema: { type: string, enum: [id, en] } }
    Cursor:         { name: cursor, in: query, schema: { type: string } }
    Limit:          { name: limit, in: query, schema: { type: integer, minimum: 1, maximum: 200, default: 50 } }
  responses:
    Problem:
      description: RFC 9457 problem details (1.7)
      content: { application/problem+json: { schema: { $ref: '#/components/schemas/Problem' } } }
  # schemas: section 2.4
```

### 2.3 Paths

#### 2.3.1 Identity, devices and platform

```yaml
paths:
  # ---- auth (F9) ---------------------------------------------------------------
  /v1/auth/otp-challenges:
    post:
      operationId: startOtpChallenge
      summary: Send a 6-digit code by WhatsApp (SMS fallback) or email; the code expires in 5 minutes
      x-api: { auth: none, idem: none, rate: otp-send, sensitive: true,
               in: OtpStartRequest, out: { 201: OtpChallenge } }
  /v1/auth/otp-challenges/{challengeId}/resend:
    post:
      operationId: resendOtp
      summary: Resend after the 30 s, 60 s, then 5 min backoff; may fall back from WhatsApp to SMS
      x-api: { auth: none, idem: none, rate: otp-send, in: OtpResendRequest, out: { 200: OtpChallenge } }
  /v1/auth/otp-challenges/{challengeId}/verify:
    post:
      operationId: verifyOtp
      summary: Verify a sign-in code (5 attempts); signs in, or creates the account and its first device
      x-api: { auth: none, idem: none, rate: otp-verify, sensitive: true,
               in: OtpVerifyRequest, out: { 200: SignInResult } }
  /v1/auth/google:
    post:
      operationId: signInWithGoogle
      summary: Exchange a Google ID token for a session
      x-api: { auth: none, idem: none, flag: auth.google, rate: sign-in,
               in: GoogleSignInRequest, out: { 200: SignInResult } }
  /v1/auth/apple:
    post:
      operationId: signInWithApple
      summary: Exchange an Apple identity token and authorization code; the identity is keyed on sub (ADR-055)
      x-api: { auth: none, idem: none, flag: auth.apple, rate: sign-in,
               in: AppleSignInRequest, out: { 200: SignInResult } }
  /v1/auth/token:
    post:
      operationId: refreshSession
      summary: Rotate the refresh token and issue a new access token (1.2)
      x-api: { auth: none, idem: none, sensitive: true, in: RefreshRequest, out: { 200: TokenPair } }
  /v1/auth/sign-out:
    post:
      operationId: signOut
      summary: Revoke the current session and its capture credential
      x-api: { who: self, idem: none, out: { 204: none } }
  /v1/auth/integrity-challenges:
    post:
      operationId: createIntegrityChallenge
      summary: Nonce for Play Integrity or App Attest evidence, a soft log-only signal (ADR-045)
      x-api: { auth: none, idem: none, rate: otp-send, out: { 201: IntegrityChallenge } }
  /v1/auth/reauth-challenges:
    post:
      operationId: createReauthChallenge
      summary: Nonce for biometric step-up (ADR-023)
      x-api: { who: self, idem: none, out: { 201: ReauthChallenge } }
  /v1/auth/reauth:
    post:
      operationId: reauthenticate
      summary: Step up with the PIN or a biometric HMAC; creates a reauth grant for this session (1.3)
      x-api: { who: self, idem: none, rate: pin, sensitive: true, in: ReauthRequest, out: { 201: ReauthGrant } }

  # ---- me (F2 privacy settings, F9) --------------------------------------------
  /v1/me:
    get:
      operationId: getMe
      summary: User, profile, onboarding state, active locks, reauth expiry and the current device
      x-api: { who: self, out: { 200: Me } }
  /v1/me/profile:
    patch:
      operationId: updateProfile
      summary: Display name, username, avatar, locale, timezone, privacy settings and Mode privasi
      x-api: { who: self, ifMatch: profile, in: ProfileUpdate, out: { 200: Profile } }
  /v1/usernames/{username}/availability:
    get:
      operationId: checkUsernameAvailability
      summary: Live username check with reserved words blocked (F9 step 2)
      x-api: { auth: optional, rate: username, out: { 200: UsernameAvailability } }
  /v1/me/onboarding:
    put:
      operationId: saveOnboardingState
      summary: Resumable first-run state (F9) in profiles.onboarding_state; replaced whole, without If-Match, and the profile version does not change
      x-api: { who: self, in: OnboardingState, out: { 200: OnboardingState } }
  /v1/me/pin:
    put:
      operationId: setPin
      summary: Set the 6-digit app PIN; replacing an existing PIN needs recent authentication
      x-api: { who: self, reauth: when a PIN exists, sensitive: true, in: PinSetRequest, out: { 204: none } }
  /v1/me/identities:
    get:
      operationId: listIdentities
      summary: Linked sign-in identities, masked
      x-api: { who: self, out: { 200: [AuthIdentityView] } }
    post:
      operationId: linkIdentity
      summary: Link a phone, email, Google or Apple identity to this account (F9)
      x-api: { who: self, reauth: true, sensitive: true, in: LinkIdentityRequest, out: { 201: AuthIdentityView } }
  /v1/me/identities/{identityId}:
    delete:
      operationId: unlinkIdentity
      summary: Unlink an identity; the last one cannot be removed
      x-api: { who: owner, reauth: true, out: { 204: none } }
  /v1/me/change-phone:
    post:
      operationId: changePhone
      summary: Replace the phone after an OTP to the new number; notifies the old number; starts the 24-hour lock
      x-api: { who: self, reauth: true, sensitive: true, in: ContactChangeRequest, out: { 200: Me } }
  /v1/me/change-email:
    post:
      operationId: changeEmail
      summary: Replace the email after an OTP to the new address; notifies the old one; starts the 24-hour lock
      x-api: { who: self, reauth: true, sensitive: true, in: ContactChangeRequest, out: { 200: Me } }
  /v1/home:
    get:
      operationId: getHome
      summary: Beranda in one round trip - Piutang and Utang cards, Review Inbox count, capture warnings
      x-api: { who: self, out: { 200: HomeSummary } }

  # ---- devices (F1 listener health, F9 devices and sessions) -------------------
  /v1/devices:
    get:
      operationId: listDevices
      summary: Devices with platform, trust state and last activity
      x-api: { who: self, out: { 200: [DeviceView] } }
  /v1/devices/{deviceId}:
    delete:
      operationId: revokeDevice
      summary: Remote sign-out; revokes the device, its sessions and its capture credential
      x-api: { who: owner, out: { 204: none } }
  /v1/devices/{deviceId}/approve:
    post:
      operationId: approveDevice
      summary: Approve a pending device from a trusted one, or with the PIN when no other trusted device is active (1.2, GAP-055)
      x-api: { who: owner, reauth: true, out: { 200: DeviceView } }
  /v1/devices/{deviceId}/push-token:
    put:
      operationId: setPushToken
      summary: Register the native FCM or APNs token for direct sending (ADR-041)
      x-api: { who: owner, in: PushTokenRegistration, out: { 204: none } }
    delete:
      operationId: removePushToken
      summary: Stop push to this device
      x-api: { who: owner, out: { 204: none } }
  /v1/devices/{deviceId}/step-up-secret:
    post:
      operationId: enrolBiometricStepUp
      summary: Issue the device secret that expo-secure-store keeps behind BIOMETRIC_STRONG; returned once
      x-api: { who: owner, reauth: pin, out: { 201: StepUpSecret } }
    delete:
      operationId: removeBiometricStepUp
      summary: Forget the secret, for example after a biometric enrolment change
      x-api: { who: owner, out: { 204: none } }
  /v1/devices/{deviceId}/capture-credential:
    post:
      operationId: issueCaptureCredential
      summary: Android only; needs active notification_capture consent; valid for captures:batch and listener health
      x-api: { who: owner, out: { 201: CaptureCredential } }
  /v1/devices/{deviceId}/listener-health:
    put:
      operationId: reportListenerHealth
      summary: Listener bound, unbound, access revoked or unsupported; drives the Beranda warning (F1)
      x-api: { auth: capture, who: owner, in: ListenerHealthReport, out: { 200: CaptureChannelState } }

  # ---- consents (F1, F2, F9, F19) ------------------------------------------------
  /v1/me/consents:
    get:
      operationId: listConsents
      summary: Consent records per purpose with disclosure version and times
      x-api: { who: self, out: { 200: [ConsentRecord] } }
    post:
      operationId: grantConsent
      summary: Record an explicit Setuju for one disclosure version (fact android-12-play-prominent-disclosure)
      x-api: { who: self, in: ConsentGrant, out: { 201: ConsentRecord } }
  /v1/me/consents/{consentId}/withdraw:
    post:
      operationId: withdrawConsent
      summary: Withdraw now; by purpose it stops the listener, purges raw payloads or withdraws donated samples
      x-api: { who: owner, out: { 200: ConsentRecord } }

  # ---- config and reference data (§4, F1.1, F5, F11) ---------------------------
  /v1/config:
    get:
      operationId: getClientConfig
      summary: Evaluated flags, limits, handoff targets and the VAPID key, with ETag (ADR-048)
      x-api: { auth: optional, out: { 200: ClientConfig, 304: none } }
  /v1/registry/current:
    get:
      operationId: getRegistryRelease
      summary: Signed source registry release of verified identifiers and approved templates (ADR-025)
      x-api: { who: any user, out: { 200: RegistryReleaseBundle, 304: none } }
  /v1/bank-registry:
    get:
      operationId: listBankRegistry
      summary: Banks and e-wallets for pickers, with neutral monograms and verification status (ADR-040)
      x-api: { who: any user, out: { 200: [BankRegistryEntry], 304: none } }
  /v1/oem-guides:
    get:
      operationId: listOemGuides
      summary: Published battery and autostart guides for a brand and OS version (F1.10)
      x-api: { who: any user, query: [brand, osFamily, osVersion, locale], out: { 200: [OemGuide], 304: none } }
  /v1/merchants:
    get:
      operationId: searchMerchants
      summary: Global merchant directory lookup by normalized name (F11; its source is GAP-007)
      x-api: { who: any user, query: [q, cursor, limit], out: { 200: MerchantPage } }

  # ---- sync (ADR-016) ---------------------------------------------------------------
  /v1/sync/changes:
    get:
      operationId: getChanges
      summary: Changes after a change_feed seq, with each entity's current state and tombstones
      x-api: { who: self, query: [cursor, limit], out: { 200: SyncChangesPage } }

  # ---- attachments -------------------------------------------------------------------
  /v1/attachments:
    post:
      operationId: createAttachment
      summary: Declare an upload (purpose, type, size, SHA-256); returns a signed S3 PUT and duplicate hints
      x-api: { who: self, in: AttachmentCreate, out: { 201: AttachmentUpload } }
  /v1/attachments/{attachmentId}/complete:
    post:
      operationId: completeAttachment
      summary: Check the stored object's size and type and mark it ready
      x-api: { who: owner, out: { 200: Attachment } }
  /v1/attachments/{attachmentId}/download-url:
    get:
      operationId: getAttachmentDownloadUrl
      summary: Short-lived signed GET for anyone who may read the referencing record; QRIS images only through reveal
      x-api: { who: owner or reader of the referencing record, out: { 200: SignedUrl } }
  /v1/attachments/{attachmentId}/text-extraction:
    post:
      operationId: requestTextExtraction
      summary: OCR pre-fill of amount, time and reference from a transfer-proof screenshot (F4)
      x-api: { who: owner, flag: ml.ocr, gap: GAP-004, out: { 202: TextExtraction } }
    get:
      operationId: getTextExtraction
      summary: Result of the OCR pre-fill
      x-api: { who: owner, gap: GAP-004, out: { 200: TextExtraction } }
```

#### 2.3.2 Capture and imports (F1)

```yaml
  # ---- capture (F1) ----------------------------------------------------------------
  /v1/captures:batch:
    post:
      operationId: uploadCaptureBatch
      summary: Android listener batch from WorkManager; structured candidates only, never raw notification text
      x-api: { auth: capture, who: owner of the credential, rate: capture-batch,
               in: CaptureBatchRequest, out: { 200: CaptureBatchResult } }
  /v1/captures:
    get:
      operationId: listCaptureEvents
      summary: Recent capture events for Yang kami baca; order received_at desc, id desc
      x-api: { who: self, query: [channel, cursor, limit], out: { 200: CaptureEventPage } }
    post:
      operationId: createCapture
      summary: One shared text or image, App Intent text or web upload; images get a signed upload
      x-api: { who: self, in: CaptureCreate, out: { 201: CaptureCreated } }
  /v1/captures/{captureEventId}:
    get:
      operationId: getCaptureEvent
      summary: Provenance - channel, source, template, email verdicts, raw retention; never the raw text
      x-api: { who: owner, out: { 200: CaptureEvent } }
  /v1/captures/{captureEventId}/upload-complete:
    post:
      operationId: completeCaptureUpload
      summary: Image uploaded; queue capture-parse (OCR through the ML provider, then templates)
      x-api: { who: owner, flag: ml.ocr, gap: GAP-004, out: { 202: CaptureEvent } }
  /v1/captures/{captureEventId}/raw:
    get:
      operationId: getCaptureRaw
      summary: Decrypted raw text for the quick-fill form, only within raw retention (F1.4)
      x-api: { who: owner, out: { 200: CaptureRaw } }
  /v1/captures/{captureEventId}/candidates:
    post:
      operationId: addQuickFillCandidate
      summary: Candidate typed by the user for an unparsed capture (F1.4)
      x-api: { who: owner, in: CandidateInput, out: { 201: CaptureCandidate } }
  /v1/captures/{captureEventId}/ai-fallback:
    post:
      operationId: requestAiFallback
      summary: Opt-in AI parsing of redacted text (F1.4; §8.3 is missing)
      x-api: { who: owner, blocked: GAP-006, flag: capture.ai_fallback, sensitive: true,
               in: AiFallbackRequest, out: { 202: CaptureEvent } }
  /v1/capture-candidates:
    get:
      operationId: listCandidates
      summary: Review Inbox with per-field confidence; order occurred_at desc, id desc
      x-api: { who: self, query: [status, channel, sourceCode, cursor, limit], out: { 200: CaptureCandidatePage } }
  /v1/capture-candidates/bulk-confirm:
    post:
      operationId: bulkConfirmCandidates
      summary: Confirm up to 200 candidates; unverified and incomplete ones fail per item
      x-api: { who: self, in: BulkIdsRequest, out: { 200: BulkResult } }
  /v1/capture-candidates/{candidateId}:
    get:
      operationId: getCandidate
      summary: One Review Inbox item with its suggestions (transfer pair, bill payment, settlement)
      x-api: { who: owner, out: { 200: CaptureCandidate } }
  /v1/capture-candidates/{candidateId}/confirm:
    post:
      operationId: confirmCandidate
      summary: Confirm with optional edits; posts the entry, remembers the mapping, returns rule offers (F1.8, F1.9)
      x-api: { who: owner, in: CandidateConfirmRequest, out: { 200: CandidateConfirmResult } }
  /v1/capture-candidates/{candidateId}/ignore:
    post:
      operationId: ignoreCandidate
      summary: Ignore; nothing is posted
      x-api: { who: owner, out: { 200: CaptureCandidate } }
  /v1/capture-candidates/{candidateId}/merge:
    post:
      operationId: mergeCandidate
      summary: Merge into another candidate as one DedupeGroup that keeps both provenance records (F1.6)
      x-api: { who: owner, in: CandidateMergeRequest, out: { 200: CaptureCandidate } }
  /v1/capture-candidates/{candidateId}/link:
    post:
      operationId: linkCandidate
      summary: Link to a posted entry, a bill payment or a settlement instead of posting (F8)
      x-api: { who: owner, in: CandidateLinkRequest, out: { 200: CaptureCandidate } }
  /v1/capture-candidates/{candidateId}/unlink:
    post:
      operationId: unlinkCandidate
      summary: Undo a link; the candidate returns to the Review Inbox
      x-api: { who: owner, out: { 200: CaptureCandidate } }
  /v1/capture-candidates/{candidateId}/undo:
    post:
      operationId: undoCandidate
      summary: Undo a confirm (posts a reversal) or an ignore
      x-api: { who: owner, out: { 200: CaptureCandidate } }
  /v1/capture-channels:
    get:
      operationId: listCaptureChannels
      summary: Yang kami baca - channels, sources, last event, pause state, listener status, retention
      x-api: { who: self, out: { 200: [CaptureChannelState] } }
  /v1/capture-channels/{channel}:
    patch:
      operationId: updateCaptureChannel
      summary: Pause or resume a channel; the phone mirrors it, so a paused listener drops in memory
      x-api: { who: self, in: CaptureChannelUpdate, out: { 200: CaptureChannelState } }
  /v1/me/raw-data/purge:
    post:
      operationId: purgeRawData
      summary: Hapus data mentah - deletes server raw payloads; the app wipes its own queue
      x-api: { who: self, out: { 202: RawPurgeAccepted } }
  /v1/me/inbound-address:
    get:
      operationId: getInboundAddress
      summary: The user's random forwarding address (domain is GAP-044)
      x-api: { who: self, gap: GAP-044, out: { 200: InboundAddress } }
  /v1/me/inbound-address/rotate:
    post:
      operationId: rotateInboundAddress
      summary: New random address; mail to the old address is dropped
      x-api: { who: self, out: { 200: InboundAddress } }
  /v1/me/email-forwarding/confirmation:
    get:
      operationId: getForwardingConfirmation
      summary: Detected Gmail forwarding-confirmation code or link, kept for a short time
      x-api: { who: self, flag: capture.gmail_confirmation_detection, out: { 200: ForwardingConfirmation } }
  /v1/account-mappings:
    get:
      operationId: listAccountMappings
      summary: Source plus account hint to ledger account (ask once, then remember)
      x-api: { who: self, out: { 200: [AccountMapping] } }
    put:
      operationId: upsertAccountMapping
      summary: Create or replace the mapping for one source and account hint
      x-api: { who: self, in: AccountMappingUpsert, out: { 200: AccountMapping } }
  /v1/account-mappings/{mappingId}:
    delete:
      operationId: deleteAccountMapping
      summary: Forget a mapping; the next capture asks again
      x-api: { who: owner, out: { 204: none } }
  /v1/auto-confirm-rules:
    get:
      operationId: listAutoConfirmRules
      summary: Auto-confirm rules, for example always confirm GoPay under Rp 100.000 (F1.8)
      x-api: { who: self, out: { 200: [AutoConfirmRule] } }
    post:
      operationId: createAutoConfirmRule
      summary: Create a rule; rules never apply to unverified or redacted candidates
      x-api: { who: self, in: AutoConfirmRuleCreate, out: { 201: AutoConfirmRule } }
  /v1/auto-confirm-rules/{ruleId}:
    patch:
      operationId: updateAutoConfirmRule
      summary: Change the limit or disable; rules stay because confirmed candidates reference them
      x-api: { who: owner, in: AutoConfirmRuleUpdate, out: { 200: AutoConfirmRule } }
  /v1/template-samples:
    get:
      operationId: listMyTemplateSamples
      summary: Samples this user donated and their review status
      x-api: { who: self, out: { 200: [TemplateSample] } }
    post:
      operationId: donateTemplateSample
      summary: Donate a sample redacted on the device; needs sample_donation consent; staff review it (F1.9)
      x-api: { who: self, gap: GAP-045, sensitive: true, in: TemplateSampleCreate, out: { 201: TemplateSample } }
  /v1/template-samples/{sampleId}/withdraw:
    post:
      operationId: withdrawTemplateSample
      summary: Withdraw a donation; its text is deleted
      x-api: { who: owner, out: { 200: TemplateSample } }

  # ---- imports (F1 e-statement import, part of F18) --------------------------------
  /v1/imports:
    get:
      operationId: listImports
      summary: Import jobs; order created_at desc, id desc
      x-api: { who: self, query: [cursor, limit], out: { 200: ImportJobPage } }
    post:
      operationId: createImport
      summary: Start a PDF or CSV import for one account and get a signed upload; a protected PDF is unlocked on the device first; no import template is verified yet
      x-api: { who: self, gap: [GAP-010, GAP-045], in: ImportCreate, out: { 201: ImportCreated } }
  /v1/imports/{importId}:
    get:
      operationId: getImport
      summary: Status and reconciliation counts
      x-api: { who: owner, out: { 200: ImportJob } }
  /v1/imports/{importId}/upload-complete:
    post:
      operationId: completeImportUpload
      summary: File uploaded; queue import-parse. The server never decrypts; an encrypted PDF fails with errorCode pdf_encrypted
      x-api: { who: owner, out: { 202: ImportJob } }
  /v1/imports/{importId}/rows:
    get:
      operationId: listImportRows
      summary: Preview rows as match, gap or ambiguous; order day desc, id desc
      x-api: { who: owner, query: [reconciliation, cursor, limit], out: { 200: ImportRowPage } }
  /v1/imports/{importId}/rows/{rowId}:
    patch:
      operationId: resolveImportRow
      summary: Use the match, create a new entry, or skip an ambiguous row
      x-api: { who: owner, in: ImportRowResolution, out: { 200: ImportRow } }
  /v1/imports/{importId}/commit:
    post:
      operationId: commitImport
      summary: Post gaps and link matches as provenance; balance-after rows feed the F10 balance check
      x-api: { who: owner, out: { 200: ImportJob } }
  /v1/imports/{importId}/cancel:
    post:
      operationId: cancelImport
      summary: Cancel before commit; extracted rows follow raw retention
      x-api: { who: owner, out: { 200: ImportJob } }
```

**Protected statement PDFs.** F1 says the file password "is entered locally and never stored", so the password never leaves the device and the API has no unlock operation (ARCHITECTURE 4.1). The app or web page decrypts the PDF in memory and uploads the decrypted file through the same signed upload. No request schema has a password field, and the server never decrypts. The decryption libraries are unverified (not in VERIFIED_FACTS) and chosen in the P3 spike, so the unlock step sits behind a client interface with a fixture mock and the client flag `imports.pdf_device_unlock` from `/v1/config` (default off; on locally with the mock). While it is off, the app offers CSV or an unprotected PDF. ARCHITECTURE 4.1's variant for a platform that can decrypt but not re-save a PDF (upload the text extracted on the device) is added as a new `format` value after that spike, an additive change under 1.1. If a platform has no workable on-device decryption, the fallback is a product decision (ARCHITECTURE 4.1), and no password field is added before it is made.

#### 2.3.3 Accounts, transactions and categories (F10, F11)

```yaml
  # ---- accounts (F10) ----------------------------------------------------------------
  /v1/accounts:
    get:
      operationId: listAccounts
      summary: User-facing accounts with derived balances and the latest balance check
      x-api: { who: self, query: [includeArchived], out: { 200: [Account] } }
    post:
      operationId: createAccount
      summary: Create an account; an opening balance posts against the opening-balance account, never income
      x-api: { who: self, in: AccountCreate, out: { 201: Account } }
  /v1/accounts/{accountId}:
    get:
      operationId: getAccount
      summary: One account with its balance, credit fields and balance check
      x-api: { who: owner, out: { 200: Account } }
    patch:
      operationId: updateAccount
      summary: Name, account hint, credit limit, statement and due days, order
      x-api: { who: owner, ifMatch: ledger_account, in: AccountUpdate, out: { 200: Account } }
  /v1/accounts/{accountId}/archive:
    post:
      operationId: archiveAccount
      summary: Archive (the UI's delete); history stays
      x-api: { who: owner, ifMatch: ledger_account, out: { 200: Account } }
  /v1/accounts/{accountId}/balance-adjustments:
    post:
      operationId: adjustBalance
      summary: Sesuaikan or Update saldo - posts a Penyesuaian saldo adjustment to the stated balance
      x-api: { who: owner, in: BalanceAdjustmentCreate, out: { 201: TransactionDetail } }

  # ---- transactions (F10, F11) -------------------------------------------------------
  /v1/transactions:
    get:
      operationId: listTransactions
      summary: Filtered list with day totals; order occurred_at desc, id desc
      x-api: { who: self, query: [TransactionFilter, cursor, limit], out: { 200: TransactionPage } }
    post:
      operationId: createTransaction
      summary: Manual expense, income or transfer with optional fee; works offline through the outbox
      x-api: { who: self, in: TransactionCreate, out: { 201: TransactionDetail } }
  /v1/transactions/bulk-edit:
    post:
      operationId: bulkEditTransactions
      summary: Recategorize or tag up to 200 entries (reclassification entries); per-item results
      x-api: { who: self, in: BulkEditRequest, out: { 200: BulkResult } }
  /v1/transactions/{entryId}:
    get:
      operationId: getTransaction
      summary: Detail with lines, provenance, edit history and links to bill, settlement or recurring rule
      x-api: { who: owner, out: { 200: TransactionDetail } }
    patch:
      operationId: editTransaction
      summary: Notes edit in place; amount or account posts an adjustment; date posts reversal plus new entry
      x-api: { who: owner, in: TransactionEdit, out: { 200: TransactionDetail } }
    delete:
      operationId: deleteTransaction
      summary: Posts a reversal; the 5-second undo happens on the client before this call
      x-api: { who: owner, out: { 200: TransactionDetail } }
  /v1/transactions/{entryId}/refunds:
    post:
      operationId: createRefund
      summary: Refund linked to the original; credits its category, never income (F10)
      x-api: { who: owner, in: RefundCreate, out: { 201: TransactionDetail } }
  /v1/transactions/{entryId}/similar:
    get:
      operationId: findSimilarTransactions
      summary: Count and ids for "Terapkan juga ke 12 transaksi serupa?" (F11)
      x-api: { who: owner, out: { 200: SimilarTransactions } }

  # ---- categories (F11) ----------------------------------------------------------------
  /v1/categories:
    get:
      operationId: listCategories
      summary: The user's categories; system categories are flagged and excluded from pickers
      x-api: { who: self, query: [includeArchived], out: { 200: [Category] } }
    post:
      operationId: createCategory
      summary: New expense or income category
      x-api: { who: self, in: CategoryCreate, out: { 201: Category } }
  /v1/categories/predict:
    post:
      operationId: predictCategory
      summary: Prediction for the entry keypad - user rules, history, merchant directory, classifier, Lainnya
      x-api: { who: self, idem: none, sensitive: true, gap: GAP-007, in: CategoryPredictionRequest,
               out: { 200: CategoryPrediction } }
  /v1/categories/{categoryId}:
    patch:
      operationId: updateCategory
      summary: Name, icon, color, parent, order
      x-api: { who: owner, ifMatch: category, in: CategoryUpdate, out: { 200: Category } }
  /v1/categories/{categoryId}/archive:
    post:
      operationId: archiveCategory
      summary: Archive; system categories refuse with invalid_state
      x-api: { who: owner, ifMatch: category, out: { 200: Category } }
  /v1/category-rules:
    get:
      operationId: listCategoryRules
      summary: The user's rules, ordered by priority
      x-api: { who: self, out: { 200: [CategoryRule] } }
    post:
      operationId: createCategoryRule
      summary: Selalu kategorikan [merchant] sebagai [kategori]? - also tags or this is a transfer
      x-api: { who: self, in: CategoryRuleCreate, out: { 201: CategoryRule } }
  /v1/category-rules/{ruleId}:
    patch:
      operationId: updateCategoryRule
      summary: Change conditions, outcome, priority or enabled state
      x-api: { who: owner, ifMatch: category_rule, in: CategoryRuleUpdate, out: { 200: CategoryRule } }
    delete:
      operationId: deleteCategoryRule
      summary: Soft delete (tombstone kept)
      x-api: { who: owner, ifMatch: category_rule, out: { 204: none } }
  /v1/tags:
    get:
      operationId: listTags
      summary: The user's tags
      x-api: { who: self, out: { 200: [Tag] } }
    post:
      operationId: createTag
      summary: New tag, for example bali2026
      x-api: { who: self, in: TagCreate, out: { 201: Tag } }
  /v1/tags/{tagId}:
    patch:
      operationId: renameTag
      summary: Rename a tag
      x-api: { who: owner, in: TagCreate, out: { 200: Tag } }
    delete:
      operationId: deleteTag
      summary: Delete a tag and remove it from entries (tags are metadata, not money)
      x-api: { who: owner, out: { 204: none } }
```

#### 2.3.4 Friends, messaging, insights and circles (F2, F7)

```yaml
  # ---- friends (F2) -------------------------------------------------------------------
  /v1/users/by-username/{username}:
    get:
      operationId: findUserByUsername
      summary: Exact username lookup; 404 when unknown, not findable by username, or blocked either way
      x-api: { who: any user, rate: username-lookup, out: { 200: PublicProfile } }
  /v1/users/{userId}:
    get:
      operationId: getPublicProfile
      summary: Public profile of a friend, co-member, bill co-participant or findable user
      x-api: { who: related or findable user and no block, out: { 200: PublicProfile } }
  /v1/contact-discovery/matches:
    post:
      operationId: matchContacts
      summary: Keyed-hash match of picked E.164 numbers; non-users are discarded, never stored (ADR-044)
      x-api: { who: self, idem: none, rate: contact-discovery, sensitive: true,
               in: ContactMatchRequest, out: { 200: ContactMatchResult } }
  /v1/friends:
    get:
      operationId: listFriends
      summary: Accepted friends; order display name, id
      x-api: { who: self, query: [cursor, limit], out: { 200: FriendPage } }
  /v1/friends/{userId}:
    delete:
      operationId: removeFriend
      summary: Remove a friend; the row is deleted
      x-api: { who: self, out: { 204: none } }
  /v1/friend-requests:
    get:
      operationId: listFriendRequests
      summary: Incoming or outgoing pending requests
      x-api: { who: self, query: [direction], out: { 200: [FriendRequest] } }
    post:
      operationId: sendFriendRequest
      summary: Send a request; refused when either user blocked the other
      x-api: { who: self, in: FriendRequestCreate, out: { 201: FriendRequest } }
  /v1/friend-requests/{requestId}/accept:
    post:
      operationId: acceptFriendRequest
      summary: Addressee accepts
      x-api: { who: addressee, out: { 200: FriendRequest } }
  /v1/friend-requests/{requestId}/decline:
    post:
      operationId: declineFriendRequest
      summary: Addressee declines; the row is deleted
      x-api: { who: addressee, out: { 204: none } }
  /v1/friend-requests/{requestId}/cancel:
    post:
      operationId: cancelFriendRequest
      summary: Requester cancels; the row is deleted
      x-api: { who: requester, out: { 204: none } }
  /v1/blocks:
    get:
      operationId: listBlocks
      summary: Users this user blocked
      x-api: { who: self, out: { 200: [Block] } }
    post:
      operationId: blockUser
      summary: Block; enforced in messaging, insights and circle adds (F2)
      x-api: { who: self, in: BlockCreate, out: { 201: Block } }
  /v1/blocks/{userId}:
    delete:
      operationId: unblockUser
      summary: Unblock
      x-api: { who: self, out: { 204: none } }
  /v1/abuse-reports:
    post:
      operationId: reportAbuse
      summary: Report a user, message, circle, insight card or bill to the takedown queue
      x-api: { who: any user, in: AbuseReportCreate, out: { 201: AbuseReportReceipt } }

  # ---- messaging (F2) -----------------------------------------------------------------
  /v1/threads:
    get:
      operationId: listThreads
      summary: Direct and circle threads; order last activity desc, id desc
      x-api: { who: self, query: [cursor, limit], out: { 200: ThreadPage } }
  /v1/threads/direct:
    post:
      operationId: openDirectThread
      summary: Get or create the direct thread with a user; forbidden when either blocked the other
      x-api: { who: self, in: DirectThreadRequest, out: { 200: Thread } }
  /v1/threads/{threadId}:
    get:
      operationId: getThread
      summary: Thread with members and read state
      x-api: { who: thread member, out: { 200: Thread } }
    patch:
      operationId: updateThreadSettings
      summary: Mute until a time
      x-api: { who: thread member, in: ThreadSettingsUpdate, out: { 200: Thread } }
  /v1/threads/{threadId}/messages:
    get:
      operationId: listMessages
      summary: Messages; order created_at desc, id desc; blocks inside circle threads follow 3.4 (GAP-067)
      x-api: { who: thread member, query: [cursor, limit], out: { 200: MessagePage } }
    post:
      operationId: sendMessage
      summary: Text, image, bill card, payment request or insight card; clientMessageId also dedupes
      x-api: { who: thread member; in a direct thread no block either way, in: MessageCreate, out: { 201: Message } }
  /v1/threads/{threadId}/messages/{messageId}:
    patch:
      operationId: editMessage
      summary: Edit own text within the remote-config window
      x-api: { who: sender, in: MessageEdit, out: { 200: Message } }
    delete:
      operationId: deleteMessage
      summary: Delete own message within the window; the tombstone stays
      x-api: { who: sender, out: { 204: none } }
  /v1/threads/{threadId}/messages/{messageId}/reactions/{emoji}:
    put:
      operationId: addReaction
      summary: Add a reaction
      x-api: { who: thread member, out: { 204: none } }
    delete:
      operationId: removeReaction
      summary: Remove own reaction
      x-api: { who: thread member, out: { 204: none } }
  /v1/threads/{threadId}/read:
    post:
      operationId: markThreadRead
      summary: Move the read marker
      x-api: { who: thread member, in: ReadMarker, out: { 204: none } }

  # ---- insights (F2, F13 milestones, F14 recap) ----------------------------------------
  /v1/insights/monthly:
    get:
      operationId: getMonthlyInsights
      summary: Income, spending, net saved, savings rate, change and fair month-to-date comparison
      x-api: { who: self, query: [monthOn], out: { 200: MonthlyInsights } }
  /v1/insight-cards/preview:
    get:
      operationId: previewInsightCard
      summary: Preview a share card; percentages and trends only unless showAmounts is set for this card
      x-api: { who: self, query: [source, monthOn, goalId, metrics, showAmounts], out: { 200: InsightCardPreview } }
  /v1/insight-cards:
    post:
      operationId: createInsightCard
      summary: Create the card from server figures and optionally post it to a thread
      x-api: { who: self, in: InsightCardCreate, out: { 201: InsightCard } }
  /v1/insight-cards/{cardId}:
    get:
      operationId: getInsightCard
      summary: The card as shared
      x-api: { who: owner or member of a thread where it was shared and no block, out: { 200: InsightCard } }
    delete:
      operationId: deleteInsightCard
      summary: Delete a shared card everywhere (soft delete)
      x-api: { who: owner, out: { 204: none } }
  /v1/recaps:
    get:
      operationId: listRecaps
      summary: Monthly recaps; order month desc
      x-api: { who: self, query: [cursor, limit], out: { 200: RecapPage } }
  /v1/recaps/{monthOn}:
    get:
      operationId: getRecap
      summary: Story screens for one month, frozen at generation
      x-api: { who: self, out: { 200: MonthlyRecap } }
  /v1/recaps/{monthOn}/viewed:
    post:
      operationId: markRecapViewed
      summary: Record that the recap was opened
      x-api: { who: self, out: { 204: none } }
  /v1/circles/{circleId}/challenges:
    get:
      operationId: listChallenges
      summary: Circle challenges with percent scores only
      x-api: { who: circle member, out: { 200: [CircleChallenge] } }
    post:
      operationId: createChallenge
      summary: Start an opt-in challenge scored as percent improvement on each member's own baseline
      x-api: { who: circle member, in: ChallengeCreate, out: { 201: CircleChallenge } }
  /v1/circles/{circleId}/challenges/{challengeId}:
    get:
      operationId: getChallenge
      summary: One challenge; never absolute amounts, never a ranking by money
      x-api: { who: circle member, out: { 200: CircleChallenge } }
  /v1/circles/{circleId}/challenges/{challengeId}/join:
    post:
      operationId: joinChallenge
      summary: Opt in
      x-api: { who: circle member, out: { 200: CircleChallenge } }
  /v1/circles/{circleId}/challenges/{challengeId}/leave:
    post:
      operationId: leaveChallenge
      summary: Leave at any time
      x-api: { who: challenge member, out: { 200: CircleChallenge } }

  # ---- circles (F7) --------------------------------------------------------------------
  /v1/circles:
    get:
      operationId: listCircles
      summary: Circles the user belongs to
      x-api: { who: self, query: [includeArchived], out: { 200: [Circle] } }
    post:
      operationId: createCircle
      summary: Name, photo or emoji, type (Teman, Trip, Kos/Rumah, Kantor, Lainnya), settings
      x-api: { who: self, in: CircleCreate, out: { 201: Circle } }
  /v1/circles/{circleId}:
    get:
      operationId: getCircle
      summary: Circle home header, settings and the caller's role
      x-api: { who: circle member, out: { 200: CircleDetail } }
    patch:
      operationId: updateCircle
      summary: Name, photo, type and settings (split mode, rounding unit, who creates bills, self-claim, reminders)
      x-api: { who: circle admin, ifMatch: circle, in: CircleUpdate, out: { 200: Circle } }
  /v1/circles/{circleId}/archive:
    post:
      operationId: archiveCircle
      summary: Archive (the UI's delete) only when every balance is zero
      x-api: { who: circle owner, ifMatch: circle, out: { 200: Circle } }
  /v1/circles/{circleId}/transfer-ownership:
    post:
      operationId: transferCircleOwnership
      summary: Make another active member the owner
      x-api: { who: circle owner, ifMatch: circle, in: OwnershipTransfer, out: { 200: Circle } }
  /v1/circles/{circleId}/activity:
    get:
      operationId: listCircleActivity
      summary: Feed of bills, settlements and messages; order occurred desc, id desc
      x-api: { who: circle member, query: [cursor, limit], out: { 200: ActivityPage } }
  /v1/circles/{circleId}/stats:
    get:
      operationId: getCircleStats
      summary: Spent together this month and most visited places
      x-api: { who: circle member, query: [monthOn], out: { 200: CircleStats } }
  /v1/circles/{circleId}/members:
    get:
      operationId: listCircleMembers
      summary: Members with roles; members who left with open balances show as Sudah keluar
      x-api: { who: circle member, out: { 200: [CircleMember] } }
    post:
      operationId: addCircleMember
      summary: Add a friend directly, subject to their who-can-add-me setting and blocks (F2)
      x-api: { who: circle admin, in: CircleMemberAdd, out: { 201: CircleMember } }
  /v1/circles/{circleId}/members/{userId}:
    patch:
      operationId: changeMemberRole
      summary: Make a member admin or member
      x-api: { who: circle owner, in: MemberRoleChange, out: { 200: CircleMember } }
    delete:
      operationId: removeCircleMember
      summary: Remove a member; the owner cannot be removed
      x-api: { who: circle admin, out: { 204: none } }
  /v1/circles/{circleId}/members/{userId}/approve:
    post:
      operationId: approveJoinRequest
      summary: Approve a join that needs approval
      x-api: { who: circle admin, out: { 200: CircleMember } }
  /v1/circles/{circleId}/members/{userId}/reject:
    post:
      operationId: rejectJoinRequest
      summary: Reject a pending join
      x-api: { who: circle admin, out: { 200: CircleMember } }
  /v1/circles/{circleId}/leave:
    post:
      operationId: leaveCircle
      summary: Leave; the owner must transfer ownership first
      x-api: { who: circle member, out: { 204: none } }
  /v1/circles/{circleId}/invites:
    get:
      operationId: listCircleInvites
      summary: Invite links and QR codes with expiry and use counts (tokens are never returned again)
      x-api: { who: circle admin, out: { 200: [CircleInvite] } }
    post:
      operationId: createCircleInvite
      summary: New link or QR invite with expiry, maximum uses and optional approval; token returned once
      x-api: { who: circle admin, in: CircleInviteCreate, out: { 201: CircleInviteCreated } }
  /v1/circles/{circleId}/invites/{inviteId}/revoke:
    post:
      operationId: revokeCircleInvite
      summary: Revoke an invite
      x-api: { who: circle admin, out: { 200: CircleInvite } }
  /v1/circle-invites/preview:
    post:
      operationId: previewCircleInvite
      summary: Circle name, type and member count for a token (token in the body, never the URL)
      x-api: { who: any user, idem: none, rate: invite, sensitive: true,
               in: InviteTokenRequest, out: { 200: CircleInvitePreview } }
  /v1/circle-invites/redeem:
    post:
      operationId: redeemCircleInvite
      summary: Join, or wait for approval; checks expiry, maximum uses and blocks
      x-api: { who: any user, rate: invite, sensitive: true, in: InviteTokenRequest, out: { 200: CircleMember } }
  /v1/circles/{circleId}/balances:
    get:
      operationId: getCircleBalances
      summary: Net per member and who owes whom, computed from open obligations (F7)
      x-api: { who: circle member, query: [currency], out: { 200: CircleBalances } }
  /v1/circles/{circleId}/simplification-preview:
    get:
      operationId: previewSimplification
      summary: Before-and-after transfers over open obligations; nets unchanged (ADR-035)
      x-api: { who: circle member, query: [currency], out: { 200: SimplificationPreview } }
  /v1/circles/{circleId}/simplifications:
    get:
      operationId: listSimplifications
      summary: Applied simplifications
      x-api: { who: circle member, out: { 200: [DebtSimplification] } }
    post:
      operationId: applySimplification
      summary: Apply the previewed plan; reclassification entries move receivables and payables only
      x-api: { who: circle admin, ifMatch: circle, in: SimplificationApply, out: { 201: DebtSimplification } }
  /v1/circles/{circleId}/settle-all-plan:
    get:
      operationId: getSettleAllPlan
      summary: Lunasi semua - one transfer per creditor for the caller after simplification
      x-api: { who: circle member, query: [currency], out: { 200: SettleAllPlan } }
```

#### 2.3.5 Bills, obligations and payment methods (F3 to F8, F21)

Bill endpoints compute shares with the provisional ADR-033 order and multi-payer obligations with ADR-034; the §7 worked example stays a blocked test (GAP-002, GAP-003).

```yaml
  # ---- bills (F3, F4, F8) ---------------------------------------------------------------
  /v1/bills:
    get:
      operationId: listBills
      summary: Bills the caller can view, with their roles on each; order occurred_at desc, id desc
      x-api: { who: self, query: [role, status, circleId, cursor, limit], out: { 200: BillSummaryPage } }
    post:
      operationId: createBill
      summary: New draft - manual, from a receipt extraction, or Split tagihan ini from a transaction
      x-api: { who: bill creator allowed by circle policy, in: BillCreate, out: { 201: BillDetail } }
  /v1/bills/{billId}:
    get:
      operationId: getBill
      summary: Bill projected for the viewer's roles - Kamu yang bayar or Kamu perlu bayar (F4)
      x-api: { who: bill viewer, out: { 200: BillDetail } }
    delete:
      operationId: discardDraft
      summary: Discard a draft (hard delete); published bills are voided instead
      x-api: { who: bill creator, ifMatch: bill, out: { 204: none } }
  /v1/bills/{billId}/draft:
    put:
      operationId: saveDraft
      summary: Autosave the whole draft; response includes the server's split and reconciliation badge
      x-api: { who: bill creator, ifMatch: bill, in: BillContent, out: { 200: BillDetail } }
  /v1/bills/{billId}/items/{itemId}/claim:
    post:
      operationId: claimItem
      summary: Self-claim an item with an optional weight; commutative, no If-Match (ADR-017)
      x-api: { who: bill participant in self-claim or bill creator, in: ClaimRequest, out: { 200: BillClaimResult } }
  /v1/bills/{billId}/items/{itemId}/unclaim:
    post:
      operationId: unclaimItem
      summary: Remove a claim
      x-api: { who: bill participant in self-claim or bill creator, in: ClaimRequest, out: { 200: BillClaimResult } }
  /v1/bills/{billId}/publish:
    post:
      operationId: publishBill
      summary: Publish - shares, obligations, every ledger, notifications and the live bill card in one transaction
      x-api: { who: bill creator, ifMatch: bill, gap: [GAP-002, GAP-003], in: PublishBillRequest, out: { 200: BillDetail } }
  /v1/bills/{billId}/versions:
    get:
      operationId: listBillVersions
      summary: Published versions with reasons
      x-api: { who: bill viewer, out: { 200: [BillVersionSummary] } }
    post:
      operationId: publishBillEdit
      summary: Edit after publishing - new version, adjusting entries for differences, adjustment obligations
      x-api: { who: bill creator, ifMatch: bill, in: BillEditRequest, out: { 200: BillDetail } }
  /v1/bills/{billId}/versions/{versionNo}:
    get:
      operationId: getBillVersion
      summary: Snapshot of one published version
      x-api: { who: bill viewer, out: { 200: BillVersion } }
  /v1/bills/{billId}/void:
    post:
      operationId: voidBill
      summary: Void - reversals for every ledger; settled amounts become refund obligations (DATA_MODEL 5.2 row 8)
      x-api: { who: bill creator, ifMatch: bill, in: BillVoidRequest, out: { 200: BillDetail } }
  /v1/bills/{billId}/decline:
    post:
      operationId: declineBill
      summary: Bukan tagihanku - reverses the caller's entries after the creator is notified
      x-api: { who: bill participant, in: DeclineRequest, out: { 200: BillDetail } }
  /v1/bills/{billId}/close:
    post:
      operationId: closeBill
      summary: Close when every obligation is settled; the summary is shared from the client
      x-api: { who: bill creator or bill payer, out: { 200: BillDetail } }
  /v1/bills/{billId}/events:
    get:
      operationId: listBillEvents
      summary: Audit trail of bill actions; order created_at asc, id asc
      x-api: { who: bill viewer, query: [cursor, limit], out: { 200: BillEventPage } }
  /v1/bills/{billId}/payers/me/paying-account:
    put:
      operationId: setPayingAccount
      summary: The payer picks their own paying account; posts their waiting publish entry
      x-api: { who: bill payer, in: PayingAccount, out: { 200: BillDetail } }
  /v1/bills/{billId}/receiving-methods:
    put:
      operationId: setBillReceivingMethods
      summary: Which of the caller's methods participants see on this bill (bill grants, F4)
      x-api: { who: bill payer or creditor on this bill, reauth: when visibility widens, lock: payment_methods,
               in: ReceivingMethodsUpdate, out: { 200: [PaymentMethodMasked] } }
  /v1/bills/{billId}/participants/{participantId}/guest-links:
    get:
      operationId: listGuestLinks
      summary: Guest links for one guest participant (tokens are never returned again)
      x-api: { who: bill creator, out: { 200: [GuestLink] } }
    post:
      operationId: createGuestLink
      summary: New guest link with the token in the URL fragment; returned once for the share sheet
      x-api: { who: bill creator, gap: [GAP-017, GAP-044], out: { 201: GuestLinkCreated } }
  /v1/bills/{billId}/participants/{participantId}/guest-links/{linkId}/revoke:
    post:
      operationId: revokeGuestLink
      summary: Revoke; later guest requests get 404
      x-api: { who: bill creator, out: { 200: GuestLink } }
  /v1/bills/{billId}/disputes:
    get:
      operationId: listDisputes
      summary: Corrections raised on the bill
      x-api: { who: bill viewer, out: { 200: [Dispute] } }
    post:
      operationId: raiseDispute
      summary: Ajukan koreksi on a line or a share, with a comment; the obligation shows Ada koreksi
      x-api: { who: bill participant, in: DisputeCreate, out: { 201: Dispute } }
  /v1/bills/{billId}/disputes/{disputeId}/resolve:
    post:
      operationId: resolveDispute
      summary: Restore the prior status or accept as received; edits resolve it through a new version
      x-api: { who: bill creator, in: DisputeResolution, out: { 200: Dispute } }
  /v1/bills/{billId}/disputes/{disputeId}/withdraw:
    post:
      operationId: withdrawDispute
      summary: The raiser withdraws
      x-api: { who: raiser, out: { 200: Dispute } }
  /v1/receipt-extractions:
    post:
      operationId: requestReceiptExtraction
      summary: Async extraction from one or more pages; duplicate-image warning; mock provider until §8 exists
      x-api: { who: self, flag: ml.receipt_extraction, gap: [GAP-004, GAP-005],
               in: ReceiptExtractionCreate, out: { 202: ReceiptExtraction } }
  /v1/receipt-extractions/{extractionId}:
    get:
      operationId: getReceiptExtraction
      summary: Status, progress, normalized and validated output with bounding boxes
      x-api: { who: owner, out: { 200: ReceiptExtraction } }
  /v1/receipt-extractions/{extractionId}/cancel:
    post:
      operationId: cancelReceiptExtraction
      summary: Cancel; the draft is untouched
      x-api: { who: owner, out: { 200: ReceiptExtraction } }

  # ---- obligations and settlements (F4, F5, F8, F16) -------------------------------------
  /v1/obligations:
    get:
      operationId: listObligations
      summary: Piutang or Utang lists; order created_at desc, id desc
      x-api: { who: self, query: [direction, status, kind, circleId, billId, cursor, limit], out: { 200: ObligationPage } }
  /v1/obligations/summary:
    get:
      operationId: getObligationSummary
      summary: Totals and counts per direction and currency for the Beranda cards
      x-api: { who: self, out: { 200: ObligationSummary } }
  /v1/obligations/{obligationId}:
    get:
      operationId: getObligation
      summary: One obligation with its status label, due date and latest settlement
      x-api: { who: party or bill viewer, out: { 200: Obligation } }
  /v1/obligations/{obligationId}/pay-sheet:
    get:
      operationId: getPaySheet
      summary: Kamu perlu bayar - amount, copy digits, masked granted methods, handoff targets, QRIS warning
      x-api: { who: debtor, out: { 200: PaySheet } }
  /v1/obligations/{obligationId}/settlements:
    post:
      operationId: markPaid
      summary: Tandai sudah bayar - posts the debtor's payment entry; status Menunggu konfirmasi
      x-api: { who: debtor, in: SettlementMark, out: { 201: Settlement } }
  /v1/obligations/{obligationId}/confirm-received:
    post:
      operationId: confirmReceived
      summary: Konfirmasi diterima or Terima tunai - confirms the marked settlement or records one
      x-api: { who: creditor, in: ReceiptConfirmation, out: { 200: Settlement } }
  /v1/obligations/{obligationId}/forgive:
    post:
      operationId: forgiveObligation
      summary: Traktir - posts the forgiveness entries on both ledgers; status Ditraktir
      x-api: { who: creditor, out: { 200: Obligation } }
  /v1/obligations/{obligationId}/nudges:
    post:
      operationId: nudgeDebtor
      summary: Ingatkan - at most once per 12 hours per obligation
      x-api: { who: creditor, rate: nudge, out: { 201: Nudge } }
  /v1/obligations/{obligationId}/payment-info-requests:
    post:
      operationId: requestPaymentInfo
      summary: Minta info pembayaran - messages the creditor when no granted method remains (F6)
      x-api: { who: debtor, out: { 201: Message } }
  /v1/settlements/{settlementId}:
    get:
      operationId: getSettlement
      summary: Settlement with method, masked destination, proof and who marked or confirmed
      x-api: { who: party, out: { 200: Settlement } }
  /v1/settlements/{settlementId}/reject:
    post:
      operationId: rejectSettlement
      summary: The creditor did not receive it; reverses the debtor's payment entry
      x-api: { who: creditor, out: { 200: Settlement } }
  /v1/settlements/{settlementId}/withdraw:
    post:
      operationId: withdrawSettlement
      summary: The debtor withdraws their own mark (engineering addition, DATA_MODEL 3.9)
      x-api: { who: debtor, out: { 200: Settlement } }

  # ---- payment methods (F5, F6) -----------------------------------------------------------
  /v1/payment-methods:
    get:
      operationId: listMyPaymentMethods
      summary: Own methods, masked, with grants; grantedToCircleId answers which methods a circle sees
      x-api: { who: self, query: [grantedToCircleId, includeArchived], out: { 200: [PaymentMethodOwnerView] } }
    post:
      operationId: addPaymentMethod
      summary: Bank account, e-wallet or QRIS image (EMVCo-validated); Flip request links stay behind a flag
      x-api: { who: self, reauth: true, lock: payment_methods, sensitive: true,
               in: PaymentMethodCreate, out: { 201: PaymentMethodOwnerView } }
  /v1/payment-methods/order:
    put:
      operationId: reorderPaymentMethods
      summary: Set the display order
      x-api: { who: self, in: PaymentMethodOrder, out: { 200: [PaymentMethodOwnerView] } }
  /v1/payment-methods/{methodId}:
    get:
      operationId: getMyPaymentMethod
      summary: One own method, masked, with grants and version
      x-api: { who: owner, out: { 200: PaymentMethodOwnerView } }
    patch:
      operationId: updatePaymentMethod
      summary: Label, account number or holder name; a detail change creates a new version and the 72-hour warning
      x-api: { who: owner, reauth: true, lock: payment_methods, ifMatch: payment_method, sensitive: true,
               in: PaymentMethodUpdate, out: { 200: PaymentMethodOwnerView } }
  /v1/payment-methods/{methodId}/archive:
    post:
      operationId: archivePaymentMethod
      summary: Archive (the UI's delete); grants stop at once
      x-api: { who: owner, reauth: true, lock: payment_methods, ifMatch: payment_method,
               out: { 200: PaymentMethodOwnerView } }
  /v1/payment-methods/{methodId}/reveal:
    post:
      operationId: revealPaymentMethod
      summary: Full details for the owner, or a grantee in a covered context; audited, no-store (ADR-036)
      x-api: { who: owner or grantee in context, reauth: true, idem: none, rate: reveal,
               in: RevealRequest, out: { 200: PaymentMethodRevealed, 409: Problem } }
  /v1/payment-methods/{methodId}/acknowledgements:
    post:
      operationId: acknowledgeMethodChange
      summary: Acknowledge Rekening pembayar berubah for this details version before copying
      x-api: { who: user with an open obligation to the owner, in: AcknowledgementCreate, out: { 201: Acknowledgement } }
  /v1/payment-methods/{methodId}/grants:
    get:
      operationId: listGrants
      summary: Siapa yang bisa lihat - who can see this method
      x-api: { who: owner, out: { 200: [PaymentMethodGrant] } }
    post:
      operationId: createGrant
      summary: Share with all friends, a circle (optionally as its default), a friend or one bill
      x-api: { who: owner, reauth: true, lock: payment_methods, in: GrantCreate, out: { 201: PaymentMethodGrant } }
  /v1/payment-methods/{methodId}/grants/{grantId}/revoke:
    post:
      operationId: revokeGrant
      summary: Revoke; effective on the next request because grants are never cached
      x-api: { who: owner, out: { 200: PaymentMethodGrant } }
```

#### 2.3.6 Planning, reports and the remaining scope (F12 to F19)

```yaml
  # ---- budgets (F12) ---------------------------------------------------------------------
  /v1/budgets:
    get:
      operationId: listBudgets
      summary: Budgets with progress for the period containing onDate (default today, local)
      x-api: { who: self, query: [onDate, includeArchived], out: { 200: [BudgetWithProgress] } }
    post:
      operationId: createBudget
      summary: Category or overall budget, start day, rollover and alert thresholds
      x-api: { who: self, in: BudgetCreate, out: { 201: Budget } }
  /v1/budgets/suggestions:
    get:
      operationId: getBudgetSuggestions
      summary: Average of the last 3 months, once at least one full month of data exists
      x-api: { who: self, out: { 200: [BudgetSuggestion] } }
  /v1/budgets/safe-to-spend:
    get:
      operationId: getSafeToSpend
      summary: Aman dibelanjakan hari ini with its cara hitung breakdown; recurring inputs limited by GAP-011
      x-api: { who: self, gap: GAP-011, out: { 200: SafeToSpend } }
  /v1/budgets/{budgetId}:
    get:
      operationId: getBudget
      summary: One budget with progress for a period, and the drill-down filter
      x-api: { who: owner, query: [periodStartOn], out: { 200: BudgetWithProgress } }
    patch:
      operationId: updateBudget
      summary: Amount, start day, rollover, thresholds
      x-api: { who: owner, ifMatch: budget, in: BudgetUpdate, out: { 200: Budget } }
  /v1/budgets/{budgetId}/archive:
    post:
      operationId: archiveBudget
      summary: Archive; history stays
      x-api: { who: owner, ifMatch: budget, out: { 200: Budget } }

  # ---- goals (F13) ---------------------------------------------------------------------
  /v1/goals:
    get:
      operationId: listGoals
      summary: Goals with progress, suggested monthly amount and on-track status
      x-api: { who: self, query: [includeArchived], out: { 200: [GoalWithProgress] } }
    post:
      operationId: createGoal
      summary: Name, target, optional date, emoji or photo, optional linked account
      x-api: { who: self, in: GoalCreate, out: { 201: Goal } }
  /v1/goals/{goalId}:
    get:
      operationId: getGoal
      summary: One goal with progress and the over-earmark warning
      x-api: { who: owner, out: { 200: GoalWithProgress } }
    patch:
      operationId: updateGoal
      summary: Change goal fields
      x-api: { who: owner, ifMatch: goal, in: GoalUpdate, out: { 200: Goal } }
  /v1/goals/{goalId}/archive:
    post:
      operationId: archiveGoal
      summary: Archive; history stays (F13)
      x-api: { who: owner, ifMatch: goal, out: { 200: Goal } }
  /v1/goals/{goalId}/contributions:
    get:
      operationId: listGoalContributions
      summary: Earmarks; order contributed_on desc, id desc
      x-api: { who: owner, query: [cursor, limit], out: { 200: GoalContributionPage } }
    post:
      operationId: addGoalContribution
      summary: Earmark money; nothing moves and nothing is posted
      x-api: { who: owner, in: GoalContributionCreate, out: { 201: GoalContribution } }

  # ---- reports (F14) -------------------------------------------------------------------
  # Every report takes ReportFilter (fromOn, toOn or monthOn or months, periodKind calendar|pay_cycle,
  # startDay, accountId[], categoryId[], tagId[], currency). Every figure carries drillDown: TransactionFilter.
  /v1/reports/cash-flow:
    get:
      operationId: getCashFlowReport
      summary: Income, spending and net per month or pay-cycle period
      x-api: { who: self, query: [ReportFilter], out: { 200: CashFlowReport } }
  /v1/reports/spending-by-category:
    get:
      operationId: getCategorySpendingReport
      summary: Spending by category with child categories for drill-down
      x-api: { who: self, query: [ReportFilter, parentCategoryId], out: { 200: CategorySpendingReport } }
  /v1/reports/trends:
    get:
      operationId: getTrendReport
      summary: 6- and 12-month trends
      x-api: { who: self, query: [ReportFilter], out: { 200: TrendReport } }
  /v1/reports/top-merchants:
    get:
      operationId: getTopMerchantsReport
      summary: Top merchants by spending
      x-api: { who: self, query: [ReportFilter], out: { 200: TopMerchantsReport } }
  /v1/reports/account-balances:
    get:
      operationId: getAccountBalanceReport
      summary: Account balances over time
      x-api: { who: self, query: [ReportFilter], out: { 200: BalanceSeriesReport } }
  /v1/reports/net-worth:
    get:
      operationId: getNetWorthReport
      summary: Assets minus liabilities, including receivables and payables
      x-api: { who: self, query: [ReportFilter], out: { 200: NetWorthReport } }
  /v1/reports/savings-rate:
    get:
      operationId: getSavingsRateReport
      summary: Savings rate history (only months with income above zero have a rate)
      x-api: { who: self, query: [ReportFilter], out: { 200: SavingsRateReport } }
  /v1/reports/split-bills:
    get:
      operationId: getSplitBillReport
      summary: Money fronted for friends, still owed to you, average days until friends pay back
      x-api: { who: self, query: [ReportFilter], out: { 200: SplitBillReport } }
  /v1/reports/month-to-date:
    get:
      operationId: getMonthToDateReport
      summary: This month so far against the same day range of the previous month
      x-api: { who: self, query: [ReportFilter], out: { 200: MonthToDateReport } }

  # ---- recurring (F15, visible text only) ----------------------------------------------
  /v1/recurring-rules:
    get:
      operationId: listRecurringRules
      summary: Recurring expenses and income with their next due date
      x-api: { who: self, query: [includeArchived], out: { 200: [RecurringRule] } }
    post:
      operationId: createRecurringRule
      summary: Monthly on a day (month-end safe), weekly, yearly or every N days; fixed or variable; reminder offsets
      x-api: { who: self, gap: GAP-011, in: RecurringRuleCreate, out: { 201: RecurringRule } }
  /v1/recurring-rules/{ruleId}:
    get:
      operationId: getRecurringRule
      summary: One rule
      x-api: { who: owner, out: { 200: RecurringRule } }
    patch:
      operationId: updateRecurringRule
      summary: Change the schedule, amount, offsets, or pause
      x-api: { who: owner, ifMatch: recurring_rule, in: RecurringRuleUpdate, out: { 200: RecurringRule } }
  /v1/recurring-rules/{ruleId}/archive:
    post:
      operationId: archiveRecurringRule
      summary: Archive; history stays
      x-api: { who: owner, ifMatch: recurring_rule, out: { 200: RecurringRule } }
  /v1/recurring-occurrences:
    get:
      operationId: listRecurringOccurrences
      summary: Due and upcoming occurrences in a local date range; order due_on asc, id asc
      x-api: { who: self, query: [fromOn, toOn, status, cursor, limit], out: { 200: RecurringOccurrencePage } }
  /v1/recurring-occurrences/{occurrenceId}/record:
    post:
      operationId: recordOccurrence
      summary: Record the payment as a transaction linked to the rule; automatic posting waits for GAP-011
      x-api: { who: owner, gap: GAP-011, in: OccurrenceRecord, out: { 201: TransactionDetail } }
  /v1/recurring-occurrences/{occurrenceId}/skip:
    post:
      operationId: skipOccurrence
      summary: Skip one occurrence
      x-api: { who: owner, gap: GAP-011, out: { 200: RecurringOccurrence } }
  # Circle recurring bills (F7, kind circle_bill) are rejected with feature_disabled until GAP-011 closes.

  # ---- debts (F16 at available depth) ----------------------------------------------------
  /v1/debts:
    get:
      operationId: listPersonalDebts
      summary: Personal utang and piutang outside bills (obligations of kind personal_debt)
      x-api: { who: self, gap: GAP-012, query: [direction, status, cursor, limit], out: { 200: ObligationPage } }
    post:
      operationId: createPersonalDebt
      summary: Lend or borrow with a friend or a named person; posts to the user's ledger only
      x-api: { who: self, gap: GAP-012, in: PersonalDebtCreate, out: { 201: Obligation } }
  /v1/counterparties:
    get:
      operationId: listCounterparties
      summary: People in the user's books (friends, guests, named people) for pickers
      x-api: { who: self, out: { 200: [Counterparty] } }
  # Settling and forgiving a personal debt use the obligation endpoints above.

  # ---- notifications (F17 at available depth) ---------------------------------------------
  /v1/notifications:
    get:
      operationId: listNotifications
      summary: Notification center; order created_at desc, id desc
      x-api: { who: self, query: [unreadOnly, cursor, limit], out: { 200: NotificationPage } }
  /v1/notifications/read:
    post:
      operationId: markNotificationsRead
      summary: Mark given ids, or everything up to a time, as read
      x-api: { who: self, in: ReadNotifications, out: { 204: none } }
  /v1/notifications/{notificationId}:
    get:
      operationId: getNotification
      summary: One item; the app calls this after a push tap (section 4)
      x-api: { who: owner, out: { 200: Notification } }
  /v1/notification-preferences:
    get:
      operationId: getNotificationPreferences
      summary: Push preview privacy, quiet hours and per-category settings
      x-api: { who: self, out: { 200: NotificationPreferences } }
    put:
      operationId: setNotificationPreferences
      summary: Replace preferences; categories and editable quiet hours wait for GAP-013
      x-api: { who: self, gap: GAP-013, in: NotificationPreferences, out: { 200: NotificationPreferences } }
  /v1/web-push-subscriptions:
    post:
      operationId: createWebPushSubscription
      summary: Register a browser subscription after a user gesture (fact ios-09-web-push)
      x-api: { who: self, in: WebPushSubscriptionCreate, out: { 201: WebPushSubscription } }
  /v1/web-push-subscriptions/{subscriptionId}:
    delete:
      operationId: deleteWebPushSubscription
      summary: Unsubscribe this browser
      x-api: { who: owner, out: { 204: none } }

  # ---- search (F18 at available depth) ----------------------------------------------------
  /v1/search:
    get:
      operationId: search
      summary: Search the caller's own transactions and bills over non-encrypted fields (GAP-014 option 2)
      x-api: { who: self, blocked: GAP-014, query: [q, types, cursor, limit], out: { 200: SearchResults } }
  # Import is 2.3.2; CSV export is a data export of kind report_csv below.

  # ---- privacy (F19) ----------------------------------------------------------------------
  /v1/data-exports:
    get:
      operationId: listDataExports
      summary: Export jobs and their status
      x-api: { who: self, out: { 200: [DataExportJob] } }
    post:
      operationId: requestDataExport
      summary: Privacy export (contents GAP-015) or report CSV (fields GAP-014)
      x-api: { who: self, reauth: true, lock: data_export, gap: [GAP-014, GAP-015],
               in: DataExportCreate, out: { 202: DataExportJob } }
  /v1/data-exports/{exportId}:
    get:
      operationId: getDataExport
      summary: One export job
      x-api: { who: owner, out: { 200: DataExportJob } }
  /v1/data-exports/{exportId}/download-url:
    get:
      operationId: getDataExportDownloadUrl
      summary: Short-lived signed URL; the file expires with the job
      x-api: { who: owner, reauth: true, lock: data_export, out: { 200: SignedUrl } }
  /v1/deletion-requests:
    post:
      operationId: requestAccountDeletion
      summary: Delete the account from the app or the web; revokes Apple tokens, hard-deletes, destroys the data key
      x-api: { who: self, reauth: true, gap: GAP-015, in: DeletionRequestCreate, out: { 202: DeletionRequest } }
  /v1/deletion-requests/current:
    get:
      operationId: getCurrentDeletionRequest
      summary: The open deletion request, if any
      x-api: { who: self, out: { 200: DeletionRequest } }
  /v1/deletion-requests/{requestId}/cancel:
    post:
      operationId: cancelAccountDeletion
      summary: Cancel inside the grace period (whether one exists is GAP-015)
      x-api: { who: owner, gap: GAP-015, out: { 200: DeletionRequest } }
  /v1/data-subject-requests:
    get:
      operationId: listDataSubjectRequests
      summary: The user's PDP requests with due times
      x-api: { who: self, out: { 200: [DataSubjectRequest] } }
    post:
      operationId: createDataSubjectRequest
      summary: Access, correction, restriction, objection or other PDP request; 3x24-hour clock where the law sets one
      x-api: { who: self, in: DataSubjectRequestCreate, out: { 201: DataSubjectRequest } }
  # Consent withdrawal is /v1/me/consents/{consentId}/withdraw; Hapus data mentah is /v1/me/raw-data/purge.
```

#### 2.3.7 Guest, analytics and webhooks

```yaml
  # ---- guest (F21 at available depth; ADR-043) -----------------------------------------------
  /v1/guest/bill:
    get:
      operationId: getGuestBill
      summary: This guest's share and breakdown, the recipient, masked methods granted to this bill, handoffs
      security: [ { guestToken: [] } ]
      x-api: { auth: guest, who: guest of this participant, rate: guest, out: { 200: GuestBillView } }
  /v1/guest/bill/payment-methods/{methodId}/reveal:
    post:
      operationId: revealGuestPaymentMethod
      summary: Full details of a method with a live grant for this bill; changed methods need the acknowledged version
      security: [ { guestToken: [] } ]
      x-api: { auth: guest, who: guest of this participant, idem: none, rate: guest,
               in: GuestRevealRequest, out: { 200: PaymentMethodRevealed } }
  /v1/guest/bill/settlements:
    post:
      operationId: markPaidAsGuest
      summary: Tandai sudah bayar for a guest, only if GAP-017 allows guest actions
      security: [ { guestToken: [] } ]
      x-api: { auth: guest, who: guest of this participant, blocked: GAP-017, flag: bills.guest_mark_paid,
               in: GuestSettlementMark, out: { 201: GuestSettlementView } }

  # ---- analytics (§1 metrics, ADR-047) --------------------------------------------------------
  /v1/analytics/events:
    post:
      operationId: ingestAnalyticsEvents
      summary: Catalogued events only; unknown properties dropped, IPs stripped; the sink is GAP-022
      x-api: { auth: optional, idem: none, rate: analytics, gap: GAP-022, in: AnalyticsBatch, out: { 202: none } }

  # ---- webhooks (inbound provider callbacks, 2.5) -----------------------------------------------
  /v1/webhooks/apple/sign-in-notifications:
    post:
      operationId: receiveAppleSignInNotification
      summary: Apple server-to-server notification as a signed JWS; verified before use (fact ios-06-siwa-private-relay)
      security: []
      x-api: { auth: none, idem: none, in: AppleServerNotification, out: { 200: none } }
```

#### 2.3.8 Admin API (F20 at available depth; ADR-051)

Every operation below uses `staffBearer` and the admin host. Access to a user's records needs a `StaffAccessGrant` with a reason and an expiry, and is written to `audit_logs`; no staff role reads financial values by default (ADR-051). What else F20 contains waits for GAP-016.

```yaml
  # ---- admin-staff -------------------------------------------------------------------------------
  /admin/v1/auth/token:
    post:
      operationId: exchangeStaffToken
      summary: Exchange a staff OIDC ID token that asserts MFA (provider unverified; mock OIDC locally)
      security: []
      x-api: { auth: none, idem: none, rate: staff-sign-in, sensitive: true, in: StaffTokenRequest, out: { 200: StaffToken } }
  /admin/v1/me:
    get:
      operationId: getStaffMe
      summary: The signed-in staff member and roles
      x-api: { auth: staff, role: any, out: { 200: StaffAccount } }
  /admin/v1/staff-accounts:
    get:
      operationId: listStaffAccounts
      summary: Staff accounts and roles
      x-api: { auth: staff, role: admin, out: { 200: [StaffAccount] } }
    post:
      operationId: createStaffAccount
      summary: Pre-register a staff member by OIDC subject with roles
      x-api: { auth: staff, role: admin, in: StaffAccountCreate, out: { 201: StaffAccount } }
  /admin/v1/staff-accounts/{staffId}:
    patch:
      operationId: updateStaffAccount
      summary: Change roles or disable
      x-api: { auth: staff, role: admin, in: StaffAccountUpdate, out: { 200: StaffAccount } }
  /admin/v1/feature-flags:
    get:
      operationId: listFeatureFlags
      summary: Read-only overview of flags and kill switches from Unleash; changes happen in Unleash and are audited
      x-api: { auth: staff, role: any, out: { 200: [FeatureFlagView] } }

  # ---- admin-registry (§0.5, F1.1, F5, F11) --------------------------------------------------------
  /admin/v1/capture-sources:
    get:
      operationId: adminListCaptureSources
      summary: Sources with identifiers, templates and verified or unverified status
      x-api: { auth: staff, role: [parser_ops, admin], out: { 200: [CaptureSourceAdmin] } }
    post:
      operationId: adminCreateCaptureSource
      summary: New source in draft; priority stays empty until §17 exists (GAP-010)
      x-api: { auth: staff, role: parser_ops, in: CaptureSourceCreate, out: { 201: CaptureSourceAdmin } }
  /admin/v1/capture-sources/{sourceId}:
    patch:
      operationId: adminUpdateCaptureSource
      summary: Name, channels, status
      x-api: { auth: staff, role: parser_ops, in: CaptureSourceUpdate, out: { 200: CaptureSourceAdmin } }
  /admin/v1/capture-sources/{sourceId}/identifiers:
    post:
      operationId: adminAddSourceIdentifier
      summary: Add an Android package or sender domain; always created unverified
      x-api: { auth: staff, role: parser_ops, in: SourceIdentifierCreate, out: { 201: SourceIdentifier } }
  /admin/v1/source-identifiers/{identifierId}/verify:
    post:
      operationId: adminVerifySourceIdentifier
      summary: Mark verified with evidence (store listing URL, corpus sample id or fact id) and date
      x-api: { auth: staff, role: parser_ops, in: IdentifierVerification, out: { 200: SourceIdentifier } }
  /admin/v1/source-identifiers/{identifierId}/unverify:
    post:
      operationId: adminUnverifySourceIdentifier
      summary: Withdraw verification; the next release drops it
      x-api: { auth: staff, role: parser_ops, out: { 200: SourceIdentifier } }
  /admin/v1/parser-templates:
    get:
      operationId: adminListParserTemplates
      summary: Templates by source and channel with corpus results and rollout flag
      x-api: { auth: staff, role: [parser_ops, admin], query: [sourceId, status], out: { 200: [ParserTemplate] } }
    post:
      operationId: adminCreateParserTemplate
      summary: New draft template body, validated against the template schema (ADR-026)
      x-api: { auth: staff, role: parser_ops, in: ParserTemplateCreate, out: { 201: ParserTemplate } }
  /admin/v1/parser-templates/{templateId}:
    get:
      operationId: adminGetParserTemplate
      summary: One template version
      x-api: { auth: staff, role: [parser_ops, admin], out: { 200: ParserTemplate } }
  /admin/v1/parser-templates/{templateId}/corpus-report:
    put:
      operationId: adminAttachCorpusReport
      summary: Attach the pnpm conformance report for this template version
      x-api: { auth: staff, role: parser_ops, in: CorpusReport, out: { 200: ParserTemplate } }
  /admin/v1/parser-templates/{templateId}/approve:
    post:
      operationId: adminApproveParserTemplate
      summary: Approve only with identical TS and Kotlin output and 99% accuracy on real samples; never synthetic-only
      x-api: { auth: staff, role: parser_ops, out: { 200: ParserTemplate } }
  /admin/v1/parser-templates/{templateId}/retire:
    post:
      operationId: adminRetireParserTemplate
      summary: Retire a template version
      x-api: { auth: staff, role: parser_ops, out: { 200: ParserTemplate } }
  /admin/v1/registry-releases:
    get:
      operationId: adminListRegistryReleases
      summary: Published releases
      x-api: { auth: staff, role: [parser_ops, admin], out: { 200: [RegistryRelease] } }
    post:
      operationId: adminPublishRegistryRelease
      summary: Bundle verified identifiers and approved templates and sign with the KMS key (ADR-025)
      x-api: { auth: staff, role: parser_ops, out: { 201: RegistryRelease } }
  /admin/v1/template-samples:
    get:
      operationId: adminListTemplateSamples
      summary: Donated samples awaiting redaction review (metadata only)
      x-api: { auth: staff, role: parser_ops, query: [reviewStatus, cursor, limit], out: { 200: TemplateSampleAdminPage } }
  /admin/v1/template-samples/{sampleId}:
    get:
      operationId: adminGetTemplateSample
      summary: Redacted text of one sample; needs a reason and is audited
      x-api: { auth: staff, role: parser_ops, query: [reason], out: { 200: TemplateSampleAdminView } }
  /admin/v1/template-samples/{sampleId}/review:
    post:
      operationId: adminReviewTemplateSample
      summary: Approve into the corpus with a corpus sample id, or reject
      x-api: { auth: staff, role: parser_ops, in: SampleReview, out: { 200: TemplateSampleAdminView } }
  /admin/v1/bank-registry-entries:
    get:
      operationId: adminListBankRegistry
      summary: Registry rows with per-field sources and verification dates (ADR-040)
      x-api: { auth: staff, role: [parser_ops, admin], out: { 200: [BankRegistryEntryAdmin] } }
    post:
      operationId: adminCreateBankRegistryEntry
      summary: Add a bank or e-wallet as unverified
      x-api: { auth: staff, role: parser_ops, in: BankRegistryEntryWrite, out: { 201: BankRegistryEntryAdmin } }
  /admin/v1/bank-registry-entries/{entryId}:
    patch:
      operationId: adminUpdateBankRegistryEntry
      summary: Names, aliases, codes with source and verified date, verification status
      x-api: { auth: staff, role: parser_ops, in: BankRegistryEntryWrite, out: { 200: BankRegistryEntryAdmin } }
  /admin/v1/oem-guides:
    get:
      operationId: adminListOemGuides
      summary: Guides by brand, OS and locale with device-verified flag
      x-api: { auth: staff, role: [parser_ops, admin], out: { 200: [OemGuide] } }
    post:
      operationId: adminCreateOemGuide
      summary: New draft guide
      x-api: { auth: staff, role: parser_ops, in: OemGuideWrite, out: { 201: OemGuide } }
  /admin/v1/oem-guides/{guideId}:
    patch:
      operationId: adminUpdateOemGuide
      summary: Edit or publish a guide
      x-api: { auth: staff, role: parser_ops, ifMatch: oem_setup_guide, in: OemGuideWrite, out: { 200: OemGuide } }
  /admin/v1/merchants:
    get:
      operationId: adminListMerchants
      summary: Global merchant directory
      x-api: { auth: staff, role: [parser_ops, admin], query: [q, cursor, limit], out: { 200: MerchantPage } }
    post:
      operationId: adminCreateMerchant
      summary: Add a normalized merchant with aliases (directory source is GAP-007)
      x-api: { auth: staff, role: parser_ops, gap: GAP-007, in: MerchantWrite, out: { 201: Merchant } }
  /admin/v1/merchants/{merchantId}:
    patch:
      operationId: adminUpdateMerchant
      summary: Name, aliases, default category, status
      x-api: { auth: staff, role: parser_ops, in: MerchantWrite, out: { 200: Merchant } }
  /admin/v1/category-rules:
    get:
      operationId: adminListGlobalCategoryRules
      summary: Global rules; they never match personal names (F11)
      x-api: { auth: staff, role: [parser_ops, admin], out: { 200: [CategoryRule] } }
    post:
      operationId: adminCreateGlobalCategoryRule
      summary: New global rule by category code
      x-api: { auth: staff, role: parser_ops, in: CategoryRuleCreate, out: { 201: CategoryRule } }
  /admin/v1/category-rules/{ruleId}:
    patch:
      operationId: adminUpdateGlobalCategoryRule
      summary: Change or disable a global rule
      x-api: { auth: staff, role: parser_ops, ifMatch: category_rule, in: CategoryRuleUpdate, out: { 200: CategoryRule } }

  # ---- admin-compliance (fact LEG-01, fact LEG-05) -----------------------------------------------
  /admin/v1/data-subject-requests:
    get:
      operationId: adminListDataSubjectRequests
      summary: PDP request queue with 3x24-hour timers; order due_at asc
      x-api: { auth: staff, role: compliance, query: [status, cursor, limit], out: { 200: DataSubjectRequestAdminPage } }
    post:
      operationId: adminCreateDataSubjectRequest
      summary: Record a request that arrived by email or another channel
      x-api: { auth: staff, role: compliance, in: DataSubjectRequestIntake, out: { 201: DataSubjectRequestAdmin } }
  /admin/v1/data-subject-requests/{requestId}:
    get:
      operationId: adminGetDataSubjectRequest
      summary: One request with notes
      x-api: { auth: staff, role: compliance, out: { 200: DataSubjectRequestAdmin } }
    patch:
      operationId: adminUpdateDataSubjectRequest
      summary: Assign, change status, add notes
      x-api: { auth: staff, role: compliance, in: DataSubjectRequestUpdate, out: { 200: DataSubjectRequestAdmin } }
  /admin/v1/deletion-requests:
    get:
      operationId: adminListDeletionRequests
      summary: Account deletion status (user id and step flags only)
      x-api: { auth: staff, role: [compliance, support], query: [status, cursor, limit], out: { 200: DeletionRequestAdminPage } }
  /admin/v1/abuse-reports:
    get:
      operationId: adminListAbuseReports
      summary: Takedown queue; authority requests due in 24 hours, or 4 hours when urgent; order due_at asc
      x-api: { auth: staff, role: [support, compliance], query: [status, origin, priority, cursor, limit],
               out: { 200: AbuseReportAdminPage } }
    post:
      operationId: adminCreateAuthorityRequest
      summary: Record an authority takedown request with its deadline
      x-api: { auth: staff, role: compliance, in: AuthorityRequestIntake, out: { 201: AbuseReportAdmin } }
  /admin/v1/abuse-reports/{reportId}:
    get:
      operationId: adminGetAbuseReport
      summary: Report with the reported content; needs a reason and is audited
      x-api: { auth: staff, role: [support, compliance], query: [reason], out: { 200: AbuseReportAdmin } }
  /admin/v1/abuse-reports/{reportId}/assign:
    post:
      operationId: adminAssignAbuseReport
      summary: Take or assign the report
      x-api: { auth: staff, role: [support, compliance], in: AssignRequest, out: { 200: AbuseReportAdmin } }
  /admin/v1/abuse-reports/{reportId}/resolve:
    post:
      operationId: adminResolveAbuseReport
      summary: Dismiss, take down the content, or suspend the user
      x-api: { auth: staff, role: [support, compliance], in: AbuseResolution, out: { 200: AbuseReportAdmin } }
  /admin/v1/audit-logs:
    get:
      operationId: adminListAuditLogs
      summary: Security and staff-access audit; ids and enums only
      x-api: { auth: staff, role: [compliance, admin], query: [subjectUserId, actorId, action, fromAt, toAt, cursor, limit],
               out: { 200: AuditLogPage } }
  /admin/v1/aggregate-verification-runs:
    get:
      operationId: adminListAggregateRuns
      summary: Nightly aggregate-versus-ledger results (ids only, never amounts)
      x-api: { auth: staff, role: admin, query: [status, cursor, limit], out: { 200: AggregateRunPage } }

  # ---- admin-support (GAP-016) -------------------------------------------------------------------
  /admin/v1/staff-access-grants:
    post:
      operationId: adminRequestUserAccess
      summary: Time-limited access to one user's support view, with a reason, written to audit_logs
      x-api: { auth: staff, role: support, in: StaffAccessGrantCreate, out: { 201: StaffAccessGrant } }
  /admin/v1/users/{userId}/support-view:
    get:
      operationId: adminGetSupportView
      summary: Account status, devices, capture channel health, deletion state; no financial values
      x-api: { auth: staff, role: support, gap: GAP-016, who: holder of a live access grant, out: { 200: SupportView } }
```

#### 2.3.9 Realtime events in the document

ADR-015 documents realtime payloads as OpenAPI 3.1 webhooks-style entries. They all share one schema; the catalogue and rules are in section 3.

```yaml
webhooks:
  # Socket.IO namespace /v1; every event name below maps to { post: { requestBody: RealtimeHint } }
  bill.updated: {}
  obligation.updated: {}
  settlement.updated: {}
  circle.updated: {}
  circle_member.updated: {}
  circle_challenge.updated: {}
  message.created: {}
  message.updated: {}
  thread.updated: {}
  friendship.updated: {}
  capture_candidate.updated: {}
  receipt_extraction.updated: {}
  import_job.updated: {}
  data_export_job.updated: {}
  notification.created: {}
  payment_method.updated: {}
  device.updated: {}
  sync.changed: {}
```

### 2.4 Component schemas (outline)

Key schemas in outline form: each value lists `field type` pairs. `name?` is optional, `T|null` nullable, `T[]` an array, `a|b` an enum with the data model's values, and `(...)` an inline object. Scalars are `uuid`, `instant` (RFC 3339 UTC with milliseconds and `Z`), `date` (`YYYY-MM-DD`), `int`, `bool`, `string` and `digits` (`^[0-9]+$`). Every schema whose name ends in `Page` is `{ data: Item[], nextCursor: string|null }` of the schema it lists. The emitted document derives full JSON Schema from the zod schemas in `packages/validation`.

```yaml
components:
  schemas:
    # ---- shared ----------------------------------------------------------------------------
    Money: amountMinor string matching ^-?[0-9]{1,18}$, currency string of 3 upper-case letters (1.10)
    Problem: type string (URI), title string, status int, code string, detail string, traceId string,
      errors? ProblemItem[], currentVersion? int, currentStatus? string, lockedUntil? instant,
      reauthMethods? (pin|biometric)[], limit? string, attemptsRemaining? int, resourceId? uuid
    ProblemItem: path string (JSON Pointer), code string, message string
    SignedUrl: url string, expiresAt instant
    UploadTarget: url string, method PUT, headers map of string, expiresAt instant
    AttachmentRef: id uuid, contentType string, width? int, height? int
    PublicProfile: userId uuid, displayName string, username string, avatar? AttachmentRef,
      relationship none|friend|request_sent|request_received
    PartyRef: userId? uuid, participantId? uuid, counterpartyId? uuid, displayName string
    AccountRef: id uuid, name string, subtype LedgerSubtype
    CategoryRef: id uuid, code? string, name string, icon string, color string
    BulkIdsRequest: ids uuid[] (at most 200)
    BulkResult: results (id uuid, status ok|error, errorCode? string)[]
    RealtimeHint: type string (the event name), entityId uuid, version int|null (section 3)
    # Pages of a single item schema
    AbuseReportAdminPage: Page of AbuseReportAdmin
    BillSummaryPage: Page of BillSummary
    CaptureCandidatePage: Page of CaptureCandidate
    CaptureEventPage: Page of CaptureEvent
    DataSubjectRequestAdminPage: Page of DataSubjectRequestAdmin
    FriendPage: Page of PublicProfile
    GoalContributionPage: Page of GoalContribution
    ImportJobPage: Page of ImportJob
    ImportRowPage: Page of ImportRow
    MerchantPage: Page of Merchant
    MessagePage: Page of Message
    NotificationPage: Page of Notification
    ObligationPage: Page of Obligation
    RecapPage: Page of MonthlyRecap without screens
    RecurringOccurrencePage: Page of RecurringOccurrence
    TemplateSampleAdminPage: Page of TemplateSampleAdminView without redactedText
    ThreadPage: Page of Thread

    # ---- auth, me, devices, consents -----------------------------------------------------------
    DeviceInfo: installationId uuid, platform ios|android|web, appVersion string, osVersion string, isListenerSupported? bool
    IntegrityEvidence: kind play_integrity|app_attest, challengeId uuid, token string
    OtpStartRequest: purpose sign_in|link_identity|change_phone|change_email, channel whatsapp|sms|email,
      destination string (E.164 phone, +62 by default, or email), device DeviceInfo, integrity? IntegrityEvidence
    OtpResendRequest: channel? whatsapp|sms
    OtpChallenge: challengeId uuid, channel string, destinationMasked string, expiresAt instant, nextResendAt instant,
      attemptsRemaining int
    OtpVerifyRequest: code string of 6 digits, device DeviceInfo
    GoogleSignInRequest: idToken string, device DeviceInfo
    AppleSignInRequest: identityToken string, authorizationCode string, nonce string, fullName? string, device DeviceInfo
    RefreshRequest: refreshToken? string (mobile only; the web sends the cookie), installationId uuid
    TokenPair: accessToken string, accessTokenExpiresAt instant, refreshToken? string (never in web responses),
      sessionId uuid, deviceId uuid
    SignInResult: tokens TokenPair, me Me, isNewUser bool, deviceTrustState trusted|pending_approval
    IntegrityChallenge: challengeId uuid, nonce string (base64url), expiresAt instant
    ReauthChallenge: challengeId uuid, nonce string (base64url), expiresAt instant
    ReauthRequest: method pin with pin (6 digits), or method biometric with challengeId uuid, deviceId uuid and
      signature string (base64url HMAC-SHA256 of the nonce under the step-up secret)
    ReauthGrant: method pin|biometric, expiresAt instant
    Me: user (id uuid, status active|suspended|deletion_scheduled, createdAt instant), profile Profile,
      identities AuthIdentityView[], hasPin bool, onboarding OnboardingState, activeLocks SecurityLock[],
      reauthExpiresAt? instant, currentDevice DeviceView
    Profile: displayName string, username string, avatar? AttachmentRef, locale id|en,
      timezone Asia/Jakarta|Asia/Makassar|Asia/Jayapura, findByUsername bool, findByPhone bool,
      circleAddPolicy friends_only|nobody, insightsAudience nobody|friends|circles, isPrivacyMode bool, version int
    ProfileUpdate: any Profile field except version, avatarAttachmentId? uuid, dateOfBirth? date (only if GAP-034 chooses it)
    UsernameAvailability: username string, isAvailable bool, reason? taken|reserved|invalid
    OnboardingState: steps (step language|sign_in|profile|app_lock|goal|accounts|capture_setup|notifications|contacts_or_circle,
      status pending|done|skipped)[], goalChoice? auto_capture|split_bill|both
    PinSetRequest: pin string of 6 digits
    AuthIdentityView: id uuid, provider phone|email|google|apple, masked string, isPrivateRelay bool, verifiedAt instant
    LinkIdentityRequest: provider phone or email with otpChallengeId uuid and code, or provider google with idToken,
      or provider apple with identityToken, authorizationCode and nonce
    ContactChangeRequest: otpChallengeId uuid, code string of 6 digits
    SecurityLock: reason phone_changed|email_changed, scopes (payment_methods|data_export)[], endsAt instant
    HomeSummary: obligations ObligationSummary, pendingReviewCount int,
      captureWarnings (channel string, deviceId? uuid, listenerStatus string)[]
    DeviceView: id uuid, platform ios|android|web, appVersion string, osVersion string,
      trustState trusted|pending_approval|revoked, lastSeenAt instant, isCurrent bool, hasBiometricStepUp bool,
      isListenerSupported? bool
    PushTokenRegistration: provider fcm|apns, token string
    StepUpSecret: deviceId uuid, secret string (base64url, 32 bytes, returned once)
    CaptureCredential: token string, expiresAt instant, scope captures.batch
    ListenerHealthReport: status bound|unbound|access_revoked|unsupported_low_ram|unknown, lastCapturedAt? instant,
      reportedAt instant
    ConsentGrant: purpose notification_capture|ai_fallback|sample_donation|contact_discovery|analytics,
      version string, surface string, deviceId? uuid
    ConsentRecord: id uuid, purpose string, version string, grantedAt instant, withdrawnAt? instant

    # ---- config and reference data ---------------------------------------------------------------
    ClientConfig: flags map of bool (1.12), signInMethods string[], handoffProviders HandoffProvider[],
      limits (billMaxItems int, billMaxParticipants int, qrisMaxPerTransaction Money, messageEditWindowSeconds int,
      reauthWindowSeconds int, rawRetentionDays int), registryReleaseNo int, webPushVapidPublicKey string
    HandoffProvider: provider flip_level1|bank_transfer|ewallet|qris_image|cash, isEnabled bool,
      android? (packageName? string, fallbackUrl? string), ios? (url? string)
    RegistryReleaseBundle: releaseNo int, signingKeyId string, signature string (base64),
      bundle string (base64 of the exact signed bytes), publishedAt instant
    BankRegistryEntry: id uuid, kind bank|ewallet, name string, shortName? string, aliases string[], biCode? string,
      monogram string, verificationStatus unverified|verified, accountNumberRule? object
    OemGuide: id uuid, brand string, osFamily string, minOsVersion? string, maxOsVersion? string, locale id|en,
      content object (steps with image keys), isDeviceVerified bool, status draft|published, version int
    Merchant: id uuid, normalizedName string, defaultCategoryCode? string

    # ---- sync and attachments ----------------------------------------------------------------------
    SyncChangesPage: changes (seq digits, entityType string, entityId uuid, op upsert|delete, version? int,
      entity? the same DTO the REST endpoint returns)[], nextCursor digits, hasMore bool, fullResyncRequired bool
    AttachmentCreate: id uuid, purpose avatar|circle_photo|receipt_image|transaction_photo|settlement_proof|message_image|qris_image|goal_photo,
      contentType string, sizeBytes int, sha256 string (hex)
    AttachmentUpload: attachment Attachment, upload UploadTarget, duplicateOf? uuid[] (receipts with the same image hash, F3)
    Attachment: id uuid, purpose string, contentType string, sizeBytes int, status pending_upload|ready|deleted,
      width? int, height? int
    TextExtraction: status queued|processing|succeeded|failed, amount? Money, occurredAt? instant, reference? string,
      fieldConfidenceBps map of int

    # ---- capture and imports ---------------------------------------------------------------------------
    CandidateInput: direction? outflow|inflow, amount? Money, occurredAt? instant, accountHint? string,
      counterpartyName? string, merchantRaw? string, channelType? transfer|qris|virtual_account|debit_card|ewallet|fee,
      reference? string, balanceAfter? Money, fee? Money, fieldConfidenceBps map of int
    CaptureBatchRequest: items CaptureBatchItem[] (at most 100)
    CaptureBatchItem: clientCaptureId uuid, sourcePackage string (allowlisted), postedAt instant, templateId? string,
      templateSemver? string, isRedactedInput bool, candidate? CandidateInput (absent for an unparsed notification)
    CaptureBatchResult: results (clientCaptureId uuid, status accepted|duplicate|rejected, captureEventId? uuid,
      candidateId? uuid, errorCode? string)[]
    CaptureCreate: clientCaptureId uuid, channel ios_share|android_share|web_upload|shortcut, text? string (at most 4 KB),
      parsedOnDevice? (candidate CandidateInput, templateId string, templateSemver string),
      image? (contentType string, sizeBytes int, sha256 string)
    CaptureCreated: captureEvent CaptureEvent, upload? UploadTarget
    CaptureEvent: id uuid, channel string, source? (sourceCode string, displayName string), receivedAt instant,
      status received|parsed|unparsed|failed, parserKind? string, templateId? string, templateSemver? string,
      isAuthVerified? bool, rawAvailableUntil? instant, rawPurgedAt? instant
    CaptureRaw: captureEventId uuid, text string, availableUntil instant
    AiFallbackRequest: consentRecordId uuid, redactedText string (at most 4 KB)
    CaptureCandidate: id uuid, captureEventId uuid, status pending_review|confirmed|ignored|merged|linked,
      the CandidateInput fields, dayOn? date, account? AccountRef, merchant? Merchant,
      provenance (field string, source string)[], isRedactedInput bool, isUnverified bool,
      predictedCategory? CategoryRef, predictionConfidenceBps? int,
      suggestion? (kind transfer_pair|bill_payment|settlement_receipt|posted_entry, id uuid),
      needs (account_mapping|category|amount|direction)[], journalEntryId? uuid
    CandidateConfirmRequest: edits? CandidateInput, ledgerAccountId? uuid, categoryId? uuid, isTransfer? bool,
      transferAccountId? uuid, tagIds? uuid[], description? string, rememberAccountMapping? bool
    CandidateConfirmResult: candidate CaptureCandidate, transaction TransactionDetail,
      ruleOffers (kind always_categorize|apply_to_similar, merchantId? uuid, categoryId? uuid, similarCount? int)[]
    CandidateMergeRequest: intoCandidateId uuid
    CandidateLinkRequest: exactly one of journalEntryId uuid, billId uuid or settlementId uuid
    CaptureChannelState: channel string, deviceId? uuid, isPaused bool, lastCapturedAt? instant, listenerStatus? string,
      sources (sourceCode string, displayName string)[], rawRetentionDays int
    CaptureChannelUpdate: isPaused bool, deviceId? uuid
    RawPurgeAccepted: acceptedAt instant
    InboundAddress: address string, status active|rotated, createdAt instant
    ForwardingConfirmation: code? string, link? string, detectedAt instant, expiresAt instant
    AccountMapping: id uuid, sourceCode string, accountHint string, ledgerAccountId uuid
    AccountMappingUpsert: sourceCode string, accountHint string, ledgerAccountId uuid
    AutoConfirmRule: id uuid, sourceCode string, direction outflow|inflow, maxAmount Money, isEnabled bool
    AutoConfirmRuleCreate: id uuid, sourceCode string, direction outflow|inflow, maxAmount Money (whole rupiah)
    AutoConfirmRuleUpdate: maxAmount? Money, isEnabled? bool
    TemplateSampleCreate: consentRecordId uuid, sourceCode? string, channel string, redactedText string (at most 4 KB)
    TemplateSample: id uuid, channel string, reviewStatus pending|approved|rejected, withdrawnAt? instant
    ImportCreate: id uuid, ledgerAccountId uuid, format pdf|csv, sizeBytes int, sha256 string (of the file as uploaded;
      a protected PDF is decrypted on the device first, 2.3.2)
    ImportCreated: importJob ImportJob, upload UploadTarget
    ImportJob: id uuid, ledgerAccountId uuid, format pdf|csv,
      status uploaded|parsing|preview_ready|committed|cancelled|failed, rowCount? int, matchedCount? int,
      newCount? int, ambiguousCount? int, errorCode? string
    ImportRow: id uuid, dayOn date, direction outflow|inflow, amount Money, description string, reference? string,
      balanceAfter? Money, reconciliation match|gap|ambiguous, matchedTransactionId? uuid, possibleMatches? uuid[],
      resolution? use_match|create|skip
    ImportRowResolution: resolution use_match|create|skip, matchedTransactionId? uuid

    # ---- accounts, transactions, categories ----------------------------------------------------------
    LedgerSubtype: bank|ewallet|cash|credit_card|paylater|emoney_card|investment|loan (user-facing subtypes, ADR-009)
    Account: id uuid, type asset|liability, subtype LedgerSubtype, name string, currency string,
      bank? BankRegistryEntry, accountHint? string, balance Money, creditLimit? Money, statementDay? int, dueDay? int,
      sortOrder int, isArchived bool, version int,
      balanceCheck? (status match|mismatch, difference Money, captureEventId uuid, checkedAt instant)
    AccountCreate: id uuid, subtype LedgerSubtype, name string, currency string, bankRegistryEntryId? uuid,
      accountHint? string, openingBalance? Money, openingBalanceOn? date, creditLimit? Money, statementDay? int, dueDay? int
    AccountUpdate: name? string, accountHint? string, creditLimit? Money, statementDay? int, dueDay? int, sortOrder? int
    BalanceAdjustmentCreate: actualBalance Money, captureCandidateId? uuid
    TransactionType: expense|income|transfer|refund|balance_adjustment|opening_balance|bill_share|settlement|debt
    TransactionFilter: accountId uuid[], categoryId uuid[], type TransactionType[], source string[], tagId uuid[],
      merchantId? uuid, amountMinMinor? digits, amountMaxMinor? digits, fromOn? date, toOn? date,
      status? posted|pending_review, billId? uuid, q? string (GAP-014)
    Transaction: id uuid, type TransactionType, status pending_review|posted|void, source string, occurredAt instant,
      dayOn date, description string, amount Money, account AccountRef, counterAccount? AccountRef,
      category? CategoryRef, merchant? Merchant, tags Tag[], badges (split_bill|refund|pending_review|adjusted)[],
      links (billId? uuid, settlementId? uuid, obligationId? uuid, recurringRuleId? uuid, refundOfEntryId? uuid)
    TransactionDetail: the Transaction fields, note? string, attachment? AttachmentRef,
      lines (account AccountRef, amount Money signed, debit positive)[],
      provenance (captureEventId uuid, channel string, sourceDisplayName string, receivedAt instant, linkKind string)[],
      history (entryId uuid, kind standard|reversal|adjustment|reclassification, createdAt instant)[]
    TransactionPage: data Transaction[], nextCursor string|null, dayTotals (dayOn date, outflow Money, inflow Money)[]
    TransactionCreate: id uuid, type expense|income|transfer, amount Money (whole rupiah), accountId uuid,
      toAccountId? uuid, fee? Money, categoryId? uuid, occurredAt instant, description? string, merchantName? string,
      note? string, tagIds? uuid[], attachmentId? uuid
    TransactionEdit: amount? Money, accountId? uuid, categoryId? uuid, occurredAt? instant, description? string,
      merchantName? string, note? string, tagIds? uuid[], attachmentId? uuid
    RefundCreate: id uuid, amount Money, accountId uuid, occurredAt instant
    SimilarTransactions: count int, entryIds uuid[] (at most 200)
    BulkEditRequest: entryIds uuid[] (at most 200), categoryId? uuid, addTagIds? uuid[], removeTagIds? uuid[]
    Category: id uuid, code? string, kind expense|income|system, parentId? uuid, name string, icon string, color string,
      sortOrder int, isArchived bool, version int
    CategoryCreate: id uuid, kind expense|income, parentId? uuid, name string, icon string, color string
    CategoryUpdate: parentId? uuid, name? string, icon? string, color? string, sortOrder? int
    RuleConditions: merchantId? uuid, descriptionContains? string, sourceCode? string, ledgerAccountId? uuid,
      direction? outflow|inflow, amountMin? Money, amountMax? Money, counterpartyName? string (user scope only, F11)
    CategoryRule: id uuid, scope user|global, priority int, conditions RuleConditions,
      outcome (categoryId uuid, or categoryCode string for global rules, or tagIds uuid[], or isTransfer true),
      isEnabled bool, version int
    CategoryRuleCreate: id uuid, conditions RuleConditions, outcome as in CategoryRule, priority? int, createdFromEntryId? uuid
    CategoryRuleUpdate: conditions? RuleConditions, outcome?, priority? int, isEnabled? bool
    CategoryPredictionRequest: merchantName? string, description? string, amount? Money, direction outflow|inflow,
      accountId? uuid
    CategoryPrediction: category? CategoryRef, source user_rule|history|directory|classifier|fallback, confidenceBps int
    Tag: id uuid, name string
    TagCreate: name string

    # ---- friends, messaging, insights ------------------------------------------------------------------
    ContactMatchRequest: phoneNumbers string[] (E.164, at most 20)
    ContactMatchResult: matches (index int, user PublicProfile)[]
    FriendRequest: id uuid, requester PublicProfile, addressee PublicProfile, status pending, createdAt instant
    FriendRequestCreate: addresseeUserId uuid
    Block: blockedUser PublicProfile, createdAt instant
    BlockCreate: userId uuid
    AbuseReportCreate: targetType user|message|circle|insight_card|bill, targetId uuid, reason string (catalog),
      detail? string
    AbuseReportReceipt: id uuid, status open
    Thread: id uuid, kind direct|circle, circleId? uuid, otherUser? PublicProfile, lastMessageAt? instant,
      unreadCount int, mutedUntil? instant
    DirectThreadRequest: userId uuid
    ThreadSettingsUpdate: mutedUntil instant|null
    ReadMarker: lastReadMessageId uuid
    Message: id uuid, threadId uuid, sender? PublicProfile, type text|image|bill_card|payment_request|insight_card|system,
      body? string, attachment? AttachmentRef, billId? uuid, obligationId? uuid, insightCardId? uuid,
      systemEvent? (code string, ids uuid[]), replyToMessageId? uuid, reactions (emoji string, count int, isMine bool)[],
      editedAt? instant, deletedAt? instant, createdAt instant
    MessageCreate: clientMessageId uuid, type text|image|bill_card|payment_request|insight_card, body? string,
      attachmentId? uuid, billId? uuid, obligationId? uuid, insightCardId? uuid, replyToMessageId? uuid
    MessageEdit: body string
    MonthlyInsights: monthOn date, income Money, spending Money, netSaved Money,
      savingsRateBps? int (only when income is above zero), spendingChange (amount Money, pctBps int|null),
      monthToDate (throughDay int, current Money, previous Money, pctBps int|null),
      biggestCategoryChanges (category CategoryRef, change Money, pctBps int|null)[], refunds Money,
      budgetAdherence (onTrack int, over int), goalProgress (goalId uuid, pctBps int)[], streaks object,
      drillDown TransactionFilter
    InsightCardCreate: id uuid, source monthly_insight|goal_milestone, monthOn? date, goalId? uuid,
      metrics string[] (catalog), showAmounts bool (default false), shareToThreadId? uuid
    InsightCard: id uuid, owner PublicProfile, source string, periodMonthOn? date,
      metrics (percentages object, trends object, amounts? object only when showAmounts), showAmounts bool,
      createdAt instant, deletedAt? instant
    InsightCardPreview: the InsightCard fields without id and times
    MonthlyRecap: monthOn date, screens object[] (figures frozen at generation), generatedAt instant, viewedAt? instant
    CircleChallenge: id uuid, circleId uuid, metric spending_change_pct, startsOn date, endsOn date,
      status active|ended|cancelled, members (user PublicProfile, joinedAt instant, leftAt? instant, scoreBps? int)[]
    ChallengeCreate: id uuid, metric spending_change_pct, startsOn date, endsOn date

    # ---- circles --------------------------------------------------------------------------------------
    CircleSettings: defaultSplitMode by_item|equal|custom_amount|percentage,
      roundingUnitMinor digits (100|10000|50000|100000), billCreationPolicy all_members|admins_only,
      isSelfClaimDefault bool, reminderScheduleDays int[], isSimplifyDebtsEnabled bool
    Circle: id uuid, name string, emoji? string, photo? AttachmentRef, type friends|trip|household|office|other,
      settings CircleSettings, myRole owner|admin|member, memberCount int, isArchived bool, version int
    CircleDetail: the Circle fields, members CircleMember[] (first page), openBillCount int
    CircleCreate: id uuid, name string, emoji? string, photoAttachmentId? uuid, type string, settings CircleSettings
    CircleUpdate: name? string, emoji? string, photoAttachmentId? uuid, type? string, settings? CircleSettings
    CircleMember: user PublicProfile|null, role owner|admin|member, status active|pending_approval|rejected|left|removed,
      joinedAt? instant, leftAt? instant
    CircleMemberAdd: userId uuid
    MemberRoleChange: role admin|member
    OwnershipTransfer: userId uuid
    CircleInviteCreate: id uuid, expiresAt? instant, maxUses int, requiresApproval bool
    CircleInvite: id uuid, expiresAt instant, maxUses int, useCount int, requiresApproval bool, revokedAt? instant
    CircleInviteCreated: invite CircleInvite, token string (returned once), link string (format per ADR-042, domain GAP-044)
    InviteTokenRequest: token string
    CircleInvitePreview: circleName string, emoji? string, type string, memberCount int, requiresApproval bool
    CircleStats: monthOn date, spentTogether Money, topPlaces (merchantName string, visits int)[]
    ActivityPage: data (kind bill|settlement|message, id uuid, occurredAt instant)[], nextCursor string|null
    CircleBalances: currency string, nets (member PublicProfile, net Money, direction owed|owes|settled, hasLeft bool)[],
      owes (debtor PublicProfile, creditor PublicProfile, amount Money, obligationIds uuid[])[]
    SimplificationPreview: currency string, previewHash string,
      before (debtor PublicProfile, creditor PublicProfile, amount Money)[],
      after (debtor PublicProfile, creditor PublicProfile, amount Money)[], nets (member PublicProfile, net Money)[]
    SimplificationApply: currency string, previewHash string
    DebtSimplification: id uuid, circleId uuid, currency string, appliedBy PublicProfile, beforeCount int,
      afterCount int, createdAt instant
    SettleAllPlan: currency string, transfers (creditor PublicProfile, amount Money, obligationIds uuid[])[]

    # ---- bills ---------------------------------------------------------------------------------------
    BillRole: creator|payer|participant
    BillSummary: id uuid, title string, circleId? uuid, status draft|published|settling|settled|void, currency string,
      total Money, occurredAt instant, viewerRoles BillRole[], myShare? Money, myObligationStatus? string, version int
    BillDetail: id uuid, version int, status string, title string, circleId? uuid, merchantName? string,
      categoryCode string, occurredAt instant, dueOn? date, currency string, splitMode string, isSelfClaim bool,
      isRemainderSplitEqually bool, roundingUnitMinor digits, printedTotal? Money, computedTotal Money,
      reconciliation (status matches|difference|no_printed_total, difference? Money, isAccepted bool),
      viewerRoles BillRole[], items BillItem[], charges BillCharge[], discounts BillDiscount[],
      participants BillParticipant[], payers BillPayer[], shares BillShare[], obligations Obligation[],
      receivingMethods PaymentMethodMasked[] (only methods granted to this viewer's context),
      receiptImages AttachmentRef[], warnings (code possible_duplicate, billId uuid)[], publishedVersionNo int,
      publishedAt? instant, settledAt? instant, closedAt? instant
    BillItem: id uuid, position int, name string, qtyMilli int, unitPrice Money, lineDiscount Money, lineTotal Money,
      isTaxInclusive bool, sourceBbox? (attachmentId uuid, page int, x, y, w and h from 0 to 1),
      assignments (participantId uuid, weight int)[]
    BillCharge: id uuid, position int, kind service|tax_pb1|tax_ppn|packaging|delivery|tip|other, label? string,
      rateBps? int, amount? Money, base subtotal|subtotal_plus_service, computedAmount Money, isFlaggedForReview bool
    BillDiscount: id uuid, scope bill|item, billItemId? uuid, label? string, rateBps? int, amount? Money,
      computedAmount Money
    BillParticipant: id uuid, position int, user? PublicProfile, guestName? string, hasGuestPhone bool,
      customAmount? Money, percentageBps? int, status active|declined|left
    BillPayer: participantId uuid, amountPaid Money, payingAccountId? uuid (only in the payer's own view)
    BillShare: participantId uuid, itemsSubtotal Money, discounts Money, charges Money, roundingAdjustment Money,
      roundingDirection none|up|down, total Money,
      breakdown (items (itemId uuid, amount Money)[], charges (chargeId uuid, amount Money)[],
      discounts (discountId uuid, amount Money)[]) for kenapa segini
    BillCreate: id uuid, circleId? uuid, title string, occurredAt instant, currency string, merchantName? string,
      categoryCode string, splitMode? string, isSelfClaim? bool, roundingUnitMinor? digits,
      sourceJournalEntryId? uuid, receiptExtractionId? uuid
    BillContent: title, merchantName?, categoryCode, occurredAt, dueOn?, splitMode, isSelfClaim, isRemainderSplitEqually,
      roundingUnitMinor, printedTotal?, items (id, name, qtyMilli, unitPrice, lineDiscount?, lineTotal, isTaxInclusive,
      sourceBbox?)[], charges (id, kind, label?, rateBps?, amount?, base)[], discounts (id, scope, billItemId?, label?,
      rateBps?, amount?)[], participants (id, userId or guestName with an optional E.164 guestPhone, customAmount?,
      percentageBps?)[], payers (participantId, amountPaid)[],
      assignments? (itemId, participantId, weight)[] (ignored in self-claim mode)
    PublishBillRequest: acceptDifference? bool
    BillEditRequest: content BillContent, reason string
    BillVoidRequest: reason string
    DeclineRequest: comment? string
    PayingAccount: ledgerAccountId uuid
    ClaimRequest: participantId? uuid (creator only; defaults to the caller), weight? int
    BillClaimResult: billVersion int, itemId uuid, assignments (participantId uuid, weight int)[]
    BillVersionSummary: versionNo int, reason? string, createdAt instant, createdBy PublicProfile
    BillVersion: the BillVersionSummary fields, snapshot object (items, charges, discounts, participants without
      phone numbers, payers, shares)
    BillEventPage: data (type string, actor? PartyRef, createdAt instant, data object of ids and enums)[],
      nextCursor string|null
    ReceivingMethodsUpdate: paymentMethodIds uuid[]
    GuestLink: id uuid, participantId uuid, createdAt instant, expiresAt instant, revokedAt? instant, lastUsedAt? instant
    GuestLinkCreated: link GuestLink, url string (token in the fragment; returned once)
    Dispute: id uuid, billId uuid, obligationId? uuid, billItemId? uuid, raisedBy PartyRef, comment string,
      status open|resolved|withdrawn, resolutionNote? string, resolvedInVersionNo? int, resolvedAt? instant
    DisputeCreate: obligationId? uuid, billItemId? uuid, comment string
    DisputeResolution: outcome restore_prior_status|received, note? string
    ReceiptExtractionCreate: attachmentIds uuid[] (pages in order)
    ReceiptExtraction: id uuid, status queued|processing|succeeded|failed|cancelled, progressPct int, provider string,
      normalizedOutput? (merchantName?, occurredAt?, items, charges, discounts, printedTotal?), validationReport? object,
      warnings (code possible_duplicate, billId? uuid)[], errorCode? string

    # ---- obligations, settlements, personal debts --------------------------------------------------------
    Obligation: id uuid, kind bill_share|bill_adjustment|simplified|personal_debt, billId? uuid, circleId? uuid,
      debtor PartyRef, creditor PartyRef, amount Money, status open|marked_paid|confirmed|disputed|forgiven|cancelled,
      dueOn? date, parentObligationId? uuid, latestSettlementId? uuid, nextNudgeAt? instant, createdAt instant
    ObligationSummary: receivable (currency string, total Money, count int)[], payable (currency string, total Money, count int)[]
    PaySheet: obligationId uuid, amount Money, amountDigits digits, recipient PublicProfile, dueOn? date,
      methods (the PaymentMethodMasked fields, changedWithin72h bool, needsAcknowledgement bool)[],
      handoffs HandoffProvider[], exceedsQrisLimit bool, hasNoMethod bool
    SettlementMark: id uuid, method flip_level1|bank_transfer|ewallet|qris_image|cash, paymentMethodId? uuid,
      paymentMethodDetailsVersion? int, sourceAccountId uuid, paidAt? instant, proofAttachmentId? uuid,
      captureCandidateId? uuid, fee? Money
    ReceiptConfirmation: receivingAccountId uuid, method? string (defaults to the marked method; cash for Terima tunai),
      receivedAt? instant, captureCandidateId? uuid
    Settlement: id uuid, obligationId uuid, amount Money, method string, status marked|confirmed|cancelled,
      destination? (bankName string, last4 string), proof? AttachmentRef, markedBy? PartyRef, markedAt instant,
      confirmedBy? PartyRef, confirmedAt? instant, confirmedVia? manual|cash|auto_match, cancelledAt? instant,
      cancelReason? withdrawn_by_debtor|rejected_by_creditor
    Nudge: id uuid, obligationId uuid, createdAt instant, nextAllowedAt instant
    PersonalDebtCreate: id uuid, direction lent|borrowed, counterparty (userId uuid, or name string), amount Money,
      accountId uuid, occurredAt instant, dueOn? date, note? string
    Counterparty: id uuid, kind user|guest|named, user? PublicProfile, name string

    # ---- payment methods ----------------------------------------------------------------------------------
    PaymentMethodMasked: id uuid, kind bank_account|ewallet|qris_image|flip_request_link, label string,
      provider? (id uuid, name string, monogram string), last4? string, holderInitials? string,
      detailsVersion int, detailsChangedAt? instant
    PaymentMethodOwnerView: the PaymentMethodMasked fields, sortOrder int, grants PaymentMethodGrant[],
      verificationStatus unverified|name_verified, qrisValidation? object, isArchived bool, version int
    PaymentMethodRevealed: id uuid, kind string, detailsVersion int, provider? (name string, monogram string),
      accountNumber? string, holderName? string, qrisImage? SignedUrl, flipRequestUrl? string (flag payments.flip_request_link)
    PaymentMethodCreate: id uuid, label string, kind with its fields. bank_account and ewallet take bankRegistryEntryId uuid,
      accountNumber string and holderName string; qris_image takes qrisAttachmentId uuid, validated at EMVCo level
      (ADR-039); flip_request_link takes flipRequestUrl string and is rejected while its flag is off
    PaymentMethodUpdate: label? string, accountNumber? string, holderName? string
    PaymentMethodOrder: ids uuid[]
    RevealRequest: context (billId uuid, or circleId uuid, or obligationId uuid); the owner may omit it
    AcknowledgementCreate: detailsVersion int
    Acknowledgement: methodId uuid, detailsVersion int, createdAt instant
    GrantCreate: id uuid, granteeType all_friends|circle|user|bill, granteeId? uuid, isCircleDefault? bool
    PaymentMethodGrant: id uuid, granteeType string, grantee? (id uuid, displayName string), isCircleDefault bool,
      grantedAt instant, revokedAt? instant

    # ---- planning and reports --------------------------------------------------------------------------------
    Budget: id uuid, category? CategoryRef (absent for the overall budget), amount Money, periodStartDay int,
      rollover none|surplus|overspend, alertThresholdsBps int[], isArchived bool, version int
    BudgetWithProgress: the Budget fields, period (startOn date, endOn date), spent Money, remaining Money,
      rolledOver Money, pctBps int, drillDown TransactionFilter
    BudgetCreate: id uuid, categoryId? uuid, amount Money, periodStartDay? int, rollover? string, alertThresholdsBps? int[]
    BudgetUpdate: amount? Money, periodStartDay? int, rollover? string, alertThresholdsBps? int[]
    BudgetSuggestion: category? CategoryRef, suggested Money, basedOnMonths int
    SafeToSpend: onDate date, amount Money, remainingBudget Money, dueBeforePeriodEnd Money, daysLeft int,
      explanation (labelKey string, amount Money)[], isRecurringInputPartial bool (GAP-011)
    Goal: id uuid, name string, target Money, targetOn? date, emoji? string, photo? AttachmentRef,
      linkedAccountId? uuid, isArchived bool, version int
    GoalWithProgress: the Goal fields, progress Money, pctBps int, suggestedMonthly? Money, isOnTrack? bool,
      milestonesReachedBps int[], isOverEarmarked bool
    GoalCreate: id uuid, name string, target Money, targetOn? date, emoji? string, photoAttachmentId? uuid, linkedAccountId? uuid
    GoalUpdate: the GoalCreate fields except id, all optional
    GoalContributionCreate: id uuid, amount Money, contributedOn date, note? string
    GoalContribution: id uuid, amount Money, contributedOn date, note? string
    ReportFilter: fromOn? date, toOn? date, monthOn? date, months? 6|12, periodKind? calendar|pay_cycle, startDay? int,
      accountId uuid[], categoryId uuid[], tagId uuid[], currency? string
      (a tag filter reads journal lines because daily aggregates have no tag dimension)
    CashFlowReport: periods (startOn date, endOn date, income Money, spending Money, net Money, drillDown TransactionFilter)[]
    CategorySpendingReport: startOn date, endOn date, total Money, refunds Money,
      categories (category CategoryRef, amount Money, pctBps int, hasChildren bool, drillDown TransactionFilter)[]
    TrendReport: series (monthOn date, income Money, spending Money, drillDown TransactionFilter)[]
    TopMerchantsReport: merchants (merchant Merchant, amount Money, count int, drillDown TransactionFilter)[]
    BalanceSeriesReport: accounts (account AccountRef, points (dayOn date, balance Money)[])[]
    NetWorthReport: asOfOn date, assets Money, liabilities Money, receivables Money, payables Money, netWorth Money,
      series? (dayOn date, netWorth Money)[]
    SavingsRateReport: months (monthOn date, savingsRateBps int|null)[]
    SplitBillReport: frontedForFriends Money, stillOwedToYou Money, averageDaysToRepay? int, drillDown TransactionFilter
    MonthToDateReport: throughDayOfMonth int, current Money, previous Money, change Money, pctBps int|null,
      drillDown TransactionFilter
    RecurringRule: id uuid, kind expense|income|circle_bill, name string,
      schedule (kind monthly_day|weekly|yearly|every_n_days, dayOfMonth? int, weekday? int, monthOfYear? int,
      intervalDays? int, anchorOn date, endOn? date), amountKind fixed|variable, amount? Money, accountId? uuid,
      categoryId? uuid, circleId? uuid, reminderOffsetsDays int[], nextDueOn? date, isPaused bool, isArchived bool,
      version int
    RecurringRuleCreate: the RecurringRule fields without nextDueOn, isArchived and version; kind circle_bill is rejected (GAP-011)
    RecurringRuleUpdate: the RecurringRuleCreate fields except id and kind, all optional
    RecurringOccurrence: id uuid, ruleId uuid, dueOn date, amount? Money, status pending|recorded|skipped,
      journalEntryId? uuid
    OccurrenceRecord: id uuid, amount? Money (required for variable rules), accountId? uuid, occurredAt? instant

    # ---- notifications, search, privacy, guest, analytics, webhooks -----------------------------------------
    Notification: id uuid, category bill|settlement|reminder|budget|capture|social|security|recap|system,
      templateKey string, params object (rendered by the client after authentication; may hold amounts),
      entity? (type string, id uuid), readAt? instant, createdAt instant
    ReadNotifications: ids? uuid[], upToCreatedAt? instant
    NotificationPreferences: pushPreview hide_all|hide_amounts|show_bill_amounts (default show_bill_amounts, F2),
      quietHours (start 21:00 and end 08:00 local; whether users can edit them is GAP-013),
      categorySettings object (GAP-013)
    WebPushSubscriptionCreate: endpoint string, keys (p256dh string, auth string), deviceId? uuid
    WebPushSubscription: id uuid, createdAt instant
    SearchResults: data (kind transaction|bill, id uuid, title string, occurredAt instant)[], nextCursor string|null
    DataExportCreate: id uuid, kind privacy_export|report_csv, filter? TransactionFilter (report_csv only)
    DataExportJob: id uuid, kind string, status requested|running|ready|expired|failed, readyAt? instant,
      expiresAt? instant, errorCode? string
    DeletionRequestCreate: confirm true, requestedVia app|web
    DeletionRequest: id uuid, status requested|scheduled|running|completed|cancelled|failed, requestedVia app|web,
      scheduledForAt? instant, completedAt? instant
    DataSubjectRequestCreate: kind access|correction|restriction|consent_withdrawal|objection|portability|other,
      detail? string
    DataSubjectRequest: id uuid, kind string, status received|in_progress|completed|rejected, receivedAt instant,
      dueAt? instant
    GuestBillView: bill (title string, merchantName? string, occurredAt instant, currency string, status string),
      recipient (displayName string), share BillShare (this guest only),
      items (name string, qtyMilli int, amount Money)[] (this guest's items only),
      obligation (amount Money, amountDigits digits, status string),
      methods (the PaymentMethodMasked fields, changedWithin72h bool)[], handoffs HandoffProvider[], linkExpiresAt instant
    GuestRevealRequest: acknowledgedDetailsVersion? int (required when the method changed in the last 72 hours)
    GuestSettlementMark: method string, paidAt? instant (GAP-017)
    GuestSettlementView: status marked, markedAt instant
    AnalyticsBatch: batchId uuid, analyticsId uuid (random, rotatable, not the user id),
      events (name catalog enum, at instant, props object of enums, booleans, bounded counts and durations)[] (at most 50)
    AppleServerNotification: payload string (signed JWS)

    # ---- admin (outline) ---------------------------------------------------------------------------------------
    StaffTokenRequest: idToken string
    StaffToken: accessToken string, expiresAt instant, roles (support|compliance|parser_ops|admin)[]
    StaffAccount: id uuid, oidcSubject string, email string, displayName string, roles string[], mfaAssertedAt? instant,
      lastLoginAt? instant, disabledAt? instant
    StaffAccountCreate: oidcSubject string, email string, displayName string, roles string[]
    StaffAccountUpdate: roles? string[], isDisabled? bool
    FeatureFlagView: key string, isEnabled bool, strategySummary string, lastChangedAt? instant
    CaptureSourceAdmin: id uuid, sourceCode string, displayName string, bankRegistryEntryId? uuid, channels string[],
      priority? int (GAP-010), status draft|active|disabled, identifiers SourceIdentifier[], templateCount int
    CaptureSourceCreate: sourceCode string, displayName string, bankRegistryEntryId? uuid, channels string[]
    CaptureSourceUpdate: displayName? string, bankRegistryEntryId? uuid, channels? string[], status? string
    SourceIdentifier: id uuid, kind android_package|email_sender_domain, value string, verificationStatus unverified|verified,
      evidenceUrl? string, evidenceSampleId? string, factId? string, verifiedOn? date
    SourceIdentifierCreate: kind android_package|email_sender_domain, value string
    IdentifierVerification: evidenceUrl? string, evidenceSampleId? string, factId? string, verifiedOn date
      (at least one kind of evidence)
    ParserTemplate: id uuid, templateId string, semver string, sourceCode string, channel string,
      status draft|approved|retired, isSyntheticOnly bool, minInterpreterVersion string, rolloutFlagKey string,
      corpusReport? CorpusReport, bodySha256 string
    ParserTemplateCreate: templateId string, semver string, sourceId uuid, channel string, body object (template schema),
      minInterpreterVersion string
    CorpusReport: runAt instant, isTsKotlinIdentical bool, sampleCount int, realSampleCount int,
      accuracyBps (amount int, direction int, account int), reportSha256 string
    RegistryRelease: releaseNo int, publishedAt instant, publishedBy uuid, identifierCount int, templateCount int,
      bundleSha256 string
    TemplateSampleAdminView: id uuid, sourceCode? string, channel string, reviewStatus string,
      redactedText? string (only on the reasoned GET)
    SampleReview: decision approved|rejected, corpusSampleId? string (CS-<source_code>-<channel>-NNNN)
    BankRegistryEntryAdmin: the BankRegistryEntry fields plus bic? and flipCode? (kept as a string), each code with
      its source and verifiedOn
    BankRegistryEntryWrite: the BankRegistryEntryAdmin fields except id
    OemGuideWrite: the OemGuide fields except id and version
    MerchantWrite: normalizedName string, aliases string[], defaultCategoryCode? string, status active|hidden
    DataSubjectRequestAdmin: the DataSubjectRequest fields, userId? uuid, channel in_app|web|email|other,
      handledBy? uuid, notes? string
    DataSubjectRequestIntake: channel string, kind string, userId? uuid, receivedAt instant, notes? string
    DataSubjectRequestUpdate: status? string, assigneeId? uuid, notes? string
    AbuseReportAdmin: id uuid, origin user_report|authority_request, targetType string, targetId uuid, reason string,
      priority normal|urgent, dueAt? instant, status open|in_review|actioned|dismissed, assigneeId? uuid,
      content? object (only on the reasoned GET)
    AuthorityRequestIntake: targetType string, targetId uuid, reason string, priority normal|urgent, receivedAt instant
      (due within 24 hours, or 4 hours when urgent; fact LEG-05)
    AssignRequest: staffId uuid
    AbuseResolution: action dismiss|take_down_content|suspend_user, note string
    StaffAccessGrantCreate: subjectUserId uuid, reason string, durationMinutes int (capped in remote config)
    StaffAccessGrant: id uuid, subjectUserId uuid, expiresAt instant
    SupportView: user (id uuid, status string, createdAt instant, locale string, timezone string), devices DeviceView[],
      captureChannels CaptureChannelState[], deletionRequest? DeletionRequest
    AuditLogPage: data (actorType string, actorId? uuid, action string, targetType? string, targetId? uuid,
      subjectUserId? uuid, reason? string, traceId? string, createdAt instant)[], nextCursor string|null
    AggregateRunPage: data (id uuid, trigger string, startedAt instant, finishedAt? instant, usersChecked int,
      mismatchCount int, status string)[], nextCursor string|null
    DeletionRequestAdminPage: data (userId uuid, status string, steps object, scheduledForAt? instant,
      completedAt? instant)[], nextCursor string|null
```

### 2.5 Inbound provider messages

**Amazon SES receipt notifications (F1 email forwarding, ADR-028).** There is no public inbound-email HTTP endpoint. §4 describes `services/inbound-email` as receiving "the inbound email provider's webhooks"; with SES receiving in ap-southeast-3, that notification is an SNS message delivered to an SQS queue that `services/inbound-email` polls with its own IAM role. The raw MIME is in the KMS-encrypted S3 bucket written by the receipt rule's S3 action, because SNS carries at most 150 KB (fact INF-03). Before any field is trusted:

1. **Transport.** The SQS queue policy accepts messages only from Finly's SNS topic, the topic accepts publishes only from SES in Finly's account, and only the inbound-email role can read the queue.
2. **Signature.** Raw message delivery stays off, so the SNS envelope keeps its signature, and inbound-email verifies it against the AWS signing certificate before parsing the message. The exact procedure (signature version, certificate host check) is not in VERIFIED_FACTS: it is unverified, confirmed from AWS documentation in P3 and covered by fixtures.
3. **Object.** The object key must be in the configured receipt bucket and prefix.
4. **Recipient.** The SHA-256 of the local part must match an active `inbound_addresses` row. Otherwise the object is deleted and only a counter increases.
5. **Sender and content.** mailauth 7.1.0 re-verifies DKIM, ARC, SPF and DMARC from the raw MIME, because SES reports SPF, DKIM, DMARC, spam and virus verdicts but no ARC verdict (facts INF-03, LIB-01). Mail is accepted only from sender domains verified in the registry; mail that fails authentication is stored as unverified and never auto-confirmed (F1). No bank sender domain is verified yet (GAP-045).
6. **Idempotency.** SQS delivers at least once. The capture event's `client_capture_id` is a UUIDv5 derived from the SES message id, so a redelivery hits the unique key on `capture_events` (owner, client capture id) and is dropped.

```yaml
SesReceiptMessage:   # SQS body = SNS envelope; field names other than the verdicts are unverified until P3
  envelope: Type, MessageId, TopicArn, Timestamp, SignatureVersion, Signature, SigningCertURL, Message (JSON string)
  message: notificationType Received, mail (messageId, timestamp, destination[]), receipt (recipients[], spfVerdict,
    dkimVerdict, dmarcVerdict, spamVerdict, virusVerdict, action (type S3, bucketName, objectKey))
```

Locally, the mock drops `.eml` fixtures into the same S3-to-queue path with a mock signer (ADR-056).

**Sign in with Apple server-to-server notifications (ADR-055).** `POST /v1/webhooks/apple/sign-in-notifications` receives a signed JWS over TLS 1.2 or later, with the event types `email-disabled`, `email-enabled`, `consent-revoked` and `account-deleted` (fact ios-06-siwa-private-relay). The handler verifies the JWS against Apple's published keys and checks issuer and audience (key location and claim names are unverified and confirmed in P1), dedupes on the SHA-256 of the payload, and acts only on a known Apple `sub`. `consent-revoked` and `account-deleted` unlink the Apple identity and revoke the sessions it created; `email-disabled` and `email-enabled` are written to `audit_logs`. The response is always an empty 200 once the signature verifies, and the payload is never echoed or logged. What happens when Apple was the account's only identity is GAP-056.

**OTP provider callbacks.** None until the vendor is chosen (GAP-043).

---

## 3. Realtime events

### 3.1 Connection

- Socket.IO 4.8.x runs inside `services/api` through `@nestjs/platform-socket.io` 12.1.1, with `@socket.io/redis-streams-adapter` 0.3.1 on Valkey, connection state recovery on, and sticky sessions at the load balancer (ADR-018; facts S4-10, S4-12).
- Clients connect to `{apiHost}` on Socket.IO's default path, namespace `/v1`.
- **Handshake.** The user access token goes in the Socket.IO handshake `auth` payload (`{ token }`), never in the query string. Only `aud=finly-app` tokens are accepted; guest, staff and capture tokens are refused. The gateway checks the session exactly as REST does (1.2).
- **Session changes.** A socket stays open past its access token's expiry, but the gateway disconnects every socket of a session when that session is revoked, the device is revoked, the account is suspended or deleted, or 10 wrong PINs lock it (disconnect reason `session_revoked`). The client reconnects with a fresh token.
- **Reconnect.** Connection state recovery replays missed packets after short gaps (window in remote config, engineering default 2 minutes). After a longer gap the client refetches the visible screens and runs a sync pull (ARCHITECTURE 5.6). Mobile does not hold a socket in the background; push and sync cover that time, which also saves battery and data.

### 3.2 Rooms and client events

| Room | How it is joined | Check at join | Left when |
|---|---|---|---|
| `user:{userId}` | Automatically on connect | Valid session | Disconnect |
| `thread:{threadId}` | `subscribe` | Active thread member | Thread left, circle membership ended, account deleted |
| `circle:{circleId}` | `subscribe` | Active circle member | Left, removed, circle archived |
| `bill:{billId}` | `subscribe` | Bill viewer (`can_view_bill`) | Removed from the bill by an edit, circle membership ended |

The client sends only two events: `subscribe` and `unsubscribe`, each with `{ room: { kind: thread|circle|bill, id: uuid } }` and an acknowledgement of `{ ok: true }` or `{ ok: false, code: forbidden|not_found|rate_limited }`. Every write goes through REST, so authorization, validation and idempotency live in one place. When membership ends, the outbox handler that records the change removes the user's sockets from the room before the next event is emitted.

### 3.3 Event catalogue

Every event's payload is `RealtimeHint`: `{ type, entityId, version }`, where `type` repeats the event name and `version` is the entity's version or `null` for unversioned entities. Nothing else travels: no amounts, names, message text, captured text, statuses or payment details. Clients refetch through REST, which applies authorization on every request.

| Event | Rooms | Emitted when | Who receives it | Client refetches |
|---|---|---|---|---|
| `bill.updated` | `bill:{id}`; `circle:{circleId}` for circle bills; `user:{id}` of each user participant and payer | Draft saved, item claimed or unclaimed, published, new version, voided, declined, disputed, status changed, receiving methods changed | Bill viewers (checked at join); the participants' own user rooms | `GET /v1/bills/{billId}` |
| `obligation.updated` | `user:{id}` of debtor and creditor; `circle:{circleId}` for circle obligations | Created, marked paid, confirmed, rejected, disputed, forgiven, cancelled, simplified | Parties; circle members, who can see who owes whom | `GET /v1/obligations/{obligationId}` or `GET /v1/circles/{circleId}/balances` |
| `settlement.updated` | `user:{id}` of both parties | Marked, confirmed, rejected, withdrawn | Parties | `GET /v1/settlements/{settlementId}` |
| `circle.updated` | `circle:{id}` | Settings, name or photo changed, archived, simplification applied, ownership transferred | Active members | `GET /v1/circles/{circleId}` |
| `circle_member.updated` | `circle:{id}`; `user:{id}` of the affected user | Joined, pending approval, approved, rejected, left, removed, role changed | Members; the affected user | `GET /v1/circles/{circleId}/members` |
| `circle_challenge.updated` | `circle:{id}` | Created, joined, left, scores recomputed | Members | `GET /v1/circles/{circleId}/challenges/{challengeId}` |
| `message.created` | `thread:{id}`; `user:{id}` of members not subscribed to the thread | New message | Thread members; nothing crosses a block in a direct thread; circle threads follow 3.4 (GAP-067) | `GET /v1/threads/{threadId}/messages` |
| `message.updated` | `thread:{id}` | Edited, deleted, taken down, reaction changed | Thread members | Same |
| `thread.updated` | `user:{id}` of each member | New thread, membership change, other members' read markers, mute | That member | `GET /v1/threads/{threadId}` |
| `friendship.updated` | `user:{id}` of both users | Request sent, accepted, declined, cancelled, friend removed. A block is sent only to the blocker's own devices | The two users; a blocked user is never told | `GET /v1/friend-requests`, `GET /v1/friends` |
| `capture_candidate.updated` | `user:{owner}` | New or changed Review Inbox item, new suggestion | Owner | `GET /v1/capture-candidates/{candidateId}` |
| `receipt_extraction.updated` | `user:{owner}` | Progress, ready, failed, cancelled | Owner | `GET /v1/receipt-extractions/{extractionId}` |
| `import_job.updated` | `user:{owner}` | Preview ready, committed, failed | Owner | `GET /v1/imports/{importId}` |
| `data_export_job.updated` | `user:{owner}` | Ready, failed, expired | Owner | `GET /v1/data-exports/{exportId}` |
| `notification.created` | `user:{owner}` | New notification-center item | Owner | `GET /v1/notifications/{notificationId}` |
| `payment_method.updated` | `user:{owner}`; for `bill` grants `bill:{id}`; for `circle` grants `circle:{id}`; for `user` grants `user:{granteeId}`; for `all_friends` grants the user rooms of friends who have an open obligation to the owner | Details version changed, grant added or revoked, method archived. `version` is the details version | The owner, and current or just-revoked grantees only; a user who never had a grant never learns the method id | The pay sheet or bill (masked); reveal again if needed |
| `device.updated` | `user:{owner}` | New device waiting for approval, device approved or revoked | The owner's devices | `GET /v1/devices` |
| `sync.changed` | `user:{userId}` | The user's change feed advanced; `version` carries the newest sequence number | The user | `GET /v1/sync/changes` |

### 3.4 Rules

- **No payment details in events.** No event carries payment-method details, masked or unmasked, even to a grantee. A grantee receives the hint and calls REST, where the grant is checked on every request, so a revocation takes effect at once (F6, ADR-036).
- **Authorization twice.** Room joins are checked at join time, and user-room fan-out computes its recipients at emit time from current memberships and grants, never from a cache.
- **Blocks.** A direct thread refuses a send when either user blocked the other, so nothing is delivered across a block there, and block events reach only the blocker. What a block does inside a circle thread that both users already share is GAP-067. Until it is answered, option A applies: both still see each other's messages through REST, realtime and push, and the blocker can leave the circle. If product picks the recommended option B, the blocked user's messages and reactions are withheld from the blocker's reads, hints and pushes, while bill cards, system events and obligations stay visible to both.
- **Hints only.** From the client's point of view delivery is at most once; correctness comes from REST and sync, never from the event stream.
- `pnpm --filter @finly/api test:authz` covers every event type against every role in 5.1 (5.4).

---

## 4. Push payload rules

### 4.1 Three layers

1. **Provider-visible payload.** The worker sends directly through FCM, APNs and Web Push (VAPID, web-push 3.6.7), not through the Expo push service, whose staff may see contents while debugging (ADR-041; facts MOB-20, S4-08). The payload carries only the notification id (`nid`), the category (`cat`) and a neutral, localized title and body.
2. **Device-rendered preview.** Only if GAP-019 option 1 is approved and the flag `push.device_rendered_previews` is on: an Android data-message handler and an iOS Notification Service Extension fetch `GET /v1/notifications/{notificationId}` with the device's own credential and render the text allowed by the user's `pushPreview` setting. Until then, every push shows only the neutral text.
3. **Notification center.** In the app, after authentication, clients render the full template parameters (`Notification.params`).

The platform field layout (FCM `notification` and `data`, APNs `aps.alert`, `mutable-content` for the extension) is a provider API detail that is not in VERIFIED_FACTS; it is confirmed in P4 (unverified). On iOS, web push works only for Home Screen web apps, the permission prompt must follow a user gesture, and every push must show a visible notification; egress allows `*.push.apple.com` (fact ios-09-web-push).

### 4.2 What may appear in a preview

F2's default is "hide balances and insight numbers, show bill amounts". Because provider payloads pass through Google and Apple, and AGENTS.md forbids raw financial data in push messages, that default applies only to the device-rendered layer (GAP-019, recommendation option 1). All copy below is draft Bahasa Indonesia for product review; strings live in `packages/i18n` and use the recipient's `profiles.locale`.

| Category | Triggers | Provider-visible text (draft) | Device-rendered detail (GAP-019 option 1, flag on) | Timing |
|---|---|---|---|---|
| `bill` | New bill, new version, void, dispute | "Ada tagihan baru untukmu", "Ada perubahan pada tagihan" | `show_bill_amounts` (default): bill title, the payer's display name and the recipient's own amount. `hide_amounts`: title and name only. `hide_all`: the neutral text | Immediate |
| `settlement` | Marked paid, confirmed, rejected, auto-match suggestion | "Ada kabar pembayaran" | `show_bill_amounts`: the other party's display name and the obligation amount; never the receiving account | Immediate |
| `reminder` | "Ingatkan", circle reminder schedule, recurring due date | "Ada pengingat pembayaran" | `show_bill_amounts`: amount due and recipient for bill obligations; for recurring rules the rule name only | Deferred out of 21:00 to 08:00 local (F4) |
| `budget` | 80% or 100% threshold (F12) | "Ada kabar tentang anggaranmu" | Category name only; spent, remaining and percent stay in the app | Deferred out of quiet hours (F12) |
| `capture` | New Review Inbox items, listener stopped | "Ada transaksi baru untuk dicek" | Number of new items only | Batched; deferred out of quiet hours (engineering default) |
| `social` | Message, friend request, circle invite or join, shared insight card | "Ada pesan baru", "Ada permintaan pertemanan" | Sender's display name and message text unless `hide_all`; insight cards never show numbers; bill cards follow `show_bill_amounts` | Immediate until GAP-013 |
| `security` | New-device sign-in, phone or email change, export ready | "Ada aktivitas baru di akunmu" | Device platform only | Immediate (GAP-061) |
| `recap` | Monthly recap on the 1st (F2, F14) | "Rekap bulananmu sudah siap" | None; recap figures are insight numbers | After 08:00 local on the 1st |
| `system` | Service notices | Neutral text | None | Immediate |

### 4.3 Rules

- **Never in any push layer:** account numbers (masked or unmasked), holder names, balances, insight or recap figures, budget figures, OTP codes, captured text, and the receiving account of a settlement.
- **Never in provider-visible payloads:** any amount, any person's name, merchant names, bill titles and message text. They appear only in the device-rendered layer, only as the table allows.
- **Quiet hours** (21:00 to 08:00 local, F4) apply to reminders, nudges, budget alerts, capture pushes and recaps; the row in `notifications` records `deferred_quiet_hours`. Per-category and per-channel preferences wait for GAP-013.
- **Limits:** one "Ingatkan" per obligation per 12 hours (F4); one budget alert per threshold per period (F12).
- **Invalid tokens** reported by a provider remove `devices.push_token` or revoke the web push subscription (the exact provider responses are confirmed in P4).
- **Tests.** `pnpm turbo run test:scrub` renders every push template with fixtures full of account numbers, amounts and names and asserts that provider payloads contain only `nid`, `cat` and strings from the neutral allowlist; `test:authz` repeats the check per role (5.4).

---

## 5. Authorization matrix

### 5.1 Roles

| Role | Meaning |
|---|---|
| Owner | The user a record belongs to: their own ledger, captures, planning, settings and payment methods. For a circle, the member with role `owner`. For a bill, its creator. For an obligation or settlement, the debtor and the creditor, each for their own actions |
| Circle admin | Active member with role `admin`; the circle owner has every admin right |
| Circle member | Active member with role `member`. A member who left keeps read access only to bills and obligations they are party to ("Sudah keluar", F7) |
| Friend | Accepted friendship with the owner, no block either way, and no other relationship to the record |
| Grantee | A user covered by a live PaymentMethodGrant for the method in the request's context: `all_friends` (the viewer is a friend), `circle` (active member, and the context is that circle or one of its bills), `user` (that user), `bill` (a participant of that bill). The method is not archived and there is no block |
| Guest | Holder of a valid guest token for one guest participant of one bill (ADR-043) |
| Staff | Staff token with role `support`, `compliance`, `parser_ops` or `admin`. User data only through a reasoned, time-limited, audited grant (ADR-051) |

The F4 bill roles (creator, payer, participant) sit inside these; the matrix names them where they matter. A **bill viewer** (`can_view_bill`, DATA_MODEL 1.12) is the creator, a participant, a payer or an active member of the bill's circle; a draft is visible only to its creator, plus its participants in self-claim mode. When the caller may not know a record exists, the API answers `404 not_found` rather than `403` (1.7).

### 5.2 Resources, roles and actions

"Yes" means allowed with the conditions in the outline (recent authentication, locks, rate limits); "-" means the role does not apply.

| Resource and action | Owner | Circle admin | Circle member | Friend | Grantee | Guest | Staff |
|---|---|---|---|---|---|---|---|
| Own ledger, accounts, transactions, captures, Review Inbox, imports, budgets, goals, recurring rules, reports, recaps, notifications | Yes | No | No | No | No | No | No (a) |
| Own profile settings, identities, devices, consents, PIN; export; account deletion | Yes (1.3) | No | No | No | No | No | Support view with a grant (a); deletion status (b) |
| Public profile (display name, username, avatar) | Yes | Yes | Yes | Yes | Yes | The payer's display name only | Abuse review (c) |
| Payment method, masked | Yes | Only if granted to the circle, in that circle's context | Same as circle admin | Only with an `all_friends` or `user` grant | Yes, in the covered context | Only methods with a `bill` grant for that bill | No |
| Payment method, unmasked (reveal) | Yes, with recent authentication | Only as a grantee | Only as a grantee | Only as a grantee | Yes, with recent authentication and the 72-hour acknowledgement | Only `bill`-granted methods, with the acknowledged version (d) | Never |
| Payment method: add, edit, archive | Yes, recent authentication, no lock | No | No | No | No | No | No |
| Payment-method grants ("Siapa yang bisa lihat") | Yes; widening needs recent authentication | No | No | No | Sees no other grantee | No | No |
| Circle: home, members, activity, balances, stats, chat | Yes | Yes | Yes | No | - | No | Abuse review (c) |
| Circle: settings, invites, join approvals, add or remove members | Yes | Yes | No | No | - | No | No |
| Circle: change roles, transfer ownership, archive | Yes | No | No | No | - | No | No |
| Circle: apply a simplification | Yes | Yes (e) | Preview only | No | - | No | No |
| Circle challenges: create, join, leave, see percent scores | Yes | Yes | Yes | No | - | No | No |
| Bill: view items, every share, obligations, receipt image, events | Creator | If a bill viewer | If a bill viewer | Only as a participant or payer | - | Own share and own items only (f) | Abuse review (c) |
| Bill: create | Yes | Yes | Per the circle's bill-creation policy | Bills outside circles with friends only (g) | - | No | No |
| Bill: edit the draft, publish, edit after publishing, void, discard, guest links, resolve disputes | Creator | No | No | No | - | No | No |
| Bill: claim and unclaim items (self-claim) | Creator, for anyone | Own claims as a participant | Same | Same | - | No (GAP-017) | No |
| Bill: decline ("Bukan tagihanku"), raise or withdraw a dispute | - | As a participant | Same | Same | - | Blocked (GAP-017) | No |
| Bill: choose receiving methods, set the paying account; close | Payer; close by creator or payer | As a payer | Same | Same | - | No | No |
| Obligations and settlements: view | Debtor and creditor | Circle obligations (who owes whom) | Same | No | - | Own obligation only | No |
| Obligation: pay sheet, mark paid, withdraw own mark, "Minta info pembayaran" | Debtor | - | - | - | - | Mark paid blocked (GAP-017) | No |
| Obligation: confirm received, "Terima tunai", reject, "Traktir", "Ingatkan" | Creditor | - | - | - | - | No | No |
| Messages: read and send | Thread member | Circle thread; blocks there follow GAP-067 (3.4) | Same | Direct thread unless blocked either way | - | No | Reported content (c) |
| Messages: edit and delete | Sender, within the window | No | No | No | - | No | Takedown (c) |
| Insight card | Create and delete | Read if shared to their thread | Same | Same | - | No | Reported content (c) |
| Friend requests, blocks, abuse reports | Yes, on their own side | Yes | Yes | Yes | - | No | Report queue only (c) |
| Source registry, templates, releases, samples, bank registry, OEM guides, merchants, global rules | - | - | - | - | - | - | `parser_ops` writes; `admin` reads |
| PDP requests, deletion status, audit logs | - | - | - | - | - | - | `compliance`; `support` sees deletion status; `admin` reads audit logs |
| Abuse and takedown queue | - | - | - | - | - | - | `support`, `compliance` |
| Staff accounts, aggregate verification runs; flag overview | - | - | - | - | - | - | `admin`; any staff role reads the flag overview |

Notes:

- (a) Staff never read ledger, capture, planning or payment-method data. The support view needs a StaffAccessGrant with a reason and an expiry and shows account status, devices, capture channel health and deletion state only (ADR-051; the rest of F20 is GAP-016).
- (b) Deletion status shows the user id and step flags only.
- (c) Staff open reported content only through the reasoned, audited GET on the report. A takedown soft-deletes the message or card; a suspension blocks sign-in and disconnects sockets.
- (d) Guests cannot re-authenticate. The token is the capability: one participant, rate-limited, revocable, audited (ADR-043).
- (e) Applying a simplification rewrites other members' obligations, so the engineering default limits it to the owner and admins, and only when the circle enables it (GAP-059).
- (f) The guest view has no other participant's amount and no name other than the payer's, and it leaves out the receipt image until GAP-017 decides.
- (g) User participants of a bill outside a circle must be friends of the creator, because publishing posts entries into their ledgers; guests need no relationship (GAP-058).
- Blocks (F2): neither user can open or post in a direct thread with the other, send the other a friend request or see the other's insight cards, and a blocked user cannot add the blocker to a circle. Inside a circle thread they already share, messages still reach both until GAP-067 is answered (3.4).

### 5.3 F6: unmasked payment-method details on every surface

F6's acceptance criterion: people without a grant never receive unmasked details from any endpoint, realtime event, push payload, export or guest page.

| Surface | What it may carry | Unmasked details |
|---|---|---|
| `GET`, `POST`, `PATCH /v1/payment-methods...` (owner endpoints) | `PaymentMethodOwnerView`: masked fields, grants, version | Never. The owner also uses reveal |
| `POST /v1/payment-methods/{methodId}/reveal` | `PaymentMethodRevealed` | Only for the owner, or a viewer covered by a live grant in the request's context; recent authentication; the 72-hour acknowledgement; method not archived; no block. Audited with ids only, `Cache-Control: no-store`, never stored in `idempotency_keys` |
| `GET /v1/bills/{billId}` (`receivingMethods`), `GET /v1/obligations/{obligationId}/pay-sheet` | `PaymentMethodMasked`, only methods whose grant covers the viewer | Never |
| `GET /v1/sync/changes` | The same DTOs as REST; only the user's own methods, masked | Never |
| `Settlement.destination` | Bank name and last 4 digits; the full snapshot stays encrypted under the creditor's key | Never |
| Messages (`payment_request`, `bill_card`) and `Notification.params` | Ids; clients render through the endpoints above | Never |
| Realtime events | `{ type, entityId, version }` | Never (3.4) |
| Push payloads, both layers | Neutral text, or the device-rendered detail in 4.2 | Never (4.3) |
| Privacy export (F19) | The requester's own data | Only the requester's own methods; other users' methods never, even when granted |
| Report CSV export | Transactions and report rows | Never; no payment-method fields |
| `GET /v1/guest/bill` | Masked methods with a `bill` grant for that bill | Never |
| `POST /v1/guest/bill/payment-methods/{methodId}/reveal` | `PaymentMethodRevealed` | Only methods with a live `bill` grant for that bill, a valid token, and the acknowledged version when changed; rate-limited and audited |
| Admin API | Support view, abuse review | Never |
| Logs, traces, Sentry, analytics, error bodies, outbound email | Nothing | Never (ADR-046, ADR-047, 1.7) |

### 5.4 How it is tested

`pnpm --filter @finly/api test:authz` builds its cases from the emitted OpenAPI document:

- Every operation must declare `x-api.who`, and the suite has a fixture for every role in 5.1 against every operation; an operation without a fixture fails CI, so a new endpoint cannot ship undeclared (ADR-036).
- A schema check fails if any response schema other than `PaymentMethodRevealed` contains `accountNumber`, `holderName`, `qrisImage` or `flipRequestUrl`.
- Realtime: each event type, for each role, joining each room kind; asserts who receives which hints and that payloads are exactly `RealtimeHint`.
- Blocks: a blocked-user fixture for every messaging, insight-card, friend-request and circle-add operation and event; a direct-thread send fails in both directions. The circle-thread rows assert GAP-067 option A until product answers, and are rewritten if it picks B.
- Push: each template rendered for each role with PII fixtures (shared with `test:scrub`).
- Exports: a privacy export built for a user who is a grantee contains no other user's unmasked details.
- Guest: a token for one participant cannot read another participant's share, another bill, or a method without a `bill` grant, and a revoked or expired token gets 404.
- `pnpm --filter @finly/db test:rls` repeats the ownership rules at the database layer as `finly_app` and `finly_worker` (ADR-012).

---

## 6. Deviations and questions

**Deviations from the planning brief.** Numbers are stable because DECISIONS.md cites them. Items 3 and 4 are closed: DATA_MODEL now allows `staff` in `idempotency_keys.principal_type` and has `profiles.onboarding_state`.

| No. | Deviation | Recorded in |
|---|---|---|
| 1 | `Idempotency-Key` on every POST, PUT, PATCH and DELETE, with the exceptions in 1.4, instead of only on POSTs that create, post money, publish, settle or upload (brief convention 7). The mobile outbox already sends one with every row | ADR-060, amending ADR-014 |
| 2 | `409 version_conflict` carries `currentVersion` or `currentStatus` and the current `ETag`, not the current representation (brief convention 5). Brief convention 8 forbids amounts and names in error bodies, and the representations of bills, budgets and payment methods contain them; the client refetches with one GET | ADR-060 |
| 5 | Recent authentication covers more than F9's list (1.3): changing the PIN, enrolling biometric step-up, linking or unlinking a sign-in identity, widening payment-method visibility (also under the 24-hour lock) and downloading an export | ADR-061, amending ADR-023 |
| 6 | Problem codes beyond the brief's standard list (1.7). The brief's codes keep their meaning; the others are new stable codes | This document |
| 7 | No public inbound-email webhook. The brief asks for "the inbound email webhook (verified signature)", and §4 speaks of webhooks, but ADR-028 routes SES through SNS to SQS. Section 2.5 documents that message and its verification; the SNS signature procedure is unverified until P3 | ADR-028 |
| 8 | Guests acknowledge a changed payment method without a stored row. `payment_method_acknowledgements.user_id` is NOT NULL, so the guest reveal takes `acknowledgedDetailsVersion` instead | This document |

Consistent with the brief, noted for reviewers: `POST /v1/captures:batch` keeps ADR-016's colon form, the only path that is not a sub-resource action; email capture idempotency reuses `capture_events.client_capture_id` with a UUIDv5 of the SES message id.

**Open questions for product.** Each is a gap in OPEN_QUESTIONS.md, and tasks that depend on one say "Blocked by GAP-NNN". The numbers 1 to 9 are the ones OPEN_QUESTIONS cites as "API section 6 question N". This document applies only the engineering default below until the gap is answered.

| No. | Gap | Engineering default applied here |
|---|---|---|
| 1 | GAP-055 New-device trust, PIN reset and recovery | A pending device gets `403 device_not_trusted` on the 1.3 actions; a trusted device approves it with step-up, or the user approves it with the server-verified PIN when no other trusted device is active (1.2, M-007) |
| 2 | GAP-056 Sign in with Apple as the only identity | The handler unlinks the Apple identity and revokes its sessions (2.5); no recovery flow is built |
| 3 | GAP-057 Insight audience vs a card sent to a chat | A card the user explicitly sends is visible to that thread's members who are not blocked (DATA_MODEL `can_view_insight_card`); `insightsAudience` governs any other exposure |
| 4 | GAP-058 User participants on bills outside circles | They must be the creator's friends; anyone else joins as a guest (5.2 note g) |
| 5 | GAP-059 Circle rights that F7 does not assign | Owner and admins apply simplifications when the circle enables them, add members and create invites; any active member creates a challenge (5.2) |
| 6 | GAP-060 Friend QR codes and links when "find by username" is off | They stop working too, because they use the same lookup |
| 7 | GAP-061 Which pushes respect quiet hours | Security pushes ignore quiet hours; reminders, nudges, budget alerts, capture pushes and recaps respect them; other categories wait for GAP-013 (4.2, 4.3) |
| 8 | GAP-062 Session lifetime | A session expires after 60 days without use (1.2) |
| 9 | GAP-017 F21 guest bill links | The guest page leaves out the receipt image (5.2 note f) |
| 10 | GAP-067 Blocks inside shared circle threads | Option A: blocks act on direct threads, insight cards and circle adds; circle-thread messages still reach both users (3.4) |
