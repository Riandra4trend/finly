// The lifecycle part of a published bill (F3 step 9, F7, F8, F21), rendered
// inside the bills stream's PublishedBill: void banner, "Bukan tagihanku",
// who declined, members who left the circle ("Sudah keluar"), guests and
// their links, "Bagikan info rekening", cancelling the bill, and the version
// history. Every action is authorized again by the API.
import { useT } from '@finly/i18n/react';
import type { BillDetail, BillGuest, BillLifecycle } from '@finly/validation';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { OBLIGATION_TONE, formatDate } from '@/features/bills/format';
import { errorMessage } from '@/lib/errors';
import { Amount, Avatar, Badge, Button, Card, Divider, ListItem, SectionHeader, Sheet, Text, TextField, toast, useTheme } from '@/ui';

import { invalidateAfterBillChange, lifecycleApi, lifecycleKeys, useBillGuests, useBillLifecycle } from './api';
import { shareText, useSharePaymentInfo } from './share';

function ReasonSheet({
  visible,
  onClose,
  title,
  body,
  label,
  hint,
  submitLabel,
  required,
  onSubmit,
  testID,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  body: string;
  label: string;
  hint: string;
  submitLabel: string;
  required: boolean;
  onSubmit: (reason: string) => Promise<void>;
  testID: string;
}) {
  const { spacing } = useTheme();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const valid = !required || reason.trim().length >= 3;
  const submit = async () => {
    setBusy(true);
    try {
      await onSubmit(reason.trim());
      setReason('');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={title} testID={testID}>
      <View style={{ gap: spacing.md }}>
        <Text variant="body" color="textMuted">
          {body}
        </Text>
        <TextField label={label} hint={hint} value={reason} onChangeText={setReason} maxLength={200} testID={`${testID}-reason`} />
        <Button label={submitLabel} variant="danger" onPress={() => void submit()} loading={busy} disabled={!valid} fullWidth testID={`${testID}-submit`} />
      </View>
    </Sheet>
  );
}

function GuestRow({ bill, guest, index }: { bill: BillDetail; guest: BillGuest; index: number }) {
  const { t, locale } = useT('lifecycle');
  const { t: tb } = useT('bills');
  const { spacing } = useTheme();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const status = guest.obligations[0]?.status;
  const linkText = guest.link
    ? guest.link.active
      ? guest.link.lastUsedAt
        ? t('guests.linkOpened', { date: formatDate(guest.link.lastUsedAt, locale, true) })
        : t('guests.linkActive', { date: formatDate(guest.link.expiresAt ?? guest.link.createdAt, locale) })
      : t('guests.linkInactive')
    : t('guests.linkNone');

  const shareLink = async () => {
    setBusy(true);
    try {
      const link = await lifecycleApi.createGuestLink(bill.id, guest.participantId);
      void queryClient.invalidateQueries({ queryKey: lifecycleKeys.guests(bill.id) });
      if ((await shareText(t('guests.message', { name: guest.name, title: bill.title, url: link.url }))) === 'copied') toast.success(t('guests.copied'));
    } catch (error) {
      toast.error(errorMessage(error, t));
    } finally {
      setBusy(false);
    }
  };
  const revoke = async () => {
    setBusy(true);
    try {
      await lifecycleApi.revokeGuestLink(bill.id, guest.participantId);
      void queryClient.invalidateQueries({ queryKey: lifecycleKeys.guests(bill.id) });
      toast.success(t('guests.revoked'));
    } catch (error) {
      toast.error(errorMessage(error, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: spacing.sm, padding: spacing.md }} testID={`lifecycle-guest-${index}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Avatar name={guest.name} size={36} />
        <View style={{ flex: 1, gap: spacing.xxs }}>
          <Text variant="bodyStrong">{guest.name}</Text>
          <Text variant="small" color="textMuted">
            {linkText}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end', gap: spacing.xxs }}>
          <Amount value={guest.shareMinor} variant="bodyStrong" />
          {status ? <Badge label={tb(`obligation.${status}`)} tone={OBLIGATION_TONE[status]} testID={`lifecycle-guest-status-${index}`} /> : null}
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
        <Button
          label={guest.link?.active ? t('guests.newLink') : t('guests.share')}
          icon="share-social-outline"
          size="sm"
          variant="secondary"
          onPress={() => void shareLink()}
          loading={busy}
          testID={`lifecycle-guest-share-${index}`}
        />
        {guest.link?.active ? <Button label={t('guests.revoke')} size="sm" variant="ghost" onPress={() => void revoke()} disabled={busy} testID={`lifecycle-guest-revoke-${index}`} /> : null}
      </View>
    </View>
  );
}

function GuestSection({ bill }: { bill: BillDetail }) {
  const { t } = useT('lifecycle');
  const guests = useBillGuests(bill.id, true);
  const items = guests.data?.items ?? [];
  if (items.length === 0) return null;
  return (
    <>
      <SectionHeader title={t('guests.title')} />
      <Card padded={false} testID="lifecycle-guests">
        <View style={{ padding: 12 }}>
          <Text variant="caption" color="textMuted">
            {t('guests.hint')}
          </Text>
        </View>
        {items.map((g, i) => (
          <View key={g.participantId}>
            <Divider />
            <GuestRow bill={bill} guest={g} index={i} />
          </View>
        ))}
      </Card>
    </>
  );
}

function History({ lifecycle }: { lifecycle: BillLifecycle }) {
  const { t, locale } = useT('lifecycle');
  if (lifecycle.versions.length < 2) return null;
  return (
    <>
      <SectionHeader title={t('panel.historyTitle')} />
      <Card padded={false} testID="lifecycle-history">
        {lifecycle.versions.map((v, i) => (
          <View key={v.version}>
            {i > 0 ? <Divider /> : null}
            <ListItem
              title={`${t('panel.historyRow', { version: v.version })} · ${formatDate(v.createdAt, locale, true)}`}
              subtitle={v.reason === 'published' || !v.reason ? t('panel.historyPublished') : v.reason}
              right={v.totalMinor != null ? <Amount value={v.totalMinor} variant="body" /> : undefined}
              testID={`lifecycle-version-${v.version}`}
            />
          </View>
        ))}
      </Card>
    </>
  );
}

export function BillLifecyclePanel({ bill }: { bill: BillDetail }) {
  const { t, locale } = useT('lifecycle');
  const { spacing } = useTheme();
  const queryClient = useQueryClient();
  const query = useBillLifecycle(bill.id);
  const [sheet, setSheet] = useState<'decline' | 'void' | null>(null);
  const sharing = useSharePaymentInfo();
  const lifecycle = query.data;
  if (!lifecycle) return null;

  const decline = async (reason: string) => {
    try {
      await lifecycleApi.decline(bill.id, reason || null);
      setSheet(null);
      toast.success(t('decline.done'));
      invalidateAfterBillChange(queryClient, bill.id, bill.circleId);
    } catch (error) {
      toast.error(errorMessage(error, t));
    }
  };
  const cancelBill = async (reason: string) => {
    try {
      await lifecycleApi.void(bill.id, reason);
      setSheet(null);
      toast.success(t('void.done'));
      invalidateAfterBillChange(queryClient, bill.id, bill.circleId);
    } catch (error) {
      toast.error(errorMessage(error, t));
    }
  };

  return (
    <View style={{ gap: spacing.lg }} testID="lifecycle-panel">
      {lifecycle.status === 'void' ? (
        <Card testID="lifecycle-void-banner">
          <Badge label={t('panel.voidedTitle')} tone="negative" />
          <Text variant="body">{t('panel.voidedBody', { date: lifecycle.voidedAt ? formatDate(lifecycle.voidedAt, locale) : '', reason: lifecycle.voidReason ?? '-' })}</Text>
        </Card>
      ) : null}
      {lifecycle.myParticipantStatus === 'declined' ? (
        <Card testID="lifecycle-declined-me">
          <Text variant="body">{t('panel.declinedMe')}</Text>
        </Card>
      ) : null}
      {lifecycle.myParticipantStatus === 'removed' ? (
        <Card>
          <Text variant="body">{t('panel.removedMe')}</Text>
        </Card>
      ) : null}

      {lifecycle.declined.length > 0 && lifecycle.canEdit ? (
        <Card testID="lifecycle-declined">
          <Text variant="bodyStrong">{t('panel.declinedTitle')}</Text>
          {lifecycle.declined.map((d) => (
            <View key={d.participantId}>
              <Text variant="body">{t('panel.declinedRow', { name: d.displayName })}</Text>
              {d.reason ? (
                <Text variant="caption" color="textMuted">
                  {t('panel.declinedReason', { reason: d.reason })}
                </Text>
              ) : null}
            </View>
          ))}
          <Button label={t('panel.reallocate')} icon="create-outline" size="sm" onPress={() => router.push(`/bills/${bill.id}/edit`)} testID="lifecycle-reallocate" />
        </Card>
      ) : null}

      {lifecycle.leftMembers.length > 0 ? (
        <Card testID="lifecycle-left">
          <Text variant="bodyStrong">{t('panel.leftTitle')}</Text>
          {lifecycle.leftMembers.map((m) => (
            <View key={m.participantId} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Text variant="body" style={{ flex: 1 }}>
                {m.displayName}
              </Text>
              <Badge label={t('panel.leftBadge')} tone="warning" />
              <Amount value={m.outstandingMinor} variant="body" />
            </View>
          ))}
          <Text variant="small" color="textMuted">
            {t('panel.leftHint')}
          </Text>
        </Card>
      ) : null}

      {lifecycle.simplifiedObligationCount > 0 && bill.circleId ? (
        <Card>
          <Text variant="caption">{t('panel.simplified', { count: lifecycle.simplifiedObligationCount })}</Text>
          <Button label={t('panel.openBalances')} size="sm" variant="ghost" onPress={() => router.push(`/circles/${bill.circleId}?tab=lifecycle.balances`)} />
        </Card>
      ) : null}

      {lifecycle.canManageGuests ? <GuestSection bill={bill} /> : null}

      <View style={{ gap: spacing.sm }}>
        {lifecycle.isPayer && lifecycle.status !== 'void' ? (
          <Button
            label={t('panel.shareInfo')}
            icon="card-outline"
            variant="secondary"
            onPress={() => void sharing.share(bill.title)}
            loading={sharing.busy}
            testID="lifecycle-share-info"
          />
        ) : null}
        {lifecycle.canDecline ? (
          <Button label={t('panel.decline')} icon="hand-left-outline" variant="ghost" onPress={() => setSheet('decline')} testID="lifecycle-decline" />
        ) : null}
        {lifecycle.canVoid ? <Button label={t('panel.void')} icon="close-circle-outline" variant="ghost" onPress={() => setSheet('void')} testID="lifecycle-void" /> : null}
      </View>

      <History lifecycle={lifecycle} />

      <ReasonSheet
        visible={sheet === 'decline'}
        onClose={() => setSheet(null)}
        title={t('decline.title')}
        body={t('decline.body')}
        label={t('decline.reason')}
        hint={t('decline.reasonHint')}
        submitLabel={t('decline.submit')}
        required={false}
        onSubmit={decline}
        testID="lifecycle-decline-sheet"
      />
      <ReasonSheet
        visible={sheet === 'void'}
        onClose={() => setSheet(null)}
        title={t('void.title')}
        body={t('void.body')}
        label={t('void.reason')}
        hint={t('void.reasonHint')}
        submitLabel={t('void.submit')}
        required
        onSubmit={cancelBill}
        testID="lifecycle-void-sheet"
      />
    </View>
  );
}
