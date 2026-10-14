import { PROBLEM_CODE, problemCodeForStatus } from '@finly/validation';

import { ApiError, NetworkError, type Problem } from './errors.ts';

export const FAILURE_KIND = {
  OFFLINE: 'offline',
  UNREACHABLE: 'unreachable',
  NETWORK: 'network',
  UNAVAILABLE: 'unavailable',
  SERVER: 'server',
  REJECTED: 'rejected',
  UNKNOWN: 'unknown',
} as const;

export type TFailureKind = (typeof FAILURE_KIND)[keyof typeof FAILURE_KIND];

export type TNetworkFailureKind = typeof FAILURE_KIND.OFFLINE | typeof FAILURE_KIND.UNREACHABLE | typeof FAILURE_KIND.NETWORK;

export const REQUEST_ID_HEADER = {
  REQUEST_ID: 'x-request-id',
  CF_RAY: 'cf-ray',
} as const;

const SERVER_ERROR_FLOOR = 500;
const CLIENT_ERROR_FLOOR = 400;
const ABORT_ERROR_NAME = 'AbortError';

type TNavigatorGlobal = { navigator?: { onLine?: unknown } };
type TNamed = { name?: unknown };

const textOrUndefined = (value: unknown): string | undefined =>
  typeof value === 'string' && value.length > 0 ? value : undefined;

export const isUnavailableStatus = (status: number): boolean => problemCodeForStatus(status) === PROBLEM_CODE.UNAVAILABLE;

export const deviceOnline = (): boolean | undefined => {
  const onLine = (globalThis as TNavigatorGlobal).navigator?.onLine;
  return typeof onLine === 'boolean' ? onLine : undefined;
};

export const networkFailureKind = (): TNetworkFailureKind => {
  const online = deviceOnline();
  if (online === undefined) return FAILURE_KIND.NETWORK;
  return online ? FAILURE_KIND.UNREACHABLE : FAILURE_KIND.OFFLINE;
};

export const statusFailureKind = (status: number): TFailureKind => {
  if (isUnavailableStatus(status)) return FAILURE_KIND.UNAVAILABLE;
  if (status >= SERVER_ERROR_FLOOR) return FAILURE_KIND.SERVER;
  if (status >= CLIENT_ERROR_FLOOR) return FAILURE_KIND.REJECTED;
  return FAILURE_KIND.UNKNOWN;
};

export const failureKind = (error: unknown): TFailureKind => {
  if (error instanceof ApiError) return statusFailureKind(error.status);
  if (error instanceof NetworkError) return networkFailureKind();
  return FAILURE_KIND.UNKNOWN;
};

export const isAbortError = (error: unknown): boolean => {
  const target = error instanceof NetworkError ? error.cause : error;
  return typeof target === 'object' && target !== null && (target as TNamed).name === ABORT_ERROR_NAME;
};

export const requestIdOf = (error: unknown): string | undefined =>
  error instanceof ApiError ? (textOrUndefined(error.problem.requestId) ?? textOrUndefined(error.problem.traceId)) : undefined;

export const withRequestId = (problem: Problem, headers: Headers): Problem => {
  const requestId =
    textOrUndefined(problem.requestId) ??
    textOrUndefined(problem.traceId) ??
    textOrUndefined(headers.get(REQUEST_ID_HEADER.REQUEST_ID)) ??
    textOrUndefined(headers.get(REQUEST_ID_HEADER.CF_RAY));
  return requestId === undefined ? problem : { ...problem, requestId };
};
