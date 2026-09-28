// Capture-channels API calls: email forwarding, consents, balance checks and
// listener health (capture-core's channel health endpoint).
import type {
  BalanceCheckList,
  BalanceCheckResolveResult,
  CaptureConsentList,
  CaptureConsentPurpose,
  CaptureConsentView,
  EmailForwardingView,
  ForwardingConfirmation,
  InboundEmailOutcome,
} from '@finly/validation';
import { useQuery } from '@tanstack/react-query';
import { Platform } from 'react-native';

import { api, isApiError } from '@/lib/api';
import { queryClient } from '@/lib/queryClient';

export const captureSetupKeys = {
  email: ['capture-setup', 'email'] as const,
  confirmation: ['capture-setup', 'confirmation'] as const,
  consents: ['capture-setup', 'consents'] as const,
  balanceChecks: ['balance-checks'] as const,
};

export function useEmailForwarding() {
  return useQuery({ queryKey: captureSetupKeys.email, queryFn: () => api.get<EmailForwardingView>('/v1/capture/email') });
}

/** The detected forwarding-confirmation code; null when none (or the feature is off). Polls while mounted. */
export function useForwardingConfirmation(enabled: boolean) {
  return useQuery({
    queryKey: captureSetupKeys.confirmation,
    enabled,
    refetchInterval: 15_000,
    queryFn: async () => {
      try {
        return await api.get<ForwardingConfirmation>('/v1/capture/email/confirmation');
      } catch (error) {
        if (isApiError(error) && (error.status === 404 || error.status === 403)) return null;
        throw error;
      }
    },
  });
}

export function useCaptureConsents() {
  return useQuery({ queryKey: captureSetupKeys.consents, queryFn: () => api.get<CaptureConsentList>('/v1/capture/consents') });
}

export function useBalanceChecks() {
  return useQuery({ queryKey: captureSetupKeys.balanceChecks, queryFn: () => api.get<BalanceCheckList>('/v1/balance-checks'), refetchInterval: 120_000 });
}

export function invalidateAfterAdjustment(): Promise<void> {
  return Promise.all(
    [['balance-checks'], ['imports'], ['accounts'], ['transactions'], ['money'], ['review']].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
  ).then(() => undefined);
}

/** A picked file as FormData (web: Blob with a normalized type; native: { uri, name, type }). */
export async function fileForm(
  asset: { uri: string; name?: string | null; mimeType?: string | null; file?: Blob | null },
  field: string,
  fields: Record<string, string> = {},
): Promise<FormData> {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  const name = asset.name ?? 'file';
  const type = /\.csv$/i.test(name) ? 'text/csv' : /\.pdf$/i.test(name) ? 'application/pdf' : /\.(eml|txt)$/i.test(name) ? 'text/plain' : (asset.mimeType ?? 'application/octet-stream');
  if (Platform.OS === 'web') {
    const blob = asset.file ?? (await (await fetch(asset.uri)).blob());
    form.append(field, new Blob([blob], { type }), name);
  } else {
    // React Native's FormData takes { uri, name, type } for files.
    form.append(field, { uri: asset.uri, name, type } as unknown as Blob);
  }
  return form;
}

export const captureSetupApi = {
  rotateAddress: () => api.post<EmailForwardingView>('/v1/capture/email/rotate', undefined, { idempotencyKey: true }),
  devInboundRaw: (raw: string) => api.post<InboundEmailOutcome>('/v1/capture/email/dev-inbound', { raw }, { idempotencyKey: true }),
  devInboundFile: (form: FormData) => api.post<InboundEmailOutcome>('/v1/capture/email/dev-inbound', form, { idempotencyKey: true }),
  purgeEmailRaw: () => api.post<{ purged: number }>('/v1/capture/email/purge-raw', undefined, { idempotencyKey: true }),
  grantConsent: (purpose: CaptureConsentPurpose, version: string) =>
    api.post<CaptureConsentView>('/v1/capture/consents', { purpose, version }, { idempotencyKey: true }),
  withdrawConsent: (purpose: CaptureConsentPurpose) => api.delete<CaptureConsentList>(`/v1/capture/consents/${purpose}`, { idempotencyKey: true }),
  adjustBalance: (kind: 'candidate' | 'import', id: string) =>
    api.post<BalanceCheckResolveResult>(`/v1/balance-checks/${kind}/${id}/adjust`, undefined, { idempotencyKey: true }),
  dismissBalance: (kind: 'candidate' | 'import', id: string) =>
    api.post<BalanceCheckResolveResult>(`/v1/balance-checks/${kind}/${id}/dismiss`, undefined, { idempotencyKey: true }),
  /** Listener health for capture-core's Beranda warning and "Yang kami baca". */
  reportAndroidHealth: (input: { permissionGranted: boolean; listenerConnected: boolean; lowRamDevice?: boolean; manufacturer?: string }) =>
    api.put('/v1/capture-channels/android_notification/health', input, { idempotencyKey: true }),
};
