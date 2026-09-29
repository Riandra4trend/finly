// Bank and e-wallet registry, payment methods and per-circle sharing (F5 registry, F6; ADR-036, ADR-040).
// MVP: sharing is per circle only; no per-friend or per-bill grants, no Flip handoff.
import type { PaymentMethodKind, RegistryKind } from '@finly/validation';
import { sql } from 'drizzle-orm';
import { boolean, index, integer, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { circles } from './circles.ts';
import { createdAt, pk, ts, updatedAt, version } from './_columns.ts';
import { users } from './identity.ts';

/**
 * Banks and e-wallets for pickers and validation. Names and aliases only; BI,
 * BIC and Flip codes stay NULL until verified row by row (fact bank-codes-source).
 */
export const registryEntries = pgTable(
  'registry_entries',
  {
    id: pk(),
    /** Internal slug, for example "bca", "gopay". */
    code: text('code').notNull(),
    kind: text('kind').$type<RegistryKind>().notNull(),
    name: text('name').notNull(),
    shortName: text('short_name').notNull(),
    aliases: text('aliases')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    biCode: text('bi_code'),
    flipCode: text('flip_code'),
    /** Account number length rule for format checks, when known. */
    accountNumberMinLength: integer('account_number_min_length'),
    accountNumberMaxLength: integer('account_number_max_length'),
    sortOrder: integer('sort_order').notNull().default(0),
    active: boolean('active').notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('registry_entries_code_key').on(t.code)],
);

export const paymentMethods = pgTable(
  'payment_methods',
  {
    id: pk(),
    ownerUserId: uuid('owner_user_id')
      .notNull()
      .references(() => users.id),
    kind: text('kind').$type<PaymentMethodKind>().notNull(),
    registryEntryId: uuid('registry_entry_id').references(() => registryEntries.id),
    label: text('label'),
    holderName: text('holder_name'),
    /** Account number or e-wallet phone/ID, encrypted with crypto.encryptField. */
    accountNumberEnc: text('account_number_enc'),
    /** Keyed hash for duplicate checks (crypto.blindIndex). */
    accountNumberBlindIndex: text('account_number_blind_index'),
    /** Last 4 characters for masked display ("BCA •••• 4821"). */
    accountLast4: text('account_last4'),
    /** QRIS image file (kind qris_image). */
    qrisFileId: uuid('qris_file_id'),
    /** Decoded QRIS payload exactly as scanned (encrypted; never modified). */
    qrisPayloadEnc: text('qris_payload_enc'),
    /** Tag 59 of the QRIS payload, when present (shown to the owner). */
    qrisMerchantName: text('qris_merchant_name'),
    sortOrder: integer('sort_order').notNull().default(0),
    /** Increments when the account number or holder name changes (F6). */
    version: version(),
    /** When the number or holder name last changed: drives the 72-hour warning. */
    detailsChangedAt: ts('details_changed_at'),
    archivedAt: ts('archived_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('payment_methods_owner_idx').on(t.ownerUserId)],
);

export const paymentMethodCircleShares = pgTable(
  'payment_method_circle_shares',
  {
    id: pk(),
    paymentMethodId: uuid('payment_method_id')
      .notNull()
      .references(() => paymentMethods.id),
    circleId: uuid('circle_id')
      .notNull()
      .references(() => circles.id),
    /** Default method for this circle's bills. */
    isDefault: boolean('is_default').notNull().default(false),
    sharedBy: uuid('shared_by')
      .notNull()
      .references(() => users.id),
    createdAt: createdAt(),
    revokedAt: ts('revoked_at'),
  },
  (t) => [
    uniqueIndex('pm_circle_shares_active_key')
      .on(t.paymentMethodId, t.circleId)
      .where(sql`${t.revokedAt} IS NULL`),
    index('pm_circle_shares_circle_idx').on(t.circleId),
  ],
);

export const paymentMethodChangeLogs = pgTable('payment_method_change_logs', {
  id: pk(),
  paymentMethodId: uuid('payment_method_id')
    .notNull()
    .references(() => paymentMethods.id),
  version: integer('version').notNull(),
  /** Names of changed fields only, never values. */
  changedFields: text('changed_fields').array().notNull(),
  changedBy: uuid('changed_by').references(() => users.id),
  createdAt: createdAt(),
});

/** "Rekening pembayar berubah" acknowledgements (F6). */
export const paymentMethodAcknowledgements = pgTable(
  'payment_method_acknowledgements',
  {
    id: pk(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    paymentMethodId: uuid('payment_method_id')
      .notNull()
      .references(() => paymentMethods.id),
    version: integer('version').notNull(),
    acknowledgedAt: createdAt(),
  },
  (t) => [uniqueIndex('pm_ack_key').on(t.userId, t.paymentMethodId, t.version)],
);

/** Audit of full-number reveals (who, which method, in which context); no numbers stored. */
export const paymentMethodRevealLogs = pgTable(
  'payment_method_reveal_logs',
  {
    id: pk(),
    viewerId: uuid('viewer_id')
      .notNull()
      .references(() => users.id),
    paymentMethodId: uuid('payment_method_id')
      .notNull()
      .references(() => paymentMethods.id),
    context: text('context'),
    createdAt: createdAt(),
  },
  (t) => [index('pm_reveal_method_idx').on(t.paymentMethodId)],
);
