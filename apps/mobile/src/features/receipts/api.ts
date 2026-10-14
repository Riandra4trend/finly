// Receipt scanning data layer (F3): photo upload with the quality check, scan
// jobs (progress by polling while active, plus socket invalidation), cancel,
// retry, review autosave, and writing the reviewed draft to the bill with
// PUT /v1/bills/:id/draft (bills stream contract).
import {
  BillDetail,
  ReceiptEngineInfo,
  ReceiptPhoto,
  ReceiptScan,
  ReceiptScanList,
  REALTIME_EVENTS,
  type ReceiptDraft,
  type ReceiptScanCreateInput,
  type ReceiptScanStatus,
} from '@finly/validation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Platform } from 'react-native';

import { billKeys, fetchBill } from '@/features/bills/api';
import { fromDetail, syncAutoPayer, toInput } from '@/features/bills/draft';
import { api, isApiError } from '@/lib/api';
import { useSocketEvent } from '@/lib/socket';
import { useAuthStore } from '@/stores/auth';

/** A photo on this device, before or after upload. */
export interface LocalPhoto {
  /** file://, blob: or data: URI for the preview. */
  uri: string;
  name: string;
  mime: string;
  /** Web: the File or Blob itself. */
  file?: Blob;
}

export const RECEIPT_MIME = ['image/jpeg', 'image/png', 'image/webp'] as const;

export function isSupportedPhoto(photo: Pick<LocalPhoto, 'mime'>): boolean {
  return (RECEIPT_MIME as readonly string[]).includes(photo.mime);
}

export const receiptKeys = {
  scan: (id: string) => ['receipts', id] as const,
  list: ['receipts', 'list'] as const,
  forBill: (billId: string) => ['receipts', 'list', 'bill', billId] as const,
  active: ['receipts', 'list', 'active'] as const,
  engine: ['receipts', 'engine'] as const,
};

export const ACTIVE_STATUSES: readonly ReceiptScanStatus[] = ['queued', 'processing'];

/** multipart/form-data with the photo under "image" (web: Blob; native: { uri, name, type }). */
export async function photoForm(photo: LocalPhoto): Promise<FormData> {
  const form = new FormData();
  if (Platform.OS === 'web') {
    const blob = photo.file ?? (await (await fetch(photo.uri)).blob());
    form.append('image', blob, photo.name);
  } else {
    form.append('image', { uri: photo.uri, name: photo.name, type: photo.mime } as unknown as Blob);
  }
  return form;
}

export const receiptsApi = {
  engine: async (): Promise<ReceiptEngineInfo> => ReceiptEngineInfo.parse(await api.get<unknown>('/v1/receipts/engine')),
  uploadPhoto: async (photo: LocalPhoto): Promise<ReceiptPhoto> =>
    ReceiptPhoto.parse(await api.post<unknown>('/v1/receipts/photos', await photoForm(photo))),
  createScan: async (input: ReceiptScanCreateInput, idempotencyKey: string): Promise<ReceiptScan> =>
    ReceiptScan.parse(await api.post<unknown>('/v1/receipts/scans', input, { idempotencyKey })),
  get: async (id: string): Promise<ReceiptScan> => ReceiptScan.parse(await api.get<unknown>(`/v1/receipts/scans/${encodeURIComponent(id)}`)),
  list: async (query: { billId?: string; active?: 'true' }): Promise<ReceiptScanList> =>
    ReceiptScanList.parse(await api.get<unknown>('/v1/receipts/scans', { query })),
  cancel: async (id: string): Promise<ReceiptScan> =>
    ReceiptScan.parse(await api.post<unknown>(`/v1/receipts/scans/${encodeURIComponent(id)}/cancel`, {}, { idempotencyKey: true })),
  retry: async (id: string): Promise<ReceiptScan> =>
    ReceiptScan.parse(await api.post<unknown>(`/v1/receipts/scans/${encodeURIComponent(id)}/retry`, {}, { idempotencyKey: true })),
  notifyWhenDone: async (id: string): Promise<ReceiptScan> =>
    ReceiptScan.parse(await api.post<unknown>(`/v1/receipts/scans/${encodeURIComponent(id)}/notify`, {}, { idempotencyKey: true })),
  saveDraft: async (id: string, draft: ReceiptDraft, applied = false): Promise<ReceiptScan> =>
    ReceiptScan.parse(await api.put<unknown>(`/v1/receipts/scans/${encodeURIComponent(id)}/draft`, { draft, applied })),
};

