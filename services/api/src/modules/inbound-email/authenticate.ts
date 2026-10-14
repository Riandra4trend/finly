// Mail authentication with mailauth (fact LIB-01): DKIM, ARC, SPF and DMARC
// are re-verified from the raw MIME. A mail is "verified" only when a DKIM
// signature passes for the From domain (relaxed alignment), or when a trusted
// forwarder's ARC seal passes and records such a DKIM pass. Anything else is
// "unverified": it may still reach the Review Inbox but is never auto-confirmed.
import type { InboundEmailAuth } from '@finly/db';
import { authenticate, type DNSResolver } from 'mailauth';
import { log } from '../../core/context.ts';
import { serializeError } from '../../core/log.ts';
import { channelSettings } from './settings.ts';

let testResolver: DNSResolver | null = null;

/** Tests only: answer DNS queries (for example a DEMO DKIM key) without the network. */
export function setDnsResolverForTest(resolver: DNSResolver | null): void {
  testResolver = resolver;
}

const offlineResolver: DNSResolver = async () => {
  const error = new Error('DNS lookups are disabled') as Error & { code: string };
  error.code = 'ENOTFOUND';
  throw error;
};

/** Relaxed alignment: equal, or one is a subdomain of the other. */
export function domainsAlign(signingDomain: string | null | undefined, fromDomain: string): boolean {
  if (!signingDomain) return false;
  const a = signingDomain.toLowerCase().replace(/^@/, '');
  const b = fromDomain.toLowerCase();
  return a === b || b.endsWith(`.${a}`) || a.endsWith(`.${b}`);
}

export interface MailContext {
  /** Connecting client, when the transport knows it. */
  ip?: string;
  helo?: string;
  /** Envelope MAIL FROM. */
  sender?: string;
}

const TIMEOUT_MS = 8_000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([promise, new Promise<null>((resolve) => setTimeout(() => resolve(null), ms).unref())]);
}

export async function verifyMail(raw: Buffer, fromDomain: string, context: MailContext = {}, trustedArcSealers: readonly string[] = []): Promise<InboundEmailAuth> {
  const settings = channelSettings();
  const resolver = testResolver ?? (settings.dns ? undefined : offlineResolver);
  let result: Awaited<ReturnType<typeof authenticate>> | null = null;
  try {
    result = await withTimeout(
      authenticate(raw, {
        ip: context.ip,
        helo: context.helo,
        sender: context.sender,
        mta: 'finly-inbound',
        trustReceived: false,
        disableBimi: true,
        ...(resolver ? { resolver } : {}),
      }),
      TIMEOUT_MS,
    );
    if (!result) log().warn({ timeoutMs: TIMEOUT_MS }, 'inbound_auth_check_timed_out');
  } catch (error) {
    log().warn({ err: serializeError(error) }, 'inbound_auth_check_failed');
  }
  if (!result) return { dkim: 'temperror', spf: 'none', arc: 'none', dmarc: 'none', verifiedBy: null };

  const dkimResults = result.dkim?.results ?? [];
  const alignedPass = dkimResults.find((r) => r.status?.result === 'pass' && domainsAlign(r.signingDomain, fromDomain));
  const dkim = alignedPass ? 'pass' : (dkimResults[0]?.status?.result ?? 'none');
  const arcStatus = result.arc ? result.arc.status.result : 'none';
  let verifiedBy: string | null = alignedPass ? `dkim:${alignedPass.signingDomain}` : null;

  if (!verifiedBy && result.arc && arcStatus === 'pass') {
    const sealer = result.arc.signature ? result.arc.signature.signingDomain : undefined;
    const trusted = sealer ? trustedArcSealers.some((d) => domainsAlign(sealer, d)) : false;
    const recorded = (result.arc.authenticationResults?.['dkim'] ?? []) as { result?: string; header?: { d?: unknown; i?: unknown } }[];
    const arcDkim = recorded.find((entry) => {
      const d = typeof entry.header?.d === 'string' ? entry.header.d : typeof entry.header?.i === 'string' ? entry.header.i : null;
      return entry.result === 'pass' && domainsAlign(d, fromDomain);
    });
    if (trusted && arcDkim && sealer) verifiedBy = `arc:${sealer}`;
  }

  return {
    dkim,
    spf: result.spf ? result.spf.status.result : 'none',
    arc: arcStatus,
    dmarc: result.dmarc ? result.dmarc.status.result : 'none',
    verifiedBy,
  };
}
