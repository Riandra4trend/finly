export const NODE_ENV = {
  DEVELOPMENT: 'development',
  TEST: 'test',
  PRODUCTION: 'production',
} as const;

export type TNodeEnv = (typeof NODE_ENV)[keyof typeof NODE_ENV];

export const NODE_ENVS = [NODE_ENV.DEVELOPMENT, NODE_ENV.TEST, NODE_ENV.PRODUCTION] as const;

export const LOG_LEVEL = {
  FATAL: 'fatal',
  ERROR: 'error',
  WARN: 'warn',
  INFO: 'info',
  DEBUG: 'debug',
  TRACE: 'trace',
  SILENT: 'silent',
} as const;

export type TLogLevel = (typeof LOG_LEVEL)[keyof typeof LOG_LEVEL];

export const LOG_LEVELS = [
  LOG_LEVEL.FATAL,
  LOG_LEVEL.ERROR,
  LOG_LEVEL.WARN,
  LOG_LEVEL.INFO,
  LOG_LEVEL.DEBUG,
  LOG_LEVEL.TRACE,
  LOG_LEVEL.SILENT,
] as const;

export const defaultLogLevel = (env: TNodeEnv): TLogLevel => (env === NODE_ENV.PRODUCTION ? LOG_LEVEL.INFO : LOG_LEVEL.DEBUG);

export const defaultSeedOnStart = (env: TNodeEnv): boolean => env !== NODE_ENV.PRODUCTION;

const pick = <T extends string>(values: readonly T[], value: string | undefined): T | undefined =>
  values.find((candidate) => candidate === value);

export const nodeEnvFrom = (value: string | undefined): TNodeEnv => pick(NODE_ENVS, value) ?? NODE_ENV.DEVELOPMENT;

export const logLevelFrom = (value: string | undefined, env: TNodeEnv): TLogLevel => pick(LOG_LEVELS, value) ?? defaultLogLevel(env);
