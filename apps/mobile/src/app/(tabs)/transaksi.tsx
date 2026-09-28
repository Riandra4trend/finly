// Transaksi tab (F10): transactions grouped by day with daily totals, search,
// filters, multi-select bulk edit, offline outbox items and a "+" button.
import { useT } from '@finly/i18n/react';
import type { CategoryView, TransactionView } from '@finly/validation';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, SectionList, View } from 'react-native';

import { invalidateMoney, moneyApi, useAccounts, useTransactions, type TransactionFilters } from '@/features/money/api';
import { CategoryPicker } from '@/features/money/components/Pickers';
import { DayHeader, groupByDay } from '@/features/money/components/DayHeader';
import { countFilters, FilterSheet } from '@/features/money/components/FilterSheet';
import { TransactionRow } from '@/features/money/components/TransactionRow';
import { Chip } from '@/features/money/components/Visuals';
import { usePendingDeletes } from '@/features/money/deletion';
import { moneyErrorMessage } from '@/features/money/errors';
import { normalizeTag } from '@/features/money/format';
import { useOutbox, useOutboxSync } from '@/features/money/outbox';
import { useAuthStore } from '@/stores/auth';
import { Amount, Badge, Button, EmptyState, ErrorState, Icon, IconButton, LoadingState, Screen, Sheet, Text, TextField, toast, useTheme } from '@/ui';

