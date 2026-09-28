// DEMO fixtures (synthetic). Sign in with any of these phone numbers (or
// emails) and the dev OTP code DEV_OTP_CODE (default 123456). PIN: 123456.
import { rupiah } from '@finly/domain';

export const DEMO_PIN = '123456';

export interface DemoAccount {
  key: string;
  name: string;
  subtype: 'bank' | 'ewallet' | 'cash';
  registryCode: string | null;
  openingMinor: number;
}

export interface DemoUser {
  key: 'andi' | 'budi' | 'citra' | 'dewi';
  displayName: string;
  username: string;
  phone: string;
  email: string;
  accounts: DemoAccount[];
}

export const DEMO_USERS: readonly DemoUser[] = [
  {
    key: 'andi',
    displayName: 'Andi',
    username: 'andi',
    phone: '+6281100000001',
    email: 'andi@example.com',
    accounts: [
      { key: 'bca', name: 'BCA', subtype: 'bank', registryCode: 'bca', openingMinor: rupiah(5_000_000) },
      { key: 'gopay', name: 'GoPay', subtype: 'ewallet', registryCode: 'gopay', openingMinor: rupiah(500_000) },
      { key: 'cash', name: 'Tunai', subtype: 'cash', registryCode: null, openingMinor: rupiah(300_000) },
    ],
  },
  {
    key: 'budi',
    displayName: 'Budi',
    username: 'budi',
    phone: '+6281100000002',
    email: 'budi@example.com',
    accounts: [
      { key: 'bca', name: 'BCA', subtype: 'bank', registryCode: 'bca', openingMinor: rupiah(3_000_000) },
      { key: 'gopay', name: 'GoPay', subtype: 'ewallet', registryCode: 'gopay', openingMinor: rupiah(250_000) },
      { key: 'cash', name: 'Tunai', subtype: 'cash', registryCode: null, openingMinor: rupiah(200_000) },
    ],
  },
  {
    key: 'citra',
    displayName: 'Citra',
    username: 'citra',
    phone: '+6281100000003',
    email: 'citra@example.com',
    accounts: [
      { key: 'mandiri', name: 'Mandiri', subtype: 'bank', registryCode: 'mandiri', openingMinor: rupiah(4_000_000) },
      { key: 'dana', name: 'DANA', subtype: 'ewallet', registryCode: 'dana', openingMinor: rupiah(150_000) },
      { key: 'cash', name: 'Tunai', subtype: 'cash', registryCode: null, openingMinor: rupiah(100_000) },
    ],
  },
  {
    key: 'dewi',
    displayName: 'Dewi',
    username: 'dewi',
    phone: '+6281100000004',
    email: 'dewi@example.com',
    accounts: [
      { key: 'bri', name: 'BRI', subtype: 'bank', registryCode: 'bri', openingMinor: rupiah(2_000_000) },
      { key: 'cash', name: 'Tunai', subtype: 'cash', registryCode: null, openingMinor: rupiah(100_000) },
    ],
  },
];

/** DEMO circle: Andi (owner), Budi and Citra. Dewi is not a member and not a friend yet. */
export const DEMO_CIRCLE = { name: 'Nongkrong DEMO', emoji: '🍜', type: 'friends' as const, owner: 'andi', members: ['budi', 'citra'] };

/** DEMO payment methods (synthetic numbers), shared with the DEMO circle. */
export const DEMO_PAYMENT_METHODS = [
  { owner: 'andi', kind: 'bank_account' as const, registryCode: 'bca', label: 'BCA utama', holderName: 'ANDI DEMO', accountNumber: '1234567890' },
  { owner: 'budi', kind: 'ewallet' as const, registryCode: 'gopay', label: 'GoPay', holderName: 'BUDI DEMO', accountNumber: '081100000002' },
];
