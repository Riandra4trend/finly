import { useT } from '@finly/i18n/react';
import type { FC, ReactElement } from 'react';

import { RecordOptions } from '@/features/record/RecordOptions';
import { TabScreen } from '@/features/shell/TabScreen';
import { Text } from '@/ui';

const CatatScreen: FC = (): ReactElement => {
  const { t } = useT('record');
  return (
    <TabScreen title={t('title')} testID="catat-screen" glow={160}>
      <Text variant="title" accessibilityRole="header">
        {t('subtitle')}
      </Text>
      <RecordOptions />
    </TabScreen>
  );
};

export default CatatScreen;
