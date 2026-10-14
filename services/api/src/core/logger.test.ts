import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import { captureLogs } from '../test/log-capture.ts';
import { LOG_LEVEL, NODE_ENV } from './env.ts';
import { createLogger, LOG_EVENT, LOG_SERVICE, loggerSettingsFromEnv, REDACTED } from './logger.ts';
import { EXIT_CODE, installProcessHandlers } from './process.ts';
import { APP_VERSION } from './version.ts';

const PRODUCTION = { NODE_ENV: NODE_ENV.PRODUCTION, LOG_LEVEL: LOG_LEVEL.INFO };

describe('createLogger', () => {
  it('writes one JSON line with level, event, service, version and env', () => {
    const logs = captureLogs();
    createLogger(PRODUCTION, logs.stream).info({ jobs: 2 }, 'scheduler_started');
    const [line] = logs.lines();
    expect(line).toMatchObject({ level: 'info', msg: 'scheduler_started', service: LOG_SERVICE, version: APP_VERSION, env: 'production', jobs: 2 });
    expect(Date.parse(String(line?.['time']))).not.toBeNaN();
  });

  it('honours the level', () => {
    const logs = captureLogs();
    const logger = createLogger(PRODUCTION, logs.stream);
    logger.debug('hidden_event');
    logger.info('shown_event');
    expect(logs.lines().map((line) => line['msg'])).toEqual(['shown_event']);
  });

  it('redacts secrets, personal data and numeric nested codes, and keeps error codes', () => {
    const logs = captureLogs();
    createLogger(PRODUCTION, logs.stream).warn(
      {
        code: 'otp_invalid',
        password: 'hunter2',
        input: { phone: '+6281234567890', email: 'andi@example.com', pin: '123456', code: '654321', token: 't', refreshToken: 'r', apiKey: 'k', installationId: 'i' },
        query: { params: ['+6281234567890'] },
        confirmation: { code: '987654321' },
        app: { code: 'version_conflict' },
        err: Object.assign(new Error('Failed query: select 1\nparams: andi@example.com'), { code: 'ECONNREFUSED' }),
      },
      'redaction_check',
    );
    const [line] = logs.lines();
    expect(line?.['confirmation']).toEqual({ code: REDACTED });
    expect(line?.['app']).toEqual({ code: 'version_conflict' });
    expect(line?.['code']).toBe('otp_invalid');
    expect(line?.['password']).toBe(REDACTED);
    expect(line?.['input']).toEqual({
      phone: REDACTED,
      email: REDACTED,
      pin: REDACTED,
      code: REDACTED,
      token: REDACTED,
      refreshToken: REDACTED,
      apiKey: REDACTED,
      installationId: REDACTED,
    });
    expect(line?.['query']).toEqual({ params: REDACTED });
    expect(line?.['err']).toMatchObject({ name: 'Error', message: 'Failed query: select 1', code: 'ECONNREFUSED' });
    expect(logs.text()).not.toContain('andi@example.com');
  });

  it('does not invent redacted fields for values that are absent', () => {
    const logs = captureLogs();
    createLogger(PRODUCTION, logs.stream).error({ err: new Error('no code here') }, 'absent_check');
    expect(logs.lines()[0]?.['err']).not.toHaveProperty('code');
  });
});

describe('loggerSettingsFromEnv', () => {
  it('defaults to info in production and debug everywhere else', () => {
    expect(loggerSettingsFromEnv({ NODE_ENV: 'production' })).toEqual({ NODE_ENV: 'production', LOG_LEVEL: 'info' });
    expect(loggerSettingsFromEnv({})).toEqual({ NODE_ENV: 'development', LOG_LEVEL: 'debug' });
    expect(loggerSettingsFromEnv({ NODE_ENV: 'test', LOG_LEVEL: 'warn' })).toEqual({ NODE_ENV: 'test', LOG_LEVEL: 'warn' });
    expect(loggerSettingsFromEnv({ LOG_LEVEL: 'verbose' }).LOG_LEVEL).toBe('debug');
  });
});

describe('installProcessHandlers', () => {
  it.each([
    ['unhandledRejection', LOG_EVENT.UNHANDLED_REJECTION],
    ['uncaughtException', LOG_EVENT.UNCAUGHT_EXCEPTION],
  ])('writes %s as one fatal JSON line and exits with 1', (event, logEvent) => {
    const logs = captureLogs();
    const target = new EventEmitter();
    const exit = vi.fn();
    installProcessHandlers(target, createLogger(PRODUCTION, logs.stream), exit);
    target.emit(event, Object.assign(new Error('connection lost'), { code: 'ECONNRESET' }));
    expect(logs.lines()).toEqual([expect.objectContaining({ level: 'fatal', msg: logEvent, err: expect.objectContaining({ code: 'ECONNRESET' }) })]);
    expect(exit).toHaveBeenCalledWith(EXIT_CODE.FAILURE);
  });
});
