// One captured transaction: edit before confirming (type, direction, amount,
// account, transfer account, category, merchant, time, note), suggestions,
// provenance with the original text within retention, and undo (F1 items 8-10).
import { useT } from '@finly/i18n/react';
import type { CandidateConfirmInput, CandidateView, CaptureTxType, Direction } from '@finly/validation';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useCandidate, useRawText } from '@/features/capture/api';
import { CHANNEL_ICON, CONFIDENCE_TONE } from '@/features/capture/format';
import { SuggestionBanner } from '@/features/capture/ReviewCard';
import { useReviewActions } from '@/features/capture/useReviewActions';
import { useAccounts, useCategories } from '@/features/money/api';
import { DateTimeSheet } from '@/features/money/components/DateTimeSheet';
import { AccountPicker, CategoryPicker } from '@/features/money/components/Pickers';
import { AccountIcon, CategoryIcon, PickerRow } from '@/features/money/components/Visuals';
import { categoryName, formatDateTime } from '@/features/money/format';
import { formatMoney } from '@/lib/money';
import { useAuthStore } from '@/stores/auth';
import { Amount, AmountInput, Badge, Button, Card, Divider, ErrorState, Icon, LoadingState, Screen, SectionHeader, SegmentedControl, SwitchRow, Text, TextField, useTheme } from '@/ui';

interface Draft {
  txType: CaptureTxType;
  direction: Direction;
  amountMinor: number | null;
  accountId: string | null;
  transferAccountId: string | null;
  categoryId: string | null;
  merchant: string;
  occurredAt: string;
  note: string;
  remember: boolean;
}

function draftOf(c: CandidateView): Draft {
  return {
    txType: c.txType,
    direction: c.direction,
    amountMinor: c.amountMinor,
    accountId: c.account?.id ?? null,
    transferAccountId: c.transferAccount?.id ?? null,
    categoryId: c.category?.id ?? null,
    merchant: c.merchant ?? '',
    occurredAt: c.occurredAt,
    note: '',
    remember: true,
  };
}

