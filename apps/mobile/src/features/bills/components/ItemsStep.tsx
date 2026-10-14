// Editor step 1 "Rincian": title, place, category, receipt, items, charges,
// discounts, printed total and the reconciliation badge.
import type { SplitResult } from '@finly/domain';
import { useT } from '@finly/i18n/react';
import { BILL_LIMITS, type BillChargeInput, type BillDetail, type BillDiscountInput, type BillItemInput } from '@finly/validation';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { NOT_SET } from '@/lib/format';
import { formatMoney } from '@/lib/money';
import { Amount, AmountInput, Badge, Button, Card, Divider, ListItem, SectionHeader, Sheet, SwitchRow, Text, TextField, useTheme } from '@/ui';

import {
  emptyItem,
  formatPercent,
  itemNet,
  mergeWithNext,
  removeCharge,
  removeDiscount,
  removeItem,
  splitLine,
  upsertCharge,
  upsertDiscount,
  upsertItem,
  type Draft,
} from '../draft';
import { ChargeSheet, DiscountSheet, newCharge, newDiscount } from './ChargeSheet';
import { Chip, ChipRow, Row } from './Chip';
import { ItemSheet } from './ItemSheet';

const CATEGORY_CHOICES = ['makan_di_luar', 'kopi_jajan', 'belanja_dapur', 'hiburan_langganan', 'liburan', 'transportasi', 'tempat_tinggal', 'lainnya'] as const;
const CATEGORY_LABELS: Record<string, { id: string; en: string }> = {
  makan_di_luar: { id: 'Makan di luar', en: 'Eating out' },
  kopi_jajan: { id: 'Kopi & jajan', en: 'Coffee & snacks' },
  belanja_dapur: { id: 'Belanja dapur', en: 'Groceries' },
  hiburan_langganan: { id: 'Hiburan', en: 'Entertainment' },
  liburan: { id: 'Liburan', en: 'Holidays' },
  transportasi: { id: 'Transportasi', en: 'Transport' },
  tempat_tinggal: { id: 'Tempat tinggal', en: 'Housing' },
  lainnya: { id: 'Lainnya', en: 'Other' },
};

export function ReconciliationBadge({ split }: { split: SplitResult }) {
  const { t } = useT('bills');
  if (split.printedTotalMinor == null) return null;
  return split.differenceMinor === 0 ? (
    <Badge label={t('editor.match')} tone="positive" testID="bill-reconcile-badge" />
  ) : (
    <Badge label={t('editor.mismatch', { amount: formatMoney(Math.abs(split.differenceMinor)) })} tone="warning" testID="bill-reconcile-badge" />
  );
}

