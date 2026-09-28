// OTP delivery (F9). The MVP only has the dev provider: every code is
// DEV_OTP_CODE and the request response carries it as devCode. A WhatsApp/SMS
// or email provider would implement OtpProvider (ADR-045) and never return the code.
import { config } from './context.ts';
import { randomDigits } from './crypto.ts';

export interface OtpProvider {
  name: string;
  /** True when the code may be returned to the client (dev only). */
  exposesCode: boolean;
  generateCode(): string;
  send(channel: 'phone' | 'email', destination: string, code: string): Promise<void>;
}

export const devOtpProvider: OtpProvider = {
  name: 'dev',
  exposesCode: true,
  generateCode: () => config().DEV_OTP_CODE,
  async send() {
    // Nothing leaves the machine; the code is returned as devCode.
  },
};

export function otpProvider(): OtpProvider {
  return devOtpProvider;
}

/** OTP rules (F9): 6 digits, 5-minute expiry, 5 attempts, resend backoff 30 s, 60 s, then 5 min. */
export const OTP_RULES = {
  codeLength: 6,
  ttlSeconds: 5 * 60,
  maxAttempts: 5,
  /** Wait before the n-th resend (index = number of earlier requests in the window). */
  resendBackoffSeconds: [30, 60, 300],
  /** Window for counting earlier requests to one destination. */
  backoffWindowSeconds: 60 * 60,
  maxPerDestinationPerDay: 10,
  maxPerIpPerHour: 30,
} as const;

export function nextBackoffSeconds(earlierRequests: number): number {
  const list = OTP_RULES.resendBackoffSeconds;
  return list[Math.min(earlierRequests, list.length) - 1] ?? 0;
}

export function newOtpCode(): string {
  return otpProvider().generateCode() || randomDigits(OTP_RULES.codeLength);
}
