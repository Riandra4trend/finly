# MVP settlement stream: payment methods and settling up

Scope: F6 (sharing per circle only), F4 payer and participant actions, F8 settlement rows 3 to 6, F5 "other methods" (no Flip, no payment handoff). The binding contract stays `docs/MVP.md`.

## Endpoints

### Payment methods (`services/api/src/modules/payment-methods`)

| Route | Who | Notes |
|---|---|---|
| `GET /v1/payment-methods?includeArchived` → `MyPaymentMethodList` | owner | Masked number, full holder name, shares with circle names and member counts |
| `POST /v1/payment-methods` `PaymentMethodCreate` → `201 MyPaymentMethod` | owner, **step-up**, `423 security_locked` | `bank_account` (registry bank, 5 to 20 digits unless the registry row sets a length), `ewallet` (registry e-wallet, phone stored as `08…` or an ID), `qris_image` (`qrisFileId` from `POST /v1/files` purpose `qris`; decoded server-side with jsQR, EMVCo TLV + CRC-16 in tag 63 checked, personal codes accepted, payload stored encrypted and never modified). Optional `circleIds` to share at once. `409 payment_method_duplicate` |
| `GET /v1/payment-methods/:id` | owner | |
| `PATCH /v1/payment-methods/:id` `PaymentMethodUpdate` | owner, step-up, lock | A new number, provider or holder name bumps `version`, sets `detailsChangedAt`, writes a change log (field names only), notifies people who owe the owner and can see the method ("Rekening pembayar berubah"), and adds a circle feed item |
| `POST /v1/payment-methods/:id/archive` | owner, step-up, lock | Revokes every circle share |
| `PUT /v1/payment-methods/order` `{ ids }` | owner | Reorder |
| `PUT /v1/payment-methods/:id/shares` `{ circleIds }` | owner; step-up only when adding circles | Revocation is immediate (no PIN). The first method shared with a circle becomes its default |
| `PUT /v1/payment-methods/:id/default` `{ circleId, isDefault }` | owner | Default per circle |
| `GET /v1/payment-methods/:id/audience` → `PaymentMethodAudience` | owner | "Siapa yang bisa lihat": every circle, shared flag, members who can see it (blocked users excluded) |
| `POST /v1/payment-methods/:id/reveal?context=` → `RevealedPaymentMethod` | owner or a member of a circle it is shared with, **step-up** | Full number and holder, `qrisImageUrl` (signed, original image). `409 payment_method_change_unacknowledged` for non-owners within 72 hours of a change until acknowledged. Logged in `payment_method_reveal_logs` without the number |
| `POST /v1/payment-methods/:id/acknowledge` `{ version }` | viewers who can see it | |
| `GET /v1/circles/:id/payment-methods` → `CirclePaymentMethods` | active member | My methods with `sharedHere`/`defaultHere`, others' methods masked |
| `GET /v1/users/:id/payment-methods?circleId` | any | Masked; empty unless shared with a common circle |

### Obligations (`services/api/src/modules/settlements`)

Only the debtor and the creditor of an obligation can read or act on it (404 for everyone else). Every action returns the refreshed `ObligationDetail`.

| Route | Who | Status change and postings |
|---|---|---|
| `GET /v1/obligations/:id` → `ObligationDetail` | parties | Role, bill, share breakdown, masked creditor methods in the bill's circle, change warnings, settlements, disputes, nudge times, `needsSourceAccount`, `matchSuggestion`, my money accounts, allowed `actions` |
| `POST …/mark-paid` `MarkPaidInput` | debtor; open or disputed → `marked_paid` | Row 3 (participant pays, fee expense when `feeMinor`), masked destination snapshot, optional proof file (purpose `proof`) and reference |
| `POST …/dispute` `{ itemId?, comment }` | debtor; open → `disputed` | `bill_disputes` row; payer and bill creator notified |
| `POST …/request-payment-info` | debtor | "Minta info pembayaran": notifies the payer (once per 12 hours) |
| `POST …/acknowledge-payment` `{ sourceAccountId? }` | debtor after a payer-first confirmation | Voids the pending row-4a entry and posts row 3 with the chosen account |
| `POST …/confirm` `{ receivingAccountId?, captureCandidateId? }` | creditor; open or marked_paid → `confirmed` | Row 4. Without a prior mark: a confirmed settlement plus a pending row-4a entry for the debtor. With `captureCandidateId`: the captured credit is linked (`capture_links`, candidate `confirmed`), never counted twice |
| `POST …/cash` `{ receivingAccountId? }` | creditor; open or disputed → `confirmed` | "Terima tunai", row 4 into a cash account |
| `POST …/reject-mark` `{ note? }` | creditor; marked_paid → open | "Belum masuk": reverses the debtor's row-3 entry |
| `POST …/traktir` | creditor; open or disputed → `forgiven` | Row 5 (payer: Sosial & Traktiran vs receivable) and row 6 (participant: payable vs the account holding their share, "Ditraktir <name>") |
| `POST …/reject-dispute` | creditor; disputed → open | "Tolak koreksi" |
| `POST …/nudge` | creditor | "Ingatkan": `429 nudge_too_soon` within 12 hours, `422 quiet_hours` 21:00 to 08:00 in the debtor's timezone, `422 guest_cannot_be_nudged` |
| `GET /v1/settlement-matches` → `SettlementMatchList` | own | Pending captured credits whose `suggestion` is a settlement match on one of my open obligations |

