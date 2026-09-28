// Category rules (F11): "Selalu kategorikan [merchant] sebagai [kategori]",
// created from corrections. Listed with usage and deletable.
import { useT } from '@finly/i18n/react';
import { View } from 'react-native';

import { invalidateMoney, moneyApi, useCategories, useCategoryRules } from '@/features/money/api';
import { CategoryIcon } from '@/features/money/components/Visuals';
import { moneyErrorMessage } from '@/features/money/errors';
import { categoryName } from '@/features/money/format';
import { Card, Divider, EmptyState, IconButton, ListItem, QueryState, Screen, toast, useTheme } from '@/ui';

export default function RulesScreen() {
  const { t, locale } = useT('money');
  const { spacing } = useTheme();
  const rules = useCategoryRules();
  const categories = useCategories(true);

  const remove = async (id: string) => {
    try {
      await moneyApi.deleteRule(id);
      await invalidateMoney();
      toast.success(t('rules.deleted'));
    } catch (error) {
      toast.error(moneyErrorMessage(error));
    }
  };

  return (
    <Screen title={t('rules.title')} back="/categories" testID="rules-screen" onRefresh={() => rules.refetch()}>
      <QueryState query={rules} empty={{ when: (r) => r.length === 0, render: () => <EmptyState icon="pricetags-outline" title={t('common:states.empty')} body={t('rules.empty')} /> }}>
        {(items) => (
          <Card padded={false}>
            {items.map((rule, i) => {
              const category = categories.data?.find((c) => c.id === rule.categoryId);
              return (
                <View key={rule.id}>
                  {i > 0 ? <Divider inset={spacing.lg} /> : null}
                  <ListItem
                    left={<CategoryIcon icon={category?.icon} color={category?.color} />}
                    title={`${rule.pattern} → ${categoryName(category, locale)}`}
                    subtitle={t('rules.hits', { count: rule.hits })}
                    right={<IconButton icon="trash-outline" accessibilityLabel={t('rules.delete')} onPress={() => void remove(rule.id)} color="negative" testID={`rule-delete-${rule.pattern}`} />}
                    testID={`rule-row-${rule.pattern}`}
                  />
                </View>
              );
            })}
          </Card>
        )}
      </QueryState>
    </Screen>
  );
}
