// Invite to a circle (F7): add friends directly, or create a link and QR code
// with expiry, maximum uses and optional approval; list and revoke links.
import type { CircleInviteCreated } from '@finly/validation';
import { useT } from '@finly/i18n/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { errorMessage } from '@/lib/errors';
import { invalidateSocial, socialApi, socialKeys, useCircle, useCircleMembers, useFriends } from '@/features/social/api';
import { CheckRow, ChoiceChips, copyText, formatDateTime, handle, QrCode, shareText, UserAvatar } from '@/features/social/components';
import { Badge, Button, Card, confirm, Divider, EmptyState, ListItem, LoadingState, Screen, SectionHeader, SwitchRow, Text, toast, useTheme } from '@/ui';

const EXPIRY = [24, 168, 720] as const;
const USES = [1, 5, 10, 25, 50, 100] as const;

export default function CircleInviteScreen() {
  const { t, locale } = useT('social');
  const { spacing } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const queryClient = useQueryClient();
  const circle = useCircle(id);
  const members = useCircleMembers(id ?? '');
  const friends = useFriends();
  const isAdmin = circle.data?.myRole === 'owner' || circle.data?.myRole === 'admin';
  const invites = useQuery({ queryKey: socialKeys.invites(id ?? ''), queryFn: () => socialApi.invites(id ?? ''), enabled: Boolean(id) && isAdmin });

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState(false);
  const [expiresInHours, setExpiry] = useState<(typeof EXPIRY)[number]>(168);
  const [maxUses, setMaxUses] = useState<(typeof USES)[number]>(10);
  const [approval, setApproval] = useState<boolean | null>(null);
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<CircleInviteCreated | null>(null);

  const memberIds = useMemo(() => new Set((members.data?.items ?? []).filter((m) => m.status === 'active' || m.status === 'pending').map((m) => m.user.id)), [members.data]);
  const candidates = (friends.data?.items ?? []).filter((f) => !memberIds.has(f.user.id));
  const requiresApproval = approval ?? circle.data?.requiresApproval ?? false;
  const name = circle.data?.name ?? '';

  const toggle = (userId: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });

  const addSelected = async () => {
    if (!id || selected.size === 0) return;
    setAdding(true);
    try {
      const res = await socialApi.addMembers(id, [...selected]);
      if (res.added.length > 0) toast.success(t('invite.added', { count: res.added.length }));
      if (res.skipped.length > 0) toast.show(t('invite.skipped', { count: res.skipped.length }), { durationMs: 6000 });
      setSelected(new Set());
      invalidateSocial(queryClient, id);
      void queryClient.invalidateQueries({ queryKey: socialKeys.members(id) });
    } catch (e) {
      toast.error(errorMessage(e, t));
    } finally {
      setAdding(false);
    }
  };

  const createLink = async () => {
    if (!id) return;
    setCreating(true);
    try {
      const res = await socialApi.createInvite(id, { expiresInHours, maxUses, requiresApproval });
      setCreated(res);
      toast.success(t('invite.created'));
      void invites.refetch();
    } catch (e) {
      toast.error(errorMessage(e, t));
    } finally {
      setCreating(false);
    }
  };

  const revoke = async (inviteId: string) => {
    if (!id) return;
    const ok = await confirm({ title: t('invite.revokeConfirm'), body: t('invite.revokeBody'), confirmLabel: t('invite.revoke'), destructive: true });
    if (!ok) return;
    try {
      await socialApi.revokeInvite(id, inviteId);
      toast.success(t('invite.revoked'));
      if (created?.invite.id === inviteId) setCreated(null);
      void invites.refetch();
    } catch (e) {
      toast.error(errorMessage(e, t));
    }
  };

  if (circle.isPending) {
    return (
      <Screen title={t('invite.title')} back={`/circles/${id}`}>
        <LoadingState />
      </Screen>
    );
  }
  if (!isAdmin) {
    return (
      <Screen title={t('invite.title')} back={`/circles/${id}`} testID="circle-invite-screen">
        <EmptyState icon="lock-closed-outline" title={t('invite.adminOnly')} />
      </Screen>
    );
  }

  return (
    <Screen title={t('invite.title')} subtitle={name} back={`/circles/${id}`} testID="circle-invite-screen">
      <SectionHeader title={t('invite.direct')} />
      <Text variant="caption" color="textMuted">
        {t('invite.directHint')}
      </Text>
      {candidates.length > 0 ? (
        <>
          <Card padded={false}>
            {candidates.map((f, i) => (
              <View key={f.user.id}>
                {i > 0 ? <Divider inset={spacing.lg} /> : null}
                <CheckRow
                  title={f.user.displayName}
                  subtitle={handle(f.user)}
                  left={<UserAvatar user={f.user} size={36} />}
                  checked={selected.has(f.user.id)}
                  onToggle={() => toggle(f.user.id)}
                  testID={`invite-friend-${f.user.username ?? f.user.id}`}
                />
              </View>
            ))}
          </Card>
          <Button label={t('invite.addSelected', { count: selected.size })} onPress={() => void addSelected()} loading={adding} disabled={selected.size === 0} testID="invite-add-selected" />
        </>
      ) : (
        <Text variant="caption" color="textMuted">
          {t('invite.noFriendsToAdd')}
        </Text>
      )}

      <SectionHeader title={t('invite.link')} />
      {created ? (
        <Card testID="invite-created">
          <View style={{ alignItems: 'center', gap: spacing.md }}>
            <QrCode value={created.url} testID="invite-qr" />
            <Text variant="caption" color="textMuted" align="center" selectable testID="invite-url">
              {created.url}
            </Text>
            <Text variant="caption" color="warning" align="center">
              {t('invite.oneTime')}
            </Text>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Button label={t('invite.copyLink')} icon="copy-outline" variant="secondary" size="sm" onPress={() => void copyText(created.url, t('invite.copied'))} testID="invite-copy" />
              <Button
                label={t('invite.share')}
                icon="share-social-outline"
                size="sm"
                onPress={() => void shareText(t('invite.shareMessage', { name, url: created.url }), t('invite.copied'))}
                testID="invite-share"
              />
            </View>
          </View>
        </Card>
      ) : null}
      <Card>
        <View style={{ gap: spacing.md }}>
          <Text variant="caption" color="textMuted">
            {t('invite.linkHint')}
          </Text>
          <Text variant="label" color="textMuted">
            {t('invite.expiry')}
          </Text>
          <ChoiceChips options={EXPIRY.map((h) => ({ value: h, label: t(`invite.expiryOptions.${h}`) }))} value={expiresInHours} onChange={setExpiry} testIDPrefix="invite-expiry" />
          <Text variant="label" color="textMuted">
            {t('invite.maxUses')}
          </Text>
          <ChoiceChips options={USES.map((u) => ({ value: u, label: t('invite.uses', { count: u }) }))} value={maxUses} onChange={setMaxUses} testIDPrefix="invite-uses" />
        </View>
      </Card>
      <Card padded={false}>
        <SwitchRow label={t('invite.approval')} value={requiresApproval} onValueChange={setApproval} testID="invite-approval" />
      </Card>
      <Button label={t('invite.create')} icon="qr-code-outline" onPress={() => void createLink()} loading={creating} testID="invite-create" />

      <SectionHeader title={t('invite.list')} />
      {invites.data && invites.data.items.length > 0 ? (
        <Card padded={false}>
          {invites.data.items.map((inv, i) => (
            <View key={inv.id}>
              {i > 0 ? <Divider inset={spacing.lg} /> : null}
              <ListItem
                title={inv.maxUses !== null ? t('invite.usage', { uses: inv.uses, max: inv.maxUses }) : t('invite.usageUnlimited', { uses: inv.uses })}
                subtitle={inv.expiresAt ? t('invite.expires', { date: formatDateTime(inv.expiresAt, locale) }) : undefined}
                left="link-outline"
                right={
                  inv.status === 'active' ? (
                    <Button label={t('invite.revoke')} size="sm" variant="ghost" onPress={() => void revoke(inv.id)} testID={`invite-revoke-${inv.id}`} />
                  ) : (
                    <Badge label={t(`invite.status.${inv.status}`)} tone={inv.status === 'revoked' ? 'negative' : 'neutral'} />
                  )
                }
              />
            </View>
          ))}
        </Card>
      ) : (
        <Text variant="caption" color="textMuted">
          {t('invite.noLinks')}
        </Text>
      )}
    </Screen>
  );
}
