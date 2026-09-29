// Double-entry posting rules (SPEC §5 Ledger, F8, F10; ADR-008;
// DATA_MODEL section 5). Every builder returns a balanced EntryDraft for one
// user's own books. Accounts are symbolic references that the API resolves to
// ledger_accounts rows (created on first use). Debits are positive, credits
// negative; the lines of an entry sum to zero per currency.

import { MoneyError } from './money.ts';

export type CounterpartyRef =
  | { userId: string; name?: string | null }
  | { guestParticipantId: string; name: string };

export type AccountRef =
  /** Any existing ledger account of the owner (bank, e-wallet, cash, card, or a resolved system account). */
  | { kind: 'account'; accountId: string }
  /** An expense or income category account, by category code or id. */
  | { kind: 'category'; categoryCode: string }
  | { kind: 'category'; categoryId: string }
  | { kind: 'receivable'; counterparty: CounterpartyRef }
  | { kind: 'payable'; counterparty: CounterpartyRef }
  | { kind: 'opening_balance' }
  /** "Penyesuaian saldo" equity account. */
  | { kind: 'balance_adjustment' };

export interface LineDraft {
  account: AccountRef;
  /** Debit positive, credit negative, never zero. */
  amountMinor: number;
  currency: string;
}

export const ENTRY_KINDS = ['standard', 'reversal', 'adjustment', 'reclassification'] as const;
export type EntryKind = (typeof ENTRY_KINDS)[number];

export const ENTRY_STATUSES = ['pending_review', 'posted', 'void'] as const;
export type EntryStatus = (typeof ENTRY_STATUSES)[number];

export const JOURNAL_SOURCES = [
  'manual',
  'android_notification',
  'email',
  'ios_share',
  'android_share',
  'web_upload',
  'shortcut',
  'receipt',
  'import',
  'split_bill',
  'settlement',
  'system',
] as const;
export type JournalSource = (typeof JOURNAL_SOURCES)[number];

export interface EntryLinks {
  billId?: string | null;
  obligationId?: string | null;
  settlementId?: string | null;
  reversesEntryId?: string | null;
  adjustsEntryId?: string | null;
  refundOfEntryId?: string | null;
  debtSimplificationId?: string | null;
}

export interface EntryDraft {
  ownerUserId: string;
  kind: EntryKind;
  /** Default 'posted'. */
  status?: Exclude<EntryStatus, 'void'>;
  source: JournalSource;
  /** ISO 8601 instant. */
  occurredAt: string;
  description: string;
  merchant?: string | null;
  note?: string | null;
  categoryCode?: string | null;
  idempotencyKey: string;
  createdByUserId?: string | null;
  links?: EntryLinks;
  lines: LineDraft[];
}

/** Category codes the posting rules rely on (seeded as system/default categories). */
export const CATEGORY = {
  lainnya: 'lainnya',
  pemasukanLainnya: 'pemasukan_lainnya',
  sosialTraktiran: 'sosial_traktiran',
  biayaBankAdmin: 'biaya_bank_admin',
  makanDiLuar: 'makan_di_luar',
  transferAntarAkun: 'transfer_antar_akun',
  utangPiutang: 'utang_piutang',
  penyesuaianSaldo: 'penyesuaian_saldo',
} as const;

export class UnbalancedEntryError extends Error {
  override name = 'UnbalancedEntryError';
}

export function counterpartyKey(c: CounterpartyRef): string {
  return 'userId' in c ? `user:${c.userId}` : `guest:${c.guestParticipantId}`;
}

/** Stable key for an account reference (used to merge and diff lines). */
export function accountKey(ref: AccountRef): string {
  switch (ref.kind) {
    case 'account':
      return `account:${ref.accountId}`;
    case 'category':
      return 'categoryCode' in ref ? `category:code:${ref.categoryCode}` : `category:id:${ref.categoryId}`;
    case 'receivable':
      return `receivable:${counterpartyKey(ref.counterparty)}`;
    case 'payable':
      return `payable:${counterpartyKey(ref.counterparty)}`;
    case 'opening_balance':
      return 'opening_balance';
    case 'balance_adjustment':
      return 'balance_adjustment';
  }
}

