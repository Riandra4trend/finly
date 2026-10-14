import { useT } from '@finly/i18n/react';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import type { FC, ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { ConnectCaptureCard } from '@/features/capture-setup/ConnectCaptureCard';
import { useAccounts, useMoneySummary } from '@/features/money/api';
import { ROUTES } from '@/features/shell/routes';
import { TabScreen } from '@/features/shell/TabScreen';
import { AccountCards } from '@/features/wallet/AccountCards';
import { AccountList } from '@/features/wallet/AccountList';
import { WalletActions } from '@/features/wallet/WalletActions';
import { Amount, EmptyState, ErrorState, LoadingState, Text, useLayout, useTheme } from '@/ui';

const CARD_SHARE = 0.82;
const GRID_CARD_WIDTH = 300;

const DompetScreen: FC = (): ReactElement => {
  const { t } = useT('wallet');
  const { spacing } = useTheme();
  const { width, twoColumns: wide, compact } = useLayout();
  const queryClient = useQueryClient();
  const accounts = useAccounts();
  const summary = useMoneySummary();
  const gutter = compact ? spacing.lg : spacing.xl;
  const cardWidth = compact ? Math.round((width - gutter * 2) * CARD_SHARE) : GRID_CARD_WIDTH;

  let body: ReactElement;
  if (accounts.isLoading) body = <LoadingState />;
  else if (accounts.isError || !accounts.data) body = <ErrorState error={accounts.error} onRetry={(): void => void accounts.refetch()} />;
  else if (accounts.data.length === 0)
    body = <EmptyState icon="wallet-outline" title={t('common:states.empty')} body={t('empty')} action={{ label: t('addAccount'), onPress: (): void => router.push(ROUTES.NEW_ACCOUNT), testID: 'dompet-empty-add' }} />;
  else {
    const list = <AccountList accounts={accounts.data} />;
    const connect = <ConnectCaptureCard testID="dompet-connect-capture" />;
    body = (
      <>
        <AccountCards accounts={accounts.data} cardWidth={cardWidth} carousel={compact} bleed={gutter} />
        {wide ? (
          <View style={[styles.columns, { gap: spacing.xl }]}>
            <View style={[styles.column, { gap: spacing.lg }]}>
              <WalletActions />
              {connect}
            </View>
            <View style={styles.column}>{list}</View>
          </View>
        ) : (
          <>
            <WalletActions />
            {list}
            {connect}
          </>
        )}
      </>
    );
  }

  return (
    <TabScreen title={t('title')} testID="dompet-screen" width={wide ? 'wide' : 'form'} glow={220} onRefresh={(): Promise<void> => queryClient.invalidateQueries()}>
      <View style={{ gap: spacing.xs }}>
        <Text variant="body" color="textMuted">
          {t('total')}
        </Text>
        {summary.data ? <Amount value={summary.data.netWorthMinor} variant="hero" testID="dompet-total" /> : <LoadingState />}
      </View>
      {body}
    </TabScreen>
  );
};

export default DompetScreen;

const styles = StyleSheet.create({
  columns: { flexDirection: 'row', alignItems: 'flex-start' },
  column: { flex: 1, minWidth: 0 },
});
