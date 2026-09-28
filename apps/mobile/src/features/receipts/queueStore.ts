// Web storage for the offline receipt queue: memory only (this tab). The
// native version (queueStore.native.ts) keeps photos in the app's documents.
export const PERSISTENT = false;

export async function loadIndex(): Promise<unknown> {
  return null;
}

export function saveIndex(_data: unknown): void {
  // memory only
}

/** Returns a URI that stays valid until the capture is sent. */
export async function keepPhoto(uri: string, _name: string): Promise<string> {
  return uri;
}

export function deletePhoto(_uri: string): void {
  // nothing stored
}
