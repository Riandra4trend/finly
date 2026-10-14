// Receipt scanning (F3 capture, processing and review; receipts stream).
//   GET  /v1/receipts/engine            → ReceiptEngineInfo ({ mode: 'ai' | 'ocr', provider }: photos go to that AI provider)
//   POST /v1/receipts/photos            multipart "image" → ReceiptPhoto (stored, quality check, duplicate hint)
//   POST /v1/receipts/scans             { billId, fileIds, notifyWhenDone } → 201 ReceiptScan (queued)
//   GET  /v1/receipts/scans             ?billId= | ?active=true → { items }
//   GET  /v1/receipts/scans/:id         → ReceiptScan (progress, image, OCR lines, review draft, totals, duplicates)
//   POST /v1/receipts/scans/:id/cancel  → ReceiptScan
//   POST /v1/receipts/scans/:id/retry   → ReceiptScan
//   POST /v1/receipts/scans/:id/notify  → ReceiptScan ("Proses di latar belakang")
//   PUT  /v1/receipts/scans/:id/draft   { draft, applied } → ReceiptScan (review autosave)
// The reviewed draft reaches the bill through PUT /v1/bills/:id/draft (bills stream), from the app.
import {
  IdParams,
  ReceiptDraftSaveInput,
  ReceiptEngineInfo,
  ReceiptPhoto,
  ReceiptScan,
  ReceiptScanCreateInput,
  ReceiptScanList,
  ReceiptScanListQuery,
} from '@finly/validation';
import { authOf, requireAuth } from '../../core/auth.ts';
import { defineModule } from '../../core/module.ts';
import { readImagePart } from '../ocr/index.ts';
import { cancelScan, createScan, listScans, notifyWhenDone, retryScan, saveScanDraft, scanView, uploadPhoto } from './service.ts';
import { visionEngine } from './vision.ts';

export default defineModule({
  name: 'receipts',
  routes(app) {
    // The provider only: never keys, base URLs or model names.
    app.get('/v1/receipts/engine', { preHandler: requireAuth, schema: { response: { 200: ReceiptEngineInfo } } }, async (): Promise<ReceiptEngineInfo> => {
      const engine = visionEngine();
      return engine ? { mode: 'ai', provider: engine.provider } : { mode: 'ocr', provider: null };
    });

    app.post('/v1/receipts/photos', { preHandler: requireAuth, schema: { response: { 201: ReceiptPhoto } } }, async (request, reply) => {
      const { userId } = authOf(request);
      const { data, mime } = await readImagePart(request, 'image');
      return reply.status(201).send(await uploadPhoto(userId, data, mime));
    });

    app.post('/v1/receipts/scans', { preHandler: requireAuth, schema: { body: ReceiptScanCreateInput, response: { 201: ReceiptScan } } }, async (request, reply) => {
      return reply.status(201).send(await createScan(authOf(request).userId, request.body));
    });

    app.get('/v1/receipts/scans', { preHandler: requireAuth, schema: { querystring: ReceiptScanListQuery, response: { 200: ReceiptScanList } } }, async (request) =>
      listScans(authOf(request).userId, request.query),
    );

    app.get('/v1/receipts/scans/:id', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: ReceiptScan } } }, async (request) =>
      scanView(authOf(request).userId, request.params.id),
    );

    app.post('/v1/receipts/scans/:id/cancel', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: ReceiptScan } } }, async (request) =>
      cancelScan(authOf(request).userId, request.params.id),
    );

    app.post('/v1/receipts/scans/:id/retry', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: ReceiptScan } } }, async (request) =>
      retryScan(authOf(request).userId, request.params.id),
    );

    app.post('/v1/receipts/scans/:id/notify', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: ReceiptScan } } }, async (request) =>
      notifyWhenDone(authOf(request).userId, request.params.id),
    );

    app.put(
      '/v1/receipts/scans/:id/draft',
      { preHandler: requireAuth, schema: { params: IdParams, body: ReceiptDraftSaveInput, response: { 200: ReceiptScan } } },
      async (request) => saveScanDraft(authOf(request).userId, request.params.id, request.body),
    );
  },
});
