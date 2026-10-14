export const ROUTES = {
  BERANDA: '/beranda',
  DOMPET: '/dompet',
  AKTIVITAS: '/aktivitas',
  LAPORAN: '/laporan',
  TRANSAKSI: '/transaksi',
  PATUNGAN: '/patungan',
  CIRCLE: '/circle',
  AKUN: '/akun',
  REVIEW: '/review',
  NOTIFICATIONS: '/notifications',
  ACCOUNTS: '/accounts',
  NEW_ACCOUNT: '/accounts/new',
  NEW_TRANSACTION: '/transactions/new',
  NEW_BILL: '/bills/new',
  IMPORTS: '/imports',
  CAPTURE_SETUP: '/capture/setup',
  CAPTURE_ANDROID: '/capture/setup/android',
  CAPTURE_EMAIL: '/capture/setup/email',
} as const;

export const TRANSACTION_TYPE = {
  EXPENSE: 'expense',
  INCOME: 'income',
  TRANSFER: 'transfer',
} as const;

export type TTransactionType = (typeof TRANSACTION_TYPE)[keyof typeof TRANSACTION_TYPE];

export const transactionRoute = (id: string): `/transactions/${string}` => `/transactions/${id}`;

export const accountRoute = (id: string): `/accounts/${string}` => `/accounts/${id}`;

export const newTransactionRoute = (type: TTransactionType): `/transactions/new?type=${string}` => `/transactions/new?type=${type}`;
