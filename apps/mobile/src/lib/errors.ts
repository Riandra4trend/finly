import { ApiError, FAILURE_KIND, failureKind, isUnavailableStatus, requestIdOf, type TFailureKind } from '@finly/api-client';
import type { TFunction } from '@finly/i18n';

import { t as globalT } from './i18n';

/** The message for a failure without a translated problem code, by what went wrong. */
const FAILURE_MESSAGE: Record<TFailureKind, string> = {
  [FAILURE_KIND.OFFLINE]: 'common:errors.offline',
  [FAILURE_KIND.UNREACHABLE]: 'common:errors.server_unreachable',
  [FAILURE_KIND.NETWORK]: 'common:errors.network',
  [FAILURE_KIND.UNAVAILABLE]: 'common:errors.unavailable',
  [FAILURE_KIND.SERVER]: 'common:errors.internal_error',
  [FAILURE_KIND.REJECTED]: 'common:errors.request_rejected',
  [FAILURE_KIND.UNKNOWN]: 'common:errors.unknown',
};

/**
 * A user-facing message for any error: problem codes map to errors.<code> in
 * the namespace of `t`, then common:errors.<code> (add feature-specific codes
 * to your namespace and pass that namespace's t). Anything else gets a message
 * for its kind of failure: offline, server unreachable, service unavailable
 * (a gateway or proxy answered), server error, or a request the API rejected.
 */
export function errorMessage(error: unknown, t: TFunction = globalT): string {
  if (error instanceof ApiError && !isUnavailableStatus(error.status)) {
    const vars = { attemptsRemaining: error.problem.attemptsRemaining ?? 0, limit: error.problem.limit ?? '' };
    for (const key of [`errors.${error.code}`, `common:errors.${error.code}`]) {
      const message = t(key, { ...vars, defaultValue: '' });
      if (message) return message;
    }
  }
  return t(FAILURE_MESSAGE[failureKind(error)]);
}

/** The request id a user can quote to support, for server-side failures only. */
export function errorReference(error: unknown): string | undefined {
  const kind = failureKind(error);
  return kind === FAILURE_KIND.SERVER || kind === FAILURE_KIND.UNAVAILABLE ? requestIdOf(error) : undefined;
}
