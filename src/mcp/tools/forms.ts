// Form placement: put any group on any shape with the assignment the writer intends, as live formations.
import { minTravelAssignment, runAssignment, naturalCompare, hungarian } from '../../authoring/assignment';
import { centroid, dist, dist2, intervalStats, minPairDistance, P, STEP } from '../../authoring/geometry';
import { uniqueLiveName, validateLiveFormations } from '../../liveFormations';
import { pruneAssignmentConstraints } from '../../assignmentConstraints';
import { resolveAnalysisRules } from '../../analysis/rules';
import { S } from '../schema';
import { ToolError, type Tool, type ToolOutput } from '../server';
import { buildShape, shapeProblems, translateShape, type ShapeResult, type ShapeSpec } from '../shapes';
import { edit, labels, members, placeDots, sessionOf, setFacts, type Context } from '../context';
import { describe, length, parseDrillPoint, point, setIndex, setLabel, steps, yardsOut } from '../resolve';
import { sectionStrides, moveConflicts, stepText, trackStats, pulseAt } from '../metrics';
import { setStartCount } from '../../domain';
import { renderSetImage } from './render';
import { judged, stepLimitFor, travelDirection } from '../strides';
import { applySequence, lanesOf, moversOf, planInvolved, refineMembers, tally, sequenceDelays, sequenceGroups, sequenceText, straightTrack, voicedAssign, weight, type Layout, type Mover, type VoicedResult } from '../transit';
import { crampedPairs, moveLintWarnings } from './lint';
import { analyzeMove } from './analysis';
import type { Session } from '../session';
import type { DrillSet, LiveFormation, Performer, Point, Project } from '../../types';

const session = { type: 'string', description: 'Session ID.' };
const setRef = { type: ['integer', 'string'], description: 'Destination set: number (1 = opening), ID or name.' };
const memberSel = { description: 'Performers: labels, ranges (S1-S12), sections, groups, role:<name>, "all" (not the fixed front ensemble) or "everyone"; a list or {include, exclude}. List order matters for keep-order.' };
const lengthS = { type: ['number', 'string'], description: 'Yards, or text with a unit: "2 steps", "4 yd", "10 ft".' };
// dots_shift and move_transform read a bare number as steps unless unit says yards.
export const shiftS = { type: ['number', 'string'], description: 'Steps (8 to 5) for a bare number, or yards with unit: "yards"; text with a unit also works: "4 steps", "2.5 yd".' };
const pointS = { description: 'Point: {x, y} yards (x from the Side 1 goal line, y from the back sideline toward the audience) or drill text "S1 4 outside 40, 8 behind front hash", "50, FH", "S2 2 in 35, on BH".' };
export const shapeSchema = {
  type: 'object', additionalProperties: true, required: ['type'],
  description: 'Shape. type: line | company-front | arc | circle | ellipse | block | box | diamond | triangle | wedge | polygon | curve | wave | spiral | scatter | cluster | route | text | points | union. Angles in degrees: 0 toward Side 2, 90 toward the front sideline. Intervals default to 2 steps. Ranks (line, arc, circle, curve): ranks, rankInterval, stagger; rank 1 is the shape as given, further ranks stack behind it (inside for circles).',
  properties: {
    type: { type: 'string', enum: ['line', 'company-front', 'arc', 'circle', 'ellipse', 'block', 'rectangle', 'box', 'diamond', 'triangle', 'wedge', 'vee', 'chevron', 'polygon', 'curve', 'wave', 'spiral', 'scatter', 'cluster', 'route', 'text', 'points', 'union'] },
    route: { type: 'string', description: 'Shape type route: an existing shared route; members spaced along it from start (yards) at interval (closed routes default to even spacing).' }, start: { type: ['number', 'string'], description: 'Route shape: distance along the route of the first member.' },
    name: { type: 'string', description: 'Live formation name.' },
    from: pointS, to: pointS, center: pointS, apex: { ...pointS, description: 'Wedge apex.' }, points: { type: 'array', items: pointS, description: 'Curve/polygon/points vertices.' },
    angle: { type: ['number', 'string'], description: 'Line direction (degrees, or front/back/side 1/side 2).' }, rotation: { type: 'number', description: 'Rotation of blocks, boxes, ellipses (degrees).' },
    length: lengthS, width: lengthS, depth: lengthS, radius: lengthS, radiusX: lengthS, radiusY: lengthS, interval: { ...lengthS, description: 'Spacing between neighbours along the form (default 2 steps).' }, rankInterval: lengthS,
    startAngle: { type: ['number', 'string'] }, endAngle: { type: ['number', 'string'] }, sweep: { type: 'number', description: 'Arc sweep in degrees (signed).' },
    bulge: { ...lengthS, description: 'Arc from→to: sagitta (how far the middle bows out).' }, toward: { type: ['number', 'string'], description: 'Which way an arc bows: front (default for side-to-side chords), back, side 1, side 2 or degrees.' },
    ranks: { type: 'integer', minimum: 1, maximum: 8 }, stagger: { type: 'boolean' }, rows: { type: 'integer' }, columns: { type: 'integer' },
    spread: { type: 'number', description: 'Wedge opening angle (default 90).' }, pointing: { type: ['number', 'string'], description: 'Direction a wedge/triangle points (default front).' },
    amplitude: lengthS, cycles: { type: 'number' }, startRadius: lengthS, endRadius: lengthS, turns: { type: 'number' }, closed: { type: 'boolean' }, tension: { type: 'number' },
    region: { type: 'object', description: 'Scatter region: {type: rectangle, from, to} | {type: ellipse, center, radiusX, radiusY} | {type: polygon, points}.' },
    spacing: { ...lengthS, description: 'Scatter minimum spacing (default 3 steps).' }, seed: { type: 'string' }, distribution: { type: 'string', enum: ['uniform', 'clustered'] }, clusterStrength: { type: 'number' },
    text: { type: 'string', description: 'Shape type text: the word to spell in block letters (A–Z, digits, ! and &), reading from the audience; center and height (yards, front to back; default 12) place it; letterSpacing is the gap as a share of a letter’s width (default 0.45).' }, height: lengthS, letterSpacing: { type: 'number' },
    parts: { type: 'array', items: { type: 'object' }, description: 'Union parts (shapes).' }, counts: { type: 'array', items: { type: 'integer' }, description: 'Members per union part.' },
    reverse: { type: 'boolean', description: 'Reverse slot order along the shape.' }, mirror: { type: 'boolean', description: 'Describe the Side 1 half; the other half is mirrored across the 50 (perfect symmetry).' }, direction: { type: 'string', enum: ['clockwise', 'counterclockwise'] },
  },
};
const placementSchema = S.obj({
  members: memberSel, shape: shapeSchema,
  assign: S.enum(['min-travel', 'voiced', 'section-runs', 'section-ranks', 'section-layers', 'section-columns', 'keep-order', 'battery', 'list-order', 'by-label', 'reverse-label'], 'min-travel (default): joint minimum squared travel, no in-group crossings on straight paths. voiced: each section together in one run along the shape (on ranked shapes each rank holds whole sections: rankSections, else by where sections stand, front first), bass drums (voiceOrder) in label order, and the section order, direction and starting point chosen so the move has the fewest close passes, against everyone else moving in it too (sectionOrder fixes the order; order center-out splits sections into mirrored halves and picks the order from the centre out); the report names the voicing, how many close passes the next best had and, when sections free to mix would pass clearly fewer people (they stand split now), what keeping them together costs. section-ranks: rankSections sets which sections stand in each rank (front first), symmetric about the centre by default (order); on shapes without ranks (blocks, scatters, clusters, unions) the ranks are depth bands, front first. section-runs: each section contiguous along the shape, ordered by where they stand (or sectionOrder). section-layers: sections in bands from front to back (sectionOrder front first). section-columns: sections in bands from Side 1 to Side 2 (on shapes symmetric about the 50, from the sidelines in toward the 50 on both sides). keep-order: ranks filled in the order people stand front to back, then minimum travel inside each rank (no crossings; sections may share a rank: use section-runs to keep them in runs), and rings entered round from the best point. section-runs with a sectionOrder picks the direction along the shape that suits where people stand. battery: a drumline voiced the usual way (voiced with a fixed pattern): along a line or arc the basses together on one side in voice order, snares in the middle, tenors on the other side and cymbals at either end, on whichever side gives the fewest close passes from where the drums stand; on ranked shapes snares and tenors in front, basses and cymbals behind; on blocks snares in front, then tenors, basses, cymbals. list-order: member list order along the shape. by-label / reverse-label: natural label order.'),
  sectionOrder: S.arr(S.str(), 'section-runs: sections in order along the shape; section-layers: front to back; section-columns: Side 1 to Side 2.'),
  rankSections: S.arr(S.arr(S.str()), 'section-ranks: the sections of each rank, front rank first, e.g. [["Sopranos","Mellophones"],["Baritones","Euphoniums","Tubas"]]. Rank sizes follow the sections.'),
  order: S.enum(['center-out', 'outside-in', 'runs', 'side1-to-side2'], 'section-ranks (default center-out) and section-runs: center-out puts the first section in the middle and the next ones symmetrically outward (on rings, from the front centre around both ways); outside-in starts at both ends; runs keeps contiguous runs ordered as listed (on shapes symmetric about the 50, the same runs on both halves). section-columns: side1-to-side2 bands straight across even on a symmetric shape.'),
  pins: { type: 'object', additionalProperties: { type: ['integer', 'object', 'string'] }, description: 'Pin performers: {"S1": 12} (slot number along the shape, 1-based) or {"S1": point} (nearest slot).' },
  voiceOrder: { type: ['boolean', 'array'], items: { type: 'string' }, description: 'Sections whose members take their dots in label order along the line they form (default: bass drum sections, so BD1 to BD5 run Side 1 to Side 2, or back to front; with voiced, in whichever direction crosses least); true: every section (voiced); false turns it off.' },
  name: S.str('Live formation name.'), live: S.bool('Store as live formation(s) (default true).'),
  fit: { type: ['boolean', 'string', 'number'], description: 'Slide the shape toward where the group stands now, only as far as needed (at most about 3 yd), so nobody steps larger than the limit: true (each member’s analysis stride rule), "6 to 5" or 6 (steps per 5 yards). Mirrored shapes slide front to back only. When no short slide works the shape stays where asked and fitOptions gives calls that would: the counts the move needs (or borrowed from the next move), a halfway picture slid toward the group, or fit: "halfway" (each member goes as far toward their dot as their stride allows, and the form lands in the next set).' },
}, ['members', 'shape']);

interface Planned { name: string; people: Performer[]; points: Point[]; slotOf: number[]; description: string; forms: LiveFormation[]; noLive: string[]; strategy: string; fit?: string; fitOptions?: FitOption[]; voicing?: string; halfway?: { from: Point[]; to: Point[]; fMax: number; type: string }; parts: { slots: number[]; rank: number }[] }

function fromPositions(project: Project, index: number): Record<string, Point> { return project.sets[Math.max(0, index - 1)].positions; }

interface AssignOptions { sectionOrder?: string[]; pins?: Record<string, unknown>; rankSections?: string[][]; order?: string; voiceOrder?: boolean | string[] }
const sectionIdOf = (project: Project, name: string, label: string) => project.sections.find(s => s.name.toLowerCase() === name.toLowerCase() || s.id === name)?.id ?? (() => { throw new ToolError(`${label}: unknown section ${name}. Sections: ${project.sections.map(s => s.name).join(', ')}.`); })();

