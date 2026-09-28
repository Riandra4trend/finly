// Per-user random inbound addresses (F1 email forwarding): one active address
// per user, rotatable; the old one stops accepting mail at once.
import { randomBytes } from 'node:crypto';
import { inboundAddresses } from '@finly/db';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { db, type DbOrTx } from '../../core/db.ts';
import { isUniqueViolation } from '../../core/errors.ts';
import { channelSettings } from './settings.ts';

const BASE32 = 'abcdefghijklmnopqrstuvwxyz234567';

/** 80 random bits as 16 lowercase base32 characters. */
export function randomLocalPart(): string {
  const bytes = randomBytes(10);
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  return out;
}

export type InboundAddressRow = typeof inboundAddresses.$inferSelect;

export function formatAddress(localPart: string): string {
  return `${localPart}@${channelSettings().inboundDomain}`;
}

export async function activeAddress(userId: string, executor: DbOrTx = db): Promise<InboundAddressRow | null> {
  const [row] = await executor
    .select()
    .from(inboundAddresses)
    .where(and(eq(inboundAddresses.userId, userId), isNull(inboundAddresses.revokedAt)))
    .orderBy(desc(inboundAddresses.createdAt))
    .limit(1);
  return row ?? null;
}

async function insertAddress(executor: DbOrTx, userId: string): Promise<InboundAddressRow> {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const [row] = await executor.insert(inboundAddresses).values({ userId, localPart: randomLocalPart() }).returning();
      if (row) return row;
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
    }
  }
  throw new Error('could not allocate an inbound address');
}

export async function ensureAddress(userId: string): Promise<InboundAddressRow> {
  const existing = await activeAddress(userId);
  if (existing) return existing;
  return insertAddress(db, userId);
}

/** Revokes the active address and issues a new one. */
export async function rotateAddress(userId: string): Promise<InboundAddressRow> {
  return db.transaction(async (tx) => {
    await tx
      .update(inboundAddresses)
      .set({ revokedAt: new Date() })
      .where(and(eq(inboundAddresses.userId, userId), isNull(inboundAddresses.revokedAt)));
    return insertAddress(tx, userId);
  });
}

/** The active address for a recipient ("<local>@<inbound domain>"), or null. */
export async function resolveRecipient(recipients: readonly string[]): Promise<InboundAddressRow | null> {
  const domain = channelSettings().inboundDomain;
  for (const recipient of recipients) {
    const address = recipient.trim().toLowerCase().replace(/^<|>$/g, '');
    const at = address.lastIndexOf('@');
    if (at <= 0 || address.slice(at + 1) !== domain) continue;
    // Plus-addressing ("abc+bca@") still reaches "abc@".
    const local = address.slice(0, at).split('+')[0] ?? '';
    if (!/^[a-z2-7]{16}$/.test(local)) continue;
    const [row] = await db
      .select()
      .from(inboundAddresses)
      .where(and(eq(inboundAddresses.localPart, local), isNull(inboundAddresses.revokedAt)))
      .limit(1);
    if (row) return row;
  }
  return null;
}
