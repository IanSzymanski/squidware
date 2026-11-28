// Form placement: put any group on any shape with the assignment the writer intends, as live formations.
import { minTravelAssignment, runAssignment, naturalCompare, hungarian } from '../../authoring/assignment';
import { dist2, intervalStats, minPairDistance, P, STEP } from '../../authoring/geometry';
import { uniqueLiveName, validateLiveFormations } from '../../liveFormations';
import { pruneAssignmentConstraints } from '../../assignmentConstraints';
import { resolveAnalysisRules } from '../../analysis/rules';
import { S } from '../schema';
import { ToolError, type Tool, type ToolOutput } from '../server';
import { buildShape, shapeProblems, type ShapeSpec } from '../shapes';
import { edit, labels, members, placeDots, sessionOf, setFacts, type Context } from '../context';
import { describe, length, parseDrillPoint, point, setIndex, setLabel, steps, yardsOut } from '../resolve';
import { sectionStrides, moveConflicts, stepText, trackStats, pulseAt } from '../metrics';
import { setStartCount } from '../../domain';
import { renderSetImage } from './render';
import type { Session } from '../session';
import type { DrillSet, LiveFormation, Performer, Point, Project } from '../../types';

const session = { type: 'string', description: 'Session ID.' };
const setRef = { type: ['integer', 'string'], description: 'Destination set: number (1 = opening), ID or name.' };
const memberSel = { description: 'Performers: labels, ranges (S1-S12), sections, groups, role:<name>, "all" (not the fixed front ensemble) or "everyone"; a list or {include, exclude}. List order matters for keep-order.' };
const lengthS = { type: ['number', 'string'], description: 'Yards, or text with a unit: "2 steps", "4 yd", "10 ft".' };
const pointS = { description: 'Point: {x, y} yards (x from the Side 1 goal line, y from the back sideline toward the audience) or drill text "S1 4 outside 40, 8 behind front hash", "50, FH", "S2 2 in 35, on BH".' };
export const shapeSchema = {
  type: 'object', additionalProperties: true, required: ['type'],
  description: 'Shape. type: line | company-front | arc | circle | ellipse | block | box | diamond | triangle | wedge | polygon | curve | wave | spiral | scatter | cluster | route | points | union. Angles in degrees: 0 toward Side 2, 90 toward the front sideline. Intervals default to 2 steps. Ranks (line, arc, circle, curve): ranks, rankInterval, stagger; rank 1 is the shape as given, further ranks stack behind it (inside for circles).',
  properties: {
    type: { type: 'string', enum: ['line', 'company-front', 'arc', 'circle', 'ellipse', 'block', 'rectangle', 'box', 'diamond', 'triangle', 'wedge', 'vee', 'chevron', 'polygon', 'curve', 'wave', 'spiral', 'scatter', 'cluster', 'route', 'points', 'union'] },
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
    parts: { type: 'array', items: { type: 'object' }, description: 'Union parts (shapes).' }, counts: { type: 'array', items: { type: 'integer' }, description: 'Members per union part.' },
    reverse: { type: 'boolean', description: 'Reverse slot order along the shape.' }, mirror: { type: 'boolean', description: 'Describe the Side 1 half; the other half is mirrored across the 50 (perfect symmetry).' }, direction: { type: 'string', enum: ['clockwise', 'counterclockwise'] },
  },
};
const placementSchema = S.obj({
  members: memberSel, shape: shapeSchema,
  assign: S.enum(['min-travel', 'section-runs', 'section-layers', 'section-columns', 'keep-order', 'by-label', 'reverse-label'], 'min-travel (default): joint minimum squared travel, no in-group crossings on straight paths. section-runs: each section contiguous along the shape, ordered by where they stand (or sectionOrder). section-layers: sections in bands from front to back (sectionOrder front first). section-columns: sections in bands from Side 1 to Side 2 (on mirrored shapes, from the sidelines in toward the 50 on both sides). keep-order: member list order along the shape. by-label / reverse-label: natural label order.'),
  sectionOrder: S.arr(S.str(), 'section-runs: sections in order along the shape; section-layers: front to back; section-columns: Side 1 to Side 2.'),
  pins: { type: 'object', additionalProperties: { type: ['integer', 'object', 'string'] }, description: 'Pin performers: {"S1": 12} (slot number along the shape, 1-based) or {"S1": point} (nearest slot).' },
  name: S.str('Live formation name.'), live: S.bool('Store as live formation(s) (default true).'),
}, ['members', 'shape']);

