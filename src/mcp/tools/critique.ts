// A design critic: measures each picture (footprint, depth, symmetry, section blocks, motion) and the show's arc across them.
import { isCustomSurface } from '../../surfaces';
import { setStartCount } from '../../domain';
import { tempoAt } from '../../tempo';
import { centroid, dist, dist2 } from '../../authoring/geometry';
import { S } from '../schema';
import { type Tool } from '../server';
import { members, measureOf, sessionOf, type Context } from '../context';
import { sectionKind } from '../cast';
import { Canvas, encodePng, hex, type RGB } from '../render/raster';
import { pulseAt } from '../metrics';
import { guardForms, guardRole, inVoiceOrder, median, profileFor } from './lint';
import type { LintProfile } from '../profiles';
import type { Point, Project } from '../../types';

/** Convex hull area by the monotone chain. */
function hullArea(points: Point[]): number {
  const pts = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  if (pts.length < 3) return 0;
  const cross = (o: Point, a: Point, b: Point) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: Point[] = [], upper: Point[] = [];
  for (const p of pts) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop(); lower.push(p); }
  for (const p of [...pts].reverse()) { while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop(); upper.push(p); }
  const hull = [...lower.slice(0, -1), ...upper.slice(0, -1)];
  let area = 0; for (let i = 0; i < hull.length; i++) { const a = hull[i], b = hull[(i + 1) % hull.length]; area += a.x * b.y - b.x * a.y; }
  return Math.abs(area) / 2;
}

export interface SetMetrics {
  set: number; name: string; measure?: number; tempo: number; counts?: number;
  footprint: number; width: number; depth: number; frontness: number; symmetry: number; cohesion?: number;
  motion?: number; batteryGap?: number; phaseLimit?: number; guardFromWinds?: number; guard?: 'feature' | 'frame' | 'other'; batteryX?: number; batteryOffCentre?: number; batteryForward?: boolean; bassOrder?: boolean; centreX: number; forms: string[];
}

