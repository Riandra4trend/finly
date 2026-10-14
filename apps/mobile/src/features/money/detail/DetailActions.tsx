import { useT } from '@finly/i18n/react';
import type { TransactionDetail } from '@finly/validation';
import { router } from 'expo-router';
import type { FC, ReactElement } from 'react';

import { Button } from '@/ui';

type TDetailActionsProps = { tx: TransactionDetail; onDelete: () => void };

export const DetailActions: FC<TDetailActionsProps> = (props): ReactElement | null => {
  const { t } = useT('money');
  const tx = props.tx;
  if (tx.status === 'void' || (!tx.editable && !tx.deletable)) return null;
  return (
    <>
      {tx.editable ? <Button label={t('detail.edit')} icon="create-outline" variant="secondary" onPress={(): void => router.push(`/transactions/${tx.id}/edit`)} style={{ flex: 1 }} testID="tx-detail-edit" /> : null}
      {tx.deletable ? <Button label={t('detail.delete')} icon="trash-outline" variant="danger" onPress={props.onDelete} style={{ flex: 1 }} testID="tx-detail-delete" /> : null}
    </>
  );
};
