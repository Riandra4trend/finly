// RFC 9457 problem details as the Finly API sends them (docs/API.md 1.7).

export interface ProblemFieldError {
  path: string;
  code: string;
  message: string;
}

export interface Problem {
  type: string;
  title: string;
  status: number;
  /** Stable snake_case code; clients localise by this code. */
  code: string;
  detail?: string;
  traceId?: string;
  errors?: ProblemFieldError[];
  currentVersion?: number;
  currentStatus?: string;
  lockedUntil?: string;
  reauthMethods?: string[];
  limit?: string;
  attemptsRemaining?: number;
  resourceId?: string;
}

/** The server answered with an error status. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly problem: Problem;
  /** Seconds from the Retry-After header, when present. */
  readonly retryAfter: number | undefined;

  constructor(problem: Problem, retryAfter?: number) {
    super(`${problem.status} ${problem.code}${problem.detail ? `: ${problem.detail}` : ''}`);
    this.name = 'ApiError';
    this.status = problem.status;
    this.code = problem.code;
    this.problem = problem;
    this.retryAfter = retryAfter;
  }
}

/** The request never got an HTTP answer (offline, DNS, CORS, aborted). */
export class NetworkError extends Error {
  override readonly cause: unknown;
  constructor(cause: unknown) {
    super('Network request failed');
    this.name = 'NetworkError';
    this.cause = cause;
  }
}

export function isApiError(error: unknown, code?: string): error is ApiError {
  return error instanceof ApiError && (code === undefined || error.code === code);
}

const FALLBACK_CODES: Record<number, string> = {
  400: 'validation_failed',
  401: 'unauthenticated',
  403: 'forbidden',
  404: 'not_found',
  409: 'invalid_state',
  413: 'payload_too_large',
  415: 'unsupported_media_type',
  422: 'validation_failed',
  423: 'security_locked',
  429: 'rate_limited',
  503: 'unavailable',
};

/** Normalises any error body (problem+json, plain JSON or text) into a Problem. */
export function toProblem(status: number, body: unknown): Problem {
  const record = body !== null && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const code =
    typeof record['code'] === 'string' ? record['code'] : (FALLBACK_CODES[status] ?? 'internal_error');
  return {
    ...(record as Partial<Problem>),
    type: typeof record['type'] === 'string' ? record['type'] : 'about:blank',
    title: typeof record['title'] === 'string' ? record['title'] : `HTTP ${status}`,
    status,
    code,
  };
}
