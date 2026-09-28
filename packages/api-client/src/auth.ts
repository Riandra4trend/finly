// Auth, profile and step-up endpoints (docs/MVP.md auth contract). The shapes
// come from the server's zod schemas in @finly/validation (type-only imports,
// so the client bundle does not pull in zod).
import type {
  AuthResult,
  AuthUser,
  DeviceInput,
  MeResponse,
  OtpChannel,
  OtpRequestInput as OtpRequestSchema,
  OtpRequestResult,
  OtpVerifyInput,
  StepUpResult,
  UpdateMeInput,
  UsernameAvailability,
} from '@finly/validation';
import type { ApiClient } from './client.ts';

export type { OtpChannel, OtpRequestResult, OtpVerifyInput, StepUpResult, UpdateMeInput, UsernameAvailability };

/** What the client sends; the server normalizes the destination (E.164 or lowercase email). */
export type OtpRequestInput = OtpRequestSchema;
export type DeviceInfo = DeviceInput;

/**
 * The signed-in user: the AuthUser returned at sign-in, plus the extra fields
 * GET /v1/me adds (and any the identity stream adds later).
 */
export type Me = AuthUser & Partial<Omit<MeResponse, keyof AuthUser>> & { [extra: string]: unknown };

export type AuthSession = Omit<AuthResult, 'user'> & { user: Me };

export function authApi(api: ApiClient) {
  return {
    requestOtp: (input: OtpRequestInput) =>
      api.post<OtpRequestResult>('/v1/auth/otp/request', input, { auth: false }),
    verifyOtp: (input: OtpVerifyInput) =>
      api.post<AuthSession>('/v1/auth/otp/verify', input, { auth: false }),
    logout: () => api.post<void>('/v1/auth/logout'),
    stepUp: (pin: string) => api.post<StepUpResult>('/v1/auth/step-up', { pin }),
    me: () => api.get<Me>('/v1/me'),
    updateMe: (patch: UpdateMeInput) => api.patch<Me>('/v1/me', patch),
    usernameAvailability: (username: string) =>
      api.get<UsernameAvailability>(`/v1/usernames/${encodeURIComponent(username)}/availability`),
  };
}
