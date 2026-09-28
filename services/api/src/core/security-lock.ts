// STUB (foundation). The identity stream replaces the body with the 24-hour
// lock after a phone or email change (F9 "Sessions and recovery"): read
// security_locks where locked_until > now(). Callers (payment-method changes,
// data export) respond 423 security_locked when it returns true.
export async function isSecurityLocked(_userId: string): Promise<boolean> {
  return false;
}
