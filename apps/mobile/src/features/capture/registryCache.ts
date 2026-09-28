// Web: the source registry release is cached in localStorage (it holds no
// personal or financial data). Native uses registryCache.native.ts.
import type { RegistryRelease } from '@finly/parsers';

const KEY = 'finly.capture.registry';

export async function loadCachedRegistry(): Promise<unknown> {
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage.getItem(KEY) : null;
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}

export async function saveCachedRegistry(release: RegistryRelease): Promise<void> {
  try {
    if (typeof window !== 'undefined') window.localStorage.setItem(KEY, JSON.stringify(release));
  } catch {
    // Quota or private mode: the bundled fallback still works.
  }
}
