// Desktop and large tablets: the per-person shares beside the editor, updated
// live while items, people and the split mode change (the "Ringkasan" step
// stays the place to publish).
import type { SplitResult } from '@finly/domain';
import { useT } from '@finly/i18n/react';
import { View } from 'react-native';

import { Amount, Avatar, Card, Divider, Text, useTheme } from '@/ui';

import type { Draft } from '../draft';
import { ReconciliationBadge } from './ItemsStep';

export function LiveSummary({ draft, split }: { draft: Draft; split: SplitResult }) {
  const { t } = useT('bills');
  const { spacing } = useTheme();
  return (
    <Card title={t('summary.perPerson')} testID="bill-live-summary">
      <ReconciliationBadge split={split} />
      {draft.participants.length === 0 ? (
        <Text variant="caption" color="textMuted">
          {t('summary.blocking.no_participants')}
        </Text>
      ) : null}
      {draft.participants.map((p) => (
        <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Avatar name={p.displayName} uri={p.avatarUrl} size={28} />
          <Text variant="body" numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>
            {p.displayName}
          </Text>
          <Amount value={split.shares.find((s) => s.participantId === p.id)?.totalMinor ?? 0} variant="body" alwaysVisible />
        </View>
      ))}
      <Divider />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text variant="bodyStrong">{t('summary.total')}</Text>
        <Amount value={split.totalMinor} variant="bodyStrong" alwaysVisible />
      </View>
    </Card>
  );
}
