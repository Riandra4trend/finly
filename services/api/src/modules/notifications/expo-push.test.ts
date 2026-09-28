// Push previews never carry account or phone numbers (F2 push privacy).
import { describe, expect, it } from 'vitest';
import { pushData, sanitizePushText } from './expo-push.ts';

describe('push preview sanitizing', () => {
  it('masks account and phone numbers but keeps rupiah bill amounts', () => {
    expect(sanitizePushText('Transfer ke BCA 1234567890 a.n. DEMO')).toBe('Transfer ke BCA •••• a.n. DEMO');
    expect(sanitizePushText('Hubungi 0812-3456-7890')).toBe('Hubungi ••••');
    expect(sanitizePushText('Rekening 1234 5678 90')).toBe('Rekening ••••');
    expect(sanitizePushText('Andi menagih Rp 1.250.000 untuk Makan DEMO')).toBe('Andi menagih Rp 1.250.000 untuk Makan DEMO');
    expect(sanitizePushText('3 orang belum bayar')).toBe('3 orang belum bayar');
  });

  it('sends only routes and ids as data', () => {
    expect(pushData({ route: '/bills/1', billId: 'abc', accountNumber: '1234567890', amountMinor: 100 })).toEqual({ route: '/bills/1', billId: 'abc' });
  });
});
