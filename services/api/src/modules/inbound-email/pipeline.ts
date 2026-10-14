// Inbound email pipeline (F1 email forwarding, ADR-028 in its MVP form):
//   raw MIME -> recipient = an active per-user address, else drop
//            -> forwarding confirmation (flag) -> stored code, no capture
//            -> sender domain on the registry allowlist, else drop
//            -> DKIM/ARC verdict (unverified mail is kept but never auto-confirmed)
//            -> raw encrypted with a retention deadline (7 days by default)
//            -> @finly/parsers -> capture pipeline (ingestCandidates)
// Dropped mail is never stored or logged; logs carry outcome codes only.
import { inboundEmails, users } from '@finly/db';
import { newId } from '@finly/domain';
import { isLowConfidence, parseCapture, toCandidateInput, type RegistrySource } from '@finly/parsers';
import { CaptureCandidateInput, type InboundEmailOutcome } from '@finly/validation';
import { and, eq, isNotNull } from 'drizzle-orm';
import { log } from '../../core/context.ts';
import { decryptField, encryptField, sha256Hex } from '../../core/crypto.ts';
import { db } from '../../core/db.ts';
import { isUniqueViolation } from '../../core/errors.ts';
import { serializeError } from '../../core/log.ts';
import { activeAddress, ensureAddress, resolveRecipient } from './address.ts';
import { verifyMail, type MailContext } from './authenticate.ts';
import { extractConfirmation, isConfirmationSender, storeConfirmation } from './confirmation.ts';
import { ingest, type IngestResult } from './ingest.ts';
import { parseMime, type ParsedMail } from './mime.ts';
import { serverRegistry, type ServerRegistry } from './registry.ts';
import { channelSettings } from './settings.ts';

export interface InboundDelivery {
  raw: Buffer;
  transport: 'webhook' | 'ses' | 'dev_upload';
  /** Envelope recipients from the provider (RCPT TO), checked before the headers. */
  envelopeRecipients?: readonly string[];
  context?: MailContext;
  receivedAt?: Date;
  /** Development upload: deliver to this user's active address whatever the headers say. */
  deliverToUserId?: string;
}

const dropped = (reason: string): InboundEmailOutcome => ({ outcome: 'dropped', reason });

export const rawContext = (emailId: string) => `inbound-email:${emailId}`;

export async function processInboundEmail(delivery: InboundDelivery): Promise<InboundEmailOutcome> {
  const settings = channelSettings();
  const receivedAt = delivery.receivedAt ?? new Date();
  if (delivery.raw.length === 0) return dropped('empty');
  if (delivery.raw.length > settings.maxBytes) return dropped('too_large');

  let mail: Awaited<ReturnType<typeof parseMime>>;
  try {
    mail = await parseMime(delivery.raw);
  } catch {
    return dropped('unreadable');
  }

  const address = delivery.deliverToUserId
    ? ((await activeAddress(delivery.deliverToUserId)) ?? (await ensureAddress(delivery.deliverToUserId)))
    : await resolveRecipient([...(delivery.envelopeRecipients ?? []), ...mail.recipients]);
  if (!address) return dropped('unknown_recipient');
  const userId = address.userId;
  if (!mail.fromDomain) return dropped('no_sender');

  // Forwarding confirmation (flagged): only from a configured sender with DKIM passing for its domain.
  if (isConfirmationSender(mail)) {
    const auth = await verifyMail(delivery.raw, mail.fromDomain, delivery.context, settings.arcTrustedSealers);
    if (!auth.verifiedBy) return dropped('confirmation_unverified');
    const found = extractConfirmation(mail);
    if (!found.code && !found.link) return dropped('confirmation_unreadable');
    await storeConfirmation(userId, found);
    return { outcome: 'confirmation' };
  }

  const registry = await serverRegistry();
  const source = registry.bySenderDomain(mail.fromDomain);
  if (!source) return dropped('sender_not_allowed');

  const auth = await verifyMail(delivery.raw, mail.fromDomain, delivery.context, settings.arcTrustedSealers);
  const verified = auth.verifiedBy !== null;
  const messageKey = sha256Hex(mail.messageId ? `mid:${mail.messageId}` : delivery.raw);

  const [dup] = await db
    .select({ id: inboundEmails.id })
    .from(inboundEmails)
    .where(and(eq(inboundEmails.userId, userId), eq(inboundEmails.messageKey, messageKey)))
    .limit(1);
  if (dup) return { outcome: 'duplicate', emailId: dup.id };

  const emailId = newId();
  const candidates = await buildCandidates(userId, mail, source, receivedAt, registry);

  try {
    await db.insert(inboundEmails).values({
      id: emailId,
      userId,
      inboundAddressId: address.id,
      transport: delivery.transport,
      receivedAt,
      senderDomain: mail.fromDomain,
      sourceCode: source.code,
      verified,
      auth,
      status: candidates.length > 0 ? 'parsed' : 'unparsed',
      messageKey,
      rawEnc: encryptField(delivery.raw.toString('base64'), rawContext(emailId)),
      rawExpiresAt: new Date(receivedAt.getTime() + settings.retentionDays * 86_400_000),
    });
  } catch (error) {
    if (isUniqueViolation(error)) return { outcome: 'duplicate' };
    throw error;
  }

  const results = candidates.length > 0 ? await ingestAndRecord(userId, emailId, candidates, verified) : [];
  log().info({ code: 'inbound_email_accepted', emailId, verified, parsed: candidates.length > 0 }, 'inbound_email_accepted');
  const failed = results.length > 0 && isPipelineFailure(results);
  return { outcome: 'accepted', emailId, verified, status: candidates.length === 0 ? 'unparsed' : failed ? 'ingest_failed' : 'parsed', results };
}

