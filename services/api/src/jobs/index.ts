// Scheduled job registry: append one line per job; never reorder others (docs/MVP.md).
import type { JobDefinition } from '../core/module.ts';

export const jobs: JobDefinition[] = [
  (await import('./cleanup.ts')).default,
  (await import('./settlement-reminders.ts')).default,
  (await import('./inbound-email-retention.ts')).default,
  (await import('./receipts-ocr.ts')).default,
  (await import('./capture-retention.ts')).default,
];
