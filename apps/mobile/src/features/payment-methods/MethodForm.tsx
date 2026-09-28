// Add or edit a payment method (F6): bank account (registry bank, digits),
// e-wallet (provider, phone number or ID), or QRIS image (validated by the API
// on save). Saving asks for the PIN (step-up).
import {
  BANK_ACCOUNT_MAX_DIGITS,
  BANK_ACCOUNT_MIN_DIGITS,
  normalizeAccountNumber,
  normalizeEwalletId,
  type MyPaymentMethod,
  type PaymentMethodCreate,
  type PaymentMethodKind,
  type PaymentMethodUpdate,
} from '@finly/validation';
import { useT } from '@finly/i18n/react';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Image, View } from 'react-native';

import { StepUpCancelled, useStepUp } from '@/features/identity/useStepUp';
import { errorMessage } from '@/lib/errors';
import { Button, Card, Divider, SegmentedControl, SwitchRow, Text, TextField, toast, useTheme } from '@/ui';

import { invalidatePaymentMethods, pickAndUpload, pmApi, useMyCircles, useRegistry, type RegistryEntry } from './api';
import { Chips } from './components';

const KINDS: PaymentMethodKind[] = ['bank_account', 'ewallet', 'qris_image'];

function matches(entry: RegistryEntry, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [entry.name, entry.shortName, ...entry.aliases].some((v) => v.toLowerCase().includes(q));
}

