import { CaptureChannel, CaptureChannelType, Direction, IsoDateTime } from '@finly/validation';
import { z } from 'zod';

import { parseCapture, type RegistrySource } from './pipeline.ts';
import { AUTO_CONFIRM_MIN_CONFIDENCE, type ParsedCapture, type ParserTemplate } from './template.ts';

export const SAMPLE_PROBLEM = {
  UNREDACTED_NUMBER: 'unredacted_number',
  UNREDACTED_PHONE: 'unredacted_phone',
  UNREDACTED_EMAIL: 'unredacted_email',
  NOT_PARSED: 'not_parsed',
  WRONG_TEMPLATE: 'wrong_template',
  FIELD_MISMATCH: 'field_mismatch',
  LOW_CONFIDENCE: 'low_confidence',
} as const;

export type TSampleProblem = (typeof SAMPLE_PROBLEM)[keyof typeof SAMPLE_PROBLEM];

export type TSampleFinding = { problem: TSampleProblem; field?: string };

export const SAMPLE_CONSENT = {
  OWNER: 'owner',
  CONTRIBUTOR: 'contributor',
} as const;

export const SOURCE_PROBLEM = {
  UNKNOWN_SOURCE: 'unknown_source',
  UNVERIFIED_PACKAGE: 'unverified_package',
  UNVERIFIED_SENDER: 'unverified_sender',
} as const;

export type TSourceProblem = (typeof SOURCE_PROBLEM)[keyof typeof SOURCE_PROBLEM];

export type TSourceMismatch = { id: string; problem: TSourceProblem; value: string | null };

/** The verified identifiers of one capture source, as `CAPTURE_SOURCE_SEED` in `@finly/db` holds them. */
export type TVerifiedSource = { code: string; androidPackages: readonly string[]; emailSenderDomains?: readonly string[] };

const ExpectedFields = z.object({
  parserId: z.string().min(1),
  direction: Direction,
  amountMinor: z.number().int().positive(),
  channelType: CaptureChannelType.nullish(),
  occurredAt: IsoDateTime.nullish(),
  accountHint: z.string().nullish(),
  counterpartyName: z.string().nullish(),
  merchant: z.string().nullish(),
  reference: z.string().nullish(),
  feeMinor: z.number().int().nullish(),
  balanceAfterMinor: z.number().int().nullish(),
});

export const CorpusSample = z.object({
  /** "<source>.<kind>.<channel>.<n>", for example "bca.qris.notification.1". */
  id: z.string().regex(/^[a-z0-9_.-]+$/).max(80),
  sourceCode: z.string().min(1).max(40),
  sourceKind: z.enum(['bank', 'ewallet']),
  channel: CaptureChannel,
  /** Android notifications: the package that posted it (a verified identifier). */
  packageName: z.string().max(120).nullish(),
  /** Emails: the From domain whose DKIM signature passed on the original message. */
  senderDomain: z.string().max(120).nullish(),
  title: z.string().max(200).nullish(),
  text: z.string().min(1).max(4000),
  receivedAt: IsoDateTime,
  timeZone: z.string().default('Asia/Jakarta'),
  /** Long numbers that were replaced with made-up values (references, transaction ids), written as in the text. */
  syntheticNumbers: z.array(z.string().regex(/^\d(?:[ -]?\d)+$/)).default([]),
  consent: z.object({ by: z.enum([SAMPLE_CONSENT.OWNER, SAMPLE_CONSENT.CONTRIBUTOR]), reference: z.string().min(1).max(120) }),
  expected: ExpectedFields,
});
export type TCorpusSample = z.infer<typeof CorpusSample>;
export type TCorpusSampleInput = z.input<typeof CorpusSample>;

type TScan = { rest: string; problems: TSampleProblem[] };

const CONTACT_RULES: readonly { problem: TSampleProblem; pattern: RegExp }[] = [
  { problem: SAMPLE_PROBLEM.UNREDACTED_PHONE, pattern: /(?:\+62|\b62|\b0)8\d{2}[-\s.]?\d{3,4}[-\s.]?\d{2,5}\b/g },
  { problem: SAMPLE_PROBLEM.UNREDACTED_EMAIL, pattern: /[\w.+-]+@(?![\w-]+\.example\b)[\w-]+(?:\.[\w-]+)+/gi },
];

/** Dates and times, whose digits would otherwise join a neighbouring number ("13-10-2026 09:41"). */
const DATES_AND_TIMES: readonly RegExp[] = [/\b\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}\b/g, /\b\d{1,2}[:.]\d{2}(?:[:.]\d{2})?\b/g];

/** Ten or more digits, also when single spaces or hyphens group them; dots and commas group amounts, so they end a run. */
const LONG_NUMBER = /\d(?:[ -]?\d){9,}/;

const blank = (text: string, pattern: RegExp): string => text.replace(pattern, ' ');

/** What still looks like personal data: full account, card, virtual-account or phone numbers and email addresses (names are checked by a person). */
export const findUnredacted = (text: string, syntheticNumbers: readonly string[] = []): TSampleProblem[] => {
  const start: TScan = { rest: syntheticNumbers.reduce((rest, n): string => rest.split(n).join(' '), text), problems: [] };
  const contacts = CONTACT_RULES.reduce((scan, rule): TScan => {
    const rest = blank(scan.rest, rule.pattern);
    return { rest, problems: rest === scan.rest ? scan.problems : [...scan.problems, rule.problem] };
  }, start);
  const digits = DATES_AND_TIMES.reduce(blank, contacts.rest);
  return LONG_NUMBER.test(digits) ? [...contacts.problems, SAMPLE_PROBLEM.UNREDACTED_NUMBER] : contacts.problems;
};

