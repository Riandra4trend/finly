import { z } from 'zod';

/** User-facing ledger account subtypes (F10, ADR-009). */
export const AccountSubtype = z.enum(['bank', 'ewallet', 'cash', 'credit_card', 'paylater', 'emoney_card', 'investment', 'loan']);
export type AccountSubtype = z.infer<typeof AccountSubtype>;

export const LIABILITY_SUBTYPES: ReadonlySet<AccountSubtype> = new Set(['credit_card', 'paylater', 'loan']);

/** Every ledger account subtype, including the ones posting code creates. */
export const LedgerSubtype = z.enum([
  'bank',
  'ewallet',
  'cash',
  'credit_card',
  'paylater',
  'emoney_card',
  'investment',
  'loan',
  'receivable',
  'payable',
  'category',
  'opening_balance',
]);
export type LedgerSubtype = z.infer<typeof LedgerSubtype>;

export const LedgerType = z.enum(['asset', 'liability', 'income', 'expense', 'equity']);
export type LedgerType = z.infer<typeof LedgerType>;

/** Payment method kinds in the MVP (flip_request_link is out of scope). */
export const PaymentMethodKind = z.enum(['bank_account', 'ewallet', 'qris_image']);
export type PaymentMethodKind = z.infer<typeof PaymentMethodKind>;

export const RegistryKind = z.enum(['bank', 'ewallet']);
export type RegistryKind = z.infer<typeof RegistryKind>;
