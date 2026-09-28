import { useT } from '@finly/i18n/react';
import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { formatIdPhone } from '@/features/auth/destination';
import { completeSignIn, useOtpFlow } from '@/features/auth/session';
import { identityApi } from '@/features/identity/api';
import { auth } from '@/lib/api';
import { getDeviceInfo } from '@/lib/device';
import { errorMessage } from '@/lib/errors';
import { Button, Card, Screen, Text, TextField, toast, useTheme } from '@/ui';

function secondsUntil(iso: string | undefined, now: number): number {
  const at = iso ? Date.parse(iso) : 0;
  return Number.isFinite(at) ? Math.max(0, Math.ceil((at - now) / 1000)) : 0;
}

export default function VerifyScreen() {
  const { t } = useT('auth');
  const { t: tIdentity } = useT('identity');
  const { spacing } = useTheme();
  const { channel, destination, challenge, start } = useOtpFlow();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (!challenge) return <Redirect href="/sign-in" />;

  const verify = async (value = code) => {
    if (!/^\d{6}$/.test(value)) {
      setError(t('otp.invalidCode'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const session = await auth.verifyOtp({ requestId: challenge.requestId, code: value, device: await getDeviceInfo() });
      await completeSignIn(session);
      // The auth gate moves on to /onboarding or Beranda.
    } catch (e) {
      setError(errorMessage(e, tIdentity));
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setResending(true);
    try {
      start(channel, destination, await identityApi.requestOtp({ channel, destination }));
      setCode('');
      setError(null);
      toast.success(t('otp.resent'));
    } catch (e) {
      toast.error(errorMessage(e, tIdentity));
    } finally {
      setResending(false);
    }
  };

  const wait = secondsUntil(challenge.resendAvailableAt, now);
  const shown = channel === 'phone' ? formatIdPhone(destination) : destination;

  return (
    <Screen
      back="/sign-in"
      title={t('otp.title')}
      testID="verify-screen"
      footer={<Button label={t('otp.verify')} onPress={() => void verify()} loading={busy} fullWidth testID="verify-submit" />}
    >
      <View style={{ gap: spacing.lg }}>
        <Text variant="body" color="textMuted">
          {t('otp.sentTo', { destination: shown })}
        </Text>
        {challenge.devCode ? (
          <Card testID="verify-dev-code">
            <Text variant="caption" color="warning">
              {t('otp.devCode', { code: challenge.devCode })}
            </Text>
          </Card>
        ) : null}
        <TextField
          label={t('otp.codeLabel')}
          value={code}
          onChangeText={(text) => {
            const digits = text.replace(/\D/g, '').slice(0, 6);
            setCode(digits);
            if (digits.length === 6) void verify(digits);
          }}
          keyboardType="number-pad"
          inputMode="numeric"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          maxLength={6}
          autoFocus
          error={error}
          testID="verify-code"
        />
        <Button
          variant="ghost"
          label={wait > 0 ? t('otp.resendIn', { seconds: wait }) : t('otp.resend')}
          disabled={wait > 0}
          loading={resending}
          onPress={() => void resend()}
          testID="verify-resend"
        />
      </View>
    </Screen>
  );
}
