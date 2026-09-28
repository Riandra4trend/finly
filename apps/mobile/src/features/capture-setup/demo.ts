// DEMO inputs for development builds and the Playwright journeys: a synthetic
// bank email (DEMO sender under the reserved .example domain, DEMO template
// format) and a synthetic CSV statement. Never real bank formats.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const p2 = (n: number) => String(n).padStart(2, '0');

/** Local Jakarta parts of an instant. */
function jakarta(instant: Date) {
  const local = new Date(instant.getTime() + 7 * 3_600_000);
  return { d: local.getUTCDate(), m: local.getUTCMonth(), y: local.getUTCFullYear(), hh: local.getUTCHours(), mm: local.getUTCMinutes(), ss: local.getUTCSeconds() };
}

/** A DEMO transaction email to the user's own Finly address (development upload). */
export function demoEmailRaw(to: string, now = new Date(), amountRupiah = 125_000): string {
  const j = jakarta(now);
  const amount = `${amountRupiah.toLocaleString('en-US')}.00`;
  const reference = `DMB${String(now.getTime()).slice(-8)}`;
  const headers = [
    'From: Bank DEMO <notifikasi@demo-bank.example>',
    `To: ${to}`,
    'Subject: Notifikasi Transaksi DEMO',
    `Date: ${now.toUTCString()}`,
    `Message-ID: <${now.getTime()}.${Math.random().toString(36).slice(2)}@demo-bank.example>`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
  ];
  const body = [
    'DEMO Bank - Notifikasi Transaksi',
    'Jenis: Debit',
    `Nominal: IDR ${amount}`,
    'Rekening: xxxx1234',
    'Tujuan: TOKO KOPI SENJA',
    `Tanggal: ${p2(j.d)}-${MONTHS[j.m]}-${j.y} ${p2(j.hh)}:${p2(j.mm)}:${p2(j.ss)} WIB`,
    `No. Referensi: ${reference}`,
  ];
  return `${headers.join('\r\n')}\r\n\r\n${body.join('\r\n')}\r\n`;
}

/** A DEMO CSV statement: the last three days, semicolon separated, Indonesian decimals. */
export function demoStatementCsv(now = new Date()): string {
  const day = (offset: number) => {
    const j = jakarta(new Date(now.getTime() - offset * 86_400_000));
    return `${p2(j.d)}/${p2(j.m + 1)}/${j.y}`;
  };
  return [
    'DEMO Bank - Mutasi Rekening xxxx1234',
    'Tanggal;Keterangan;Debit;Kredit;Saldo',
    `${day(3)};DEMO TOKO KOPI SENJA;35.000,00;;`,
    `${day(2)};DEMO TRANSFER DARI BUDI;;150.000,00;`,
    `${day(1)};DEMO WARUNG BU SRI;27.500,00;;`,
  ].join('\r\n');
}
