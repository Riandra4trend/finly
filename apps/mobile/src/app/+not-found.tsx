import { useT } from '@finly/i18n/react';
import { router } from 'expo-router';

import { EmptyState, Screen } from '@/ui';

export default function NotFound() {
  const { t } = useT('shell');
  return (
    <Screen back="/beranda" testID="not-found-screen">
      <EmptyState
        icon="compass-outline"
        title={t('notFound.title')}
        action={{ label: t('notFound.home'), onPress: () => router.replace('/beranda') }}
      />
    </Screen>
  );
}
