// Shape specs in drill terms → ordered slots, grouped into parts that become live formations where the app can edit them.
import { generateFormation } from '../formationGeometry';
import { bezierFormationPoints, validateBezierFormation } from '../bezierFormations';
import { generateScatter, scatterContains } from '../scatterFormations';
import { compileRoute } from '../sharedRoutes';
import { closedLoopBezier, ellipseArcPieces, piecesToBezier, smoothBezier, smoothClosed, bezierLength, offsetBezier, truncateBezier } from '../authoring/curves';
import { add, dist, heading, lerp, P, polylineLength, rad, rotateAbout, scale, STEP, sub, normalize, perpendicular, angleOf, centroid } from '../authoring/geometry';
import { angle, length, point, type LengthInput, type PointInput } from './resolve';
import { ToolError } from './server';
import { textDots } from './letters';
import type { BezierFormation, FormationKind, LiveFormation, Point, Project, ScatterFormation } from '../types';

export interface ShapeSpec {
  type: string; name?: string;
  from?: PointInput; to?: PointInput; through?: PointInput; center?: PointInput; apex?: PointInput; points?: PointInput[];
  angle?: number | string; rotation?: number; length?: LengthInput; width?: LengthInput; depth?: LengthInput; height?: LengthInput;
  radius?: LengthInput; radiusX?: LengthInput; radiusY?: LengthInput; startAngle?: number | string; endAngle?: number | string; sweep?: number;
  bulge?: LengthInput; toward?: number | string; interval?: LengthInput; rankInterval?: LengthInput; ranks?: number; stagger?: boolean;
  rows?: number; columns?: number; spread?: number; pointing?: number | string; amplitude?: LengthInput; cycles?: number;
  startRadius?: LengthInput; endRadius?: LengthInput; turns?: number; closed?: boolean; tension?: number;
  region?: { type?: string; from?: PointInput; to?: PointInput; center?: PointInput; radiusX?: LengthInput; radiusY?: LengthInput; points?: PointInput[] };
  spacing?: LengthInput; seed?: string; distribution?: 'uniform' | 'clustered'; clusterStrength?: number;
  parts?: ShapeSpec[]; counts?: number[]; reverse?: boolean; direction?: 'clockwise' | 'counterclockwise';
  route?: string; start?: LengthInput; mirror?: boolean; text?: string; letterSpacing?: number;
  /** Members per rank, front rank first (set by section-ranks so ranks match their sections). */
  rankCounts?: number[];
}
export interface LiveSpec { kind: FormationKind; options: LiveFormation['options']; bezier?: BezierFormation; scatter?: ScatterFormation; slotCount: number; points: Point[] }
export interface ShapePart { name: string; slots: number[]; live?: LiveSpec; liveSlots?: number[]; reason?: string; /** 0 = the front (given) rank of a ranked shape. */ rank?: number }
export interface ShapeResult { points: Point[]; closed: boolean; parts: ShapePart[]; description: string; mirrored?: boolean }

const DEFAULT_INTERVAL = 2 * STEP;
const SHAPE_KEYS = new Set(['type', 'name', 'from', 'to', 'through', 'center', 'apex', 'points', 'angle', 'rotation', 'length', 'width', 'depth', 'height', 'radius', 'radiusX', 'radiusY', 'startAngle', 'endAngle', 'sweep', 'bulge', 'toward', 'interval', 'rankInterval', 'ranks', 'stagger', 'rows', 'columns', 'spread', 'pointing', 'amplitude', 'cycles', 'startRadius', 'endRadius', 'turns', 'closed', 'tension', 'region', 'spacing', 'seed', 'distribution', 'clusterStrength', 'parts', 'counts', 'reverse', 'direction', 'route', 'start', 'mirror', 'text', 'letterSpacing', 'rankCounts']);
/** The known key a misspelling most likely meant (edit distance at most 2). */
function closestKey(k: string): string | undefined {
  const d = (a: string, b: string) => { const m = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) m[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1].toLowerCase() === b[j - 1].toLowerCase() ? 0 : 1)); return m[a.length][b.length]; };
  let best: string | undefined, bd = 3; for (const key of SHAPE_KEYS) { const v = d(k, key); if (v < bd) { bd = v; best = key; } } return best;
}
const opts = (center: Point, width: number, height: number, rotation: number, columns = 1): LiveFormation['options'] => ({ center, width: Math.max(.1, width), height: Math.max(0, height), rotation, columns, assignment: 'position' });
const fmt = (n: number) => String(Math.round(n * 100) / 100);
const stepsText = (yards: number) => `${fmt(yards / STEP)} steps`;

/** A line formation through `count` evenly spaced slots from a to b. */
function lineLive(a: Point, b: Point, count: number): LiveSpec {
  const center = lerp(a, b, .5), w = dist(a, b), rot = angleOf(sub(b, a));
  const o = opts(center, w, 0, rot);
  return { kind: 'line', options: o, slotCount: count, points: generateFormation('line', count, o) };
}
function bezierLive(shape: BezierFormation, count: number, field: Project['field']): LiveSpec | string {
  try { validateBezierFormation(shape, field); } catch (e) { return `curve handles leave the field (${(e as Error).message.replace(/^Invalid Bézier formation: /, '')})`; }
  const points = bezierFormationPoints(shape, count);
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const o = opts(P((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 0);
  if (o.center.x < 0 || o.center.y < 0 || o.center.x > field.width || o.center.y > field.height) return 'the curve’s bounding center is off the field';
  return { kind: 'curve', options: o, bezier: shape, slotCount: count, points };
}
/** Splits n members over parts in proportion to weights, every part getting at least `min`. */
export function distribute(n: number, weights: number[], min = 1): number[] {
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  const raw = weights.map(w => n * w / total), counts = raw.map(r => Math.max(min, Math.floor(r)));
  let left = n - counts.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, f: r - Math.floor(r) })).sort((a, b) => b.f - a.f);
  for (let k = 0; left > 0; k++, left--) counts[order[k % order.length].i]++;
  for (let k = counts.length - 1; left < 0 && k >= 0; k--) while (left < 0 && counts[k] > min) { counts[k]--; left++; }
  return counts;
}

