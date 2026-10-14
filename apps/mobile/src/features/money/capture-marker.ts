import type { TransactionView } from '@finly/validation';

export const CAPTURE_CHANNEL = {
  NOTIFICATION: 'notification',
  EMAIL: 'email',
} as const;

export type TCaptureChannel = (typeof CAPTURE_CHANNEL)[keyof typeof CAPTURE_CHANNEL];

/** Where a captured entry came from, and whether an auto-confirm rule recorded it without a review. */
export type TCaptureMarker = { channel: TCaptureChannel; automatic: boolean };

const BY_SOURCE: Readonly<Record<string, TCaptureChannel>> = {
  android_notification: CAPTURE_CHANNEL.NOTIFICATION,
  email: CAPTURE_CHANNEL.EMAIL,
};

export const CAPTURE_SOURCES: readonly string[] = Object.keys(BY_SOURCE);

export const captureChannelOf = (source: string): TCaptureChannel | null => BY_SOURCE[source] ?? null;

export const captureMarkerOf = (tx: Pick<TransactionView, 'source' | 'autoConfirmed'>): TCaptureMarker | null => {
  const channel = captureChannelOf(tx.source);
  return channel ? { channel, automatic: tx.autoConfirmed } : null;
};
