// Linked sign-in identities (F9): phone, email, Google and Apple on one account.
import { useT } from '@finly/i18n/react';
import type { IdentityView } from '@finly/validation';
import { useState } from 'react';
import { View } from 'react-native';

import { formatIdPhone } from '@/features/auth/destination';
import { identityApi, identityKeys, useAuthProviders, useIdentities } from '@/features/identity/api';
import { appleToken, GoogleButton, googleConfigured, useAppleAvailable, type ProviderToken } from '@/features/identity/SocialSignIn';
import { errorMessage } from '@/lib/errors';
import { queryClient } from '@/lib/queryClient';
import { Button, Card, confirm, Divider, ListItem, QueryState, Screen, Text, toast, useTheme, type IconName } from '@/ui';

const ICON: Record<IdentityView['provider'], IconName> = { phone: 'call-outline', email: 'mail-outline', google: 'logo-google', apple: 'logo-apple' };

export default function IdentitiesScreen() {
  const { t } = useT('identity');
  const { spacing } = useTheme();
  const identities = useIdentities();
  const providers = useAuthProviders();
  const appleAvailable = useAppleAvailable();
  const [busy, setBusy] = useState(false);
  const canGoogle = googleConfigured() && providers.data?.google === true;
  const canApple = appleAvailable && providers.data?.apple === true;

  const link = async (token: ProviderToken | null) => {
    if (!token) return;
    setBusy(true);
    try {
      queryClient.setQueryData(identityKeys.identities, await identityApi.linkIdentity({ provider: token.provider, idToken: token.idToken }));
      toast.success(t('identities.linked'));
    } catch (e) {
      toast.error(errorMessage(e, t));
    } finally {
      setBusy(false);
    }
  };

  const unlink = async (item: IdentityView) => {
    const ok = await confirm({ title: t('identities.unlinkTitle'), body: t('identities.unlinkBody'), confirmLabel: t('identities.unlink'), destructive: true });
    if (!ok) return;
    try {
      queryClient.setQueryData(identityKeys.identities, await identityApi.unlinkIdentity(item.id));
      toast.success(t('identities.unlinked'));
    } catch (e) {
      toast.error(errorMessage(e, t));
    }
  };

  return (
    <Screen title={t('identities.title')} back="/security" testID="identities-screen">
      <Text variant="body" color="textMuted">
        {t('identities.body')}
      </Text>
      <QueryState query={identities}>
        {(data) => (
          <Card padded={false}>
            {data.items.map((item, i) => (
              <View key={item.id}>
                {i > 0 ? <Divider inset={spacing.lg} /> : null}
                <ListItem
                  title={t(`identities.${item.provider}`)}
                  subtitle={
                    item.isPrivateRelay
                      ? t('identities.privateRelay')
                      : item.provider === 'phone' && item.label
                        ? formatIdPhone(item.label)
                        : (item.label ?? undefined)
                  }
                  left={ICON[item.provider]}
                  right={
                    item.removable ? (
                      <Button size="sm" variant="ghost" label={t('identities.unlink')} onPress={() => void unlink(item)} testID={`identity-unlink-${item.provider}`} />
                    ) : undefined
                  }
                  testID={`identity-${item.provider}`}
                />
              </View>
            ))}
          </Card>
        )}
      </QueryState>
      {canGoogle ? <GoogleButton label={t('identities.linkGoogle')} onToken={(token) => void link(token)} disabled={busy} /> : null}
      {canApple ? (
        <Button label={t('identities.linkApple')} variant="secondary" icon="logo-apple" onPress={() => void appleToken().then(link)} loading={busy} fullWidth />
      ) : null}
      {!canGoogle && !canApple ? (
        <Text variant="caption" color="textSubtle" testID="identities-none">
          {t('identities.noneConfigured')}
        </Text>
      ) : null}
    </Screen>
  );
}