export function measureShow(project: Project, fixed: ReadonlySet<string>, profile?: LintProfile): SetMetrics[] {
  const marching = project.performers.filter(p => !fixed.has(p.id));
  const kindOf = new Map(project.performers.map(p => [p.id, sectionKind(project.sections.find(s => s.id === p.sectionId)!)]));
  const winds = marching.filter(p => kindOf.get(p.id) === 'brass' || kindOf.get(p.id) === 'woodwind');
  const battery = marching.filter(p => kindOf.get(p.id) === 'battery'), guard = marching.filter(p => kindOf.get(p.id) === 'guard');
  const axis = project.field.width / 2, H = project.field.height, floor = isCustomSurface(project.field);
  return project.sets.map((set, i) => {
    // The body (winds and battery) carries the picture; the guard frames it and is measured separately.
    const body = winds.length + battery.length >= 4 ? [...winds, ...battery] : marching, pos = set.positions, pts = body.map(p => pos[p.id]);
    // Percussion-only shows (indoor): the battery is the body, and its sections stand for the wind sections below.
    const voices = winds.length >= 4 ? winds : battery;
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y), c = centroid(pts);
    // Depth is measured over the playable depth: on a floor with the front ensemble on it, up to the pit's back row.
    const pitYs = floor ? project.performers.filter(p => fixed.has(p.id) && pos[p.id]).map(p => pos[p.id].y) : [], deep = pitYs.length && Math.min(...pitYs) < H ? Math.min(...pitYs) : H;
    // Symmetry: share of members with someone standing on their mirror image across the 50 (within a yard).
    const mirrored = pts.filter(p => pts.some(q => dist2(q, { x: 2 * axis - p.x, y: p.y }) < 1)).length / Math.max(1, pts.length);
    const sections = project.sections.filter(sec => voices.filter(p => p.sectionId === sec.id).length >= (voices === winds ? 4 : 2));
    let cohesion: number | undefined;
    if (sections.length >= 2) {
      const pool = [...winds, ...battery], counted = voices.filter(p => sections.some(sec => sec.id === p.sectionId));
      cohesion = counted.filter(p => { let best = '', bd = Infinity; for (const q of pool) { if (q.id === p.id) continue; const d = dist2(pos[p.id], pos[q.id]); if (d < bd) { bd = d; best = q.sectionId; } } return best === p.sectionId; }).length / Math.max(1, counted.length);
    }
    const move = i ? project.moves[i - 1] : undefined;
    const motion = move ? marching.reduce((a, p) => a + dist(project.sets[i - 1].positions[p.id], pos[p.id]), 0) / marching.length / move.counts : undefined;
    const m = measureOf(project, setStartCount(project, i)), at = setStartCount(project, i), steps = tempoAt(project, at) / pulseAt(project, at);
    // Front-to-back gap the time has to cross, battery to winds: the same pairs drill_lint's phasing rule checks.
    const gap = battery.length >= 3 && winds.length >= 4 ? Math.abs(median(battery.map(p => pos[p.id].y)) - median(winds.map(p => pos[p.id].y))) : undefined;
    const phaseLimit = (profile?.phasing?.bands ?? [[120, 16], [160, 13], [400, 11]]).find(([max]) => steps <= max)?.[1];
    const basses = battery.filter(p => /bass/i.test(project.sections.find(s => s.id === p.sectionId)?.name ?? '')).sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
    return {
      set: i + 1, name: set.name, ...(m ? { measure: m.measure } : {}), tempo: Math.round(steps), ...(move ? { counts: move.counts } : {}), centreX: Math.round(c.x * 10) / 10,
      footprint: Math.round(hullArea(pts)), width: Math.round((Math.max(...xs) - Math.min(...xs)) * 10) / 10, depth: Math.round((Math.max(...ys) - Math.min(...ys)) * 10) / 10,
      frontness: Math.round(Math.min(1, c.y / deep) * 100) / 100, symmetry: Math.round(mirrored * 100) / 100, ...(cohesion === undefined ? {} : { cohesion: Math.round(cohesion * 100) / 100 }),
      ...(motion === undefined ? {} : { motion: Math.round(motion * 1000) / 1000 }),
      ...(gap !== undefined ? { batteryGap: Math.round(gap * 10) / 10, ...(phaseLimit ? { phaseLimit } : {}) } : {}),
      ...(guard.length >= 2 && winds.length >= 4 ? { guardFromWinds: Math.round(dist(centroid(guard.map(p => pos[p.id])), centroid(winds.map(p => pos[p.id]))) * 10) / 10 } : {}),
      ...(guard.length >= 4 && body.length >= 4 ? { guard: guardRole(pos, guard.map(p => p.id), (winds.length >= 4 ? winds : battery).map(p => p.id), axis, id => project.performers.find(x => x.id === id)!.sectionId, guardForms(set, new Set(guard.map(p => p.id)))) } : {}),
      ...(battery.length >= 3 ? { batteryX: Math.round(centroid(battery.map(p => pos[p.id])).x * 10) / 10, batteryOffCentre: Math.round(Math.abs(centroid(battery.map(p => pos[p.id])).x - axis) / Math.min(1, project.field.width / 100) * 10) / 10, ...(winds.length >= 4 ? { batteryForward: median(battery.map(p => pos[p.id].y)) > median(winds.map(p => pos[p.id].y)) + 1 } : {}) } : {}),
      ...(basses.length >= 3 ? { bassOrder: inVoiceOrder(basses.map(p => pos[p.id])) } : {}),
      forms: formKinds(set, body.map(p => p.id), id => project.performers.find(x => x.id === id)!.sectionId, axis),
    };
  });
}

/**
 * The vocabulary a set uses, read from its live formations: lines meeting at an angle are a wedge, a two-anchor curve
 * that bows off its chord is an arc, and a body mostly outside any live form is free (text or points).
 */
/**
 * What a group of free dots reads as, by geometry: a line, an arc, a ring, two lines meeting at an angle, a zig-zag (a
 * jagged trace), a curve, a block or a scatter. Dots placed as points or letters leave no live form to read.
 */