/** Throws unless every line is a non-zero safe integer and lines sum to zero per currency. */
export function assertBalanced(lines: readonly LineDraft[]): void {
  if (lines.length < 2) throw new UnbalancedEntryError('an entry needs at least two lines');
  const sums = new Map<string, number>();
  for (const l of lines) {
    if (!Number.isSafeInteger(l.amountMinor) || l.amountMinor === 0) {
      throw new UnbalancedEntryError('line amounts must be non-zero safe integers');
    }
    sums.set(l.currency, (sums.get(l.currency) ?? 0) + l.amountMinor);
  }
  for (const [currency, sum] of sums) {
    if (sum !== 0) throw new UnbalancedEntryError(`entry does not balance in ${currency} (off by ${sum})`);
  }
}

export function isBalanced(lines: readonly LineDraft[]): boolean {
  try {
    assertBalanced(lines);
    return true;
  } catch {
    return false;
  }
}

/** Merges lines on the same account and currency and drops zero lines. */
export function mergeLines(lines: readonly LineDraft[]): LineDraft[] {
  const map = new Map<string, LineDraft>();
  for (const l of lines) {
    const key = `${accountKey(l.account)}|${l.currency}`;
    const prev = map.get(key);
    map.set(key, prev ? { ...prev, amountMinor: prev.amountMinor + l.amountMinor } : { ...l });
  }
  return [...map.values()].filter((l) => l.amountMinor !== 0);
}

function entry(draft: EntryDraft): EntryDraft {
  const lines = mergeLines(draft.lines);
  assertBalanced(lines);
  return { status: 'posted', ...draft, lines };
}

const dr = (account: AccountRef, amountMinor: number, currency: string): LineDraft => ({ account, amountMinor, currency });
const cr = (account: AccountRef, amountMinor: number, currency: string): LineDraft => ({ account, amountMinor: -amountMinor, currency });

function positive(value: number, what: string): void {
  if (!Number.isSafeInteger(value) || value <= 0) throw new MoneyError(`${what} must be a positive safe integer`);
}

function nonNegative(value: number, what: string): void {
  if (!Number.isSafeInteger(value) || value < 0) throw new MoneyError(`${what} must be a non-negative safe integer`);
}

export function categoryRef(input: { categoryId?: string | null; categoryCode?: string | null }): AccountRef {
  if (input.categoryId) return { kind: 'category', categoryId: input.categoryId };
  return { kind: 'category', categoryCode: input.categoryCode ?? CATEGORY.lainnya };
}

// ---------------------------------------------------------------------------
// F8 rows (DATA_MODEL 5.2)
// ---------------------------------------------------------------------------

export interface BillRef {
  id: string;
  version: number;
  /** Bill occurred_at, ISO instant. */
  occurredAt: string;
  title: string;
  currency: string;
  merchant?: string | null;
  categoryCode?: string | null;
  categoryId?: string | null;
}

export interface CounterpartyAmount {
  counterparty: CounterpartyRef;
  amountMinor: number;
}

export interface BillPublishedInput {
  userId: string;
  bill: BillRef;
  /** Own expense: S_u for a participant, S_u + D_u + r_u for a payer (may be 0 or negative). */
  expenseMinor: number;
  /** Payer only: the paying account credited with P_u. */
  paid?: { accountId: string; amountMinor: number } | null;
  /** Obligations where this user is the creditor. */
  receivables?: readonly CounterpartyAmount[];
  /** Obligations where this user is the debtor. */
  payables?: readonly CounterpartyAmount[];
  /** Override the expense account (the account that currently holds the share). */
  expenseAccount?: AccountRef;
  createdByUserId?: string | null;
}

/**
 * Rows 1, 2 and 10: bill published, for a payer or a participant.
 * Payer: Dr Exp[c] S+D+r; Dr Rcv[d] each; Cr Acct[x] P; Cr Pay[q] each (multi-payer).
 * Participant: Dr Exp[c] S; Cr Pay[p] S.
 */
