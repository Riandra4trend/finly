// Sessions, JWT access tokens, refresh rotation, and the requireAuth /
// requireStepUp guards (F9; ADR-023). Access tokens are short-lived HS256 JWTs
// bound to a session row, so logout and remote sign-out take effect at once.
import { devices, sessions, users } from '@finly/db';
import { PROBLEM_CODE, STEP_UP_HEADER, STEP_UP_MAX_AGE_SECONDS, type DeviceInput } from '@finly/validation';
import { and, eq, isNull } from 'drizzle-orm';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { jwtVerify, SignJWT } from 'jose';
import { config } from './context.ts';
import { hashToken, randomToken } from './crypto.ts';
import { db, type DbOrTx } from './db.ts';
import { errors } from './errors.ts';

export interface AuthInfo {
  userId: string;
  sessionId: string;
  deviceId: string | null;
}

declare module 'fastify' {
  interface FastifyRequest {
    /** Set by the global authentication hook when a valid access token is present. */
    auth?: AuthInfo;
  }
}

function secret(): Uint8Array {
  return new TextEncoder().encode(config().FINLY_JWT_SECRET);
}

export async function signAccessToken(userId: string, sessionId: string): Promise<string> {
  return new SignJWT({ typ: 'access', sid: sessionId })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${config().ACCESS_TOKEN_TTL_SECONDS}s`)
    .sign(secret());
}

export async function verifyAccessToken(token: string): Promise<{ userId: string; sessionId: string } | null> {
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ['HS256'] });
    if (payload['typ'] !== 'access' || typeof payload.sub !== 'string' || typeof payload['sid'] !== 'string') return null;
    return { userId: payload.sub, sessionId: payload['sid'] };
  } catch {
    return null;
  }
}

/** Resolves a bearer token to an active session (not revoked, not expired, user not deleted). */
export async function authenticateToken(token: string): Promise<AuthInfo | null> {
  const claims = await verifyAccessToken(token);
  if (!claims) return null;
  const [row] = await db
    .select({ sessionId: sessions.id, deviceId: sessions.deviceId, revokedAt: sessions.revokedAt, expiresAt: sessions.expiresAt, deletedAt: users.deletedAt })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, claims.sessionId), eq(sessions.userId, claims.userId)))
    .limit(1);
  if (!row || row.revokedAt || row.deletedAt || row.expiresAt.getTime() < Date.now()) return null;
  return { userId: claims.userId, sessionId: row.sessionId, deviceId: row.deviceId };
}

/** Global onRequest hook: sets request.auth when the bearer token is valid. Never throws. */
export async function authenticationHook(request: FastifyRequest): Promise<void> {
  const header = request.headers.authorization;
  if (!header?.startsWith('Bearer ')) return;
  const info = await authenticateToken(header.slice(7).trim());
  if (info) request.auth = info;
}

/** preHandler guard: 401 unless the request carries a valid access token. */
export async function requireAuth(request: FastifyRequest, _reply: FastifyReply): Promise<void> {
  if (!request.auth) throw errors.unauthorized(PROBLEM_CODE.UNAUTHENTICATED);
}

/** The authenticated user of a request guarded by requireAuth. */
export function authOf(request: FastifyRequest): AuthInfo {
  if (!request.auth) throw errors.unauthorized(PROBLEM_CODE.UNAUTHENTICATED);
  return request.auth;
}

// ---------------------------------------------------------------------------
// Step-up (recent re-authentication with PIN). The identity stream implements
// POST /v1/auth/step-up and calls issueStepUpToken after verifying the PIN.
// ---------------------------------------------------------------------------

export async function issueStepUpToken(userId: string, sessionId: string): Promise<{ stepUpToken: string; expiresAt: string }> {
  const expiresAt = new Date(Date.now() + STEP_UP_MAX_AGE_SECONDS * 1000);
  const stepUpToken = await new SignJWT({ typ: 'step_up', sid: sessionId })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
    .sign(secret());
  return { stepUpToken, expiresAt: expiresAt.toISOString() };
}

export async function verifyStepUpToken(token: string, auth: AuthInfo): Promise<boolean> {
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ['HS256'], maxTokenAge: `${STEP_UP_MAX_AGE_SECONDS}s` });
    return payload['typ'] === 'step_up' && payload.sub === auth.userId && payload['sid'] === auth.sessionId;
  } catch {
    return false;
  }
}

/**
 * preHandler guard for sensitive actions (reveal full account numbers, add or
 * change payment methods, export): requires header X-Step-Up-Token issued in
 * the last 5 minutes for this session. Use after requireAuth.
 */
export async function requireStepUp(request: FastifyRequest, _reply: FastifyReply): Promise<void> {
  const auth = authOf(request);
  const raw = request.headers[STEP_UP_HEADER];
  const token = Array.isArray(raw) ? raw[0] : raw;
  if (!token || !(await verifyStepUpToken(token, auth))) throw errors.forbidden('step_up_required');
}

// ---------------------------------------------------------------------------
// Sessions and refresh-token rotation
// ---------------------------------------------------------------------------

/** A reused, already-rotated refresh token inside this window re-rotates instead of revoking (concurrent refresh). */
const REFRESH_REUSE_GRACE_MS = 60_000;

export interface IssuedSession {
  sessionId: string;
  deviceId: string;
  accessToken: string;
  refreshToken: string;
}

export async function upsertDevice(tx: DbOrTx, userId: string, device: DeviceInput): Promise<string> {
  const [existing] = await tx
    .select({ id: devices.id })
    .from(devices)
    .where(and(eq(devices.userId, userId), eq(devices.installationId, device.installationId)))
    .limit(1);
  if (existing) {
    await tx.update(devices).set({ name: device.name, platform: device.platform, lastSeenAt: new Date(), revokedAt: null }).where(eq(devices.id, existing.id));
    return existing.id;
  }
  const [row] = await tx
    .insert(devices)
    .values({ userId, installationId: device.installationId, platform: device.platform, name: device.name, lastSeenAt: new Date() })
    .returning({ id: devices.id });
  if (!row) throw new Error('device insert failed');
  return row.id;
}

export async function createSession(tx: DbOrTx, userId: string, device: DeviceInput): Promise<IssuedSession> {
  const deviceId = await upsertDevice(tx, userId, device);
  const refreshToken = randomToken();
  const expiresAt = new Date(Date.now() + config().REFRESH_TOKEN_TTL_DAYS * 86_400_000);
  const [row] = await tx
    .insert(sessions)
    .values({ userId, deviceId, refreshTokenHash: hashToken(refreshToken), expiresAt, lastUsedAt: new Date() })
    .returning({ id: sessions.id });
  if (!row) throw new Error('session insert failed');
  return { sessionId: row.id, deviceId, accessToken: await signAccessToken(userId, row.id), refreshToken };
}

/** POST /v1/auth/refresh: rotates the refresh token; reuse of an old token revokes the session. */
export async function rotateRefreshToken(refreshToken: string): Promise<{ accessToken: string; refreshToken: string }> {
  const hash = hashToken(refreshToken);
  const [reused] = await db.select().from(sessions).where(eq(sessions.previousRefreshTokenHash, hash)).limit(1);
  if (reused) {
    const rotatedAt = reused.lastUsedAt?.getTime() ?? 0;
    // A concurrent refresh already rotated this token: the client should use
    // the newer pair it received (clients single-flight refreshes).
    if (Date.now() - rotatedAt <= REFRESH_REUSE_GRACE_MS && !reused.revokedAt) throw errors.conflict('refresh_race');
    await db.update(sessions).set({ revokedAt: new Date(), revokeReason: 'refresh_reuse' }).where(eq(sessions.id, reused.id));
    throw errors.unauthorized('refresh_token_reused');
  }
  return db.transaction(async (tx) => {
    const [session] = await tx.select().from(sessions).where(eq(sessions.refreshTokenHash, hash)).limit(1);
    if (!session) throw errors.unauthorized('invalid_refresh_token');
    if (session.revokedAt || session.expiresAt.getTime() < Date.now()) throw errors.unauthorized('session_expired');
    const next = randomToken();
    await tx
      .update(sessions)
      .set({ refreshTokenHash: hashToken(next), previousRefreshTokenHash: hash, lastUsedAt: new Date() })
      .where(eq(sessions.id, session.id));
    return { accessToken: await signAccessToken(session.userId, session.id), refreshToken: next };
  });
}

export async function revokeSession(sessionId: string, reason = 'logout'): Promise<void> {
  await db
    .update(sessions)
    .set({ revokedAt: new Date(), revokeReason: reason })
    .where(and(eq(sessions.id, sessionId), isNull(sessions.revokedAt)));
}

/** Revokes every session of a user (for example after 10 wrong PINs: "require a full sign-in"). */
export async function revokeAllSessions(tx: DbOrTx, userId: string, reason: string): Promise<void> {
  await tx
    .update(sessions)
    .set({ revokedAt: new Date(), revokeReason: reason })
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
}
