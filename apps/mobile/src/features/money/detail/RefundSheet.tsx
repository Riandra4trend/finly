import { useT } from '@finly/i18n/react';
import type { TransactionDetail } from '@finly/validation';
import type { FC, ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { formatMoney } from '@/lib/money';
import { AmountInput, Button, Sheet, Text, useTheme } from '@/ui';

import { useAccounts } from '../api';
import { Chip } from '../components/Visuals';
import type { TDetailController } from './useDetailController';

type TRefundSheetProps = { tx: TransactionDetail; controller: TDetailController };

export const RefundSheet: FC<TRefundSheetProps> = (props): ReactElement => {
  const { t } = useT('money');
  const { spacing } = useTheme();
  const accounts = useAccounts();
  const c = props.controller;
  const tx = props.tx;
  return (
    <Sheet
      visible={c.refunding}
      onClose={(): void => c.setRefunding(false)}
      title={t('detail.refundTitle')}
      testID="refund-sheet"
      footer={<Button label={t('detail.refundSave')} onPress={(): void => void c.saveRefund()} loading={c.busy} disabled={!c.refundAmount || c.refundAmount > tx.refundableMinor} fullWidth testID="refund-save" />}
    >
      <AmountInput value={c.refundAmount} onChange={c.setRefundAmount} label={t('detail.refundAmount')} keypad={false} testID="refund-amount" />
      <Text variant="caption" color="textMuted">
        {t('detail.refundMax', { amount: formatMoney(tx.refundableMinor) })}
      </Text>
      <Text variant="label" color="textMuted">
        {t('detail.refundAccount')}
      </Text>
      <View style={[styles.chips, { gap: spacing.sm }]}>
        {(accounts.data ?? []).map(
          (a): ReactElement => (
            <Chip key={a.id} label={a.name} selected={(c.refundAccountId ?? tx.account?.id) === a.id} onPress={(): void => c.setRefundAccountId(a.id)} />
          ),
        )}
      </View>
    </Sheet>
  );
};

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
});