/** Bass drums (and any listed sections) take their own dots in label order along the line they form, so split parts run in voice order. */
function voiceOrdered(project: Project, people: Performer[], points: Point[], result: number[], o: AssignOptions, pinned: Set<number>): number[] {
  if (o.voiceOrder === false) return result;
  const listed = Array.isArray(o.voiceOrder) ? o.voiceOrder.map(name => sectionIdOf(project, name, 'voiceOrder')) : project.sections.filter(sec => /bass drum|basses/i.test(sec.name)).map(sec => sec.id);
  const out = [...result];
  for (const sec of listed) {
    const who = people.map((p, i) => ({ p, i })).filter(x => x.p.sectionId === sec && !pinned.has(x.i)); if (who.length < 3) continue;
    const slots = who.map(x => out[x.i]), c = centroid(slots.map(k => points[k]));
    let sxx = 0, syy = 0, sxy = 0; for (const k of slots) { const d = { x: points[k].x - c.x, y: points[k].y - c.y }; sxx += d.x * d.x; syy += d.y * d.y; sxy += d.x * d.y; }
    const a = Math.atan2(2 * sxy, sxx - syy) / 2; let u = { x: Math.cos(a), y: Math.sin(a) };
    // One canonical direction: Side 1 to Side 2, or back to front for a line running up and down the field.
    if (u.x < -1e-9 || (Math.abs(u.x) <= 1e-9 && u.y < 0)) u = { x: -u.x, y: -u.y };
    const along = (k: number) => (points[k].x - c.x) * u.x + (points[k].y - c.y) * u.y;
    const sortedSlots = [...slots].sort((x, y) => along(x) - along(y)), sortedPeople = [...who].sort((x, y) => naturalCompare(x.p.label, y.p.label));
    sortedPeople.forEach((x, k) => { out[x.i] = sortedSlots[k]; });
  }
  return out;
}
function assign(project: Project, index: number, people: Performer[], shape: ShapeResult, strategy: string, o: AssignOptions, labelOf: (sel: string) => Performer[]): number[] {
  const raw = assignSlots(project, index, people, shape, strategy, o, labelOf);
  if (strategy === 'keep-order' || strategy === 'list-order' || strategy === 'by-label' || strategy === 'reverse-label') return raw;
  const pinnedPeople = new Set(Object.keys(o.pins ?? {}).flatMap(sel => labelOf(sel).map(p => people.findIndex(x => x.id === p.id)).filter(i => i >= 0)));
  return voiceOrdered(project, people, shape.points, raw, o, pinnedPeople);
}
/** Pinned performers (index in the placement) and their slots. */
function pinSlots(project: Project, people: Performer[], points: Point[], pins: Record<string, unknown> | undefined, labelOf: (sel: string) => Performer[]): Map<number, number> {
  const pinned = new Map<number, number>();
  for (const [sel, target] of Object.entries(pins ?? {})) {
    const who = labelOf(sel); if (who.length !== 1) throw new ToolError(`Pin “${sel}” must name exactly one performer.`);
    const i = people.findIndex(p => p.id === who[0].id); if (i < 0) throw new ToolError(`Pinned ${who[0].label} is not in this placement.`);
    let slot: number;
    if (typeof target === 'number') { slot = target - 1; if (!Number.isInteger(slot) || slot < 0 || slot >= points.length) throw new ToolError(`Pin ${sel}: slot ${target} is outside 1–${points.length}.`); }
    else { const q = point(project, target as never, `pins.${sel}`); slot = points.reduce((b, p, k) => dist2(p, q) < dist2(points[b], q) ? k : b, 0); }
    if ([...pinned.values()].includes(slot)) throw new ToolError(`Two pins share slot ${slot + 1}.`);
    pinned.set(i, slot);
  }
  return pinned;
}
function assignSlots(project: Project, index: number, people: Performer[], shape: ShapeResult, strategy: string, o: AssignOptions, labelOf: (sel: string) => Performer[]): number[] {
  const points = shape.points, closed = shape.closed, mirrored = !!shape.mirrored;
  const start = fromPositions(project, index), n = people.length;
  const pinned = pinSlots(project, people, points, o.pins, labelOf);
  const free = people.map((_, i) => i).filter(i => !pinned.has(i)), open = points.map((_, k) => k).filter(k => ![...pinned.values()].includes(k));
  const result = Array<number>(n);
  pinned.forEach((slot, i) => { result[i] = slot; });
  const rankOf = new Map<number, number>();
  shape.parts.forEach(part => part.slots.forEach(slot => rankOf.set(slot, part.rank ?? 0)));
  const ranked = shape.parts.some(part => (part.rank ?? 0) > 0);
  // Shapes symmetric about the 50 band like mirrored ones (from the sidelines inward), whether or not they were built with mirror.
  const half = project.field.width / 2, symmetric50 = mirrored || (points.length > 1 && points.every(p => points.some(o => Math.abs(o.x - (2 * half - p.x)) < .05 && Math.abs(o.y - p.y) < .05)));
  const xs = points.map(p => p.x), axis = symmetric50 ? half : (Math.min(...xs) + Math.max(...xs)) / 2;
  const mean = (ids: number[], f: (p: Point) => number) => ids.reduce((sum, i) => sum + f(start[people[i].id]), 0) / Math.max(1, ids.length);
  // Sections take consecutive slots of `ordered`; each section is then assigned inside its slots by minimum travel.
  const fill = (sections: string[], ordered: number[], who: number[]) => {
    let at = 0;
    for (const sec of sections) {
      const group = who.filter(i => people[i].sectionId === sec), slots = ordered.slice(at, at + group.length); at += group.length;
      const pick = minTravelAssignment(group.map(i => start[people[i].id]), slots.map(k => points[k]));
      group.forEach((i, k) => { result[i] = slots[pick[k]]; });
    }
  };
  // Comparisons round to a micron so mirrored slots, which differ by floating-point noise, pair up exactly.
  const q = (v: number) => Math.round(v * 1e6) / 1e6, ax = (k: number) => q(Math.abs(points[k].x - axis)), py = (k: number) => q(points[k].y), px = (k: number) => q(points[k].x);
  const byAxis = (slots: number[], how: string) => [...slots].sort((a, b) => (how === 'outside-in' ? -1 : 1) * (ax(a) - ax(b)) || py(b) - py(a) || px(a) - px(b));
  // Rings (circles, ellipses, closed curves) open from the front centre around both ways, so each section is one arc.
  const ring = (slots: number[], how: string) => {
    const c = centroid(slots.map(k => points[k])), off = (k: number) => { let a = Math.atan2(points[k].y - c.y, points[k].x - c.x) - Math.PI / 2; while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return q(Math.abs(a)); };
    return [...slots].sort((a, b) => (how === 'outside-in' ? -1 : 1) * (off(a) - off(b)) || px(a) - px(b));
  };
  const symmetric = (slots: number[], how: string) => closed ? ring(slots, how) : byAxis(slots, how);
  const presentSections = (who: number[]) => [...new Set(who.map(i => people[i].sectionId))];
  const listed = (o.sectionOrder ?? []).map(name => sectionIdOf(project, name, 'sectionOrder'));
  // Listed sections first; the rest in the order that keeps travel short (by where they stand now).
  const sectionsBy = (who: number[], key: (ids: number[]) => number) => {
    const present = presentSections(who), rest = present.filter(sec => !listed.includes(sec));
    rest.sort((a, b) => key(who.filter(i => people[i].sectionId === a)) - key(who.filter(i => people[i].sectionId === b)));
    return [...listed.filter(sec => present.includes(sec)), ...rest];
  };
  if (strategy === 'keep-order') {
    // Everyone keeps the order they stand in front to back (ranks are filled by depth) and nobody crosses inside a rank.
    const at = (i: number) => start[people[i].id], dot = (p: Point, d: Point) => p.x * d.x + p.y * d.y;
    const bands = ranked ? [...new Set(open.map(k => rankOf.get(k) ?? 0))].sort((a, b) => a - b).map(r => open.filter(k => (rankOf.get(k) ?? 0) === r)) : [open];
    const mid = (ks: number[]) => centroid(ks.map(k => points[k]));
    const deep = bands.length > 1 ? { x: mid(bands[bands.length - 1]).x - mid(bands[0]).x, y: mid(bands[bands.length - 1]).y - mid(bands[0]).y } : { x: 0, y: 0 };
    const byDepth = [...free].sort((a, b) => dot(at(a), deep) - dot(at(b), deep));
    let taken = 0;
    for (const band of bands) {
      const who = byDepth.slice(taken, taken + band.length); taken += band.length;
      if (closed && !ranked) {
        // A ring: go round it in the order people stand (round their own loop, or along their line), from the best start.
        const c = centroid(band.map(k => points[k])), ang = (p: Point) => Math.atan2(p.y - c.y, p.x - c.x), slots = [...band].sort((a, b) => ang(points[a]) - ang(points[b]));
        const own = centroid(who.map(at)), angles = who.map(i => Math.atan2(at(i).y - own.y, at(i).x - own.x)).sort((a, b) => a - b);
        const gap = Math.max(...angles.map((a, k) => (k ? a - angles[k - 1] : a + 2 * Math.PI - angles[angles.length - 1])));
        // People already in a loop keep their loop order; otherwise they enter at the angle they stand at from the ring's centre.
        const loop = gap < Math.PI / 2, centreOf = loop ? own : c;
        const people2 = [...who].sort((a, b) => Math.atan2(at(a).y - centreOf.y, at(a).x - centreOf.x) - Math.atan2(at(b).y - centreOf.y, at(b).x - centreOf.x));
        let best = { cost: Infinity, off: 0, dir: 1 };
        for (const dir of [1, -1]) for (let off = 0; off < slots.length; off++) {
          let cost = 0; people2.forEach((i, k) => { cost += dist2(at(i), points[slots[(off + dir * k + slots.length * 2) % slots.length]]); });
          if (cost < best.cost) best = { cost, off, dir };
        }
        people2.forEach((i, k) => { result[i] = slots[(best.off + best.dir * k + slots.length * 2) % slots.length]; });
      } else {
        // Inside a rank, joint minimum squared travel: straight paths that never cross (sections may share the rank;
        // section-runs keeps them in runs instead).
        const pick = minTravelAssignment(who.map(at), band.map(k => points[k]));
        who.forEach((i, k) => { result[i] = band[pick[k]]; });
      }
    }
    return result;
  }
  if (strategy === 'list-order' || strategy === 'by-label' || strategy === 'reverse-label') {
    const order = strategy === 'list-order' ? free : [...free].sort((a, b) => naturalCompare(people[a].label, people[b].label) * (strategy === 'reverse-label' ? -1 : 1));
    order.forEach((i, k) => { result[i] = open[k]; });
    return result;
  }
  if (strategy === 'section-ranks') {
    const ranks = (o.rankSections ?? []).map(list => list.map(name => sectionIdOf(project, name, 'rankSections')));
    // Unranked shapes (blocks, scatters, clusters, unions) band by depth: the front-most slots form rank 1, and so on.
    const depthOrder = [...open].sort((a, b) => py(b) - py(a) || ax(a) - ax(b) || px(a) - px(b));
    let taken = 0;
    const bands = ranks.map(secs => { const n = free.filter(i => secs.includes(people[i].sectionId)).length, band = depthOrder.slice(taken, taken + n); taken += n; return band; });
    ranks.forEach((secs, r) => {
      const who = free.filter(i => secs.includes(people[i].sectionId)), slots = ranked ? open.filter(k => rankOf.get(k) === r) : bands[r];
      if (who.length !== slots.length) throw new ToolError(`Rank ${r + 1} has ${slots.length} dot(s) for ${who.length} performer(s) of ${secs.map(id => project.sections.find(x => x.id === id)!.name).join(', ')}.`);
      const order = o.order === 'runs' ? undefined : o.order ?? 'center-out';
      const sections = secs.filter(sec => who.some(i => people[i].sectionId === sec));
      if (order) fill(sections, symmetric(slots, order), who);
      else {
        const runs = runAssignment(sections.map(sec => who.filter(i => people[i].sectionId === sec).map(i => start[people[i].id])), slots.map(k => points[k]), { closed: false, order: sections.map((_, g) => g) });
        sections.forEach((sec, g) => who.filter(i => people[i].sectionId === sec).forEach((i, k) => { result[i] = slots[runs.slots[g][k]]; }));
      }
    });
    return result;
  }
  if (strategy === 'section-layers' || strategy === 'section-columns') {
    // Bands front to back (layers: by rank on ranked shapes, else by depth) or Side 1 to Side 2 (columns; mirrored shapes band from the sidelines toward the 50).
    const mirrorBands = symmetric50 && o.order !== 'side1-to-side2';
    const ordered = [...open].sort((a, b) => strategy === 'section-layers'
      ? (ranked ? (rankOf.get(a) ?? 0) - (rankOf.get(b) ?? 0) : 0) || py(b) - py(a) || ax(a) - ax(b) || px(a) - px(b)
      : mirrorBands ? ax(b) - ax(a) || py(b) - py(a) || px(a) - px(b) : px(a) - px(b) || py(b) - py(a));
    const sections = sectionsBy(free, ids => strategy === 'section-layers' ? -mean(ids, p => p.y) : mirrorBands ? -mean(ids, p => Math.abs(p.x - axis)) : mean(ids, p => p.x));
    fill(sections, ordered, free);
    return result;
  }
  if (strategy === 'section-runs' && (o.order === 'center-out' || o.order === 'outside-in')) {
    const sections = sectionsBy(free, ids => (o.order === 'outside-in' ? -1 : 1) * mean(ids, p => Math.abs(p.x - axis)));
    fill(sections, symmetric(open, o.order), free);
    return result;
  }
  if (strategy === 'section-runs' && symmetric50 && !closed && !pinned.size && o.order !== 'along') {
    // Mirrored shapes: the same runs on both halves, following the shape's own order along each half (spiral arms, curves).
    const mirror = (k: number) => open.find(j => j !== k && Math.abs(points[j].x - (2 * axis - points[k].x)) < .05 && Math.abs(points[j].y - points[k].y) < .05);
    const left = open.filter(k => points[k].x < axis - 1e-6).sort((a, b) => a - b), centre = open.filter(k => Math.abs(points[k].x - axis) <= 1e-6);
    const pairs = left.map(k => [k, mirror(k)].filter((v): v is number => v !== undefined));
    if (pairs.every(pr => pr.length === 2)) {
      const nearAxisFirst = pairs.length > 1 && ax(pairs[0][0]) <= ax(pairs.at(-1)![0]);
      const centreFirst = centre.length && pairs.length ? dist2(points[centre[0]], points[pairs[0][0]]) <= dist2(points[centre[0]], points[pairs.at(-1)![0]]) : true;
      const ordered = [...(centreFirst ? centre : []), ...pairs.flat(), ...(centreFirst ? [] : centre)];
      const sections = sectionsBy(free, ids => (nearAxisFirst ? 1 : -1) * mean(ids, p => Math.abs(p.x - axis)));
      fill(sections, ordered, free);
      return result;
    }
  }
  if (strategy === 'section-runs') {
    const secOrder = o.sectionOrder?.map(name => sectionIdOf(project, name, 'sectionOrder'));
    const groups: number[][] = [], keys: string[] = [];
    for (const i of free) { const k = people[i].sectionId; let g = keys.indexOf(k); if (g < 0) { keys.push(k); groups.push([]); g = keys.length - 1; } groups[g].push(i); }
    const order = secOrder ? keys.map((_, g) => g).sort((a, b) => { const x = secOrder.indexOf(keys[a]), y = secOrder.indexOf(keys[b]); return (x < 0 ? 1e9 : x) - (y < 0 ? 1e9 : y); }) : undefined;
    const pts = groups.map(g => g.map(i => start[people[i].id])), slotPts = open.map(k => points[k]), opts = { closed: closed && !pinned.size };
    const travel = (r: ReturnType<typeof runAssignment>) => groups.reduce((sum, g, gi) => sum + g.reduce((a, i, k) => a + dist2(start[people[i].id], slotPts[r.slots[gi][k]]), 0), 0);
    // A fixed section order still has two directions along the shape: take the one that suits where people stand.
    const runs = order ? [order, [...order].reverse()].map(o2 => runAssignment(pts, slotPts, { ...opts, order: o2 })).reduce((a, b) => travel(b) < travel(a) ? b : a) : runAssignment(pts, slotPts, opts);
    groups.forEach((g, gi) => g.forEach((i, k) => { result[i] = open[runs.slots[gi][k]]; }));
    return result;
  }
  const pick = minTravelAssignment(free.map(i => start[people[i].id]), open.map(k => points[k]));
  free.forEach((i, k) => { result[i] = open[pick[k]]; });
  return result;
}


