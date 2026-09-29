// Circle home: header (photo or emoji, name, members, invite) plus the tabs
// registered in registry/circleTabs.ts, with the circle:<id> realtime room
// joined while open. Streams add tabs through the registry, not here.
import { useT } from '@finly/i18n/react';
import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useCircle, useCircleRealtime } from '@/features/social/api';
import { CircleAvatar, ScrollTabs } from '@/features/social/components';
import { isApiError } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { useRoom } from '@/lib/socket';
import { circleTabs } from '@/registry/circleTabs';
import { RegistrySlot, sortByOrder } from '@/registry/Slot';
import { Badge, Card, EmptyState, ErrorState, IconButton, Screen, Text, useTheme } from '@/ui';

export default function CircleHome() {
  const { t } = useT('shell');
  const { t: ts } = useT('social');
  const { spacing } = useTheme();
  const { id, tab } = useLocalSearchParams<{ id: string; tab?: string }>();
  const tabs = sortByOrder(circleTabs);
  const [active, setActive] = useState(tab && tabs.some((x) => x.id === tab) ? tab : tabs[0]?.id);
  useRoom('circle', id);
  useCircleRealtime(id ?? '');
  const queryClient = useQueryClient();
  const circle = useCircle(id);
  const data = circle.data;
  const isAdmin = data?.myRole === 'owner' || data?.myRole === 'admin';

  const current = tabs.find((x) => x.id === active);
  if (circle.isError) {
    return (
      <Screen back="/circle" title={t('circleHome.title')} testID="circle-home">
        {isApiError(circle.error) && circle.error.status === 404 ? (
          <EmptyState icon="people-outline" title={errorMessage(circle.error, ts)} testID="circle-home-not-found" />
        ) : (
          <ErrorState error={circle.error} onRetry={() => void circle.refetch()} />
        )}
      </Screen>
    );
  }
  return (
    <Screen
      back="/circle"
      title={data?.name ?? t('circleHome.title')}
      subtitle={data ? `${ts('home.members', { count: data.memberCount })} · ${ts(`types.${data.type}`)}` : undefined}
      testID="circle-home"
      onRefresh={() => queryClient.invalidateQueries()}
      headerRight={
        data && isAdmin && !data.isArchived ? (
          <IconButton icon="person-add-outline" accessibilityLabel={ts('home.invite')} onPress={() => router.push(`/circles/${data.id}/invite`)} testID="circle-invite" />
        ) : undefined
      }
    >
      {data ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <CircleAvatar emoji={data.emoji} photoUrl={data.photoUrl} type={data.type} size={52} />
          <View style={{ flex: 1, gap: spacing.xs, alignItems: 'flex-start' }}>
            <Text variant="subheading" numberOfLines={2} testID="circle-home-name">
              {data.name}
            </Text>
            <Badge label={ts(`roles.${data.myRole}`)} tone={data.myRole === 'member' ? 'neutral' : 'primary'} />
          </View>
        </View>
      ) : null}
      {data?.isArchived ? (
        <Card>
          <Text variant="caption" color="warning" testID="circle-archived-banner">
            {ts('home.archivedBanner')}
          </Text>
        </Card>
      ) : null}
      {data && isAdmin && data.pendingCount > 0 ? (
        <Pressable accessibilityRole="button" onPress={() => setActive('social.members')}>
          <Card>
            <Text variant="caption" color="info">
              {ts('home.pendingBanner', { count: data.pendingCount })}
            </Text>
          </Card>
        </Pressable>
      ) : null}
      {tabs.length > 1 ? (
        <ScrollTabs value={active ?? ''} onChange={setActive} options={tabs.map((x) => ({ value: x.id, label: t(x.titleKey), testID: `circle-tab-${x.id}` }))} />
      ) : null}
      {current && id ? (
        <RegistrySlot key={current.id} entries={[current]} props={{ circleId: id }} />
      ) : (
        <EmptyState icon="people-outline" title={t('circleHome.noTabs')} />
      )}
    </Screen>
  );
}
