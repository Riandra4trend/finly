// The process-wide application context: configuration, database and logger.
// main.ts and the test helpers set it once before any route or job runs.
import type { Database } from '@finly/db';
import type { Config } from '../config.ts';
import { createLogger, loggerSettingsFromEnv } from './logger.ts';

export interface Logger {
  info(obj: object | string, msg?: string): void;
  warn(obj: object | string, msg?: string): void;
  error(obj: object | string, msg?: string): void;
  debug(obj: object | string, msg?: string): void;
}

export interface AppContext {
  config: Config;
  database: Database;
  log: Logger;
}

let current: AppContext | null = null;

export function setContext(context: AppContext): void {
  current = context;
}

export function getContext(): AppContext {
  if (!current) throw new Error('App context is not initialized');
  return current;
}

export function config(): Config {
  return getContext().config;
}

let fallback: Logger | null = null;

/** The context logger, or a JSON logger configured from the environment before the context exists. */
export function log(): Logger {
  if (current) return current.log;
  fallback ??= createLogger(loggerSettingsFromEnv(process.env));
  return fallback;
}
