// Akun → Keuangan: accounts, categories and category rules.
import { useT } from '@finly/i18n/react';
import { View } from 'react-native';

import { Card, Divider, ListItem, SectionHeader, useTheme } from '@/ui';

export default function MoneySettingsSection() {
  const { t } = useT('money');
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      <SectionHeader title={t('settings.section')} />
      <Card padded={false}>
        <ListItem left="wallet-outline" title={t('settings.accounts')} subtitle={t('settings.accountsHint')} href="/accounts" testID="settings-accounts" />
        <Divider inset={spacing.lg} />
        <ListItem left="pricetags-outline" title={t('settings.categories')} subtitle={t('settings.categoriesHint')} href="/categories" testID="settings-categories" />
        <Divider inset={spacing.lg} />
        <ListItem left="options-outline" title={t('settings.rules')} subtitle={t('settings.rulesHint')} href="/categories/rules" testID="settings-rules" />
      </Card>
    </View>
  );
}
