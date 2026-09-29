// PLACEHOLDER: the identity stream replaces /onboarding with the F9 first-run
// flow (language, profile with username, PIN, goals, accounts, capture setup).
// This stand-in only lets a new user set a display name and finish, so the
// rest of the app is reachable.
import { useT } from '@finly/i18n/react';
import { useState } from 'react';

import { auth } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { useAuthStore } from '@/stores/auth';
import { Button, Screen, Text, TextField } from '@/ui';

export default function OnboardingPlaceholder() {
  const { t } = useT('shell');
  const user = useAuthStore((s) => s.user);
  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const finish = async () => {
    setBusy(true);
    setError(null);
    try {
      const me = await auth.updateMe({
        ...(displayName.trim() ? { displayName: displayName.trim() } : {}),
        onboardingCompleted: true,
      });
      await useAuthStore.getState().setUser({ ...user, ...me, onboardingCompleted: true } as typeof me);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      title={t('onboarding.title')}
      testID="onboarding-screen"
      footer={<Button label={t('onboarding.finish')} onPress={() => void finish()} loading={busy} fullWidth testID="onboarding-finish" />}
    >
      <Text variant="body" color="textMuted">
        {t('onboarding.body')}
      </Text>
      <TextField
        label={t('onboarding.displayName')}
        value={displayName}
        onChangeText={setDisplayName}
        autoComplete="name"
        error={error}
        testID="onboarding-display-name"
      />
    </Screen>
  );
}
