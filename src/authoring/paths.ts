// Individual travel paths: rotation arcs, spirals, detours and timed schedules (holds and travel by count).
import { dist, P, perpendicular, normalize, sub, lerp, rotateAbout, scaleAbout } from './geometry';
import type { PathSegment, PerformerPath, Point } from '../types';

export interface FieldSize { width: number; height: number }
const inside = (p: Point, field: FieldSize) => p.x >= 0 && p.x <= field.width && p.y >= 0 && p.y <= field.height;

/** Cubic approximation of a circular arc about a pivot. Undefined when the arc is negligible or its handles leave the field. */
export function arcPath(from: Point, pivot: Point, degrees: number, counts: number, field: FieldSize, id = 'arc', split = true): PerformerPath | undefined {
  const r = dist(from, pivot); if (r < 0.05 || Math.abs(degrees) < 0.5) return undefined;
  if (split && Math.abs(degrees) > 120) {
    // Long sweeps keep their shape as several cubic pieces through intermediate arrivals.
    const pieces = Math.ceil(Math.abs(degrees) / 90), segments: PathSegment[] = [];
    for (let i = 0; i < pieces; i++) {
      const a = rotateAbout(from, pivot, degrees * i / pieces), b = rotateAbout(from, pivot, degrees * (i + 1) / pieces);
      const one = arcPath(a, pivot, degrees / pieces, 1, field, `${id}${i}`);
      if (!one) return undefined;
      const seg = one.segments[0] as Extract<PathSegment, { kind: 'cubic' }>;
      segments.push({ id: `${id}${i}`, kind: 'cubic', startCount: counts * i / pieces, endCount: counts * (i + 1) / pieces, control1: seg.control1, control2: seg.control2, ...(i < pieces - 1 ? { to: b } : {}) });
    }
    return { segments };
  }
  const a0 = Math.atan2(from.y - pivot.y, from.x - pivot.x), a1 = a0 + degrees * Math.PI / 180, k = 4 / 3 * Math.tan((a1 - a0) / 4);
  const p1 = P(pivot.x + r * Math.cos(a1), pivot.y + r * Math.sin(a1));
  const c1 = P(from.x - k * r * Math.sin(a0), from.y + k * r * Math.cos(a0)), c2 = P(p1.x + k * r * Math.sin(a1), p1.y - k * r * Math.cos(a1));
  if (!inside(c1, field) || !inside(c2, field)) return undefined;
  return { segments: [{ id, kind: 'cubic', startCount: 0, endCount: counts, control1: c1, control2: c2 }] };
}

/** A path through any parametric motion pos(u), u from 0 to 1, as cubic Hermite pieces (derivatives by central differences). */
export function sampledPath(pos: (u: number) => Point, counts: number, field: FieldSize, pieces = 4, id = 'motion'): PerformerPath | undefined {
  const h = 1e-4, deriv = (u: number) => { const lo = Math.max(0, u - h), hi = Math.min(1, u + h), a = pos(lo), b = pos(hi); return P((b.x - a.x) / (hi - lo), (b.y - a.y) / (hi - lo)); };
  const segments: PathSegment[] = [];
  for (let i = 0; i < pieces; i++) {
    const u0 = i / pieces, u1 = (i + 1) / pieces, a = pos(u0), b = pos(u1), da = deriv(u0), db = deriv(u1), du = u1 - u0;
    const c1 = P(a.x + da.x * du / 3, a.y + da.y * du / 3), c2 = P(b.x - db.x * du / 3, b.y - db.y * du / 3);
    if (!inside(c1, field) || !inside(c2, field)) return undefined;
    segments.push({ id: `${id}${i}`, kind: 'cubic', startCount: counts * u0, endCount: counts * u1, control1: c1, control2: c2, ...(i < pieces - 1 ? { to: b } : {}) });
  }
  return { segments };
}

