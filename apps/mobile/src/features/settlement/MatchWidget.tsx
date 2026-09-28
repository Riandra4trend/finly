// Beranda: "Sepertinya Budi sudah transfer Rp 44.275 ke BCA kamu. Konfirmasi?"
// (F4 auto-match). Hidden when nothing matches.
import { useT } from '@finly/i18n/react';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useSettlementRealtime } from '@/features/payment-methods/api';
import { errorMessage } from '@/lib/errors';
import { formatMoney } from '@/lib/money';
import { Button, Card, Divider, Text, toast, useTheme } from '@/ui';

import { applyDetail, settleApi, settleKeys, useSettlementMatches } from './api';

export default function SettlementMatchWidget() {
  const { t } = useT('settlement');
  const { spacing } = useTheme();
  const queryClient = useQueryClient();
  const matches = useSettlementMatches();
  const [busy, setBusy] = useState<string | null>(null);
  useSettlementRealtime();
  const items = matches.data?.items ?? [];
  if (items.length === 0) return null;

  const confirmMatch = async (obligationId: string, captureCandidateId: string) => {
    setBusy(captureCandidateId);
    try {
      applyDetail(queryClient, await settleApi.confirm(obligationId, { captureCandidateId }));
      await queryClient.invalidateQueries({ queryKey: settleKeys.matches });
      toast.success(t('settle.done'));
    } catch (e) {
      toast.error(errorMessage(e, t));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card title={t('widget.title')} testID="settlement-match-widget">
      <View style={{ gap: spacing.md }}>
        {items.map((m, i) => (
          <View key={m.captureCandidateId} style={{ gap: spacing.sm }}>
            {i > 0 ? <Divider /> : null}
            <Text variant="body">
              {t('settle.matchBanner', { name: m.debtorName, amount: formatMoney(m.amountMinor), account: m.accountName ?? t('settle.matchAccountFallback') })}
            </Text>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Button
                label={t('widget.confirm')}
                size="sm"
                loading={busy === m.captureCandidateId}
                onPress={() => void confirmMatch(m.obligationId, m.captureCandidateId)}
                testID={`settlement-match-confirm-${i}`}
              />
              <Button label={t('widget.open')} size="sm" variant="ghost" onPress={() => router.push(`/settle/${m.obligationId}`)} />
            </View>
          </View>
        ))}
      </View>
    </Card>
  );
}
