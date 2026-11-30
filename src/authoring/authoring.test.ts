import { describe, expect, it } from 'vitest';
import { closedLoopBezier, ellipseArcPieces, ellipseRoute, offsetBezier, piecesToBezier, smoothBezier, bezierLength, truncateBezier, curveRoute } from './curves';
import { hungarian, linearConflicts, minTravelAssignment, minTravelSpacingBound, runAssignment, naturalCompare } from './assignment';
import { closestApproach, dist, intervalStats, P, polylineLength, resamplePolyline, rotateAbout } from './geometry';
import { arcPath, detourPath, earlyPath, latePath, spiralPath, stabPath, spiralPoint } from './paths';
import { routeAt, routeLength, routeProject } from './routes';
import { bezierFormationPoints, validateBezierFormation } from '../bezierFormations';
import { sampleMovement } from '../movementPaths';
import { validateSharedRoutes } from '../sharedRoutes';
import type { Point } from '../types';

const FIELD = { width: 100, height: 160 / 3, preset: 'college' as const };
function rng(seed: number) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }

describe('assignment', () => {
  it('solves square and rectangular problems optimally', () => {
    expect(hungarian([[4, 1, 3], [2, 0, 5], [3, 2, 2]])).toEqual([1, 0, 2]);
    expect(hungarian([[9, 1, 9, 9], [1, 9, 9, 9]])).toEqual([1, 0]);
    expect(() => hungarian([[1], [2]])).toThrow(/slots/);
  });
  it('never lets two members meet on straight simultaneous paths and keeps the documented spacing bound', () => {
    const r = rng(7);
    for (let trial = 0; trial < 20; trial++) {
      const n = 24, from = Array.from({ length: n }, (_, i) => P(20 + (i % 6) * 1.25 + r() * .01, 10 + Math.floor(i / 6) * 1.25));
      const turn = r() * 360, slots = Array.from({ length: n }, (_, i) => rotateAbout(P(40 + i * 1.25, 30), P(55, 30), turn));
      const pick = minTravelAssignment(from, slots), to = pick.map(k => slots[k]);
      const bound = minTravelSpacingBound(1.25, 1.25);
      for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
        expect(closestApproach(from[a], to[a], from[b], to[b]).distance).toBeGreaterThanOrEqual(bound - .02);
      }
      expect(linearConflicts(from, to, bound - .02)).toEqual([]);
    }
  });
  it('places groups as contiguous runs ordered by where they stand', () => {
    const slots = Array.from({ length: 6 }, (_, i) => P(10 + i * 2, 20));
    const left = [P(8, 10), P(9, 10)], right = [P(30, 10), P(31, 10)], middle = [P(18, 10), P(19, 10)];
    const result = runAssignment([right, left, middle], slots);
    expect(result.slots[1].sort()).toEqual([0, 1]);
    expect(result.slots[2].sort()).toEqual([2, 3]);
    expect(result.slots[0].sort()).toEqual([4, 5]);
  });
  it('sorts labels naturally', () => expect(['S10', 'S2', 'S1'].sort(naturalCompare)).toEqual(['S1', 'S2', 'S10']));
});

describe('curves', () => {
  it('builds valid smooth curves whose slots are evenly spaced by arc length', () => {
    const shape = smoothBezier([P(20, 30), P(35, 22), P(50, 30), P(65, 38), P(80, 30)]);
    expect(validateBezierFormation(shape, FIELD)).toBeTruthy();
    const pts = bezierFormationPoints(shape, 30), gaps = pts.slice(1).map((p, i) => dist(p, pts[i]));
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(.06);
  });
  it('approximates ellipse arcs closely', () => {
    const pieces = ellipseArcPieces(P(50, 26), 20, 12, 0, 180), shape = piecesToBezier(pieces);
    expect(validateBezierFormation(shape, FIELD)).toBeTruthy();
    for (const p of bezierFormationPoints(shape, 40)) expect(Math.abs(((p.x - 50) / 20) ** 2 + ((p.y - 26) / 12) ** 2 - 1)).toBeLessThan(.002);
  });
  it('spaces slots evenly around a closed loop, including the seam', () => {
    const loop = piecesToBezier(ellipseArcPieces(P(50, 26), 18, 10, 90, 450));
    const open = closedLoopBezier(loop, 24), pts = bezierFormationPoints(open, 24);
    const gaps = pts.map((p, i) => dist(p, pts[(i + 1) % pts.length]));
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(.08);
    expect(validateBezierFormation(open, FIELD)).toBeTruthy();
  });
  it('truncates and offsets curves', () => {
    const shape = smoothBezier([P(20, 30), P(50, 20), P(80, 30)]), L = bezierLength(shape);
    expect(bezierLength(truncateBezier(shape, L / 2))).toBeCloseTo(L / 2, 2);
    const outer = offsetBezier(shape, 2);
    const a = bezierFormationPoints(shape, 9), b = bezierFormationPoints(outer, 9);
    a.forEach((p, i) => expect(dist(p, b[i])).toBeGreaterThan(1.7));
  });
});

