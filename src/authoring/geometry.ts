// Plane geometry in field yards. X runs from the Side 1 goal line toward Side 2; Y runs from the back sideline toward the audience.
import type { Point } from '../types';

/** One 8-to-5 step in yards. */
export const STEP = 0.625;
export const P = (x: number, y: number): Point => ({ x, y });
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const dist2 = (a: Point, b: Point) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
export const add = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
export const scale = (a: Point, k: number): Point => ({ x: a.x * k, y: a.y * k });
export const lerp = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
export const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y;
export const cross = (a: Point, b: Point) => a.x * b.y - a.y * b.x;
export const rad = (degrees: number) => degrees * Math.PI / 180;
export const deg = (radians: number) => radians * 180 / Math.PI;
/** Unit vector for a field angle: 0° toward Side 2, 90° toward the front sideline. */
export const heading = (degrees: number): Point => ({ x: Math.cos(rad(degrees)), y: Math.sin(rad(degrees)) });
export const angleOf = (v: Point) => deg(Math.atan2(v.y, v.x));
export function normalize(v: Point): Point { const l = Math.hypot(v.x, v.y); return l < 1e-12 ? { x: 0, y: 0 } : { x: v.x / l, y: v.y / l }; }
export const perpendicular = (v: Point): Point => ({ x: -v.y, y: v.x });

export function rotateAbout(p: Point, pivot: Point, degrees: number): Point {
  const a = rad(degrees), c = Math.cos(a), s = Math.sin(a);
  return { x: pivot.x + (p.x - pivot.x) * c - (p.y - pivot.y) * s, y: pivot.y + (p.x - pivot.x) * s + (p.y - pivot.y) * c };
}
export const scaleAbout = (p: Point, pivot: Point, k: number): Point => ({ x: pivot.x + (p.x - pivot.x) * k, y: pivot.y + (p.y - pivot.y) * k });
/** Mirror across the vertical line x = axis (the 50 by default on a football field). */
export const mirrorSides = (p: Point, axis = 50): Point => ({ x: 2 * axis - p.x, y: p.y });
/** Mirror front to back across the horizontal line y = axis. */
export const mirrorFrontBack = (p: Point, axis: number): Point => ({ x: p.x, y: 2 * axis - p.y });

export function centroid(points: readonly Point[]): Point {
  if (!points.length) return { x: 0, y: 0 };
  const s = points.reduce((a, p) => ({ x: a.x + p.x, y: a.y + p.y }), { x: 0, y: 0 });
  return { x: s.x / points.length, y: s.y / points.length };
}
export interface Box { minX: number; maxX: number; minY: number; maxY: number }
export function bounds(points: readonly Point[]): Box {
  return points.reduce((b, p) => ({ minX: Math.min(b.minX, p.x), maxX: Math.max(b.maxX, p.x), minY: Math.min(b.minY, p.y), maxY: Math.max(b.maxY, p.y) }),
    { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity });
}

export function polylineLength(points: readonly Point[], closed = false): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += dist(points[i - 1], points[i]);
  if (closed && points.length > 1) total += dist(points.at(-1)!, points[0]);
  return total;
}
/** Point at arc length s along a polyline (closed polylines wrap). */
export function polylineAt(points: readonly Point[], s: number, closed = false): Point {
  const ring = closed ? [...points, points[0]] : [...points];
  const total = polylineLength(points, closed);
  let target = closed ? ((s % total) + total) % total : Math.max(0, Math.min(total, s));
  for (let i = 1; i < ring.length; i++) {
    const l = dist(ring[i - 1], ring[i]);
    if (target <= l || i === ring.length - 1) return lerp(ring[i - 1], ring[i], l < 1e-12 ? 0 : Math.min(1, target / l));
    target -= l;
  }
  return { ...ring.at(-1)! };
}
/** n points evenly spaced by arc length. Open polylines include both ends; closed ones start at the first vertex. */
export function resamplePolyline(points: readonly Point[], n: number, closed = false): Point[] {
  if (n <= 0) return [];
  const total = polylineLength(points, closed);
  if (n === 1) return [polylineAt(points, closed ? 0 : total / 2, closed)];
  return Array.from({ length: n }, (_, i) => polylineAt(points, closed ? total * i / n : total * i / (n - 1), closed));
}