/** A registry with the samples' own sources, so a template is checked against the packages and domains it names. */
export const corpusRegistry = (samples: readonly TCorpusSample[], templates: readonly ParserTemplate[]): { sources: RegistrySource[]; templates: ParserTemplate[] } => {
  const codes = [...new Set(samples.map((s): string => s.sourceCode))];
  const sources = codes.map((code): RegistrySource => {
    const own = samples.filter((s): boolean => s.sourceCode === code);
    return {
      code,
      name: code,
      kind: own[0]?.sourceKind ?? 'bank',
      androidPackages: [...new Set(own.flatMap((s): string[] => (s.packageName ? [s.packageName] : [])))],
      emailSenderDomains: [...new Set(own.flatMap((s): string[] => (s.senderDomain ? [s.senderDomain] : [])))],
      verified: true,
      isDemo: false,
      enabled: true,
    };
  });
  return { sources, templates: [...templates] };
};

const unknownSource = (id: string, code: string): TSourceMismatch[] => [{ id, problem: SOURCE_PROBLEM.UNKNOWN_SOURCE, value: code }];

const templateMismatches = (template: ParserTemplate, source: TVerifiedSource | undefined): TSourceMismatch[] => {
  if (!source) return unknownSource(template.id, template.sourceCode);
  return (template.match.packages ?? [])
    .filter((name): boolean => !source.androidPackages.includes(name))
    .map((name): TSourceMismatch => ({ id: template.id, problem: SOURCE_PROBLEM.UNVERIFIED_PACKAGE, value: name }));
};

const sampleMismatches = (sample: TCorpusSample, source: TVerifiedSource | undefined): TSourceMismatch[] => {
  if (!source) return unknownSource(sample.id, sample.sourceCode);
  const packageName = sample.packageName ?? null;
  const senderDomain = sample.senderDomain ?? null;
  const packageVerified = sample.channel !== CaptureChannel.enum.android_notification || (packageName !== null && source.androidPackages.includes(packageName));
  const senderVerified = sample.channel !== CaptureChannel.enum.email || (senderDomain !== null && (source.emailSenderDomains ?? []).includes(senderDomain));
  return [
    ...(packageVerified ? [] : [{ id: sample.id, problem: SOURCE_PROBLEM.UNVERIFIED_PACKAGE, value: packageName }]),
    ...(senderVerified ? [] : [{ id: sample.id, problem: SOURCE_PROBLEM.UNVERIFIED_SENDER, value: senderDomain }]),
  ];
};

/** Templates and samples that could never apply in production: an unknown source, or a package or sender domain that source has not verified. */
export const sourceMismatches = (templates: readonly ParserTemplate[], samples: readonly TCorpusSample[], sources: readonly TVerifiedSource[]): TSourceMismatch[] => {
  const byCode = new Map(sources.map((s): [string, TVerifiedSource] => [s.code, s]));
  return [
    ...templates.flatMap((t): TSourceMismatch[] => templateMismatches(t, byCode.get(t.sourceCode))),
    ...samples.flatMap((s): TSourceMismatch[] => sampleMismatches(s, byCode.get(s.sourceCode))),
  ];
};

const sameValue = (field: string, actual: unknown, expected: unknown): boolean => {
  if (field === 'occurredAt' && typeof actual === 'string' && typeof expected === 'string') return Date.parse(actual) === Date.parse(expected);
  return actual === expected;
};

const mismatches = (parsed: ParsedCapture, expected: TCorpusSample['expected']): TSampleFinding[] =>
  Object.entries(expected)
    .filter(([field, value]): boolean => field !== 'parserId' && value !== undefined && !sameValue(field, parsed[field as keyof ParsedCapture], value))
    .map(([field]): TSampleFinding => ({ problem: SAMPLE_PROBLEM.FIELD_MISMATCH, field }));

/** Everything wrong with one sample; an empty list means its template reads it as expected. */
export const checkSample = (sample: TCorpusSample, registry: { sources: RegistrySource[]; templates: ParserTemplate[] }): TSampleFinding[] => {
  const unredacted = [...findUnredacted(sample.text, sample.syntheticNumbers), ...findUnredacted(sample.title ?? '', sample.syntheticNumbers)];
  const findings: TSampleFinding[] = [...new Set(unredacted)].map((problem): TSampleFinding => ({ problem }));
  const outcome = parseCapture(
    {
      text: sample.text,
      title: sample.title ?? null,
      channel: sample.channel,
      packageName: sample.packageName ?? null,
      sourceCode: sample.sourceCode,
      receivedAt: sample.receivedAt,
      timeZone: sample.timeZone,
    },
    registry,
  );
  if (outcome.status !== 'parsed') return [...findings, { problem: SAMPLE_PROBLEM.NOT_PARSED }];
  const parsed = outcome.parsed;
  if (parsed.method !== 'template' || parsed.parserId !== sample.expected.parserId) return [...findings, { problem: SAMPLE_PROBLEM.WRONG_TEMPLATE, field: parsed.parserId }];
  const confident = Math.min(parsed.confidence.amount ?? 0, parsed.confidence.direction ?? 0) >= AUTO_CONFIRM_MIN_CONFIDENCE;
  return [...findings, ...mismatches(parsed, sample.expected), ...(confident ? [] : [{ problem: SAMPLE_PROBLEM.LOW_CONFIDENCE }])];
};