describe('routes', () => {
  it('builds closed ellipse and open routes that validate and project points back to their distance', () => {
    const ring = ellipseRoute('ring', 'Ring', P(50, 26), 15, 10), open = curveRoute('wave', 'Wave', [P(10, 20), P(30, 30), P(50, 20), P(70, 30)]);
    expect(validateSharedRoutes([ring, open], FIELD)).toHaveLength(2);
    const L = routeLength(ring);
    expect(L).toBeCloseTo(Math.PI * (3 * 25 - Math.sqrt((45 + 10) * (15 + 30))), 1);
    const p = routeAt(ring, L * .3);
    expect(routeProject(ring, p).distance).toBeCloseTo(L * .3, 2);
    expect(routeProject(open, routeAt(open, 12)).distance).toBeCloseTo(12, 2);
  });
});

describe('paths', () => {
  it('rotates on circular arcs that stay on the circle', () => {
    const pivot = P(50, 26), from = P(60, 26), path = arcPath(from, pivot, 90, 16, FIELD)!;
    const to = rotateAbout(from, pivot, 90);
    for (let c = 0; c <= 16; c += 2) expect(dist(sampleMovement(from, to, path, c, 16), pivot)).toBeCloseTo(10, 1);
    const long = arcPath(from, pivot, 270, 24, FIELD)!;
    expect(long.segments.length).toBe(3);
    const end = rotateAbout(from, pivot, 270);
    for (let c = 0; c <= 24; c += 3) expect(dist(sampleMovement(from, end, long, c, 24), pivot)).toBeCloseTo(10, 1);
  });
  it('spirals in and bows around obstacles', () => {
    const pivot = P(50, 26), from = P(62, 26), path = spiralPath(from, pivot, 60, .5, 16, FIELD)!, to = spiralPoint(from, pivot, 60, .5);
    expect(dist(sampleMovement(from, to, path, 16, 16), to)).toBeLessThan(1e-9);
    expect(dist(sampleMovement(from, to, path, 8, 16), pivot)).toBeLessThan(12);
    const bow = detourPath(P(20, 20), P(40, 20), 3, 16, FIELD)!;
    expect(sampleMovement(P(20, 20), P(40, 20), bow, 8, 16).y).toBeCloseTo(23, 1);
  });
  it('builds schedules that the codec accepts as timed paths', () => {
    expect(latePath(4, 16).segments.map(s => s.kind)).toEqual(['hold', 'line']);
    expect(earlyPath(4, 16).segments.at(-1)).toMatchObject({ kind: 'hold', startCount: 12, endCount: 16 });
    const stabs = stabPath(P(0, 0), P(8, 0), [[0, 1], [4, 5], [8, 9], [12, 13]], 16);
    const pos = (c: number): Point => sampleMovement(P(0, 0), P(8, 0), stabs, c, 16);
    expect(pos(2).x).toBeCloseTo(2); expect(pos(6).x).toBeCloseTo(4); expect(pos(16).x).toBeCloseTo(8);
  });
});

describe('geometry', () => {
  it('resamples polylines evenly', () => {
    const square = [P(0, 0), P(10, 0), P(10, 10), P(0, 10)];
    expect(polylineLength(square, true)).toBe(40);
    const pts = resamplePolyline(square, 8, true);
    expect(pts[2]).toEqual(P(10, 0));
    expect(intervalStats(pts).min).toBeCloseTo(5);
  });
});
