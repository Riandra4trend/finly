// Category prediction (F11), implemented by the money stream. Order: the
// user's own rules, then the user's history with that merchant, then the
// global merchant directory (`merchants`, seeded), then "Lainnya" with
// confidence 0 (low-confidence predictions stay in the Review Inbox).
// Transfers to people are never categorized from personal names by global
// data: pass isPersonTransfer and only the user's own rules and history apply.
// The directory matches whole words of curated brand aliases only, so a
// personal name never matches by accident.
import { categories, categoryOverrides, categoryRules, journalEntries, merchants } from '@finly/db';
import { CATEGORY } from '@finly/domain';
import type { Direction } from '@finly/validation';
import { and, desc, eq, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { db, type DbOrTx } from './db.ts';
import { findCategory, type CategoryRow } from './ledger.ts';

export interface CategorizeInput {
  userId: string;
  merchant?: string | null;
  description?: string | null;
  /** Minor units. */
  amount?: number | null;
  direction: Direction;
  /** A transfer to a person: skip the global directory (names are never categorized globally). */
  isPersonTransfer?: boolean;
}

export interface CategoryPrediction {
  categoryId: string;
  categoryCode: string;
  /** 0..1 */
  confidence: number;
  source: 'rule' | 'history' | 'directory' | 'default';
}

/** Lowercase words only: "PT. Indomaret Tbk - Jl. Sudirman" -> "indomaret jl sudirman". */
export function normalizeMerchant(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(pt|cv|tbk|persero|ud)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Whole-word containment on normalized text. */
export function containsWords(text: string, phrase: string): boolean {
  if (!text || !phrase) return false;
  return ` ${text} `.includes(` ${phrase} `);
}

const kindFor = (direction: Direction) => (direction === 'in' ? 'income' : 'expense');

/** Categories the user archived (own rows or overrides of defaults). */
async function archivedCategoryIds(executor: DbOrTx, userId: string): Promise<Set<string>> {
  const own = await executor
    .select({ id: categories.id })
    .from(categories)
    .where(and(eq(categories.ownerUserId, userId), isNotNull(categories.archivedAt)));
  const overridden = await executor
    .select({ id: categoryOverrides.categoryId })
    .from(categoryOverrides)
    .where(and(eq(categoryOverrides.userId, userId), isNotNull(categoryOverrides.archivedAt)));
  return new Set([...own, ...overridden].map((r) => r.id));
}

let directoryCache: { at: number; rows: { aliases: string[]; code: string }[] } | null = null;

async function merchantDirectory(executor: DbOrTx): Promise<{ aliases: string[]; code: string }[]> {
  if (directoryCache && Date.now() - directoryCache.at < 60_000 && directoryCache.rows.length > 0) return directoryCache.rows;
  const rows = await executor.select({ normalized: merchants.normalized, aliases: merchants.aliases, code: merchants.defaultCategoryCode }).from(merchants);
  const list = rows
    .filter((r): r is { normalized: string; aliases: string[]; code: string } => Boolean(r.code))
    .map((r) => ({ aliases: [...new Set([r.normalized, ...r.aliases.map((a) => normalizeMerchant(a))])].filter(Boolean), code: r.code }));
  directoryCache = { at: Date.now(), rows: list };
  return list;
}

/** Test and seed hook: forget the cached directory. */
export function resetMerchantDirectoryCache(): void {
  directoryCache = null;
}

export async function predictCategory(input: CategorizeInput, executor: DbOrTx = db): Promise<CategoryPrediction> {
  const wantKind = kindFor(input.direction);
  const merchant = normalizeMerchant(input.merchant);
  const description = normalizeMerchant(input.description);
  const archived = await archivedCategoryIds(executor, input.userId);

  // 1. The user's own rules (longest matching pattern wins).
  if (merchant || description) {
    const rules = await executor
      .select({ rule: categoryRules, kind: categories.kind })
      .from(categoryRules)
      .innerJoin(categories, eq(categories.id, categoryRules.categoryId))
      .where(eq(categoryRules.userId, input.userId));
    let best: (typeof rules)[number] | null = null;
    for (const r of rules) {
      if (r.rule.direction && r.rule.direction !== input.direction) continue;
      if (r.kind !== wantKind || archived.has(r.rule.categoryId)) continue;
      const field = r.rule.matchField === 'description' ? description : merchant || description;
      if (!containsWords(field, r.rule.pattern)) continue;
      if (!best || r.rule.pattern.length > best.rule.pattern.length) best = r;
    }
    if (best) {
      await executor
        .update(categoryRules)
        .set({ hits: sql`${categoryRules.hits} + 1` })
        .where(eq(categoryRules.id, best.rule.id));
      const category = await findCategory(executor, input.userId, { categoryId: best.rule.categoryId });
      return { categoryId: category.id, categoryCode: category.code, confidence: 0.95, source: 'rule' };
    }
  }

  // 2. The user's history with this merchant (most frequent category, then most recent).
  if (merchant) {
    const rows = await executor
      .select({ merchant: journalEntries.merchant, categoryId: journalEntries.categoryId, kind: categories.kind })
      .from(journalEntries)
      .innerJoin(categories, eq(categories.id, journalEntries.categoryId))
      .where(
        and(
          eq(journalEntries.ownerUserId, input.userId),
          eq(journalEntries.status, 'posted'),
          eq(journalEntries.kind, 'standard'),
          isNull(journalEntries.refundOfEntryId),
          isNotNull(journalEntries.merchant),
        ),
      )
      .orderBy(desc(journalEntries.occurredAt))
      .limit(400);
    const counts = new Map<string, number>();
    let total = 0;
    for (const r of rows) {
      if (!r.categoryId || r.kind !== wantKind || archived.has(r.categoryId)) continue;
      if (normalizeMerchant(r.merchant) !== merchant) continue;
      counts.set(r.categoryId, (counts.get(r.categoryId) ?? 0) + 1);
      total += 1;
    }
    if (total > 0) {
      // Map preserves insertion order (most recent first), so ties go to the most recent.
      let bestId = '';
      let bestCount = 0;
      for (const [id, count] of counts) {
        if (count > bestCount) {
          bestId = id;
          bestCount = count;
        }
      }
      const category = await findCategory(executor, input.userId, { categoryId: bestId });
      const confidence = Math.min(0.9, 0.55 + 0.35 * (bestCount / total) * Math.min(1, total / 3));
      return { categoryId: category.id, categoryCode: category.code, confidence: Math.round(confidence * 100) / 100, source: 'history' };
    }
  }

  // 3. The global merchant directory (brands only; never for transfers to people).
  if (!input.isPersonTransfer && (merchant || description)) {
    const directory = await merchantDirectory(executor);
    let best = null as { code: string; alias: string } | null;
    for (const text of [merchant, description]) {
      if (!text) continue;
      for (const entry of directory) {
        for (const alias of entry.aliases) {
          if (containsWords(text, alias) && (!best || alias.length > best.alias.length)) best = { code: entry.code, alias };
        }
      }
      if (best) break;
    }
    if (best) {
      const category = await findCategory(executor, input.userId, { categoryCode: best.code }).catch(() => null);
      if (category && category.kind === wantKind && !archived.has(category.id)) {
        return { categoryId: category.id, categoryCode: category.code, confidence: 0.7, source: 'directory' };
      }
    }
  }

  // 4. Lainnya: ask the user.
  const fallback = await findCategory(executor, input.userId, { categoryCode: input.direction === 'in' ? CATEGORY.pemasukanLainnya : CATEGORY.lainnya });
  return { categoryId: fallback.id, categoryCode: fallback.code, confidence: 0, source: 'default' };
}

/** Whether a category may be chosen by a user for spending or income (never system ones). */
export function isPickable(category: Pick<CategoryRow, 'kind'>): boolean {
  return category.kind === 'expense' || category.kind === 'income';
}

/** The filter for categories a user can see: defaults plus their own. */
export const visibleCategories = (userId: string) => or(isNull(categories.ownerUserId), eq(categories.ownerUserId, userId));