// ---- Voiced placement: sections kept together, voiced, with the fewest close passes in the move -------------------
const DEEP_TYPES = new Set(['block', 'rectangle', 'scatter', 'cluster', 'text', 'points']);
const isDeep = (spec: ShapeSpec) => (spec.type === 'union' ? (spec.parts ?? []).map(p => String(p.type)) : [String(spec.type)]).some(t => DEEP_TYPES.has(t));
const drumRole = (name: string) => /bass/i.test(name) ? 'bass' : /snare/i.test(name) ? 'snare' : /tenor|quad|quint/i.test(name) ? 'tenor' : /cymbal/i.test(name) ? 'cymbal' : 'other';
/** Section ids of a drumline in a conventional order of roles (other battery sections last). */
function byRoles(project: Project, ids: string[], roles: string[]): string[] {
  const role = (id: string) => drumRole(project.sections.find(x => x.id === id)?.name ?? '');
  return [...roles.flatMap(r => ids.filter(id => role(id) === r)), ...ids.filter(id => !roles.includes(role(id)))];
}
/** Splits sections (already in front-to-back order) into `ranks` contiguous groups of nearly equal size. */
function splitRanks(sizes: number[], ranks: number): number[][] | undefined {
  const k = sizes.length; if (ranks > k) return undefined;
  const total = sizes.reduce((a, b) => a + b, 0), target = total / ranks, prefix = [0]; sizes.forEach(v => prefix.push(prefix[prefix.length - 1] + v));
  const best: number[][] = Array.from({ length: ranks + 1 }, () => Array(k + 1).fill(Infinity)), cut: number[][] = Array.from({ length: ranks + 1 }, () => Array(k + 1).fill(-1));
  best[0][0] = 0;
  for (let r = 1; r <= ranks; r++) for (let j = r; j <= k; j++) for (let i = r - 1; i < j; i++) {
    const v = best[r - 1][i] + (prefix[j] - prefix[i] - target) ** 2;
    if (v < best[r][j]) { best[r][j] = v; cut[r][j] = i; }
  }
  const out: number[][] = []; let j = k;
  for (let r = ranks; r >= 1; r--) { const i = cut[r][j]; out.unshift(Array.from({ length: j - i }, (_, t) => i + t)); j = i; }
  return out;
}
interface VoiceSetup { laneSections?: string[][]; patterns?: string[][]; oneWay?: boolean; bands?: 'layers' | 'columns' }
/** Ranks, patterns and banding for a voiced or battery placement, decided before the shape is built (rank sizes follow sections). */
function voiceSetup(project: Project, people: Performer[], start: Record<string, Point>, spec: ShapeSpec, battery: boolean, rankNames: string[][] | undefined, label: string): VoiceSetup {
  const ids = [...new Set(people.map(p => p.sectionId))], size = (id: string) => people.filter(p => p.sectionId === id).length;
  const deep = isDeep(spec), ranks = Math.max(1, Math.floor(Number(spec.ranks ?? 1)));
  const out: VoiceSetup = {};
  if (rankNames?.length) {
    const lists = rankNames.map(list => list.map(name => sectionIdOf(project, name, `${label}.rankSections`))), flat = lists.flat();
    if (new Set(flat).size !== flat.length) throw new ToolError(`${label}.rankSections lists a section twice.`);
    const missing = ids.filter(id => !flat.includes(id));
    if (missing.length) throw new ToolError(`${label}.rankSections leaves out ${missing.map(id => project.sections.find(x => x.id === id)!.name).join(', ')}; list every section in the placement.`);
    out.laneSections = lists.map(list => list.filter(id => ids.includes(id)));
  } else if (ranks > 1 && !deep) {
    // Ranks hold whole sections: a drumline by convention (snares and tenors in front), other groups by where they stand, front first.
    const depth = (id: string) => { const who = people.filter(p => p.sectionId === id); return who.reduce((a, p) => a + (start[p.id]?.y ?? 0), 0) / who.length; };
    const order = battery ? byRoles(project, ids, ['snare', 'tenor', 'bass', 'cymbal']) : [...ids].sort((a, b) => depth(b) - depth(a));
    const split = splitRanks(order.map(size), ranks);
    if (!split) throw new ToolError(`${label}: ${ranks} ranks need at least ${ranks} sections to keep each section in one rank (this placement has ${ids.length}); give fewer ranks or rankSections.`);
    out.laneSections = split.map(group => group.map(k => order[k]));
  }
  if (battery) {
    if (deep) { out.patterns = [byRoles(project, ids, ['snare', 'tenor', 'bass', 'cymbal'])]; out.oneWay = true; out.bands = 'layers'; }
    else out.patterns = [byRoles(project, ids, ['bass', 'snare', 'tenor', 'cymbal']), byRoles(project, ids, ['cymbal', 'bass', 'snare', 'tenor'])];
  }
  return out;
}

interface FitOption { change: string; calls: { tool: string; args: Record<string, unknown> }[]; note?: string }
/** What would make an unreachable form work, as calls: the counts it needs (also borrowed from the next move, so later sets
 * keep their arrival), a halfway picture slid toward the group, or each member as far along as their stride allows. */
function fitOptionsFor(project: Project, index: number, pl: Record<string, unknown>, spec: ShapeSpec, r: FitResult): FitOption[] {
  const set = index + 1, C = project.moves[index - 1].counts, extra = r.need! - C, next = project.moves[index];
  const { fit: _f, ...plain } = pl;
  const out: FitOption[] = [{ change: `lengthen the move to ${r.need} counts`, calls: [{ tool: 'set_update', args: { set, counts: r.need } }], note: next ? `every later set arrives ${extra} counts later` : `the show runs ${extra} counts longer: only if the music has them` }];
  const landing = next ? 'the next set' : `a set added after this one (${Math.max(4, extra)} counts; the music must allow it)`;
  if (next && next.counts - extra >= Math.min(4, next.counts / 2)) out.push({ change: `take ${extra} counts from the move into Set ${set + 1}`, calls: [{ tool: 'set_update', args: { set, counts: r.need } }, { tool: 'set_update', args: { set: set + 1, counts: next.counts - extra } }], note: `Set ${set} arrives ${extra} counts later; Set ${set + 1} and later keep their arrival, and the move into Set ${set + 1} has ${next.counts - extra} counts` });
  if (r.slide) out.push({ change: `a halfway picture: the ${spec.type} ${Math.round(Math.hypot(r.slide.x, r.slide.y) * 10) / 10} yd toward where the group stands, which this move reaches; the form as asked lands in ${landing}`, calls: [{ tool: 'form_place', args: { set, placements: [{ ...plain, shape: shiftSpec(project, spec, r.slide) }] } }, ...(project.sets[set] ? [] : [{ tool: 'set_add', args: { counts: Math.max(4, extra) } }]), { tool: 'form_place', args: { set: set + 1, placements: [plain] } }] });
  out.push({ change: `a halfway picture: each member as far toward their dot as their stride allows; the form lands in ${landing}`, calls: [{ tool: 'form_place', args: { set, placements: [{ ...plain, fit: 'halfway' }] } }, ...(project.sets[set] ? [] : [{ tool: 'set_add', args: { counts: Math.max(4, extra) } }]), { tool: 'form_place', args: { set: set + 1, placements: [plain] } }] });
  return out;
}
/** Slides a shape toward the group's current centre by the least fraction that keeps every straight-line step within the
 * limit, at most about 3 yd so the picture stays where it was drawn. When that cannot be done it leaves the shape where it
 * was asked and returns what would work: the counts the move needs, and the slide that would fit (a halfway picture). */
interface FitResult { shape: ShapeResult; note?: string; need?: number; slide?: Point; limitOf?: (p: Performer, to: Point) => number }
function fitShape(s: Session, project: Project, index: number, people: Performer[], shape: ShapeResult, fit: boolean | string | number, assignTo: (sh: ShapeResult) => number[]): FitResult {
  const move = project.moves[index - 1], start = project.sets[index - 1].positions, pulse = pulseAt(project, setStartCount(project, index - 1) + move.counts / 2);
  let perCount: (p: Performer, to: Point) => number, label: string;
  // fit: true aims under the same limits analysis and lint judge by (the stride profile at this move's tempo, by direction of travel).
  if (fit === true || fit === 'halfway') { perCount = (p, to) => stepLimitFor(s, project, index - 1, p, start[p.id], to) ?? resolveAnalysisRules(project, index - 1, p).maximumStride; label = s.strideProfile ? `${s.strideProfile} at this move's tempo` : 'the stride rules'; }
  else {
    const m = typeof fit === 'number' ? [String(fit), String(fit)] : /^\s*(\d+(?:\.\d+)?)\s*(?:to|-|:)\s*5\s*$/i.exec(String(fit));
    const n = m ? Number(m[1]) : NaN;
    if (!(n > 0)) throw new ToolError('fit must be true, "halfway", a step size such as "6 to 5", or steps per 5 yards (6).');
    perCount = () => 5 / n / pulse; label = `${n} to 5`;
  }
  const worst = (sh: ShapeResult) => { const slot = assignTo(sh); return Math.max(...people.map((p, i) => { const to = sh.points[slot[i]]; return dist(start[p.id], to) / move.counts / perCount(p, to); })); };
  const w0 = worst(shape);
  if (w0 <= 1 + 1e-9) return { shape };
  const need = Math.ceil(move.counts * w0 - 1e-9);
  if (fit === 'halfway') return { shape, need, limitOf: perCount };
  const from = centroid(shape.points), to = centroid(people.map(p => start[p.id]));
  const d = { x: shape.mirrored ? 0 : to.x - from.x, y: to.y - from.y }, far = Math.hypot(d.x, d.y);
  const at = (t: number) => translateShape(shape, { x: d.x * t, y: d.y * t });
  const yd = (v: number) => Math.round(v * 10) / 10;
  if (worst(at(1)) > 1 + 1e-9) {
    const needCentred = Math.ceil(move.counts * worst(at(1)) - 1e-9);
    // A short slide still helps without changing the picture; a long one would move the form away from where it belongs.
    if (far <= 3) return { shape: at(1), need: needCentred, note: `centred on the group's current position (moved ${yd(far)} yd) and still over ${label}: the move needs about ${needCentred} counts` };
    return { shape, need, note: `left where asked: no slide toward the group's current position keeps every step within ${label} (even centred on it, ${yd(far)} yd away, the move would need about ${needCentred} counts). Here it needs about ${need} counts` };
  }
  let lo = 0, hi = 1;
  for (let k = 0; k < 14; k++) { const mid = (lo + hi) / 2; if (worst(at(mid)) <= 1 + 1e-9) hi = mid; else lo = mid; }
  const moved = far * hi, slide = { x: d.x * hi, y: d.y * hi };
  if (moved > 3) return { shape, need, slide, note: `left where asked: this move reaches the form only ${yd(moved)} yd toward where the group stands, which would change the picture; as asked it needs about ${need} counts` };
  return { shape: at(hi), note: `moved ${yd(moved)} yd (${Math.round(moved / STEP)} steps) toward the group's current position to stay within ${label}` };
}

