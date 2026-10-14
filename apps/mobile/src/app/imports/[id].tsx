// One statement import: CSV column mapping (saved as a per-bank preset),
// preview with reconciliation (new / already recorded / in the Review Inbox /
// unreadable), unticking rows, commit, and the closing-balance check with
// "Sesuaikan" (F1 e-statement import, F10 balance check).
import { useT } from '@finly/i18n/react';
import type { CsvDelimiter, ImportColumnMapping, ImportDateFormat, ImportRow, ImportView } from '@finly/validation';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { invalidateAfterAdjustment } from '@/features/capture-setup/api';
import { BalanceMismatch } from '@/features/capture-setup/BalanceMismatch';
import { importKeys, importsApi, useImport } from '@/features/imports/api';
import { Chip } from '@/features/money/components/Visuals';
import { errorMessage } from '@/lib/errors';
import { NOT_SET } from '@/lib/format';
import { queryClient } from '@/lib/queryClient';
import { Amount, Badge, Button, Card, Icon, QueryState, Screen, SegmentedControl, SwitchRow, Text, TextField, toast, useTheme, type BadgeTone } from '@/ui';

type ColumnField = 'date' | 'description' | 'amount' | 'debit' | 'credit' | 'directionColumn' | 'balance';
const FIELDS: ColumnField[] = ['date', 'description', 'amount', 'debit', 'credit', 'directionColumn', 'balance'];
const DATE_FORMATS: ImportDateFormat[] = ['DD/MM/YYYY', 'DD-MM-YYYY', 'YYYY-MM-DD', 'MM/DD/YYYY', 'DD MMM YYYY'];
const DELIMITERS: { value: CsvDelimiter; label: string }[] = [
  { value: ',', label: ',' },
  { value: ';', label: ';' },
  { value: '\t', label: 'Tab' },
  { value: '|', label: '|' },
];

const MATCH_TONE: Record<ImportRow['match'], BadgeTone> = { new: 'primary', existing: 'neutral', pending_capture: 'info', invalid: 'warning' };

function setView(view: ImportView) {
  queryClient.setQueryData(importKeys.one(view.id), view);
  void queryClient.invalidateQueries({ queryKey: importKeys.list });
}

