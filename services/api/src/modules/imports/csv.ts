// CSV statements: decoding, delimiter detection (papaparse), a guessed column
// mapping for the mapping screen, and rows from a confirmed mapping.
import type { CsvDelimiter, ImportColumnMapping } from '@finly/validation';
import Papa from 'papaparse';
import { guessDateFormat, guessDecimal, parseStatementAmount, parseStatementDate, type StatementRow } from './statement.ts';

export const MAX_CSV_ROWS = 5000;

export function decodeText(data: Buffer): string {
  let text = data.toString('utf8');
  if (text.includes('�')) text = data.toString('latin1');
  return text.replace(/^﻿/, '');
}

const DELIMITERS: readonly CsvDelimiter[] = [';', ',', '\t', '|'];

/**
 * The delimiter that splits the most lines into the same, largest number of
 * fields (quoted text ignored). Bank exports often start with title lines and
 * use "," as the decimal separator, which trips simpler guessers.
 */
export function guessDelimiter(text: string): CsvDelimiter {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/"[^"]*"/g, '""'))
    .filter((l) => l.trim())
    .slice(0, 40);
  let best: { d: CsvDelimiter; score: number } = { d: ',', score: -1 };
  for (const d of DELIMITERS) {
    const counts = lines.map((l) => l.split(d).length - 1).filter((n) => n > 0);
    if (counts.length === 0) continue;
    const freq = new Map<number, number>();
    for (const n of counts) freq.set(n, (freq.get(n) ?? 0) + 1);
    let score = 0;
    for (const [fields, lineCount] of freq) score = Math.max(score, lineCount * fields);
    if (score > best.score) best = { d, score };
  }
  return best.d;
}

export function readCsv(data: Buffer, delimiter?: CsvDelimiter): { rows: string[][]; delimiter: CsvDelimiter } {
  const text = decodeText(data);
  const result = Papa.parse<string[]>(text, {
    delimiter: delimiter ?? guessDelimiter(text),
    skipEmptyLines: 'greedy',
  });
  const used = (result.meta.delimiter || ',') as string;
  const rows = result.data
    .slice(0, MAX_CSV_ROWS + 60)
    .map((r) => r.map((c) => (c ?? '').toString().trim()))
    .filter((r) => r.some(Boolean));
  const d: CsvDelimiter = used === ';' || used === '\t' || used === '|' ? used : ',';
  return { rows, delimiter: d };
}

const HEADER_WORDS: Record<keyof Pick<ImportColumnMapping, 'date' | 'description' | 'amount' | 'debit' | 'credit' | 'balance' | 'directionColumn'>, RegExp> = {
  date: /^(tanggal|tgl|date|tanggal transaksi|transaction date|posting date|tgl\.? transaksi)\b/i,
  description: /(keterangan|deskripsi|description|uraian|remark|detail|narasi|transaksi)/i,
  debit: /^(debit|debet|db|mutasi debit|pengeluaran|withdrawal)s?\b/i,
  credit: /^(kredit|credit|cr|mutasi kredit|pemasukan|deposit)s?\b/i,
  amount: /^(jumlah|nominal|amount|mutasi|nilai)\b/i,
  balance: /^(saldo|balance|saldo akhir)\b/i,
  directionColumn: /^(db\/cr|d\/k|dk|tipe|type|jenis)$/i,
};

