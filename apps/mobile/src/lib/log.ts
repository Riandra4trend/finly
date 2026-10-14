import { Platform } from 'react-native';

import { APP_ENV, APP_VERSION, IS_DEV, LOG_THRESHOLD } from '@/config';

import type { TLogEvent } from './logEvent';
import { errorFields, LOG_LEVEL, scrubFields, shouldLog, type TLogFields, type TLogLevel } from './logRecord';

const SERVICE = 'finly-app';
const DEV_PREFIX = '[finly]';

type TSink = (...data: unknown[]) => void;

const RELEASE_SINK: Readonly<Record<TLogLevel, TSink>> = {
  [LOG_LEVEL.DEBUG]: (...data): void => console.debug(...data),
  [LOG_LEVEL.INFO]: (...data): void => console.info(...data),
  [LOG_LEVEL.WARN]: (...data): void => console.warn(...data),
  [LOG_LEVEL.ERROR]: (...data): void => console.error(...data),
};

const DEV_SINK: Readonly<Record<TLogLevel, TSink>> = {
  [LOG_LEVEL.DEBUG]: (...data): void => console.log(...data),
  [LOG_LEVEL.INFO]: (...data): void => console.log(...data),
  [LOG_LEVEL.WARN]: (...data): void => console.warn(...data),
  [LOG_LEVEL.ERROR]: (...data): void => console.warn(...data),
};

const write = (level: TLogLevel, event: TLogEvent, fields: TLogFields): void => {
  if (!shouldLog(level, LOG_THRESHOLD)) return;
  const safe = scrubFields(fields);
  if (IS_DEV) {
    DEV_SINK[level](`${DEV_PREFIX} ${level} ${event}`, safe);
    return;
  }
  const record = { time: new Date().toISOString(), level, event, service: SERVICE, version: APP_VERSION, env: APP_ENV, platform: Platform.OS, ...safe };
  RELEASE_SINK[level](JSON.stringify(record));
};

export const log = {
  debug: (event: TLogEvent, fields: TLogFields = {}): void => write(LOG_LEVEL.DEBUG, event, fields),
  info: (event: TLogEvent, fields: TLogFields = {}): void => write(LOG_LEVEL.INFO, event, fields),
  warn: (event: TLogEvent, fields: TLogFields = {}): void => write(LOG_LEVEL.WARN, event, fields),
  error: (event: TLogEvent, fields: TLogFields = {}): void => write(LOG_LEVEL.ERROR, event, fields),
} as const;

export const reportError = (event: TLogEvent, error: unknown, fields: TLogFields = {}): void =>
  write(LOG_LEVEL.ERROR, event, { ...errorFields(error), ...fields });
