// SYNTHETIC DEMO data: nothing here describes a real person, account or payment.
import { autoConfirmRules, captureCandidates } from '@finly/db';
import { rupiah } from '@finly/domain';
import { DEMO_FIXTURES, parseCapture, renderDemoText, toCandidateInput } from '@finly/parsers';
import { CaptureCandidateInput } from '@finly/validation';
import { and, eq } from 'drizzle-orm';

import { db } from '../core/db.ts';
import { findCategory } from '../core/ledger.ts';
import { ingestCandidates } from '../modules/captures/ingest.ts';
import { ensureDemoSources, registryForParsing } from '../modules/captures/lib.ts';
import { confirmCandidate, rememberMapping } from '../modules/review-inbox/service.ts';

export type TDemoAccount = { id: string; name: string | null };

type TDemoCapture = { fixture: string; clientId: string; hoursAgo: number; account: string; category: string; byRule: boolean };

const HOUR_MS = 3_600_000;
const RULE = { sourceCode: 'demo_bank', direction: 'out' as const, maxRupiah: 100_000 };

const CAPTURES: readonly TDemoCapture[] = [
  { fixture: 'bank_qris', clientId: '0199a000-0000-7000-8000-00000000c101', hoursAgo: 50, account: 'BCA', category: 'kopi_jajan', byRule: true },
  { fixture: 'wallet_qris_email', clientId: '0199a000-0000-7000-8000-00000000c102', hoursAgo: 28, account: 'GoPay', category: 'makan_di_luar', byRule: false },
];

const ensureRule = async (userId: string): Promise<string | null> => {
  const [existing] = await db
    .select({ id: autoConfirmRules.id })
    .from(autoConfirmRules)
    .where(and(eq(autoConfirmRules.userId, userId), eq(autoConfirmRules.sourceCode, RULE.sourceCode)))
    .limit(1);
  if (existing) return existing.id;
  const [created] = await db
    .insert(autoConfirmRules)
    .values({ userId, sourceCode: RULE.sourceCode, direction: RULE.direction, maxAmountMinor: rupiah(RULE.maxRupiah), enabled: true })
    .returning({ id: autoConfirmRules.id });
  return created?.id ?? null;
};

const pendingId = async (candidateId: string | null | undefined): Promise<string | null> => {
  if (!candidateId) return null;
  const [row] = await db.select({ status: captureCandidates.status }).from(captureCandidates).where(eq(captureCandidates.id, candidateId)).limit(1);
  return row?.status === 'pending' ? candidateId : null;
};

export const seedDemoCaptures = async (userId: string, accounts: readonly TDemoAccount[]): Promise<void> => {
  await ensureDemoSources(db);
  const registry = await registryForParsing();
  const ruleId = await ensureRule(userId);
  const bca = accounts.find((a): boolean => a.name === 'BCA');
  if (bca) await rememberMapping(db, userId, RULE.sourceCode, null, bca.id);
  for (const c of CAPTURES) {
    const account = accounts.find((a): boolean => a.name === c.account);
    const fixture = DEMO_FIXTURES.find((f): boolean => f.id === c.fixture);
    if (!account || !fixture) continue;
    const at = new Date(Date.now() - c.hoursAgo * HOUR_MS);
    const out = parseCapture({ text: renderDemoText(fixture.text, at), title: fixture.title, channel: fixture.channel, sourceCode: fixture.sourceCode, receivedAt: at.toISOString() }, registry);
    if (out.status !== 'parsed') continue;
    const input = CaptureCandidateInput.parse(toCandidateInput(out.parsed, { clientId: c.clientId, channel: fixture.channel, receivedAt: at.toISOString(), sourceCode: fixture.sourceCode }));
    const [result] = await ingestCandidates(userId, [input], { verified: true, autoConfirm: false });
    const id = await pendingId(result?.candidateId);
    if (!id) continue;
    const category = await findCategory(db, userId, { categoryCode: c.category });
    await confirmCandidate(userId, id, { accountId: account.id, categoryId: category.id }, c.byRule && ruleId ? { autoRuleId: ruleId } : {});
  }
};
