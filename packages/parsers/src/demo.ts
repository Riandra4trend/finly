// DEMO sources, templates and fixtures. Everything here is SYNTHETIC: the
// formats were invented for development and tests and do not describe any
// real bank or e-wallet (real formats need real samples, GAP-045). Real
// sources get templates only after their formats are verified.
import type { CaptureChannel } from '@finly/validation';
import { ParserTemplate, type ParserTemplateInput } from './template.ts';
import { zoneOffsetHours } from './normalize.ts';
import { DEMO_PAYMENT_FIXTURES } from './demo-payment-fixtures.ts';
import { DEMO_PAYMENT_TEMPLATE_INPUTS } from './demo-payments.ts';

export interface DemoSource {
  code: string;
  name: string;
  kind: 'bank' | 'ewallet';
}

/** DEMO sources (no Android packages, no email domains). */
export const DEMO_SOURCES: readonly DemoSource[] = [
  { code: 'demo_bank', name: 'Bank DEMO', kind: 'bank' },
  { code: 'demo_ewallet', name: 'Dompet DEMO', kind: 'ewallet' },
];

const NOTIFICATION_CHANNELS: CaptureChannel[] = ['android_notification', 'paste', 'android_share', 'ios_share', 'web_upload', 'shortcut'];
const DATE_TIME = String.raw`(?<date>\d{1,2} [A-Za-z]{3,9} \d{4}) (?<time>\d{2}[:.]\d{2})`;

const DEMO_TEMPLATE_INPUTS: ParserTemplateInput[] = [
  {
    id: 'demo_bank.notif',
    version: '1',
    sourceCode: 'demo_bank',
    demo: true,
    channels: NOTIFICATION_CHANNELS,
    match: { textRegex: '^DEMO: Transaksi ' },
    patterns: [
      {
        regex: String.raw`^DEMO: Transaksi (?<direction>Debit|Kredit) Rp ?(?<amount>[\d.,]+) (?:dari|ke) rek (?<account>[x*\d]+) (?:ke|dari) (?<counterparty>.+?) pada (?<date>\d{2}/\d{2}/\d{4}) (?<time>\d{2}[:.]\d{2})(?: WIB)?\. Ref (?<reference>[A-Z0-9]+)\.(?: Saldo Rp ?(?<balance>[\d.,]+))?`,
      },
    ],
  },
  {
    id: 'demo_bank.topup',
    version: '1',
    sourceCode: 'demo_bank',
    demo: true,
    channels: NOTIFICATION_CHANNELS,
    match: { textRegex: '^DEMO: Top Up ' },
    patterns: [
      {
        regex: String.raw`^DEMO: Top Up (?<counterparty>[A-Za-z ]+?) Rp ?(?<amount>[\d.,]+?) dari rek (?<account>[x*\d]+) berhasil\.(?: Biaya Rp ?(?<fee>[\d.,]+?)\.?)? (?<date>\d{2}/\d{2}/\d{4}) (?<time>\d{2}:\d{2})`,
        direction: 'out',
        channelType: 'topup',
      },
    ],
  },
  {
    id: 'demo_bank.email',
    version: '1',
    sourceCode: 'demo_bank',
    demo: true,
    channels: ['email', 'paste'],
    match: { textRegex: '^DEMO Bank - Notifikasi Transaksi' },
    patterns: [
      {
        regex: String.raw`Jenis: (?<direction>Debit|Kredit)\.? Nominal: IDR ?(?<amount>[\d.,]+?)\.? Rekening: (?<account>[x*\d]+)\.? (?:Tujuan|Pengirim): (?<counterparty>.+?)\.? Tanggal: (?<date>\d{1,2}-[A-Za-z]{3,9}-\d{4}) (?<time>\d{2}:\d{2}(?::\d{2})?)(?: WIB)?\.? No\. Referensi: (?<reference>[A-Z0-9]+)`,
      },
    ],
  },
  {
    id: 'demo_ewallet.payment',
    version: '1',
    sourceCode: 'demo_ewallet',
    demo: true,
    channels: NOTIFICATION_CHANNELS,
    match: { textRegex: '^DEMO Dompet: Pembayaran ' },
    patterns: [
      {
        regex: String.raw`^DEMO Dompet: Pembayaran QRIS Rp ?(?<amount>[\d.,]+?) ke (?<merchant>.+?) berhasil\.(?: ${DATE_TIME})?`,
        direction: 'out',
        channelType: 'qris',
      },
      {
        regex: String.raw`^DEMO Dompet: Pembayaran Rp ?(?<amount>[\d.,]+?) ke (?<merchant>.+?) berhasil\.(?: ${DATE_TIME})?`,
        direction: 'out',
        channelType: 'ewallet',
      },
    ],
  },
  {
    id: 'demo_ewallet.topup',
    version: '1',
    sourceCode: 'demo_ewallet',
    demo: true,
    channels: NOTIFICATION_CHANNELS,
    match: { textRegex: '^DEMO Dompet: Top up saldo ' },
    patterns: [
      {
        regex: String.raw`^DEMO Dompet: Top up saldo Rp ?(?<amount>[\d.,]+?) berhasil\.(?: Saldo kamu sekarang Rp ?(?<balance>[\d.,]+))?`,
        direction: 'in',
        channelType: 'topup',
      },
    ],
  },
  {
    id: 'demo_ewallet.transfer_in',
    version: '1',
    sourceCode: 'demo_ewallet',
    demo: true,
    channels: NOTIFICATION_CHANNELS,
    match: { textRegex: '^DEMO Dompet: Kamu terima ' },
    patterns: [
      {
        regex: String.raw`^DEMO Dompet: Kamu terima Rp ?(?<amount>[\d.,]+?) dari (?<counterparty>.+?)\.(?: ${DATE_TIME})?`,
        direction: 'in',
        channelType: 'ewallet',
      },
    ],
  },
];

