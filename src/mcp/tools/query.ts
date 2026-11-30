// Spatial questions a writer asks while designing, answered at any count with the real paths and group movement.
import { sampleProject, setStartCount, totalCounts } from '../../domain';
import { dist, distanceToSegment, minPairDistance, pointInPolygon, intervalStats } from '../../authoring/geometry';
import { S } from '../schema';
import { ToolError, type Tool } from '../server';
import { members, sessionOf, type Context } from '../context';
import { describe, length, point, setIndex, steps, yardsOut, type PointInput } from '../resolve';
import { moveConflicts } from '../metrics';
import type { Point, Project } from '../../types';

const session = S.str('Session ID.');
const when = { set: { type: ['integer', 'string'], description: 'At a set’s arrival.' }, count: S.num('At a show count (mid-move counts use the real paths).') };
const memberSel = { description: 'Performers (default all).' };

function at(project: Project, args: Record<string, unknown>): { positions: Record<string, Point>; count: number; label: string } {
  if (args.count !== undefined) { const c = Math.max(0, Math.min(totalCounts(project), Number(args.count))); return { positions: sampleProject(project, c).positions, count: c, label: `count ${Math.round(c * 100) / 100}` }; }
  const i = args.set === undefined ? 0 : setIndex(project, args.set);
  return { positions: project.sets[i].positions, count: setStartCount(project, i), label: `Set ${i + 1}` };
}
type Region = { type: string; from?: PointInput; to?: PointInput; center?: PointInput; radius?: number | string; radiusX?: number | string; radiusY?: number | string; points?: PointInput[]; width?: number | string };
function regionTest(project: Project, r: Region): { inside: (q: Point) => boolean; distance: (q: Point) => number; text: string } {
  const pt = (v: PointInput | undefined, k: string) => { if (v === undefined) throw new ToolError(`region.${k} is required.`); return point(project, v, `region.${k}`); };
  switch (r.type) {
    case 'rectangle': { const a = pt(r.from, 'from'), b = pt(r.to, 'to'), x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y); return { inside: q => q.x >= x0 && q.x <= x1 && q.y >= y0 && q.y <= y1, distance: q => Math.hypot(Math.max(x0 - q.x, 0, q.x - x1), Math.max(y0 - q.y, 0, q.y - y1)), text: 'rectangle' }; }
    case 'circle': case 'ellipse': { const c = pt(r.center, 'center'), rx = length((r.radiusX ?? r.radius ?? 5) as never), ry = length((r.radiusY ?? r.radius ?? rx) as never); return { inside: q => ((q.x - c.x) / rx) ** 2 + ((q.y - c.y) / ry) ** 2 <= 1, distance: q => Math.max(0, Math.hypot((q.x - c.x) / rx, (q.y - c.y) / ry) - 1) * Math.min(rx, ry), text: 'ellipse' }; }
    case 'polygon': { const poly = (r.points ?? []).map((v, i) => pt(v, `points[${i}]`)); if (poly.length < 3) throw new ToolError('A polygon region needs 3+ points.'); return { inside: q => pointInPolygon(q, poly), distance: q => pointInPolygon(q, poly) ? 0 : Math.min(...poly.map((v, i) => distanceToSegment(q, v, poly[(i + 1) % poly.length]))), text: 'polygon' }; }
    case 'corridor': { const a = pt(r.from, 'from'), b = pt(r.to, 'to'), half = length((r.width ?? '8 steps') as never) / 2; return { inside: q => distanceToSegment(q, a, b) <= half, distance: q => Math.max(0, distanceToSegment(q, a, b) - half), text: `corridor ${Math.round(half * 2 * 100) / 100} yd wide` }; }
    case 'front-sideline': { const depth = length((r.width ?? 3) as never); return { inside: q => q.y >= project.field.height - depth, distance: q => Math.max(0, project.field.height - depth - q.y), text: `front ${depth} yd strip` }; }
    default: throw new ToolError('region.type must be rectangle, circle, ellipse, polygon, corridor (from, to, width) or front-sideline (width).');
  }
}

