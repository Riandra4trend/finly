// Transaction filters (F10): account, category, type, source, tag, amount range, dates.
import { useT } from '@finly/i18n/react';
import type { TransactionType } from '@finly/validation';
import { useState } from 'react';
import { View } from 'react-native';

import { parseMoneyInput, toMajorDigits } from '@/lib/money';
import { useAuthStore } from '@/stores/auth';
import { Button, Sheet, Text, TextField, useTheme } from '@/ui';

import { useAccounts, useCategories, useTags, type TransactionFilters } from '../api';
import { addDays, categoryName, localDayKey } from '../format';
import { CategoryPicker } from './Pickers';
import { Chip } from './Visuals';

const TYPES: TransactionType[] = ['expense', 'income', 'transfer', 'refund', 'bill', 'settlement', 'adjustment'];
const SOURCES = ['manual', 'android_notification', 'email', 'import', 'split_bill', 'settlement'];

function toggle<T>(list: readonly T[] | undefined, value: T): T[] {
  const set = new Set(list ?? []);
  if (set.has(value)) set.delete(value);
  else set.add(value);
  return [...set];
}

export function countFilters(f: TransactionFilters): number {
  return (
    (f.accountId?.length ? 1 : 0) +
    (f.categoryId?.length ? 1 : 0) +
    (f.type?.length ? 1 : 0) +
    (f.source?.length ? 1 : 0) +
    (f.tag?.length ? 1 : 0) +
    (f.minAmountMinor !== undefined || f.maxAmountMinor !== undefined ? 1 : 0) +
    (f.from || f.to ? 1 : 0)
  );
}

