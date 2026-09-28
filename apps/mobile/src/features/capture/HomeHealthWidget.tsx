// Beranda: capture health warnings (F1 acceptance: revoked Notification
// Access or a dead listener shows a warning the next time the app opens),
// plus paused channels. Hidden when everything is fine.
import { useT } from '@finly/i18n/react';
import type { CaptureChannel } from '@finly/validation';
import { router } from 'expo-router';
import { Platform, View } from 'react-native';

import { formatDateTime } from '@/features/money/format';
import { useAuthStore } from '@/stores/auth';
import { Button, Card, Icon, Text, useTheme } from '@/ui';

import { useCaptureChannels } from './api';

/** Channels a user on this platform would notice as paused. */
const RELEVANT: ReadonlySet<CaptureChannel> = new Set(
  Platform.OS === 'android' ? ['android_notification', 'android_share', 'email'] : Platform.OS === 'ios' ? ['ios_share', 'shortcut', 'email'] : ['web_upload', 'email', 'android_notification'],
);

export default function HomeHealthWidget() {
  const { t, locale } = useT('capture');
  const { spacing } = useTheme();
  const tz = useAuthStore((s) => s.user?.timezone);
  const query = useCaptureChannels();
  const data = query.data;
  if (!data) return null;

  const warnings: string[] = [];
  const paused = data.channels.filter((c) => c.paused && RELEVANT.has(c.channel));
  if (paused.length) warnings.push(t('widget.healthPaused', { channels: paused.map((c) => t(`channel.${c.channel}`)).join(', ') }));
  const listener = data.channels.find((c) => c.channel === 'android_notification');
  if (listener?.health && !listener.paused) {
    if (!listener.health.permissionGranted) warnings.push(t('widget.healthPermission'));
    else if (!listener.health.listenerConnected) warnings.push(t('widget.healthDisconnected', { when: formatDateTime(listener.health.reportedAt, tz, locale) }));
  }
  if (warnings.length === 0) return null;

  return (
    <Card title={t('widget.healthTitle')} testID="capture-health-widget">
      {warnings.map((w) => (
        <View key={w} style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' }}>
          <Icon name="warning-outline" size={18} color="warning" />
          <Text variant="caption" style={{ flex: 1 }} accessibilityRole="alert">
            {w}
          </Text>
        </View>
      ))}
      <Button label={t('widget.healthOpen')} size="sm" variant="secondary" onPress={() => router.push('/capture/transparency')} testID="capture-health-open" />
    </Card>
  );
}
