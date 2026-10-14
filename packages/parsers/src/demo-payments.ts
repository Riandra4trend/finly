// SYNTHETIC: formats for the DEMO sources only; they describe no real bank or e-wallet (GAP-045).
import type { CaptureChannel } from '@finly/validation';

import type { ParserTemplateInput } from './template.ts';

const NOTIFICATION: CaptureChannel[] = ['android_notification', 'paste', 'android_share', 'ios_share', 'web_upload', 'shortcut'];
const EMAIL: CaptureChannel[] = ['email', 'paste'];
const SLASH_DATE = String.raw`(?<date>\d{2}/\d{2}/\d{4}) (?<time>\d{2}[:.]\d{2})(?: WIB)?`;
const DASH_DATE = String.raw`(?<date>\d{1,2}-[A-Za-z]{3,9}-\d{4}) (?<time>\d{2}:\d{2}(?::\d{2})?)(?: WIB)?`;
const WORD_DATE = String.raw`(?<date>\d{1,2} [A-Za-z]{3,9} \d{4}) (?<time>\d{2}[:.]\d{2})`;

export const DEMO_PAYMENT_TEMPLATE_INPUTS: ParserTemplateInput[] = [
  {
    id: 'demo_bank.qris',
    version: '1',
    sourceCode: 'demo_bank',
    demo: true,
    channels: NOTIFICATION,
    match: { textRegex: '^DEMO: Pembayaran QRIS ' },
    patterns: [
      {
        regex: String.raw`^DEMO: Pembayaran QRIS Rp ?(?<amount>[\d.,]+?) ke (?<merchant>.+?) dari rek (?<account>[x*\d]+) berhasil pada ${SLASH_DATE}\. Ref (?<reference>[A-Z0-9]+)`,
        direction: 'out',
        channelType: 'qris',
      },
    ],
  },
  {
    id: 'demo_bank.transfer_out',
    version: '1',
    sourceCode: 'demo_bank',
    demo: true,
    channels: NOTIFICATION,
    match: { textRegex: '^DEMO: Transfer keluar ' },
    patterns: [
      {
        regex: String.raw`^DEMO: Transfer keluar Rp ?(?<amount>[\d.,]+?) ke (?<counterparty>.+?) dari rek (?<account>[x*\d]+) berhasil pada ${SLASH_DATE}\.(?: Biaya Rp ?(?<fee>[\d.,]+?)\.)? Ref (?<reference>[A-Z0-9]+)`,
        direction: 'out',
        channelType: 'transfer',
      },
    ],
  },
  {
    id: 'demo_bank.transfer_in',
    version: '1',
    sourceCode: 'demo_bank',
    demo: true,
    channels: NOTIFICATION,
    match: { textRegex: '^DEMO: Dana masuk ' },
    patterns: [
      {
        regex: String.raw`^DEMO: Dana masuk Rp ?(?<amount>[\d.,]+?) dari (?<counterparty>.+?) ke rek (?<account>[x*\d]+) pada ${SLASH_DATE}\. Ref (?<reference>[A-Z0-9]+)`,
        direction: 'in',
        channelType: 'transfer',
      },
    ],
  },
  {
    id: 'demo_bank.email_qris',
    version: '1',
    sourceCode: 'demo_bank',
    demo: true,
    channels: EMAIL,
    match: { textRegex: '^DEMO Bank - Pembayaran QRIS' },
    patterns: [
      {
        regex: String.raw`Merchant: (?<merchant>.+?)\.? Nominal: IDR ?(?<amount>[\d.,]+?)\.? Rekening: (?<account>[x*\d]+)\.? Tanggal: ${DASH_DATE}\.? No\. Referensi: (?<reference>[A-Z0-9]+)`,
        direction: 'out',
        channelType: 'qris',
      },
    ],
  },
  {
    id: 'demo_bank.email_transfer',
    version: '1',
    sourceCode: 'demo_bank',
    demo: true,
    channels: EMAIL,
    match: { textRegex: '^DEMO Bank - Bukti Transfer' },
    directionWords: { keluar: 'out', masuk: 'in' },
    patterns: [
      {
        regex: String.raw`Jenis: Transfer (?<direction>Keluar|Masuk)\.? Nominal: IDR ?(?<amount>[\d.,]+?)\.?(?: Biaya: IDR ?(?<fee>[\d.,]+?)\.?)? Rekening: (?<account>[x*\d]+)\.? (?:Penerima|Pengirim): (?<counterparty>.+?)\.? Tanggal: ${DASH_DATE}\.? No\. Referensi: (?<reference>[A-Z0-9]+)`,
        channelType: 'transfer',
      },
    ],
  },
  {
    id: 'demo_ewallet.transfer_out',
    version: '1',
    sourceCode: 'demo_ewallet',
    demo: true,
    channels: NOTIFICATION,
    match: { textRegex: '^DEMO Dompet: Kirim ' },
    patterns: [
      {
        regex: String.raw`^DEMO Dompet: Kirim Rp ?(?<amount>[\d.,]+?) ke (?<counterparty>.+?) berhasil\.(?: ${WORD_DATE})?`,
        direction: 'out',
        channelType: 'transfer',
      },
    ],
  },
  {
    id: 'demo_ewallet.email_receipt',
    version: '1',
    sourceCode: 'demo_ewallet',
    demo: true,
    channels: EMAIL,
    match: { textRegex: '^DEMO Dompet - Struk Pembayaran' },
    patterns: [
      {
        regex: String.raw`Pembayaran QRIS ke: (?<merchant>.+?)\.? Total: Rp ?(?<amount>[\d.,]+?)\.? Waktu: ${WORD_DATE}\.? ID Transaksi: (?<reference>[A-Z0-9]+)`,
        direction: 'out',
        channelType: 'qris',
      },
      {
        regex: String.raw`Pembayaran ke: (?<merchant>.+?)\.? Total: Rp ?(?<amount>[\d.,]+?)\.? Waktu: ${WORD_DATE}\.? ID Transaksi: (?<reference>[A-Z0-9]+)`,
        direction: 'out',
        channelType: 'ewallet',
      },
    ],
  },
];
