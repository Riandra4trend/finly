// UUIDv7 identifiers (ADR-005), created in application code, on the device for
// offline creates. Needs globalThis.crypto.getRandomValues (Node, browsers;
// React Native needs a polyfill such as expo-crypto).

interface CryptoLike {
  getRandomValues<T extends Uint8Array>(array: T): T;
}

function randomBytes(n: number): Uint8Array {
  const c = (globalThis as unknown as { crypto?: CryptoLike }).crypto;
  if (!c?.getRandomValues) throw new Error('crypto.getRandomValues is not available');
  return c.getRandomValues(new Uint8Array(n));
}

const HEX = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'));

/** A new lowercase UUIDv7 string. */
export function newId(now: number = Date.now()): string {
  const b = randomBytes(16);
  let ts = now;
  for (let i = 5; i >= 0; i--) {
    b[i] = ts % 256;
    ts = Math.floor(ts / 256);
  }
  b[6] = ((b[6] ?? 0) & 0x0f) | 0x70;
  b[8] = ((b[8] ?? 0) & 0x3f) | 0x80;
  const h = Array.from(b, (x) => HEX[x] ?? '00').join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}