export function billPublishedEntry(input: BillPublishedInput): EntryDraft {
  const { bill, userId } = input;
  const cur = bill.currency;
  const expense = input.expenseAccount ?? categoryRef(bill);
  const lines: LineDraft[] = [];
  if (input.expenseMinor !== 0) lines.push(dr(expense, input.expenseMinor, cur));
  if (input.paid && input.paid.amountMinor !== 0) {
    positive(input.paid.amountMinor, 'amount paid');
    lines.push(cr({ kind: 'account', accountId: input.paid.accountId }, input.paid.amountMinor, cur));
  }
  for (const r of input.receivables ?? []) {
    nonNegative(r.amountMinor, 'receivable');
    if (r.amountMinor > 0) lines.push(dr({ kind: 'receivable', counterparty: r.counterparty }, r.amountMinor, cur));
  }
  for (const p of input.payables ?? []) {
    nonNegative(p.amountMinor, 'payable');
    if (p.amountMinor > 0) lines.push(cr({ kind: 'payable', counterparty: p.counterparty }, p.amountMinor, cur));
  }
  return entry({
    ownerUserId: userId,
    kind: 'standard',
    source: 'split_bill',
    occurredAt: bill.occurredAt,
    description: bill.title,
    merchant: bill.merchant ?? null,
    categoryCode: bill.categoryCode ?? null,
    idempotencyKey: `bill.published:${bill.id}:${bill.version}:${userId}`,
    createdByUserId: input.createdByUserId ?? null,
    links: { billId: bill.id },
    lines,
  });
}

export interface ParticipantPaysInput {
  userId: string;
  creditor: CounterpartyRef;
  sourceAccountId: string;
  amountMinor: number;
  feeMinor?: number;
  currency: string;
  settlementId: string;
  obligationId: string;
  billId?: string | null;
  occurredAt: string;
  description?: string;
}

/** Row 3: participant pays. Dr Pay[p] o; Cr Acct[y] o + F; Dr Exp[biaya_bank_admin] F. */
export function participantPaysEntry(input: ParticipantPaysInput): EntryDraft {
  positive(input.amountMinor, 'amount');
  const fee = input.feeMinor ?? 0;
  nonNegative(fee, 'fee');
  const cur = input.currency;
  const lines = [
    dr({ kind: 'payable', counterparty: input.creditor }, input.amountMinor, cur),
    cr({ kind: 'account', accountId: input.sourceAccountId }, input.amountMinor + fee, cur),
  ];
  if (fee > 0) lines.push(dr({ kind: 'category', categoryCode: CATEGORY.biayaBankAdmin }, fee, cur));
  return entry({
    ownerUserId: input.userId,
    kind: 'standard',
    source: 'settlement',
    occurredAt: input.occurredAt,
    description: input.description ?? `Bayar ke ${input.creditor.name ?? 'teman'}`,
    idempotencyKey: `settlement.marked:${input.settlementId}:1:${input.userId}`,
    links: { settlementId: input.settlementId, obligationId: input.obligationId, billId: input.billId ?? null },
    lines,
  });
}

export interface PaymentReceivedInput {
  userId: string;
  debtor: CounterpartyRef;
  receivingAccountId: string;
  amountMinor: number;
  currency: string;
  settlementId: string;
  obligationId: string;
  billId?: string | null;
  occurredAt: string;
  description?: string;
}

/** Row 4: payment received by the payer. Dr Acct[z] o; Cr Rcv[d] o. Never income. */
export function paymentReceivedEntry(input: PaymentReceivedInput): EntryDraft {
  positive(input.amountMinor, 'amount');
  const cur = input.currency;
  return entry({
    ownerUserId: input.userId,
    kind: 'standard',
    source: 'settlement',
    occurredAt: input.occurredAt,
    description: input.description ?? `Diterima dari ${input.debtor.name ?? 'teman'}`,
    idempotencyKey: `settlement.confirmed:${input.settlementId}:1:${input.userId}`,
    links: { settlementId: input.settlementId, obligationId: input.obligationId, billId: input.billId ?? null },
    lines: [
      dr({ kind: 'account', accountId: input.receivingAccountId }, input.amountMinor, cur),
      cr({ kind: 'receivable', counterparty: input.debtor }, input.amountMinor, cur),
    ],
  });
}

export interface ParticipantConfirmedInput {
  userId: string;
  creditor: CounterpartyRef;
  sourceAccountId: string;
  amountMinor: number;
  currency: string;
  settlementId: string;
  obligationId: string;
  billId?: string | null;
  occurredAt: string;
}

/** Row 4a: payer confirmed before the participant marked it; pending review for the participant. */
export function participantConfirmedEntry(input: ParticipantConfirmedInput): EntryDraft {
  const draft = participantPaysEntry({ ...input, feeMinor: 0 });
  return {
    ...draft,
    status: 'pending_review',
    idempotencyKey: `settlement.confirmed:${input.settlementId}:1:${input.userId}`,
  };
}

