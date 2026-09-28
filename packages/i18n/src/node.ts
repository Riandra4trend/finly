// Loads every src/locales/<locale>/<namespace>.json from disk (API, scripts
// and tests running on Node).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildResources, type Resource } from './index.ts';

const LOCALES_DIR = fileURLToPath(new URL('./locales', import.meta.url));

export function loadResources(dir: string = LOCALES_DIR): Resource {
  const entries: (readonly [string, unknown])[] = [];
  for (const locale of readdirSync(dir)) {
    for (const file of readdirSync(join(dir, locale))) {
      if (!file.endsWith('.json')) continue;
      const path = join(dir, locale, file);
      entries.push([path, JSON.parse(readFileSync(path, 'utf8')) as unknown]);
    }
  }
  return buildResources(entries);
}
