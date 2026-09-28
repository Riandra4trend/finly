// Shared statement-row helpers: amounts with either decimal separator, dates
// in the layouts banks commonly export, and the row shape both parsers emit.
// No bank's statement layout is verified yet (GAP-045), so CSV import relies on
// a user-confirmed column mapping (saved as a per-bank preset) and PDF import
// on a generic line heuristic with a preview.
import { MONTHS } from '@finly/parsers';
import type { Direction, ImportDateFormat } from '@finly/validation';

export interface StatementRow {
  index: number;
  /** Local day "YYYY-MM-DD". */
  date: string | null;
  description: string;
  /** Positive minor units (sen). */
  amountMinor: number | null;
  direction: Direction | null;
  balanceAfterMinor: number | null;
}

/**
 * Parses a statement amount into minor units with its sign: "1.250.000,00",
 * "1,250,000.00", "-50.000", "(50,000.00)", "50,000.00 DB", "Rp 25.000".
 * `decimal` is the decimal separator of the file. Null when unreadable.
 */
export function parseStatementAmount(text: string | null | undefined, decimal: ',' | '.'): { minor: number; negative: boolean; marker: Direction | null } | null {
  if (!text) return null;
  let s = text.replace(/ /g, ' ').trim();
  if (!s) return null;
  let marker: Direction | null = null;
  const suffix = /\s*\b(DB|DR|D|DEBIT|DEBET|CR|K|KR|KREDIT|CREDIT)\.?$/i.exec(s);
  if (suffix) {
    const word = suffix[1]!.toUpperCase();
    marker = ['CR', 'K', 'KR', 'KREDIT', 'CREDIT'].includes(word) ? 'in' : 'out';
    s = s.slice(0, suffix.index).trim();
  }
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1).trim();
  }
  s = s.replace(/^(rp\.?|idr)\s*/i, '').trim();
  if (s.startsWith('-')) {
    negative = true;
    s = s.slice(1).trim();
  } else if (s.startsWith('+')) {
    s = s.slice(1).trim();
  }
  if (s.endsWith('-')) {
    negative = true;
    s = s.slice(0, -1).trim();
  }
  s = s.replace(/\s/g, '');
  const thousands = decimal === ',' ? '.' : ',';
  if (!new RegExp(`^\\d{1,3}(\\${thousands}\\d{3})*(\\${decimal}\\d{1,2})?$|^\\d+(\\${decimal}\\d{1,2})?$`).test(s)) return null;
  const [whole = '0', fraction = ''] = s.split(thousands).join('').split(decimal);
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, '0').slice(0, 2));
  if (!Number.isSafeInteger(minor)) return null;
  return { minor, negative, marker };
}

const pad = (n: number) => String(n).padStart(2, '0');

function isoDay(y: number, m: number, d: number): string | null {
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 2000 || y > 2100) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCMonth() !== m - 1) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** Parses a date cell with the given layout into "YYYY-MM-DD". */
export function parseStatementDate(text: string | null | undefined, format: ImportDateFormat, fallbackYear?: number): string | null {
  if (!text) return null;
  const s = text.trim().replace(/^'/, '');
  if (format === 'DD MMM YYYY') {
    const m = /^(\d{1,2})[\s-]+([A-Za-z]{3,9})\.?[\s-]+(\d{2,4})/.exec(s);
    if (!m) return null;
    const month = MONTHS[m[2]!.toLowerCase()];
    return month ? isoDay(Number(m[3]), month, Number(m[1])) : null;
  }
  if (format === 'YYYY-MM-DD') {
    const m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s);
    return m ? isoDay(Number(m[1]), Number(m[2]), Number(m[3])) : null;
  }
  const m = /^(\d{1,2})[-/.](\d{1,2})(?:[-/.](\d{2,4}))?/.exec(s);
  if (!m) return null;
  const year = m[3] ? Number(m[3]) : fallbackYear;
  if (!year) return null;
  return format === 'MM/DD/YYYY' ? isoDay(year, Number(m[1]), Number(m[2])) : isoDay(year, Number(m[2]), Number(m[1]));
}

/** Guesses the decimal separator from sample amount cells. */
export function guessDecimal(samples: readonly string[]): ',' | '.' {
  let comma = 0;
  let dot = 0;
  for (const raw of samples) {
    const s = raw.replace(/\s|DB|CR|D|K/gi, '');
    if (/,\d{2}$/.test(s) || /\d\.\d{3},/.test(s)) comma += 1;
    else if (/\.\d{2}$/.test(s) || /\d,\d{3}\./.test(s)) dot += 1;
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) comma += 1;
    else if (/^\d{1,3}(,\d{3})+$/.test(s)) dot += 1;
  }
  return dot > comma ? '.' : ',';
}

/** Guesses a date layout from sample cells. */
export function guessDateFormat(samples: readonly string[]): ImportDateFormat {
  const values = samples.map((s) => s.trim()).filter(Boolean);
  if (values.some((v) => /^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}/.test(v))) return 'YYYY-MM-DD';
  if (values.some((v) => /^\d{1,2}[\s-]+[A-Za-z]{3,9}/.test(v))) return 'DD MMM YYYY';
  const parts = values.map((v) => /^(\d{1,2})[-/.](\d{1,2})/.exec(v)).filter((m): m is RegExpExecArray => Boolean(m));
  if (parts.some((m) => Number(m[2]) > 12)) return 'MM/DD/YYYY';
  if (values.some((v) => /^\d{1,2}-\d{1,2}-\d{2,4}/.test(v))) return 'DD-MM-YYYY';
  return 'DD/MM/YYYY';
}
