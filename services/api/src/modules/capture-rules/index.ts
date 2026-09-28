// Per-user capture rules (F1 items 7-9; capture-core).
//   GET/POST /v1/auto-confirm-rules, PATCH/DELETE /v1/auto-confirm-rules/:id
//     ("Selalu konfirmasi GoPay di bawah Rp 100.000"; never applied to unverified captures)
//   GET/PUT /v1/account-mappings, DELETE /v1/account-mappings/:id
//     (source + account hint -> account: ask once, then remember)
import { accountMappings, autoConfirmRules, ledgerAccounts } from '@finly/db';
import {
  AccountMappingUpsertInput,
  AccountMappingView,
  AutoConfirmRuleCreateInput,
  AutoConfirmRuleUpdateInput,
  AutoConfirmRuleView,
  IdParams,
} from '@finly/validation';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { authOf, requireAuth } from '../../core/auth.ts';
import { db } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { defineModule } from '../../core/module.ts';
import { invalidate } from '../../core/realtime.ts';
import { captureAccounts, loadSources, sourceName, type SourceRow } from '../captures/lib.ts';
import { rememberMapping } from '../review-inbox/service.ts';

const KEYS = [['captures', 'rules'], ['captures', 'mappings']];
const Ok = z.object({ ok: z.literal(true) });

type RuleRow = typeof autoConfirmRules.$inferSelect;

function ruleView(r: RuleRow, sources: Map<string, SourceRow>): z.infer<typeof AutoConfirmRuleView> {
  return {
    id: r.id,
    sourceCode: r.sourceCode ?? '',
    sourceName: sourceName(sources, r.sourceCode) ?? '',
    direction: r.direction,
    maxAmountMinor: r.maxAmountMinor,
    enabled: r.enabled,
    createdAt: r.createdAt.toISOString(),
  };
}

async function ownedRule(userId: string, id: string): Promise<RuleRow> {
  const [row] = await db
    .select()
    .from(autoConfirmRules)
    .where(and(eq(autoConfirmRules.id, id), eq(autoConfirmRules.userId, userId)))
    .limit(1);
  if (!row) throw errors.notFound('rule_not_found');
  return row;
}

async function mappingViews(userId: string): Promise<z.infer<typeof AccountMappingView>[]> {
  const sources = await loadSources();
  const rows = await db
    .select({ m: accountMappings, name: ledgerAccounts.name, subtype: ledgerAccounts.subtype })
    .from(accountMappings)
    .innerJoin(ledgerAccounts, eq(ledgerAccounts.id, accountMappings.ledgerAccountId))
    .where(eq(accountMappings.userId, userId))
    .orderBy(desc(accountMappings.createdAt));
  return rows.map(({ m, name, subtype }) => ({
    id: m.id,
    sourceCode: m.sourceCode,
    sourceName: sourceName(sources, m.sourceCode) ?? m.sourceCode,
    accountHint: m.accountHint,
    account: { id: m.ledgerAccountId, name: name ?? '', subtype },
    createdAt: m.createdAt.toISOString(),
  }));
}

