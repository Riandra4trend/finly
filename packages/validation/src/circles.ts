import { z } from 'zod';
import { RoundingUnit, SplitMode } from './bills.ts';

export const CircleType = z.enum(['friends', 'trip', 'household', 'office', 'other']);
export type CircleType = z.infer<typeof CircleType>;

export const CircleRole = z.enum(['owner', 'admin', 'member']);
export type CircleRole = z.infer<typeof CircleRole>;

export const CircleMemberStatus = z.enum(['active', 'pending', 'left', 'removed']);
export type CircleMemberStatus = z.infer<typeof CircleMemberStatus>;

/** Circle settings (F7), stored as JSON on circles.settings. Every field has a default. */
export const CircleSettings = z.object({
  defaultSplitMode: SplitMode.default('by_item'),
  /** Allocation unit in IDR minor units (100 = Rp 1). */
  roundingUnit: RoundingUnit.default(100),
  whoCanCreateBills: z.enum(['all_members', 'admins']).default('all_members'),
  selfClaimDefault: z.boolean().default(false),
  /** Reminder schedule in days after publishing (F4 default 1, 3, 7). */
  reminderDays: z.array(z.number().int().min(1).max(60)).max(6).default([1, 3, 7]),
  simplifyDebts: z.boolean().default(false),
});
export type CircleSettings = z.infer<typeof CircleSettings>;

export const DEFAULT_CIRCLE_SETTINGS: CircleSettings = CircleSettings.parse({});

/** PATCH body for settings: any subset. */
export const CircleSettingsPatch = CircleSettings.partial();
export type CircleSettingsPatch = z.infer<typeof CircleSettingsPatch>;
