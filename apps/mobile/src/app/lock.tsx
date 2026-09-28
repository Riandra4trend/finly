// PLACEHOLDER: the identity stream replaces /lock with the PIN pad and
// biometrics (F9), calling useLockStore.getState().unlock() on success.
import { useT } from '@finly/i18n/react';

import { useLockStore } from '@/features/identity/lock';
import { Button, EmptyState, Screen } from '@/ui';

export default function LockScreen() {
  const { t } = useT('shell');
  const unlock = useLockStore((s) => s.unlock);
  return (
    <Screen testID="lock-screen" footer={<Button label={t('lock.unlock')} onPress={unlock} fullWidth />}>
      <EmptyState icon="lock-closed-outline" title={t('lock.title')} />
    </Screen>
  );
}
