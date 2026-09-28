// Shared pieces of the settle screens: header, status badge, share breakdown,
// history, account picker and dispute sheets.
import type { LedgerAccountOption, ObligationDetail, ObligationStatus } from '@finly/validation';
import type { TFunction } from '@finly/i18n';
import { useT } from '@finly/i18n/react';
import { useState } from 'react';
import { View } from 'react-native';

import { Chips } from '@/features/payment-methods/components';
import { formatMoney } from '@/lib/money';
import { Amount, Badge, Button, Card, Divider, Sheet, Text, TextField, useTheme, type BadgeTone } from '@/ui';

export const STATUS_TONE: Record<ObligationStatus, BadgeTone> = {
  open: 'warning',
  marked_paid: 'info',
  confirmed: 'positive',
  disputed: 'negative',
  forgiven: 'primary',
  cancelled: 'neutral',
};

export function formatWhen(iso: string, locale: string): string {
  return new Date(iso).toLocaleString(locale === 'en' ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function formatDay(iso: string, locale: string): string {
  return new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString(locale === 'en' ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function StatusBadge({ status }: { status: ObligationStatus }) {
  const { t } = useT('settlement');
  return <Badge label={t(`status.${status}`)} tone={STATUS_TONE[status]} testID="settle-status" />;
}

export function SettleHeader({ ob }: { ob: ObligationDetail }) {
  const { t, locale } = useT('settlement');
  const { spacing } = useTheme();
  const debtor = ob.role === 'debtor';
  const other = debtor ? ob.creditor.displayName : ob.debtor.displayName;
  const amount = formatMoney(ob.amountMinor, ob.currency);
  return (
    <Card testID={debtor ? 'settle-debtor-header' : 'settle-creditor-header'}>
      <View style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm }}>
          <Badge label={debtor ? t('settle.roleDebtor') : t('settle.roleCreditor')} tone={debtor ? 'warning' : 'primary'} />
          <StatusBadge status={ob.status} />
        </View>
        <Text variant="label" color="textMuted">
          {debtor ? t('settle.payTitle') : t('settle.collectTitle')}
        </Text>
        <Amount value={ob.amountMinor} currency={ob.currency} variant="display" alwaysVisible testID="settle-amount" />
        <Text variant="bodyStrong" testID="settle-headline">
          {debtor ? t('settle.payHeadline', { amount, name: other }) : t('settle.collectHeadline', { amount, name: other })}
        </Text>
        {ob.bill ? (
          <Text variant="caption" color="textMuted">
            {ob.bill.title}
            {ob.bill.circleName ? ` · ${t('settle.circle', { name: ob.bill.circleName })}` : ''}
          </Text>
        ) : null}
        {ob.dueOn ? (
          <Text variant="caption" color="warning">
            {t('settle.due', { date: formatDay(ob.dueOn, locale) })}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}

export function ShareBreakdown({ ob }: { ob: ObligationDetail }) {
  const { t } = useT('settlement');
  const { spacing } = useTheme();
  const share = ob.share;
  if (!share) return null;
  const row = (label: string, value: number, strong = false, key?: string) => (
    <View key={key ?? label} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md }}>
      <Text variant={strong ? 'bodyStrong' : 'caption'} style={{ flex: 1 }}>
        {label}
      </Text>
      <Amount value={value} currency={ob.currency} variant={strong ? 'bodyStrong' : 'caption'} alwaysVisible />
    </View>
  );
  return (
    <Card title={t('settle.breakdownTitle')} testID="settle-breakdown">
      <View style={{ gap: spacing.xs }}>
        {share.items.map((i, idx) => row(i.name, i.amountMinor, false, `${i.itemId ?? 'x'}-${idx}`))}
        {share.chargesMinor !== 0 ? row(t('settle.breakdownCharges'), share.chargesMinor) : null}
        {share.discountMinor !== 0 ? row(t('settle.breakdownDiscount'), -share.discountMinor) : null}
        {share.roundingMinor !== 0 ? row(t('settle.breakdownRounding'), share.roundingMinor) : null}
        <Divider />
        {row(t('settle.breakdownTotal'), share.totalMinor, true)}
      </View>
    </Card>
  );
}

export function methodLabel(method: string, t: TFunction): string {
  return t(`methods.${method}`, { defaultValue: method });
}

export function History({ ob }: { ob: ObligationDetail }) {
  const { t, locale } = useT('settlement');
  const { spacing } = useTheme();
  if (ob.settlements.length === 0 && ob.disputes.length === 0) return null;
  const events = [
    ...ob.settlements.flatMap((s) => {
      const out: { at: string; text: string; key: string }[] = [];
      if (s.markedAt) out.push({ at: s.markedAt, text: `${t('settle.historyMarked')} · ${methodLabel(s.method, t)}`, key: `${s.id}-m` });
      if (s.confirmedAt) out.push({ at: s.confirmedAt, text: `${t('settle.historyConfirmed')} · ${methodLabel(s.method, t)}`, key: `${s.id}-c` });
      if (s.rejectedAt) out.push({ at: s.rejectedAt, text: t('settle.historyRejected'), key: `${s.id}-r` });
      return out;
    }),
    ...ob.disputes.map((d) => ({ at: d.createdAt, text: `${t('settle.dispute')}: ${d.comment}`, key: d.id })),
  ].sort((a, b) => a.at.localeCompare(b.at));
  return (
    <Card title={t('settle.historyTitle')} testID="settle-history">
      <View style={{ gap: spacing.sm }}>
        {events.map((e) => (
          <View key={e.key}>
            <Text variant="caption">{e.text}</Text>
            <Text variant="small" color="textMuted">
              {formatWhen(e.at, locale)}
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

/** Choose one of my accounts (receiving or source). */
export function AccountSheet({
  visible,
  title,
  hint,
  accounts,
  preferSubtype,
  confirmLabel,
  onClose,
  onSubmit,
  testID,
}: {
  visible: boolean;
  title: string;
  hint?: string;
  accounts: LedgerAccountOption[];
  preferSubtype?: string;
  confirmLabel: string;
  onClose: () => void;
  onSubmit: (accountId: string | undefined) => Promise<void>;
  testID?: string;
}) {
  const { t } = useT('settlement');
  const { spacing } = useTheme();
  const initial = accounts.find((a) => a.subtype === preferSubtype)?.id ?? accounts[0]?.id ?? null;
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const accountId = picked ?? initial;
  const close = () => {
    setPicked(null);
    onClose();
  };
  const submit = async () => {
    setBusy(true);
    try {
      await onSubmit(accountId ?? undefined);
      setPicked(null);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      visible={visible}
      onClose={close}
      title={title}
      testID={testID}
      footer={<Button label={confirmLabel} onPress={() => void submit()} loading={busy} fullWidth testID={testID ? `${testID}-submit` : undefined} />}
    >
      <View style={{ gap: spacing.md }}>
        {accounts.length > 0 ? (
          <Chips options={accounts.map((a) => ({ value: a.id, label: a.name, testID: testID ? `${testID}-account-${a.subtype}` : undefined }))} value={accountId} onChange={setPicked} />
        ) : (
          <Text variant="caption" color="textMuted">
            {t('settle.receiveNoAccounts')}
          </Text>
        )}
        {hint ? (
          <Text variant="caption" color="textMuted">
            {hint}
          </Text>
        ) : null}
      </View>
    </Sheet>
  );
}

export function DisputeSheet({ ob, visible, onClose, onSubmit }: { ob: ObligationDetail; visible: boolean; onClose: () => void; onSubmit: (itemId: string | undefined, comment: string) => Promise<void> }) {
  const { t } = useT('settlement');
  const { spacing } = useTheme();
  const [itemId, setItemId] = useState<string>('any');
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      await onSubmit(itemId === 'any' ? undefined : itemId, comment.trim());
      setComment('');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('disputeSheet.title')}
      testID="dispute-sheet"
      footer={<Button label={t('disputeSheet.submit')} onPress={() => void submit()} loading={busy} disabled={!comment.trim()} fullWidth testID="dispute-submit" />}
    >
      <View style={{ gap: spacing.md }}>
        <Text variant="label" color="textMuted">
          {t('disputeSheet.item')}
        </Text>
        <Chips
          options={[{ value: 'any', label: t('disputeSheet.anyItem') }, ...ob.items.map((i) => ({ value: i.id, label: i.name }))]}
          value={itemId}
          onChange={setItemId}
          testIDPrefix="dispute-item"
        />
        <TextField label={t('disputeSheet.comment')} placeholder={t('disputeSheet.commentHint')} value={comment} onChangeText={setComment} multiline maxLength={500} testID="dispute-comment" />
      </View>
    </Sheet>
  );
}
