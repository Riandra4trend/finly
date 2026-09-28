// Per-brand battery guides (SPEC 3.2; fact android-19-oem-background-killing).
// The only sources are community pages (dontkillmyapp.com, secondary) and the
// official Android guidance to open the battery optimization list, so the
// steps stay general and say that menu names differ; they are data (copy keys
// in capture-setup.json) so they can be replaced once verified on devices.
export type BatteryBrand = 'xiaomi' | 'oppo' | 'realme' | 'vivo' | 'samsung' | 'other';

export const BATTERY_BRANDS: readonly BatteryBrand[] = ['xiaomi', 'oppo', 'realme', 'vivo', 'samsung', 'other'];

/** Steps (copy keys under battery.<brand>.stepN) per brand. */
export const BATTERY_STEPS: Record<BatteryBrand, number> = {
  xiaomi: 3,
  oppo: 3,
  realme: 3,
  vivo: 3,
  samsung: 2,
  other: 2,
};

/** The guide for a device manufacturer or brand name. */
export function brandOf(manufacturer: string | null | undefined, brand?: string | null): BatteryBrand {
  const m = `${manufacturer ?? ''} ${brand ?? ''}`.toLowerCase();
  if (/xiaomi|redmi|poco/.test(m)) return 'xiaomi';
  if (/realme/.test(m)) return 'realme';
  if (/oppo/.test(m)) return 'oppo';
  if (/vivo|iqoo/.test(m)) return 'vivo';
  if (/samsung/.test(m)) return 'samsung';
  return 'other';
}
