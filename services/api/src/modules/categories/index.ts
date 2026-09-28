// Categories, rules, prediction and tags (F11). GET /v1/categories itself is
// served by the registry module (foundation) and lists categories through
// listCategories() below, so the user's edits of defaults apply everywhere.
import { categories, categoryOverrides, categoryRules, journalEntries } from '@finly/db';
import { newId } from '@finly/domain';
import {
  CategoryCreateInput,
  CategoryPredictInput,
  CategoryPrediction,
  CategoryRuleCreateInput,
  CategoryRuleCreateResult,
  CategoryRuleView,
  CategoryUpdateInput,
  CategoryView,
  IdParams,
} from '@finly/validation';
import { and, desc, eq, isNull, ne, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { authOf, requireAuth } from '../../core/auth.ts';
import { normalizeMerchant, predictCategory } from '../../core/categorize.ts';
import { db, type DbOrTx } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { defineModule } from '../../core/module.ts';
import { invalidate } from '../../core/realtime.ts';
import { applyCategoryToMerchant } from '../transactions/service.ts';
import { categoryMap, ownCategory, UNARCHIVABLE_CODES } from './service.ts';

const KEYS = [['categories'], ['transactions'], ['money']];

async function visibleCategory(executor: DbOrTx, userId: string, id: string): Promise<CategoryView> {
  const c = (await categoryMap(executor, userId)).get(id);
  if (!c) throw errors.notFound('category_not_found');
  return c;
}

function ruleView(r: typeof categoryRules.$inferSelect): CategoryRuleView {
  return {
    id: r.id,
    matchField: r.matchField,
    pattern: r.pattern,
    direction: r.direction,
    categoryId: r.categoryId,
    isTransfer: r.isTransfer,
    hits: r.hits,
    createdAt: r.createdAt.toISOString(),
  };
}

async function upsertOverride(userId: string, categoryId: string, values: Partial<typeof categoryOverrides.$inferInsert>): Promise<void> {
  await db
    .insert(categoryOverrides)
    .values({ userId, categoryId, ...values })
    .onConflictDoUpdate({ target: [categoryOverrides.userId, categoryOverrides.categoryId], set: { ...values, updatedAt: new Date() } });
}

export default defineModule({
  name: 'categories',
  routes(app) {
    app.post('/v1/categories', { preHandler: requireAuth, schema: { body: CategoryCreateInput, response: { 201: CategoryView } } }, async (request, reply) => {
      const { userId } = authOf(request);
      const input = request.body;
      if (input.parentId) {
        const parent = await visibleCategory(db, userId, input.parentId);
        if (parent.kind !== input.kind || parent.parentId) throw errors.unprocessable('invalid_parent');
      }
      const [count] = await db
        .select({ n: sql<string>`count(*)` })
        .from(categories)
        .where(eq(categories.ownerUserId, userId));
      const [row] = await db
        .insert(categories)
        .values({
          ownerUserId: userId,
          code: `u_${newId().replace(/-/g, '').slice(-16)}`,
          kind: input.kind,
          nameId: input.nameId,
          nameEn: input.nameEn ?? input.nameId,
          parentId: input.parentId ?? null,
          icon: input.icon,
          color: input.color,
          sortOrder: 1000 + Number(count?.n ?? 0),
        })
        .returning({ id: categories.id });
      if (!row) throw new Error('category insert failed');
      invalidate({ userIds: [userId] }, KEYS);
      return reply.status(201).send(await visibleCategory(db, userId, row.id));
    });

    app.patch(
      '/v1/categories/:id',
      { preHandler: requireAuth, schema: { params: IdParams, body: CategoryUpdateInput, response: { 200: CategoryView } } },
      async (request) => {
        const { userId } = authOf(request);
        const { id } = request.params;
        const input = request.body;
        const current = await visibleCategory(db, userId, id);
        if (current.isSystem) throw errors.conflict('category_is_system');
        if (current.isDefault) {
          if (input.parentId !== undefined && input.parentId !== current.parentId) throw errors.unprocessable('default_parent_fixed');
          await upsertOverride(userId, id, {
            ...(input.nameId !== undefined ? { nameId: input.nameId } : {}),
            ...(input.nameEn !== undefined ? { nameEn: input.nameEn } : {}),
            ...(input.icon !== undefined ? { icon: input.icon } : {}),
            ...(input.color !== undefined ? { color: input.color } : {}),
            ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
          });
        } else {
          if (input.parentId) {
            const parent = await visibleCategory(db, userId, input.parentId);
            if (parent.kind !== current.kind || parent.parentId || parent.id === id) throw errors.unprocessable('invalid_parent');
          }
          const row = await ownCategory(db, userId, id);
          if (!row) throw errors.notFound('category_not_found');
          await db
            .update(categories)
            .set({
              ...(input.nameId !== undefined ? { nameId: input.nameId } : {}),
              ...(input.nameEn !== undefined ? { nameEn: input.nameEn } : {}),
              ...(input.icon !== undefined ? { icon: input.icon } : {}),
              ...(input.color !== undefined ? { color: input.color } : {}),
              ...(input.parentId !== undefined ? { parentId: input.parentId ?? null } : {}),
              ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
            })
            .where(eq(categories.id, id));
        }
        invalidate({ userIds: [userId] }, KEYS);
        return visibleCategory(db, userId, id);
      },
    );

    for (const [action, archive] of [
      ['archive', true],
      ['unarchive', false],
    ] as const) {
      app.post(`/v1/categories/:id/${action}`, { preHandler: requireAuth, schema: { params: IdParams, response: { 200: CategoryView } } }, async (request) => {
        const { userId } = authOf(request);
        const { id } = request.params;
        const current = await visibleCategory(db, userId, id);
        if (current.isSystem) throw errors.conflict('category_is_system');
        if (archive && UNARCHIVABLE_CODES.has(current.code) && current.isDefault) throw errors.conflict('category_required');
        const archivedAt = archive ? new Date() : null;
        if (current.isDefault) await upsertOverride(userId, id, { archivedAt });
        else await db.update(categories).set({ archivedAt }).where(and(eq(categories.id, id), eq(categories.ownerUserId, userId)));
        invalidate({ userIds: [userId] }, KEYS);
        return visibleCategory(db, userId, id);
      });
    }

    app.post(
      '/v1/categories/predict',
      { preHandler: requireAuth, schema: { body: CategoryPredictInput, response: { 200: CategoryPrediction } } },
      async (request) => {
        const { userId } = authOf(request);
        const b = request.body;
        return predictCategory({
          userId,
          merchant: b.merchant ?? null,
          description: b.description ?? null,
          amount: b.amountMinor ?? null,
          direction: b.direction,
          ...(b.isPersonTransfer !== undefined ? { isPersonTransfer: b.isPersonTransfer } : {}),
        });
      },
    );

    app.get('/v1/category-rules', { preHandler: requireAuth, schema: { response: { 200: z.object({ items: z.array(CategoryRuleView) }) } } }, async (request) => {
      const { userId } = authOf(request);
      const rows = await db.select().from(categoryRules).where(eq(categoryRules.userId, userId)).orderBy(desc(categoryRules.createdAt));
      return { items: rows.map(ruleView) };
    });

    // "Selalu kategorikan [merchant] sebagai [kategori]?" (+ "Terapkan juga ke N transaksi serupa?")
    app.post(
      '/v1/category-rules',
      { preHandler: requireAuth, schema: { body: CategoryRuleCreateInput, response: { 201: CategoryRuleCreateResult } } },
      async (request, reply) => {
        const { userId } = authOf(request);
        const input = request.body;
        const pattern = normalizeMerchant(input.merchant);
        if (pattern.length < 2) throw errors.unprocessable('invalid_pattern');
        const category = await visibleCategory(db, userId, input.categoryId);
        if (category.isSystem) throw errors.unprocessable('category_not_pickable');
        const direction = input.direction ?? (category.kind === 'income' ? 'in' : 'out');
        const result = await db.transaction(async (tx) => {
          const [existing] = await tx
            .select()
            .from(categoryRules)
            .where(
              and(
                eq(categoryRules.userId, userId),
                eq(categoryRules.matchField, 'merchant'),
                eq(categoryRules.pattern, pattern),
                or(eq(categoryRules.direction, direction), isNull(categoryRules.direction)),
              ),
            )
            .limit(1);
          const [rule] = existing
            ? await tx
                .update(categoryRules)
                .set({ categoryId: category.id, direction, updatedAt: new Date() })
                .where(eq(categoryRules.id, existing.id))
                .returning()
            : await tx.insert(categoryRules).values({ userId, matchField: 'merchant', pattern, direction, categoryId: category.id }).returning();
          if (!rule) throw new Error('rule upsert failed');
          const appliedCount = input.applyToSimilar ? await applyCategoryToMerchant(tx, userId, pattern, category.id) : 0;
          return { rule: ruleView(rule), appliedCount };
        });
        invalidate({ userIds: [userId] }, KEYS);
        return reply.status(201).send(result);
      },
    );

    app.delete(
      '/v1/category-rules/:id',
      { preHandler: requireAuth, schema: { params: IdParams, response: { 200: z.object({ ok: z.literal(true) }) } } },
      async (request) => {
        const { userId } = authOf(request);
        const deleted = await db
          .delete(categoryRules)
          .where(and(eq(categoryRules.id, request.params.id), eq(categoryRules.userId, userId)))
          .returning({ id: categoryRules.id });
        if (deleted.length === 0) throw errors.notFound('rule_not_found');
        return { ok: true as const };
      },
    );

    app.get(
      '/v1/tags',
      { preHandler: requireAuth, schema: { response: { 200: z.object({ items: z.array(z.object({ name: z.string(), count: z.number().int() })) }) } } },
      async (request) => {
        const { userId } = authOf(request);
        const rows = await db
          .select({ name: sql<string>`t.tag`, count: sql<string>`count(*)` })
          .from(sql`${journalEntries}, unnest(${journalEntries.tags}) as t(tag)`)
          .where(and(eq(journalEntries.ownerUserId, userId), ne(journalEntries.status, 'void')))
          .groupBy(sql`t.tag`)
          .orderBy(sql`count(*) desc`)
          .limit(200);
        return { items: rows.map((r) => ({ name: r.name, count: Number(r.count) })) };
      },
    );
  },
});
