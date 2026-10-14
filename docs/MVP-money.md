# MVP money stream: accounts, transactions, categories (F10, F11)

Status: implemented on `mvp/money` for the MVP build profile (`docs/MVP.md`). This file lists what other streams can call and how the money model behaves. Schemas: `packages/validation/src/money.ts`.

## Endpoints (`services/api/src/modules/{accounts,transactions,categories}`)

| Route | Body / result |
|---|---|
| `GET /v1/accounts?includeArchived=true` | `{ items: AccountView[] }`: user-facing accounts only (bank, ewallet, cash, credit_card, paylater, emoney_card, investment, loan). `balanceMinor` is what the user reads (money for assets, debt as a positive number for liabilities); `ledgerBalanceMinor` is the signed sum of posted lines |
| `POST /v1/accounts` | `AccountCreateInput` (optional client `id`; `openingBalanceMinor` posts against the opening-balance account, never income) → `201 AccountView` |
| `GET/PATCH /v1/accounts/:id` | `AccountUpdateInput` (`expectedVersion` → `409 version_conflict`) |
| `POST /v1/accounts/:id/archive`, `/unarchive` | → `AccountView` |
| `POST /v1/accounts/:id/balance-adjustments` | `{ actualBalanceMinor }` ("Update saldo"/"Sesuaikan") → `201 { account, entryId \| null, deltaMinor }`; posts a Penyesuaian saldo adjustment, `entryId` null when it already matches. Capture-core's "Saldo tidak cocok → Sesuaikan" calls this |
| `GET /v1/money/summary` | `MoneySummary`: net worth, balances by subtype, this month's spending and income vs last month (to date and total), top 3 categories |
| `GET /v1/transactions` | Filters `accountId`, `categoryId` (children included), `type`, `source`, `tag` (comma lists or repeated), `minAmountMinor`, `maxAmountMinor`, `from`/`to` (local days), `q`, `status`, `billId`, `cursor`, `limit` → `{ items: TransactionView[], nextCursor, dayTotals }` |
| `GET /v1/transactions/meta` | Last-used account (overall and per type) and recent tags |
| `POST /v1/transactions` | `TransactionCreateInput` with a client `id` (UUID): retries never duplicate (entry key `manual:<id>`) → `201 TransactionDetail` |
| `GET /v1/transactions/:id` | `TransactionDetail`: view + lines, provenance (capture link or manual), history, refunds, `supersededById`, signed attachment URL. Reversal or adjustment ids resolve to the transaction they change. **Bills: `/bills/new?fromTransaction=<id>` reads this** (amount, merchant, account, occurredAt, category) |
| `PATCH /v1/transactions/:id` | `TransactionEditInput`; returns the current version (a new id when money fields changed) |
| `DELETE /v1/transactions/:id` | Reversal; `409 transaction_has_refunds` when refunds exist. The app waits 5 s (undo) before calling it |
| `POST /v1/transactions/:id/refunds` | `{ id, amountMinor, accountId?, occurredAt? }`; credits the purchase category, never income |
| `GET /v1/transactions/:id/similar` | Same merchant, other category ("Terapkan juga ke N transaksi serupa?") |
| `POST /v1/transactions/bulk-edit` | `{ entryIds, categoryId?, addTags?, removeTags? }` → per-item results |
| `GET /v1/categories` (registry module) | Now lists through `listCategories()`: defaults with the user's overrides plus own categories; items add `sortOrder`, `isSystem`, `isArchived`; `?includeArchived=true` |
| `POST /v1/categories`, `PATCH /v1/categories/:id`, `POST /v1/categories/:id/archive` \| `unarchive` | Own categories edited in place; defaults through per-user `category_overrides`; system categories `409 category_is_system`; Lainnya cannot be archived |
| `POST /v1/categories/predict` | `{ merchant?, description?, amountMinor?, direction, isPersonTransfer? }` → `CategoryPrediction` |
| `GET/POST /v1/category-rules`, `DELETE /v1/category-rules/:id` | Rules from corrections; `applyToSimilar` recategorizes past transactions with the merchant |
| `GET /v1/tags` | `{ items: [{ name, count }] }` |
| `GET /v1/reports/month?month=YYYY-MM` (reports module) | `MonthReport` (`packages/validation/src/reports.ts`): income and spending totals for the month in the user's timezone (this month without `month`), categories per kind with subcategories rolled into their parent, `shareBp` summing to 10000, `changePct` against last month (`comparison` `to_date` while the month runs, `full_month` for a past month; null when last month had nothing), and every day's sums and transaction count. `400` for a malformed month |