/** Nearest-neighbour distance statistics: the interval a drill writer reads off a form. */
export function intervalStats(points: readonly Point[]): { min: number; mean: number; max: number } {
  if (points.length < 2) return { min: 0, mean: 0, max: 0 };
  const nearest = points.map((a, i) => { let best = Infinity; points.forEach((b, j) => { if (i !== j) best = Math.min(best, dist(a, b)); }); return best; });
  return { min: Math.min(...nearest), mean: nearest.reduce((s, v) => s + v, 0) / nearest.length, max: Math.max(...nearest) };
}
export function minPairDistance(points: readonly Point[]): { distance: number; pair: [number, number] } {
  let best = Infinity, pair: [number, number] = [-1, -1];
  // Sort-and-sweep keeps large casts fast.
  const order = points.map((_, i) => i).sort((a, b) => points[a].x - points[b].x);
  for (let i = 0; i < order.length; i++) for (let j = i + 1; j < order.length && points[order[j]].x - points[order[i]].x < best; j++) {
    const d = dist(points[order[i]], points[order[j]]);
    if (d < best) { best = d; pair = [Math.min(order[i], order[j]), Math.max(order[i], order[j])]; }
  }
  return { distance: best, pair };
}
/** Closest approach of two performers travelling straight lines over the same counts (linear timing). */
export function closestApproach(a0: Point, a1: Point, b0: Point, b1: Point): { distance: number; t: number } {
  const r = sub(a0, b0), v = sub(sub(a1, a0), sub(b1, b0)), vv = dot(v, v);
  const t = vv < 1e-12 ? 0 : Math.max(0, Math.min(1, -dot(r, v) / vv));
  return { distance: Math.hypot(r.x + v.x * t, r.y + v.y * t), t };
}
export function pointInPolygon(p: Point, polygon: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[j], c = polygon[i];
    if ((a.y > p.y) !== (c.y > p.y) && p.x < (c.x - a.x) * (p.y - a.y) / (c.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}
export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const ab = sub(b, a), l2 = dot(ab, ab), t = l2 < 1e-12 ? 0 : Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2));
  return dist(p, lerp(a, b, t));
}
export const round = (n: number, places = 3) => { const k = 10 ** places; return Math.round(n * k) / k || 0; };

/** Least-squares circle through points (Kåsa fit): the centre of curvature of an arc-like group, or undefined when the points are nearly collinear. */
export function fitCircleCenter(points: readonly Point[]): Point | undefined {
  if (points.length < 3) return undefined;
  const c = centroid(points), q = points.map(p => ({ x: p.x - c.x, y: p.y - c.y }));
  let xx = 0, xy = 0, yy = 0, x = 0, y = 0, xz = 0, yz = 0, z = 0;
  for (const p of q) { const r = p.x * p.x + p.y * p.y; xx += p.x * p.x; xy += p.x * p.y; yy += p.y * p.y; x += p.x; y += p.y; xz += p.x * r; yz += p.y * r; z += r; }
  const n = q.length, m = [[xx, xy, x], [xy, yy, y], [x, y, n]], b = [-xz, -yz, -z];
  const det = (a: number[][]) => a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1]) - a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0]) + a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0]);
  const d = det(m), scale = Math.max(1e-12, xx * yy * n);
  if (Math.abs(d) < 1e-9 * scale) return undefined;
  const col = (k: number) => m.map((row, i) => row.map((v, j) => j === k ? b[i] : v));
  const D = det(col(0)) / d, E = det(col(1)) / d, F = det(col(2)) / d;
  const center = { x: c.x - D / 2, y: c.y - E / 2 }, radius = Math.sqrt(Math.max(0, D * D / 4 + E * E / 4 - F));
  return radius > 0 && radius < 500 ? center : undefined;
}
