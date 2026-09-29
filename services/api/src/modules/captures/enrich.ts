// Enrichment (F1 item 7), in order: account mapping; own-account transfers
// (debit/credit pairs, top-ups, card and paylater repayments); fee lines;
// split-bill link; settlement match (computed before the transaction by the
// caller); an existing manual entry (never counted twice); merchant
// normalization and category prediction (F11).
import {
  accountMappings,
  billParticipants,
  billPayers,
  bills,
  captureCandidates,
  captureLinks,
  categoryRules,
  journalEntries,
  journalLines,
  merchants,
  paymentMethods,
  registryEntries,
  users,
  type CandidateSuggestion,
} from '@finly/db';
import { CATEGORY, nameSimilarity } from '@finly/domain';
import type { CaptureChannelType, Direction } from '@finly/validation';
import { and, between, eq, inArray, isNull, ne, notExists, sql } from 'drizzle-orm';
import { normalizeMerchant, predictCategory } from '../../core/categorize.ts';
import type { DbOrTx } from '../../core/db.ts';
import { findCategory } from '../../core/ledger.ts';
import type { SettlementMatch } from '../../core/settlement-match.ts';
import { captureAccounts, displayName, words, type AccountRow, type SourceRow } from './lib.ts';

/** Window for pairing a debit in one account with a credit in another. */
export const TRANSFER_PAIR_WINDOW_MS = 30 * 60_000;
/** Largest difference between a paired debit and credit that is read as a fee (Rp 10.000). */
export const MAX_PAIR_FEE_MINOR = 1_000_000;
/** A captured debit this close to a bill the user paid suggests the bill link. */
export const BILL_LINK_WINDOW_MS = 48 * 3_600_000;
export const EXISTING_ENTRY_WINDOW_MS = 36 * 3_600_000;

export interface EnrichInput {
  id: string;
  userId: string;
  sourceCode: string | null;
  direction: Direction;
  amountMinor: number;
  currency: string;
  occurredAt: Date;
  accountHint: string | null;
  counterpartyName: string | null;
  merchant: string | null;
  channelType: CaptureChannelType | null;
  feeMinor: number | null;
}

export interface Enrichment {
  ledgerAccountId: string | null;
  accountSource: 'mapping' | 'guess' | null;
  txType: 'expense' | 'income' | 'transfer';
  transferAccountId: string | null;
  pairCandidateId: string | null;
  suggestion: CandidateSuggestion | null;
  categoryId: string | null;
  predictedCategoryId: string | null;
  merchant: string | null;
  confidence: Record<string, number>;
}

// ---------------------------------------------------------------------------
// 1. Account mapping: source + hint -> account (ask once, then remember)
// ---------------------------------------------------------------------------

export async function mapAccount(
  tx: DbOrTx,
  c: Pick<EnrichInput, 'userId' | 'sourceCode' | 'accountHint'>,
  source: SourceRow | null,
  accounts: readonly AccountRow[],
): Promise<{ accountId: string | null; accountSource: 'mapping' | 'guess' | null; confidence: number }> {
  const open = new Set(accounts.map((a) => a.id));
  if (c.sourceCode) {
    const rows = await tx
      .select()
      .from(accountMappings)
      .where(and(eq(accountMappings.userId, c.userId), eq(accountMappings.sourceCode, c.sourceCode)));
    const exact = rows.find((r) => r.accountHint === (c.accountHint ?? '') && open.has(r.ledgerAccountId));
    // A mapping without a hint covers every hint of that source.
    const any = rows.find((r) => r.accountHint === '' && open.has(r.ledgerAccountId));
    const hit = exact ?? any;
    if (hit) return { accountId: hit.ledgerAccountId, accountSource: 'mapping', confidence: exact ? 0.98 : 0.9 };
  }
  // Guess: an account with the same last digits, else the only account of the source's bank or e-wallet.
  if (c.accountHint) {
    const byHint = accounts.filter((a) => a.accountHint && a.accountHint.endsWith(c.accountHint ?? ''));
    if (byHint.length === 1 && byHint[0]) return { accountId: byHint[0].id, accountSource: 'guess', confidence: 0.7 };
  }
  if (source?.registryEntryId) {
    const byProvider = accounts.filter((a) => a.registryEntryId === source.registryEntryId);
    if (byProvider.length === 1 && byProvider[0]) return { accountId: byProvider[0].id, accountSource: 'guess', confidence: 0.6 };
  }
  if (source) {
    const name = words(source.name);
    const byName = accounts.filter((a) => {
      const n = words(a.name);
      return n && (n === name || name.split(' ').includes(n) || n.split(' ').includes(words(source.code)));
    });
    if (byName.length === 1 && byName[0]) return { accountId: byName[0].id, accountSource: 'guess', confidence: 0.5 };
  }
  return { accountId: null, accountSource: null, confidence: 0 };
}