interface Planned { name: string; people: Performer[]; points: Point[]; slotOf: number[]; description: string; forms: LiveFormation[]; noLive: string[]; strategy: string }

function fromPositions(project: Project, index: number): Record<string, Point> { return project.sets[Math.max(0, index - 1)].positions; }

function assign(project: Project, index: number, people: Performer[], points: Point[], closed: boolean, strategy: string, sectionOrder: string[] | undefined, pins: Record<string, unknown> | undefined, labelOf: (sel: string) => Performer[], mirrored = false): number[] {
  const start = fromPositions(project, index), n = people.length;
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
  const free = people.map((_, i) => i).filter(i => !pinned.has(i)), open = points.map((_, k) => k).filter(k => ![...pinned.values()].includes(k));
  const result = Array<number>(n);
  pinned.forEach((slot, i) => { result[i] = slot; });
  if (strategy === 'keep-order' || strategy === 'by-label' || strategy === 'reverse-label') {
    const order = strategy === 'keep-order' ? free : [...free].sort((a, b) => naturalCompare(people[a].label, people[b].label) * (strategy === 'reverse-label' ? -1 : 1));
    order.forEach((i, k) => { result[i] = open[k]; });
    return result;
  }
  if (strategy === 'section-layers' || strategy === 'section-columns') {
    // Sections fill the slots in bands: front to back (layers) or Side 1 to Side 2 (columns), in sectionOrder.
    const listed = (sectionOrder ?? []).map(name => project.sections.find(s => s.name.toLowerCase() === name.toLowerCase() || s.id === name)?.id ?? (() => { throw new ToolError(`sectionOrder: unknown section ${name}.`); })());
    const sections = [...new Set([...listed, ...free.map(i => people[i].sectionId)])].filter(id => free.some(i => people[i].sectionId === id));
    // Mirrored shapes band symmetrically: columns run from the sidelines toward the 50 on both sides.
    const axis = project.field.width / 2;
    const ordered = [...open].sort((a, b) => strategy === 'section-layers' ? points[b].y - points[a].y || Math.abs(points[a].x - axis) - Math.abs(points[b].x - axis) || points[a].x - points[b].x
      : mirrored ? Math.abs(points[b].x - axis) - Math.abs(points[a].x - axis) || points[b].y - points[a].y || points[a].x - points[b].x : points[a].x - points[b].x || points[b].y - points[a].y);
    let at = 0;
    for (const sec of sections) {
      const group = free.filter(i => people[i].sectionId === sec), slots = ordered.slice(at, at + group.length); at += group.length;
      const pick = minTravelAssignment(group.map(i => start[people[i].id]), slots.map(k => points[k]));
      group.forEach((i, k) => { result[i] = slots[pick[k]]; });
    }
    return result;
  }
  if (strategy === 'section-runs') {
    const secOrder = sectionOrder?.map(name => project.sections.find(s => s.name.toLowerCase() === name.toLowerCase() || s.id === name)?.id ?? (() => { throw new ToolError(`sectionOrder: unknown section ${name}.`); })());
    const groups: number[][] = [], keys: string[] = [];
    for (const i of free) { const k = people[i].sectionId; let g = keys.indexOf(k); if (g < 0) { keys.push(k); groups.push([]); g = keys.length - 1; } groups[g].push(i); }
    const order = secOrder ? keys.map((_, g) => g).sort((a, b) => { const x = secOrder.indexOf(keys[a]), y = secOrder.indexOf(keys[b]); return (x < 0 ? 1e9 : x) - (y < 0 ? 1e9 : y); }) : undefined;
    const runs = runAssignment(groups.map(g => g.map(i => start[people[i].id])), open.map(k => points[k]), { closed: closed && !pinned.size, ...(order ? { order } : {}) });
    groups.forEach((g, gi) => g.forEach((i, k) => { result[i] = open[runs.slots[gi][k]]; }));
    return result;
  }
  const pick = minTravelAssignment(free.map(i => start[people[i].id]), open.map(k => points[k]));
  free.forEach((i, k) => { result[i] = open[pick[k]]; });
  return result;
}

