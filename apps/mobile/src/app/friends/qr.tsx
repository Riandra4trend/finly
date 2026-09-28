// My add-friend QR code (F2). The code is an add-friend link valid for 7 days;
// "Buat kode baru" revokes every older code and link.
import type { FriendLinkCreated } from '@finly/validation';
import { useT } from '@finly/i18n/react';
import { useQuery } from '@tanstack/react-query';
import { View } from 'react-native';

import { errorMessage } from '@/lib/errors';
import { socialApi } from '@/features/social/api';
import { copyText, formatDate, QrCode, shareText } from '@/features/social/components';
import { useAuthStore } from '@/stores/auth';
import { Button, Card, confirm, ErrorState, LoadingState, Screen, Text, toast, useTheme } from '@/ui';

function QrContent({ link, onReset }: { link: FriendLinkCreated; onReset: () => void }) {
  const { t, locale } = useT('social');
  const { spacing } = useTheme();
  const me = useAuthStore((s) => s.user);
  return (
    <>
      <Card>
        <View style={{ alignItems: 'center', gap: spacing.md }}>
          <Text variant="subheading">{me?.displayName ?? me?.username ?? ''}</Text>
          {me?.username ? (
            <Text variant="caption" color="textMuted">
              @{me.username}
            </Text>
          ) : null}
          <QrCode value={link.url} size={220} testID="friends-qr-code" />
          <Text variant="caption" color="textMuted" align="center">
            {t('qr.validUntil', { date: formatDate(link.expiresAt, locale) })}
          </Text>
        </View>
      </Card>
      <Text variant="body" color="textMuted">
        {t('qr.body')}
      </Text>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button label={t('qr.copy')} icon="copy-outline" variant="secondary" onPress={() => void copyText(link.url, t('invite.copied'))} style={{ flex: 1 }} testID="friends-qr-copy" />
        <Button
          label={t('qr.share')}
          icon="share-social-outline"
          onPress={() => void shareText(t('add.shareMessage', { url: link.url }), t('invite.copied'))}
          style={{ flex: 1 }}
          testID="friends-qr-share"
        />
      </View>
      <Button label={t('qr.reset')} variant="ghost" size="sm" onPress={onReset} testID="friends-qr-reset" />
    </>
  );
}

export default function MyQrScreen() {
  const { t } = useT('social');
  // One link per session (tokens are only returned when created).
  const link = useQuery({ queryKey: ['friend-link', 'mine'], queryFn: socialApi.createFriendLink, staleTime: Infinity, gcTime: 30 * 60_000, retry: false });

  const reset = async () => {
    const ok = await confirm({ title: t('qr.resetConfirm'), body: t('qr.resetBody'), confirmLabel: t('qr.reset') });
    if (!ok) return;
    try {
      await socialApi.revokeFriendLinks();
      await link.refetch();
      toast.success(t('qr.resetDone'));
    } catch (e) {
      toast.error(errorMessage(e, t));
    }
  };

  return (
    <Screen title={t('qr.title')} back="/friends/add" testID="friends-qr-screen">
      {link.isPending ? <LoadingState /> : null}
      {link.isError ? <ErrorState error={link.error} onRetry={() => void link.refetch()} /> : null}
      {link.data ? <QrContent link={link.data} onReset={() => void reset()} /> : null}
    </Screen>
  );
}