// ---------------------------------------------------------------------------
// 2. Own-account transfers
// ---------------------------------------------------------------------------

export interface TransferPair {
  id: string;
  ledgerAccountId: string | null;
}

/** An opposite, still pending capture of the same money in another account. */
export async function findTransferPair(tx: DbOrTx, c: EnrichInput, accountId: string | null): Promise<TransferPair | null> {
  const t = c.occurredAt.getTime();
  const rows = await tx
    .select()
    .from(captureCandidates)
    .where(
      and(
        eq(captureCandidates.userId, c.userId),
        ne(captureCandidates.id, c.id),
        eq(captureCandidates.status, 'pending'),
        eq(captureCandidates.direction, c.direction === 'out' ? 'in' : 'out'),
        eq(captureCandidates.currency, c.currency),
        isNull(captureCandidates.pairCandidateId),
        between(captureCandidates.occurredAt, new Date(t - TRANSFER_PAIR_WINDOW_MS), new Date(t + TRANSFER_PAIR_WINDOW_MS)),
      ),
    );
  let best: (typeof rows)[number] | null = null;
  for (const r of rows) {
    const out = c.direction === 'out' ? c.amountMinor + (c.feeMinor ?? 0) : r.amountMinor + (r.feeMinor ?? 0);
    const into = c.direction === 'in' ? c.amountMinor : r.amountMinor;
    const diff = out - into;
    if (diff < 0 || diff > MAX_PAIR_FEE_MINOR) continue;
    if (accountId && r.ledgerAccountId === accountId) continue;
    if (!accountId && !r.ledgerAccountId && r.sourceCode === c.sourceCode && (r.accountHint ?? '') === (c.accountHint ?? '')) continue;
    if (!best || Math.abs(r.occurredAt.getTime() - t) < Math.abs(best.occurredAt.getTime() - t)) best = r;
  }
  return best ? { id: best.id, ledgerAccountId: best.ledgerAccountId } : null;
}

/** Amount and fee of a paired transfer: what arrived, and what left minus what arrived. */
export function pairAmounts(out: { amountMinor: number; feeMinor: number | null }, into: { amountMinor: number }): { amountMinor: number; feeMinor: number } {
  return { amountMinor: into.amountMinor, feeMinor: Math.max(0, out.amountMinor + (out.feeMinor ?? 0) - into.amountMinor) };
}

async function ownNames(tx: DbOrTx, userId: string): Promise<{ display: string | null; holders: string[] }> {
  const [u] = await tx.select({ displayName: users.displayName }).from(users).where(eq(users.id, userId)).limit(1);
  const holders = await tx
    .select({ holderName: paymentMethods.holderName })
    .from(paymentMethods)
    .where(and(eq(paymentMethods.ownerUserId, userId), isNull(paymentMethods.archivedAt)));
  return { display: u?.displayName ?? null, holders: holders.map((h) => h.holderName).filter((h): h is string => Boolean(h)) };
}

