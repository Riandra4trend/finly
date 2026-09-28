// /bills/new: start a split bill. Entry points (F3): manual, scan (the
// receipts stream's /bills/<id>/scan), in a circle (?circleId=), and
// "Split tagihan ini" from a transaction (?fromTransaction=<entry id>),
// which creates the draft right away with the amount and paying account.
import { useT } from '@finly/i18n/react';
import { useMutation } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { createBill, useBillContext } from '@/features/bills/api';
import { Chip, ChipRow } from '@/features/bills/components/Chip';
import { errorMessage } from '@/lib/errors';
import { newIdempotencyKey } from '@/lib/api';
import { Card, ErrorState, ListItem, LoadingState, Screen, SectionHeader, SwitchRow, Text } from '@/ui';

export default function NewBillScreen() {
  const { t } = useT('bills');
  const params = useLocalSearchParams<{ fromTransaction?: string; circleId?: string }>();
  const context = useBillContext();
  const [circleId, setCircleId] = useState<string | null>(params.circleId ?? null);
  const [selfClaim, setSelfClaim] = useState<boolean | null>(null);
  // One key per screen visit: a retried create returns the same draft.
  const key = useRef(newIdempotencyKey());

  const create = useMutation({
    mutationFn: (next: 'edit' | 'scan') =>
      createBill(
        {
          circleId: params.fromTransaction ? null : circleId,
          fromTransactionId: params.fromTransaction ?? null,
          selfClaim: circleId ? (selfClaim ?? undefined) : false,
        },
        `${key.current}:${next}`,
      ).then((created) => ({ ...created, next })),
    onSuccess: ({ id, next }) => router.replace(next === 'scan' ? `/bills/${id}/scan` : `/bills/${id}`),
  });

  const { mutate } = create;
  const fromTransaction = params.fromTransaction;
  const started = useRef(false);
  useEffect(() => {
    // Once per visit, also when effects run twice in development.
    if (!fromTransaction || started.current) return;
    started.current = true;
    mutate('edit');
  }, [fromTransaction, mutate]);

  if (fromTransaction) {
    return (
      <Screen back="/patungan" title={t('new.fromTransaction')} testID="bill-new-screen">
        {create.isError ? (
          <ErrorState error={create.error} onRetry={() => mutate('edit')} />
        ) : (
          <LoadingState label={t('new.creating')} />
        )}
      </Screen>
    );
  }

  const circles = (context.data?.circles ?? []).filter((c) => c.canCreateBills);
  const selectedCircle = circles.find((c) => c.id === circleId) ?? null;
  const selfClaimValue = selfClaim ?? selectedCircle?.settings.selfClaimDefault ?? false;

  return (
    <Screen back="/patungan" title={t('new.title')} testID="bill-new-screen">
      <SectionHeader title={t('new.whereTitle')} />
      {context.isPending ? (
        <LoadingState />
      ) : (
        <ChipRow>
          <Chip label={t('new.noCircle')} selected={circleId === null} onPress={() => setCircleId(null)} testID="bill-new-circle-none" />
          {circles.map((c) => (
            <Chip
              key={c.id}
              label={`${c.emoji ? `${c.emoji} ` : ''}${c.name}`}
              selected={circleId === c.id}
              onPress={() => setCircleId(c.id)}
              testID={`bill-new-circle-${c.id}`}
            />
          ))}
        </ChipRow>
      )}
      {selectedCircle ? (
        <Card padded={false}>
          <SwitchRow
            label={t('new.selfClaim')}
            hint={t('new.selfClaimHint')}
            icon="hand-left-outline"
            value={selfClaimValue}
            onValueChange={setSelfClaim}
            testID="bill-new-self-claim"
          />
        </Card>
      ) : null}
      <SectionHeader title={t('new.howTitle')} />
      <Card padded={false}>
        <ListItem
          title={t('new.scan')}
          subtitle={t('new.scanHint')}
          left="scan-outline"
          chevron
          disabled={create.isPending}
          onPress={() => create.mutate('scan')}
          testID="bill-new-scan"
        />
        <ListItem
          title={t('new.manual')}
          subtitle={t('new.manualHint')}
          left="create-outline"
          chevron
          disabled={create.isPending}
          onPress={() => create.mutate('edit')}
          testID="bill-new-manual"
        />
      </Card>
      {create.isPending ? <LoadingState label={t('new.creating')} /> : null}
      {create.isError ? (
        <Text variant="caption" color="negative" accessibilityRole="alert">
          {errorMessage(create.error, t)}
        </Text>
      ) : null}
    </Screen>
  );
}
