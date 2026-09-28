// Capture-channels settings from environment variables (module-local so the
// shared config.ts stays untouched; see docs/MVP-capture-channels.md).
import { z } from 'zod';
import { config } from '../../core/context.ts';

const DEV_WEBHOOK_SECRET = 'dev-only-inbound-webhook-secret';

const bool = z.enum(['true', 'false', '1', '0']).transform((v) => v === 'true' || v === '1');
const list = z
  .string()
  .default('')
  .transform((v) =>
    v
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );

const Env = z.object({
  /** Shared secret the inbound-email provider sends (header X-Finly-Inbound-Secret or ?token=). */
  INBOUND_WEBHOOK_SECRET: z.string().min(16).default(DEV_WEBHOOK_SECRET),
  /** Days the encrypted raw email is kept (SPEC F1: at most 7 by default). */
  INBOUND_RAW_RETENTION_DAYS: z.coerce.number().int().min(1).max(30).default(7),
  /** Largest accepted raw message (bytes). */
  INBOUND_MAX_BYTES: z.coerce.number().int().positive().default(1_000_000),
  /** DNS lookups for DKIM/ARC/SPF ("off" in tests and offline development). */
  INBOUND_DNS: z.enum(['on', 'off']).optional(),
  /** Development .eml upload to the caller's own address (never in production). */
  INBOUND_DEV_UPLOAD: bool.optional(),
  /** Gmail forwarding-confirmation detection: off until the sender is verified from real samples (M-046). */
  FORWARDING_CONFIRMATION_DETECTION: bool.default(false),
  /** Sender addresses or domains of confirmation mail (remote config; empty by default: nothing is in VERIFIED_FACTS). */
  FORWARDING_CONFIRMATION_SENDERS: list,
  /** Hosts a confirmation link may point to; other links are never shown. */
  FORWARDING_CONFIRMATION_LINK_HOSTS: list,
  /** Forwarders whose ARC seal is trusted to vouch for the original DKIM result (empty: DKIM only). */
  INBOUND_ARC_TRUSTED_SEALERS: list,
});

export interface CaptureChannelSettings {
  webhookSecret: string;
  retentionDays: number;
  maxBytes: number;
  dns: boolean;
  devUpload: boolean;
  confirmationDetection: boolean;
  confirmationSenders: string[];
  confirmationLinkHosts: string[];
  arcTrustedSealers: string[];
  inboundDomain: string;
}

let overrides: Partial<CaptureChannelSettings> = {};

/** Tests only: override settings for the current process. */
export function setChannelSettingsForTest(values: Partial<CaptureChannelSettings>): void {
  overrides = values;
}

export function channelSettings(env: Record<string, string | undefined> = process.env): CaptureChannelSettings {
  const parsed = Env.safeParse(env);
  if (!parsed.success) throw new Error(`Invalid capture-channels configuration: ${parsed.error.issues.map((i) => i.path.join('.')).join(', ')}`);
  const e = parsed.data;
  const app = config();
  const production = app.NODE_ENV === 'production';
  if (production && e.INBOUND_WEBHOOK_SECRET === DEV_WEBHOOK_SECRET) throw new Error('Production needs INBOUND_WEBHOOK_SECRET');
  return {
    webhookSecret: e.INBOUND_WEBHOOK_SECRET,
    retentionDays: e.INBOUND_RAW_RETENTION_DAYS,
    maxBytes: e.INBOUND_MAX_BYTES,
    dns: (e.INBOUND_DNS ?? (app.NODE_ENV === 'test' ? 'off' : 'on')) === 'on',
    devUpload: !production && (e.INBOUND_DEV_UPLOAD ?? true),
    confirmationDetection: e.FORWARDING_CONFIRMATION_DETECTION,
    confirmationSenders: e.FORWARDING_CONFIRMATION_SENDERS,
    confirmationLinkHosts: e.FORWARDING_CONFIRMATION_LINK_HOSTS,
    arcTrustedSealers: e.INBOUND_ARC_TRUSTED_SEALERS,
    inboundDomain: app.INBOUND_EMAIL_DOMAIN.toLowerCase(),
    ...overrides,
  };
}
