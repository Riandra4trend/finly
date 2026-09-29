// Beranda: runs the Android notification sync while the app is open, warns
// when Notification Access was revoked or the listener is not running (F1
// acceptance: shown the next time the app opens), and lists "Saldo tidak
// cocok" for captured balances with one-tap "Sesuaikan". Hidden when all is fine.
import { useT } from '@finly/i18n/react';
import type { BalanceCheckItem } from '@finly/validation';
import { router } from 'expo-router';
import { View } from 'react-native';

import { formatDateTime } from '@/features/money/format';
import { useAuthStore } from '@/stores/auth';
import { Button, Card, Divider, Icon, Text, useTheme } from '@/ui';

import { useAndroidCapture, useAndroidCaptureSync } from './androidCapture';
import { useBalanceChecks } from './api';
import { BalanceMismatch } from './BalanceMismatch';

function ListenerWarning({ problem }: { problem: string }) {
  const { t } = useT('capture-setup');
  const { spacing } = useTheme();
  return (
    <Card title={t('widget.stoppedTitle')} testID="capture-setup-listener-warning">
      <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' }}>
        <Icon name="warning-outline" size={18} color="warning" />
        <Text variant="caption" style={{ flex: 1 }} accessibilityRole="alert">
          {problem}
        </Text>
      </View>
      <Button label={t('android.fix')} size="sm" onPress={() => router.push('/capture/setup/android')} testID="capture-setup-fix" />
    </Card>
  );
}

function BalanceChecks({ items }: { items: BalanceCheckItem[] }) {
  const { t, locale } = useT('capture-setup');
  const { spacing } = useTheme();
  const tz = useAuthStore((s) => s.user?.timezone);
  return (
    <Card title={t('balance.title')} testID="capture-setup-balance-checks">
      {items.map((item, i) => (
        <View key={item.subjectId} style={{ gap: spacing.sm }}>
          {i > 0 ? <Divider /> : null}
          <BalanceMismatch
            kind={item.subjectKind}
            subjectId={item.subjectId}
            accountName={item.accountName}
            subtitle={formatDateTime(item.occurredAt, tz, locale)}
            reportedMinor={item.reportedBalanceMinor}
            ledgerMinor={item.ledgerBalanceMinor}
            differenceMinor={item.differenceMinor}
            testID={`balance-check-${i}`}
          />
        </View>
      ))}
    </Card>
  );
}

export default function CaptureSetupHomeWidget() {
  const { t } = useT('capture-setup');
  const { spacing } = useTheme();
  useAndroidCaptureSync();
  const status = useAndroidCapture((s) => s.status);
  const lastSyncAt = useAndroidCapture((s) => s.lastSyncAt);
  const checks = useBalanceChecks();
  const items = checks.data?.items ?? [];

  // Only after a sync attempted a rebind, so a listener that is just starting is not flagged.
  const watching = Boolean(status?.enabled && !status.lowRamUnsupported && lastSyncAt);
  const problem = !watching || !status ? null : !status.accessGranted ? t('widget.accessRevoked') : !status.listenerConnected ? t('widget.listenerDead') : null;

  if (!problem && items.length === 0) return null;
  return (
    <View style={{ gap: spacing.lg }}>
      {problem ? <ListenerWarning problem={problem} /> : null}
      {items.length ? <BalanceChecks items={items} /> : null}
    </View>
  );
}
