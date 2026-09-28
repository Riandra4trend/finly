// Step 5: pick banks and e-wallets from the registry (and cash), each with an
// optional current balance; creates accounts through POST /v1/accounts
// (money stream), which posts the opening balance.
import { newIdempotencyKey } from '@finly/api-client';
import { useT } from '@finly/i18n/react';
import { useMemo, useRef, useState } from 'react';
import { View } from 'react-native';

import { invalidateMoney, moneyApi, useAccounts, useRegistry } from '@/features/money/api';
import { errorMessage } from '@/lib/errors';
import { parseMoneyInput } from '@/lib/money';
import { Amount, Badge, Button, Card, Divider, Icon, ListItem, LoadingState, Text, TextField, toast, useTheme } from '@/ui';

import { CheckRow, StepFrame, type StepProps } from './StepFrame';

const CASH = 'cash';

interface Choice {
  balance: string;
}

export function AccountsStep({ index, total, next }: StepProps) {
  const { t } = useT('identity');
  const { spacing } = useTheme();
  const registry = useRegistry();
  const accounts = useAccounts();
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<Record<string, Choice>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // One idempotency key per choice, so a retry after a timeout never creates twice.
  const keys = useRef(new Map<string, string>());
  const created = useRef(new Set<string>());

  const existingRegistryIds = useMemo(
    () => new Set((accounts.data ?? []).map((a) => a.registry?.id).filter((id): id is string => Boolean(id))),
    [accounts.data],
  );

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (registry.data ?? [])
      .filter((r) => !existingRegistryIds.has(r.id))
      .filter((r) => !q || [r.name, r.shortName, ...r.aliases].some((s) => s.toLowerCase().includes(q)))
      .slice(0, 40);
  }, [registry.data, query, existingRegistryIds]);

  const toggle = (id: string, on: boolean) =>
    setChosen((c) => {
      const copy = { ...c };
      if (on) copy[id] = copy[id] ?? { balance: '' };
      else delete copy[id];
      return copy;
    });

  const selectedIds = Object.keys(chosen);

  const submit = async () => {
    setError(null);
    const parsed = new Map<string, number>();
    for (const id of selectedIds) {
      const raw = chosen[id]?.balance.trim() ?? '';
      if (!raw) {
        parsed.set(id, 0);
        continue;
      }
      const minor = parseMoneyInput(raw);
      if (minor === null || minor < 0) {
        setError(t('onboarding.accounts.balanceInvalid'));
        return;
      }
      parsed.set(id, minor);
    }
    setBusy(true);
    try {
      for (const id of selectedIds) {
        if (created.current.has(id)) continue;
        let key = keys.current.get(id);
        if (!key) {
          key = newIdempotencyKey();
          keys.current.set(id, key);
        }
        const openingBalanceMinor = parsed.get(id) ?? 0;
        if (id === CASH) {
          await moneyApi.createAccount({ subtype: 'cash', name: t('onboarding.accounts.cash'), openingBalanceMinor }, key);
        } else {
          const entry = registry.data?.find((r) => r.id === id);
          if (!entry) continue;
          await moneyApi.createAccount(
            { subtype: entry.kind === 'bank' ? 'bank' : 'ewallet', name: entry.shortName || entry.name, registryEntryId: entry.id, openingBalanceMinor },
            key,
          );
        }
        created.current.add(id);
      }
      if (selectedIds.length > 0) {
        toast.success(t('onboarding.accounts.added', { count: selectedIds.length }));
        void invalidateMoney();
      }
      await next();
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setBusy(false);
    }
  };

  const balanceField = (id: string) =>
    chosen[id] ? (
      <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.md }}>
        <TextField
          label={t('onboarding.accounts.balance')}
          value={chosen[id]?.balance ?? ''}
          onChangeText={(balance) => setChosen((c) => ({ ...c, [id]: { balance } }))}
          keyboardType="numeric"
          inputMode="decimal"
          placeholder="0"
          left={<Text color="textMuted">Rp</Text>}
          testID={`onboarding-account-balance-${id}`}
        />
      </View>
    ) : null;

  return (
    <StepFrame
      index={index}
      total={total}
      title={t('onboarding.accounts.title')}
      body={t('onboarding.accounts.body')}
      testID="onboarding-accounts"
      footer={
        <>
          <Button
            label={selectedIds.length > 0 ? t('onboarding.accounts.save') : t('onboarding.skip')}
            variant={selectedIds.length > 0 ? 'primary' : 'secondary'}
            onPress={() => void submit()}
            loading={busy}
            fullWidth
            testID="onboarding-next"
          />
        </>
      }
    >
      {(accounts.data ?? []).length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <Text variant="label" color="textMuted">
            {t('onboarding.accounts.existing')}
          </Text>
          <Card padded={false}>
            {(accounts.data ?? []).map((a, i) => (
              <View key={a.id}>
                {i > 0 ? <Divider inset={spacing.lg} /> : null}
                <ListItem title={a.name} left="wallet-outline" right={<Amount value={a.balanceMinor} variant="body" />} />
              </View>
            ))}
          </Card>
        </View>
      ) : null}
      <View style={{ gap: spacing.sm }}>
        <CheckRow label={t('onboarding.accounts.cash')} checked={Boolean(chosen[CASH])} onChange={(on) => toggle(CASH, on)} testID="onboarding-account-cash" />
        {chosen[CASH] ? <Card padded={false}>{balanceField(CASH)}</Card> : null}
      </View>
      <TextField
        label={t('onboarding.accounts.search')}
        hideLabel
        placeholder={t('onboarding.accounts.search')}
        value={query}
        onChangeText={setQuery}
        autoCorrect={false}
        autoCapitalize="none"
        testID="onboarding-account-search"
      />
      {selectedIds.length > 0 ? <Badge label={t('onboarding.accounts.selected', { count: selectedIds.length })} tone="primary" /> : null}
      {registry.isLoading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <Text variant="caption" color="textMuted">
          {t('onboarding.accounts.empty')}
        </Text>
      ) : (
        <Card padded={false}>
          {items.map((r, i) => (
            <View key={r.id}>
              {i > 0 ? <Divider inset={spacing.lg} /> : null}
              <ListItem
                title={r.name}
                subtitle={r.kind === 'bank' ? 'Bank' : 'E-wallet'}
                left={r.kind === 'bank' ? 'business-outline' : 'phone-portrait-outline'}
                right={chosen[r.id] ? <Icon name="checkmark-circle" size={22} color="primary" /> : undefined}
                onPress={() => toggle(r.id, !chosen[r.id])}
                accessibilityLabel={r.name}
                testID={`onboarding-account-${r.code}`}
              />
              {balanceField(r.id)}
            </View>
          ))}
        </Card>
      )}
      {error ? (
        <Text variant="caption" color="negative" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </StepFrame>
  );
}
