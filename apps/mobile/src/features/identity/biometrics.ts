// Biometrics (F9): expo-local-authentication with strong biometrics only
// (Android Class 3, Face ID / Touch ID) and no device-passcode fallback.
// The web has no biometrics here: it uses the PIN.
//
// Biometric step-up uses a device-bound secret from POST /v1/me/biometrics,
// kept in secure storage for this user; the OS prompt must succeed before the
// app reads and sends it. The app lock uses the prompt alone (local unlock).
// Native verification deferred (no Android SDK or Xcode on the build machine).
import * as LocalAuthentication from 'expo-local-authentication';
import { Platform } from 'react-native';

import { storage } from '@/lib/storage';

export interface BiometricSupport {
  available: boolean;
  kind: 'face' | 'fingerprint' | 'iris' | null;
}

const NONE: BiometricSupport = { available: false, kind: null };

export async function biometricSupport(): Promise<BiometricSupport> {
  if (Platform.OS === 'web') return NONE;
  try {
    const [hardware, enrolled, level, types] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.getEnrolledLevelAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync(),
    ]);
    if (!hardware || !enrolled || level < LocalAuthentication.SecurityLevel.BIOMETRIC_STRONG) return NONE;
    const T = LocalAuthentication.AuthenticationType;
    const kind = types.includes(T.FACIAL_RECOGNITION) ? 'face' : types.includes(T.FINGERPRINT) ? 'fingerprint' : types.includes(T.IRIS) ? 'iris' : null;
    return { available: true, kind };
  } catch {
    return NONE;
  }
}

/** Shows the system prompt. True only for a successful strong-biometric match. */
export async function authenticateBiometric(promptMessage: string, cancelLabel: string): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      cancelLabel,
      disableDeviceFallback: true,
      biometricsSecurityLevel: 'strong',
      fallbackLabel: '',
    });
    return result.success;
  } catch {
    return false;
  }
}

const secretKey = (userId: string) => `identity.biometric.${userId}`;

export async function saveBiometricSecret(userId: string, secret: string): Promise<void> {
  await storage.set(secretKey(userId), secret);
}

export async function readBiometricSecret(userId: string): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  return storage.get(secretKey(userId));
}

export async function clearBiometricSecret(userId: string): Promise<void> {
  await storage.remove(secretKey(userId)).catch(() => undefined);
}

/** Biometrics are on for this user on this device. */
export async function biometricsEnabled(userId: string | null | undefined): Promise<boolean> {
  if (!userId || Platform.OS === 'web') return false;
  return Boolean(await readBiometricSecret(userId));
}
