// Add a friend (F2): by username, my QR code, scanning, contacts, a shared
// link; also the landing for add-friend links (/friends/add?code=<token>).
import type { UserCard } from '@finly/validation';
import { useT } from '@finly/i18n/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { isApiError } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { invalidateSocial, socialApi } from '@/features/social/api';
import { handle, RelationshipBadge, shareText, UserAvatar } from '@/features/social/components';
import { Button, Card, Divider, EmptyState, ListItem, LoadingState, Screen, SectionHeader, Text, TextField, toast, useTheme } from '@/ui';

function UserResult({ user, onChanged }: { user: UserCard; onChanged: (next: UserCard) => void }) {
  const { t } = useT('social');
  const { spacing } = useTheme();
  const queryClient = useQueryClient();
  const [sending, setSending] = useState(false);
  const send = async () => {
    setSending(true);
    try {
      const res = await socialApi.sendRequest({ userId: user.id });
      toast.success(res.status === 'accepted' ? t('add.addedFriend', { name: user.displayName }) : t('add.sent'));
      onChanged({ ...user, relationship: res.status === 'accepted' ? 'friend' : 'request_sent' });
      invalidateSocial(queryClient);
    } catch (e) {
      toast.error(errorMessage(e, t));
    } finally {
      setSending(false);
    }
  };
  return (
    <Card testID="add-result">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <UserAvatar user={user} size={48} />
        <View style={{ flex: 1, gap: spacing.xs, alignItems: 'flex-start' }}>
          <Text variant="bodyStrong">{user.displayName}</Text>
          {user.username ? (
            <Text variant="caption" color="textMuted">
              {handle(user)}
            </Text>
          ) : null}
          <RelationshipBadge relationship={user.relationship} />
        </View>
      </View>
      <View style={{ marginTop: spacing.md }}>
        {user.relationship === 'none' ? (
          <Button label={t('add.send')} icon="person-add-outline" loading={sending} onPress={() => void send()} fullWidth testID="add-send" />
        ) : user.relationship === 'self' ? null : (
          <Button label={t('profile.title')} variant="secondary" onPress={() => router.push(`/friends/${user.id}`)} fullWidth testID="add-open-profile" />
        )}
      </View>
    </Card>
  );
}

function FriendLinkCard({ code }: { code: string }) {
  const { t } = useT('social');
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const preview = useQuery({ queryKey: ['friend-link', code], queryFn: () => socialApi.previewFriendLink(code), retry: false });
  if (preview.isPending) return <LoadingState />;
  if (preview.isError) {
    return (
      <Card testID="friend-link-invalid">
        <Text variant="body" color="negative" accessibilityRole="alert">
          {errorMessage(preview.error, t)}
        </Text>
      </Card>
    );
  }
  const user = preview.data.user;
  if (user.relationship === 'self') {
    return (
      <Card>
        <Text variant="body" color="textMuted">
          {t('add.ownLink')}
        </Text>
      </Card>
    );
  }
  const redeem = async () => {
    setAdding(true);
    try {
      const res = await socialApi.redeemFriendLink(code);
      toast.success(t('add.addedFriend', { name: res.user.displayName }));
      invalidateSocial(queryClient);
      router.replace(`/friends/${res.user.id}`);
    } catch (e) {
      toast.error(errorMessage(e, t));
    } finally {
      setAdding(false);
    }
  };
  return (
    <Card title={t('add.fromLink')} testID="friend-link-card">
      <View style={{ gap: 12 }}>
        <ListItem title={user.displayName} subtitle={t('add.fromLinkBody', { name: user.displayName })} left={<UserAvatar user={user} size={44} />} />
        {user.relationship === 'friend' ? (
          <Button label={t('profile.title')} variant="secondary" onPress={() => router.replace(`/friends/${user.id}`)} fullWidth />
        ) : (
          <Button label={t('add.send')} icon="person-add-outline" loading={adding} onPress={() => void redeem()} fullWidth testID="friend-link-accept" />
        )}
      </View>
    </Card>
  );
}

export default function AddFriendScreen() {
  const { t } = useT('social');
  const { spacing } = useTheme();
  const { code } = useLocalSearchParams<{ code?: string }>();
  const [username, setUsername] = useState('');
  const [result, setResult] = useState<UserCard | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [searching, setSearching] = useState(false);
  const [sharing, setSharing] = useState(false);

  const find = async () => {
    const value = username.trim().replace(/^@/, '').toLowerCase();
    if (!value) return;
    setSearching(true);
    setNotFound(false);
    setResult(null);
    try {
      setResult(await socialApi.userByUsername(value));
    } catch (e) {
      if (isApiError(e) && (e.status === 404 || e.status === 400)) setNotFound(true);
      else toast.error(errorMessage(e, t));
    } finally {
      setSearching(false);
    }
  };

  const shareLink = async () => {
    setSharing(true);
    try {
      const link = await socialApi.createFriendLink();
      await shareText(t('add.shareMessage', { url: link.url }), t('invite.copied'));
    } catch (e) {
      toast.error(errorMessage(e, t));
    } finally {
      setSharing(false);
    }
  };

  return (
    <Screen title={t('add.title')} back="/friends" testID="friends-add-screen">
      {code ? <FriendLinkCard code={code} /> : null}

      <SectionHeader title={t('add.username')} />
      <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}>
          <TextField
            label={t('add.username')}
            hideLabel
            placeholder={t('add.usernamePlaceholder')}
            value={username}
            onChangeText={(v) => {
              setUsername(v);
              setNotFound(false);
            }}
            autoCapitalize="none"
            autoCorrect={false}
            onSubmitEditing={() => void find()}
            left={<Text color="textMuted">@</Text>}
            testID="add-username"
          />
        </View>
        <Button label={t('add.find')} onPress={() => void find()} loading={searching} testID="add-find" />
      </View>
      {notFound ? <EmptyState icon="search-outline" title={t('add.notFound')} testID="add-not-found" /> : null}
      {result ? <UserResult user={result} onChanged={setResult} /> : null}

      <SectionHeader title={t('add.other')} />
      <Card padded={false}>
        <ListItem title={t('add.myQr')} subtitle={t('add.myQrHint')} left="qr-code-outline" href="/friends/qr" testID="add-my-qr" />
        <Divider inset={spacing.lg} />
        <ListItem title={t('add.scan')} subtitle={t('add.scanHint')} left="scan-outline" href="/friends/scan" testID="add-scan" />
        <Divider inset={spacing.lg} />
        <ListItem title={t('add.contacts')} subtitle={t('add.contactsHint')} left="call-outline" href="/friends/contacts" testID="add-contacts" />
        <Divider inset={spacing.lg} />
        <ListItem
          title={t('add.shareLink')}
          subtitle={t('add.shareLinkHint')}
          left="share-social-outline"
          onPress={sharing ? undefined : () => void shareLink()}
          testID="add-share-link"
        />
      </Card>
    </Screen>
  );
}
