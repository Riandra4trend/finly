// Money seed step: the global merchant directory used by predictCategory (a
// small curated list of well-known brands and their default category) and
// DEMO transactions for the DEMO users so Beranda and Transaksi have data.
// Idempotent: merchants upsert by normalized name; DEMO entries use fixed
// idempotency keys; the DEMO credit card is found by name.
import { categories, journalEntries, ledgerAccounts, merchants, users } from '@finly/db';
import { expenseEntry, incomeEntry, openingBalanceEntry, refundEntry, rupiah, transferEntry, type EntryDraft } from '@finly/domain';
import { and, eq, isNull } from 'drizzle-orm';
import { normalizeMerchant, resetMerchantDirectoryCache } from '../core/categorize.ts';
import { db } from '../core/db.ts';
import { postEntry } from '../core/ledger.ts';
import { defineSeed } from '../core/module.ts';

/** Brand -> default category code. Aliases are matched as whole words after normalizeMerchant. */
export const MERCHANT_DIRECTORY: readonly { name: string; aliases: string[]; category: string }[] = [
  { name: 'Indomaret', aliases: ['indomaret', 'indomaret point'], category: 'belanja_dapur' },
  { name: 'Alfamart', aliases: ['alfamart', 'alfamidi', 'alfa express'], category: 'belanja_dapur' },
  { name: 'Superindo', aliases: ['superindo', 'super indo'], category: 'belanja_dapur' },
  { name: 'Hypermart', aliases: ['hypermart'], category: 'belanja_dapur' },
  { name: 'Transmart', aliases: ['transmart'], category: 'belanja_dapur' },
  { name: 'Lotte Mart', aliases: ['lotte mart', 'lottemart'], category: 'belanja_dapur' },
  { name: 'Starbucks', aliases: ['starbucks'], category: 'kopi_jajan' },
  { name: 'Kopi Kenangan', aliases: ['kopi kenangan'], category: 'kopi_jajan' },
  { name: 'Janji Jiwa', aliases: ['janji jiwa', 'kopi janji jiwa'], category: 'kopi_jajan' },
  { name: 'Fore Coffee', aliases: ['fore coffee'], category: 'kopi_jajan' },
  { name: 'Point Coffee', aliases: ['point coffee'], category: 'kopi_jajan' },
  { name: 'Chatime', aliases: ['chatime'], category: 'kopi_jajan' },
  { name: "McDonald's", aliases: ['mcdonalds', 'mcdonald s', 'mcd'], category: 'makan_di_luar' },
  { name: 'KFC', aliases: ['kfc'], category: 'makan_di_luar' },
  { name: 'Burger King', aliases: ['burger king'], category: 'makan_di_luar' },
  { name: 'Pizza Hut', aliases: ['pizza hut'], category: 'makan_di_luar' },
  { name: 'HokBen', aliases: ['hokben', 'hoka hoka bento'], category: 'makan_di_luar' },
  { name: 'Solaria', aliases: ['solaria'], category: 'makan_di_luar' },
  { name: 'Richeese Factory', aliases: ['richeese factory', 'richeese'], category: 'makan_di_luar' },
  { name: 'GoFood', aliases: ['gofood', 'go food'], category: 'makan_di_luar' },
  { name: 'GrabFood', aliases: ['grabfood', 'grab food'], category: 'makan_di_luar' },
  { name: 'ShopeeFood', aliases: ['shopeefood', 'shopee food'], category: 'makan_di_luar' },
  { name: 'Gojek', aliases: ['gojek', 'goride', 'go ride', 'gocar', 'go car'], category: 'ojol' },
  { name: 'Grab', aliases: ['grab', 'grabbike', 'grabcar'], category: 'ojol' },
  { name: 'Maxim', aliases: ['maxim'], category: 'ojol' },
  { name: 'Pertamina', aliases: ['pertamina', 'spbu', 'pertamax', 'pertalite'], category: 'bensin' },
  { name: 'Shell', aliases: ['shell'], category: 'bensin' },
  { name: 'Parkir', aliases: ['parkir', 'secure parking'], category: 'parkir_tol' },
  { name: 'Jasa Marga', aliases: ['jasa marga', 'e toll', 'etoll'], category: 'parkir_tol' },
  { name: 'KAI', aliases: ['kai', 'kai access', 'kereta api indonesia'], category: 'transportasi_umum' },
  { name: 'KRL Commuter Line', aliases: ['krl', 'commuter line', 'kci'], category: 'transportasi_umum' },
  { name: 'MRT Jakarta', aliases: ['mrt', 'mrt jakarta'], category: 'transportasi_umum' },
  { name: 'Transjakarta', aliases: ['transjakarta'], category: 'transportasi_umum' },
  { name: 'Tokopedia', aliases: ['tokopedia'], category: 'belanja_online' },
  { name: 'Shopee', aliases: ['shopee'], category: 'belanja_online' },
  { name: 'Lazada', aliases: ['lazada'], category: 'belanja_online' },
  { name: 'Blibli', aliases: ['blibli'], category: 'belanja_online' },
  { name: 'PLN', aliases: ['pln', 'token listrik', 'listrik pln'], category: 'listrik' },
  { name: 'PDAM', aliases: ['pdam'], category: 'air' },
  { name: 'IndiHome', aliases: ['indihome'], category: 'internet' },
  { name: 'Biznet', aliases: ['biznet'], category: 'internet' },
  { name: 'First Media', aliases: ['first media'], category: 'internet' },
  { name: 'MyRepublic', aliases: ['myrepublic'], category: 'internet' },
  { name: 'Telkomsel', aliases: ['telkomsel'], category: 'pulsa_data' },
  { name: 'Indosat', aliases: ['indosat', 'im3'], category: 'pulsa_data' },
  { name: 'XL Axiata', aliases: ['xl axiata'], category: 'pulsa_data' },
  { name: 'Smartfren', aliases: ['smartfren'], category: 'pulsa_data' },
  { name: 'Netflix', aliases: ['netflix'], category: 'hiburan_langganan' },
  { name: 'Spotify', aliases: ['spotify'], category: 'hiburan_langganan' },
  { name: 'YouTube Premium', aliases: ['youtube premium'], category: 'hiburan_langganan' },
  { name: 'Disney+ Hotstar', aliases: ['disney hotstar', 'disney'], category: 'hiburan_langganan' },
  { name: 'Vidio', aliases: ['vidio'], category: 'hiburan_langganan' },
  { name: 'CGV', aliases: ['cgv'], category: 'hiburan_langganan' },
  { name: 'Cinema XXI', aliases: ['cinema xxi', 'xxi'], category: 'hiburan_langganan' },
  { name: 'BPJS Kesehatan', aliases: ['bpjs', 'bpjs kesehatan'], category: 'kesehatan' },
  { name: 'Kimia Farma', aliases: ['kimia farma'], category: 'kesehatan' },
  { name: 'Halodoc', aliases: ['halodoc'], category: 'kesehatan' },
  { name: 'Guardian', aliases: ['guardian'], category: 'perawatan_diri' },
  { name: 'Sociolla', aliases: ['sociolla'], category: 'perawatan_diri' },
  { name: 'Ruangguru', aliases: ['ruangguru'], category: 'pendidikan' },
  { name: 'Traveloka', aliases: ['traveloka'], category: 'liburan' },
  { name: 'tiket.com', aliases: ['tiket com'], category: 'liburan' },
  { name: 'Agoda', aliases: ['agoda'], category: 'liburan' },
  { name: 'Airbnb', aliases: ['airbnb'], category: 'liburan' },
  { name: 'BAZNAS', aliases: ['baznas'], category: 'donasi_zakat' },
  { name: 'Kitabisa', aliases: ['kitabisa'], category: 'donasi_zakat' },
];

