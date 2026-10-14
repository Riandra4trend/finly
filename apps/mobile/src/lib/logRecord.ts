import { ApiError, failureKind, NetworkError, requestIdOf } from '@finly/api-client';

export const LOG_LEVEL = {
  DEBUG: 'debug',
  INFO: 'info',
  WARN: 'warn',
  ERROR: 'error',
} as const;

export type TLogLevel = (typeof LOG_LEVEL)[keyof typeof LOG_LEVEL];

export type TLogValue = string | number | boolean | null | undefined;

export type TLogFields = Readonly<Record<string, TLogValue>>;

export const REDACTED = '[redacted]';

const LOG_LEVEL_RANK: Readonly<Record<TLogLevel, number>> = {
  [LOG_LEVEL.DEBUG]: 10,
  [LOG_LEVEL.INFO]: 20,
  [LOG_LEVEL.WARN]: 30,
  [LOG_LEVEL.ERROR]: 40,
};

const LEVELS: readonly string[] = Object.values(LOG_LEVEL);
const SECRET_KEY = /authorization|cookie|password|passwd|secret|token|api_?key|credential|^pin$|^otp$/i;
const VERBATIM_KEY = /^(id|status|errorName|errorCode|failure|frame|component)$|Id$/;
const STACK_FRAME = /^\s*at\s|^[^\s@]*@\S+:\d+:\d+$/;

const TEXT_RULES: readonly (readonly [RegExp, string])[] = [
  [/\b(bearer|basic)\s+[\w.~+/=-]+/gi, `$1 ${REDACTED}`],
  [/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, REDACTED],
  [/\b([a-z][a-z\d+.-]*:\/\/)[^\s/:@]+:[^\s/@]+@/gi, `$1${REDACTED}@`],
  [/([?&](?:token|access_token|refresh_token|code|key|sig|signature|password)=)[^&\s#]+/gi, `$1${REDACTED}`],
  [/[\w.%+-]+@[\w-]+(?:\.[\w-]+)+/g, '[email]'],
  [/\bRp\s?\d[\d.,]*/gi, '[amount]'],
  [/\+?\d(?:[\s().-]?\d){4,}/g, '[number]'],
];

const isLogLevel = (value: string): value is TLogLevel => LEVELS.includes(value);

export const parseLogLevel = (raw: string | undefined, fallback: TLogLevel): TLogLevel => {
  const value = (raw ?? '').trim().toLowerCase();
  return isLogLevel(value) ? value : fallback;
};

export const shouldLog = (level: TLogLevel, threshold: TLogLevel): boolean => LOG_LEVEL_RANK[level] >= LOG_LEVEL_RANK[threshold];

export const scrubText = (text: string): string =>
  TEXT_RULES.reduce((current, [pattern, replacement]): string => current.replace(pattern, replacement), text);

const scrubValue = (key: string, value: TLogValue): TLogValue => {
  if (SECRET_KEY.test(key)) return REDACTED;
  return typeof value === 'string' && !VERBATIM_KEY.test(key) ? scrubText(value) : value;
};

export const scrubFields = (fields: TLogFields): TLogFields =>
  Object.fromEntries(Object.entries(fields).map(([key, value]): [string, TLogValue] => [key, scrubValue(key, value)]));

const nameOf = (value: unknown): string => (value instanceof Error ? value.name : typeof value);

const firstFrame = (stack: string | undefined): string | undefined =>
  stack
    ?.split('\n')
    .find((line): boolean => STACK_FRAME.test(line))
    ?.trim();

export const errorFields = (error: unknown): TLogFields => {
  if (error instanceof ApiError) {
    return { errorName: error.name, errorCode: error.code, status: error.status, failure: failureKind(error), requestId: requestIdOf(error) };
  }
  if (error instanceof NetworkError) return { errorName: error.name, cause: nameOf(error.cause), failure: failureKind(error) };
  if (error instanceof Error) return { errorName: error.name, frame: firstFrame(error.stack) };
  return { errorName: nameOf(error) };
};
