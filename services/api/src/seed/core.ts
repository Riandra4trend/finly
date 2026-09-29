// Core seed step: reference data (categories, registry, capture sources) and
// the DEMO users, accounts with opening balances, friendships, circle and
// payment methods. Idempotent: skips DEMO users that already exist.
import {
  circleMembers,
  circles,
  friendshipPairKey,
  friendships,
  ledgerAccounts,
  paymentMethodCircleShares,
  paymentMethods,
  pinCredentials,
  registryEntries,
  seedReferenceData,
  users,
} from '@finly/db';
import { newId, openingBalanceEntry } from '@finly/domain';
import { DEFAULT_CIRCLE_SETTINGS } from '@finly/validation';
import { eq } from 'drizzle-orm';
import { blindIndex, encryptAccountNumber, hashPin } from '../core/crypto.ts';
import { db } from '../core/db.ts';
import { postEntry } from '../core/ledger.ts';
import { defineSeed } from '../core/module.ts';
import { DEMO_CIRCLE, DEMO_PAYMENT_METHODS, DEMO_PIN, DEMO_USERS } from './demo-data.ts';

export default defineSeed({
  name: 'core',
  async run() {
    await seedReferenceData(db);
    const [first] = await db.select({ id: users.id }).from(users).where(eq(users.phone, DEMO_USERS[0]?.phone ?? '')).limit(1);
    if (first) return;

    const registry = new Map((await db.select({ id: registryEntries.id, code: registryEntries.code }).from(registryEntries)).map((r) => [r.code, r.id]));
    const pinHash = await hashPin(DEMO_PIN);
    const ids = new Map<string, string>();
    const openedAt = new Date(Date.now() - 30 * 86_400_000).toISOString();

    await db.transaction(async (tx) => {
      for (const u of DEMO_USERS) {
        const [row] = await tx
          .insert(users)
          .values({
            displayName: u.displayName,
            username: u.username,
            phone: u.phone,
            phoneBlindIndex: blindIndex(u.phone, 'phone'),
            email: u.email,
            onboardingCompleted: true,
            isDemo: true,
          })
          .returning({ id: users.id });
        if (!row) throw new Error('demo user insert failed');
        ids.set(u.key, row.id);
        await tx.insert(pinCredentials).values({ userId: row.id, pinHash });
        for (const [i, a] of u.accounts.entries()) {
          const [acct] = await tx
            .insert(ledgerAccounts)
            .values({
              ownerUserId: row.id,
              type: 'asset',
              subtype: a.subtype,
              name: a.name,
              registryEntryId: a.registryCode ? (registry.get(a.registryCode) ?? null) : null,
              sortOrder: i,
            })
            .returning({ id: ledgerAccounts.id });
          if (!acct) throw new Error('demo account insert failed');
          const entry = openingBalanceEntry({ userId: row.id, currency: 'IDR', occurredAt: openedAt, accountId: acct.id, balanceMinor: a.openingMinor, isLiability: false });
          if (entry) await postEntry(tx, entry);
        }
      }

      const id = (key: string): string => {
        const value = ids.get(key);
        if (!value) throw new Error(`unknown demo user ${key}`);
        return value;
      };
      for (const [a, b] of [
        ['andi', 'budi'],
        ['andi', 'citra'],
        ['budi', 'citra'],
      ] as const) {
        await tx.insert(friendships).values({ requesterId: id(a), addresseeId: id(b), pairKey: friendshipPairKey(id(a), id(b)), status: 'accepted', respondedAt: new Date() });
      }

      const circleId = newId();
      await tx.insert(circles).values({
        id: circleId,
        name: DEMO_CIRCLE.name,
        emoji: DEMO_CIRCLE.emoji,
        type: DEMO_CIRCLE.type,
        ownerId: id(DEMO_CIRCLE.owner),
        settings: DEFAULT_CIRCLE_SETTINGS,
        isDemo: true,
      });
      await tx.insert(circleMembers).values([
        { circleId, userId: id(DEMO_CIRCLE.owner), role: 'owner', status: 'active', joinedAt: new Date() },
        ...DEMO_CIRCLE.members.map((m) => ({ circleId, userId: id(m), role: 'member' as const, status: 'active' as const, joinedAt: new Date(), invitedBy: id(DEMO_CIRCLE.owner) })),
      ]);

      for (const pm of DEMO_PAYMENT_METHODS) {
        const pmId = newId();
        await tx.insert(paymentMethods).values({
          id: pmId,
          ownerUserId: id(pm.owner),
          kind: pm.kind,
          registryEntryId: registry.get(pm.registryCode) ?? null,
          label: pm.label,
          holderName: pm.holderName,
          accountNumberEnc: encryptAccountNumber(pmId, pm.accountNumber),
          accountNumberBlindIndex: blindIndex(pm.accountNumber, 'account_number'),
          accountLast4: pm.accountNumber.slice(-4),
        });
        await tx.insert(paymentMethodCircleShares).values({ paymentMethodId: pmId, circleId, isDefault: true, sharedBy: id(pm.owner) });
      }
    });
  },
});
