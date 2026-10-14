import { useT } from '@finly/i18n/react';
import { router, type Href } from 'expo-router';
import type { FC, ReactElement } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { useReviewSummary } from '@/features/capture/api';
import { useSelectedMonth } from '@/features/money/selectedMonth';
import { useMonthReport } from '@/features/reports/api';
import { ROUTES } from '@/features/shell/routes';
import { Icon, isHovered, Text, useTheme, type ColorName, type IconName } from '@/ui';

type TInsightRowProps = { icon: IconName; tone: ColorName; text: string; action: string; href: Href; testID: string };

const InsightRow: FC<TInsightRowProps> = (props): ReactElement => {
  const { colors, radius, spacing } = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${props.text}, ${props.action}`}
      onPress={(): void => router.push(props.href)}
      testID={props.testID}
      style={(state): ViewStyle => ({
        ...styles.row,
        gap: spacing.md,
        paddingHorizontal: spacing.lg,
        borderRadius: radius.lg + 4,
        borderColor: colors.border,
        backgroundColor: state.pressed || isHovered(state) ? colors.surfaceAlt : colors.surface,
      })}
    >
      <Icon name={props.icon} size={20} color={props.tone} />
      <Text variant="body" numberOfLines={2} style={styles.text}>
        {props.text}
      </Text>
      <Text variant="label" color="textMuted">
        {props.action}
      </Text>
      <Icon name="chevron-forward" size={16} color="textMuted" />
    </Pressable>
  );
};

export const InsightRows: FC = (): ReactElement => {
  const { t } = useT('home');
  const { spacing } = useTheme();
  const month = useSelectedMonth();
  const report = useMonthReport(month);
  const pending = useReviewSummary().data?.pendingCount ?? 0;
  const ready = Boolean(report.data && (report.data.expense.length > 0 || report.data.income.length > 0));
  return (
    <View style={{ gap: spacing.sm }}>
      {pending > 0 ? <InsightRow icon="file-tray-full" tone="warning" text={t('reviewPending', { count: pending })} action={t('see')} href={ROUTES.REVIEW} testID="home-review" /> : null}
      <InsightRow icon="sparkles" tone="primary" text={ready ? t('analysisReady') : t('analysisEmpty')} action={t('see')} href={ROUTES.LAPORAN} testID="home-analysis" />
    </View>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 54, borderWidth: StyleSheet.hairlineWidth },
  text: { flex: 1, minWidth: 0 },
});
