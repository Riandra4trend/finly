// Seed step registry: append one line per step; never reorder others (docs/MVP.md).
// Steps run in order and must be idempotent. DEMO data only.
import type { SeedStep } from '../core/module.ts';

export const seedSteps: SeedStep[] = [
  (await import('./core.ts')).default,
  (await import('./social.ts')).default,
  (await import('./money.ts')).default,
  (await import('./bills.ts')).default,
  (await import('./capture.ts')).default,
  (await import('./demo-month.ts')).default,
];
