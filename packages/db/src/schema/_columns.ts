// Column helpers shared by every schema area (DATA_MODEL 1.2, lean MVP form).
import { newId } from '@finly/domain';
import { bigint, integer, timestamp, uuid } from 'drizzle-orm/pg-core';

/** UUIDv7 primary key generated in application code (ADR-005). */
export const pk = () =>
  uuid('id')
    .primaryKey()
    .$defaultFn(() => newId());

/** Set in application code with millisecond precision so keyset cursors round-trip exactly. */
export const createdAt = () =>
  timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$defaultFn(() => new Date());

export const updatedAt = () =>
  timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdateFn(() => new Date());

export const ts = (name: string) => timestamp(name, { withTimezone: true });

/** Integer minor units (IDR sen) as a JavaScript number (safe integers only). */
export const minor = (name: string) => bigint(name, { mode: 'number' });

/** Optimistic concurrency version (ADR-017). */
export const version = () => integer('version').notNull().default(1);
