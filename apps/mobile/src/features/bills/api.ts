// Bills data layer: TanStack Query hooks over the bills module
// (services/api/src/modules/bills) and realtime invalidation.
import {
  BillContext,
  BillDetail,
  BillList,
  DebtSummary,
  REALTIME_EVENTS,
  type BillCreated,
  type BillCreateInput,
  type BillListView,
} from '@finly/validation';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '@/lib/api';
import { useRoom, useSocketEvent } from '@/lib/socket';

export const billKeys = {
  all: ['bills'] as const,
  list: (view: BillListView, circleId?: string) => ['bills', 'list', view, circleId ?? null] as const,
  detail: (id: string) => ['bills', id] as const,
  summary: ['bills-summary'] as const,
  context: ['bills-context'] as const,
};

export function fetchBill(id: string): Promise<BillDetail> {
  return api.get<unknown>(`/v1/bills/${encodeURIComponent(id)}`).then((data) => BillDetail.parse(data));
}

export function useBill(id: string | undefined) {
  return useQuery({
    queryKey: billKeys.detail(id ?? ''),
    queryFn: () => fetchBill(id ?? ''),
    enabled: Boolean(id),
    staleTime: 5_000,
  });
}

export function useBillList(view: BillListView, circleId?: string) {
  return useInfiniteQuery({
    queryKey: billKeys.list(view, circleId),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      api
        .get<unknown>('/v1/bills', { query: { view, circleId, cursor: pageParam, limit: 20 } })
        .then((data) => BillList.parse(data)),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

export function useDebtSummary() {
  return useQuery({
    queryKey: billKeys.summary,
    queryFn: () => api.get<unknown>('/v1/bills/summary').then((data) => DebtSummary.parse(data)),
  });
}

export function useBillContext() {
  return useQuery({
    queryKey: billKeys.context,
    queryFn: () => api.get<unknown>('/v1/bills/context').then((data) => BillContext.parse(data)),
    staleTime: 60_000,
  });
}

export function createBill(input: BillCreateInput, idempotencyKey: string): Promise<BillCreated> {
  return api.post<BillCreated>('/v1/bills', input, { idempotencyKey });
}

interface InvalidatePayload {
  keys?: unknown;
}

/**
 * Keeps bill lists, details and the Piutang/Utang cards fresh: the server's
 * `invalidate` events, `bill:updated` and settlement's `obligation:updated`.
 */
export function useBillsRealtime(billId?: string): void {
  const queryClient = useQueryClient();
  useRoom('bill', billId);
  useSocketEvent<InvalidatePayload>(REALTIME_EVENTS.invalidate, (payload) => {
    const keys = Array.isArray(payload?.keys) ? (payload.keys as unknown[]) : [];
    for (const key of keys) {
      if (Array.isArray(key) && typeof key[0] === 'string' && key[0].startsWith('bills')) {
        void queryClient.invalidateQueries({ queryKey: key as string[] });
      }
    }
  });
  useSocketEvent<{ billId?: string }>(REALTIME_EVENTS.billUpdated, (payload) => {
    if (payload?.billId) void queryClient.invalidateQueries({ queryKey: billKeys.detail(payload.billId) });
    void queryClient.invalidateQueries({ queryKey: ['bills', 'list'] });
  });
  useSocketEvent<{ billId?: string | null }>(REALTIME_EVENTS.obligationUpdated, (payload) => {
    if (payload?.billId) void queryClient.invalidateQueries({ queryKey: billKeys.detail(payload.billId) });
    void queryClient.invalidateQueries({ queryKey: ['bills', 'list'] });
    void queryClient.invalidateQueries({ queryKey: billKeys.summary });
  });
}
