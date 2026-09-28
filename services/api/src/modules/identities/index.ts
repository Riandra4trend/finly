// Sign in with Google / Apple and linked identities (F9 "Sign-in methods").
//   GET    /v1/auth/providers     (public) which providers this server accepts
//   POST   /v1/auth/oauth         (public) sign in or sign up with an ID token
//   GET    /v1/me/identities      phone, email and linked Google/Apple accounts
//   POST   /v1/me/identities      link another Google/Apple account
//   DELETE /v1/me/identities/:id  unlink (never the last way to sign in)
// One account can link several identities. A verified, non-relay email links
// to the account that already uses it; Apple private relay addresses never do.
import { userIdentities, users } from '@finly/db';
import { AuthProviders, AuthResult, IdentityList, LinkIdentityInput, OAuthSignInInput, IdParams } from '@finly/validation';
import { and, eq } from 'drizzle-orm';
import { authOf, createSession, requireAuth } from '../../core/auth.ts';
import { db, type DbOrTx } from '../../core/db.ts';
import { errors, isUniqueViolation } from '../../core/errors.ts';
import { defineModule } from '../../core/module.ts';
import { afterSignIn, isKnownDevice, securityEvent } from '../devices/lib.ts';
import { toAuthUser } from '../me/index.ts';
import { providerEnabled, verifyIdToken, type VerifiedIdentity } from './oidc.ts';

async function listIdentities(executor: DbOrTx, userId: string): Promise<IdentityList> {
  const [user] = await executor.select({ phone: users.phone, email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
  if (!user) throw errors.notFound('user_not_found');
  const linked = await executor.select().from(userIdentities).where(eq(userIdentities.userId, userId));
  const total = (user.phone ? 1 : 0) + (user.email ? 1 : 0) + linked.length;
  return {
    items: [
      ...(user.phone ? [{ id: 'phone', provider: 'phone' as const, label: user.phone, isPrivateRelay: false, createdAt: null, removable: false }] : []),
      ...(user.email ? [{ id: 'email', provider: 'email' as const, label: user.email, isPrivateRelay: false, createdAt: null, removable: false }] : []),
      ...linked.map((row) => ({
        id: row.id,
        provider: row.provider,
        label: row.email,
        isPrivateRelay: row.isPrivateRelay,
        createdAt: row.createdAt.toISOString(),
        removable: total > 1,
      })),
    ],
  };
}

async function emailOwner(executor: DbOrTx, email: string): Promise<typeof users.$inferSelect | null> {
  const [row] = await executor.select().from(users).where(eq(users.email, email)).limit(1);
  return row ?? null;
}

function linkableEmail(identity: VerifiedIdentity): string | null {
  return identity.email && identity.emailVerified && !identity.isPrivateRelay ? identity.email : null;
}

export default defineModule({
  name: 'identities',
  routes(app) {
    app.get('/v1/auth/providers', { schema: { response: { 200: AuthProviders } } }, async () => ({
      google: providerEnabled('google'),
      apple: providerEnabled('apple'),
    }));

    app.post('/v1/auth/oauth', { schema: { body: OAuthSignInInput, response: { 200: AuthResult } } }, async (request) => {
      const { provider, idToken, device, displayName } = request.body;
      const identity = await verifyIdToken(provider, idToken);
      const signedIn = await db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(userIdentities)
          .where(and(eq(userIdentities.provider, provider), eq(userIdentities.subject, identity.subject)))
          .limit(1);
        let user: typeof users.$inferSelect | null | undefined = null;
        if (existing) {
          [user] = await tx.select().from(users).where(eq(users.id, existing.userId)).limit(1);
          await tx.update(userIdentities).set({ lastUsedAt: new Date() }).where(eq(userIdentities.id, existing.id));
        } else {
          const email = linkableEmail(identity);
          user = email ? await emailOwner(tx, email) : null;
          if (!user) {
            [user] = await tx
              .insert(users)
              .values({ email, displayName: displayName ?? identity.name ?? null })
              .returning();
          }
          if (!user) throw new Error('user insert failed');
          await tx.insert(userIdentities).values({
            userId: user.id,
            provider,
            subject: identity.subject,
            email: identity.email,
            isPrivateRelay: identity.isPrivateRelay,
            lastUsedAt: new Date(),
          });
          await securityEvent(tx, user.id, 'identity.linked', { data: { provider } });
        }
        if (!user) throw errors.unauthorized('invalid_id_token');
        if (user.deletedAt) throw errors.forbidden('account_deleted');
        const known = await isKnownDevice(tx, user.id, device.installationId);
        const session = await createSession(tx, user.id, device);
        return { known, session, result: { accessToken: session.accessToken, refreshToken: session.refreshToken, user: toAuthUser(user) } };
      });
      await afterSignIn(signedIn.result.user.id, signedIn.session.deviceId, signedIn.known);
      return signedIn.result;
    });

    app.get('/v1/me/identities', { preHandler: requireAuth, schema: { response: { 200: IdentityList } } }, async (request) =>
      listIdentities(db, authOf(request).userId),
    );

    app.post('/v1/me/identities', { preHandler: requireAuth, schema: { body: LinkIdentityInput, response: { 200: IdentityList } } }, async (request) => {
      const { userId } = authOf(request);
      const { provider, idToken } = request.body;
      const identity = await verifyIdToken(provider, idToken);
      const [existing] = await db
        .select({ userId: userIdentities.userId })
        .from(userIdentities)
        .where(and(eq(userIdentities.provider, provider), eq(userIdentities.subject, identity.subject)))
        .limit(1);
      if (existing && existing.userId !== userId) throw errors.conflict('identity_in_use');
      if (!existing) {
        try {
          await db.insert(userIdentities).values({ userId, provider, subject: identity.subject, email: identity.email, isPrivateRelay: identity.isPrivateRelay });
        } catch (error) {
          if (isUniqueViolation(error)) throw errors.conflict('identity_in_use');
          throw error;
        }
        await securityEvent(db, userId, 'identity.linked', { data: { provider } });
      }
      return listIdentities(db, userId);
    });

    app.delete('/v1/me/identities/:id', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: IdentityList } } }, async (request) => {
      const { userId } = authOf(request);
      const current = await listIdentities(db, userId);
      const target = current.items.find((i) => i.id === request.params.id);
      if (!target) throw errors.notFound('identity_not_found');
      if (!target.removable) throw errors.conflict('last_identity');
      await db.delete(userIdentities).where(and(eq(userIdentities.id, request.params.id), eq(userIdentities.userId, userId)));
      await securityEvent(db, userId, 'identity.unlinked', { data: { provider: target.provider } });
      return listIdentities(db, userId);
    });
  },
});
