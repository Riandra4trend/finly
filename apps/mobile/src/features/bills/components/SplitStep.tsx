// Editor step 3 "Pembagian": by item (tap avatars per line; shared lines
// split equally or by portions), equal (with portions), custom amounts or
// percentages; self-claim; "bagi rata sisanya".
import { SPLIT_MODES, type SplitMode, type SplitResult } from '@finly/domain';
import { useT } from '@finly/i18n/react';
import type { BillItemInput } from '@finly/validation';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { formatMoney } from '@/lib/money';
import { Amount, AmountInput, Avatar, Badge, Button, Card, IconButton, SegmentedControl, Sheet, SwitchRow, Text, TextField, useTheme } from '@/ui';

import { assignEveryone, formatPercent, itemNet, parsePercent, setWeight, updateParticipant, type Draft, type DraftParticipant } from '../draft';

interface Props {
  draft: Draft;
  split: SplitResult;
  update: (fn: (d: Draft) => Draft) => void;
  onToggleAssignment: (itemId: string, participantId: string) => void;
  canSelfClaim: boolean;
}

function AvatarToggle({ person, selected, weight, onPress, label, testID }: { person: DraftParticipant; selected: boolean; weight: number; onPress: () => void; label: string; testID?: string }) {
  const { colors, spacing } = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      onPress={onPress}
      testID={testID}
      style={{ alignItems: 'center', width: 56, gap: spacing.xxs, paddingVertical: spacing.xxs }}
    >
      <View style={{ borderRadius: 24, borderWidth: 2, borderColor: selected ? colors.primary : 'transparent', opacity: selected ? 1 : 0.45, padding: 2 }}>
        <Avatar name={person.displayName} uri={person.avatarUrl} size={36} />
      </View>
      <Text variant="small" color={selected ? 'primary' : 'textMuted'} numberOfLines={1}>
        {weight > 1 ? `${person.displayName} ×${weight}` : person.displayName}
      </Text>
    </Pressable>
  );
}

function WeightsSheet({ item, draft, onClose, update }: { item: BillItemInput | null; draft: Draft; onClose: () => void; update: Props['update'] }) {
  const { t } = useT('bills');
  const { spacing } = useTheme();
  if (!item) return null;
  const current = draft.items.find((i) => i.id === item.id) ?? item;
  return (
    <Sheet visible onClose={onClose} title={t('split.weightsTitle', { name: current.name })} testID="bill-weights-sheet">
      {draft.participants.map((p) => {
        const w = current.assignments.find((a) => a.participantId === p.id)?.weight ?? 0;
        return (
          <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <Avatar name={p.displayName} uri={p.avatarUrl} size={32} />
            <Text variant="body" style={{ flex: 1 }} numberOfLines={1}>
              {p.displayName}
            </Text>
            <IconButton icon="remove-circle-outline" accessibilityLabel={t('split.decrease', { name: p.displayName })} disabled={w <= 0} onPress={() => update((d) => setWeight(d, current.id, p.id, w - 1))} />
            <Text variant="bodyStrong" style={{ minWidth: 24, textAlign: 'center' }}>
              {w}
            </Text>
            <IconButton icon="add-circle-outline" accessibilityLabel={t('split.increase', { name: p.displayName })} disabled={w >= 100} onPress={() => update((d) => setWeight(d, current.id, p.id, w + 1))} />
          </View>
        );
      })}
    </Sheet>
  );
}