export default defineModule({
  name: 'capture-rules',
  routes(app) {
    app.get('/v1/auto-confirm-rules', { preHandler: requireAuth, schema: { response: { 200: z.object({ items: z.array(AutoConfirmRuleView) }) } } }, async (request) => {
      const { userId } = authOf(request);
      const sources = await loadSources();
      const rows = await db.select().from(autoConfirmRules).where(eq(autoConfirmRules.userId, userId)).orderBy(desc(autoConfirmRules.createdAt));
      return { items: rows.map((r) => ruleView(r, sources)) };
    });

    app.post('/v1/auto-confirm-rules', { preHandler: requireAuth, schema: { body: AutoConfirmRuleCreateInput, response: { 201: AutoConfirmRuleView } } }, async (request, reply) => {
      const { userId } = authOf(request);
      const input = request.body;
      const sources = await loadSources();
      if (!sources.has(input.sourceCode)) throw errors.unprocessable('unknown_source');
      // One rule per source and direction: a second create replaces the limit.
      const [existing] = await db
        .select()
        .from(autoConfirmRules)
        .where(and(eq(autoConfirmRules.userId, userId), eq(autoConfirmRules.sourceCode, input.sourceCode)))
        .limit(1);
      const values = { direction: input.direction, maxAmountMinor: input.maxAmountMinor, enabled: input.enabled, updatedAt: new Date() };
      const [row] = existing
        ? await db.update(autoConfirmRules).set(values).where(eq(autoConfirmRules.id, existing.id)).returning()
        : await db.insert(autoConfirmRules).values({ userId, sourceCode: input.sourceCode, ...values }).returning();
      if (!row) throw new Error('rule upsert failed');
      invalidate({ userIds: [userId] }, KEYS);
      return reply.status(201).send(ruleView(row, sources));
    });

    app.patch(
      '/v1/auto-confirm-rules/:id',
      { preHandler: requireAuth, schema: { params: IdParams, body: AutoConfirmRuleUpdateInput, response: { 200: AutoConfirmRuleView } } },
      async (request) => {
        const { userId } = authOf(request);
        await ownedRule(userId, request.params.id);
        const input = request.body;
        const [row] = await db
          .update(autoConfirmRules)
          .set({
            ...(input.direction !== undefined ? { direction: input.direction } : {}),
            ...(input.maxAmountMinor !== undefined ? { maxAmountMinor: input.maxAmountMinor } : {}),
            ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
            updatedAt: new Date(),
          })
          .where(eq(autoConfirmRules.id, request.params.id))
          .returning();
        if (!row) throw errors.notFound('rule_not_found');
        invalidate({ userIds: [userId] }, KEYS);
        return ruleView(row, await loadSources());
      },
    );

    app.delete('/v1/auto-confirm-rules/:id', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: Ok } } }, async (request) => {
      const { userId } = authOf(request);
      await ownedRule(userId, request.params.id);
      // Confirmed candidates keep the rule id as history (no foreign key).
      await db.delete(autoConfirmRules).where(eq(autoConfirmRules.id, request.params.id));
      invalidate({ userIds: [userId] }, KEYS);
      return { ok: true as const };
    });

    app.get('/v1/account-mappings', { preHandler: requireAuth, schema: { response: { 200: z.object({ items: z.array(AccountMappingView) }) } } }, async (request) => ({
      items: await mappingViews(authOf(request).userId),
    }));

    app.put('/v1/account-mappings', { preHandler: requireAuth, schema: { body: AccountMappingUpsertInput, response: { 200: AccountMappingView } } }, async (request) => {
      const { userId } = authOf(request);
      const input = request.body;
      if (!(await loadSources()).has(input.sourceCode)) throw errors.unprocessable('unknown_source');
      const accounts = await captureAccounts(db, userId);
      if (!accounts.some((a) => a.id === input.ledgerAccountId)) throw errors.unprocessable('account_not_found');
      await db.transaction((tx) => rememberMapping(tx, userId, input.sourceCode, input.accountHint, input.ledgerAccountId));
      const [row] = await db
        .select()
        .from(accountMappings)
        .where(and(eq(accountMappings.userId, userId), eq(accountMappings.sourceCode, input.sourceCode), eq(accountMappings.accountHint, input.accountHint)))
        .limit(1);
      if (!row) throw new Error('mapping upsert failed');
      invalidate({ userIds: [userId] }, [...KEYS, ['review']]);
      const view = (await mappingViews(userId)).find((m) => m.id === row.id);
      if (!view) throw errors.notFound('mapping_not_found');
      return view;
    });

    app.delete('/v1/account-mappings/:id', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: Ok } } }, async (request) => {
      const { userId } = authOf(request);
      const deleted = await db
        .delete(accountMappings)
        .where(and(eq(accountMappings.id, request.params.id), eq(accountMappings.userId, userId)))
        .returning({ id: accountMappings.id });
      if (deleted.length === 0) throw errors.notFound('mapping_not_found');
      invalidate({ userIds: [userId] }, KEYS);
      return { ok: true as const };
    });
  },
});
