// Sign in with Google (expo-auth-session, every platform with a client ID)
// and Sign in with Apple (expo-apple-authentication, iOS only). A button shows
// only when this platform has its client configuration AND the API accepts
// the provider (GET /v1/auth/providers). The API verifies the ID token.
// Live verification deferred: no OAuth client IDs on the build machine.
import { useT } from '@finly/i18n/react';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';

import { completeSignIn } from '@/features/auth/session';
import { errorMessage } from '@/lib/errors';
import { Button, Text, useTheme } from '@/ui';

import { identityApi, useAuthProviders } from './api';

// Completes the web popup that returns from Google.
WebBrowser.maybeCompleteAuthSession();

const GOOGLE = {
  webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
  iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
  androidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID,
};

export function googleConfigured(): boolean {
  const id = Platform.OS === 'ios' ? GOOGLE.iosClientId : Platform.OS === 'android' ? GOOGLE.androidClientId : GOOGLE.webClientId;
  return Boolean(id);
}

export interface ProviderToken {
  provider: 'google' | 'apple';
  idToken: string;
  displayName?: string;
}

/** Rendered only when googleConfigured(): the hook needs this platform's client ID. */
export function GoogleButton({ label, onToken, disabled }: { label: string; onToken: (token: ProviderToken) => void; disabled?: boolean }) {
  const config: Partial<Google.GoogleAuthRequestConfig> = {};
  if (GOOGLE.webClientId) config.webClientId = GOOGLE.webClientId;
  if (GOOGLE.iosClientId) config.iosClientId = GOOGLE.iosClientId;
  if (GOOGLE.androidClientId) config.androidClientId = GOOGLE.androidClientId;
  const [request, response, promptAsync] = Google.useIdTokenAuthRequest(config);
  const handled = useRef<unknown>(null);

  useEffect(() => {
    if (!response || handled.current === response || response.type !== 'success') return;
    handled.current = response;
    const idToken = response.params['id_token'] ?? response.authentication?.idToken;
    if (idToken) onToken({ provider: 'google', idToken });
  }, [response, onToken]);

  return (
    <Button
      label={label}
      variant="secondary"
      icon="logo-google"
      onPress={() => void promptAsync()}
      disabled={disabled || !request}
      fullWidth
      testID="sign-in-google"
    />
  );
}

export function useAppleAvailable(): boolean {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    void AppleAuthentication.isAvailableAsync()
      .then(setAvailable)
      .catch(() => setAvailable(false));
  }, []);
  return available;
}

export async function appleToken(): Promise<ProviderToken | null> {
  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
    });
    if (!credential.identityToken) return null;
    // Apple sends the name only on the first authorisation, outside the token.
    const name = [credential.fullName?.givenName, credential.fullName?.familyName].filter(Boolean).join(' ').trim();
    return { provider: 'apple', idToken: credential.identityToken, ...(name ? { displayName: name.slice(0, 60) } : {}) };
  } catch {
    return null; // cancelled
  }
}

export function AppleButton({ onPress }: { onPress: () => void }) {
  return (
    <AppleAuthentication.AppleAuthenticationButton
      buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
      buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
      cornerRadius={12}
      style={{ width: '100%', height: 48 }}
      onPress={onPress}
    />
  );
}

/** Google and Apple buttons under the OTP form on the sign-in screen. Renders nothing when neither is available. */
export function SocialSignIn() {
  const { t } = useT('identity');
  const { spacing } = useTheme();
  const providers = useAuthProviders();
  const appleAvailable = useAppleAvailable();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const showGoogle = googleConfigured() && providers.data?.google === true;
  const showApple = appleAvailable && providers.data?.apple === true;

  const signIn = async (token: ProviderToken | null) => {
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      await completeSignIn(await identityApi.oauthSignIn(token));
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setBusy(false);
    }
  };

  if (!showGoogle && !showApple) return null;
  return (
    <View style={{ gap: spacing.sm }} testID="social-sign-in">
      <Text variant="caption" color="textMuted" style={{ textAlign: 'center' }}>
        {t('signIn.or')}
      </Text>
      {showApple ? <AppleButton onPress={() => void appleToken().then(signIn)} /> : null}
      {showGoogle ? <GoogleButton label={t('signIn.google')} onToken={(token) => void signIn(token)} disabled={busy} /> : null}
      {error ? (
        <Text variant="caption" color="negative" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
