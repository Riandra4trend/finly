// The on-device (and server) capture pipeline, steps 1 to 5 of F1: allowlist
// check against the source registry, template parsing, heuristic fallback,
// and a normalized CaptureCandidateInput ready for POST /v1/captures:batch.
import type { CaptureCandidateInputRaw, CaptureChannel } from '@finly/validation';
import { z } from 'zod';
import { extractHeuristic } from './heuristic.ts';
import { parseWithTemplates, ParserTemplate, type CaptureText, type ParsedCapture } from './template.ts';

/** One source in the registry release. */
export const RegistrySource = z.object({
  code: z.string(),
  name: z.string(),
  kind: z.enum(['bank', 'ewallet']),
  /** Verified Android packages only (VERIFIED_FACTS); empty means the listener ignores it. */
  androidPackages: z.array(z.string()),
  /** Verified sender domains only; none are verified yet. */
  emailSenderDomains: z.array(z.string()),
  /** Identifiers are verified (fact ids present). */
  verified: z.boolean(),
  isDemo: z.boolean(),
  enabled: z.boolean(),
});
export type RegistrySource = z.infer<typeof RegistrySource>;

/** GET /v1/registry/current: versioned, cached on the device. */
export const RegistryRelease = z.object({
  version: z.string(),
  generatedAt: z.string(),
  sources: z.array(RegistrySource),
  templates: z.array(ParserTemplate),
});
export type RegistryRelease = z.infer<typeof RegistryRelease>;

/** The source for an Android package; null when it is not on the verified allowlist. */
export function sourceForPackage(registry: Pick<RegistryRelease, 'sources'>, packageName: string | null | undefined): RegistrySource | null {
  if (!packageName) return null;
  return registry.sources.find((s) => s.enabled && s.androidPackages.includes(packageName)) ?? null;
}

export type ParseOutcome =
  | { status: 'parsed'; parsed: ParsedCapture; source: RegistrySource | null }
  | { status: 'unparsed'; source: RegistrySource | null }
  | { status: 'dropped'; reason: 'package_not_allowed' | 'source_disabled' | 'empty' };

/**
 * Runs one captured text through the pipeline. Android notifications from
 * packages outside the allowlist are dropped here and never leave memory.
 */
export function parseCapture(input: CaptureText, registry: Pick<RegistryRelease, 'sources' | 'templates'>): ParseOutcome {
  if (!input.text.trim()) return { status: 'dropped', reason: 'empty' };
  let source: RegistrySource | null = null;
  if (input.channel === 'android_notification' && input.packageName) {
    source = sourceForPackage(registry, input.packageName);
    if (!source) return { status: 'dropped', reason: 'package_not_allowed' };
  } else if (input.sourceCode) {
    source = registry.sources.find((s) => s.code === input.sourceCode) ?? null;
    if (source && !source.enabled) return { status: 'dropped', reason: 'source_disabled' };
  }
  const withSource: CaptureText = { ...input, sourceCode: source?.code ?? input.sourceCode ?? null, sourceKind: source?.kind ?? input.sourceKind ?? null };
  const parsed = parseWithTemplates(registry.templates, withSource) ?? extractHeuristic(withSource);
  return parsed ? { status: 'parsed', parsed, source } : { status: 'unparsed', source };
}

export interface CandidateMeta {
  clientId: string;
  channel: CaptureChannel;
  receivedAt: string;
  sourceCode?: string | null;
  sourcePackage?: string | null;
  /** Kept only for low-confidence results that the user may need to read again. */
  rawText?: string | null;
}

/** The batch item for a parsed capture. */
export function toCandidateInput(parsed: ParsedCapture, meta: CandidateMeta): CaptureCandidateInputRaw {
  return {
    clientId: meta.clientId,
    channel: meta.channel,
    sourceCode: meta.sourceCode || null,
    sourcePackage: meta.sourcePackage || null,
    receivedAt: meta.receivedAt,
    direction: parsed.direction,
    amountMinor: parsed.amountMinor,
    currency: 'IDR',
    occurredAt: parsed.occurredAt,
    accountHint: parsed.accountHint,
    counterpartyName: parsed.counterpartyName,
    merchant: parsed.merchant,
    channelType: parsed.channelType,
    reference: parsed.reference,
    balanceAfterMinor: parsed.balanceAfterMinor,
    feeMinor: parsed.feeMinor,
    confidence: parsed.confidence,
    parserId: parsed.parserId,
    parserVersion: parsed.parserVersion,
    rawText: meta.rawText ? meta.rawText.slice(0, 4000) : null,
  };
}

/** Low confidence: the heuristic result or any field below 0.8. */
export function isLowConfidence(parsed: Pick<ParsedCapture, 'confidence' | 'method'>): boolean {
  return parsed.method === 'heuristic' || Object.values(parsed.confidence).some((c) => c < 0.8);
}
