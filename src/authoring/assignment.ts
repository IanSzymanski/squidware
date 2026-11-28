// Performer-to-slot assignment. Squared-distance optimal assignment never lets two members of the group meet on straight,
// simultaneous paths: swapping any pair cannot lower the cost, so (a_i - a_j)·(b_i - b_j) >= 0 and the pair's distance
// stays at or above |A||B| / sqrt(|A|^2 + |B|^2) >= min(|A|, |B|) / sqrt(2), where A and B are their start and end offsets.
import { closestApproach, dist2 } from './geometry';
import type { Point } from '../types';

/** Minimum-cost assignment for n rows to m >= n columns. Returns the column for each row. */
export function hungarian(cost: readonly (readonly number[])[]): number[] {
  const n = cost.length;
  if (!n) return [];
  const m = cost[0].length;
  if (m < n) throw new Error(`Assignment needs at least as many slots (${m}) as performers (${n}).`);
  const INF = Number.POSITIVE_INFINITY;
  const u = new Float64Array(n + 1), v = new Float64Array(m + 1), p = new Int32Array(m + 1), way = new Int32Array(m + 1);
  for (let i = 1; i <= n; i++) {
    p[0] = i; let j0 = 0;
    const minv = new Float64Array(m + 1).fill(INF), used = new Uint8Array(m + 1);
    do {
      used[j0] = 1; const i0 = p[j0]; let delta = INF, j1 = 0;
      for (let j = 1; j <= m; j++) if (!used[j]) {
        const cur = cost[i0 - 1][j - 1] - u[i0] - v[j];
        if (cur < minv[j]) { minv[j] = cur; way[j] = j0; }
        if (minv[j] < delta) { delta = minv[j]; j1 = j; }
      }
      for (let j = 0; j <= m; j++) if (used[j]) { u[p[j]] += delta; v[j] -= delta; } else minv[j] -= delta;
      j0 = j1;
    } while (p[j0] !== 0);
    do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
  }
  const result = Array<number>(n).fill(-1);
  for (let j = 1; j <= m; j++) if (p[j]) result[p[j] - 1] = j - 1;
  return result;
}

/** Joint minimum travel by squared distance: from[i] goes to slots[result[i]]. */
export function minTravelAssignment(from: readonly Point[], slots: readonly Point[]): number[] {
  return hungarian(from.map(a => slots.map(b => dist2(a, b))));
}

/** Pairs whose straight simultaneous paths come within `spacing` yards (linear timing). */
export function linearConflicts(from: readonly Point[], to: readonly Point[], spacing: number): { a: number; b: number; distance: number; t: number }[] {
  const out: { a: number; b: number; distance: number; t: number }[] = [];
  const boxes = from.map((p, i) => ({ minX: Math.min(p.x, to[i].x), maxX: Math.max(p.x, to[i].x), minY: Math.min(p.y, to[i].y), maxY: Math.max(p.y, to[i].y) }));
  const order = from.map((_, i) => i).sort((a, b) => boxes[a].minX - boxes[b].minX);
  for (let x = 0; x < order.length; x++) for (let y = x + 1; y < order.length && boxes[order[y]].minX <= boxes[order[x]].maxX + spacing; y++) {
    const i = order[x], j = order[y];
    if (boxes[i].minY > boxes[j].maxY + spacing || boxes[j].minY > boxes[i].maxY + spacing) continue;
    const c = closestApproach(from[i], to[i], from[j], to[j]);
    if (c.distance < spacing - 1e-9) out.push({ a: Math.min(i, j), b: Math.max(i, j), distance: c.distance, t: c.t });
  }
  return out.sort((p, q) => p.distance - q.distance);
}

/** The documented lower bound on in-group spacing for a squared-distance optimal assignment. */
export function minTravelSpacingBound(startSpacing: number, endSpacing: number): number {
  if (startSpacing <= 0 || endSpacing <= 0) return 0;
  return startSpacing * endSpacing / Math.hypot(startSpacing, endSpacing);
}

/**
 * Places several groups on one ordered slot sequence as contiguous runs, ordered by where each group stands now
 * (its mean nearest-slot index; circular for closed shapes), then assigns each group inside its run by minimum travel.
 * Returns the slot for each member of each group.
 */
export function runAssignment(groups: readonly (readonly Point[])[], slots: readonly Point[], options: { closed?: boolean; order?: readonly number[] } = {}): { slots: number[][]; order: number[]; offset: number } {
  const N = slots.length, total = groups.reduce((n, g) => n + g.length, 0);
  if (total !== N) throw new Error(`${total} performers for ${N} slots.`);
  const nearest = (p: Point) => { let bi = 0, bd = Infinity; slots.forEach((q, i) => { const d = dist2(p, q); if (d < bd) { bd = d; bi = i; } }); return bi; };
  const key = groups.map(g => {
    const idx = g.map(nearest);
    if (!options.closed) return idx.reduce((a, i) => a + i, 0) / Math.max(1, idx.length);
    const sx = idx.reduce((a, i) => a + Math.cos(2 * Math.PI * i / N), 0), sy = idx.reduce((a, i) => a + Math.sin(2 * Math.PI * i / N), 0);
    return ((Math.atan2(sy, sx) / (2 * Math.PI)) * N + N) % N;
  });
  const order = options.order ? [...options.order] : groups.map((_, i) => i).sort((a, b) => key[a] - key[b]);
  const centers = groups.map(g => { const s = g.reduce((a, p) => ({ x: a.x + p.x, y: a.y + p.y }), { x: 0, y: 0 }); return { x: s.x / Math.max(1, g.length), y: s.y / Math.max(1, g.length) }; });
  let best = Infinity, bestOffset = 0;
  for (let off = 0; off < (options.closed ? N : 1); off++) {
    let at = 0, cost = 0;
    for (const g of order) {
      const n = groups[g].length; let cx = 0, cy = 0;
      for (let k = 0; k < n; k++) { const q = slots[(off + at + k) % N]; cx += q.x; cy += q.y; }
      if (n) cost += n * dist2({ x: cx / n, y: cy / n }, centers[g]);
      at += n;
    }
    if (cost < best - 1e-9) { best = cost; bestOffset = off; }
  }
  const runs: number[][] = groups.map(() => []);
  let at = 0;
  for (const g of order) { runs[g] = Array.from({ length: groups[g].length }, (_, k) => (bestOffset + at + k) % N); at += groups[g].length; }
  const assigned = groups.map((g, gi) => { const run = runs[gi], pick = minTravelAssignment(g, run.map(s => slots[s])); return pick.map(k => run[k]); });
  return { slots: assigned, order, offset: bestOffset };
}

/** Natural label order: S2 before S10. */
export function naturalCompare(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}
