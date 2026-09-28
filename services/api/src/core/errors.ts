// RFC 9457 problem details with stable snake_case codes. Error bodies never
// carry amounts, names, account numbers or captured text (AGENTS.md).
import type { FastifyError, FastifyInstance, FastifyReply } from 'fastify';
import { hasZodFastifySchemaValidationErrors, isResponseSerializationError } from 'fastify-type-provider-zod';
import { UnbalancedEntryError } from '@finly/domain';

const TITLES: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  410: 'Gone',
  413: 'Payload Too Large',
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
  readonly code: string;
  readonly detail: string | undefined;
  readonly retryAfterSeconds: number | undefined;
  readonly extra: Record<string, unknown> | undefined;

  constructor(status: number, code: string, detail?: string, options: { retryAfterSeconds?: number; extra?: Record<string, unknown> } = {}) {
    super(`${status} ${code}`);
    this.status = status;
    this.code = code;
    this.detail = detail;
    this.retryAfterSeconds = options.retryAfterSeconds;
    this.extra = options.extra;
  }
}

/** Shorthands: throw errors.notFound('bill_not_found') */
export const errors = {
  badRequest: (code = 'bad_request', detail?: string) => new AppError(400, code, detail),
  unauthorized: (code = 'unauthorized', detail?: string) => new AppError(401, code, detail),
  forbidden: (code = 'forbidden', detail?: string) => new AppError(403, code, detail),
  notFound: (code = 'not_found', detail?: string) => new AppError(404, code, detail),
  conflict: (code = 'conflict', detail?: string, extra?: Record<string, unknown>) => new AppError(409, code, detail, extra ? { extra } : {}),
  gone: (code = 'gone', detail?: string) => new AppError(410, code, detail),
  unprocessable: (code = 'unprocessable', detail?: string, extra?: Record<string, unknown>) =>
    new AppError(422, code, detail, extra ? { extra } : {}),
  locked: (code = 'locked', detail?: string) => new AppError(423, code, detail),
  tooMany: (code = 'rate_limited', retryAfterSeconds?: number, detail?: string) =>
    new AppError(429, code, detail, retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
};

/** PostgreSQL error code of a (possibly drizzle-wrapped) database error, for example "23505". */
export function pgErrorCode(error: unknown): string | undefined {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current && typeof current === 'object'; depth++) {
    const code = (current as { code?: unknown }).code;
    if (typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code)) return code;
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}

export const isUniqueViolation = (error: unknown): boolean => pgErrorCode(error) === '23505';

export interface ProblemBody {
  type: string;
  title: string;
  status: number;
  code: string;
  detail?: string;
  [key: string]: unknown;
}

export function problem(status: number, code: string, detail?: string, extra?: Record<string, unknown>): ProblemBody {
  return {
    type: `/problems/${code}`,
    title: TITLES[status] ?? 'Error',
    status,
    code,
    ...(detail ? { detail } : {}),
    ...(extra ?? {}),
  };
}

export function sendProblem(reply: FastifyReply, status: number, code: string, detail?: string, extra?: Record<string, unknown>): FastifyReply {
  return reply.status(status).type('application/problem+json').send(problem(status, code, detail, extra));
}

export function registerErrorHandlers(app: FastifyInstance): void {
  app.setErrorHandler((error: FastifyError | AppError | Error, request, reply) => {
    if (error instanceof AppError) {
      if (error.retryAfterSeconds !== undefined) reply.header('retry-after', String(error.retryAfterSeconds));
      return sendProblem(reply, error.status, error.code, error.detail, error.extra);
    }
    if (hasZodFastifySchemaValidationErrors(error)) {
      const list = error.validation.map((v) => ({
        path: v.instancePath.replace(/^\//, '').replace(/\//g, '.'),
        message: v.message ?? 'invalid',
      }));
      const where = (error as { validationContext?: string }).validationContext;
      return sendProblem(reply, 400, 'validation_failed', where ? `invalid ${where}` : undefined, { errors: list });
    }
    if (isResponseSerializationError(error)) {
      request.log.error({ err: { message: 'response serialization failed', url: error.url } }, 'response_serialization_failed');
      return sendProblem(reply, 500, 'internal_error');
    }
    if (error instanceof UnbalancedEntryError) {
      request.log.error({ err: { name: error.name } }, 'unbalanced_entry');
      return sendProblem(reply, 500, 'ledger_unbalanced');
    }
    const fastifyError = error as FastifyError;
    if (fastifyError.statusCode && fastifyError.statusCode < 500) {
      const code = fastifyError.code ? fastifyError.code.toLowerCase().replace(/^fst_err_/, '') : 'bad_request';
      return sendProblem(reply, fastifyError.statusCode, code);
    }
    // Log the error type and stack without request bodies.
    request.log.error({ err: { name: error.name, message: error.message, stack: error.stack } }, 'unhandled_error');
    return sendProblem(reply, 500, 'internal_error');
  });

  app.setNotFoundHandler((_request, reply) => sendProblem(reply, 404, 'route_not_found'));
}
