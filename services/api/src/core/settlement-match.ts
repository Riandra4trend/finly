// Settlement match (F1 item 7, F4 auto-match banner), implemented by the
// settlement stream: an incoming credit whose counterparty name fuzzy-matches a
// debtor and whose amount equals an open obligation where the user is the
// creditor yields "Sepertinya Budi sudah transfer Rp 44.275 ke BCA kamu.
// Konfirmasi?". Capture-core calls it for every incoming ("in") candidate and
// stores the result as the candidate's suggestion
// { type: 'settlement_match', obligationId, debtorUserId, confidence }.
import { billParticipants, obligations, paymentMethods, users } from '@finly/db';
import { bestNameSimilarity } from '@finly/domain';
import { and, eq, inArray, isNull, lte } from 'drizzle-orm';
import { db } from './db.ts';

export interface IncomingCredit {
  amountMinor: number;
  currency: string;
  occurredAt: string;
  counterpartyName?: string | null;
  captureCandidateId?: string | null;
}

export interface SettlementMatch {
  obligationId: string;
  debtorUserId: string | null;
  /** 0..1 */
  confidence: number;
}

/** Name similarity needed to suggest a match. */
export const SETTLEMENT_MATCH_THRESHOLD = 0.6;

/** Credits may be captured a little before the obligation row's timestamp (clock skew). */
const CLOCK_SKEW_MS = 10 * 60_000;

export async function suggestSettlementMatch(userId: string, credit: IncomingCredit): Promise<SettlementMatch | null> {
  if (!Number.isSafeInteger(credit.amountMinor) || credit.amountMinor <= 0) return null;
  const occurredAt = new Date(credit.occurredAt);
  if (Number.isNaN(occurredAt.getTime())) return null;
  const candidates = await db
    .select()
    .from(obligations)
    .where(
      and(
        eq(obligations.creditorUserId, userId),
        eq(obligations.amountMinor, credit.amountMinor),
        eq(obligations.currency, credit.currency),
        inArray(obligations.status, ['open', 'marked_paid']),
        lte(obligations.createdAt, new Date(occurredAt.getTime() + CLOCK_SKEW_MS)),
      ),
    );
  if (candidates.length === 0) return null;

  const name = credit.counterpartyName?.trim() ?? '';
  let best: SettlementMatch | null = null;
  for (const ob of candidates) {
    const names: (string | null)[] = [];
    if (ob.debtorUserId) {
      const [u] = await db.select({ displayName: users.displayName, username: users.username }).from(users).where(eq(users.id, ob.debtorUserId)).limit(1);
      names.push(u?.displayName ?? null, u?.username ?? null);
      // Bank notifications show the sender's account holder name.
      const holders = await db
        .select({ holderName: paymentMethods.holderName })
        .from(paymentMethods)
        .where(and(eq(paymentMethods.ownerUserId, ob.debtorUserId), isNull(paymentMethods.archivedAt)));
      names.push(...holders.map((h) => h.holderName));
    } else if (ob.debtorParticipantId) {
      const [p] = await db.select({ guestName: billParticipants.guestName }).from(billParticipants).where(eq(billParticipants.id, ob.debtorParticipantId)).limit(1);
      names.push(p?.guestName ?? null);
    }
    // Without a name, a single candidate with the exact amount is a weak suggestion.
    const confidence = name ? bestNameSimilarity(name, names) : candidates.length === 1 ? 0.5 : 0;
    if (confidence >= (name ? SETTLEMENT_MATCH_THRESHOLD : 0.5) && (!best || confidence > best.confidence)) {
      best = { obligationId: ob.id, debtorUserId: ob.debtorUserId, confidence };
    }
  }
  return best;
}