export interface TraktirPayerInput {
  userId: string;
  debtor: CounterpartyRef;
  amountMinor: number;
  currency: string;
  obligationId: string;
  billId?: string | null;
  occurredAt: string;
}

/** Row 5: payer forgives ("Traktir"). Dr Exp[sosial_traktiran] o; Cr Rcv[d] o. */
export function traktirPayerEntry(input: TraktirPayerInput): EntryDraft {
  positive(input.amountMinor, 'amount');
  const cur = input.currency;
  return entry({
    ownerUserId: input.userId,
    kind: 'standard',
    source: 'split_bill',
    occurredAt: input.occurredAt,
    description: `Traktir ${input.debtor.name ?? 'teman'}`,
    categoryCode: CATEGORY.sosialTraktiran,
    idempotencyKey: `obligation.forgiven:${input.obligationId}:1:${input.userId}`,
    links: { obligationId: input.obligationId, billId: input.billId ?? null },
    lines: [
      dr({ kind: 'category', categoryCode: CATEGORY.sosialTraktiran }, input.amountMinor, cur),
      cr({ kind: 'receivable', counterparty: input.debtor }, input.amountMinor, cur),
    ],
  });
}

export interface TraktirParticipantInput {
  userId: string;
  creditor: CounterpartyRef;
  creditorName: string;
  amountMinor: number;
  currency: string;
  obligationId: string;
  billId?: string | null;
  /** The bill's occurred_at: this reverses the participant's own share. */
  billOccurredAt: string;
  /** The account currently holding the participant's share (c'). */
  shareExpenseAccount: AccountRef;
  /** The participant's bill-published entry. */
  adjustsEntryId?: string | null;
}

/** Row 6: participant is treated. Dr Pay[p] o; Cr Exp[c'] o (memo "Ditraktir Andi"). */
export function traktirParticipantEntry(input: TraktirParticipantInput): EntryDraft {
  positive(input.amountMinor, 'amount');
  const cur = input.currency;
  return entry({
    ownerUserId: input.userId,
    kind: 'adjustment',
    source: 'split_bill',
    occurredAt: input.billOccurredAt,
    description: `Ditraktir ${input.creditorName}`,
    idempotencyKey: `obligation.forgiven:${input.obligationId}:1:${input.userId}`,
    links: { obligationId: input.obligationId, billId: input.billId ?? null, adjustsEntryId: input.adjustsEntryId ?? null },
    lines: [
      dr({ kind: 'payable', counterparty: input.creditor }, input.amountMinor, cur),
      cr(input.shareExpenseAccount, input.amountMinor, cur),
    ],
  });
}

/** Per-account differences after minus before (for row 7 adjustments). */
export function diffLines(before: readonly LineDraft[], after: readonly LineDraft[]): LineDraft[] {
  return mergeLines([...after, ...before.map((l) => ({ ...l, amountMinor: -l.amountMinor }))]);
}

export interface BillAdjustmentInput {
  userId: string;
  bill: BillRef;
  /** The user's bill posting vector before the edit (rows 1, 2 and earlier row 7 lines). */
  before: readonly LineDraft[];
  /** The vector the new version implies (built with billPublishedEntry(...).lines). */
  after: readonly LineDraft[];
  adjustsEntryId?: string | null;
  createdByUserId?: string | null;
}

/** Row 7: bill edited. One adjustment entry with the differences only, or null if nothing changed. */
export function billAdjustmentEntry(input: BillAdjustmentInput): EntryDraft | null {
  const lines = diffLines(input.before, input.after);
  if (lines.length === 0) return null;
  return entry({
    ownerUserId: input.userId,
    kind: 'adjustment',
    source: 'split_bill',
    occurredAt: input.bill.occurredAt,
    description: `${input.bill.title} (diubah)`,
    merchant: input.bill.merchant ?? null,
    idempotencyKey: `bill.edited:${input.bill.id}:${input.bill.version}:${input.userId}`,
    createdByUserId: input.createdByUserId ?? null,
    links: { billId: input.bill.id, adjustsEntryId: input.adjustsEntryId ?? null },
    lines,
  });
}

