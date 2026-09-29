// Akun: "Pencatatan otomatis" (Review Inbox, Yang kami baca, rules, and the
// dev-only notification simulator).
import { useT } from '@finly/i18n/react';
import { Platform, View } from 'react-native';

import { Badge, Card, Divider, ListItem, SectionHeader, useTheme } from '@/ui';

import { useReviewSummary } from './api';

const SHOW_SIMULATOR = __DEV__ || Platform.OS === 'web';

export default function CaptureSettingsSection() {
  const { t } = useT('capture');
  const { spacing } = useTheme();
  const summary = useReviewSummary();
  const pending = summary.data?.pendingCount ?? 0;
  return (
    <View style={{ gap: spacing.sm }}>
      <SectionHeader title={t('settings.title')} />
      <Card padded={false}>
        <ListItem
          title={t('settings.review')}
          left="file-tray-full-outline"
          href="/review"
          right={pending ? <Badge label={String(pending)} tone="primary" /> : undefined}
          testID="settings-capture-review"
        />
        <Divider inset={spacing.lg} />
        <ListItem title={t('settings.transparency')} left="eye-outline" href="/capture/transparency" testID="settings-capture-transparency" />
        <Divider inset={spacing.lg} />
        <ListItem title={t('settings.rules')} left="options-outline" href="/capture/transparency/rules" testID="settings-capture-rules" />
        {SHOW_SIMULATOR ? (
          <>
            <Divider inset={spacing.lg} />
            <ListItem title={t('settings.simulate')} left="flask-outline" href="/capture/simulate" testID="settings-capture-simulate" />
          </>
        ) : null}
      </Card>
    </View>
  );
}
