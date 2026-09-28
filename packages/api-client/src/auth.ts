// Auth, profile and step-up endpoints (docs/MVP.md auth contract). The shapes
// mirror the server's zod schemas; when @finly/validation exports them, prefer
// those types and delete the duplicates here.
import type { ApiClient } from './client.ts';

export type OtpChannel = 'phone' | 'email';

export interface OtpRequestInput {
  channel: OtpChannel;
  /** E.164 phone number (+62…) or an email address. */
  destination: string;
}

export interface OtpRequestResult {
  requestId: string;
  expiresAt: string;
  resendAvailableAt: string;
  /** Only when the server uses the development OTP provider. */
  devCode?: string;
}

export interface DeviceInfo {
  installationId: string;
  platform: 'ios' | 'android' | 'web';
  name: string;
}

export interface OtpVerifyInput {
  requestId: string;
  code: string;
  device: DeviceInfo;
}

export interface Me {
  id: string;
  displayName: string | null;
  username: string | null;
  locale: string;
  timezone: string;
  onboardingCompleted: boolean;
  /** Extra profile fields the identity stream adds. */
  [extra: string]: unknown;
}

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  user: Me;
}

export interface StepUpResult {
  stepUpToken: string;
  expiresAt: string;
}

export interface UsernameAvailability {
  available: boolean;
  reason?: string;
}

export function authApi(api: ApiClient) {
  return {
    requestOtp: (input: OtpRequestInput) =>
      api.post<OtpRequestResult>('/v1/auth/otp/request', input, { auth: false }),
    verifyOtp: (input: OtpVerifyInput) =>
      api.post<AuthSession>('/v1/auth/otp/verify', input, { auth: false }),
    logout: () => api.post<void>('/v1/auth/logout'),
    stepUp: (pin: string) => api.post<StepUpResult>('/v1/auth/step-up', { pin }),
    me: () => api.get<Me>('/v1/me'),
    updateMe: (patch: Partial<Me>) => api.patch<Me>('/v1/me', patch),
    usernameAvailability: (username: string) =>
      api.get<UsernameAvailability>(`/v1/usernames/${encodeURIComponent(username)}/availability`),
  };
}
