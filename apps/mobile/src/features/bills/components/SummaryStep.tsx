// Editor step 4 "Ringkasan": rounding unit, per-person shares with "kenapa
// segini?", blocking issues, duplicate warning, due date, and publish.
import type { SplitResult } from '@finly/domain';
import { useT } from '@finly/i18n/react';
import type { BillDetail } from '@finly/validation';
import { useState } from 'react';
import { View } from 'react-native';

import { Amount, Avatar, Card, Divider, Icon, ListItem, SectionHeader, Text, useTheme } from '@/ui';

import { dueInDays } from '../format';
import { publishBlockers, type Draft } from '../draft';
import { Chip, ChipRow } from './Chip';
import { ReconciliationBadge } from './ItemsStep';
import { ShareBreakdownSheet } from './ShareBreakdown';

const ROUNDING = [
  { value: 100, label: 'Rp 1' },
  { value: 10_000, label: 'Rp 100' },
  { value: 50_000, label: 'Rp 500' },
  { value: 100_000, label: 'Rp 1.000' },
] as const;

export function SummaryStep({
  bill,
  draft,
  split,
  update,
  dueOn,
  setDueOn,
}: {
  bill: BillDetail;
  draft: Draft;
  split: SplitResult;
  update: (fn: (d: Draft) => Draft) => void;
  dueOn: string | null;
  setDueOn: (value: string | null) => void;
}) {
  const { t } = useT('bills');
  const { spacing } = useTheme();
  const [why, setWhy] = useState<string | null>(null);
  const blockers = publishBlockers(draft, split);
  const whyShare = split.shares.find((s) => s.participantId === why) ?? null;
  const whyName = draft.participants.find((p) => p.id === why)?.displayName ?? '';
  const pb1High = split.issues.some((i) => i.code === 'pb1_rate_high');
  const dueChoices: { label: string; value: string | null }[] = [
    { label: t('summary.dueNone'), value: null },
    { label: t('summary.dueTomorrow'), value: dueInDays(1) },
    { label: t('summary.due3'), value: dueInDays(3) },
    { label: t('summary.due7'), value: dueInDays(7) },
  ];

  return (
    <View style={{ gap: spacing.lg }}>
      {bill.duplicates.length > 0 ? (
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
      ) : null}

      <SectionHeader title={t('summary.rounding')} />
      <ChipRow>
        {ROUNDING.map((r) => (
          <Chip
            key={r.value}
            label={r.label}
            selected={draft.roundingUnitMinor === r.value}
            onPress={() => update((d) => ({ ...d, roundingUnitMinor: r.value }))}
            testID={`bill-rounding-${r.value}`}
          />
        ))}
      </ChipRow>

      <SectionHeader title={t('summary.perPerson')} action={<ReconciliationBadge split={split} />} />
      <Card padded={false} testID="bill-summary-shares">
        {draft.participants.map((p, i) => {
          const share = split.shares.find((s) => s.participantId === p.id);
          return (
            <View key={p.id}>
              {i > 0 ? <Divider inset={64} /> : null}
              <ListItem
                title={p.displayName}
                subtitle={t('summary.why')}
                left={<Avatar name={p.displayName} uri={p.avatarUrl} size={36} />}
                right={<Amount value={share?.totalMinor ?? 0} variant="bodyStrong" alwaysVisible testID={`bill-share-${p.userId ?? p.id}`} />}
                onPress={() => setWhy(p.id)}
                accessibilityHint={t('summary.why')}
                testID={`bill-summary-row-${i}`}
              />
            </View>
          );
        })}
        <Divider />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', padding: spacing.lg }}>
          <Text variant="bodyStrong">{t('summary.total')}</Text>
          <Amount value={split.totalMinor} variant="bodyStrong" alwaysVisible testID="bill-summary-total" />
        </View>
      </Card>

      <SectionHeader title={t('summary.dueDate')} />
      <ChipRow>
        {dueChoices.map((c) => (
          <Chip key={c.label} label={c.label} selected={dueOn === c.value} onPress={() => setDueOn(c.value)} />
        ))}
      </ChipRow>

      {pb1High ? (
        <Text variant="caption" color="warning">
          {t('summary.pb1High')}
        </Text>
      ) : null}
      {blockers.length > 0 ? (
        <Card testID="bill-blockers">
          <Text variant="bodyStrong" color="warning">
            {t('summary.issuesTitle')}
          </Text>
          {[...new Set(blockers.map((b) => b.code))].map((code) => (
            <Text key={code} variant="caption" color="textMuted" accessibilityRole="alert">
              • {t(`summary.blocking.${code}`, { defaultValue: code })}
            </Text>
          ))}
        </Card>
      ) : null}
      <ShareBreakdownSheet share={whyShare} name={whyName} onClose={() => setWhy(null)} />
    </View>
  );
}