async function seedMerchants(): Promise<void> {
  for (const m of MERCHANT_DIRECTORY) {
    await db
      .insert(merchants)
      .values({ name: m.name, normalized: normalizeMerchant(m.name), aliases: m.aliases, defaultCategoryCode: m.category })
      .onConflictDoUpdate({ target: merchants.normalized, set: { aliases: m.aliases, defaultCategoryCode: m.category } });
  }
  resetMerchantDirectoryCache();
}

const DAY = 86_400_000;

interface DemoTx {
  key: string;
  type: 'expense' | 'income' | 'transfer' | 'refund';
  account: string;
  to?: string;
  amount: number;
  daysAgo: number;
  category?: string;
  merchant?: string;
  description?: string;
  tags?: string[];
  refundOf?: string;
}

const DEMO_TRANSACTIONS: Record<string, DemoTx[]> = {
  andi: [
    { key: 'gaji', type: 'income', account: 'BCA', amount: 8_500_000, daysAgo: 26, category: 'gaji', description: 'Gaji DEMO' },
    { key: 'kopi1', type: 'expense', account: 'GoPay', amount: 28_000, daysAgo: 1, category: 'kopi_jajan', merchant: 'Kopi Kenangan', tags: ['kantor'] },
    { key: 'indomaret1', type: 'expense', account: 'BCA', amount: 125_000, daysAgo: 2, category: 'belanja_dapur', merchant: 'Indomaret' },
    { key: 'gojek1', type: 'expense', account: 'GoPay', amount: 32_000, daysAgo: 3, category: 'ojol', merchant: 'Gojek', tags: ['kantor'] },
    { key: 'topup1', type: 'transfer', account: 'BCA', to: 'GoPay', amount: 300_000, daysAgo: 4, description: 'Top up GoPay' },
    { key: 'pln1', type: 'expense', account: 'BCA', amount: 200_000, daysAgo: 5, category: 'listrik', merchant: 'PLN' },
    { key: 'makan1', type: 'expense', account: 'Tunai', amount: 45_000, daysAgo: 6, category: 'makan_di_luar', merchant: 'Warung Sate DEMO' },
    { key: 'starbucks1', type: 'expense', account: 'GoPay', amount: 55_000, daysAgo: 34, category: 'kopi_jajan', merchant: 'Starbucks' },
    { key: 'tokopedia1', type: 'expense', account: 'BCA', amount: 350_000, daysAgo: 38, category: 'belanja_online', merchant: 'Tokopedia' },
    { key: 'tokopedia1_refund', type: 'refund', account: 'BCA', amount: 100_000, daysAgo: 36, refundOf: 'tokopedia1' },
    { key: 'grab1', type: 'expense', account: 'GoPay', amount: 40_000, daysAgo: 41, category: 'ojol', merchant: 'Grab' },
    { key: 'indomaret0', type: 'expense', account: 'BCA', amount: 180_000, daysAgo: 44, category: 'belanja_dapur', merchant: 'Indomaret' },
  ],
  budi: [
    { key: 'kopi1', type: 'expense', account: 'GoPay', amount: 35_000, daysAgo: 1, category: 'kopi_jajan', merchant: 'Janji Jiwa' },
    { key: 'bensin1', type: 'expense', account: 'Tunai', amount: 100_000, daysAgo: 3, category: 'bensin', merchant: 'Pertamina' },
    { key: 'netflix1', type: 'expense', account: 'BCA', amount: 186_000, daysAgo: 8, category: 'hiburan_langganan', merchant: 'Netflix' },
    { key: 'netflix0', type: 'expense', account: 'BCA', amount: 186_000, daysAgo: 38, category: 'hiburan_langganan', merchant: 'Netflix' },
  ],
  citra: [
    { key: 'alfa1', type: 'expense', account: 'DANA', amount: 67_500, daysAgo: 2, category: 'belanja_dapur', merchant: 'Alfamart' },
    { key: 'kos1', type: 'expense', account: 'Mandiri', amount: 1_500_000, daysAgo: 7, category: 'kos_sewa', description: 'Bayar kos DEMO' },
    { key: 'kos0', type: 'expense', account: 'Mandiri', amount: 1_500_000, daysAgo: 37, category: 'kos_sewa', description: 'Bayar kos DEMO' },
  ],
};

