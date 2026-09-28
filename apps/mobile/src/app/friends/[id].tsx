// A user's profile as seen by the viewer (F2): add, accept, cancel, remove
// friend; block or unblock; report.
import { useT } from '@finly/i18n/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { isApiError } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { invalidateSocial, socialApi, socialKeys, useFriendRequests } from '@/features/social/api';
import { handle, RelationshipBadge, UserAvatar } from '@/features/social/components';
import { ReportSheet } from '@/features/social/ReportSheet';
import { Button, Card, confirm, EmptyState, QueryState, Screen, Text, toast, useTheme } from '@/ui';

export default function ProfileScreen() {
  const { t } = useT('social');
  const { spacing } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const queryClient = useQueryClient();
  const user = useQuery({ queryKey: socialKeys.user(id ?? ''), queryFn: () => socialApi.user(id ?? ''), enabled: Boolean(id) });
  const requests = useFriendRequests();
  const [busy, setBusy] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  const run = async (action: () => Promise<unknown>, message: string) => {
    setBusy(true);
    try {
      await action();
      toast.success(message);
    } catch (e) {
      toast.error(errorMessage(e, t));
    } finally {
      setBusy(false);
      invalidateSocial(queryClient);
      void queryClient.invalidateQueries({ queryKey: socialKeys.blocks });
      void user.refetch();
    }
  };

  if (isApiError(user.error) && user.error.status === 404) {
    return (
      <Screen title={t('profile.title')} back="/friends" testID="friend-profile-screen">
        <EmptyState icon="person-outline" title={errorMessage(user.error, t)} testID="friend-profile-not-found" />
      </Screen>
    );
  }
  return (
    <Screen title={t('profile.title')} back="/friends" testID="friend-profile-screen">
      <QueryState query={user}>
        {(u) => {
          const incoming = requests.data?.incoming.find((r) => r.user.id === u.id);
          const outgoing = requests.data?.outgoing.find((r) => r.user.id === u.id);
          const name = u.displayName;
          const block = async () => {
            const ok = await confirm({ title: t('profile.blockConfirm', { name }), body: t('profile.blockBody'), confirmLabel: t('profile.block'), destructive: true });
            if (ok) await run(() => socialApi.block(u.id), t('profile.blocked', { name }));
          };
          const remove = async () => {
            const ok = await confirm({ title: t('profile.removeConfirm', { name }), body: t('profile.removeBody'), confirmLabel: t('profile.removeFriend'), destructive: true });
            if (ok) await run(() => socialApi.removeFriend(u.id), t('profile.removed'));
          };
          return (
            <View style={{ gap: spacing.lg }}>
              <Card>
                <View style={{ alignItems: 'center', gap: spacing.sm }}>
                  <UserAvatar user={u} size={80} />
                  <Text variant="heading" testID="friend-profile-name">
                    {name}
                  </Text>
                  {u.username ? (
                    <Text variant="body" color="textMuted">
                      {handle(u)}
                    </Text>
                  ) : null}
                  <RelationshipBadge relationship={u.relationship} />
                </View>
              </Card>
              {u.relationship === 'self' ? null : (
                <View style={{ gap: spacing.sm }}>
                  {u.relationship === 'none' ? (
                    <Button label={t('profile.addFriend')} icon="person-add-outline" loading={busy} onPress={() => void run(() => socialApi.sendRequest({ userId: u.id }), t('add.sent'))} testID="profile-add" />
                  ) : null}
                  {u.relationship === 'request_received' && incoming ? (
                    <>
                      <Button label={t('profile.accept')} loading={busy} onPress={() => void run(() => socialApi.acceptRequest(incoming.id), t('friends.accepted'))} testID="profile-accept" />
                      <Button label={t('friends.decline')} variant="secondary" disabled={busy} onPress={() => void run(() => socialApi.declineRequest(incoming.id), t('friends.declined'))} />
                    </>
                  ) : null}
                  {u.relationship === 'request_sent' && outgoing ? (
                    <Button label={t('profile.cancelRequest')} variant="secondary" loading={busy} onPress={() => void run(() => socialApi.cancelRequest(outgoing.id), t('friends.cancelled'))} testID="profile-cancel" />
                  ) : null}
                  {u.relationship === 'friend' ? <Button label={t('profile.removeFriend')} variant="secondary" disabled={busy} onPress={() => void remove()} testID="profile-remove" /> : null}
                  {u.relationship === 'blocked' ? (
                    <Button label={t('profile.unblock')} variant="secondary" loading={busy} onPress={() => void run(() => socialApi.unblock(u.id), t('profile.unblocked'))} testID="profile-unblock" />
                  ) : (
                    <Button label={t('profile.block')} variant="danger" disabled={busy} onPress={() => void block()} testID="profile-block" />
                  )}
                  <Button label={t('profile.report')} variant="ghost" onPress={() => setReportOpen(true)} testID="profile-report" />
                  <ReportSheet
                    visible={reportOpen}
                    onClose={() => setReportOpen(false)}
                    target={{ type: 'user', id: u.id, name }}
                    onReported={(blocked) => {
                      if (blocked) {
                        invalidateSocial(queryClient);
                        void user.refetch();
                      }
                    }}
                  />
                </View>
              )}
            </View>
          );
        }}
      </QueryState>
    </Screen>
  );
}