export function ItemsStep({ bill, draft, split, update }: { bill: BillDetail; draft: Draft; split: SplitResult; update: (fn: (d: Draft) => Draft) => void }) {
  const { t, locale } = useT('bills');
  const { spacing } = useTheme();
  const [editingItem, setEditingItem] = useState<{ item: BillItemInput; isNew: boolean } | null>(null);
  const [editingCharge, setEditingCharge] = useState<{ charge: BillChargeInput; isNew: boolean } | null>(null);
  const [editingDiscount, setEditingDiscount] = useState<{ discount: BillDiscountInput; isNew: boolean } | null>(null);
  const [showReceipt, setShowReceipt] = useState(false);
  const chargeAmount = new Map(split.charges.map((c) => [c.id, c.amountMinor]));
  const itemIndex = editingItem ? draft.items.findIndex((i) => i.id === editingItem.item.id) : -1;

  return (
    <View style={{ gap: spacing.lg }}>
      <Card>
        <TextField
          label={t('editor.titleLabel')}
          placeholder={t('editor.titlePlaceholder')}
          value={draft.title}
          onChangeText={(title) => update((d) => ({ ...d, title }))}
          maxLength={120}
          testID="bill-title"
        />
        <TextField
          label={t('editor.merchantLabel')}
          placeholder={t('editor.merchantPlaceholder')}
          value={draft.merchant ?? ''}
          onChangeText={(merchant) => update((d) => ({ ...d, merchant: merchant || null }))}
          maxLength={120}
          testID="bill-merchant"
        />
        <Text variant="label" color="textMuted">
          {t('editor.category')}
        </Text>
        <ChipRow>
          {CATEGORY_CHOICES.map((code) => (
            <Chip
              key={code}
              label={CATEGORY_LABELS[code]?.[locale === 'en' ? 'en' : 'id'] ?? code}
              selected={draft.categoryCode === code}
              onPress={() => update((d) => ({ ...d, categoryCode: code }))}
              testID={`bill-category-${code}`}
            />
          ))}
        </ChipRow>
      </Card>

      <SectionHeader
        title={t('editor.receipt')}
        action={<Button label={bill.receiptUrl ? t('editor.rescan') : t('editor.scanReceipt')} size="sm" variant="ghost" icon="scan-outline" onPress={() => router.push(`/bills/${bill.id}/scan`)} testID="bill-scan" />}
      />
      {bill.receiptUrl ? (
        <Pressable accessibilityRole="imagebutton" accessibilityLabel={t('editor.viewReceipt')} onPress={() => setShowReceipt(true)}>
          <Image source={{ uri: bill.receiptUrl }} style={{ width: '100%', height: 140, borderRadius: 12 }} contentFit="cover" />
        </Pressable>
      ) : null}

      <SectionHeader
        title={`${t('editor.items')} (${draft.items.length})`}
        action={
          <Button
            label={t('editor.addItem')}
            size="sm"
            variant="ghost"
            icon="add"
            disabled={draft.items.length >= BILL_LIMITS.items}
            onPress={() => setEditingItem({ item: emptyItem(), isNew: true })}
            testID="bill-add-item"
          />
        }
      />
      <Card padded={false} testID="bill-items">
        {draft.items.length === 0 ? (
          <View style={{ padding: spacing.lg }}>
            <Text variant="caption" color="textMuted">
              {t('editor.noItems')}
            </Text>
          </View>
        ) : (
          draft.items.map((item, i) => (
            <View key={item.id}>
              {i > 0 ? <Divider inset={16} /> : null}
              <ListItem
                title={item.name || NOT_SET}
                subtitle={[t('editor.itemLine', { qty: item.qty, price: formatMoney(item.unitPriceMinor) }), item.taxInclusive ? t('editor.taxIncluded') : null].filter(Boolean).join(' · ')}
                right={<Amount value={itemNet(item)} variant="bodyStrong" />}
                onPress={() => setEditingItem({ item, isNew: false })}
                testID={`bill-item-${i}`}
              />
            </View>
          ))
        )}
      </Card>
      {draft.items.length >= BILL_LIMITS.items ? (
        <Text variant="small" color="warning">
          {t('editor.limitItems', { max: BILL_LIMITS.items })}
        </Text>
      ) : null}

      <SectionHeader
        title={t('editor.charges')}
        action={<Button label={t('editor.addCharge')} size="sm" variant="ghost" icon="add" onPress={() => setEditingCharge({ charge: newCharge(), isNew: true })} testID="bill-add-charge" />}
      />
      {draft.charges.length > 0 ? (
        <Card padded={false}>
          {draft.charges.map((c, i) => (
            <View key={c.id}>
              {i > 0 ? <Divider inset={16} /> : null}
              <ListItem
                title={c.label || t(`charge.kinds.${c.kind}`)}
                subtitle={c.rateBps != null && c.amountMinor == null ? `${formatPercent(c.rateBps)}% · ${c.base === 'subtotal_service' ? t('charge.baseSubtotalService') : t('charge.baseSubtotal')}` : undefined}
                right={<Amount value={chargeAmount.get(c.id) ?? c.amountMinor ?? 0} variant="bodyStrong" />}
                onPress={() => setEditingCharge({ charge: c, isNew: false })}
                testID={`bill-charge-${i}`}
              />
            </View>
          ))}
        </Card>
      ) : null}

      <SectionHeader
        title={t('editor.discounts')}
        action={<Button label={t('editor.addDiscount')} size="sm" variant="ghost" icon="add" onPress={() => setEditingDiscount({ discount: newDiscount(), isNew: true })} testID="bill-add-discount" />}
      />
      {draft.discounts.length > 0 ? (
        <Card padded={false}>
          {draft.discounts.map((d, i) => (
            <View key={d.id}>
              {i > 0 ? <Divider inset={16} /> : null}
              <ListItem
                title={d.label || t('editor.discountTotal')}
                subtitle={d.rateBps != null ? `${formatPercent(d.rateBps)}%` : undefined}
                right={d.amountMinor != null ? <Amount value={-d.amountMinor} variant="bodyStrong" /> : null}
                onPress={() => setEditingDiscount({ discount: d, isNew: false })}
                testID={`bill-discount-${i}`}
              />
            </View>
          ))}
        </Card>
      ) : null}

      <Card testID="bill-totals">
        <Row label={t('editor.subtotal')}>
          <Amount value={split.itemsSubtotalMinor} alwaysVisible />
        </Row>
        {split.discountTotalMinor > 0 ? (
          <Row label={t('editor.discountTotal')}>
            <Amount value={-split.discountTotalMinor} alwaysVisible />
          </Row>
        ) : null}
        {split.charges.map((c) => (
          <Row key={c.id} label={c.label || t(`charge.kinds.${c.kind}`)}>
            <Amount value={c.amountMinor} alwaysVisible />
          </Row>
        ))}
        <Divider />
        <Row label={t('editor.total')} strong>
          <Amount value={split.totalMinor} variant="subheading" alwaysVisible testID="bill-total" />
        </Row>
        <AmountInput
          label={t('editor.printedTotal')}
          value={draft.printedTotalMinor ?? null}
          onChange={(v) => update((d) => ({ ...d, printedTotalMinor: v, acceptDifference: v == null ? false : d.acceptDifference }))}
          keypad={false}
          testID="bill-printed-total"
        />
        <ReconciliationBadge split={split} />
        {split.printedTotalMinor != null && split.differenceMinor !== 0 ? (
          <SwitchRow
            label={t('editor.acceptDifference')}
            hint={t('editor.acceptDifferenceHint')}
            value={draft.acceptDifference}
            onValueChange={(acceptDifference) => update((d) => ({ ...d, acceptDifference }))}
            testID="bill-accept-difference"
          />
        ) : null}
      </Card>

      <ItemSheet
        item={editingItem?.item ?? null}
        isNew={editingItem?.isNew ?? false}
        canMerge={itemIndex >= 0 && itemIndex < draft.items.length - 1}
        onClose={() => setEditingItem(null)}
        onSave={(item) => {
          update((d) => upsertItem(d, item));
          setEditingItem(null);
        }}
        onDelete={(id) => {
          update((d) => removeItem(d, id));
          setEditingItem(null);
        }}
        onMerge={(id) => {
          update((d) => mergeWithNext(d, id));
          setEditingItem(null);
        }}
        onSplit={(id) => {
          update((d) => splitLine(d, id));
          setEditingItem(null);
        }}
      />
      <ChargeSheet
        charge={editingCharge?.charge ?? null}
        isNew={editingCharge?.isNew ?? false}
        onClose={() => setEditingCharge(null)}
        onSave={(charge) => {
          update((d) => upsertCharge(d, charge));
          setEditingCharge(null);
        }}
        onDelete={(id) => {
          update((d) => removeCharge(d, id));
          setEditingCharge(null);
        }}
      />
      <DiscountSheet
        discount={editingDiscount?.discount ?? null}
        isNew={editingDiscount?.isNew ?? false}
        onClose={() => setEditingDiscount(null)}
        onSave={(discount) => {
          update((d) => upsertDiscount(d, discount));
          setEditingDiscount(null);
        }}
        onDelete={(id) => {
          update((d) => removeDiscount(d, id));
          setEditingDiscount(null);
        }}
      />
      {bill.receiptUrl ? (
        <Sheet visible={showReceipt} onClose={() => setShowReceipt(false)} title={t('editor.receipt')}>
          <Image source={{ uri: bill.receiptUrl }} style={{ width: '100%', aspectRatio: 0.6 }} contentFit="contain" />
        </Sheet>
      ) : null}
    </View>
  );
}
