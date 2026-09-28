// Akun sections of the identity stream (registry entries identity.profile and
// identity.security): profile, security (PIN, biometrics, auto-lock), devices.
import { useT } from '@finly/i18n/react';
import { View } from 'react-native';

import { useAuthStore } from '@/stores/auth';
import { Badge, Card, Divider, ListItem, SectionHeader, useTheme } from '@/ui';

import { useDevices } from './api';

export function ProfileSection() {
  const { t } = useT('identity');
  const { spacing } = useTheme();
  const user = useAuthStore((s) => s.user);
  const contact = [user?.phone, user?.email].filter((v): v is string => typeof v === 'string' && v.length > 0).join(' · ');
  return (
    <View style={{ gap: spacing.sm }}>
      <SectionHeader title={t('settings.profileTitle')} />
      <Card padded={false}>
        <ListItem title={t('settings.editProfile')} subtitle={t('settings.editProfileHint')} left="person-outline" href="/profile" testID="settings-identity-profile" />
        <Divider inset={spacing.lg} />
        <ListItem title={t('security.contact')} subtitle={contact || undefined} left="call-outline" href="/security/contact" testID="settings-identity-contact" />
      </Card>
    </View>
  );
}

export function SecuritySection() {
  const { t } = useT('identity');
  const { spacing } = useTheme();
  const devices = useDevices();
  const unapproved = (devices.data?.items ?? []).filter((d) => !d.approved && d.signedIn).length;
  return (
    <View style={{ gap: spacing.sm }}>
      <SectionHeader title={t('settings.securityTitle')} />
      <Card padded={false}>
        <ListItem title={t('settings.security')} subtitle={t('settings.securityHint')} left="lock-closed-outline" href="/security" testID="settings-identity-security" />
        <Divider inset={spacing.lg} />
        <ListItem
          title={t('settings.devices')}
          subtitle={t('settings.devicesHint')}
          left="phone-portrait-outline"
          right={unapproved > 0 ? <Badge label={t('settings.newDevices', { count: unapproved })} tone="warning" /> : undefined}
          href="/security/devices"
          testID="settings-identity-devices"
        />
      </Card>
    </View>
  );
}
