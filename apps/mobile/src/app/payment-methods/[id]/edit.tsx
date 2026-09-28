// Edit a payment method (F6). A new number or holder name creates a new
// version and warns the people who owe me for 72 hours.
import { useT } from '@finly/i18n/react';
import { useLocalSearchParams } from 'expo-router';

import { usePaymentMethod } from '@/features/payment-methods/api';
import { MethodForm } from '@/features/payment-methods/MethodForm';
import { QueryState, Screen } from '@/ui';

export default function EditPaymentMethodScreen() {
  const { t } = useT('settlement');
  const { id } = useLocalSearchParams<{ id: string }>();
  const method = usePaymentMethod(id);
  return (
    <Screen back={id ? `/payment-methods/${id}` : '/payment-methods'} title={t('form.editTitle')} testID="payment-method-edit-screen">
      <QueryState query={method}>{(m) => <MethodForm key={`${m.id}:${m.version}`} existing={m} />}</QueryState>
    </Screen>
  );
}