/** How the server reads receipts: an AI provider (the photos are sent to it) or OCR on the server. */
export function useReceiptEngine() {
  return useQuery({ queryKey: receiptKeys.engine, queryFn: receiptsApi.engine, staleTime: 10 * 60_000 });
}

/** One scan; polls every second while it is queued or processing. */
export function useScan(id: string | undefined) {
  return useQuery({
    queryKey: receiptKeys.scan(id ?? ''),
    queryFn: () => receiptsApi.get(id ?? ''),
    enabled: Boolean(id),
    refetchInterval: (query) => (query.state.data && ACTIVE_STATUSES.includes(query.state.data.status) ? 1000 : false),
  });
}

/** Scans that are processing, or ready and not yet used (Beranda widget). */
export function useActiveScans() {
  const signedIn = useAuthStore((s) => s.status === 'signedIn');
  return useQuery({
    queryKey: receiptKeys.active,
    queryFn: () => receiptsApi.list({ active: 'true' }),
    enabled: signedIn,
    refetchInterval: (query) => (query.state.data?.items.some((s) => ACTIVE_STATUSES.includes(s.status)) ? 3000 : false),
  });
}

interface InvalidatePayload {
  keys?: unknown;
}

/** Refetches receipt queries when the server says they changed. */
export function useReceiptsRealtime(): void {
  const queryClient = useQueryClient();
  useSocketEvent<InvalidatePayload>(REALTIME_EVENTS.invalidate, (payload) => {
    const keys = Array.isArray(payload?.keys) ? (payload.keys as unknown[]) : [];
    for (const key of keys) {
      if (Array.isArray(key) && key[0] === 'receipts') void queryClient.invalidateQueries({ queryKey: key as string[] });
    }
  });
}

/**
 * Writes a reviewed receipt to the draft bill (PUT /v1/bills/:id/draft):
 * items, charges, discounts, printed total, receipt image, place and time
 * replace the bill's; participants and payers stay (a single "Saya bayar
 * semua" payer follows the new total). Retries once on a version conflict.
 */
export async function applyToBill(scan: ReceiptScan, draft: ReceiptDraft, meParticipantId?: string): Promise<BillDetail> {
  if (!scan.billId) throw new Error('scan_without_bill');
  const billId = scan.billId;
  for (let attempt = 0; ; attempt++) {
    const bill = await fetchBill(billId);
    const current = fromDetail(bill);
    const merchant = draft.merchant?.trim() || current.merchant;
    const untitled = !bill.title.trim() || bill.title === 'Patungan' || bill.title === 'Split bill';
    const next = syncAutoPayer(
      {
        ...current,
        title: untitled && merchant ? merchant.slice(0, 120) : current.title,
        merchant: merchant ?? null,
        occurredAt: draft.occurredAt ?? current.occurredAt,
        printedTotalMinor: draft.printedTotalMinor,
        receiptFileId: scan.image?.fileId ?? current.receiptFileId,
        items: draft.items.map((i) => ({ ...i, assignments: [] })),
        charges: draft.charges,
        discounts: draft.discounts,
      },
      meParticipantId ?? bill.me.participantId ?? undefined,
      null,
    );
    try {
      return BillDetail.parse(await api.put<unknown>(`/v1/bills/${encodeURIComponent(billId)}/draft`, toInput(next, bill.version)));
    } catch (error) {
      if (attempt < 1 && isApiError(error, 'version_conflict')) continue;
      throw error;
    }
  }
}

export { billKeys };
