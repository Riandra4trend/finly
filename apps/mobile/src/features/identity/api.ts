// Identity API calls and TanStack Query hooks (F9). Shapes come from
// @finly/validation (type-only imports).
import type { Me, OtpRequestInput, OtpRequestResult } from '@finly/api-client';
import type {
  AuthProviders,
  BiometricEnrollResult,
  ContactChangeResult,
  DeviceList,
  IdentityList,
  LinkIdentityInput,
  OAuthSignInInput,
  OnboardingState,
  OnboardingUpdate,
  PinSetResult,
  PinStatus,
  SecurityLockStatus,
  SecuritySettings,
  SecuritySettingsPatch,
  StepUpResult,
} from '@finly/validation';
import { useQuery } from '@tanstack/react-query';

import { api, auth } from '@/lib/api';
import { getDeviceInfo, getInstallationId } from '@/lib/device';
import { useAuthStore } from '@/stores/auth';

export const identityKeys = {
  onboarding: ['identity', 'onboarding'] as const,
  pin: ['identity', 'pin'] as const,
  settings: ['identity', 'settings'] as const,
  lock: ['identity', 'security-lock'] as const,
  devices: ['devices'] as const,
  identities: ['identity', 'identities'] as const,
  providers: ['identity', 'providers'] as const,
  avatar: (fileId: string | null | undefined) => ['identity', 'avatar', fileId ?? 'none'] as const,
};

export const identityApi = {
  /** OTP request with this installation's id, so the server can limit requests per device. */
  requestOtp: async (input: OtpRequestInput) =>
    api.post<OtpRequestResult>('/v1/auth/otp/request', input, { auth: false, headers: { 'X-Installation-Id': await getInstallationId() } }),
  onboarding: () => api.get<OnboardingState>('/v1/me/onboarding'),
  updateOnboarding: (input: OnboardingUpdate) => api.put<OnboardingState>('/v1/me/onboarding', input),
  pinStatus: () => api.get<PinStatus>('/v1/me/pin'),
  setPin: (pin: string, currentPin?: string) => api.put<PinSetResult>('/v1/me/pin', currentPin ? { pin, currentPin } : { pin }),
  verifyPin: (pin: string) => api.post<{ ok: true }>('/v1/me/pin/verify', { pin }),
  stepUpWithBiometric: (biometricSecret: string) => api.post<StepUpResult>('/v1/auth/step-up', { biometricSecret }),
  enrollBiometrics: (stepUpToken: string) => api.post<BiometricEnrollResult>('/v1/me/biometrics', undefined, { stepUpToken }),
  disableBiometrics: () => api.delete<{ ok: true }>('/v1/me/biometrics'),
  settings: () => api.get<SecuritySettings>('/v1/me/settings'),
  updateSettings: (patch: SecuritySettingsPatch) => api.patch<SecuritySettings>('/v1/me/settings', patch),
  securityLock: () => api.get<SecurityLockStatus>('/v1/me/security-lock'),
  devices: () => api.get<DeviceList>('/v1/devices'),
  signOutDevice: (id: string) => api.delete<{ ok: true }>(`/v1/devices/${id}`),
  approveDevice: (id: string, stepUpToken: string) => api.post<{ ok: true }>(`/v1/devices/${id}/approve`, undefined, { stepUpToken }),
  startContactChange: async (input: OtpRequestInput, stepUpToken: string) =>
    api.post<OtpRequestResult>('/v1/me/contact-change', input, { stepUpToken, headers: { 'X-Installation-Id': await getInstallationId() } }),
  verifyContactChange: (requestId: string, code: string) => api.post<ContactChangeResult>('/v1/me/contact-change/verify', { requestId, code }),
  providers: () => api.get<AuthProviders>('/v1/auth/providers', { auth: false }),
  oauthSignIn: async (input: Omit<OAuthSignInInput, 'device'>) =>
    api.post<{ accessToken: string; refreshToken: string; user: Me }>('/v1/auth/oauth', { ...input, device: await getDeviceInfo() }, { auth: false }),
  identities: () => api.get<IdentityList>('/v1/me/identities'),
  linkIdentity: (input: LinkIdentityInput) => api.post<IdentityList>('/v1/me/identities', input),
  unlinkIdentity: (id: string) => api.delete<IdentityList>(`/v1/me/identities/${id}`),
  fileUrl: (id: string) => api.get<{ id: string; url: string }>(`/v1/files/${id}`),
};

/** Re-reads /v1/me into the session store (hasPin, contact fields, onboarding flag). */
export async function refreshMe(): Promise<Me> {
  const me = await auth.me();
  await useAuthStore.getState().setUser(me);
  return me;
}

export function useOnboardingState() {
  return useQuery({ queryKey: identityKeys.onboarding, queryFn: identityApi.onboarding });
}

export function usePinStatus() {
  return useQuery({ queryKey: identityKeys.pin, queryFn: identityApi.pinStatus });
}

export function useSecurityLock() {
  return useQuery({ queryKey: identityKeys.lock, queryFn: identityApi.securityLock });
}

export function useDevices() {
  return useQuery({ queryKey: identityKeys.devices, queryFn: identityApi.devices });
}

export function useIdentities() {
  return useQuery({ queryKey: identityKeys.identities, queryFn: identityApi.identities });
}

export function useAuthProviders() {
  return useQuery({ queryKey: identityKeys.providers, queryFn: identityApi.providers, staleTime: 10 * 60_000, retry: false });
}

/** Signed URL of the signed-in user's avatar (files are private; URLs expire). */
export function useAvatarUrl(fileId: string | null | undefined) {
  return useQuery({
    queryKey: identityKeys.avatar(fileId),
    queryFn: async () => (fileId ? (await identityApi.fileUrl(fileId)).url : null),
    enabled: Boolean(fileId),
    staleTime: 5 * 60_000,
  });
}