/** DEMO parser templates (synthetic formats; validated against the schema at load). */
export const DEMO_TEMPLATES: readonly ParserTemplate[] = [...DEMO_TEMPLATE_INPUTS, ...DEMO_PAYMENT_TEMPLATE_INPUTS].map((t) => ParserTemplate.parse(t));

// ---------------------------------------------------------------------------
// Fixtures: DEMO texts with date placeholders, for tests and the simulator
// ---------------------------------------------------------------------------

export interface DemoFixture {
  id: string;
  /** Bahasa Indonesia label for the simulator. */
  label: string;
  sourceCode: string;
  channel: CaptureChannel;
  title?: string;
  /**
   * Placeholders: {dd/mm/yyyy}, {d MMM yyyy}, {dd-MMM-yyyy}, {HH:mm}, {HH:mm:ss}
   * (the local time of the capture, Asia/Jakarta unless given).
   */
  text: string;
}

export const DEMO_FIXTURES: readonly DemoFixture[] = [
  {
    id: 'bank_debit',
    label: 'Bank DEMO: bayar ke toko (notifikasi)',
    sourceCode: 'demo_bank',
    channel: 'android_notification',
    title: 'Bank DEMO',
    text: 'DEMO: Transaksi Debit Rp 125.000,00 dari rek xxxx1234 ke TOKO KOPI SENJA pada {dd/mm/yyyy} {HH:mm} WIB. Ref DMB12345678. Saldo Rp 4.875.000,00',
  },
  {
    id: 'bank_debit_email',
    label: 'Bank DEMO: transaksi yang sama lewat email',
    sourceCode: 'demo_bank',
    channel: 'email',
    title: 'Notifikasi Transaksi',
    text: 'DEMO Bank - Notifikasi Transaksi\nJenis: Debit\nNominal: IDR 125,000.00\nRekening: xxxx1234\nTujuan: TOKO KOPI SENJA\nTanggal: {dd-MMM-yyyy} {HH:mm:ss} WIB\nNo. Referensi: DMB12345678',
  },
  {
    id: 'bank_credit',
    label: 'Bank DEMO: dana masuk dari teman',
    sourceCode: 'demo_bank',
    channel: 'android_notification',
    title: 'Bank DEMO',
    text: 'DEMO: Transaksi Kredit Rp 44.275,00 ke rek xxxx1234 dari BUDI SANTOSO pada {dd/mm/yyyy} {HH:mm} WIB. Ref DMB87654321. Saldo Rp 4.919.275,00',
  },
  {
    id: 'bank_topup',
    label: 'Bank DEMO: top up GoPay (keluar dari bank)',
    sourceCode: 'demo_bank',
    channel: 'android_notification',
    title: 'Bank DEMO',
    text: 'DEMO: Top Up GOPAY Rp 100.000 dari rek xxxx1234 berhasil. Biaya Rp 1.000. {dd/mm/yyyy} {HH:mm} WIB',
  },
  {
    id: 'wallet_topup',
    label: 'Dompet DEMO: saldo masuk dari top up',
    sourceCode: 'demo_ewallet',
    channel: 'android_notification',
    title: 'Dompet DEMO',
    text: 'DEMO Dompet: Top up saldo Rp 100.000 berhasil. Saldo kamu sekarang Rp 350.000.',
  },
  {
    id: 'wallet_qris',
    label: 'Dompet DEMO: bayar QRIS',
    sourceCode: 'demo_ewallet',
    channel: 'android_notification',
    title: 'Dompet DEMO',
    text: 'DEMO Dompet: Pembayaran QRIS Rp 25.000 ke Warung Bu Sri berhasil. {d MMM yyyy} {HH:mm}',
  },
  {
    id: 'wallet_received',
    label: 'Dompet DEMO: terima uang',
    sourceCode: 'demo_ewallet',
    channel: 'android_notification',
    title: 'Dompet DEMO',
    text: 'DEMO Dompet: Kamu terima Rp 50.000 dari CITRA LESTARI. {d MMM yyyy} {HH:mm}',
  },
  {
    id: 'unknown_format',
    label: 'Format tidak dikenal (heuristik)',
    sourceCode: '',
    channel: 'paste',
    text: 'Pembayaran ke Bakmi Jaya sebesar Rp 45.000 berhasil pada {dd/mm/yyyy} {HH:mm}. Saldo: Rp 1.200.000',
  },
  ...DEMO_PAYMENT_FIXTURES,
];

const MONTH_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

/** Fills a fixture's date placeholders with the local time of `instant`. */
export function renderDemoText(text: string, instant: Date, timeZone = 'Asia/Jakarta'): string {
  const local = new Date(instant.getTime() + zoneOffsetHours(timeZone) * 3_600_000);
  const p2 = (n: number) => String(n).padStart(2, '0');
  const d = local.getUTCDate();
  const m = local.getUTCMonth();
  const y = local.getUTCFullYear();
  const hh = p2(local.getUTCHours());
  const mm = p2(local.getUTCMinutes());
  const ss = p2(local.getUTCSeconds());
  return text
    .replaceAll('{dd/mm/yyyy}', `${p2(d)}/${p2(m + 1)}/${y}`)
    .replaceAll('{d MMM yyyy}', `${d} ${MONTH_ABBR[m]} ${y}`)
    .replaceAll('{dd-MMM-yyyy}', `${p2(d)}-${MONTH_ABBR[m]}-${y}`)
    .replaceAll('{HH:mm:ss}', `${hh}:${mm}:${ss}`)
    .replaceAll('{HH:mm}', `${hh}:${mm}`);
}
