// Capture setup hub (F9 step 6): the channels this platform offers, with the
// plain iOS/web explanation that notifications cannot be read there (SPEC
// 3.1, 3.4). Reached from onboarding and from Akun.
import { useT } from '@finly/i18n/react';
import { router } from 'expo-router';
import { Platform, View } from 'react-native';

import { nativeCaptureAvailable, useAndroidCapture, useAndroidCaptureSync } from '@/features/capture-setup/androidCapture';
import { useCaptureConsents } from '@/features/capture-setup/api';
import { Badge, Card, Divider, ListItem, Screen, Text, useTheme } from '@/ui';

function AndroidCard() {
  const { t } = useT('capture-setup');
  const status = useAndroidCapture((s) => s.status);
  const consents = useCaptureConsents();
  useAndroidCaptureSync();
  const consented = (consents.data?.items ?? []).some((c) => c.purpose === 'notification_capture');

  if (!nativeCaptureAvailable) {
    return (
      <Card title={t('hub.androidTitle')} testID="capture-hub-android">
        <Text variant="caption" color="textMuted">
          {t('hub.androidUnavailable')}
        </Text>
      </Card>
    );
  }
  const badge = status?.lowRamUnsupported ? (
    <Badge label={t('hub.statusUnsupported')} tone="neutral" />
  ) : status?.enabled && consented && status.accessGranted && status.listenerConnected ? (
    <Badge label={t('hub.statusOn')} tone="positive" />
  ) : status?.enabled && consented ? (
    <Badge label={t('hub.statusAttention')} tone="warning" />
  ) : (
    <Badge label={t('hub.statusOff')} tone="neutral" />
  );
  return (
    <Card padded={false} testID="capture-hub-android">
      <ListItem
        title={t('hub.androidTitle')}
        subtitle={t('hub.androidBody')}
        left="notifications-outline"
        right={badge}
        href="/capture/setup/android"
        chevron
        testID="capture-hub-android-open"
      />
    </Card>
  );
}

export default function CaptureSetupScreen() {
  const { t } = useT('capture-setup');
  const { spacing } = useTheme();
  return (
    <Screen title={t('hub.title')} back="/akun" testID="capture-setup-screen">
      <Text variant="body" color="textMuted">
        {t('hub.intro')}
      </Text>

      {Platform.OS === 'android' ? <AndroidCard /> : null}
      {Platform.OS === 'ios' ? (
        <Card title={t('hub.iosTitle')} testID="capture-hub-ios">
          <Text variant="body">{t('hub.iosBody')}</Text>
          <Text variant="caption" color="textMuted">
            {t('hub.iosLater')}
          </Text>
        </Card>
      ) : null}
      {Platform.OS === 'web' ? (
        <Card title={t('hub.webTitle')} testID="capture-hub-web">
          <Text variant="body">{t('hub.webBody')}</Text>
        </Card>
      ) : null}

      <Card padded={false}>
        <ListItem title={t('hub.emailTitle')} subtitle={t('hub.emailBody')} left="mail-outline" href="/capture/setup/email" chevron testID="capture-hub-email" />
        <Divider inset={spacing.lg} />
        <ListItem title={t('hub.shotTitle')} subtitle={t('hub.shotBody')} left="image-outline" href="/capture/setup/screenshot" chevron testID="capture-hub-screenshot" />
        <Divider inset={spacing.lg} />
        <ListItem title={t('hub.importTitle')} subtitle={t('hub.importBody')} left="document-text-outline" href="/imports" chevron testID="capture-hub-imports" />
      </Card>

      <View>
        <Card padded={false}>
          <ListItem title={t('hub.reviewTitle')} left="file-tray-full-outline" onPress={() => router.push('/review')} chevron testID="capture-hub-review" />
          <Divider inset={spacing.lg} />
          <ListItem title={t('hub.transparencyTitle')} left="eye-outline" onPress={() => router.push('/capture/transparency')} chevron testID="capture-hub-transparency" />
        </Card>
      </View>
    </Screen>
  );
}
