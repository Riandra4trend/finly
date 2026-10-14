import { useT } from '@finly/i18n/react';
import { router } from 'expo-router';
import type { FC, ReactElement } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { useSelectedMonth } from '@/features/money/selectedMonth';
import { useMonthReport } from '@/features/reports/api';
import { ROUTES } from '@/features/shell/routes';
import { Amount, Icon, IconTile, Pill, Text, toast, useTheme, type ColorName, type IconName } from '@/ui';

type TFlowCardProps = { label: string; info: string; infoLabel: string; icon: IconName; tone: ColorName; soft: ColorName; amount: number | undefined; testID: string };

const INFO_HIT_SLOP = 15;

const FlowCard: FC<TFlowCardProps> = (props): ReactElement => {
  const { colors, radius, spacing } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.lg + 4, padding: spacing.lg, gap: spacing.md }]}>
      <IconTile icon={props.icon} background={colors[props.soft]} color={colors[props.tone]} size={40} shape="round" />
      <View style={{ gap: spacing.xxs }}>
        <View style={styles.label}>
          <Text variant="caption" color="textMuted" numberOfLines={1} style={styles.shrink}>
            {props.label}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={props.infoLabel}
            hitSlop={INFO_HIT_SLOP}
            onPress={(): void => void toast.show(props.info)}
            testID={`${props.testID}-info`}
          >
            <Icon name="information-circle-outline" size={14} color="textSubtle" />
          </Pressable>
        </View>
        {props.amount === undefined ? <ActivityIndicator /> : <Amount value={props.amount} variant="subheading" weight="500" testID={props.testID} />}
      </View>
    </View>
  );
};

export const FinanceSummary: FC = (): ReactElement => {
  const { t } = useT('home');
  const { spacing } = useTheme();
  const month = useSelectedMonth();
  const report = useMonthReport(month);
  return (
    <View style={{ gap: spacing.md }} testID="home-month">
      <View style={styles.header}>
        <Text variant="subheading" weight="500" accessibilityRole="header">
          {t('finances')}
        </Text>
        <Pill label={t('detail')} chevron="forward" onPress={(): void => router.push(ROUTES.AKTIVITAS)} testID="home-detail" />
      </View>
      <View style={[styles.cards, { gap: spacing.md }]}>
        <FlowCard
          label={t('income')}
          info={t('incomeInfo')}
          infoLabel={t('incomeInfoLabel')}
          icon="wallet"
          tone="positive"
          soft="positiveSoft"
          amount={report.data?.incomeMinor}
          testID="home-month-income"
        />
        <FlowCard
          label={t('expense')}
          info={t('expenseInfo')}
          infoLabel={t('expenseInfoLabel')}
          icon="receipt"
          tone="negative"
          soft="negativeSoft"
          amount={report.data?.expenseMinor}
          testID="home-month-spend"
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cards: { flexDirection: 'row' },
  card: { flex: 1, minWidth: 0, borderWidth: StyleSheet.hairlineWidth },
  label: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  shrink: { flexShrink: 1, minWidth: 0 },
});
