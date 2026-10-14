// Configuration from environment variables with dev defaults (docs/MVP.md "Configuration").
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { invalidCorsOrigins, parseCorsOrigins } from './core/cors.ts';
import { defaultLogLevel, defaultSeedOnStart, LOG_LEVELS, NODE_ENV, NODE_ENVS, type TLogLevel } from './core/env.ts';

const apiRoot = fileURLToPath(new URL('..', import.meta.url));

// Dev-only defaults. Production must set real secrets (checked below).
const DEV_JWT_SECRET = 'dev-only-jwt-secret-change-me-0123456789abcdef';
const DEV_ENCRYPTION_KEY = Buffer.from('dev-only-encryption-key-32-bytes').toString('base64');
const DEV_BLIND_INDEX_KEY = 'dev-only-blind-index-key';
const DEV_FILE_URL_SECRET = 'dev-only-file-url-secret';

const bool = z
  .enum(['true', 'false', '1', '0'])
  .transform((v) => v === 'true' || v === '1')
  .or(z.boolean());

const Env = z.object({
  NODE_ENV: z.enum(NODE_ENVS).default(NODE_ENV.DEVELOPMENT),
  HOST: z.string().default('0.0.0.0'),
  PORT: z.coerce.number().int().default(4000),
  /** Unset: info in production, debug everywhere else. */
  LOG_LEVEL: z.enum(LOG_LEVELS).optional(),
  /** Proxies trusted for X-Forwarded-For: "false" (default), "true" (any), or comma-separated addresses, CIDR ranges or loopback / uniquelocal. */
  TRUST_PROXY: z.string().default('false'),
  /** Read the client address from CF-Connecting-IP. Only when the API is reachable solely through Cloudflare (a Tunnel). */
  TRUST_CF_CONNECTING_IP: bool.default(false),
  /** Root for the PGlite database (<dir>/pglite) and stored files (<dir>/files). */
  FINLY_DATA_DIR: z.string().default(`${apiRoot}.data`),
  FINLY_JWT_SECRET: z.string().min(32).default(DEV_JWT_SECRET),
  /** base64 of 32 random bytes (AES-256-GCM). */
  FINLY_ENCRYPTION_KEY: z.string().default(DEV_ENCRYPTION_KEY),
  FINLY_BLIND_INDEX_KEY: z.string().min(16).default(DEV_BLIND_INDEX_KEY),
  FINLY_FILE_URL_SECRET: z.string().min(16).default(DEV_FILE_URL_SECRET),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(15 * 60),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(60),
  /** "dev" returns the code in the response (devCode); no real provider is wired in the MVP. */
  OTP_PROVIDER: z.enum(['dev']).default('dev'),
  /** Fixed code the dev OTP provider sends to every destination. */
  DEV_OTP_CODE: z.string().regex(/^\d{6}$/).default('123456'),
  /** Comma-separated origins (https://finly.example.com), or "*" (development only; refused in production). */
  CORS_ORIGINS: z.string().default('*'),
  /** Where this API is reachable (signed file URLs). */
  PUBLIC_API_URL: z.string().default('http://localhost:4000'),
  /** Where the app is reachable (invite /i/<token> and guest /g/<token> links). */
  PUBLIC_APP_URL: z.string().default('http://localhost:8081'),
  /** Run every (idempotent) seed step at each dev start, so new DEMO data appears after a merge. Unset: on, except in production. */
  SEED_ON_START: bool.optional(),
  /** Recreate the dev database when the schema removed a table or column. */
  DB_RESET_ON_DESTRUCTIVE_CHANGE: bool.default(true),
  /** Domain for per-user inbound email addresses (capture-channels stream). */
  INBOUND_EMAIL_DOMAIN: z.string().default('inbound.finly.local'),
  /** Days the encrypted raw text of a capture is kept before only structured data remains (F1, capture-core). */
  CAPTURE_RAW_RETENTION_DAYS: z.coerce.number().int().min(0).max(30).default(7),
  /** Optional LLM extraction provider (off by default; receipts/capture streams). */
  LLM_PROVIDER: z.enum(['off', 'anthropic', 'openai-compatible']).default('off'),
  LLM_API_KEY: z.string().optional(),
  LLM_BASE_URL: z.string().optional(),
  LLM_MODEL: z.string().optional(),
  /**
   * Receipt photos read by a hosted vision-language model (receipts stream; off by default).
   * When enabled it is the primary engine and tesseract + rules the fallback. Model and base URL
   * default per provider (gemini, anthropic); openai-compatible needs both. Photos go to the provider.
   */
  RECEIPT_AI_PROVIDER: z.enum(['off', 'gemini', 'anthropic', 'openai-compatible']).default('off'),
  RECEIPT_AI_API_KEY: z.string().optional(),
  RECEIPT_AI_MODEL: z.string().optional(),
  RECEIPT_AI_BASE_URL: z.string().optional(),
  /** Gemini thinkingLevel / Anthropic output_config.effort; ignored by openai-compatible. Unset = the provider default. */
  RECEIPT_AI_EFFORT: z.enum(['low', 'medium', 'high']).optional(),
  /** Second model on the same provider, called once when the first reply does not reconcile with the printed total. */
  RECEIPT_AI_ESCALATION_MODEL: z.string().optional(),
  /** JSON object merged into openai-compatible request bodies, e.g. {"chat_template_kwargs":{"enable_thinking":false}}. */
  RECEIPT_AI_EXTRA_BODY: z.string().optional(),
  RECEIPT_AI_TIMEOUT_MS: z.coerce.number().int().positive().default(90_000),
  /** Send push notifications through Expo's push service (social stream); in-app and socket delivery always work. */
  EXPO_PUSH_ENABLED: bool.default(false),
  /** Sign in with Google (identity stream): comma-separated OAuth client IDs accepted as ID-token audiences. Empty = off. */
  GOOGLE_CLIENT_IDS: z.string().default(''),
  /** Sign in with Apple (identity stream): comma-separated bundle / Services IDs accepted as audiences. Empty = off. */
  APPLE_CLIENT_IDS: z.string().default(''),
});

