// A design critic: measures each picture (footprint, depth, symmetry, section blocks, motion) and the show's arc across them.
import { setStartCount } from '../../domain';
import { tempoAt } from '../../tempo';
import { centroid, dist, dist2 } from '../../authoring/geometry';
import { S } from '../schema';
import { type Tool } from '../server';
import { members, measureOf, sessionOf, type Context } from '../context';
import { sectionKind } from '../cast';
import { Canvas, encodePng, hex, type RGB } from '../render/raster';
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
  motion?: number; batteryGap?: number; guardFromWinds?: number; forms: string[];
}

export function measureShow(project: Project, fixed: ReadonlySet<string>): SetMetrics[] {
  const marching = project.performers.filter(p => !fixed.has(p.id));
  const kindOf = new Map(project.performers.map(p => [p.id, sectionKind(project.sections.find(s => s.id === p.sectionId)!)]));
  const winds = marching.filter(p => kindOf.get(p.id) === 'brass' || kindOf.get(p.id) === 'woodwind');
  const battery = marching.filter(p => kindOf.get(p.id) === 'battery'), guard = marching.filter(p => kindOf.get(p.id) === 'guard');
  const axis = project.field.width / 2, H = project.field.height;
  return project.sets.map((set, i) => {
    // The body (winds and battery) carries the picture; the guard frames it and is measured separately.
    const body = winds.length + battery.length >= 4 ? [...winds, ...battery] : marching, pos = set.positions, pts = body.map(p => pos[p.id]);
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y), c = centroid(pts);
    // Symmetry: share of members with someone standing on their mirror image across the 50 (within a yard).
    const mirrored = pts.filter(p => pts.some(q => dist2(q, { x: 2 * axis - p.x, y: p.y }) < 1)).length / Math.max(1, pts.length);
    const sections = project.sections.filter(sec => winds.filter(p => p.sectionId === sec.id).length >= 4);
    let cohesion: number | undefined;
    if (sections.length >= 2) {
      const pool = [...winds, ...battery], counted = winds.filter(p => sections.some(sec => sec.id === p.sectionId));
      cohesion = counted.filter(p => { let best = '', bd = Infinity; for (const q of pool) { if (q.id === p.id) continue; const d = dist2(pos[p.id], pos[q.id]); if (d < bd) { bd = d; best = q.sectionId; } } return best === p.sectionId; }).length / Math.max(1, counted.length);
    }
    const move = i ? project.moves[i - 1] : undefined;
    const motion = move ? marching.reduce((a, p) => a + dist(project.sets[i - 1].positions[p.id], pos[p.id]), 0) / marching.length / move.counts : undefined;
    const median = (v: number[]) => { const a = [...v].sort((x, y) => x - y); return a[Math.floor(a.length / 2)]; };
    const m = measureOf(project, setStartCount(project, i));
    return {
      set: i + 1, name: set.name, ...(m ? { measure: m.measure } : {}), tempo: Math.round(tempoAt(project, setStartCount(project, i))), ...(move ? { counts: move.counts } : {}),
      footprint: Math.round(hullArea(pts)), width: Math.round((Math.max(...xs) - Math.min(...xs)) * 10) / 10, depth: Math.round((Math.max(...ys) - Math.min(...ys)) * 10) / 10,
      frontness: Math.round(c.y / H * 100) / 100, symmetry: Math.round(mirrored * 100) / 100, ...(cohesion === undefined ? {} : { cohesion: Math.round(cohesion * 100) / 100 }),
      ...(motion === undefined ? {} : { motion: Math.round(motion * 1000) / 1000 }),
      ...(battery.length >= 3 && winds.length >= 4 ? { batteryGap: Math.round(Math.abs(median(battery.map(p => pos[p.id].y)) - median(winds.map(p => pos[p.id].y))) * 10) / 10 } : {}),
      ...(guard.length >= 2 && winds.length >= 4 ? { guardFromWinds: Math.round(dist(centroid(guard.map(p => pos[p.id])), centroid(winds.map(p => pos[p.id]))) * 10) / 10 } : {}),
      forms: (set.liveFormations ?? []).map(f => f.scatter ? 'scatter' : f.kind),
    };
  });
}

