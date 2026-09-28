import { ApiError } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { t } from '@/lib/i18n';

/** A user-facing message for money errors: money:errors.<code>, then common. */
export function moneyErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    const message = t(`money:errors.${error.code}`, { defaultValue: '' });
    if (message) return message;
  }
  return errorMessage(error);
}