export type Config = Omit<z.infer<typeof Env>, 'LOG_LEVEL' | 'SEED_ON_START'> & {
  LOG_LEVEL: TLogLevel;
  SEED_ON_START: boolean;
  apiRoot: string;
};

export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const parsed = Env.safeParse(env);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => i.path.join('.')).join(', ');
    throw new Error(`Invalid configuration: ${fields}`);
  }
  const values = parsed.data;
  const config: Config = {
    ...values,
    LOG_LEVEL: values.LOG_LEVEL ?? defaultLogLevel(values.NODE_ENV),
    SEED_ON_START: values.SEED_ON_START ?? defaultSeedOnStart(values.NODE_ENV),
    apiRoot,
  };
  const origins = parseCorsOrigins(config.CORS_ORIGINS);
  if (origins !== true && (origins.length === 0 || invalidCorsOrigins(origins).length > 0)) {
    throw new Error('Invalid configuration: CORS_ORIGINS must be "*" or comma-separated origins such as https://app.example.com');
  }
  if (config.NODE_ENV === NODE_ENV.PRODUCTION) {
    if (origins === true) throw new Error('CORS_ORIGINS must list the app origins in production, not "*"');
    const devDefaults: [string, string][] = [
      [config.FINLY_JWT_SECRET, DEV_JWT_SECRET],
      [config.FINLY_ENCRYPTION_KEY, DEV_ENCRYPTION_KEY],
      [config.FINLY_BLIND_INDEX_KEY, DEV_BLIND_INDEX_KEY],
      [config.FINLY_FILE_URL_SECRET, DEV_FILE_URL_SECRET],
    ];
    if (devDefaults.some(([value, dev]) => value === dev)) throw new Error('Production needs real secrets, not the dev defaults');
    if (config.OTP_PROVIDER === 'dev') throw new Error('The dev OTP provider is not allowed in production');
  }
  if (Buffer.from(config.FINLY_ENCRYPTION_KEY, 'base64').length !== 32) {
    throw new Error('FINLY_ENCRYPTION_KEY must be base64 of 32 bytes');
  }
  return config;
}
