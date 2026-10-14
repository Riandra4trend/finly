import { describe, expect, it } from 'vitest';

import { donutArcs } from './donutGeometry';

const GEOMETRY = { center: 100, outer: 100, ring: 26, corner: 3, gap: 5 };

const numbers = (path: string): number[] => (path.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);

describe('donut segments', () => {
  it('draws each share as a closed ring sector, clockwise from the top', (): void => {
    const [first, second] = donutArcs([0.5, 0.5], GEOMETRY);
    expect(first).toMatch(/^M [\d.]+ [\d.]+ A 97 97 0 [01] 1 [\d.]+ [\d.]+ L [\d.]+ [\d.]+ A 77 77 0 [01] 0 [\d.]+ [\d.]+ Z$/);
    const [x, y] = numbers(first ?? '');
    expect(x).toBeGreaterThan(100);
    expect(y).toBeLessThan(10);
    const [sx, sy] = numbers(second ?? '');
    expect(sx).toBeLessThan(100);
    expect(sy).toBeGreaterThan(190);
  });

  it('leaves a gap between neighbours and uses the large arc only past half the ring', (): void => {
    const [big, small] = donutArcs([0.7, 0.3], GEOMETRY);
    expect(big).toContain('A 97 97 0 1 1');
    expect(small).toContain('A 97 97 0 0 1');
    const bigEnd = numbers(big ?? '').slice(7, 9);
    const smallStart = numbers(small ?? '').slice(0, 2);
    expect(Math.hypot((bigEnd[0] ?? 0) - (smallStart[0] ?? 0), (bigEnd[1] ?? 0) - (smallStart[1] ?? 0))).toBeGreaterThan(5);
  });

  it('keeps a sliver for a share smaller than the gap', (): void => {
    const arcs = donutArcs([0.995, 0.005], GEOMETRY);
    expect(arcs).toHaveLength(2);
    expect(arcs[1]).toMatch(/^M .* Z$/);
  });
});
