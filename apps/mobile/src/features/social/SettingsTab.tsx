// Circle tab "Pengaturan" (F7): circle info, split defaults (CircleSettings:
// default split mode, rounding unit, who creates bills, self-claim, reminder
// days, simplify debts), join approval, archive/restore and report.
import type { CircleDetail, CircleSettings, CircleType, CircleUpdate } from '@finly/validation';
import { useT } from '@finly/i18n/react';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { errorMessage } from '@/lib/errors';
import type { CircleTabProps } from '@/registry/circleTabs';
import { Button, Card, confirm, Divider, QueryState, SectionHeader, SwitchRow, Text, TextField, toast, useTheme } from '@/ui';

import { invalidateSocial, socialApi, socialKeys, useCircle } from './api';
import { ChoiceChips, EMOJI_CHOICES } from './components';
import { ReportSheet } from './ReportSheet';

const SPLIT_MODES: CircleSettings['defaultSplitMode'][] = ['by_item', 'equal', 'custom', 'percentage'];
const ROUNDING: CircleSettings['roundingUnit'][] = [100, 10_000, 50_000, 100_000];
const REMINDER_CHOICES = [1, 2, 3, 5, 7, 14];
const TYPES: CircleType[] = ['friends', 'trip', 'household', 'office', 'other'];

function InfoCard({ circle, editable, onSave }: { circle: CircleDetail; editable: boolean; onSave: (patch: CircleUpdate) => Promise<void> }) {
  const { t } = useT('social');
  const { spacing } = useTheme();
  const [name, setName] = useState(circle.name);
  const [emoji, setEmoji] = useState(circle.emoji ?? '');
  const [type, setType] = useState<CircleType>(circle.type);
  const [saving, setSaving] = useState(false);
  const dirty = name.trim() !== circle.name || (emoji || null) !== circle.emoji || type !== circle.type;
  const save = async () => {
    setSaving(true);
    try {
      await onSave({ name: name.trim(), emoji: emoji || null, type, expectedVersion: circle.version });
    } finally {
      setSaving(false);
    }
  };
  return (
    <Card>
      <View style={{ gap: spacing.md }}>
        <TextField label={t('settings.name')} value={name} onChangeText={setName} editable={editable} maxLength={60} testID="circle-settings-name" />
        <ChoiceChips options={EMOJI_CHOICES.map((e) => ({ value: e, label: e }))} value={emoji} onChange={setEmoji} disabled={!editable} />
        <ChoiceChips options={TYPES.map((v) => ({ value: v, label: t(`types.${v}`) }))} value={type} onChange={setType} disabled={!editable} />
        {editable ? (
          <Button label={t('settings.save')} onPress={() => void save()} loading={saving} disabled={!dirty || !name.trim()} testID="circle-settings-save" />
        ) : null}
      </View>
    </Card>
  );
}

