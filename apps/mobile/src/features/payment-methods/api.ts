// Payment methods data layer (F6): typed calls, query keys and hooks. Masked
// views come from GET endpoints; the full number only from reveal() after
// step-up (useStepUp) and is never cached in the query client.
import type {
  CircleList,
  CirclePaymentMethods,
  MyPaymentMethod,
  MyPaymentMethodList,
  PaymentMethodAudience,
  PaymentMethodCreate,
  PaymentMethodUpdate,
  RevealedPaymentMethod,
} from '@finly/validation';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import { api } from '@/lib/api';
import { useSocketEvent } from '@/lib/socket';
import { useAuthStore } from '@/stores/auth';

const enc = encodeURIComponent;

export interface RegistryEntry {
  id: string;
  code: string;
  kind: 'bank' | 'ewallet';
  name: string;
  shortName: string;
  aliases: string[];
}

export const pmKeys = {
  all: ['payment-methods'] as const,
  list: (includeArchived: boolean) => ['payment-methods', 'list', { includeArchived }] as const,
  one: (id: string) => ['payment-methods', id] as const,
  audience: (id: string) => ['payment-methods', id, 'audience'] as const,
  circle: (circleId: string) => ['circles', circleId, 'payment-methods'] as const,
  registry: ['registry', 'banks'] as const,
  myCircles: ['payment-methods', 'circles'] as const,
};

export const pmApi = {
  list: (includeArchived = false) => api.get<MyPaymentMethodList>('/v1/payment-methods', { query: { includeArchived } }),
  get: (id: string) => api.get<MyPaymentMethod>(`/v1/payment-methods/${enc(id)}`),
  create: (input: PaymentMethodCreate, stepUpToken: string) => api.post<MyPaymentMethod>('/v1/payment-methods', input, { stepUpToken, idempotencyKey: true }),
  update: (id: string, patch: PaymentMethodUpdate, stepUpToken: string) =>
    api.patch<MyPaymentMethod>(`/v1/payment-methods/${enc(id)}`, patch, { stepUpToken, idempotencyKey: true }),
  archive: (id: string, stepUpToken: string) => api.post<MyPaymentMethod>(`/v1/payment-methods/${enc(id)}/archive`, undefined, { stepUpToken, idempotencyKey: true }),
  order: (ids: string[]) => api.put<MyPaymentMethodList>('/v1/payment-methods/order', { ids }, { idempotencyKey: true }),
  setShares: (id: string, circleIds: string[], stepUpToken?: string) =>
    api.put<MyPaymentMethod>(`/v1/payment-methods/${enc(id)}/shares`, { circleIds }, { idempotencyKey: true, ...(stepUpToken ? { stepUpToken } : {}) }),
  setDefault: (id: string, circleId: string, isDefault: boolean) =>
    api.put<MyPaymentMethod>(`/v1/payment-methods/${enc(id)}/default`, { circleId, isDefault }, { idempotencyKey: true }),
  audience: (id: string) => api.get<PaymentMethodAudience>(`/v1/payment-methods/${enc(id)}/audience`),
  reveal: (id: string, stepUpToken: string, context?: string) =>
    api.post<RevealedPaymentMethod>(`/v1/payment-methods/${enc(id)}/reveal`, undefined, { stepUpToken, query: context ? { context } : {} }),
  acknowledge: (id: string, version: number) => api.post<{ ok: true }>(`/v1/payment-methods/${enc(id)}/acknowledge`, { version }, { idempotencyKey: true }),
  circle: (circleId: string) => api.get<CirclePaymentMethods>(`/v1/circles/${enc(circleId)}/payment-methods`),
  registry: () => api.get<{ items: RegistryEntry[] }>('/v1/registry/banks'),
  myCircles: () => api.get<CircleList>('/v1/circles'),
};

const signedIn = (s: { status: string }) => s.status === 'signedIn';

