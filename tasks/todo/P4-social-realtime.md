# P4 tasks: Social, circles and realtime

Status: Draft for approval (2026-09-28)

**Scope.** This is the task list for phase P4 of [tasks/plan.md](../plan.md). It covers F2 friends, privacy settings, messaging, report and block; F7 creation, roles, invites, settings, leaving and archiving; F9 step 8; §4 realtime (ADR-018), push (ADR-041) and deep links (ADR-042); F17 only as a minimal notification center; and F20 only as the abuse and takedown queue. F2 savings insights, the share composer, recaps and challenges are in P6. F7 balances, simplification, "Lunasi semua" and the F7 acceptance criterion are in P5 (S-P5-11). F17 preferences are in P7. Missing from `docs/SPEC.md` and not designed here: the detail of F17 and F20 (GAP-013, GAP-016), F21 (GAP-017), §11 licensing and legal (GAP-008), and §12, the reference phone and other non-functional targets (GAP-009), so P4 sets no latency targets for realtime or push. Where the spec gives no product value, each task names the engineering default it applies (GAP-054, GAP-059, GAP-060, GAP-061, GAP-067). External facts are cited by id from [VERIFIED_FACTS.md](../../docs/research/VERIFIED_FACTS.md); anything not found there is marked unverified.

## Phase goal and checkpoint

**Goal.** Users find friends, form circles, chat in realtime and receive privacy-safe push, with invite and deep-link paths working.

**Checkpoint.** T-P4-999 at the end of this file.

## Conventions

- Each task is one PR of about 300 changed lines or fewer and meets the definition of done in `tasks/plan.md` section 2. Each task also adds its own `test:authz` rows, DEMO seed and `id` and `en` copy.
- Remote-config values marked "engineering default" are operational limits reviewed with THREAT_MODEL (API 1.8). Product values the spec does not give are never invented: they are proposed in the PR and listed under the named gap for approval.
- Command groups used under **Verification**:
  - **gate**: `pnpm verify` (`pnpm verify:affected` while working)
  - **db**: `pnpm --filter @finly/db db:check`, `pnpm --filter @finly/db test:rls`
  - **contract**: `pnpm --filter @finly/api openapi:emit`, `pnpm --filter @finly/api openapi:validate`, `pnpm --filter @finly/api-client generate && git diff --exit-code packages/api-client`
  - **api**: `pnpm --filter @finly/api test:integration`, `pnpm --filter @finly/api test:authz`
  - **scrub**: `pnpm turbo run test:scrub`
- Infrastructure commands: `infra/terraform/dev` is the dev root that S-P0-12 creates (T-P0-074); `pnpm security:iac` is the ADR-067 configuration-scanner command chosen in S-P0-10 (tool unverified); `test:smoke` is the post-deploy suite of S-P0-12, run against deployed dev with `FINLY_TARGET=dev` (planned, as in P8).

## Slices

| Slice | Title | Tasks | Depends on | Blocked by |
|---|---|---|---|---|
| S-P4-01 | Friends and privacy settings | T-P4-001 to T-P4-011 | S-P1-01, S-P1-02 | none; GAP-054 and GAP-060 defaults |
| S-P4-02 | Messaging in realtime | T-P4-012 to T-P4-019 | S-P4-01 | none |
| S-P4-03 | Push and a minimal notification center | T-P4-020 to T-P4-027 | S-P4-02 | GAP-019 (T-P4-027 only) |
| S-P4-04 | Circles | T-P4-028 to T-P4-035 | S-P4-02 | none; GAP-054 and GAP-059 defaults |
| S-P4-05 | Blocks, reports and the takedown queue | T-P4-036 to T-P4-043 | S-P4-02, S-P4-03, S-P4-04, S-P2-03 | GAP-067 (T-P4-043 only) |
| S-P4-06 | Deep links and deferred invite links | T-P4-044 to T-P4-050 | S-P4-04 | GAP-040 and GAP-041 (T-P4-049), GAP-044 (T-P4-050) |
| S-P4-07 | Contact discovery and first-run step 8 | T-P4-051 to T-P4-053 | S-P4-01, S-P4-04 | none; GAP-025 picker-first per ADR-044 |
| Checkpoint | Checkpoint P4 | T-P4-999 | all of the above | none |

## S-P4-01 Friends and privacy settings

### T-P4-001 · Social schema: friendships, blocks and public profiles (M)

- **Slice:** S-P4-01
- **Spec:** F2 Friends; §5 Social (Friendship, Block); DATA_MODEL 3.2 `friendships`, `blocks`, 3.9 Friendship, 1.12 (`are_friends`, `is_blocked_between`, `public_view`); ADR-012, ADR-057; M-018, M-024
- **Depends on:** S-P0-05, S-P1-01
- **Status:** todo
- **Goal:** Create the friendship and block tables, their RLS policies and the helpers that every later social check calls.
- **Acceptance criteria:**
  - Drizzle schema and migration for `friendships` (status `pending`, `accepted` or `blocked`; CHECK requester differs from addressee; UNIQUE on the unordered pair) and `blocks` (UNIQUE blocker and blocked; CHECK they differ), with enum CHECKs generated from `packages/validation`.
  - `are_friends(a, b)` and `is_blocked_between(a, b)` are SECURITY DEFINER and STABLE, with a pinned `search_path`, owned by `finly_migrator`. `is_blocked_between` is true in both directions.
  - The `public_profiles` view exposes only user id, display name, username and avatar, and returns no row across a block in either direction.
  - RLS: either party reads and writes their `friendships` row; only the blocker reads a `blocks` row, so no table tells the blocked user about the block. `test:rls` covers the five roles, a third user and the blocked user.
  - DEMO seed: two DEMO friends, one pending request and one blocked pair.
- **Verification:** gate; db; `pnpm --filter @finly/db db:seed`
- **Notes:** No API yet. T-P4-003, T-P4-004 and T-P4-036 build on these helpers.

### T-P4-002 · Privacy settings on the profile (S)

- **Slice:** S-P4-01
- **Spec:** F2 privacy settings ("who can find me (by phone, by username), who can add me to circles (default: friends only), who sees my shared insights"); DATA_MODEL 3.1 `profiles`; API `updateProfile`, `Profile`; GAP-054 option B; M-024
- **Depends on:** T-P4-001
- **Status:** todo
- **Goal:** Store and edit the F2 privacy settings with the most private defaults, and keep the findability and circle-add rules in one policy module.
- **Acceptance criteria:**
  - `profiles` has `find_by_username` (default true), `find_by_phone` (default false), `circle_add_policy` (`friends_only` by default, or `nobody`) and `insights_audience` (`nobody` by default, `friends` or `circles`), the GAP-054 option B values. The columns are added here unless S-P1-01 created them; `db:check` shows no drift.
  - `PATCH /v1/me/profile` with `If-Match` updates the four fields and `GET /v1/me` returns them; invalid values return `422 validation_failed`.
  - A privacy policy module in `packages/backend` provides `isFindableByUsername`, `isFindableByPhone` and `canAddToCircle(adder, target)`: `friends_only` needs `are_friends`, `nobody` refuses every direct add, and a block in either direction refuses. Table-driven unit tests cover every value against friend, stranger and blocked relations.
  - Turning `find_by_phone` on only stores the setting; matching starts in T-P4-051, which backfills users who turned it on earlier.
- **Verification:** gate; db; contract; api; `pnpm turbo run test --filter=@finly/backend`
- **Notes:** If GAP-054 is answered with other values, only the column defaults and these tests change. `insights_audience` is enforced by T-P4-041.

### T-P4-003 · Username lookup and public profiles (S)

- **Slice:** S-P4-01
- **Spec:** F2 Friends (add by username); API `findUserByUsername`, `getPublicProfile`, rate limit `username-lookup`, `PublicProfile`; M-017, M-024
- **Depends on:** T-P4-002
- **Status:** todo
- **Goal:** Find a user by exact username, and show a public profile only where a relationship or the user's findability allows it.
- **Acceptance criteria:**
  - `GET /v1/users/by-username/{username}` matches exactly and case-insensitively on `lower(username)`. Unknown, not findable (`find_by_username` false) and blocked in either direction all return the same `404 not_found`.
  - Rate limit `username-lookup`: 30 lookups per hour per user (API 1.8 engineering default), then `429 rate_limited` with `Retry-After`.
  - `GET /v1/users/{userId}` returns `PublicProfile` with `relationship` (`none`, `friend`, `request_sent` or `request_received`) to friends, to either party of a pending request and for findable users, never across a block; otherwise `404`. Co-members (T-P4-030) and bill co-participants (S-P5-01) extend this rule in their own tasks.
  - `PublicProfile` carries only user id, display name, username, avatar and relationship; a schema check in `test:authz` fails on any other field.
- **Verification:** gate; contract; api
- **Notes:** No prefix or fuzzy search exists, so usernames cannot be enumerated (API 1.8).

### T-P4-004 · Friend requests and the friend list (M)

