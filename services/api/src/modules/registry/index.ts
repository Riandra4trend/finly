// Bank and e-wallet registry for pickers (F5, F10) and the default categories (F11).
import { categories, registryEntries } from '@finly/db';
import { Id } from '@finly/validation';
import { asc, eq, isNull, or } from 'drizzle-orm';
import { z } from 'zod';
import { authOf, requireAuth } from '../../core/auth.ts';
import { db } from '../../core/db.ts';
import { defineModule } from '../../core/module.ts';

export const RegistryEntry = z.object({
  id: Id,
  code: z.string(),
  kind: z.enum(['bank', 'ewallet']),
  name: z.string(),
  shortName: z.string(),
  aliases: z.array(z.string()),
});

export const CategoryItem = z.object({
  id: Id,
  code: z.string(),
  kind: z.enum(['expense', 'income', 'system']),
  nameId: z.string(),
  nameEn: z.string(),
  parentId: Id.nullable(),
  icon: z.string(),
  color: z.string(),
  isDefault: z.boolean(),
});

export default defineModule({
  name: 'registry',
  routes(app) {
    app.get('/v1/registry/banks', { preHandler: requireAuth, schema: { response: { 200: z.object({ items: z.array(RegistryEntry) }) } } }, async () => {
      const rows = await db.select().from(registryEntries).where(eq(registryEntries.active, true)).orderBy(asc(registryEntries.sortOrder));
      return { items: rows.map((r) => ({ id: r.id, code: r.code, kind: r.kind, name: r.name, shortName: r.shortName, aliases: r.aliases })) };
    });

    // Default categories plus the user's own, excluding archived ones.
    app.get('/v1/categories', { preHandler: requireAuth, schema: { response: { 200: z.object({ items: z.array(CategoryItem) }) } } }, async (request) => {
      const { userId } = authOf(request);
      const rows = await db
        .select()
        .from(categories)
        .where(or(isNull(categories.ownerUserId), eq(categories.ownerUserId, userId)))
        .orderBy(asc(categories.sortOrder));
      return {
        items: rows
          .filter((r) => !r.archivedAt)
          .map((r) => ({
            id: r.id,
            code: r.code,
            kind: r.kind,
            nameId: r.nameId,
            nameEn: r.nameEn,
            parentId: r.parentId,
            icon: r.icon,
            color: r.color,
            isDefault: r.ownerUserId === null,
          })),
      };
    });
  },
});