Every change emits `invalidate` with keys `[['transactions'], ['accounts'], ['money']]` to the user's other devices. The app keys the month report under `['money', 'report', month]`, so the same hint refreshes it.

### Redesign additions (2026-10-14, ADR-079)

- **Account purpose:** `purpose` (up to 40 characters, optional) on `AccountView`, `AccountCreateInput` and `AccountUpdateInput`, shown on the Dompet cards and list
- **Week change:** `MoneySummary.weekChangeMinor` is net worth now minus net worth 7 days ago (posted entries only), shown as "dari minggu lalu" on Beranda
- **Payment location:** `location` on `TransactionView` and `TransactionDetail` (`{ latitude, longitude, name, address, source: 'device' | 'manual' }` or null), and on `TransactionCreateInput` and `TransactionEditInput` (coordinates come in pairs, a place needs a name or coordinates, `device` needs coordinates; `null` on edit removes it). Stored as an annotation on the root entry, carried to the new version by a money edit, never logged
- **Auto-confirmed captures:** `autoConfirmed` on every `TransactionView` (lists and detail) is true when one of the user's auto-confirm rules recorded the entry from a notification or an email without a review, also after a later edit superseded that version (`services/api/src/modules/transactions/auto-confirmed.ts` follows the edit chain to the capture link). `TransactionDetail.provenance.autoConfirmed` says the same about the capture behind the provenance line. The app shows "Otomatis" only for these entries and a neutral "Dari notifikasi" or "Dari email" for captures the user confirmed in the Review Inbox

## Model

- A transaction is a root journal entry plus the posted entries that adjust it (`adjustsEntryId`): recategorizations, bill edits, traktir. Type, amount and accounts are derived from the summed lines, so bill, settlement and capture postings of other streams render in the list without extra code (`type` `bill`, `settlement`, and so on; `editable` is false for `split_bill` and `settlement` sources: change them through the bill).
- Money edits (amount, account, date, type, fee) reverse the transaction and its adjustments and post a new version with `supersedesEntryId`; a category change posts a reclassification at the original date and moves linked refunds too; note, tags, merchant, description and attachment are annotations edited in place. Posted lines never change (database trigger).
- `predictCategory` (`core/categorize.ts`): the user's rules (longest whole-word match), the user's history with the exact normalized merchant, the seeded merchant directory (whole-word brand aliases, skipped when `isPersonTransfer`), then Lainnya with confidence 0. The directory is seeded by the `money` seed step (`services/api/src/seed/money.ts`).
- Offline: the app keeps failed creates in an outbox (secure storage on native, localStorage on web), retried every 20 s, on app focus and on `online`, cleared on sign-out.

## Tests

`services/api/src/modules/transactions/money.test.ts` (critical only): balances equal sums of posted lines, a transfer is never spending, a refund and its purchase net to zero, edit and delete post reversals, retries never duplicate, prediction order, authorization. Playwright journeys: `apps/mobile/e2e/money.spec.ts` (needs `E2E_REAL_API=1` and the DEMO seed).

## Deferred

- Recurring toggle ("Berulang", F15) and quick actions from the app icon: outside P1 to P5.
- Swipe actions and keyboard navigation in the list: long-press multi-select covers bulk edit in the MVP.
- Native date picker: a sheet with day stepper and hour/minute fields works on every platform without a native module.

## Notes for other streams

- **Bills from a transaction.** `/bills/new?fromTransaction=<id>` gets the entry id of a posted expense. When that bill is published, the payer's bill posting already credits the paying account, so the bills stream should reverse the original expense in the same database transaction (`reverseEntry(tx, userId, entryId)` from `core/ledger.ts`) to avoid counting the payment twice.
- **predictCategory inside a transaction.** `predictCategory(input, executor = db)`: pass your `tx` as the second argument when calling it inside `db.transaction(...)` (PGlite has one connection). Set `isPersonTransfer: true` for transfers to people so the global merchant directory is skipped.
- **Captured postings.** Entries posted by capture-core with `expenseEntry`/`incomeEntry`/`transferEntry` appear in Transaksi as editable transactions; set the entry's `categoryId` annotation for transfers to `transfer_antar_akun` as the money stream does, and add a `capture_links` row so the detail shows "Dari notifikasi BCA, 28 Sep 19:42".
