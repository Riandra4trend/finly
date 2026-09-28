// Expo push provider (on only with EXPO_PUSH_ENABLED=true). Push previews are
// visible on lock screens, so the text is sanitized once more here: long digit
// runs (account or phone numbers) are masked, and balances never appear because
// notification copy never carries them (docs/MVP.md). Only navigation ids are
// sent as data.
import type { PushMessage, PushProvider } from '../../core/notify.ts';
import { log } from '../../core/context.ts';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const BATCH = 100;

/**
 * Masks digit runs of 6 or more (spaces, dots and dashes allowed between
 * digits), except rupiah amounts written "Rp 1.250.000" (bill amounts may show, F2).
 */
export function sanitizePushText(text: string): string {
  return text.replace(/\+?\d(?:[\d .-]{4,}\d)/g, (match: string, offset: number, full: string) => {
    if (/Rp\s?$/i.test(full.slice(Math.max(0, offset - 3), offset))) return match;
    return match.replace(/\D/g, '').length >= 6 ? '••••' : match;
  });
}

/** Keeps only short string ids and routes in the push data payload. */
export function pushData(data: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(data)) {
    if (typeof value === 'string' && value.length <= 200 && (key === 'route' || key.endsWith('Id'))) out[key] = value;
  }
  return out;
}

export const expoPushProvider: PushProvider = {
  name: 'expo',
  async send(tokens: string[], message: PushMessage): Promise<void> {
    const title = sanitizePushText(message.title);
    const body = sanitizePushText(message.body);
    const data = pushData(message.data);
    for (let i = 0; i < tokens.length; i += BATCH) {
      const messages = tokens.slice(i, i + BATCH).map((to) => ({ to, title, body, data, sound: 'default', priority: 'high' }));
      const res = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: { accept: 'application/json', 'content-type': 'application/json' },
        body: JSON.stringify(messages),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) log().warn({ status: res.status, count: messages.length }, 'expo_push_failed');
    }
  },
};
