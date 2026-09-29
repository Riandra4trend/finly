// Self-claim (F3 step 6): a participant taps the items they ordered while the
// draft is open. Each tap is one atomic claim on the server; everyone's
// screen refreshes through bill:updated in room bill:<id>.
import { useT } from '@finly/i18n/react';
import type { BillDetail } from '@finly/validation';
import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { api } from '@/lib/api';
import { Amount, Avatar, Badge, Card, Icon, Screen, Text, toast, useTheme } from '@/ui';

import { billKeys } from './api';
import { fromDetail, itemNet, preview, toggleAssignment } from './draft';

export function ClaimView({ bill }: { bill: BillDetail }) {
  const { t } = useT('bills');
  const { colors, spacing, radius } = useTheme();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<Set<string>>(new Set());
  const meId = bill.me.participantId;
  const draft = useMemo(() => fromDetail(bill), [bill]);
  const split = useMemo(() => preview(draft), [draft]);
  const myShare = split.shares.find((s) => s.participantId === meId)?.totalMinor ?? 0;
  const creator = bill.creator.displayName;

  const toggle = async (itemId: string, claimed: boolean) => {
    if (!meId || pending.has(itemId)) return;
    setPending((s) => new Set(s).add(itemId));
    // Optimistic: show the tap right away, the refetch confirms it.
    queryClient.setQueryData<BillDetail>(billKeys.detail(bill.id), (old) => {
      if (!old) return old;
      const next = toggleAssignment(fromDetail(old), itemId, meId);
      return { ...old, items: old.items.map((i) => ({ ...i, assignments: next.items.find((x) => x.id === i.id)?.assignments ?? i.assignments })) };
    });
    try {
      await api.post(`/v1/bills/${bill.id}/claims`, { itemId, claimed });
    } catch {
      toast.error(t('claim.claimFailed'));
    } finally {
      setPending((s) => {
        const n = new Set(s);
        n.delete(itemId);
        return n;
      });
      void queryClient.invalidateQueries({ queryKey: billKeys.detail(bill.id) });
    }
  };

  return (
    <Screen back="/patungan" title={t('claim.title')} subtitle={t('claim.subtitle', { name: creator })} testID="bill-claim-screen">
      <Badge label={t('status.claiming')} tone="info" />
      <Text variant="caption" color="textMuted">
        {t('claim.hint', { name: creator })}
      </Text>
      <Card testID="bill-claim-estimate">
        <Text variant="label" color="textMuted">
          {t('claim.estimate')}
        </Text>
        <Amount value={myShare} variant="title" alwaysVisible testID="bill-claim-my-share" />
      </Card>
      {bill.items.map((item, index) => {
        const mine = item.assignments.some((a) => a.participantId === meId);
        const owners = item.assignments.map((a) => bill.participants.find((p) => p.id === a.participantId)).filter((p) => p !== undefined);
        return (
          <Pressable
            key={item.id}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: mine, busy: pending.has(item.id) }}
            accessibilityLabel={`${item.name}, ${mine ? t('claim.mine') : ''}`}
            onPress={() => void toggle(item.id, !mine)}
            testID={`bill-claim-item-${index}`}
            style={({ pressed }) => ({
              borderRadius: radius.lg,
              borderWidth: 2,
              borderColor: mine ? colors.primary : colors.border,
              backgroundColor: pressed ? colors.surfaceAlt : mine ? colors.primarySoft : colors.surface,
              padding: spacing.lg,
              gap: spacing.sm,
            })}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Icon name={mine ? 'checkbox' : 'square-outline'} color={mine ? 'primary' : 'textMuted'} />
              <Text variant="bodyStrong" style={{ flex: 1 }} numberOfLines={2}>
                {item.qty > 1 ? `${item.qty}× ${item.name}` : item.name}
              </Text>
              <Amount value={itemNet(item)} variant="bodyStrong" alwaysVisible />
            </View>
            {owners.length > 0 ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, alignItems: 'center' }}>
                {owners.map((p) => (
                  <Avatar key={p.id} name={p.displayName} uri={p.avatarUrl} size={24} />
                ))}
                {owners.length > 1 ? (
                  <Text variant="small" color="textMuted">
                    {t('split.sharedBy', { count: owners.length })}
                  </Text>
                ) : null}
              </View>
            ) : (
              <Text variant="small" color="textSubtle">
                {t('split.unassigned')}
              </Text>
            )}
          </Pressable>
        );
      })}
    </Screen>
  );
}