- **Slice:** S-P4-01
- **Spec:** F2 Friends ("Requests (send, accept, decline, cancel), remove"); DATA_MODEL 3.9 Friendship; API `/v1/friends`, `/v1/friend-requests`; ADR-060; M-058
- **Depends on:** T-P4-003
- **Status:** todo
- **Goal:** Send, accept, decline and cancel friend requests and remove friends, writing outbox events for realtime and push.
- **Acceptance criteria:**
  - `POST /v1/friend-requests` requires `Idempotency-Key`. The addressee must be a user whose public profile the requester may see (T-P4-003), otherwise `404`; a block in either direction returns the same `404`. A second request between the same pair, in either direction, returns `409 invalid_state`.
  - Accept (addressee only) sets `accepted` and `accepted_at`. Decline, cancel and `DELETE /v1/friends/{userId}` delete the row (DATA_MODEL 3.9). Transitions are compare-and-set; a lost race returns `409 version_conflict` with `currentStatus`.
  - `GET /v1/friends` (display name then id, cursor) and `GET /v1/friend-requests?direction=` return only the caller's side.
  - Per-user and per-new-account caps on requests from remote config return `429 rate_limited` (M-058; engineering defaults set here and noted in THREAT_MODEL).
  - Each change writes an outbox event in the same transaction; T-P4-006 turns it into a hint and T-P4-026 into a push.
  - `test:authz` rows for requester, addressee, stranger and blocked user; integration tests for every transition; the DEMO seed uses this service code.
- **Verification:** gate; contract; api

### T-P4-005 · Realtime gateway on the Valkey streams adapter (M)

- **Slice:** S-P4-01
- **Spec:** §4 services/api ("WebSocket gateway (Socket.IO with the Redis adapter)"); API 3.1, 3.2; ADR-018, ADR-019; facts S4-12, S4-10; M-006, M-015, M-023, M-077
- **Depends on:** S-P0-06, S-P0-07, S-P1-04
- **Status:** todo
- **Goal:** Run the Socket.IO gateway inside `services/api` with authenticated handshakes, per-user rooms and a room registry that later slices extend with their join checks.
- **Acceptance criteria:**
  - Socket.IO 4.8.x through `@nestjs/platform-socket.io` 12.1.1 with `@socket.io/redis-streams-adapter` 0.3.1 on Valkey, connection state recovery on (window in remote config, engineering default 2 minutes), namespace `/v1`. The socket.io patch version follows the P0 override finding (fact S4-10).
  - The handshake accepts only an `aud=finly-app` access token in the `auth` payload. A token in the query string, guest, staff and capture tokens, and revoked or expired sessions are refused (M-006, M-015).
  - Every socket joins `user:{userId}`. `subscribe` and `unsubscribe` accept only `{ room: { kind: thread|circle|bill, id } }`, validated by zod, and acknowledge `{ ok: true }` or `{ ok: false, code: forbidden|not_found|rate_limited }`. Each room kind registers a join check; kinds without one yet (thread until T-P4-013, circle until T-P4-029, bill until S-P5-01) answer `not_found`.
  - Revoking a session or device, and the 10-wrong-PIN lockout, disconnect that session's sockets with reason `session_revoked`. Account suspension (T-P4-038) and deletion (S-P7-01) call the same function.
  - Per-user connection cap and per-socket event rate from remote config (engineering defaults; M-023, M-077).
  - Integration test: two api instances share the adapter, and an emit on one reaches a socket on the other. `test:authz` has handshake rows for every credential type.
- **Verification:** gate; api
- **Notes:** The gateway accepts no writes; authorization, validation and idempotency stay on REST (API 3.2).

### T-P4-006 · Realtime hints from the outbox relay (M)

- **Slice:** S-P4-01
- **Spec:** API 3.3, 3.4, 2.3.9; ARCHITECTURE 4.0, 5.6; ADR-015, ADR-018, ADR-019, ADR-057; M-023
- **Depends on:** T-P4-004, T-P4-005, S-P1-05, S-P2-05, S-P3-06
- **Status:** todo
- **Goal:** The outbox relay emits `RealtimeHint` events to rooms computed at emit time, starting with friendships and the entities built in P1 to P3.
- **Acceptance criteria:**
  - The `RealtimeHint` zod schema `{ type, entityId, version }` is strict, and each event name is an OpenAPI 3.1 webhooks entry (ADR-015); the contract gate passes.
  - The relay, running as `finly_worker`, computes recipients from current memberships when it emits, never from a cache, and marks an outbox row dispatched only after the emit succeeds, so a failed emit is retried.
  - Events: `friendship.updated` to both users' rooms (a block reaches only the blocker, T-P4-036); `sync.changed` with the newest change-feed sequence as `version`; `device.updated`, `capture_candidate.updated` and `import_job.updated` for the entities of S-P1-05, S-P2-05 and S-P3-06.
  - `test:authz` realtime rows assert, for each event type and role, who receives which hint; a payload with any extra field fails. `test:scrub` asserts that hints carry no amounts, names or text.
- **Verification:** gate; contract; api; scrub
- **Notes:** From the client's point of view hints are at most once; correctness comes from REST and sync (API 3.4).

### T-P4-007 · WebSockets through the dev load balancer and WAF (S)

- **Slice:** S-P4-01
- **Spec:** ADR-018 (sticky sessions at the load balancer); ARCHITECTURE 3.1; M-076, M-077
- **Depends on:** T-P4-005, S-P0-12
- **Status:** todo
- **Goal:** The dev load balancer and WAF carry Socket.IO traffic to the right api task.
- **Acceptance criteria:**
  - Terraform keeps the T-P0-076 stickiness on the api target group and adds the WebSocket upgrade on the Socket.IO path and an idle timeout above the heartbeat interval (engineering defaults recorded in the PR).
  - WAF rules allow the socket path and keep the per-IP ceilings (M-077).
  - The CI dev smoke test gains a `realtime` case: it connects a socket as a DEMO user, sends a friend request and receives the `friendship.updated` hint.
- **Verification:** `terraform -chdir=infra/terraform/dev plan`; `pnpm security:iac`; `FINLY_TARGET=dev pnpm --filter @finly/api test:smoke -- realtime`
- **Notes:** Staging and production get the same settings in S-P8-01.

### T-P4-008 · Realtime clients on mobile and web (M)

- **Slice:** S-P4-01
- **Spec:** API 3.1 (reconnect; no background socket on mobile); ARCHITECTURE 5.6; ADR-016, ADR-018
- **Depends on:** T-P4-006, S-P0-08
- **Status:** todo
- **Goal:** Mobile and web connect, subscribe and turn hints into refetches.
- **Acceptance criteria:**
  - A hand-written realtime helper in `packages/api-client` maps each hint type to the TanStack Query keys it invalidates; unit tests cover every event in API 3.3 built so far.
  - `socket.io-client` 4.x is pinned exactly in the PR. Its version and React Native compatibility are unverified in VERIFIED_FACTS; both are checked here and the package is added to the dependency register.
  - Mobile connects only in the foreground and disconnects in the background. After a gap longer than the recovery window it refetches visible screens and runs a sync pull; `sync.changed` triggers a pull (ADR-016). Reconnects use a refreshed access token, and `session_revoked` leads to the signed-out flow.
  - Web connects while a tab is open.
  - Unit tests with a fake socket: a `sync.changed` hint starts a pull, and a long gap triggers the refetch. The live two-device test is in T-P4-009.
- **Verification:** gate; `pnpm --filter @finly/mobile test`; `pnpm turbo run test --filter=@finly/api-client --filter=@finly/web`

### T-P4-009 · Friends and privacy screens on mobile (M)

- **Slice:** S-P4-01
- **Spec:** F2 Friends and privacy settings; §1 (Bahasa Indonesia first); ARCHITECTURE 5.9
- **Depends on:** T-P4-002, T-P4-004, T-P4-008
- **Status:** todo
- **Goal:** On mobile, find people by username, handle requests and friends, and edit the privacy settings.
- **Acceptance criteria:**
  - Screens: friends list, incoming and outgoing requests, add by exact username, a profile sheet with send, accept, decline, cancel and remove, and a privacy screen for the four settings of T-P4-002.
  - A failed lookup shows one neutral message whatever the reason (unknown, not findable or blocked).
  - Lists update live from hints; actions show optimistic state and roll back on error.
  - Copy in the `id` catalog with `en`; screen-reader labels and roles; system font scaling respected.
  - E2E: two DEMO users on two devices send and accept a request, and each sees the other in the friends list without refreshing.
- **Verification:** gate; `pnpm --filter @finly/mobile test`; `pnpm --filter @finly/mobile test:e2e`

### T-P4-010 · Friends and privacy screens on web (M)

- **Slice:** S-P4-01
- **Spec:** F2 Friends and privacy settings; §4 apps/web (360 px to 1440 px and wider); ARCHITECTURE 5.9
- **Depends on:** T-P4-002, T-P4-004, T-P4-008
- **Status:** todo
- **Goal:** The same friends and privacy functions on the web.
- **Acceptance criteria:**
  - The screens of T-P4-009, responsive from 360 px to 1440 px and wider, with keyboard navigation and Radix primitives through shadcn (ADR-049).
  - The same neutral lookup message; live updates from hints.
  - Web E2E: a request sent on the web is accepted on the web by a second DEMO user; the privacy settings persist after reload.
- **Verification:** gate; `pnpm --filter @finly/web test:e2e`

### T-P4-011 · Friend QR code and friend link (M)

