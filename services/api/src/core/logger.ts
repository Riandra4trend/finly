import pino, { type DestinationStream, type Logger, type LoggerOptions, type TransportSingleOptions } from 'pino';
import { logLevelFrom, NODE_ENV, nodeEnvFrom, type TLogLevel, type TNodeEnv } from './env.ts';
import { serializeError } from './log.ts';
import { APP_VERSION } from './version.ts';

export type TLogger = Logger;

export type TLoggerSettings = {
  NODE_ENV: TNodeEnv;
  LOG_LEVEL: TLogLevel;
};

type TRequestSummarySource = {
  id: string;
  method: string;
  routeOptions?: { url?: string };
};

type TRequestSummary = {
  id: string;
  method: string;
  route: string;
};

type TResponseSummary = {
  statusCode: number;
};

export const LOG_SERVICE = 'finly-api';

export const LOG_EVENT = {
  DATABASE_BOOTSTRAP: 'database_bootstrap',
  REQUEST_COMPLETED: 'request_completed',
  SEED_COMPLETED: 'seed_completed',
  SEED_DEMO_SIGN_IN: 'seed_demo_sign_in',
  SEED_RESET: 'seed_reset',
  SEED_STEP_FAILED: 'seed_step_failed',
  SEED_STEP_STARTED: 'seed_step_started',
  SERVER_LISTENING: 'server_listening',
  SHUTDOWN_CLOSE_FAILED: 'shutdown_close_failed',
  SHUTDOWN_COMPLETED: 'shutdown_completed',
  SHUTDOWN_STARTED: 'shutdown_started',
  UNCAUGHT_EXCEPTION: 'uncaught_exception',
  UNHANDLED_REJECTION: 'unhandled_rejection',
} as const;

export const REDACTED = '[redacted]';

const UNMATCHED_ROUTE = 'unmatched';
const CODE_KEY = 'code';
const IDENTIFIER_CODE_PATTERN = /^[A-Za-z][A-Za-z0-9_.:-]*$/;
const PRETTY_TARGET = 'pino-pretty';

const SENSITIVE_HEADERS = ['authorization', 'cookie', 'x-step-up-token', 'x-finly-inbound-secret', 'x-installation-id'] as const;

const SENSITIVE_KEYS = [
  'accessToken',
  'apiKey',
  'authorization',
  'cookie',
  'destination',
  'email',
  'installationId',
  'params',
  'password',
  'phone',
  'pin',
  'refreshToken',
  'secret',
  'stepUpToken',
  'token',
] as const;

export const REDACT_PATHS: readonly string[] = [
  ...SENSITIVE_HEADERS.map((header) => `req.headers["${header}"]`),
  ...SENSITIVE_KEYS,
  ...SENSITIVE_KEYS.map((key) => `*.${key}`),
  `*.${CODE_KEY}`,
];

const isIdentifierCode = (value: unknown): boolean => typeof value === 'string' && IDENTIFIER_CODE_PATTERN.test(value);

const keepsValue = (value: unknown, path: string[]): boolean => value === undefined || (path.at(-1) === CODE_KEY && isIdentifierCode(value));

const censor = (value: unknown, path: string[]): unknown => (keepsValue(value, path) ? value : REDACTED);

const requestSummary = (request: TRequestSummarySource): TRequestSummary => ({
  id: request.id,
  method: request.method,
  route: request.routeOptions?.url ?? UNMATCHED_ROUTE,
});

const responseSummary = (reply: TResponseSummary): TResponseSummary => ({ statusCode: reply.statusCode });

const levelLabel = (label: string): Record<string, string> => ({ level: label });

const PRETTY_TRANSPORT: TransportSingleOptions = {
  target: PRETTY_TARGET,
  options: { translateTime: 'HH:MM:ss', ignore: 'pid,hostname,service,version,env' },
};

const prettyAvailable = (): boolean => {
  try {
    import.meta.resolve(PRETTY_TARGET);
    return true;
  } catch {
    return false;
  }
};

const usePretty = (settings: TLoggerSettings): boolean =>
  settings.NODE_ENV === NODE_ENV.DEVELOPMENT && process.stdout.isTTY === true && prettyAvailable();

const baseOptions = (settings: TLoggerSettings): LoggerOptions => ({
  level: settings.LOG_LEVEL,
  base: { service: LOG_SERVICE, version: APP_VERSION, env: settings.NODE_ENV },
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: { paths: [...REDACT_PATHS], censor },
  serializers: { err: serializeError, error: serializeError, req: requestSummary, res: responseSummary },
});

export const loggerSettingsFromEnv = (env: Record<string, string | undefined>): TLoggerSettings => {
  const nodeEnv = nodeEnvFrom(env['NODE_ENV']);
  return { NODE_ENV: nodeEnv, LOG_LEVEL: logLevelFrom(env['LOG_LEVEL'], nodeEnv) };
};

export const createLogger = (settings: TLoggerSettings, destination?: DestinationStream): TLogger => {
  const options = baseOptions(settings);
  if (destination) return pino({ ...options, formatters: { level: levelLabel } }, destination);
  if (usePretty(settings)) return pino({ ...options, transport: PRETTY_TRANSPORT });
  return pino({ ...options, formatters: { level: levelLabel } });
};
