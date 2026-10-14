// Account create/edit form (F10): type, bank or e-wallet from the registry
// (neutral monograms), name, last-4 hint, opening balance (never income),
// credit limit and statement/due days for cards and paylater.
import { useT } from '@finly/i18n/react';
import type { AccountSubtype } from '@finly/validation';
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { AmountInput, Avatar, Button, Icon, Sheet, Text, TextField, useTheme } from '@/ui';

import { useRegistry, type RegistryItem } from '../api';
import { ACCOUNT_SUBTYPES, LIABILITY_SUBTYPES } from '../format';
import { AccountIcon, PickerRow } from './Visuals';

export interface AccountFormValues {
  subtype: AccountSubtype;
  registryEntryId: string | null;
  name: string;
  accountHint: string;
  openingBalanceMinor: number | null;
  creditLimitMinor: number | null;
  statementDay: string;
  dueDay: string;
  purpose: string;
}

export function emptyAccountValues(subtype: AccountSubtype): AccountFormValues {
  return { subtype, registryEntryId: null, name: '', accountHint: '', openingBalanceMinor: null, creditLimitMinor: null, statementDay: '', dueDay: '', purpose: '' };
}

const REGISTRY_KIND: Partial<Record<AccountSubtype, 'bank' | 'ewallet'>> = { bank: 'bank', ewallet: 'ewallet', credit_card: 'bank', paylater: 'ewallet' };

export function AccountTypeGrid({ onPick }: { onPick: (subtype: AccountSubtype) => void }) {
  const { t } = useT('money');
  const { colors, spacing, radius } = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      {ACCOUNT_SUBTYPES.map((s) => (
        <Pressable
          key={s}
          accessibilityRole="button"
          accessibilityLabel={t(`subtypes.${s}`)}
          onPress={() => onPick(s)}
          testID={`account-type-${s}`}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
            padding: spacing.md,
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: pressed ? colors.surfaceAlt : colors.surface,
          })}
        >
          <AccountIcon subtype={s} />
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong">{t(`subtypes.${s}`)}</Text>
            <Text variant="caption" color="textMuted">
              {t(`subtypeHints.${s}`)}
            </Text>
          </View>
          <Icon name="chevron-forward" size={18} color="textSubtle" />
        </Pressable>
      ))}
    </View>
  );
}

