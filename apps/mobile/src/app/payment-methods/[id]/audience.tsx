// "Siapa yang bisa lihat" (F6): private, or shared with selected circles and
// exactly who is in them. Sharing asks for the PIN; revoking is immediate.
import { useT } from '@finly/i18n/react';
import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { StepUpCancelled, useStepUp } from '@/features/identity/useStepUp';
import { invalidatePaymentMethods, pmApi, pmKeys, useAudience, useSettlementRealtime } from '@/features/payment-methods/api';
import { Notice } from '@/features/payment-methods/components';
import { errorMessage } from '@/lib/errors';
import { Avatar, Card, Divider, QueryState, Screen, SwitchRow, Text, toast, useTheme } from '@/ui';

export default function PaymentMethodAudienceScreen() {
  const { t } = useT('settlement');
  const { spacing } = useTheme();
  const queryClient = useQueryClient();
  const { withStepUp } = useStepUp();
  const { id } = useLocalSearchParams<{ id: string }>();
  const audience = useAudience(id);
  const [pending, setPending] = useState<string | null>(null);
  useSettlementRealtime();

  const toggle = async (circleId: string, circleName: string, on: boolean) => {
    if (!id || !audience.data) return;
    const current = audience.data.circles.filter((c) => c.shared).map((c) => c.circleId);
    const next = on ? [...current, circleId] : current.filter((c) => c !== circleId);
    setPending(circleId);
    try {
      if (on) await withStepUp((token) => pmApi.setShares(id, next, token));
      else await pmApi.setShares(id, next);
      await queryClient.invalidateQueries({ queryKey: pmKeys.audience(id) });
      invalidatePaymentMethods(queryClient, [circleId]);
      toast.success(on ? t('audience.granted', { circle: circleName }) : t('audience.revoked', { circle: circleName }));
    } catch (e) {
      if (!(e instanceof StepUpCancelled)) toast.error(errorMessage(e, t));
    } finally {
      setPending(null);
    }
  };

  return (
    <Screen back={id ? `/payment-methods/${id}` : '/payment-methods'} title={t('audience.title')} testID="payment-method-audience-screen" onRefresh={() => audience.refetch()}>
      <QueryState query={audience}>
        {(a) => {
          const shared = a.circles.filter((c) => c.shared);
          return (
            <View style={{ gap: spacing.md }}>
              <Notice
                tone={shared.length > 0 ? 'info' : 'positive'}
                icon={shared.length > 0 ? 'people-outline' : 'lock-closed-outline'}
                title={shared.length > 0 ? t('audience.shared', { count: shared.length }) : t('audience.private')}
                body={t('audience.explain')}
                testID="audience-summary"
              />
              {a.circles.length === 0 ? (
                <Text variant="caption" color="textMuted">
                  {t('audience.noCircles')}
                </Text>
              ) : (
                <Card padded={false}>
                  {a.circles.map((c, i) => (
                    <View key={c.circleId}>
                      {i > 0 ? <Divider inset={spacing.lg} /> : null}
                      <SwitchRow
                        label={`${c.emoji ? `${c.emoji} ` : ''}${c.circleName}`}
                        hint={c.shared ? t('audience.members', { count: c.members.length }) : undefined}
                        value={c.shared}
                        disabled={pending === c.circleId}
                        onValueChange={(on) => void toggle(c.circleId, c.circleName, on)}
                        testID={`audience-circle-${i}`}
                      />
                      {c.shared && c.members.length > 0 ? (
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.md }}>
                          {c.members.map((m) => (
                            <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                              <Avatar name={m.displayName} uri={m.avatarUrl} size={24} />
                              <Text variant="small">{m.displayName}</Text>
                            </View>
                          ))}
                        </View>
                      ) : null}
                    </View>
                  ))}
                </Card>
              )}
            </View>
          );
        }}
      </QueryState>
    </Screen>
  );
}
