import { useT } from '@finly/i18n/react';
import { useQueryClient } from '@tanstack/react-query';
import type { FC, ReactElement, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { BalanceHero } from '@/features/home/BalanceHero';
import { FinanceSummary } from '@/features/home/FinanceSummary';
import { HomeHeader } from '@/features/home/HomeHeader';
import { InsightRows } from '@/features/home/InsightRows';
import { RecentTransactions } from '@/features/home/RecentTransactions';
import { Shortcuts } from '@/features/home/Shortcuts';
import { TabScreen } from '@/features/shell/TabScreen';
import { homeWidgets } from '@/registry/homeWidgets';
import { RegistrySlot } from '@/registry/Slot';
import { SectionHeader, useLayout, useTheme } from '@/ui';

/** Replaced by the hero and "Keuanganmu"; every other feature widget still renders. */
const REPLACED_WIDGETS: ReadonlySet<string> = new Set(['money.balances', 'money.month']);
const FEATURE_WIDGETS = homeWidgets.filter((w): boolean => !REPLACED_WIDGETS.has(w.id));

const BerandaScreen: FC = (): ReactElement => {
  const { t } = useT('home');
  const { colors, radius, spacing } = useTheme();
  const { twoColumns: wide, compact } = useLayout();
  const queryClient = useQueryClient();
  const gutter = compact ? spacing.lg : spacing.xl;
  const widgets: ReactNode = (
    <View style={{ gap: spacing.md }}>
      <SectionHeader title={t('forYou')} />
      <RegistrySlot entries={FEATURE_WIDGETS} gap={spacing.lg} />
    </View>
  );
  let body: ReactElement;
  if (wide) {
    body = (
      <View style={[styles.columns, { gap: spacing.xl }]}>
        <View style={[styles.column, { gap: spacing.lg }]}>
          <BalanceHero />
          <FinanceSummary />
          <InsightRows />
          <Shortcuts />
          {widgets}
        </View>
        <View style={[styles.column, { gap: spacing.lg }]}>
          <RecentTransactions />
        </View>
      </View>
    );
  } else {
    body = (
      <>
        <BalanceHero />
        <View
          style={{
            marginHorizontal: -gutter,
            paddingHorizontal: gutter,
            paddingTop: spacing.xl,
            gap: spacing.lg,
            borderTopLeftRadius: radius.xxl,
            borderTopRightRadius: radius.xxl,
            borderTopWidth: StyleSheet.hairlineWidth,
            borderColor: colors.border,
            backgroundColor: colors.background,
          }}
        >
          <FinanceSummary />
          <InsightRows />
          <Shortcuts />
          <RecentTransactions />
          {widgets}
        </View>
      </>
    );
  }
  return (
    <TabScreen title={t('title')} testID="beranda-screen" width={wide ? 'wide' : 'form'} header={<HomeHeader />} onRefresh={(): Promise<void> => queryClient.invalidateQueries()}>
      {body}
    </TabScreen>
  );
};

export default BerandaScreen;

const styles = StyleSheet.create({
  columns: { flexDirection: 'row', alignItems: 'flex-start' },
  column: { flex: 1, minWidth: 0 },
});
