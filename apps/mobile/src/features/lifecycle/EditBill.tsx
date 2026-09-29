// Editing a published bill (F3 step 9): the bills editor's steps on a local
// draft (no autosave: nothing changes until the new version is published),
// then a reason and a per-person before/after preview. The API recalculates,
// posts adjustments for the differences only, and notifies the people affected.
import { newIdempotencyKey } from '@finly/api-client';
import { useT } from '@finly/i18n/react';
import type { BillDetail } from '@finly/validation';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { View } from 'react-native';

import { useBillContext } from '@/features/bills/api';
import { ItemsStep } from '@/features/bills/components/ItemsStep';
import { PeopleStep } from '@/features/bills/components/PeopleStep';
import { SplitStep } from '@/features/bills/components/SplitStep';
import { SummaryStep } from '@/features/bills/components/SummaryStep';
import { fromDetail, preview, publishBlockers, syncAutoPayer, toggleAssignment, toInput, type Draft } from '@/features/bills/draft';
import { isApiError } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { Amount, Button, Card, Divider, Screen, SegmentedControl, Sheet, Text, TextField, toast, useTheme } from '@/ui';

import { invalidateAfterBillChange, lifecycleApi } from './api';

const STEPS = ['items', 'people', 'split', 'summary'] as const;
type Step = (typeof STEPS)[number];

interface ShareChange {
  participantId: string;
  name: string;
  before: number;
  after: number;
  kind: 'changed' | 'added' | 'removed';
}

function shareChanges(bill: BillDetail, draft: Draft, split: ReturnType<typeof preview>): ShareChange[] {
  const before = new Map(bill.split.shares.map((s) => [s.participantId, s.totalMinor]));
  const after = new Map(split.shares.map((s) => [s.participantId, s.totalMinor]));
  const out: ShareChange[] = [];
  for (const p of draft.participants) {
    const was = before.get(p.id);
    const now = after.get(p.id) ?? 0;
    if (was === undefined) out.push({ participantId: p.id, name: p.displayName, before: 0, after: now, kind: 'added' });
    else if (was !== now) out.push({ participantId: p.id, name: p.displayName, before: was, after: now, kind: 'changed' });
  }
  for (const p of bill.participants) {
    if (p.status === 'active' && !draft.participants.some((d) => d.id === p.id)) {
      out.push({ participantId: p.id, name: p.displayName, before: before.get(p.id) ?? 0, after: 0, kind: 'removed' });
    }
  }
  return out;
}

