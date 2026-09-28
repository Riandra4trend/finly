// Small display helpers for capture screens.
import type { CandidateView, ConfidenceLevel } from '@finly/validation';

import type { BadgeTone, IconName } from '@/ui';

export const CONFIDENCE_TONE: Record<ConfidenceLevel, BadgeTone> = { high: 'positive', medium: 'warning', low: 'negative' };

export const CHANNEL_ICON: Record<string, IconName> = {
  android_notification: 'notifications-outline',
  email: 'mail-outline',
  ios_share: 'share-outline',
  android_share: 'share-social-outline',
  web_upload: 'cloud-upload-outline',
  shortcut: 'flash-outline',
  import: 'document-text-outline',
  paste: 'clipboard-outline',
};

export function candidateIcon(c: Pick<CandidateView, 'txType' | 'direction'>): IconName {
  if (c.txType === 'transfer') return 'swap-horizontal';
  return c.direction === 'in' ? 'arrow-down-circle-outline' : 'arrow-up-circle-outline';
}

/** Signed amount for display: money out is negative, transfers are shown unsigned. */
export function signedAmount(c: Pick<CandidateView, 'txType' | 'direction' | 'amountMinor'>): number {
  if (c.txType === 'transfer') return c.amountMinor;
  return c.direction === 'in' ? c.amountMinor : -c.amountMinor;
}

/** What the card still needs before one-tap confirm works. */
export function missingForConfirm(c: CandidateView): 'account' | 'transferAccount' | null {
  if (!c.account) return 'account';
  if (c.txType === 'transfer' && !c.transferAccount) return 'transferAccount';
  return null;
}

export interface DaySection {
  day: string;
  data: CandidateView[];
}

/** Groups candidates (newest first) by the local day the server computed. */
export function groupByLocalDay(items: readonly CandidateView[], pick: (c: CandidateView) => string = (c) => c.localDay): DaySection[] {
  const sections: DaySection[] = [];
  for (const c of items) {
    const day = pick(c);
    const last = sections[sections.length - 1];
    if (last && last.day === day) last.data.push(c);
    else sections.push({ day, data: [c] });
  }
  return sections;
}