- **Slice:** S-P4-01
- **Spec:** F2 Friends ("Add by username, QR code, invite link"); GAP-060 option A; ADR-042, ADR-052; M-071, M-072
- **Depends on:** T-P4-009, T-P4-010
- **Status:** todo
- **Goal:** Share a friend link and QR code, and add a friend by scanning one in the app.
- **Acceptance criteria:**
  - A `links` module in `packages/validation` builds and strictly parses the friend link, which carries the username (GAP-060 option A) on the web host from config. The format is recorded as an ADR-042 amendment. Parser unit tests cover foreign hosts, extra parameters, encoded payloads and overlong input.
  - A QR screen on mobile and web shows the code and a share button (system share sheet on mobile). With `find_by_username` off, it says others cannot add the user this way and links to the setting; scanning such a code gives the neutral lookup message.
  - The mobile scanner asks for camera permission in context, accepts only Finly friend and circle-invite links, never opens anything else, and navigates to the profile sheet; adding needs a tap (M-071). Typing the username is the fallback.
  - QR generation and scanning libraries are unverified in VERIFIED_FACTS: they are chosen here, justified (licence, size, maintenance), pinned, added to the dependency register and wrapped behind one small interface per app.
  - `check:android-manifest` passes: the camera permission is added, and nothing on the ADR-052 list.
- **Verification:** gate; `pnpm --filter @finly/mobile test`; `pnpm --filter @finly/mobile check:android-manifest`; `pnpm --filter @finly/web test:e2e`; `eas build --profile development --platform android`; `eas build --profile development --platform ios`
- **Notes:** Opening a friend link from outside the app is routed in T-P4-044.

## S-P4-02 Messaging in realtime

### T-P4-012 · Messaging schema (M)

- **Slice:** S-P4-02
- **Spec:** F2 Messaging; §5 Social (Thread, Message, Reaction); DATA_MODEL 3.2 `threads`, `thread_members`, `messages`, `reactions`, 1.12 (`thread` policy, `is_thread_member`); ADR-012; M-018
- **Depends on:** T-P4-001
- **Status:** todo
- **Goal:** Tables and RLS for direct and circle threads, messages and reactions.
- **Acceptance criteria:**
  - Tables and indexes as in DATA_MODEL 3.2, including UNIQUE (`sender_user_id`, `client_message_id`), the direct-pair key with low id below high id, and the partial UNIQUE on active reactions.
  - The `messages.type` CHECK accepts `text`, `image` and `system` now. `bill_card`, `payment_request` and `insight_card` and their reference columns are added by S-P5-01, S-P5-06 and S-P6-05 as additive changes (API 1.1). `messages_type_fields_check` enforces the fields of each type.
  - `is_thread_member()` helper; the `thread` policy lets members read, and refuses an INSERT into a direct thread when `is_blocked_between` its two members.
  - `test:rls`: a non-member reads nothing, and a blocked pair cannot insert into their direct thread as `finly_app`.
- **Verification:** gate; db

### T-P4-013 · Direct threads and text messages (M)

- **Slice:** S-P4-02
- **Spec:** F2 Messaging ("Direct and circle threads with realtime delivery and push"); API `/v1/threads`, `openDirectThread`, `listMessages`, `sendMessage`, 3.2, 3.3; ADR-018, ADR-060; M-023, M-048, M-058
- **Depends on:** T-P4-012, T-P4-006, T-P4-003
- **Status:** todo
- **Goal:** Open a direct thread, send text messages and deliver them live.
- **Acceptance criteria:**
  - `POST /v1/threads/direct` gets or creates the thread with a user whose public profile the caller may see; a block in either direction returns `403 forbidden` (API outline).
  - `GET /v1/threads` (last activity then id, descending, with `unreadCount`), `GET /v1/threads/{threadId}` and `GET .../messages` (created_at then id, descending, cursor) work for members only; others get `404`.
  - `POST .../messages` of type `text` needs `Idempotency-Key` and `clientMessageId`; a retry with either returns the same single message. The body is bounded in `packages/validation` and stored and returned as plain text.
  - Per-user and per-new-account message quotas from remote config (M-058, engineering defaults).
  - The thread room join check uses `is_thread_member`. `message.created` goes to `thread:{id}` and to the user rooms of members not subscribed to it; a new thread emits `thread.updated`.
  - `test:authz` rows for member, non-member, blocked user and each credential; `test:scrub` shows that message text never reaches logs, traces or error bodies.
- **Verification:** gate; contract; api; scrub

### T-P4-014 · Replies, reactions, read state and mute (M)

- **Slice:** S-P4-02
- **Spec:** F2 Messaging ("Replies, reactions, read state"); API `addReaction`, `removeReaction`, `markThreadRead`, `updateThreadSettings`
- **Depends on:** T-P4-013
- **Status:** todo
- **Goal:** Replies, reactions, read markers and per-thread mute on the API.
- **Acceptance criteria:**
  - `replyToMessageId` must point to a message in the same thread, otherwise `422 validation_failed`.
  - `PUT` and `DELETE .../reactions/{emoji}` add or remove the caller's reaction (emoji validated and bounded) and emit `message.updated`; `Message.reactions` returns counts and `isMine`.
  - `POST .../read` moves the caller's marker forward only; `thread.updated` tells the other members, and `unreadCount` follows the marker.
  - `PATCH /v1/threads/{threadId}` sets or clears `mutedUntil`; muted members get no `social` push for that thread (T-P4-026).
  - Integration tests for each rule; `test:authz` rows.
- **Verification:** gate; contract; api

### T-P4-015 · Edit and delete own messages within the window (S)

- **Slice:** S-P4-02
- **Spec:** F2 Messaging ("editing and deleting your own messages within a time limit"); API `editMessage`, `deleteMessage`, `ClientConfig.limits.messageEditWindowSeconds`; ARCHITECTURE 5.12
- **Depends on:** T-P4-013
- **Status:** todo
- **Goal:** Senders edit or delete their own messages within a window read from remote config.
- **Acceptance criteria:**
  - `PATCH` edits the sender's own text message and sets `editedAt`. `DELETE` soft-deletes: it clears the body, attachment and references and keeps the tombstone. Both work only for the sender and only within `messageEditWindowSeconds`; outside it they return `409 invalid_state`.
  - Both emit `message.updated`; deleting an image message deletes its stored object.
  - The window length is a product value the spec does not give. This task records a MISSING REQUIREMENT in `docs/OPEN_QUESTIONS.md` (options: A, product sets the window; B, engineering proposes a value for approval; recommendation A). Until it is answered the compiled default is 0, which turns edit and delete off; local and dev remote config set a test value.
  - Fake-clock integration tests at the window boundary.
- **Verification:** gate; contract; api

### T-P4-016 · Image messages (M)

- **Slice:** S-P4-02
- **Spec:** F2 Messaging (image); API attachments; DATA_MODEL `attachments` purpose `message_image`; M-048, M-052
- **Depends on:** T-P4-013, S-P3-04
- **Status:** todo
- **Goal:** Send and view images in threads without leaking files or image metadata.
- **Acceptance criteria:**
  - `image` messages use the attachment flow (declare, signed S3 PUT, complete) with purpose `message_image`; the type and size allowlist with a magic-byte check in `packages/validation` answers `415` and `413`.
  - Mobile downscales and re-encodes images on the device with the helper from S-P3-04, and a test proves that no EXIF location survives (M-052).
  - `getAttachmentDownloadUrl` returns a short-lived signed URL only to thread members; others get `404`.
  - Deleting the message deletes the object.
- **Verification:** gate; contract; api; `pnpm --filter @finly/mobile test`

### T-P4-017 · Chat screens on mobile (M)

- **Slice:** S-P4-02
- **Spec:** F2 Messaging; §1 ("Built for real conditions"); ADR-016; M-048
- **Depends on:** T-P4-014, T-P4-015, T-P4-016, T-P4-008
- **Status:** todo
- **Goal:** A mobile chat that works on flaky networks and updates live.
- **Acceptance criteria:**
  - Thread list with unread counts; a thread view with text and image messages, replies, reactions, read state, edit and delete within the window, and mute.
  - Sends go through the mobile outbox with their `clientMessageId`, so a message sent offline is delivered exactly once after reconnect (test).
  - An open thread subscribes to its room and unsubscribes when left; new messages appear live.
  - Message text and names render as plain text, and links are never fetched for previews (M-048).
  - Screen-reader labels; copy in `id` and `en`.
  - E2E: two DEMO users on two devices exchange messages and see a reaction and the read state live.
- **Verification:** gate; `pnpm --filter @finly/mobile test`; `pnpm --filter @finly/mobile test:e2e`

### T-P4-018 · Chat screens on web (M)

- **Slice:** S-P4-02
- **Spec:** F2 Messaging; §4 apps/web; ADR-016, ADR-049; M-048
- **Depends on:** T-P4-014, T-P4-015, T-P4-016, T-P4-008
- **Status:** todo
- **Goal:** The chat on the web, responsive and keyboard-friendly.
- **Acceptance criteria:**
  - The functions of T-P4-017. The web has no outbox (ADR-016): an unsent message stays in the composer with a retry and the same `clientMessageId`.
  - Keyboard navigation; responsive from 360 px to 1440 px and wider.
  - The XSS payload corpus renders as plain text (M-048).
  - Web E2E: two DEMO users exchange messages, a reaction and read state live.
- **Verification:** gate; `pnpm --filter @finly/web test:e2e`

### T-P4-019 · No lost events across a Valkey restart (M)

