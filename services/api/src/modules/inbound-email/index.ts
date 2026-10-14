// Email forwarding (F1 channels; SPEC §3.3): per-user inbound address,
// provider-agnostic raw-MIME webhook with an Amazon SES (SNS action) adapter,
// a development .eml upload, and the flagged forwarding-confirmation code.
//   GET  /v1/capture/email                 address, allowed senders, recent mail
//   POST /v1/capture/email/rotate          new address (the old one stops at once)
//   GET  /v1/capture/email/confirmation    detected confirmation code (flag)
//   POST /v1/capture/email/dev-inbound     development: deliver a .eml to my address
//   POST /v1/capture/email/purge-raw       "Hapus data mentah" for forwarded mail
//   POST /webhooks/inbound-email           raw MIME (secret header or ?token=)
//   POST /webhooks/inbound-email/ses       SNS notification of an SES receipt rule (?token=)
import { inboundEmails } from '@finly/db';
import { DevInboundEmailInput, EmailForwardingView, ForwardingConfirmation, InboundEmailOutcome } from '@finly/validation';
import type { FastifyRequest } from 'fastify';
import { and, desc, eq, isNotNull } from 'drizzle-orm';
import { z } from 'zod';
import { authOf, requireAuth } from '../../core/auth.ts';
import { safeEqual } from '../../core/crypto.ts';
import { db } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { defineModule } from '../../core/module.ts';
import { ensureAddress, formatAddress, rotateAddress } from './address.ts';
import { latestConfirmation } from './confirmation.ts';
import { processInboundEmail } from './pipeline.ts';
import { serverRegistry } from './registry.ts';
import { channelSettings } from './settings.ts';

const RAW_TYPES = ['message/rfc822', 'application/octet-stream'] as const;

function headerValue(request: FastifyRequest, name: string): string | undefined {
  const value = request.headers[name];
  return Array.isArray(value) ? value[0] : value;
}

function assertWebhookSecret(request: FastifyRequest, token: string | undefined): void {
  const given = headerValue(request, 'x-finly-inbound-secret') ?? token ?? '';
  if (!given || !safeEqual(given, channelSettings().webhookSecret)) throw errors.unauthorized('invalid_webhook_secret');
}

function rawBody(body: unknown): Buffer {
  if (Buffer.isBuffer(body)) return body;
  if (typeof body === 'string') return Buffer.from(body, 'utf8');
  throw errors.badRequest('raw_mime_required');
}