export interface PostedEntryRef {
  id: string;
  ownerUserId: string;
  occurredAt: string;
  description: string;
  source: JournalSource;
  lines: readonly LineDraft[];
  links?: EntryLinks;
}

/** Row 8 and every delete: a reversal negating each line, copying occurred_at. */
export function reversalEntry(original: PostedEntryRef, options: { description?: string; source?: JournalSource } = {}): EntryDraft {
  return entry({
    ownerUserId: original.ownerUserId,
    kind: 'reversal',
    source: options.source ?? original.source,
    occurredAt: original.occurredAt,
    description: options.description ?? `Pembatalan: ${original.description}`,
    idempotencyKey: `entry.reversed:${original.id}:1:${original.ownerUserId}`,
    links: { ...original.links, reversesEntryId: original.id },
    lines: original.lines.map((l) => ({ ...l, amountMinor: -l.amountMinor })),
  });
}

export interface ReclassificationInput {
  userId: string;
  lines: readonly LineDraft[];
  occurredAt: string;
  description: string;
  idempotencyKey: string;
  source?: JournalSource;
  links?: EntryLinks;
}

/** Moves balances between accounts without touching income or spending (simplification, void refunds). */
export function reclassificationEntry(input: ReclassificationInput): EntryDraft {
  return entry({
    ownerUserId: input.userId,
    kind: 'reclassification',
    source: input.source ?? 'system',
    occurredAt: input.occurredAt,
    description: input.description,
    idempotencyKey: input.idempotencyKey,
    links: input.links ?? {},
    lines: [...input.lines],
  });
}

// ---------------------------------------------------------------------------
// Personal postings on the same books (DATA_MODEL 5.3, F10)
// ---------------------------------------------------------------------------

interface BaseManual {
  userId: string;
  currency: string;
  occurredAt: string;
  description: string;
  idempotencyKey: string;
  source?: JournalSource;
  status?: Exclude<EntryStatus, 'void'>;
  merchant?: string | null;
  note?: string | null;
}

export interface ExpenseInput extends BaseManual {
  accountId: string;
  amountMinor: number;
  feeMinor?: number;
  category: { categoryId?: string | null; categoryCode?: string | null };
}

/** Expense: Dr Exp[c] a; Cr Acct[x] a + f; Dr Exp[biaya_bank_admin] f. */
export function expenseEntry(input: ExpenseInput): EntryDraft {
  positive(input.amountMinor, 'amount');
  const fee = input.feeMinor ?? 0;
  nonNegative(fee, 'fee');
  const cur = input.currency;
  const lines = [
    dr(categoryRef(input.category), input.amountMinor, cur),
    cr({ kind: 'account', accountId: input.accountId }, input.amountMinor + fee, cur),
  ];
  if (fee > 0) lines.push(dr({ kind: 'category', categoryCode: CATEGORY.biayaBankAdmin }, fee, cur));
  return entry({ ...manualHeader(input), categoryCode: input.category.categoryCode ?? null, lines });
}

export interface IncomeInput extends BaseManual {
  accountId: string;
  amountMinor: number;
  category: { categoryId?: string | null; categoryCode?: string | null };
}

/** Income: Dr Acct[x] a; Cr Inc[c] a. */
export function incomeEntry(input: IncomeInput): EntryDraft {
  positive(input.amountMinor, 'amount');
  const cur = input.currency;
  const category = input.category.categoryId || input.category.categoryCode ? input.category : { categoryCode: CATEGORY.pemasukanLainnya };
  return entry({
    ...manualHeader(input),
    categoryCode: category.categoryCode ?? null,
    lines: [dr({ kind: 'account', accountId: input.accountId }, input.amountMinor, cur), cr(categoryRef(category), input.amountMinor, cur)],
  });
}

export interface TransferInput extends BaseManual {
  fromAccountId: string;
  toAccountId: string;
  amountMinor: number;
  feeMinor?: number;
}

