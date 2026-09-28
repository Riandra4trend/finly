// Duplicate warning (F3): the same receipt image, or the same place, total and time as another bill.
import { useT } from '@finly/i18n/react';
import type { BillDetail } from '@finly/validation';
import { View } from 'react-native';

import { Card, Icon, Text, useTheme } from '@/ui';

export function DuplicateWarning({ bill }: { bill: BillDetail }) {
  const { t } = useT('bills');
  const { spacing } = useTheme();
  return (
    bill.duplicates.length > 0 ? (
      <Card testID="bill-duplicate-warning">
        <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
          <Icon name="copy-outline" color="warning" />
          <Text variant="bodyStrong">{t('editor.duplicateTitle')}</Text>
        </View>
        {bill.duplicates.map((d) => (
          <Text key={d.billId} variant="caption" color="textMuted">
            {t(`editor.duplicate_${d.reason}`, { title: d.title })}
          </Text>
        ))}
      </Card>
    ) : null
  );
}
