// Forwarding-confirmation detection (F1 email forwarding; THREAT_MODEL M-046).
// Behind FORWARDING_CONFIRMATION_DETECTION (default off): Gmail's sender
// identity is not in VERIFIED_FACTS yet, so the sender list and the link-host
// allowlist are configuration, empty by default, and no Gmail address, domain
// or URL is written in code. With the flag on, a mail from a configured sender
// that passes DKIM for its domain stores the code (and a link only when its
// host is allowlisted), encrypted, for 24 hours. No capture event is created.
import { emailForwardingSetups } from '@finly/db';
import { and, desc, eq, gt, lt } from 'drizzle-orm';
import { decryptField, encryptField } from '../../core/crypto.ts';
import { db } from '../../core/db.ts';
import type { ParsedMail } from './mime.ts';
import { channelSettings } from './settings.ts';

export const CONFIRMATION_TTL_MS = 24 * 60 * 60 * 1000;

/** The mail comes from a configured confirmation sender (full address or domain). */
export function isConfirmationSender(mail: Pick<ParsedMail, 'fromAddress' | 'fromDomain'>): boolean {
  const s = channelSettings();
  if (!s.confirmationDetection || !mail.fromAddress || !mail.fromDomain) return false;
  return s.confirmationSenders.some((entry) => (entry.includes('@') ? entry === mail.fromAddress : entry === mail.fromDomain));
}

/** First 6 to 12 digit number in the subject or body, and the first link on an allowlisted host. */
export function extractConfirmation(mail: Pick<ParsedMail, 'subject' | 'text'>): { code: string | null; link: string | null } {
  const haystack = `${mail.subject}\n${mail.text}`;
  const code = /(?<![\d.,])(\d{6,12})(?![\d.,])/.exec(haystack)?.[1] ?? null;
  const hosts = channelSettings().confirmationLinkHosts;
  let link: string | null = null;
  for (const match of haystack.matchAll(/https:\/\/[^\s<>"')\]]+/g)) {
    try {
      const url = new URL(match[0]);
      if (url.protocol === 'https:' && hosts.includes(url.hostname.toLowerCase())) {
        link = url.toString();
        break;
      }
    } catch {
      // not a URL
    }
  }
  return { code, link };
}

const context = (userId: string) => `forwarding-confirmation:${userId}`;

export async function storeConfirmation(userId: string, found: { code: string | null; link: string | null }): Promise<void> {
  await db.insert(emailForwardingSetups).values({
    userId,
    provider: 'gmail',
    confirmationCode: found.code ? encryptField(found.code, context(userId)) : null,
    confirmationLink: found.link ? encryptField(found.link, context(userId)) : null,
    status: 'pending',
  });
}

export async function latestConfirmation(userId: string) {
  const since = new Date(Date.now() - CONFIRMATION_TTL_MS);
  const [row] = await db
    .select()
    .from(emailForwardingSetups)
    .where(and(eq(emailForwardingSetups.userId, userId), gt(emailForwardingSetups.createdAt, since)))
    .orderBy(desc(emailForwardingSetups.createdAt))
    .limit(1);
  if (!row) return null;
  return {
    provider: row.provider,
    code: row.confirmationCode ? decryptField(row.confirmationCode, context(userId)) : null,
    link: row.confirmationLink ? decryptField(row.confirmationLink, context(userId)) : null,
    detectedAt: row.createdAt.toISOString(),
    expiresAt: new Date(row.createdAt.getTime() + CONFIRMATION_TTL_MS).toISOString(),
  };
}

export async function purgeConfirmations(): Promise<void> {
  await db.delete(emailForwardingSetups).where(lt(emailForwardingSetups.createdAt, new Date(Date.now() - CONFIRMATION_TTL_MS)));
}
