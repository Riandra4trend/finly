// STUB (foundation). The settlement stream replaces the body with F1 item 7
// "Settlement match": an incoming credit whose counterparty name fuzzy-matches
// a debtor and whose amount equals an open obligation where the user is the
// creditor yields "Tandai sudah diterima?". Capture-core calls it for every
// incoming ("in") candidate.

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

export async function suggestSettlementMatch(_userId: string, _credit: IncomingCredit): Promise<SettlementMatch | null> {
  return null;
}
