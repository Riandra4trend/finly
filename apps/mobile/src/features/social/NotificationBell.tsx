// Bell with the unread badge; opens the notification center.
import { useT } from '@finly/i18n/react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, Text, useTheme } from '@/ui';

import { useUnreadCount } from './api';

/** Where a notification leads: data.route, else a known id in data. */
export function notificationRoute(data: Record<string, unknown>): string | null {
  const route = data.route;
  if (typeof route === 'string' && route.startsWith('/') && !route.startsWith('//')) return route;
  const id = (key: string) => (typeof data[key] === 'string' ? encodeURIComponent(data[key] as string) : null);
  if (id('obligationId')) return `/settle/${id('obligationId')}`;
  if (id('billId')) return `/bills/${id('billId')}`;
  if (id('circleId')) return `/circles/${id('circleId')}`;
  if (id('userId')) return `/friends/${id('userId')}`;
  return null;
}

export function NotificationBell() {
  const { t } = useT('social');
  const { colors } = useTheme();
  const unread = useUnreadCount();
  const count = unread.data?.unreadCount ?? 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={count > 0 ? t('circleList.notificationsUnread', { count }) : t('circleList.notifications')}
      onPress={() => router.push('/notifications')}
      hitSlop={6}
      testID="notifications-bell"
      style={styles.button}
    >
      <Icon name={count > 0 ? 'notifications' : 'notifications-outline'} size={24} />
      {count > 0 ? (
        <View style={[styles.badge, { backgroundColor: colors.negative, borderColor: colors.background }]} testID="notifications-badge">
          <Text variant="small" weight="700" style={{ color: colors.onPrimary, lineHeight: 14 }}>
            {count > 99 ? '99+' : String(count)}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: 4,
    right: 2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