/** Circle arc from a to b whose middle bows `bulge` yards toward `toward` (degrees). Returns the sweep through that middle. */
function arcThrough(a: Point, b: Point, bulge: number, toward?: number): { center: Point; r: number; a0: number; a1: number } {
  if (Math.abs(bulge) < 1e-6) throw new ToolError('An arc needs a nonzero bulge; use a line for a straight form.');
  const mid = lerp(a, b, .5), chord = dist(a, b);
  let n = perpendicular(normalize(sub(b, a)));
  if (toward !== undefined && n.x * heading(toward).x + n.y * heading(toward).y < 0) n = scale(n, -1);
  if (bulge < 0) n = scale(n, -1);
  const h = Math.abs(bulge), r = (chord * chord / 4 + h * h) / (2 * h);
  const peak = add(mid, scale(n, h)), center = add(mid, scale(n, h - r));
  const a0 = angleOf(sub(a, center)), a1 = angleOf(sub(b, center)), ap = angleOf(sub(peak, center));
  const wrap = (v: number) => ((v % 360) + 360) % 360;
  const ccw = wrap(a1 - a0);
  return { center, r, a0, a1: wrap(ap - a0) <= ccw ? a0 + ccw : a0 - (360 - ccw) };
}

function arcPoints(center: Point, rx: number, ry: number, a0: number, a1: number, count: number, rotation = 0): { points: Point[]; pieces: ReturnType<typeof ellipseArcPieces> } {
  const pieces = ellipseArcPieces(center, rx, ry, a0, a1, rotation);
  const shape = piecesToBezier(pieces);
  return { points: count === 1 ? [rotateAbout(P(center.x + rx * Math.cos(rad((a0 + a1) / 2)), center.y + ry * Math.sin(rad((a0 + a1) / 2))), center, rotation)] : bezierFormationPoints(shape, count), pieces };
}

