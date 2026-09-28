// Add or edit a charge (service, PB1/PBJT, PPN, packaging, delivery, tip,
// rounding, other) or a bill discount. Rates are never hardcoded: the person
// types the rate from the receipt, or the printed amount.
import { CHARGE_KINDS, PB1_MAX_RATE_BPS, type ChargeKind } from '@finly/domain';
import { useT } from '@finly/i18n/react';
import type { BillChargeInput, BillDiscountInput } from '@finly/validation';
import { useState } from 'react';

import { AmountInput, Button, SegmentedControl, Sheet, Text, TextField } from '@/ui';

import { formatPercent, newClientId, parsePercent } from '../draft';
import { Chip, ChipRow } from './Chip';

type Mode = 'rate' | 'amount';

export function newCharge(kind: ChargeKind = 'service'): BillChargeInput {
  return { id: newClientId(), kind, label: null, rateBps: null, amountMinor: null, base: 'subtotal' };
}

export function ChargeSheet({
  charge,
  isNew,
  onClose,
  onSave,
  onDelete,
}: {
  charge: BillChargeInput | null;
  isNew: boolean;
  onClose: () => void;
  onSave: (charge: BillChargeInput) => void;
  onDelete: (id: string) => void;
}) {
  const { t } = useT('bills');
  const [form, setForm] = useState(charge);
  const [mode, setMode] = useState<Mode>(charge?.amountMinor != null ? 'amount' : 'rate');
  const [rateText, setRateText] = useState(formatPercent(charge?.rateBps));
  const [negative, setNegative] = useState((charge?.amountMinor ?? 0) < 0);
  const [error, setError] = useState<string | null>(null);
  const [seen, setSeen] = useState(charge);
  if (seen !== charge) {
    setSeen(charge);
    setForm(charge);
    setMode(charge?.amountMinor != null || charge?.kind === 'rounding' ? 'amount' : 'rate');
    setRateText(formatPercent(charge?.rateBps));
    setNegative((charge?.amountMinor ?? 0) < 0);
    setError(null);
  }
  if (!form) return null;
  const rounding = form.kind === 'rounding';
  const effectiveMode: Mode = rounding ? 'amount' : mode;
  const rateBps = parsePercent(rateText);

  const save = () => {
    if (effectiveMode === 'rate') {
      if (rateBps == null) return setError(t('charge.invalid'));
      onSave({ ...form, rateBps, amountMinor: null });
    } else {
      const amount = Math.abs(form.amountMinor ?? 0);
      if (!amount) return setError(t('charge.invalid'));
      onSave({ ...form, rateBps: null, amountMinor: rounding && negative ? -amount : amount, base: rounding ? 'subtotal' : form.base });
    }
  };

  return (
    <Sheet
      visible={charge !== null}
      onClose={onClose}
      title={isNew ? t('charge.newTitle') : t('charge.editTitle')}
      testID="bill-charge-sheet"
      footer={<Button label={t('common:actions.save')} onPress={save} fullWidth testID="bill-charge-save" />}
    >
      <ChipRow>
        {CHARGE_KINDS.map((kind) => (
          <Chip key={kind} label={t(`charge.kinds.${kind}`)} selected={form.kind === kind} onPress={() => setForm({ ...form, kind })} testID={`bill-charge-kind-${kind}`} />
        ))}
      </ChipRow>
      <TextField label={t('charge.label')} value={form.label ?? ''} onChangeText={(label) => setForm({ ...form, label: label || null })} maxLength={60} testID="bill-charge-label" />
      {rounding ? (
        <SegmentedControl
          accessibilityLabel={t('charge.roundingDirection')}
          value={negative ? 'down' : 'up'}
          onChange={(v) => setNegative(v === 'down')}
          options={[
            { value: 'up', label: t('charge.roundingUp') },
            { value: 'down', label: t('charge.roundingDown'), testID: 'bill-charge-rounding-down' },
          ]}
        />
      ) : (
        <SegmentedControl
          value={mode}
          onChange={setMode}
          options={[
            { value: 'rate', label: t('charge.byRate'), testID: 'bill-charge-mode-rate' },
            { value: 'amount', label: t('charge.byAmount'), testID: 'bill-charge-mode-amount' },
          ]}
        />
      )}
      {effectiveMode === 'rate' ? (
        <TextField
          label={t('charge.rate')}
          placeholder={t('charge.ratePlaceholder')}
          value={rateText}
          onChangeText={setRateText}
          keyboardType="decimal-pad"
          testID="bill-charge-rate"
        />
      ) : (
        <AmountInput
          label={t('charge.amount')}
          value={form.amountMinor != null ? Math.abs(form.amountMinor) : null}
          onChange={(v) => setForm({ ...form, amountMinor: v })}
          keypad={false}
          testID="bill-charge-amount"
        />
      )}
      {form.kind !== 'service' && !rounding ? (
        <SegmentedControl
          accessibilityLabel={t('charge.base')}
          value={form.base}
          onChange={(base) => setForm({ ...form, base })}
          options={[
            { value: 'subtotal', label: t('charge.baseSubtotal') },
            { value: 'subtotal_service', label: t('charge.baseSubtotalService'), testID: 'bill-charge-base-service' },
          ]}
        />
      ) : null}
      {form.kind === 'tax_pb1' && effectiveMode === 'rate' && rateBps != null && rateBps > PB1_MAX_RATE_BPS ? (
        <Text variant="small" color="warning">
          {t('charge.rateHigh')}
        </Text>
      ) : null}
      {error ? (
        <Text variant="small" color="negative" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      {!isNew ? <Button label={t('charge.delete')} icon="trash-outline" variant="ghost" onPress={() => onDelete(form.id)} testID="bill-charge-delete" /> : null}
    </Sheet>
  );
}

export function newDiscount(): BillDiscountInput {
  return { id: newClientId(), label: null, amountMinor: null, rateBps: null };
}

export function DiscountSheet({
  discount,
  isNew,
  onClose,
  onSave,
  onDelete,
}: {
  discount: BillDiscountInput | null;
  isNew: boolean;
  onClose: () => void;
  onSave: (discount: BillDiscountInput) => void;
  onDelete: (id: string) => void;
}) {
  const { t } = useT('bills');
  const [form, setForm] = useState(discount);
  const [mode, setMode] = useState<Mode>(discount?.rateBps != null ? 'rate' : 'amount');
  const [rateText, setRateText] = useState(formatPercent(discount?.rateBps));
  const [error, setError] = useState<string | null>(null);
  const [seen, setSeen] = useState(discount);
  if (seen !== discount) {
    setSeen(discount);
    setForm(discount);
    setMode(discount?.rateBps != null ? 'rate' : 'amount');
    setRateText(formatPercent(discount?.rateBps));
    setError(null);
  }
  if (!form) return null;
  const save = () => {
    if (mode === 'rate') {
      const rateBps = parsePercent(rateText);
      if (rateBps == null) return setError(t('charge.invalid'));
      onSave({ ...form, rateBps, amountMinor: null });
    } else {
      if (!form.amountMinor) return setError(t('charge.invalid'));
      onSave({ ...form, rateBps: null });
    }
  };
  return (
    <Sheet
      visible={discount !== null}
      onClose={onClose}
      title={isNew ? t('discount.newTitle') : t('discount.editTitle')}
      testID="bill-discount-sheet"
      footer={<Button label={t('common:actions.save')} onPress={save} fullWidth testID="bill-discount-save" />}
    >
      <TextField label={t('discount.label')} value={form.label ?? ''} onChangeText={(label) => setForm({ ...form, label: label || null })} maxLength={60} testID="bill-discount-label" />
      <SegmentedControl
        value={mode}
        onChange={setMode}
        options={[
          { value: 'amount', label: t('charge.byAmount') },
          { value: 'rate', label: t('charge.byRate'), testID: 'bill-discount-mode-rate' },
        ]}
      />
      {mode === 'rate' ? (
        <TextField label={t('charge.rate')} value={rateText} onChangeText={setRateText} keyboardType="decimal-pad" testID="bill-discount-rate" />
      ) : (
        <AmountInput label={t('charge.amount')} value={form.amountMinor ?? null} onChange={(v) => setForm({ ...form, amountMinor: v })} keypad={false} testID="bill-discount-amount" />
      )}
      {error ? (
        <Text variant="small" color="negative" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      {!isNew ? <Button label={t('discount.delete')} icon="trash-outline" variant="ghost" onPress={() => onDelete(form.id)} testID="bill-discount-delete" /> : null}
    </Sheet>
  );
}
