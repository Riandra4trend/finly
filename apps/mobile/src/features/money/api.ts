// Money API calls and TanStack Query hooks (accounts, transactions,
// categories, rules, summary). Query keys start with the resource so the
// server's `invalidate` socket event ([['transactions'], ['accounts'],
// ['money']]) refreshes every screen.
import type {
  AccountCreateInput,
  AccountList,
  AccountUpdateInput,
  AccountView,
  BulkEditInput,
  BulkEditResult,
  CategoryPrediction,
  CategoryPredictInput,
  CategoryRuleCreateInput,
  CategoryRuleView,
  CategoryView,
  MoneySummary,
  RefundCreateInput,
  SimilarTransactions,
  TransactionDetail,
  TransactionEditInput,
  TransactionMeta,
  TransactionPage,
  TransactionType,
} from '@finly/validation';
import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { api } from '@/lib/api';
import { queryClient } from '@/lib/queryClient';

export interface RegistryItem {
  id: string;
  code: string;
  kind: 'bank' | 'ewallet';
  name: string;
  shortName: string;
  aliases: string[];
}

export interface TransactionFilters {
  accountId?: string[];
  categoryId?: string[];
  type?: TransactionType[];
  source?: string[];
  tag?: string[];
  minAmountMinor?: number;
  maxAmountMinor?: number;
  from?: string;
  to?: string;
  q?: string;
}

export const moneyKeys = {
  accounts: (includeArchived = false) => ['accounts', { includeArchived }] as const,
  account: (id: string) => ['accounts', id] as const,
  transactions: (filters: TransactionFilters) => ['transactions', 'list', filters] as const,
  transaction: (id: string) => ['transactions', id] as const,
  meta: ['transactions', 'meta'] as const,
  summary: ['money', 'summary'] as const,
  categories: (includeArchived = false) => ['categories', { includeArchived }] as const,
  rules: ['categories', 'rules'] as const,
  registry: ['registry', 'banks'] as const,
  tags: ['transactions', 'tags'] as const,
};

/** Refetch everything money-related (after a local change). */
export function invalidateMoney(): Promise<void> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: ['transactions'] }),
    queryClient.invalidateQueries({ queryKey: ['accounts'] }),
    queryClient.invalidateQueries({ queryKey: ['money'] }),
    queryClient.invalidateQueries({ queryKey: ['categories'] }),
  ]).then(() => undefined);
}


// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export function useAccounts(includeArchived = false) {
  return useQuery({
    queryKey: moneyKeys.accounts(includeArchived),
    queryFn: async () => (await api.get<AccountList>('/v1/accounts', { query: { includeArchived } })).items,
  });
}

export function useAccount(id: string | undefined) {
  return useQuery({
    queryKey: moneyKeys.account(id ?? ''),
    queryFn: () => api.get<AccountView>(`/v1/accounts/${id}`),
    enabled: Boolean(id),
  });
}

export function useMoneySummary() {
  return useQuery({ queryKey: moneyKeys.summary, queryFn: () => api.get<MoneySummary>('/v1/money/summary') });
}

export function useTransactionMeta() {
  return useQuery({ queryKey: moneyKeys.meta, queryFn: () => api.get<TransactionMeta>('/v1/transactions/meta') });
}

export function useCategories(includeArchived = false) {
  return useQuery({
    queryKey: moneyKeys.categories(includeArchived),
    queryFn: async () => (await api.get<{ items: CategoryView[] }>('/v1/categories', { query: { includeArchived } })).items,
    staleTime: 5 * 60_000,
  });
}

export function useCategoryRules() {
  return useQuery({
    queryKey: moneyKeys.rules,
    queryFn: async () => (await api.get<{ items: CategoryRuleView[] }>('/v1/category-rules')).items,
  });
}

export function useRegistry() {
  return useQuery({
    queryKey: moneyKeys.registry,
    queryFn: async () => (await api.get<{ items: RegistryItem[] }>('/v1/registry/banks')).items,
    staleTime: 60 * 60_000,
  });
}

export function useTags() {
  return useQuery({
    queryKey: moneyKeys.tags,
    queryFn: async () => (await api.get<{ items: { name: string; count: number }[] }>('/v1/tags')).items,
  });
}

function filterQuery(filters: TransactionFilters) {
  return {
    accountId: filters.accountId?.length ? filters.accountId.join(',') : undefined,
    categoryId: filters.categoryId?.length ? filters.categoryId.join(',') : undefined,
    type: filters.type?.length ? filters.type.join(',') : undefined,
    source: filters.source?.length ? filters.source.join(',') : undefined,
    tag: filters.tag?.length ? filters.tag.join(',') : undefined,
    minAmountMinor: filters.minAmountMinor,
    maxAmountMinor: filters.maxAmountMinor,
    from: filters.from,
    to: filters.to,
    q: filters.q || undefined,
  };
}