/** Generates `count` slots for a shape. Field coordinates are yards; angles are degrees (0 toward Side 2, 90 toward the front). */
export function buildShape(project: Project, spec: ShapeSpec, count: number, label = 'shape'): ShapeResult {
  if (count < 1) throw new ToolError(`${label} has no members.`);
  const field = project.field, pt = (p: PointInput | undefined, what: string) => { if (p === undefined) throw new ToolError(`${label}.${what} is required for a ${spec.type}.`); return point(project, p, `${label}.${what}`); };
  const len = (v: LengthInput | undefined, what: string, unit: 'yards' | 'steps' = 'yards') => v === undefined ? undefined : length(v, unit, `${label}.${what}`);
  const name = spec.name ?? spec.type;
  const unknown = Object.keys(spec).filter(k => !SHAPE_KEYS.has(k));
  if (unknown.length) throw new ToolError(`${label}: unknown key(s) ${unknown.map(k => { const near = closestKey(k); return `“${k}”${near ? ` (did you mean ${near}?)` : ''}`; }).join(', ')}.`);
  const interval = len(spec.interval, 'interval') ?? undefined;
  if (spec.mirror) return mirrored(project, spec, count, label);
  switch (spec.type) {
    case 'line': case 'company-front': {
      let a: Point, b: Point;
      if (spec.from !== undefined && spec.to !== undefined) { a = pt(spec.from, 'from'); b = pt(spec.to, 'to'); }
      else if (spec.from !== undefined && spec.center === undefined) {
        // From a point at an angle for a length (a clock hand, a spoke).
        a = pt(spec.from, 'from');
        const L = len(spec.length, 'length') ?? (count - 1) * (interval ?? DEFAULT_INTERVAL);
        b = add(a, scale(heading(angle(spec.angle, 0)), L));
      }
      else {
        const c = pt(spec.center ?? (spec.type === 'company-front' ? '50, front hash' : undefined), 'center'), dir = heading(angle(spec.angle, 0));
        const L = len(spec.length, 'length') ?? (count - 1) * (interval ?? DEFAULT_INTERVAL);
        a = add(c, scale(dir, -L / 2)); b = add(c, scale(dir, L / 2));
      }
      return ranked(project, spec, count, name, k => {
        const off = rankOffset(spec, k, a, b, label);
        const shift = spec.stagger && k % 2 ? scale(normalize(sub(b, a)), dist(a, b) / Math.max(1, 2 * (Math.ceil(count / (spec.ranks ?? 1)) - 1))) : P(0, 0);
        return { line: [add(add(a, off), shift), add(add(b, off), shift)] };
      });
    }
    case 'arc': {
      let center: Point, rx: number, ry: number, a0: number, a1: number;
      if (spec.from !== undefined && spec.to !== undefined) {
        const a = pt(spec.from, 'from'), b = pt(spec.to, 'to');
        const bulge = len(spec.bulge, 'bulge') ?? dist(a, b) / 4;
        const arc = arcThrough(a, b, bulge, spec.toward === undefined ? (Math.abs(b.x - a.x) >= Math.abs(b.y - a.y) ? 90 : 0) : angle(spec.toward));
        center = arc.center; rx = ry = arc.r; a0 = arc.a0; a1 = arc.a1;
      } else {
        center = pt(spec.center, 'center');
        rx = len(spec.radiusX ?? spec.radius, 'radius') ?? 8; ry = len(spec.radiusY ?? spec.radius, 'radiusY') ?? rx;
        a0 = angle(spec.startAngle, 180);
        if (spec.endAngle !== undefined) a1 = angle(spec.endAngle);
        else if (spec.sweep !== undefined) a1 = a0 + spec.sweep;
        else if (interval !== undefined) a1 = a0 + (count - 1) * interval / ((rx + ry) / 2) * 180 / Math.PI;
        else a1 = a0 - 180;
      }
      if (Math.abs(a1 - a0) > 359.5) throw new ToolError(`${label}: an arc sweeping ${fmt(Math.abs(a1 - a0))}° is a circle; use type "circle".`);
      // Extra ranks stack behind the given arc: inward when the arc bows toward the front, outward when it opens to the audience.
      const mid = rotateAbout(P(center.x + rx * Math.cos(rad((a0 + a1) / 2)), center.y + ry * Math.sin(rad((a0 + a1) / 2))), center, spec.rotation ?? 0);
      const inward = center.y <= mid.y ? 1 : -1;
      return ranked(project, spec, count, name, k => {
        const d = inward * rankStep(spec, label) * k * (spec.ranks && spec.ranks > 1 ? 1 : 0);
        return { arc: { center, rx: Math.max(.2, rx - d), ry: Math.max(.2, ry - d), a0, a1, rotation: spec.rotation ?? 0 } };
      });
    }
    case 'circle': case 'ellipse': {
      const center = pt(spec.center, 'center');
      let rx = len(spec.radiusX ?? spec.radius, 'radius'), ry = len(spec.radiusY ?? spec.radius, 'radiusY');
      if (rx === undefined) rx = count * (interval ?? DEFAULT_INTERVAL) / (2 * Math.PI);
      if (ry === undefined) ry = rx;
      const start = angle(spec.startAngle, 270), dir = spec.direction === 'counterclockwise' ? -1 : 1;
      return ranked(project, spec, count, name, k => {
        const d = rankStep(spec, label) * k * (spec.ranks && spec.ranks > 1 ? 1 : 0);
        return { ring: { center, rx: Math.max(.2, rx! - d), ry: Math.max(.2, ry! - d), start, dir, rotation: spec.rotation ?? 0 } };
      }, true);
    }
    case 'block': case 'rectangle': {
      const center = pt(spec.center, 'center'), rot = spec.rotation ?? angle(spec.angle, 0);
      const fileGap = interval ?? DEFAULT_INTERVAL, rankGap = len(spec.rankInterval, 'rankInterval') ?? fileGap;
      let columns = spec.columns, rows = spec.rows;
      const w = len(spec.width, 'width'), h = len(spec.depth ?? spec.height, 'depth');
      if (!columns && w !== undefined) columns = Math.max(1, Math.round(w / fileGap) + 1);
      if (!rows && h !== undefined) rows = Math.max(1, Math.round(h / rankGap) + 1);
      if (!columns && rows) columns = Math.ceil(count / rows);
      if (!columns) columns = Math.max(1, Math.round(Math.sqrt(count * 2)));
      if (!rows) rows = Math.ceil(count / columns);
      if (spec.stagger && !spec.rows) while (Math.ceil(rows / 2) * columns + Math.floor(rows / 2) * Math.max(1, columns - 1) < count) rows++;
      if (!spec.stagger && rows * columns < count) throw new ToolError(`${label}: ${rows} ranks × ${columns} files hold ${rows * columns}, fewer than ${count} members.`);
      return blockShape(center, rows, columns, fileGap, rankGap, rot, count, name, !!spec.stagger);
    }
    case 'box': case 'diamond': case 'triangle': case 'polygon': case 'wedge': case 'vee': case 'chevron': {
      let vertices: Point[], closed = true;
      if (spec.type === 'polygon') { vertices = (spec.points ?? []).map((p, i) => pt(p, `points[${i}]`)); closed = spec.closed !== false; if (vertices.length < 2) throw new ToolError(`${label}: a polygon needs at least two points.`); }
      else if (spec.type === 'wedge' || spec.type === 'vee' || spec.type === 'chevron') {
        const apex = pt(spec.apex ?? spec.center, 'apex'), dir = angle(spec.pointing, 90), spread = spec.spread ?? 90;
        if (spec.ranks && spec.ranks > 1) {
          // Parallel V's behind the first: each apex steps back so the arms stay rankInterval apart.
          const ranks = Math.min(8, Math.floor(spec.ranks)), back = heading(dir + 180), step = rankStep(spec, label) / Math.sin(spread / 2 * Math.PI / 180);
          const counts = spec.rankCounts ?? distribute(count, Array.from({ length: ranks }, () => 1));
          const points: Point[] = [], parts: ShapePart[] = [];
          counts.forEach((n, k) => {
            if (!n) return;
            const r = buildShape(project, { ...spec, ranks: 1, rankCounts: undefined, apex: add(apex, scale(back, step * k)), center: undefined, mirror: false }, n, `${label}.rank${k + 1}`);
            const base = points.length; points.push(...r.points);
            parts.push(...r.parts.map(part => ({ ...part, name: `${name} rank ${k + 1}`, rank: k, slots: part.slots.map(x => x + base) })));
          });
          return { points, closed: false, parts, description: `${ranks}-rank wedge pointing ${fmt(dir)}°, ranks ${fmt(rankStep(spec, label))} yd apart` };
        }
        const arm = len(spec.length, 'length') ?? Math.ceil((count - 1) / 2) * (interval ?? DEFAULT_INTERVAL);
        const back = dir + 180;
        vertices = [add(apex, scale(heading(back - spread / 2), arm)), apex, add(apex, scale(heading(back + spread / 2), arm))];
        closed = false;
        if (count % 2 === 0 && count >= 4) {
          // An even count leaves the apex empty: each arm stops half an interval short, so the wedge stays symmetric.
          const d = 2 * arm / (count - 1), keep = (arm - d / 2) / arm, half = count / 2;
          const a = lineLive(vertices[0], lerp(vertices[0], apex, keep), half), b = lineLive(vertices[2], lerp(vertices[2], apex, keep), half);
          const points = [...a.points, ...[...b.points].reverse()];
          return { points, closed: false, parts: [
            { name: `${name} arm 1`, slots: a.points.map((_, j) => j), live: a, liveSlots: a.points.map((_, j) => j) },
            { name: `${name} arm 2`, slots: b.points.map((_, j) => half + j), live: b, liveSlots: b.points.map((_, j) => half - 1 - j) },
          ], description: `wedge of two ${fmt(arm)} yd arms pointing ${fmt(dir)}° at ${stepsText(d)} intervals (the apex falls between the two arms’ inner dots)` };
        }
      } else {
        const center = pt(spec.center, 'center'), rot = spec.rotation ?? 0;
        let w = len(spec.width, 'width'), h = len(spec.depth ?? spec.height, 'depth');
        if (w === undefined && h === undefined) { const perim = count * (interval ?? DEFAULT_INTERVAL); w = h = spec.type === 'triangle' ? perim / 3 : perim / 4; }
        w ??= h!; h ??= w;
        const local = spec.type === 'box' ? [P(-w / 2, -h / 2), P(w / 2, -h / 2), P(w / 2, h / 2), P(-w / 2, h / 2)]
          : spec.type === 'diamond' ? [P(0, -h / 2), P(w / 2, 0), P(0, h / 2), P(-w / 2, 0)]
          : [P(0, h / 2), P(w / 2, -h / 2), P(-w / 2, -h / 2)].map(p => rotateAbout(p, P(0, 0), angle(spec.pointing, 90) - 90));
        vertices = local.map(p => add(center, rotateAbout(p, P(0, 0), rot)));
      }
      return outline(vertices, closed, count, name);
    }
    case 'curve': case 'wave': case 'spiral': {
      let through: Point[], closed = !!spec.closed;
      if (spec.type === 'curve') { through = (spec.points ?? (Array.isArray(spec.through) ? spec.through as PointInput[] : [])).map((p, i) => pt(p, `points[${i}]`)); if (through.length < 2) throw new ToolError(`${label}: a curve needs at least two points to pass through (points: [...]).`); }
      else if (spec.type === 'wave') {
        const a = pt(spec.from, 'from'), b = pt(spec.to, 'to'), amp = len(spec.amplitude, 'amplitude') ?? 3, cycles = spec.cycles ?? 1;
        const n = perpendicular(normalize(sub(b, a))), samples = Math.min(32, Math.max(4, Math.round(cycles * 8)));
        through = Array.from({ length: samples + 1 }, (_, i) => add(lerp(a, b, i / samples), scale(n, -amp * Math.sin(2 * Math.PI * cycles * i / samples))));
        closed = false;
      } else {
        const c = pt(spec.center, 'center'), r0 = len(spec.startRadius, 'startRadius') ?? 2, r1 = len(spec.endRadius, 'endRadius') ?? 12, turns = spec.turns ?? 1.25, a0 = angle(spec.startAngle, 270), dir = spec.direction === 'counterclockwise' ? -1 : 1;
        const samples = Math.min(32, Math.max(6, Math.round(turns * 14)));
        through = Array.from({ length: samples + 1 }, (_, i) => { const t = i / samples; return add(c, scale(heading(a0 + dir * 360 * turns * t), r0 + (r1 - r0) * t)); });
        closed = false;
      }
      return ranked(project, spec, count, name, k => ({ curve: { through, closed, offset: k * rankStep(spec, label) * (spec.ranks && spec.ranks > 1 ? -1 : 0), tension: spec.tension } }), closed);
    }
    case 'scatter': {
      const r = spec.region ?? {}, kind = r.type ?? (r.points ? 'polygon' : r.center ? 'ellipse' : 'rectangle');
      let vertices: Point[];
      if (kind === 'polygon') vertices = (r.points ?? []).map((p, i) => pt(p, `region.points[${i}]`));
      else if (kind === 'ellipse') { const c = pt(r.center, 'region.center'), rx = len(r.radiusX, 'region.radiusX') ?? 8, ry = len(r.radiusY, 'region.radiusY') ?? rx; vertices = [P(c.x - rx, c.y - ry), P(c.x + rx, c.y + ry)]; }
      else vertices = [pt(r.from, 'region.from'), pt(r.to, 'region.to')];
      const minimum = len(spec.spacing, 'spacing') ?? 3 * STEP;
      let scatter: ScatterFormation;
      try { scatter = generateScatter({ version: 1, seed: spec.seed ?? `${name}-${count}`, region: { kind: kind as 'rectangle' | 'ellipse' | 'polygon', vertices }, minimumSpacing: minimum, distribution: spec.distribution ?? 'uniform', clusterStrength: spec.clusterStrength ?? .6 }, count, {}, field); }
      catch (e) { throw new ToolError(`${label}: ${(e as Error).message.replace(/^Invalid scatter: /, '')}`); }
      const pts = scatter.points, xs = pts.map(p => p.x), ys = pts.map(p => p.y);
      const live: LiveSpec = { kind: 'block', options: opts(P((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 0, Math.max(1, Math.round(Math.sqrt(count)))), scatter, slotCount: count, points: pts };
      return { points: pts, closed: false, parts: [count > 1 ? { name, slots: pts.map((_, i) => i), live, liveSlots: pts.map((_, i) => i) } : { name, slots: [0] }], description: `scatter of ${count} in a ${kind} region, at least ${stepsText(minimum)} apart (seed ${scatter.seed})` };
    }
    case 'cluster': {
      const c = pt(spec.center, 'center'), gap = interval ?? DEFAULT_INTERVAL, aspect = spec.width !== undefined && spec.depth !== undefined ? len(spec.width, 'width')! / len(spec.depth, 'depth')! : 1.4;
      const candidates: Point[] = [], R = Math.ceil(Math.sqrt(count)) + 3;
      for (let j = -R; j <= R; j++) for (let i = -R * 2; i <= R * 2; i++) candidates.push(P(i * gap + (j % 2 ? gap / 2 : 0), j * gap * Math.sqrt(3) / 2));
      const rot = spec.rotation ?? 0;
      const pts = candidates.sort((p, q) => (p.x / aspect) ** 2 + p.y ** 2 - ((q.x / aspect) ** 2 + q.y ** 2) || Math.atan2(p.y, p.x) - Math.atan2(q.y, q.x)).slice(0, count).map(p => add(c, rotateAbout(p, P(0, 0), rot)))
        .sort((p, q) => p.y - q.y || p.x - q.x);
      return { points: pts, closed: false, parts: [{ name, slots: pts.map((_, i) => i), reason: 'clusters are stored as dots (no live-formation equivalent)' }], description: `cluster of ${count} on a ${stepsText(gap)} triangular lattice` };
    }
    case 'route': {
      const route = project.sharedRoutes?.find(r => r.id === spec.route || r.name.toLowerCase() === String(spec.route ?? '').toLowerCase());
      if (!route) throw new ToolError(`${label}.route: no route “${spec.route}”. Routes: ${(project.sharedRoutes ?? []).map(r => r.name).join(', ') || 'none'} (create one with route_create).`);
      const compiled = compileRoute(route), L = compiled.length, start = len(spec.start, 'start') ?? 0;
      const gap = interval ?? (route.closed ? L / count : Math.min(DEFAULT_INTERVAL, L / Math.max(1, count - 1)));
      if (!route.closed && start + gap * (count - 1) > L + 1e-6) throw new ToolError(`${label}: ${count} members at ${stepsText(gap)} need ${fmt(gap * (count - 1))} yd from ${fmt(start)} yd; ${route.name} is ${fmt(L)} yd long.`);
      if (route.closed && gap * count > L + 1e-6) throw new ToolError(`${label}: ${count} members at ${stepsText(gap)} need ${fmt(gap * count)} yd; ${route.name} is ${fmt(L)} yd around.`);
      const pts = Array.from({ length: count }, (_, k) => compiled.atDistance(start + (spec.reverse ? -1 : 1) * k * gap));
      return { points: pts, closed: route.closed, parts: [{ name, slots: pts.map((_, i) => i), reason: 'dots on a route (group_motion rides them exactly)' }], description: `${count} on route ${route.name} from ${fmt(start)} yd at ${stepsText(gap)} intervals` };
    }
    case 'text': {
      if (!spec.text) throw new ToolError(`${label}: text needs the word to spell, e.g. text: "GO".`);
      const c = pt(spec.center ?? 'center', 'center'), h = length(spec.height ?? 12, 'yards', `${label}.height`);
      const pts = textDots(String(spec.text), count, c, h, spec.letterSpacing ?? .45);
      return { points: pts, closed: false, parts: [{ name, slots: pts.map((_, i) => i), reason: 'letter dots' }], description: `“${String(spec.text).toUpperCase()}” in letters ${fmt(h)} yd tall` };
    }
    case 'points': {
      const pts = (spec.points ?? []).map((p, i) => pt(p, `points[${i}]`));
      if (pts.length !== count) throw new ToolError(`${label}: ${pts.length} points for ${count} members.`);
      return { points: pts, closed: false, parts: [{ name, slots: pts.map((_, i) => i), reason: 'explicit dots' }], description: `${count} explicit dots` };
    }
    case 'union': {
      const parts = spec.parts ?? [];
      if (parts.length < 1) throw new ToolError(`${label}: a union needs at least one part.`);
      const counts = spec.counts ?? distribute(count, parts.map((p, i) => shapeWeight(project, p, `${label}.parts[${i}]`)));
      if (counts.length !== parts.length || counts.reduce((a, b) => a + b, 0) !== count) throw new ToolError(`${label}.counts must have one entry per part and add up to ${count}.`);
      const points: Point[] = [], out: ShapePart[] = [], descriptions: string[] = [];
      parts.forEach((part, i) => {
        if (!counts[i]) return;
        const r = buildShape(project, { name: part.name ?? `${name} ${i + 1}`, ...part }, counts[i], `${label}.parts[${i}]`);
        const base = points.length; points.push(...r.points);
        out.push(...r.parts.map(p => ({ ...p, slots: p.slots.map(s => s + base) })));
        descriptions.push(`${counts[i]} on ${r.description}`);
      });
      return { points, closed: false, parts: out, description: `union: ${descriptions.join('; ')}` };
    }
    default: throw new ToolError(`${label}.type “${spec.type}” is unknown. Use line, company-front, arc, circle, ellipse, block, box, diamond, triangle, wedge, polygon, curve, wave, spiral, scatter, cluster, route, text, points or union.`);
  }
}

function shapeWeight(project: Project, spec: ShapeSpec, label: string): number {
  try { const r = buildShape(project, spec, 12, label); return Math.max(1, polylineLength(r.points, r.closed)); } catch { return 1; }
}
const rankStep = (spec: ShapeSpec, label: string) => length(spec.rankInterval ?? spec.interval ?? DEFAULT_INTERVAL, 'yards', `${label}.rankInterval`);
function rankOffset(spec: ShapeSpec, k: number, a: Point, b: Point, label: string): Point {
  if (!spec.ranks || spec.ranks < 2 || k === 0) return P(0, 0);
  let n = perpendicular(normalize(sub(b, a)));
  if (n.y > 0 || (Math.abs(n.y) < 1e-9 && n.x < 0)) n = scale(n, -1);
  return scale(n, rankStep(spec, label) * k);
}

type RankGeometry = { line?: [Point, Point]; arc?: { center: Point; rx: number; ry: number; a0: number; a1: number; rotation: number }; ring?: { center: Point; rx: number; ry: number; start: number; dir: number; rotation: number }; curve?: { through: Point[]; closed: boolean; offset: number; tension?: number } };
/** Builds one shape per rank (front rank first), splitting members across ranks by length. */
function ranked(project: Project, spec: ShapeSpec, count: number, name: string, geometry: (rank: number) => RankGeometry, closedShape = false): ShapeResult {
  const ranks = Math.max(1, Math.min(8, Math.floor(spec.ranks ?? 1)));
  const shapes = Array.from({ length: ranks }, (_, k) => geometry(k));
  const given = spec.rankCounts;
  if (given && (given.length !== ranks || given.reduce((a, b) => a + b, 0) !== count || given.some(n => !Number.isInteger(n) || n < 0))) throw new ToolError(`${name}: rankCounts must give ${ranks} whole numbers adding up to ${count}.`);
  const sizes = given ?? (ranks === 1 ? [count] : distribute(count, shapes.map(g => g.line ? dist(g.line[0], g.line[1]) + 1 : g.arc ? Math.abs(g.arc.a1 - g.arc.a0) * (g.arc.rx + g.arc.ry) / 2 : g.ring ? (g.ring.rx + g.ring.ry) : 1)));
  const points: Point[] = [], parts: ShapePart[] = [], descriptions: string[] = [];
  shapes.forEach((g, k) => {
    const n = sizes[k]; if (!n) return;
    const rankName = ranks > 1 ? `${name} rank ${k + 1}` : name;
    let pts: Point[], live: LiveSpec | string | undefined, description: string;
    if (g.line) {
      live = n > 1 ? lineLive(g.line[0], g.line[1], n) : undefined;
      pts = live && typeof live !== 'string' ? live.points : [lerp(g.line[0], g.line[1], .5)];
      description = `line ${fmt(dist(g.line[0], g.line[1]))} yd long at ${n > 1 ? stepsText(dist(g.line[0], g.line[1]) / (n - 1)) : '—'} intervals`;
    } else if (g.arc) {
      const { center, rx, ry, a0, a1, rotation } = g.arc, r = arcPoints(center, rx, ry, a0, a1, n, rotation);
      pts = r.points; live = n > 1 ? bezierLive(piecesToBezier(r.pieces), n, project.field) : undefined;
      if (live && typeof live !== 'string') pts = live.points;
      const arcLen = Math.abs(a1 - a0) * Math.PI / 180 * (rx + ry) / 2;
      description = `arc of radius ${fmt(rx)}${ry !== rx ? `×${fmt(ry)}` : ''} yd sweeping ${fmt(Math.abs(a1 - a0))}° at ${n > 1 ? stepsText(arcLen / (n - 1)) : '—'} intervals`;
    } else if (g.ring) {
      const { center, rx, ry, start, dir, rotation } = g.ring;
      if (Math.abs(rx - ry) < 1e-9 && !rotation) {
        const o = opts(center, 2 * rx, 2 * ry, start - 270);
        const generated = generateFormation('circle', n, o);
        pts = dir < 0 ? [generated[0], ...generated.slice(1).reverse()] : generated;
        live = n > 1 ? { kind: 'circle', options: o, slotCount: n, points: generated } : undefined;
      } else {
        const pieces = ellipseArcPieces(center, rx, ry, start, start + dir * 360, rotation);
        const loop = closedLoopBezier(piecesToBezier(pieces), n);
        live = n > 1 ? bezierLive(loop, n, project.field) : undefined;
        pts = live && typeof live !== 'string' ? live.points : bezierFormationPoints(loop, Math.max(2, n)).slice(0, n);
      }
      description = `${Math.abs(rx - ry) < 1e-9 ? `circle of radius ${fmt(rx)} yd` : `ellipse ${fmt(2 * rx)}×${fmt(2 * ry)} yd`} at ${stepsText(2 * Math.PI * Math.sqrt((rx * rx + ry * ry) / 2) / n)} intervals`;
    } else {
      const c = g.curve!;
      let shape = c.closed ? smoothClosed(c.through, c.tension) : smoothBezier(c.through, c.tension);
      if (c.offset) shape = offsetBezier(shape, c.offset);
      if (c.closed) shape = closedLoopBezier(shape, n);
      live = n > 1 ? bezierLive(shape, n, project.field) : undefined;
      pts = live && typeof live !== 'string' ? live.points : n > 1 ? bezierFormationPoints(shape, n) : [c.through[Math.floor(c.through.length / 2)]];
      const L = bezierLength(shape);
      description = `${c.closed ? 'closed ' : ''}curve ${fmt(L)} yd long at ${n > 1 ? stepsText(L / (n - 1)) : '—'} intervals`;
    }
    if (spec.reverse) pts = [...pts].reverse();
    const base = points.length; points.push(...pts);
    const part: ShapePart = live && typeof live !== 'string'
      ? { name: rankName, rank: k, slots: pts.map((_, i) => base + i), live, liveSlots: pts.map(p => live!.points.findIndex(q => q === p || (Math.abs(q.x - p.x) < 1e-12 && Math.abs(q.y - p.y) < 1e-12))) }
      : { name: rankName, rank: k, slots: pts.map((_, i) => base + i), ...(typeof live === 'string' ? { reason: live } : n < 2 ? { reason: 'a single dot' } : {}) };
    parts.push(part); descriptions.push(description);
  });
  return { points, closed: closedShape && ranks === 1, parts, description: ranks > 1 ? `${ranks} ranks: ${descriptions.join('; ')}` : descriptions[0] };
}

function blockShape(center: Point, rows: number, columns: number, fileGap: number, rankGap: number, rotation: number, count: number, name: string, stagger: boolean): ShapeResult {
  if (stagger && rows > 1) {
    // Even ranks hold every file; odd ranks sit between them, one file shorter.
    const evenRows = Math.ceil(rows / 2), oddRows = rows - evenRows, oddColumns = Math.max(1, columns - 1);
    const capacity = evenRows * columns + oddRows * oddColumns;
    if (capacity < count) throw new ToolError(`${name}: a staggered block of ${rows} ranks × ${columns} files holds ${capacity}, fewer than ${count}.`);
    const evenCount = Math.min(evenRows * columns, Math.max(count - oddRows * oddColumns, Math.round(count * evenRows * columns / capacity)));
    const oddCount = count - evenCount;
    const at = (localY: number) => add(center, rotateAbout(P(0, localY), P(0, 0), rotation));
    const a = blockShape(at((evenRows - 1 - (rows - 1) / 2) * rankGap), evenRows, columns, fileGap, rankGap * 2, rotation, evenCount, `${name} (even ranks)`, false);
    const b = oddCount ? blockShape(at((oddRows - (rows - 1) / 2) * rankGap), oddRows, oddColumns, fileGap, rankGap * 2, rotation, oddCount, `${name} (odd ranks)`, false) : undefined;
    const points = [...a.points, ...(b?.points ?? [])];
    return { points, closed: false, parts: [...a.parts, ...(b ? b.parts.map(p => ({ ...p, slots: p.slots.map(s => s + a.points.length) })) : [])], description: `staggered block of ${rows} ranks × ${columns} files at ${stepsText(fileGap)} × ${stepsText(rankGap)}` };
  }
  const slotCount = rows * columns;
  const o = opts(center, (columns - 1) * fileGap, (rows - 1) * rankGap, rotation, columns);
  const grid = generateFormation('block', slotCount, o);
  // Vacancies go to the back rank, centered.
  const vacant = new Set<number>(), missing = slotCount - count;
  const backRank = Array.from({ length: columns }, (_, c) => c).sort((p, q) => Math.abs(q - (columns - 1) / 2) - Math.abs(p - (columns - 1) / 2) || p - q);
  for (let k = 0; k < missing; k++) vacant.add(backRank[k]);
  const liveSlots = grid.map((_, i) => i).filter(i => !vacant.has(i));
  const points = liveSlots.map(i => grid[i]);
  const live: LiveSpec = { kind: 'block', options: o, slotCount, points: grid };
  return { points, closed: false, parts: [count > 1 ? { name, slots: points.map((_, i) => i), live, liveSlots } : { name, slots: [0], reason: 'a single dot' }], description: `block of ${rows} ranks × ${columns} files at ${stepsText(fileGap)} between files and ${stepsText(rankGap)} between ranks` };
}

/** Dots around a polygon outline with every corner occupied; each side becomes a line formation. */
function outline(vertices: Point[], closed: boolean, count: number, name: string): ShapeResult {
  const sides = (closed ? vertices.map((v, i) => [v, vertices[(i + 1) % vertices.length]]) : vertices.slice(1).map((v, i) => [vertices[i], v])) as [Point, Point][];
  const corners = closed ? sides.length : sides.length + 1;
  if (count < corners) throw new ToolError(`${name}: ${count} members cannot fill ${corners} corners. Use at least ${corners} members.`);
  const lengths = sides.map(([a, b]) => dist(a, b));
  const segments = distribute(closed ? count : count - 1, lengths, 1);
  const points: Point[] = [], parts: ShapePart[] = [];
  sides.forEach(([a, b], i) => {
    const k = segments[i], n = k + (!closed && i === sides.length - 1 ? 1 : 0);
    const end = !closed && i === sides.length - 1 ? b : lerp(a, b, (k - 1) / k);
    const live = n > 1 ? lineLive(a, end, n) : undefined;
    const pts = live ? live.points : [a];
    const base = points.length; points.push(...pts);
    parts.push(live ? { name: `${name} side ${i + 1}`, slots: pts.map((_, j) => base + j), live, liveSlots: pts.map((_, j) => j) } : { name: `${name} side ${i + 1}`, slots: [base], reason: 'a single corner dot' });
  });
  const perimeter = polylineLength(vertices, closed);
  return { points, closed, parts, description: `${closed ? 'closed' : 'open'} outline of ${sides.length} sides, ${fmt(perimeter)} yd, about ${stepsText(perimeter / (closed ? count : count - 1))} intervals, corners occupied` };
}

/** Builds the shape for half the members (as described, usually on Side 1) and mirrors it across the 50. */
const reverseBezier = (b: BezierFormation): BezierFormation => ({ anchors: [...b.anchors].reverse().map(a => ({ ...a, incoming: a.outgoing, outgoing: a.incoming })) });
/** Shortens a live part at its axis end so its n dots and their mirror images are evenly spaced across the axis. */
function pullBackFromAxis(project: Project, shape: ShapeResult, part: ShapePart, axis: number) {
  const live = part.live!, n = part.slots.length, keep = 2 * (n - 1) / (2 * n - 1);
  const first = live.points[0], last = live.points[live.points.length - 1];
  const atEnd = Math.abs(last.x - axis) < .05, atStart = Math.abs(first.x - axis) < .05;
  if (!atEnd && !atStart) return;
  let next: LiveSpec | string | undefined;
  if (live.kind === 'line') {
    const outer = atEnd ? first : last, inner = atEnd ? last : first, cut = lerp(outer, inner, keep);
    next = atEnd ? lineLive(outer, cut, live.slotCount) : lineLive(cut, outer, live.slotCount);
  } else if (live.bezier) {
    const oriented = atEnd ? live.bezier : reverseBezier(live.bezier), cut = truncateBezier(oriented, bezierLength(oriented) * keep);
    next = bezierLive(atEnd ? cut : reverseBezier(cut), live.slotCount, project.field);
  }
  if (!next || typeof next === 'string') return;
  part.live = next;
  part.slots.forEach((slot, k) => { shape.points[slot] = next.points[part.liveSlots![k]]; });
}

function mirrored(project: Project, spec: ShapeSpec, count: number, label: string): ShapeResult {
  const axis = project.field.width / 2, rc = spec.rankCounts;
  const halves = rc?.map(n => Math.ceil(n / 2));
  // A mirrored union's counts describe the Side 1 half; whole-picture counts (each even) are halved.
  if (spec.type === 'union' && spec.counts) {
    const total = spec.counts.reduce((a, b) => a + b, 0), need = Math.ceil(count / 2);
    if (total === count && total !== need && spec.counts.every(n => n % 2 === 0)) spec = { ...spec, counts: spec.counts.map(n => n / 2) };
    else if (total !== need) throw new ToolError(`${label}: a mirrored union's counts describe the Side 1 half, one entry per part, adding up to ${need} (or give whole-picture counts, each even, adding up to ${count}).`);
  }
  const base = buildShape(project, { ...spec, mirror: false, ...(halves ? { rankCounts: halves } : {}) }, halves ? halves.reduce((a, b) => a + b, 0) : Math.ceil(count / 2), label);
  const flip = (p: Point): Point => ({ x: 2 * axis - p.x, y: p.y });
  // A half that ends on the 50 with an even count would put two dots on the axis: pull it back half an interval so the pair straddles it.
  for (const part of base.parts) {
    const even = rc ? rc[part.rank ?? 0] % 2 === 0 : count % 2 === 0;
    if (even && part.live && part.liveSlots && part.slots.length > 1) pullBackFromAxis(project, base, part, axis);
  }
  // An odd count (per rank, when ranks have their own counts) keeps the base dot nearest the axis unmirrored.
  const nearest = (slots: number[]) => slots.reduce((b, i) => Math.abs(base.points[i].x - axis) < Math.abs(base.points[b].x - axis) ? i : b, slots[0]);
  const kept = new Set<number>(rc ? base.parts.filter(part => part.rank !== undefined && rc[part.rank] % 2 === 1 && part.slots.length).map(part => nearest(part.slots)) : count % 2 ? [nearest(base.points.map((_, i) => i))] : []);
  const keep = kept.size ? [...kept][0] : -1;
  const mirroredSlots = base.points.map((_, i) => i).filter(i => !kept.has(i));
  const points = [...base.points, ...mirroredSlots.map(i => flip(base.points[i]))];
  const index = new Map(mirroredSlots.map((i, k) => [i, base.points.length + k]));
  const parts: ShapePart[] = [...base.parts];
  for (const part of base.parts) {
    const slots = part.slots.filter(i => index.has(i)).map(i => index.get(i)!);
    if (!slots.length) continue;
    const name = `${part.name} (mirror)`;
    const live = part.live, sourceSlots = part.slots.filter(i => index.has(i));
    // Scatter parts mirror as plain dots: their stored points are already flipped above.
    if (!live || live.scatter || sourceSlots.length !== part.slots.length) { parts.push({ name, slots, rank: part.rank, reason: part.reason ?? (live?.scatter ? 'mirrored scatter dots' : 'mirrored dots') }); continue; }
    let next: LiveSpec | undefined, map: number[] | undefined;
    const o = live.options;
    if (live.kind === 'line') { next = { ...live, options: { ...o, center: flip(o.center), rotation: 180 - o.rotation }, points: generateFormation('line', live.slotCount, { ...o, center: flip(o.center), rotation: 180 - o.rotation }) }; map = part.liveSlots; }
    else if (live.kind === 'block') { const opts2 = { ...o, center: flip(o.center), rotation: -o.rotation }; next = { ...live, options: opts2, points: generateFormation('block', live.slotCount, opts2) }; map = part.liveSlots!.map(s => { const c = o.columns, row = Math.floor(s / c), col = s % c; return row * c + (c - 1 - col); }); }
    else if (live.kind === 'circle') { const opts2 = { ...o, center: flip(o.center), rotation: -o.rotation }; next = { ...live, options: opts2, points: generateFormation('circle', live.slotCount, opts2) }; map = part.liveSlots!.map(s => (live.slotCount - s) % live.slotCount); }
    else if (live.bezier) { const bezier = { anchors: live.bezier.anchors.map(a => ({ ...a, point: flip(a.point), incoming: flip(a.incoming), outgoing: flip(a.outgoing) })) }; next = { ...live, bezier, options: { ...o, center: flip(o.center) }, points: bezierFormationPoints(bezier, live.slotCount) }; map = part.liveSlots; }
    if (!next || !map) { parts.push({ name, slots, rank: part.rank, reason: 'mirrored dots' }); continue; }
    // Mirrored dots must come from the mirrored formation exactly.
    slots.forEach((slot, k) => { points[slot] = next!.points[map![k]]; });
    parts.push({ name, slots, rank: part.rank, live: next, liveSlots: map });
  }
  return { points, closed: false, parts, mirrored: true, description: `${base.description}, mirrored across the 50${keep >= 0 ? ` (${kept.size > 1 ? 'odd ranks keep their' : 'the odd member stays on the'} near-axis dot)` : ''}` };
}

/** Problems with a candidate set of dots: off the field, or closer than the spacing rule. */
/** The same shape moved by d: stored points, centres and Bézier anchors shift; scatter parts drop their live form. */
export function translateShape(shape: ShapeResult, d: Point): ShapeResult {
  const t = (p: Point) => ({ x: p.x + d.x, y: p.y + d.y });
  return { ...shape, points: shape.points.map(t), parts: shape.parts.map(part => {
    if (!part.live) return part;
    if (part.live.scatter) { const { live: _l, liveSlots: _s, ...rest } = part; return { ...rest, reason: 'scatter moved to fit step size; stored as dots' }; }
    const live = part.live;
    return { ...part, live: { ...live, options: { ...live.options, center: t(live.options.center) }, points: live.points.map(t), ...(live.bezier ? { bezier: { anchors: live.bezier.anchors.map(a => ({ ...a, point: t(a.point), incoming: t(a.incoming), outgoing: t(a.outgoing) })) } } : {}) } };
  }) };
}

export function shapeProblems(project: Project, points: Point[]): string[] {
  const out: string[] = [];
  const off = points.filter(p => p.x < -1e-6 || p.y < -1e-6 || p.x > project.field.width + 1e-6 || p.y > project.field.height + 1e-6);
  if (off.length) {
    const c = centroid(off);
    out.push(`${off.length} dot(s) fall off the field near (${fmt(c.x)}, ${fmt(c.y)}) yd. Move the shape's center or shrink it.`);
  }
  return out;
}
export const inScatter = scatterContains;
