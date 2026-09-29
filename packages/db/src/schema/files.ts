// Files on private local storage (services/api/.data/files), served through signed URLs.
import { index, integer, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { createdAt, pk, ts } from './_columns.ts';
import { users } from './identity.ts';

export type FilePurpose = 'receipt' | 'proof' | 'qris' | 'avatar' | 'circle_photo' | 'import' | 'capture' | 'other';

export const files = pgTable(
  'files',
  {
    id: pk(),
    ownerUserId: uuid('owner_user_id')
      .notNull()
      .references(() => users.id),
    purpose: text('purpose').$type<FilePurpose>().notNull(),
    mime: text('mime').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    sha256: text('sha256').notNull(),
    /** Path relative to the storage root. */
    storageKey: text('storage_key').notNull(),
    createdAt: createdAt(),
    deletedAt: ts('deleted_at'),
  },
  (t) => [index('files_owner_idx').on(t.ownerUserId), index('files_sha_idx').on(t.ownerUserId, t.sha256)],
);
