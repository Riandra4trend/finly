export type TDonutGeometry = { center: number; outer: number; ring: number; corner: number; gap: number };

const TOP = -Math.PI / 2;
const FULL = Math.PI * 2;
const MIN_SPAN = 0.001;

const round = (n: number): number => Math.round(n * 100) / 100;

const point = (center: number, radius: number, angle: number): string => `${round(center + radius * Math.cos(angle))} ${round(center + radius * Math.sin(angle))}`;

/**
 * One closed SVG path per share, clockwise from the top: an annular sector inset by `corner`, so a stroke
 * of twice the corner rounds its corners, with `gap` pixels between neighbours along the ring's middle.
 * A share too small for its gap keeps a thin sliver instead of vanishing.
 */
export const donutArcs = (shares: readonly number[], g: TDonutGeometry): string[] => {
  const outer = g.outer - g.corner;
  const inner = g.outer - g.ring + g.corner;
  const gapAngle = shares.length > 1 ? (g.gap + g.corner * 2) / (g.outer - g.ring / 2) : 0;
  const starts = shares.map((_, i): number => shares.slice(0, i).reduce((sum, s): number => sum + s, 0));
  return shares.map((share, i): string => {
    const start = starts[i] ?? 0;
    const from = TOP + FULL * start + gapAngle / 2;
    const to = Math.max(from + MIN_SPAN, TOP + FULL * (start + share) - gapAngle / 2);
    const large = to - from > Math.PI ? 1 : 0;
    return [
      `M ${point(g.center, outer, from)}`,
      `A ${outer} ${outer} 0 ${large} 1 ${point(g.center, outer, to)}`,
      `L ${point(g.center, inner, to)}`,
      `A ${inner} ${inner} 0 ${large} 0 ${point(g.center, inner, from)}`,
      'Z',
    ].join(' ');
  });
};
