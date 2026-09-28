// Akun tab: the profile card (opens /profile), the settings sections from the
// registry (profile, security, money, social, preferences with Mode privasi and
// language), and sign-out.
import { useT } from '@finly/i18n/react';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { signOut } from '@/features/auth/session';
import { useAvatarUrl } from '@/features/identity/api';
import { settingsSections } from '@/registry/settingsSections';
import { RegistrySlot } from '@/registry/Slot';
import { useAuthStore } from '@/stores/auth';
import { Avatar, Button, Card, confirm, Icon, Screen, Text, useTheme } from '@/ui';

export default function AkunScreen() {
  const { t } = useT('shell');
  const { spacing } = useTheme();
  const user = useAuthStore((s) => s.user);
  const name = user?.displayName ?? user?.username ?? '';
  const avatar = useAvatarUrl(user?.avatarFileId as string | null | undefined);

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
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={t('identity:settings.editProfile')}
        onPress={() => router.push('/profile')}
        testID="akun-profile-card"
      >
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <Avatar name={name || '?'} uri={avatar.data ?? null} size={52} />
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
            <Icon name="chevron-forward" size={18} color="textSubtle" />
          </View>
        </Card>
      </Pressable>
      <RegistrySlot entries={settingsSections} />
      <Button label={t('common:actions.signOut')} variant="secondary" icon="log-out-outline" onPress={() => void onSignOut()} fullWidth testID="akun-sign-out" />
    </Screen>
  );
}