A bill becomes `settled` when none of its obligations is outstanding. Every action sends notifications and circle feed items after commit, `obligation:updated` to both parties and the bill room, and `invalidate` with `['obligations', id]`, `['bills']`, `['bills', billId]`, `['bills-summary']`, `['settlement-matches']`. No account number, holder name or captured text is sent over sockets, in notifications or in logs.

### Reminders

`modules/reminders` + job `settlement-reminders` (every 15 minutes): for open obligations of published bills, one reminder per due day of the circle's `reminderDays` (default 1, 3, 7 days after publishing), never in the debtor's quiet hours and not within 12 hours of a manual nudge; overdue days are marked sent together (no bursts).

### `suggestSettlementMatch` (`core/settlement-match.ts`)

Open or marked obligations where the user is the creditor, with the exact amount and currency, created before the credit (10-minute skew). The counterparty name is compared with the debtor's display name, username and payment-method holder names (`nameSimilarity` in `@finly/domain`, threshold 0.6); without a name, a single candidate gets confidence 0.5. Capture-core stores the result as the candidate's `suggestion` (`{ type: 'settlement_match', obligationId, debtorUserId, confidence }`).

## App

- Routes: `/payment-methods` (list, reorder, archived), `/payment-methods/new`, `/payment-methods/<id>` (reveal and copy with PIN, QRIS view, default per circle, "Bagikan info rekening", edit, archive), `/payment-methods/<id>/edit`, `/payment-methods/<id>/audience` ("Siapa yang bisa lihat"), `/settle/<obligationId>` (participant pay sheet or payer actions by role), `/settle/<obligationId>/paid` (mark paid with proof OCR pre-fill).
- Registries: Akun section `payment-methods` ("Rekening & e-wallet"), circle tab `payment-methods` ("Rekening"), Beranda widget `settlement.matches` (auto-match banner, hidden when empty). i18n namespace `settlement`.
- "Ubah bagian" opens `/bills/<id>/edit` (bill lifecycle stream). Proof OCR calls `POST /v1/ocr/text` (receipts stream) and silently skips pre-fill when it is unavailable.

## Decisions (MVP)

- QRIS images are decoded on the server (jsQR with pngjs and jpeg-js; JPEG and PNG only) so the stored payload matches the uploaded image on every platform. The original image is shown and saved; nothing is re-rendered.
- Adding a circle share needs step-up (it widens who can open the number); revoking never waits for a PIN.
- Reveal is also required for QRIS images, so every full-detail view is behind step-up and logged.
- When the payer confirms before the participant marked it, the participant gets a pending row-4a entry on a guessed account and picks the real source account on the pay sheet ("Dari akun mana kamu bayar?"). When a user has no money account at all, a "Tunai" cash account is created on first use.
- A nudge in quiet hours is refused with `quiet_hours` instead of being queued; scheduled reminders simply wait for the next run outside quiet hours.
- Account-number format checks are generic (digits, 5 to 20) until per-bank lengths are verified; the registry's `account_number_min/max_length` override them when set.
- "Bagikan info rekening" lets the owner send their own bank or e-wallet details through the system share sheet (copied on web without `navigator.share`), for guests and bills outside a circle.

## Tests and verification

- `services/api/src/modules/settlements/settlement.test.ts` (critical): visibility over every endpoint and socket events (non-members get nothing, no numbers in any event), step-up, change acknowledgement, revocation; postings balance for mark, confirm, confirm-first, reject and cash; Traktir on both sides; disputes; nudge limits and quiet hours; scheduled reminders; settlement match and capture linking.
- `packages/domain/src/settlement-parsers.test.ts`: QRIS EMVCo validation and CRC, transfer-proof pre-fill, name similarity (DEMO data).
- `apps/mobile/e2e/settlement.spec.ts` (real API; needs the bills and identity streams): pay with PIN reveal, mark paid, confirm, Traktir, add and share an e-wallet, a stranger gets "not found".
- Deferred: native share sheet and QRIS save on Android/iOS (no SDK here).
