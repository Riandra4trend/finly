// Fuzzy person-name matching for settlement matches (F1 item 7, F4 auto-match
// banner): a captured incoming transfer's counterparty ("BUDI SANTOSO") against
// a debtor's display name, username and account holder names.

const HONORIFICS = new Set(['bpk', 'bapak', 'pak', 'ibu', 'bu', 'sdr', 'sdri', 'saudara', 'saudari', 'mr', 'mrs', 'ms', 'tn', 'ny', 'nn', 'kak']);

/** Lowercase letter/digit tokens without honorifics. */
export function nameTokens(name: string): string[] {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((t) => t.length > 0 && !HONORIFICS.has(t));
}

function bigrams(s: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < s.length - 1; i++) out.push(s.slice(i, i + 2));
  return out;
}

function dice(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const x = bigrams(a);
  const y = bigrams(b);
  const counts = new Map<string, number>();
  for (const g of x) counts.set(g, (counts.get(g) ?? 0) + 1);
  let common = 0;
  for (const g of y) {
    const n = counts.get(g) ?? 0;
    if (n > 0) {
      common += 1;
      counts.set(g, n - 1);
    }
  }
  return (2 * common) / (x.length + y.length);
}

/** Whether token `a` matches `b` exactly, as a prefix of at least 3 letters (truncated bank names), or nearly (typo). */
function tokenMatches(a: string, b: string): boolean {
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  // Initials ("Citra L") and truncated names ("BUDI SANT").
  if ((short.length === 1 || short.length >= 3) && long.startsWith(short)) return true;
  return short.length >= 4 && dice(a, b) >= 0.75;
}

/**
 * Similarity from 0 to 1. Every token of the shorter name found in the longer
 * one scores high ("Budi" vs "BUDI SANTOSO" = 0.85); otherwise a bigram
 * similarity of the joined names.
 */
export function nameSimilarity(a: string, b: string): number {
  const ta = nameTokens(a);
  const tb = nameTokens(b);
  if (ta.length === 0 || tb.length === 0) return 0;
  const joinedA = ta.join(' ');
  const joinedB = tb.join(' ');
  if (joinedA === joinedB) return 1;
  const [fewer, more] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  const found = fewer.filter((t) => more.some((m) => tokenMatches(t, m))).length;
  // An initial alone never identifies a person: at least one full token must match.
  const anchored = fewer.some((t) => t.length >= 3 && more.some((m) => tokenMatches(t, m)));
  if (found === fewer.length && anchored) {
    // All tokens matched; more matched tokens relative to the longer name is stronger.
    return Math.min(0.95, 0.8 + 0.15 * (fewer.length / more.length));
  }
  const partial = found / fewer.length;
  return Math.max(partial * 0.7, dice(joinedA.replace(/ /g, ''), joinedB.replace(/ /g, '')) * 0.8);
}

/** Best similarity of `name` against several candidate names. */
export function bestNameSimilarity(name: string, candidates: readonly (string | null | undefined)[]): number {
  let best = 0;
  for (const c of candidates) if (c) best = Math.max(best, nameSimilarity(name, c));
  return best;
}
