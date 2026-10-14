// Payment location (annotation): stored rounded, edited in place without a
// new version, carried to the new version when an edit supersedes the
// transaction, removable, validated; plus the account purpose label and the
// week change of net worth on the Beranda summary.
import { newId } from '@finly/domain';
import type { AccountView, CategoryView, MoneySummary, TransactionDetail } from '@finly/validation';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createTestApp, type TestApp, type TestUser } from '../../test/helpers.ts';

let t: TestApp;
let andi: TestUser;
let bca: AccountView;
const cat: Record<string, string> = {};
const RP = 100;
const DAY_MS = 86_400_000;

const call = async <T>(method: 'GET' | 'POST' | 'PATCH', url: string, payload?: object, expected?: number): Promise<{ status: number; body: T }> => {
  const res = await t.app.inject({ method, url, headers: andi.headers, ...(payload ? { payload } : {}) });
  if (expected !== undefined) expect(res.statusCode, res.body).toBe(expected);
  return { status: res.statusCode, body: res.json() as T };
};

const create = async (body: Record<string, unknown>, expected = 201): Promise<{ status: number; body: TransactionDetail }> =>
  call<TransactionDetail>('POST', '/v1/transactions', { id: newId(), type: 'expense', accountId: bca.id, categoryId: cat.makan_di_luar, amountMinor: 50_000 * RP, occurredAt: new Date().toISOString(), ...body }, expected);

beforeAll(async () => {
  t = await createTestApp();
  andi = await t.createUser({ displayName: 'Andi' });
  for (const c of (await call<{ items: CategoryView[] }>('GET', '/v1/categories')).body.items) cat[c.code] = c.id;
  const openingBalanceAt = new Date(Date.now() - 10 * DAY_MS).toISOString();
  bca = (await call<AccountView>('POST', '/v1/accounts', { subtype: 'bank', name: 'BCA', purpose: 'Rekening Utama', openingBalanceMinor: 1_000_000 * RP, openingBalanceAt }, 201)).body;
});

afterAll(async () => {
  await t.close();
});

describe('payment location', () => {
  it('stores a device location rounded to 6 decimals and a hand-typed place without coordinates', async () => {
    const device = await create({ location: { latitude: -6.19501234, longitude: 106.82270049, name: 'Gedung DEMO', source: 'device' } });
    expect(device.body.location).toEqual({ latitude: -6.195012, longitude: 106.8227, name: 'Gedung DEMO', address: null, source: 'device' });
    const typed = await create({ location: { name: 'Warung Bu Sri DEMO', address: 'Jl. Contoh No. 1', source: 'manual' } });
    expect(typed.body.location).toEqual({ latitude: null, longitude: null, name: 'Warung Bu Sri DEMO', address: 'Jl. Contoh No. 1', source: 'manual' });
    const none = await create({});
    expect(none.body.location).toBeNull();
  });

  it('edits the location in place, keeps it when an edit supersedes the transaction, and removes it with null', async () => {
    const tx = (await create({ location: { latitude: -6.2, longitude: 106.8, source: 'device' } })).body;
    const renamed = (await call<TransactionDetail>('PATCH', `/v1/transactions/${tx.id}`, { location: { latitude: -6.2, longitude: 106.8, name: 'Kantor DEMO', source: 'manual' } }, 200)).body;
    expect(renamed.id, 'an annotation edit keeps the version').toBe(tx.id);
    expect(renamed.location?.name).toBe('Kantor DEMO');

    const repriced = (await call<TransactionDetail>('PATCH', `/v1/transactions/${tx.id}`, { amountMinor: 65_000 * RP }, 200)).body;
    expect(repriced.id, 'a money edit posts a new version').not.toBe(tx.id);
    expect(repriced.location).toEqual({ latitude: -6.2, longitude: 106.8, name: 'Kantor DEMO', address: null, source: 'manual' });

    const cleared = (await call<TransactionDetail>('PATCH', `/v1/transactions/${repriced.id}`, { location: null }, 200)).body;
    expect(cleared.location).toBeNull();
    const list = (await call<{ items: TransactionDetail[] }>('GET', '/v1/transactions?limit=100')).body;
    expect(list.items.find((x): boolean => x.id === repriced.id)?.location).toBeNull();
  });

  it('refuses half a coordinate pair, an empty place and coordinates off the globe', async () => {
    await create({ location: { latitude: -6.2, source: 'manual', name: 'X' } }, 400);
    await create({ location: { name: ' ', source: 'manual' } }, 400);
    await create({ location: { latitude: 120, longitude: 10, source: 'device' } }, 400);
  });
});

describe('account purpose and week change', () => {
  it('keeps, changes and clears the purpose label', async () => {
    expect(bca.purpose).toBe('Rekening Utama');
    const changed = (await call<AccountView>('PATCH', `/v1/accounts/${bca.id}`, { purpose: 'Tabungan' }, 200)).body;
    expect(changed.purpose).toBe('Tabungan');
    const cleared = (await call<AccountView>('PATCH', `/v1/accounts/${bca.id}`, { purpose: '' }, 200)).body;
    expect(cleared.purpose).toBeNull();
  });

  it('reports the net worth change over the last 7 days', async () => {
    const other = await t.createUser({ displayName: 'Citra' });
    const as = async <T>(method: 'GET' | 'POST', url: string, payload?: object): Promise<T> =>
      (await t.app.inject({ method, url, headers: other.headers, ...(payload ? { payload } : {}) })).json() as T;
    const account = await as<AccountView>('POST', '/v1/accounts', { subtype: 'cash', name: 'Tunai', openingBalanceMinor: 1_000_000 * RP, openingBalanceAt: new Date(Date.now() - 10 * DAY_MS).toISOString() });
    const post = (type: string, amount: number, daysAgo: number, categoryId: string | undefined): Promise<unknown> =>
      as('POST', '/v1/transactions', { id: newId(), type, accountId: account.id, categoryId, amountMinor: amount * RP, occurredAt: new Date(Date.now() - daysAgo * DAY_MS).toISOString() });
    await post('expense', 50_000, 0, cat.makan_di_luar);
    await post('income', 200_000, 3, cat.gaji);
    await post('expense', 30_000, 9, cat.kopi_jajan);
    const summary = await as<MoneySummary>('GET', '/v1/money/summary');
    expect(summary.netWorthMinor).toBe(1_120_000 * RP);
    expect(summary.weekChangeMinor, 'income 3 days ago minus spending today; day 9 is older').toBe(150_000 * RP);
  });
});
