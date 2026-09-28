# MVP bills stream: API and hand-over notes

Scope: F3 (create, split, publish), F4 views, F8 rows 1, 2 and 10. Voiding, edits after publishing, declines, disputes and the guest page belong to the bill lifecycle stream; settlement actions (mark paid, confirm, cash, traktir, nudges) to the settlement stream. The binding contract stays `docs/MVP.md`.

## Endpoints (`services/api/src/modules/bills`)

| Route | Who | Notes |
|---|---|---|
| `POST /v1/bills` `BillCreateInput { circleId?, title?, fromTransactionId?, receiptFileId?, selfClaim? }` → `201 { id, version }` | any user; in a circle: active member (admins only when `whoCanCreateBills = admins`) | Circle members are preselected as participants; circle settings give the split mode, rounding unit and self-claim default. `fromTransactionId` ("Split tagihan ini") pre-fills one item, the printed total (whole rupiah), equal split, and the creator as payer from the entry's paying account; the same transaction again returns the same draft |
| `GET /v1/bills/:id` → `BillDetail` | creator; participants and circle members once published; participants of a self-claim draft | Drafts carry a live `split` (computeSplit) and `duplicates`; published bills carry the stored shares of the published version and the obligations |
| `PUT /v1/bills/:id/draft` `BillDraftInput` → `BillDetail` | creator, draft only | Whole replace; `expectedVersion` → `409 version_conflict`. The creator is always a participant; an empty participants list keeps the current ones; other users must be circle members or friends (`422 participant_not_allowed`); guests cannot pay; only a payer sets their own paying account |
| `DELETE /v1/bills/:id` | creator, draft only | |
| `POST /v1/bills/:id/claims` `{ itemId, claimed, participantId? }` → `{ billId, version }`, and Socket.IO `bill:claim` `{ billId, itemId, claimed }` with ack `{ ok, version? , error? }` | participants of a self-claim draft (own participant), creator (anyone) | One row insert or delete per claim plus a version bump, so concurrent claims never overwrite each other; emits `bill:updated` to `bill:<id>` |
| `POST /v1/bills/:id/publish` `{ expectedVersion, dueOn? }` → `BillDetail` | creator | Needs 2+ participants, no blocking split issue, total > 0, an accepted difference when the printed total differs, and payers summing to the total (or the printed total when accepted). No payer → the creator paid everything |
| `PUT /v1/bills/:id/paying-account` `{ ledgerAccountId }` → `BillDetail` | that payer | After publishing, posts the payer's waiting entry |
| `GET /v1/bills?view=active\|draft\|done\|owed_to_me\|i_owe\|all&circleId&cursor&limit` → `BillList` | own bills; with `circleId` every published bill of the circle (member only) | `active` = published with an outstanding obligation; `done` = settled, void, or nothing outstanding |
| `GET /v1/bills/summary` → `DebtSummary` | own | Piutang: obligations to me that are open, marked_paid or disputed; Utang: mine that are open or disputed |
| `GET /v1/bills/context` → `BillContext` | own | Circles (with members and settings), friends (not blocked), own paying accounts |

Schemas: `packages/validation/src/bill-views.ts` (read models) and `bills.ts` (draft input).

## Publishing

In one transaction: `bill_shares` (version = `published_version`), obligations from `billSettlementPlan` (`kind 'bill_share'`, `bill_version`, `due_on`), the source entry of "Split tagihan ini" reversed, one `billPublishedEntry` per Finly user (payers without a paying account wait; guests have no ledger), `bill_versions`, `bill_events`, notifications `bill.published` (and `bill.paying_account_needed`), the circle activity `bill.published { billId, title, totalMinor, currency, participantCount, status }`. After commit: `bill:updated { billId, version }` to `bill:<id>` and `circle:<id>`, and `invalidate` with keys `['bills']`, `['bills', id]`, `['bills-summary']` to every participant.

Reusable server helpers: `loadBillGraph`, `graphToDraft`, `splitOfGraph`, `billDetail` (`graph.ts`); `publishEntryFor` (`publish.ts`), which builds one user's publish entry from shares, payers and obligations.

## App

- Routes: `(tabs)/patungan` (my bills, `?view=owed_to_me|i_owe` from Beranda), `/bills/new` (`?circleId=`, `?fromTransaction=`), `/bills/<id>` (editor, self-claim picker, or published view). The scan button opens `/bills/<id>/scan` (receipts); "Ubah tagihan" opens `/bills/<id>/edit` (lifecycle); payment rows and "Bayar sekarang" open `/settle/<obligationId>` (settlement).
- Registries: Beranda widget `bills.debts` (Piutang and Utang cards), circle tab `bills` ("Tagihan").
- `BillActivityCard` (`apps/mobile/src/features/bills/BillActivityCard.tsx`) renders a live bill card for feed items of type `bill.published`.
- Realtime: `useBillsRealtime(billId?)` refetches on `invalidate` keys starting with `bills`, on `bill:updated` and on `obligation:updated { billId }`.

## Decisions (MVP)

- A payer with no paying account gets no ledger entry until they choose one (DATA_MODEL 5.2 row 1 option); the payer view asks "Pilih akun pembayaran".
- Self-claim writes are row-level claims rather than whole-draft saves; the creator's whole-draft saves use `expectedVersion`, and the editor rebases on 409 by taking the server's assignments.
- The editor's paying accounts come from `GET /v1/bills/context` (same `ledger_accounts` as the money stream's `GET /v1/accounts`).
- Notification text names the creator and the bill title only, never amounts.
