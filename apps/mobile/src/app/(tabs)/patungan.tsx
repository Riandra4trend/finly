// PLACEHOLDER: the bills stream replaces this screen with the split-bill list (F3, F4).
import { useT } from '@finly/i18n/react';

import { EmptyState, Screen } from '@/ui';

export default function PatunganScreen() {
  const { t } = useT('shell');
  return (
    <Screen title={t('tabs.patungan')} edges={['top']} testID="patungan-screen">
      <EmptyState icon="receipt-outline" title={t('common:states.empty')} body={t('patungan.empty')} />
    </Screen>
  );
}
