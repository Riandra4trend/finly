// Beranda widget: a circle invite saved during sign-in, friend requests and
// unread notifications. Renders nothing when there is nothing to show. Also
// keeps push registration and server invalidation hints active.
import { useT } from '@finly/i18n/react';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import { Button, Card, Divider, ListItem, Text, useTheme } from '@/ui';

import { useFriendRequests, useUnreadCount } from './api';
import { usePendingInvite } from './pendingInvite';
import { usePushNotifications } from './push';

export default function SocialHomeWidget() {
  const { t } = useT('social');
  const { spacing } = useTheme();
  const unread = useUnreadCount();
  const requests = useFriendRequests();
  const pending = usePendingInvite();
  usePushNotifications();

  useEffect(() => {
    void pending.hydrate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const unreadCount = unread.data?.unreadCount ?? 0;
  const incoming = requests.data?.incoming.length ?? 0;
  if (!pending.token && unreadCount === 0 && incoming === 0) return null;

  return (
    <View style={{ gap: spacing.md }} testID="social-home-widget">
      {pending.token ? (
        <Card title={t('widget.invite')} testID="social-widget-invite">
          <View style={{ gap: spacing.md }}>
            <Text variant="caption" color="textMuted">
              {t('widget.inviteBody')}
            </Text>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Button label={t('widget.openInvite')} size="sm" onPress={() => router.push(`/i/${pending.token}`)} testID="social-widget-open-invite" />
              <Button label={t('widget.dismiss')} size="sm" variant="ghost" onPress={() => void pending.clear()} />
            </View>
          </View>
        </Card>
      ) : null}
      {incoming > 0 || unreadCount > 0 ? (
        <Card padded={false}>
          {incoming > 0 ? (
            <ListItem title={t('widget.requests', { count: incoming })} left="person-add-outline" href="/friends" testID="social-widget-requests" />
          ) : null}
          {incoming > 0 && unreadCount > 0 ? <Divider inset={spacing.lg} /> : null}
          {unreadCount > 0 ? (
            <ListItem title={t('widget.notifications', { count: unreadCount })} left="notifications-outline" href="/notifications" testID="social-widget-notifications" />
          ) : null}
        </Card>
      ) : null}
    </View>
  );
}
