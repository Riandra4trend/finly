// Change the phone number or email (F9): step-up, a code to the new
// destination, then the switch; the old contact is told and payment-method
// changes and data export are locked for 24 hours.
import type { OtpChannel, OtpRequestResult } from '@finly/api-client';
import { useT } from '@finly/i18n/react';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { formatIdPhone, normalizeEmail, normalizeIdPhone } from '@/features/auth/destination';
import { identityApi, identityKeys, refreshMe } from '@/features/identity/api';
import { formatDateTime } from '@/features/identity/format';
import { StepUpCancelled, useStepUp } from '@/features/identity/useStepUp';
import { errorMessage } from '@/lib/errors';
import { queryClient } from '@/lib/queryClient';
import { useAuthStore } from '@/stores/auth';
import { useUiStore } from '@/stores/ui';
import { Button, Card, Screen, SegmentedControl, Text, TextField, toast, useTheme } from '@/ui';

export default function ContactChangeScreen() {
  const { t } = useT('identity');
  const { spacing } = useTheme();
  const locale = useUiStore((s) => s.locale);
  const user = useAuthStore((s) => s.user);
  const { withStepUp } = useStepUp();
  const [channel, setChannel] = useState<OtpChannel>('phone');
  const [value, setValue] = useState('');
  const [challenge, setChallenge] = useState<(OtpRequestResult & { destination: string }) | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const currentPhone = typeof user?.phone === 'string' ? user.phone : null;
  const currentEmail = typeof user?.email === 'string' ? user.email : null;
  const current = channel === 'phone' ? (currentPhone ? formatIdPhone(currentPhone) : null) : currentEmail;

  const send = async () => {
    const destination = channel === 'phone' ? normalizeIdPhone(value) : normalizeEmail(value);
    if (!destination) {
      setError(t(channel === 'phone' ? 'auth:signIn.invalidPhone' : 'auth:signIn.invalidEmail'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await withStepUp((token) => identityApi.startContactChange({ channel, destination }, token));
      setChallenge({ ...result, destination });
      setCode('');
    } catch (e) {
      if (!(e instanceof StepUpCancelled)) setError(errorMessage(e, t));
    } finally {
      setBusy(false);
    }
  };

  const verify = async (entered = code) => {
    if (!challenge || !/^\d{6}$/.test(entered)) return;
    setBusy(true);
    setError(null);
    try {
      const result = await identityApi.verifyContactChange(challenge.requestId, entered);
      await refreshMe();
      void queryClient.invalidateQueries({ queryKey: identityKeys.lock });
      void queryClient.invalidateQueries({ queryKey: identityKeys.identities });
      toast.success(
        `${result.channel === 'phone' ? t('contact.donePhone') : t('contact.doneEmail')} ${t('contact.lockedUntil', { time: formatDateTime(result.lockedUntil, locale) })}`,
      );
      if (router.canGoBack()) router.back();
      else router.replace('/security');
    } catch (e) {
      setError(errorMessage(e, t));
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  if (challenge) {
    const shown = channel === 'phone' ? formatIdPhone(challenge.destination) : challenge.destination;
    return (
      <Screen
        title={t('contact.title')}
        back="/security"
        testID="contact-verify-screen"
        footer={<Button label={t('contact.verify')} onPress={() => void verify()} loading={busy} fullWidth testID="contact-verify" />}
      >
        <Text variant="body" color="textMuted">
          {t('contact.sentTo', { destination: shown })}
        </Text>
        {challenge.devCode ? (
          <Card testID="contact-dev-code">
            <Text variant="caption" color="warning">
              {t('contact.devCode', { code: challenge.devCode })}
            </Text>
          </Card>
        ) : null}
        <TextField
          label={t('contact.code')}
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
          testID="contact-code"
        />
      </Screen>
    );
  }

  return (
    <Screen
      title={t('contact.title')}
      back="/security"
      testID="contact-screen"
      footer={<Button label={t('contact.send')} onPress={() => void send()} loading={busy} fullWidth testID="contact-send" />}
    >
      <Text variant="body" color="textMuted">
        {t('contact.body')}
      </Text>
      <SegmentedControl<OtpChannel>
        value={channel}
        onChange={(next) => {
          setChannel(next);
          setValue('');
          setError(null);
        }}
        options={[
          { value: 'phone', label: t('profile.phone'), testID: 'contact-channel-phone' },
          { value: 'email', label: t('profile.email'), testID: 'contact-channel-email' },
        ]}
      />
      <View style={{ gap: spacing.xs }}>
        <Text variant="caption" color="textMuted">
          {t('contact.current', { value: current ?? t('profile.none') })}
        </Text>
        <TextField
          key={channel}
          label={channel === 'phone' ? t('profile.phone') : t('profile.email')}
          placeholder={channel === 'phone' ? t('auth:signIn.phonePlaceholder') : t('auth:signIn.emailPlaceholder')}
          value={value}
          onChangeText={setValue}
          keyboardType={channel === 'phone' ? 'phone-pad' : 'email-address'}
          inputMode={channel === 'phone' ? 'tel' : 'email'}
          autoCapitalize="none"
          autoCorrect={false}
          error={error}
          testID="contact-destination"
        />
      </View>
    </Screen>
  );
}
