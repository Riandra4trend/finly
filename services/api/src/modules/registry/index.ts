// Bank and e-wallet registry for pickers (F5, F10) and the default categories (F11).
import { registryEntries } from '@finly/db';
import { AccountListQuery, CategoryView, Id } from '@finly/validation';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { authOf, requireAuth } from '../../core/auth.ts';
import { db } from '../../core/db.ts';
import { defineModule } from '../../core/module.ts';
import { listCategories } from '../categories/service.ts';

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

    // Default categories (with the user's edits from the money stream) plus the
    // user's own, excluding archived ones unless ?includeArchived=true. Items are
    // CategoryItem plus sortOrder, isSystem and isArchived (CategoryView).
    app.get(
      '/v1/categories',
      { preHandler: requireAuth, schema: { querystring: AccountListQuery, response: { 200: z.object({ items: z.array(CategoryView) }) } } },
      async (request) => ({ items: await listCategories(db, authOf(request).userId, { includeArchived: request.query.includeArchived }) }),
    );
  },
});
