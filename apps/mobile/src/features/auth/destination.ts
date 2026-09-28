// Client-side shaping of the sign-in destination. The server validates again.

/**
 * Normalises an Indonesian mobile number to E.164: "0812-3456-7890",
 * "62812…", "+62 812…" and "812…" all become "+62812…". Returns null when the
 * result is not a plausible +62 mobile number (8 to 13 digits after 62, starting with 8).
 */
export function normalizeIdPhone(input: string): string | null {
  let digits = input.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) digits = digits.slice(1);
  if (digits.startsWith('62')) digits = digits.slice(2);
  else if (digits.startsWith('0')) digits = digits.slice(1);
  if (!/^8\d{7,12}$/.test(digits)) return null;
  return `+62${digits}`;
}

export function normalizeEmail(input: string): string | null {
  const email = input.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? email : null;
}

/** "+6281234567890" → "+62 812-3456-7890" for display. */
export function formatIdPhone(e164: string): string {
  const m = /^\+62(\d{3})(\d{3,4})(\d{3,5})$/.exec(e164);
  return m ? `+62 ${m[1]}-${m[2]}-${m[3]}` : e164;
}
