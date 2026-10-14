// Notification center: list (newest first), unread state, mark read, tap to
// open the linked screen, push opt-in (native) and per-type preferences.
import type { NotificationItem } from '@finly/validation';
import { useT } from '@finly/i18n/react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { ReviewInboxCard } from '@/features/capture/ReviewInboxCard';
import { errorMessage } from '@/lib/errors';
import { socialApi, socialKeys, useUnreadCount } from '@/features/social/api';
import { formatDateTime } from '@/features/social/components';
import { notificationRoute } from '@/features/social/NotificationBell';
import { enablePush, PUSH_SUPPORTED, pushState, usePushNotifications, type PushState } from '@/features/social/push';
import { Button, Card, Divider, EmptyState, ErrorState, Icon, IconButton, ListItem, LoadingState, Screen, SectionHeader, SwitchRow, Text, toast, useTheme } from '@/ui';

const CATEGORIES = ['friend', 'circle', 'bill', 'obligation', 'reminder'] as const;

function PushCard() {
  const { t } = useT('social');
  const { spacing } = useTheme();
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void pushState().then(setState);
  }, []);
  if (!PUSH_SUPPORTED) {
    return (
      <Card>
        <Text variant="caption" color="textMuted" testID="push-web-hint">
          {t('notifications.pushWeb')}
        </Text>
      </Card>
    );
  }
  const enable = async () => {
    setBusy(true);
    const next = await enablePush(true).catch(() => 'unavailable' as const);
    setBusy(false);
    setState(next);
    if (next === 'granted') toast.success(t('notifications.pushEnabled'));
    else if (next === 'denied') toast.error(t('notifications.pushDenied'));
    else if (next === 'unavailable') toast.error(t('notifications.pushUnavailable'));
  };
  return (
    <Card title={t('notifications.pushTitle')}>
      <View style={{ gap: spacing.md }}>
        <Text variant="caption" color="textMuted">
          {t('notifications.pushBody')}
        </Text>
        {state === 'granted' ? (
          <Text variant="caption" color="positive">
            {t('notifications.pushEnabled')}
          </Text>
        ) : state === 'denied' ? (
          <Text variant="caption" color="warning">
            {t('notifications.pushDenied')}
          </Text>
        ) : (
          <Button label={t('notifications.pushEnable')} icon="notifications-outline" loading={busy} onPress={() => void enable()} testID="push-enable" />
        )}
      </View>
    </Card>
  );
}

function Preferences() {
  const { t } = useT('social');
  const { spacing } = useTheme();
  const queryClient = useQueryClient();
  const prefs = useQuery({ queryKey: socialKeys.preferences, queryFn: socialApi.preferences });
  const byCategory = new Map((prefs.data?.items ?? []).map((p) => [p.category, p]));
  const set = async (category: string, patch: { inApp?: boolean; push?: boolean }) => {
    const current = byCategory.get(category) ?? { category, inApp: true, push: true };
    const next = { ...current, ...patch };
    queryClient.setQueryData(socialKeys.preferences, { items: [...(prefs.data?.items ?? []).filter((p) => p.category !== category), next] });
    try {
      await socialApi.setPreference(next);
    } catch (e) {
      toast.error(errorMessage(e, t));
      void prefs.refetch();
    }
  };
  if (!prefs.data) return null;
  return (
    <>
      <SectionHeader title={t('notifications.preferences')} />
      <Card padded={false}>
        {CATEGORIES.map((category, i) => {
          const p = byCategory.get(category) ?? { category, inApp: true, push: true };
          return (
            <View key={category}>
              {i > 0 ? <Divider inset={spacing.lg} /> : null}
              <SwitchRow
                label={t(`notifications.categories.${category}`)}
                hint={t('notifications.inApp')}
                value={p.inApp}
                onValueChange={(v) => void set(category, { inApp: v })}
                testID={`pref-${category}-inapp`}
              />
              {PUSH_SUPPORTED ? (
                <SwitchRow label={`${t(`notifications.categories.${category}`)} · ${t('notifications.push')}`} value={p.push} onValueChange={(v) => void set(category, { push: v })} />
              ) : null}
            </View>
          );
        })}
      </Card>
    </>
  );
}

export default function NotificationsScreen() {
  const { t, locale } = useT('social');
  const { colors, spacing } = useTheme();
  const queryClient = useQueryClient();
  useUnreadCount();
  usePushNotifications();
  const list = useInfiniteQuery({
    queryKey: [...socialKeys.notifications, 'list'],
    queryFn: ({ pageParam }) => socialApi.notifications(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: socialKeys.notifications });

  const open = async (item: NotificationItem) => {
    if (!item.readAt) {
      try {
        await socialApi.markRead(item.id);
      } catch {
        // Opening still works; the badge catches up on the next refetch.
      }
      void refresh();
    }
    const route = notificationRoute(item.data);
    if (route) router.push(route as '/notifications');
  };

  const markAll = async () => {
    try {
      await socialApi.markAllRead();
      toast.success(t('notifications.markedAll'));
      void refresh();
    } catch (e) {
      toast.error(errorMessage(e, t));
    }
  };

  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  const unread = list.data?.pages[0]?.unreadCount ?? 0;

  return (
    <Screen
      title={t('notifications.title')}
      back="/beranda"
      testID="notifications-screen"
      onRefresh={refresh}
      headerRight={unread > 0 ? <IconButton icon="checkmark-done-outline" accessibilityLabel={t('notifications.markAll')} onPress={() => void markAll()} testID="notifications-mark-all" /> : undefined}
    >
      <ReviewInboxCard />
      {list.isPending ? <LoadingState /> : null}
      {list.isError ? <ErrorState error={list.error} onRetry={() => void list.refetch()} /> : null}
      {list.data && items.length === 0 ? <EmptyState icon="notifications-outline" title={t('notifications.empty')} testID="notifications-empty" /> : null}
      {items.length > 0 ? (
        <Card padded={false} testID="notifications-list">
          {items.map((item, i) => (
            <View key={item.id} style={item.readAt ? undefined : { backgroundColor: colors.primarySoft }}>
              {i > 0 ? <Divider /> : null}
              <ListItem
                title={item.title}
                subtitle={`${item.body ? `${item.body}\n` : ''}${formatDateTime(item.createdAt, locale)}`}
                left={item.readAt ? 'notifications-outline' : 'notifications'}
                right={item.readAt ? undefined : <Icon name="ellipse" size={10} color="primary" />}
                onPress={() => void open(item)}
                testID={`notification-${item.type}`}
              />
            </View>
          ))}
        </Card>
      ) : null}
      {list.hasNextPage ? (
        <Button label={t('notifications.loadMore')} variant="secondary" loading={list.isFetchingNextPage} onPress={() => void list.fetchNextPage()} />
      ) : null}
      <View style={{ gap: spacing.md }}>
        <PushCard />
        <Preferences />
      </View>
    </Screen>
  );
}
