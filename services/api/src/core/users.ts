// Public profiles: the only shape in which one user's data reaches another
// (no phone, email or balances).
import { users } from '@finly/db';
import type { PublicProfile } from '@finly/validation';
import { inArray } from 'drizzle-orm';
import { db, type DbOrTx } from './db.ts';
import { signedFileUrl } from './files.ts';

type UserRow = typeof users.$inferSelect;

export function toPublicProfile(user: Pick<UserRow, 'id' | 'displayName' | 'username' | 'avatarFileId' | 'deletedAt'>): PublicProfile {
  if (user.deletedAt) return { id: user.id, displayName: 'Pengguna Finly', username: null, avatarUrl: null };
  return {
    id: user.id,
    displayName: user.displayName ?? user.username ?? 'Pengguna Finly',
    username: user.username,
    avatarUrl: user.avatarFileId ? signedFileUrl(user.avatarFileId, 3600) : null,
  };
}

/** Public profiles by id (missing ids are omitted). */
export async function publicProfiles(ids: Iterable<string>, executor: DbOrTx = db): Promise<Map<string, PublicProfile>> {
  const list = [...new Set(ids)];
  if (list.length === 0) return new Map();
  const rows = await executor
    .select({ id: users.id, displayName: users.displayName, username: users.username, avatarFileId: users.avatarFileId, deletedAt: users.deletedAt })
    .from(users)
    .where(inArray(users.id, list));
  return new Map(rows.map((r) => [r.id, toPublicProfile(r)]));
}
