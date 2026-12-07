// Builds that land: members of a section trade dots so a staggered arrival does not walk anyone through someone still
// travelling or already standing on their spot. The arrival order stays with the spots (the picture fills in the order
// asked for); who fills each spot changes. The caller swaps the two members' drill from that set on, so only the move into
// it changes.
import { closest, timedTrack, type Mover, type Track } from './transit';
import { dist } from '../authoring/geometry';
import type { Point } from '../types';

export interface LandInput {
  /** Counts in the developed move. */
  C: number;
  from: Record<string, Point>;
  to: Record<string, Point>;
  /** Each mover's travel window in the developed move (the window of the spot they hold now). */
  windowOf: Map<string, [number, number]>;
  /** Groups of movers who may trade spots with each other. */
  classes: string[][];
  /** Everyone else in the developed move, as they travel. */
  fixed: Mover[];
  spacing: (id: string) => number;
  /** The closest a pair may pass by the lint (0 for people the lint does not judge). */
  passLimit: (id: string) => number;
  /** Whether a member can reach a spot inside a window at their step limit. */
  canReach: (id: string, spot: Point, window: [number, number]) => boolean;
  /** Trades tried at most in each search (the search is deterministic: the same move gives the same trades). */
  maxTries?: number;
}
/** swaps: who takes whose dot ([a, b]: a stands on b's dot), for every member who moved. holder: dot (by whoever held it) → who stands there now. */
export interface LandResult { to: Record<string, Point>; windowOf: Map<string, [number, number]>; swaps: [string, string][]; before: number; after: number; holder: Map<string, string> }

/** A pair's cost: a danger (under half the spacing) outweighs a lint close pass, which outweighs passing inside the interval. */
function pairCost(A: Track, B: Track, sp: number, lim: number): number {
  const reach = Math.max(sp, lim);
  if (B.x0 > A.x1 + reach || A.x0 > B.x1 + reach || B.y0 > A.y1 + reach || A.y0 > B.y1 + reach) return 0;
  const d = closest(A, B).d;
  return (d < sp / 2 ? 1000 : 0) + (lim > 0 && d < lim - 1e-6 ? 100 : 0) + (d < sp - 1e-9 ? 1 : 0);
}

/** The cheapest way to give each row a column of a square cost matrix (the Hungarian method): column of each row. */
export function cheapestAssignment(cost: number[][]): number[] {
  const n = cost.length, u = new Array<number>(n + 1).fill(0), v = new Array<number>(n + 1).fill(0), p = new Array<number>(n + 1).fill(0), way = new Array<number>(n + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Array<number>(n + 1).fill(Infinity), used = new Array<boolean>(n + 1).fill(false);
    do {
      used[j0] = true;
      const i0 = p[j0];
      let delta = Infinity, j1 = 0;
      for (let j = 1; j <= n; j++) if (!used[j]) {
        const cur = cost[i0 - 1][j - 1] - u[i0] - v[j];
        if (cur < minv[j]) { minv[j] = cur; way[j] = j0; }
        if (minv[j] < delta) { delta = minv[j]; j1 = j; }
      }
      for (let j = 0; j <= n; j++) if (used[j]) { u[p[j]] += delta; v[j] -= delta; } else minv[j] -= delta;
      j0 = j1;
    } while (p[j0] !== 0);
    do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
  }
  const col = new Array<number>(n).fill(-1);
  for (let j = 1; j <= n; j++) if (p[j]) col[p[j] - 1] = j - 1;
  return col;
}

