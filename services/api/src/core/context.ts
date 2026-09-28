// The process-wide application context: configuration, database and logger.
// main.ts and the test helpers set it once before any route or job runs.
import type { Database } from '@finly/db';
import type { Config } from '../config.ts';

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

export function log(): Logger {
  return current?.log ?? consoleLogger;
}

export const consoleLogger: Logger = {
  info: (o, m) => console.log(m ?? o),
  warn: (o, m) => console.warn(m ?? o),
  error: (o, m) => console.error(m ?? o),
  debug: () => {},
};