export function SplitStep({ draft, split, update, onToggleAssignment, canSelfClaim }: Props) {
  const { t } = useT('bills');
  const { spacing } = useTheme();
  const [weightsFor, setWeightsFor] = useState<BillItemInput | null>(null);
  const unassigned = new Set(split.issues.find((i) => i.code === 'unassigned_items')?.itemIds ?? []);
  const shareOf = new Map(split.shares.map((s) => [s.participantId, s.totalMinor]));
  const customSum = draft.participants.reduce((a, p) => a + (p.customAmountMinor ?? 0), 0);
  const percentSum = draft.participants.reduce((a, p) => a + (p.percentageBps ?? 0), 0);

  return (
    <View style={{ gap: spacing.lg }}>
      <SegmentedControl<SplitMode>
        accessibilityLabel={t('split.mode')}
        value={draft.splitMode}
        onChange={(splitMode) => update((d) => ({ ...d, splitMode, selfClaim: splitMode === 'by_item' ? d.selfClaim : false }))}
        options={SPLIT_MODES.map((m) => ({ value: m, label: t(`split.modes.${m}`), testID: `bill-mode-${m}` }))}
      />
      <Card padded={false}>
        {draft.splitMode === 'by_item' && canSelfClaim ? (
          <SwitchRow
            label={t('split.selfClaim')}
            hint={t('split.selfClaimHint')}
            icon="hand-left-outline"
            value={draft.selfClaim}
            onValueChange={(selfClaim) => update((d) => ({ ...d, selfClaim }))}
            testID="bill-self-claim"
          />
        ) : null}
        {draft.splitMode === 'by_item' || draft.splitMode === 'custom' || draft.splitMode === 'percentage' ? (
          <SwitchRow
            label={t('split.remainder')}
            hint={t('split.remainderHint')}
            value={draft.splitRemainderEqually}
            onValueChange={(splitRemainderEqually) => update((d) => ({ ...d, splitRemainderEqually }))}
            testID="bill-split-remainder"
          />
        ) : null}
      </Card>

      {draft.splitMode === 'by_item'
        ? draft.items.map((item, index) => {
            const owners = item.assignments.filter((a) => a.weight > 0);
            return (
              <Card key={item.id} testID={`bill-assign-item-${index}`}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <View style={{ flex: 1 }}>
                    <Text variant="bodyStrong" numberOfLines={2}>
                      {item.qty > 1 ? `${item.qty}× ${item.name}` : item.name}
                    </Text>
                    {owners.length > 1 ? (
                      <Text variant="small" color="textMuted">
                        {t('split.sharedBy', { count: owners.length })}
                      </Text>
                    ) : null}
                  </View>
                  <Amount value={itemNet(item)} variant="bodyStrong" alwaysVisible />
                </View>
                {unassigned.has(item.id) && !draft.splitRemainderEqually ? <Badge label={t('split.unassigned')} tone="warning" /> : null}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                  {draft.participants.map((p) => {
                    const a = item.assignments.find((x) => x.participantId === p.id);
                    return (
                      <AvatarToggle
                        key={p.id}
                        person={p}
                        selected={Boolean(a)}
                        weight={a?.weight ?? 0}
                        label={t('split.assign', { name: p.displayName, item: item.name })}
                        onPress={() => onToggleAssignment(item.id, p.id)}
                        testID={`bill-assign-${index}-${p.userId ?? p.id}`}
                      />
                    );
                  })}
                </View>
                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                  {!draft.selfClaim ? (
                    <Button label={t('split.everyone')} size="sm" variant="ghost" icon="people-outline" onPress={() => update((d) => assignEveryone(d, item.id))} testID={`bill-assign-all-${index}`} />
                  ) : null}
                  {owners.length > 1 && !draft.selfClaim ? (
                    <Button label={t('split.weights')} size="sm" variant="ghost" icon="options-outline" onPress={() => setWeightsFor(item)} />
                  ) : null}
                </View>
              </Card>
            );
          })
        : null}

      {draft.splitMode === 'equal' ? (
        <Card>
          {draft.participants.map((p) => (
            <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Avatar name={p.displayName} uri={p.avatarUrl} size={32} />
              <View style={{ flex: 1 }}>
                <Text variant="body" numberOfLines={1}>
                  {p.displayName}
                </Text>
                <Amount value={shareOf.get(p.id) ?? 0} variant="caption" tone="muted" alwaysVisible />
              </View>
              <IconButton
                icon="remove-circle-outline"
                accessibilityLabel={t('split.decrease', { name: p.displayName })}
                disabled={p.weight <= 1}
                onPress={() => update((d) => updateParticipant(d, p.id, { weight: Math.max(1, p.weight - 1) }))}
              />
              <Text variant="bodyStrong" accessibilityLabel={`${t('split.portion')} ${p.weight}`}>
                {p.weight}
              </Text>
              <IconButton
                icon="add-circle-outline"
                accessibilityLabel={t('split.increase', { name: p.displayName })}
                disabled={p.weight >= 100}
                onPress={() => update((d) => updateParticipant(d, p.id, { weight: Math.min(100, p.weight + 1) }))}
                testID={`bill-weight-plus-${p.userId ?? p.id}`}
              />
            </View>
          ))}
        </Card>
      ) : null}

      {draft.splitMode === 'custom' ? (
        <Card>
          {draft.participants.map((p) => (
            <AmountInput
              key={p.id}
              label={p.displayName}
              value={p.customAmountMinor ?? null}
              onChange={(v) => update((d) => updateParticipant(d, p.id, { customAmountMinor: v }))}
              keypad={false}
              testID={`bill-custom-${p.userId ?? p.id}`}
            />
          ))}
          <Text variant="caption" color={customSum === split.totalMinor ? 'positive' : 'warning'}>
            {t('split.customRemaining', { amount: formatMoney(split.totalMinor - customSum) })}
          </Text>
        </Card>
      ) : null}

      {draft.splitMode === 'percentage' ? (
        <Card>
          {draft.participants.map((p) => (
            <PercentField key={p.id} person={p} onChange={(bps) => update((d) => updateParticipant(d, p.id, { percentageBps: bps }))} />
          ))}
          <Text variant="caption" color={percentSum === 10_000 ? 'positive' : 'warning'}>
            {t('split.percentRemaining', { percent: formatPercent(10_000 - percentSum) || '0' })}
          </Text>
        </Card>
      ) : null}

      {weightsFor ? <WeightsSheet item={weightsFor} draft={draft} onClose={() => setWeightsFor(null)} update={update} /> : null}
    </View>
  );
}

function PercentField({ person, onChange }: { person: DraftParticipant; onChange: (bps: number | null) => void }) {
  const { t } = useT('bills');
  const [text, setText] = useState(formatPercent(person.percentageBps));
  return (
    <TextField
      label={person.displayName}
      placeholder={t('split.percentPlaceholder')}
      value={text}
      keyboardType="decimal-pad"
      onChangeText={(v) => {
        setText(v);
        onChange(v.trim() ? parsePercent(v) : null);
      }}
      right={<Text color="textMuted">%</Text>}
      testID={`bill-percent-${person.userId ?? person.id}`}
    />
  );
}
