// PLACEHOLDER: the social stream replaces this screen with the circle list (F7).
import { useT } from '@finly/i18n/react';

import { EmptyState, Screen } from '@/ui';

export default function CircleScreen() {
  const { t } = useT('shell');
  return (
    <Screen title={t('tabs.circle')} edges={['top']} testID="circle-screen">
      <EmptyState icon="people-outline" title={t('common:states.empty')} body={t('circle.empty')} />
    </Screen>
  );
}
