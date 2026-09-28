// Settling up data layer (F4, F5 other methods, F8): the obligation read model
// and the payer and participant actions. Every action returns the refreshed
// ObligationDetail, which replaces the cached one.
import type {
  ConfirmReceivedInput,
  DisputeInput,
  MarkPaidInput,
  ObligationDetail,
  OcrTextResult,
  SettlementMatchList,
} from '@finly/validation';
import { useQuery, type QueryClient } from '@tanstack/react-query';
import type * as ImagePicker from 'expo-image-picker';

import { imageForm } from '@/features/payment-methods/api';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth';

const enc = encodeURIComponent;

export const settleKeys = {
  one: (id: string) => ['obligations', id] as const,
  matches: ['settlement-matches'] as const,
};

const post = (id: string, action: string, body?: unknown) =>
  api.post<ObligationDetail>(`/v1/obligations/${enc(id)}/${action}`, body ?? {}, { idempotencyKey: true });

export const settleApi = {
  get: (id: string) => api.get<ObligationDetail>(`/v1/obligations/${enc(id)}`),
  markPaid: (id: string, input: MarkPaidInput, idempotencyKey: string) =>
    api.post<ObligationDetail>(`/v1/obligations/${enc(id)}/mark-paid`, input, { idempotencyKey }),
  dispute: (id: string, input: DisputeInput) => post(id, 'dispute', input),
  requestPaymentInfo: (id: string) => post(id, 'request-payment-info'),
  acknowledgePayment: (id: string, sourceAccountId?: string) => post(id, 'acknowledge-payment', sourceAccountId ? { sourceAccountId } : {}),
  confirm: (id: string, input: ConfirmReceivedInput = {}) => post(id, 'confirm', input),
  cash: (id: string, receivingAccountId?: string) => post(id, 'cash', receivingAccountId ? { receivingAccountId } : {}),
  rejectMark: (id: string, note?: string) => post(id, 'reject-mark', note ? { note } : {}),
  traktir: (id: string) => post(id, 'traktir'),
  rejectDispute: (id: string) => post(id, 'reject-dispute'),
  nudge: (id: string) => api.post<{ sentAt: string; nextAllowedAt: string }>(`/v1/obligations/${enc(id)}/nudge`, {}, { idempotencyKey: true }),
  matches: () => api.get<SettlementMatchList>('/v1/settlement-matches'),
  /** OCR through the receipts stream's endpoint (multipart field "image"); null when unavailable. */
  ocr: async (asset: ImagePicker.ImagePickerAsset): Promise<OcrTextResult | null> => {
    try {
      return await api.post<OcrTextResult>('/v1/ocr/text', await imageForm(asset, 'image'));
    } catch {
      return null;
    }
  },
};

export function useObligation(id: string | undefined) {
  return useQuery({ queryKey: settleKeys.one(id ?? ''), queryFn: () => settleApi.get(id ?? ''), enabled: Boolean(id) });
}

export function useSettlementMatches() {
  const signedIn = useAuthStore((s) => s.status === 'signedIn');
  return useQuery({ queryKey: settleKeys.matches, queryFn: settleApi.matches, enabled: signedIn });
}

/** After an action: store the new detail and refresh the bill views that show this obligation. */
export function applyDetail(queryClient: QueryClient, detail: ObligationDetail): void {
  queryClient.setQueryData(settleKeys.one(detail.id), detail);
  void queryClient.invalidateQueries({ queryKey: ['bills'] });
  void queryClient.invalidateQueries({ queryKey: ['bills-summary'] });
  void queryClient.invalidateQueries({ queryKey: settleKeys.matches });
}
