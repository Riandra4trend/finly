import { ApiError, NetworkError } from '@finly/api-client';
import type { TFunction } from '@finly/i18n';

import { t as globalT } from './i18n';

/**
 * A user-facing message for any error: problem codes map to common:errors.<code>
 * (add feature-specific codes to your namespace and pass that namespace's t).
 */
export function errorMessage(error: unknown, t: TFunction = globalT): string {
  if (error instanceof NetworkError) return t('common:errors.network');
  if (error instanceof ApiError) {
    const vars = { attemptsRemaining: error.problem.attemptsRemaining ?? 0, limit: error.problem.limit ?? '' };
    for (const key of [`errors.${error.code}`, `common:errors.${error.code}`]) {
      const message = t(key, { ...vars, defaultValue: '' });
      if (message) return message;
    }
  }
  return t('common:errors.unknown');
}
