// Akun → Profil: display name, username (live check) and photo; contact
// details with a link to the phone/email change flow.
import { useT } from '@finly/i18n/react';
import { useState } from 'react';

import { formatIdPhone } from '@/features/auth/destination';
import { ProfileFields, useProfileForm } from '@/features/identity/ProfileFields';
import { errorMessage } from '@/lib/errors';
import { useAuthStore } from '@/stores/auth';
import { Button, Card, Divider, ListItem, Screen, SectionHeader, Text, toast, useTheme } from '@/ui';

export default function ProfileScreen() {
  const { t } = useT('identity');
  const { spacing } = useTheme();
  const user = useAuthStore((s) => s.user);
  const form = useProfileForm();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const phone = typeof user?.phone === 'string' ? user.phone : null;
  const email = typeof user?.email === 'string' ? user.email : null;

  const save = async () => {
    if (!form.valid) {
      setError(form.values.displayName.trim() ? t('username.invalid') : t('onboarding.profile.displayNameRequired'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await form.save();
      toast.success(t('profile.saved'));
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      title={t('profile.title')}
      back="/akun"
      testID="profile-screen"
      footer={<Button label={t('profile.save')} onPress={() => void save()} loading={busy} disabled={!form.valid} fullWidth testID="profile-save" />}
    >
      <ProfileFields form={form} testID="profile" />
      {error ? (
        <Text variant="caption" color="negative" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <SectionHeader title={t('profile.contact')} />
      <Card padded={false}>
        <ListItem title={t('profile.phone')} subtitle={phone ? formatIdPhone(phone) : t('profile.none')} left="call-outline" />
        <Divider inset={spacing.lg} />
        <ListItem title={t('profile.email')} subtitle={email ?? t('profile.none')} left="mail-outline" />
        <Divider inset={spacing.lg} />
        <ListItem title={t('profile.change')} left="swap-horizontal-outline" href="/security/contact" testID="profile-change-contact" />
      </Card>
    </Screen>
  );
}
