// Friends (F2): pending requests (accept, decline, cancel) and the friends list.
import { useT } from '@finly/i18n/react';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { errorMessage } from '@/lib/errors';
import { invalidateSocial, socialApi, useFriendRequests, useFriends } from '@/features/social/api';
import { handle, UserAvatar } from '@/features/social/components';
import { Button, Card, Divider, EmptyState, IconButton, ListItem, QueryState, Screen, SectionHeader, TextField, toast, useTheme } from '@/ui';

export default function FriendsScreen() {
  const { t } = useT('social');
  const { spacing } = useTheme();
  const queryClient = useQueryClient();
  const friends = useFriends();
  const requests = useFriendRequests();
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const act = async (id: string, action: () => Promise<unknown>, message: string) => {
    setBusy(id);
    try {
      await action();
      toast.success(message);
      invalidateSocial(queryClient);
    } catch (e) {
      toast.error(errorMessage(e, t));
      invalidateSocial(queryClient);
    } finally {
      setBusy(null);
    }
  };

  const incoming = requests.data?.incoming ?? [];
  const outgoing = requests.data?.outgoing ?? [];
  const q = search.trim().toLowerCase();

  return (
    <Screen
      title={t('friends.title')}
      back="/circle"
      testID="friends-screen"
      onRefresh={() => Promise.all([friends.refetch(), requests.refetch()])}
      headerRight={<IconButton icon="person-add-outline" accessibilityLabel={t('friends.add')} onPress={() => router.push('/friends/add')} testID="friends-add" />}
    >
      {incoming.length > 0 || outgoing.length > 0 ? (
        <>
          <SectionHeader title={t('friends.requests')} />
          <Card padded={false} testID="friend-requests">
            {incoming.map((r, i) => (
              <View key={r.id}>
                {i > 0 ? <Divider inset={spacing.lg} /> : null}
                <ListItem title={r.user.displayName} subtitle={t('friends.incoming')} left={<UserAvatar user={r.user} size={36} />} href={`/friends/${r.user.id}`} />
                <View style={{ flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.md }}>
                  <Button
                    label={t('friends.accept')}
                    size="sm"
                    loading={busy === r.id}
                    onPress={() => void act(r.id, () => socialApi.acceptRequest(r.id), t('friends.accepted'))}
                    testID={`friend-accept-${r.user.username ?? r.user.id}`}
                  />
                  <Button
                    label={t('friends.decline')}
                    size="sm"
                    variant="secondary"
                    disabled={busy === r.id}
                    onPress={() => void act(r.id, () => socialApi.declineRequest(r.id), t('friends.declined'))}
                    testID={`friend-decline-${r.user.username ?? r.user.id}`}
                  />
                </View>
              </View>
            ))}
            {outgoing.map((r, i) => (
              <View key={r.id}>
                {i > 0 || incoming.length > 0 ? <Divider inset={spacing.lg} /> : null}
                <ListItem
                  title={r.user.displayName}
                  subtitle={t('friends.outgoing')}
                  left={<UserAvatar user={r.user} size={36} />}
                  right={
                    <Button
                      label={t('friends.cancel')}
                      size="sm"
                      variant="ghost"
                      loading={busy === r.id}
                      onPress={() => void act(r.id, () => socialApi.cancelRequest(r.id), t('friends.cancelled'))}
                      testID={`friend-cancel-${r.user.username ?? r.user.id}`}
                    />
                  }
                />
              </View>
            ))}
          </Card>
        </>
      ) : null}

      <SectionHeader title={t('friends.list')} />
      <QueryState
        query={friends}
        empty={{
          when: (d) => d.items.length === 0,
          render: () => (
            <EmptyState icon="people-outline" title={t('friends.empty')} action={{ label: t('friends.add'), onPress: () => router.push('/friends/add'), testID: 'friends-empty-add' }} />
          ),
        }}
      >
        {(data) => {
          const items = q ? data.items.filter((f) => f.user.displayName.toLowerCase().includes(q) || (f.user.username ?? '').includes(q)) : data.items;
          return (
            <View style={{ gap: spacing.md }}>
              {data.items.length > 8 ? <TextField label={t('friends.search')} value={search} onChangeText={setSearch} autoCapitalize="none" hideLabel placeholder={t('friends.search')} /> : null}
              {items.length === 0 ? (
                <EmptyState icon="search-outline" title={t('friends.noMatch')} />
              ) : (
                <Card padded={false} testID="friends-list">
                  {items.map((f, i) => (
                    <View key={f.user.id}>
                      {i > 0 ? <Divider inset={spacing.lg} /> : null}
                      <ListItem title={f.user.displayName} subtitle={handle(f.user)} left={<UserAvatar user={f.user} size={36} />} href={`/friends/${f.user.id}`} testID={`friend-${f.user.username ?? f.user.id}`} />
                    </View>
                  ))}
                </Card>
              )}
            </View>
          );
        }}
      </QueryState>

      <Card padded={false}>
        <ListItem title={t('friends.blocked')} left="ban-outline" href="/friends/blocked" testID="friends-blocked" />
        <Divider inset={spacing.lg} />
        <ListItem title={t('friends.privacy')} left="shield-checkmark-outline" href="/friends/privacy" testID="friends-privacy" />
      </Card>
    </Screen>
  );
}
