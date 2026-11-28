// Bézier geometry for curve formations and routes. Every slot comes from Squidware's own arc-length evaluator,
// so stored dots always match the live formation that describes them.
import { bezierFormationPoints, bezierRoute } from '../bezierFormations';
import { compileRoute } from '../sharedRoutes';
import { lerp, P, rad, rotateAbout } from './geometry';
import type { BezierAnchor, BezierFormation, Point, SharedRoute } from '../types';

export interface CubicPiece { from: Point; c1: Point; c2: Point; to: Point }

/** Catmull-Rom style smooth Bézier through points; interior handles are symmetric and collinear. */
export function smoothBezier(points: readonly Point[], tension = 1 / 6): BezierFormation {
  const last = points.length - 1;
  return { anchors: points.map((p, i) => {
    const prev = points[Math.max(0, i - 1)], next = points[Math.min(last, i + 1)];
    if (i === 0) return { id: `a${i}`, point: p, incoming: p, outgoing: P(p.x + (next.x - p.x) / 3, p.y + (next.y - p.y) / 3), mode: 'corner' as const };
    if (i === last) return { id: `a${i}`, point: p, incoming: P(p.x - (p.x - prev.x) / 3, p.y - (p.y - prev.y) / 3), outgoing: p, mode: 'corner' as const };
    const t = P((next.x - prev.x) * tension, (next.y - prev.y) * tension);
    return { id: `a${i}`, point: p, incoming: P(p.x - t.x, p.y - t.y), outgoing: P(p.x + t.x, p.y + t.y), mode: 'symmetric' as const };
  }) };
}

/** Straight segments with uniform parameter speed; anchors are corners. */
export function polylineBezier(points: readonly Point[]): BezierFormation {
  return piecesToBezier(points.slice(1).map((to, i) => ({ from: points[i], c1: lerp(points[i], to, 1 / 3), c2: lerp(points[i], to, 2 / 3), to })), true);
}

/** Joins cubic pieces into one formation; interior joins are smooth where their handles are collinear. */
export function piecesToBezier(pieces: readonly CubicPiece[], corners = false): BezierFormation {
  if (!pieces.length) throw new Error('A curve needs at least one segment.');
  const anchors: BezierAnchor[] = [{ id: 'a0', point: pieces[0].from, incoming: pieces[0].from, outgoing: pieces[0].c1, mode: 'corner' }];
  pieces.forEach((piece, i) => {
    const next = pieces[i + 1];
    const anchor: BezierAnchor = { id: `a${i + 1}`, point: piece.to, incoming: piece.c2, outgoing: next ? next.c1 : piece.to, mode: 'corner' };
    if (next && !corners) {
      const u = { x: anchor.incoming.x - anchor.point.x, y: anchor.incoming.y - anchor.point.y }, v = { x: anchor.outgoing.x - anchor.point.x, y: anchor.outgoing.y - anchor.point.y };
      const l = Math.hypot(u.x, u.y), r = Math.hypot(v.x, v.y);
      if (l * r > 1e-12 && Math.abs(u.x * v.y - u.y * v.x) <= 1e-7 * l * r && u.x * v.x + u.y * v.y < 0) anchor.mode = 'smooth';
    }
    anchors.push(anchor);
  });
  return { anchors };
}

/** Cubic pieces (each at most 90°) of an elliptical arc. Angles in degrees: 0° toward Side 2, 90° toward the front. */
export function ellipseArcPieces(center: Point, rx: number, ry: number, startDeg: number, endDeg: number, rotationDeg = 0): CubicPiece[] {
  const sweep = endDeg - startDeg, count = Math.max(1, Math.ceil(Math.abs(sweep) / 90 - 1e-9)), step = sweep / count;
  const at = (d: number) => rotateAbout(P(center.x + rx * Math.cos(rad(d)), center.y + ry * Math.sin(rad(d))), center, rotationDeg);
  const tangent = (d: number, k: number) => { const t = P(-rx * Math.sin(rad(d)) * k, ry * Math.cos(rad(d)) * k); return rotateAbout(t, P(0, 0), rotationDeg); };
  return Array.from({ length: count }, (_, i) => {
    const a0 = startDeg + step * i, a1 = a0 + step, k = 4 / 3 * Math.tan(rad(step) / 4);
    const from = at(a0), to = at(a1), t0 = tangent(a0, k), t1 = tangent(a1, k);
    return { from, c1: P(from.x + t0.x, from.y + t0.y), c2: P(to.x - t1.x, to.y - t1.y), to };
  });
}

function splitPiece(piece: CubicPiece, t: number): [CubicPiece, CubicPiece] {
  const ab = lerp(piece.from, piece.c1, t), bc = lerp(piece.c1, piece.c2, t), cd = lerp(piece.c2, piece.to, t);
  const abc = lerp(ab, bc, t), bcd = lerp(bc, cd, t), mid = lerp(abc, bcd, t);
  return [{ from: piece.from, c1: ab, c2: abc, to: mid }, { from: mid, c1: bcd, c2: cd, to: piece.to }];
}

export function bezierPieces(shape: BezierFormation): CubicPiece[] {
  return shape.anchors.slice(1).map((a, i) => ({ from: shape.anchors[i].point, c1: shape.anchors[i].outgoing, c2: a.incoming, to: a.point }));
}

