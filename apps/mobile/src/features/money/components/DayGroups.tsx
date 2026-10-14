import { useT } from '@finly/i18n/react';
import type { DayTotal, TransactionView } from '@finly/validation';
import type { FC, ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { Amount, Text, useTheme } from '@/ui';

import { useDateLabels } from '../useDateLabels';
import type { DaySection } from './DayHeader';
import { TransactionCard } from './TransactionCard';

type TDayGroupsProps = {
  sections: readonly DaySection[];
  onOpen: (tx: TransactionView) => void;
  testID?: string;
};

const netOf = (total: DayTotal | undefined): number => (total ? total.incomeMinor - total.spendMinor : 0);

export const DayGroups: FC<TDayGroupsProps> = (props): ReactElement => {
  const { t } = useT('money');
  const { colors, spacing } = useTheme();
  const labels = useDateLabels();
  return (
    <View style={{ gap: spacing.lg }} testID={props.testID}>
      {props.sections.map((section, i): ReactElement => {
        const net = netOf(section.total);
        return (
          <View key={section.day} style={{ gap: spacing.sm }}>
            <View
              accessibilityRole="header"
              testID={`day-group-${section.day}`}
              style={[styles.header, i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: spacing.md } : null]}
            >
              <Text variant="label" color="textMuted" numberOfLines={1} style={styles.label}>
                {labels.day(section.day)}
              </Text>
              <View style={[styles.total, { gap: spacing.xs }]}>
                <Text variant="label" color="textMuted">
                  {t('list.total')}
                </Text>
                <Amount value={net} sign={net === 0 ? 'auto' : 'always'} variant="label" />
              </View>
            </View>
            {section.data.map(
              (tx): ReactElement => (
                <TransactionCard key={tx.id} tx={tx} onPress={(): void => props.onOpen(tx)} />
              ),
            )}
          </View>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  label: { flexShrink: 1 },
  total: { flexDirection: 'row', alignItems: 'center' },
});
