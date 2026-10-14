// The creator's draft editor (F3 steps 3 to 8): Rincian, Peserta, Pembagian,
// Ringkasan; autosave; self-claim toggles through the claims endpoint;
// publish with expectedVersion.
import { useT } from '@finly/i18n/react';
import { BillDetail } from '@finly/validation';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { Button, confirm, Screen, SegmentedControl, Text, toast, useLayout, useTheme } from '@/ui';

import { billKeys, useBillContext } from './api';
import { DuplicateWarning } from './components/DuplicateWarning';
import { ItemsStep } from './components/ItemsStep';
import { LiveSummary } from './components/LiveSummary';
import { PeopleStep } from './components/PeopleStep';
import { SplitStep } from './components/SplitStep';
import { SummaryStep } from './components/SummaryStep';
import { isAutoPayer, preview, publishBlockers, syncAutoPayer, toggleAssignment, type Draft } from './draft';
import { useDraftEditor } from './useDraftEditor';

const STEPS = ['items', 'people', 'split', 'summary'] as const;
type Step = (typeof STEPS)[number];

export function BillEditor({ bill }: { bill: BillDetail }) {
  const { t } = useT('bills');
  const { spacing } = useTheme();
  const { width, sideNavWidth } = useLayout();
  // Desktop and large tablets: the steps on the left, the live per-person split on the right.
  const twoPane = width - sideNavWidth >= 1000;
  const queryClient = useQueryClient();
  const context = useBillContext();
  const editor = useDraftEditor(bill);
  const { draft, saveState, saveError, saveNow, update: rawUpdate } = editor;
  const [step, setStep] = useState<Step>(bill.items.length > 0 ? 'people' : 'items');
  const [dueOn, setDueOn] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const meId = bill.me.participantId ?? undefined;
  const defaultAccount = context.data?.accounts[0]?.id ?? null;

  // Every edit keeps "Saya bayar semua" equal to the total.
  const update = (fn: (d: Draft) => Draft) => rawUpdate((d) => syncAutoPayer(fn(d), meId, defaultAccount));
  const split = useMemo(() => preview(draft), [draft]);
  // A draft from a receipt scan has no payer yet: default to me with my first account.
  const needsPayer = context.isSuccess && isAutoPayer(draft, meId) && draft.payers.length === 0 && split.totalMinor > 0;
  useEffect(() => {
    if (needsPayer) rawUpdate((d) => syncAutoPayer(d, meId, defaultAccount));
  }, [needsPayer, rawUpdate, meId, defaultAccount]);
  const blockers = publishBlockers(draft, split);
  const canSelfClaim = draft.participants.filter((p) => p.userId).length > 1;

  const toggle = (itemId: string, participantId: string) => {
    if (!draft.selfClaim) {
      update((d) => toggleAssignment(d, itemId, participantId));
      return;
    }
    // Self-claim: an atomic row change on the server, so members' claims are never overwritten.
    const claimed = !draft.items.find((i) => i.id === itemId)?.assignments.some((a) => a.participantId === participantId);
    editor.applyLocal((d) => toggleAssignment(d, itemId, participantId));
    api
      .post(`/v1/bills/${bill.id}/claims`, { itemId, participantId, claimed })
      .then(() => queryClient.invalidateQueries({ queryKey: billKeys.detail(bill.id) }))
      .catch((error: unknown) => {
        editor.applyLocal((d) => toggleAssignment(d, itemId, participantId));
        toast.error(errorMessage(error, t));
      });
  };

  const publish = async () => {
    setPublishing(true);
    try {
      await saveNow();
      // Never publish an older saved version than what the creator sees.
      if (!editor.isSaved()) throw new Error('draft_not_saved');
      const raw = await api.post<unknown>(`/v1/bills/${bill.id}/publish`, { expectedVersion: editor.version(), dueOn });
      queryClient.setQueryData(billKeys.detail(bill.id), BillDetail.parse(raw));
      void queryClient.invalidateQueries({ queryKey: ['bills', 'list'] });
      void queryClient.invalidateQueries({ queryKey: billKeys.summary });
      toast.success(t('summary.published'));
    } catch (error) {
      toast.error(errorMessage(error, t));
      void queryClient.invalidateQueries({ queryKey: billKeys.detail(bill.id) });
    } finally {
      setPublishing(false);
    }
  };

  const remove = async () => {
    const ok = await confirm({ title: t('editor.deleteDraftConfirm'), body: t('editor.deleteDraftBody'), confirmLabel: t('common:actions.delete'), destructive: true });
    if (!ok) return;
    try {
      await api.delete(`/v1/bills/${bill.id}`);
      queryClient.removeQueries({ queryKey: billKeys.detail(bill.id) });
      void queryClient.invalidateQueries({ queryKey: ['bills', 'list'] });
      toast.success(t('editor.deleted'));
      router.replace('/patungan');
    } catch (error) {
      toast.error(errorMessage(error, t));
    }
  };

  const index = STEPS.indexOf(step);
  const saveLabel =
    saveState === 'saving' ? t('editor.saving') : saveState === 'saved' ? t('editor.saved') : saveState === 'error' ? `${t('editor.saveFailed')}: ${errorMessage(saveError, t)}` : '';

  const body = (
    <>
      <SegmentedControl<Step>
        value={step}
        onChange={setStep}
        options={STEPS.map((s) => ({ value: s, label: t(`editor.steps.${s}`), testID: `bill-step-${s}` }))}
      />
      {saveState === 'error' ? (
        <Text variant="small" color="negative" accessibilityRole="alert" testID="bill-save-error">
          {errorMessage(saveError, t)}
        </Text>
      ) : null}
      <DuplicateWarning bill={bill} />
      {step === 'items' ? <ItemsStep bill={bill} draft={draft} split={split} update={update} /> : null}
      {step === 'people' ? <PeopleStep draft={draft} split={split} context={context.data} meId={meId} update={update} /> : null}
      {step === 'split' ? <SplitStep draft={draft} split={split} update={update} onToggleAssignment={toggle} canSelfClaim={canSelfClaim} /> : null}
      {step === 'summary' ? <SummaryStep bill={bill} draft={draft} split={split} update={update} dueOn={dueOn} setDueOn={setDueOn} /> : null}
      {step === 'summary' ? <Button label={t('editor.deleteDraft')} variant="ghost" icon="trash-outline" onPress={() => void remove()} testID="bill-delete-draft" /> : null}
    </>
  );

  return (
    <Screen
      back="/patungan"
      title={draft.title || t('new.title')}
      subtitle={saveLabel || undefined}
      width={twoPane ? 'wide' : 'form'}
      scroll={!twoPane}
      testID="bill-editor"
      footer={
        <View style={{ gap: spacing.sm }}>
          {saveState === 'error' ? <Button label={t('editor.retrySave')} variant="secondary" onPress={() => void saveNow()} testID="bill-retry-save" /> : null}
          {step === 'summary' ? (
            <Button
              label={t('summary.publish')}
              icon="send-outline"
              onPress={() => void publish()}
              loading={publishing}
              disabled={blockers.length > 0}
              fullWidth
              testID="bill-publish"
            />
          ) : (
            <Button label={t('editor.next')} onPress={() => setStep(STEPS[index + 1] ?? 'summary')} fullWidth testID="bill-next" />
          )}
        </View>
      }
    >
      {twoPane ? (
        <View style={{ flex: 1, flexDirection: 'row', gap: spacing.xl }}>
          <ScrollView style={{ flex: 1, minWidth: 0 }} contentContainerStyle={{ gap: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xl }} keyboardShouldPersistTaps="handled">
            {body}
          </ScrollView>
          <ScrollView style={{ width: 340, flexGrow: 0 }} contentContainerStyle={{ paddingTop: spacing.sm, paddingBottom: spacing.xl }}>
            <LiveSummary draft={draft} split={split} />
          </ScrollView>
        </View>
      ) : (
        body
      )}
    </Screen>
  );
}
