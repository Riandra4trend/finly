// One Review Inbox card: what was captured, where from, how sure Finly is,
// the enrichment suggestion, and one-tap actions (F1 item 8).
import { useT } from '@finly/i18n/react';
import type { CandidateView } from '@finly/validation';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { categoryName, formatTime } from '@/features/money/format';
import { CategoryIcon } from '@/features/money/components/Visuals';
import { formatMoney } from '@/lib/money';
import { useAuthStore } from '@/stores/auth';
import { Amount, Badge, Button, Icon, Text, useTheme } from '@/ui';

import { candidateIcon, CONFIDENCE_TONE, signedAmount } from './format';
import type { useReviewActions } from './useReviewActions';

type Actions = ReturnType<typeof useReviewActions>;

export function SuggestionBanner({ c, actions }: { c: CandidateView; actions: Actions }) {
  const { t } = useT('capture');
  const { colors, spacing, radius } = useTheme();
  const s = c.suggestion;
  if (!s || c.status !== 'pending') return null;
  let text = '';
  let action: { label: string; onPress: () => void; testID: string } | null = null;
  let secondary: { label: string; onPress: () => void } | null = null;
  switch (s.type) {
    case 'own_transfer':
      text = `${c.direction === 'out' ? t('suggestion.ownTransferOut') : t('suggestion.ownTransferIn')}${s.pairCandidateId ? ` ${t('suggestion.pairFound')}` : ''}`;
      secondary = { label: t('suggestion.notTransfer'), onPress: () => void actions.confirm(c, { txType: c.direction === 'in' ? 'income' : 'expense' }) };
      break;
    case 'bill_payment':
      text = t('suggestion.billPayment', { title: s.billTitle ?? '' });
      if (s.billId) {
        const billId = s.billId;
        action = { label: t('suggestion.billPaymentAction'), onPress: () => void actions.link(c, { linkBillId: billId }), testID: `review-link-bill-${c.id}` };
      }
      break;
    case 'settlement_match':
      text = t('suggestion.settlementMatch', { name: s.debtorName ?? t('suggestion.someone') });
      action = { label: t('suggestion.settlementMatchAction'), onPress: () => void actions.markReceived(c), testID: `review-settle-${c.id}` };
      break;
    case 'existing_entry':
      text = t('suggestion.existingEntry', { description: s.entryDescription ?? '' });
      if (s.entryId) {
        const entryId = s.entryId;
        action = { label: t('suggestion.existingEntryAction'), onPress: () => void actions.link(c, { linkEntryId: entryId }), testID: `review-link-entry-${c.id}` };
      }
      break;
    default:
      return null;
  }
  return (
    <View style={{ backgroundColor: colors.infoSoft, borderRadius: radius.md, padding: spacing.md, gap: spacing.sm }} testID={`review-suggestion-${c.id}`}>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Icon name="bulb-outline" size={18} color="info" />
        <Text variant="caption" style={{ flex: 1 }}>
          {text}
        </Text>
      </View>
      {action || secondary ? (
        <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
          {action ? <Button label={action.label} size="sm" variant="secondary" onPress={action.onPress} loading={actions.busy === c.id} testID={action.testID} /> : null}
          {secondary ? <Button label={secondary.label} size="sm" variant="ghost" onPress={secondary.onPress} /> : null}
        </View>
      ) : null}
    </View>
  );
}

export interface ReviewCardProps {
  c: CandidateView;
  actions: Actions;
  selecting?: boolean;
  selected?: boolean;
  onToggleSelect?: () => void;
}