/** Live formations after members trade dots inside them: slots follow the dots; members who left a form's dots leave it. */
export function remapLive(set: DrillSet, before: Record<string, Point>, sectionOf: (id: string) => string | undefined): DrillSet {
  if (!set.liveFormations?.length) return set;
  const key = (q: Point) => `${Math.round(q.x * 1e6)},${Math.round(q.y * 1e6)}`;
  const remapped = set.liveFormations.map(f => {
    const slotAt = new Map(f.members.map(m => [key(before[m.performerId] ?? set.positions[m.performerId]), m.slot]));
    const members = f.members.map(m => ({ performerId: m.performerId, slot: slotAt.get(key(set.positions[m.performerId])) }));
    if (!members.every(m => m.slot !== undefined) || new Set(members.map(m => m.slot)).size !== members.length) return undefined;
    const sorted = (members as { performerId: string; slot: number }[]).sort((a, b) => a.slot - b.slot);
    const c = f.assignmentConstraints;
    // Section runs recorded on the form follow the members to their new slots.
    const constraints = c?.sectionSlots?.length ? { ...c, sectionSlots: sorted.map(m => ({ slot: m.slot, sectionId: sectionOf(m.performerId) ?? '' })).filter(x => x.sectionId) } : c;
    return { ...f, members: sorted, ...(constraints ? { assignmentConstraints: constraints } : {}) };
  });
  if (remapped.every(Boolean)) return { ...set, liveFormations: remapped as LiveFormation[] };
  // A form whose members took dots outside it: they leave it, as the editor does; the other forms keep their remap.
  const moved = new Set(Object.keys(set.positions).filter(id => { const a = before[id], b = set.positions[id]; return !a || Math.abs(a.x - b.x) > 1e-9 || Math.abs(a.y - b.y) > 1e-9; }));
  const rest = withoutMembers({ ...set, liveFormations: set.liveFormations.filter((_, k) => !remapped[k]) }, moved);
  const forms = [...(rest.liveFormations ?? []), ...remapped.filter((f): f is LiveFormation => !!f)];
  const { liveFormations: _l, ...bare } = rest;
  return forms.length ? { ...bare, liveFormations: forms } : bare;
}

/** A placement re-voiced on its own dots: its live forms (one lane each, sections kept in the forms they hold) or a
 * section's dots, assigned by the voiced rules against everyone else's paths in the move. */
