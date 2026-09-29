// Identity and app security DTOs (F9): onboarding state, PIN, step-up with
// PIN or biometrics, devices, security settings, contact change, linked
// Google/Apple identities and consents. Shared by the API and the app.
import { z } from 'zod';
import { DeviceInput } from './auth.ts';
import { DisplayName, Id, IsoDateTime, Pin } from './common.ts';

// ---------------------------------------------------------------------------
// Onboarding (resumable first-run flow)
// ---------------------------------------------------------------------------

export const ONBOARDING_STEPS = ['language', 'profile', 'pin', 'goals', 'accounts', 'capture', 'notifications', 'contacts', 'social', 'done'] as const;
export const OnboardingStep = z.enum(ONBOARDING_STEPS);
export type OnboardingStep = z.infer<typeof OnboardingStep>;

/** "Catat keuangan otomatis" and "Split bill bareng teman" (F9 step 4). */
export const OnboardingGoal = z.enum(['auto_capture', 'split_bill']);
export type OnboardingGoal = z.infer<typeof OnboardingGoal>;

/**
 * The order of the steps. The goal choice orders the steps after it: split-bill
 * users meet friends and circles first, everyone else sets up accounts and
 * capture first. Every step stays reachable; later ones can be skipped.
 */
export function onboardingSequence(goals: readonly OnboardingGoal[]): OnboardingStep[] {
  const head: OnboardingStep[] = ['language', 'profile', 'pin', 'goals'];
  const splitFirst = goals.includes('split_bill') && !goals.includes('auto_capture');
  const tail: OnboardingStep[] = splitFirst
    ? ['contacts', 'social', 'notifications', 'accounts', 'capture']
    : ['accounts', 'capture', 'notifications', 'contacts', 'social'];
  return [...head, ...tail, 'done'];
}

/** The step after `step` for these goals ('done' at the end). */
export function nextOnboardingStep(step: OnboardingStep, goals: readonly OnboardingGoal[]): OnboardingStep {
  const seq = onboardingSequence(goals);
  const i = seq.indexOf(step);
  return seq[Math.min(i + 1, seq.length - 1)] ?? 'done';
}

export const OnboardingState = z.object({
  step: OnboardingStep,
  goals: z.array(OnboardingGoal),
  completedSteps: z.array(OnboardingStep),
  /** The provisional 18+ confirmation (SPEC §11 is still open). */
  ageConfirmed: z.boolean(),
  completedAt: IsoDateTime.nullable(),
});
export type OnboardingState = z.infer<typeof OnboardingState>;

/** PUT /v1/me/onboarding: partial update; `completeStep` marks a step done or skipped. */
export const OnboardingUpdate = z.object({
  step: OnboardingStep.optional(),
  goals: z.array(OnboardingGoal).max(2).optional(),
  completeStep: OnboardingStep.optional(),
  ageConfirmed: z.literal(true).optional(),
});
export type OnboardingUpdate = z.infer<typeof OnboardingUpdate>;

// ---------------------------------------------------------------------------
// PIN, lock and step-up
// ---------------------------------------------------------------------------

/** Rejects PINs anyone would guess: one repeated digit or a straight run (123456, 987654). */
export function isWeakPin(pin: string): boolean {
  if (/^(\d)\1{5}$/.test(pin)) return true;
  const digits = [...pin].map(Number);
  const steps = new Set(digits.slice(1).map((d, i) => d - (digits[i] ?? 0)));
  return steps.size === 1 && (steps.has(1) || steps.has(-1));
}

export const NewPin = Pin.refine((v) => !isWeakPin(v), 'pin_too_weak');

/** PUT /v1/me/pin: set the first PIN, or change it with the current one. */
export const PinSetInput = z.object({ pin: NewPin, currentPin: Pin.optional() });
export type PinSetInput = z.infer<typeof PinSetInput>;

/** Setting the PIN proves it, so the answer carries a fresh step-up token. */
export const PinSetResult = z.object({ ok: z.literal(true), stepUpToken: z.string(), expiresAt: IsoDateTime });
export type PinSetResult = z.infer<typeof PinSetResult>;

export const PinVerifyInput = z.object({ pin: Pin });
export type PinVerifyInput = z.infer<typeof PinVerifyInput>;

export const PinStatus = z.object({
  hasPin: z.boolean(),
  failedAttempts: z.number().int(),
  lockedUntil: IsoDateTime.nullable(),
  /** Wrong PINs in a row that force a full sign-in. */
  maxAttempts: z.number().int(),
});
export type PinStatus = z.infer<typeof PinStatus>;

/** POST /v1/auth/step-up: the PIN, or the device-bound secret that biometrics released. */
export const StepUpRequest = z.union([
  z.object({ pin: Pin }),
  z.object({ biometricSecret: z.string().min(32).max(128) }),
]);
export type StepUpRequest = z.infer<typeof StepUpRequest>;

/** POST /v1/me/biometrics (after step-up): the secret this device keeps in secure storage. */
export const BiometricEnrollResult = z.object({ deviceId: Id, biometricSecret: z.string() });
export type BiometricEnrollResult = z.infer<typeof BiometricEnrollResult>;