export function FilterSheet({ visible, value, onClose, onApply }: { visible: boolean; value: TransactionFilters; onClose: () => void; onApply: (f: TransactionFilters) => void }) {
  const { t, locale } = useT('money');
  const { spacing } = useTheme();
  const tz = useAuthStore((s) => s.user?.timezone);
  const accounts = useAccounts(true);
  const categories = useCategories(true);
  const tags = useTags();
  const [draft, setDraft] = useState<TransactionFilters>(value);
  const [min, setMin] = useState(value.minAmountMinor !== undefined ? toMajorDigits(value.minAmountMinor) : '');
  const [max, setMax] = useState(value.maxAmountMinor !== undefined ? toMajorDigits(value.maxAmountMinor) : '');
  const [pickingCategory, setPickingCategory] = useState<'expense' | 'income' | null>(null);
  const [seen, setSeen] = useState(visible);
  if (seen !== visible) {
    setSeen(visible);
    if (visible) {
      setDraft(value);
      setMin(value.minAmountMinor !== undefined ? toMajorDigits(value.minAmountMinor) : '');
      setMax(value.maxAmountMinor !== undefined ? toMajorDigits(value.maxAmountMinor) : '');
    }
  }

  const today = localDayKey(new Date(), tz);
  const monthStart = `${today.slice(0, 7)}-01`;
  const lastMonthEnd = addDays(monthStart, -1);
  const lastMonthStart = `${lastMonthEnd.slice(0, 7)}-01`;
  const selectedCategory = draft.categoryId?.[0] ? categories.data?.find((c) => c.id === draft.categoryId?.[0]) : undefined;

  const apply = () => {
    const minMinor = min ? parseMoneyInput(min) : null;
    const maxMinor = max ? parseMoneyInput(max) : null;
    onApply({
      ...draft,
      minAmountMinor: minMinor ?? undefined,
      maxAmountMinor: maxMinor ?? undefined,
      from: draft.from && /^\d{4}-\d{2}-\d{2}$/.test(draft.from) ? draft.from : undefined,
      to: draft.to && /^\d{4}-\d{2}-\d{2}$/.test(draft.to) ? draft.to : undefined,
    });
    onClose();
  };

  const section = (title: string) => (
    <Text variant="label" color="textMuted">
      {title}
    </Text>
  );

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('filters.title')}
      testID="filter-sheet"
      footer={
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button
            label={t('filters.reset')}
            variant="secondary"
            onPress={() => {
              setDraft({ q: value.q });
              setMin('');
              setMax('');
            }}
            style={{ flex: 1 }}
          />
          <Button label={t('filters.apply')} onPress={apply} style={{ flex: 1 }} testID="filter-apply" />
        </View>
      }
    >
      {section(t('filters.type'))}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {TYPES.map((type) => (
          <Chip key={type} label={t(`types.${type}`)} selected={draft.type?.includes(type)} onPress={() => setDraft((d) => ({ ...d, type: toggle(d.type, type) }))} testID={`filter-type-${type}`} />
        ))}
      </View>

      {section(t('filters.dates'))}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        <Chip label={t('filters.thisMonth')} selected={draft.from === monthStart && draft.to === today} onPress={() => setDraft((d) => ({ ...d, from: monthStart, to: today }))} />
        <Chip label={t('filters.lastMonth')} selected={draft.from === lastMonthStart && draft.to === lastMonthEnd} onPress={() => setDraft((d) => ({ ...d, from: lastMonthStart, to: lastMonthEnd }))} />
        <Chip label={t('filters.last7')} selected={draft.from === addDays(today, -6) && draft.to === today} onPress={() => setDraft((d) => ({ ...d, from: addDays(today, -6), to: today }))} />
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <TextField label={t('filters.from')} value={draft.from ?? ''} onChangeText={(v) => setDraft((d) => ({ ...d, from: v || undefined }))} autoCapitalize="none" />
        </View>
        <View style={{ flex: 1 }}>
          <TextField label={t('filters.to')} value={draft.to ?? ''} onChangeText={(v) => setDraft((d) => ({ ...d, to: v || undefined }))} autoCapitalize="none" />
        </View>
      </View>

      {section(t('filters.account'))}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {(accounts.data ?? []).map((a) => (
          <Chip key={a.id} label={a.name} selected={draft.accountId?.includes(a.id)} onPress={() => setDraft((d) => ({ ...d, accountId: toggle(d.accountId, a.id) }))} />
        ))}
      </View>

      {section(t('filters.category'))}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {selectedCategory ? <Chip label={categoryName(selectedCategory, locale)} selected icon="close" onPress={() => setDraft((d) => ({ ...d, categoryId: undefined }))} /> : null}
        <Chip label={t('types.expense')} icon="list-outline" onPress={() => setPickingCategory('expense')} />
        <Chip label={t('types.income')} icon="list-outline" onPress={() => setPickingCategory('income')} />
      </View>

      {section(t('filters.source'))}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {SOURCES.map((s) => (
          <Chip key={s} label={t(`filters.sources.${s}`)} selected={draft.source?.includes(s)} onPress={() => setDraft((d) => ({ ...d, source: toggle(d.source, s) }))} />
        ))}
      </View>

      {tags.data?.length ? section(t('filters.tag')) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {(tags.data ?? []).slice(0, 20).map((tag) => (
          <Chip key={tag.name} label={`#${tag.name}`} selected={draft.tag?.includes(tag.name)} onPress={() => setDraft((d) => ({ ...d, tag: toggle(d.tag, tag.name) }))} />
        ))}
      </View>

      {section(t('filters.amount'))}
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <TextField label={t('filters.min')} value={min} onChangeText={setMin} keyboardType="numeric" testID="filter-min" />
        </View>
        <View style={{ flex: 1 }}>
          <TextField label={t('filters.max')} value={max} onChangeText={setMax} keyboardType="numeric" testID="filter-max" />
        </View>
      </View>

      <CategoryPicker
        visible={pickingCategory !== null}
        onClose={() => setPickingCategory(null)}
        kind={pickingCategory ?? 'expense'}
        selectedId={draft.categoryId?.[0]}
        onSelect={(c) => setDraft((d) => ({ ...d, categoryId: [c.id] }))}
      />
    </Sheet>
  );
}
