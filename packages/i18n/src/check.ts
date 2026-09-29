// `pnpm --filter @finly/i18n check`: every namespace exists in both locales
// with the same keys, so no screen falls back to Indonesian in English.
import { loadResources } from './node.ts';

function keys(value: unknown, prefix = ''): string[] {
  if (value === null || typeof value !== 'object') return [prefix];
  return Object.entries(value).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k));
}

const resources = loadResources();
const id = resources['id'] ?? {};
const en = resources['en'] ?? {};
const problems: string[] = [];

for (const ns of new Set([...Object.keys(id), ...Object.keys(en)])) {
  const idKeys = new Set(keys(id[ns]));
  const enKeys = new Set(keys(en[ns]));
  for (const k of idKeys) if (!enKeys.has(k)) problems.push(`en/${ns}.json is missing ${k}`);
  for (const k of enKeys) if (!idKeys.has(k)) problems.push(`id/${ns}.json is missing ${k}`);
}

if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`i18n: ${Object.keys(id).length} namespaces match in id and en`);
