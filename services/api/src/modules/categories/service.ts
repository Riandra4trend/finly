// Categories as one user sees them: the shared defaults with the user's
// overrides (name, icon, colour, order, archived) plus the user's own.
import { categories, categoryOverrides } from '@finly/db';
import { CATEGORY } from '@finly/domain';
import type { CategoryView } from '@finly/validation';
import { and, asc, eq } from 'drizzle-orm';
import { visibleCategories } from '../../core/categorize.ts';
import type { DbOrTx } from '../../core/db.ts';

/** Fallback categories that can never be archived (predictions land here). */
export const UNARCHIVABLE_CODES: ReadonlySet<string> = new Set([CATEGORY.lainnya, CATEGORY.pemasukanLainnya]);

export async function listCategories(executor: DbOrTx, userId: string, options: { includeArchived?: boolean } = {}): Promise<CategoryView[]> {
  const rows = await executor.select().from(categories).where(visibleCategories(userId)).orderBy(asc(categories.sortOrder), asc(categories.createdAt));
  const overrides = await executor.select().from(categoryOverrides).where(eq(categoryOverrides.userId, userId));
  const byCategory = new Map(overrides.map((o) => [o.categoryId, o]));
  const views: CategoryView[] = rows.map((r) => {
    const o = byCategory.get(r.id);
    return {
      id: r.id,
      code: r.code,
      kind: r.kind,
      nameId: o?.nameId ?? r.nameId,
      nameEn: o?.nameEn ?? r.nameEn,
      parentId: r.parentId,
      icon: o?.icon ?? r.icon,
      color: o?.color ?? r.color,
      sortOrder: o?.sortOrder ?? r.sortOrder,
      isDefault: r.ownerUserId === null,
      isSystem: r.kind === 'system',
      isArchived: Boolean(r.archivedAt ?? o?.archivedAt),
    };
  });
  views.sort((a, b) => a.sortOrder - b.sortOrder);
  return options.includeArchived ? views : views.filter((v) => !v.isArchived);
}

/** Every visible category (archived included, so old transactions still render) by id. */
export async function categoryMap(executor: DbOrTx, userId: string): Promise<Map<string, CategoryView>> {
  const list = await listCategories(executor, userId, { includeArchived: true });
  return new Map(list.map((c) => [c.id, c]));
}

/** A category id plus its sub-categories (filters by a parent include children). */
export function withChildren(ids: readonly string[], all: Map<string, CategoryView>): string[] {
  const out = new Set(ids);
  for (const c of all.values()) if (c.parentId && out.has(c.parentId)) out.add(c.id);
  return [...out];
}

/** The user's own category row (for edits in place). */
export async function ownCategory(executor: DbOrTx, userId: string, id: string) {
  const [row] = await executor
    .select()
    .from(categories)
    .where(and(eq(categories.id, id), eq(categories.ownerUserId, userId)))
    .limit(1);
  return row ?? null;
}
