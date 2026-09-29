// Raw MIME parsing with mailparser. Mail content is untrusted and never logged.
import { simpleParser, type AddressObject, type HeaderValue } from 'mailparser';

export interface ParsedMail {
  fromAddress: string | null;
  fromDomain: string | null;
  /** Every address the message says it was delivered to (envelope headers first). */
  recipients: string[];
  subject: string;
  /** Plain text body (generated from HTML when the mail has no text part). */
  text: string;
  messageId: string | null;
  date: Date | null;
}

function addresses(value: AddressObject | AddressObject[] | undefined): string[] {
  if (!value) return [];
  const list = Array.isArray(value) ? value : [value];
  const out: string[] = [];
  for (const item of list) {
    for (const entry of item.value) {
      if (entry.address) out.push(entry.address);
      for (const member of entry.group ?? []) if (member.address) out.push(member.address);
    }
  }
  return out;
}

function headerStrings(value: HeaderValue | undefined): string[] {
  if (value === undefined || value === null) return [];
  if (typeof value === 'string') return value.split(',');
  if (Array.isArray(value)) return value.flatMap((v) => (typeof v === 'string' ? v.split(',') : []));
  if (typeof value === 'object' && 'value' in value && Array.isArray((value as AddressObject).value)) return addresses(value as AddressObject);
  return [];
}

export function domainOf(address: string | null | undefined): string | null {
  if (!address) return null;
  const at = address.lastIndexOf('@');
  if (at < 0) return null;
  const domain = address
    .slice(at + 1)
    .trim()
    .toLowerCase()
    .replace(/>$/, '');
  return /^[a-z0-9.-]+\.[a-z0-9-]+$/.test(domain) ? domain : null;
}

/** Collapses whitespace per line and drops empty lines. */
function tidy(text: string): string {
  return text
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.replace(/[\t ]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

export async function parseMime(raw: Buffer): Promise<ParsedMail> {
  const mail = await simpleParser(raw, { skipImageLinks: true, skipTextToHtml: true, skipTextLinks: true });
  const from = addresses(mail.from)[0] ?? null;
  const envelope = ['delivered-to', 'x-original-to', 'x-forwarded-to', 'envelope-to'].flatMap((h) => headerStrings(mail.headers.get(h)));
  const recipients = [...envelope, ...addresses(mail.to), ...addresses(mail.cc)].map((a) => a.trim().toLowerCase()).filter(Boolean);
  const text = mail.text ?? (typeof mail.html === 'string' ? mail.html.replace(/<[^>]+>/g, ' ') : '');
  return {
    fromAddress: from ? from.toLowerCase() : null,
    fromDomain: domainOf(from),
    recipients: [...new Set(recipients)],
    subject: (mail.subject ?? '').trim().slice(0, 300),
    text: tidy(text).slice(0, 20_000),
    messageId: mail.messageId ?? null,
    date: mail.date ?? null,
  };
}
