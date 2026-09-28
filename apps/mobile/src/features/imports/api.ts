// Statement import API calls and queries (F1 e-statement import).
import type { CsvDelimiter, ImportColumnMappingInput, ImportList, ImportPresetList, ImportView } from '@finly/validation';
import { useQuery } from '@tanstack/react-query';

import { fileForm } from '@/features/capture-setup/api';
import { api } from '@/lib/api';

export const importKeys = {
  list: ['imports', 'list'] as const,
  one: (id: string) => ['imports', id] as const,
  presets: ['imports', 'presets'] as const,
};

export function useImports() {
  return useQuery({ queryKey: importKeys.list, queryFn: () => api.get<ImportList>('/v1/imports') });
}

export function useImport(id: string | undefined) {
  return useQuery({ queryKey: importKeys.one(id ?? ''), queryFn: () => api.get<ImportView>(`/v1/imports/${id}`), enabled: Boolean(id) });
}

export function useImportPresets() {
  return useQuery({ queryKey: importKeys.presets, queryFn: () => api.get<ImportPresetList>('/v1/import-presets') });
}

export interface PickedFile {
  uri: string;
  name: string;
  mimeType?: string | null;
  file?: Blob | null;
}

export const importsApi = {
  /** Uploads the statement (purpose "import") and returns the file id. */
  upload: async (file: PickedFile) => (await api.post<{ id: string }>('/v1/files', await fileForm(file, 'file', { purpose: 'import' }))).id,
  create: (input: { fileId: string; ledgerAccountId: string; sourceCode?: string | null; password?: string | null }) =>
    api.post<ImportView>('/v1/imports', input, { idempotencyKey: true }),
  mapping: (id: string, input: { delimiter?: CsvDelimiter; mapping: ImportColumnMappingInput; savePresetAs?: string | null }) =>
    api.put<ImportView>(`/v1/imports/${id}/mapping`, input, { idempotencyKey: true }),
  commit: (id: string, excludeRows: number[]) => api.post<ImportView>(`/v1/imports/${id}/commit`, { excludeRows }, { idempotencyKey: true }),
  cancel: (id: string) => api.post<ImportView>(`/v1/imports/${id}/cancel`, undefined, { idempotencyKey: true }),
  deletePreset: (id: string) => api.delete<{ ok: true }>(`/v1/import-presets/${id}`, { idempotencyKey: true }),
};
