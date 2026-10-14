// SYNTHETIC DEMO data: nothing here describes a real person, account or payment.
import type { TParsedLocation } from '../modules/transactions/location.ts';

const DAY_MS = 86_400_000;
const JAKARTA_OFFSET_MS = 7 * 3_600_000;
const NOT_IN_FUTURE_MS = 10 * 60_000;

export const DEMO_PURPOSES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  andi: { BCA: 'Rekening Utama', GoPay: 'Kebutuhan Harian', Tunai: 'Pegangan Harian', 'Kartu Kredit DEMO': 'Belanja bulanan' },
  budi: { BCA: 'Rekening Utama', GoPay: 'Kebutuhan Harian', Tunai: 'Pegangan Harian' },
  citra: { Mandiri: 'Rekening Utama', DANA: 'Kebutuhan Harian', Tunai: 'Pegangan Harian' },
  dewi: { BRI: 'Rekening Utama', Tunai: 'Pegangan Harian' },
};

export const DEMO_SAVINGS = { name: 'Mandiri', purpose: 'Tabungan', registryCode: 'mandiri', openingRupiah: 8_250_000 } as const;

export type TDemoMonthTx = {
  key: string;
  type: 'expense' | 'income';
  account: string;
  amount: number;
  daysAgo: number;
  /** Local time "HH:mm"; never later than the seed time. */
  time: string;
  category: string;
  merchant: string;
  location?: TParsedLocation;
};

const place = (name: string, address: string, latitude: number, longitude: number): TParsedLocation => ({ name, address, latitude, longitude, source: 'manual' });

export const DEMO_MONTH: readonly TDemoMonthTx[] = [
  { key: 'bensin', type: 'expense', account: 'BCA', amount: 150_000, daysAgo: 0, time: '05:52', category: 'bensin', merchant: 'Isi Bensin Pertamax', location: place('SPBU DEMO Kuningan', 'Jl. H.R. Rasuna Said, Kuningan, Jakarta Selatan', -6.2297, 106.8306) },
  { key: 'bonus_proyek', type: 'income', account: 'BCA', amount: 2_500_000, daysAgo: 1, time: '23:05', category: 'bonus', merchant: 'Bonus Proyek Desain', location: place('Kantor Klien DEMO • Thamrin', 'Jl. M.H. Thamrin, Menteng, Jakarta Pusat', -6.195, 106.8227) },
  { key: 'belanja_bulanan', type: 'expense', account: 'BCA', amount: 185_000, daysAgo: 1, time: '19:30', category: 'belanja_dapur', merchant: 'Belanja Bulanan Supermarket', location: place('Supermarket DEMO Kemang', 'Jl. Kemang Raya, Jakarta Selatan', -6.2615, 106.8135) },
  { key: 'makan_tim', type: 'expense', account: 'Tunai', amount: 125_000, daysAgo: 2, time: '12:15', category: 'makan_di_luar', merchant: 'Makan Siang Tim', location: place('Rumah Makan DEMO Sudirman', 'Jl. Jend. Sudirman, Jakarta Pusat', -6.2088, 106.8216) },
  { key: 'sepatu', type: 'expense', account: 'BCA', amount: 960_000, daysAgo: 4, time: '16:40', category: 'fashion', merchant: 'Sepatu Lari' },
  { key: 'paket_data', type: 'expense', account: 'GoPay', amount: 30_000, daysAgo: 5, time: '08:10', category: 'pulsa_data', merchant: 'Paket Data Bulanan' },
  { key: 'gaji_pokok', type: 'income', account: 'BCA', amount: 8_500_000, daysAgo: 6, time: '01:32', category: 'gaji', merchant: 'Gaji Pokok' },
  { key: 'bonus_kinerja', type: 'income', account: 'Mandiri', amount: 2_000_000, daysAgo: 7, time: '01:32', category: 'bonus', merchant: 'Bonus Kinerja Kuartal' },
  { key: 'kursus', type: 'expense', account: 'GoPay', amount: 160_000, daysAgo: 8, time: '20:00', category: 'pendidikan', merchant: 'Kursus Online Desain' },
  { key: 'dividen', type: 'income', account: 'Mandiri', amount: 650_000, daysAgo: 9, time: '01:32', category: 'hasil_investasi', merchant: 'Dividen Reksa Dana' },
  { key: 'prev_jaket', type: 'expense', account: 'BCA', amount: 1_080_000, daysAgo: 32, time: '15:00', category: 'fashion', merchant: 'Jaket Hujan' },
  { key: 'prev_buku', type: 'expense', account: 'GoPay', amount: 150_000, daysAgo: 33, time: '20:00', category: 'pendidikan', merchant: 'Buku Desain' },
  { key: 'prev_makan', type: 'expense', account: 'BCA', amount: 453_000, daysAgo: 35, time: '19:30', category: 'makan_di_luar', merchant: 'Makan Malam Keluarga' },
  { key: 'prev_bensin', type: 'expense', account: 'BCA', amount: 130_000, daysAgo: 36, time: '07:00', category: 'bensin', merchant: 'Isi Bensin' },
  { key: 'prev_internet', type: 'expense', account: 'BCA', amount: 225_000, daysAgo: 38, time: '09:00', category: 'internet', merchant: 'Internet Rumah' },
];

/** The instant of local time `time` on the day `daysAgo` days before `now`, kept in the past. */
export const localInstant = (daysAgo: number, time: string, now: number): Date => {
  const [hour, minute] = time.split(':').map(Number);
  const local = new Date(now + JAKARTA_OFFSET_MS - daysAgo * DAY_MS);
  const at = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), hour ?? 12, minute ?? 0) - JAKARTA_OFFSET_MS;
  return new Date(Math.min(at, now - NOT_IN_FUTURE_MS));
};