export function readDots(pts: Point[]): string | undefined {
  const n = pts.length; if (n < 3) return undefined;
  const c = centroid(pts);
  let sxx = 0, syy = 0, sxy = 0; for (const q of pts) { const dx = q.x - c.x, dy = q.y - c.y; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
  const a = Math.atan2(2 * sxy, sxx - syy) / 2, u = { x: Math.cos(a), y: Math.sin(a) };
  const along = pts.map(q => (q.x - c.x) * u.x + (q.y - c.y) * u.y), across = pts.map(q => (q.y - c.y) * u.x - (q.x - c.x) * u.y);
  const length = Math.max(...along) - Math.min(...along); if (length < 1) return undefined;
  const tol = Math.max(.3, .04 * length);
  if (Math.max(...across.map(Math.abs)) <= tol) return 'line';
  // A circle through the dots (least squares on x² + y² + Dx + Ey + F = 0): an arc, or a ring when the dots go round it evenly.
  if (n >= 4) {
    let s11 = 0, s12 = 0, s13 = 0, s22 = 0, s23 = 0, s33 = 0, b1 = 0, b2 = 0, b3 = 0;
    for (const q of pts) { const x = q.x - c.x, y = q.y - c.y, z = -(x * x + y * y); s11 += x * x; s12 += x * y; s13 += x; s22 += y * y; s23 += y; s33 += 1; b1 += x * z; b2 += y * z; b3 += z; }
    const det = (m: number[][]) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
    const M = [[s11, s12, s13], [s12, s22, s23], [s13, s23, s33]], d = det(M);
    if (Math.abs(d) > 1e-9) {
      const col = (k: number, v: number[]) => M.map((row, i) => row.map((x, j) => j === k ? v[i] : x));
      const D = det(col(0, [b1, b2, b3])) / d, E = det(col(1, [b1, b2, b3])) / d, F = det(col(2, [b1, b2, b3])) / d;
      const o = { x: c.x - D / 2, y: c.y - E / 2 }, r2 = D * D / 4 + E * E / 4 - F;
      if (r2 > 0) {
        const r = Math.sqrt(r2), off = Math.sqrt(pts.reduce((t, q) => t + (dist(q, o) - r) ** 2, 0) / n);
        if (off <= Math.max(.25, .06 * r) && r < 4 * length) {
          const angles = pts.map(q => Math.atan2(q.y - o.y, q.x - o.x)).sort((x, y) => x - y);
          const gaps = angles.map((x, i) => (i ? x - angles[i - 1] : x + 2 * Math.PI - angles[n - 1])), widest = Math.max(...gaps);
          if (widest <= 1.6 * 2 * Math.PI / n) return 'ring';
          if (2 * Math.PI - widest >= 35 * Math.PI / 180) return 'arc';
        }
      }
    }
  }
  // A thin set (along a curve each dot has two close neighbours, the third much farther) reads as two straight runs at an
  // angle, a trace that turns back and forth along its axis, or a curve; an area of dots as a block (even spacing) or a scatter.
  const nearest = pts.map((q, i) => pts.filter((_, j) => j !== i).map(w => dist(q, w)).sort((x, y) => x - y));
  const median = (v: number[]) => [...v].sort((x, y) => x - y)[Math.floor(v.length / 2)];
  const spreadRatio = Math.sqrt(Math.max(0, (sxx + syy) / 2 - Math.sqrt(((sxx - syy) / 2) ** 2 + sxy * sxy)) / Math.max(1e-9, (sxx + syy) / 2 + Math.sqrt(((sxx - syy) / 2) ** 2 + sxy * sxy)));
  const thin = n < 5 || spreadRatio < .25 || median(nearest.map(d => d[2] / Math.max(1e-6, d[1]))) >= 1.4;
  if (!thin) {
    const nn = nearest.map(d => d[0]), mean = nn.reduce((x, y) => x + y, 0) / n, sd = Math.sqrt(nn.reduce((x, y) => x + (y - mean) ** 2, 0) / n);
    return sd / mean < .15 ? 'block' : 'scatter';
  }
  const seq = pts.map((_, i) => i).sort((i, j) => along[i] - along[j]).map(i => ({ t: along[i], d: across[i] }));
  // Along the axis the dots must follow on from each other (a curve that doubles back is read as a curve).
  const next = seq.slice(1).reduce((t, q, i) => t + Math.hypot(q.t - seq[i].t, q.d - seq[i].d), 0) / (n - 1);
  if (next > 1.4 * nearest.reduce((t, d) => t + d[0], 0) / n) return 'curve';
  const straight = (part: { t: number; d: number }[]) => {
    const m = part.length, mt = part.reduce((x, q) => x + q.t, 0) / m, md = part.reduce((x, q) => x + q.d, 0) / m;
    const stt = part.reduce((x, q) => x + (q.t - mt) ** 2, 0), std = part.reduce((x, q) => x + (q.t - mt) * (q.d - md), 0), k = stt > 1e-9 ? std / stt : 0;
    return { slope: k, worst: Math.max(...part.map(q => Math.abs(q.d - md - k * (q.t - mt)))) };
  };
  for (let k = 3; k <= n - 2; k++) {
    const l = straight(seq.slice(0, k)), rr = straight(seq.slice(k - 1));
    if (l.worst <= tol && rr.worst <= tol && Math.abs(Math.atan(l.slope) - Math.atan(rr.slope)) > 20 * Math.PI / 180) return 'wedge/angle';
  }
  let turns = 0, dir = 0;
  for (let i = 1; i < seq.length; i++) { const step = seq[i].d - seq[i - 1].d; if (Math.abs(step) <= tol / 2) continue; const sgn = Math.sign(step); if (dir && sgn !== dir) turns++; dir = sgn; }
  return turns >= 2 ? 'zig-zag' : 'curve';
}
function formKinds(set: Project['sets'][number], body: string[], sectionOf: (id: string) => string, axis: number): string[] {
  const live = set.liveFormations ?? [], out = new Set<string>(), groups = new Map<string, typeof live>();
  for (const f of live) { const base = f.name.replace(/\s+\d+$/, ''); groups.set(base, [...(groups.get(base) ?? []), f]); }
  for (const forms of groups.values()) for (const f of forms) {
    if (f.scatter) { out.add('scatter'); continue; }
    if (f.kind === 'line') {
      const angles = forms.filter(g => g.kind === 'line').map(g => ((g.options.rotation % 180) + 180) % 180);
      out.add(angles.some(a => angles.some(b => Math.min(Math.abs(a - b), 180 - Math.abs(a - b)) > 20)) ? 'wedge/angle' : 'line');
    } else if (f.kind === 'curve' && f.bezier?.anchors.length === 2) {
      const [a, b] = f.bezier.anchors, chord = dist(a.point, b.point) || 1;
      const off = (q: { x: number; y: number }) => Math.abs((b.point.x - a.point.x) * (q.y - a.point.y) - (b.point.y - a.point.y) * (q.x - a.point.x)) / chord;
      out.add(Math.max(off(a.outgoing), off(b.incoming)) > .1 * chord ? 'arc' : 'line');
    } else out.add(f.kind);
  }
  // Dots outside live forms (points, letters, nudged dots) are read section by section from where they stand; the plain
  // half of a mirrored scatter (each dot the mirror image of a live scatter's dot) is that scatter.
  const inForms = new Set(live.flatMap(f => f.members.map(m => m.performerId)));
  const scattered = live.filter(f => f.scatter).flatMap(f => f.members.map(m => set.positions[m.performerId]).filter(Boolean));
  const mirrorOfScatter = (q: Point) => scattered.some(w => Math.abs(w.x - (2 * axis - q.x)) < .5 && Math.abs(w.y - q.y) < .5);
  let free = body.filter(id => !inForms.has(id) && set.positions[id]);
  if (scattered.length && free.some(id => mirrorOfScatter(set.positions[id]))) { out.add('scatter'); free = free.filter(id => !mirrorOfScatter(set.positions[id])); }
  const bySection = new Map<string, string[]>(); for (const id of free) bySection.set(sectionOf(id), [...(bySection.get(sectionOf(id)) ?? []), id]);
  let unread = 0;
  for (const ids of bySection.values()) { const kind = readDots(ids.map(id => set.positions[id])); if (kind) out.add(kind); else unread += ids.length; }
  if (body.length && unread >= .3 * body.length) out.add('free (text or points)');
  return [...out];
}

/** Observations about the arc: contrast, depth, symmetry, motion, climax and variety. */
/** scale: the floor's width against a football field (clamped to .4–1), so an indoor floor's motion is judged at its own size. */
export function critique(metrics: SetMetrics[], climax?: number, centre = 'the 50', scale = 1): string[] {
  const notes: string[] = [], n = metrics.length;
  if (n < 3) return ['Too few sets to judge an arc.'];
  const areas = metrics.map(m => Math.max(1, m.footprint));
  const contrasts = metrics.slice(1).map((m, k) => ({ set: m.set, ratio: areas[k + 1] / areas[k] })).filter(x => x.ratio > 1.8 || x.ratio < 1 / 1.8);
  const spread = Math.max(...areas) / Math.min(...areas);
  notes.push(`Density: footprints run from ${Math.min(...areas)} to ${Math.max(...areas)} sq yd (×${Math.round(spread * 10) / 10}); ${contrasts.length} strong contrast(s) between neighbouring sets${contrasts.length ? ` (into ${contrasts.slice(0, 6).map(x => `Set ${x.set} ${x.ratio > 1 ? 'opens' : 'closes'} ×${Math.round((x.ratio > 1 ? x.ratio : 1 / x.ratio) * 10) / 10}`).join(', ')})` : ''}. ${spread < 2.5 && !contrasts.length ? 'Little contrast: alternate tight and expansive pictures.' : ''}`.trim());
  const front = metrics.filter(m => m.frontness > .62).length, back = metrics.filter(m => m.frontness < .4).length;
  notes.push(`Depth: the ensemble's centre sits forward in ${front}, mid-field in ${n - front - back} and back in ${back} of ${n} sets (front-to-back centre ranges ${Math.round(Math.min(...metrics.map(m => m.frontness)) * 100)}–${Math.round(Math.max(...metrics.map(m => m.frontness)) * 100)}% of the field).${back === 0 ? ' The backfield is never used for depth or a reveal.' : ''}${front === 0 ? ' Nothing comes forward for impact.' : ''}`);
  const sym = metrics.filter(m => m.symmetry >= .85).length;
  notes.push(`Symmetry: ${sym} of ${n} sets are mirror-symmetric across ${centre}${sym === n ? '; consider an asymmetric moment for contrast' : sym === 0 ? '; impacts usually read best symmetric' : ''}.`);
  const moving = metrics.filter(m => m.motion !== undefined);
  if (moving.length) {
    const calm = moving.filter(m => m.motion! < .15 * scale).map(m => m.set);
    notes.push(`Motion: mean travel ${Math.round(moving.reduce((a, m) => a + m.motion!, 0) / moving.length * 100) / 100} yd per count per performer${calm.length ? `; nearly still into sets ${calm.slice(0, 12).join(', ')}` : ''}.`);
  }
  const wide = metrics.reduce((b, m) => m.width * (.5 + m.frontness) > b.width * (.5 + b.frontness) ? m : b);
  const at = Math.round((wide.set - 1) / Math.max(1, n - 1) * 100);
  notes.push(`Biggest picture: Set ${wide.set}${wide.name && wide.name !== String(wide.set) ? ` (${wide.name})` : ''}, ${wide.width} yd wide at ${Math.round(wide.frontness * 100)}% depth, ${at}% through the show${climax ? climax === wide.set ? ', on the declared climax' : `; the declared climax is Set ${climax}` : at < 60 ? '; the largest picture usually belongs near the musical climax, late in the show' : ''}.`);
  const kinds = new Set(metrics.flatMap(m => m.forms));
  notes.push(`Vocabulary: ${kinds.size ? [...kinds].join(', ') : 'no live forms'} across ${n} sets (read from the live forms, and from where the dots stand for points and letters: lines meeting at an angle count as wedge/angle, bowed curves as arc, jagged traces as zig-zag).`);
  const mixed = metrics.filter(m => m.cohesion !== undefined && m.cohesion < .35).map(m => m.set);
  if (mixed.length) notes.push(`Sections mixed together in sets ${mixed.slice(0, 15).join(', ')}${mixed.length > 15 ? '…' : ''}.`);
  const far = metrics.filter(m => m.batteryGap !== undefined && m.phaseLimit !== undefined && m.batteryGap > m.phaseLimit).map(m => m.set);
  if (far.length) notes.push(`Battery far from the winds (front to back) for the tempo in sets ${far.slice(0, 15).join(', ')}${far.length > 15 ? '…' : ''} (the same phasing bands drill_lint uses, in steps per minute).`);
  const withBattery = metrics.filter(m => m.batteryX !== undefined);
  if (withBattery.length >= 3) {
    const centred = withBattery.filter(m => m.batteryOffCentre! < 4).length, withWinds = withBattery.filter(m => m.batteryForward !== undefined), forward = withWinds.filter(m => m.batteryForward).length, order = withBattery.filter(m => m.bassOrder === false).map(m => m.set);
    notes.push(`Percussion: the battery's centre is ${centre === 'the 50' ? 'within 4 yd of the 50' : `near ${centre} (within 4% of the floor's width)`} in ${centred} of ${withBattery.length} sets${withWinds.length ? ` and in front of the winds in ${forward}` : ''}${order.length ? `; bass drums out of voice order in sets ${order.slice(0, 12).join(', ')}` : ''}.`);
  }
  const roles = metrics.filter(m => m.guard);
  if (roles.length) notes.push(`Guard: featured (in front of the band or inside it) in ${roles.filter(m => m.guard === 'feature').length}, framing in ${roles.filter(m => m.guard === 'frame').length} of ${roles.length} sets.`);
  return notes;
}

/** Concrete design alternatives for what the measurements show: which set to change, where to put whom. */
export function proposals(metrics: SetMetrics[], project: Project, climax?: number): string[] {
  const out: string[] = [], n = metrics.length, H = project.field.height, axis = project.field.width / 2;
  if (n < 4) return out;
  const floor = isCustomSurface(project.field);
  const yard = (x: number) => {
    if (floor) { const d = Math.round(Math.abs(x - axis)); return d === 0 ? 'the centre line' : `${d} yd Side ${x < axis ? 1 : 2} of centre`; }
    const d = Math.round(Math.abs(x - axis) / 5) * 5; return d === 0 ? 'the 50' : `the Side ${x < axis ? 1 : 2} ${50 - d}`;
  };
  // Longest run of symmetric sets.
  let run = { from: 0, to: -1 };
  for (let i = 0; i < n;) { let j = i; while (j < n && metrics[j].symmetry >= .85) j++; if (j - i > run.to - run.from + 1) run = { from: i, to: j - 1 }; i = j + 1; }
  if (run.to - run.from + 1 >= 4) {
    const mid = metrics[Math.floor((run.from + run.to) / 2)];
    out.push(`Sets ${metrics[run.from].set}–${metrics[run.to].set} are all mirror-symmetric. Break the run at Set ${mid.set}: put the winds' centre near ${yard(axis - 10)} (an asymmetric shape, or the current one moved 10 yd with move_transform translate) and counterweight with the guard or battery near ${yard(axis + 14)}; come back to symmetry for the next impact.`);
  }
  // Depth.
  const back = metrics.filter(m => m.frontness < .4).length;
  if (!back) {
    const quiet = [...metrics.slice(1, Math.max(2, Math.floor(n * .7)))].sort((a, b) => a.footprint - b.footprint)[0];
    out.push(`The backfield is never used. Stage Set ${quiet.set}${quiet.name ? ` (${quiet.name})` : ''} with the body's centre behind the back hash (about ${Math.round(H * .3)} yd from the back sideline), small and dense, then push forward into Set ${quiet.set + 1} so the arrival reads as a surge.`);
  }
  // Climax.
  const wide = metrics.reduce((b, m) => m.width * (.5 + m.frontness) > b.width * (.5 + b.frontness) ? m : b), target = climax ?? metrics[Math.round(n * .8) - 1]?.set;
  const early = (wide.set - 1) / Math.max(1, n - 1) < .6;
  if (target && wide.set !== target && Math.abs(wide.set - target) > 1 && (climax || early)) out.push(`The widest, most forward picture is Set ${wide.set}; ${climax ? 'the climax is' : 'a climax usually lands near'} Set ${target}. Keep Set ${wide.set} narrower (or deeper) and save the full-width, forward picture for Set ${target}.`);
  // Guard.
  const roles = metrics.filter(m => m.guard);
  if (roles.length >= 4 && !roles.some(m => m.guard === 'feature')) {
    const k = roles[Math.floor(roles.length * .45)];
    out.push(`The guard never features. In Set ${k.set}, bring it front and centre (between ${yard(axis - 8)} and ${yard(axis + 8)}, about ${Math.round(H * .7)} yd from the back sideline) with the winds opened behind it, or place it inside an opening of the form; phrase its equipment work to that passage.`);
  }
  // Battery.
  const bats = metrics.filter(m => m.batteryX !== undefined);
  // With winds only: in a percussion ensemble the battery is the picture, and symmetry and depth already speak for it.
  if (bats.length >= 4 && bats.some(m => m.batteryForward !== undefined) && bats.filter(m => m.batteryOffCentre! < 4).length >= .8 * bats.length) {
    const a = bats[Math.floor(bats.length * .3)], b = bats[Math.floor(bats.length * .6)];
    out.push(`The battery stays at ${yard(axis)}. Move it with the visual: in Set ${a.set} put it inside the brass form or near ${yard(axis + 12)}, and in Set ${b.set} bring it in front of the winds for a feature${bats.some(m => m.batteryForward) ? '' : ' (it is never in front of them now)'}.`);
  }
  // Vocabulary.
  const kinds = new Set(metrics.flatMap(m => m.forms));
  if (kinds.size <= 3) {
    const missing = ['scatter', 'wedge/angle', 'arc', 'free (text or points)'].filter(k => !kinds.has(k)).map(k => ({ scatter: 'a scatter that resolves into a line', 'wedge/angle': 'a ranked wedge', arc: 'an arc or spiral', 'free (text or points)': 'text or a free shape' } as Record<string, string>)[k]);
    out.push(`Only ${kinds.size || 'no'} form kind(s) (${[...kinds].join(', ') || 'none'}). Add contrast: ${missing.join(', ') || 'a new shape family'}.`);
  }
  return out;
}

/** A small line chart of the arc: footprint, depth and motion per set. */
function arcChart(metrics: SetMetrics[], title: string): Canvas {
  const W = 1000, H = 300, pad = 40, c = new Canvas(W, H, [248, 249, 247]);
  c.text(16, 8, title, 2, [20, 24, 28]);
  const series: { name: string; color: RGB; values: number[] }[] = [
    { name: 'footprint', color: hex('#2e7d32'), values: metrics.map(m => m.footprint) },
    { name: 'front-ness', color: hex('#1e63d6'), values: metrics.map(m => m.frontness) },
    { name: 'motion', color: hex('#d32f2f'), values: metrics.map(m => m.motion ?? 0) },
    { name: 'symmetry', color: hex('#8e44ad'), values: metrics.map(m => m.symmetry) },
  ];
  const X = (i: number) => pad + (W - 2 * pad) * (metrics.length > 1 ? i / (metrics.length - 1) : .5), top = 40, bottom = H - 40;
  c.line(pad, bottom, W - pad, bottom, 1, [120, 120, 120]);
  metrics.forEach((m, i) => { if (metrics.length <= 40 || i % 2 === 0) c.text(X(i), bottom + 6, String(m.set), 1, [90, 90, 90], 'center'); });
  series.forEach((s, k) => {
    const max = Math.max(1e-9, ...s.values), min = Math.min(0, ...s.values), Y = (v: number) => bottom - (bottom - top) * (v - min) / (max - min || 1);
    c.polyline(s.values.map((v, i) => [X(i), Y(v)] as [number, number]), 2, s.color, .9);
    s.values.forEach((v, i) => c.disc(X(i), Y(v), 2.5, s.color));
    c.disc(W - 190, 16 + k * 14, 4, s.color); c.text(W - 180, 12 + k * 14, s.name, 1, [20, 24, 28]);
  });
  return c;
}

export const critiqueTools: Tool<Context>[] = [
  {
    name: 'show_critique', title: 'Design critique',
    description: 'Measures every picture of the winds and battery (footprint area, width and depth, how far forward they stand, symmetry across the 50, whether wind sections stand in blocks, motion per count, battery-to-winds depth, guard distance from the winds, live form kinds) and comments on the arc: density contrasts, use of depth, symmetry, stillness, where the biggest picture falls against the climax, and vocabulary. image: true adds a chart of the arc.',
    inputSchema: S.obj({ session: S.str('Session ID.'), climax: { type: ['integer', 'string'], description: 'The set that should carry the climax, if you know it.' }, image: S.bool('Chart the arc (PNG).'), members: { description: 'Measure only these performers (default all marching).' } }, ['session']),
    annotations: { readOnlyHint: true },
    run(args, ctx) {
      const s = sessionOf(ctx, args), p = s.project;
      const only = args.members === undefined ? undefined : new Set(members(s, args.members).map(x => x.id));
      const fixed = new Set([...s.fixed, ...(only ? p.performers.filter(x => !only.has(x.id)).map(x => x.id) : [])]);
      const metrics = measureShow(p, fixed, profileFor(s, p)), climax = args.climax === undefined ? undefined : Number(String(args.climax).replace(/\D+/g, '')) || undefined;
      const notes = critique(metrics, climax, isCustomSurface(p.field) ? 'the centre line' : 'the 50', Math.max(.4, Math.min(1, p.field.width / 100))), ideas = proposals(metrics, p, climax);
      const images = args.image ? [{ data: Buffer.from(encodePng(arcChart(metrics, `${p.title} · arc`))).toString('base64'), mimeType: 'image/png' }] : undefined;
      return { summary: [...notes, ...(ideas.length ? ['Proposals:', ...ideas.map(x => `- ${x}`)] : [])].join('\n'), data: { notes, proposals: ideas, sets: metrics }, images };
    },
  },
];
