import type { EventEmitter } from 'node:events';
import { LOG_EVENT } from './logger.ts';

export const EXIT_CODE = {
  OK: 0,
  FAILURE: 1,
} as const;

export type TExitCode = (typeof EXIT_CODE)[keyof typeof EXIT_CODE];

export type TFatalLogger = {
  fatal: (obj: object, msg: string) => void;
};

export type TExit = (code: TExitCode) => void;

const PROCESS_EVENT = {
  UNCAUGHT_EXCEPTION: 'uncaughtException',
  UNHANDLED_REJECTION: 'unhandledRejection',
} as const;

export const installProcessHandlers = (target: EventEmitter, logger: TFatalLogger, exit: TExit): void => {
  target.on(PROCESS_EVENT.UNHANDLED_REJECTION, (reason: unknown): void => {
    logger.fatal({ err: reason }, LOG_EVENT.UNHANDLED_REJECTION);
    exit(EXIT_CODE.FAILURE);
  });
  target.on(PROCESS_EVENT.UNCAUGHT_EXCEPTION, (error: unknown): void => {
    logger.fatal({ err: error }, LOG_EVENT.UNCAUGHT_EXCEPTION);
    exit(EXIT_CODE.FAILURE);
  });
};
