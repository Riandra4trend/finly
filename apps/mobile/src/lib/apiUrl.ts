export const API_URL_ISSUE = {
  MISSING: 'missing',
  INVALID: 'invalid',
  INSECURE: 'insecure',
} as const;

export type TApiUrlIssue = (typeof API_URL_ISSUE)[keyof typeof API_URL_ISSUE];

export type TApiUrlCheck = {
  url: string;
  issue: TApiUrlIssue | null;
};

export const DEV_API_URL = 'http://localhost:4000';

const SECURE_PROTOCOL = 'https:';
const PLAIN_PROTOCOL = 'http:';
const LOOPBACK_HOSTS: readonly string[] = ['localhost', '127.0.0.1', '[::1]'];
const TRAILING_SLASHES = /\/+$/;

const parseUrl = (value: string): URL | null => {
  try {
    return new URL(value);
  } catch {
    return null;
  }
};

const rejected = (issue: TApiUrlIssue): TApiUrlCheck => ({ url: '', issue });

export const checkApiUrl = (raw: string | undefined, release: boolean): TApiUrlCheck => {
  const value = (raw ?? '').trim();
  if (value === '') return release ? rejected(API_URL_ISSUE.MISSING) : { url: DEV_API_URL, issue: null };
  const parsed = parseUrl(value);
  if (parsed === null || (parsed.protocol !== SECURE_PROTOCOL && parsed.protocol !== PLAIN_PROTOCOL)) return rejected(API_URL_ISSUE.INVALID);
  const plainRemote = parsed.protocol === PLAIN_PROTOCOL && !LOOPBACK_HOSTS.includes(parsed.hostname);
  if (release && plainRemote) return rejected(API_URL_ISSUE.INSECURE);
  return { url: value.replace(TRAILING_SLASHES, ''), issue: null };
};

export const isSecureApiUrl = (url: string): boolean => parseUrl(url)?.protocol === SECURE_PROTOCOL;
