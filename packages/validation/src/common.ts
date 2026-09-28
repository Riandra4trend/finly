import { z } from 'zod';

/** Lowercase UUID (UUIDv7 from newId(); any RFC 9562 version accepted). */
export const Id = z.uuid();

export const IsoDateTime = z.iso.datetime({ offset: true });
export const IsoDate = z.iso.date();

/** Integer minor units (IDR sen), a JavaScript safe integer. */
export const AmountMinor = z.number().int().refine(Number.isSafeInteger, 'amount_out_of_range');
export const PositiveAmountMinor = AmountMinor.refine((v) => v > 0, 'amount_must_be_positive');
export const NonNegativeAmountMinor = AmountMinor.refine((v) => v >= 0, 'amount_must_not_be_negative');
/** User-entered IDR amounts are whole rupiah (ADR-007): divisible by 100 sen. */
export const WholeRupiahMinor = AmountMinor.refine((v) => v % 100 === 0, 'amount_must_be_whole_rupiah');

/** MVP supports IDR only; the column and field exist for later multi-currency trips. */
export const Currency = z.literal('IDR');

export const Money = z.object({ amountMinor: AmountMinor, currency: Currency });
export type Money = z.infer<typeof Money>;

export const Locale = z.enum(['id', 'en']);
export const Timezone = z.enum(['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura']);
export const Platform = z.enum(['ios', 'android', 'web']);

/**
 * Indonesian phone number normalized to E.164: "0812-3456-789", "62812...",
 * "+62 812 ..." all become "+62812...". Other country codes are accepted when
 * written with "+".
 */
export function normalizePhone(input: string): string | null {
  const cleaned = input.replace(/[\s\-().]/g, '');
  let digits: string;
  if (cleaned.startsWith('+')) digits = cleaned.slice(1);
  else if (cleaned.startsWith('62')) digits = cleaned;
  else if (cleaned.startsWith('0')) digits = '62' + cleaned.slice(1);
  else if (cleaned.startsWith('8')) digits = '62' + cleaned;
  else return null;
  if (!/^\d+$/.test(digits)) return null;
  if (digits.startsWith('62')) {
    // Indonesian mobile numbers: +62 8xx, 9 to 12 digits after the country code.
    if (!/^628\d{7,11}$/.test(digits)) return null;
  } else if (digits.length < 8 || digits.length > 15) {
    return null;
  }
  return '+' + digits;
}

export const Phone = z.string().transform((v, ctx) => {
  const n = normalizePhone(v);
  if (!n) {
    ctx.addIssue({ code: 'custom', message: 'invalid_phone' });
    return z.NEVER;
  }
  return n;
});

export const Email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ message: 'invalid_email' }))
  .refine((v) => v.length <= 254, 'invalid_email');

export const RESERVED_USERNAMES = new Set([
  'admin',
  'administrator',
  'finly',
  'support',
  'bantuan',
  'help',
  'root',
  'system',
  'sistem',
  'official',
  'resmi',
  'cs',
  'staff',
  'api',
  'www',
  'me',
  'null',
  'undefined',
  'guest',
  'tamu',
]);

export const Username = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9](?:[a-z0-9_.]{1,18}[a-z0-9_])$/, 'invalid_username')
  .refine((v) => !v.includes('..'), 'invalid_username')
  .refine((v) => !RESERVED_USERNAMES.has(v), 'username_reserved');

export const DisplayName = z.string().trim().min(1).max(60);

export const Pin = z.string().regex(/^\d{6}$/, 'invalid_pin');

export const Cursor = z.string().max(200);
export const PageQuery = z.object({
  cursor: Cursor.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
export type PageQuery = z.infer<typeof PageQuery>;

export const BBox = z.object({
  x: z.number().min(0),
  y: z.number().min(0),
  w: z.number().min(0),
  h: z.number().min(0),
});
export type BBox = z.infer<typeof BBox>;

/** RFC 9457 problem details as sent by the API (never with amounts, names or captured text). */
export const Problem = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number().int(),
  code: z.string(),
  detail: z.string().optional(),
  errors: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
});
export type Problem = z.infer<typeof Problem>;

export const IdParams = z.object({ id: Id });
