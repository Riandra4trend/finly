// Circles (F7): create, list, detail, edit and settings, members and roles,
// direct adds (subject to blocks and the target's "who can add me" setting),
// join approvals, leave, remove, transfer ownership, archive (only without
// open obligations) and the activity feed. Invite links live in ../invites.
import { circleMembers, circles, files } from '@finly/db';
import {
  CircleActivityPage,
  CircleCreate,
  CircleCreated,
  CircleDetail,
  CircleList,
  CircleMemberList,
  CircleMemberParams,
  CircleMembersAdd,
  CircleMembersAddResult,
  CircleSettings,
  CircleUpdate,
  IdParams,
  MemberRoleChange,
  OwnershipTransfer,
  PageQuery,
  type CircleMemberItem,
  type CircleRole,
  type PublicProfile,
} from '@finly/validation';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { assertCircleMember, circleRole } from '../../core/access.ts';
import { activity, listActivity } from '../../core/activity.ts';
import { authOf, requireAuth } from '../../core/auth.ts';
import { db, type DbOrTx, type Tx } from '../../core/db.ts';
import { errors } from '../../core/errors.ts';
import { defineModule } from '../../core/module.ts';
import { notify } from '../../core/notify.ts';
import { publicProfiles } from '../../core/users.ts';
import { canAddToCircle } from '../friends/lib.ts';
import {
  assertNotArchived,
  circleChanged,
  circleDetail,
  isAdminRole,
  loadCircle,
  memberCounts,
  openObligationCount,
  toSummary,
  usersWithOpenObligations,
  type CircleRow,
} from './lib.ts';

const Ok = z.object({ ok: z.literal(true) });
const ListQuery = z.object({ includeArchived: z.enum(['true', 'false']).optional() });

type Skipped = z.infer<typeof CircleMembersAddResult>['skipped'][number];

async function assertAdmin(userId: string, circleId: string, executor: DbOrTx = db): Promise<CircleRole> {
  const role = await assertCircleMember(userId, circleId, executor);
  if (!isAdminRole(role)) throw errors.forbidden('circle_admin_required');
  return role;
}

async function assertOwner(userId: string, circleId: string, executor: DbOrTx = db): Promise<void> {
  const role = await assertCircleMember(userId, circleId, executor);
  if (role !== 'owner') throw errors.forbidden('circle_owner_required');
}

async function assertPhoto(userId: string, fileId: string | null | undefined, executor: DbOrTx): Promise<void> {
  if (!fileId) return;
  const [file] = await executor
    .select({ owner: files.ownerUserId, purpose: files.purpose })
    .from(files)
    .where(and(eq(files.id, fileId), isNull(files.deletedAt)))
    .limit(1);
  if (!file || file.owner !== userId || (file.purpose !== 'circle_photo' && file.purpose !== 'avatar')) throw errors.badRequest('invalid_photo');
}

async function nameOf(userId: string, executor: DbOrTx = db): Promise<string> {
  return (await publicProfiles([userId], executor)).get(userId)?.displayName ?? 'Seseorang';
}

/**
 * Adds users directly as active members. Each target must allow the actor to
 * add them (F2: never when blocked either way; friends only unless they allow anyone).
 */
export async function addMembers(tx: Tx, circle: CircleRow, actorId: string, userIds: readonly string[]): Promise<{ added: string[]; skipped: Skipped[] }> {
  const added: string[] = [];
  const skipped: Skipped[] = [];
  const unique = [...new Set(userIds)];
  const existing = unique.length
    ? await tx
        .select()
        .from(circleMembers)
        .where(and(eq(circleMembers.circleId, circle.id), inArray(circleMembers.userId, unique)))
    : [];
  const byUser = new Map(existing.map((m) => [m.userId, m]));
  const now = new Date();
  for (const targetId of unique) {
    const row = byUser.get(targetId);
    if (targetId === actorId || row?.status === 'active') {
      skipped.push({ userId: targetId, reason: 'already_member' });
      continue;
    }
    if (!(await canAddToCircle(actorId, targetId, tx))) {
      skipped.push({ userId: targetId, reason: 'not_allowed' });
      continue;
    }
    if (row) {
      await tx
        .update(circleMembers)
        .set({ status: 'active', role: 'member', joinedAt: now, leftAt: null, invitedBy: actorId })
        .where(and(eq(circleMembers.circleId, circle.id), eq(circleMembers.userId, targetId)));
    } else {
      await tx.insert(circleMembers).values({ circleId: circle.id, userId: targetId, role: 'member', status: 'active', invitedBy: actorId, joinedAt: now });
    }
    added.push(targetId);
  }
  if (added.length > 0) {
    const actorName = await nameOf(actorId, tx);
    await notify(
      added,
      { type: 'circle.added', title: 'Kamu masuk circle baru', body: `${actorName} menambahkanmu ke circle ${circle.name}.`, data: { route: `/circles/${circle.id}`, circleId: circle.id } },
      { tx },
    );
    for (const userId of added) await activity(circle.id, { type: 'member.added', actorId, data: { userId } }, { tx });
  }
  return { added, skipped };
}

