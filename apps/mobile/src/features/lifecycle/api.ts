// Lifecycle data layer: bill edits, voids and declines, guest links, circle
// balances, simplification, "Lunasi semua" and stats (API modules
// bill-changes, guests, circle-balances), plus realtime invalidation.
import {
  BillChangeResult,
  BillGuestList,
  BillLifecycle,
  CircleBalances,
  CircleStats,
  GuestBillView,
  GuestLinkCreated,
  REALTIME_EVENTS,
  SettleAll,
  SettleAllPrepared,
  SharePaymentInfo,
  SimplifyPreview,
  SimplifyResult,
  type BillEditInputRaw,
} from '@finly/validation';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { api } from '@/lib/api';
import { useSocketEvent } from '@/lib/socket';

export const lifecycleKeys = {
  lifecycle: (billId: string) => ['bills', billId, 'lifecycle'] as const,
  guests: (billId: string) => ['bills', billId, 'guests'] as const,
  circle: (circleId: string) => ['circles', circleId] as const,
  balances: (circleId: string) => ['circles', circleId, 'balances'] as const,
  simplify: (circleId: string) => ['circles', circleId, 'simplify'] as const,
  settleAll: (circleId: string) => ['circles', circleId, 'settle-all'] as const,
  stats: (circleId: string) => ['circles', circleId, 'stats'] as const,
  guestPage: (token: string) => ['guest-page', token] as const,
};

const enc = encodeURIComponent;

export const lifecycleApi = {
  lifecycle: (billId: string) => api.get<unknown>(`/v1/bills/${enc(billId)}/lifecycle`).then((d) => BillLifecycle.parse(d)),
  edit: (billId: string, body: BillEditInputRaw, idempotencyKey: string) =>
    api.post<unknown>(`/v1/bills/${enc(billId)}/edit`, body, { idempotencyKey }).then((d) => BillChangeResult.parse(d)),
  void: (billId: string, reason: string) => api.post<unknown>(`/v1/bills/${enc(billId)}/void`, { reason }, { idempotencyKey: true }).then((d) => BillChangeResult.parse(d)),
  decline: (billId: string, reason: string | null) =>
    api.post<unknown>(`/v1/bills/${enc(billId)}/decline`, { reason }, { idempotencyKey: true }).then((d) => BillChangeResult.parse(d)),
  guests: (billId: string) => api.get<unknown>(`/v1/bills/${enc(billId)}/guests`).then((d) => BillGuestList.parse(d)),
  createGuestLink: (billId: string, participantId: string) =>
    api.post<unknown>(`/v1/bills/${enc(billId)}/guests/${enc(participantId)}/link`, {}).then((d) => GuestLinkCreated.parse(d)),
  revokeGuestLink: (billId: string, participantId: string) => api.delete(`/v1/bills/${enc(billId)}/guests/${enc(participantId)}/link`),
  sharePaymentInfo: (stepUpToken: string) => api.post<unknown>('/v1/payment-info/share', {}, { stepUpToken }).then((d) => SharePaymentInfo.parse(d)),
  guestPage: (token: string) => api.get<unknown>(`/v1/guest/${enc(token)}`, { auth: false }).then((d) => GuestBillView.parse(d)),
  guestMarkPaid: (token: string, obligationId?: string) =>
    api.post<unknown>(`/v1/guest/${enc(token)}/mark-paid`, obligationId ? { obligationId } : {}, { auth: false }).then((d) => GuestBillView.parse(d)),
  balances: (circleId: string) => api.get<unknown>(`/v1/circles/${enc(circleId)}/balances`).then((d) => CircleBalances.parse(d)),
  simplifyPreview: (circleId: string) => api.get<unknown>(`/v1/circles/${enc(circleId)}/simplify`).then((d) => SimplifyPreview.parse(d)),
  applySimplify: (circleId: string, stateHash: string) =>
    api.post<unknown>(`/v1/circles/${enc(circleId)}/simplify`, { stateHash }, { idempotencyKey: true }).then((d) => SimplifyResult.parse(d)),
  settleAll: (circleId: string) => api.get<unknown>(`/v1/circles/${enc(circleId)}/settle-all`).then((d) => SettleAll.parse(d)),
  prepareSettle: (circleId: string, counterpartyUserId: string) =>
    api.post<unknown>(`/v1/circles/${enc(circleId)}/settle-all/prepare`, { counterpartyUserId }, { idempotencyKey: true }).then((d) => SettleAllPrepared.parse(d)),
  stats: (circleId: string) => api.get<unknown>(`/v1/circles/${enc(circleId)}/stats`).then((d) => CircleStats.parse(d)),
};

export function useBillLifecycle(billId: string | undefined) {
  return useQuery({ queryKey: lifecycleKeys.lifecycle(billId ?? ''), queryFn: () => lifecycleApi.lifecycle(billId ?? ''), enabled: Boolean(billId) });
}

export function useBillGuests(billId: string, enabled: boolean) {
  return useQuery({ queryKey: lifecycleKeys.guests(billId), queryFn: () => lifecycleApi.guests(billId), enabled });
}

export function useCircleBalances(circleId: string) {
  return useQuery({ queryKey: lifecycleKeys.balances(circleId), queryFn: () => lifecycleApi.balances(circleId) });
}

export function useSimplifyPreview(circleId: string, enabled: boolean) {
  return useQuery({ queryKey: lifecycleKeys.simplify(circleId), queryFn: () => lifecycleApi.simplifyPreview(circleId), enabled });
}

export function useSettleAll(circleId: string, enabled: boolean) {
  return useQuery({ queryKey: lifecycleKeys.settleAll(circleId), queryFn: () => lifecycleApi.settleAll(circleId), enabled });
}

export function useCircleStats(circleId: string) {
  return useQuery({ queryKey: lifecycleKeys.stats(circleId), queryFn: () => lifecycleApi.stats(circleId), staleTime: 60_000 });
}

/** After an edit, void or decline: the bill, its lists and the circle's balances. */
export function invalidateAfterBillChange(queryClient: QueryClient, billId: string, circleId: string | null): void {
  void queryClient.invalidateQueries({ queryKey: ['bills', billId] });
  void queryClient.invalidateQueries({ queryKey: ['bills', 'list'] });
  void queryClient.invalidateQueries({ queryKey: ['bills-summary'] });
  if (circleId) invalidateCircleBalances(queryClient, circleId);
}

export function invalidateCircleBalances(queryClient: QueryClient, circleId: string): void {
  for (const key of [lifecycleKeys.balances(circleId), lifecycleKeys.simplify(circleId), lifecycleKeys.settleAll(circleId), lifecycleKeys.stats(circleId)]) {
    void queryClient.invalidateQueries({ queryKey: key });
  }
}

/** Keeps the Saldo tab fresh while it is open (the circle room is joined by the circle home screen). */
export function useCircleBalancesRealtime(circleId: string): void {
  const queryClient = useQueryClient();
  const refresh = () => invalidateCircleBalances(queryClient, circleId);
  useSocketEvent<{ keys?: unknown }>(REALTIME_EVENTS.invalidate, (payload) => {
    const keys = Array.isArray(payload?.keys) ? (payload.keys as unknown[]) : [];
    if (keys.some((k) => Array.isArray(k) && (k[0] === 'circles' || k[0] === 'bills' || k[0] === 'bills-summary'))) refresh();
  });
  useSocketEvent(REALTIME_EVENTS.obligationUpdated, refresh);
  useSocketEvent(REALTIME_EVENTS.billUpdated, refresh);
}