export default function TransaksiScreen() {
  const { t } = useT('money');
  const { colors, spacing } = useTheme();
  useOutboxSync();
  const params = useLocalSearchParams<{ accountId?: string }>();
  const accounts = useAccounts(true);
  const [filters, setFilters] = useState<TransactionFilters>(() => (params.accountId ? { accountId: [params.accountId] } : {}));
  const [seenParam, setSeenParam] = useState(params.accountId);
  if (seenParam !== params.accountId) {
    setSeenParam(params.accountId);
    setFilters((f) => ({ ...f, accountId: params.accountId ? [params.accountId] : undefined }));
  }
  const [search, setSearch] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setFilters((f) => (f.q === (search.trim() || undefined) ? f : { ...f, q: search.trim() || undefined })), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const query = useTransactions(filters);
  const hidden = usePendingDeletes((s) => s.ids);
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const queued = useOutbox((s) => s.items);
  const outbox = queued.filter((item) => item.userId === userId);
  const [showFilters, setShowFilters] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkSheet, setBulkSheet] = useState<'category' | 'tag' | null>(null);
  const [bulkTag, setBulkTag] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);

  const sections = useMemo(() => {
    const pages = query.data?.pages ?? [];
    const items = pages.flatMap((p) => p.items).filter((tx) => !hidden.includes(tx.id));
    const totals = pages.flatMap((p) => p.dayTotals);
    return groupByDay(items, totals);
  }, [query.data, hidden]);
  const selectedItems = useMemo(() => sections.flatMap((s) => s.data).filter((tx) => selected.includes(tx.id)), [sections, selected]);
  const filterCount = countFilters(filters);

  const toggleSelect = (tx: TransactionView) => setSelected((s) => (s.includes(tx.id) ? s.filter((x) => x !== tx.id) : [...s, tx.id]));
  const stopSelecting = () => {
    setSelecting(false);
    setSelected([]);
  };

  const runBulk = async (input: { categoryId?: string; addTags?: string[] }) => {
    setBulkBusy(true);
    try {
      const res = await moneyApi.bulkEdit({ entryIds: selected, ...input });
      const updated = res.results.filter((r) => r.status === 'updated').length;
      const skipped = res.results.filter((r) => r.status === 'skipped').length;
      toast.success(t('list.bulkDone', { count: updated }) + (skipped ? `. ${t('list.bulkSkipped', { count: skipped })}` : ''));
      await invalidateMoney();
      stopSelecting();
    } catch (error) {
      toast.error(moneyErrorMessage(error));
    } finally {
      setBulkBusy(false);
      setBulkSheet(null);
    }
  };

  const bulkKind: 'expense' | 'income' = selectedItems.length > 0 && selectedItems.every((tx) => tx.category?.kind === 'income') ? 'income' : 'expense';
  const accountName = (id: string) => accounts.data?.find((a) => a.id === id)?.name ?? '';

  const header = (
    <View style={{ gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>
      <TextField
        label={t('list.search')}
        hideLabel
        placeholder={t('list.searchPlaceholder')}
        value={search}
        onChangeText={setSearch}
        left={<Icon name="search-outline" size={18} color="textSubtle" />}
        testID="transaksi-search"
      />
      {filterCount > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {filters.accountId?.map((id) => (
            <Chip key={id} label={t('list.accountFilter', { name: accountName(id) })} selected icon="close" onPress={() => setFilters((f) => ({ ...f, accountId: f.accountId?.filter((x) => x !== id) }))} />
          ))}
          <Chip label={t('list.clearFilters')} icon="close-circle" onPress={() => setFilters({ q: filters.q })} testID="transaksi-clear-filters" />
        </View>
      ) : null}
      {outbox.length > 0 ? (
        <View style={{ gap: spacing.xs, padding: spacing.md, borderRadius: 12, backgroundColor: colors.warningSoft }} testID="transaksi-outbox">
          <Text variant="label">{t('list.pendingTitle')}</Text>
          <Text variant="small" color="textMuted">
            {t('list.pendingHint')}
          </Text>
          {outbox.map((item) => (
            <View key={item.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Icon name="cloud-offline-outline" size={18} color="warning" />
              <Text variant="body" style={{ flex: 1 }} numberOfLines={1}>
                {item.body.merchant || t(`types.${item.body.type}`)}
              </Text>
              <Badge label={t('badges.pending')} tone="warning" />
              <Amount value={item.body.type === 'expense' ? -item.body.amountMinor : item.body.amountMinor} sign={item.body.type === 'transfer' ? 'never' : 'always'} variant="label" />
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );

  let body;
  if (query.isLoading) body = <LoadingState />;
  else if (query.isError && !query.data) body = <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  else {
    body = (
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={header}
        renderSectionHeader={({ section }) => <DayHeader day={section.day} total={section.total} />}
        renderItem={({ item }) => (
          <TransactionRow
            tx={item}
            selecting={selecting}
            selected={selected.includes(item.id)}
            onPress={() => (selecting ? toggleSelect(item) : router.push(`/transactions/${item.id}`))}
            onLongPress={() => {
              setSelecting(true);
              toggleSelect(item);
            }}
          />
        )}
        ListEmptyComponent={
          <EmptyState
            icon="swap-vertical-outline"
            title={filterCount || filters.q ? t('list.emptyFiltered') : t('common:states.empty')}
            body={filterCount || filters.q ? undefined : t('list.empty')}
            action={filterCount || filters.q ? undefined : { label: t('list.add'), onPress: () => router.push('/transactions/new'), testID: 'transaksi-empty-add' }}
            testID="transaksi-empty"
          />
        }
        ListFooterComponent={
          query.hasNextPage ? (
            <View style={{ padding: spacing.lg }}>
              <Button label={t('list.loadMore')} variant="ghost" loading={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} />
            </View>
          ) : (
            <View style={{ height: 96 }} />
          )
        }
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.primary}
            onRefresh={() => {
              setRefreshing(true);
              void query.refetch().finally(() => setRefreshing(false));
            }}
          />
        }
        testID="transaksi-list"
      />
    );
  }

  return (
    <Screen
      title={t('title')}
      edges={['top']}
      scroll={false}
      padded={false}
      testID="transaksi-screen"
      headerRight={
        selecting ? (
          <IconButton icon="close" accessibilityLabel={t('common:actions.cancel')} onPress={stopSelecting} testID="transaksi-select-cancel" />
        ) : (
          <>
            <IconButton icon="checkbox-outline" accessibilityLabel={t('list.select')} onPress={() => setSelecting(true)} testID="transaksi-select" />
            <View>
              <IconButton icon="filter-outline" accessibilityLabel={t('list.filter')} onPress={() => setShowFilters(true)} testID="transaksi-filter" />
              {filterCount > 0 ? (
                <View pointerEvents="none" style={{ position: 'absolute', top: 6, right: 6, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
                  <Text variant="small" color="onPrimary" style={{ fontSize: 10, lineHeight: 14 }}>
                    {filterCount}
                  </Text>
                </View>
              ) : null}
            </View>
          </>
        )
      }
      footer={
        selecting ? (
          <View style={{ gap: spacing.sm }}>
            <Text variant="label" color="textMuted">
              {t('list.selected', { count: selected.length })}
            </Text>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Button label={t('list.bulkCategory')} icon="pricetags-outline" disabled={selected.length === 0} onPress={() => setBulkSheet('category')} style={{ flex: 1 }} testID="transaksi-bulk-category" />
              <Button label={t('list.bulkTag')} icon="pricetag-outline" variant="secondary" disabled={selected.length === 0} onPress={() => setBulkSheet('tag')} style={{ flex: 1 }} testID="transaksi-bulk-tag" />
            </View>
          </View>
        ) : undefined
      }
    >
      {body}
      {!selecting ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('list.add')}
          onPress={() => router.push('/transactions/new')}
          testID="transaksi-add"
          style={({ pressed }) => ({
            position: 'absolute',
            right: spacing.lg,
            bottom: spacing.lg,
            width: 56,
            height: 56,
            borderRadius: 28,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: pressed ? colors.primaryPressed : colors.primary,
            shadowColor: '#000',
            shadowOpacity: 0.2,
            shadowRadius: 6,
            shadowOffset: { width: 0, height: 2 },
            elevation: 4,
          })}
        >
          <Icon name="add" size={30} color="onPrimary" />
        </Pressable>
      ) : null}

      <FilterSheet visible={showFilters} value={filters} onClose={() => setShowFilters(false)} onApply={setFilters} />
      <CategoryPicker
        visible={bulkSheet === 'category'}
        onClose={() => setBulkSheet(null)}
        kind={bulkKind}
        onSelect={(c: CategoryView) => void runBulk({ categoryId: c.id })}
      />
      <Sheet
        visible={bulkSheet === 'tag'}
        onClose={() => setBulkSheet(null)}
        title={t('list.bulkTag')}
        footer={
          <Button
            label={t('common:actions.save')}
            loading={bulkBusy}
            onPress={() => {
              const tag = normalizeTag(bulkTag);
              if (tag) void runBulk({ addTags: [tag] });
              setBulkTag('');
            }}
            fullWidth
            testID="transaksi-bulk-tag-save"
          />
        }
      >
        <TextField label={t('form.tags')} placeholder={t('form.tagsPlaceholder')} value={bulkTag} onChangeText={setBulkTag} autoCapitalize="none" testID="transaksi-bulk-tag-input" />
      </Sheet>
    </Screen>
  );
}