/** Truncates a formation curve at arc length s (yards from its start). */
export function truncateBezier(shape: BezierFormation, s: number): BezierFormation {
  const route = compileRoute(bezierRoute(shape));
  const target = Math.max(0, Math.min(route.length, s));
  const table = route.table;
  let low = 0, high = table.length - 1;
  while (low < high) { const mid = (low + high) >> 1; if (table[mid].length < target) low = mid + 1; else high = mid; }
  const end = table[low], begin = table[Math.max(0, low - 1)];
  const span = end.length - begin.length, startT = begin.segment === end.segment ? begin.t : 0;
  const t = span ? startT + (end.t - startT) * (target - begin.length) / span : end.t;
  const pieces = bezierPieces(shape).slice(0, end.segment + 1);
  if (t < 1 - 1e-9) pieces[pieces.length - 1] = splitPiece(pieces[pieces.length - 1], Math.max(1e-6, t))[0];
  return piecesToBezier(pieces);
}

export function bezierLength(shape: BezierFormation): number { return compileRoute(bezierRoute(shape)).length; }
export function bezierPointsEven(shape: BezierFormation, count: number): Point[] { return bezierFormationPoints(shape, count); }

/**
 * A closed loop as an open curve that stops one interval short of its seam, so `count` slots sit evenly around the
 * whole loop (the last-to-first gap equals every other gap) and the live formation keeps exactly `count` slots.
 */
export function closedLoopBezier(loop: BezierFormation, count: number): BezierFormation {
  if (count < 2) return loop;
  return truncateBezier(loop, bezierLength(loop) * (count - 1) / count);
}

/** Dense samples along a Bézier formation (by arc length), for offsets and drawing. */
export function sampleBezier(shape: BezierFormation, samples = 64): Point[] {
  const route = compileRoute(bezierRoute(shape));
  return Array.from({ length: samples + 1 }, (_, i) => route.atDistance(route.length * i / samples));
}

/** A parallel curve offset by d yards to the left of travel (positive toward +normal), fitted smoothly through samples. */
export function offsetBezier(shape: BezierFormation, d: number, samples = 12): BezierFormation {
  const pts = sampleBezier(shape, samples * 4);
  const out: Point[] = [];
  for (let i = 0; i <= samples * 4; i += 4) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const tx = b.x - a.x, ty = b.y - a.y, l = Math.hypot(tx, ty) || 1;
    out.push(P(pts[i].x - ty / l * d, pts[i].y + tx / l * d));
  }
  return smoothBezier(out);
}

/** Route geometry for a closed ellipse made of four cubic quarter arcs, starting at startDeg. */
export function ellipseRoute(id: string, name: string, center: Point, rx: number, ry = rx, startDeg = 90, rotationDeg = 0): SharedRoute {
  const pieces = ellipseArcPieces(center, rx, ry, startDeg, startDeg + 360, rotationDeg);
  const round = (p: Point) => P(Math.round(p.x * 1e9) / 1e9, Math.round(p.y * 1e9) / 1e9);
  const start = round(pieces[0].from);
  return { id, name, closed: true, start, segments: pieces.map((piece, i) => ({ id: `q${i}`, kind: 'cubic' as const, to: i === pieces.length - 1 ? start : round(piece.to), control1: round(piece.c1), control2: round(piece.c2) })) };
}
/** Smooth open (or closed) route through points. */
export function curveRoute(id: string, name: string, points: readonly Point[], closed = false): SharedRoute {
  const ring = closed ? [...points, points[0]] : [...points];
  const b = closed ? smoothClosed(points) : smoothBezier(ring);
  return { id, name, closed, start: b.anchors[0].point, segments: b.anchors.slice(1).map((a, i) => ({ id: `s${i}`, kind: 'cubic' as const, to: i === b.anchors.length - 2 && closed ? b.anchors[0].point : a.point, control1: b.anchors[i].outgoing, control2: a.incoming })) };
}
/** Straight-segment route. */
export function polylineRoute(id: string, name: string, points: readonly Point[], closed = false): SharedRoute {
  const ring = closed ? [...points, points[0]] : [...points];
  return { id, name, closed, start: ring[0], segments: ring.slice(1).map((to, i) => ({ id: `s${i}`, kind: 'line' as const, to: closed && i === ring.length - 2 ? ring[0] : to })) };
}
/** Smooth closed Catmull-Rom loop (the curve returns to its first point with continuous tangents). */
export function smoothClosed(points: readonly Point[], tension = 1 / 6): BezierFormation {
  const n = points.length, at = (i: number) => points[((i % n) + n) % n];
  const handle = (i: number) => P((at(i + 1).x - at(i - 1).x) * tension, (at(i + 1).y - at(i - 1).y) * tension);
  const pieces: CubicPiece[] = Array.from({ length: n }, (_, i) => {
    const a = at(i), b = at(i + 1), ha = handle(i), hb = handle(i + 1);
    return { from: a, c1: P(a.x + ha.x, a.y + ha.y), c2: P(b.x - hb.x, b.y - hb.y), to: b };
  });
  return piecesToBezier(pieces);
}