/** A best-effort mapping for the mapping screen (the user confirms it). */
export function guessMapping(rows: readonly string[][]): { mapping: ImportColumnMapping; columns: string[] } {
  let headerIndex = -1;
  for (let i = 0; i < Math.min(rows.length, 20); i++) {
    const row = rows[i] ?? [];
    const hits = row.filter((cell) => Object.values(HEADER_WORDS).some((re) => re.test(cell))).length;
    if (hits >= 2) {
      headerIndex = i;
      break;
    }
  }
  const header = headerIndex >= 0 ? (rows[headerIndex] ?? []) : [];
  const width = Math.max(0, ...rows.slice(0, 30).map((r) => r.length));
  const find = (re: RegExp, taken: Set<number>) => {
    const i = header.findIndex((cell, idx) => !taken.has(idx) && re.test(cell));
    if (i >= 0) taken.add(i);
    return i >= 0 ? i : null;
  };
  const taken = new Set<number>();
  let date = find(HEADER_WORDS.date, taken);
  const directionColumn = find(HEADER_WORDS.directionColumn, taken);
  const debit = find(HEADER_WORDS.debit, taken);
  const credit = find(HEADER_WORDS.credit, taken);
  const balance = find(HEADER_WORDS.balance, taken);
  const amount = debit === null && credit === null ? find(HEADER_WORDS.amount, taken) : null;
  const description = find(HEADER_WORDS.description, taken);

  const dataStart = headerIndex + 1;
  const data = rows.slice(dataStart, dataStart + 40);
  if (date === null) {
    // The first column whose cells look like dates.
    for (let c = 0; c < width; c++) {
      if (data.filter((r) => /^\d{1,4}[-/. ]\w{1,9}[-/. ]\d{2,4}/.test(r[c] ?? '')).length >= Math.max(1, data.length / 2)) {
        date = c;
        break;
      }
    }
  }
  let amountColumn = amount;
  if (amountColumn === null && debit === null && credit === null) {
    for (let c = width - 1; c >= 0; c--) {
      if (c === date || c === balance) continue;
      if (data.filter((r) => /\d[\d.,]*\d/.test(r[c] ?? '') && !/[a-z]{4,}/i.test(r[c] ?? '')).length >= Math.max(1, data.length / 2)) {
        amountColumn = c;
        break;
      }
    }
  }
  const amountSamples = data.flatMap((r) => [amountColumn, debit, credit, balance].filter((c): c is number => c !== null).map((c) => r[c] ?? ''));
  const mapping: ImportColumnMapping = {
    date: date ?? 0,
    description,
    amount: amountColumn,
    debit,
    credit,
    directionColumn,
    balance,
    dateFormat: guessDateFormat(data.map((r) => r[date ?? 0] ?? '')),
    decimalSeparator: guessDecimal(amountSamples.filter(Boolean)),
    skipRows: headerIndex >= 0 ? headerIndex : 0,
    hasHeader: headerIndex >= 0,
  };
  const columns = Array.from({ length: width }, (_, i) => header[i] || `Kolom ${i + 1}`);
  return { mapping, columns };
}

const directionOf = (cell: string | undefined) => {
  const v = (cell ?? '').trim().toUpperCase();
  if (/^(CR|K|KR|KREDIT|CREDIT|MASUK|IN)$/.test(v)) return 'in' as const;
  if (/^(DB|DR|D|DEBIT|DEBET|KELUAR|OUT)$/.test(v)) return 'out' as const;
  return null;
};

/** Statement rows from a confirmed mapping (invalid rows keep null fields). */
export function applyMapping(rows: readonly string[][], mapping: ImportColumnMapping): StatementRow[] {
  const start = mapping.skipRows + (mapping.hasHeader ? 1 : 0);
  const out: StatementRow[] = [];
  const dec = mapping.decimalSeparator;
  for (const row of rows.slice(start, start + MAX_CSV_ROWS)) {
    const date = parseStatementDate(row[mapping.date], mapping.dateFormat, new Date().getUTCFullYear());
    const description = (mapping.description !== null ? (row[mapping.description] ?? '') : '').slice(0, 200);
    let amountMinor: number | null = null;
    let direction: StatementRow['direction'] = null;
    if (mapping.debit !== null || mapping.credit !== null) {
      const debit = mapping.debit !== null ? parseStatementAmount(row[mapping.debit], dec) : null;
      const credit = mapping.credit !== null ? parseStatementAmount(row[mapping.credit], dec) : null;
      if (debit && debit.minor > 0) {
        amountMinor = debit.minor;
        direction = 'out';
      } else if (credit && credit.minor > 0) {
        amountMinor = credit.minor;
        direction = 'in';
      }
    } else if (mapping.amount !== null) {
      const parsed = parseStatementAmount(row[mapping.amount], dec);
      if (parsed && parsed.minor > 0) {
        amountMinor = parsed.minor;
        direction = (mapping.directionColumn !== null ? directionOf(row[mapping.directionColumn]) : null) ?? parsed.marker ?? (parsed.negative ? 'out' : 'in');
      }
    }
    const balance = mapping.balance !== null ? parseStatementAmount(row[mapping.balance], dec) : null;
    // Summary lines ("Saldo Awal", "Total") have no date or no amount; skip lines without any content.
    if (!date && amountMinor === null && !description) continue;
    if (!date && /saldo|opening|closing|total|period/i.test(row.join(' '))) continue;
    out.push({
      index: out.length,
      date,
      description: description || (row.find((c, i) => i !== mapping.date && /[a-z]/i.test(c)) ?? '').slice(0, 200),
      amountMinor,
      direction,
      balanceAfterMinor: balance ? (balance.negative ? -balance.minor : balance.minor) : null,
    });
  }
  return out;
}
