// Circle invite landing (/i/<token>, also finly://i/<token>). Public: shows
// the circle before sign-in. Signed out, "Masuk untuk gabung" keeps the token
// through sign-in (and onboarding) and joins automatically afterwards.
import { useT } from '@finly/i18n/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { useOtpFlow } from '@/features/auth/session';
import { invalidateSocial, socialApi } from '@/features/social/api';
import { CircleAvatar } from '@/features/social/components';
import { usePendingInvite } from '@/features/social/pendingInvite';
import { errorMessage } from '@/lib/errors';
import { useAuthStore } from '@/stores/auth';
import { Badge, Button, Card, EmptyState, LoadingState, Screen, Text, toast, useTheme } from '@/ui';

export default function InviteLanding() {
  const { t } = useT('social');
  const { spacing } = useTheme();
  const queryClient = useQueryClient();
  const { token, join } = useLocalSearchParams<{ token: string; join?: string }>();
  const status = useAuthStore((s) => s.status);
  const signedIn = status === 'signedIn';
  const pending = usePendingInvite();
  const [result, setResult] = useState<'joined' | 'pending' | null>(null);
  const [joining, setJoining] = useState(false);
  const attempted = useRef(false);

  useEffect(() => {
    void pending.hydrate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const preview = useQuery({
    queryKey: ['circle-invite', token, signedIn],
    queryFn: () => socialApi.previewInvite(token ?? '', signedIn),
    enabled: Boolean(token) && status !== 'loading',
    retry: false,
  });

  const redeem = async () => {
    if (!token) return;
    setJoining(true);
    try {
      const res = await socialApi.redeemInvite(token);
      await pending.clear();
      invalidateSocial(queryClient, res.circleId);
      if (res.status === 'pending') {
        setResult('pending');
        return;
      }
      if (res.status === 'joined') toast.success(t('landing.joined', { name: res.circleName }));
      router.replace(`/circles/${res.circleId}`);
    } catch (e) {
      await pending.clear();
      toast.error(errorMessage(e, t));
    } finally {
      setJoining(false);
    }
  };

  // Back from sign-in (or reopened with a saved token): join without a second tap.
  const autoJoin = signedIn && preview.data && !preview.data.alreadyMember && (join === '1' || (pending.hydrated && pending.token === token));
  useEffect(() => {
    if (!autoJoin || attempted.current) return;
    attempted.current = true;
    void redeem();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoJoin]);

  const signInToJoin = async () => {
    if (!token) return;
    await pending.set(token);
    useOtpFlow.getState().setReturnTo(`/i/${token}?join=1`);
    router.push('/sign-in');
  };

  const goHome = () => router.replace(signedIn ? '/beranda' : '/sign-in');

  if (!token || preview.isError) {
    return (
      <Screen title={t('landing.title')} testID="invite-landing">
        <EmptyState
          icon="link-outline"
          title={t('landing.invalid')}
          body={preview.isError ? errorMessage(preview.error, t) : undefined}
          action={{ label: t('landing.home'), onPress: goHome, testID: 'invite-landing-home' }}
          testID="invite-landing-invalid"
        />
      </Screen>
    );
  }
  if (preview.isPending || status === 'loading') {
    return (
      <Screen title={t('landing.title')} testID="invite-landing">
        <LoadingState />
      </Screen>
    );
  }
  const p = preview.data;
  return (
    <Screen title={t('landing.title')} testID="invite-landing">
      <Card>
        <View style={{ alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md }}>
          <Text variant="caption" color="textMuted">
            {t('landing.invitedTo')}
          </Text>
          <CircleAvatar emoji={p.emoji} type={p.type} size={72} />
          <Text variant="heading" align="center" testID="invite-landing-name">
            {p.circleName}
          </Text>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Badge label={t(`types.${p.type}`)} />
            <Badge label={t('landing.members', { count: p.memberCount })} tone="info" />
          </View>
          {p.requiresApproval ? (
            <Text variant="caption" color="textMuted" align="center">
              {t('landing.approval')}
            </Text>
          ) : null}
        </View>
      </Card>

      {result === 'pending' ? (
        <Card>
          <Text variant="body" color="info" testID="invite-landing-pending">
            {t('landing.pending')}
          </Text>
        </Card>
      ) : null}

      {!signedIn ? (
        <View style={{ gap: spacing.sm }}>
          <Button label={t('landing.signInToJoin')} onPress={() => void signInToJoin()} fullWidth testID="invite-landing-sign-in" />
          <Text variant="caption" color="textMuted" align="center">
            {t('landing.signInHint')}
          </Text>
        </View>
      ) : p.alreadyMember ? (
        <View style={{ gap: spacing.sm }}>
          <Text variant="body" color="textMuted" align="center">
            {t('landing.alreadyMember')}
          </Text>
          <Button label={t('landing.open')} onPress={() => router.replace(`/circles/${p.circleId}`)} fullWidth testID="invite-landing-open" />
        </View>
      ) : result === 'pending' ? (
        <Button label={t('landing.home')} variant="secondary" onPress={goHome} fullWidth />
      ) : (
        <Button label={t('landing.join')} onPress={() => void redeem()} loading={joining} fullWidth testID="invite-landing-join" />
      )}
    </Screen>
  );
}
