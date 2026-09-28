// Akun → "Teman dan notifikasi": friends, my QR code, blocked users, privacy
// and the notification center.
import { useT } from '@finly/i18n/react';
import { View } from 'react-native';

import { Badge, Card, Divider, ListItem, SectionHeader, useTheme } from '@/ui';

import { useFriendRequests, useUnreadCount } from './api';

export default function SocialSettingsSection() {
  const { t } = useT('social');
  const { spacing } = useTheme();
  const requests = useFriendRequests();
  const unread = useUnreadCount();
  const incoming = requests.data?.incoming.length ?? 0;
  const unreadCount = unread.data?.unreadCount ?? 0;
  return (
    <View style={{ gap: spacing.sm }}>
      <SectionHeader title={t('settingsSection.title')} />
      <Card padded={false}>
        <ListItem
          title={t('settingsSection.friends')}
          subtitle={t('settingsSection.friendsHint')}
          left="people-outline"
          right={incoming > 0 ? <Badge label={String(incoming)} tone="warning" /> : undefined}
          href="/friends"
          testID="settings-social-friends"
        />
        <Divider inset={spacing.lg} />
        <ListItem title={t('settingsSection.qr')} left="qr-code-outline" href="/friends/qr" testID="settings-social-qr" />
        <Divider inset={spacing.lg} />
        <ListItem title={t('settingsSection.privacy')} left="shield-checkmark-outline" href="/friends/privacy" testID="settings-social-privacy" />
        <Divider inset={spacing.lg} />
        <ListItem title={t('settingsSection.blocked')} left="ban-outline" href="/friends/blocked" testID="settings-social-blocked" />
        <Divider inset={spacing.lg} />
        <ListItem
          title={t('settingsSection.notifications')}
          left="notifications-outline"
          right={unreadCount > 0 ? <Badge label={String(unreadCount)} tone="primary" /> : undefined}
          href="/notifications"
          testID="settings-social-notifications"
        />
      </Card>
    </View>
  );
}
