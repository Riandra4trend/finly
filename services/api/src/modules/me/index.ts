// The signed-in user's profile: GET/PATCH /v1/me and username availability (F9 step 2).
import { pinCredentials, users } from '@finly/db';
import { AuthUser, MeResponse, UpdateMeInput, Username, UsernameAvailability } from '@finly/validation';
import { and, eq, ne } from 'drizzle-orm';
import { z } from 'zod';
import { authOf, requireAuth } from '../../core/auth.ts';
import { db } from '../../core/db.ts';
import { errors, isUniqueViolation } from '../../core/errors.ts';
import { getFile } from '../../core/files.ts';
import { defineModule } from '../../core/module.ts';

type UserRow = typeof users.$inferSelect;

export function toAuthUser(user: UserRow): AuthUser {
  return {
    id: user.id,
    displayName: user.displayName,
    username: user.username,
    locale: user.locale,
    timezone: user.timezone,
    onboardingCompleted: user.onboardingCompleted,
  };
}

async function loadMe(userId: string): Promise<MeResponse> {
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!user) throw errors.notFound('user_not_found');
  const [pin] = await db.select({ userId: pinCredentials.userId }).from(pinCredentials).where(eq(pinCredentials.userId, userId)).limit(1);
  return {
    ...toAuthUser(user),
    phone: user.phone,
    email: user.email,
    avatarFileId: user.avatarFileId,
    hasPin: Boolean(pin),
    createdAt: user.createdAt.toISOString(),
  };
}

export async function isUsernameTaken(username: string, exceptUserId?: string): Promise<boolean> {
  const where = exceptUserId ? and(eq(users.username, username), ne(users.id, exceptUserId)) : eq(users.username, username);
  const [row] = await db.select({ id: users.id }).from(users).where(where).limit(1);
  return Boolean(row);
}

export default defineModule({
  name: 'me',
  routes(app) {
    app.get('/v1/me', { preHandler: requireAuth, schema: { response: { 200: MeResponse } } }, async (request) => loadMe(authOf(request).userId));

    app.patch('/v1/me', { preHandler: requireAuth, schema: { body: UpdateMeInput, response: { 200: MeResponse } } }, async (request) => {
      const { userId } = authOf(request);
      const body = request.body;
      if (body.username && (await isUsernameTaken(body.username, userId))) throw errors.conflict('username_taken');
      if (body.avatarFileId) {
        const file = await getFile(body.avatarFileId);
        if (!file || file.ownerUserId !== userId) throw errors.unprocessable('file_not_found');
      }
      const patch: Partial<typeof users.$inferInsert> = {};
      if (body.displayName !== undefined) patch.displayName = body.displayName;
      if (body.username !== undefined) patch.username = body.username;
      if (body.locale !== undefined) patch.locale = body.locale;
      if (body.timezone !== undefined) patch.timezone = body.timezone;
      if (body.avatarFileId !== undefined) patch.avatarFileId = body.avatarFileId;
      if (body.onboardingCompleted !== undefined) patch.onboardingCompleted = body.onboardingCompleted;
      if (Object.keys(patch).length > 0) {
        try {
          await db.update(users).set(patch).where(eq(users.id, userId));
        } catch (error) {
          if (isUniqueViolation(error)) throw errors.conflict('username_taken');
          throw error;
        }
      }
      return loadMe(userId);
    });

    app.get(
      '/v1/usernames/:username/availability',
      { preHandler: requireAuth, schema: { params: z.object({ username: z.string().max(40) }), response: { 200: UsernameAvailability } } },
      async (request) => {
        const raw = request.params.username.trim().toLowerCase();
        const parsed = Username.safeParse(raw);
        if (!parsed.success) {
          const reserved = parsed.error.issues.some((i) => i.message === 'username_reserved');
          return { username: raw, available: false, reason: reserved ? ('reserved' as const) : ('invalid' as const) };
        }
        const taken = await isUsernameTaken(parsed.data, authOf(request).userId);
        return taken ? { username: parsed.data, available: false, reason: 'taken' as const } : { username: parsed.data, available: true };
      },
    );
  },
});
