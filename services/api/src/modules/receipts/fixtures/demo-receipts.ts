// DEMO receipts: synthetic, made-up shops and amounts (no real merchant,
// format or transaction). They are rendered to PNG by ./render.ts and used by
// the parser and OCR tests and the Playwright journey. Every image carries
// "*** DEMO ***" and "STRUK CONTOH - DEMO".
//
// Amounts in the expectations are minor units (sen): Rp 1 = 100.

export interface DemoReceiptExpectation {
  merchant: string;
  occurredAt: string;
  items: { name: string; qty: number; unitPriceMinor: number; lineTotalMinor: number; discountMinor?: number }[];
  subtotalMinor: number | null;
  charges: { kind: string; rateBps: number | null; amountMinor: number }[];
  discountsMinor: number[];
  totalMinor: number;
  taxInclusive: boolean;
}

export interface DemoReceipt {
  /** File name stem: fixtures/<id>.png (or <id>-1.png, <id>-2.png for photos of a long receipt). */
  id: string;
  lines: string[];
  /** Split into photos (line index where each next photo starts, with overlap). */
  pages?: { from: number; to: number }[];
  expected: DemoReceiptExpectation;
}

const rp = (rupiah: number) => rupiah * 100;

export const DEMO_RECEIPTS: DemoReceipt[] = [
  {
    // Name-only lines with "qty x price" below, service and PB1 on subtotal + service, negative rounding.
    id: 'demo-warung',
    lines: [
      '*** DEMO ***',
      'WARUNG NUSANTARA DEMO',
      'Jl. Contoh Raya No. 1, Jakarta',
      '12/09/2026 19:30   Meja 4',
      'Kasir: Rina',
      '--------------------------------',
      'Nasi Goreng Spesial      35.000',
      'Es Teh Manis',
      '  2 x 6.000              12.000',
      'Ayam Bakar               45.000',
      'Kerupuk                   3.000',
      '--------------------------------',
      'Subtotal                 95.000',
      'Service 5%                4.750',
      'PB1 10%                   9.975',
      'Pembulatan                 -225',
      'TOTAL                   109.500',
      'Tunai                   150.000',
      'Kembali                  40.500',
      '--------------------------------',
      'STRUK CONTOH - DEMO',
    ],
    expected: {
      merchant: 'Warung Nusantara Demo',
      occurredAt: '2026-09-12T19:30:00+07:00',
      items: [
        { name: 'Nasi Goreng Spesial', qty: 1, unitPriceMinor: rp(35_000), lineTotalMinor: rp(35_000) },
        { name: 'Es Teh Manis', qty: 2, unitPriceMinor: rp(6_000), lineTotalMinor: rp(12_000) },
        { name: 'Ayam Bakar', qty: 1, unitPriceMinor: rp(45_000), lineTotalMinor: rp(45_000) },
        { name: 'Kerupuk', qty: 1, unitPriceMinor: rp(3_000), lineTotalMinor: rp(3_000) },
      ],
      subtotalMinor: rp(95_000),
      charges: [
        { kind: 'service', rateBps: 500, amountMinor: rp(4_750) },
        { kind: 'tax_pb1', rateBps: 1000, amountMinor: rp(9_975) },
        { kind: 'rounding', rateBps: null, amountMinor: rp(-225) },
      ],
      discountsMinor: [],
      totalMinor: rp(109_500),
      taxInclusive: false,
    },
  },
  {
    // Qty first, "Rp50.000,00" amounts, a bill discount with a rate, PB1 on the discounted subtotal, Grand Total.
    id: 'demo-kopi',
    lines: [
      '*** DEMO ***',
      'KOPI SENJA DEMO',
      'Ruko Contoh Blok A-2',
      'Tgl 14-09-2026 08:15',
      '--------------------------------',
      '2 Kopi Susu Aren    Rp50.000,00',
      '1 Croissant Butter  Rp28.000,00',
      '1 Americano Dingin  Rp25.000,00',
      '--------------------------------',
      'Sub Total          Rp103.000,00',
      'Diskon Member 10%  -Rp10.300,00',
      'PB1 10%              Rp9.270,00',
      'Grand Total        Rp101.970,00',
      'QRIS               Rp101.970,00',
      '--------------------------------',
      'STRUK CONTOH - DEMO',
    ],
    expected: {
      merchant: 'Kopi Senja Demo',
      occurredAt: '2026-09-14T08:15:00+07:00',
      items: [
        { name: 'Kopi Susu Aren', qty: 2, unitPriceMinor: rp(25_000), lineTotalMinor: rp(50_000) },
        { name: 'Croissant Butter', qty: 1, unitPriceMinor: rp(28_000), lineTotalMinor: rp(28_000) },
        { name: 'Americano Dingin', qty: 1, unitPriceMinor: rp(25_000), lineTotalMinor: rp(25_000) },
      ],
      subtotalMinor: rp(103_000),
      charges: [{ kind: 'tax_pb1', rateBps: 1000, amountMinor: rp(9_270) }],
      discountsMinor: [rp(10_300)],
      totalMinor: rp(101_970),
      taxInclusive: false,
    },
  },
  {
    // Columns "name qty price total" with comma thousands, a generic "Tax" line, Grand Total.
    id: 'demo-minang',
    lines: [
      '*** DEMO ***',
      'RM MINANG DEMO',
      'Jl. Contoh Baru 12, Bandung',
      'Date: 15/09/2026 12:40',
      'Item          Qty  Harga  Total',
      '--------------------------------',
      'Rendang         2 28,000 56,000',
      'Nasi Putih      3  6,000 18,000',
      'Gulai Nangka    1 15,000 15,000',
      'Es Jeruk        2 10,000 20,000',
      '--------------------------------',
      'Sub Total             109,000',
      'Tax 10%                10,900',
      'Grand Total           119,900',
      'Kartu Debit           119,900',
      '--------------------------------',
      'STRUK CONTOH - DEMO',
    ],
    expected: {
      merchant: 'Rm Minang Demo',
      occurredAt: '2026-09-15T12:40:00+07:00',
      items: [
        { name: 'Rendang', qty: 2, unitPriceMinor: rp(28_000), lineTotalMinor: rp(56_000) },
        { name: 'Nasi Putih', qty: 3, unitPriceMinor: rp(6_000), lineTotalMinor: rp(18_000) },
        { name: 'Gulai Nangka', qty: 1, unitPriceMinor: rp(15_000), lineTotalMinor: rp(15_000) },
        { name: 'Es Jeruk', qty: 2, unitPriceMinor: rp(10_000), lineTotalMinor: rp(20_000) },
      ],
      subtotalMinor: rp(109_000),
      charges: [{ kind: 'tax_pb1', rateBps: 1000, amountMinor: rp(10_900) }],
      discountsMinor: [],
      totalMinor: rp(119_900),
      taxInclusive: false,
    },
  },
  {
    // Retail, prices include PPN (the DPP/PPN summary is informational), a line discount.
    id: 'demo-toko',
    lines: [
      '*** DEMO ***',
      'TOKO SERBA ADA DEMO',
      'Jl. Contoh Pasar 3',
      '16.09.2026 17:05  Kasir 02',
      '--------------------------------',
      'Air Mineral 600ml',
      '  3 x 4.500              13.500',
      'Roti Tawar Gandum        17.000',
      'Susu UHT 1L',
      '  2 x 21.500             43.000',
      'Diskon Susu              -5.000',
      '--------------------------------',
      'Total Item 6',
      'TOTAL                    68.500',
      'Tunai                   100.000',
      'Kembali                  31.500',
      'Harga sudah termasuk PPN',
      'DPP                      61.712',
      'PPN                       6.788',
      '--------------------------------',
      'STRUK CONTOH - DEMO',
    ],
    expected: {
      merchant: 'Toko Serba Ada Demo',
      occurredAt: '2026-09-16T17:05:00+07:00',
      items: [
        { name: 'Air Mineral 600ml', qty: 3, unitPriceMinor: rp(4_500), lineTotalMinor: rp(13_500) },
        { name: 'Roti Tawar Gandum', qty: 1, unitPriceMinor: rp(17_000), lineTotalMinor: rp(17_000) },
        { name: 'Susu UHT 1L', qty: 2, unitPriceMinor: rp(21_500), lineTotalMinor: rp(43_000), discountMinor: rp(5_000) },
      ],
      subtotalMinor: null,
      charges: [],
      discountsMinor: [],
      totalMinor: rp(68_500),
      taxInclusive: true,
    },
  },
  {
    // A long receipt photographed in two overlapping photos (lines 11-12 are on both).
    id: 'demo-bakmi',
    lines: [
      '*** DEMO ***',
      'BAKMI KELUARGA DEMO',
      'Jl. Contoh Lama 8',
      '17/09/2026 20:10',
      '--------------------------------',
      'Bakmi Ayam               28.000',
      'Bakmi Ayam Jamur         32.000',
      'Pangsit Goreng           18.000',
      'Bakso Kuah               20.000',
      'Es Teh Manis              6.000',
      'Es Jeruk                  9.000',
      'Teh Tawar Hangat          4.000',
      'Kwetiau Siram            35.000',
      'Lumpia Udang             24.000',
      'Air Mineral               5.000',
      '--------------------------------',
      'Subtotal                181.000',
      'Service 5%                9.050',
      'PB1 10%                  19.005',
      'Pembulatan                  -55',
      'TOTAL                   209.000',
      '--------------------------------',
      'STRUK CONTOH - DEMO',
    ],
    pages: [
      { from: 0, to: 12 },
      { from: 10, to: 23 },
    ],
    expected: {
      merchant: 'Bakmi Keluarga Demo',
      occurredAt: '2026-09-17T20:10:00+07:00',
      items: [
        { name: 'Bakmi Ayam', qty: 1, unitPriceMinor: rp(28_000), lineTotalMinor: rp(28_000) },
        { name: 'Bakmi Ayam Jamur', qty: 1, unitPriceMinor: rp(32_000), lineTotalMinor: rp(32_000) },
        { name: 'Pangsit Goreng', qty: 1, unitPriceMinor: rp(18_000), lineTotalMinor: rp(18_000) },
        { name: 'Bakso Kuah', qty: 1, unitPriceMinor: rp(20_000), lineTotalMinor: rp(20_000) },
        { name: 'Es Teh Manis', qty: 1, unitPriceMinor: rp(6_000), lineTotalMinor: rp(6_000) },
        { name: 'Es Jeruk', qty: 1, unitPriceMinor: rp(9_000), lineTotalMinor: rp(9_000) },
        { name: 'Teh Tawar Hangat', qty: 1, unitPriceMinor: rp(4_000), lineTotalMinor: rp(4_000) },
        { name: 'Kwetiau Siram', qty: 1, unitPriceMinor: rp(35_000), lineTotalMinor: rp(35_000) },
        { name: 'Lumpia Udang', qty: 1, unitPriceMinor: rp(24_000), lineTotalMinor: rp(24_000) },
        { name: 'Air Mineral', qty: 1, unitPriceMinor: rp(5_000), lineTotalMinor: rp(5_000) },
      ],
      subtotalMinor: rp(181_000),
      charges: [
        { kind: 'service', rateBps: 500, amountMinor: rp(9_050) },
        { kind: 'tax_pb1', rateBps: 1000, amountMinor: rp(19_005) },
        { kind: 'rounding', rateBps: null, amountMinor: rp(-55) },
      ],
      discountsMinor: [],
      totalMinor: rp(209_000),
      taxInclusive: false,
    },
  },
];

/** Image files of a DEMO receipt, top to bottom (relative to this folder). */
export function demoReceiptFiles(receipt: DemoReceipt): string[] {
  return receipt.pages ? receipt.pages.map((_, i) => `${receipt.id}-${i + 1}.png`) : [`${receipt.id}.png`];
}
