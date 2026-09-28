// PLACEHOLDER: the money stream replaces this screen with the transaction list (F10).
import { useT } from '@finly/i18n/react';

import { EmptyState, Screen } from '@/ui';

export default function TransaksiScreen() {
  const { t } = useT('shell');
  return (
    <Screen title={t('tabs.transaksi')} edges={['top']} testID="transaksi-screen">
      <EmptyState icon="swap-vertical-outline" title={t('common:states.empty')} body={t('transaksi.empty')} />
    </Screen>
  );
}
