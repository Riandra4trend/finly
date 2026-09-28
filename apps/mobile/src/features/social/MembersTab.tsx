// Circle tab "Anggota": members with roles, join requests (admins approve or
// reject), member actions (roles, ownership, remove) and leaving the circle.
import type { CircleMemberItem } from '@finly/validation';
import { useT } from '@finly/i18n/react';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { errorMessage } from '@/lib/errors';
import type { CircleTabProps } from '@/registry/circleTabs';
import { useAuthStore } from '@/stores/auth';
import { Badge, Button, Card, confirm, Divider, ListItem, QueryState, SectionHeader, Sheet, Text, toast, useTheme } from '@/ui';

import { invalidateSocial, socialApi, socialKeys, useCircle, useCircleMembers } from './api';
import { handle, UserAvatar } from './components';

export default function MembersTab({ circleId }: CircleTabProps) {
  const { t } = useT('social');
  const { spacing } = useTheme();
  const queryClient = useQueryClient();
  const myId = useAuthStore((s) => s.user?.id);
  const circle = useCircle(circleId);
  const members = useCircleMembers(circleId);
  const [selected, setSelected] = useState<CircleMemberItem | null>(null);
  const [busy, setBusy] = useState(false);
  const myRole = circle.data?.myRole;
  const isAdmin = myRole === 'owner' || myRole === 'admin';
  const archived = circle.data?.isArchived ?? false;

  const refresh = () => {
    invalidateSocial(queryClient, circleId);
    void queryClient.invalidateQueries({ queryKey: socialKeys.members(circleId) });
  };

  const run = async (action: () => Promise<unknown>, success: string) => {
    setBusy(true);
    try {
      await action();
      toast.success(success);
      setSelected(null);
      refresh();
    } catch (e) {
      toast.error(errorMessage(e, t));
    } finally {
      setBusy(false);
    }
  };

  const leave = async () => {
    if (myRole === 'owner') {
      toast.show(t('members.ownerMustTransfer'), { durationMs: 6000 });
      return;
    }
    const ok = await confirm({
      title: t('members.leaveConfirm', { name: circle.data?.name ?? '' }),
      body: t('members.leaveBody'),
      confirmLabel: t('members.leave'),
      destructive: true,
    });
    if (!ok) return;
    try {
      await socialApi.leaveCircle(circleId);
      toast.success(t('members.leftToast'));
      invalidateSocial(queryClient);
      router.replace('/circle');
    } catch (e) {
      toast.error(errorMessage(e, t));
    }
  };

  const memberActions = (m: CircleMemberItem) => {
    const name = m.user.displayName;
    const actions: { label: string; onPress: () => void; destructive?: boolean; testID: string }[] = [
      {
        label: t('members.viewProfile'),
        testID: 'member-action-profile',
        onPress: () => {
          setSelected(null);
          router.push(`/friends/${m.user.id}`);
        },
      },
    ];
    if (archived || m.user.id === myId || m.status !== 'active') return actions;
    if (myRole === 'owner' && m.role !== 'owner') {
      actions.push(
        m.role === 'admin'
          ? { label: t('members.makeMember'), onPress: () => void run(() => socialApi.setRole(circleId, m.user.id, 'member'), t('members.roleChanged')), testID: 'member-action-demote' }
          : { label: t('members.makeAdmin'), onPress: () => void run(() => socialApi.setRole(circleId, m.user.id, 'admin'), t('members.roleChanged')), testID: 'member-action-promote' },
      );
      actions.push({
        label: t('members.transfer'),
        testID: 'member-action-transfer',
        onPress: () =>
          void (async () => {
            setSelected(null);
            const ok = await confirm({ title: t('members.transferConfirm', { name }), body: t('members.transferBody'), confirmLabel: t('members.transfer') });
            if (ok) await run(() => socialApi.transferOwnership(circleId, m.user.id), t('members.transferred', { name }));
          })(),
      });
    }
    const canRemove = isAdmin && m.role !== 'owner' && (m.role !== 'admin' || myRole === 'owner');
    if (canRemove) {
      actions.push({
        label: t('members.remove'),
        destructive: true,
        testID: 'member-action-remove',
        onPress: () =>
          void (async () => {
            setSelected(null);
            const ok = await confirm({ title: t('members.removeConfirm', { name }), body: t('members.removeBody', { name }), confirmLabel: t('members.remove'), destructive: true });
            if (ok) await run(() => socialApi.removeMember(circleId, m.user.id), t('members.removed', { name }));
          })(),
      });
    }
    return actions;
  };

  return (
    <View style={{ gap: spacing.md }} testID="circle-members">
      <QueryState query={members}>
        {(data) => {
          const pending = data.items.filter((m) => m.status === 'pending');
          const active = data.items.filter((m) => m.status === 'active');
          const left = data.items.filter((m) => m.status === 'left' || m.status === 'removed');
          return (
            <View style={{ gap: spacing.md }}>
              {pending.length > 0 ? (
                <>
                  <SectionHeader title={t('members.pending')} />
                  <Card padded={false}>
                    {pending.map((m, i) => (
                      <View key={m.user.id}>
                        {i > 0 ? <Divider inset={spacing.lg} /> : null}
                        <ListItem title={m.user.displayName} subtitle={handle(m.user)} left={<UserAvatar user={m.user} size={36} />} testID={`pending-${m.user.username ?? m.user.id}`} />
                        <View style={{ flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.md }}>
                          <Button
                            label={t('members.approve')}
                            size="sm"
                            disabled={busy}
                            onPress={() => void run(() => socialApi.approveMember(circleId, m.user.id), t('members.approved', { name: m.user.displayName }))}
                            testID={`pending-approve-${m.user.username ?? m.user.id}`}
                          />
                          <Button
                            label={t('members.reject')}
                            size="sm"
                            variant="secondary"
                            disabled={busy}
                            onPress={() => void run(() => socialApi.rejectMember(circleId, m.user.id), t('members.rejected'))}
                          />
                        </View>
                      </View>
                    ))}
                  </Card>
                </>
              ) : null}
              <SectionHeader title={`${t('members.active')} (${active.length})`} />
              <Card padded={false}>
                {active.map((m, i) => (
                  <View key={m.user.id}>
                    {i > 0 ? <Divider inset={spacing.lg} /> : null}
                    <ListItem
                      title={m.user.id === myId ? `${m.user.displayName} (${t('members.you')})` : m.user.displayName}
                      subtitle={m.hasOpenObligations ? t('members.hasOpen') : handle(m.user)}
                      left={<UserAvatar user={m.user} size={36} />}
                      right={m.role !== 'member' ? <Badge label={t(`roles.${m.role}`)} tone={m.role === 'owner' ? 'primary' : 'info'} /> : undefined}
                      onPress={() => setSelected(m)}
                      testID={`member-${m.user.username ?? m.user.id}`}
                    />
                  </View>
                ))}
              </Card>
              {left.length > 0 ? (
                <>
                  <SectionHeader title={t('members.left')} />
                  <Card padded={false}>
                    {left.map((m, i) => (
                      <View key={m.user.id}>
                        {i > 0 ? <Divider inset={spacing.lg} /> : null}
                        <ListItem
                          title={m.user.displayName}
                          subtitle={t('members.hasOpen')}
                          left={<UserAvatar user={m.user} size={36} />}
                          right={<Badge label={t('members.left')} />}
                        />
                      </View>
                    ))}
                  </Card>
                </>
              ) : null}
            </View>
          );
        }}
      </QueryState>

      {isAdmin && !archived ? (
        <Button label={t('members.add')} icon="person-add-outline" variant="secondary" onPress={() => router.push(`/circles/${circleId}/invite`)} testID="circle-members-add" />
      ) : null}
      {myRole ? <Button label={t('members.leave')} icon="exit-outline" variant="ghost" onPress={() => void leave()} testID="circle-leave" /> : null}

      <Sheet visible={selected !== null} onClose={() => setSelected(null)} title={selected ? t('members.actions', { name: selected.user.displayName }) : undefined} testID="member-sheet">
        {selected ? (
          <View style={{ gap: spacing.sm }}>
            {memberActions(selected).map((a) => (
              <Button key={a.testID} label={a.label} variant={a.destructive ? 'danger' : 'secondary'} disabled={busy} onPress={a.onPress} fullWidth testID={a.testID} />
            ))}
            {selected.hasOpenObligations ? (
              <Text variant="caption" color="textMuted">
                {t('members.hasOpen')}
              </Text>
            ) : null}
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}
