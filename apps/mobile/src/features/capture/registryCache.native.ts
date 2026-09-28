// Native: the source registry release is cached as a file in the app's
// document directory (too large for secure storage; it holds no personal or
// financial data). Verification deferred: needs an Android or iOS build.
import type { RegistryRelease } from '@finly/parsers';
import { File, Paths } from 'expo-file-system';

function cacheFile(): File {
  return new File(Paths.document, 'capture-registry.json');
}

export async function loadCachedRegistry(): Promise<unknown> {
  try {
    const file = cacheFile();
    if (!file.exists) return null;
    return JSON.parse(await file.text()) as unknown;
  } catch {
    return null;
  }
}

export async function saveCachedRegistry(release: RegistryRelease): Promise<void> {
  try {
    const file = cacheFile();
    if (!file.exists) file.create();
    file.write(JSON.stringify(release));
  } catch {
    // Disk full or unavailable: the bundled fallback still works.
  }
}
