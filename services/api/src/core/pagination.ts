// Opaque keyset cursors: base64url JSON of { t: ISO time, id }.

export interface CursorValue {
  t: string;
  id: string;
}

export function encodeCursor(time: Date | string, id: string): string {
  const t = typeof time === 'string' ? time : time.toISOString();
  return Buffer.from(JSON.stringify({ t, id })).toString('base64url');
}

export function decodeCursor(cursor: string | undefined | null): CursorValue | null {
  if (!cursor) return null;
  try {
    const value = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as Partial<CursorValue>;
    if (typeof value.t !== 'string' || typeof value.id !== 'string' || Number.isNaN(Date.parse(value.t))) return null;
    return { t: value.t, id: value.id };
  } catch {
    return null;
  }
}
