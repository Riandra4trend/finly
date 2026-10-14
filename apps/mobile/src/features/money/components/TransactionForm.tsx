// Amount-first manual entry (F10): type tabs, keypad with 000/rb/jt, the
// predicted category (quick chips), last-used account, date and time,
// merchant, note, tags and a photo. A typical expense: amount, a category
// chip (or the prediction), Simpan.
import { useT } from '@finly/i18n/react';
import type { CategoryView, ManualTransactionType } from '@finly/validation';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, View } from 'react-native';

import { useAuthStore } from '@/stores/auth';
import { AmountInput, Button, Icon, SegmentedControl, Text, TextField, toast, useTheme } from '@/ui';

import { moneyApi, useAccounts, useCategories, useTags } from '../api';
import { categoryName, formatDayHeader, formatTime, localDayKey, normalizeTag } from '../format';
import { AccountPicker, CategoryPicker } from './Pickers';
import { DateTimeSheet } from './DateTimeSheet';
import { AccountIcon, CategoryIcon, Chip, PickerRow } from './Visuals';
import { coordinatesInvalid, type TFormLocation } from '../location/formLocation';
import { LocationField, type TLocationUpdate } from '../location/LocationField';

export interface TransactionFormValues {
  type: ManualTransactionType;
  amountMinor: number | null;
  accountId: string | null;
  toAccountId: string | null;
  feeMinor: number | null;
  categoryId: string | null;
  occurredAt: string;
  merchant: string;
  note: string;
  tags: string[];
  attachment: { id: string; uri: string } | null;
  location: TFormLocation | null;
}

export function emptyFormValues(type: ManualTransactionType = 'expense'): TransactionFormValues {
  return {
    type,
    amountMinor: null,
    accountId: null,
    toAccountId: null,
    feeMinor: null,
    categoryId: null,
    occurredAt: new Date().toISOString(),
    merchant: '',
    note: '',
    tags: [],
    attachment: null,
    location: null,
  };
}

const QUICK_CODES: Record<'expense' | 'income', string[]> = {
  expense: ['makan_di_luar', 'kopi_jajan', 'belanja_dapur', 'ojol', 'belanja_online', 'lainnya'],
  income: ['gaji', 'bonus', 'usaha_freelance', 'hadiah', 'cashback_promo', 'pemasukan_lainnya'],
};

export interface TransactionFormProps {
  mode: 'create' | 'edit';
  initial: TransactionFormValues;
  /** Used when the form has no account yet (last-used account). */
  defaultAccountId?: string | null;
  submitting?: boolean;
  /** Types that may be chosen (edit keeps money types only). */
  allowTypeChange?: boolean;
  onSubmit: (values: TransactionFormValues, options: { split: boolean }) => void;
}