function MappingEditor({ view, onApplied }: { view: ImportView; onApplied: () => void }) {
  const { t } = useT('capture-setup');
  const { spacing } = useTheme();
  const [mapping, setMapping] = useState<ImportColumnMapping>(
    view.mapping ?? { date: 0, description: 1, amount: 2, debit: null, credit: null, directionColumn: null, balance: null, dateFormat: 'DD/MM/YYYY', decimalSeparator: ',', skipRows: 0, hasHeader: true },
  );
  const [delimiter, setDelimiter] = useState<CsvDelimiter>(view.delimiter ?? ',');
  const [presetName, setPresetName] = useState(view.sourceCode ? view.sourceCode.toUpperCase() : '');
  const [busy, setBusy] = useState(false);
  const columns = view.columns.length ? view.columns : Array.from({ length: Math.max(1, ...view.sampleRows.map((r) => r.length)) }, (_, i) => t('imports.column', { n: i + 1 }));

  const setField = (field: ColumnField, value: number | null) => {
    setMapping((m) => {
      const next = { ...m, [field]: value } as ImportColumnMapping;
      // One amount layout at a time: a single column, or debit and credit columns.
      if (field === 'amount' && value !== null) Object.assign(next, { debit: null, credit: null });
      if ((field === 'debit' || field === 'credit') && value !== null) Object.assign(next, { amount: null, directionColumn: null });
      return next;
    });
  };

  const apply = async () => {
    setBusy(true);
    try {
      setView(await importsApi.mapping(view.id, { delimiter, mapping, savePresetAs: presetName.trim() || null }));
      onApplied();
    } catch (error) {
      toast.error(errorMessage(error, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title={t('imports.mappingTitle')} testID="import-mapping">
      <Text variant="caption" color="textMuted">
        {t('imports.mappingIntro')}
      </Text>
      <Text variant="label">{t('imports.sample')}</Text>
      <View style={{ gap: spacing.xxs }} testID="import-sample">
        {view.sampleRows.slice(0, 8).map((row, i) => (
          <Text key={i} variant="small" color={i < mapping.skipRows + (mapping.hasHeader ? 1 : 0) ? 'textSubtle' : 'text'} numberOfLines={1}>
            {i + 1}. {row.join('  │  ')}
          </Text>
        ))}
      </View>
      {FIELDS.map((field) => (
        <View key={field} style={{ gap: spacing.xs }}>
          <Text variant="label">{t(`imports.field.${field}`)}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            {field !== 'date' ? <Chip label={t('imports.none')} selected={mapping[field] === null} onPress={() => setField(field, null)} /> : null}
            {columns.map((name, i) => (
              <Chip key={i} label={name} selected={mapping[field] === i} onPress={() => setField(field, i)} testID={`import-map-${field}-${i}`} />
            ))}
          </View>
        </View>
      ))}
      <Text variant="label">{t('imports.dateFormat')}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
        {DATE_FORMATS.map((f) => (
          <Chip key={f} label={f} selected={mapping.dateFormat === f} onPress={() => setMapping((m) => ({ ...m, dateFormat: f }))} />
        ))}
      </View>
      <Text variant="label">{t('imports.decimal')}</Text>
      <SegmentedControl
        options={[
          { value: ',', label: t('imports.decimalComma') },
          { value: '.', label: t('imports.decimalDot') },
        ]}
        value={mapping.decimalSeparator}
        onChange={(v) => setMapping((m) => ({ ...m, decimalSeparator: v }))}
      />
      <Text variant="label">{t('imports.delimiter')}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
        {DELIMITERS.map((d) => (
          <Chip key={d.label} label={d.label} selected={delimiter === d.value} onPress={() => setDelimiter(d.value)} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Text variant="body" style={{ flex: 1 }}>
          {t('imports.skipRows', { n: mapping.skipRows })}
        </Text>
        <Button label="−" size="sm" variant="secondary" accessibilityLabel="-1" onPress={() => setMapping((m) => ({ ...m, skipRows: Math.max(0, m.skipRows - 1) }))} />
        <Button label="+" size="sm" variant="secondary" accessibilityLabel="+1" onPress={() => setMapping((m) => ({ ...m, skipRows: Math.min(50, m.skipRows + 1) }))} />
      </View>
      <SwitchRow label={t('imports.hasHeader')} value={mapping.hasHeader} onValueChange={(v) => setMapping((m) => ({ ...m, hasHeader: v }))} />
      <TextField label={t('imports.savePreset')} value={presetName} onChangeText={setPresetName} maxLength={60} testID="import-preset-name" />
      <Button label={t('imports.applyMapping')} onPress={() => void apply()} loading={busy} testID="import-apply-mapping" />
    </Card>
  );
}

function ClosingBalance({ view }: { view: ImportView }) {
  const { t } = useT('capture-setup');
  const closing = view.closingBalance;
  if (!closing) return null;
  if (closing.differenceMinor === 0) {
    return (
      <Card title={t('imports.closingTitle')} testID="import-closing">
        <Text variant="caption" color="textMuted">
          {t('imports.closingMatch')}
        </Text>
      </Card>
    );
  }
  if (view.status !== 'imported') {
    return (
      <Card title={t('imports.closingTitle')} testID="import-closing">
        <Text variant="caption" color="warning">
          {t('imports.closingPreview')}
        </Text>
        <Amount value={Math.abs(closing.differenceMinor)} variant="bodyStrong" />
      </Card>
    );
  }
  return (
    <Card title={t('balance.title')} testID="import-closing">
      <BalanceMismatch
        kind="import"
        subjectId={view.id}
        accountName={view.accountName}
        subtitle={t('balance.fromImport', { date: closing.date })}
        reportedMinor={closing.statementMinor}
        ledgerMinor={closing.ledgerMinor}
        differenceMinor={closing.differenceMinor}
        testID="import-closing-mismatch"
      />
    </Card>
  );
}

function RowLine({ row, done, excluded, onToggle }: { row: ImportRow; done: boolean; excluded: boolean; onToggle: () => void }) {
  const { t } = useT('capture-setup');
  const { spacing, colors } = useTheme();
  const selectable = !done && row.match === 'new';
  const label = done && row.match === 'new' ? (row.entryId ? t('imports.added') : t('imports.skipped')) : t(`imports.match.${row.match}`);
  return (
    <Pressable
      accessibilityRole={selectable ? 'checkbox' : undefined}
      accessibilityState={selectable ? { checked: !excluded } : undefined}
      accessibilityLabel={selectable ? `${t('imports.include')}: ${row.description}` : undefined}
      disabled={!selectable}
      onPress={onToggle}
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border }}
      testID={`import-row-${row.index}`}
    >
      {selectable ? <Icon name={excluded ? 'square-outline' : 'checkbox'} color={excluded ? 'textMuted' : 'primary'} /> : <View style={{ width: 22 }} />}
      <View style={{ flex: 1, gap: spacing.xxs }}>
        <Text variant="body" numberOfLines={2}>
          {row.description || NOT_SET}
        </Text>
        <Text variant="small" color="textMuted">
          {row.date ?? NOT_SET}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: spacing.xxs }}>
        {row.amountMinor !== null ? <Amount value={row.direction === 'in' ? row.amountMinor : -row.amountMinor} sign="always" tone="auto" variant="label" /> : null}
        <Badge label={label} tone={done && row.match === 'new' ? (row.entryId ? 'positive' : 'neutral') : MATCH_TONE[row.match]} />
      </View>
    </Pressable>
  );
}

function Preview({ view, onEditMapping }: { view: ImportView; onEditMapping: () => void }) {
  const { t } = useT('capture-setup');
  const { spacing } = useTheme();
  const [excluded, setExcluded] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const done = view.status !== 'previewed';
  const toCreate = view.rows.filter((r) => r.match === 'new' && !excluded.has(r.index)).length;

  const toggle = (index: number) =>
    setExcluded((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });

  const commit = async () => {
    setBusy('commit');
    try {
      const result = await importsApi.commit(view.id, [...excluded]);
      setView(result);
      toast.success(t('imports.done', { count: result.counts.created }));
      await invalidateAfterAdjustment();
    } catch (error) {
      toast.error(errorMessage(error, t));
    } finally {
      setBusy(null);
    }
  };

  const cancel = async () => {
    setBusy('cancel');
    try {
      setView(await importsApi.cancel(view.id));
      toast.show(t('imports.cancelled'));
    } catch (error) {
      toast.error(errorMessage(error, t));
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <Card title={t('imports.previewTitle')} testID="import-preview">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          <Badge label={`${t('imports.counts.new')}: ${view.counts.new}`} tone="primary" testID="import-count-new" />
          <Badge label={`${t('imports.counts.existing')}: ${view.counts.existing}`} testID="import-count-existing" />
          {view.counts.pendingCapture ? <Badge label={`${t('imports.counts.pending')}: ${view.counts.pendingCapture}`} tone="info" /> : null}
          {view.counts.invalid ? <Badge label={`${t('imports.counts.invalid')}: ${view.counts.invalid}`} tone="warning" /> : null}
        </View>
        {view.status === 'imported' ? (
          <Text variant="bodyStrong" color="positive" testID="import-done">
            {t('imports.done', { count: view.counts.created })}
          </Text>
        ) : null}
        <View>
          {view.rows.slice(0, 500).map((row) => (
            <RowLine key={row.index} row={row} done={done} excluded={excluded.has(row.index)} onToggle={() => toggle(row.index)} />
          ))}
        </View>
      </Card>
      <ClosingBalance view={view} />
      {view.status === 'previewed' ? (
        <>
          <Button
            label={toCreate ? t('imports.commit', { count: toCreate }) : t('imports.commitNone')}
            onPress={() => void commit()}
            disabled={toCreate === 0}
            loading={busy === 'commit'}
            testID="import-commit"
          />
          {view.format === 'csv' ? (
            <Button label={t('imports.editMapping')} variant="ghost" onPress={onEditMapping} testID="import-edit-mapping" />
          ) : null}
          <Button label={t('imports.cancel')} variant="ghost" onPress={() => void cancel()} loading={busy === 'cancel'} testID="import-cancel" />
        </>
      ) : view.status === 'imported' ? (
        <Button label={t('imports.openTransactions')} variant="secondary" onPress={() => router.push('/transaksi')} testID="import-open-transactions" />
      ) : null}
    </>
  );
}

export default function ImportDetailScreen() {
  const { t } = useT('capture-setup');
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useImport(id);
  const [editing, setEditing] = useState(false);
  const showMapping = editing || Boolean(query.data?.needsMapping);

  return (
    <Screen title={t('imports.title')} back="/imports" onRefresh={() => query.refetch()} testID="import-detail-screen">
      <QueryState query={query}>
        {(view) => (
          <>
            <Text variant="caption" color="textMuted">
              {view.accountName} · {view.format.toUpperCase()} · {t(`imports.status.${view.status}`)}
            </Text>
            {showMapping && view.format === 'csv' && view.status === 'previewed' ? (
              <MappingEditor view={view} onApplied={() => setEditing(false)} />
            ) : (
              <Preview view={view} onEditMapping={() => setEditing(true)} />
            )}
          </>
        )}
      </QueryState>
    </Screen>
  );
}
