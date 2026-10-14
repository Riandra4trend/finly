const HEX = /^#([0-9a-f]{6})$/i;
const WHITE = 255;
const MAX_MONOGRAM = 4;

const channels = (hex: string): [number, number, number] | null => {
  const match = HEX.exec(hex);
  if (!match?.[1]) return null;
  const value = Number.parseInt(match[1], 16);
  return [(value >> 16) & WHITE, (value >> 8) & WHITE, value & WHITE];
};

const toHex = (rgb: readonly number[]): string => `#${rgb.map((c): string => Math.round(c).toString(16).padStart(2, '0')).join('').toUpperCase()}`;

/** "#RRGGBB" with an alpha channel, for tinted tile backgrounds. */
export const withAlpha = (hex: string, alpha: number): string => {
  const rgb = channels(hex);
  if (!rgb) return hex;
  const a = Math.round(Math.min(1, Math.max(0, alpha)) * WHITE);
  return `${toHex(rgb)}${a.toString(16).padStart(2, '0').toUpperCase()}`;
};

/** Mixes a colour toward white (0 keeps it, 1 is white), so icons stay readable on dark tiles. */
export const lighten = (hex: string, amount: number): string => {
  const rgb = channels(hex);
  if (!rgb) return hex;
  return toHex(rgb.map((c): number => c + (WHITE - c) * Math.min(1, Math.max(0, amount))));
};

/** "BCA" stays "BCA", "OVO" stays "OVO", "Bank Mandiri" becomes "M", "GoPay" becomes "G". */
export const monogramText = (name: string): string => {
  const words = name.trim().split(/\s+/).filter((w): boolean => w.length > 0 && w.toLowerCase() !== 'bank');
  const first = words[0] ?? name.trim();
  if (first.length <= MAX_MONOGRAM && first === first.toUpperCase() && /[A-Z]/.test(first)) return first;
  return (first[0] ?? '?').toUpperCase();
};

/** A stable index into a palette for a name. */
export const paletteIndex = (name: string, size: number): number => {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) | 0;
  return size > 0 ? Math.abs(hash) % size : 0;
};
