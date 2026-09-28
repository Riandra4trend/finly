// PDF e-statements: text extraction with pdfjs-dist (no rendering), then a
// generic line heuristic: a line that starts with a date and carries one or
// more amounts is a transaction; with two or more amounts the last is the
// balance after it. Direction comes from DB/CR markers, a sign, or the change
// in balance. The file password is used for this call only: it is never
// stored, logged or returned.
import { errors } from '../../core/errors.ts';
import { guessDecimal, parseStatementAmount, parseStatementDate, type StatementRow } from './statement.ts';
import type { ImportDateFormat } from '@finly/validation';

interface TextItem {
  str: string;
  transform: number[];
  width?: number;
}

const MAX_PAGES = 60;

/**
 * pdfjs refuses to run when Array.prototype has enumerable extras. The schema
 * bootstrap (drizzle-kit/api) adds an enumerable Array.prototype.random; making
 * such additions non-enumerable keeps them callable and unblocks pdfjs.
 */
function hideEnumerableArrayExtras(): void {
  for (const key of Object.keys(Array.prototype)) {
    const descriptor = Object.getOwnPropertyDescriptor(Array.prototype, key);
    if (descriptor?.configurable) Object.defineProperty(Array.prototype, key, { ...descriptor, enumerable: false });
  }
}

/** Lines of text per page, top to bottom, cells joined by two spaces. */
export async function extractPdfLines(data: Buffer, password?: string | null): Promise<string[]> {
  hideEnumerableArrayExtras();
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = pdfjs.getDocument({
    data: new Uint8Array(data),
    ...(password ? { password } : {}),
    verbosity: 0,
  });
  let doc: Awaited<typeof task.promise>;
  try {
    doc = await task.promise;
  } catch (error) {
    const e = error as { name?: string; code?: number };
    if (e?.name === 'PasswordException') {
      throw errors.unprocessable(e.code === 2 ? 'pdf_password_invalid' : 'pdf_password_required');
    }
    throw errors.unprocessable('pdf_unreadable');
  }
  const lines: string[] = [];
  try {
    for (let p = 1; p <= Math.min(doc.numPages, MAX_PAGES); p++) {
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      const items = (content.items as TextItem[]).filter((i) => typeof i.str === 'string' && i.str.trim() !== '');
      const rows: { y: number; cells: { x: number; end: number; text: string }[] }[] = [];
      for (const item of items) {
        const x = item.transform[4] ?? 0;
        const y = item.transform[5] ?? 0;
        let row = rows.find((r) => Math.abs(r.y - y) <= 2.5);
        if (!row) {
          row = { y, cells: [] };
          rows.push(row);
        }
        row.cells.push({ x, end: x + (item.width ?? item.str.length * 4), text: item.str.trim() });
      }
      rows.sort((a, b) => b.y - a.y);
      for (const row of rows) {
        row.cells.sort((a, b) => a.x - b.x);
        let line = '';
        let lastEnd = -Infinity;
        for (const cell of row.cells) {
          line += line ? (cell.x - lastEnd > 6 ? '  ' : ' ') : '';
          line += cell.text;
          lastEnd = cell.end;
        }
        lines.push(line.trim());
      }
      page.cleanup();
    }
  } finally {
    await task.destroy();
  }
  return lines;
}

const DATE_AT_START: { re: RegExp; format: ImportDateFormat }[] = [
  { re: /^(\d{4}-\d{1,2}-\d{1,2})\b/, format: 'YYYY-MM-DD' },
  { re: /^(\d{1,2}[\s-][A-Za-z]{3,9}\.?[\s-]\d{2,4})\b/, format: 'DD MMM YYYY' },
  { re: /^(\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?)(?![\d/.-])/, format: 'DD/MM/YYYY' },
];

const AMOUNT = /(?<![\w.,/-])(?:\(?-?(?:Rp\.?\s?|IDR\s?)?\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?\)?|\(?-?(?:Rp\.?\s?|IDR\s?)?\d+[.,]\d{2}\)?)(?:\s?(?:DB|CR|D|K)\b)?(?![\w.,/])/g;

const SUMMARY = /saldo awal|saldo akhir|opening balance|closing balance|beginning balance|ending balance|total|jumlah mutasi|halaman|page \d/i;
const OPENING = /saldo awal|opening balance|beginning balance/i;

/** Transaction rows from statement lines. */
export function rowsFromLines(lines: readonly string[]): StatementRow[] {
  const yearMatch = lines.join(' ').match(/\b(20\d{2})\b/);
  const fallbackYear = yearMatch ? Number(yearMatch[1]) : new Date().getUTCFullYear();
  const amountTexts = lines.flatMap((l) => l.match(AMOUNT) ?? []);
  const decimal = guessDecimal(amountTexts);

  const rows: StatementRow[] = [];
  let previousBalance: number | null = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const amountsInLine = (line.match(AMOUNT) ?? []).map((t) => ({ text: t, parsed: parseStatementAmount(t, decimal) })).filter((a) => a.parsed);
    if (OPENING.test(line) && amountsInLine.length > 0) {
      const last = amountsInLine[amountsInLine.length - 1]!.parsed!;
      previousBalance = last.negative ? -last.minor : last.minor;
      continue;
    }
    if (SUMMARY.test(line)) continue;
    const dateRule = DATE_AT_START.map((d) => ({ d, m: d.re.exec(line) })).find((x) => x.m);
    if (!dateRule?.m) continue;
    const date = parseStatementDate(dateRule.m[1], dateRule.d.format, fallbackYear);
    if (!date) continue;
    const rest = line.slice(dateRule.m[0].length);
    const amounts = (rest.match(AMOUNT) ?? []).map((t) => ({ text: t, parsed: parseStatementAmount(t, decimal) })).filter((a) => a.parsed);
    if (amounts.length === 0) continue;
    const mutation = amounts.length >= 2 ? amounts[amounts.length - 2]! : amounts[0]!;
    const balanceToken = amounts.length >= 2 ? amounts[amounts.length - 1]!.parsed! : null;
    const balance = balanceToken ? (balanceToken.negative ? -balanceToken.minor : balanceToken.minor) : null;
    const m = mutation.parsed!;
    let direction: StatementRow['direction'] = m.marker ?? (m.negative ? 'out' : /\b(CR|KREDIT|K)\b/i.test(rest) ? 'in' : /\b(DB|DEBIT|D)\b/i.test(rest) ? 'out' : null);
    if (!direction && balance !== null && previousBalance !== null && balance !== previousBalance) direction = balance > previousBalance ? 'in' : 'out';
    const descEnd = rest.indexOf(mutation.text);
    const description = (descEnd > 0 ? rest.slice(0, descEnd) : rest)
      .replace(/\s{2,}/g, ' ')
      .replace(/\b(DB|CR)\b/g, '')
      .trim()
      .slice(0, 200);
    rows.push({ index: rows.length, date, description, amountMinor: m.minor > 0 ? m.minor : null, direction, balanceAfterMinor: balance });
    if (balance !== null) previousBalance = balance;
  }
  return rows;
}