export function landInTurn(o: LandInput): LandResult {
  const maxTries = o.maxTries ?? 6000;
  const ids = [...new Set(o.classes.flat())];
  const classOf = new Map<string, string[]>(); for (const c of o.classes) for (const id of c) classOf.set(id, c);
  const sp = (a: string, b: string) => Math.max(o.spacing(a), o.spacing(b));
  const lim = (a: string, b: string) => { const x = o.passLimit(a), y = o.passLimit(b); return x && y ? Math.max(x, y) : 0; };
  // A member on a dot (named by whoever held it) travels in that dot's window.
  const trackOf = (id: string, dot: string) => { const w = o.windowOf.get(dot)!; return timedTrack(o.from[id], o.to[dot], o.C, w[0], w[1]); };
  const reach = (id: string, dot: string) => o.canReach(id, o.to[dot], o.windowOf.get(dot)!);
  const fixedSp = new Map(o.fixed.map(m => [m.id, m.spacing]));
  const both = (a: string, ta: Track, b: string, tb: Track) => pairCost(ta, tb, sp(a, b), lim(a, b));

  // Trades that lower the cost, from one assignment (member → the dot they stand on), until none does.
  const search = (start: Map<string, string>) => {
    const at = new Map(start), T = new Map(ids.map(id => [id, trackOf(id, at.get(id)!)]));
    // A member's cost against everyone, leaving one member out (the one they would trade with).
    const costOf = (id: string, tr: Track, skip?: string) => {
      let c = 0;
      for (const f of o.fixed) c += pairCost(tr, f.track, Math.max(o.spacing(id), fixedSp.get(f.id)!), lim(id, f.id));
      for (const other of ids) if (other !== id && other !== skip) c += pairCost(tr, T.get(other)!, sp(id, other), lim(id, other));
      return c;
    };
    let cost = new Map(ids.map(id => [id, costOf(id, T.get(id)!)]));
    // Each member's cost counts their pairs with the others once from each side: the total counts each pair once.
    const total = () => { let all = 0, pairs = 0; for (const id of ids) all += cost.get(id)!; for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) pairs += both(ids[i], T.get(ids[i])!, ids[j], T.get(ids[j])!); return all - pairs; };
    const first = total();
    let tries = 0, improved = true;
    while (improved && tries < maxTries) {
      improved = false;
      const hot = ids.filter(id => cost.get(id)! > 0 && (classOf.get(id)?.length ?? 0) > 1).sort((a, b) => cost.get(b)! - cost.get(a)!);
      for (const a of hot) {
        if (tries >= maxTries) break;
        if (!(cost.get(a)! > 0)) continue;
        let best: { b: string; delta: number; ta: Track; tb: Track } | undefined;
        const da = at.get(a)!;
        for (const b of classOf.get(a)!) {
          if (b === a) continue;
          const db = at.get(b)!;
          if (dist(o.to[da], o.to[db]) < 1e-6 || !reach(a, db) || !reach(b, da)) continue;
          tries++;
          const ta = trackOf(a, db), tb = trackOf(b, da);
          const old = cost.get(a)! + cost.get(b)! - both(a, T.get(a)!, b, T.get(b)!);
          const delta = costOf(a, ta, b) + costOf(b, tb, a) + both(a, ta, b, tb) - old;
          if (delta < -1e-9 && (!best || delta < best.delta)) best = { b, delta, ta, tb };
        }
        if (!best) continue;
        const b = best.b, db = at.get(b)!;
        at.set(a, db); at.set(b, da);
        T.set(a, best.ta); T.set(b, best.tb);
        cost = new Map(ids.map(id => [id, costOf(id, T.get(id)!)]));
        improved = true;
      }
    }
    return { at, first, total: total() };
  };
  const moved = (at: Map<string, string>) => [...at].filter(([m, d]) => m !== d).length;

  const own = new Map(ids.map(id => [id, id]));
  let best = search(own);
  // A second start: in each class the dots nearest to where everyone stands (least total squared distance, so no two
  // straight paths cross), where everyone can reach their dot. Trading pairs from the dots as placed can stall when a
  // whole section crosses.
  const nearest = new Map(own);
  for (const c of o.classes) {
    const col = cheapestAssignment(c.map(m => c.map(d => reach(m, d) ? dist(o.from[m], o.to[d]) ** 2 : 1e9)));
    if (col.every((j, i) => reach(c[i], c[j]))) col.forEach((j, i) => nearest.set(c[i], c[j]));
  }
  if (moved(nearest)) {
    const other = search(nearest);
    if (other.total < best.total - 1e-9 || (other.total < best.total + 1e-9 && moved(other.at) < moved(best.at))) best = { ...other, first: best.first };
  }
  const to = { ...o.to }, windowOf = new Map(o.windowOf), holder = new Map<string, string>(), swaps: [string, string][] = [];
  for (const [m, d] of best.at) { to[m] = o.to[d]; windowOf.set(m, o.windowOf.get(d)!); holder.set(d, m); if (m !== d) swaps.push([m, d]); }
  return { to, windowOf, swaps, before: best.first, after: swaps.length ? best.total : best.first, holder };
}
