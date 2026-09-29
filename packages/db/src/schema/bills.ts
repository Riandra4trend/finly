// Bills, items, charges, discounts, participants, assignments, payers, shares,
// obligations, settlements, versions, events, disputes, guest tokens, nudges (F3, F4, F7, F8, F21).
import type { ChargeBase, ChargeKind, ParticipantShare, SplitMode } from '@finly/domain';
import type { BBox, BillStatus, ObligationKind, ObligationStatus, SettlementMethod } from '@finly/validation';
import { boolean, date, index, integer, jsonb, pgTable, primaryKey, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { circles, debtSimplifications } from './circles.ts';
import { createdAt, minor, pk, ts, updatedAt, version } from './_columns.ts';
import { files } from './files.ts';
import { users } from './identity.ts';

export const bills = pgTable(
  'bills',
  {
    id: pk(),
    circleId: uuid('circle_id').references(() => circles.id),
    creatorId: uuid('creator_id')
      .notNull()
      .references(() => users.id),
    title: text('title').notNull(),
    merchant: text('merchant'),
    occurredAt: ts('occurred_at').notNull(),
    currency: text('currency').notNull().default('IDR'),
    status: text('status').$type<BillStatus>().notNull().default('draft'),
    /** Increments on every saved draft and every published version (optimistic concurrency). */
    version: version(),
    /** Published version number (1 at first publish; edits after publishing increment it). */
    publishedVersion: integer('published_version').notNull().default(0),
    splitMode: text('split_mode').$type<SplitMode>().notNull().default('by_item'),
    roundingUnitMinor: integer('rounding_unit_minor').notNull().default(100),
    categoryCode: text('category_code').notNull().default('makan_di_luar'),
    printedTotalMinor: minor('printed_total_minor'),
    /** Computed total of the current version. */
    totalMinor: minor('total_minor').notNull().default(0),
    isDifferenceAccepted: boolean('is_difference_accepted').notNull().default(false),
    splitRemainderEqually: boolean('split_remainder_equally').notNull().default(false),
    selfClaim: boolean('self_claim').notNull().default(false),
    receiptFileId: uuid('receipt_file_id').references(() => files.id),
    /** "Split tagihan ini": the journal entry the bill was created from (converted at publish). */
    sourceEntryId: uuid('source_entry_id'),
    note: text('note'),
    dueOn: date('due_on'),
    isDemo: boolean('is_demo').notNull().default(false),
    publishedAt: ts('published_at'),
    settledAt: ts('settled_at'),
    voidedAt: ts('voided_at'),
    voidReason: text('void_reason'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('bills_circle_idx').on(t.circleId, t.status), index('bills_creator_idx').on(t.creatorId, t.status)],
);

export const billItems = pgTable(
  'bill_items',
  {
    id: pk(),
    billId: uuid('bill_id')
      .notNull()
      .references(() => bills.id),
    position: integer('position').notNull(),
    name: text('name').notNull(),
    qty: integer('qty').notNull().default(1),
    unitPriceMinor: minor('unit_price_minor').notNull(),
    lineTotalMinor: minor('line_total_minor'),
    discountMinor: minor('discount_minor'),
    taxInclusive: boolean('tax_inclusive').notNull().default(false),
    bbox: jsonb('bbox').$type<BBox>(),
  },
  (t) => [index('bill_items_bill_idx').on(t.billId)],
);

export const billCharges = pgTable(
  'bill_charges',
  {
    id: pk(),
    billId: uuid('bill_id')
      .notNull()
      .references(() => bills.id),
    position: integer('position').notNull(),
    kind: text('kind').$type<ChargeKind>().notNull(),
    label: text('label'),
    rateBps: integer('rate_bps'),
    amountMinor: minor('amount_minor'),
    base: text('base').$type<ChargeBase>().notNull().default('subtotal'),
  },
  (t) => [index('bill_charges_bill_idx').on(t.billId)],
);

export const billDiscounts = pgTable(
  'bill_discounts',
  {
    id: pk(),
    billId: uuid('bill_id')
      .notNull()
      .references(() => bills.id),
    position: integer('position').notNull(),
    label: text('label'),
    amountMinor: minor('amount_minor'),
    rateBps: integer('rate_bps'),
  },
  (t) => [index('bill_discounts_bill_idx').on(t.billId)],
);

export const billParticipants = pgTable(
  'bill_participants',
  {
    id: pk(),
    billId: uuid('bill_id')
      .notNull()
      .references(() => bills.id),
    /** Allocation tie-break order. */
    position: integer('position').notNull(),
    /** NULL for a guest. */
    userId: uuid('user_id').references(() => users.id),
    guestName: text('guest_name'),
    guestPhone: text('guest_phone'),
    weight: integer('weight').notNull().default(1),
    customAmountMinor: minor('custom_amount_minor'),
    percentageBps: integer('percentage_bps'),
    /** "declined" after "Bukan tagihanku" (F8). */
    status: text('status').$type<'active' | 'declined' | 'removed'>().notNull().default('active'),
    declinedAt: ts('declined_at'),
  },
  (t) => [index('bill_participants_bill_idx').on(t.billId), index('bill_participants_user_idx').on(t.userId)],
);

export const itemAssignments = pgTable(
  'item_assignments',
  {
    billId: uuid('bill_id')
      .notNull()
      .references(() => bills.id),
    itemId: uuid('item_id')
      .notNull()
      .references(() => billItems.id),
    participantId: uuid('participant_id')
      .notNull()
      .references(() => billParticipants.id),
    weight: integer('weight').notNull().default(1),
  },
  (t) => [primaryKey({ columns: [t.itemId, t.participantId] }), index('item_assignments_bill_idx').on(t.billId)],
);

export const billPayers = pgTable(
  'bill_payers',
  {
    id: pk(),
    billId: uuid('bill_id')
      .notNull()
      .references(() => bills.id),
    participantId: uuid('participant_id')
      .notNull()
      .references(() => billParticipants.id),
    amountPaidMinor: minor('amount_paid_minor').notNull(),
    /** The payer's own paying account; set only by that payer. */
    ledgerAccountId: uuid('ledger_account_id'),
    /** Exact captured principal when a captured debit supplied the payment (ADR-007). */
    capturedPrincipalMinor: minor('captured_principal_minor'),
  },
  (t) => [uniqueIndex('bill_payers_participant_key').on(t.billId, t.participantId)],
);

export const billShares = pgTable(
  'bill_shares',
  {
    id: pk(),
    billId: uuid('bill_id')
      .notNull()
      .references(() => bills.id),
    version: integer('version').notNull(),
    participantId: uuid('participant_id')
      .notNull()
      .references(() => billParticipants.id),
    itemsSubtotalMinor: minor('items_subtotal_minor').notNull(),
    discountMinor: minor('discount_minor').notNull(),
    chargesMinor: minor('charges_minor').notNull(),
    roundingMinor: minor('rounding_minor').notNull(),
    totalMinor: minor('total_minor').notNull(),
    /** The "kenapa segini?" breakdown from computeSplit. */
    breakdown: jsonb('breakdown').$type<ParticipantShare>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('bill_shares_version_key').on(t.billId, t.version, t.participantId)],
);

export const obligations = pgTable(
  'obligations',
  {
    id: pk(),
    /** NULL for obligations created by circle debt simplification. */
    billId: uuid('bill_id').references(() => bills.id),
    circleId: uuid('circle_id').references(() => circles.id),
    kind: text('kind').$type<ObligationKind>().notNull().default('bill_share'),
    debtorParticipantId: uuid('debtor_participant_id').references(() => billParticipants.id),
    /** NULL when the debtor is a guest. */
    debtorUserId: uuid('debtor_user_id').references(() => users.id),
    creditorUserId: uuid('creditor_user_id')
      .notNull()
      .references(() => users.id),
    creditorParticipantId: uuid('creditor_participant_id').references(() => billParticipants.id),
    amountMinor: minor('amount_minor').notNull(),
    currency: text('currency').notNull().default('IDR'),
    status: text('status').$type<ObligationStatus>().notNull().default('open'),
    /** Bill version that created it. */
    billVersion: integer('bill_version'),
    version: version(),
    dueOn: date('due_on'),
    lastNudgedAt: ts('last_nudged_at'),
    /** Scheduled reminders already sent (days after publish, F4). */
    remindersSent: integer('reminders_sent').array(),
    cancelReason: text('cancel_reason').$type<'superseded' | 'voided' | 'declined' | 'simplified'>(),
    simplificationId: uuid('simplification_id').references(() => debtSimplifications.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('obligations_bill_idx').on(t.billId),
    index('obligations_debtor_idx').on(t.debtorUserId, t.status),
    index('obligations_creditor_idx').on(t.creditorUserId, t.status),
    index('obligations_circle_idx').on(t.circleId, t.status),
  ],
);

/** A masked snapshot of where the money was sent (never the full number). */
export interface DestinationSnapshot {
  paymentMethodId: string | null;
  kind: string | null;
  providerName: string | null;
  last4: string | null;
  holderName: string | null;
}

export const settlements = pgTable(
  'settlements',
  {
    id: pk(),
    obligationId: uuid('obligation_id')
      .notNull()
      .references(() => obligations.id),
    amountMinor: minor('amount_minor').notNull(),
    currency: text('currency').notNull().default('IDR'),
    method: text('method').$type<SettlementMethod>().notNull(),
    destination: jsonb('destination').$type<DestinationSnapshot>(),
    proofFileId: uuid('proof_file_id').references(() => files.id),
    status: text('status').$type<'marked' | 'confirmed' | 'rejected'>().notNull(),
    /** When the money moved (proof OCR, capture, or mark time). */
    occurredAt: ts('occurred_at').notNull(),
    markedBy: uuid('marked_by').references(() => users.id),
    markedAt: ts('marked_at'),
    confirmedBy: uuid('confirmed_by').references(() => users.id),
    confirmedAt: ts('confirmed_at'),
    rejectedAt: ts('rejected_at'),
    note: text('note'),
    /** Participant's source account and payer's receiving account (ledger account ids). */
    sourceAccountId: uuid('source_account_id'),
    receivingAccountId: uuid('receiving_account_id'),
    matchedCaptureCandidateId: uuid('matched_capture_candidate_id'),
    /** Transfer fee the participant paid on top (F8 row 3 fee expense). */
    feeMinor: minor('fee_minor').notNull().default(0),
    /** Bank reference from the proof (OCR pre-fill or typed). */
    reference: text('reference'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('settlements_obligation_idx').on(t.obligationId)],
);

export const billVersions = pgTable(
  'bill_versions',
  {
    id: pk(),
    billId: uuid('bill_id')
      .notNull()
      .references(() => bills.id),
    version: integer('version').notNull(),
    snapshot: jsonb('snapshot').$type<Record<string, unknown>>().notNull(),
    reason: text('reason'),
    createdBy: uuid('created_by').references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('bill_versions_key').on(t.billId, t.version)],
);

export const billEvents = pgTable(
  'bill_events',
  {
    id: pk(),
    billId: uuid('bill_id')
      .notNull()
      .references(() => bills.id),
    type: text('type').notNull(),
    actorId: uuid('actor_id').references(() => users.id),
    data: jsonb('data').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [index('bill_events_bill_idx').on(t.billId, t.createdAt)],
);

/** "Ajukan koreksi" (F4). */
export const billDisputes = pgTable(
  'bill_disputes',
  {
    id: pk(),
    billId: uuid('bill_id')
      .notNull()
      .references(() => bills.id),
    obligationId: uuid('obligation_id').references(() => obligations.id),
    participantId: uuid('participant_id').references(() => billParticipants.id),
    itemId: uuid('item_id').references(() => billItems.id),
    comment: text('comment').notNull(),
    status: text('status').$type<'open' | 'resolved' | 'rejected'>().notNull().default('open'),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    resolvedBy: uuid('resolved_by').references(() => users.id),
    resolvedAt: ts('resolved_at'),
    createdAt: createdAt(),
  },
  (t) => [index('bill_disputes_bill_idx').on(t.billId)],
);

/** Guest bill links /g/<token> (F21; ADR-043). */
export const guestAccessTokens = pgTable(
  'guest_access_tokens',
  {
    id: pk(),
    billId: uuid('bill_id')
      .notNull()
      .references(() => bills.id),
    participantId: uuid('participant_id').references(() => billParticipants.id),
    tokenHash: text('token_hash').notNull(),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    expiresAt: ts('expires_at'),
    revokedAt: ts('revoked_at'),
    lastUsedAt: ts('last_used_at'),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('guest_access_tokens_token_key').on(t.tokenHash)],
);

/** "Ingatkan" nudges: at most once per 12 hours per obligation (F4). */
export const obligationNudges = pgTable(
  'obligation_nudges',
  {
    id: pk(),
    obligationId: uuid('obligation_id')
      .notNull()
      .references(() => obligations.id),
    sentBy: uuid('sent_by').references(() => users.id),
    kind: text('kind').$type<'manual' | 'scheduled' | 'payment_info_request'>().notNull().default('manual'),
    createdAt: createdAt(),
  },
  (t) => [index('obligation_nudges_obligation_idx').on(t.obligationId, t.createdAt)],
);
