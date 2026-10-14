// Circle tab (F7 + F2): the user's circles, friends and requests, and the
// notification bell.
import type { CircleSummary } from '@finly/validation';
import { useT } from '@finly/i18n/react';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useCircles, useFriendRequests, useFriends } from '@/features/social/api';
import { CircleAvatar } from '@/features/social/components';
import { NotificationBell } from '@/features/social/NotificationBell';
import { Badge, Button, Card, Divider, EmptyState, IconButton, ListItem, QueryState, Screen, SectionHeader, useTheme } from '@/ui';

function CircleRows({ items }: { items: CircleSummary[] }) {
  const { t } = useT('social');
  const { spacing } = useTheme();
  return (
    <Card padded={false}>
      {items.map((c, i) => (
        <View key={c.id}>
          {i > 0 ? <Divider inset={spacing.lg + 44 + spacing.md} /> : null}
          <ListItem
            title={c.name}
            subtitle={`${t('circleList.members', { count: c.memberCount })} · ${t(`types.${c.type}`)}`}
            left={<CircleAvatar emoji={c.emoji} photoUrl={c.photoUrl} type={c.type} />}
            right={c.myRole !== 'member' ? <Badge label={t(`roles.${c.myRole}`)} tone={c.myRole === 'owner' ? 'primary' : 'info'} /> : undefined}
            href={`/circles/${c.id}`}
            testID={`circle-row-${c.id}`}
          />
        </View>
      ))}
    </Card>
  );
}

export default function CircleScreen() {
  const { t } = useT('social');
  const { spacing } = useTheme();
  const queryClient = useQueryClient();
  const [showArchived, setShowArchived] = useState(false);
  const circles = useCircles(showArchived);
  const friends = useFriends();
  const requests = useFriendRequests();
  const incoming = requests.data?.incoming.length ?? 0;

  return (
    <Screen
      title={t('circleList.title')}
      edges={['top']}
      width="content"
      testID="circle-screen"
      onRefresh={() => queryClient.invalidateQueries()}
      headerRight={
        <>
          <IconButton icon="person-add-outline" accessibilityLabel={t('circleList.addFriend')} onPress={() => router.push('/friends/add')} testID="circle-add-friend" />
          <NotificationBell />
        </>
      }
    >
      <Card padded={false}>
        <ListItem
          title={t('circleList.friends')}
          subtitle={friends.data ? t('circleList.friendsSubtitle', { count: friends.data.items.length }) : undefined}
          left="people-outline"
          right={incoming > 0 ? <Badge label={t('circleList.requests', { count: incoming })} tone="warning" testID="friend-requests-badge" /> : undefined}
          href="/friends"
          testID="circle-friends"
        />
      </Card>

      <SectionHeader title={t('circleList.mine')} />
      <QueryState query={circles}>
        {(data) => {
          const active = data.items.filter((c) => !c.isArchived);
          const archived = data.items.filter((c) => c.isArchived);
          return (
            <View style={{ gap: spacing.md }}>
              {active.length > 0 ? (
                <CircleRows items={active} />
              ) : (
                <EmptyState icon="people-outline" title={t('common:states.empty')} body={t('circleList.empty')} testID="circle-empty" />
              )}
              {showArchived && archived.length > 0 ? (
                <>
                  <SectionHeader title={t('circleList.archived')} />
                  <CircleRows items={archived} />
                </>
              ) : null}
            </View>
          );
        }}
      </QueryState>

      <View style={{ gap: spacing.sm }}>
        <Button label={t('circleList.create')} icon="add" onPress={() => router.push('/circles/new')} fullWidth testID="circle-create" />
        <Button label={t('circleList.join')} icon="link-outline" variant="secondary" onPress={() => router.push('/circles/join')} fullWidth testID="circle-join" />
        <Button
          label={showArchived ? t('circleList.hideArchived') : t('circleList.showArchived')}
          variant="ghost"
          size="sm"
          onPress={() => setShowArchived((v) => !v)}
          testID="circle-toggle-archived"
        />
      </View>
    </Screen>
  );
}
