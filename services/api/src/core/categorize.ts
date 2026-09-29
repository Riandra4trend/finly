// STUB (foundation). The money stream replaces the body with F11 prediction:
// the user's rules, then their history with the merchant, then the global
// merchant directory, then "Lainnya" (low confidence stays in Review Inbox).
// Transfers to people are never categorized from personal names.
import { CATEGORY } from '@finly/domain';
import type { Direction } from '@finly/validation';
import { findCategory } from './ledger.ts';
import { db } from './db.ts';

export interface CategorizeInput {
  userId: string;
  merchant?: string | null;
  description?: string | null;
  /** Minor units. */
  amount?: number | null;
  direction: Direction;
}

export interface CategoryPrediction {
  categoryId: string;
  categoryCode: string;
  /** 0..1 */
  confidence: number;
  source: 'rule' | 'history' | 'directory' | 'default';
}

export async function predictCategory(input: CategorizeInput): Promise<CategoryPrediction> {
  const code = input.direction === 'in' ? CATEGORY.pemasukanLainnya : CATEGORY.lainnya;
  const category = await findCategory(db, input.userId, { categoryCode: code });
  return { categoryId: category.id, categoryCode: category.code, confidence: 0, source: 'default' };
}
