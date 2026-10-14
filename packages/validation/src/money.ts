// Accounts, transactions and categories (F10, F11): request and response
// schemas shared by the API (money stream) and the app. Amounts are integer
// minor units (IDR sen); user-entered amounts are whole rupiah.
import { z } from 'zod';
import { AccountSubtype } from './accounts.ts';
import { AmountMinor, Currency, Id, IsoDate, IsoDateTime, WholeRupiahMinor } from './common.ts';
import { Direction } from './captures.ts';
import { TransactionLocation, TransactionLocationInput } from './location.ts';

const PositiveWholeRupiah = WholeRupiahMinor.refine((v) => v > 0, 'amount_must_be_positive');
const NonNegativeWholeRupiah = WholeRupiahMinor.refine((v) => v >= 0, 'amount_must_not_be_negative');
const HexColor = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'invalid_color');
const DayOfMonth = z.number().int().min(1).max(31);
const AccountPurpose = z.string().trim().max(40);

/** A tag such as "bali2026" (typed with or without "#"), stored lowercase without "#". */
export const Tag = z
  .string()
  .trim()
  .transform((v) => v.replace(/^#/, '').toLowerCase())
  .pipe(z.string().regex(/^[\p{L}\p{N}_-]{1,32}$/u, 'invalid_tag'));

/** Accepts `?x=a&x=b`, `?x=a,b` or a single value. */
function listParam<T extends z.ZodType<unknown, string>>(item: T) {
  return z
    .union([z.string(), z.array(z.string())])
    .transform((v) => (Array.isArray(v) ? v : v.split(',')).map((s) => s.trim()).filter(Boolean))
    .pipe(z.array(item).max(50));
}

// ---------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------

export const AccountRegistryRef = z.object({
  id: Id,
  code: z.string(),
  kind: z.enum(['bank', 'ewallet']),
  name: z.string(),
  shortName: z.string(),
});
export type AccountRegistryRef = z.infer<typeof AccountRegistryRef>;

export const AccountView = z.object({
  id: Id,
  type: z.enum(['asset', 'liability']),
  subtype: AccountSubtype,
  name: z.string(),
  currency: z.string(),
  registry: AccountRegistryRef.nullable(),
  accountHint: z.string().nullable(),
  /** As the user reads it: money held for assets, debt owed (positive) for liabilities. */
  balanceMinor: AmountMinor,
  /** The ledger balance (debit positive): sum of posted lines. */
  ledgerBalanceMinor: AmountMinor,
  creditLimitMinor: AmountMinor.nullable(),
  /** Credit limit minus debt, for credit cards and paylater with a limit. */
  availableCreditMinor: AmountMinor.nullable(),
  statementDay: z.number().int().nullable(),
  dueDay: z.number().int().nullable(),
  color: z.string().nullable(),
  /** What the account is for, as the user labels it ("Rekening Utama", "Tabungan"). */
  purpose: z.string().nullable(),
  sortOrder: z.number().int(),
  isArchived: z.boolean(),
  version: z.number().int(),
  createdAt: IsoDateTime,
});
export type AccountView = z.infer<typeof AccountView>;

export const AccountList = z.object({ items: z.array(AccountView) });
export type AccountList = z.infer<typeof AccountList>;

export const AccountListQuery = z.object({
  includeArchived: z
    .enum(['true', 'false', '1', '0'])
    .optional()
    .transform((v) => v === 'true' || v === '1'),
});

export const AccountCreateInput = z
  .object({
    /** Client id for offline-safe creation. */
    id: Id.optional(),
    subtype: AccountSubtype,
    name: z.string().trim().min(1).max(60),
    registryEntryId: Id.nullish(),
    accountHint: z.string().trim().max(20).nullish(),
    /** Money held (assets) or debt owed (liabilities, positive). Posts against the opening-balance account. */
    openingBalanceMinor: WholeRupiahMinor.default(0),
    openingBalanceAt: IsoDateTime.optional(),
    creditLimitMinor: NonNegativeWholeRupiah.nullish(),
    statementDay: DayOfMonth.nullish(),
    dueDay: DayOfMonth.nullish(),
    color: HexColor.nullish(),
    purpose: AccountPurpose.nullish(),
  })
  .refine((v) => v.registryEntryId == null || v.subtype === 'bank' || v.subtype === 'ewallet' || v.subtype === 'credit_card' || v.subtype === 'paylater', {
    message: 'registry_not_allowed',
    path: ['registryEntryId'],
  });
export type AccountCreateInput = z.input<typeof AccountCreateInput>;

export const AccountUpdateInput = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  registryEntryId: Id.nullish(),
  accountHint: z.string().trim().max(20).nullish(),
  creditLimitMinor: NonNegativeWholeRupiah.nullish(),
  statementDay: DayOfMonth.nullish(),
  dueDay: DayOfMonth.nullish(),
  color: HexColor.nullish(),
  purpose: AccountPurpose.nullish(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
  /** Optimistic concurrency: 409 version_conflict when stale. */
  expectedVersion: z.number().int().optional(),
});
export type AccountUpdateInput = z.input<typeof AccountUpdateInput>;

/** "Update saldo" / "Sesuaikan": the balance the user sees in their bank app (debt for liabilities). */
export const BalanceAdjustmentInput = z.object({
  actualBalanceMinor: AmountMinor,
  occurredAt: IsoDateTime.optional(),
  note: z.string().trim().max(200).nullish(),
});
export type BalanceAdjustmentInput = z.input<typeof BalanceAdjustmentInput>;

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

export const CategoryKindSchema = z.enum(['expense', 'income', 'system']);

export const CategoryView = z.object({
  id: Id,
  code: z.string(),
  kind: CategoryKindSchema,
  nameId: z.string(),
  nameEn: z.string(),
  parentId: Id.nullable(),
  icon: z.string(),
  color: z.string(),
  sortOrder: z.number().int(),
  isDefault: z.boolean(),
  isSystem: z.boolean(),
  isArchived: z.boolean(),
});
export type CategoryView = z.infer<typeof CategoryView>;

export const CategoryList = z.object({ items: z.array(CategoryView) });

export const CategoryCreateInput = z.object({
  kind: z.enum(['expense', 'income']),
  nameId: z.string().trim().min(1).max(40),
  nameEn: z.string().trim().min(1).max(40).optional(),
  parentId: Id.nullish(),
  icon: z.string().trim().min(1).max(40).default('dots'),
  color: HexColor.default('#9E9E9E'),
});
export type CategoryCreateInput = z.input<typeof CategoryCreateInput>;

export const CategoryUpdateInput = z.object({
  nameId: z.string().trim().min(1).max(40).optional(),
  nameEn: z.string().trim().min(1).max(40).optional(),
  icon: z.string().trim().min(1).max(40).optional(),
  color: HexColor.optional(),
  /** User categories only. */
  parentId: Id.nullish(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
});
export type CategoryUpdateInput = z.input<typeof CategoryUpdateInput>;

export const CategoryRuleView = z.object({
  id: Id,
  matchField: z.enum(['merchant', 'description', 'counterparty']),
  pattern: z.string(),
  direction: Direction.nullable(),
  categoryId: Id,
  isTransfer: z.boolean(),
  hits: z.number().int(),
  createdAt: IsoDateTime,
});
export type CategoryRuleView = z.infer<typeof CategoryRuleView>;

export const CategoryRuleCreateInput = z.object({
  /** Merchant as shown on the transaction; the server normalizes it. */
  merchant: z.string().trim().min(2).max(80),
  categoryId: Id,
  direction: Direction.nullish(),
  /** "Terapkan juga ke N transaksi serupa?": recategorize the user's past entries with this merchant. */
  applyToSimilar: z.boolean().default(false),
});
export type CategoryRuleCreateInput = z.input<typeof CategoryRuleCreateInput>;

export const CategoryRuleCreateResult = z.object({ rule: CategoryRuleView, appliedCount: z.number().int() });

export const CategoryPredictInput = z.object({
  merchant: z.string().trim().max(120).nullish(),
  description: z.string().trim().max(200).nullish(),
  amountMinor: AmountMinor.nullish(),
  direction: Direction,
  /** A transfer to a person: never categorized from the name by the global directory. */
  isPersonTransfer: z.boolean().optional(),
});
export type CategoryPredictInput = z.input<typeof CategoryPredictInput>;

export const CategoryPrediction = z.object({
  categoryId: Id,
  categoryCode: z.string(),
  confidence: z.number().min(0).max(1),
  source: z.enum(['rule', 'history', 'directory', 'default']),
});
export type CategoryPrediction = z.infer<typeof CategoryPrediction>;

// ---------------------------------------------------------------------------
// Transactions
// ---------------------------------------------------------------------------

export const TransactionType = z.enum(['expense', 'income', 'transfer', 'refund', 'adjustment', 'opening_balance', 'bill', 'settlement', 'other']);
export type TransactionType = z.infer<typeof TransactionType>;

export const ManualTransactionType = z.enum(['expense', 'income', 'transfer']);
export type ManualTransactionType = z.infer<typeof ManualTransactionType>;

export const TransactionBadge = z.enum(['refund', 'refunded', 'split_bill', 'edited', 'pending_review']);
export type TransactionBadge = z.infer<typeof TransactionBadge>;

export const TxAccountRef = z.object({ id: Id, name: z.string(), subtype: z.string() });
export type TxAccountRef = z.infer<typeof TxAccountRef>;

export const TxCategoryRef = z.object({
  id: Id,
  code: z.string(),
  kind: CategoryKindSchema,
  nameId: z.string(),
  nameEn: z.string(),
  icon: z.string(),
  color: z.string(),
});
export type TxCategoryRef = z.infer<typeof TxCategoryRef>;

export const TransactionView = z.object({
  id: Id,
  type: TransactionType,
  status: z.enum(['posted', 'pending_review', 'void']),
  source: z.string(),
  /** Recorded from a notification or an email by one of the user's auto-confirm rules, without a review (also after a later edit). */
  autoConfirmed: z.boolean(),
  occurredAt: IsoDateTime,
  /** Local day in the user's timezone. */
  day: IsoDate,
  description: z.string(),
  merchant: z.string().nullable(),
  note: z.string().nullable(),
  /** Magnitude (always >= 0); `direction` says how to read it. */
  amountMinor: AmountMinor,
  direction: z.enum(['out', 'in', 'neutral']),
  currency: z.string(),
  feeMinor: AmountMinor,
  account: TxAccountRef.nullable(),
  toAccount: TxAccountRef.nullable(),
  category: TxCategoryRef.nullable(),
  tags: z.array(z.string()),
  badges: z.array(TransactionBadge),
  links: z.object({
    billId: Id.nullable(),
    settlementId: Id.nullable(),
    obligationId: Id.nullable(),
    refundOfEntryId: Id.nullable(),
  }),
  attachmentFileId: Id.nullable(),
  /** Where the payment happened (optional). */
  location: TransactionLocation.nullable(),
  /** Amount, account, date, type and category can be changed here (not for bill or settlement postings). */
  editable: z.boolean(),
  deletable: z.boolean(),
});
export type TransactionView = z.infer<typeof TransactionView>;

export const DayTotal = z.object({ day: IsoDate, spendMinor: AmountMinor, incomeMinor: AmountMinor });
export type DayTotal = z.infer<typeof DayTotal>;

export const TransactionPage = z.object({
  items: z.array(TransactionView),
  nextCursor: z.string().nullable(),
  dayTotals: z.array(DayTotal),
});
export type TransactionPage = z.infer<typeof TransactionPage>;

export const TransactionListQuery = z.object({
  accountId: listParam(Id).optional(),
  categoryId: listParam(Id).optional(),
  type: listParam(TransactionType).optional(),
  source: listParam(z.string().max(40)).optional(),
  tag: listParam(Tag).optional(),
  minAmountMinor: z.coerce.number().int().min(0).optional(),
  maxAmountMinor: z.coerce.number().int().min(0).optional(),
  /** Local days, inclusive. */
  from: IsoDate.optional(),
  to: IsoDate.optional(),
  q: z.string().trim().max(80).optional(),
  status: z.enum(['posted', 'pending_review']).optional(),
  billId: Id.optional(),
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
export type TransactionListQuery = z.input<typeof TransactionListQuery>;

export const TransactionLine = z.object({
  accountId: Id,
  kind: z.enum(['account', 'category', 'receivable', 'payable', 'opening_balance', 'other']),
  name: z.string(),
  amountMinor: AmountMinor,
});

export const TransactionHistoryItem = z.object({
  entryId: Id,
  kind: z.enum(['standard', 'reversal', 'adjustment', 'reclassification']),
  action: z.enum(['created', 'edited', 'recategorized', 'reversed', 'adjusted', 'refunded']),
  description: z.string(),
  createdAt: IsoDateTime,
});

export const TransactionDetail = TransactionView.extend({
  lines: z.array(TransactionLine),
  provenance: z.object({
    channel: z.string(),
    sourceName: z.string().nullable(),
    at: IsoDateTime,
    /** Confirmed by one of the user's auto-confirm rules, without a review. */
    autoConfirmed: z.boolean().optional(),
  }),
  history: z.array(TransactionHistoryItem),
  refunds: z.array(z.object({ id: Id, amountMinor: AmountMinor, occurredAt: IsoDateTime })),
  /** How much can still be refunded (expenses only). */
  refundableMinor: AmountMinor,
  /** Set when this version was replaced by an edit: open that id instead. */
  supersededById: Id.nullable(),
  attachmentUrl: z.string().nullable(),
});
export type TransactionDetail = z.infer<typeof TransactionDetail>;

export const TransactionCreateInput = z
  .object({
    /** Client-generated id: retries (offline outbox) never create a second transaction. */
    id: Id,
    type: ManualTransactionType,
    amountMinor: PositiveWholeRupiah,
    currency: Currency.default('IDR'),
    accountId: Id,
    toAccountId: Id.nullish(),
    feeMinor: NonNegativeWholeRupiah.nullish(),
    categoryId: Id.nullish(),
    occurredAt: IsoDateTime,
    description: z.string().trim().max(120).nullish(),
    merchant: z.string().trim().max(80).nullish(),
    note: z.string().trim().max(500).nullish(),
    tags: z.array(Tag).max(10).default([]),
    attachmentFileId: Id.nullish(),
    location: TransactionLocationInput.nullish(),
  })
  .refine((v) => v.type !== 'transfer' || (v.toAccountId != null && v.toAccountId !== v.accountId), {
    message: 'transfer_needs_two_accounts',
    path: ['toAccountId'],
  });
export type TransactionCreateInput = z.input<typeof TransactionCreateInput>;

export const TransactionEditInput = z.object({
  type: ManualTransactionType.optional(),
  amountMinor: PositiveWholeRupiah.optional(),
  accountId: Id.optional(),
  toAccountId: Id.nullish(),
  feeMinor: NonNegativeWholeRupiah.nullish(),
  categoryId: Id.optional(),
  occurredAt: IsoDateTime.optional(),
  description: z.string().trim().max(120).nullish(),
  merchant: z.string().trim().max(80).nullish(),
  note: z.string().trim().max(500).nullish(),
  tags: z.array(Tag).max(10).optional(),
  attachmentFileId: Id.nullish(),
  /** null removes the location. */
  location: TransactionLocationInput.nullish(),
});
export type TransactionEditInput = z.input<typeof TransactionEditInput>;

export const RefundCreateInput = z.object({
  id: Id,
  amountMinor: PositiveWholeRupiah,
  /** Defaults to the original purchase's account. */
  accountId: Id.optional(),
  occurredAt: IsoDateTime.optional(),
  note: z.string().trim().max(200).nullish(),
});
export type RefundCreateInput = z.input<typeof RefundCreateInput>;

export const SimilarTransactions = z.object({
  merchant: z.string().nullable(),
  count: z.number().int(),
  entryIds: z.array(Id),
});
export type SimilarTransactions = z.infer<typeof SimilarTransactions>;

export const BulkEditInput = z
  .object({
    entryIds: z.array(Id).min(1).max(200),
    categoryId: Id.optional(),
    addTags: z.array(Tag).max(10).optional(),
    removeTags: z.array(Tag).max(10).optional(),
  })
  .refine((v) => v.categoryId || v.addTags?.length || v.removeTags?.length, 'nothing_to_change');
export type BulkEditInput = z.input<typeof BulkEditInput>;

export const BulkEditResult = z.object({
  results: z.array(z.object({ id: Id, status: z.enum(['updated', 'unchanged', 'skipped', 'not_found']), reason: z.string().optional() })),
});
export type BulkEditResult = z.infer<typeof BulkEditResult>;

export const DeleteTransactionResult = z.object({ ok: z.literal(true), reversedEntryIds: z.array(Id) });

export const TransactionMeta = z.object({
  /** The account of the user's latest manual entry per type ("last-used account"). */
  lastAccountId: Id.nullable(),
  lastAccountByType: z.object({ expense: Id.nullable(), income: Id.nullable(), transfer: Id.nullable() }),
  /** Tags the user has used, most recent first. */
  tags: z.array(z.string()),
});
export type TransactionMeta = z.infer<typeof TransactionMeta>;

// ---------------------------------------------------------------------------
// Beranda summary
// ---------------------------------------------------------------------------

export const MoneySummary = z.object({
  currency: z.string(),
  assetsMinor: AmountMinor,
  liabilitiesMinor: AmountMinor,
  netWorthMinor: AmountMinor,
  /** Net worth now minus net worth 7 days ago (posted entries only). */
  weekChangeMinor: AmountMinor,
  byType: z.array(z.object({ subtype: AccountSubtype, type: z.enum(['asset', 'liability']), totalMinor: AmountMinor, count: z.number().int() })),
  month: z.object({
    /** "YYYY-MM" in the user's timezone. */
    month: z.string(),
    spendMinor: AmountMinor,
    incomeMinor: AmountMinor,
    lastMonthSpendMinor: AmountMinor,
    /** Last month up to the same day of the month, for a fair comparison. */
    lastMonthToDateSpendMinor: AmountMinor,
    /** Month to date vs last month to date, percent (null when last month had no spending). */
    changePct: z.number().nullable(),
  }),
  topCategories: z.array(z.object({ category: TxCategoryRef, spendMinor: AmountMinor })),
});
export type MoneySummary = z.infer<typeof MoneySummary>;
