// Akun → "Rekening & e-wallet" (F6).
import { useT } from '@finly/i18n/react';
import { View } from 'react-native';

import { Card, ListItem, SectionHeader, useTheme } from '@/ui';

import { usePaymentMethods } from './api';

export default function PaymentMethodsSettingsSection() {
  const { t } = useT('settlement');
  const { spacing } = useTheme();
  const methods = usePaymentMethods();
  const count = methods.data?.items.length ?? 0;
  return (
    <View style={{ gap: spacing.sm }}>
      <SectionHeader title={t('settingsSection.title')} />
      <Card padded={false}>
        <ListItem
          title={t('settingsSection.item')}
          subtitle={count > 0 ? t('settingsSection.count', { count }) : t('settingsSection.hint')}
          left="card-outline"
          href="/payment-methods"
          testID="settings-payment-methods"
        />
      </Card>
    </View>
  );
}