/** Builds every placement for one set against the current project, without writing. */
export function planPlacements(s: Session, index: number, placements: Record<string, unknown>[]): Planned[] {
  const project = s.project, used = new Set<string>(), plans: Planned[] = [];
  let serial = 0;
  const existing = project.sets[index].liveFormations ?? [];
  placements.forEach((pl, n) => {
    const people = members(s, pl.members, `placements[${n}].members`, project.sets[Math.max(0, index - 1)].positions);
    for (const p of people) { if (used.has(p.id)) throw new ToolError(`${p.label} is in two placements of the same call.`); used.add(p.id); }
    const spec = pl.shape as ShapeSpec, shape = buildShape(project, spec, people.length, `placements[${n}].shape`);
    const problems = shapeProblems(project, shape.points);
    if (problems.length) throw new ToolError(`placements[${n}] (${spec.type}): ${problems.join(' ')}`);
    const strategy = String(pl.assign ?? 'min-travel');
    const slotOf = assign(project, index, people, shape.points, shape.closed, strategy, pl.sectionOrder as string[] | undefined, pl.pins as Record<string, unknown> | undefined, sel => members(s, sel), !!shape.mirrored);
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
      if (strategy === 'section-runs') {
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
    plans.push({ name: baseName, people, points: shape.points, slotOf, description: shape.description, forms, noLive, strategy });
  });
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

export function moveReport(project: Project, index: number, focus?: Set<string>) {
  if (index === 0) return undefined;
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
  };
}

function report(project: Project, index: number, plans: Planned[]) {
  return plans.map(plan => {
    const pts = plan.people.map((_, i) => plan.points[plan.slotOf[i]]), st = intervalStats(pts), gap = minPairDistance(pts);
    const rule = Math.min(...plan.people.map(p => resolveAnalysisRules(project, Math.max(0, index - 1), p).minimumSpacing));
    return {
      name: plan.name, members: plan.people.length, shape: plan.description, assign: plan.strategy,
      intervalSteps: { min: steps(st.min), mean: steps(st.mean), max: steps(st.max) },
      ...(gap.distance < rule - 1e-6 && pts.length > 1 ? { tooClose: `${plan.people[gap.pair[0]].label}/${plan.people[gap.pair[1]].label} ${Math.round(gap.distance * 100) / 100} yd apart (rule ${rule} yd)` } : {}),
      liveFormations: plan.forms.map(f => f.name), ...(plan.noLive.length ? { notLive: plan.noLive } : {}),
      endpoints: plan.people.length > 1 ? { first: `${plan.people[plan.slotOf.indexOf(Math.min(...plan.slotOf))].label} at ${describe(project, plan.points[Math.min(...plan.slotOf)])}`, last: `${plan.people[plan.slotOf.indexOf(Math.max(...plan.slotOf))].label} at ${describe(project, plan.points[Math.max(...plan.slotOf)])}` } : undefined,
    };
  });
}

async function place(args: Record<string, unknown>, ctx: Context, preview: boolean): Promise<ToolOutput> {
  const s = sessionOf(ctx, args), index = setIndex(s.project, args.set);
  const placements = args.placements as Record<string, unknown>[];
  const plans = planPlacements(s, index, placements);
  let project: Project, notes: string[];
  if (preview) {
    const draft = structuredClone(s.project); notes = applyPlans(draft, index, plans, !!args.keepPaths);
    project = draft;
    try { (await import('../../domain')).validateProject(draft); } catch (e) { throw new ToolError(`This placement would not validate: ${(e as Error).message}`); }
  } else {
    const label = `Place ${plans.map(p => `${p.name} (${p.people.length})`).join(', ')} in ${setLabel(s.project, index)}`;
    ({ project, notes } = edit(s, label, draft => applyPlans(draft, index, plans, !!args.keepPaths)));
  }
  const focus = new Set(plans.flatMap(p => p.people.map(x => x.id)));
  const data = { set: setFacts(project, index), placements: report(project, index, plans), incomingMove: moveReport(project, index, focus), ...(notes.length ? { notes } : {}), preview };
  const images = args.image ? [await renderSetImage(project, index, { paths: index > 0 ? 'incoming' : 'none', width: Number(args.imageWidth ?? 1100) })] : undefined;
  const worst = data.incomingMove?.largestSteps[0];
  const tight = data.placements.filter(x => 'tooClose' in x).map(x => `${x.name}: ${(x as { tooClose: string }).tooClose}`);
  return { summary: `${preview ? 'Preview' : 'Placed'} ${data.placements.map(x => `${x.name} (${x.members}${x.members > 1 ? `, ${x.intervalSteps.mean} steps` : ''})`).join(', ')} in ${setLabel(project, index)}${worst ? `; largest step ${worst.stepSize} (${worst.performer})` : ''}${data.incomingMove?.closeCallCount ? `; ${data.incomingMove.closeCallCount} close call(s) in the move` : ''}${tight.length ? `. TOO TIGHT: ${tight.join('; ')}` : ''}.`, data, images };
}

export const formTools: Tool<Context>[] = [
  {
    name: 'form_place', title: 'Place forms',
    description: 'Shapes one set: each placement puts a group on a shape (line, arc, circle, block, box, wedge, curve, wave, spiral, scatter, cluster, union…) with an assignment strategy, as editable live formations. Members not named keep their dots. Reports interval in steps, spacing problems, and the incoming move’s step sizes and close calls. Incoming individual paths of moved members are cleared and group movement touching them is removed (keepPaths keeps the paths). image: true returns a chart.',
    inputSchema: S.obj({ session, set: setRef, placements: S.arr(placementSchema, 'One entry per group.', { minItems: 1 }), keepPaths: S.bool(), image: S.bool('Return a PNG chart of the result.'), imageWidth: S.int() }, ['session', 'set', 'placements']),
    run: (args, ctx) => place(args, ctx, false),
  },
  {
    name: 'form_preview', title: 'Preview forms',
    description: 'Same inputs as form_place, nothing written: returns the intervals, live formations, step sizes and close calls (and an image with image: true).',
    inputSchema: S.obj({ session, set: setRef, placements: S.arr(placementSchema, undefined, { minItems: 1 }), keepPaths: S.bool(), image: S.bool(), imageWidth: S.int() }, ['session', 'set', 'placements']),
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
      return { summary: `Placed ${Object.keys(updates).length} dot(s).`, data: { dots: Object.fromEntries(Object.entries(updates).map(([id, q]) => [project.performers.find(p => p.id === id)!.label, { ...yardsOut(q), drill: describe(project, q) }])), incomingMove: moveReport(project, index, new Set(Object.keys(updates))), ...(notes.length ? { notes } : {}) } };
    },
  },
  {
    name: 'dots_shift', title: 'Shift dots',
    description: 'Moves performers in a set by a relative amount, in steps or yards along field axes: {forward: 4} (toward the audience), back, toward "side 1"/"side 2" (left/right on the chart). The whole group must stay on the field.',
    inputSchema: S.obj({ session, set: setRef, members: memberSel, forward: lengthS, back: lengthS, side1: lengthS, side2: lengthS, unit: S.enum(['steps', 'yards'], 'Unit for bare numbers (default steps).'), keepPaths: S.bool() }, ['session', 'set', 'members']),
    run(args, ctx) {
      const s = sessionOf(ctx, args), index = setIndex(s.project, args.set), unit = (args.unit as 'steps' | 'yards') ?? 'steps';
      const v = (k: string) => args[k] === undefined ? 0 : length(args[k] as never, unit, k);
      const dx = v('side2') - v('side1'), dy = v('forward') - v('back');
      const people = members(s, args.members, 'members', s.project.sets[index].positions), updates: Record<string, Point> = {};
      for (const p of people) { const q = s.project.sets[index].positions[p.id], r = P(q.x + dx, q.y + dy); if (r.x < 0 || r.y < 0 || r.x > s.project.field.width || r.y > s.project.field.height) throw new ToolError(`${p.label} would leave the field (${describe(s.project, r)}); the whole shift was rejected.`); updates[p.id] = r; }
      const { project, notes } = edit(s, `Shift ${people.length} dot(s) in ${setLabel(s.project, index)}`, draft => placeDots(draft, index, updates, { keepPaths: !!args.keepPaths }));
      return { summary: `Shifted ${people.length} performer(s) ${Math.round(Math.hypot(dx, dy) / STEP * 100) / 100} steps.`, data: { incomingMove: moveReport(project, index, new Set(people.map(p => p.id))), ...(notes.length ? { notes } : {}) } };
    },
  },
];
export { parseDrillPoint, hungarian };
