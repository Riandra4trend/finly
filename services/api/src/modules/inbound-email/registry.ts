// The source registry as the server-side channels (email, imports) see it:
// capture-core's registryForParsing() (verified identifiers only, DEMO
// sources and templates outside production) plus, outside production, DEMO
// sender domains for the DEMO bank and the DEMO e-wallet. No real sender domain is verified yet
// (VERIFIED_FACTS, GAP-045), so real sources accept no email until the
// registry is updated from evidence.
import type { RegistryRelease, RegistrySource } from '@finly/parsers';
import { config } from '../../core/context.ts';
import { registryForParsing, resetSourceCache } from '../captures/lib.ts';

/**
 * DEMO sender domain for development and tests only. ".example" is reserved
 * (RFC 2606), so no real mail can come from it. It lets the email channel be
 * exercised end to end with the DEMO templates and a locally signed DKIM key.
 */
export const DEMO_EMAIL_SENDERS: readonly { sourceCode: string; domains: string[] }[] = [
  { sourceCode: 'demo_bank', domains: ['demo-bank.example'] },
  { sourceCode: 'demo_ewallet', domains: ['demo-ewallet.example'] },
];

export function demoAllowed(): boolean {
  return config().NODE_ENV !== 'production';
}

export interface ServerRegistry extends Pick<RegistryRelease, 'sources' | 'templates'> {
  bySenderDomain(domain: string): RegistrySource | null;
}

export function resetServerRegistryCache(): void {
  resetSourceCache();
}

/** Registry sources and templates for server-side parsing (capture-core caches the sources for 30 s). */
export async function serverRegistry(): Promise<ServerRegistry> {
  const base = await registryForParsing();
  const sources: RegistrySource[] = base.sources.map((s) => {
    const demo = demoAllowed() && s.isDemo ? DEMO_EMAIL_SENDERS.find((d) => d.sourceCode === s.code) : undefined;
    return demo ? { ...s, emailSenderDomains: [...new Set([...s.emailSenderDomains, ...demo.domains])] } : s;
  });
  return {
    sources,
    templates: base.templates,
    bySenderDomain(domain: string) {
      const d = domain.toLowerCase();
      return sources.find((s) => s.enabled && s.emailSenderDomains.some((allowed) => d === allowed.toLowerCase() || d.endsWith(`.${allowed.toLowerCase()}`))) ?? null;
    },
  };
}