export function TransactionForm({ mode, initial, defaultAccountId, submitting, allowTypeChange = true, onSubmit }: TransactionFormProps) {
  const { t, locale } = useT('money');
  const { spacing } = useTheme();
  const tz = useAuthStore((s) => s.user?.timezone);
  const accounts = useAccounts();
  const categories = useCategories();
  const tags = useTags();
  const [values, setValues] = useState<TransactionFormValues>(initial);
  const [picker, setPicker] = useState<'category' | 'account' | 'toAccount' | 'date' | null>(null);
  const [showMore, setShowMore] = useState(mode === 'edit' && Boolean(initial.note || initial.tags.length || initial.attachment || initial.location));
  const [tagDraft, setTagDraft] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [predicted, setPredicted] = useState<string | null>(null);
  const userPickedCategory = useRef(mode === 'edit');

  const set = <K extends keyof TransactionFormValues>(key: K, value: TransactionFormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setError(null);
  };
  const updateLocation = (update: TLocationUpdate): void => {
    setValues((v): TransactionFormValues => ({ ...v, location: update(v.location) }));
    setError(null);
  };

  // Last-used account once it is known.
  const firstAccount = accounts.data?.[0]?.id ?? null;
  const fallbackAccount = defaultAccountId ?? firstAccount;
  if (!values.accountId && fallbackAccount) setValues((v) => ({ ...v, accountId: fallbackAccount }));

  const kind: 'expense' | 'income' | null = values.type === 'expense' ? 'expense' : values.type === 'income' ? 'income' : null;
  const byId = useMemo(() => new Map((categories.data ?? []).map((c) => [c.id, c])), [categories.data]);
  const quick = useMemo(() => {
    if (!kind) return [] as CategoryView[];
    const all = categories.data ?? [];
    const list = QUICK_CODES[kind].map((code) => all.find((c) => c.code === code && c.isDefault && !c.isArchived)).filter((c): c is CategoryView => Boolean(c));
    const selected = values.categoryId ? byId.get(values.categoryId) : undefined;
    return selected && !list.some((c) => c.id === selected.id) ? [selected, ...list.slice(0, 5)] : list;
  }, [kind, categories.data, values.categoryId, byId]);

  // Predict the category from the merchant while the user has not picked one.
  const merchant = values.merchant.trim();
  useEffect(() => {
    if (!kind || userPickedCategory.current || merchant.length < 3) return undefined;
    const timer = setTimeout(() => {
      moneyApi
        .predict({ merchant, direction: kind === 'income' ? 'in' : 'out' })
        .then((p) => {
          if (userPickedCategory.current || p.source === 'default') return;
          setPredicted(p.categoryId);
          setValues((v) => ({ ...v, categoryId: p.categoryId }));
        })
        .catch(() => undefined);
    }, 400);
    return () => clearTimeout(timer);
  }, [merchant, kind]);

  const pickCategory = (id: string) => {
    userPickedCategory.current = true;
    set('categoryId', id);
  };

  const account = accounts.data?.find((a) => a.id === values.accountId);
  const toAccount = accounts.data?.find((a) => a.id === values.toAccountId);
  const dayLabel = formatDayHeader(localDayKey(values.occurredAt, tz), tz, locale, { today: t('date.today'), yesterday: t('date.yesterday') });

  const addTag = (raw: string) => {
    const tag = normalizeTag(raw);
    if (tag && !values.tags.includes(tag) && values.tags.length < 10) set('tags', [...values.tags, tag]);
    setTagDraft('');
  };

  const pickPhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6 });
    const asset = result.canceled ? undefined : result.assets[0];
    if (!asset) return;
    setUploading(true);
    try {
      const file = await moneyApi.uploadPhoto({ uri: asset.uri, mimeType: asset.mimeType ?? null, fileName: asset.fileName ?? null, file: asset.file ?? null }, Platform.OS === 'web');
      set('attachment', { id: file.id, uri: asset.uri });
    } catch {
      toast.error(t('form.photoFailed'));
    } finally {
      setUploading(false);
    }
  };

  const submit = (split: boolean) => {
    if (!values.amountMinor || values.amountMinor <= 0) return setError(t('form.needAmount'));
    if (!values.accountId) return setError(t('form.needAccount'));
    if (values.type === 'transfer' && (!values.toAccountId || values.toAccountId === values.accountId)) return setError(t('form.needToAccount'));
    if (coordinatesInvalid(values.location)) return setError(t('location.coordinatesInvalid'));
    onSubmit(values, { split });
  };

  const typeOptions = [
    { value: 'expense' as const, label: t('types.expense'), testID: 'tx-type-expense' },
    { value: 'income' as const, label: t('types.income'), testID: 'tx-type-income' },
    { value: 'transfer' as const, label: t('types.transfer'), testID: 'tx-type-transfer' },
  ];

  return (
    <View style={{ gap: spacing.lg }}>
      {allowTypeChange ? (
        <SegmentedControl<ManualTransactionType>
          accessibilityLabel={t('filters.type')}
          value={values.type}
          onChange={(type) => {
            userPickedCategory.current = mode === 'edit' ? userPickedCategory.current : false;
            setPredicted(null);
            setValues((v) => ({ ...v, type, categoryId: v.type === type ? v.categoryId : null }));
          }}
          options={typeOptions}
        />
      ) : null}

      <AmountInput value={values.amountMinor} onChange={(v) => set('amountMinor', v)} label={t('form.amount')} autoFocus={mode === 'create'} testID="tx-amount" />

      {kind ? (
        <View style={{ gap: spacing.sm }}>
          <Text variant="label" color="textMuted">
            {t('form.category')}
            {predicted && predicted === values.categoryId ? ` · ${t('form.predicted')}` : ''}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {quick.map((c) => (
              <Chip
                key={c.id}
                label={categoryName(c, locale)}
                selected={c.id === values.categoryId}
                onPress={() => pickCategory(c.id)}
                left={<CategoryIcon icon={c.icon} color={c.color} size={22} />}
                testID={`tx-category-${c.code}`}
              />
            ))}
            <Chip label={t('form.allCategories')} icon="list-outline" onPress={() => setPicker('category')} testID="tx-category-all" />
          </View>
        </View>
      ) : null}

      {values.type === 'transfer' ? (
        <View style={{ gap: spacing.sm }}>
          <PickerRow
            label={t('form.from')}
            value={account?.name ?? t('form.needAccount')}
            left={account ? <AccountIcon subtype={account.subtype} providerName={account.registry?.shortName} size={32} /> : undefined}
            onPress={() => setPicker('account')}
            testID="tx-account"
          />
          <PickerRow
            label={t('form.to')}
            value={toAccount?.name ?? t('form.needToAccount')}
            left={toAccount ? <AccountIcon subtype={toAccount.subtype} providerName={toAccount.registry?.shortName} size={32} /> : undefined}
            onPress={() => setPicker('toAccount')}
            testID="tx-to-account"
          />
          <AmountInput value={values.feeMinor} onChange={(v) => set('feeMinor', v)} label={t('form.fee')} keypad={false} testID="tx-fee" />
        </View>
      ) : (
        <PickerRow
          label={t('form.account')}
          value={account?.name ?? t('form.needAccount')}
          left={account ? <AccountIcon subtype={account.subtype} providerName={account.registry?.shortName} size={32} /> : undefined}
          onPress={() => setPicker('account')}
          testID="tx-account"
        />
      )}

      <PickerRow label={t('form.date')} value={`${dayLabel}, ${formatTime(values.occurredAt, tz)}`} left={<Icon name="calendar-outline" color="textMuted" />} onPress={() => setPicker('date')} testID="tx-date" />

      <TextField label={t('form.merchant')} placeholder={t('form.merchantPlaceholder')} value={values.merchant} onChangeText={(v) => set('merchant', v)} maxLength={80} testID="tx-merchant" />

      <Button label={showMore ? t('form.less') : t('form.more')} variant="ghost" icon={showMore ? 'remove-circle-outline' : 'add-circle-outline'} onPress={() => setShowMore((s) => !s)} testID="tx-more" />

      {showMore ? (
        <View style={{ gap: spacing.lg }}>
          <TextField label={t('form.note')} value={values.note} onChangeText={(v) => set('note', v)} maxLength={500} multiline testID="tx-note" />
          <View style={{ gap: spacing.sm }}>
            <TextField
              label={t('form.tags')}
              placeholder={t('form.tagsPlaceholder')}
              value={tagDraft}
              onChangeText={(v) => (/[\s,]$/.test(v) ? addTag(v) : setTagDraft(v))}
              onSubmitEditing={() => addTag(tagDraft)}
              autoCapitalize="none"
              testID="tx-tag-input"
              right={tagDraft ? <Button label={t('form.addTag')} size="sm" variant="ghost" onPress={() => addTag(tagDraft)} testID="tx-tag-add" /> : undefined}
            />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {values.tags.map((tag) => (
                <Chip key={tag} label={`#${tag}`} selected icon="close" onPress={() => set('tags', values.tags.filter((x) => x !== tag))} accessibilityLabel={`${t('common:actions.delete')} #${tag}`} />
              ))}
              {(tags.data ?? [])
                .filter((x) => !values.tags.includes(x.name))
                .slice(0, 6)
                .map((x) => (
                  <Chip key={x.name} label={`#${x.name}`} onPress={() => addTag(x.name)} />
                ))}
            </View>
          </View>
          <View style={{ gap: spacing.sm }}>
            <Text variant="label" color="textMuted">
              {t('form.photo')}
            </Text>
            {values.attachment ? (
              <View style={{ gap: spacing.sm }}>
                <Image source={{ uri: values.attachment.uri }} style={{ width: 120, height: 120, borderRadius: 10 }} contentFit="cover" accessibilityLabel={t('form.photo')} />
                <Button label={t('form.removePhoto')} variant="ghost" icon="trash-outline" onPress={() => set('attachment', null)} />
              </View>
            ) : (
              <Button label={uploading ? t('form.uploading') : t('form.addPhoto')} variant="secondary" icon="camera-outline" loading={uploading} onPress={() => void pickPhoto()} testID="tx-photo" />
            )}
          </View>
          <LocationField value={values.location} onUpdate={updateLocation} />
        </View>
      ) : null}

      {error ? (
        <Text variant="small" color="negative" accessibilityRole="alert" testID="tx-error">
          {error}
        </Text>
      ) : null}

      <View style={{ gap: spacing.sm }}>
        <Button label={t('form.save')} onPress={() => submit(false)} loading={submitting} fullWidth testID="tx-save" />
        {mode === 'create' && values.type === 'expense' ? (
          <Button label={t('form.saveAndSplit')} variant="secondary" icon="people-outline" onPress={() => submit(true)} disabled={submitting} fullWidth testID="tx-save-split" />
        ) : null}
      </View>

      {kind ? (
        <CategoryPicker visible={picker === 'category'} onClose={() => setPicker(null)} kind={kind} selectedId={values.categoryId} onSelect={(c) => pickCategory(c.id)} />
      ) : null}
      <AccountPicker visible={picker === 'account'} onClose={() => setPicker(null)} selectedId={values.accountId} onSelect={(a) => set('accountId', a.id)} />
      <AccountPicker visible={picker === 'toAccount'} onClose={() => setPicker(null)} selectedId={values.toAccountId} excludeId={values.accountId} onSelect={(a) => set('toAccountId', a.id)} title={t('form.to')} />
      <DateTimeSheet visible={picker === 'date'} value={values.occurredAt} onClose={() => setPicker(null)} onDone={(iso) => set('occurredAt', iso)} />
    </View>
  );
}