async function providerNames(tx: DbOrTx, accounts: readonly AccountRow[]): Promise<Map<string, string[]>> {
  const ids = [...new Set(accounts.map((a) => a.registryEntryId).filter((v): v is string => Boolean(v)))];
  const entries = ids.length ? await tx.select().from(registryEntries).where(inArray(registryEntries.id, ids)) : [];
  const byId = new Map(entries.map((e) => [e.id, [e.name, e.shortName, e.code, ...e.aliases]]));
  return new Map(accounts.map((a) => [a.id, [a.name ?? '', ...(a.registryEntryId ? (byId.get(a.registryEntryId) ?? []) : [])].map(words).filter(Boolean)]));
}

/** An account whose name (or provider name) appears as a whole phrase in the text. */
function accountNamedIn(text: string, accounts: readonly AccountRow[], names: Map<string, string[]>, subtypes: readonly string[], exclude: string | null): AccountRow | null {
  const hay = ` ${words(text)} `;
  if (!hay.trim()) return null;
  const hits = accounts.filter((a) => a.id !== exclude && subtypes.includes(a.subtype) && (names.get(a.id) ?? []).some((n) => n.length >= 3 && hay.includes(` ${n} `)));
  return hits.length === 1 ? (hits[0] ?? null) : null;
}

interface TransferGuess {
  accountId: string | null;
  confidence: number;
}

