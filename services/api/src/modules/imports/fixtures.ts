// DEMO statement fixtures (synthetic; no real bank's layout is verified).
// Used by tests and by the DEMO buttons of the import screen in development.

/** A DEMO bank CSV: semicolon-separated, Indonesian decimals, a bank header line. */
export function demoStatementCsv(rows: { date: string; description: string; debit?: string; credit?: string; balance: string }[]): string {
  const lines = ['DEMO Bank - Mutasi Rekening xxxx1234', 'Tanggal;Keterangan;Debit;Kredit;Saldo'];
  for (const r of rows) lines.push([r.date, r.description, r.debit ?? '', r.credit ?? '', r.balance].join(';'));
  return lines.join('\r\n') + '\r\n';
}

function escapePdf(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

/**
 * A minimal one-page PDF (Helvetica) with text placed in columns: each line is
 * a list of [x, text] cells. Enough for pdfjs text extraction in tests.
 */
export function makeTextPdf(lines: readonly (readonly [number, string][])[]): Buffer {
  const ops: string[] = ['BT', '/F1 9 Tf'];
  lines.forEach((cells, i) => {
    const y = 800 - i * 14;
    for (const [x, text] of cells) ops.push(`1 0 0 1 ${x} ${y} Tm (${escapePdf(text)}) Tj`);
  });
  ops.push('ET');
  const stream = ops.join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`,
  ];
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out, 'latin1'));
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) out += `${String(o).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

/** A DEMO e-statement PDF: header, opening balance, rows with DB/CR markers and balances. */
export function demoStatementPdf(rows: { date: string; description: string; amount: string; marker: 'DB' | 'CR'; balance: string }[], opening: string): Buffer {
  const lines: [number, string][][] = [
    [[40, 'DEMO Bank - Rekening Koran']],
    [[40, 'Periode: 01/09/2026 - 30/09/2026']],
    [
      [40, 'Tanggal'],
      [110, 'Keterangan'],
      [330, 'Mutasi'],
      [450, 'Saldo'],
    ],
    [
      [40, 'SALDO AWAL'],
      [450, opening],
    ],
  ];
  for (const r of rows) {
    lines.push([
      [40, r.date],
      [110, r.description],
      [330, `${r.amount} ${r.marker}`],
      [450, r.balance],
    ]);
  }
  return makeTextPdf(lines);
}
