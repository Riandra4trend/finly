// Parser templates are data (F1 item 2): match conditions, regular expressions
// with named groups, and the normalizers in normalize.ts. The server serves
// them in the source registry release; the phone caches and interprets them.
import { CaptureChannel, CaptureChannelType, Direction } from '@finly/validation';
import { z } from 'zod';
import {
  cleanName,
  cleanReference,
  normalizeAccountHint,
  normalizeAmount,
  normalizeDateTime,
  normalizeDirectionWord,
  normalizeSpace,
} from './normalize.ts';

/** Named groups a pattern may use. */
export const TEMPLATE_GROUPS = ['amount', 'direction', 'date', 'time', 'account', 'counterparty', 'merchant', 'reference', 'balance', 'fee'] as const;

function compiles(source: string, flags = ''): boolean {
  try {
    new RegExp(source, flags);
    return true;
  } catch {
    return false;
  }
}

const RegexSource = z.string().min(1).max(2000).refine((s) => compiles(s), 'invalid_regex');
const Flags = z.string().regex(/^[imsu]*$/).default('i');

export const TemplatePattern = z
  .object({
    regex: RegexSource,
    flags: Flags,
    /** Fixed direction when the pattern itself implies it (no `direction` group). */
    direction: Direction.optional(),
    channelType: CaptureChannelType.optional(),
  })
  .refine((p) => compiles(p.regex, p.flags), 'invalid_regex')
  .refine((p) => p.regex.includes('(?<amount>'), 'pattern_needs_amount_group');

export const ParserTemplate = z.object({
  /** Stable id, for example "demo_bank.notif". */
  id: z.string().regex(/^[a-z0-9_.-]+$/).max(80),
  version: z.string().max(20),
  sourceCode: z.string().max(40),
  /** DEMO templates read synthetic formats only; real bank formats need real samples (GAP-045). */
  demo: z.boolean().default(false),
  /** Kill switch. */
  enabled: z.boolean().default(true),
  channels: z.array(CaptureChannel).min(1),
  match: z
    .object({
      /** Android packages that may use this template (verified identifiers only). */
      packages: z.array(z.string().max(120)).optional(),
      titleRegex: RegexSource.optional(),
      /** Must match somewhere in the body. */
      textRegex: RegexSource.optional(),
      /** At least one keyword (case-insensitive) must appear in the title or body. */
      anyKeywords: z.array(z.string().min(1).max(60)).optional(),
    })
    .default({}),
  patterns: z.array(TemplatePattern).min(1).max(20),
  /** Maps the `direction` group ("Debit", "CR") when the default words are not enough. */
  directionWords: z.record(z.string().max(40), Direction).optional(),
  /** Confidence of a full match (0..1). */
  confidence: z.number().min(0).max(1).default(0.95),
});
export type ParserTemplate = z.infer<typeof ParserTemplate>;
export type ParserTemplateInput = z.input<typeof ParserTemplate>;

/** An auto-confirm rule may record a capture only when its amount and direction reach this confidence; the heuristic extractor never does. */
export const AUTO_CONFIRM_MIN_CONFIDENCE = 0.9;

/** One captured text as the listener, a share or an email gives it. */
export interface CaptureText {
  text: string;
  title?: string | null;
  channel: CaptureChannel;
  receivedAt: string;
  packageName?: string | null;
  sourceCode?: string | null;
  sourceKind?: 'bank' | 'ewallet' | null;
  timeZone?: string | null;
}

/** Fields of a normalized candidate (F1 item 5) before ids and provenance are added. */
export interface ParsedCapture {
  direction: Direction;
  amountMinor: number;
  currency: 'IDR';
  occurredAt: string | null;
  accountHint: string | null;
  counterpartyName: string | null;
  merchant: string | null;
  channelType: CaptureChannelType | null;
  reference: string | null;
  balanceAfterMinor: number | null;
  feeMinor: number | null;
  /** Per-field confidence 0..1. */
  confidence: Record<string, number>;
  parserId: string;
  parserVersion: string;
  method: 'template' | 'heuristic';
}

function templateApplies(t: ParserTemplate, input: CaptureText, body: string, title: string): boolean {
  if (!t.enabled || !t.channels.includes(input.channel)) return false;
  if (input.sourceCode && input.sourceCode !== t.sourceCode) return false;
  const m = t.match;
  if (m.packages?.length && !(input.packageName && m.packages.includes(input.packageName))) return false;
  if (m.titleRegex && !new RegExp(m.titleRegex, 'i').test(title)) return false;
  if (m.textRegex && !new RegExp(m.textRegex, 'i').test(body)) return false;
  if (m.anyKeywords?.length) {
    const hay = `${title} ${body}`.toLowerCase();
    if (!m.anyKeywords.some((k) => hay.includes(k.toLowerCase()))) return false;
  }
  return true;
}

/** Applies one template; null when it does not match or yields no amount and direction. */
export function applyTemplate(template: ParserTemplate, input: CaptureText): ParsedCapture | null {
  const body = normalizeSpace(input.text);
  const title = normalizeSpace(input.title ?? '');
  if (!templateApplies(template, input, body, title)) return null;
  for (const pattern of template.patterns) {
    const match = new RegExp(pattern.regex, pattern.flags).exec(body);
    const g = match?.groups;
    if (!g) continue;
    const amountMinor = normalizeAmount(g.amount);
    const direction = pattern.direction ?? normalizeDirectionWord(g.direction, template.directionWords);
    if (amountMinor === null || !direction) continue;
    const occurredAt = normalizeDateTime(g.date, g.time, { receivedAt: input.receivedAt, timeZone: input.timeZone });
    const c = template.confidence;
    const confidence: Record<string, number> = { amount: c, direction: c, overall: c };
    if (occurredAt) confidence.occurredAt = c;
    return {
      direction,
      amountMinor,
      currency: 'IDR',
      occurredAt,
      accountHint: normalizeAccountHint(g.account),
      counterpartyName: cleanName(g.counterparty),
      merchant: cleanName(g.merchant),
      channelType: pattern.channelType ?? null,
      reference: cleanReference(g.reference),
      balanceAfterMinor: normalizeAmount(g.balance),
      feeMinor: normalizeAmount(g.fee),
      confidence,
      parserId: template.id,
      parserVersion: template.version,
      method: 'template',
    };
  }
  return null;
}

/** The first matching template in order wins. */
export function parseWithTemplates(templates: readonly ParserTemplate[], input: CaptureText): ParsedCapture | null {
  for (const t of templates) {
    const result = applyTemplate(t, input);
    if (result) return result;
  }
  return null;
}
