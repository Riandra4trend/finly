// Review Inbox (F1 item 8; capture-core).
//   GET  /v1/capture-candidates?status=pending|reviewed|all   cards, newest first (the app groups by localDay)
//   GET  /v1/capture-candidates/summary                       Beranda widget counts
//   POST /v1/capture-candidates/bulk-confirm                  { ids } -> per-item results
//   GET  /v1/capture-candidates/:id
//   POST /v1/capture-candidates/:id/confirm                   CandidateConfirmInput (edits, or linkBillId / linkEntryId)
//   POST /v1/capture-candidates/:id/ignore
//   POST /v1/capture-candidates/:id/merge                     { intoCandidateId }
//   POST /v1/capture-candidates/:id/undo                      confirm (reversal), ignore or merge
import {
  BulkConfirmInput,
  BulkConfirmResult,
  CandidateConfirmInput,
  CandidateConfirmResult,
  CandidateListQuery,
  CandidateMergeInput,
  CandidatePage,
  CandidateView,
  IdParams,
  ReviewSummary,
} from '@finly/validation';
import { z } from 'zod';
import { authOf, requireAuth } from '../../core/auth.ts';
import { defineModule } from '../../core/module.ts';
import { bulkConfirm, confirmCandidate, getCandidate, ignoreCandidate, listCandidates, mergeCandidate, reviewSummary, undoCandidate } from './service.ts';

const EmptyBody = z.object({}).optional();

export default defineModule({
  name: 'review-inbox',
  routes(app) {
    app.get('/v1/capture-candidates', { preHandler: requireAuth, schema: { querystring: CandidateListQuery, response: { 200: CandidatePage } } }, async (request) =>
      listCandidates(authOf(request).userId, request.query),
    );

    app.get('/v1/capture-candidates/summary', { preHandler: requireAuth, schema: { response: { 200: ReviewSummary } } }, async (request) =>
      reviewSummary(authOf(request).userId),
    );

    app.post('/v1/capture-candidates/bulk-confirm', { preHandler: requireAuth, schema: { body: BulkConfirmInput, response: { 200: BulkConfirmResult } } }, async (request) =>
      bulkConfirm(authOf(request).userId, request.body.ids),
    );

    app.get('/v1/capture-candidates/:id', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: CandidateView } } }, async (request) =>
      getCandidate(authOf(request).userId, request.params.id),
    );

    app.post(
      '/v1/capture-candidates/:id/confirm',
      { preHandler: requireAuth, schema: { params: IdParams, body: CandidateConfirmInput.optional(), response: { 200: CandidateConfirmResult } } },
      async (request) => confirmCandidate(authOf(request).userId, request.params.id, request.body ?? {}),
    );

    app.post('/v1/capture-candidates/:id/ignore', { preHandler: requireAuth, schema: { params: IdParams, body: EmptyBody, response: { 200: CandidateView } } }, async (request) =>
      ignoreCandidate(authOf(request).userId, request.params.id),
    );

    app.post(
      '/v1/capture-candidates/:id/merge',
      { preHandler: requireAuth, schema: { params: IdParams, body: CandidateMergeInput, response: { 200: CandidateView } } },
      async (request) => mergeCandidate(authOf(request).userId, request.params.id, request.body.intoCandidateId),
    );

    app.post('/v1/capture-candidates/:id/undo', { preHandler: requireAuth, schema: { params: IdParams, body: EmptyBody, response: { 200: CandidateView } } }, async (request) =>
      undoCandidate(authOf(request).userId, request.params.id),
    );
  },
});
