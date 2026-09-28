// Capture-core API calls and TanStack Query hooks: Review Inbox, rules,
// account mappings and transparency. Query keys start with 'review' or
// 'captures', which the server's `invalidate` hints use.
import type {
  AccountMappingUpsertInput,
  AccountMappingView,
  AutoConfirmRuleCreateInput,
  AutoConfirmRuleUpdateInput,
  AutoConfirmRuleView,
  BulkConfirmResult,
  CandidateConfirmInput,
  CandidateConfirmResult,
  CandidatePage,
  CandidateView,
  CaptureBatchResult,
  CaptureCandidateInputRaw,
  CaptureChannel,
  CaptureChannelStateView,
  CaptureRawView,
  CaptureTransparency,
  ReviewSummary,
} from '@finly/validation';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '@/lib/api';
import { queryClient } from '@/lib/queryClient';
import { useSocketEvent } from '@/lib/socket';

export type ReviewStatus = 'pending' | 'reviewed';

export const captureKeys = {
  list: (status: ReviewStatus) => ['review', 'list', status] as const,
  summary: ['review', 'summary'] as const,
  candidate: (id: string) => ['review', 'candidate', id] as const,
  channels: ['captures', 'channels'] as const,
  rules: ['captures', 'rules'] as const,
  mappings: ['captures', 'mappings'] as const,
  registry: ['captures', 'registry'] as const,
  raw: (eventId: string) => ['captures', 'raw', eventId] as const,
};

/** Refetch capture screens and everything a confirm changes (transactions, balances, bills). */
export function invalidateCapture(): Promise<void> {
  return Promise.all(
    [['review'], ['captures'], ['transactions'], ['accounts'], ['money'], ['bills'], ['settlement-matches']].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
  ).then(() => undefined);
}

export function useReviewList(status: ReviewStatus) {
  return useQuery({
    queryKey: captureKeys.list(status),
    queryFn: () => api.get<CandidatePage>('/v1/capture-candidates', { query: { status, limit: 100 } }),
  });
}

export function useReviewSummary(enabled = true) {
  return useQuery({ queryKey: captureKeys.summary, queryFn: () => api.get<ReviewSummary>('/v1/capture-candidates/summary'), enabled, refetchInterval: 120_000 });
}

export function useCandidate(id: string | undefined) {
  return useQuery({ queryKey: captureKeys.candidate(id ?? ''), queryFn: () => api.get<CandidateView>(`/v1/capture-candidates/${id}`), enabled: Boolean(id) });
}

export function useCaptureChannels() {
  return useQuery({ queryKey: captureKeys.channels, queryFn: () => api.get<CaptureTransparency>('/v1/capture-channels') });
}

export function useAutoConfirmRules() {
  return useQuery({
    queryKey: captureKeys.rules,
    queryFn: async () => (await api.get<{ items: AutoConfirmRuleView[] }>('/v1/auto-confirm-rules')).items,
  });
}

export function useAccountMappings() {
  return useQuery({
    queryKey: captureKeys.mappings,
    queryFn: async () => (await api.get<{ items: AccountMappingView[] }>('/v1/account-mappings')).items,
  });
}

export function useRawText(eventId: string | null | undefined, enabled: boolean) {
  return useQuery({
    queryKey: captureKeys.raw(eventId ?? ''),
    queryFn: () => api.get<CaptureRawView>(`/v1/captures/${eventId}/raw`),
    enabled: enabled && Boolean(eventId),
    gcTime: 0,
    staleTime: 0,
  });
}

/** Refetches capture queries when the server reports a new capture or sends invalidate hints. */
export function useCaptureRealtime(): void {
  const client = useQueryClient();
  useSocketEvent('capture:created', () => {
    void client.invalidateQueries({ queryKey: ['review'] });
  });
  useSocketEvent<{ keys?: unknown }>('invalidate', (payload) => {
    if (!Array.isArray(payload?.keys)) return;
    for (const key of payload.keys) {
      if (Array.isArray(key) && (key[0] === 'review' || key[0] === 'captures')) void client.invalidateQueries({ queryKey: key as unknown[] });
    }
  });
}

export const captureApi = {
  batch: (candidates: CaptureCandidateInputRaw[], idempotencyKey: string) =>
    api.post<CaptureBatchResult>('/v1/captures:batch', { candidates }, { idempotencyKey }),
  confirm: (id: string, input: CandidateConfirmInput = {}) =>
    api.post<CandidateConfirmResult>(`/v1/capture-candidates/${id}/confirm`, input, { idempotencyKey: true }),
  bulkConfirm: (ids: string[]) => api.post<BulkConfirmResult>('/v1/capture-candidates/bulk-confirm', { ids }, { idempotencyKey: true }),
  ignore: (id: string) => api.post<CandidateView>(`/v1/capture-candidates/${id}/ignore`, {}, { idempotencyKey: true }),
  merge: (id: string, intoCandidateId: string) =>
    api.post<CandidateView>(`/v1/capture-candidates/${id}/merge`, { intoCandidateId }, { idempotencyKey: true }),
  undo: (id: string) => api.post<CandidateView>(`/v1/capture-candidates/${id}/undo`, {}, { idempotencyKey: true }),
  setPaused: (channel: CaptureChannel, paused: boolean) =>
    api.patch<CaptureChannelStateView>(`/v1/capture-channels/${channel}`, { paused }, { idempotencyKey: true }),
  purgeRaw: () => api.post<{ purged: number }>('/v1/me/raw-data/purge', undefined, { idempotencyKey: true }),
  createRule: (input: AutoConfirmRuleCreateInput) => api.post<AutoConfirmRuleView>('/v1/auto-confirm-rules', input, { idempotencyKey: true }),
  updateRule: (id: string, input: AutoConfirmRuleUpdateInput) =>
    api.patch<AutoConfirmRuleView>(`/v1/auto-confirm-rules/${id}`, input, { idempotencyKey: true }),
  deleteRule: (id: string) => api.delete<{ ok: true }>(`/v1/auto-confirm-rules/${id}`, { idempotencyKey: true }),
  upsertMapping: (input: AccountMappingUpsertInput) => api.put<AccountMappingView>('/v1/account-mappings', input, { idempotencyKey: true }),
  deleteMapping: (id: string) => api.delete<{ ok: true }>(`/v1/account-mappings/${id}`, { idempotencyKey: true }),
};
