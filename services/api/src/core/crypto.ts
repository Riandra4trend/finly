// Field encryption, blind indexes, token hashing and PIN hashing.
// MVP: keys come from env (dev defaults) instead of KMS envelope encryption
// (ADR-013 deviation, docs/MVP.md). Never log plaintext or keys.
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { config } from './context.ts';

const scryptAsync = promisify(scrypt) as (password: string, salt: Buffer, keylen: number) => Promise<Buffer>;

function key(): Buffer {
  return Buffer.from(config().FINLY_ENCRYPTION_KEY, 'base64');
}

/** AES-256-GCM. Output "v1.<iv>.<tag>.<ciphertext>" in base64url. `context` binds the ciphertext (AAD). */
export function encryptField(plaintext: string, context = ''): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  cipher.setAAD(Buffer.from(context));
  const ct = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ['v1', iv.toString('base64url'), tag.toString('base64url'), ct.toString('base64url')].join('.');
}

export function decryptField(value: string, context = ''): string {
  const [v, iv, tag, ct] = value.split('.');
  if (v !== 'v1' || !iv || !tag || ct === undefined) throw new Error('unsupported ciphertext');
  const decipher = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url'));
  decipher.setAAD(Buffer.from(context));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(ct, 'base64url')), decipher.final()]).toString('utf8');
}

/** Keyed hash for equality lookups on encrypted or private values (for example phone numbers). */
export function blindIndex(value: string, purpose: string): string {
  return createHmac('sha256', config().FINLY_BLIND_INDEX_KEY).update(`${purpose}:${value}`).digest('hex');
}

export function sha256Hex(value: string | Buffer): string {
  return createHash('sha256').update(value).digest('hex');
}

/** 256-bit random bearer token, base64url (ADR-005). Store only hashToken(token). */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

export function hashToken(token: string): string {
  return sha256Hex(token);
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/** Random numeric code with the given number of digits. */
export function randomDigits(length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) out += String(randomInt(10));
  return out;
}

/** scrypt hash of a 6-digit PIN: "scrypt.<salt>.<hash>". */
export async function hashPin(pin: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scryptAsync(pin, salt, 32);
  return `scrypt.${salt.toString('base64url')}.${hash.toString('base64url')}`;
}

export async function verifyPin(pin: string, stored: string): Promise<boolean> {
  const [alg, salt, hash] = stored.split('.');
  if (alg !== 'scrypt' || !salt || !hash) return false;
  const actual = await scryptAsync(pin, Buffer.from(salt, 'base64url'), 32);
  const expected = Buffer.from(hash, 'base64url');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** Payment-method account numbers (F6): encrypted at rest, bound to the method id. */
export function encryptAccountNumber(paymentMethodId: string, accountNumber: string): string {
  return encryptField(accountNumber, `payment_method:${paymentMethodId}`);
}

export function decryptAccountNumber(paymentMethodId: string, ciphertext: string): string {
  return decryptField(ciphertext, `payment_method:${paymentMethodId}`);
}

/** Masks an account number for display: "•••• 4821". */
export function maskLast4(value: string | null | undefined): string {
  if (!value) return '••••';
  const digits = value.replace(/\s+/g, '');
  return `•••• ${digits.slice(-4)}`;
}
