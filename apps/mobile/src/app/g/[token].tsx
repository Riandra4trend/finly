// Public guest bill page (/g/<token>, F21): no sign-in. Shows the bill, the
// guest's own items and amount, the payer's name and masked payment details
// only, and "Tandai sudah bayar", which notifies the payer. The token is the
// capability; the API never returns account numbers or other people's shares.
import { useT } from '@finly/i18n/react';
import type { GuestBillView } from '@finly/validation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ShareBreakdown } from '@/features/bills/components/ShareBreakdown';
import { formatDate } from '@/features/bills/format';
import { lifecycleApi, lifecycleKeys } from '@/features/lifecycle/api';
import { isApiError } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { formatMoney } from '@/lib/money';
import { Amount, Badge, Button, Card, Divider, EmptyState, ErrorState, LoadingState, Screen, SectionHeader, Text, toast, useTheme, type BadgeTone } from '@/ui';

const STATUS_TONE: Record<GuestBillView['obligations'][number]['status'], BadgeTone> = {
  open: 'negative',
  disputed: 'info',
  marked_paid: 'warning',
  confirmed: 'positive',
  forgiven: 'primary',
  cancelled: 'neutral',
};

function ObligationCard({ token, obligation, index }: { token: string; obligation: GuestBillView['obligations'][number]; index: number }) {
  const { t } = useT('lifecycle');
  const { spacing } = useTheme();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const name = obligation.creditor.displayName;
  const payable = obligation.status === 'open' || obligation.status === 'disputed';
  const markPaid = async () => {
    setBusy(true);
    try {
      const view = await lifecycleApi.guestMarkPaid(token, obligation.id);
      queryClient.setQueryData(lifecycleKeys.guestPage(token), view);
      toast.success(t('guestPage.marked', { name }));
    } catch (error) {
      toast.error(errorMessage(error, t));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card testID={`guest-obligation-${index}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Text variant="subheading" style={{ flex: 1 }}>
          {t('guestPage.payTo', { amount: formatMoney(obligation.amountMinor), name })}
        </Text>
        <Badge label={t(`guestPage.status.${obligation.status}`)} tone={STATUS_TONE[obligation.status]} testID={`guest-obligation-status-${index}`} />
      </View>
      <Text variant="label" color="textMuted">
        {t('guestPage.methods', { name })}
      </Text>
      {obligation.paymentMethods.length === 0 ? (
        <Text variant="caption" color="textMuted">
          {t('guestPage.noMethods', { name })}
        </Text>
      ) : (
        obligation.paymentMethods.map((m, i) => (
          <Text key={`${m.masked}-${i}`} variant="body" testID={`guest-method-${index}-${i}`}>
            {m.holderName ? `${m.masked} · ${m.holderName}` : m.masked}
          </Text>
        ))
      )}
      <Text variant="small" color="textMuted">
        {t('guestPage.askFull', { name })}
      </Text>
      {payable ? (
        <Button label={t('guestPage.markPaid')} icon="checkmark-circle-outline" onPress={() => void markPaid()} loading={busy} fullWidth testID={`guest-mark-paid-${index}`} />
      ) : null}
    </Card>
  );
}

export default function GuestBillPage() {
  const { t, locale } = useT('lifecycle');
  const { spacing } = useTheme();
  const { token } = useLocalSearchParams<{ token: string }>();
  const query = useQuery({
    queryKey: lifecycleKeys.guestPage(token ?? ''),
    queryFn: () => lifecycleApi.guestPage(token ?? ''),
    enabled: Boolean(token),
    retry: false,
  });

  if (query.isPending) {
    return (
      <Screen testID="guest-page-loading">
        <LoadingState />
      </Screen>
    );
  }
  if (query.isError) {
    const invalid = isApiError(query.error) && (query.error.status === 404 || query.error.status === 410 || query.error.status === 400);
    return (
      <Screen testID="guest-page-invalid">
        {invalid ? (
          <EmptyState icon="link-outline" title={t('guestPage.invalid')} body={t('guestPage.invalidBody')} />
        ) : (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        )}
      </Screen>
    );
  }
  const view = query.data;
  const outstanding = view.obligations.filter((o) => o.status === 'open' || o.status === 'disputed');
  const allDone = view.obligations.length > 0 && view.obligations.every((o) => o.status === 'confirmed' || o.status === 'forgiven');

  return (
    <Screen title={view.bill.title} subtitle={t('guestPage.title', { name: view.creatorName })} testID="guest-page" onRefresh={() => query.refetch()}>
      <Card testID="guest-page-header">
        <Text variant="heading">{t('guestPage.hello', { name: view.guest.name })}</Text>
        {view.bill.merchant ? <Text variant="body">{view.bill.merchant}</Text> : null}
        <Text variant="caption" color="textMuted">
          {formatDate(view.bill.occurredAt, locale, true)}
        </Text>
        {view.share ? (
          <>
            <Text variant="label" color="textMuted">
              {t('guestPage.yourShare')}
            </Text>
            <Amount value={view.share.totalMinor} variant="display" tone={outstanding.length > 0 ? 'negative' : 'default'} alwaysVisible testID="guest-share-total" />
          </>
        ) : null}
      </Card>

      {view.bill.status === 'void' ? (
        <Card testID="guest-page-void">
          <Text variant="bodyStrong" color="warning">
            {t('guestPage.voided')}
          </Text>
        </Card>
      ) : null}
      {!view.share && view.bill.status !== 'void' ? (
        <Card>
          <Text variant="body">{t('guestPage.noShare')}</Text>
        </Card>
      ) : null}
      {allDone ? (
        <Card testID="guest-page-done">
          <Text variant="bodyStrong" color="positive">
            {t('guestPage.allDone')}
          </Text>
        </Card>
      ) : null}

      {view.bill.status !== 'void' ? view.obligations.map((o, i) => <ObligationCard key={o.id} token={token ?? ''} obligation={o} index={i} />) : null}

      {view.share ? (
        <>
          <SectionHeader title={t('guestPage.breakdown')} />
          <Card>
            <ShareBreakdown share={view.share} testID="guest-breakdown" />
          </Card>
        </>
      ) : null}

      <View style={{ gap: spacing.xs, alignItems: 'center' }}>
        <Divider />
        {view.expiresAt ? (
          <Text variant="small" color="textMuted">
            {t('guestPage.expires', { date: formatDate(view.expiresAt, locale) })}
          </Text>
        ) : null}
        <Text variant="small" color="textMuted" align="center">
          {t('guestPage.footer')}
        </Text>
      </View>
    </Screen>
  );
}
