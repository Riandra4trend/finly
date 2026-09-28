# MVP bill lifecycle stream: API, app and decisions

Scope: F3 step 9 (edits after publishing), F7 (circle balances, simplification, "Lunasi semua", members who leave, stats), F8 ("Bill edited", "Bill voided", "Bukan tagihanku", multi-payer postings), F21 (guests and the public guest page) as referenced from F3, F4 and F6. The binding contract stays `docs/MVP.md`; the bills stream's notes are in `docs/MVP-bills.md`.

## Endpoints

| Route | Who | Notes |
|---|---|---|
| `GET /v1/bills/:id/lifecycle` → `BillLifecycle` | anyone who may view the bill | `canEdit`, `canVoid`, `canDecline`, `canManageGuests`, `isPayer`, `myParticipantStatus`, `declined[]` (with reason), `leftMembers[]` ("Sudah keluar": left or removed from the bill's circle with outstanding obligations on the bill), `simplifiedObligationCount`, `versions[]` (reason, total) |
| `POST /v1/bills/:id/edit` `BillEditInput { reason, draft: BillDraftInput (expectedVersion required), dueOn? }` → `BillChangeResult` | creator; published or settled | New published version; see "Edits" |
| `POST /v1/bills/:id/void` `{ reason }` → `BillChangeResult` | creator; published or settled | See "Voids" |
| `POST /v1/bills/:id/decline` `{ reason? }` → `BillChangeResult` | a participant who is not the creator or a payer and has not paid | See "Declines" |
| `GET /v1/bills/:id/guests` → `BillGuestList` | creator or a payer (403 for other participants) | Guest name, `hasPhone`, share, obligations, link status |
| `POST /v1/bills/:id/guests/:participantId/link` → `201 GuestLinkCreated { url, token, expiresAt }` | creator or a payer; published bill | 256-bit token (`randomToken`), stored as SHA-256; older links of that guest are revoked; lifetime 30 days |
| `DELETE /v1/bills/:id/guests/:participantId/link` | creator or a payer | Revokes |
| `GET /v1/guest/:token` → `GuestBillView` | public (the token is the capability) | Bill title, merchant, date, total, status; the guest's name, own share breakdown and obligations; the creditor's display name and masked methods shared with the bill's circle (`BCA •••• 7890`, holder initials); never account numbers, phone numbers or other people's shares. 404 unknown or revoked, 410 expired |
| `POST /v1/guest/:token/mark-paid` `{ obligationId? }` → `GuestBillView` | public | Open or disputed guest obligations → `marked_paid` with a `settlements` row (`status 'marked'`, `method 'other'`, `markedBy` NULL); notifies the creditor (`settlement.marked`, route `/settle/<id>`), feed item. The payer confirms with the settlement stream's confirm action |
| `POST /v1/payment-info/share` → `SharePaymentInfo` | caller, `requireStepUp` | The caller's own bank and e-wallet details in full (logged as reveals) for "Bagikan info rekening" |
| `GET /v1/circles/:id/balances` → `CircleBalances` | active member | Net per party (`user:<id>`, `guest:<participantId>`; kinds member, left, guest, outsider), who owes whom (one netted transfer per pair), outstanding count and total, marked-but-unconfirmed count, simplification summary |
| `GET /v1/circles/:id/simplify` → `SimplifyPreview` | active member | Before (netted pairs), after (greedy plan), every net before and after, `stateHash` |
| `POST /v1/circles/:id/simplify` `{ stateHash }` → `SimplifyResult` | active member; circle setting `simplifyDebts` on | `409 simplify_disabled`, `409 balances_changed`, `422 nothing_to_simplify` |
| `GET /v1/circles/:id/settle-all` → `SettleAll` | active member | The viewer's pairs: direction, netted amount, obligation ids, `obligationId` when one obligation already covers the pair |
| `POST /v1/circles/:id/settle-all/prepare` `{ counterpartyUserId }` → `{ obligationId, settled }` | active member | Consolidates the pair's open obligations into one `simplified` obligation (or cancels them when they net to zero) so `/settle/<obligationId>` can open it |
| `GET /v1/circles/:id/stats?month=YYYY-MM` → `CircleStats` | active member | Spent together in the month (Asia/Jakarta), bill count, top 5 places (merchant, else title) by visits |

Schemas: `packages/validation/src/lifecycle.ts`.

## Rules

**Outstanding** means `open` or `disputed`. Circle nets, who owes whom and "Lunasi semua" are sums of outstanding obligations (never stored numbers); `marked_paid` is shown separately as waiting for confirmation.

**Edits** (DATA_MODEL 5.2 row 7). Participants are updated in place (a user already on the bill keeps their participant row, so a re-added decliner is reactivated); people taken off the bill get participant status `removed` (their rows stay because shares and obligations reference them). Items are updated in place and removed items detach from disputes. The split is validated like publishing. New `bill_shares` rows for the new published version; `bill_versions` keeps the snapshot and the reason. Obligations per pair of participants: the new settlement plan (`billSettlementPlan`, so multi-payer bills follow the plan) is the target; obligations whose value stands (`marked_paid`, `confirmed`, `forgiven`, or cancelled by simplification) keep their amount, and the rest of the target is one open obligation, updated in place when an open one in that direction exists, otherwise superseded and reissued. It is a `bill_adjustment` when something already stands and may run from the payer back to the participant (a refund). A refund owed to a guest cannot be an obligation (no account): it stays in the payer's books as a payable to that guest. Ledger: per user, the bill posting vector (their bill-linked `split_bill` entries without obligation, settlement or simplification links, reversals included) is compared with the vector the new version implies, and one adjustment entry `bill.edited:<bill>:<version>:<user>` posts the differences only. A changed date reverses the old entries and posts the whole vector at the new date. Open disputes on the bill are resolved. Notifications `bill.edited` to everyone whose share or obligations changed (with the reason), `bill.adjustment` to debtors of a new adjustment obligation; feed `bill.edited`.

**Voids** (row 8). Every counted bill entry of every user is reversed (publish, edits, forgiveness); settlement entries stay. Each payer with a paying account keeps the payment to the merchant as their own expense (`bill.voided:<payerParticipant>:<version>:<user>`). Open and disputed obligations are cancelled (`voided`); `marked_paid` and `confirmed` ones get a refund `bill_adjustment` obligation from the creditor back to the debtor (users only), with one reclassification per user (`bill.voided:<bill>:<version>:<user>`: creditor Dr Rcv[d] Cr Pay[d], debtor Dr Rcv[p] Cr Pay[p]). Guest links are revoked. Notifications `bill.voided` and `bill.refund_due`; feed `bill.voided`.

**Declines** (row 9). Refused for the creator, payers, and anyone who already paid (`409 decline_after_payment`). The creator is notified first (`bill.declined`, route to the edit screen), then the decliner's bill entries are reversed, their obligations cancelled (`declined`) and the participant marked `declined`. The payer's receivable stays until the creator publishes a new version.

**Simplification and "Lunasi semua"** (DATA_MODEL 5.3). Only `open` obligations between two users are moved, never guests' and never obligations of a bill whose payer entry still waits for a paying account; simplification also needs both users to be active members. Replacing obligations writes a `debt_simplifications` row, cancels the old obligations (`simplified`), creates `simplified` obligations (`bill_id` NULL, `circle_id` set) and posts one reclassification per member whose books change (`circle.simplified:<simplification>:1:<user>`), moving Rcv/Pay between counterparties with no income or spending.

## App

- `/bills/<id>/edit`: the bills editor's steps (`ItemsStep`, `PeopleStep`, `SplitStep`, `SummaryStep`) on a local draft; "Simpan perubahan" opens a sheet with each person's share before and after and a required reason.
- `BillLifecyclePanel` (`apps/mobile/src/features/lifecycle`), rendered by the bills stream's `PublishedBill`: void banner, declines with "Ubah tagihan untuk membagi ulang", "Sudah keluar", guests (share link via the OS share sheet, or clipboard on web; revoke), "Bagikan info rekening" (PIN through `useStepUp`, then the share sheet), "Bukan tagihanku", "Batalkan tagihan", "Riwayat perubahan".
- Circle tab `lifecycle.balances` ("Saldo", order 30): my net, who owes whom with Sudah keluar / Tamu / Bukan anggota labels, per-person nets, "Lunasi semua" (prepare, then `/settle/<obligationId>`), "Sederhanakan utang" preview and apply, stats.
- `/g/<token>`: the public guest page; `/circles/<id>?tab=lifecycle.balances` opens the Saldo tab directly.
- Playwright: `apps/mobile/e2e/lifecycle.spec.ts` (real API journeys with injected sessions, plus a mocked guest page).

## Decisions (MVP)

- Guest link lifetime 30 days (GAP-017 leaves it open); one active link per guest; the token travels in the path `/g/<token>` (the app route contract) rather than the URL fragment of ADR-043.
- Guest phone numbers are sealed with AES-256-GCM (`sealGuestPhone`, context `bill_participant.guest_phone`) in the bills module's draft save and opened only for the bill creator.
- "Bagikan info rekening" is provisional: the payer's own details are revealed after step-up and the message is built on the device; nothing is sent to the guest by Finly.
- Any active member may apply a simplification once the circle's `simplifyDebts` setting is on (the result keeps every net, so it harms no one); it applies only when it needs fewer transfers than netting each pair (the greedy plan is not always shorter).
- "Lunasi semua" consolidates a pair into one `simplified` obligation so the settlement pay sheet, which works per obligation, can pay the pair in one transfer.
- An edit does not change the circle, currency or "Split tagihan ini" source; the creator's paying account may change (the payment moves to the new account).
- Known gaps: a payer who still waits for a paying account on a bill that was edited after someone paid gets the settlement stream's publish entry for the current version only; forgiving a `simplified` obligation is the settlement stream's rule; circle deletion rules stay with the social stream.
