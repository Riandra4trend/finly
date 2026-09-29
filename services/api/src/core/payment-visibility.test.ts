// Critical: payment-method visibility (F6, per-circle sharing only).
import { circleMembers, circles, paymentMethodCircleShares, paymentMethods } from '@finly/db';
import { newId } from '@finly/domain';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp, type TestUser } from '../test/helpers.ts';
import { encryptAccountNumber } from './crypto.ts';
import { canRevealPaymentMethod, revealPaymentMethod, visiblePaymentMethods } from './payment-visibility.ts';

let t: TestApp;
let andi: TestUser;
let budi: TestUser;
let dewi: TestUser;
let circleId: string;
let otherCircleId: string;
let sharedMethod: string;
let privateMethod: string;

beforeAll(async () => {
  t = await createTestApp();
  andi = await t.createUser({ displayName: 'Andi' });
  budi = await t.createUser({ displayName: 'Budi' });
  dewi = await t.createUser({ displayName: 'Dewi' });
  const db = t.database.db;
  circleId = newId();
  otherCircleId = newId();
  await db.insert(circles).values([
    { id: circleId, name: 'DEMO', ownerId: andi.id },
    { id: otherCircleId, name: 'DEMO 2', ownerId: andi.id },
  ]);
  await db.insert(circleMembers).values([
    { circleId, userId: andi.id, role: 'owner' },
    { circleId, userId: budi.id },
    { circleId: otherCircleId, userId: andi.id, role: 'owner' },
    { circleId: otherCircleId, userId: dewi.id },
  ]);
  sharedMethod = newId();
  privateMethod = newId();
  await db.insert(paymentMethods).values([
    { id: sharedMethod, ownerUserId: andi.id, kind: 'bank_account', holderName: 'Andi Demo', accountNumberEnc: encryptAccountNumber(sharedMethod, '1234567890'), accountLast4: '7890' },
    { id: privateMethod, ownerUserId: andi.id, kind: 'bank_account', holderName: 'Andi Demo', accountNumberEnc: encryptAccountNumber(privateMethod, '5555000011'), accountLast4: '0011' },
  ]);
  await db.insert(paymentMethodCircleShares).values({ paymentMethodId: sharedMethod, circleId, sharedBy: andi.id });
});
afterAll(async () => {
  await t.close();
});

describe('payment-method visibility', () => {
  it('shows the owner everything and circle members only what is shared with their circle, masked', async () => {
    expect((await visiblePaymentMethods(andi.id, andi.id)).map((m) => m.id).sort()).toEqual([sharedMethod, privateMethod].sort());
    const forBudi = await visiblePaymentMethods(budi.id, andi.id);
    expect(forBudi.map((m) => m.id)).toEqual([sharedMethod]);
    expect(forBudi[0]).toMatchObject({ masked: 'Rekening •••• 7890', holderName: 'A. D.', last4: '7890' });
    expect(JSON.stringify(forBudi)).not.toContain('1234567890');
    // Dewi shares a circle with Andi, but the method is not shared there.
    expect(await visiblePaymentMethods(dewi.id, andi.id)).toEqual([]);
    expect(await visiblePaymentMethods(budi.id, andi.id, { circleId: otherCircleId })).toEqual([]);
  });

  it('reveals the full number only to authorized viewers and hides existence from others', async () => {
    expect((await revealPaymentMethod(budi.id, sharedMethod, 'test')).accountNumber).toBe('1234567890');
    await expect(revealPaymentMethod(budi.id, privateMethod)).rejects.toMatchObject({ status: 404, code: 'payment_method_not_found' });
    await expect(revealPaymentMethod(dewi.id, sharedMethod)).rejects.toMatchObject({ status: 404 });
    expect(await canRevealPaymentMethod(andi.id, privateMethod)).toBe(true);
  });

  it('applies revocation and leaving the circle immediately', async () => {
    const db = t.database.db;
    await db.update(circleMembers).set({ status: 'left' }).where(and(eq(circleMembers.circleId, circleId), eq(circleMembers.userId, budi.id)));
    expect(await canRevealPaymentMethod(budi.id, sharedMethod)).toBe(false);
    await db.update(circleMembers).set({ status: 'active' }).where(and(eq(circleMembers.circleId, circleId), eq(circleMembers.userId, budi.id)));
    expect(await canRevealPaymentMethod(budi.id, sharedMethod)).toBe(true);
    await db.update(paymentMethodCircleShares).set({ revokedAt: new Date() }).where(eq(paymentMethodCircleShares.paymentMethodId, sharedMethod));
    expect(await visiblePaymentMethods(budi.id, andi.id)).toEqual([]);
    expect(await canRevealPaymentMethod(budi.id, sharedMethod)).toBe(false);
  });
});