export default function SettingsTab({ circleId }: CircleTabProps) {
  const { t } = useT('social');
  const { spacing } = useTheme();
  const queryClient = useQueryClient();
  const circle = useCircle(circleId);
  const [reportOpen, setReportOpen] = useState(false);

  const update = async (patch: CircleUpdate) => {
    try {
      const next = await socialApi.updateCircle(circleId, patch);
      queryClient.setQueryData(socialKeys.circle(circleId), next);
      invalidateSocial(queryClient, circleId);
      toast.success(t('settings.saved'));
    } catch (e) {
      toast.error(errorMessage(e, t));
      void circle.refetch();
    }
  };
  const setSetting = (patch: Partial<CircleSettings>) => update({ settings: patch });

  return (
    <QueryState query={circle}>
      {(c) => {
        const editable = (c.myRole === 'owner' || c.myRole === 'admin') && !c.isArchived;
        const s = c.settings;
        const toggleDay = (day: number) => {
          const days = s.reminderDays.includes(day) ? s.reminderDays.filter((d) => d !== day) : [...s.reminderDays, day].sort((a, b) => a - b);
          void setSetting({ reminderDays: days });
        };
        const archive = async () => {
          const ok = await confirm({ title: t('settings.archiveConfirm', { name: c.name }), body: t('settings.archiveBody'), confirmLabel: t('settings.archive'), destructive: true });
          if (!ok) return;
          try {
            await socialApi.archiveCircle(circleId);
            toast.success(t('settings.archived'));
            invalidateSocial(queryClient, circleId);
            router.replace('/circle');
          } catch (e) {
            toast.error(errorMessage(e, t));
          }
        };
        const unarchive = async () => {
          try {
            const next = await socialApi.unarchiveCircle(circleId);
            queryClient.setQueryData(socialKeys.circle(circleId), next);
            invalidateSocial(queryClient, circleId);
            toast.success(t('settings.unarchived'));
          } catch (e) {
            toast.error(errorMessage(e, t));
          }
        };
        return (
          <View style={{ gap: spacing.md }} testID="circle-settings">
            {!editable && !c.isArchived ? (
              <Text variant="caption" color="textMuted">
                {t('settings.readOnly')}
              </Text>
            ) : null}
            <SectionHeader title={t('settings.info')} />
            {/* Remounts with fresh values whenever the circle changes (new version). */}
            <InfoCard key={c.version} circle={c} editable={editable} onSave={update} />

            <SectionHeader title={t('settings.split')} />
            <Card>
              <View style={{ gap: spacing.md }}>
                <Text variant="label" color="textMuted">
                  {t('settings.defaultSplitMode')}
                </Text>
                <ChoiceChips
                  options={SPLIT_MODES.map((m) => ({ value: m, label: t(`settings.splitModes.${m}`) }))}
                  value={s.defaultSplitMode}
                  onChange={(v) => void setSetting({ defaultSplitMode: v })}
                  disabled={!editable}
                  testIDPrefix="circle-settings-split"
                />
                <Text variant="label" color="textMuted">
                  {t('settings.roundingUnit')}
                </Text>
                <ChoiceChips
                  options={ROUNDING.map((r) => ({ value: r, label: t(`settings.rounding.${r}`) }))}
                  value={s.roundingUnit}
                  onChange={(v) => void setSetting({ roundingUnit: v })}
                  disabled={!editable}
                  testIDPrefix="circle-settings-rounding"
                />
                <Text variant="label" color="textMuted">
                  {t('settings.whoCanCreateBills')}
                </Text>
                <ChoiceChips
                  options={(['all_members', 'admins'] as const).map((v) => ({ value: v, label: t(`settings.whoCanCreate.${v}`) }))}
                  value={s.whoCanCreateBills}
                  onChange={(v) => void setSetting({ whoCanCreateBills: v })}
                  disabled={!editable}
                  testIDPrefix="circle-settings-creators"
                />
                <Text variant="label" color="textMuted">
                  {t('settings.reminderDays')}
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                  {REMINDER_CHOICES.map((day) => (
                    <Button
                      key={day}
                      label={t('settings.day', { day })}
                      size="sm"
                      variant={s.reminderDays.includes(day) ? 'primary' : 'secondary'}
                      disabled={!editable}
                      onPress={() => toggleDay(day)}
                      testID={`circle-settings-day-${day}`}
                    />
                  ))}
                </View>
                <Text variant="caption" color="textMuted">
                  {t('settings.reminderHint')}
                </Text>
              </View>
            </Card>
            <Card padded={false}>
              <SwitchRow
                label={t('settings.selfClaimDefault')}
                hint={t('settings.selfClaimHint')}
                value={s.selfClaimDefault}
                onValueChange={(v) => void setSetting({ selfClaimDefault: v })}
                disabled={!editable}
                testID="circle-settings-self-claim"
              />
              <Divider inset={spacing.lg} />
              <SwitchRow
                label={t('settings.simplifyDebts')}
                hint={t('settings.simplifyHint')}
                value={s.simplifyDebts}
                onValueChange={(v) => void setSetting({ simplifyDebts: v })}
                disabled={!editable}
                testID="circle-settings-simplify"
              />
            </Card>

            <SectionHeader title={t('settings.membership')} />
            <Card padded={false}>
              <SwitchRow
                label={t('settings.requiresApproval')}
                hint={t('settings.requiresApprovalHint')}
                value={c.requiresApproval}
                onValueChange={(v) => void update({ requiresApproval: v })}
                disabled={!editable}
                testID="circle-settings-approval"
              />
            </Card>
            <Text variant="caption" color="textMuted">
              {t('settings.paymentMethodsHint')}
            </Text>

            <SectionHeader title={t('settings.archiveSection')} />
            {c.myRole === 'owner' ? (
              c.isArchived ? (
                <Button label={t('settings.unarchive')} variant="secondary" onPress={() => void unarchive()} testID="circle-unarchive" />
              ) : (
                <View style={{ gap: spacing.sm }}>
                  {c.openObligationCount > 0 ? (
                    <Text variant="caption" color="warning" testID="circle-archive-blocked">
                      {t('settings.archiveBlocked', { count: c.openObligationCount })}
                    </Text>
                  ) : null}
                  <Button label={t('settings.archive')} variant="danger" disabled={c.openObligationCount > 0} onPress={() => void archive()} testID="circle-archive" />
                </View>
              )
            ) : (
              <Text variant="caption" color="textMuted">
                {t('settings.archiveOwnerOnly')}
              </Text>
            )}
            {c.myRole !== 'owner' ? <Button label={t('settings.report')} variant="ghost" size="sm" onPress={() => setReportOpen(true)} /> : null}
            <ReportSheet visible={reportOpen} onClose={() => setReportOpen(false)} target={{ type: 'circle', id: c.id, name: c.name }} />
          </View>
        );
      }}
    </QueryState>
  );
}
