import type { Config } from '../config.ts';
import { ANY_ORIGIN } from './cors.ts';
import { NODE_ENV } from './env.ts';

export const DEPLOYMENT_WARNING = {
  CORS_ALLOWS_ANY_ORIGIN: 'cors_allows_any_origin',
  DEV_MODE_ON_PUBLIC_URL: 'dev_mode_on_public_url',
} as const;

export type TDeploymentWarning = (typeof DEPLOYMENT_WARNING)[keyof typeof DEPLOYMENT_WARNING];

type TDeploymentCheck = {
  warning: TDeploymentWarning;
  applies: (config: Config) => boolean;
};

const SECURE_PROTOCOL = 'https:';

const isPublicUrl = (value: string): boolean => {
  try {
    return new URL(value).protocol === SECURE_PROTOCOL;
  } catch {
    return false;
  }
};

const CHECKS: readonly TDeploymentCheck[] = [
  { warning: DEPLOYMENT_WARNING.CORS_ALLOWS_ANY_ORIGIN, applies: (config) => config.CORS_ORIGINS.trim() === ANY_ORIGIN },
  { warning: DEPLOYMENT_WARNING.DEV_MODE_ON_PUBLIC_URL, applies: (config) => config.NODE_ENV !== NODE_ENV.PRODUCTION },
];

export const deploymentWarnings = (config: Config): TDeploymentWarning[] =>
  isPublicUrl(config.PUBLIC_API_URL) ? CHECKS.filter((check) => check.applies(config)).map((check) => check.warning) : [];