function RegistrySheet({ visible, kind, onClose, onPick }: { visible: boolean; kind: 'bank' | 'ewallet'; onClose: () => void; onPick: (item: RegistryItem | null) => void }) {
  const { t } = useT('money');
  const { colors, spacing, radius } = useTheme();
  const registry = useRegistry();
  const [q, setQ] = useState('');
  const items = useMemo(() => {
    const query = q.trim().toLowerCase();
    return (registry.data ?? []).filter((r) => r.kind === kind && (!query || r.name.toLowerCase().includes(query) || r.aliases.some((a) => a.includes(query))));
  }, [registry.data, kind, q]);
  const row = (key: string, label: string, sub: string | null, left: ReactNode, onPress: () => void, testID?: string) => (
    <Pressable
      key={key}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52, paddingHorizontal: spacing.sm, borderRadius: radius.md, backgroundColor: pressed ? colors.surfaceAlt : 'transparent' })}
    >
      {left}
      <View style={{ flex: 1 }}>
        <Text variant="body">{label}</Text>
        {sub ? (
          <Text variant="caption" color="textMuted">
            {sub}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
  return (
    <Sheet visible={visible} onClose={onClose} title={t('accounts.chooseProvider')} testID="registry-sheet">
      <TextField label={t('accounts.searchProvider')} hideLabel placeholder={t('accounts.searchProvider')} value={q} onChangeText={setQ} left={<Icon name="search-outline" size={18} color="textSubtle" />} testID="registry-search" />
      <View style={{ gap: spacing.xxs }}>
        {items.map((r) =>
          row(
            r.id,
            r.shortName,
            r.name !== r.shortName ? r.name : null,
            <Avatar name={r.shortName} size={36} />,
            () => {
              onPick(r);
              onClose();
            },
            `registry-${r.code}`,
          ),
        )}
        {row(
          'other',
          t('accounts.otherProvider'),
          null,
          <Icon name="create-outline" color="textMuted" />,
          () => {
            onPick(null);
            onClose();
          },
          'registry-other',
        )}
      </View>
    </Sheet>
  );
}

export function AccountForm({
  mode,
  initial,
  submitting,
  onSubmit,
}: {
  mode: 'create' | 'edit';
  initial: AccountFormValues;
  submitting?: boolean;
  onSubmit: (values: AccountFormValues) => void;
}) {
  const { t } = useT('money');
  const { spacing } = useTheme();
  const registry = useRegistry();
  const [values, setValues] = useState(initial);
  const [pickingProvider, setPickingProvider] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof AccountFormValues>(key: K, value: AccountFormValues[K]) => setValues((v) => ({ ...v, [key]: value }));
  const registryKind = REGISTRY_KIND[values.subtype];
  const provider = registry.data?.find((r) => r.id === values.registryEntryId);
  const liability = LIABILITY_SUBTYPES.has(values.subtype);
  const hasCredit = values.subtype === 'credit_card' || values.subtype === 'paylater';
  const openingLabel = liability ? t('accounts.openingDebt') : values.subtype === 'investment' ? t('accounts.currentValue') : t('accounts.openingBalance');

  const submit = () => {
    if (!values.name.trim()) return setError(t('accounts.name'));
    const day = (v: string) => (v ? Number(v) : null);
    for (const d of [day(values.statementDay), day(values.dueDay)]) if (d !== null && (!Number.isInteger(d) || d < 1 || d > 31)) return setError(t('accounts.dayPlaceholder'));
    setError(null);
    onSubmit({ ...values, name: values.name.trim(), purpose: values.purpose.trim() });
  };

  return (
    <View style={{ gap: spacing.lg }}>
      {registryKind ? (
        <PickerRow
          label={t('accounts.chooseProvider')}
          value={provider?.shortName ?? t('accounts.otherProvider')}
          left={provider ? <Avatar name={provider.shortName} size={32} /> : <AccountIcon subtype={values.subtype} size={32} />}
          onPress={() => setPickingProvider(true)}
          testID="account-provider"
        />
      ) : null}
      <TextField label={t('accounts.name')} placeholder={t('accounts.namePlaceholder')} value={values.name} onChangeText={(v) => set('name', v)} maxLength={60} testID="account-name" />
      <TextField label={t('accounts.purpose')} placeholder={t('accounts.purposePlaceholder')} value={values.purpose} onChangeText={(v) => set('purpose', v)} maxLength={40} testID="account-purpose" />
      {values.subtype === 'bank' || values.subtype === 'ewallet' || hasCredit || values.subtype === 'emoney_card' ? (
        <TextField
          label={t('accounts.hint')}
          hint={t('accounts.hintHelp')}
          value={values.accountHint}
          onChangeText={(v) => set('accountHint', v.replace(/\D/g, '').slice(0, 4))}
          keyboardType="number-pad"
          maxLength={4}
          testID="account-hint"
        />
      ) : null}
      {mode === 'create' ? (
        <View style={{ gap: spacing.xs }}>
          <AmountInput value={values.openingBalanceMinor} onChange={(v) => set('openingBalanceMinor', v)} label={openingLabel} keypad={false} testID="account-opening" />
          <Text variant="small" color="textSubtle">
            {t('accounts.openingHint')}
          </Text>
        </View>
      ) : null}
      {hasCredit ? (
        <>
          <AmountInput value={values.creditLimitMinor} onChange={(v) => set('creditLimitMinor', v)} label={t('accounts.creditLimit')} keypad={false} testID="account-limit" />
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <TextField label={t('accounts.statementDay')} placeholder={t('accounts.dayPlaceholder')} value={values.statementDay} onChangeText={(v) => set('statementDay', v.replace(/\D/g, '').slice(0, 2))} keyboardType="number-pad" testID="account-statement-day" />
            </View>
            <View style={{ flex: 1 }}>
              <TextField label={t('accounts.dueDay')} placeholder={t('accounts.dayPlaceholder')} value={values.dueDay} onChangeText={(v) => set('dueDay', v.replace(/\D/g, '').slice(0, 2))} keyboardType="number-pad" testID="account-due-day" />
            </View>
          </View>
        </>
      ) : null}
      {error ? (
        <Text variant="small" color="negative" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <Button label={t('accounts.save')} onPress={submit} loading={submitting} fullWidth testID="account-save" />
      {registryKind ? (
        <RegistrySheet
          visible={pickingProvider}
          kind={registryKind}
          onClose={() => setPickingProvider(false)}
          onPick={(item) => {
            setValues((v) => ({ ...v, registryEntryId: item?.id ?? null, name: v.name || !item ? v.name : item.shortName }));
          }}
        />
      ) : null}
    </View>
  );
}
