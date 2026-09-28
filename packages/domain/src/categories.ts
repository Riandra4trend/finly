// Default Indonesian categories (F11). Codes are stable identifiers used by
// posting rules, seeds and the categorizer; names are display copy.

export type CategoryKind = 'expense' | 'income' | 'system';

export interface DefaultCategory {
  code: string;
  kind: CategoryKind;
  nameId: string;
  nameEn: string;
  parentCode?: string;
  icon: string;
  color: string;
}

const e = (code: string, nameId: string, nameEn: string, icon: string, color: string, parentCode?: string): DefaultCategory => ({
  code,
  kind: 'expense',
  nameId,
  nameEn,
  icon,
  color,
  ...(parentCode ? { parentCode } : {}),
});
const i = (code: string, nameId: string, nameEn: string, icon: string, color: string): DefaultCategory => ({
  code,
  kind: 'income',
  nameId,
  nameEn,
  icon,
  color,
});
const s = (code: string, nameId: string, nameEn: string, icon: string): DefaultCategory => ({
  code,
  kind: 'system',
  nameId,
  nameEn,
  icon,
  color: '#9E9E9E',
});

export const DEFAULT_CATEGORIES: readonly DefaultCategory[] = [
  e('makan_minum', 'Makan & Minum', 'Food & Drinks', 'utensils', '#E4572E'),
  e('makan_di_luar', 'Makan di luar', 'Eating out', 'utensils', '#E4572E', 'makan_minum'),
  e('kopi_jajan', 'Kopi & jajan', 'Coffee & snacks', 'coffee', '#E4572E', 'makan_minum'),
  e('belanja_dapur', 'Belanja dapur', 'Groceries', 'basket', '#E4572E', 'makan_minum'),
  e('transportasi', 'Transportasi', 'Transport', 'car', '#2E86AB'),
  e('ojol', 'Ojol', 'Ride-hailing', 'bike', '#2E86AB', 'transportasi'),
  e('bensin', 'Bensin', 'Fuel', 'fuel', '#2E86AB', 'transportasi'),
  e('parkir_tol', 'Parkir & tol', 'Parking & tolls', 'parking', '#2E86AB', 'transportasi'),
  e('transportasi_umum', 'Transportasi umum', 'Public transport', 'train', '#2E86AB', 'transportasi'),
  e('belanja', 'Belanja', 'Shopping', 'bag', '#A23B72'),
  e('belanja_online', 'Belanja online', 'Online shopping', 'cart', '#A23B72', 'belanja'),
  e('fashion', 'Fashion', 'Fashion', 'shirt', '#A23B72', 'belanja'),
  e('elektronik', 'Elektronik', 'Electronics', 'device', '#A23B72', 'belanja'),
  e('tagihan_utilitas', 'Tagihan & Utilitas', 'Bills & Utilities', 'receipt', '#F18F01'),
  e('listrik', 'Listrik', 'Electricity', 'bolt', '#F18F01', 'tagihan_utilitas'),
  e('air', 'Air', 'Water', 'droplet', '#F18F01', 'tagihan_utilitas'),
  e('internet', 'Internet', 'Internet', 'wifi', '#F18F01', 'tagihan_utilitas'),
  e('pulsa_data', 'Pulsa & paket data', 'Airtime & data', 'phone', '#F18F01', 'tagihan_utilitas'),
  e('tempat_tinggal', 'Tempat Tinggal', 'Housing', 'home', '#6A4C93'),
  e('kos_sewa', 'Kos atau sewa', 'Rent', 'key', '#6A4C93', 'tempat_tinggal'),
  e('cicilan_rumah', 'Cicilan rumah', 'Mortgage', 'home', '#6A4C93', 'tempat_tinggal'),
  e('kesehatan', 'Kesehatan', 'Health', 'heart', '#C73E1D'),
  e('pendidikan', 'Pendidikan', 'Education', 'book', '#3B8EA5'),
  e('hiburan_langganan', 'Hiburan & Langganan', 'Entertainment & Subscriptions', 'film', '#8338EC'),
  e('perawatan_diri', 'Perawatan Diri', 'Personal care', 'sparkles', '#FF006E'),
  e('keluarga', 'Keluarga', 'Family', 'users', '#FB5607'),
  e('sosial_traktiran', 'Sosial & Traktiran', 'Social & Treats', 'gift', '#FFBE0B'),
  e('donasi_zakat', 'Donasi & Zakat', 'Donations & Zakat', 'hand-heart', '#06A77D'),
  e('biaya_bank_admin', 'Biaya Bank & Admin', 'Bank & admin fees', 'bank', '#5C6B73'),
  e('pajak', 'Pajak', 'Taxes', 'landmark', '#5C6B73'),
  e('liburan', 'Liburan', 'Holidays', 'plane', '#118AB2'),
  e('hewan_peliharaan', 'Hewan Peliharaan', 'Pets', 'paw', '#8D6346'),
  e('lainnya', 'Lainnya', 'Other', 'dots', '#9E9E9E'),
  i('gaji', 'Gaji', 'Salary', 'briefcase', '#06A77D'),
  i('thr', 'THR', 'Holiday bonus (THR)', 'gift', '#06A77D'),
  i('bonus', 'Bonus', 'Bonus', 'star', '#06A77D'),
  i('usaha_freelance', 'Usaha & Freelance', 'Business & Freelance', 'store', '#06A77D'),
  i('hasil_investasi', 'Hasil Investasi', 'Investment returns', 'trending-up', '#06A77D'),
  i('hadiah', 'Hadiah', 'Gifts', 'gift', '#06A77D'),
  i('cashback_promo', 'Cashback & Promo', 'Cashback & Promos', 'percent', '#06A77D'),
  i('pemasukan_lainnya', 'Lainnya', 'Other income', 'dots', '#06A77D'),
  s('transfer_antar_akun', 'Transfer antar akun', 'Transfer between accounts', 'swap'),
  s('utang_piutang', 'Utang & Piutang', 'Debts & receivables', 'scale'),
  s('penyesuaian_saldo', 'Penyesuaian saldo', 'Balance adjustment', 'sliders'),
];

export function findDefaultCategory(code: string): DefaultCategory | undefined {
  return DEFAULT_CATEGORIES.find((c) => c.code === code);
}