async function buildCandidates(
  userId: string,
  mail: Pick<ParsedMail, 'text' | 'subject'>,
  source: RegistrySource,
  receivedAt: Date,
  registry: ServerRegistry,
): Promise<CaptureCandidateInput[]> {
  const [user] = await db.select({ timezone: users.timezone }).from(users).where(eq(users.id, userId)).limit(1);
  const parsed = parseCapture(
    {
      text: mail.text,
      title: mail.subject,
      channel: 'email',
      receivedAt: receivedAt.toISOString(),
      sourceCode: source.code,
      sourceKind: source.kind,
      timeZone: user?.timezone ?? 'Asia/Jakarta',
    },
    registry,
  );
  if (parsed.status !== 'parsed') return [];
  const input = toCandidateInput(parsed.parsed, {
    clientId: newId(),
    channel: 'email',
    receivedAt: receivedAt.toISOString(),
    sourceCode: source.code,
    // The raw text travels only when the user may need to read it again (low confidence).
    rawText: isLowConfidence(parsed.parsed) ? `${mail.subject}\n${mail.text}` : null,
  });
  const valid = CaptureCandidateInput.safeParse(input);
  return valid.success ? [valid.data] : [];
}

const isPipelineFailure = (results: readonly IngestResult[]) =>
  results.every((r) => r.status === 'rejected' && (r.reason === 'capture_pipeline_unavailable' || r.reason === 'ingest_failed'));

async function ingestAndRecord(userId: string, emailId: string, candidates: CaptureCandidateInput[], verified: boolean): Promise<IngestResult[]> {
  let results: IngestResult[];
  try {
    results = await ingest(userId, candidates, { verified });
  } catch (error) {
    log().error({ code: 'inbound_ingest_failed', emailId, err: serializeError(error) }, 'inbound_ingest_failed');
    results = candidates.map((c) => ({ clientId: c.clientId, candidateId: null, status: 'rejected' as const, dedupeGroupId: null, reason: 'ingest_failed' }));
  }
  const failed = isPipelineFailure(results);
  await db
    .update(inboundEmails)
    .set({
      results: results.map((r) => ({ clientId: r.clientId, candidateId: r.candidateId, status: r.status })),
      status: failed ? 'ingest_failed' : 'parsed',
    })
    .where(eq(inboundEmails.id, emailId));
  return results;
}

/**
 * Retries mail whose candidates could not reach the capture pipeline (for
 * example while it was unavailable). Runs from the retention job; the raw MIME
 * is still encrypted at rest until its deadline.
 */
export async function retryFailedEmails(limit = 20): Promise<number> {
  const rows = await db
    .select()
    .from(inboundEmails)
    .where(and(eq(inboundEmails.status, 'ingest_failed'), isNotNull(inboundEmails.rawEnc)))
    .limit(limit);
  if (rows.length === 0) return 0;
  const registry = await serverRegistry();
  let done = 0;
  for (const row of rows) {
    const source = row.sourceCode ? registry.sources.find((s) => s.code === row.sourceCode) : null;
    if (!source || !row.rawEnc) continue;
    const raw = Buffer.from(decryptField(row.rawEnc, rawContext(row.id)), 'base64');
    const mail = await parseMime(raw);
    const candidates = await buildCandidates(row.userId, mail, source, row.receivedAt, registry);
    if (candidates.length === 0) continue;
    const results = await ingestAndRecord(row.userId, row.id, candidates, row.verified);
    if (!isPipelineFailure(results)) done += 1;
  }
  return done;
}