- **Slice:** S-P4-02
- **Spec:** §4 ("Redis"); API 3.1; ARCHITECTURE 5.6; ADR-018, ADR-019; facts S4-12, INF-04; M-078, M-089
- **Depends on:** T-P4-013, T-P4-006
- **Status:** todo
- **Goal:** Prove that realtime clients and outbox side effects survive a Valkey restart.
- **Acceptance criteria:**
  - An integration test runs two api instances and the worker on the local stack, connects clients to both, restarts the Valkey container, and sends messages before, during and after the restart.
  - After an outage within the recovery window, every connected client receives every `message.created` hint once reconnected (connection state recovery, fact S4-12).
  - Outbox rows written while Valkey is down stay undispatched and are dispatched after it returns; the BullMQ jobs they enqueue run once, because handlers are idempotent on the outbox event id.
  - After an outage longer than the recovery window, the client refetches and ends with every message through REST.
  - The outbox lag metric is emitted for the M-089 alert; the alert rules come in P8.
- **Verification:** gate; `pnpm --filter @finly/api test:integration -- valkey-restart`
- **Notes:** Valkey keeps `maxmemory-policy noeviction` (fact INF-04).

## S-P4-03 Push and a minimal notification center

### T-P4-020 · Notification rows, templates and preferences (M)

- **Slice:** S-P4-03
- **Spec:** §5 Notification, NotificationPreference; F2 ("Push previews follow a privacy setting"); F17 (scope line); API 1.9, 4.1 to 4.3; DATA_MODEL 3.8 `notifications`, `notification_preferences`, `web_push_subscriptions`; ADR-013, ADR-041, ADR-050; M-063
- **Depends on:** T-P4-006, S-P0-09
- **Status:** todo
- **Goal:** Every notification is a row composed from a typed template, and provider-visible text comes only from a neutral allowlist.
- **Acceptance criteria:**
  - Tables as in DATA_MODEL 3.8: `web_push_subscriptions` endpoint and keys field-encrypted (ADR-013); `notification_preferences` defaults `show_bill_amounts`, 21:00 and 08:00.
  - `notify(userId, category, templateKey, params, entity)` in `packages/backend` writes the row and a `notification.created` outbox event in the caller's transaction.
  - A template registry gives each key a category, a zod schema for `params`, and a neutral provider title and body from the per-category allowlist, localized with `profiles.locale` (draft copy from API 4.2, for example "Ada pesan baru").
  - `GET /v1/notification-preferences` returns the settings. `PUT` stores `pushPreview` only; editing quiet hours or categories returns `422 validation_failed` until GAP-013 (S-P7-03).
  - `test:scrub` renders every registered template with fixtures full of account numbers, amounts and names, and asserts that the provider payload holds only `nid`, `cat` and allowlisted strings; a template without a fixture fails the suite.
- **Verification:** gate; db; contract; api; scrub
- **Notes:** Payloads stay neutral whatever GAP-019 decides.

### T-P4-021 · push-send job, PushSender mocks and quiet hours (M)

- **Slice:** S-P4-03
- **Spec:** §4 Push; F4 quiet hours ("from 21:00 to 08:00 local time"); GAP-061 option A; ARCHITECTURE 1.3 `push-send`, 5.7; ADR-011, ADR-041, ADR-056; M-063, M-082
- **Depends on:** T-P4-020, S-P0-07, S-P0-03
- **Status:** todo
- **Goal:** Deliver notification rows to devices through a `PushSender` interface, respecting quiet hours.
- **Acceptance criteria:**
  - `push-send` consumes `notification.created`, loads the user's devices with push tokens and their web push subscriptions, and sends one provider payload per target through `PushSender` (FCM, APNs, Web Push).
  - Mocks for all three write to the dev inbox page (ADR-056) and refuse to start in production (M-082).
  - Quiet hours follow GAP-061 option A in the user's timezone: `security` sends at once; `reminder`, `budget`, `capture` and `recap` wait until 08:00 local (`push_status = deferred_quiet_hours`, delayed job); other categories send at once until GAP-013. Table-driven fake-clock tests cover Asia/Jakarta, Asia/Makassar and Asia/Jayapura.
  - Sending is idempotent on the outbox event id; a re-dispatch sends nothing twice (dedupe per notification and target).
  - A mocked "invalid token" result clears `devices.push_token` or revokes the web push subscription.
  - `push_status` moves through `queued`, `sent`, `failed`, `deferred_quiet_hours` and `suppressed_by_preference`.
- **Verification:** gate; `pnpm turbo run test --filter=@finly/worker --filter=@finly/backend`; api; scrub

### T-P4-022 · FCM and APNs adapters (M)

- **Slice:** S-P4-03
- **Spec:** §4 Push ("Push through FCM and APNs (or the Expo push service)"); API 4.1; ADR-041; fact MOB-20; M-063, M-066
- **Depends on:** T-P4-021
- **Status:** todo
- **Goal:** Real FCM and APNs senders behind `PushSender` that send the neutral payload only.
- **Acceptance criteria:**
  - The server-side approach for FCM and APNs is chosen and justified here (libraries unverified in VERIFIED_FACTS; licence, size, maintenance), pinned and added to the dependency register. The Expo push service is not used (ADR-041, fact MOB-20).
  - The platform field layout (FCM `notification` and `data`, APNs `aps.alert`) and the invalid-token responses are confirmed from the providers' documentation and recorded as an ADR-041 amendment with sources; until then they are marked unverified.
  - One payload builder produces only `nid`, `cat`, title and body; a unit test fails on any other key.
  - Contract tests run each adapter against recorded fixture responses, including invalid tokens.
  - Each adapter has a remote kill switch (`push.fcm`, `push.apns`), default off in every environment and added to API 1.12 in this PR. Dev turns them on with sandbox credentials from the secrets store, and a send to an Android and an iOS development build succeeds there. Mocks stay the local default.
- **Verification:** gate; `pnpm turbo run test --filter=@finly/worker`; scrub; `eas build --profile development --platform android`; `eas build --profile development --platform ios`
- **Notes:** Production credentials, and enabling these foreign processors, wait for S-P8-02 and their transfer basis (GAP-037, M-066).

### T-P4-023 · Web Push with VAPID (M)

- **Slice:** S-P4-03
- **Spec:** §4 apps/web ("Installable PWA with web push"); ADR-041, ADR-049; facts S4-08, ios-09-web-push; M-063, M-066
- **Depends on:** T-P4-021, S-P0-08
- **Status:** todo
- **Goal:** Browser and PWA push with visible, neutral notifications.
- **Acceptance criteria:**
  - A `web-push` 3.6.7 adapter (fact S4-08) behind `PushSender`, with a VAPID key pair per environment in the secrets store and the public key in `ClientConfig.webPushVapidPublicKey`; kill switch `push.webpush`, default off and on in dev.
  - The hand-written `push` and `notificationclick` handlers in the Serwist setup of S-P0-08 always show a visible notification with the neutral text and open the notification's route (fact ios-09-web-push).
  - Opt-in only from a user gesture; on iOS only when running as a Home Screen app, with an explanation otherwise (fact ios-09-web-push).
  - `POST` and `DELETE /v1/web-push-subscriptions` store the endpoint and keys encrypted, with `endpoint_hash` unique. Subscriptions that the push service rejects are revoked; the response codes are unverified and are confirmed and recorded here.
  - Dev egress rules allow `*.push.apple.com`.
  - Web E2E with the mock sender: opt in, receive, and a click opens the item.
- **Verification:** gate; contract; api; `pnpm --filter @finly/web test:e2e`; `terraform -chdir=infra/terraform/dev plan`; `pnpm security:iac`

### T-P4-024 · Minimal notification center (M)

- **Slice:** S-P4-03
- **Spec:** F17 (scope line "Notification center and preferences"); §5 Notification; API `/v1/notifications`, 1.9; GAP-013
- **Depends on:** T-P4-020
- **Status:** todo
- **Goal:** An in-app inbox of notification rows on mobile and web.
- **Acceptance criteria:**
  - `GET /v1/notifications` (`unreadOnly`, cursor, newest first), `POST /v1/notifications/read` (ids or `upToCreatedAt`) and `GET /v1/notifications/{notificationId}` work for the owner only; `notification.created` hints update the unread badge.
  - Mobile and web list items rendered from the ICU template key and params, so a language change re-renders old items (API 1.9), and open the linked entity.
  - `test:authz` owner-only rows.
  - Categories, digests, retention and badge rules wait for GAP-013 (S-P7-03).
- **Verification:** gate; contract; api; `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`

### T-P4-025 · Mobile push registration and tap routing (M)

- **Slice:** S-P4-03
- **Spec:** §4 Push; F9 step 7; API `setPushToken`, `removePushToken`, 4.1; ADR-041; facts MOB-20, MOB-07; M-063
- **Depends on:** T-P4-021, T-P4-022, T-P4-024, S-P1-09
- **Status:** todo
- **Goal:** Phones register their native push token, and a tap opens the right screen after the app lock.
- **Acceptance criteria:**
  - `expo-notifications` 57.0.21 (fact MOB-20) gets the native FCM or APNs token after the F9 step 7 permission, registers it with `PUT /v1/devices/{deviceId}/push-token`, re-registers when it changes and removes it on sign-out.
  - A tap reads `nid`, passes the app lock, fetches `GET /v1/notifications/{nid}` and navigates to the entity with a full href (fact MOB-07); an unknown or no longer authorized entity opens the notification center.
  - A foreground handler set with `setNotificationHandler` decides display explicitly (fact MOB-20).
  - Device check: a push through the dev FCM and APNs adapters arrives on Android and iOS development builds, and the tap lands on the right screen.
