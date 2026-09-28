// Critical (F7 acceptance): circle balances equal the sum of open
// obligations, and simplification preserves every member's net, with every
// member's reclassification balancing. Property tests over random circles
// (seeded, so a failure is reproducible).
import { netsFromTransfers } from '@finly/domain';
import { describe, expect, it } from 'vitest';
import { isOutstanding, netsOf, pairDebts, replacementLines, simplificationPlan, stateHash, userIdOfKey, type BalanceObligation } from './logic.ts';

function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const STATUSES = ['open', 'open', 'open', 'disputed', 'marked_paid', 'confirmed', 'cancelled'];

function randomCircle(rand: () => number): BalanceObligation[] {
  const members = Array.from({ length: 2 + Math.floor(rand() * 7) }, (_, i) => `user:m${i}`);
  const guests = rand() < 0.5 ? ['guest:g0'] : [];
  const count = Math.floor(rand() * 25);
  const out: BalanceObligation[] = [];
  for (let i = 0; i < count; i++) {
    const debtorPool = [...members, ...guests];
    const debtor = debtorPool[Math.floor(rand() * debtorPool.length)] as string;
    let creditor = members[Math.floor(rand() * members.length)] as string;
    if (creditor === debtor) creditor = members.find((m) => m !== debtor) as string;
    out.push({
      id: `o${i}`,
      debtorKey: debtor,
      creditorKey: creditor,
      amountMinor: (1 + Math.floor(rand() * 500_000)) * 100,
      status: STATUSES[Math.floor(rand() * STATUSES.length)] as string,
      version: 1,
    });
  }
  return out;
}

describe('circle balances (property)', () => {
  it('nets equal the sum of outstanding obligations, sum to zero, and match who-owes-whom', () => {
    for (let seed = 1; seed <= 400; seed++) {
      const obligations = randomCircle(prng(seed));
      const nets = netsOf(obligations);
      const expected = new Map<string, number>();
      for (const o of obligations.filter(isOutstanding)) {
        expected.set(o.creditorKey, (expected.get(o.creditorKey) ?? 0) + o.amountMinor);
        expected.set(o.debtorKey, (expected.get(o.debtorKey) ?? 0) - o.amountMinor);
      }
      for (const [k, v] of expected) expect(nets.get(k) ?? 0).toBe(v);
      expect([...nets.values()].reduce((a, b) => a + b, 0)).toBe(0);
      const debts = pairDebts(obligations);
      const fromDebts = netsFromTransfers(debts.map((d) => ({ fromId: d.fromKey, toId: d.toKey, amountMinor: d.amountMinor })));
      expect(fromDebts).toEqual(nets);
      expect(debts.every((d) => d.amountMinor > 0 && d.obligationCount > 0)).toBe(true);
    }
  });

  it('simplification preserves every member’s net, applies only when it saves transfers, and each member’s reclassification balances', () => {
    for (let seed = 1; seed <= 400; seed++) {
      const eligible = randomCircle(prng(seed)).filter((o) => o.status === 'open' && o.debtorKey.startsWith('user:'));
      const plan = simplificationPlan(eligible);
      const before = netsFromTransfers(eligible.map((o) => ({ fromId: o.debtorKey, toId: o.creditorKey, amountMinor: o.amountMinor })));
      expect(netsFromTransfers(plan.after)).toEqual(before);
      expect(plan.improves).toBe(plan.after.length < plan.before.length);

      const toUsers = (list: { fromId: string; toId: string; amountMinor: number }[]) =>
        list.map((t) => ({ debtorUserId: userIdOfKey(t.fromId) as string, creditorUserId: userIdOfKey(t.toId) as string, amountMinor: t.amountMinor }));
      const replaced = toUsers(eligible.map((o) => ({ fromId: o.debtorKey, toId: o.creditorKey, amountMinor: o.amountMinor })));
      const lines = replacementLines(replaced, toUsers(plan.after), 'IDR', new Map());
      for (const userLines of lines.values()) {
        expect(userLines.reduce((a, l) => a + l.amountMinor, 0)).toBe(0);
        expect(userLines.length === 0 || userLines.length >= 2).toBe(true);
      }
    }
  });

  it('the state hash changes when any obligation changes', () => {
    const base = [
      { id: 'a', version: 1, amountMinor: 100 },
      { id: 'b', version: 1, amountMinor: 200 },
    ];
    expect(stateHash(base)).toBe(stateHash([...base].reverse()));
    expect(stateHash(base)).not.toBe(stateHash([base[0] as (typeof base)[number], { id: 'b', version: 2, amountMinor: 200 }]));
    expect(stateHash(base)).not.toBe(stateHash(base.slice(0, 1)));
  });
});
