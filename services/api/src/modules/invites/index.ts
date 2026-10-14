// Circle invite links and QR codes (F7): expiry, maximum uses and optional
// join approval. The 256-bit token is returned once and stored as a SHA-256
// hash; previews and redemption take it in the body (never the URL path the
// API logs). The app's /i/<token> landing works signed out (preview only).
import { circleInvites, circleMembers } from '@finly/db';
import {
  CircleInviteCreate,
  CircleInviteCreated,
  CircleInviteList,
  CircleInvitePreview,
  CircleInviteRedeemResult,
  IdParams,
  TokenInput,
  type CircleInviteItem,
} from '@finly/validation';
import { and, desc, eq, isNull, lt, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { assertCircleMember, circleRole, isBlockedEitherWay } from '../../core/access.ts';
import { activity } from '../../core/activity.ts';
import { authOf, requireAuth } from '../../core/auth.ts';
import { clientIp } from '../../core/client-ip.ts';
import { hashToken, randomToken } from '../../core/crypto.ts';
import { db, type DbOrTx } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { defineModule } from '../../core/module.ts';
import { notify } from '../../core/notify.ts';
import { publicProfiles } from '../../core/users.ts';
import { adminIds, assertNotArchived, circleChanged, isAdminRole, loadCircle, memberCounts } from '../circles/lib.ts';
import { appUrl, deepLink, rateLimit } from '../friends/lib.ts';

type InviteRow = typeof circleInvites.$inferSelect;
const InviteParams = z.object({ id: z.uuid(), inviteId: z.uuid() });

export function inviteStatus(row: InviteRow, now = new Date()): CircleInviteItem['status'] {
  if (row.revokedAt) return 'revoked';
  if (row.expiresAt && row.expiresAt.getTime() <= now.getTime()) return 'expired';
  if (row.maxUses !== null && row.uses >= row.maxUses) return 'exhausted';
  return 'active';
}

async function toItems(rows: InviteRow[], executor: DbOrTx = db): Promise<CircleInviteItem[]> {
  const profiles = await publicProfiles(
    rows.map((r) => r.createdBy),
    executor,
  );
  return rows.map((r) => ({
    id: r.id,
    createdBy: profiles.get(r.createdBy) ?? null,
    expiresAt: r.expiresAt?.toISOString() ?? null,
    maxUses: r.maxUses,
    uses: r.uses,
    requiresApproval: r.requiresApproval,
    revokedAt: r.revokedAt?.toISOString() ?? null,
    status: inviteStatus(r),
    createdAt: r.createdAt.toISOString(),
  }));
}

/** The invite for a token when it can still be used; 404/410 problems otherwise (no detail about the circle). */
async function usableInvite(token: string, executor: DbOrTx = db): Promise<InviteRow> {
  const [row] = await executor.select().from(circleInvites).where(eq(circleInvites.tokenHash, hashToken(token))).limit(1);
  if (!row) throw errors.notFound('invite_not_found');
  const status = inviteStatus(row);
  if (status === 'revoked') throw errors.gone('invite_revoked');
  if (status === 'expired') throw errors.gone('invite_expired');
  if (status === 'exhausted') throw errors.gone('invite_exhausted');
  return row;
}

export default defineModule({
  name: 'invites',
  routes(app) {
    app.get('/v1/circles/:id/invites', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: CircleInviteList } } }, async (request) => {
      const { userId } = authOf(request);
      const circleId = request.params.id;
      const role = await assertCircleMember(userId, circleId);
      if (!isAdminRole(role)) throw errors.forbidden('circle_admin_required');
      const rows = await db.select().from(circleInvites).where(eq(circleInvites.circleId, circleId)).orderBy(desc(circleInvites.createdAt)).limit(50);
      return { items: await toItems(rows) };
    });

    app.post(
      '/v1/circles/:id/invites',
      { preHandler: requireAuth, schema: { params: IdParams, body: CircleInviteCreate, response: { 201: CircleInviteCreated } } },
      async (request, reply) => {
        const { userId } = authOf(request);
        const circleId = request.params.id;
        const role = await assertCircleMember(userId, circleId);
        if (!isAdminRole(role)) throw errors.forbidden('circle_admin_required');
        assertNotArchived(await loadCircle(circleId));
        rateLimit(`circle-invite:${userId}`, 60, 3_600_000);
        const { expiresInHours, maxUses, requiresApproval } = request.body;
        const token = randomToken();
        const [row] = await db
          .insert(circleInvites)
          .values({ circleId, createdBy: userId, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + expiresInHours * 3_600_000), maxUses, requiresApproval })
          .returning();
        if (!row) throw new Error('invite insert failed');
        const [invite] = await toItems([row]);
        const path = `/i/${token}`;
        return reply.status(201).send({ invite: invite!, token, url: appUrl(path), deepLink: deepLink(path) });
      },
    );

    app.post(
      '/v1/circles/:id/invites/:inviteId/revoke',
      { preHandler: requireAuth, schema: { params: InviteParams, response: { 200: z.object({ ok: z.literal(true) }) } } },
      async (request) => {
        const { userId } = authOf(request);
        const { id: circleId, inviteId } = request.params;
        const role = await assertCircleMember(userId, circleId);
        if (!isAdminRole(role)) throw errors.forbidden('circle_admin_required');
        const updated = await db
          .update(circleInvites)
          .set({ revokedAt: new Date() })
          .where(and(eq(circleInvites.id, inviteId), eq(circleInvites.circleId, circleId), isNull(circleInvites.revokedAt)))
          .returning({ id: circleInvites.id });
        if (updated.length === 0) throw errors.notFound('invite_not_found');
        return { ok: true as const };
      },
    );

    // Public: the invite landing shows the circle before sign-in.
    app.post('/v1/circle-invites/preview', { schema: { body: TokenInput, response: { 200: CircleInvitePreview } } }, async (request) => {
      rateLimit(`invite-preview:${request.auth?.userId ?? clientIp(request)}`, 60, 60_000);
      const invite = await usableInvite(request.body.token);
      const circle = await loadCircle(invite.circleId);
      if (circle.archivedAt) throw errors.gone('invite_revoked');
      const viewer = request.auth?.userId;
      const count = (await memberCounts([circle.id])).get(circle.id) ?? 0;
      return {
        circleId: circle.id,
        circleName: circle.name,
        emoji: circle.emoji,
        type: circle.type,
        memberCount: count,
        requiresApproval: invite.requiresApproval || circle.requiresApproval,
        alreadyMember: viewer ? (await circleRole(viewer, circle.id)) !== null : null,
      };
    });

    app.post('/v1/circle-invites/redeem', { preHandler: requireAuth, schema: { body: TokenInput, response: { 200: CircleInviteRedeemResult } } }, async (request) => {
      const { userId } = authOf(request);
      rateLimit(`invite-redeem:${userId}`, 30, 60_000);
      const result = await db.transaction(async (tx) => {
        const invite = await usableInvite(request.body.token, tx);
        const circle = await loadCircle(invite.circleId, tx);
        if (circle.archivedAt) throw errors.gone('invite_revoked');
        const out = { circleId: circle.id, circleName: circle.name };
        const [member] = await tx
          .select()
          .from(circleMembers)
          .where(and(eq(circleMembers.circleId, circle.id), eq(circleMembers.userId, userId)))
          .limit(1);
        if (member?.status === 'active') return { ...out, status: 'already_member' as const };
        if (member?.status === 'pending') return { ...out, status: 'pending' as const };
        // F2: a user blocked by (or blocking) whoever shared the invite or the owner cannot join through it.
        if ((await isBlockedEitherWay(userId, invite.createdBy, tx)) || (await isBlockedEitherWay(userId, circle.ownerId, tx))) {
          throw errors.notFound('invite_not_found');
        }
        // Count the use atomically, so concurrent joins never exceed maxUses.
        const counted = await tx
          .update(circleInvites)
          .set({ uses: sql`${circleInvites.uses} + 1` })
          .where(
            and(
              eq(circleInvites.id, invite.id),
              isNull(circleInvites.revokedAt),
              or(isNull(circleInvites.maxUses), lt(circleInvites.uses, circleInvites.maxUses)),
            ),
          )
          .returning({ id: circleInvites.id });
        if (counted.length === 0) throw errors.gone('invite_exhausted');
        const status = invite.requiresApproval || circle.requiresApproval ? ('pending' as const) : ('active' as const);
        const now = new Date();
        if (member) {
          await tx
            .update(circleMembers)
            .set({ status, role: 'member', joinedAt: status === 'active' ? now : null, leftAt: null, invitedBy: invite.createdBy })
            .where(and(eq(circleMembers.circleId, circle.id), eq(circleMembers.userId, userId)));
        } else {
          await tx.insert(circleMembers).values({ circleId: circle.id, userId, role: 'member', status, invitedBy: invite.createdBy, joinedAt: status === 'active' ? now : null });
        }
        if (status === 'active') {
          await activity(circle.id, { type: 'member.joined', actorId: userId, data: { userId, via: 'invite' } }, { tx });
          return { ...out, status: 'joined' as const };
        }
        const admins = await adminIds(circle.id, tx);
        const name = (await publicProfiles([userId], tx)).get(userId)?.displayName ?? 'Seseorang';
        await notify(
          admins,
          {
            type: 'circle.join_request',
            title: 'Permintaan gabung circle',
            body: `${name} ingin bergabung ke circle ${circle.name}.`,
            data: { route: `/circles/${circle.id}?tab=social.members`, circleId: circle.id },
          },
          { tx },
        );
        return { ...out, status: 'pending' as const };
      });
      if (result.status !== 'already_member') circleChanged(result.circleId, [userId]);
      return { status: result.status, circleId: result.circleId, circleName: result.circleName };
    });
  },
});
