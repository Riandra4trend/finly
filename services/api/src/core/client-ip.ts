import { isIP } from 'node:net';
import type { FastifyRequest } from 'fastify';
import { config } from './context.ts';

export const CF_CONNECTING_IP_HEADER = 'cf-connecting-ip';

export type TTrustProxy = boolean | string;

const TRUST_PROXY_SETTING = {
  OFF: 'false',
  ALL: 'true',
} as const;

export const trustProxySetting = (value: string): TTrustProxy => {
  const setting = value.trim();
  if (setting === '' || setting === TRUST_PROXY_SETTING.OFF) return false;
  return setting === TRUST_PROXY_SETTING.ALL ? true : setting;
};

const cloudflareClientIp = (request: FastifyRequest): string | undefined => {
  const raw = request.headers[CF_CONNECTING_IP_HEADER];
  const value = (Array.isArray(raw) ? raw[0] : raw)?.trim();
  return value !== undefined && isIP(value) !== 0 ? value : undefined;
};

export const clientIp = (request: FastifyRequest): string =>
  (config().TRUST_CF_CONNECTING_IP ? cloudflareClientIp(request) : undefined) ?? request.ip;