export const queryTools: Tool<Context>[] = [
  {
    name: 'query_positions', title: 'Positions', description: 'Where performers are at a set or any count: yards and drill coordinates ("Side 1: 2 steps inside the 35-yard line; 4 steps behind front hash"). Returns data.positions: [{label, x, y, drill}] in yards.',
    inputSchema: S.obj({ session, ...when, members: memberSel }, ['session']), annotations: { readOnlyHint: true },
    run(args, ctx) {
      const s = sessionOf(ctx, args), w = at(s.project, args), people = args.members === undefined ? s.project.performers : members(s, args.members, 'members', w.positions);
      return { summary: `${people.length} position(s) at ${w.label}.`, data: { at: w.label, count: w.count, positions: people.map(p => ({ label: p.label, ...yardsOut(w.positions[p.id]), drill: describe(s.project, w.positions[p.id]) })) } };
    },
  },
  {
    name: 'query_nearest', title: 'Nearest neighbours', description: 'The k performers nearest to one performer (or a point) at a set or count, with distances in yards and steps.',
    inputSchema: S.obj({ session, ...when, performer: S.str('Performer label.'), point: { description: 'Or a point.' }, k: S.int('Default 6.'), members: { description: 'Only consider these performers.' } }, ['session']), annotations: { readOnlyHint: true },
    run(args, ctx) {
      const s = sessionOf(ctx, args), w = at(s.project, args);
      let origin: Point, self: string | undefined;
      if (args.performer) { const who = members(s, args.performer); if (who.length !== 1) throw new ToolError('performer must name one performer.'); origin = w.positions[who[0].id]; self = who[0].id; }
      else if (args.point !== undefined) origin = point(s.project, args.point as PointInput);
      else throw new ToolError('Give performer or point.');
      const pool = args.members === undefined ? s.project.performers : members(s, args.members, 'members', w.positions);
      const near = pool.filter(p => p.id !== self).map(p => ({ label: p.label, yards: dist(w.positions[p.id], origin) })).sort((a, b) => a.yards - b.yards).slice(0, Number(args.k ?? 6));
      return { summary: `Nearest at ${w.label}: ${near.map(n => `${n.label} ${Math.round(n.yards * 100) / 100} yd`).join(', ')}.`, data: { at: w.label, nearest: near.map(n => ({ ...n, yards: Math.round(n.yards * 1000) / 1000, steps: steps(n.yards) })) } };
    },
  },
  {
    name: 'query_spacing', title: 'Spacing', description: 'Minimum spacing and interval statistics for a group at a set or count; with move (a destination set), the closest approaches during that move.',
    inputSchema: S.obj({ session, ...when, move: { type: ['integer', 'string'], description: 'Destination set of a move to scan.' }, members: memberSel, below: { type: ['number', 'string'], description: 'Report pairs closer than this during the move (default 2 steps).' } }, ['session']), annotations: { readOnlyHint: true },
    run(args, ctx) {
      const s = sessionOf(ctx, args), people = args.members === undefined ? s.project.performers : members(s, args.members), ids = new Set(people.map(p => p.id));
      if (args.move !== undefined) {
        const i = setIndex(s.project, args.move); if (i === 0) throw new ToolError('Set 1 has no incoming move.');
        const threshold = length((args.below ?? '2 steps') as never), label = new Map(s.project.performers.map(p => [p.id, p.label]));
        const pairs = moveConflicts(s.project, i - 1, 8, threshold).filter(c => ids.has(c.a) && ids.has(c.b));
        return { summary: `${pairs.length} pair(s) closer than ${Math.round(threshold * 100) / 100} yd during the move into Set ${i + 1}.`, data: { pairs: pairs.slice(0, 50).map(c => ({ pair: `${label.get(c.a)}/${label.get(c.b)}`, yards: Math.round(c.distance * 1000) / 1000, steps: steps(c.distance), localCount: Math.round(c.at * 8) / 8 })) } };
      }
      const w = at(s.project, args), pts = people.map(p => w.positions[p.id]), st = intervalStats(pts), m = minPairDistance(pts);
      return { summary: `At ${w.label}: closest pair ${m.pair[0] >= 0 ? `${people[m.pair[0]].label}/${people[m.pair[1]].label} ${Math.round(m.distance * 100) / 100} yd (${steps(m.distance)} steps)` : '—'}; nearest-neighbour interval ${steps(st.min)}–${steps(st.max)} steps (mean ${steps(st.mean)}).`, data: { at: w.label, closest: m.pair[0] >= 0 ? { pair: `${people[m.pair[0]].label}/${people[m.pair[1]].label}`, yards: m.distance, steps: steps(m.distance) } : null, intervalSteps: { min: steps(st.min), mean: steps(st.mean), max: steps(st.max) } } };
    },
  },
  {
    name: 'query_clearance', title: 'Clearance', description: 'Who is inside, or within `within` yards of, a region at a set or count: rectangle, circle/ellipse, polygon, corridor (from, to, width; e.g. a lane for the battery between two wings) or front-sideline (a strip in front of the pit).',
    inputSchema: S.obj({ session, ...when, region: S.obj({ type: S.enum(['rectangle', 'circle', 'ellipse', 'polygon', 'corridor', 'front-sideline']), from: { description: 'Point.' }, to: { description: 'Point.' }, center: { description: 'Point.' }, radius: { type: ['number', 'string'] }, radiusX: { type: ['number', 'string'] }, radiusY: { type: ['number', 'string'] }, points: S.arr({ description: 'Point.' }), width: { type: ['number', 'string'] } }, ['type']), within: { type: ['number', 'string'], description: 'Also report performers within this distance outside (yards or "2 steps").' }, members: memberSel }, ['session', 'region']), annotations: { readOnlyHint: true },
    run(args, ctx) {
      const s = sessionOf(ctx, args), w = at(s.project, args), r = regionTest(s.project, args.region as Region), within = args.within === undefined ? 0 : length(args.within as never);
      // The strip in front of the pit is about marching members: fixed members (the pit itself) are left out unless named.
      const pool = args.members !== undefined ? members(s, args.members, 'members', w.positions) : (args.region as Region).type === 'front-sideline' ? s.project.performers.filter(p => !s.fixed.has(p.id)) : s.project.performers;
      const inside = pool.filter(p => r.inside(w.positions[p.id])), near = pool.filter(p => !r.inside(w.positions[p.id]) && r.distance(w.positions[p.id]) <= within);
      return { summary: `${inside.length} inside the ${r.text}${within ? `, ${near.length} within ${Math.round(within * 100) / 100} yd` : ''} at ${w.label}.`, data: { at: w.label, inside: inside.map(p => p.label), near: near.map(p => ({ label: p.label, yards: Math.round(r.distance(w.positions[p.id]) * 100) / 100 })) } };
    },
  },
  {
    name: 'query_free_space', title: 'Free space', description: 'A coarse occupancy map at a set or count: grid cells with nobody within `spacing`, plus the largest open rectangles, to find room for a feature, a prop or a group’s next form.',
    inputSchema: S.obj({ session, ...when, spacing: { type: ['number', 'string'], description: 'Clearance from any performer (default 4 steps).' }, cell: { type: ['number', 'string'], description: 'Grid cell size (default 2.5 yd).' } }, ['session']), annotations: { readOnlyHint: true },
    run(args, ctx) {
      const s = sessionOf(ctx, args), w = at(s.project, args), spacing = length((args.spacing ?? '4 steps') as never), cell = length((args.cell ?? 2.5) as never);
      const cols = Math.ceil(s.project.field.width / cell), rows = Math.ceil(s.project.field.height / cell), pts = Object.values(w.positions);
      const free: boolean[][] = Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => { const q = { x: (c + .5) * cell, y: (r + .5) * cell }; return pts.every(p => dist(p, q) >= spacing); }));
      // Largest all-free rectangles (histogram method), up to five that do not overlap.
      const found: { x0: number; y0: number; x1: number; y1: number; area: number }[] = [];
      const taken = free.map(row => row.map(() => false));
      for (let pass = 0; pass < 5; pass++) {
        const h = Array(cols).fill(0); let best = { area: 0, r: 0, c0: 0, c1: 0, height: 0 };
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) h[c] = free[r][c] && !taken[r][c] ? h[c] + 1 : 0;
          for (let c = 0; c < cols; c++) { let minH = Infinity; for (let e = c; e < cols && h[e]; e++) { minH = Math.min(minH, h[e]); const area = minH * (e - c + 1); if (area > best.area) best = { area, r, c0: c, c1: e, height: minH }; } }
        }
        if (!best.area) break;
        for (let r = best.r - best.height + 1; r <= best.r; r++) for (let c = best.c0; c <= best.c1; c++) taken[r][c] = true;
        found.push({ x0: best.c0 * cell, y0: (best.r - best.height + 1) * cell, x1: (best.c1 + 1) * cell, y1: (best.r + 1) * cell, area: best.area * cell * cell });
      }
      const map = free.map(row => row.map(f => f ? '.' : '#').join(''));
      return { summary: `At ${w.label}: ${Math.round(100 * free.flat().filter(Boolean).length / (rows * cols))}% of the field is at least ${Math.round(spacing * 100) / 100} yd from anyone; largest open area ${found[0] ? `${Math.round(found[0].x1 - found[0].x0)}×${Math.round(found[0].y1 - found[0].y0)} yd centred at ${describe(s.project, { x: (found[0].x0 + found[0].x1) / 2, y: (found[0].y0 + found[0].y1) / 2 })}` : 'none'}.`, data: { at: w.label, cellYards: cell, map, legend: '"." free, "#" occupied; row 0 is the back sideline, last row the front', openAreas: found.map(f => ({ ...f, center: describe(s.project, { x: (f.x0 + f.x1) / 2, y: (f.y0 + f.y1) / 2 }) })) } };
    },
  },
];
