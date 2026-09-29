import { useT } from '@finly/i18n/react';
import { useQueryClient } from '@tanstack/react-query';

import { homeWidgets } from '@/registry/homeWidgets';
import { RegistrySlot } from '@/registry/Slot';
import { useAuthStore } from '@/stores/auth';
import { useUiStore } from '@/stores/ui';
import { IconButton, Screen } from '@/ui';

export default function BerandaScreen() {
  const { t } = useT('shell');
  const queryClient = useQueryClient();
  const name = useAuthStore((s) => s.user?.displayName);
  const privacyMode = useUiStore((s) => s.privacyMode);
  const togglePrivacyMode = useUiStore((s) => s.togglePrivacyMode);
  return (
    <Screen
      title={name ? t('beranda.greeting', { name }) : t('beranda.greetingNoName')}
      edges={['top']}
      testID="beranda-screen"
      onRefresh={() => queryClient.invalidateQueries()}
      headerRight={
        <IconButton
          icon={privacyMode ? 'eye-off-outline' : 'eye-outline'}
          accessibilityLabel={t('common:privacy.mode')}
          onPress={togglePrivacyMode}
          testID="beranda-privacy-toggle"
        />
      }
    >
      <RegistrySlot entries={homeWidgets} />
    </Screen>
  );
}
