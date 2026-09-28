// E-statement import (F1): choose the account, the bank (its saved CSV format
// is applied automatically), a CSV or PDF file and, for a locked PDF, its
// password (sent once, never stored); then the preview at /imports/<id>.
import { useT } from '@finly/i18n/react';
import * as DocumentPicker from 'expo-document-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { demoStatementCsv } from '@/features/capture-setup/demo';
import { importsApi, useImports, type PickedFile } from '@/features/imports/api';
import { demoFile } from '@/features/imports/demoFile';
import { useAccounts, useRegistry } from '@/features/money/api';
import { Chip } from '@/features/money/components/Visuals';
import { formatDateTime } from '@/features/money/format';
import { errorMessage } from '@/lib/errors';
import { useAuthStore } from '@/stores/auth';
import { Badge, Button, Card, Divider, EmptyState, ListItem, Screen, Text, TextField, toast, useTheme } from '@/ui';

const IMPORTABLE = new Set(['bank', 'ewallet', 'credit_card', 'paylater', 'cash', 'emoney_card']);

export default function ImportsScreen() {
  const { t, locale } = useT('capture-setup');
  const { spacing } = useTheme();
  const tz = useAuthStore((s) => s.user?.timezone);
  const accounts = useAccounts();
  const registry = useRegistry();
  const imports = useImports();
  const [chosenAccountId, setAccountId] = useState<string | null>(null);
  /** undefined: follow the account's bank (its saved CSV format). */
  const [chosenSource, setSourceCode] = useState<string | null | undefined>(undefined);
  const [file, setFile] = useState<PickedFile | null>(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<'upload' | 'demo' | null>(null);

  const usable = (accounts.data ?? []).filter((a) => !a.isArchived && IMPORTABLE.has(a.subtype));
  // Default to the first account, and to the account's bank for the saved format.
  const accountId = chosenAccountId ?? usable[0]?.id ?? null;
  const account = usable.find((a) => a.id === accountId) ?? null;
  const sourceCode = chosenSource === undefined ? (account?.registry?.code ?? null) : chosenSource;
  const banks = (registry.data ?? []).filter((r) => r.kind === 'bank' || r.kind === 'ewallet');
  const isPdf = Boolean(file && /\.pdf$/i.test(file.name));

  const pick = async () => {
    const picked = await DocumentPicker.getDocumentAsync({
      type: ['text/csv', 'text/comma-separated-values', 'application/vnd.ms-excel', 'application/pdf', 'text/plain'],
      copyToCacheDirectory: true,
      multiple: false,
    });
    const asset = picked.canceled ? null : picked.assets[0];
    if (asset) setFile({ uri: asset.uri, name: asset.name, mimeType: asset.mimeType, file: asset.file ?? null });
  };

  const start = async (which: 'upload' | 'demo') => {
    if (!accountId) return;
    const source: PickedFile | null =
      which === 'demo' ? demoFile('mutasi-demo.csv', demoStatementCsv()) : file;
    if (!source) return;
    setBusy(which);
    try {
      const fileId = await importsApi.upload(source);
      const view = await importsApi.create({ fileId, ledgerAccountId: accountId, sourceCode, password: isPdf && which === 'upload' && password ? password : null });
      setPassword('');
      router.push(`/imports/${view.id}`);
    } catch (error) {
      toast.error(errorMessage(error, t));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen title={t('imports.title')} back="/capture/setup" onRefresh={() => imports.refetch()} testID="imports-screen">
      <Text variant="body" color="textMuted">
        {t('imports.intro')}
      </Text>

      <Card title={t('imports.new')} testID="imports-new">
        {accounts.isSuccess && usable.length === 0 ? (
          <EmptyState icon="wallet-outline" title={t('imports.noAccounts')} action={{ label: t('imports.addAccount'), onPress: () => router.push('/accounts/new') }} />
        ) : (
          <>
            <Text variant="label">{t('imports.account')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {usable.map((a) => (
                <Chip key={a.id} label={a.name} selected={a.id === accountId} onPress={() => setAccountId(a.id)} testID={`imports-account-${a.id}`} />
              ))}
            </View>
            <Text variant="label">{t('imports.bank')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              <Chip label={t('imports.bankNone')} selected={sourceCode === null} onPress={() => setSourceCode(null)} testID="imports-bank-none" />
              {banks.map((b) => (
                <Chip key={b.code} label={b.shortName} selected={sourceCode === b.code} onPress={() => setSourceCode(b.code)} testID={`imports-bank-${b.code}`} />
              ))}
            </View>
            <Text variant="label">{t('imports.file')}</Text>
            <Button label={file ? t('imports.picked', { name: file.name }) : t('imports.pickFile')} variant="secondary" icon="document-attach-outline" onPress={() => void pick()} testID="imports-pick" />
            {isPdf ? (
              <TextField
                label={t('imports.password')}
                hint={t('imports.passwordHint')}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="password"
                testID="imports-password"
              />
            ) : null}
            <Button label={t('imports.start')} icon="cloud-upload-outline" onPress={() => void start('upload')} disabled={!file || !accountId} loading={busy === 'upload'} testID="imports-start" />
            {__DEV__ ? (
              <Button label={t('imports.demo')} variant="ghost" icon="flask-outline" onPress={() => void start('demo')} disabled={!accountId} loading={busy === 'demo'} testID="imports-demo" />
            ) : null}
          </>
        )}
      </Card>

      <Card title={t('imports.history')} padded={false} testID="imports-history">
        {(imports.data?.items ?? []).length === 0 ? (
          <View style={{ padding: spacing.lg }}>
            <Text variant="caption" color="textMuted">
              {t('imports.noHistory')}
            </Text>
          </View>
        ) : (
          (imports.data?.items ?? []).map((item, i) => (
            <View key={item.id}>
              {i > 0 ? <Divider inset={spacing.lg} /> : null}
              <ListItem
                title={`${item.accountName} · ${item.format.toUpperCase()}`}
                subtitle={`${formatDateTime(item.createdAt, tz, locale)} · ${t('imports.summary', { created: item.counts.created, existing: item.counts.existing })}`}
                left="document-text-outline"
                right={<Badge label={t(`imports.status.${item.status}`)} tone={item.status === 'imported' ? 'positive' : item.status === 'previewed' ? 'info' : 'neutral'} />}
                href={`/imports/${item.id}`}
                testID={`imports-item-${i}`}
              />
            </View>
          ))
        )}
      </Card>
    </Screen>
  );
}
