// E-statement import (F1): CSV with a column-mapping screen and saved per-bank
// presets, PDF with a password used in memory only; preview, reconciliation
// that fills gaps without duplicates, commit, and a closing-balance check.
//   GET  /v1/imports                   recent imports
//   POST /v1/imports                   { fileId, ledgerAccountId, sourceCode?, presetId?, password? } -> preview
//   GET  /v1/imports/:id               preview (re-reconciled) or result
//   PUT  /v1/imports/:id/mapping       CSV column mapping (+ save as preset)
//   POST /v1/imports/:id/commit        { excludeRows } -> creates the "new" rows
//   POST /v1/imports/:id/cancel
//   GET  /v1/import-presets, DELETE /v1/import-presets/:id
import {
  IdParams,
  ImportCommitInput,
  ImportCreateInput,
  ImportList,
  ImportMappingInput,
  ImportPresetList,
  ImportView,
} from '@finly/validation';
import { z } from 'zod';
import { authOf, requireAuth } from '../../core/auth.ts';
import { defineModule } from '../../core/module.ts';
import { invalidate } from '../../core/realtime.ts';
import { cancelImport, commitImport, createImport, deletePreset, importView, listImports, listPresets, updateMapping } from './service.ts';

const MONEY_KEYS = [['transactions'], ['accounts'], ['money'], ['imports']];

export default defineModule({
  name: 'imports',
  routes(app) {
    app.get('/v1/imports', { preHandler: requireAuth, schema: { response: { 200: ImportList } } }, async (request) => listImports(authOf(request).userId));

    app.post('/v1/imports', { preHandler: requireAuth, schema: { body: ImportCreateInput, response: { 201: ImportView } } }, async (request, reply) => {
      const { userId } = authOf(request);
      const id = await createImport(userId, request.body);
      return reply.status(201).send(await importView(userId, id));
    });

    app.get('/v1/imports/:id', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: ImportView } } }, async (request) =>
      importView(authOf(request).userId, request.params.id),
    );

    app.put('/v1/imports/:id/mapping', { preHandler: requireAuth, schema: { params: IdParams, body: ImportMappingInput, response: { 200: ImportView } } }, async (request) => {
      const { userId } = authOf(request);
      await updateMapping(userId, request.params.id, request.body);
      return importView(userId, request.params.id);
    });

    app.post('/v1/imports/:id/commit', { preHandler: requireAuth, schema: { params: IdParams, body: ImportCommitInput, response: { 200: ImportView } } }, async (request) => {
      const { userId } = authOf(request);
      await commitImport(userId, request.params.id, request.body.excludeRows);
      invalidate({ userIds: [userId] }, MONEY_KEYS);
      return importView(userId, request.params.id);
    });

    app.post('/v1/imports/:id/cancel', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: ImportView } } }, async (request) => {
      const { userId } = authOf(request);
      await cancelImport(userId, request.params.id);
      return importView(userId, request.params.id);
    });

    app.get('/v1/import-presets', { preHandler: requireAuth, schema: { response: { 200: ImportPresetList } } }, async (request) => listPresets(authOf(request).userId));

    app.delete('/v1/import-presets/:id', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: z.object({ ok: z.literal(true) }) } } }, async (request) => {
      await deletePreset(authOf(request).userId, request.params.id);
      return { ok: true as const };
    });
  },
});