async function setMemberStatus(tx: Tx, circleId: string, userId: string, status: 'left' | 'removed'): Promise<void> {
  await tx
    .update(circleMembers)
    .set({ status, leftAt: new Date(), role: 'member' })
    .where(and(eq(circleMembers.circleId, circleId), eq(circleMembers.userId, userId)));
}

async function memberRow(circleId: string, userId: string, executor: DbOrTx = db) {
  const [row] = await executor
    .select()
    .from(circleMembers)
    .where(and(eq(circleMembers.circleId, circleId), eq(circleMembers.userId, userId)))
    .limit(1);
  return row ?? null;
}

export default defineModule({
  name: 'circles',
  routes(app) {
    app.get('/v1/circles', { preHandler: requireAuth, schema: { querystring: ListQuery, response: { 200: CircleList } } }, async (request) => {
      const { userId } = authOf(request);
      const includeArchived = request.query.includeArchived === 'true';
      const rows = await db
        .select({ circle: circles, role: circleMembers.role })
        .from(circleMembers)
        .innerJoin(circles, eq(circles.id, circleMembers.circleId))
        .where(and(eq(circleMembers.userId, userId), eq(circleMembers.status, 'active'), includeArchived ? undefined : isNull(circles.archivedAt)));
      const counts = await memberCounts(rows.map((r) => r.circle.id));
      const items = rows
        .map((r) => toSummary(r.circle, r.role, counts.get(r.circle.id) ?? 0))
        .sort((a, b) => Number(a.isArchived) - Number(b.isArchived) || a.name.localeCompare(b.name, 'id'));
      return { items };
    });

    app.post('/v1/circles', { preHandler: requireAuth, schema: { body: CircleCreate, response: { 201: CircleCreated } } }, async (request, reply) => {
      const { userId } = authOf(request);
      const body = request.body;
      const result = await db.transaction(async (tx) => {
        await assertPhoto(userId, body.photoFileId, tx);
        const [row] = await tx
          .insert(circles)
          .values({
            name: body.name,
            emoji: body.emoji ?? null,
            photoFileId: body.photoFileId ?? null,
            type: body.type,
            ownerId: userId,
            settings: CircleSettings.parse(body.settings ?? {}),
            requiresApproval: body.requiresApproval ?? false,
          })
          .returning();
        if (!row) throw new Error('circle insert failed');
        await tx.insert(circleMembers).values({ circleId: row.id, userId, role: 'owner', status: 'active', joinedAt: new Date() });
        await activity(row.id, { type: 'circle.created', actorId: userId, data: { name: row.name } }, { tx });
        const members = body.memberIds?.length ? await addMembers(tx, row, userId, body.memberIds) : { added: [], skipped: [] };
        return { circleId: row.id, members };
      });
      circleChanged(result.circleId, [userId, ...result.members.added]);
      return reply.status(201).send({ ...(await circleDetail(result.circleId, 'owner')), skipped: result.members.skipped });
    });

    app.get('/v1/circles/:id', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: CircleDetail } } }, async (request) => {
      const { userId } = authOf(request);
      const role = await assertCircleMember(userId, request.params.id);
      return circleDetail(request.params.id, role);
    });

    app.patch('/v1/circles/:id', { preHandler: requireAuth, schema: { params: IdParams, body: CircleUpdate, response: { 200: CircleDetail } } }, async (request) => {
      const { userId } = authOf(request);
      const circleId = request.params.id;
      const body = request.body;
      const role = await db.transaction(async (tx) => {
        const r = await assertAdmin(userId, circleId, tx);
        const row = await loadCircle(circleId, tx);
        assertNotArchived(row);
        if (body.expectedVersion !== undefined && body.expectedVersion !== row.version) throw errors.conflict('version_conflict');
        if (body.photoFileId !== undefined) await assertPhoto(userId, body.photoFileId, tx);
        const patch: Partial<typeof circles.$inferInsert> = {};
        const fields: string[] = [];
        const change = <K extends 'name' | 'emoji' | 'photoFileId' | 'type' | 'requiresApproval'>(key: K, value: CircleRow[K] | undefined) => {
          if (value === undefined || value === row[key]) return;
          patch[key] = value;
          fields.push(key);
        };
        change('name', body.name);
        change('emoji', body.emoji);
        change('photoFileId', body.photoFileId);
        change('type', body.type);
        change('requiresApproval', body.requiresApproval);
        if (body.settings) {
          const merged = CircleSettings.parse({ ...CircleSettings.parse(row.settings ?? {}), ...Object.fromEntries(Object.entries(body.settings).filter(([, v]) => v !== undefined)) });
          patch.settings = merged;
          fields.push('settings');
        }
        if (fields.length > 0) {
          await tx
            .update(circles)
            .set({ ...patch, version: sql`${circles.version} + 1` })
            .where(eq(circles.id, circleId));
          await activity(circleId, { type: fields.length === 1 && fields[0] === 'settings' ? 'circle.settings_updated' : 'circle.updated', actorId: userId, data: { fields } }, { tx });
        }
        return r;
      });
      circleChanged(circleId);
      return circleDetail(circleId, role);
    });

    app.post('/v1/circles/:id/archive', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: CircleDetail } } }, async (request) => {
      const { userId } = authOf(request);
      const circleId = request.params.id;
      await db.transaction(async (tx) => {
        await assertOwner(userId, circleId, tx);
        const row = await loadCircle(circleId, tx);
        if (row.archivedAt) return;
        // F7: only when nothing is owed inside the circle.
        if ((await openObligationCount(circleId, tx)) > 0) throw errors.conflict('circle_has_open_obligations');
        await tx
          .update(circles)
          .set({ archivedAt: new Date(), version: sql`${circles.version} + 1` })
          .where(eq(circles.id, circleId));
        await activity(circleId, { type: 'circle.archived', actorId: userId }, { tx });
      });
      circleChanged(circleId);
      return circleDetail(circleId, 'owner');
    });

    app.post('/v1/circles/:id/unarchive', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: CircleDetail } } }, async (request) => {
      const { userId } = authOf(request);
      const circleId = request.params.id;
      await db.transaction(async (tx) => {
        await assertOwner(userId, circleId, tx);
        const row = await loadCircle(circleId, tx);
        if (!row.archivedAt) return;
        await tx
          .update(circles)
          .set({ archivedAt: null, version: sql`${circles.version} + 1` })
          .where(eq(circles.id, circleId));
        await activity(circleId, { type: 'circle.unarchived', actorId: userId }, { tx });
      });
      circleChanged(circleId);
      return circleDetail(circleId, 'owner');
    });

    app.post(
      '/v1/circles/:id/transfer-ownership',
      { preHandler: requireAuth, schema: { params: IdParams, body: OwnershipTransfer, response: { 200: CircleDetail } } },
      async (request) => {
        const { userId } = authOf(request);
        const circleId = request.params.id;
        const target = request.body.userId;
        await db.transaction(async (tx) => {
          await assertOwner(userId, circleId, tx);
          const row = await loadCircle(circleId, tx);
          assertNotArchived(row);
          if (target === userId) throw errors.badRequest('already_owner');
          if ((await circleRole(target, circleId, tx)) === null) throw errors.notFound('member_not_found');
          await tx
            .update(circles)
            .set({ ownerId: target, version: sql`${circles.version} + 1` })
            .where(eq(circles.id, circleId));
          await tx.update(circleMembers).set({ role: 'owner' }).where(and(eq(circleMembers.circleId, circleId), eq(circleMembers.userId, target)));
          await tx.update(circleMembers).set({ role: 'admin' }).where(and(eq(circleMembers.circleId, circleId), eq(circleMembers.userId, userId)));
          await activity(circleId, { type: 'circle.ownership_transferred', actorId: userId, data: { userId: target } }, { tx });
          await notify(
            [target],
            { type: 'circle.ownership', title: 'Kamu sekarang pemilik circle', body: `Kamu sekarang pemilik circle ${row.name}.`, data: { route: `/circles/${circleId}`, circleId } },
            { tx },
          );
        });
        circleChanged(circleId, [target]);
        return circleDetail(circleId, 'admin');
      },
    );

    // ---- members --------------------------------------------------------------------------
    app.get('/v1/circles/:id/members', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: CircleMemberList } } }, async (request) => {
      const { userId } = authOf(request);
      const circleId = request.params.id;
      const role = await assertCircleMember(userId, circleId);
      const rows = await db.select().from(circleMembers).where(eq(circleMembers.circleId, circleId));
      const owing = await usersWithOpenObligations(circleId);
      const visible = rows.filter((m) => m.status === 'active' || (m.status === 'pending' && isAdminRole(role)) || ((m.status === 'left' || m.status === 'removed') && owing.has(m.userId)));
      const profiles = await publicProfiles(visible.map((m) => m.userId));
      const rank = (m: (typeof rows)[number]) => (m.status === 'pending' ? 0 : m.status === 'active' ? (m.role === 'owner' ? 1 : m.role === 'admin' ? 2 : 3) : 4);
      const items: CircleMemberItem[] = [];
      for (const m of visible.sort((a, b) => rank(a) - rank(b) || (profiles.get(a.userId)?.displayName ?? '').localeCompare(profiles.get(b.userId)?.displayName ?? '', 'id'))) {
        const user = profiles.get(m.userId);
        if (!user) continue;
        items.push({
          user,
          role: m.role,
          status: m.status,
          joinedAt: m.joinedAt?.toISOString() ?? null,
          leftAt: m.leftAt?.toISOString() ?? null,
          hasOpenObligations: owing.has(m.userId),
        });
      }
      return { items };
    });

    app.post(
      '/v1/circles/:id/members',
      { preHandler: requireAuth, schema: { params: IdParams, body: CircleMembersAdd, response: { 200: CircleMembersAddResult } } },
      async (request) => {
        const { userId } = authOf(request);
        const circleId = request.params.id;
        const result = await db.transaction(async (tx) => {
          await assertAdmin(userId, circleId, tx);
          const row = await loadCircle(circleId, tx);
          assertNotArchived(row);
          return addMembers(tx, row, userId, request.body.userIds);
        });
        circleChanged(circleId, result.added);
        const profiles = await publicProfiles(result.added);
        return { added: result.added.map((id) => profiles.get(id)).filter((p): p is PublicProfile => Boolean(p)), skipped: result.skipped };
      },
    );

    app.patch(
      '/v1/circles/:id/members/:userId',
      { preHandler: requireAuth, schema: { params: CircleMemberParams, body: MemberRoleChange, response: { 200: Ok } } },
      async (request) => {
        const { userId } = authOf(request);
        const { id: circleId, userId: target } = request.params;
        await db.transaction(async (tx) => {
          await assertOwner(userId, circleId, tx);
          assertNotArchived(await loadCircle(circleId, tx));
          const current = await circleRole(target, circleId, tx);
          if (current === null) throw errors.notFound('member_not_found');
          if (current === 'owner') throw errors.badRequest('cannot_change_owner_role');
          if (current === request.body.role) return;
          await tx
            .update(circleMembers)
            .set({ role: request.body.role })
            .where(and(eq(circleMembers.circleId, circleId), eq(circleMembers.userId, target)));
          await activity(circleId, { type: 'member.role_changed', actorId: userId, data: { userId: target, role: request.body.role } }, { tx });
        });
        circleChanged(circleId, [target]);
        return { ok: true as const };
      },
    );

    app.delete('/v1/circles/:id/members/:userId', { preHandler: requireAuth, schema: { params: CircleMemberParams, response: { 200: Ok } } }, async (request) => {
      const { userId } = authOf(request);
      const { id: circleId, userId: target } = request.params;
      if (target === userId) throw errors.badRequest('use_leave');
      await db.transaction(async (tx) => {
        const myRole = await assertAdmin(userId, circleId, tx);
        const row = await loadCircle(circleId, tx);
        assertNotArchived(row);
        const current = await circleRole(target, circleId, tx);
        if (current === null) throw errors.notFound('member_not_found');
        if (current === 'owner') throw errors.forbidden('cannot_remove_owner');
        if (current === 'admin' && myRole !== 'owner') throw errors.forbidden('circle_owner_required');
        await setMemberStatus(tx, circleId, target, 'removed');
        await activity(circleId, { type: 'member.removed', actorId: userId, data: { userId: target } }, { tx });
        await notify([target], { type: 'circle.removed', title: 'Kamu dikeluarkan dari circle', body: `Kamu tidak lagi menjadi anggota circle ${row.name}.`, data: { route: '/circle' } }, { tx });
      });
      circleChanged(circleId, [target]);
      return { ok: true as const };
    });

    app.post('/v1/circles/:id/members/:userId/approve', { preHandler: requireAuth, schema: { params: CircleMemberParams, response: { 200: Ok } } }, async (request) => {
      const { userId } = authOf(request);
      const { id: circleId, userId: target } = request.params;
      await db.transaction(async (tx) => {
        await assertAdmin(userId, circleId, tx);
        const row = await loadCircle(circleId, tx);
        assertNotArchived(row);
        const member = await memberRow(circleId, target, tx);
        if (!member || member.status !== 'pending') throw errors.notFound('join_request_not_found');
        await tx
          .update(circleMembers)
          .set({ status: 'active', role: 'member', joinedAt: new Date(), leftAt: null })
          .where(and(eq(circleMembers.circleId, circleId), eq(circleMembers.userId, target)));
        await activity(circleId, { type: 'member.joined', actorId: target, data: { userId: target, approvedBy: userId } }, { tx });
        await notify(
          [target],
          { type: 'circle.join_approved', title: 'Permintaan gabung disetujui', body: `Kamu sekarang anggota circle ${row.name}.`, data: { route: `/circles/${circleId}`, circleId } },
          { tx },
        );
      });
      circleChanged(circleId, [target]);
      return { ok: true as const };
    });

    app.post('/v1/circles/:id/members/:userId/reject', { preHandler: requireAuth, schema: { params: CircleMemberParams, response: { 200: Ok } } }, async (request) => {
      const { userId } = authOf(request);
      const { id: circleId, userId: target } = request.params;
      await db.transaction(async (tx) => {
        await assertAdmin(userId, circleId, tx);
        const member = await memberRow(circleId, target, tx);
        if (!member || member.status !== 'pending') throw errors.notFound('join_request_not_found');
        await setMemberStatus(tx, circleId, target, 'removed');
      });
      circleChanged(circleId, [target]);
      return { ok: true as const };
    });

    app.post('/v1/circles/:id/leave', { preHandler: requireAuth, schema: { params: IdParams, response: { 200: Ok } } }, async (request) => {
      const { userId } = authOf(request);
      const circleId = request.params.id;
      await db.transaction(async (tx) => {
        const role = await assertCircleMember(userId, circleId, tx);
        if (role === 'owner') throw errors.conflict('owner_must_transfer');
        await setMemberStatus(tx, circleId, userId, 'left');
        await activity(circleId, { type: 'member.left', actorId: userId, data: { userId } }, { tx });
      });
      circleChanged(circleId, [userId]);
      return { ok: true as const };
    });

    // ---- activity feed ----------------------------------------------------------------------
    app.get(
      '/v1/circles/:id/activity',
      { preHandler: requireAuth, schema: { params: IdParams, querystring: PageQuery, response: { 200: CircleActivityPage } } },
      async (request) => {
        const { userId } = authOf(request);
        const circleId = request.params.id;
        await assertCircleMember(userId, circleId);
        const page = await listActivity(circleId, { cursor: request.query.cursor, limit: request.query.limit });
        const subjectOf = (data: Record<string, unknown>) => (typeof data.userId === 'string' ? data.userId : null);
        const ids = page.items.flatMap((i) => [i.actorId, subjectOf(i.data)]).filter((x): x is string => Boolean(x));
        const profiles = await publicProfiles(ids);
        return {
          items: page.items.map((i) => {
            const subject = subjectOf(i.data);
            return { ...i, actor: i.actorId ? (profiles.get(i.actorId) ?? null) : null, subject: subject ? (profiles.get(subject) ?? null) : null };
          }),
          nextCursor: page.nextCursor,
        };
      },
    );
  },
});