export function revoiceGroup(s: Session, project: Project, index: number, name: string): { updates: Record<string, Point>; text: string; closePasses: number } | undefined {
  if (index < 1) return undefined;
  const set = project.sets[index], mi = index - 1, start = project.sets[mi].positions;
  const forms = (set.liveFormations ?? []).filter(f => f.name === name || new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\d+$`).test(f.name));
  let people: Performer[], points: Point[], layout: Layout, laneSections: string[][] | undefined;
  if (forms.length) {
    const lanes: { slots: number[]; closed: boolean }[] = []; people = []; points = [];
    laneSections = [];
    for (const f of forms) {
      const ordered = [...f.members].sort((a, b) => a.slot - b.slot), slots: number[] = [];
      for (const m of ordered) { const p = project.performers.find(x => x.id === m.performerId); if (!p) continue; people.push(p); slots.push(points.length); points.push(set.positions[p.id]); }
      lanes.push({ slots, closed: lanesOf(points, [{ slots }])[0]?.closed ?? false });
      laneSections.push([...new Set(ordered.map(m => project.performers.find(x => x.id === m.performerId)?.sectionId).filter((v): v is string => !!v))]);
    }
    // Two forms holding the same section cannot keep it in one rank each: re-voice them as one sequence instead.
    if (new Set(laneSections.flat()).size !== laneSections.flat().length) laneSections = undefined;
    const deep = forms.some(f => f.kind === 'block' || !!f.scatter);
    layout = deep ? { kind: 'deep' } : { kind: 'lanes', lanes: lanes.map(l => ({ slots: l.slots, closed: l.closed })) };
  } else {
    const sec = project.sections.find(x => x.name === name); if (!sec) return undefined;
    people = project.performers.filter(p => p.sectionId === sec.id && !s.fixed.has(p.id)); points = people.map(p => set.positions[p.id]); layout = { kind: 'deep' };
  }
  if (people.length < 2) return undefined;
  const jp = judged(s, mi, project), C = project.moves[mi].counts, from = people.map(p => start[p.id]);
  const ids = [...new Set(people.map(p => p.sectionId))];
  const others = moversOf(jp, index, new Set(people.map(p => p.id)));
  let r: VoicedResult;
  try {
    r = voicedAssign({ people, from, points, layout, counts: C, laneSections, axis: project.field.width / 2, voice: new Set(ids.filter(id => /bass drum|basses/i.test(project.sections.find(x => x.id === id)?.name ?? ''))), pinned: new Map(), spacing: people.map(p => resolveAnalysisRules(jp, mi, p).minimumSpacing), others,
      limit: (i, to) => stepLimitFor(s, project, mi, people[i], from[i], to) ?? resolveAnalysisRules(jp, mi, people[i]).maximumStride });
  } catch { return undefined; }
  const updates: Record<string, Point> = {};
  people.forEach((p, i) => { const q = points[r.slotOf[i]]; if (Math.abs(q.x - set.positions[p.id].x) > 1e-9 || Math.abs(q.y - set.positions[p.id].y) > 1e-9) updates[p.id] = q; });
  if (!Object.keys(updates).length) return undefined;
  return { updates, text: voicingText(project, points, r), closePasses: r.tally.danger + r.tally.close };
}

/** Everyone else in the move as they would travel after this call: earlier placements on their planned dots, later ones left out. */
function othersFor(s: Session, index: number, people: Performer[], later: Performer[], plans: Planned[]): Mover[] {
  if (index < 1) return [];
  const project = s.project, mi = index - 1, jp = judged(s, mi, project), C = project.moves[mi].counts, start = project.sets[mi].positions;
  const exclude = new Set([...people, ...later, ...plans.flatMap(p => p.people)].map(p => p.id));
  const list = moversOf(jp, index, exclude);
  for (const plan of plans) plan.people.forEach((p, i) => list.push({ id: p.id, spacing: resolveAnalysisRules(jp, mi, p).minimumSpacing, track: straightTrack(start[p.id], plan.points[plan.slotOf[i]], C) }));
  return list;
}
/** The voiced assignment for one placement, given its shape (quick: without judging close passes, for fit's search). */
function voicedPlanner(s: Session, index: number, people: Performer[], spec: ShapeSpec, setup: VoiceSetup, o: AssignOptions, labelOf: (sel: string) => Performer[], others: () => Mover[]) {
  const project = s.project, mi = index - 1, start = fromPositions(project, index), from = people.map(p => start[p.id]);
  const jp = index > 0 ? judged(s, mi, project) : project, C = index > 0 ? project.moves[mi].counts : 1;
  const spacing = people.map(p => resolveAnalysisRules(jp, Math.max(0, mi), p).minimumSpacing);
  const limits = new Map<string, number | undefined>();
  const limit = (i: number, to: Point) => {
    if (index < 1) return undefined;
    const key = `${i}|${travelDirection(from[i], to)}`;
    if (!limits.has(key)) limits.set(key, stepLimitFor(s, project, mi, people[i], from[i], to) ?? resolveAnalysisRules(jp, mi, people[i]).maximumStride);
    return limits.get(key);
  };
  const ids = [...new Set(people.map(p => p.sectionId))];
  const voice = new Set(o.voiceOrder === false ? [] : o.voiceOrder === true ? ids : Array.isArray(o.voiceOrder) ? o.voiceOrder.map(name => sectionIdOf(project, name, 'voiceOrder')) : ids.filter(id => /bass drum|basses/i.test(project.sections.find(x => x.id === id)?.name ?? '')));
  const order = o.sectionOrder?.map(name => sectionIdOf(project, name, 'sectionOrder'));
  const symmetric = o.order === 'center-out' || o.order === 'outside-in' ? o.order : undefined;
  let memo: Mover[] | undefined;
  const axis = project.field.width / 2;
  return (sh: ShapeResult, quick: boolean): VoicedResult => {
    const layout: Layout = isDeep(spec) ? { kind: 'deep' } : { kind: 'lanes', lanes: lanesOf(sh.points, sh.parts) };
    const pinned = pinSlots(project, people, sh.points, o.pins, labelOf);
    const run = (mode: typeof symmetric) => voicedAssign({ people, from, points: sh.points, layout, counts: C, laneSections: setup.laneSections, patterns: setup.patterns, oneWay: setup.oneWay, bands: setup.bands, order, symmetric: mode, axis, voice, pinned, spacing, others: quick ? [] : (memo ??= others()), limit, quick, sectionNames: new Map(project.sections.map(x => [x.id, x.name])) });
    try {
      // On a picture symmetric about the 50, sections may also split into mirrored halves (Side 1 and Side 2 trumpets):
      // both are tried unless order or a drumline pattern decides.
      // Voice sections (a bass line) never split across the 50.
      const mirrorable = !symmetric && !o.order && !setup.patterns && ![...voice].some(id => people.some(p => p.sectionId === id)) && layout.kind === 'lanes' && sh.points.length > 3 && sh.points.every(p => sh.points.some(q => Math.abs(q.x - (2 * axis - p.x)) < .05 && Math.abs(q.y - p.y) < .05));
      const one = run(symmetric);
      if (!mirrorable) return one;
      const halves = run('center-out');
      const key = (r: VoicedResult) => quick ? [0, 0, people.reduce((a, _, i) => a + dist2(from[i], sh.points[r.slotOf[i]]), 0)] : [weight(r.tally) + 2 * r.overs, r.tally.crossings, r.travel];
      const a = key(one), b = key(halves);
      return b[0] < a[0] || (b[0] === a[0] && (b[1] < a[1] || (b[1] === a[1] && b[2] < a[2]))) ? halves : one;
    } catch (e) { throw new ToolError(`voiced: ${(e as Error).message.replace(/^voiced: /, '')}`); }
  };
}
/** "Bass drums, Snares, Tenors, Cymbals, Side 2 to Side 1: 0 close passes in the move (next best of 4 voicings: 3)". */
function voicingText(project: Project, points: Point[], r: VoicedResult, people?: Performer[], opening = false): string {
  const name = (id: string) => project.sections.find(x => x.id === id)?.name ?? id;
  // On a block the layers fill rows in turn, so a bass line can straddle two rows: say so, and how to keep it whole.
  const straddle: string[] = [];
  if (people) for (const l of r.lanes.filter(x => x.kind === 'layers')) {
    const rowOf = (k: number) => Math.round(points[k].y * 4) / 4, rows = [...new Set(l.slots.map(rowOf))], widths = rows.map(y => l.slots.filter(k => rowOf(k) === y).length), width = Math.max(...widths);
    // Only a block has rows to straddle: rows at least three wide, all full but one (a scatter's dots each stand alone).
    if (rows.length < 2 || width < 3 || widths.filter(w => w === width).length < rows.length - 1) continue;
    let at = 0;
    for (const sec of l.sections) {
      const n = people.filter(p => p.sectionId === sec).length, run = l.slots.slice(at, at + n), spans = new Set(run.map(rowOf)).size, ahead = at; at += n;
      if (spans < 2 || !/bass drum|basses/i.test(name(sec))) continue;
      const before = l.sections.slice(0, l.sections.indexOf(sec)).map(x => name(x).toLowerCase()), listed = before.length > 1 ? `${before.slice(0, -1).join(', ')} and ${before[before.length - 1]}` : before.join('');
      const why = ahead % width ? `the ${ahead} ${listed ? `${listed} ` : ''}ahead of them end mid-row` : `${n} do not fill whole rows of ${width}`;
      straddle.push(`${name(sec)} straddle ${spans} rows (${n} on rows of ${width}: ${why}): place the bass line as its own line behind the block, or give the block files so the rows before it fill exactly`);
    }
  }
  const way = (l: VoicedResult['lanes'][number]) => {
    if (l.kind === 'symmetric') return ' from the centre out';
    if (l.kind === 'ring') return ' round the ring';
    if (l.kind === 'layers') return ' front to back';
    if (l.kind === 'columns') return ' Side 1 to Side 2';
    const a = points[l.slots[0]], b = points[l.slots[l.slots.length - 1]];
    if (!a || !b) return '';
    return Math.abs(b.x - a.x) >= Math.abs(b.y - a.y) ? (b.x >= a.x ? ', Side 1 to Side 2' : ', Side 2 to Side 1') : (b.y >= a.y ? ', back to front' : ', front to back');
  };
  const lanes = r.lanes.map((l, k) => `${r.lanes.length > 1 ? `rank ${k + 1} ` : ''}${l.sections.map(name).join(', ')}${way(l)}`).join('; ');
  const passes = (n: number, d: number) => `${n} close pass(es)${d ? ` (${d} danger)` : ''}`;
  // Set 1 has no move into it: the order follows where the sections stand, and there are no passes to count.
  if (opening) return `${lanes}: in the order the sections stand (Set 1 has no move into it)${straddle.length ? `; ${straddle.join('; ')}` : ''}`;
  const here = passes(r.tally.danger + r.tally.close, r.tally.danger) + (r.overs ? `, ${r.overs} over the stride limit` : '');
  // When sections mixed would pass clearly fewer people, say what keeping them together costs here.
  const p = r.plain, cleaner = p && (p.danger < r.tally.danger || (p.danger === r.tally.danger && p.passes + 2 < r.tally.danger + r.tally.close)) && p.overs <= r.overs;
  return `${lanes}: ${here} in the move as planned${straddle.length ? `; ${straddle.join('; ')}` : ''}${r.nextBest ? `; the next best of ${r.tried} voicings: ${passes(r.nextBest.passes, r.nextBest.danger)}${r.nextBest.overs ? `, ${r.nextBest.overs} over the stride limit` : ''}` : ''}${cleaner ? `; sections free to mix (nearest dot${r.lanes.length > 1 ? ' inside each rank, as section-ranks' : ', as min-travel'}) would pass ${passes(p!.passes, p!.danger)}: they stand split now, so keeping each section in one run costs crossings here` : ''}`;
}

/** Halfway placements of one call share one fraction of the way to their forms: the largest the stride allows at which the
 * picture (with everyone else where this call leaves them) keeps people 1.75 steps apart, so ranks do not pass each other. */
function halfwayPlans(s: Session, index: number, plans: Planned[]) {
  const half = plans.filter(p => p.halfway);
  if (!half.length) return;
  const project = s.project, fMax = Math.min(...half.map(p => p.halfway!.fMax)), inCall = new Set(plans.flatMap(p => p.people.map(x => x.id)));
  const fixedDots = [...project.performers.filter(p => !inCall.has(p.id) && !s.fixed.has(p.id)).map(p => project.sets[index].positions[p.id]), ...plans.filter(p => !p.halfway).flatMap(p => p.people.map((_, i) => p.points[p.slotOf[i]]))].filter(Boolean);
  const at = (f: number) => half.flatMap(p => p.halfway!.from.map((a, i) => { const b = p.halfway!.to[i]; return P(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f); }));
  const rule = 1.75 * STEP - 1e-6;
  const tightAt = (pts: Point[]) => { let n = 0; for (let i = 0; i < pts.length; i++) { for (let j = i + 1; j < pts.length; j++) if (dist(pts[i], pts[j]) < rule) n++; for (const o of fixedDots) if (dist(pts[i], o) < rule) n++; } return n; };
  let f = fMax, pts = at(f), tight = tightAt(pts);
  for (let k = 1; k <= 16 && tight; k++) { const g = fMax * (1 - .05 * k), q = at(g), t2 = tightAt(q); if (t2 < tight) { f = g; pts = q; tight = t2; } }
  let k = 0;
  for (const p of half) {
    p.points = pts.slice(k, k + p.people.length); k += p.people.length;
    p.fit = `halfway: everyone ${Math.round(100 * f)}% of the way to the ${p.halfway!.type}${f < fMax - 1e-9 ? ` (the stride allows ${Math.round(100 * fMax)}%, where the picture bunches up)` : ', as far as the longest travel allows'}${half.length > 1 ? ` (one fraction for ${half.map(h => h.name).join(' and ')})` : ''}${tight ? `; ${tight} pair(s) still closer than 1.75 steps` : ''}; place the form as asked in the next set`;
  }
}
/** Builds every placement for one set against the current project, without writing. */
export function planPlacements(s: Session, index: number, placements: Record<string, unknown>[]): Planned[] {
  const project = s.project, used = new Set<string>(), plans: Planned[] = [];
  let serial = 0;
  const existing = project.sets[index].liveFormations ?? [];
  // Who each placement takes, resolved up front so a voiced placement can judge its paths against the later ones' too.
  const groupsOf = placements.map((pl, n) => members(s, pl.members, `placements[${n}].members`, project.sets[Math.max(0, index - 1)].positions));
  placements.forEach((pl, n) => {
    const people = groupsOf[n];
    for (const p of people) { if (used.has(p.id)) throw new ToolError(`${p.label} is in two placements of the same call.`); used.add(p.id); }
    let spec = pl.shape as ShapeSpec;
    let strategy = String(pl.assign ?? 'min-travel');
    // voiced and battery keep sections together and choose their order from the move; ranks follow whole sections.
    const voicing = strategy === 'voiced' || strategy === 'battery';
    let setup: VoiceSetup | undefined;
    if (voicing) {
      setup = voiceSetup(project, people, fromPositions(project, index), spec, strategy === 'battery', pl.rankSections as string[][] | undefined, `placements[${n}]`);
      if (setup.laneSections) spec = { ...spec, ranks: setup.laneSections.length, rankCounts: setup.laneSections.map(list => people.filter(p => list.includes(p.sectionId)).length) };
    }
    const options: AssignOptions = { sectionOrder: pl.sectionOrder as string[] | undefined, pins: pl.pins as Record<string, unknown> | undefined, rankSections: pl.rankSections as string[][] | undefined, order: pl.order as string | undefined, voiceOrder: pl.voiceOrder as boolean | string[] | undefined };
    if (strategy === 'section-ranks') {
      const ranks = options.rankSections;
      if (!ranks?.length) throw new ToolError(`placements[${n}]: section-ranks needs rankSections, e.g. [["Sopranos","Mellophones"],["Baritones","Tubas"]] (front rank first).`);
      const ids = ranks.map(list => list.map(name => sectionIdOf(project, name, `placements[${n}].rankSections`))), flat = ids.flat();
      if (new Set(flat).size !== flat.length) throw new ToolError(`placements[${n}].rankSections lists a section twice.`);
      const missing = [...new Set(people.map(p => p.sectionId))].filter(id => !flat.includes(id));
      if (missing.length) throw new ToolError(`placements[${n}].rankSections leaves out ${missing.map(id => project.sections.find(x => x.id === id)!.name).join(', ')}; list every section in the placement.`);
      spec = { ...spec, ranks: ranks.length, rankCounts: ids.map(list => people.filter(p => list.includes(p.sectionId)).length) };
    }
    let shape = buildShape(project, spec, people.length, `placements[${n}].shape`);
    let voicedResult: VoicedResult | undefined;
    const voiced = voicing ? voicedPlanner(s, index, people, spec, setup!, options, sel => members(s, sel), () => othersFor(s, index, people, groupsOf.slice(n + 1).flat(), plans)) : undefined;
    const assignTo = (sh: ShapeResult, quick = false) => {
      if (!voiced) return assign(project, index, people, sh, strategy, options, sel => members(s, sel));
      const r = voiced(sh, quick); if (!quick) voicedResult = r; return r.slotOf;
    };
    let fitNote: string | undefined, fitOptions: FitOption[] | undefined, halfway: ((slotOf: number[]) => void) | undefined, halfwayOf: Planned['halfway'];
    if (pl.fit !== undefined && pl.fit !== false && index > 0) {
      const r = fitShape(s, project, index, people, shape, pl.fit as boolean | string | number, sh => assignTo(sh, true));
      shape = r.shape; fitNote = r.note;
      if (pl.fit === 'halfway' && r.limitOf) {
        // Each member goes as far toward their dot as their stride allows: a halfway picture the form can land from.
        const start = project.sets[index - 1].positions, C = project.moves[index - 1].counts;
        // One fraction for the whole group: the picture partway between where they stand and the form, so it still reads.
        // Decided after every placement is planned, with one fraction for all halfway placements (see halfwayPlans).
        halfway = slot => {
          const fMax = Math.min(1, ...people.map((p, i) => { const a = start[p.id], b = shape.points[slot[i]], d = dist(a, b); return d > 1e-9 ? r.limitOf!(p, b) * C * .98 / d : 1; }));
          halfwayOf = { from: people.map(p => start[p.id]), to: people.map((_, i) => shape.points[slot[i]]), fMax, type: spec.type };
          shape = { ...shape, points: halfwayOf.to, parts: [{ name: 'Halfway', slots: people.map((_, i) => i), reason: 'halfway dots' }] }; slot.forEach((_, i) => { slot[i] = i; });
        };
      } else if (r.need) fitOptions = fitOptionsFor(s.project, index, pl, spec, r);
      if (r.need && pl.fit === 'halfway' && !r.limitOf) fitNote = 'halfway: the form fits this move as asked';
    }
    const problems = shapeProblems(project, shape.points);
    if (problems.length) throw new ToolError(`placements[${n}] (${spec.type}): ${problems.join(' ')}`);
    const slotOf = assignTo(shape);
    if (halfway) halfway(slotOf);
    const baseName = String(pl.name ?? spec.name ?? `${spec.type[0].toUpperCase()}${spec.type.slice(1)}`);
    const forms: LiveFormation[] = [], noLive: string[] = [];
    const taken = [...existing.filter(f => !f.members.some(m => used.has(m.performerId))), ...plans.flatMap(p => p.forms)];
    if (pl.live !== false) shape.parts.forEach((part, k) => {
      const inPart = people.map((p, i) => ({ p, slot: slotOf[i] })).filter(x => part.slots.includes(x.slot));
      if (!part.live || inPart.length < 2) { if (part.reason && inPart.length > 1) noLive.push(`${part.name}: ${part.reason}`); return; }
      const name = uniqueLiveName([...taken, ...forms], shape.parts.length > 1 ? `${baseName} ${k + 1}` : baseName);
      const memberSlots = inPart.map(x => ({ performerId: x.p.id, slot: part.liveSlots![part.slots.indexOf(x.slot)] }));
      const live: LiveFormation = { id: `lf-${index + 1}-${Date.now().toString(36)}-${++serial}`, name, kind: part.live.kind, options: part.live.options, slotCount: part.live.slotCount, members: memberSlots.sort((a, b) => a.slot - b.slot),
        ...(part.live.bezier ? { bezier: part.live.bezier } : {}), ...(part.live.scatter ? { scatter: { ...part.live.scatter, pinnedSlots: [] } } : {}) };
      if (strategy === 'section-runs' || voicing) {
        const sections = new Set(inPart.map(x => x.p.sectionId));
        if (sections.size > 1) {
          const bySlot = memberSlots.map(m => ({ slot: m.slot, sectionId: people.find(p => p.id === m.performerId)!.sectionId }));
          live.assignmentConstraints = { pins: [], forbidden: [], sectionSlots: bySlot.sort((a, b) => a.slot - b.slot), roleSlots: [], roles: {}, unknownRoles: 'allow', orderedGroups: [] };
        }
      }
      const pinsHere = Object.keys((pl.pins ?? {}) as object).flatMap(sel => members(s, sel)).filter(p => inPart.some(x => x.p.id === p.id));
      if (pinsHere.length) {
        const c = live.assignmentConstraints ?? { pins: [], forbidden: [], sectionSlots: [], roleSlots: [], roles: {}, unknownRoles: 'allow' as const, orderedGroups: [] };
        c.pins = pinsHere.map(p => ({ performerId: p.id, slot: memberSlots.find(m => m.performerId === p.id)!.slot }));
        live.assignmentConstraints = c;
      }
      const positions: Record<string, Point> = Object.fromEntries(people.map((p, i) => [p.id, shape.points[slotOf[i]]]));
      try { validateLiveFormations([live], { ...project.sets[index].positions, ...positions }, project.field, project.performers, project.sections.map(x => x.id)); forms.push(live); }
      catch (e) { noLive.push(`${part.name}: ${(e as Error).message}`); }
    });
    plans.push({ name: baseName, people, points: shape.points, slotOf, description: halfway ? `halfway toward ${shape.description}` : shape.description, forms, noLive, strategy, ...(fitNote ? { fit: fitNote } : {}), ...(fitOptions ? { fitOptions } : {}), ...(halfwayOf ? { halfway: halfwayOf } : {}), ...(voicedResult ? { voicing: voicingText(project, shape.points, voicedResult, people, index === 0) } : {}), parts: shape.parts.map(part => ({ slots: part.slots, rank: part.rank ?? 0 })) });
  });
  halfwayPlans(s, index, plans);
  return plans;
}

function withoutMembers(set: DrillSet, ids: Set<string>): DrillSet {
  if (!set.liveFormations) return set;
  const shapes = set.liveFormations.flatMap(f => {
    const kept = f.members.filter(m => !ids.has(m.performerId));
    if (kept.length === f.members.length) return [f];
    if (!kept.length) return [];
    const constraints = f.assignmentConstraints ? pruneAssignmentConstraints(f.assignmentConstraints, kept) : undefined;
    const { assignmentConstraints: _c, ...rest } = f;
    return [{ ...rest, members: kept, ...(constraints ? { assignmentConstraints: constraints } : {}), ...(f.scatter ? { scatter: { ...f.scatter, pinnedSlots: f.scatter.pinnedSlots.filter(slot => kept.some(m => m.slot === slot)) } } : {}) }];
  });
  const { liveFormations: _old, ...plain } = set;
  return shapes.length ? { ...plain, liveFormations: shapes } : plain;
}

/** Applies planned placements to a draft project. */
export function applyPlans(draft: Project, index: number, plans: Planned[], keepPaths = false): string[] {
  const updates: Record<string, Point> = {}, ids = new Set<string>();
  for (const plan of plans) plan.people.forEach((p, i) => { updates[p.id] = plan.points[plan.slotOf[i]]; ids.add(p.id); });
  const notes = placeDots(draft, index, updates, { keepPaths });
  let set = withoutMembers(draft.sets[index], ids);
  const forms = plans.flatMap(p => p.forms);
  if (forms.length) set = { ...set, liveFormations: [...(set.liveFormations ?? []), ...forms] };
  draft.sets[index] = set;
  return notes;
}

export function moveReport(original: Project, index: number, focus?: Set<string>, s?: Session) {
  if (index === 0) return undefined;
  const project = s ? judged(s, index - 1, original) : original;
  const lintNotes = s ? moveLintWarnings(s, original, index).filter(w => !focus || w.performers.some(l => original.performers.some(p => p.label === l && focus.has(p.id)))) : [];
  const stats = trackStats(project, index - 1), label = new Map(project.performers.map(p => [p.id, p])), pulse = pulseAt(project, setStartCount(project, index - 1) + project.moves[index - 1].counts / 2);
  const relevant = focus ? stats.filter(t => focus.has(t.id)) : stats;
  const worst = [...relevant].sort((a, b) => b.peakStride - a.peakStride).slice(0, 5);
  const conflicts = moveConflicts(project, index - 1, 4).filter(c => !focus || focus.has(c.a) || focus.has(c.b));
  const overStride = relevant.filter(t => t.peakStride > resolveAnalysisRules(project, index - 1, label.get(t.id)!).maximumStride + 1e-6);
  return {
    counts: project.moves[index - 1].counts,
    largestSteps: worst.filter(t => t.distance > .01).map(t => ({ performer: label.get(t.id)!.label, travelYards: Math.round(t.distance * 100) / 100, stepSize: stepText(t.peakStride, pulse), direction: t.direction })),
    ...(pulse !== 1 ? { countsPerStep: Math.round(pulse * 100) / 100 } : {}),
    bySection: sectionStrides(project, index - 1).filter(x => !focus || project.performers.some(p => focus.has(p.id) && project.sections.find(s => s.name === x.section)?.id === p.sectionId)),
    overStrideRule: overStride.length ? labels(overStride.map(t => label.get(t.id)!)) : undefined,
    closeCalls: conflicts.slice(0, 8).map(c => ({ pair: `${label.get(c.a)!.label}/${label.get(c.b)!.label}`, yards: Math.round(c.distance * 100) / 100, atCount: Math.round(c.at * 4) / 4 })),
    closeCallCount: conflicts.length,
    ...(lintNotes.length ? { lint: lintNotes.map(w => `${w.rule}: ${w.rationale}`) } : {}),
  };
}

/** Spacing along each part of the shape (neighbouring slots) and between ranks, in yards. */
function alongAndRanks(plan: Planned) {
  const used = new Set(plan.slotOf), along: number[] = [], ranks: number[] = [];
  for (const part of plan.parts) { const slots = part.slots.filter(k => used.has(k)); for (let k = 1; k < slots.length; k++) along.push(dist(plan.points[slots[k - 1]], plan.points[slots[k]])); }
  const byRank = new Map<number, number[]>(); plan.parts.forEach(part => byRank.set(part.rank, [...(byRank.get(part.rank) ?? []), ...part.slots.filter(k => used.has(k))]));
  for (const [rank, slots] of byRank) { const front = byRank.get(rank - 1); if (!front?.length) continue; for (const k of slots) ranks.push(Math.min(...front.map(f => dist(plan.points[k], plan.points[f])))); }
  const stat = (v: number[]) => v.length ? { min: steps(Math.min(...v)), mean: steps(v.reduce((a, b) => a + b, 0) / v.length), max: steps(Math.max(...v)) } : undefined;
  return { along: stat(along), ranks: stat(ranks) };
}

function report(project: Project, index: number, plans: Planned[]) {
  return plans.map(plan => {
    const pts = plan.people.map((_, i) => plan.points[plan.slotOf[i]]), st = intervalStats(pts), gap = minPairDistance(pts), spacing = alongAndRanks(plan);
    const rule = Math.min(...plan.people.map(p => resolveAnalysisRules(project, Math.max(0, index - 1), p).minimumSpacing));
    return {
      name: plan.name, members: plan.people.length, shape: plan.description, assign: plan.strategy,
      intervalSteps: { min: steps(st.min), mean: steps(st.mean), max: steps(st.max) }, ...(spacing.along ? { alongFormSteps: spacing.along } : {}), ...(spacing.ranks ? { rankSpacingSteps: spacing.ranks } : {}),
      ...(gap.distance < rule - 1e-6 && pts.length > 1 ? { tooClose: `${plan.people[gap.pair[0]].label}/${plan.people[gap.pair[1]].label} ${Math.round(gap.distance * 100) / 100} yd apart (rule ${rule} yd)` } : {}),
      liveFormations: plan.forms.map(f => f.name), ...(plan.noLive.length ? { notLive: plan.noLive } : {}), ...(plan.fit ? { fit: plan.fit } : {}), ...(plan.fitOptions ? { fitOptions: plan.fitOptions } : {}), ...(plan.voicing ? { voicing: plan.voicing } : {}),
      endpoints: plan.people.length > 1 ? { first: `${plan.people[plan.slotOf.indexOf(Math.min(...plan.slotOf))].label} at ${describe(project, plan.points[Math.min(...plan.slotOf)])}`, last: `${plan.people[plan.slotOf.indexOf(Math.max(...plan.slotOf))].label} at ${describe(project, plan.points[Math.max(...plan.slotOf)])}` } : undefined,
    };
  });
}

/** Staggers the placed sections (who leaves first, who holds) when that clears close passes; writes into the draft. */
/** The lint's verdict on one move, to judge a re-timing on the move as written: close-pass pairs and the performers in
 * step-size warnings. A tool that re-times a move keeps the result only if neither goes up. */
export function moveLintCount(s: Session, project: Project, index: number): { passes: number; steps: number } {
  const w = moveLintWarnings(s, project, index);
  return { passes: w.filter(x => x.rule === 'close-pass').reduce((a, x) => a + Number(x.data?.count ?? (x.data?.pairs as unknown[] | undefined)?.length ?? 0), 0), steps: w.filter(x => x.rule === 'step-size').reduce((a, x) => a + x.performers.length, 0) };
}
/** The project with one move's paths copied, so a re-timing can be tried on it. */
export const withMoveCopy = (project: Project, mi: number): Project => ({ ...project, moves: project.moves.map((m, k) => k === mi ? { ...m, paths: { ...m.paths } } : m) });

export function sequencePlaced(s: Session, draft: Project, index: number, ids: string[], names?: Map<string, string>) {
  const mi = index - 1, jp = judged(s, mi, draft), label = new Map(draft.performers.map(p => [p.id, p]));
  const keyOf = (p: Performer) => names?.get(p.id) ?? draft.sections.find(x => x.id === p.sectionId)?.name ?? p.sectionId;
  const groups = sequenceGroups(jp, index, ids, (p, a, b) => stepLimitFor(s, draft, mi, p, a, b) ?? resolveAnalysisRules(jp, mi, p).maximumStride, keyOf);
  if (!groups.length) return { applied: false, text: 'nobody placed here travels straight in the move', closePassesBefore: 0, closePassesAfter: 0 };
  // Only the sections in close passes are staggered (and any the stagger brings into new ones); the rest travel as written.
  const found = planInvolved(draft.moves[mi].counts, groups, moversOf(jp, index, new Set(groups.flatMap(g => g.members.map(m => m.id)))), sequenceDelays(draft, index));
  if (!found) return { applied: false, text: 'no close passes to clear', closePassesBefore: 0, closePassesAfter: 0 };
  // Members still in close passes after the section plan are re-timed one by one.
  const others = moversOf(jp, index, new Set(found.groups.flatMap(g => g.members.map(m => m.id))));
  const plan = refineMembers(draft.moves[mi].counts, found.groups, found.plan, others), all = { groups: found.groups };
  const before = plan.before.danger + plan.before.close, after = plan.after.danger + plan.after.close;
  // Kept only when it adds neither dangers nor close passes, by the plan's own count and by the lint on the move as written.
  let applied = plan.after.danger <= plan.before.danger && after <= before && weight(plan.after) < weight(plan.before) && (plan.steps.length > 0 || !!plan.members), lintWorse = false;
  if (applied) {
    const trial = withMoveCopy(draft, mi); applySequence(trial, index, all.groups, plan.steps, plan.members);
    const was = moveLintCount(s, draft, index), now = moveLintCount(s, trial, index);
    if (now.passes > was.passes || now.steps > was.steps) { applied = false; lintWorse = true; }
  }
  if (process.env.SQUIDWARE_DEBUG_SEQ) process.stderr.write(`sequence ${index + 1}: groups ${found.groups.map(g => `${g.name}(${g.members.length})`).join(' ')} steps ${JSON.stringify(plan.steps)} members ${JSON.stringify(plan.members ?? {})} before ${JSON.stringify(plan.before)} after ${JSON.stringify({ ...plan.after, pairs: plan.after.pairs?.slice(0, 6) })}\n`);
  if (applied) applySequence(draft, index, all.groups, plan.steps, plan.members);
  const extra = plan.members ? Object.entries(plan.members).map(([id, [a, b]]) => `${label.get(id)!.label} travels counts ${a} to ${b}`) : [];
  const text = applied ? [plan.steps.length ? sequenceText(plan.steps, all.groups.map(g => g.name)) : '', ...extra].filter(Boolean).join('; ') : lintWorse ? 'the best stagger found would add close passes or step-size warnings on the move as written, so the timing is unchanged' : before ? 'no stagger of these sections lowers the close passes without adding others' : 'no close passes to clear';
  return { applied, text, closePassesBefore: before, closePassesAfter: applied ? after : before, ...(applied ? { calls: [...plan.steps.map(st => ({ tool: 'move_schedule', args: { set: index + 1, members: all.groups.find(g => g.name === st.group)!.members.map(m => label.get(m.id)!.label), pattern: st.mode, counts: st.counts } })), ...Object.entries(plan.members ?? {}).map(([id, [a, b]]) => ({ tool: 'move_schedule', args: { set: index + 1, members: label.get(id)!.label, pattern: 'window', start: a, end: b } }))] } : {}) };
}

async function place(args: Record<string, unknown>, ctx: Context, preview: boolean): Promise<ToolOutput> {
  const s = sessionOf(ctx, args), index = setIndex(s.project, args.set);
  const placements = args.placements as Record<string, unknown>[];
  const plans = planPlacements(s, index, placements);
  if (args.sequence && index === 0) throw new ToolError('sequence staggers the move into a set; Set 1 has no incoming move.');
  // Sections named once by section; a section split across placements is named by placement too.
  const names = new Map<string, string>();
  if (args.sequence) {
    const seen = new Map<string, Set<string>>();
    for (const plan of plans) for (const p of plan.people) seen.set(p.sectionId, (seen.get(p.sectionId) ?? new Set()).add(plan.name));
    for (const plan of plans) for (const p of plan.people) { const sec = s.project.sections.find(x => x.id === p.sectionId)?.name ?? p.sectionId; names.set(p.id, seen.get(p.sectionId)!.size > 1 ? `${sec} (${plan.name})` : sec); }
  }
  let project: Project, notes: string[], sequence: ReturnType<typeof sequencePlaced> | undefined;
  const placeAll = (draft: Project) => { const n = applyPlans(draft, index, plans, !!args.keepPaths); if (args.sequence) sequence = sequencePlaced(s, draft, index, plans.flatMap(p => p.people.map(x => x.id)), names); return n; };
  if (preview) {
    const draft = structuredClone(s.project); notes = placeAll(draft);
    project = draft;
    try { (await import('../../domain')).validateProject(draft); } catch (e) { throw new ToolError(`This placement would not validate: ${(e as Error).message}`); }
  } else {
    const label = `Place ${plans.map(p => `${p.name} (${p.people.length})`).join(', ')} in ${setLabel(s.project, index)}`;
    ({ project, notes } = edit(s, label, placeAll));
  }
  const focus = new Set(plans.flatMap(p => p.people.map(x => x.id)));
  const data = { set: setFacts(project, index), placements: report(project, index, plans), incomingMove: moveReport(project, index, focus, s), ...(sequence ? { sequence } : {}), ...(notes.length ? { notes } : {}), preview };
  const images = args.image ? [await renderSetImage(project, index, { paths: index > 0 ? 'incoming' : 'none', width: Number(args.imageWidth ?? 1100) })] : undefined;
  const worst = data.incomingMove?.largestSteps[0];
  const tight = data.placements.filter(x => 'tooClose' in x).map(x => `${x.name}: ${(x as { tooClose: string }).tooClose}`);
  const voicings = data.placements.filter(x => 'voicing' in x && x.voicing).map(x => `${x.name}: ${(x as { voicing: string }).voicing}`);
  return { summary: `${preview ? 'Preview' : 'Placed'} ${data.placements.map(x => `${x.name} (${x.members}${x.members > 1 ? `, ${'alongFormSteps' in x && x.alongFormSteps ? `${x.alongFormSteps.mean} steps along` : `${x.intervalSteps.mean} steps`}${'rankSpacingSteps' in x && x.rankSpacingSteps ? `, ranks ${x.rankSpacingSteps.mean} steps apart` : ''}` : ''}${'fit' in x && x.fit ? `; ${x.fit}` : ''}${'fitOptions' in x && x.fitOptions ? `; what would work (calls in fitOptions): ${(x.fitOptions as FitOption[]).map(o => o.change).join(' | ')}` : ''})`).join(', ')} in ${setLabel(project, index)}${worst ? `; largest step ${worst.stepSize} (${worst.performer})` : ''}${data.incomingMove?.closeCallCount ? `; ${data.incomingMove.closeCallCount} close call(s) in the move` : ''}${data.incomingMove?.lint?.length ? `; lint: ${data.incomingMove.lint.length} warning(s) in the move (${data.incomingMove.lint.map(l => l.split(':')[0]).join(', ')})` : ''}${tight.length ? `. TOO TIGHT: ${tight.join('; ')}` : ''}.${voicings.length ? ` Voicing: ${voicings.join(' | ')}.` : ''}${sequence ? ` Sequence: ${sequence.text}${sequence.applied ? ` (close passes ${sequence.closePassesBefore} → ${sequence.closePassesAfter})` : ''}.` : ''}`, data, images };
}


/** Pairs of the group's sections that stand interleaved in a set (their spans overlap both ways, members alternating along their rows). */
function mixedSections(project: Project, setIndexFrom: number, people: Performer[]): [string, string][] {
  const pos = project.sets[setIndexFrom].positions, name = (id: string) => project.sections.find(x => x.id === id)?.name ?? id;
  const bySec = new Map<string, Point[]>(); for (const p of people) { const q = pos[p.id]; if (q) bySec.set(p.sectionId, [...(bySec.get(p.sectionId) ?? []), q]); }
  const ids = [...bySec.keys()], out: [string, string][] = [];
  const span = (v: number[]) => [Math.min(...v), Math.max(...v)];
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const A = bySec.get(ids[i])!, B = bySec.get(ids[j])!; if (A.length < 2 || B.length < 2) continue;
    const [ax0, ax1] = span(A.map(q => q.x)), [bx0, bx1] = span(B.map(q => q.x)), [ay0, ay1] = span(A.map(q => q.y)), [by0, by1] = span(B.map(q => q.y));
    const ox = Math.min(ax1, bx1) - Math.max(ax0, bx0), oy = Math.min(ay1, by1) - Math.max(ay0, by0);
    // Overlapping side to side by most of the narrower span and sharing a row front to back.
    if (ox > .6 * Math.min(ax1 - ax0, bx1 - bx0) && oy > -.3 && ox > 0) out.push([name(ids[i]), name(ids[j])]);
  }
  return out;
}
interface FeatureOption { assign?: string; offset?: Point; sequence?: boolean }
interface Measure { danger: number; stride: number; lint: number; rules?: string[] }
interface Staged { project: Project; featured: Performer[]; plans?: Planned[]; voicing?: string; sequence?: ReturnType<typeof sequencePlaced>; lane: ReturnType<typeof openLane> }
/** How far an option strays from what was asked: assignment, then stagger, then offset. */
const cost = (o: FeatureOption) => (o.assign && !['voiced', 'battery'].includes(o.assign) ? 0 : o.assign ? 1 : 0) + (o.sequence ? 2 : 0) + (o.offset ? Math.hypot(o.offset.x, o.offset.y) : 0);
/** A shape spec moved by d yards: every point it names (centre, ends, apex, vertices, region). */
export function shiftSpec(project: Project, spec: ShapeSpec, d: Point): ShapeSpec {
  const mv = (q: unknown, k: string) => { const p = point(project, q as never, k); return { x: Math.round((p.x + d.x) * 1000) / 1000, y: Math.round((p.y + d.y) * 1000) / 1000 }; };
  const out: ShapeSpec = { ...spec };
  for (const k of ['center', 'from', 'to', 'apex', 'through'] as const) if (spec[k] !== undefined) (out as unknown as Record<string, unknown>)[k] = mv(spec[k], k);
  if (spec.points) out.points = spec.points.map((q, i) => mv(q, `points[${i}]`));
  if (spec.region) out.region = { ...spec.region, ...(spec.region.center ? { center: mv(spec.region.center, 'region.center') } : {}), ...(spec.region.from ? { from: mv(spec.region.from, 'region.from') } : {}), ...(spec.region.to ? { to: mv(spec.region.to, 'region.to') } : {}), ...(spec.region.points ? { points: spec.region.points.map((q, i) => mv(q, `region.points[${i}]`)) } : {}) };
  if (spec.parts) out.parts = spec.parts.map(part => shiftSpec(project, part, d));
  return out;
}
/** Close passes and steps over the limit in the moves into and out of a set, from the fast model (for screening options). */
function quickScore(s: Session, project: Project, index: number): number {
  let total = 2 * crampedPairs(s, project, index).length;
  for (const k of [index, index + 1]) {
    if (k < 1 || k >= project.sets.length) continue;
    const jp = judged(s, k - 1, project), movers = moversOf(jp, k, new Set()), C = project.moves[k - 1].counts;
    total += weight(tally(movers, []));
    for (const p of project.performers) {
      if (s.fixed.has(p.id)) continue;
      const a = project.sets[k - 1].positions[p.id], b = project.sets[k].positions[p.id]; if (!a || !b || project.moves[k - 1].paths[p.id]) continue;
      const lim = stepLimitFor(s, project, k - 1, p, a, b) ?? resolveAnalysisRules(jp, k - 1, p).maximumStride;
      if (dist(a, b) / C > lim) total += 2;
    }
  }
  return total;
}
/** Opens the lane in front of the featured members in a staged project: who slides where, and what that costs. */
function openLane(s: Session, staged: Project, index: number, featured: Performer[], margin: number) {
  const pos = staged.sets[index].positions, ids = new Set(featured.map(p => p.id)), gap = 2 * STEP;
  const fx = featured.map(p => pos[p.id].x), x0 = Math.min(...fx) - margin, x1 = Math.max(...fx) + margin, front = Math.min(...featured.map(p => pos[p.id].y)), cx = (x0 + x1) / 2;
  const others = staged.performers.filter(p => !ids.has(p.id) && !s.fixed.has(p.id));
  const ahead = others.filter(p => pos[p.id].y > front + .5), blockers = ahead.filter(p => pos[p.id].x > x0 && pos[p.id].x < x1);
  const text = `between ${describe(staged, P(x0, front))} and ${describe(staged, P(x1, front))}`;
  // The blockers on each side of the lane's centre slide out together, and anyone they would run into at that depth
  // slides with them (a cascade), so forms in front stay whole and people far from the lane stay put.
  const updates: Record<string, Point> = {};
  const slide = (side: -1 | 1) => {
    const mine = blockers.filter(p => side < 0 ? pos[p.id].x < cx : pos[p.id].x >= cx); if (!mine.length) return { count: 0, shift: 0 };
    const shift = Math.max(...mine.map(p => side < 0 ? pos[p.id].x - x0 : x1 - pos[p.id].x)) + gap / 2, group = new Set(mine.map(p => p.id));
    for (let grew = true; grew;) {
      grew = false;
      for (const p of ahead) {
        if (group.has(p.id) || (side < 0 ? pos[p.id].x >= cx : pos[p.id].x < cx)) continue;
        if ([...group].some(id => Math.abs(pos[id].y - pos[p.id].y) < gap && Math.abs(pos[id].x + side * shift - pos[p.id].x) < gap)) { group.add(p.id); grew = true; }
      }
    }
    for (const id of group) updates[id] = P(pos[id].x + side * shift, pos[id].y);
    return { count: group.size, shift };
  };
  const l = slide(-1), r = slide(1);
  const off = Object.entries(updates).filter(([, q]) => q.x < .5 || q.x > staged.field.width - .5).map(([id]) => staged.performers.find(p => p.id === id)!.label);
  const still = staged.performers.filter(p => !updates[p.id] && !s.fixed.has(p.id)).map(p => pos[p.id]);
  const crowd = Object.entries(updates).filter(([, q]) => still.some(t => dist(t, q) < gap * .8)).map(([id]) => staged.performers.find(p => p.id === id)!.label);
  const moved = Object.entries(updates).map(([id, q]) => ({ id, text: `${staged.performers.find(p => p.id === id)!.label} ${Math.round(Math.abs(q.x - pos[id].x) * 10) / 10} yd to ${q.x < pos[id].x ? 'Side 1' : 'Side 2'}` }));
  const shift = `${l.count ? `${l.count} slide ${Math.round(l.shift * 10) / 10} yd toward Side 1` : ''}${l.count && r.count ? ' and ' : ''}${r.count ? `${r.count} slide ${Math.round(r.shift * 10) / 10} yd toward Side 2` : ''}`;
  return { updates, off, crowd, moved, shift, text, box: { fromX: x0, toX: x1, frontOf: front } };
}
/** One way of staging the feature on a copy: its placement (assignment, offset), the lane, and an optional staggered entrance. */
function stageFeature(s: Session, index: number, args: Record<string, unknown>, margin: number, opt: FeatureOption): Staged {
  const original = s.project;
  let plans: Planned[] | undefined, staged = original;
  if (args.shape) {
    const shape = opt.offset && (opt.offset.x || opt.offset.y) ? shiftSpec(original, args.shape as ShapeSpec, opt.offset) : args.shape;
    const placement: Record<string, unknown> = { members: args.members, shape, name: 'Feature' };
    for (const k of ['rankSections', 'sectionOrder', 'order', 'pins'] as const) if (args[k] !== undefined) placement[k] = args[k];
    if (opt.assign) placement.assign = opt.assign;
    // rankSections and order belong to section assignments; drop what the alternative cannot take.
    if (!['section-ranks', 'voiced', 'battery'].includes(String(placement.assign))) delete placement.rankSections;
    if (placement.assign === 'battery') { delete placement.rankSections; delete placement.order; }
    plans = planPlacements(s, index, [placement]);
    staged = structuredClone(original); applyPlans(staged, index, plans, false);
  }
  const featured = members(s, args.members, 'members', staged.sets[index].positions);
  const lane = openLane(s, staged, index, featured, margin);
  if (lane.off.length && !args.shape) throw new ToolError(`Opening the lane would push ${labels(lane.off.map(l2 => ({ label: l2 }) as Performer), 6)} off the field. Narrow the margin, move the feature toward the centre, or clear the lane in an earlier set.`);
  const project = structuredClone(staged); if (lane.moved.length) placeDots(project, index, lane.updates);
  const sequence = opt.sequence && index > 0 ? sequencePlaced(s, project, index, featured.map(p => p.id)) : undefined;
  return { project, featured, plans, lane, ...(plans?.[0]?.voicing ? { voicing: plans[0].voicing } : {}), ...(sequence ? { sequence } : {}) };
}

export const formTools: Tool<Context>[] = [
  {
    name: 'form_place', title: 'Place forms',
    description: 'Shapes one set: each placement puts a group on a shape (line, arc, circle, block, box, wedge, curve, wave, spiral, scatter, cluster, union…) with an assignment strategy, as editable live formations. Members not named keep their dots. Reports interval in steps, spacing problems, and the incoming move’s step sizes and close calls. Incoming individual paths of moved members are cleared and group movement touching them is removed (keepPaths keeps the paths). image: true returns a chart.',
    inputSchema: S.obj({ session, set: setRef, placements: S.arr(placementSchema, 'One entry per group.', { minItems: 1 }), keepPaths: S.bool(), sequence: S.bool('Stagger the placed sections when that clears close passes: picks which sections leave first and which hold or arrive early (move_schedule late or early), within each member\'s stride limit, and reports the plan, e.g. "Snares leave first; Bass drums hold 4".'), image: S.bool('Return a PNG chart of the result.'), imageWidth: S.int() }, ['session', 'set', 'placements']),
    run: (args, ctx) => place(args, ctx, false),
  },
  {
    name: 'form_preview', title: 'Preview forms',
    description: 'Same inputs as form_place, nothing written: returns the intervals, live formations, step sizes and close calls (and an image with image: true).',
    inputSchema: S.obj({ session, set: setRef, placements: S.arr(placementSchema, undefined, { minItems: 1 }), keepPaths: S.bool(), sequence: S.bool('As form_place.'), image: S.bool(), imageWidth: S.int() }, ['session', 'set', 'placements']),
    annotations: { readOnlyHint: true },
    run: (args, ctx) => place(args, ctx, true),
  },
  {
    name: 'dots_set', title: 'Place individual dots',
    description: 'Puts named performers on exact spots in a set (drill coordinates or yards), e.g. {"S1": "S2 4 outside 45, 6 in front of FH"}. Members leave live formations they no longer match.',
    inputSchema: S.obj({ session, set: setRef, dots: { type: 'object', additionalProperties: pointS, description: 'Map of performer label → point.' }, keepPaths: S.bool() }, ['session', 'set', 'dots']),
    run(args, ctx) {
      const s = sessionOf(ctx, args), index = setIndex(s.project, args.set), updates: Record<string, Point> = {};
      for (const [sel, target] of Object.entries(args.dots as Record<string, unknown>)) {
        const who = members(s, sel); if (who.length !== 1) throw new ToolError(`“${sel}” must name one performer.`);
        const q = point(s.project, target as never, `dots.${sel}`);
        if (q.x < 0 || q.y < 0 || q.x > s.project.field.width || q.y > s.project.field.height) throw new ToolError(`${sel}: ${describe(s.project, q)} is off the field.`);
        updates[who[0].id] = q;
      }
      const { project, notes } = edit(s, `Place ${Object.keys(updates).length} dot(s) in ${setLabel(s.project, index)}`, draft => placeDots(draft, index, updates, { keepPaths: !!args.keepPaths }));
      return { summary: `Placed ${Object.keys(updates).length} dot(s).`, data: { dots: Object.fromEntries(Object.entries(updates).map(([id, q]) => [project.performers.find(p => p.id === id)!.label, { ...yardsOut(q), drill: describe(project, q) }])), incomingMove: moveReport(project, index, new Set(Object.keys(updates)), s), ...(notes.length ? { notes } : {}) } };
    },
  },
  {
    name: 'dots_shift', title: 'Shift dots',
    description: 'Moves performers in a set by a relative amount, in steps or yards along field axes: {forward: 4} (toward the audience), back, toward "side 1"/"side 2" (left/right on the chart). The whole group must stay on the field.',
    inputSchema: S.obj({ session, set: setRef, members: memberSel, forward: shiftS, back: shiftS, side1: shiftS, side2: shiftS, unit: S.enum(['steps', 'yards'], 'Unit for bare numbers (default steps).'), keepPaths: S.bool() }, ['session', 'set', 'members']),
    run(args, ctx) {
      const s = sessionOf(ctx, args), index = setIndex(s.project, args.set), unit = (args.unit as 'steps' | 'yards') ?? 'steps';
      const v = (k: string) => args[k] === undefined ? 0 : length(args[k] as never, unit, k);
      const dx = v('side2') - v('side1'), dy = v('forward') - v('back');
      const people = members(s, args.members, 'members', s.project.sets[index].positions), updates: Record<string, Point> = {};
      for (const p of people) { const q = s.project.sets[index].positions[p.id], r = P(q.x + dx, q.y + dy); if (r.x < 0 || r.y < 0 || r.x > s.project.field.width || r.y > s.project.field.height) throw new ToolError(`${p.label} would leave the field (${describe(s.project, r)}); the whole shift was rejected.`); updates[p.id] = r; }
      const { project, notes } = edit(s, `Shift ${people.length} dot(s) in ${setLabel(s.project, index)}`, draft => placeDots(draft, index, updates, { keepPaths: !!args.keepPaths }));
      return { summary: `Shifted ${people.length} performer(s) ${Math.round(Math.hypot(dx, dy) / STEP * 100) / 100} steps.`, data: { incomingMove: moveReport(project, index, new Set(people.map(p => p.id)), s), ...(notes.length ? { notes } : {}) } };
    },
  },
  {
    name: 'feature_stage', title: 'Stage a feature',
    description: 'Gives a featured group a clear view to the audience in a set: optionally places the featured members first (shape and assignment, as form_place), then opens the picture in front of them like a curtain: everyone standing in front of the feature slides out to Side 1 or Side 2 together, just far enough to clear the lane (the feature’s width plus margin each side), so forms in front stay intact and keep their intervals. The feature’s own placement and the lane are checked together before anything is kept. If they would add a danger, a step-size finding or a lint warning to the move into or out of the set, it looks for a way through: the other section-keeping assignments (voiced, battery for drums), a staggered entrance (the featured sections leave in turn) and small offsets of the shape; the best option that adds nothing is applied and named, and if none does, nothing changes and the report lists the closest options with their numbers and the exact call for each (force: true keeps the feature as asked anyway). Only the people a blocker would run into slide with it. The fixed front ensemble is ignored.',
    inputSchema: S.obj({ session, set: setRef, members: { ...memberSel, description: 'The featured performers.' }, shape: shapeSchema, assign: S.str('Assignment for shape (default min-travel).'), rankSections: { description: 'With assign "section-ranks" or "voiced": section names per rank, front first (as form_place).' }, sectionOrder: S.arr(S.str(), 'With section assignments: section order (as form_place).'), order: S.str('With section-runs: order along the shape (as form_place).'), margin: { ...lengthS, description: 'Clear space beside the feature, each side (default 2 yd).' }, pins: { description: 'With shape: pin performers to slots or points (as form_place).' }, sequence: S.bool('Stagger the featured sections’ entrance (as form_place sequence).'), search: S.bool('When the feature as given would make the moves worse, look for a way through (default true).'), image: S.bool('Return a render of the set after the change.'), imageWidth: S.int('Image width in pixels.'), preview: S.bool('Report without changing the show.'), force: S.bool('Keep the change even if it makes a move worse.') }, ['session', 'set', 'members']),
    async run(args, ctx) {
      const s = sessionOf(ctx, args), index = setIndex(s.project, args.set), original = s.project;
      const margin = args.margin === undefined ? 2 : length(args.margin as never, 'yards', 'margin');
      const moves = [index, index + 1].filter(k => k >= 1 && k < original.sets.length);
      const measure = async (pr: Project): Promise<Measure> => { let danger = 0, stride = 0, lint = 0; const rules: string[] = []; for (const k of moves) { const r2 = await analyzeMove(pr, k, undefined, undefined, s); danger += r2.issues.filter(i => i.severity === 'danger').length; stride += r2.issues.filter(i => i.type === 'stride').length; const w = moveLintWarnings(s, pr, k); lint += w.length; rules.push(...w.map(x => `${x.rule} into Set ${k + 1}`)); }
        // The picture itself: people standing too close in the set (drill_lint cramped and guard spacing).
        const tight = crampedPairs(s, pr, index); if (tight.length) { lint++; rules.push(`cramped in Set ${index + 1} (${tight.slice(0, 3).join(', ')})`); }
        return { danger, stride, lint, rules }; };
      const tryIt = (opt: FeatureOption) => stageFeature(s, index, args, margin, opt);
      // Lint warnings name the rules that are new, so the next call can aim at them.
      const newRules = (b: Measure, a: Measure) => { const left = [...(b.rules ?? [])]; return (a.rules ?? []).filter(r => { const k = left.indexOf(r); if (k >= 0) { left.splice(k, 1); return false; } return true; }); };
      const worseOf = (before: Measure, after: Measure, crowd: string[]) => [after.danger > before.danger ? `dangers ${before.danger} → ${after.danger}` : '', after.stride > before.stride ? `step-size findings ${before.stride} → ${after.stride}` : '', after.lint > before.lint ? `lint warnings ${before.lint} → ${after.lint} (${newRules(before, after).join(', ')})` : '', crowd.length ? `${crowd.length} would stand within 2 steps of someone (${crowd.slice(0, 6).join(', ')})` : ''].filter(Boolean);
      const asked: FeatureOption = { assign: args.assign as string | undefined, sequence: !!args.sequence };
      const first = tryIt(asked);
      const featured = first.featured;
      if (!args.shape && !first.lane.moved.length) return { summary: `Nobody stands in front of the feature (${labels(featured, 8)}) ${first.lane.text}.`, data: { lane: first.lane.box, moved: [] } };
      const before = await measure(original), after = await measure(first.project);
      const worse = worseOf(before, after, first.lane.crowd);
      const facts = (st: Staged, a: Measure, w: string[]) => ({ lane: st.lane.box, moved: st.lane.moved, before, after: a, ...(st.sequence?.applied ? { sequence: st.sequence.text } : {}), ...(st.voicing ? { voicing: st.voicing } : {}), ...(w.length ? { worse: w } : {}) });
      const what = (st: Staged) => args.shape ? (st.lane.moved.length ? 'placing the feature and opening the lane' : 'placing the feature') : 'opening the lane';
      const commit = async (st: Staged, a: Measure, w: string[], note = '') => {
        const done = edit(s, `Stage the feature (${labels(featured, 4)}) in ${setLabel(original, index)}`, draft => { draft.sets = st.project.sets; draft.moves = st.project.moves; }).project;
        const images = args.image ? [await renderSetImage(done, index, { paths: index > 0 ? 'incoming' : 'none', width: Number(args.imageWidth ?? 1100) })] : undefined;
        return { summary: `${note}${args.shape ? `Placed the feature (${labels(featured, 8)})${st.lane.moved.length ? ' and opened' : ''}` : 'Opened'}${st.lane.moved.length ? ` the lane in front of it: ${st.lane.shift}` : ''}${st.sequence?.applied ? `; staggered entrance: ${st.sequence.text}` : ''}. Moves into and out of the set: dangers ${before.danger} → ${a.danger}, step-size findings ${before.stride} → ${a.stride}, lint warnings ${before.lint} → ${a.lint}${w.length ? ` (kept with force: ${w.join('; ')})` : ''}.`, data: { ...facts(st, a, w), incomingMove: moveReport(done, index, new Set([...st.lane.moved.map(m => m.id), ...featured.map(p => p.id)]), s) }, images };
      };
      if (args.preview && !worse.length) return { summary: `Would ${what(first).replace('placing', 'place').replace('opening', 'open')} in front of ${labels(featured, 8)} ${first.lane.text}${first.lane.moved.length ? `: ${first.lane.shift}` : ''}. The moves into and out of the set stay as clean as they are.`, data: facts(first, after, worse) };
      if (!worse.length || args.force) return commit(first, after, worse);
      // A way through: other section-keeping assignments, a staggered entrance and small offsets, screened by close passes
      // and stride, then the closest few confirmed by the analysis and lint.
      const options: { opt: FeatureOption; st: Staged; quick: number; m?: Measure; w?: string[] }[] = [];
      if (args.shape && args.search !== false) {
        const drums = featured.every(p => /bass|snare|tenor|quad|cymbal/i.test(original.sections.find(x => x.id === p.sectionId)?.name ?? ''));
        const assigns = [...new Set([asked.assign ?? 'min-travel', 'voiced', ...(drums ? ['battery'] : [])])];
        const offsets = [{ x: 0, y: 0 }, { x: 0, y: -1.5 }, { x: 0, y: 1.5 }, { x: -1.5, y: 0 }, { x: 1.5, y: 0 }, { x: 0, y: -3 }];
        const base = quickScore(s, original, index);
        for (const assign of assigns) for (const offset of offsets) for (const sequence of [false, true]) {
          const opt = { assign, offset, sequence };
          if (assign === (asked.assign ?? 'min-travel') && !offset.x && !offset.y && sequence === asked.sequence) continue;
          let st: Staged; try { st = tryIt(opt); } catch { continue; }
          if (st.lane.off.length) continue;
          options.push({ opt, st, quick: quickScore(s, st.project, index) - base });
        }
        options.sort((a, b) => a.quick - b.quick || cost(a.opt) - cost(b.opt));
        for (const o of options.slice(0, 5)) { o.m = await measure(o.st.project); o.w = worseOf(before, o.m, o.st.lane.crowd); }
      }
      const checked = options.filter(o => o.m).sort((a, b) => a.w!.length - b.w!.length || (a.m!.danger - b.m!.danger) || (a.m!.stride - b.m!.stride) || (a.m!.lint - b.m!.lint) || cost(a.opt) - cost(b.opt));
      const clean = checked.find(o => !o.w!.length);
      const describeOpt = (o: FeatureOption) => [o.assign && o.assign !== (asked.assign ?? 'min-travel') ? `assign ${o.assign}` : '', o.sequence && !asked.sequence ? 'a staggered entrance' : '', o.offset && (o.offset.x || o.offset.y) ? `the shape ${[o.offset.y ? `${Math.abs(o.offset.y)} yd ${o.offset.y < 0 ? 'toward the back' : 'toward the front'}` : '', o.offset.x ? `${Math.abs(o.offset.x)} yd toward ${o.offset.x < 0 ? 'Side 1' : 'Side 2'}` : ''].filter(Boolean).join(' and ')}` : ''].filter(Boolean).join(', ') || 'as given';
      const callFor = (o: FeatureOption) => ({ tool: 'feature_stage', args: { set: index + 1, members: args.members, shape: o.offset && (o.offset.x || o.offset.y) ? shiftSpec(original, args.shape as ShapeSpec, o.offset) : args.shape, ...(o.assign ? { assign: o.assign } : {}), ...(o.sequence ? { sequence: true } : {}), ...(['rankSections', 'sectionOrder', 'order', 'pins', 'margin'] as const).reduce((acc, k) => args[k] !== undefined ? { ...acc, [k]: args[k] } : acc, {}) } });
      if (clean && !args.preview) return commit(clean.st, clean.m!, [], `The feature as given would make the moves worse (${worse.join('; ')}); applied the closest option that adds nothing: ${describeOpt(clean.opt)}. `);
      const offered = (clean ? [clean, ...checked.filter(o => o !== clean)] : checked).slice(0, 3).map(o => ({ change: describeOpt(o.opt), ...(o.st.voicing ? { voicing: o.st.voicing } : {}), ...(o.st.sequence?.applied ? { sequence: o.st.sequence.text } : {}), after: o.m, worse: o.w, call: callFor(o.opt) }));
      const head = `Nothing changed: ${what(first)}${first.lane.moved.length ? ` (${first.lane.shift})` : ''} would make the moves worse (${worse.join('; ')}).`;
      // When no option is clean, the cause is often the picture they come from: sections standing mixed must cross to stay voiced.
      const mixed = index > 0 && !clean ? mixedSections(original, index - 1, featured) : [];
      const cause = mixed.length ? ` In ${setLabel(original, index - 1)} ${mixed.map(([a, b]) => `${a} and ${b}`).join(', ')} stand mixed in the same rows, so a voiced feature makes one cross the other: voice the form they come from first (form_place in ${setLabel(original, index - 1)}, or in the set it was first placed, with assign: "battery" or "voiced", and on a block enough files that sections stop sharing rows), then stage the feature again; or give the feature an extra set.` : '';
      const tail = clean ? ` This adds nothing: ${describeOpt(clean.opt)} (run it, or feature_stage without preview).` : offered.length ? ` The closest options: ${offered.map(o => `${o.change} (${o.worse!.length ? o.worse!.join('; ') : 'adds nothing'})`).join('; ')}. Each option's call is in options[]; otherwise give the moves more counts, move the feature, narrow the margin, or pass force: true.` : ' Give the moves more counts, move the feature, narrow the margin, or pass force: true.';
      return { summary: `${head}${tail}${cause}`, data: { ...facts(first, after, worse), options: offered, ...(mixed.length ? { mixedIn: { set: index, sections: mixed } } : {}) } };
    },
  },
];
export { parseDrillPoint, hungarian };
