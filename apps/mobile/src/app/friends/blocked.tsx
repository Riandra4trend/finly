// Users the viewer blocked, with unblock (F2).
import { useT } from '@finly/i18n/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { View } from 'react-native';

import { errorMessage } from '@/lib/errors';
import { invalidateSocial, socialApi, socialKeys } from '@/features/social/api';
import { handle, UserAvatar } from '@/features/social/components';
import { Button, Card, Divider, EmptyState, ListItem, QueryState, Screen, toast, useTheme } from '@/ui';

export default function BlockedScreen() {
  const { t } = useT('social');
  const { spacing } = useTheme();
  const queryClient = useQueryClient();
  const blocks = useQuery({ queryKey: socialKeys.blocks, queryFn: socialApi.blocks });

  const unblock = async (userId: string) => {
    try {
      await socialApi.unblock(userId);
      toast.success(t('profile.unblocked'));
      void blocks.refetch();
      invalidateSocial(queryClient);
    } catch (e) {
      toast.error(errorMessage(e, t));
    }
  };

  return (
    <Screen title={t('blockedList.title')} back="/friends" testID="friends-blocked-screen">
      <QueryState query={blocks} empty={{ when: (d) => d.items.length === 0, render: () => <EmptyState icon="ban-outline" title={t('blockedList.empty')} /> }}>
        {(data) => (
          <Card padded={false}>
            {data.items.map((b, i) => (
              <View key={b.user.id}>
                {i > 0 ? <Divider inset={spacing.lg} /> : null}
                <ListItem
                  title={b.user.displayName}
                  subtitle={handle(b.user)}
                  left={<UserAvatar user={b.user} size={36} />}
                  right={<Button label={t('profile.unblock')} size="sm" variant="secondary" onPress={() => void unblock(b.user.id)} testID={`unblock-${b.user.username ?? b.user.id}`} />}
                />
              </View>
            ))}
          </Card>
        )}
      </QueryState>
    </Screen>
  );
}