function ProvenanceRow({ p, own, onSplit }: { p: CandidateView['provenance'][number]; own: boolean; onSplit?: () => void }) {
  const { t, locale } = useT('capture');
  const { spacing } = useTheme();
  const tz = useAuthStore((s) => s.user?.timezone);
  const [showRaw, setShowRaw] = useState(false);
  const raw = useRawText(p.captureEventId, showRaw);
  return (
    <View style={{ gap: spacing.xs, paddingVertical: spacing.sm }} testID={`review-provenance-${p.candidateId}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Icon name={CHANNEL_ICON[p.channel] ?? 'document-outline'} size={18} color="textMuted" />
        <Text variant="body" style={{ flex: 1 }}>
          {[t(`channel.${p.channel}`), p.sourceName].filter(Boolean).join(' · ')}
        </Text>
        <Text variant="small" color="textMuted">
          {formatDateTime(p.receivedAt, tz, locale)}
        </Text>
      </View>
      <Text variant="small" color="textSubtle">
        {p.parserId && p.parserId !== 'heuristic' ? t('detail.parserTemplate', { id: p.parserId }) : t('detail.parserHeuristic')}
        {p.verified ? '' : ` · ${t('card.unverified')}`}
      </Text>
      <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
        {p.hasRaw ? (
          <Button label={showRaw ? t('detail.rawHide') : t('detail.rawShow')} size="sm" variant="ghost" icon="document-text-outline" onPress={() => setShowRaw((v) => !v)} testID={`review-raw-${p.candidateId}`} />
        ) : null}
        {!own && onSplit ? <Button label={t('detail.split')} size="sm" variant="ghost" icon="git-branch-outline" onPress={onSplit} testID={`review-split-${p.candidateId}`} /> : null}
      </View>
      {showRaw ? (
        raw.isLoading ? (
          <LoadingState />
        ) : raw.data ? (
          <View style={{ gap: spacing.xs }}>
            <Text variant="caption" selectable testID={`review-raw-text-${p.candidateId}`}>
              {raw.data.text}
            </Text>
            {raw.data.expiresAt ? (
              <Text variant="small" color="textSubtle">
                {t('detail.rawExpires', { when: formatDateTime(raw.data.expiresAt, tz, locale) })}
              </Text>
            ) : null}
          </View>
        ) : raw.isError ? (
          <ErrorState error={raw.error} />
        ) : null
      ) : null}
    </View>
  );
}

export default function ReviewCandidateScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useT('capture');
  const { spacing } = useTheme();
  const tz = useAuthStore((s) => s.user?.timezone);
  const query = useCandidate(id);
  const accounts = useAccounts();
  const categories = useCategories();
  const actions = useReviewActions();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [seen, setSeen] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'account' | 'transfer' | 'category' | 'date' | null>(null);

  const c = query.data;
  if (c && seen !== `${c.id}:${c.status}`) {
    setSeen(`${c.id}:${c.status}`);
    setDraft(draftOf(c));
  }

  if (query.isLoading || !draft) {
    return (
      <Screen title={t('screen.candidate')} back="/review">
        {query.isError ? <ErrorState error={query.error} onRetry={() => void query.refetch()} /> : <LoadingState />}
      </Screen>
    );
  }
  if (!c) return null;

  const pending = c.status === 'pending';
  const set = (patch: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...patch } : d));
  const account = accounts.data?.find((a) => a.id === draft.accountId);
  const transferAccount = accounts.data?.find((a) => a.id === draft.transferAccountId);
  const category = categories.data?.find((x) => x.id === draft.categoryId);
  const kind = draft.direction === 'in' ? 'income' : 'expense';

  const save = async () => {
    const input: CandidateConfirmInput = { txType: draft.txType, rememberAccount: draft.remember };
    if (draft.direction !== c.direction) input.direction = draft.direction;
    if (draft.amountMinor !== null && draft.amountMinor !== c.amountMinor) input.amountMinor = draft.amountMinor;
    if (draft.accountId) input.accountId = draft.accountId;
    if (draft.txType === 'transfer') input.transferAccountId = draft.transferAccountId;
    else if (draft.categoryId !== (c.category?.id ?? null)) input.categoryId = draft.categoryId;
    if (draft.merchant.trim() !== (c.merchant ?? '')) input.merchant = draft.merchant.trim() || null;
    if (draft.occurredAt !== c.occurredAt) input.occurredAt = draft.occurredAt;
    if (draft.note.trim()) input.note = draft.note.trim();
    await actions.confirm(c, input, () => router.back());
  };

  const typeOptions = [
    { value: kind as CaptureTxType, label: t(`card.type.${kind}`), testID: `review-type-${kind}` },
    { value: 'transfer' as CaptureTxType, label: t('card.type.transfer'), testID: 'review-type-transfer' },
  ];

  const footer = pending ? (
    <View style={{ flexDirection: 'row', gap: spacing.sm, padding: spacing.md }}>
      <Button label={t('card.ignore')} variant="ghost" onPress={() => void actions.ignore(c).then(() => router.back())} testID="review-detail-ignore" />
      <Button label={t('detail.save')} icon="checkmark" onPress={() => void save()} loading={actions.busy === c.id} style={{ flex: 1 }} testID="review-detail-save" />
    </View>
  ) : (
    <View style={{ flexDirection: 'row', gap: spacing.sm, padding: spacing.md }}>
      {c.canUndo ? <Button label={t('card.undo')} variant="secondary" icon="arrow-undo-outline" onPress={() => void actions.undo(c)} testID="review-detail-undo" /> : null}
      {c.journalEntryId ? (
        <Button label={t('detail.openTransaction')} onPress={() => router.push(`/transactions/${c.journalEntryId}`)} style={{ flex: 1 }} testID="review-detail-open-tx" />
      ) : null}
    </View>
  );

  return (
    <Screen title={t('screen.candidate')} back="/review" footer={footer} testID="review-detail-screen">
      {actions.element}
      <Card>
        <View style={{ alignItems: 'center', gap: spacing.xs }}>
          <Text variant="body" color="textMuted" numberOfLines={2} align="center">
            {c.title}
          </Text>
          <Amount value={draft.direction === 'in' ? (draft.amountMinor ?? 0) : -(draft.amountMinor ?? 0)} variant="title" tone="auto" sign={draft.direction === 'in' ? 'always' : 'auto'} />
          <View style={{ flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap', justifyContent: 'center' }}>
            {pending ? <Badge label={t(`card.confidence.${c.confidenceLevel}`)} tone={CONFIDENCE_TONE[c.confidenceLevel]} /> : <Badge label={t(`card.status.${c.status}`)} tone="positive" />}
            {c.autoConfirmed ? <Badge label={t('card.auto')} tone="info" /> : null}
            {!c.verified ? <Badge label={t('card.unverified')} tone="warning" /> : null}
          </View>
          {c.reviewedAt && !pending ? (
            <Text variant="small" color="textSubtle">
              {t('detail.reviewedAt', { when: formatDateTime(c.reviewedAt, tz, locale) })}
            </Text>
          ) : null}
        </View>
      </Card>

      {pending ? <SuggestionBanner c={c} actions={actions} /> : null}

      {pending ? (
        <View style={{ gap: spacing.md }}>
          <SegmentedControl
            options={[
              { value: 'out' as Direction, label: t('detail.out'), testID: 'review-direction-out' },
              { value: 'in' as Direction, label: t('detail.in'), testID: 'review-direction-in' },
            ]}
            value={draft.direction}
            onChange={(direction) => set({ direction, txType: draft.txType === 'transfer' ? 'transfer' : direction === 'in' ? 'income' : 'expense', categoryId: direction === c.direction ? (c.category?.id ?? null) : null })}
            accessibilityLabel={t('detail.direction')}
          />
          <SegmentedControl options={typeOptions} value={draft.txType === 'transfer' ? 'transfer' : kind} onChange={(txType) => set({ txType })} accessibilityLabel={t('detail.type')} />
          <AmountInput label={t('detail.amount')} value={draft.amountMinor} onChange={(amountMinor) => set({ amountMinor })} keypad={false} testID="review-amount-input" />
          <PickerRow
            label={t('detail.account')}
            value={account?.name ?? t('card.chooseAccount')}
            left={account ? <AccountIcon subtype={account.subtype} providerName={account.registry?.shortName} /> : undefined}
            onPress={() => setSheet('account')}
            testID="review-account"
          />
          {draft.txType === 'transfer' ? (
            <PickerRow
              label={draft.direction === 'out' ? t('detail.transferAccountOut') : t('detail.transferAccountIn')}
              value={transferAccount?.name ?? t('card.chooseAccount')}
              left={transferAccount ? <AccountIcon subtype={transferAccount.subtype} providerName={transferAccount.registry?.shortName} /> : undefined}
              onPress={() => setSheet('transfer')}
              testID="review-transfer-account"
            />
          ) : (
            <PickerRow
              label={t('detail.category')}
              value={category ? categoryName(category, locale) : t('detail.chooseCategory')}
              left={category ? <CategoryIcon icon={category.icon} color={category.color} /> : undefined}
              onPress={() => setSheet('category')}
              testID="review-category"
            />
          )}
          <TextField label={t('detail.merchant')} value={draft.merchant} onChangeText={(merchant) => set({ merchant })} maxLength={120} testID="review-merchant" />
          <PickerRow label={t('detail.date')} value={formatDateTime(draft.occurredAt, tz, locale)} onPress={() => setSheet('date')} testID="review-date" />
          <TextField label={t('detail.note')} value={draft.note} onChangeText={(note) => set({ note })} maxLength={500} testID="review-note" />
          {c.sourceCode ? (
            <SwitchRow label={t('detail.remember', { source: c.sourceName ?? c.sourceCode })} value={draft.remember} onValueChange={(remember) => set({ remember })} testID="review-remember" />
          ) : null}
        </View>
      ) : null}

      <Card>
        {[
          [t('detail.hint'), c.accountHint ? `•••• ${c.accountHint}` : null],
          [t('detail.reference'), c.reference],
          [t('detail.fee'), c.feeMinor ? formatMoney(c.feeMinor) : null],
          [t('detail.balance'), c.balanceAfterMinor !== null ? formatMoney(c.balanceAfterMinor) : null],
        ]
          .filter((row): row is [string, string] => Boolean(row[1]))
          .map(([label, value]) => (
            <View key={label} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md }}>
              <Text variant="caption" color="textMuted">
                {label}
              </Text>
              <Text variant="caption">{value}</Text>
            </View>
          ))}
        {!c.verified ? (
          <Text variant="small" color="warning">
            {t('detail.unverified')}
          </Text>
        ) : null}
      </Card>

      <SectionHeader title={t('detail.provenance')} />
      <Card>
        <Text variant="small" color="textMuted">
          {t('detail.provenanceHint')}
        </Text>
        {c.provenance.map((p, i) => (
          <View key={p.candidateId}>
            {i > 0 ? <Divider /> : null}
            <ProvenanceRow p={p} own={p.candidateId === c.id} onSplit={() => void actions.undo({ id: p.candidateId })} />
          </View>
        ))}
      </Card>

      <AccountPicker visible={sheet === 'account'} onClose={() => setSheet(null)} selectedId={draft.accountId} onSelect={(a) => set({ accountId: a.id })} />
      <AccountPicker
        visible={sheet === 'transfer'}
        onClose={() => setSheet(null)}
        selectedId={draft.transferAccountId}
        excludeId={draft.accountId}
        title={draft.direction === 'out' ? t('card.chooseTransferTo') : t('card.chooseTransferFrom')}
        onSelect={(a) => set({ transferAccountId: a.id })}
      />
      <CategoryPicker visible={sheet === 'category'} onClose={() => setSheet(null)} kind={kind} selectedId={draft.categoryId} onSelect={(x) => set({ categoryId: x.id })} />
      <DateTimeSheet visible={sheet === 'date'} value={draft.occurredAt} onClose={() => setSheet(null)} onDone={(occurredAt) => set({ occurredAt })} />
    </Screen>
  );
}
