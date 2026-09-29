// ID-token verification for Sign in with Google and Sign in with Apple (F9).
// Both providers publish OpenID Connect signing keys (JWKS); the token must be
// signed by them, issued by the provider, addressed to one of our client IDs
// (GOOGLE_CLIENT_IDS / APPLE_CLIENT_IDS) and unexpired. With no client IDs
// configured the provider is off and the app hides its button.
// Live verification is deferred: the build machine has no OAuth client IDs.
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';
import { config } from '../../core/context.ts';
import { errors } from '../../core/errors.ts';

export type OAuthProviderName = 'google' | 'apple';

export interface VerifiedIdentity {
  subject: string;
  email: string | null;
  emailVerified: boolean;
  isPrivateRelay: boolean;
  name: string | null;
}

const PROVIDERS = {
  google: { jwks: 'https://www.googleapis.com/oauth2/v3/certs', issuers: ['https://accounts.google.com', 'accounts.google.com'] },
  apple: { jwks: 'https://appleid.apple.com/auth/keys', issuers: ['https://appleid.apple.com'] },
} as const;

const keySets = new Map<OAuthProviderName, ReturnType<typeof createRemoteJWKSet>>();

export function audiences(provider: OAuthProviderName): string[] {
  const raw = provider === 'google' ? config().GOOGLE_CLIENT_IDS : config().APPLE_CLIENT_IDS;
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function providerEnabled(provider: OAuthProviderName): boolean {
  return audiences(provider).length > 0;
}

function claimTrue(value: unknown): boolean {
  return value === true || value === 'true';
}

type Verifier = (provider: OAuthProviderName, idToken: string) => Promise<VerifiedIdentity>;

async function verifyWithJwks(provider: OAuthProviderName, idToken: string): Promise<VerifiedIdentity> {
  const spec = PROVIDERS[provider];
  let keys = keySets.get(provider);
  if (!keys) {
    keys = createRemoteJWKSet(new URL(spec.jwks));
    keySets.set(provider, keys);
  }
  let payload: JWTPayload;
  try {
    ({ payload } = await jwtVerify(idToken, keys, { issuer: [...spec.issuers], audience: audiences(provider) }));
  } catch {
    throw errors.unauthorized('invalid_id_token');
  }
  if (typeof payload.sub !== 'string' || !payload.sub) throw errors.unauthorized('invalid_id_token');
  const email = typeof payload['email'] === 'string' ? payload['email'].toLowerCase() : null;
  return {
    subject: payload.sub,
    email,
    emailVerified: claimTrue(payload['email_verified']),
    // Apple marks relay addresses with is_private_email ("Hide My Email").
    isPrivateRelay: claimTrue(payload['is_private_email']),
    name: typeof payload['name'] === 'string' ? payload['name'].slice(0, 60) : null,
  };
}

let verifier: Verifier = verifyWithJwks;

/** Tests may replace the verifier (no network, no real tokens). */
export function setIdTokenVerifier(next: Verifier | null): void {
  verifier = next ?? verifyWithJwks;
}

export async function verifyIdToken(provider: OAuthProviderName, idToken: string): Promise<VerifiedIdentity> {
  if (!providerEnabled(provider)) throw errors.notFound('provider_not_configured');
  return verifier(provider, idToken);
}
