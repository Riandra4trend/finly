// Category and account pickers (bottom sheets).
import { useT } from '@finly/i18n/react';
import type { AccountView, CategoryView } from '@finly/validation';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Amount, EmptyState, Icon, Sheet, Text, TextField, useTheme } from '@/ui';

import { useAccounts, useCategories } from '../api';
import { categoryName } from '../format';
import { AccountIcon, CategoryIcon } from './Visuals';

/** Parents followed by their sub-categories, pickable ones only (never system or archived). */
export function orderedCategories(all: readonly CategoryView[], kind: 'expense' | 'income'): { category: CategoryView; depth: number }[] {
  const pickable = all.filter((c) => c.kind === kind && !c.isSystem && !c.isArchived);
  const ids = new Set(pickable.map((c) => c.id));
  const out: { category: CategoryView; depth: number }[] = [];
  for (const parent of pickable.filter((c) => !c.parentId || !ids.has(c.parentId))) {
    out.push({ category: parent, depth: 0 });
    for (const child of pickable.filter((c) => c.parentId === parent.id)) out.push({ category: child, depth: 1 });
  }
  return out;
}

export function CategoryPicker({
  visible,
  onClose,
  kind,
  selectedId,
  onSelect,
}: {
  visible: boolean;
  onClose: () => void;
  kind: 'expense' | 'income';
  selectedId?: string | null;
  onSelect: (category: CategoryView) => void;
}) {
  const { t, locale } = useT('money');
  const { colors, spacing, radius } = useTheme();
  const categories = useCategories();
  const [query, setQuery] = useState('');
  const rows = useMemo(() => {
    const list = orderedCategories(categories.data ?? [], kind);
    const q = query.trim().toLowerCase();
    return q ? list.filter(({ category }) => categoryName(category, locale).toLowerCase().includes(q)) : list;
  }, [categories.data, kind, query, locale]);

  return (
    <Sheet visible={visible} onClose={onClose} title={t('picker.category')} testID="category-picker">
      <TextField label={t('picker.searchCategory')} hideLabel placeholder={t('picker.searchCategory')} value={query} onChangeText={setQuery} left={<Icon name="search-outline" size={18} color="textSubtle" />} />
      <View style={{ gap: spacing.xxs }}>
        {rows.map(({ category, depth }) => {
          const selected = category.id === selectedId;
          return (
            <Pressable
              key={category.id}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={categoryName(category, locale)}
              onPress={() => {
                onSelect(category);
                onClose();
                setQuery('');
              }}
              testID={`category-option-${category.code}`}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                minHeight: 48,
                paddingLeft: depth ? spacing.xl + spacing.md : spacing.sm,
                paddingRight: spacing.sm,
                borderRadius: radius.md,
                backgroundColor: selected ? colors.primarySoft : pressed ? colors.surfaceAlt : 'transparent',
              })}
            >
              <CategoryIcon icon={category.icon} color={category.color} size={depth ? 28 : 34} />
              <Text variant={depth ? 'body' : 'bodyStrong'} style={{ flex: 1 }}>
                {categoryName(category, locale)}
              </Text>
              {selected ? <Icon name="checkmark" size={20} color="primary" /> : null}
            </Pressable>
          );
        })}
      </View>
    </Sheet>
  );
}

export function AccountPicker({
  visible,
  onClose,
  selectedId,
  excludeId,
  onSelect,
  title,
}: {
  visible: boolean;
  onClose: () => void;
  selectedId?: string | null;
  excludeId?: string | null;
  onSelect: (account: AccountView) => void;
  title?: string;
}) {
  const { t } = useT('money');
  const { colors, spacing, radius } = useTheme();
  const accounts = useAccounts();
  const list = (accounts.data ?? []).filter((a) => a.id !== excludeId);
  return (
    <Sheet visible={visible} onClose={onClose} title={title ?? t('picker.account')} testID="account-picker">
      {list.length === 0 ? <EmptyState icon="wallet-outline" title={t('picker.noAccounts')} /> : null}
      <View style={{ gap: spacing.xxs }}>
        {list.map((a) => {
          const selected = a.id === selectedId;
          return (
            <Pressable
              key={a.id}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={a.name}
              onPress={() => {
                onSelect(a);
                onClose();
              }}
              testID={`account-option-${a.name}`}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                minHeight: 56,
                paddingHorizontal: spacing.sm,
                borderRadius: radius.md,
                backgroundColor: selected ? colors.primarySoft : pressed ? colors.surfaceAlt : 'transparent',
              })}
            >
              <AccountIcon subtype={a.subtype} providerName={a.registry?.shortName} />
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong" numberOfLines={1}>
                  {a.name}
                </Text>
                <Text variant="caption" color="textMuted">
                  {t(`subtypes.${a.subtype}`)}
                </Text>
              </View>
              <Amount value={a.balanceMinor} variant="label" tone={a.type === 'liability' ? 'negative' : 'default'} />
            </Pressable>
          );
        })}
      </View>
    </Sheet>
  );
}
