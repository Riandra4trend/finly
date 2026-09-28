// Add or edit one receipt line: name, qty, unit price, printed line total,
// line discount, tax-inclusive flag; merge with the next line, split, delete.
import { useT } from '@finly/i18n/react';
import type { BillItemInput } from '@finly/validation';
import { useState } from 'react';
import { View } from 'react-native';

import { AmountInput, Button, IconButton, Sheet, SwitchRow, Text, TextField, useTheme } from '@/ui';

export interface ItemSheetProps {
  item: BillItemInput | null;
  isNew: boolean;
  canMerge: boolean;
  onClose: () => void;
  onSave: (item: BillItemInput) => void;
  onDelete: (itemId: string) => void;
  onMerge: (itemId: string) => void;
  onSplit: (itemId: string) => void;
}

export function ItemSheet({ item, isNew, canMerge, onClose, onSave, onDelete, onMerge, onSplit }: ItemSheetProps) {
  const { t } = useT('bills');
  const { spacing } = useTheme();
  const [form, setForm] = useState<BillItemInput | null>(item);
  const [seen, setSeen] = useState(item);
  const [error, setError] = useState<string | null>(null);
  if (seen !== item) {
    setSeen(item);
    setForm(item);
    setError(null);
  }
  if (!form) return null;
  const set = (patch: Partial<BillItemInput>) => setForm({ ...form, ...patch });

  const save = () => {
    if (!form.name.trim()) return setError(t('item.invalidName'));
    if (form.unitPriceMinor <= 0 && !form.lineTotalMinor) return setError(t('item.invalidPrice'));
    onSave({ ...form, name: form.name.trim() });
  };

  return (
    <Sheet
      visible={item !== null}
      onClose={onClose}
      title={isNew ? t('item.newTitle') : t('item.editTitle')}
      testID="bill-item-sheet"
      footer={<Button label={t('common:actions.save')} onPress={save} fullWidth testID="bill-item-save" />}
    >
      <TextField
        label={t('item.name')}
        placeholder={t('item.namePlaceholder')}
        value={form.name}
        onChangeText={(name) => set({ name })}
        maxLength={120}
        autoFocus={isNew}
        testID="bill-item-name"
      />
      <View style={{ gap: spacing.xs }}>
        <Text variant="label" color="textMuted">
          {t('item.qty')}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <IconButton
            icon="remove-circle-outline"
            accessibilityLabel={`${t('item.qty')} -1`}
            disabled={form.qty <= 1}
            onPress={() => set({ qty: Math.max(1, form.qty - 1), lineTotalMinor: null })}
            testID="bill-item-qty-minus"
          />
          <Text variant="subheading" testID="bill-item-qty">
            {form.qty}
          </Text>
          <IconButton
            icon="add-circle-outline"
            accessibilityLabel={`${t('item.qty')} +1`}
            disabled={form.qty >= 999}
            onPress={() => set({ qty: Math.min(999, form.qty + 1), lineTotalMinor: null })}
            testID="bill-item-qty-plus"
          />
        </View>
      </View>
      <AmountInput label={t('item.unitPrice')} value={form.unitPriceMinor || null} onChange={(v) => set({ unitPriceMinor: v ?? 0 })} keypad={false} testID="bill-item-price" />
      {form.qty > 1 ? (
        <AmountInput label={t('item.lineTotal')} value={form.lineTotalMinor ?? null} onChange={(v) => set({ lineTotalMinor: v })} keypad={false} testID="bill-item-line-total" />
      ) : null}
      <AmountInput label={t('item.discount')} value={form.discountMinor ?? null} onChange={(v) => set({ discountMinor: v })} keypad={false} testID="bill-item-discount" />
      <SwitchRow
        label={t('item.taxInclusive')}
        hint={t('item.taxInclusiveHint')}
        value={form.taxInclusive}
        onValueChange={(taxInclusive) => set({ taxInclusive })}
        testID="bill-item-tax-inclusive"
      />
      {error ? (
        <Text variant="small" color="negative" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      {!isNew ? (
        <View style={{ gap: spacing.sm }}>
          {canMerge ? <Button label={t('item.merge')} icon="git-merge-outline" variant="secondary" onPress={() => onMerge(form.id)} testID="bill-item-merge" /> : null}
          <Button label={t('item.split')} icon="cut-outline" variant="secondary" onPress={() => onSplit(form.id)} testID="bill-item-split" />
          <Button label={t('item.delete')} icon="trash-outline" variant="ghost" onPress={() => onDelete(form.id)} testID="bill-item-delete" />
        </View>
      ) : null}
    </Sheet>
  );
}
