/**
 * Data colours for charts, ranked: the largest category takes the first colour
 * (sampled from the reference report screens; readable on both schemes).
 */
export const chartColors: readonly string[] = ['#63A4F9', '#3ABDF8', '#FBBF22', '#FA7413', '#099FBA', '#95A3B7', '#B57BF2', '#4BD889'];

/** Gradient pairs (start, end) for the account cards on Dompet; text on them is white. */
export const cardGradients: readonly (readonly [string, string])[] = [
  ['#07467E', '#1D5487'],
  ['#0F3C77', '#1B4C8C'],
  ['#0B5D63', '#137A73'],
  ['#3A2A7A', '#4C3A96'],
  ['#6B3F0C', '#8E5A16'],
  ['#2B3442', '#3C4759'],
];

/** The static payment-location preview (no map service): land, parks, water and streets. */
export const mapColors = {
  light: { land: '#E8EEF4', park: '#D3EADB', water: '#C3DCF2', road: '#FFFFFF', roadMajor: '#F2D38C', pin: '#E04343', chip: 'rgba(18, 21, 25, 0.72)' },
  dark: { land: '#151F2F', park: '#16312D', water: '#14324A', road: '#303A4D', roadMajor: '#3D5068', pin: '#FFB8B5', chip: 'rgba(9, 13, 21, 0.85)' },
} as const;

/** Text and icons on account cards, monograms and chart fills, in both schemes. */
export const onDataColors = { strong: '#FFFFFF', muted: 'rgba(255, 255, 255, 0.72)', glass: 'rgba(255, 255, 255, 0.16)' } as const;

/** Fills for neutral account monograms (never bank logo artwork or brand colours by name). */
export const monogramColors: readonly string[] = ['#1F6FD1', '#1D3F8A', '#0B9FC4', '#6A4FD8', '#0E9F86', '#C8466A', '#D98A12', '#4D5562'];