const list = (value: string | undefined) =>
  (value ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

const TokenQuery = z.object({ token: z.string().max(200).optional() });

const SnsEnvelope = z.looseObject({ Type: z.string(), Message: z.string().optional() });
const SesNotification = z.looseObject({
  notificationType: z.string().optional(),
  receipt: z
    .looseObject({
      recipients: z.array(z.string()).optional(),
      action: z.looseObject({ encoding: z.string().optional() }).optional(),
    })
    .optional(),
  content: z.string().optional(),
});

const RecentQuery = z.object({ limit: z.coerce.number().int().min(1).max(50).default(20) });

async function emailView(userId: string, limit: number) {
  const address = await ensureAddress(userId);
  const registry = await serverRegistry();
  const rows = await db.select().from(inboundEmails).where(eq(inboundEmails.userId, userId)).orderBy(desc(inboundEmails.receivedAt)).limit(limit);
  const settings = channelSettings();
  return {
    address: formatAddress(address.localPart),
    createdAt: address.createdAt.toISOString(),
    recent: rows.map((r) => ({
      id: r.id,
      receivedAt: r.receivedAt.toISOString(),
      senderDomain: r.senderDomain,
      sourceCode: r.sourceCode,
      sourceName: registry.sources.find((s) => s.code === r.sourceCode)?.name ?? null,
      verified: r.verified,
      status: r.status,
      candidates: r.results.filter((x) => x.candidateId).length,
      rawAvailable: r.rawEnc !== null,
    })),
    allowedSenders: registry.sources
      .filter((s) => s.enabled && s.emailSenderDomains.length > 0)
      .map((s) => ({ sourceCode: s.code, name: s.name, domains: s.emailSenderDomains, isDemo: s.isDemo })),
    retentionDays: settings.retentionDays,
    confirmationDetection: settings.confirmationDetection,
    devUpload: settings.devUpload,
  };
}

export default defineModule({
  name: 'inbound-email',
  routes(app) {
    for (const type of RAW_TYPES) {
      if (!app.hasContentTypeParser(type)) app.addContentTypeParser(type, { parseAs: 'buffer', bodyLimit: 2 * 1024 * 1024 }, (_req, body, done) => done(null, body));
    }

    app.get('/v1/capture/email', { preHandler: requireAuth, schema: { querystring: RecentQuery, response: { 200: EmailForwardingView } } }, async (request) =>
      emailView(authOf(request).userId, request.query.limit),
    );

    app.post('/v1/capture/email/rotate', { preHandler: requireAuth, schema: { response: { 200: EmailForwardingView } } }, async (request) => {
      const { userId } = authOf(request);
      await rotateAddress(userId);
      return emailView(userId, 20);
    });

    app.get('/v1/capture/email/confirmation', { preHandler: requireAuth, schema: { response: { 200: ForwardingConfirmation } } }, async (request) => {
      if (!channelSettings().confirmationDetection) throw errors.forbidden('feature_disabled');
      const found = await latestConfirmation(authOf(request).userId);
      if (!found) throw errors.notFound('confirmation_not_found');
      return found;
    });

    app.post('/v1/capture/email/dev-inbound', { preHandler: requireAuth, schema: { response: { 200: InboundEmailOutcome } } }, async (request) => {
      if (!channelSettings().devUpload) throw errors.notFound('not_found');
      const { userId } = authOf(request);
      let raw: Buffer | null = null;
      if (request.isMultipart()) {
        for await (const part of request.parts({ limits: { fileSize: channelSettings().maxBytes, files: 1 } })) {
          if (part.type !== 'file') continue;
          raw = await part.toBuffer();
          if (part.file.truncated) throw errors.unprocessable('file_too_large');
        }
      } else {
        const input = DevInboundEmailInput.safeParse(request.body);
        if (!input.success) throw errors.badRequest('validation_failed');
        raw = Buffer.from(input.data.raw, 'utf8');
      }
      if (!raw || raw.length === 0) throw errors.badRequest('raw_mime_required');
      return processInboundEmail({ raw, transport: 'dev_upload', deliverToUserId: userId });
    });

    app.post('/v1/capture/email/purge-raw', { preHandler: requireAuth, schema: { response: { 200: z.object({ purged: z.number().int() }) } } }, async (request) => {
      const { userId } = authOf(request);
      const rows = await db
        .update(inboundEmails)
        .set({ rawEnc: null, rawPurgedAt: new Date() })
        .where(and(eq(inboundEmails.userId, userId), isNotNull(inboundEmails.rawEnc)))
        .returning({ id: inboundEmails.id });
      return { purged: rows.length };
    });

    // Provider-agnostic webhook: the raw MIME as the body (message/rfc822,
    // application/octet-stream or text/plain). Optional envelope headers:
    // X-Envelope-To (comma list), X-Remote-Ip, X-Helo, X-Mail-From.
    app.post('/webhooks/inbound-email', { schema: { querystring: TokenQuery, response: { 202: InboundEmailOutcome } } }, async (request, reply) => {
      assertWebhookSecret(request, request.query.token);
      const outcome = await processInboundEmail({
        raw: rawBody(request.body),
        transport: 'webhook',
        envelopeRecipients: list(headerValue(request, 'x-envelope-to')),
        context: { ip: headerValue(request, 'x-remote-ip'), helo: headerValue(request, 'x-helo'), sender: headerValue(request, 'x-mail-from') },
      });
      request.log.info({ transport: 'webhook', code: `inbound_${outcome.outcome}`, reason: outcome.reason }, 'inbound_email_processed');
      return reply.status(202).send(outcome);
    });

    // Amazon SES receipt rule with an SNS action (raw MIME up to 150 KB, fact
    // INF-03). SNS cannot add headers, so the subscription URL carries ?token=.
    // Subscription confirmations are acknowledged and left for an operator to
    // confirm by hand; SNS message signatures are not verified in the MVP.
    app.post('/webhooks/inbound-email/ses', { schema: { querystring: TokenQuery, response: { 202: InboundEmailOutcome } } }, async (request, reply) => {
      assertWebhookSecret(request, request.query.token);
      const body = typeof request.body === 'string' ? safeJson(request.body) : Buffer.isBuffer(request.body) ? safeJson(request.body.toString('utf8')) : request.body;
      const envelope = SnsEnvelope.safeParse(body);
      if (!envelope.success) throw errors.badRequest('invalid_sns_message');
      if (envelope.data.Type !== 'Notification' || !envelope.data.Message) {
        request.log.info({ code: 'inbound_sns_ignored', type: envelope.data.Type }, 'inbound_sns_ignored');
        return reply.status(202).send({ outcome: 'dropped', reason: 'not_a_notification' });
      }
      const notification = SesNotification.safeParse(safeJson(envelope.data.Message));
      if (!notification.success || notification.data.notificationType !== 'Received' || !notification.data.content) {
        return reply.status(202).send({ outcome: 'dropped', reason: 'no_content' });
      }
      const encoding = notification.data.receipt?.action?.encoding?.toUpperCase();
      const raw = Buffer.from(notification.data.content, encoding === 'BASE64' ? 'base64' : 'utf8');
      const outcome = await processInboundEmail({ raw, transport: 'ses', envelopeRecipients: notification.data.receipt?.recipients ?? [] });
      request.log.info({ transport: 'ses', code: `inbound_${outcome.outcome}`, reason: outcome.reason }, 'inbound_email_processed');
      return reply.status(202).send(outcome);
    });
  },
});

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
