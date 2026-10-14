// `pnpm --filter @finly/i18n check`: every namespace exists in both locales
// with the same keys, so no screen falls back to Indonesian in English, and
// every problem code the API can send (PROBLEM_CODE in @finly/validation) has
// an errors.<code> message in some namespace of each locale.
import { SUPPORTED_LOCALES } from './index.ts';
import { loadResources } from './node.ts';
import { loadProblemCodes, untranslatedCodes } from './problem-codes.ts';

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

const codes = await loadProblemCodes();
for (const locale of SUPPORTED_LOCALES) {
  for (const code of untranslatedCodes(codes, resources, locale)) problems.push(`${locale}: no namespace has errors.${code}`);
}

if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`i18n: ${Object.keys(id).length} namespaces match in id and en; all ${codes.length} problem codes have a message`);
