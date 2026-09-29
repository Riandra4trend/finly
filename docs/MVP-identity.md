# MVP identity stream: onboarding, app lock, step-up, devices (F9)

Status: implemented on `mvp/identity` for the MVP build profile (`docs/MVP.md`). This file lists what other streams can call and how identity and app security behave. Schemas: `packages/validation/src/identity.ts` (plus `auth.ts`).

## Endpoints

| Route | Auth | Body / result |
|---|---|---|
| `POST /v1/auth/otp/request` | public | unchanged contract; send header `X-Installation-Id` (the app does) for the per-device limit: 10 codes per installation per hour (`429 otp_device_limit`). `otp_invalid` now carries `attemptsRemaining` |
| `POST /v1/auth/step-up` | auth | `{ pin }` or `{ biometricSecret }` → `{ stepUpToken, expiresAt }` (5 minutes, bound to the session). Wrong PIN: `400 pin_invalid` + `attemptsRemaining`; `429 pin_locked` + `Retry-After` + `lockedUntil`; `401 full_sign_in_required` at the 10th wrong PIN (every session revoked) |
| `GET /v1/me/pin` | auth | `{ hasPin, failedAttempts, lockedUntil, maxAttempts }` |
| `PUT /v1/me/pin` | auth | `{ pin, currentPin? }` → `{ ok, stepUpToken, expiresAt }`. Weak PINs (repeated digit, straight runs) are `400`. Changing needs `currentPin`, except within 10 minutes of a full OTP sign-in ("Lupa PIN?"), else `403 current_pin_required` |
| `POST /v1/me/pin/verify` | auth | `{ pin }` → `{ ok }` (app unlock; same lockout as step-up) |
| `POST /v1/me/biometrics` | auth + step-up | → `{ deviceId, biometricSecret }` (device-bound secret, kept in secure storage) |
| `DELETE /v1/me/biometrics` | auth | turns biometric step-up off on this device |
| `GET /v1/devices` | auth | `{ items: DeviceView[] }` (current, approved, signedIn, biometricsEnabled, lastActiveAt) |
| `DELETE /v1/devices/:id` | auth | remote sign-out: revokes that device's sessions and forgets it |
| `POST /v1/devices/:id/approve` | auth + step-up | from another, approved device (`403 device_not_trusted`, `approve_from_other_device`) |
| `GET/PATCH /v1/me/settings` | auth | `{ privacyMode, autoLockSeconds }` (0, 60, 300 or 900; default 60) |
| `GET /v1/me/security-lock` | auth | `{ locked, lockedUntil, reason }` |
| `POST /v1/me/contact-change` | auth + step-up | `{ channel, destination }` (same normalization as sign-in) → OTP result (`409 contact_taken`, `contact_unchanged`) |
| `POST /v1/me/contact-change/verify` | auth | `{ requestId, code }` → `{ channel, lockedUntil }`: switches the phone or email, alerts the old channel (`OtpProvider.alert`, dev no-op plus a `security_events` row), notifies in-app, and starts the 24-hour lock |
| `GET/PUT /v1/me/onboarding` | auth | `OnboardingState` / `OnboardingUpdate` (`step`, `goals`, `completeStep`, `ageConfirmed`). The server enforces the order's prerequisites (`422 age_confirmation_required`, `profile_incomplete`, `pin_required`); step `done` sets `users.onboarding_completed` |
| `GET/POST /v1/consents` | auth | `terms` and `age_18_plus` (version `TERMS_VERSION`) |
| `GET /v1/auth/providers` | public | `{ google, apple }`: true only when `GOOGLE_CLIENT_IDS` / `APPLE_CLIENT_IDS` are set |
| `POST /v1/auth/oauth` | public | `{ provider, idToken, device, displayName? }` → `AuthResult`; ID token verified against the provider's JWKS, issuer and our audiences (`404 provider_not_configured` when off, `401 invalid_id_token`) |
| `GET/POST /v1/me/identities`, `DELETE /v1/me/identities/:id` | auth | linked sign-in methods; the last one cannot be removed (`409 last_identity`) |

New-device alerts: after every sign-in (OTP or OAuth) the user's first device is approved automatically; any other new installation gets `notify(type: 'security.new_device', data.route: '/security/devices')`.

## Server functions for other streams

- `isSecurityLocked(userId)` (`core/security-lock.ts`) is real now: true for 24 hours after a phone or email change. Payment-method changes and data export answer `423 security_locked` when it is true.
- `requireStepUp` (foundation) accepts tokens from PIN or biometric step-up alike.
- `core/otp.ts`: `issueOtpChallenge`, `checkOtpChallenge`, `markOtpConsumed` apply every OTP rule for any purpose (`sign_in`, `contact_change`).

## App

- `useStepUp()` keeps its interface; the prompt is a PIN pad with a biometric key where enabled, and `withStepUp` retries once on `403 step_up_required`.
- `useSecureScreen()` (`@/features/identity/useSecureScreen`): call it in any component that shows a full account number; it blocks screenshots on Android and iOS while mounted (no-op on web). PIN pads already use it.
- Auto-lock (`useAutoLock`, mounted by the shell): after the configured background time, and at a cold start when the last activity is older (a web reload within that time does not lock). Only for users with a PIN who finished onboarding.
- Mode privasi: the shell's `useUiStore.privacyMode` (honoured by `<Amount>`) is synced with `/v1/me/settings`.
- Onboarding detours: while onboarding is unfinished the auth gate allows `/capture/*`, `/friends/*`, `/circles/*` and `/accounts/*`, so the flow can link to them; their back button returns to `/onboarding`, which resumes from the server state.
- Routes: `/onboarding`, `/lock`, `/profile`, `/security`, `/security/pin` (`?mode=reset|create`), `/security/devices`, `/security/contact`, `/security/identities`. Akun sections `identity.profile` (10) and `identity.security` (11).
- Sign in with Google needs `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` / `_IOS_` / `_ANDROID_` in the app and `GOOGLE_CLIENT_IDS` on the API; Apple needs an iOS build and `APPLE_CLIENT_IDS` (bundle id). Without them the buttons are hidden.

## Deferred (verification)

- Native biometrics (expo-local-authentication, strong only, no passcode fallback), FLAG_SECURE / iOS capture protection and the iOS app-switcher cover: written, not run (no Android SDK or Xcode). Build: `pnpm --filter mobile exec expo prebuild --clean`, then `expo run:android` / `expo run:ios`.
- Google and Apple sign-in end to end: no OAuth client IDs on the build machine.
- SMS-pumping defenses (risky ranges, Play Integrity, App Attest) and real OTP/alert providers.
- "Lupa PIN?" remembers the reset only within the same app session (in-memory return route).
