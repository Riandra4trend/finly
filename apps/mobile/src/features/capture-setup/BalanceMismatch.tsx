// "Saldo tidak cocok" (F10 balance check): the bank's reported balance, the
// books, the difference, and one-tap "Sesuaikan" (posts an adjustment) or
// "Abaikan". Amounts go through <Amount>, so Mode privasi hides them.
import { useT } from '@finly/i18n/react';
import { useState } from 'react';
import { View } from 'react-native';

import { errorMessage } from '@/lib/errors';
import { Amount, Button, Text, toast, useTheme } from '@/ui';

import { captureSetupApi, invalidateAfterAdjustment } from './api';

function Row({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  const { spacing } = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm }}>
      <Text variant={strong ? 'bodyStrong' : 'caption'} color={strong ? 'text' : 'textMuted'}>
        {label}
      </Text>
      <Amount value={value} variant={strong ? 'bodyStrong' : 'caption'} tone={strong ? 'negative' : 'default'} />
    </View>
  );
}

export function BalanceMismatch({
  kind,
  subjectId,
  accountName,
  subtitle,
  reportedMinor,
  ledgerMinor,
  differenceMinor,
  testID,
}: {
  kind: 'candidate' | 'import';
  subjectId: string;
  accountName: string;
  subtitle?: string;
  reportedMinor: number;
  ledgerMinor: number;
  differenceMinor: number;
  testID?: string;
}) {
  const { t } = useT('capture-setup');
  const { spacing } = useTheme();
  const [busy, setBusy] = useState<'adjust' | 'dismiss' | null>(null);

  const resolve = async (action: 'adjust' | 'dismiss') => {
    setBusy(action);
    try {
      if (action === 'adjust') await captureSetupApi.adjustBalance(kind, subjectId);
      else await captureSetupApi.dismissBalance(kind, subjectId);
      toast.success(action === 'adjust' ? t('balance.adjusted') : t('balance.dismissed'));
      await invalidateAfterAdjustment();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={{ gap: spacing.xs }} testID={testID}>
      <Text variant="bodyStrong">{accountName}</Text>
      {subtitle ? (
        <Text variant="small" color="textMuted">
          {subtitle}
        </Text>
      ) : null}
      <Row label={t('balance.reportedLabel')} value={reportedMinor} />
      <Row label={t('balance.ledgerLabel')} value={ledgerMinor} />
      <Row label={t('balance.differenceLabel')} value={Math.abs(differenceMinor)} strong />
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button label={t('balance.adjust')} size="sm" loading={busy === 'adjust'} onPress={() => void resolve('adjust')} testID={testID ? `${testID}-adjust` : undefined} />
        <Button label={t('balance.dismiss')} size="sm" variant="ghost" loading={busy === 'dismiss'} onPress={() => void resolve('dismiss')} testID={testID ? `${testID}-dismiss` : undefined} />
      </View>
    </View>
  );
}