/** Rotation plus scaling about a pivot (a logarithmic spiral), as one cubic Hermite segment. */
export function spiralPath(from: Point, pivot: Point, degrees: number, factor: number, counts: number, field: FieldSize): PerformerPath | undefined {
  const dx = from.x - pivot.x, dy = from.y - pivot.y, r0 = Math.hypot(dx, dy); if (r0 < .05 || factor <= 0) return undefined;
  const a0 = Math.atan2(dy, dx), th = degrees * Math.PI / 180, ls = Math.log(factor);
  const at = (u: number) => { const r = r0 * Math.pow(factor, u), a = a0 + th * u; return { p: P(pivot.x + r * Math.cos(a), pivot.y + r * Math.sin(a)), d: P(r * (ls * Math.cos(a) - th * Math.sin(a)), r * (ls * Math.sin(a) + th * Math.cos(a))) }; };
  const s = at(0), e = at(1), c1 = P(s.p.x + s.d.x / 3, s.p.y + s.d.y / 3), c2 = P(e.p.x - e.d.x / 3, e.p.y - e.d.y / 3);
  if (!inside(c1, field) || !inside(c2, field)) return undefined;
  return { segments: [{ id: 'spiral', kind: 'cubic', startCount: 0, endCount: counts, control1: c1, control2: c2 }] };
}
export const spiralPoint = (p: Point, pivot: Point, degrees: number, factor: number): Point => scaleAbout(rotateAbout(p, pivot, degrees), pivot, factor);

/** A gentle bow: the path bulges `offset` yards to the left of travel (negative bows right). */
export function detourPath(from: Point, to: Point, offset: number, counts: number, field: FieldSize): PerformerPath | undefined {
  if (dist(from, to) < .05) return undefined;
  const n = perpendicular(normalize(sub(to, from)));
  const c1 = P(lerp(from, to, 1 / 3).x + n.x * offset * 4 / 3, lerp(from, to, 1 / 3).y + n.y * offset * 4 / 3);
  const c2 = P(lerp(from, to, 2 / 3).x + n.x * offset * 4 / 3, lerp(from, to, 2 / 3).y + n.y * offset * 4 / 3);
  if (!inside(c1, field) || !inside(c2, field)) return undefined;
  return { segments: [{ id: 'detour', kind: 'cubic', startCount: 0, endCount: counts, control1: c1, control2: c2 }] };
}

/** A bow (as detourPath) travelled only during [start, end), holding before and after. */
export function bowWindowPath(from: Point, to: Point, offset: number, start: number, end: number, counts: number, field: FieldSize): PerformerPath | undefined {
  const bow = detourPath(from, to, offset, counts, field); if (!bow) return undefined;
  const segments: PathSegment[] = [];
  if (start > 0) segments.push({ id: 'wait', kind: 'hold', startCount: 0, endCount: start });
  segments.push({ ...bow.segments[0], startCount: start, endCount: end } as PathSegment);
  if (end < counts) segments.push({ id: 'set', kind: 'hold', startCount: end, endCount: counts });
  return { segments };
}

/** Hold for `wait` counts, then travel straight for the rest of the move. */
export const latePath = (wait: number, counts: number): PerformerPath => ({ segments: [{ id: 'wait', kind: 'hold', startCount: 0, endCount: wait }, { id: 'go', kind: 'line', startCount: wait, endCount: counts }] });
/** Travel straight and arrive `early` counts before the end, then hold. */
export const earlyPath = (early: number, counts: number): PerformerPath => ({ segments: [{ id: 'go', kind: 'line', startCount: 0, endCount: counts - early }, { id: 'set', kind: 'hold', startCount: counts - early, endCount: counts }] });
/** Travel only during [start, end), holding before and after. */
export function windowPath(start: number, end: number, counts: number): PerformerPath {
  const segments: PathSegment[] = [];
  if (start > 0) segments.push({ id: 'wait', kind: 'hold', startCount: 0, endCount: start });
  segments.push({ id: 'go', kind: 'line', startCount: start, endCount: end });
  if (end < counts) segments.push({ id: 'set', kind: 'hold', startCount: end, endCount: counts });
  return { segments };
}
/** Travel in bursts ("stabs"): each window moves an equal share of the distance and holds between hits. */
export function stabPath(from: Point, to: Point, windows: readonly [number, number][], counts: number): PerformerPath {
  const segments: PathSegment[] = [];
  let at = 0;
  windows.forEach(([a, b], i) => {
    if (a > at) segments.push({ id: `h${i}`, kind: 'hold', startCount: at, endCount: a });
    const last = i === windows.length - 1;
    segments.push({ id: `m${i}`, kind: 'line', startCount: a, endCount: b, ...(last ? {} : { to: lerp(from, to, (i + 1) / windows.length) }) });
    at = b;
  });
  if (at < counts) segments.push({ id: 'set', kind: 'hold', startCount: at, endCount: counts });
  return { segments };
}
