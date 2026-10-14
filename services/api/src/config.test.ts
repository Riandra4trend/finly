import type { Database } from '@finly/db';
import type { FastifyRequest } from 'fastify';
import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.ts';
import { clientIp, trustProxySetting } from './core/client-ip.ts';
import { setContext } from './core/context.ts';
import { DEPLOYMENT_WARNING, deploymentWarnings } from './core/deployment.ts';
import { defaultSeedOnStart, NODE_ENV } from './core/env.ts';

const PRODUCTION_SECRETS = {
  NODE_ENV: 'production',
  FINLY_JWT_SECRET: 'j'.repeat(40),
  FINLY_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
  FINLY_BLIND_INDEX_KEY: 'b'.repeat(20),
  FINLY_FILE_URL_SECRET: 'f'.repeat(20),
};

const silent = { info: (): void => {}, warn: (): void => {}, error: (): void => {}, debug: (): void => {} };

const requestFrom = (ip: string, headers: Record<string, string>): FastifyRequest => ({ ip, headers }) as unknown as FastifyRequest;

const useConfig = (env: Record<string, string>): void => {
  setContext({ config: loadConfig({ NODE_ENV: 'test', ...env }), database: undefined as unknown as Database, log: silent });
};

describe('loadConfig defaults', () => {
  it('logs at debug outside production unless LOG_LEVEL says otherwise', () => {
    expect(loadConfig({}).LOG_LEVEL).toBe('debug');
    expect(loadConfig({ NODE_ENV: 'test' }).LOG_LEVEL).toBe('debug');
    expect(loadConfig({ LOG_LEVEL: 'warn' }).LOG_LEVEL).toBe('warn');
    expect(() => loadConfig({ LOG_LEVEL: 'verbose' })).toThrow('Invalid configuration: LOG_LEVEL');
  });

  it('seeds at start outside production only, unless SEED_ON_START says otherwise', () => {
    expect(loadConfig({}).SEED_ON_START).toBe(true);
    expect(loadConfig({ SEED_ON_START: 'false' }).SEED_ON_START).toBe(false);
    expect(defaultSeedOnStart(NODE_ENV.PRODUCTION)).toBe(false);
    expect(defaultSeedOnStart(NODE_ENV.DEVELOPMENT)).toBe(true);
  });
});

describe('CORS origins', () => {
  it('accepts "*" in development and a list of origins', () => {
    expect(loadConfig({}).CORS_ORIGINS).toBe('*');
    expect(loadConfig({ CORS_ORIGINS: 'https://finly.weaveward.com, http://localhost:8081' }).CORS_ORIGINS).toContain('finly.weaveward.com');
  });

  it('refuses entries that are not origins', () => {
    expect(() => loadConfig({ CORS_ORIGINS: 'https://finly.weaveward.com/' })).toThrow('CORS_ORIGINS');
    expect(() => loadConfig({ CORS_ORIGINS: 'finly.weaveward.com' })).toThrow('CORS_ORIGINS');
    expect(() => loadConfig({ CORS_ORIGINS: ' ' })).toThrow('CORS_ORIGINS');
  });

  it('refuses "*" in production before anything else', () => {
    expect(() => loadConfig({ ...PRODUCTION_SECRETS, CORS_ORIGINS: '*' })).toThrow('CORS_ORIGINS must list the app origins in production');
    expect(() => loadConfig({ ...PRODUCTION_SECRETS, CORS_ORIGINS: 'https://finly.weaveward.com' })).toThrow('The dev OTP provider is not allowed in production');
  });
});

describe('client address', () => {
  it('parses TRUST_PROXY', () => {
    expect(trustProxySetting('false')).toBe(false);
    expect(trustProxySetting('')).toBe(false);
    expect(trustProxySetting('true')).toBe(true);
    expect(trustProxySetting(' loopback, 172.16.0.0/12 ')).toBe('loopback, 172.16.0.0/12');
  });

  it('reads CF-Connecting-IP only when the API sits behind Cloudflare', () => {
    useConfig({ TRUST_CF_CONNECTING_IP: 'true' });
    expect(clientIp(requestFrom('172.18.0.2', { 'cf-connecting-ip': '203.0.113.7' }))).toBe('203.0.113.7');
    expect(clientIp(requestFrom('172.18.0.2', { 'cf-connecting-ip': 'not-an-ip' }))).toBe('172.18.0.2');
    useConfig({});
    expect(clientIp(requestFrom('172.18.0.2', { 'cf-connecting-ip': '203.0.113.7' }))).toBe('172.18.0.2');
  });
});

describe('deployment warnings', () => {
  it('warns when a public URL runs open CORS or development mode', () => {
    const local = loadConfig({});
    expect(deploymentWarnings(local)).toEqual([]);
    const staging = loadConfig({ PUBLIC_API_URL: 'https://finly-api.weaveward.com' });
    expect(deploymentWarnings(staging)).toEqual([DEPLOYMENT_WARNING.CORS_ALLOWS_ANY_ORIGIN, DEPLOYMENT_WARNING.DEV_MODE_ON_PUBLIC_URL]);
    const locked = loadConfig({ PUBLIC_API_URL: 'https://finly-api.weaveward.com', CORS_ORIGINS: 'https://finly.weaveward.com' });
    expect(deploymentWarnings(locked)).toEqual([DEPLOYMENT_WARNING.DEV_MODE_ON_PUBLIC_URL]);
  });
});
