// Circle tab "Aktivitas": the circle feed (bills, settlements, members,
// settings), newest first, updated live through the circle room.
import type { CircleActivityItem } from '@finly/validation';
import type { TFunction } from '@finly/i18n';
import { useT } from '@finly/i18n/react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { View } from 'react-native';

import type { CircleTabProps } from '@/registry/circleTabs';
import { Amount, Button, Card, Divider, EmptyState, ErrorState, ListItem, LoadingState, useTheme } from '@/ui';

import { socialApi, socialKeys } from './api';
import { formatDateTime, UserAvatar } from './components';
import { notificationRoute } from './NotificationBell';

const KNOWN_PREFIXES = new Set(['bill', 'obligation', 'settlement', 'payment_method']);

export function activityText(item: CircleActivityItem, t: TFunction): string {
  const actor = item.actor?.displayName ?? t('activity.someone');
  const subject = item.subject?.displayName ?? t('activity.someone');
  const role = typeof item.data.role === 'string' ? t(`roles.${item.data.role}`) : '';
  const known = t(`activity.types.${item.type.replace(/\./g, '_')}`, { actor, subject, role, defaultValue: '' });
  if (known) return known;
  const prefix = item.type.split('.')[0] ?? '';
  const base = t(`activity.prefix.${KNOWN_PREFIXES.has(prefix) ? prefix : 'other'}`, { actor });
  const title = [item.data.title, item.data.billTitle, item.data.name].find((v): v is string => typeof v === 'string' && v.length > 0);
  return title ? `${base}: ${title}` : base;
}

function activityRoute(item: CircleActivityItem): string | null {
  const route = notificationRoute(item.data);
  // Member events point at the member, which the Anggota tab already shows.
  return route && !route.startsWith('/circles/') ? route : null;
}

export default function ActivityTab({ circleId }: CircleTabProps) {
  const { t, locale } = useT('social');
  const { spacing } = useTheme();
  const feed = useInfiniteQuery({
    queryKey: socialKeys.activity(circleId),
    queryFn: ({ pageParam }) => socialApi.activity(circleId, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });

  if (feed.isPending) return <LoadingState />;
  if (feed.isError) return <ErrorState error={feed.error} onRetry={() => void feed.refetch()} />;
  const items = feed.data.pages.flatMap((p) => p.items);
  if (items.length === 0) return <EmptyState icon="pulse-outline" title={t('activity.empty')} testID="circle-activity-empty" />;

  return (
    <View style={{ gap: spacing.md }} testID="circle-activity">
      <Card padded={false}>
        {items.map((item, i) => {
          const route = activityRoute(item);
          const amount = typeof item.data.amountMinor === 'number' ? item.data.amountMinor : null;
          return (
            <View key={item.id}>
              {i > 0 ? <Divider inset={spacing.lg} /> : null}
              <ListItem
                title={activityText(item, t)}
                subtitle={formatDateTime(item.createdAt, locale)}
                left={item.actor ? <UserAvatar user={item.actor} size={32} /> : 'sparkles-outline'}
                right={amount !== null ? <Amount value={amount} variant="label" /> : undefined}
                onPress={route ? () => router.push(route as '/circle') : undefined}
                testID={`activity-${item.type}`}
              />
            </View>
          );
        })}
      </Card>
      {feed.hasNextPage ? (
        <Button label={t('activity.loadMore')} variant="secondary" loading={feed.isFetchingNextPage} onPress={() => void feed.fetchNextPage()} />
      ) : null}
    </View>
  );
}
