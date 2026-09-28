// The source registry as the server-side channels (email, imports) see it:
// sources from capture_sources plus, outside production, the DEMO sources,
// their DEMO parser templates and a DEMO sender domain. No real sender domain
// is verified yet (VERIFIED_FACTS), so real sources have none until the
// registry is updated from evidence.
import { captureSources } from '@finly/db';
import { DEMO_SOURCES, DEMO_TEMPLATES, type RegistryRelease, type RegistrySource } from '@finly/parsers';
import { config } from '../../core/context.ts';
import { db } from '../../core/db.ts';

/**
 * DEMO sender domain for development and tests only. ".example" is reserved
 * (RFC 2606), so no real mail can come from it. It lets the email channel be
 * exercised end to end with the DEMO templates and a locally signed DKIM key.
 */
export const DEMO_EMAIL_SENDERS: readonly { sourceCode: string; domains: string[] }[] = [{ sourceCode: 'demo_bank', domains: ['demo-bank.example'] }];

export function demoAllowed(): boolean {
  return config().NODE_ENV !== 'production';
}

let cache: { at: number; release: ServerRegistry } | null = null;

export interface ServerRegistry extends Pick<RegistryRelease, 'sources' | 'templates'> {
  bySenderDomain(domain: string): RegistrySource | null;
}

export function resetServerRegistryCache(): void {
  cache = null;
}

/** Registry sources and templates for server-side parsing (cached 30 s). */
export async function serverRegistry(): Promise<ServerRegistry> {
  if (cache && Date.now() - cache.at < 30_000) return cache.release;
  const rows = await db.select().from(captureSources);
  const sources: RegistrySource[] = rows.map((r) => ({
    code: r.code,
    name: r.name,
    kind: r.kind,
    androidPackages: r.androidPackages,
    emailSenderDomains: r.emailSenderDomains.map((d) => d.toLowerCase()),
    verified: r.verifiedBy.length > 0 && !r.isDemo,
    isDemo: r.isDemo,
    enabled: r.enabled && (!r.isDemo || demoAllowed()),
  }));
  if (demoAllowed()) {
    for (const demo of DEMO_SOURCES) {
      const domains = DEMO_EMAIL_SENDERS.find((d) => d.sourceCode === demo.code)?.domains ?? [];
      const existing = sources.find((s) => s.code === demo.code);
      if (existing) {
        existing.isDemo = true;
        existing.verified = false;
        existing.emailSenderDomains = [...new Set([...existing.emailSenderDomains, ...domains])];
      } else {
        sources.push({ code: demo.code, name: demo.name, kind: demo.kind, androidPackages: [], emailSenderDomains: domains, verified: false, isDemo: true, enabled: true });
      }
    }
  }
  const templates = demoAllowed() ? [...DEMO_TEMPLATES] : [];
  const release: ServerRegistry = {
    sources,
    templates,
    bySenderDomain(domain: string) {
      const d = domain.toLowerCase();
      return sources.find((s) => s.enabled && s.emailSenderDomains.some((allowed) => d === allowed || d.endsWith(`.${allowed}`))) ?? null;
    },
  };
  cache = { at: Date.now(), release };
  return release;
}