/** Own-account transfer or top-up: Dr Acct[to] a; Cr Acct[from] a + f; Dr Exp[biaya_bank_admin] f. */
export function transferEntry(input: TransferInput): EntryDraft {
  positive(input.amountMinor, 'amount');
  if (input.fromAccountId === input.toAccountId) throw new MoneyError('transfer needs two different accounts');
  const fee = input.feeMinor ?? 0;
  nonNegative(fee, 'fee');
  const cur = input.currency;
  const lines = [
    dr({ kind: 'account', accountId: input.toAccountId }, input.amountMinor, cur),
    cr({ kind: 'account', accountId: input.fromAccountId }, input.amountMinor + fee, cur),
  ];
  if (fee > 0) lines.push(dr({ kind: 'category', categoryCode: CATEGORY.biayaBankAdmin }, fee, cur));
  return entry({ ...manualHeader(input), categoryCode: CATEGORY.transferAntarAkun, lines });
}

export interface OpeningBalanceInput extends Omit<BaseManual, 'description' | 'idempotencyKey'> {
  accountId: string;
  /** Signed balance as the user sees it: an asset's money, or a liability's debt (positive). */
  balanceMinor: number;
  isLiability: boolean;
  idempotencyKey?: string;
}

/** Opening balance: asset Dr Acct b / Cr Eq[opening] b; liability Dr Eq[opening] b / Cr Acct b. Never income. */
export function openingBalanceEntry(input: OpeningBalanceInput): EntryDraft | null {
  if (input.balanceMinor === 0) return null;
  const signed = input.isLiability ? -input.balanceMinor : input.balanceMinor;
  const cur = input.currency;
  return entry({
    ...manualHeader({ ...input, description: 'Saldo awal', idempotencyKey: input.idempotencyKey ?? `account.opening:${input.accountId}:1:${input.userId}` }),
    source: input.source ?? 'system',
    lines: [dr({ kind: 'account', accountId: input.accountId }, signed, cur), dr({ kind: 'opening_balance' }, -signed, cur)],
  });
}

export interface BalanceAdjustmentInput extends BaseManual {
  accountId: string;
  /** Ledger delta for the account (debit positive). */
  deltaMinor: number;
}

/** "Sesuaikan" / "Update saldo": Dr Acct[x] d / Cr Eq[adj] d (or reverse). Kind adjustment. */
export function balanceAdjustmentEntry(input: BalanceAdjustmentInput): EntryDraft | null {
  if (input.deltaMinor === 0) return null;
  const cur = input.currency;
  return entry({
    ...manualHeader(input),
    kind: 'adjustment',
    categoryCode: CATEGORY.penyesuaianSaldo,
    lines: [dr({ kind: 'account', accountId: input.accountId }, input.deltaMinor, cur), dr({ kind: 'balance_adjustment' }, -input.deltaMinor, cur)],
  });
}

export interface RefundInput extends BaseManual {
  accountId: string;
  amountMinor: number;
  category: { categoryId?: string | null; categoryCode?: string | null };
  refundOfEntryId: string;
}

/** Refund: Dr Acct[x] r; Cr Exp[c] r. Never income. */
export function refundEntry(input: RefundInput): EntryDraft {
  positive(input.amountMinor, 'amount');
  const cur = input.currency;
  return entry({
    ...manualHeader(input),
    links: { refundOfEntryId: input.refundOfEntryId },
    lines: [dr({ kind: 'account', accountId: input.accountId }, input.amountMinor, cur), cr(categoryRef(input.category), input.amountMinor, cur)],
  });
}

export interface RecategorizeInput extends BaseManual {
  from: AccountRef;
  to: AccountRef;
  /** The amount held on `from` (an expense debit is positive). */
  amountMinor: number;
  adjustsEntryId: string;
}

/** Recategorize: Dr Exp[new] a; Cr Exp[old] a. Kind reclassification, original occurred_at. */
export function recategorizeEntry(input: RecategorizeInput): EntryDraft {
  if (input.amountMinor === 0) throw new MoneyError('nothing to recategorize');
  const cur = input.currency;
  return entry({
    ...manualHeader(input),
    kind: 'reclassification',
    links: { adjustsEntryId: input.adjustsEntryId },
    lines: [dr(input.to, input.amountMinor, cur), cr(input.from, input.amountMinor, cur)],
  });
}

function manualHeader(input: BaseManual): Omit<EntryDraft, 'lines'> {
  return {
    ownerUserId: input.userId,
    kind: 'standard',
    status: input.status ?? 'posted',
    source: input.source ?? 'manual',
    occurredAt: input.occurredAt,
    description: input.description,
    merchant: input.merchant ?? null,
    note: input.note ?? null,
    idempotencyKey: input.idempotencyKey,
  };
}