- **Verification:** gate; `pnpm --filter @finly/mobile test`; `pnpm --filter @finly/mobile test:e2e`; `eas build --profile development --platform android`; `eas build --profile development --platform ios`

### T-P4-026 · Push templates for social, security and capture events (M)

- **Slice:** S-P4-03
- **Spec:** F2 Messaging ("realtime delivery and push"); F9 ("alerts for sign-ins on new devices"; phone or email change "notifies the old channel"); F1 (Review Inbox; Beranda warning); API 4.2; GAP-061 option A; M-063
- **Depends on:** T-P4-021, T-P4-004, T-P4-014, S-P1-05, S-P2-05, S-P2-06
- **Status:** todo
- **Goal:** Templates for every notification trigger that exists before P5.
- **Acceptance criteria:**
  - `social`: friend request received and accepted; new message, sent to members without a socket subscribed to that thread at send time and never to muted members. Presence queries through the streams adapter are unverified and checked here; if they are unsupported, every member except the sender is pushed and the app suppresses the notification while that thread is open.
  - `security`: new-device sign-in and phone or email change (S-P1-05), sent at once.
  - `capture`: new Review Inbox items, batched per user (window in remote config, engineering default), and listener stopped (S-P2-06), both deferred out of quiet hours.
  - Provider text comes from the allowlist only, using the API 4.2 drafts for product review: "Ada pesan baru", "Ada permintaan pertemanan", "Ada aktivitas baru di akunmu", "Ada transaksi baru untuk dicek".
  - Every template has `test:scrub` fixtures and `test:authz` push rows per role.
- **Verification:** gate; `pnpm turbo run test --filter=@finly/worker`; api; scrub

### T-P4-027 · Device-rendered push previews (M)

- **Slice:** S-P4-03
- **Spec:** F2 ("Push previews follow a privacy setting. Default: hide balances and insight numbers, show bill amounts."); API 4.1 layer 2, 4.2; flag `push.device_rendered_previews`; GAP-019
- **Depends on:** T-P4-025, T-P4-022, T-P4-023
- **Status:** blocked (GAP-019)
- **Goal:** If product picks GAP-019 option A, render the preview text that `pushPreview` allows on the device, never in provider payloads.
- **Acceptance criteria:**
  - An Android data-message handler and an iOS Notification Service Extension target (fit unverified; a device spike comes first) fetch `GET /v1/notifications/{nid}` with the device's own credential and render per `pushPreview` and API 4.2; any failure shows the neutral text.
  - Behind `push.device_rendered_previews`, default off; provider payloads unchanged, proven by `test:scrub`.
  - Web push stays neutral.
- **Verification:** gate; scrub; `pnpm --filter @finly/mobile test:e2e`; `eas build --profile development --platform ios`
- **Notes:** If GAP-019 picks C, this task is dropped and F2's default changes. Option B conflicts with AGENTS.md and needs an explicit owner decision.

## S-P4-04 Circles

### T-P4-028 · Circles schema (M)

- **Slice:** S-P4-04
- **Spec:** F7; §5 Social (Circle, CircleMember, CircleInvite, circle Thread); DATA_MODEL 3.2 `circles`, `circle_members`, `circle_invites`, `threads`, 3.9 Circle invite, 1.12 (`circle` policy, `is_circle_member`, `circle_role`); M-024, M-062
- **Depends on:** T-P4-001, T-P4-012
- **Status:** todo
- **Goal:** Tables, triggers and RLS for circles, members, invites and circle threads.
- **Acceptance criteria:**
  - Tables with the DATA_MODEL CHECKs and keys: type `friends`, `trip`, `household`, `office` or `other`; rounding unit in (100, 10000, 50000, 100000) sen; one active owner per circle; `use_count <= max_uses`; unique `token_hash`; `archived_at` and `version`.
  - The `circle_members` insert trigger rejects adding a user who blocked the adder, or whose `circle_add_policy` refuses the adder (F2 "who can add me to circles (default: friends only)").
  - `is_circle_member()` (active members only) and `circle_role()` helpers; the `circle` policy lets members read and requires the role for writes; a member can always read their own row.
  - `test:rls` for owner, admin, member, a member who left, a non-member and a blocked user.
- **Verification:** gate; db

### T-P4-029 · Create, view and edit circles (M)

- **Slice:** S-P4-04
- **Spec:** F7 ("Create with a name, photo or emoji, and a type (Teman, Trip, Kos/Rumah, Kantor, Lainnya)"; Settings); F4 reminder schedule; API `/v1/circles`, `CircleSettings`; GAP-054 option B; M-062
- **Depends on:** T-P4-028, T-P4-013
- **Status:** todo
- **Goal:** Create circles with their thread, read them, and let admins change their settings.
- **Acceptance criteria:**
  - `POST /v1/circles` takes a client UUIDv7, name, emoji or photo (attachment purpose `circle_photo`) and type. The creator becomes the active owner, and the circle thread and its membership are created in the same transaction.
  - F7 settings are stored: default split mode, rounding unit (Rp 1, Rp 100, Rp 500 or Rp 1.000), who can create bills, self-claim by default, reminder schedule (default day 1, 3 and 7, F4) and simplify debts (off by default, "optional per circle"). The spec gives no default for split mode, bill creation or self-claim: they come from remote config, proposed in the PR and listed under GAP-054 for approval.
  - `GET /v1/circles` (`includeArchived`), `GET /v1/circles/{circleId}` (`myRole`, member count), and `PATCH` by admins with `If-Match` (`409 version_conflict` on a mismatch); `circle.updated` hints; the circle room join check uses `is_circle_member`.
  - `test:authz` rows; DEMO seed: one circle with three DEMO members.
- **Verification:** gate; contract; api
- **Notes:** The settings act on bills from P5. "Which of my payment methods this circle can see" arrives with S-P5-05.

### T-P4-030 · Membership, roles and ownership (M)

- **Slice:** S-P4-04
- **Spec:** F7 ("Invite friends directly"; "Roles: owner, admin, member. Transfer ownership, leave, remove members (admins)"; "Sudah keluar"); F2 (system event messages); API member endpoints, 3.2; GAP-059 option A; M-023, M-062
- **Depends on:** T-P4-029, T-P4-002
- **Status:** todo
- **Goal:** Add, remove and promote members, leave, and transfer ownership, with rooms and thread membership kept in step.
- **Acceptance criteria:**
  - Admins add a friend directly (`POST .../members`), subject to the target's `circle_add_policy` and blocks, checked in the service and by the trigger; a refused add returns `403 forbidden` without naming the rule.
  - The owner changes roles; admins remove members but never the owner; any member may leave, but the owner must transfer ownership first (`409 invalid_state`).
  - Transfer ownership (owner, `If-Match`) makes another active member the owner, and the previous owner becomes an admin. F7 does not say which role the previous owner keeps, so this engineering default is added to GAP-059 for confirmation.
  - Leaving or removal keeps the row as `left` or `removed`, ends thread membership, and removes the user's sockets from the circle and thread rooms before the next event (API 3.2); circle-granted visibility ends at once (M-062).
  - `system` messages in the circle thread for joined, left, removed and role changed carry an event code and ids only; `circle_member.updated` hints; a `social` notification when someone is added to a circle.
  - Co-members may read each other's public profile (extends T-P4-003).
  - `test:authz` rows for owner, admin, member, a member who left, a non-member and a blocked user.
- **Verification:** gate; contract; api
- **Notes:** A member who leaves with open balances stays visible as "Sudah keluar" on those bills (F7); balances arrive with S-P5-01.

### T-P4-031 · Circle invites by link and QR (M)

- **Slice:** S-P4-04
- **Spec:** F7 ("by link or QR code with expiry and a maximum number of uses; optional join approval"); API invite endpoints, rate limit `invite`, 1.11; DATA_MODEL 3.9 Circle invite; ADR-005, ADR-042, ADR-043; GAP-054 option B, GAP-059 option A; M-026, M-058, M-062
- **Depends on:** T-P4-030
- **Status:** todo
- **Goal:** Invite by link or QR code with expiry, maximum uses and optional approval.
- **Acceptance criteria:**
  - Admins create invites: a 256-bit random token is returned once with its link and stored as SHA-256, with `expires_at`, `max_uses` and `requires_approval`. Default lifetime and maximum uses come from remote config, proposed in the PR and listed under GAP-054 for approval.
  - The invite link format is added to the `links` module and recorded as an ADR-042 amendment. The recommendation is the token in the URL fragment, so it never reaches server logs, as for guest links (ADR-043); T-P4-045 confirms on devices that the fragment reaches the app.
  - Listing returns no tokens; admins can revoke. `circle-invites/preview` and `redeem` take the token in the body only, are rate-limited (`invite`, 30 per hour, API 1.8) and answer unknown, expired, exhausted and revoked tokens with the same `404`.
  - `redeem_circle_invite(token)` runs under a row lock on the invite. It checks expiry, revocation, remaining uses and blocks between the redeemer and the invite's creator, increments `use_count`, and creates an `active` or `pending_approval` member. Admins approve or reject; `circle_member.updated` hints; admins get a `social` notification for a pending join.
  - Concurrency test: several users race for the last use and exactly one joins.
  - Per-user invite quotas from remote config (M-058).
  - `test:authz` rows.