export function ReviewCard({ c, actions, selecting, selected, onToggleSelect }: ReviewCardProps) {
  const { t, locale } = useT('capture');
  const { colors, spacing, radius } = useTheme();
  const tz = useAuthStore((s) => s.user?.timezone);
  const pending = c.status === 'pending';
  const isTransfer = c.txType === 'transfer';

  const accountName = c.account?.name ?? t('card.noAccount');
  const accountText = isTransfer
    ? c.direction === 'out'
      ? `${accountName} → ${c.transferAccount?.name ?? '?'}`
      : `${c.transferAccount?.name ?? '?'} → ${accountName}`
    : accountName;
  const kindText = isTransfer ? t('card.type.transfer') : c.category ? categoryName(c.category, locale) : t(`card.type.${c.txType}`);
  const guess = c.account && c.accountSource === 'guess' ? ` (${t('card.guess')})` : '';
  const sourceText = [t(`channel.${c.channel}`), c.sourceName, formatTime(c.occurredAt, tz)].filter(Boolean).join(' · ');
  const more = c.provenance.length > 1 ? ` · ${t('card.moreSources', { count: c.provenance.length - 1 })}` : '';
  const primaryConfirmLabel = !c.account ? t('card.chooseAccount') : t('card.confirm');

  return (
    <View
      testID={`review-card-${c.id}`}
      style={{
        backgroundColor: selected ? colors.primarySoft : colors.surface,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: selected ? colors.primary : colors.border,
        padding: spacing.md,
        gap: spacing.sm,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${c.title}, ${formatMoney(c.amountMinor)}, ${kindText}`}
        accessibilityState={selecting ? { selected: Boolean(selected) } : undefined}
        onPress={selecting ? onToggleSelect : () => router.push(`/review/${c.id}`)}
        onLongPress={pending ? onToggleSelect : undefined}
        style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}
        testID={`review-open-${c.id}`}
      >
        {selecting ? <Icon name={selected ? 'checkbox-outline' : 'square-outline'} size={22} color={selected ? 'primary' : 'textSubtle'} /> : null}
        {c.category && !isTransfer ? (
          <CategoryIcon icon={c.category.icon} color={c.category.color} />
        ) : (
          <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.infoSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={candidateIcon(c)} size={20} color="info" />
          </View>
        )}
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {c.title}
          </Text>
          <Text variant="caption" color={c.account ? 'textMuted' : 'warning'} numberOfLines={1}>
            {`${kindText} · ${accountText}${guess}`}
          </Text>
          <Text variant="small" color="textSubtle" numberOfLines={1}>
            {sourceText + more}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <Amount value={signedAmount(c)} tone={isTransfer ? 'default' : 'auto'} sign={c.direction === 'in' && !isTransfer ? 'always' : 'auto'} testID={`review-amount-${c.id}`} />
          {pending ? (
            <Badge label={t(`card.confidence.${c.confidenceLevel}`)} tone={CONFIDENCE_TONE[c.confidenceLevel]} testID={`review-confidence-${c.id}`} />
          ) : (
            <Badge label={c.autoConfirmed ? t('card.auto') : t(`card.status.${c.status}`)} tone={c.status === 'confirmed' ? 'positive' : 'neutral'} />
          )}
        </View>
      </Pressable>
      {c.feeMinor ? (
        <Text variant="small" color="textMuted">
          {t('card.fee', { amount: formatMoney(c.feeMinor) })}
        </Text>
      ) : null}
      {!c.verified && pending ? <Badge label={t('card.unverified')} tone="warning" /> : null}
      {pending && !selecting ? <SuggestionBanner c={c} actions={actions} /> : null}
      {selecting ? null : pending ? (
        <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
          <Button label={primaryConfirmLabel} size="sm" icon="checkmark" onPress={() => void actions.confirm(c)} loading={actions.busy === c.id} testID={`review-confirm-${c.id}`} />
          <Button label={t('card.edit')} size="sm" variant="secondary" onPress={() => router.push(`/review/${c.id}`)} testID={`review-edit-${c.id}`} />
          <Button label={t('card.ignore')} size="sm" variant="ghost" onPress={() => void actions.ignore(c)} testID={`review-ignore-${c.id}`} />
        </View>
      ) : c.canUndo ? (
        <View style={{ flexDirection: 'row' }}>
          <Button label={t('card.undo')} size="sm" variant="ghost" icon="arrow-undo-outline" onPress={() => void actions.undo(c)} testID={`review-undo-${c.id}`} />
        </View>
      ) : null}
    </View>
  );
}
