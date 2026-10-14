import { useT } from '@finly/i18n/react';
import type { FC, ReactElement } from 'react';

import { Sheet } from '@/ui';

import { RecordOptions } from './RecordOptions';
import { closeRecordSheet, useRecordSheet } from './store';

/** The "Catat" sheet: a bottom sheet on phones and a dialog on wider windows. */
export const RecordSheet: FC = (): ReactElement => {
  const { t } = useT('record');
  const open = useRecordSheet((state): boolean => state.open);
  return (
    <Sheet visible={open} onClose={closeRecordSheet} title={t('subtitle')} testID="record-sheet">
      <RecordOptions onNavigate={closeRecordSheet} />
    </Sheet>
  );
};
