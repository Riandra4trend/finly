// Circle tab "Rekening" (F6, F7 settings "which of my payment methods this
// circle can see"): switch my methods on or off for this circle (PIN to
// share, revoking is immediate), pick the default, and see members' shared
// methods masked.
import { useT } from '@finly/i18n/react';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { StepUpCancelled, useStepUp } from '@/features/identity/useStepUp';
import { errorMessage } from '@/lib/errors';
import { useRoom } from '@/lib/socket';
import type { CircleTabProps } from '@/registry/circleTabs';
import { Avatar, Badge, Button, Card, Divider, ListItem, QueryState, SectionHeader, SwitchRow, Text, toast, useTheme } from '@/ui';

import { invalidatePaymentMethods, pmApi, pmKeys, useCirclePaymentMethods, useSettlementRealtime } from './api';
import { kindIcon, methodTitle } from './components';

export default function CirclePaymentMethodsTab({ circleId }: CircleTabProps) {
  const { t } = useT('settlement');
  const { spacing } = useTheme();
  const queryClient = useQueryClient();
  const { withStepUp } = useStepUp();
  const data = useCirclePaymentMethods(circleId);
  const [pending, setPending] = useState<string | null>(null);
  useRoom('circle', circleId);
  useSettlementRealtime();

  const toggle = async (methodId: string, sharedCircleIds: string[], on: boolean) => {
    const next = on ? [...sharedCircleIds, circleId] : sharedCircleIds.filter((c) => c !== circleId);
    setPending(methodId);
    try {
      if (on) await withStepUp((token) => pmApi.setShares(methodId, next, token));
      else await pmApi.setShares(methodId, next);
      await queryClient.invalidateQueries({ queryKey: pmKeys.circle(circleId) });
      invalidatePaymentMethods(queryClient);
    } catch (e) {
      if (!(e instanceof StepUpCancelled)) toast.error(errorMessage(e, t));
    } finally {
      setPending(null);
    }
  };

  const makeDefault = async (methodId: string) => {
    try {
      await pmApi.setDefault(methodId, circleId, true);
      await queryClient.invalidateQueries({ queryKey: pmKeys.circle(circleId) });
      invalidatePaymentMethods(queryClient);
    } catch (e) {
      toast.error(errorMessage(e, t));
    }
  };

  return (
    <QueryState query={data}>
      {(d) => (
        <View style={{ gap: spacing.md }} testID="circle-payment-methods">
          <SectionHeader title={t('circle.mineTitle')} />
          <Text variant="caption" color="textMuted">
            {t('circle.mineHint')}
          </Text>
          <Card padded={false}>
            {d.mine.length === 0 ? (
              <View style={{ padding: spacing.lg }}>
                <Text variant="caption" color="textMuted">
                  {t('circle.mineEmpty')}
                </Text>
              </View>
            ) : (
              d.mine.map((m, i) => (
                <View key={m.id}>
                  {i > 0 ? <Divider inset={spacing.lg} /> : null}
                  <SwitchRow
                    icon={kindIcon(m.kind)}
                    label={methodTitle(m)}
                    hint={m.label ? m.masked : undefined}
                    value={m.sharedHere}
                    disabled={pending === m.id}
                    onValueChange={(on) => void toggle(m.id, m.sharedInCircleIds, on)}
                    testID={`circle-pm-mine-${i}`}
                  />
                  {m.sharedHere ? (
                    <View style={{ flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>
                      {m.defaultHere ? (
                        <Badge label={t('pm.default')} tone="primary" />
                      ) : (
                        <Button label={t('circle.setDefault')} size="sm" variant="ghost" onPress={() => void makeDefault(m.id)} testID={`circle-pm-default-${i}`} />
                      )}
                    </View>
                  ) : null}
                </View>
              ))
            )}
          </Card>
          <Button label={t('circle.manage')} icon="card-outline" variant="secondary" onPress={() => router.push('/payment-methods')} testID="circle-pm-manage" />

          <SectionHeader title={t('circle.othersTitle')} />
          {d.others.length === 0 ? (
            <Text variant="caption" color="textMuted">
              {t('circle.othersEmpty')}
            </Text>
          ) : (
            <Card padded={false}>
              {d.others.map((o, i) => (
                <View key={o.owner.id}>
                  {i > 0 ? <Divider inset={spacing.lg} /> : null}
                  {o.methods.map((m) => (
                    <ListItem
                      key={m.id}
                      title={`${o.owner.displayName} · ${m.masked}`}
                      subtitle={[m.label, m.holderName].filter(Boolean).join(' · ') || undefined}
                      left={<Avatar name={o.owner.displayName} uri={o.owner.avatarUrl} size={32} />}
                      right={m.isDefault ? <Badge label={t('pm.default')} tone="primary" /> : undefined}
                      testID={`circle-pm-other-${m.id}`}
                    />
                  ))}
                </View>
              ))}
            </Card>
          )}
        </View>
      )}
    </QueryState>
  );
}