/** Observations about the arc: contrast, depth, symmetry, motion, climax and variety. */
export function critique(metrics: SetMetrics[], climax?: number): string[] {
  const notes: string[] = [], n = metrics.length;
  if (n < 3) return ['Too few sets to judge an arc.'];
  const areas = metrics.map(m => Math.max(1, m.footprint));
  const contrasts = metrics.slice(1).map((m, k) => ({ set: m.set, ratio: areas[k + 1] / areas[k] })).filter(x => x.ratio > 1.8 || x.ratio < 1 / 1.8);
  const spread = Math.max(...areas) / Math.min(...areas);
  notes.push(`Density: footprints run from ${Math.min(...areas)} to ${Math.max(...areas)} sq yd (×${Math.round(spread * 10) / 10}); ${contrasts.length} strong contrast(s) between neighbouring sets${contrasts.length ? ` (into ${contrasts.slice(0, 6).map(x => `Set ${x.set} ${x.ratio > 1 ? 'opens' : 'closes'} ×${Math.round((x.ratio > 1 ? x.ratio : 1 / x.ratio) * 10) / 10}`).join(', ')})` : ''}. ${spread < 2.5 ? 'Little contrast: alternate tight and expansive pictures.' : ''}`.trim());
  const front = metrics.filter(m => m.frontness > .62).length, back = metrics.filter(m => m.frontness < .4).length;
  notes.push(`Depth: the ensemble's centre sits forward in ${front}, mid-field in ${n - front - back} and back in ${back} of ${n} sets (front-to-back centre ranges ${Math.round(Math.min(...metrics.map(m => m.frontness)) * 100)}–${Math.round(Math.max(...metrics.map(m => m.frontness)) * 100)}% of the field).${back === 0 ? ' The backfield is never used for depth or a reveal.' : ''}${front === 0 ? ' Nothing comes forward for impact.' : ''}`);
  const sym = metrics.filter(m => m.symmetry >= .85).length;
  notes.push(`Symmetry: ${sym} of ${n} sets are mirror-symmetric across the 50${sym === n ? '; consider an asymmetric moment for contrast' : sym === 0 ? '; impacts usually read best symmetric' : ''}.`);
  const moving = metrics.filter(m => m.motion !== undefined);
  if (moving.length) {
    const calm = moving.filter(m => m.motion! < .15).map(m => m.set);
    notes.push(`Motion: mean travel ${Math.round(moving.reduce((a, m) => a + m.motion!, 0) / moving.length * 100) / 100} yd per count per performer${calm.length ? `; nearly still into sets ${calm.slice(0, 12).join(', ')}` : ''}.`);
  }
  const wide = metrics.reduce((b, m) => m.width * (.5 + m.frontness) > b.width * (.5 + b.frontness) ? m : b);
  const at = Math.round((wide.set - 1) / Math.max(1, n - 1) * 100);
  notes.push(`Biggest picture: Set ${wide.set}${wide.name && wide.name !== String(wide.set) ? ` (${wide.name})` : ''}, ${wide.width} yd wide at ${Math.round(wide.frontness * 100)}% depth, ${at}% through the show${climax ? climax === wide.set ? ', on the declared climax' : `; the declared climax is Set ${climax}` : at < 60 ? '; the largest picture usually belongs near the musical climax, late in the show' : ''}.`);
  const kinds = new Set(metrics.flatMap(m => m.forms));
  notes.push(`Vocabulary: ${kinds.size ? [...kinds].join(', ') : 'no live forms'} across ${n} sets.`);
  const mixed = metrics.filter(m => m.cohesion !== undefined && m.cohesion < .35).map(m => m.set);
  if (mixed.length) notes.push(`Sections mixed together in sets ${mixed.slice(0, 15).join(', ')}${mixed.length > 15 ? '…' : ''}.`);
  const far = metrics.filter(m => m.batteryGap !== undefined && m.batteryGap > (m.tempo >= 160 ? 11 : m.tempo >= 120 ? 13 : 16)).map(m => m.set);
  if (far.length) notes.push(`Battery far from the winds (front to back) for the tempo in sets ${far.slice(0, 15).join(', ')}${far.length > 15 ? '…' : ''}.`);
  return notes;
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
      const metrics = measureShow(p, fixed), climax = args.climax === undefined ? undefined : Number(String(args.climax).replace(/\D+/g, '')) || undefined;
      const notes = critique(metrics, climax);
      const images = args.image ? [{ data: Buffer.from(encodePng(arcChart(metrics, `${p.title} · arc`))).toString('base64'), mimeType: 'image/png' }] : undefined;
      return { summary: notes.join('\n'), data: { notes, sets: metrics }, images };
    },
  },
];