/** Top-ups, card and paylater repayments, transfers to the user's own name, and user transfer rules. */
async function ownTransferGuess(tx: DbOrTx, c: EnrichInput, accountId: string | null, accounts: readonly AccountRow[]): Promise<TransferGuess | null> {
  const text = [c.counterpartyName, c.merchant].filter(Boolean).join(' ');
  const names = await providerNames(tx, accounts);
  if (c.channelType === 'topup') {
    if (c.direction === 'out') {
      const target = accountNamedIn(text, accounts, names, ['ewallet', 'emoney_card'], accountId);
      return { accountId: target?.id ?? null, confidence: target ? 0.85 : 0.6 };
    }
    return { accountId: null, confidence: 0.6 };
  }
  if (c.direction === 'out' && text) {
    const liability = accountNamedIn(text, accounts, names, ['credit_card', 'paylater'], accountId);
    if (liability) return { accountId: liability.id, confidence: 0.75 };
  }
  if (c.counterpartyName) {
    const counterparty = normalizeMerchant(c.counterpartyName);
    const rules = await tx
      .select({ pattern: categoryRules.pattern })
      .from(categoryRules)
      .where(and(eq(categoryRules.userId, c.userId), eq(categoryRules.isTransfer, true), eq(categoryRules.matchField, 'counterparty')));
    if (rules.some((r) => r.pattern && ` ${counterparty} `.includes(` ${r.pattern} `))) return { accountId: null, confidence: 0.8 };
    const own = await ownNames(tx, c.userId);
    const holder = own.holders.length ? Math.max(...own.holders.map((h) => nameSimilarity(c.counterpartyName ?? '', h))) : 0;
    const display = own.display ? nameSimilarity(c.counterpartyName, own.display) : 0;
    if (holder >= 0.9 || display >= 1) {
      const other = c.direction === 'out' ? accountNamedIn(text, accounts, names, ['bank', 'ewallet'], accountId) : null;
      return { accountId: other?.id ?? null, confidence: 0.7 };
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// 4. Split-bill link and existing entries
// ---------------------------------------------------------------------------

async function billLink(tx: DbOrTx, c: EnrichInput): Promise<CandidateSuggestion | null> {
  const t = c.occurredAt.getTime();
  const rows = await tx
    .select({ id: bills.id, title: bills.title, occurredAt: bills.occurredAt, paid: billPayers.amountPaidMinor })
    .from(billPayers)
    .innerJoin(bills, eq(bills.id, billPayers.billId))
    .innerJoin(billParticipants, eq(billParticipants.id, billPayers.participantId))
    .where(
      and(
        eq(billParticipants.userId, c.userId),
        inArray(bills.status, ['published', 'settled']),
        eq(bills.currency, c.currency),
        between(bills.occurredAt, new Date(t - BILL_LINK_WINDOW_MS), new Date(t + BILL_LINK_WINDOW_MS)),
      ),
    );
  let best: { id: string; title: string; score: number } | null = null;
  for (const r of rows) {
    const diff = Math.abs(r.paid - c.amountMinor);
    if (diff > Math.max(Math.round(c.amountMinor * 0.01), 0)) continue;
    // Already attached to another capture?
    const linked = await tx
      .select({ id: captureLinks.id })
      .from(captureLinks)
      .innerJoin(journalEntries, eq(journalEntries.id, captureLinks.journalEntryId))
      .where(and(eq(journalEntries.ownerUserId, c.userId), eq(journalEntries.billId, r.id)))
      .limit(1);
    if (linked.length) continue;
    const score = 1 - diff / Math.max(1, c.amountMinor) - Math.abs(r.occurredAt.getTime() - t) / (BILL_LINK_WINDOW_MS * 4);
    if (!best || score > best.score) best = { id: r.id, title: r.title, score };
  }
  return best ? { type: 'bill_payment', billId: best.id, billTitle: best.title, confidence: Math.max(0.5, Math.min(0.95, best.score)) } : null;
}

/** A posted manual transaction with this amount on this account (or any account): link, never count twice. */
async function existingEntry(tx: DbOrTx, c: EnrichInput, accountId: string | null, accounts: readonly AccountRow[]): Promise<CandidateSuggestion | null> {
  if (accounts.length === 0) return null;
  const t = c.occurredAt.getTime();
  const signed = c.direction === 'out' ? -(c.amountMinor + (c.feeMinor ?? 0)) : c.amountMinor;
  const accountIds = accountId ? [accountId] : accounts.map((a) => a.id);
  const rows = await tx
    .select({ id: journalEntries.id, description: journalEntries.description, occurredAt: journalEntries.occurredAt })
    .from(journalLines)
    .innerJoin(journalEntries, eq(journalEntries.id, journalLines.journalEntryId))
    .where(
      and(
        eq(journalLines.ownerUserId, c.userId),
        inArray(journalLines.ledgerAccountId, accountIds),
        eq(journalLines.amountMinor, signed),
        eq(journalEntries.status, 'posted'),
        eq(journalEntries.kind, 'standard'),
        eq(journalEntries.source, 'manual'),
        between(journalEntries.occurredAt, new Date(t - EXISTING_ENTRY_WINDOW_MS), new Date(t + EXISTING_ENTRY_WINDOW_MS)),
        notExists(tx.select({ one: sql`1` }).from(captureLinks).where(eq(captureLinks.journalEntryId, journalEntries.id))),
      ),
    );
  const best = rows.sort((a, b) => Math.abs(a.occurredAt.getTime() - t) - Math.abs(b.occurredAt.getTime() - t))[0];
  return best ? { type: 'existing_entry', entryId: best.id, entryDescription: best.description, confidence: 0.7 } : null;
}

// ---------------------------------------------------------------------------
// 6. Merchant normalization
// ---------------------------------------------------------------------------

let directory: { at: number; rows: { name: string; aliases: string[] }[] } | null = null;

/** "PT INDOMARET TBK JKT" -> "Indomaret" (merchant directory), else a tidy display name. */
export async function normalizeMerchantName(tx: DbOrTx, raw: string | null): Promise<string | null> {
  if (!raw) return null;
  if (!directory || Date.now() - directory.at > 60_000) {
    const rows = await tx.select({ name: merchants.name, normalized: merchants.normalized, aliases: merchants.aliases }).from(merchants);
    directory = { at: Date.now(), rows: rows.map((r) => ({ name: r.name, aliases: [r.normalized, ...r.aliases].map((a) => normalizeMerchant(a)).filter(Boolean) })) };
  }
  const text = ` ${normalizeMerchant(raw)} `;
  let best: { name: string; len: number } | null = null;
  for (const m of directory.rows) {
    for (const a of m.aliases) if (text.includes(` ${a} `) && (!best || a.length > best.len)) best = { name: m.name, len: a.length };
  }
  return best?.name ?? displayName(raw);
}

// ---------------------------------------------------------------------------
// The pipeline
// ---------------------------------------------------------------------------

/**
 * Enriches a new capture inside the intake transaction. `settlement` is the
 * settlement stream's suggestion, computed by the caller before the
 * transaction (it reads the database on its own connection).
 */
export async function enrich(tx: DbOrTx, c: EnrichInput, source: SourceRow | null, settlement: SettlementMatch | null): Promise<Enrichment> {
  const accounts = await captureAccounts(tx, c.userId);
  const confidence: Record<string, number> = {};

  // 1. Account mapping.
  const mapped = await mapAccount(tx, c, source, accounts);
  confidence.account = mapped.confidence;

  // 2. Own-account transfers.
  let txType: Enrichment['txType'] = c.direction === 'in' ? 'income' : 'expense';
  let transferAccountId: string | null = null;
  let pairCandidateId: string | null = null;
  let suggestion: CandidateSuggestion | null = null;
  const pair = await findTransferPair(tx, c, mapped.accountId);
  if (pair) {
    txType = 'transfer';
    // The partner's account, else what the text names (for example the e-wallet of a top-up).
    transferAccountId = pair.ledgerAccountId ?? (await ownTransferGuess(tx, c, mapped.accountId, accounts))?.accountId ?? null;
    pairCandidateId = pair.id;
    suggestion = { type: 'own_transfer', pairCandidateId: pair.id, confidence: 0.85 };
  } else {
    const guess = await ownTransferGuess(tx, c, mapped.accountId, accounts);
    if (guess) {
      txType = 'transfer';
      transferAccountId = guess.accountId;
      suggestion = { type: 'own_transfer', pairCandidateId: null, confidence: guess.confidence };
    }
  }

  // 4-5. Bill link, settlement match, an existing manual entry.
  if (!suggestion && txType === 'expense') suggestion = await billLink(tx, c);
  if (!suggestion && txType === 'income' && settlement) {
    suggestion = { type: 'settlement_match', obligationId: settlement.obligationId, debtorUserId: settlement.debtorUserId, confidence: settlement.confidence };
  }
  if (!suggestion && txType !== 'transfer') suggestion = await existingEntry(tx, c, mapped.accountId, accounts);

  // 3 and 6. Fees, merchant and category (transfers use the system category).
  // Money out to a counterparty that is not a transfer is a purchase from a merchant.
  const merchant = await normalizeMerchantName(tx, c.merchant ?? (c.direction === 'out' && c.channelType !== 'transfer' ? c.counterpartyName : null));
  let categoryId: string | null = null;
  if (txType !== 'transfer') {
    if (c.channelType === 'fee') {
      categoryId = (await findCategory(tx, c.userId, { categoryCode: CATEGORY.biayaBankAdmin })).id;
      confidence.category = 0.9;
    } else {
      const prediction = await predictCategory(
        {
          userId: c.userId,
          merchant: merchant ?? c.counterpartyName,
          description: c.counterpartyName,
          amount: c.amountMinor,
          direction: c.direction,
          isPersonTransfer: !merchant,
        },
        tx,
      );
      categoryId = prediction.categoryId;
      confidence.category = prediction.confidence;
    }
  }

  return {
    ledgerAccountId: mapped.accountId,
    accountSource: mapped.accountSource,
    txType,
    transferAccountId,
    pairCandidateId,
    suggestion,
    categoryId,
    predictedCategoryId: categoryId,
    merchant,
    confidence,
  };
}
