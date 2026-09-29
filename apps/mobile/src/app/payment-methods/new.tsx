// Add a bank account, e-wallet or QRIS (F6).
import { useT } from '@finly/i18n/react';

import { MethodForm } from '@/features/payment-methods/MethodForm';
import { Screen } from '@/ui';

export default function NewPaymentMethodScreen() {
  const { t } = useT('settlement');
  return (
    <Screen back="/payment-methods" title={t('form.newTitle')} testID="payment-method-new-screen">
      <MethodForm />
    </Screen>
  );
}
