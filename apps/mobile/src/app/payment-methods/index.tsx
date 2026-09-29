// "Rekening & e-wallet" (F6): my bank accounts, e-wallets and QRIS codes,
// masked, with who can see each one, reorder and archived ones on request.
import type { MyPaymentMethod } from '@finly/validation';
import { useT } from '@finly/i18n/react';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { invalidatePaymentMethods, pmApi, pmKeys, usePaymentMethods, useSettlementRealtime } from '@/features/payment-methods/api';
import { kindIcon, methodTitle } from '@/features/payment-methods/components';
import { errorMessage } from '@/lib/errors';
import { Badge, Button, Card, Divider, EmptyState, IconButton, ListItem, QueryState, Screen, Text, toast, useTheme } from '@/ui';

export default function PaymentMethodsScreen() {
  const { t } = useT('settlement');
  const { spacing } = useTheme();
  const queryClient = useQueryClient();
  const [showArchived, setShowArchived] = useState(false);
  const methods = usePaymentMethods(showArchived);
  useSettlementRealtime();

  const move = async (items: MyPaymentMethod[], index: number, delta: -1 | 1) => {
    const active = items.filter((m) => !m.archivedAt);
    const from = active.findIndex((m) => m.id === items[index]?.id);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= active.length) return;
    const ids = active.map((m) => m.id);
    [ids[from], ids[to]] = [ids[to] as string, ids[from] as string];
    try {
      const next = await pmApi.order(ids);
      queryClient.setQueryData(pmKeys.list(false), next);
      invalidatePaymentMethods(queryClient);
      toast.success(t('pm.orderSaved'));
    } catch (e) {
      toast.error(errorMessage(e, t));
    }
  };

  return (
    <Screen
      back="/akun"
      title={t('pm.title')}
      testID="payment-methods-screen"
      onRefresh={() => methods.refetch()}
      headerRight={<IconButton icon="add" accessibilityLabel={t('pm.addLong')} onPress={() => router.push('/payment-methods/new')} testID="payment-methods-add" />}
    >
      <Text variant="caption" color="textMuted">
        {t('pm.intro')}
      </Text>
      <QueryState
        query={methods}
        empty={{
          when: (d) => d.items.length === 0,
          render: () => (
            <EmptyState
              icon="card-outline"
              title={t('pm.empty')}
              body={t('pm.emptyBody')}
              action={{ label: t('pm.addLong'), onPress: () => router.push('/payment-methods/new'), testID: 'payment-methods-empty-add' }}
              testID="payment-methods-empty"
            />
          ),
        }}
      >
        {(data) => (
          <Card padded={false} testID="payment-methods-list">
            {data.items.map((m, i) => {
              const sharing = m.shares.length > 0 ? t('pm.sharedWith', { count: m.shares.length }) : t('pm.private');
              const subtitle = [m.label ? m.masked : null, m.holderName, sharing].filter(Boolean).join(' · ');
              return (
                <View key={m.id}>
                  {i > 0 ? <Divider inset={spacing.lg} /> : null}
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <View style={{ flex: 1 }}>
                      <ListItem
                        title={methodTitle(m)}
                        subtitle={subtitle}
                        left={kindIcon(m.kind)}
                        right={m.archivedAt ? <Badge label={t('pm.archived')} /> : m.isDefault ? <Badge label={t('pm.default')} tone="primary" /> : undefined}
                        href={`/payment-methods/${m.id}`}
                        testID={`payment-method-${i}`}
                      />
                    </View>
                    {!m.archivedAt && data.items.filter((x) => !x.archivedAt).length > 1 ? (
                      <View style={{ paddingRight: spacing.sm }}>
                        <IconButton icon="chevron-up" size={18} accessibilityLabel={t('pm.moveUp', { name: methodTitle(m) })} onPress={() => void move(data.items, i, -1)} testID={`payment-method-up-${i}`} />
                        <IconButton icon="chevron-down" size={18} accessibilityLabel={t('pm.moveDown', { name: methodTitle(m) })} onPress={() => void move(data.items, i, 1)} testID={`payment-method-down-${i}`} />
                      </View>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </Card>
        )}
      </QueryState>
      <Button label={t('pm.addLong')} icon="add" onPress={() => router.push('/payment-methods/new')} testID="payment-methods-add-button" />
      <Button
        label={showArchived ? t('pm.hideArchived') : t('pm.showArchived')}
        variant="ghost"
        onPress={() => setShowArchived((v) => !v)}
        testID="payment-methods-toggle-archived"
      />
    </Screen>
  );
}