// ---------------------------------------------------------------------------
// Devices and sessions
// ---------------------------------------------------------------------------

export const DeviceView = z.object({
  id: Id,
  name: z.string(),
  platform: z.enum(['ios', 'android', 'web']),
  /** The device making this request. */
  current: z.boolean(),
  approved: z.boolean(),
  /** At least one session on this device is still valid. */
  signedIn: z.boolean(),
  biometricsEnabled: z.boolean(),
  lastActiveAt: IsoDateTime.nullable(),
  createdAt: IsoDateTime,
});
export type DeviceView = z.infer<typeof DeviceView>;

export const DeviceList = z.object({ items: z.array(DeviceView) });
export type DeviceList = z.infer<typeof DeviceList>;

// ---------------------------------------------------------------------------
// Security settings, the 24-hour lock and contact change
// ---------------------------------------------------------------------------

/** Auto-lock choices in seconds of background time (0 = immediately). Default 60. */
export const AUTO_LOCK_OPTIONS = [0, 60, 300, 900] as const;
export const DEFAULT_AUTO_LOCK_SECONDS = 60;

export const SecuritySettings = z.object({
  privacyMode: z.boolean(),
  autoLockSeconds: z.number().int(),
});
export type SecuritySettings = z.infer<typeof SecuritySettings>;

export const SecuritySettingsPatch = z.object({
  privacyMode: z.boolean().optional(),
  autoLockSeconds: z
    .number()
    .int()
    .refine((v) => (AUTO_LOCK_OPTIONS as readonly number[]).includes(v), 'invalid_auto_lock')
    .optional(),
});
export type SecuritySettingsPatch = z.infer<typeof SecuritySettingsPatch>;

export const SecurityLockStatus = z.object({
  locked: z.boolean(),
  lockedUntil: IsoDateTime.nullable(),
  reason: z.string().nullable(),
});
export type SecurityLockStatus = z.infer<typeof SecurityLockStatus>;

/** POST /v1/me/contact-change/verify */
export const ContactChangeVerifyInput = z.object({
  requestId: Id,
  code: z.string().regex(/^\d{6}$/, 'invalid_code'),
});
export type ContactChangeVerifyInput = z.infer<typeof ContactChangeVerifyInput>;

export const ContactChangeResult = z.object({
  channel: z.enum(['phone', 'email']),
  /** Payment-method changes and data export stay locked until then. */
  lockedUntil: IsoDateTime,
});
export type ContactChangeResult = z.infer<typeof ContactChangeResult>;

// ---------------------------------------------------------------------------
// Sign in with Google / Apple and linked identities
// ---------------------------------------------------------------------------

export const OAuthProvider = z.enum(['google', 'apple']);
export type OAuthProvider = z.infer<typeof OAuthProvider>;

/** GET /v1/auth/providers: which sign-in methods this server accepts. */
export const AuthProviders = z.object({ google: z.boolean(), apple: z.boolean() });
export type AuthProviders = z.infer<typeof AuthProviders>;

/** POST /v1/auth/oauth: an OpenID Connect ID token from Google or Apple. */
export const OAuthSignInInput = z.object({
  provider: OAuthProvider,
  idToken: z.string().min(20).max(8192),
  device: DeviceInput,
  /** Apple sends the name only on the first sign-in, outside the token. */
  displayName: DisplayName.optional(),
});
export type OAuthSignInInput = z.infer<typeof OAuthSignInInput>;

/** POST /v1/me/identities: link another Google or Apple account. */
export const LinkIdentityInput = z.object({ provider: OAuthProvider, idToken: z.string().min(20).max(8192) });
export type LinkIdentityInput = z.infer<typeof LinkIdentityInput>;

export const IdentityView = z.object({
  /** Row id for Google/Apple; "phone" or "email" for the contact identities. */
  id: z.string(),
  provider: z.enum(['phone', 'email', 'google', 'apple']),
  /** The user's own phone or email (only ever shown to that user). */
  label: z.string().nullable(),
  isPrivateRelay: z.boolean(),
  createdAt: IsoDateTime.nullable(),
  removable: z.boolean(),
});
export type IdentityView = z.infer<typeof IdentityView>;

export const IdentityList = z.object({ items: z.array(IdentityView) });
export type IdentityList = z.infer<typeof IdentityList>;

// ---------------------------------------------------------------------------
// Consents recorded by the identity stream
// ---------------------------------------------------------------------------

export const IdentityConsentPurpose = z.enum(['terms', 'age_18_plus']);
export type IdentityConsentPurpose = z.infer<typeof IdentityConsentPurpose>;

export const ConsentInput = z.object({ purpose: IdentityConsentPurpose, version: z.string().trim().min(1).max(20) });
export type ConsentInput = z.infer<typeof ConsentInput>;

export const ConsentView = z.object({
  purpose: z.string(),
  version: z.string(),
  grantedAt: IsoDateTime,
  withdrawnAt: IsoDateTime.nullable(),
});
export const ConsentList = z.object({ items: z.array(ConsentView) });
export type ConsentList = z.infer<typeof ConsentList>;

/** Current version of the provisional terms and age confirmation. */
export const TERMS_VERSION = '2026-09';
