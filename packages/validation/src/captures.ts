import { z } from 'zod';
import { AmountMinor, Currency, Id, IsoDateTime, PositiveAmountMinor } from './common.ts';

/** Where a capture came from (F1 channels; ADR-064). */
export const CaptureChannel = z.enum([
  'android_notification',
  'email',
  'ios_share',
  'android_share',
  'web_upload',
  'shortcut',
  'import',
  'paste',
]);
export type CaptureChannel = z.infer<typeof CaptureChannel>;

/** Money out of ("out") or into ("in") the user's account. */
export const Direction = z.enum(['out', 'in']);
export type Direction = z.infer<typeof Direction>;

export const CaptureChannelType = z.enum([
  'transfer',
  'qris',
  'virtual_account',
  'debit_card',
  'ewallet',
  'topup',
  'bill_payment',
  'fee',
  'other',
]);
export type CaptureChannelType = z.infer<typeof CaptureChannelType>;

export const CaptureCandidateStatus = z.enum(['pending', 'confirmed', 'ignored', 'merged']);
export type CaptureCandidateStatus = z.infer<typeof CaptureCandidateStatus>;

const Confidence = z.number().min(0).max(1);

/**
 * One normalized capture candidate (F1 item 5), produced on the device (Android
 * listener, share, paste) or by the server (email, import, OCR). Every field is
 * untrusted: the server re-validates and recomputes the dedupe fingerprint.
 */
export const CaptureCandidateInput = z.object({
  /** Client-generated id; resending the same clientId is idempotent. */
  clientId: Id,
  channel: CaptureChannel,
  /** Source registry code (for example "bca", "gopay"), when known. */
  sourceCode: z.string().trim().max(40).nullish(),
  /** Android package that posted the notification (must be on the verified allowlist). */
  sourcePackage: z.string().trim().max(120).nullish(),
  receivedAt: IsoDateTime,
  direction: Direction,
  amountMinor: PositiveAmountMinor,
  currency: Currency.default('IDR'),
  /** When money moved, if the text says so; defaults to receivedAt. */
  occurredAt: IsoDateTime.nullish(),
  /** For example the last 4 digits of the account or card. */
  accountHint: z.string().trim().max(32).nullish(),
  counterpartyName: z.string().trim().max(120).nullish(),
  merchant: z.string().trim().max(120).nullish(),
  channelType: CaptureChannelType.nullish(),
  reference: z.string().trim().max(64).nullish(),
  balanceAfterMinor: AmountMinor.nullish(),
  feeMinor: AmountMinor.refine((v) => v >= 0, 'amount_must_not_be_negative').nullish(),
  /** Per-field confidence 0..1, for example { amount: 0.99, direction: 0.9 }. */
  confidence: z.record(z.string().max(40), Confidence).optional(),
  parserId: z.string().trim().max(80).nullish(),
  parserVersion: z.string().trim().max(40).nullish(),
  /** Raw text, only where the channel needs server-side review; stored encrypted with retention. */
  rawText: z.string().max(4000).nullish(),
});
export type CaptureCandidateInput = z.infer<typeof CaptureCandidateInput>;
export type CaptureCandidateInputRaw = z.input<typeof CaptureCandidateInput>;

/** POST /v1/captures:batch */
export const CaptureBatchInput = z.object({
  candidates: z.array(CaptureCandidateInput).min(1).max(100),
});
export type CaptureBatchInput = z.infer<typeof CaptureBatchInput>;

export const CaptureBatchResultItem = z.object({
  clientId: Id,
  candidateId: Id.nullable(),
  status: z.enum(['created', 'merged', 'duplicate', 'rejected']),
  dedupeGroupId: Id.nullable().optional(),
  reason: z.string().optional(),
});
export const CaptureBatchResult = z.object({ results: z.array(CaptureBatchResultItem) });
export type CaptureBatchResult = z.infer<typeof CaptureBatchResult>;