export function useTransactions(filters: TransactionFilters, limit = 30) {
  return useInfiniteQuery({
    queryKey: moneyKeys.transactions({ ...filters, limit } as TransactionFilters),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => api.get<TransactionPage>('/v1/transactions', { query: { ...filterQuery(filters), limit, cursor: pageParam } }),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    placeholderData: keepPreviousData,
  });
}

export function useTransaction(id: string | undefined) {
  return useQuery({
    queryKey: moneyKeys.transaction(id ?? ''),
    queryFn: () => api.get<TransactionDetail>(`/v1/transactions/${id}`),
    enabled: Boolean(id),
  });
}

// ---------------------------------------------------------------------------
// Mutations (plain async functions; callers invalidate)
// ---------------------------------------------------------------------------

export const moneyApi = {
  createAccount: (input: AccountCreateInput, idempotencyKey: string) => api.post<AccountView>('/v1/accounts', input, { idempotencyKey }),
  updateAccount: (id: string, input: AccountUpdateInput) => api.patch<AccountView>(`/v1/accounts/${id}`, input, { idempotencyKey: true }),
  archiveAccount: (id: string, archive: boolean) => api.post<AccountView>(`/v1/accounts/${id}/${archive ? 'archive' : 'unarchive'}`, undefined, { idempotencyKey: true }),
  adjustBalance: (id: string, actualBalanceMinor: number) =>
    api.post<{ account: AccountView; entryId: string | null; deltaMinor: number }>(`/v1/accounts/${id}/balance-adjustments`, { actualBalanceMinor }, { idempotencyKey: true }),
  editTransaction: (id: string, input: TransactionEditInput) => api.patch<TransactionDetail>(`/v1/transactions/${id}`, input, { idempotencyKey: true }),
  deleteTransaction: (id: string) => api.delete<{ ok: true; reversedEntryIds: string[] }>(`/v1/transactions/${id}`, { idempotencyKey: true }),
  refund: (id: string, input: RefundCreateInput) => api.post<TransactionDetail>(`/v1/transactions/${id}/refunds`, input, { idempotencyKey: true }),
  similar: (id: string) => api.get<SimilarTransactions>(`/v1/transactions/${id}/similar`),
  bulkEdit: (input: BulkEditInput) => api.post<BulkEditResult>('/v1/transactions/bulk-edit', input, { idempotencyKey: true }),
  predict: (input: CategoryPredictInput) => api.post<CategoryPrediction>('/v1/categories/predict', input),
  createRule: (input: CategoryRuleCreateInput) =>
    api.post<{ rule: CategoryRuleView; appliedCount: number }>('/v1/category-rules', input, { idempotencyKey: true }),
  deleteRule: (id: string) => api.delete<{ ok: true }>(`/v1/category-rules/${id}`, { idempotencyKey: true }),
  createCategory: (input: { kind: 'expense' | 'income'; nameId: string; nameEn?: string; parentId?: string | null; icon: string; color: string }) =>
    api.post<CategoryView>('/v1/categories', input, { idempotencyKey: true }),
  updateCategory: (id: string, input: { nameId?: string; nameEn?: string; icon?: string; color?: string; parentId?: string | null }) =>
    api.patch<CategoryView>(`/v1/categories/${id}`, input, { idempotencyKey: true }),
  archiveCategory: (id: string, archive: boolean) =>
    api.post<CategoryView>(`/v1/categories/${id}/${archive ? 'archive' : 'unarchive'}`, undefined, { idempotencyKey: true }),
  uploadPhoto: async (asset: { uri: string; mimeType?: string | null; fileName?: string | null; file?: Blob | null }, isWeb: boolean) => {
    const form = new FormData();
    form.append('purpose', 'receipt');
    const type = asset.mimeType ?? 'image/jpeg';
    const name = asset.fileName ?? `foto.${type.split('/')[1] ?? 'jpg'}`;
    if (isWeb) {
      const blob = asset.file ?? (await (await fetch(asset.uri)).blob());
      form.append('file', blob, name);
    } else {
      // React Native's FormData accepts { uri, name, type } for files.
      form.append('file', { uri: asset.uri, name, type } as unknown as Blob);
    }
    return api.post<{ id: string; url: string }>('/v1/files', form);
  },
};
