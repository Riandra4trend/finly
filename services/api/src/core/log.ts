export type TSerializedError = {
  name: string;
  message?: string;
  code?: string;
  pgCode?: string;
  stack?: string[];
  cause?: TSerializedError;
};

type TScrubRule = {
  pattern: RegExp;
  replacement: string;
};

const MASK = {
  AMOUNT: 'Rp [amount]',
  EMAIL: '[email]',
  NUMBER: '[number]',
  PHONE: '[phone]',
  SECRET: '[redacted]',
  TOKEN: '[token]',
} as const;

const NON_ERROR_NAME = 'NonError';
const MAX_CAUSE_DEPTH = 3;
const MAX_MESSAGE_LENGTH = 300;
const MAX_STACK_FRAMES = 15;
const PG_CODE_DEPTH = 4;
const PG_CODE_PATTERN = /^[0-9A-Z]{5}$/;
const STACK_FRAME_PATTERN = /^\s+at /;
const QUERY_PARAMS_PATTERN = /\n\s*params:[\s\S]*$/;

const SCRUB_RULES: readonly TScrubRule[] = [
  { pattern: /\b([a-z][a-z0-9+.-]*:\/\/)[^\s/@]+@/gi, replacement: `$1${MASK.SECRET}@` },
  { pattern: /([?&](?:token|sig|signature|key|api_key|apikey|secret|code|password)=)[^&\s#]+/gi, replacement: `$1${MASK.SECRET}` },
  { pattern: /\bBearer\s+[A-Za-z0-9._~+/=-]+/g, replacement: `Bearer ${MASK.TOKEN}` },
  { pattern: /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, replacement: MASK.TOKEN },
  { pattern: /\bExpo(?:nent)?PushToken\[[^\]]*\]/g, replacement: MASK.TOKEN },
  { pattern: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, replacement: MASK.EMAIL },
  { pattern: /\bRp\.?\s?\d[\d.,]*/gi, replacement: MASK.AMOUNT },
  { pattern: /(?:\+|\b)(?:62|0)8\d(?:[\s-]?\d){6,11}\b/g, replacement: MASK.PHONE },
  { pattern: /\+\d{8,15}\b/g, replacement: MASK.PHONE },
  { pattern: /\b\d{6,}\b/g, replacement: MASK.NUMBER },
];

export const scrubText = (text: string): string =>
  SCRUB_RULES.reduce((current, rule) => current.replace(rule.pattern, rule.replacement), text);

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

const stringField = (value: Record<string, unknown>, key: string): string | undefined => {
  const field = value[key];
  return typeof field === 'string' && field.length > 0 ? field : undefined;
};

export const pgErrorCode = (error: unknown): string | undefined => {
  let current: unknown = error;
  for (let depth = 0; depth < PG_CODE_DEPTH && isRecord(current); depth++) {
    const code = current['code'];
    if (typeof code === 'string' && PG_CODE_PATTERN.test(code)) return code;
    current = current['cause'];
  }
  return undefined;
};

const safeMessage = (message: string | undefined): string | undefined =>
  message === undefined ? undefined : scrubText(message.replace(QUERY_PARAMS_PATTERN, '')).slice(0, MAX_MESSAGE_LENGTH);

const stackLines = (stack: unknown): string[] => {
  if (Array.isArray(stack)) return stack.filter((frame): frame is string => typeof frame === 'string');
  return typeof stack === 'string' ? stack.split('\n') : [];
};

const stackFrames = (stack: unknown): string[] | undefined => {
  const frames = stackLines(stack)
    .filter((line) => STACK_FRAME_PATTERN.test(line) || line.startsWith('at '))
    .map((line) => line.trim())
    .slice(0, MAX_STACK_FRAMES);
  return frames.length > 0 ? frames : undefined;
};

const errorCode = (value: unknown): string | undefined =>
  typeof value === 'string' || typeof value === 'number' ? String(value) : undefined;

const serializeAt = (error: unknown, depth: number): TSerializedError => {
  if (!isRecord(error)) return { name: NON_ERROR_NAME, message: safeMessage(String(error)) };
  const cause = error['cause'];
  return {
    name: stringField(error, 'name') ?? NON_ERROR_NAME,
    message: safeMessage(stringField(error, 'message')),
    code: errorCode(error['code']),
    pgCode: depth === 0 ? (pgErrorCode(error) ?? stringField(error, 'pgCode')) : undefined,
    stack: depth === 0 ? stackFrames(error['stack']) : undefined,
    cause: cause !== undefined && depth < MAX_CAUSE_DEPTH ? serializeAt(cause, depth + 1) : undefined,
  };
};

export const serializeError = (error: unknown): TSerializedError => serializeAt(error, 0);
