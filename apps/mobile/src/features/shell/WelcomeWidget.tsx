import { useT } from '@finly/i18n/react';

import { homeWidgets } from '@/registry/homeWidgets';
import { Card, EmptyState } from '@/ui';

/** Placeholder Beranda card, shown only while no feature widget is registered. */
export default function WelcomeWidget() {
  const { t } = useT('shell');
  if (homeWidgets.length > 1) return null;
  return (
    <Card testID="home-welcome">
      <EmptyState icon="wallet-outline" title={t('common:app.tagline')} body={t('beranda.empty')} />
    </Card>
  );
}
