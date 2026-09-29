// Finly codes in QR codes and shared links:
//   circle invite:  https://<app>/i/<token>             finly://i/<token>
//   add a friend:   https://<app>/friends/add?code=<t>  finly://friends/add?code=<t>
// A bare token (pasted on web) is returned as "raw"; the caller picks its kind.

export type FinlyCode = { kind: 'invite'; token: string } | { kind: 'friend'; token: string } | { kind: 'raw'; token: string };

const TOKEN = '[A-Za-z0-9_-]{16,200}';
const INVITE_RE = new RegExp(`(?:^|/)i/(${TOKEN})(?:[/?#]|$)`);
const FRIEND_RE = new RegExp(`friends/add\\?(?:.*&)?code=(${TOKEN})(?:[&#]|$)`);
const RAW_RE = new RegExp(`^${TOKEN}$`);

export function parseFinlyCode(input: string): FinlyCode | null {
  const value = input.trim();
  if (!value) return null;
  const invite = INVITE_RE.exec(value);
  if (invite?.[1]) return { kind: 'invite', token: invite[1] };
  const friend = FRIEND_RE.exec(value);
  if (friend?.[1]) return { kind: 'friend', token: friend[1] };
  if (RAW_RE.test(value)) return { kind: 'raw', token: value };
  return null;
}

/** The in-app route for a code (raw tokens default to `rawAs`). */
export function routeForCode(code: FinlyCode, rawAs: 'invite' | 'friend' = 'friend'): string {
  const kind = code.kind === 'raw' ? rawAs : code.kind;
  return kind === 'invite' ? `/i/${code.token}` : `/friends/add?code=${code.token}`;
}