export function MethodForm({ existing }: { existing?: MyPaymentMethod }) {
  const { t } = useT('settlement');
  const { spacing } = useTheme();
  const queryClient = useQueryClient();
  const { withStepUp } = useStepUp();
  const registry = useRegistry();
  const circles = useMyCircles();
  const editing = Boolean(existing);

  const [kind, setKind] = useState<PaymentMethodKind>(existing?.kind ?? 'bank_account');
  const [providerId, setProviderId] = useState<string | null>(existing?.registryEntryId ?? null);
  const [query, setQuery] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [holderName, setHolderName] = useState(existing?.holderName ?? '');
  const [label, setLabel] = useState(existing?.label ?? '');
  const [qris, setQris] = useState<{ fileId: string; previewUri: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [circleIds, setCircleIds] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);

  const providerKind = kind === 'ewallet' ? 'ewallet' : 'bank';
  const providers = useMemo(() => (registry.data?.items ?? []).filter((r) => r.kind === providerKind), [registry.data, providerKind]);
  const shown = providers.filter((p) => matches(p, query) || p.id === providerId).slice(0, 24);
  const activeCircles = (circles.data?.items ?? []).filter((c) => !c.isArchived);

  // Inline validation, shown after the first submit.
  const numberError = (() => {
    if (kind === 'qris_image') return null;
    if (!accountNumber.trim()) return editing ? null : t('form.required');
    if (kind === 'bank_account') {
      const n = normalizeAccountNumber(accountNumber);
      return /^\d+$/.test(n) && n.length >= BANK_ACCOUNT_MIN_DIGITS && n.length <= BANK_ACCOUNT_MAX_DIGITS ? null : t('errors.invalid_account_number');
    }
    return normalizeEwalletId(accountNumber) ? null : t('errors.invalid_ewallet_id');
  })();
  const providerError = kind !== 'qris_image' && !providerId ? t('errors.invalid_provider') : null;
  const holderError = kind !== 'qris_image' && holderName.trim().length < 2 ? t('form.required') : null;
  const qrisError = kind === 'qris_image' && !editing && !qris ? t('form.required') : null;
  const valid = !numberError && !providerError && !holderError && !qrisError;

  const pickQris = async () => {
    setUploading(true);
    try {
      const uploaded = await pickAndUpload('qris');
      if (uploaded) setQris({ fileId: uploaded.fileId, previewUri: uploaded.previewUri });
    } catch (e) {
      toast.error(errorMessage(e, t));
    } finally {
      setUploading(false);
    }
  };

  const submit = async () => {
    setSubmitted(true);
    if (!valid) return;
    setSaving(true);
    try {
      if (existing) {
        const patch: PaymentMethodUpdate = {};
        if ((label.trim() || null) !== existing.label) patch.label = label.trim() || null;
        if (holderName.trim() && holderName.trim() !== existing.holderName) patch.holderName = holderName.trim();
        if (existing.kind !== 'qris_image') {
          if (accountNumber.trim()) patch.accountNumber = accountNumber.trim();
          if (providerId && providerId !== existing.registryEntryId) patch.registryEntryId = providerId;
        }
        if (Object.keys(patch).length > 0) await withStepUp((token) => pmApi.update(existing.id, patch, token));
        invalidatePaymentMethods(queryClient, existing.shares.map((s) => s.circleId));
        toast.success(t('form.saved'));
        router.back();
        return;
      }
      const base = { label: label.trim() || undefined, circleIds };
      const input: PaymentMethodCreate =
        kind === 'qris_image'
          ? { kind, qrisFileId: qris?.fileId ?? '', ...(holderName.trim() ? { holderName: holderName.trim() } : {}), ...base }
          : { kind, registryEntryId: providerId ?? '', accountNumber: accountNumber.trim(), holderName: holderName.trim(), ...base };
      const created = await withStepUp((token) => pmApi.create(input, token));
      invalidatePaymentMethods(queryClient, circleIds);
      toast.success(t('form.saved'));
      router.replace(`/payment-methods/${created.id}`);
    } catch (e) {
      if (!(e instanceof StepUpCancelled)) toast.error(errorMessage(e, t));
    } finally {
      setSaving(false);
    }
  };

  const toggleCircle = (id: string, on: boolean) => setCircleIds((ids) => (on ? [...ids, id] : ids.filter((x) => x !== id)));

  return (
    <View style={{ gap: spacing.md }} testID="payment-method-form">
      {!editing ? (
        <SegmentedControl
          accessibilityLabel={t('form.kind')}
          options={KINDS.map((k) => ({ value: k, label: t(`kinds.${k}`), testID: `pm-form-kind-${k}` }))}
          value={kind}
          onChange={(k) => {
            setKind(k);
            setProviderId(null);
            setQuery('');
          }}
        />
      ) : null}

      {kind !== 'qris_image' ? (
        <Card>
          <View style={{ gap: spacing.md }}>
            <Text variant="label" color="textMuted">
              {kind === 'ewallet' ? t('form.providerEwallet') : t('form.provider')}
            </Text>
            <TextField
              label={kind === 'ewallet' ? t('form.providerSearchEwallet') : t('form.providerSearch')}
              value={query}
              onChangeText={setQuery}
              autoCapitalize="none"
              testID="pm-form-provider-search"
            />
            {shown.length > 0 ? (
              <Chips options={shown.map((p) => ({ value: p.id, label: p.shortName, testID: `pm-form-provider-${p.code}` }))} value={providerId} onChange={setProviderId} />
            ) : (
              <Text variant="caption" color="textMuted">
                {t('form.providerNone')}
              </Text>
            )}
            {submitted && providerError ? (
              <Text variant="caption" color="negative" accessibilityRole="alert">
                {providerError}
              </Text>
            ) : null}
            <TextField
              label={kind === 'ewallet' ? t('form.ewalletId') : t('form.accountNumber')}
              hint={editing ? t('form.accountNumberKeep') : kind === 'ewallet' ? t('form.ewalletIdHint') : t('form.accountNumberHint')}
              value={accountNumber}
              onChangeText={setAccountNumber}
              keyboardType={kind === 'bank_account' ? 'number-pad' : 'default'}
              autoCapitalize="none"
              autoComplete="off"
              error={submitted ? numberError : null}
              testID="pm-form-number"
            />
            <TextField
              label={t('form.holderName')}
              hint={t('form.holderNameHint')}
              value={holderName}
              onChangeText={setHolderName}
              autoCapitalize="words"
              error={submitted ? holderError : null}
              testID="pm-form-holder"
            />
          </View>
        </Card>
      ) : (
        <Card>
          <View style={{ gap: spacing.md }}>
            <Text variant="caption" color="textMuted">
              {t('form.qrisHint')}
            </Text>
            {qris ? <Image source={{ uri: qris.previewUri }} style={{ width: '100%', aspectRatio: 1 }} resizeMode="contain" accessibilityLabel={t('kinds.qris_image')} /> : null}
            {qris ? (
              <Text variant="caption" color="positive">
                {t('form.qrisReady')}
              </Text>
            ) : null}
            {!editing ? (
              <Button
                label={uploading ? t('form.qrisUploading') : qris ? t('form.qrisChange') : t('form.qrisPick')}
                icon="image-outline"
                variant="secondary"
                loading={uploading}
                onPress={() => void pickQris()}
                testID="pm-form-qris-pick"
              />
            ) : null}
            {submitted && qrisError ? (
              <Text variant="caption" color="negative" accessibilityRole="alert">
                {qrisError}
              </Text>
            ) : null}
            <TextField label={t('form.holderName')} value={holderName} onChangeText={setHolderName} autoCapitalize="words" testID="pm-form-holder" />
          </View>
        </Card>
      )}

      <TextField label={t('form.label')} hint={t('form.labelHint')} value={label} onChangeText={setLabel} maxLength={40} testID="pm-form-label" />

      {!editing ? (
        <View style={{ gap: spacing.sm }}>
          <Text variant="label" color="textMuted">
            {t('form.shareTitle')}
          </Text>
          <Card padded={false}>
            {activeCircles.length === 0 ? (
              <View style={{ padding: spacing.lg }}>
                <Text variant="caption" color="textMuted">
                  {t('form.noCircles')}
                </Text>
              </View>
            ) : (
              activeCircles.map((c, i) => (
                <View key={c.id}>
                  {i > 0 ? <Divider inset={spacing.lg} /> : null}
                  <SwitchRow
                    label={`${c.emoji ? `${c.emoji} ` : ''}${c.name}`}
                    value={circleIds.includes(c.id)}
                    onValueChange={(on) => toggleCircle(c.id, on)}
                    testID={`pm-form-circle-${i}`}
                  />
                </View>
              ))
            )}
          </Card>
          <Text variant="caption" color="textMuted">
            {t('form.shareHint')}
          </Text>
        </View>
      ) : (
        <Text variant="caption" color="warning">
          {t('form.changeWarning')}
        </Text>
      )}

      <Text variant="caption" color="textMuted">
        {t('form.pinNote')}
      </Text>
      <Button label={t('form.save')} onPress={() => void submit()} loading={saving} disabled={uploading} testID="pm-form-save" />
    </View>
  );
}
