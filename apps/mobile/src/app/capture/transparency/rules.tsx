// Aturan otomatis (F1 items 8-9): auto-confirm rules per source ("Selalu
// konfirmasi GoPay di bawah Rp 100.000") and remembered account mappings.
import type { TFunction } from '@finly/i18n';
import { useT } from '@finly/i18n/react';
import type { AutoConfirmRuleView, Direction } from '@finly/validation';
import { useState } from 'react';
import { Switch, View } from 'react-native';

import { captureApi, invalidateCapture, useAccountMappings, useAutoConfirmRules } from '@/features/capture/api';
import { useCaptureRegistry } from '@/features/capture/pipeline';
import { Chip } from '@/features/money/components/Visuals';
import { errorMessage } from '@/lib/errors';
import { formatMoney } from '@/lib/money';
import { AmountInput, Button, Card, confirm, Divider, EmptyState, IconButton, ListItem, Screen, SectionHeader, SegmentedControl, Sheet, Text, toast, useTheme } from '@/ui';

type DirectionChoice = Direction | 'any';

function ruleText(r: AutoConfirmRuleView, t: TFunction): string {
  const direction = r.direction === 'out' ? t('rules.directionOut') : r.direction === 'in' ? t('rules.directionIn') : t('rules.directionAny');
  return r.maxAmountMinor !== null
    ? t('rules.ruleText', { source: r.sourceName, direction, amount: formatMoney(r.maxAmountMinor) })
    : t('rules.ruleTextNoLimit', { source: r.sourceName, direction });
}

export default function CaptureRulesScreen() {
  const { t } = useT('capture');
  const { spacing } = useTheme();
  const rules = useAutoConfirmRules();
  const mappings = useAccountMappings();
  const registry = useCaptureRegistry();
  const [adding, setAdding] = useState(false);
  const [sourceCode, setSourceCode] = useState<string | null>(null);
  const [direction, setDirection] = useState<DirectionChoice>('out');
  const [limit, setLimit] = useState<number | null>(10_000_000);
  const [busy, setBusy] = useState(false);
  const sources = (registry.data?.sources ?? []).filter((s) => s.enabled && (s.verified || s.isDemo));

  const run = async (fn: () => Promise<unknown>, message: string) => {
    setBusy(true);
    try {
      await fn();
      await invalidateCapture();
      toast.success(message);
      return true;
    } catch (error) {
      toast.error(errorMessage(error, t));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!sourceCode) return;
    const ok = await run(
      () => captureApi.createRule({ sourceCode, direction: direction === 'any' ? null : direction, maxAmountMinor: limit && limit > 0 ? limit : null }),
      t('rules.saved'),
    );
    if (ok) setAdding(false);
  };

  const remove = async (r: AutoConfirmRuleView) => {
    if (!(await confirm({ title: t('rules.deleteTitle'), body: ruleText(r, t), confirmLabel: t('common:actions.delete'), destructive: true }))) return;
    await run(() => captureApi.deleteRule(r.id), t('rules.deleted'));
  };

  return (
    <Screen title={t('screen.rules')} back="/capture/transparency" testID="capture-rules-screen">
      <SectionHeader title={t('rules.autoTitle')} action={<Button label={t('rules.add')} size="sm" variant="ghost" icon="add" onPress={() => setAdding(true)} testID="rules-add" />} />
      <Card padded={false}>
        <Text variant="caption" color="textMuted" style={{ padding: spacing.lg, paddingBottom: 0 }}>
          {t('rules.autoHint')}
        </Text>
        {(rules.data ?? []).length === 0 ? (
          <Text variant="body" color="textMuted" style={{ padding: spacing.lg }}>
            {t('rules.autoEmpty')}
          </Text>
        ) : (
          (rules.data ?? []).map((r, i) => (
            <View key={r.id}>
              {i > 0 ? <Divider inset={16} /> : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, gap: spacing.sm }} testID={`rule-${r.sourceCode}`}>
                <Text variant="body" style={{ flex: 1 }}>
                  {ruleText(r, t)}
                </Text>
                <Switch
                  value={r.enabled}
                  onValueChange={(enabled) => void run(() => captureApi.updateRule(r.id, { enabled }), t('rules.saved'))}
                  accessibilityLabel={t('rules.enabled')}
                />
                <IconButton icon="trash-outline" accessibilityLabel={t('common:actions.delete')} onPress={() => void remove(r)} color="negative" />
              </View>
            </View>
          ))
        )}
      </Card>

      <SectionHeader title={t('rules.mappingsTitle')} />
      <Card padded={false}>
        <Text variant="caption" color="textMuted" style={{ padding: spacing.lg, paddingBottom: 0 }}>
          {t('rules.mappingsHint')}
        </Text>
        {(mappings.data ?? []).length === 0 ? (
          <EmptyState icon="git-compare-outline" title={t('rules.mappingsEmpty')} />
        ) : (
          (mappings.data ?? []).map((m, i) => (
            <View key={m.id}>
              {i > 0 ? <Divider inset={16} /> : null}
              <ListItem
                title={`${m.sourceName} ${m.accountHint ? `•••• ${m.accountHint}` : `(${t('rules.anyHint')})`}`}
                subtitle={`→ ${m.account.name}`}
                left="git-compare-outline"
                right={<Button label={t('rules.forget')} size="sm" variant="ghost" onPress={() => void run(() => captureApi.deleteMapping(m.id), t('rules.forgotten'))} testID={`mapping-forget-${m.sourceCode}`} />}
                testID={`mapping-${m.sourceCode}`}
              />
            </View>
          ))
        )}
      </Card>

      <Sheet
        visible={adding}
        onClose={() => setAdding(false)}
        title={t('rules.add')}
        testID="rules-add-sheet"
        footer={<Button label={t('rules.save')} onPress={() => void save()} disabled={!sourceCode} loading={busy} fullWidth testID="rules-save" />}
      >
        <View style={{ gap: spacing.md }}>
          <Text variant="label">{t('rules.source')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {sources.map((s) => (
              <Chip key={s.code} label={s.name} selected={sourceCode === s.code} onPress={() => setSourceCode(s.code)} testID={`rules-source-${s.code}`} />
            ))}
          </View>
          <Text variant="label">{t('rules.direction')}</Text>
          <SegmentedControl
            options={[
              { value: 'out' as DirectionChoice, label: t('rules.directionOut') },
              { value: 'in' as DirectionChoice, label: t('rules.directionIn') },
              { value: 'any' as DirectionChoice, label: t('rules.directionAny') },
            ]}
            value={direction}
            onChange={setDirection}
            accessibilityLabel={t('rules.direction')}
          />
          <AmountInput label={t('rules.limit')} value={limit} onChange={setLimit} keypad={false} testID="rules-limit" />
        </View>
      </Sheet>
    </Screen>
  );
}
