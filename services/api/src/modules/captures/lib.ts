// Shared capture-core helpers: the source registry (cached), DEMO sources,
// channel-to-journal-source mapping and the realtime keys of capture screens.
import { captureSources, ledgerAccounts, registryEntries } from '@finly/db';
import type { JournalSource } from '@finly/domain';
import { DEMO_SOURCES, DEMO_TEMPLATES, VERIFIED_TEMPLATES, type ParserTemplate, type RegistrySource } from '@finly/parsers';
import type { CaptureChannel } from '@finly/validation';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { config } from '../../core/context.ts';
import { db, type DbOrTx } from '../../core/db.ts';

export type SourceRow = typeof captureSources.$inferSelect;

/** TanStack Query keys the app refetches after a capture change. */
export const CAPTURE_KEYS: string[][] = [['review'], ['captures']];

/** Journal `source` of an entry confirmed from a capture channel. */
export const JOURNAL_SOURCE_OF_CHANNEL: Record<CaptureChannel, JournalSource> = {
  android_notification: 'android_notification',
  email: 'email',
  ios_share: 'ios_share',
  android_share: 'android_share',
  web_upload: 'web_upload',
  shortcut: 'shortcut',
  import: 'import',
  paste: 'manual',
};

/** Channels whose captures an auto-confirm rule may confirm (never user shares or unverified mail). */
export const AUTO_CONFIRM_CHANNELS: ReadonlySet<CaptureChannel> = new Set(['android_notification', 'email']);

/** User-facing account subtypes a capture may map to (never system accounts). */
export const CAPTURE_ACCOUNT_SUBTYPES = ['bank', 'ewallet', 'cash', 'credit_card', 'paylater', 'emoney_card', 'investment', 'loan'] as const;

/** DEMO sources exist in development and tests only. */
export function demoAllowed(): boolean {
  return config().NODE_ENV !== 'production';
}

let cache: { at: number; rows: SourceRow[] } | null = null;

/** The source registry by code (cached for 30 s). */
export async function loadSources(executor: DbOrTx = db): Promise<Map<string, SourceRow>> {
  if (!cache || Date.now() - cache.at > 30_000) {
    cache = { at: Date.now(), rows: await executor.select().from(captureSources) };
  }
  const rows = cache.rows.filter((s) => !s.isDemo || demoAllowed());
  return new Map(rows.map((s) => [s.code, s]));
}

export function resetSourceCache(): void {
  cache = null;
}

/** Identifiers verified in VERIFIED_FACTS (fact ids recorded). */
export function isVerifiedSource(s: SourceRow): boolean {
  return s.verifiedBy.length > 0 && !s.isDemo;
}

export function sourceName(sources: Map<string, SourceRow>, code: string | null | undefined): string | null {
  if (!code) return null;
  return sources.get(code)?.name ?? code;
}

/**
 * Templates served to phones and used by server-side parsing: the verified
 * templates (none until real samples verify one, GAP-045, docs/capture-templates.md)
 * everywhere, and the DEMO templates outside production.
 */
export function releaseTemplates(): ParserTemplate[] {
  return [...VERIFIED_TEMPLATES, ...(demoAllowed() ? DEMO_TEMPLATES : [])];
}

/** The registry as the parsers see it: verified identifiers only. */
export async function registryForParsing(executor: DbOrTx = db): Promise<{ sources: RegistrySource[]; templates: ParserTemplate[] }> {
  const sources = [...(await loadSources(executor)).values()].map((s) => ({
    code: s.code,
    name: s.name,
    kind: s.kind,
    androidPackages: isVerifiedSource(s) ? s.androidPackages : [],
    emailSenderDomains: isVerifiedSource(s) ? s.emailSenderDomains : [],
    verified: isVerifiedSource(s),
    isDemo: s.isDemo,
    enabled: s.enabled,
  }));
  return { sources, templates: releaseTemplates() };
}

/** Idempotent: inserts the DEMO sources (no packages, no email domains). */
export async function ensureDemoSources(executor: DbOrTx = db): Promise<void> {
  for (const s of DEMO_SOURCES) {
    await executor
      .insert(captureSources)
      .values({ code: s.code, name: s.name, kind: s.kind, isDemo: true, enabled: true })
      .onConflictDoNothing({ target: captureSources.code });
  }
  resetSourceCache();
}

/**
 * Idempotent: every bank or e-wallet of the registry without a verified
 * capture source gets a disabled, unverified one (no packages, no domains),
 * so the release lists it as unsupported instead of guessing identifiers.
 */
export async function ensureUnverifiedSources(executor: DbOrTx = db): Promise<void> {
  const entries = await executor.select().from(registryEntries);
  const covered = new Set((await executor.select({ id: captureSources.registryEntryId }).from(captureSources)).map((r) => r.id));
  for (const e of entries) {
    if (covered.has(e.id)) continue;
    await executor
      .insert(captureSources)
      .values({ code: e.code, name: e.shortName, kind: e.kind === 'ewallet' ? 'ewallet' : 'bank', registryEntryId: e.id, enabled: false })
      .onConflictDoNothing({ target: captureSources.code });
  }
  resetSourceCache();
}

export type AccountRow = typeof ledgerAccounts.$inferSelect;

/** The user's own, open, user-facing accounts. */
export async function captureAccounts(executor: DbOrTx, userId: string): Promise<AccountRow[]> {
  return executor
    .select()
    .from(ledgerAccounts)
    .where(
      and(
        eq(ledgerAccounts.ownerUserId, userId),
        eq(ledgerAccounts.isSystem, false),
        isNull(ledgerAccounts.archivedAt),
        inArray(ledgerAccounts.subtype, [...CAPTURE_ACCOUNT_SUBTYPES]),
      ),
    );
}

/** Lowercase words only, for name comparisons. */
export function words(text: string | null | undefined): string {
  return (text ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** "TOKO KOPI SENJA" -> "Toko Kopi Senja"; mixed case stays as typed. */
export function displayName(text: string | null | undefined): string | null {
  if (!text) return null;
  const t = text.trim();
  if (!t) return null;
  if (t !== t.toUpperCase() || !/[A-Z]/.test(t)) return t;
  return t.toLowerCase().replace(/(^|[\s(/&-])([a-z])/g, (_, p: string, c: string) => p + c.toUpperCase());
}
