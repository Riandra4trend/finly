// Guest phone numbers are encrypted at rest (DATA_MODEL bill_participants
// guest_phone_enc, F21). The bills module seals them on save and opens them
// only for the bill creator. Sealing is idempotent: a value that is already
// ciphertext (a draft saved without participants keeps the stored rows) is kept.
import { decryptField, encryptField } from '../../core/crypto.ts';

const CONTEXT = 'bill_participant.guest_phone';

function isSealed(value: string): boolean {
  if (!value.startsWith('v1.')) return false;
  try {
    decryptField(value, CONTEXT);
    return true;
  } catch {
    return false;
  }
}

export function sealGuestPhone(value: string | null | undefined): string | null {
  if (!value) return null;
  return isSealed(value) ? value : encryptField(value, CONTEXT);
}

/** The plaintext phone, or null (also for legacy or unreadable values, which are never returned raw). */
export function openGuestPhone(value: string | null | undefined): string | null {
  if (!value) return null;
  if (!value.startsWith('v1.')) return null;
  try {
    return decryptField(value, CONTEXT);
  } catch {
    return null;
  }
}
