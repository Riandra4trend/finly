import { useT } from '@finly/i18n/react';
import { View } from 'react-native';

import { signOut } from '@/features/auth/session';
import { settingsSections } from '@/registry/settingsSections';
import { RegistrySlot } from '@/registry/Slot';
import { useAuthStore } from '@/stores/auth';
import { Avatar, Button, Card, confirm, Screen, Text, useTheme } from '@/ui';

export default function AkunScreen() {
  const { t } = useT('shell');
  const { spacing } = useTheme();
  const user = useAuthStore((s) => s.user);
  const name = user?.displayName ?? user?.username ?? '';

  const onSignOut = async () => {
    const ok = await confirm({
      title: t('auth:signOut.title'),
      body: t('auth:signOut.body'),
      confirmLabel: t('auth:signOut.confirm'),
      destructive: true,
    });
    if (ok) await signOut();
  };

  return (
    <Screen title={t('tabs.akun')} edges={['top']} testID="akun-screen">
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Avatar name={name || '?'} size={52} />
          <View style={{ flex: 1 }}>
            <Text variant="subheading" numberOfLines={1}>
              {name}
            </Text>
            {user?.username ? (
              <Text variant="caption" color="textMuted">
                @{user.username}
              </Text>
            ) : null}
          </View>
        </View>
      </Card>
      <RegistrySlot entries={settingsSections} />
      <Button label={t('common:actions.signOut')} variant="secondary" icon="log-out-outline" onPress={() => void onSignOut()} fullWidth testID="akun-sign-out" />
    </Screen>
  );
}
