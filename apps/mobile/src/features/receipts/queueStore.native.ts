// Native storage for the offline receipt queue: photos are copied into
// <documents>/receipt-queue with a small JSON index, and deleted once sent.
// (Verification deferred: needs an Android or iOS build.)
import { Directory, File, Paths } from 'expo-file-system';

export const PERSISTENT = true;

const dir = () => new Directory(Paths.document, 'receipt-queue');
const index = () => new File(dir(), 'queue.json');

function ensureDir(): Directory {
  const d = dir();
  if (!d.exists) d.create({ idempotent: true, intermediates: true });
  return d;
}

export async function loadIndex(): Promise<unknown> {
  try {
    const file = index();
    return file.exists ? (JSON.parse(await file.text()) as unknown) : null;
  } catch {
    return null;
  }
}

export function saveIndex(data: unknown): void {
  try {
    ensureDir();
    index().write(JSON.stringify(data));
  } catch {
    // Best effort: the queue still works in memory.
  }
}

export async function keepPhoto(uri: string, name: string): Promise<string> {
  try {
    const target = new File(ensureDir(), name);
    await new File(uri).copy(target);
    return target.uri;
  } catch {
    return uri;
  }
}

export function deletePhoto(uri: string): void {
  try {
    if (uri.startsWith(dir().uri)) new File(uri).delete();
  } catch {
    // already gone
  }
}