- **Verification:** gate; db; contract; api

### T-P4-032 · Archive a circle (S)

- **Slice:** S-P4-04
- **Spec:** F7 ("archive. Deleting is allowed only when every balance is zero"); ARCHITECTURE 4.7; API `archiveCircle`, `circle_has_open_balances`
- **Depends on:** T-P4-029
- **Status:** todo
- **Goal:** The owner archives a circle, which is the UI's "Hapus"; circles are never hard-deleted.
- **Acceptance criteria:**
  - The owner archives with `If-Match` under a row lock on the circle; `archived_at` is set and `version` bumped.
  - The circle room closes and its sockets are removed; members read the history with `includeArchived`; writes to the circle and posts to its thread return `409 invalid_state`.
  - `circle.updated` hint; `test:authz` rows.
- **Verification:** gate; contract; api
- **Notes:** Money correctness: no obligation exists in P4, so archiving cannot strand a balance. S-P5-01 must add the open-obligation check (`409 circle_has_open_balances`) to this endpoint in the PR that first creates circle obligations (hand-off below).

### T-P4-033 · Circle screens on mobile: create, home and settings (M)

- **Slice:** S-P4-04
- **Spec:** F7 (create; circle home with chat, members and settings); ARCHITECTURE 5.9
- **Depends on:** T-P4-029, T-P4-032, T-P4-017
- **Status:** todo
- **Goal:** Create a circle, open its home and chat, and manage its settings on mobile.
- **Acceptance criteria:**
  - Create flow with name, emoji or photo, and type (Teman, Trip, Kos/Rumah, Kantor, Lainnya); a circle list; circle home with header, member preview, the chat (the thread view of T-P4-017) and settings. Admins edit settings, others read them; the owner archives after a confirmation.
  - The activity feed, open bills, balances and stats are not shown until S-P5-11.
  - Live updates from `circle.updated` and `circle_member.updated`; copy in `id` and `en`; screen-reader labels.
  - E2E: a DEMO user creates a circle and chats in it with a second member.
- **Verification:** gate; `pnpm --filter @finly/mobile test`; `pnpm --filter @finly/mobile test:e2e`

### T-P4-034 · Circle screens on mobile: members, invites and joining (M)

- **Slice:** S-P4-04
- **Spec:** F7 (invites, roles, "Sudah keluar")
- **Depends on:** T-P4-030, T-P4-031, T-P4-011, T-P4-033
- **Status:** todo
- **Goal:** Manage members and invites, and join a circle by QR code, on mobile.
- **Acceptance criteria:**
  - Members list with roles; add friends, change roles, remove, leave and transfer ownership, with the API's refusals shown in plain words.
  - Create an invite with expiry, uses and approval; share the link through the system share sheet and show the QR code; list and revoke invites.
  - Scanning an invite QR code with the T-P4-011 scanner shows the preview and joins after a tap, or says approval is pending; admins see and handle pending joins.
  - A member row component shows "Sudah keluar" for members the API returns as left; S-P5-01 supplies them.
  - E2E: an admin invites by link and approves a second DEMO user's join.
- **Verification:** gate; `pnpm --filter @finly/mobile test`; `pnpm --filter @finly/mobile test:e2e`

### T-P4-035 · Circle screens on web (M)

- **Slice:** S-P4-04
- **Spec:** F7; §4 apps/web; ADR-049
- **Depends on:** T-P4-030, T-P4-031, T-P4-032, T-P4-018
- **Status:** todo
- **Goal:** The circle functions of T-P4-033 and T-P4-034 on the web.
- **Acceptance criteria:**
  - The same functions, except scanning: the web shows the QR code and link.
  - Responsive from 360 px to 1440 px and wider; keyboard navigation.
  - Web E2E: create a circle, invite by link, join and chat.
- **Verification:** gate; `pnpm --filter @finly/web test:e2e`

## S-P4-05 Blocks, reports and the takedown queue

### T-P4-036 · Block and unblock (M)

- **Slice:** S-P4-05
- **Spec:** F2 Friends ("remove, block and report"); DATA_MODEL 3.9 Friendship; API `/v1/blocks`, 3.3, 3.4, 5.2 note on blocks; GAP-067 option A; M-023, M-024
- **Depends on:** T-P4-004, T-P4-013, T-P4-028
- **Status:** todo
- **Goal:** Blocking takes effect at once on every social surface built so far.
- **Acceptance criteria:**
  - `POST /v1/blocks`, `GET /v1/blocks` and `DELETE /v1/blocks/{userId}`. Blocking writes the `blocks` row and sets the pair's friendship to `blocked` (creating it if absent), which also ends a pending request; unblocking deletes both rows (DATA_MODEL 3.9).
  - At once: no friend requests in either direction; neither user can open, read or post in their direct thread, and both users' sockets leave that room; the blocked user cannot add the blocker to a circle or redeem the blocker's invites; username lookup and public profile return `404` in both directions.
  - `friendship.updated` reaches only the blocker's devices; the blocked user gets no event or notification.
  - A circle thread both users share follows GAP-067 option A: messages still reach both, and the blocker can leave the circle (API 3.4).
  - `test:authz` rows; an integration test for each effect.
- **Verification:** gate; contract; api

### T-P4-037 · Abuse reports from users (S)