export function usePaymentMethods(includeArchived = false) {
  const enabled = useAuthStore(signedIn);
  return useQuery({ queryKey: pmKeys.list(includeArchived), queryFn: () => pmApi.list(includeArchived), enabled });
}

export function usePaymentMethod(id: string | undefined) {
  return useQuery({ queryKey: pmKeys.one(id ?? ''), queryFn: () => pmApi.get(id ?? ''), enabled: Boolean(id) });
}

export function useAudience(id: string | undefined) {
  return useQuery({ queryKey: pmKeys.audience(id ?? ''), queryFn: () => pmApi.audience(id ?? ''), enabled: Boolean(id) });
}

export function useCirclePaymentMethods(circleId: string) {
  return useQuery({ queryKey: pmKeys.circle(circleId), queryFn: () => pmApi.circle(circleId), enabled: Boolean(circleId) });
}

export function useRegistry() {
  return useQuery({ queryKey: pmKeys.registry, queryFn: pmApi.registry, staleTime: 60 * 60_000 });
}

export function useMyCircles() {
  return useQuery({ queryKey: pmKeys.myCircles, queryFn: pmApi.myCircles, staleTime: 60_000 });
}

export function invalidatePaymentMethods(queryClient: QueryClient, circleIds: readonly string[] = []): void {
  void queryClient.invalidateQueries({ queryKey: pmKeys.all });
  for (const id of circleIds) void queryClient.invalidateQueries({ queryKey: pmKeys.circle(id) });
  void queryClient.invalidateQueries({ queryKey: ['obligations'] });
}

/** Refetches on the server's `invalidate` hints for payment methods and obligations. */
export function useSettlementRealtime(): void {
  const queryClient = useQueryClient();
  useSocketEvent<{ keys?: string[][] }>('invalidate', (payload) => {
    for (const key of payload?.keys ?? []) {
      const [head, id, sub] = key;
      if (head === 'payment-methods' || head === 'obligations' || head === 'settlement-matches' || (head === 'circles' && sub === 'payment-methods' && id)) {
        void queryClient.invalidateQueries({ queryKey: key });
      }
    }
  });
  useSocketEvent<{ obligationId?: string }>('obligation:updated', (payload) => {
    if (payload?.obligationId) void queryClient.invalidateQueries({ queryKey: ['obligations', payload.obligationId] });
  });
}

/**
 * Picks an image and uploads it to /v1/files with the given purpose; returns the file id, a local preview URI and the picked asset.
 * `onPicked` runs once an image is chosen, before the upload starts (to show a busy state).
 */
export async function pickAndUpload(
  purpose: 'qris' | 'proof',
  onPicked?: () => void,
): Promise<{ fileId: string; previewUri: string; asset: ImagePicker.ImagePickerAsset } | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsEditing: false });
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  onPicked?.();
  // The API needs "purpose" before "file" in the multipart body.
  const form = await imageForm(asset, 'file', { purpose });
  const file = await api.post<{ id: string }>('/v1/files', form, { idempotencyKey: true });
  return { fileId: file.id, previewUri: asset.uri, asset };
}

function mimeOf(asset: ImagePicker.ImagePickerAsset): string {
  if (asset.mimeType) return asset.mimeType;
  return /\.png$/i.test(asset.fileName ?? asset.uri) ? 'image/png' : 'image/jpeg';
}

/** FormData with `fields` first, then the picked image under `field` (web: Blob; native: { uri, name, type }). */
export async function imageForm(asset: ImagePicker.ImagePickerAsset, field: string, fields: Record<string, string> = {}): Promise<FormData> {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  const type = mimeOf(asset);
  const name = asset.fileName ?? (type === 'image/png' ? 'image.png' : 'image.jpg');
  if (Platform.OS === 'web') {
    const blob = asset.file ?? (await (await fetch(asset.uri)).blob());
    form.append(field, blob, name);
  } else {
    form.append(field, { uri: asset.uri, name, type } as unknown as Blob);
  }
  return form;
}