async function seedDemoTransactions(): Promise<void> {
  const demoUsers = await db.select({ id: users.id, username: users.username }).from(users).where(eq(users.isDemo, true));
  const cats = await db.select({ id: categories.id, code: categories.code }).from(categories).where(isNull(categories.ownerUserId));
  const categoryId = (code: string) => cats.find((c) => c.code === code)?.id ?? null;
  const transferCategoryId = categoryId('transfer_antar_akun');
  const now = Date.now();

  for (const user of demoUsers) {
    const list = [...((user.username && DEMO_TRANSACTIONS[user.username]) || [])];
    if (list.length === 0) continue;
    const accounts = await db
      .select({ id: ledgerAccounts.id, name: ledgerAccounts.name })
      .from(ledgerAccounts)
      .where(and(eq(ledgerAccounts.ownerUserId, user.id), eq(ledgerAccounts.isSystem, false)));
    const accountId = (name: string) => accounts.find((a) => a.name === name)?.id;

    await db.transaction(async (tx) => {
      // Andi also has a DEMO credit card with an opening debt, a purchase on it and a repayment.
      if (user.username === 'andi' && !accountId('Kartu Kredit DEMO')) {
        const [card] = await tx
          .insert(ledgerAccounts)
          .values({ ownerUserId: user.id, type: 'liability', subtype: 'credit_card', name: 'Kartu Kredit DEMO', creditLimitMinor: rupiah(10_000_000), statementDay: 20, dueDay: 5, sortOrder: 10 })
          .returning({ id: ledgerAccounts.id, name: ledgerAccounts.name });
        if (card) {
          accounts.push(card);
          const opening = openingBalanceEntry({ userId: user.id, currency: 'IDR', occurredAt: new Date(now - 30 * DAY).toISOString(), accountId: card.id, balanceMinor: rupiah(1_200_000), isLiability: true });
          if (opening) await postEntry(tx, opening);
          list.push(
            { key: 'cc_purchase', type: 'expense', account: 'Kartu Kredit DEMO', amount: 450_000, daysAgo: 9, category: 'elektronik', merchant: 'Toko Elektronik DEMO' },
            { key: 'cc_repay', type: 'transfer', account: 'BCA', to: 'Kartu Kredit DEMO', amount: 1_200_000, daysAgo: 8, description: 'Bayar kartu kredit' },
          );
        }
      }

      const posted = new Map<string, string>();
      for (const t of list) {
        const from = accountId(t.account);
        if (!from) continue;
        const occurredAt = new Date(now - t.daysAgo * DAY - 3 * 3_600_000).toISOString();
        const key = `demo.money:${t.key}:${user.id}`;
        const base = { userId: user.id, currency: 'IDR', occurredAt, idempotencyKey: key, source: 'manual' as const, merchant: t.merchant ?? null };
        const description = t.description ?? t.merchant ?? 'DEMO';
        let draft: EntryDraft | null = null;
        if (t.type === 'expense') draft = expenseEntry({ ...base, description, accountId: from, amountMinor: rupiah(t.amount), category: { categoryCode: t.category ?? 'lainnya' } });
        else if (t.type === 'income') draft = incomeEntry({ ...base, description, accountId: from, amountMinor: rupiah(t.amount), category: { categoryCode: t.category ?? 'pemasukan_lainnya' } });
        else if (t.type === 'transfer') {
          const to = t.to ? accountId(t.to) : undefined;
          if (to) draft = transferEntry({ ...base, description, fromAccountId: from, toAccountId: to, amountMinor: rupiah(t.amount) });
        } else if (t.type === 'refund' && t.refundOf) {
          const original = posted.get(t.refundOf);
          const purchase = list.find((p) => p.key === t.refundOf);
          if (original && purchase) {
            draft = refundEntry({
              ...base,
              merchant: purchase.merchant ?? null,
              description: `Refund: ${purchase.merchant ?? purchase.description ?? 'DEMO'}`,
              accountId: from,
              amountMinor: rupiah(t.amount),
              category: { categoryCode: purchase.category ?? 'lainnya' },
              refundOfEntryId: original,
            });
          }
        }
        if (!draft) continue;
        const result = await postEntry(tx, draft);
        posted.set(t.key, result.entryId);
        if (result.created) {
          await tx
            .update(journalEntries)
            .set({ tags: t.tags ?? [], ...(t.type === 'transfer' ? { categoryId: transferCategoryId } : {}) })
            .where(eq(journalEntries.id, result.entryId));
        }
      }
    });
  }
}

export default defineSeed({
  name: 'money',
  async run() {
    await seedMerchants();
    await seedDemoTransactions();
  },
});
