import { randomUUID } from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';

export const REQUEST_ID_HEADER = 'x-request-id';
export const CF_RAY_HEADER = 'cf-ray';

const REQUEST_ID_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;

const headerValue = (headers: IncomingHttpHeaders, name: string): string | undefined => {
  const value = headers[name];
  return Array.isArray(value) ? value[0] : value;
};

const validRequestId = (value: string | undefined): string | undefined =>
  value !== undefined && REQUEST_ID_PATTERN.test(value) ? value : undefined;

export const requestIdFrom = (headers: IncomingHttpHeaders): string =>
  validRequestId(headerValue(headers, CF_RAY_HEADER)) ?? validRequestId(headerValue(headers, REQUEST_ID_HEADER)) ?? randomUUID();
