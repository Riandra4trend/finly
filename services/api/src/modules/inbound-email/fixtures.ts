// DEMO email fixtures (synthetic; the DEMO sender domain is reserved by RFC
// 2606 and the body follows the DEMO parser template "demo_bank.email").
export interface DemoMailOptions {
  to: string;
  from?: string;
  subject?: string;
  body?: string;
  messageId?: string;
  date?: Date;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

/** Local Jakarta date and time as the DEMO template writes it: "28-Sep-2026 19:42:10". */
export function demoDateText(instant: Date): string {
  const local = new Date(instant.getTime() + 7 * 3_600_000);
  const p2 = (n: number) => String(n).padStart(2, '0');
  return `${p2(local.getUTCDate())}-${MONTHS[local.getUTCMonth()]}-${local.getUTCFullYear()} ${p2(local.getUTCHours())}:${p2(local.getUTCMinutes())}:${p2(local.getUTCSeconds())}`;
}

export function demoBankBody(instant: Date, amountText = '125,000.00', reference = 'DMB12345678'): string {
  return [
    'DEMO Bank - Notifikasi Transaksi',
    'Jenis: Debit',
    `Nominal: IDR ${amountText}`,
    'Rekening: xxxx1234',
    'Tujuan: TOKO KOPI SENJA',
    `Tanggal: ${demoDateText(instant)} WIB`,
    `No. Referensi: ${reference}`,
  ].join('\r\n');
}

/** A raw RFC 5322 message with CRLF line endings. */
export function demoMail(options: DemoMailOptions): string {
  const date = options.date ?? new Date();
  const headers = [
    `From: Bank DEMO <${options.from ?? 'notifikasi@demo-bank.example'}>`,
    `To: ${options.to}`,
    `Subject: ${options.subject ?? 'Notifikasi Transaksi DEMO'}`,
    `Date: ${date.toUTCString()}`,
    `Message-ID: <${options.messageId ?? `${date.getTime()}.${Math.random().toString(36).slice(2)}`}@demo-bank.example>`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: 8bit',
  ];
  return `${headers.join('\r\n')}\r\n\r\n${options.body ?? demoBankBody(date)}\r\n`;
}