export function EditBill({ bill }: { bill: BillDetail }) {
  const { t } = useT('lifecycle');
  const { t: tb } = useT('bills');
  const { spacing } = useTheme();
  const queryClient = useQueryClient();
  const context = useBillContext();
  const [draft, setDraft] = useState<Draft>(() => fromDetail(bill));
  const [step, setStep] = useState<Step>('items');
  const [dueOn, setDueOn] = useState<string | null>(bill.dueOn);
  const [saving, setSaving] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [reason, setReason] = useState('');
  const idempotencyKey = useRef(newIdempotencyKey());
  const meId = bill.me.participantId ?? undefined;
  const defaultAccount = context.data?.accounts[0]?.id ?? null;

  // The circle is fixed after publishing; "Saya bayar semua" follows the total like in the draft editor.
  const update = (fn: (d: Draft) => Draft) => setDraft((d) => syncAutoPayer({ ...fn(d), circleId: bill.circleId }, meId, defaultAccount));
  const split = useMemo(() => preview(draft), [draft]);
  const blockers = publishBlockers(draft, split);
  const changes = useMemo(() => shareChanges(bill, draft, split), [bill, draft, split]);

  const save = async () => {
    setSaving(true);
    try {
      await lifecycleApi.edit(bill.id, { reason: reason.trim(), draft: { ...toInput(draft, bill.version), expectedVersion: bill.version }, dueOn }, idempotencyKey.current);
      invalidateAfterBillChange(queryClient, bill.id, bill.circleId);
      toast.success(t('edit.saved'));
      setSheetOpen(false);
      router.replace(`/bills/${bill.id}`);
    } catch (error) {
      idempotencyKey.current = newIdempotencyKey();
      if (isApiError(error) && error.code === 'version_conflict') void queryClient.invalidateQueries({ queryKey: ['bills', bill.id] });
      toast.error(errorMessage(error, t));
    } finally {
      setSaving(false);
    }
  };

  const index = STEPS.indexOf(step);
  return (
    <Screen
      back={`/bills/${bill.id}`}
      title={t('edit.title')}
      subtitle={draft.title}
      testID="lifecycle-edit"
      footer={
        step === 'summary' ? (
          <Button
            label={t('edit.save')}
            icon="save-outline"
            onPress={() => setSheetOpen(true)}
            disabled={blockers.length > 0}
            fullWidth
            testID="lifecycle-edit-save"
          />
        ) : (
          <Button label={tb('editor.next')} onPress={() => setStep(STEPS[index + 1] ?? 'summary')} fullWidth testID="lifecycle-edit-next" />
        )
      }
    >
      <SegmentedControl<Step>
        value={step}
        onChange={setStep}
        options={STEPS.map((s) => ({ value: s, label: tb(`editor.steps.${s}`), testID: `lifecycle-edit-step-${s}` }))}
      />
      {step === 'items' ? <ItemsStep bill={bill} draft={draft} split={split} update={update} /> : null}
      {step === 'people' ? (
        <>
          {bill.circleId ? (
            <Text variant="small" color="textMuted">
              {t('edit.circleLocked')}
            </Text>
          ) : null}
          <PeopleStep draft={draft} split={split} context={context.data} meId={meId} update={update} />
        </>
      ) : null}
      {step === 'split' ? (
        <SplitStep draft={draft} split={split} update={update} onToggleAssignment={(itemId, participantId) => update((d) => toggleAssignment(d, itemId, participantId))} canSelfClaim={false} />
      ) : null}
      {step === 'summary' ? <SummaryStep bill={bill} draft={draft} split={split} update={update} dueOn={dueOn} setDueOn={setDueOn} /> : null}

      <Sheet visible={sheetOpen} onClose={() => setSheetOpen(false)} title={t('edit.saveTitle')} testID="lifecycle-edit-sheet">
        <View style={{ gap: spacing.md }}>
          <Text variant="label">{t('edit.changesTitle')}</Text>
          {changes.length === 0 ? (
            <Text variant="caption" color="textMuted">
              {t('edit.noChanges')}
            </Text>
          ) : (
            <Card padded={false} testID="lifecycle-edit-changes">
              {changes.map((c, i) => (
                <View key={c.participantId}>
                  {i > 0 ? <Divider /> : null}
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md }}>
                    <Text variant="body" style={{ flex: 1 }} numberOfLines={1}>
                      {c.kind === 'changed' ? c.name : `${c.name} (${t(`edit.${c.kind}`)})`}
                    </Text>
                    <Amount value={c.before} variant="caption" tone="muted" alwaysVisible />
                    <Text variant="caption">→</Text>
                    <Amount value={c.after} variant="bodyStrong" alwaysVisible testID={`lifecycle-edit-change-${i}`} />
                  </View>
                </View>
              ))}
            </Card>
          )}
          <Text variant="small" color="textMuted">
            {t('edit.paidNote')}
          </Text>
          <TextField label={t('edit.reason')} hint={t('edit.reasonHint')} value={reason} onChangeText={setReason} maxLength={200} testID="lifecycle-edit-reason" />
          <Button
            label={t('edit.submit')}
            icon="send-outline"
            onPress={() => void save()}
            loading={saving}
            disabled={reason.trim().length < 3 || blockers.length > 0}
            fullWidth
            testID="lifecycle-edit-submit"
          />
        </View>
      </Sheet>
    </Screen>
  );
}
