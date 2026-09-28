// Akun: "Sumber pencatatan" (capture channels): setup hub, email forwarding,
// screenshot or text, and statement import.
import { useT } from '@finly/i18n/react';
import { View } from 'react-native';

import { Card, Divider, ListItem, SectionHeader, useTheme } from '@/ui';

export default function CaptureSetupSettingsSection() {
  const { t } = useT('capture-setup');
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      <SectionHeader title={t('settings.title')} />
      <Card padded={false}>
        <ListItem title={t('settings.setup')} left="flash-outline" href="/capture/setup" testID="settings-capture-setup" />
        <Divider inset={spacing.lg} />
        <ListItem title={t('settings.email')} left="mail-outline" href="/capture/setup/email" testID="settings-capture-email" />
        <Divider inset={spacing.lg} />
        <ListItem title={t('settings.shot')} left="image-outline" href="/capture/setup/screenshot" testID="settings-capture-screenshot" />
        <Divider inset={spacing.lg} />
        <ListItem title={t('settings.imports')} left="document-text-outline" href="/imports" testID="settings-capture-imports" />
      </Card>
    </View>
  );
}
