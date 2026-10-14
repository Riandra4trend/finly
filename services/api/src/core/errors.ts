// RFC 9457 problem details with stable snake_case codes. Error bodies never
// carry amounts, names, account numbers or captured text (AGENTS.md).
import type { FastifyError, FastifyInstance, FastifyReply } from 'fastify';
import { hasZodFastifySchemaValidationErrors, isResponseSerializationError } from 'fastify-type-provider-zod';
import { UnbalancedEntryError } from '@finly/domain';
import { PROBLEM_CODE, type TProblemCode } from '@finly/validation';
import { pgErrorCode, serializeError } from './log.ts';
import { fieldError, frameworkProblem } from './problem-mapping.ts';

export { pgErrorCode };

const TITLES: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  410: 'Gone',
  413: 'Payload Too Large',
  414: 'URI Too Long',
  415: 'Unsupported Media Type',
  422: 'Unprocessable Content',
  423: 'Locked',
  428: 'Precondition Required',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  503: 'Service Unavailable',
};

export class AppError extends Error {
  override name = 'AppError';
  readonly status: number;
  readonly code: TProblemCode;
  readonly detail: string | undefined;
  readonly retryAfterSeconds: number | undefined;
  readonly extra: Record<string, unknown> | undefined;

  constructor(status: number, code: TProblemCode, detail?: string, options: { retryAfterSeconds?: number; extra?: Record<string, unknown> } = {}) {
    super(`${status} ${code}`);
    this.status = status;
    this.code = code;
    this.detail = detail;
    this.retryAfterSeconds = options.retryAfterSeconds;
    this.extra = options.extra;
  }
}

/** Shorthands: throw errors.notFound('bill_not_found'). Codes come from PROBLEM_CODE in @finly/validation. */
export const errors = {
  badRequest: (code: TProblemCode = PROBLEM_CODE.BAD_REQUEST, detail?: string) => new AppError(400, code, detail),
  unauthorized: (code: TProblemCode = PROBLEM_CODE.UNAUTHENTICATED, detail?: string) => new AppError(401, code, detail),
  forbidden: (code: TProblemCode = PROBLEM_CODE.FORBIDDEN, detail?: string) => new AppError(403, code, detail),
  notFound: (code: TProblemCode = PROBLEM_CODE.NOT_FOUND, detail?: string) => new AppError(404, code, detail),
  conflict: (code: TProblemCode = PROBLEM_CODE.CONFLICT, detail?: string, extra?: Record<string, unknown>) =>
    new AppError(409, code, detail, extra ? { extra } : {}),
  gone: (code: TProblemCode = PROBLEM_CODE.GONE, detail?: string) => new AppError(410, code, detail),
  unprocessable: (code: TProblemCode = PROBLEM_CODE.UNPROCESSABLE, detail?: string, extra?: Record<string, unknown>) =>
    new AppError(422, code, detail, extra ? { extra } : {}),
  locked: (code: TProblemCode = PROBLEM_CODE.LOCKED, detail?: string) => new AppError(423, code, detail),
  tooMany: (code: TProblemCode = PROBLEM_CODE.RATE_LIMITED, retryAfterSeconds?: number, detail?: string) =>
    new AppError(429, code, detail, retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
};

export const isUniqueViolation = (error: unknown): boolean => pgErrorCode(error) === '23505';

export interface ProblemBody {
  type: string;
  title: string;
  status: number;
  code: TProblemCode;
  detail?: string;
  /** The request id (x-request-id), so a user or operator can quote it. */
  traceId?: string;
  [key: string]: unknown;
}

export function problem(status: number, code: TProblemCode, detail?: string, extra?: Record<string, unknown>): ProblemBody {
  return {
    type: `/problems/${code}`,
    title: TITLES[status] ?? 'Error',
    status,
    code,
    ...(detail ? { detail } : {}),
    ...(extra ?? {}),
  };
}

/** Sends a problem body that carries the request id as traceId (the same value as the x-request-id header). */
export function sendProblem(reply: FastifyReply, status: number, code: TProblemCode, detail?: string, extra?: Record<string, unknown>): FastifyReply {
  return reply
    .status(status)
    .type('application/problem+json')
    .send(problem(status, code, detail, { ...extra, traceId: reply.request.id }));
}

export function registerErrorHandlers(app: FastifyInstance): void {
  app.setErrorHandler((error: FastifyError | AppError | Error, request, reply) => {
    if (error instanceof AppError) {
      if (error.retryAfterSeconds !== undefined) reply.header('retry-after', String(error.retryAfterSeconds));
      return sendProblem(reply, error.status, error.code, error.detail, error.extra);
    }
    if (hasZodFastifySchemaValidationErrors(error)) {
      const where = (error as { validationContext?: string }).validationContext;
      return sendProblem(reply, 400, PROBLEM_CODE.VALIDATION_FAILED, where ? `invalid ${where}` : undefined, { errors: error.validation.map(fieldError) });
    }
    if (isResponseSerializationError(error)) {
      request.log.error({ err: serializeError(error), route: request.routeOptions.url }, 'response_serialization_failed');
      return sendProblem(reply, 500, PROBLEM_CODE.INTERNAL_ERROR);
    }
    if (error instanceof UnbalancedEntryError) {
      request.log.error({ err: { name: error.name } }, 'unbalanced_entry');
      return sendProblem(reply, 500, PROBLEM_CODE.LEDGER_UNBALANCED);
    }
    const known = frameworkProblem(error as FastifyError);
    if (known) return sendProblem(reply, known.status, known.code);
    // The error type, codes and stack only: never request bodies or query parameters.
    request.log.error({ err: serializeError(error) }, 'unhandled_error');
    return sendProblem(reply, 500, PROBLEM_CODE.INTERNAL_ERROR);
  });

  app.setNotFoundHandler((_request, reply) => sendProblem(reply, 404, PROBLEM_CODE.ROUTE_NOT_FOUND));
}