- **Slice:** S-P4-05
- **Spec:** F2 ("report and block"); API `reportAbuse`, `AbuseReportCreate`; DATA_MODEL `abuse_reports`; GAP-016; M-048, M-058, M-059
- **Depends on:** T-P4-013, T-P4-028
- **Status:** todo
- **Goal:** Users report a user, message or circle to the takedown queue.
- **Acceptance criteria:**
  - `POST /v1/abuse-reports` accepts targets `user`, `message` and `circle` that the reporter can see, otherwise `404`. `bill` and `insight_card` targets return `422 validation_failed` until S-P5-01 and S-P6-05 add their visibility checks.
  - `reason` comes from a catalog in `packages/validation`; the optional `detail` is bounded and stored as untrusted text; the reported user is not told.
  - Per-user report quota from remote config (M-058).
  - The spec lists no report reasons. This task adds the question to GAP-016 (options: A, product supplies the list; B, approve engineering's list from this PR; recommendation A) and ships engineering's list meanwhile.
  - `test:authz` rows; `test:scrub` shows that `detail` never reaches logs.
- **Verification:** gate; contract; api; scrub

### T-P4-038 · Admin takedown queue API (M)

- **Slice:** S-P4-05
- **Spec:** F20 (scope line; takedown queue at available depth); API `/admin/v1/abuse-reports`, 5.2 note (c); DATA_MODEL `abuse_reports`, `audit_logs`; ADR-051, ADR-057; fact LEG-05; M-059, M-084, M-089
- **Depends on:** T-P4-037, S-P2-03
- **Status:** todo
- **Goal:** Staff work user reports and authority takedown requests within the legal deadlines.
- **Acceptance criteria:**
  - The queue lists reports by `due_at` with filters. `compliance` records authority requests with `due_at` set 24 hours after receipt, or 4 hours when urgent (fact LEG-05: prohibited content must be taken down "within 1x24 hours, or within 4 hours for urgent requests").
  - Opening one report requires a `reason`, writes `audit_logs` and is the only route that returns the reported content (M-084). Staff can assign and resolve: `dismiss`; `take_down_content`, which soft-deletes the message and emits `message.updated`; `suspend_user`, which sets `users.status` to `suspended`, so later requests get `403 account_suspended` and sockets disconnect.
  - Reads go through `finly_admin_ro` audited views and writes through `finly_admin_rw` (ADR-057); only the `support` and `compliance` roles have access (API 5.2).
  - Fake-clock tests for due times; staff rows in `test:authz`; a metric for reports near their due time (alert rule in P8, M-089).
  - The deadline for user reports is part of GAP-016 and is not set here.
- **Verification:** gate; contract; api

### T-P4-039 · Admin takedown queue screens (M)

- **Slice:** S-P4-05
- **Spec:** F20; §4 apps/admin (staff SSO with MFA); ADR-051; M-016, M-048
- **Depends on:** T-P4-038
- **Status:** todo
- **Goal:** The takedown queue in the admin console.
- **Acceptance criteria:**
  - A queue with a countdown to `due_at` and filters by status, origin and priority; an intake form for authority requests.
  - Opening a report asks for a reason; content renders as plain text (M-048, XSS payload corpus in the admin E2E); assign and resolve ask for confirmation.
  - Admin E2E with mock OIDC and MFA (M-016): record an urgent request, take down a DEMO message, and see it removed for the thread's members.
- **Verification:** gate; `pnpm --filter @finly/admin test:e2e`

### T-P4-040 · Block and report on every social surface (M)

- **Slice:** S-P4-05
- **Spec:** F2 ("report and block"); M-059
- **Depends on:** T-P4-036, T-P4-037, T-P4-034, T-P4-035
- **Status:** todo
- **Goal:** Users reach block and report from every social screen on mobile and web.
- **Acceptance criteria:**
  - Block, unblock and report from the profile sheet, friends list, direct thread header, message actions (report a message), circle screen (report a circle) and member list, on mobile and web; a blocked-users list with unblock in the privacy settings.
  - After blocking, the direct thread closes and the person leaves the friends list.
  - E2E on mobile and web: block from a chat, and the blocked user can no longer message.
- **Verification:** gate; `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`

### T-P4-041 · Insight visibility policy (S)

- **Slice:** S-P4-05
- **Spec:** F2 ("who sees my shared insights"; acceptance "cannot ... see their shared insights"); DATA_MODEL `profiles.insights_audience`, `can_view_insight_card`; GAP-057; M-024, M-061
- **Depends on:** T-P4-002, T-P4-028, T-P4-036
- **Status:** todo
- **Goal:** One policy decides who may see a user's shared insights, so S-P6-05 cannot get it wrong.
- **Acceptance criteria:**
  - `canSeeInsights(viewer, owner)` in `packages/backend`: always true for the owner; `nobody` allows no one else; `friends` allows accepted friends; `circles` allows active co-members of a shared circle; false across a block in either direction.
  - Table-driven tests over every audience and relationship, including the blocked pair.
- **Verification:** gate; `pnpm turbo run test --filter=@finly/backend`
- **Notes:** S-P6-05 insight routes and card visibility must call this policy; the GAP-057 default A rule for cards sent to a thread is added there.

### T-P4-042 · Blocked-user authorization matrix (M)

- **Slice:** S-P4-05
- **Spec:** F2 acceptance ("Blocked users cannot message the blocker, see their shared insights, or add them to circles."); API 5.4; THREAT_MODEL 8.1; M-017, M-024
- **Depends on:** T-P4-036, T-P4-041, T-P4-031, T-P4-026
- **Status:** todo
- **Goal:** Prove the F2 block rules on every social surface and keep new surfaces from skipping them.
- **Acceptance criteria:**
  - `test:authz` has a blocked-pair fixture for every messaging, friend-request, username-lookup, public-profile, circle-add and invite-redeem operation, in both directions, and fails when a social route, realtime event or push template has no blocked-pair row.
  - Direct-thread open, read and send fail in both directions; no `message.created`, `friendship.updated` or `social` push crosses the block; block events reach only the blocker.
  - The blocked user cannot add the blocker to a circle, directly or through the blocker's invite.
  - `canSeeInsights` is false for the pair in both directions.
  - Circle-thread rows assert GAP-067 option A and are marked for rewrite if product picks option B.
- **Verification:** gate; `pnpm --filter @finly/api test:authz`

### T-P4-043 · Blocks inside shared circle threads (M)

- **Slice:** S-P4-05
- **Spec:** F2 acceptance; F7; API 3.4; DATA_MODEL `thread` policy; GAP-067
- **Depends on:** T-P4-042
- **Status:** blocked (GAP-067)
- **Goal:** Apply product's answer on what a block does inside a circle thread both users share.
- **Acceptance criteria:**
  - If option B: the blocked user's messages and reactions are withheld from the blocker's reads, hints and pushes in shared circle threads, while bill cards, system events and obligations stay visible to both (API 3.4); the `thread` policy, the realtime fan-out and the matrix rows change accordingly.
  - If option A: the option A rows of T-P4-042 become final and the gap is closed in the planning documents.
- **Verification:** gate; db; api; `pnpm --filter @finly/mobile test:e2e`

## S-P4-06 Deep links and deferred invite links

### T-P4-044 · Link routing and web fallback pages (M)

- **Slice:** S-P4-06
- **Spec:** §4 Deep links ("universal links on iOS, app links on Android, and a web fallback"); ADR-042; fact MOB-07; M-071, M-090
- **Depends on:** T-P4-011, T-P4-031, S-P0-08
- **Status:** todo
- **Goal:** Friend and invite links open the right screen in the app, and a safe web page otherwise.
- **Acceptance criteria:**
  - Expo Router routes for friend links and circle invite links with full hrefs (fact MOB-07); parameters are parsed with the `links` module, and anything invalid opens Beranda. A link only navigates; every action needs a tap in the app (M-071).
  - `apps/web` fallback pages for both link kinds are `noindex`, send `Referrer-Policy: no-referrer` and a CSP (M-090), show no circle or profile data to anonymous visitors, and read the invite token from the fragment and remove it from the address bar. They offer "open in app" and store links from remote config, which stay empty until Finly's listings exist (S-P8-05).
  - Signed-in web users who open an invite link see the preview and can join on the web.
  - Unit tests of the route table; web E2E of both fallback pages.
- **Verification:** gate; `pnpm --filter @finly/mobile test`; `pnpm --filter @finly/web test:e2e`

### T-P4-045 · Universal Links and App Links on the dev domain (M)

- **Slice:** S-P4-06
- **Spec:** §4 Deep links; ADR-042; GAP-044; M-071, M-072
- **Depends on:** T-P4-044, S-P0-12
- **Status:** todo
- **Goal:** Links on the dev domain open installed development builds on Android and iOS.
- **Acceptance criteria:**
  - `apps/web` serves `apple-app-site-association` and `assetlinks.json` on the dev domain for the development and preview build identities, and the app config declares associated domains and verified Android intent filters. The file formats and Expo config keys are not in VERIFIED_FACTS: they are confirmed from Apple, Android and Expo SDK 57 documentation here and cited in the ADR-042 amendment.
  - On Android and iOS development builds, a friend link and an invite link open the app on the right screen; without the app they open the web fallback.
  - The device test records whether the URL fragment reaches the app on each platform; if not, the invite link format of T-P4-031 is amended before merge.
  - `check:android-manifest` passes.
- **Verification:** gate; `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/mobile check:android-manifest`; `eas build --profile development --platform android`; `eas build --profile development --platform ios`
- **Notes:** Production association files wait for GAP-044 (T-P4-050).

### T-P4-046 · Invite handoff codes (M)

- **Slice:** S-P4-06
- **Spec:** §4 Deep links ("implement deferred deep links (invite, install, then land in the right circle or bill)"); ADR-042; M-026
- **Depends on:** T-P4-031
- **Status:** todo
- **Goal:** Give the web landing page an opaque, short-lived, single-use code that carries an invite across an app install (M-026).
- **Acceptance criteria:**
  - `POST /v1/invite-handoffs` (no principal, `idem: none`, rate limit `invite` per IP) exchanges a valid invite token for a random handoff code, stored as a hash with a short expiry from remote config (engineering default); invalid tokens get the uniform `404`.
  - Preview and redeem accept `handoffCode` in place of `token`; redeem consumes it (single use), preview does not.
  - The new table and schemas are added to DATA_MODEL.md and API.md in the same PR, with an ADR-042 amendment; `retention-purge` deletes expired codes.
  - The code never reaches Finly server logs or analytics (`test:scrub`).
  - Integration tests for expiry, single use and the rate limit.
- **Verification:** gate; db; contract; api; scrub

### T-P4-047 · Android deferred invite through Install Referrer (M)

- **Slice:** S-P4-06
- **Spec:** §4 Deep links ("with the Play Install Referrer on Android"); ADR-042; facts android-16-install-referrer, android-20-firebase-dynamic-links; M-026, M-071, M-072
- **Depends on:** T-P4-046, T-P4-045
- **Status:** todo
- **Goal:** After installing from an invite link on Android, the first run lands in the right circle.
- **Acceptance criteria:**
  - A local Expo module wraps `com.android.installreferrer:installreferrer` 2.2 (fact android-16-install-referrer). It reads the referrer once on first run, extracts only the handoff code and never logs the referrer. No attribution SDK is added (fact android-20-firebase-dynamic-links).
  - On Android the landing page links to Finly's Play listing with the handoff code as the referrer. The listing URL parameter is not in VERIFIED_FACTS and is confirmed from the Install Referrer documentation here.
  - After sign-in on first run, the app shows the invite preview, joins after a tap, and lands in the circle with a full href.
  - Debug builds accept a test referrer source for tests; release builds do not, checked by a unit test on the build configuration.
  - Kotlin unit tests for parsing; an instrumentation test with the test source; `check:android-manifest` passes.
- **Verification:** gate; `pnpm --filter @finly/mobile test:android`; `pnpm --filter @finly/mobile test:android:device`; `pnpm --filter @finly/mobile check:android-manifest`; `eas build --profile development --platform android`
- **Notes:** A real Play install is proven in T-P4-049.

### T-P4-048 · iOS invite code and "Punya kode undangan?" (S)

- **Slice:** S-P4-06
- **Spec:** §4 Deep links ("a web landing handoff on iOS"); ADR-042; M-071
- **Depends on:** T-P4-046, T-P4-044
- **Status:** todo
- **Goal:** iOS users carry an invite across the install by copying a code.
- **Acceptance criteria:**
  - On iOS the landing page shows the handoff code with a copy button and the App Store link from remote config.
  - After sign-in on first run, and on the join screen, the app offers "Punya kode undangan?" with a text field and a paste button that reads the clipboard only when tapped. The clipboard module is unverified in VERIFIED_FACTS and is chosen and justified here.
  - A valid code shows the preview and joins after a tap; an invalid one shows one neutral message.
  - E2E on an iOS simulator: open the landing page, copy the code, install the development build, paste, and land in the circle.
- **Verification:** gate; `pnpm --filter @finly/mobile test:e2e`; `eas build --profile development --platform ios`

### T-P4-049 · Install Referrer from a Play internal-testing install (S)

- **Slice:** S-P4-06
- **Spec:** §4 Deep links; ADR-042; facts android-16-install-referrer, android-21-developer-verification-indonesia
- **Depends on:** T-P4-047
- **Status:** blocked (GAP-040, GAP-041)
- **Goal:** Prove the Android deferred path with a real install from Google Play.
- **Acceptance criteria:**
  - A build on the Play internal testing track. On a device without Finly, opening an invite link, installing from Play and opening the app lands in the circle.
  - The referrer is read once; a second launch does not join again.
  - The run is recorded in `docs/PROGRESS.md`.
- **Verification:** an `eas build` for the Play internal testing track; `eas submit --platform android`; the recorded device run
- **Notes:** Internal testing needs the organization Play account (GAP-040) and Android developer verification, which starts in Indonesia on 2026-09-30 (GAP-041).

### T-P4-050 · Link association on the production domain (S)

- **Slice:** S-P4-06
- **Spec:** §4 Deep links; ADR-042; GAP-044
- **Depends on:** T-P4-045
- **Status:** blocked (GAP-044)
- **Goal:** Serve link association on Finly's production web domain.
- **Acceptance criteria:**
  - Association files on the production domain for the production build identities; the host list in the `links` module and remote config updated.
  - Links verified on Android and iOS production-profile builds.
- **Verification:** gate; `eas build --profile production --platform android`; `eas build --profile production --platform ios`; the recorded device run

## S-P4-07 Contact discovery and first-run step 8

### T-P4-051 · Discovery hashes and the match endpoint (M)

- **Slice:** S-P4-07
- **Spec:** F2 Friends ("Phone numbers are normalized to E.164 and matched on the server with keyed hashes and strict rate limits; contacts who aren't users are never stored."); API `matchContacts`, rate limit `contact-discovery`; DATA_MODEL `phone_lookup_hashes`, 1.9 (`k_discovery`); ADR-013, ADR-044; M-060, M-064, M-089
- **Depends on:** T-P4-002, S-P1-05
- **Status:** todo
- **Goal:** Match picked phone numbers against users who allow discovery by phone, without storing any number.
- **Acceptance criteria:**
  - `phone_lookup_hashes` (definer access only) holds HMAC(`k_discovery`, E.164) with `key_version` for users with `find_by_phone` on. Rows are written or deleted in the same transaction as the setting or a phone change (S-P1-05); a one-time job backfills users who turned the setting on earlier. `k_discovery` comes from the KMS mock locally.
  - `POST /v1/contact-discovery/matches` needs an active `contact_discovery` ConsentRecord and accepts at most 20 E.164 numbers per request and 100 per day per user, with device and IP limits (API 1.8 engineering defaults). It is `idem: none` and `sensitive`, so no number reaches `idempotency_keys`.
  - `match_phone_hashes()` returns only users with `find_by_phone` on, never the caller and never across a block; the response is the index and `PublicProfile`; non-matches are discarded.
  - `test:scrub` shows no number, matched or not, in logs, traces, Sentry events or error bodies; a match-volume counter feeds M-089.
  - `test:authz` rows, including a blocked pair and missing consent.
- **Verification:** gate; db; contract; api; scrub

### T-P4-052 · Contact picker, consent and matching on mobile (M)

- **Slice:** S-P4-07
- **Spec:** F2 Friends ("opt-in contact discovery"); ADR-044, ADR-052; facts android-22-play-contacts-policy, STORE-01; GAP-025; M-060, M-072
- **Depends on:** T-P4-051, T-P4-009
- **Status:** todo
- **Goal:** Users pick contacts one by one and add the ones who use Finly.
- **Acceptance criteria:**
  - Before first use, a disclosure with an explicit "Setuju" stores a `contact_discovery` ConsentRecord with its version; the user can withdraw it in the privacy settings.
  - The system contact picker selects contacts one by one with no select-all, and iOS uses the out-of-process picker (fact android-22-play-contacts-policy). The picker module is unverified in VERIFIED_FACTS: it is chosen and justified here and must not add READ_CONTACTS (ADR-052; `check:android-manifest` fails otherwise). Debug builds can inject picked contacts for E2E.
  - Numbers are normalized to E.164 on the device with the `packages/domain` normalizer (table tests for Indonesian formats); numbers that do not normalize are dropped on the device; at most 20 are sent per request.
  - Matches offer a friend request; for the others the user can share the friend link through the share sheet. Picked numbers stay in memory only.
  - The web offers link sharing only.
- **Verification:** gate; `pnpm --filter @finly/mobile test`; `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/mobile check:android-manifest`
- **Notes:** Full address-book matching is out unless GAP-025 picks option B, which would need a new task and the Play declaration.

### T-P4-053 · First-run step 8 (M)

- **Slice:** S-P4-07
- **Spec:** F9 step 8 ("Optional contact discovery, then invite friends or create a first circle."); F9 first run ("resumable, skippable where it makes sense, each step measured"); API `OnboardingState` step `contacts_or_circle`; ADR-047; M-065
- **Depends on:** T-P4-052, T-P4-011, T-P4-033, T-P4-035, S-P1-09
- **Status:** todo
- **Goal:** Finish the first-run flow with discovery, invitations or a first circle.
- **Acceptance criteria:**
  - Step 8 on mobile: optional discovery (T-P4-052), then invite friends (share the friend link) or create a first circle (the T-P4-033 flow). Each part can be skipped; the state is saved with `PUT /v1/me/onboarding` and resumes after a restart.
  - The goal choice from step 4 orders the step as in S-P1-09.
  - On the web: invite friends or create a circle, without the picker.
  - One catalogued analytics event per part, with enum properties only (ADR-047); `test:scrub` passes.
  - E2E: a new DEMO user skips discovery and creates a first circle; another skips the step, which is stored as `skipped`.
- **Verification:** gate; scrub; `pnpm --filter @finly/mobile test:e2e`; `pnpm --filter @finly/web test:e2e`

## Hand-offs and new questions

**To later phases** (each receiving task must include the item):

- S-P5-01: the open-obligation check on archive (`409 circle_has_open_balances`, T-P4-032); "Sudah keluar" members on bills with open balances (T-P4-030, T-P4-034); the `bill` room join check (T-P4-005); public profiles of bill co-participants (T-P4-003); `bill_card` messages and `bill` report targets (T-P4-012, T-P4-037). S-P5-06 adds `payment_request` messages.
- S-P6-05: `insight_card` messages and report targets, and use of `canSeeInsights` (T-P4-041).
- S-P7-03: the notification preferences screen, categories and editable quiet hours (T-P4-020, GAP-013).
- S-P8-01 and S-P8-02: the T-P4-007 WebSocket upgrade, idle timeout and WAF rules in staging and production; production FCM, APNs and Web Push credentials and their transfer basis (T-P4-022, T-P4-023, GAP-037).

**Questions this phase adds for product** (recorded by the named task):

- The message edit and delete window: a new MISSING REQUIREMENT (T-P4-015).
- The abuse report reasons: added to GAP-016 (T-P4-037).
- The role the previous owner keeps after an ownership transfer: added to GAP-059 (T-P4-030).
- Proposed values for the circle defaults and for invite lifetime and maximum uses: listed under GAP-054 (T-P4-029, T-P4-031).

## Checkpoint

### T-P4-999 · Checkpoint (S)

- **Slice:** all P4 slices
- **Spec:** `tasks/plan.md` Checkpoint P4; §0.1 checkpoints between phases
- **Depends on:** T-P4-001 to T-P4-026, T-P4-028 to T-P4-042, T-P4-044 to T-P4-048, T-P4-051 to T-P4-053
- **Status:** todo
- **Goal:** Demonstrate and verify phase P4, then record the result before P5 starts.
- **Acceptance criteria:**
  1. Two DEMO users on different devices become friends, chat, and see messages, reactions and read state live.
  2. The blocked-user matrix passes: a blocked user cannot message the blocker, see their insights or add them to a circle. Insights are proven through the T-P4-041 policy, because insight cards arrive in S-P6-05; circle threads follow GAP-067 option A unless T-P4-043 has run.
  3. Realtime clients lose no events across a Valkey restart (T-P4-019).
  4. Push payload tests find no amounts, names or account numbers in any template.
  5. An invite link opened on a fresh install lands in the right circle on Android (install referrer) and on iOS (invite code). On Android this is shown with a development build and the test referrer source until T-P4-049 is unblocked; the Play-installed run is then recorded.
  6. Every P4 task is done, or marked blocked with its GAP id: T-P4-027 (GAP-019), T-P4-043 (GAP-067), T-P4-049 (GAP-040, GAP-041), T-P4-050 (GAP-044).
  7. `docs/PROGRESS.md` records the date, the commands run, their results and who approved; `tasks/todo.md` shows P4 done and P5 next.
- **Verification:**

```text
pnpm verify
pnpm --filter @finly/db db:check
pnpm --filter @finly/db test:rls
pnpm --filter @finly/api openapi:emit
pnpm --filter @finly/api openapi:validate
pnpm --filter @finly/api-client generate && git diff --exit-code packages/api-client
pnpm --filter @finly/api test:authz
pnpm --filter @finly/api test:integration
pnpm --filter @finly/api test:integration -- valkey-restart
pnpm turbo run test --filter=@finly/backend --filter=@finly/worker
pnpm turbo run test:scrub
pnpm --filter @finly/mobile check:android-manifest
pnpm --filter @finly/mobile test:android:device
pnpm --filter @finly/mobile test:e2e
pnpm --filter @finly/web test:e2e
pnpm --filter @finly/admin test:e2e
eas build --profile development --platform android
eas build --profile development --platform ios
```
