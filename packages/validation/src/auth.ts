import { z } from 'zod';
import { DisplayName, Email, Id, IsoDateTime, Locale, normalizePhone, Pin, Platform, Timezone, Username } from './common.ts';

export const OtpChannel = z.enum(['phone', 'email']);
export type OtpChannel = z.infer<typeof OtpChannel>;

/** POST /v1/auth/otp/request. The destination is normalized (E.164 phone or lowercase email). */
export const OtpRequestInput = z
  .object({
    channel: OtpChannel,
    destination: z.string().trim().min(3).max(254),
  })
  .transform((v, ctx) => {
    if (v.channel === 'phone') {
      const phone = normalizePhone(v.destination);
      if (!phone) {
        ctx.addIssue({ code: 'custom', message: 'invalid_phone', path: ['destination'] });
        return z.NEVER;
      }
      return { channel: v.channel, destination: phone };
    }
    const email = Email.safeParse(v.destination);
    if (!email.success) {
      ctx.addIssue({ code: 'custom', message: 'invalid_email', path: ['destination'] });
      return z.NEVER;
    }
    return { channel: v.channel, destination: email.data };
  });
export type OtpRequestInput = z.infer<typeof OtpRequestInput>;

export const OtpRequestResult = z.object({
  requestId: Id,
  expiresAt: IsoDateTime,
  resendAvailableAt: IsoDateTime,
  /** Only when the OTP provider is the dev mock. */
  devCode: z.string().optional(),
});
export type OtpRequestResult = z.infer<typeof OtpRequestResult>;

export const DeviceInput = z.object({
  installationId: z.string().trim().min(8).max(128),
  platform: Platform,
  name: z.string().trim().min(1).max(100),
});
export type DeviceInput = z.infer<typeof DeviceInput>;

/** POST /v1/auth/otp/verify */
export const OtpVerifyInput = z.object({
  requestId: Id,
  code: z.string().regex(/^\d{6}$/, 'invalid_code'),
  device: DeviceInput,
});
export type OtpVerifyInput = z.infer<typeof OtpVerifyInput>;

export const AuthUser = z.object({
  id: Id,
  displayName: z.string().nullable(),
  username: z.string().nullable(),
  locale: Locale,
  timezone: Timezone,
  onboardingCompleted: z.boolean(),
});
export type AuthUser = z.infer<typeof AuthUser>;

export const AuthResult = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  user: AuthUser,
});
export type AuthResult = z.infer<typeof AuthResult>;

/** POST /v1/auth/refresh */
export const RefreshInput = z.object({ refreshToken: z.string().min(20).max(200) });
export type RefreshInput = z.infer<typeof RefreshInput>;
export const RefreshResult = z.object({ accessToken: z.string(), refreshToken: z.string() });
export type RefreshResult = z.infer<typeof RefreshResult>;

/**
 * How one user appears to another (friends, circle members, bill participants).
 * Never includes phone numbers, emails or balances.
 */
export const PublicProfile = z.object({
  id: Id,
  displayName: z.string(),
  username: z.string().nullable(),
  /** Signed, expiring avatar URL. */
  avatarUrl: z.string().nullable(),
});
export type PublicProfile = z.infer<typeof PublicProfile>;

/** GET /v1/me: AuthUser plus contact fields of the signed-in user only. */
export const MeResponse = AuthUser.extend({
  phone: z.string().nullable(),
  email: z.string().nullable(),
  avatarFileId: Id.nullable(),
  hasPin: z.boolean(),
  createdAt: IsoDateTime,
});
export type MeResponse = z.infer<typeof MeResponse>;

/** PATCH /v1/me */
export const UpdateMeInput = z
  .object({
    displayName: DisplayName,
    username: Username,
    locale: Locale,
    timezone: Timezone,
    avatarFileId: Id.nullable(),
    onboardingCompleted: z.boolean(),
  })
  .partial();
export type UpdateMeInput = z.infer<typeof UpdateMeInput>;

export const UsernameAvailability = z.object({
  username: z.string(),
  available: z.boolean(),
  reason: z.enum(['taken', 'reserved', 'invalid']).optional(),
});
export type UsernameAvailability = z.infer<typeof UsernameAvailability>;

/** POST /v1/auth/step-up (identity stream). */
export const StepUpInput = z.object({ pin: Pin });
export type StepUpInput = z.infer<typeof StepUpInput>;
export const StepUpResult = z.object({ stepUpToken: z.string(), expiresAt: IsoDateTime });
export type StepUpResult = z.infer<typeof StepUpResult>;

/** Header carrying a step-up token; the guard accepts tokens up to 5 minutes old. */
export const STEP_UP_HEADER = 'x-step-up-token';
export const STEP_UP_MAX_AGE_SECONDS = 300;
