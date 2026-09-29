import type { OtpChannel } from '@finly/api-client';
import { useT } from '@finly/i18n/react';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { normalizeEmail, normalizeIdPhone } from '@/features/auth/destination';
import { useOtpFlow } from '@/features/auth/session';
import { auth } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { Button, Icon, Screen, SegmentedControl, Text, TextField, useTheme } from '@/ui';

export default function SignInScreen() {
  const { t } = useT('auth');
  const { colors, spacing } = useTheme();
  const flow = useOtpFlow();
  const [channel, setChannel] = useState<OtpChannel>(flow.channel);
  const [value, setValue] = useState(flow.destination);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const destination = channel === 'phone' ? normalizeIdPhone(value) : normalizeEmail(value);
    if (!destination) {
      setError(t(channel === 'phone' ? 'signIn.invalidPhone' : 'signIn.invalidEmail'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const challenge = await auth.requestOtp({ channel, destination });
      flow.start(channel, destination, challenge);
      router.push('/verify');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      testID="sign-in-screen"
      footer={
        <Button label={t('signIn.sendCode')} onPress={() => void submit()} loading={busy} fullWidth testID="sign-in-submit" />
      }
    >
      <View style={{ gap: spacing.xl, paddingTop: spacing.xxl }}>
        <View style={{ gap: spacing.sm }}>
          <View
            style={{
              width: 56,
              height: 56,
              borderRadius: 16,
              backgroundColor: colors.primary,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="wallet" size={30} color="onPrimary" />
          </View>
          <Text variant="title" accessibilityRole="header">
            {t('signIn.title')}
          </Text>
          <Text variant="body" color="textMuted">
            {t('signIn.subtitle')}
          </Text>
        </View>
        <SegmentedControl<OtpChannel>
          value={channel}
          onChange={(next) => {
            setChannel(next);
            setValue('');
            setError(null);
          }}
          options={[
            { value: 'phone', label: t('signIn.channelPhone'), testID: 'sign-in-channel-phone' },
            { value: 'email', label: t('signIn.channelEmail'), testID: 'sign-in-channel-email' },
          ]}
        />
        {channel === 'phone' ? (
          <TextField
            key="phone"
            label={t('signIn.phoneLabel')}
            placeholder={t('signIn.phonePlaceholder')}
            hint={t('signIn.phoneHint')}
            value={value}
            onChangeText={setValue}
            keyboardType="phone-pad"
            inputMode="tel"
            autoComplete="tel"
            textContentType="telephoneNumber"
            onSubmitEditing={() => void submit()}
            error={error}
            testID="sign-in-phone"
          />
        ) : (
          <TextField
            key="email"
            label={t('signIn.emailLabel')}
            placeholder={t('signIn.emailPlaceholder')}
            value={value}
            onChangeText={setValue}
            keyboardType="email-address"
            inputMode="email"
            autoComplete="email"
            textContentType="emailAddress"
            autoCapitalize="none"
            autoCorrect={false}
            onSubmitEditing={() => void submit()}
            error={error}
            testID="sign-in-email"
          />
        )}
        <Text variant="small" color="textSubtle">
          {t('signIn.terms')}
        </Text>
      </View>
    </Screen>
  );
}
