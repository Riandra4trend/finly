// Small display helpers for bills: status tones, dates, due dates.
import type { BillDetail, BillSummary, ObligationStatus } from '@finly/validation';

import { NOT_SET } from '@/lib/format';
import type { BadgeTone } from '@/ui';

export const OBLIGATION_TONE: Record<ObligationStatus, BadgeTone> = {
  open: 'negative',
  marked_paid: 'warning',
  confirmed: 'positive',
  disputed: 'info',
  forgiven: 'primary',
  cancelled: 'neutral',
};

export function billStatusKey(bill: Pick<BillSummary, 'status' | 'selfClaim'>): string {
  if (bill.status === 'draft') return bill.selfClaim ? 'status.claiming' : 'status.draft';
  return `status.${bill.status}`;
}

export function formatDate(iso: string, locale: string, withTime = false): string {
  const date = new Date(iso.length === 10 ? `${iso}T00:00:00+07:00` : iso);
  try {
    return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
      timeZone: 'Asia/Jakarta',
    }).format(date);
  } catch {
    return iso.slice(0, 10);
  }
}

/** YYYY-MM-DD in Asia/Jakarta, `days` from today. */
export function dueInDays(days: number): string {
  const now = new Date(Date.now() + 7 * 3_600_000 + days * 86_400_000);
  return now.toISOString().slice(0, 10);
}

export function participantName(bill: BillDetail, participantId: string | null | undefined): string {
  return bill.participants.find((p) => p.id === participantId)?.displayName ?? NOT_SET;
}

export function userName(bill: BillDetail, userId: string | null | undefined): string {
  if (!userId) return NOT_SET;
  if (bill.creatorId === userId) return bill.creator.displayName;
  return bill.participants.find((p) => p.userId === userId)?.displayName ?? NOT_SET;
}
