// Transitions as designers think of them: transforms on arcs and spirals, timed schedules, routes and group movement.
import { generateFormation } from '../../formationGeometry';
import { bezierFormationPoints } from '../../bezierFormations';
import { validateLiveFormations } from '../../liveFormations';
import { compileRoute } from '../../sharedRoutes';
import { leaderDistance, memberDistance } from '../../groupMotion';
import { arcPath, detourPath, sampledPath, spiralPath, spiralPoint, earlyPath, latePath, windowPath } from '../../authoring/paths';
import { centroid, dist, fitCircleCenter, mirrorFrontBack, mirrorSides, P, rotateAbout, scaleAbout, STEP, lerp } from '../../authoring/geometry';
import { ellipseRoute, curveRoute, polylineRoute } from '../../authoring/curves';
import { routeProject } from '../../authoring/routes';
import { naturalCompare } from '../../authoring/assignment';
import { S } from '../schema';
import { ToolError, type Tool } from '../server';
import { edit, labels, members, placeDots, sessionOf, setFacts, type Context } from '../context';
import { angle, describe, length, point, setIndex, setLabel, type PointInput } from '../resolve';
import { moveLintCount, moveReport, shiftS, withMoveCopy } from './forms';
import { pulseAt, strideText } from '../metrics';
import { setStartCount } from '../../domain';
import { resolveAnalysisRules } from '../../analysis/rules';
import { judged, stepLimitFor } from '../strides';
import { applySequence, moversOf, planInvolved, tally, scheduleOvers, scheduleTally, sequenceDelays, sequenceGroups, sequenceText, type SeqStep } from '../transit';
import type { GroupMotion, LiveFormation, PathSegment, Performer, PerformerPath, Point, Project, SharedRoute } from '../../types';

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / Math.max(1, v.length);
/** q moved `delta` yards straight away from the pivot (toward it when negative). */
const radial = (q: Point, pivot: Point, delta: number): Point => { const d = dist(q, pivot); return d < 1e-9 ? q : P(pivot.x + (q.x - pivot.x) * (d + delta) / d, pivot.y + (q.y - pivot.y) * (d + delta) / d); };
const session = S.str('Session ID.');
const setRef = { type: ['integer', 'string'], description: 'Destination set of the move: number, ID or name (the move runs from the set before it).' };
const memberSel = { description: 'Performers (labels, ranges, sections, groups, role:<name>, all). Order matters for group movement (leader first) and ripples.' };
const lengthS = { type: ['number', 'string'], description: 'Yards or "4 steps".' };
const pointS = { description: 'Point: {x, y} yards or drill text ("50, front hash").' };

/** A point of a live formation in the picture the move starts from: its ends (by slot), the end nearer or farther from the 50, its front or back member, or its centre. */
function formPivot(project: Project, positions: Record<string, Point>, name: string, at: string): Point {
  const set = project.sets.find(x => x.positions === positions);
  const form = set?.liveFormations?.find(f => f.name.toLowerCase() === name.toLowerCase());
  if (!form) throw new ToolError(`No live formation “${name}” in the set the move starts from. Forms there: ${set?.liveFormations?.map(f => f.name).join(', ') || 'none'}.`);
  const sorted = [...form.members].sort((a, b) => a.slot - b.slot), pts = sorted.map(m => positions[m.performerId]);
  const first = pts[0], last = pts[pts.length - 1], axis = project.field.width / 2;
  switch (at) {
    case 'start': return first;
    case 'end': return last;
    case 'inner-end': return Math.abs(first.x - axis) <= Math.abs(last.x - axis) ? first : last;
    case 'outer-end': return Math.abs(first.x - axis) > Math.abs(last.x - axis) ? first : last;
    case 'front': return pts.reduce((b, q) => q.y > b.y ? q : b);
    case 'back': return pts.reduce((b, q) => q.y < b.y ? q : b);
    case 'center': return centroid(pts);
    default: throw new ToolError(`pivot.at must be start, end, inner-end, outer-end, front, back or center (got ${at}).`);
  }
}

function pivotOf(project: Project, input: unknown, ids: string[], positions: Record<string, Point>, s: Parameters<typeof members>[0]): Point {
  if (input === undefined || input === 'centroid' || input === 'center of group') return centroid(ids.map(id => positions[id]));
  const formRef = input && typeof input === 'object' && 'form' in (input as object) ? input as { form: string; at?: string } : typeof input === 'string' && /^form:/i.test(input) ? { form: input.slice(5).split('@')[0].trim(), at: input.split('@')[1]?.trim() } : undefined;
  if (formRef) return formPivot(project, positions, formRef.form, formRef.at ?? 'center');
  if (typeof input === 'string' && !/[,;]/.test(input) && input !== 'center' && input !== 'midfield') {
    const who = members(s, input); if (who.length === 1) return positions[who[0].id];
    return centroid(who.map(p => positions[p.id]));
  }
  return point(project, input as PointInput, 'pivot');
}

/** Carries live formations through an exact transform when every member moves with them. */
function transformForms(project: Project, sourceIndex: number, ids: Set<string>, op: string, f: (p: Point) => Point, degrees: number, factor: number, mirrored: boolean): LiveFormation[] {
  const out: LiveFormation[] = [];
  for (const form of project.sets[sourceIndex].liveFormations ?? []) {
    if (!form.members.every(m => ids.has(m.performerId)) || form.scatter) continue;
    let next: LiveFormation | undefined;
    if (form.bezier) next = { ...structuredClone(form), bezier: { anchors: form.bezier.anchors.map(a => ({ ...a, point: f(a.point), incoming: f(a.incoming), outgoing: f(a.outgoing) })) } };
    else if (!mirrored) next = { ...structuredClone(form), options: { ...form.options, center: f(form.options.center), rotation: form.options.rotation + (op === 'rotate' || op === 'spiral' ? degrees : 0), width: form.options.width * factor, height: form.options.height * factor } };
    else if (form.kind === 'line') { const c = f(form.options.center); next = { ...structuredClone(form), options: { ...form.options, center: c, rotation: op === 'mirror-sides' ? 180 - form.options.rotation : -form.options.rotation } }; }
    if (!next) continue;
    if (next.options.width < .1) continue;
    if (next.bezier) { const pts = bezierFormationPoints(next.bezier, next.slotCount), xs = pts.map(p => p.x), ys = pts.map(p => p.y); next.options = { ...next.options, center: P((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2), width: Math.max(.1, Math.max(...xs) - Math.min(...xs)), height: Math.max(...ys) - Math.min(...ys) }; }
    out.push(next);
  }
  return out;
}

function routeFromSpec(project: Project, spec: Record<string, unknown>, label: string): SharedRoute {
  const used = new Set((project.sharedRoutes ?? []).map(r => r.id));
  let id = String(spec.id ?? `route-${(project.sharedRoutes?.length ?? 0) + 1}`); for (let k = 2; used.has(id); k++) id = `route-${(project.sharedRoutes?.length ?? 0) + k}`;
  const name = String(spec.name ?? `Route ${(project.sharedRoutes?.length ?? 0) + 1}`).slice(0, 80);
  const kind = String(spec.kind ?? (spec.through ? 'curve' : 'ellipse'));
  if (kind === 'ellipse' || kind === 'circle') {
    const c = point(project, spec.center as PointInput ?? 'center', `${label}.center`), rx = length((spec.radiusX ?? spec.radius ?? 10) as never, 'yards', `${label}.radius`), ry = length((spec.radiusY ?? spec.radius ?? rx) as never, 'yards', `${label}.radiusY`);
    return ellipseRoute(id, name, c, rx, ry, angle(spec.startAngle as never, 90), Number(spec.rotation ?? 0));
  }
  const through = ((spec.through ?? []) as PointInput[]).map((p, i) => point(project, p, `${label}.through[${i}]`));
  if (through.length < 2) throw new ToolError(`${label}: give at least two points in through.`);
  return kind === 'polyline' ? polylineRoute(id, name, through, !!spec.closed) : curveRoute(id, name, through, !!spec.closed);
}
function findRoute(project: Project, ref: unknown): SharedRoute | undefined {
  if (typeof ref !== 'string') return undefined;
  return project.sharedRoutes?.find(r => r.id === ref || r.name.toLowerCase() === ref.toLowerCase());
}


/** move_schedule sequence: sections leave in turn, as given or as chosen to clear close passes. */
function sequenceMove(s: Parameters<typeof members>[0], index: number, people: Performer[], args: Record<string, unknown>) {
  const p = s.project, mi = index - 1, C = p.moves[mi].counts, jp = judged(s, mi, p), label = new Map(p.performers.map(x => [x.id, x.label]));
  // Timing already written on these members (holds and straight travel) is replaced; curved paths are left alone.
  const groups = sequenceGroups(jp, index, people.map(x => x.id), (q, a, b) => stepLimitFor(s, p, mi, q, a, b) ?? resolveAnalysisRules(jp, mi, q).maximumStride, undefined, true);
  if (!groups.length) throw new ToolError(`sequence changes nobody: none of ${labels(people, 8)} travels straight in the move into ${setLabel(p, index)} (it times straight travel; members with paths or group movement keep theirs: clear them first).`);
  const others = moversOf(jp, index, new Set(groups.flatMap(g => g.members.map(m => m.id))));
  let steps: SeqStep[];
  if (args.sections) {
    const names = (args.sections as string[]).map(name => { const sec = p.sections.find(x => x.name.toLowerCase() === String(name).toLowerCase()); if (!sec) throw new ToolError(`sections: unknown section ${name}. Sections here: ${groups.map(g => g.name).join(', ')}.`); return sec.name; });
    const gap = Number(args.counts ?? 2);
    if (!(gap > 0)) throw new ToolError('sequence needs counts > 0 between sections.');
    steps = names.slice(1).map((name, k) => ({ group: name, mode: 'late' as const, counts: gap * (k + 1) })).filter(st => groups.some(g => g.name === st.group));
    const late = steps.find(st => st.counts >= C); if (late) throw new ToolError(`${late.group} would leave at count ${late.counts} of a ${C}-count move; use fewer counts between sections.`);
    const over = scheduleOvers(C, groups, steps);
    if (over.length) throw new ToolError(`That sequence makes ${over.length} performer(s) step over their limit (${over.slice(0, 8).map(id => label.get(id)).join(', ')}): hold fewer counts, or leave sections out of the sequence.`);
  } else steps = planInvolved(C, groups, others, sequenceDelays(p, index))?.plan.steps ?? [];
  // Before: the members as they travel now (their current timing); after: as sequenced.
  const before = tally(moversOf(jp, index, new Set(others.map(o => o.id))), others), after = scheduleTally(C, groups, steps, others);
  if (!steps.length) return { summary: `No sequence of ${groups.map(g => g.name).join(', ')} clears close passes in the move into ${setLabel(p, index)} (${before.danger + before.close} now); nothing changed.`, data: { closePassesBefore: before.danger + before.close } };
  // Never keep a sequence that adds dangers or close passes against the timing these members have now, or that the lint
  // finds worse on the move as written.
  const trial = withMoveCopy(p, mi); for (const g of groups) for (const m of g.members) delete trial.moves[mi].paths[m.id]; applySequence(trial, index, groups, steps);
  const was = moveLintCount(s, p, index), now = moveLintCount(s, trial, index);
  const worse = after.danger > before.danger || after.danger + after.close > before.danger + before.close || now.passes > was.passes || now.steps > was.steps;
  if (worse) {
    const what = `close passes ${before.danger + before.close} → ${after.danger + after.close}${after.danger || before.danger ? ` (danger ${before.danger} → ${after.danger})` : ''}, lint close passes ${was.passes} → ${now.passes}${now.steps > was.steps ? `, step-size warnings for ${was.steps} → ${now.steps} performer(s)` : ''}`;
    if (args.sections) throw new ToolError(`That sequence would make the move into ${setLabel(p, index)} worse (${what}); nothing changed. Leave sections out, use fewer counts between them, or write single holds with pattern late or early.`);
    return { summary: `No sequence of ${groups.map(g => g.name).join(', ')} improves on the timing they have now in the move into ${setLabel(p, index)} (the best found: ${what}); nothing changed.`, data: { closePassesBefore: before.danger + before.close, best: { steps, closePassesAfter: after.danger + after.close } } };
  }
  const { project } = edit(s, `Sequence ${groups.map(g => g.name).join(', ')} into ${setLabel(p, index)}`, draft => { for (const g of groups) for (const m of g.members) delete draft.moves[mi].paths[m.id]; applySequence(draft, index, groups, steps); });
  return { summary: `Sequenced the move into ${setLabel(project, index)}: ${sequenceText(steps, groups.map(g => g.name))} (close passes ${before.danger + before.close} → ${after.danger + after.close}${after.danger ? `, ${after.danger} danger` : ''}).`,
    data: { steps, closePassesBefore: before.danger + before.close, closePassesAfter: after.danger + after.close, incomingMove: moveReport(project, index, new Set(groups.flatMap(g => g.members.map(m => m.id))), s) } };
}

export const motionTools: Tool<Context>[] = [
  {
    name: 'move_transform', title: 'Transform a group',
    description: 'Computes a group’s destination from where it stands in the previous set: rotate (pinwheel/gate turn about a pivot, on circular arcs), spiral (rotate + scale on spiral arcs), translate (steps forward/back/side 1/side 2), scale/expand (about a pivot), mirror-sides (across the 50) or mirror-front-back. Writes the destination dots and travel paths; live formations travel with the group when it moves as a whole. pivot: point, performer label, "centroid" (default).',
    inputSchema: S.obj({ session, set: setRef, members: memberSel, op: S.enum(['rotate', 'spiral', 'translate', 'scale', 'expand', 'mirror-sides', 'mirror-front-back', 'combined'], 'The transform; use "combined" with ops for several at once.'), pivot: { description: 'Pivot: point, performer label (gate turn about the end person), "centroid" (default), or a point of a live formation in the starting set: {form: "Impact", at: "inner-end" | "outer-end" | "start" | "end" | "front" | "back" | "center"} (or "form:Impact@inner-end").' }, ops: { type: 'array', items: { type: 'object' }, description: 'Several ops composed in order and travelled together on one smooth path, e.g. [{op: "rotate", degrees: 90}, {op: "translate", forward: 8}]; each takes the same fields as a single op (its own pivot optional). Mirrors cannot be combined.' }, preserveIntervals: S.bool('scale/expand/spiral: move every member the same distance toward or away from the pivot instead of scaling distances, so rank spacing on concentric forms stays the same. Without a pivot, the pivot is the group’s fitted centre of curvature.'), degrees: S.num('Rotation; positive turns from Side 2 toward the front (clockwise on the chart).'), factor: S.num('Scale factor (spiral/scale/expand); 0.8 contracts.'), forward: shiftS, back: shiftS, side1: shiftS, side2: shiftS, unit: S.enum(['steps', 'yards'], 'Unit for bare translate numbers (default steps).'), path: S.enum(['arc', 'straight'], 'Travel on arcs (default for rotate/spiral) or straight lines.'), axis: S.num('Mirror axis in yards (x for mirror-sides, default 50; y for front-back, default field middle).') }, ['session', 'set', 'members', 'op']),
    run(args, ctx) {
      const s = sessionOf(ctx, args), p = s.project, index = setIndex(p, args.set);
      if (index === 0) throw new ToolError('Set 1 is the opening picture. Transform into a later set (the move starts from the set before).');
      const people = members(s, args.members, 'members', p.sets[index - 1].positions), ids = people.map(x => x.id), from = p.sets[index - 1].positions, op = String(args.op);
      const unit = (args.unit as 'steps' | 'yards') ?? 'steps';
      // One op, or several composed in order (ops: [{op: "rotate", degrees: 90}, {op: "translate", forward: 8}]) and travelled together.
      if (op === 'combined' && !Array.isArray(args.ops)) throw new ToolError('combined needs ops, e.g. [{op: "rotate", degrees: 90}, {op: "translate", forward: 8}].');
      const list = (args.ops as Record<string, unknown>[] | undefined) ?? [{ ...args, op }];
      if (!list.length) throw new ToolError('ops needs at least one op.');
      type Motion = { op: string; at: (q: Point, u: number) => Point; degrees: number; factor: number; rigid: boolean };
      const pivots: Point[] = [];
      const motions: Motion[] = list.map((o, k) => {
        const name = String(o.op ?? ''), label = list.length > 1 ? `ops[${k}]` : 'op';
        const preserveDefault = !!o.preserveIntervals && o.pivot === undefined && args.pivot === undefined ? fitCircleCenter(ids.map(id => from[id])) : undefined;
        const pivot = preserveDefault ?? pivotOf(p, o.pivot ?? args.pivot, ids, from, s);
        const v = (key: string) => o[key] === undefined ? 0 : length(o[key] as never, (o.unit as 'steps' | 'yards') ?? unit, key);
        const need = (key: string, what: string) => { if (o[key] === undefined) throw new ToolError(`${label} ${name} needs ${key} (${what}).`); return Number(o[key]); };
        const preserve = !!o.preserveIntervals;
        if (preserveDefault) pivots.push(pivot);
        switch (name) {
          case 'rotate': { const d = need('degrees', 'positive turns from Side 2 toward the front'); return { op: name, degrees: d, factor: 1, rigid: true, at: (q, u) => rotateAbout(q, pivot, d * u) }; }
          case 'spiral': {
            const d = Number(o.degrees ?? 0), f = Number(o.factor ?? 1); if (o.degrees === undefined && o.factor === undefined) throw new ToolError(`${label} spiral needs degrees and/or factor.`);
            if (!preserve) return { op: name, degrees: d, factor: f, rigid: true, at: (q, u) => spiralPoint(q, pivot, d * u, Math.pow(f, u)) };
            const delta = (f - 1) * mean(ids.map(id => dist(from[id], pivot)));
            return { op: name, degrees: d, factor: 1, rigid: false, at: (q, u) => radial(rotateAbout(q, pivot, d * u), pivot, delta * u) };
          }
          case 'translate': { const dx = v('side2') - v('side1'), dy = v('forward') - v('back'); if (!dx && !dy) throw new ToolError(`${label} translate needs forward, back, side1 or side2.`); return { op: name, degrees: 0, factor: 1, rigid: true, at: (q, u) => P(q.x + dx * u, q.y + dy * u) }; }
          case 'scale': case 'expand': {
            const f = need('factor', '0.8 contracts, 1.25 expands');
            if (!preserve) return { op: name, degrees: 0, factor: f, rigid: true, at: (q, u) => scaleAbout(q, pivot, 1 + (f - 1) * u) };
            // Every member moves the same distance toward or away from the pivot: rank spacing on concentric forms stays the same.
            const delta = (f - 1) * mean(ids.map(id => dist(from[id], pivot)));
            return { op: name, degrees: 0, factor: 1, rigid: false, at: (q, u) => radial(q, pivot, delta * u) };
          }
          case 'mirror-sides': case 'mirror-front-back': {
            if (list.length > 1) throw new ToolError('Mirrors cannot be combined with other ops; mirror in its own move.');
            const axis = Number(o.axis ?? (name === 'mirror-sides' ? p.field.width / 2 : p.field.height / 2));
            return { op: name, degrees: 0, factor: 1, rigid: true, at: (q, u) => u < 1 ? q : name === 'mirror-sides' ? mirrorSides(q, axis) : mirrorFrontBack(q, axis) };
          }
          default: throw new ToolError(`Unknown op ${name}. Use rotate, spiral, translate, scale, expand, mirror-sides or mirror-front-back.`);
        }
      });
      const motion = (q: Point, u: number) => motions.reduce((acc, m) => m.at(acc, u), q);
      const f = (q: Point) => motion(q, 1);
      const degrees = motions.reduce((a, m) => a + m.degrees, 0), factor = motions.reduce((a, m) => a * m.factor, 1);
      const updates: Record<string, Point> = {}, pathsOut: Record<string, PerformerPath> = {};
      const counts = p.moves[index - 1].counts, single = motions.length === 1 ? motions[0] : undefined;
      const turning = motions.some(m => m.degrees !== 0), arcs = turning && args.path !== 'straight';
      const off: string[] = [];
      for (const person of people) {
        const q = f(from[person.id]);
        if (q.x < -1e-6 || q.y < -1e-6 || q.x > p.field.width + 1e-6 || q.y > p.field.height + 1e-6) off.push(`${person.label} → ${describe(p, P(Math.max(0, Math.min(p.field.width, q.x)), Math.max(0, Math.min(p.field.height, q.y))))}`);
        updates[person.id] = P(Math.max(0, Math.min(p.field.width, q.x)), Math.max(0, Math.min(p.field.height, q.y)));
        if (!arcs || dist(from[person.id], q) < .05 && Math.abs(degrees) < .5) continue;
        let path: PerformerPath | undefined;
        if (single?.op === 'rotate') path = arcPath(from[person.id], pivotOf(p, list[0].pivot ?? args.pivot, ids, from, s), degrees, counts, p.field);
        else if (single?.op === 'spiral' && single.rigid) path = spiralPath(from[person.id], pivotOf(p, list[0].pivot ?? args.pivot, ids, from, s), degrees, factor, counts, p.field);
        else path = sampledPath(u => motion(from[person.id], u), counts, p.field, Math.max(2, Math.min(8, Math.ceil(Math.abs(degrees) / 45))));
        if (path) pathsOut[person.id] = path;
      }
      if (off.length) throw new ToolError(`The transform takes ${off.length} performer(s) off the field: ${off.slice(0, 6).join('; ')}. Move the pivot or reduce the angle/scale.`);
      const rigid = motions.every(m => m.rigid), mirrorOp = single?.op.startsWith('mirror') ?? false;
      const forms = rigid ? transformForms(p, index - 1, new Set(ids), turning ? 'rotate' : 'scale', f, degrees, factor, mirrorOp) : [];
      // A transform moves people from where they stand in the set before: dots already placed in this set are replaced.
      const replaced = ids.filter(id => p.sets[index].positions[id] && from[id] && dist(p.sets[index].positions[id], from[id]) > 1e-6 && dist(p.sets[index].positions[id], updates[id] ?? from[id]) > 1e-6);
      const { project, notes } = edit(s, `${op} ${people.length} performer(s) into ${setLabel(p, index)}`, draft => {
        const n = placeDots(draft, index, updates);
        if (replaced.length) n.push(`It replaced the dots ${replaced.length} of them had in ${setLabel(p, index)} (placed there earlier, e.g. by form_place): move_transform starts from where people stand in ${setLabel(p, index - 1)}. To move what is placed in ${setLabel(p, index)}, use dots_shift (translate) or transform the next set.`);
        const move = draft.moves[index - 1];
        for (const id of ids) delete move.paths[id];
        Object.assign(move.paths, pathsOut);
        const keep = (draft.sets[index].liveFormations ?? []).filter(fm => !fm.members.some(m => ids.includes(m.performerId)));
        const valid = forms.filter(fm => { try { validateLiveFormations([fm], draft.sets[index].positions, draft.field, draft.performers, draft.sections.map(x => x.id)); return true; } catch { return false; } });
        const names = new Set(keep.map(k => k.name.toLowerCase()));
        const placed = valid.map((fm, k) => ({ ...fm, id: `${fm.id}-t${index + 1}-${k}`, name: names.has(fm.name.toLowerCase()) ? `${fm.name} (moved)` : fm.name }));
        if (keep.length || placed.length) draft.sets[index].liveFormations = [...keep, ...placed]; else delete draft.sets[index].liveFormations;
        if (valid.length < forms.length) n.push(`${forms.length - valid.length} live formation(s) could not follow the transform exactly; their members are plain dots.`);
        return n;
      });
      const pivot = pivots[0] ?? pivotOf(p, list[0].pivot ?? args.pivot, ids, from, s), what = motions.map(m => m.op).join(' + ');
      return { summary: `${what} of ${people.length} performer(s) into ${setLabel(project, index)}${Object.keys(pathsOut).length ? ` on ${Object.keys(pathsOut).length} ${single?.op === 'spiral' ? 'spiral' : 'curved'} path(s)` : ''}${!rigid ? '; intervals kept, so live formations became dots' : ''}.${replaced.length ? ` It replaced the dots ${replaced.length} of them had in ${setLabel(project, index)}: a transform starts from ${setLabel(project, index - 1)}; to move what is placed in ${setLabel(project, index)}, use dots_shift.` : ''}`, data: { pivot: { x: pivot.x, y: pivot.y, drill: describe(project, pivot) }, forms: forms.length, incomingMove: moveReport(project, index, new Set(ids), s), ...(notes.length ? { notes } : {}) } };
    },
  },
  {
    name: 'move_schedule', title: 'Time a move',
    description: 'Shapes when performers travel inside a move: sequence (sections leave in turn: "tenors first, basses hold 4"; given sections and counts, or chosen to clear close passes), late (hold, then go), early (arrive early, then hold), window (travel only between start and end counts), ripple (staggered departures in member order, all arrive together), cascade (staggered arrivals), canon (same travel time, staggered start and end), stabs (travel in bursts on hit counts), hold (stay on the previous dot), clear (straight travel again). Curved paths keep their shape inside the travel window. Counts are local to the move. Members in group movement (group_motion) are timed by the group’s cues, not here; a schedule that would change nobody is an error.',
    inputSchema: S.obj({ session, set: setRef, members: memberSel, pattern: S.enum(['late', 'early', 'window', 'ripple', 'cascade', 'canon', 'stabs', 'hold', 'clear', 'sequence']), counts: S.num('late/early: counts to hold; ripple/cascade/canon: counts between successive members; sequence with sections: counts between one section leaving and the next.'), sections: S.arr(S.str(), 'sequence: sections in the order they leave ("Tenors", "Bass drums": tenors first, basses `counts` later); leave it out and the tool picks the order and the holds that clear the most close passes, within stride limits.'), spread: S.num('ripple/cascade/canon: total stagger in counts across the group (instead of counts).'), start: S.num('window start count.'), end: S.num('window end count.'), travel: S.num('canon: counts each member travels.'), hits: S.arr(S.num(), 'stabs: local counts where bursts start.'), burst: S.num('stabs: counts per burst (default 1).'), order: S.enum(['given', 'by-label', 'side1-to-side2', 'side2-to-side1', 'front-to-back', 'back-to-front', 'from-center', 'to-center', 'longest-first', 'shortest-first'], 'Ripple order (default given).') }, ['session', 'set', 'members', 'pattern']),
    run(args, ctx) {
      const s = sessionOf(ctx, args), p = s.project, index = setIndex(p, args.set);
      if (index === 0) throw new ToolError('Set 1 has no incoming move.');
      const move = p.moves[index - 1], C = move.counts, pattern = String(args.pattern);
      let people = members(s, args.members, 'members', p.sets[index - 1].positions);
      const from = p.sets[index - 1].positions, to = p.sets[index].positions;
      if (pattern === 'sequence') return sequenceMove(s, index, people, args);
      const grouped = people.filter(x => move.groupMotions?.some(g => g.members.includes(x.id)));
      if (grouped.length && pattern !== 'hold') throw new ToolError(`${labels(grouped, 8)} use group movement in this move; edit the group (group_motion cues) instead of individual timing.`);
      const order = String(args.order ?? 'given'), c = centroid(people.map(x => from[x.id]));
      const keyOf: Record<string, (id: string) => number> = { 'side1-to-side2': id => from[id].x, 'side2-to-side1': id => -from[id].x, 'front-to-back': id => -from[id].y, 'back-to-front': id => from[id].y, 'from-center': id => dist(from[id], c), 'to-center': id => -dist(from[id], c), 'longest-first': id => -dist(from[id], to[id]), 'shortest-first': id => dist(from[id], to[id]) };
      if (order === 'by-label') people = [...people].sort((a, b) => naturalCompare(a.label, b.label));
      else if (keyOf[order]) people = [...people].sort((a, b) => keyOf[order](a.id) - keyOf[order](b.id));
      const moving = people.filter(x => dist(from[x.id], to[x.id]) > 1e-9 || !!move.paths[x.id]);
      // spread: the whole stagger in counts; counts: the gap between successive members.
      const step = args.spread !== undefined ? Number(args.spread) / Math.max(1, (['ripple', 'cascade', 'canon'].includes(pattern) ? moving.length : people.length) - 1) : Number(args.counts ?? 1);
      const rank = new Map((['ripple', 'cascade', 'canon'].includes(pattern) ? moving : people).map((x, k) => [x.id, k]));
      const reshape = (id: string, a: number, b: number): PerformerPath => {
        const old = move.paths[id], seg = old?.segments.length === 1 && old.segments[0].kind === 'cubic' ? old.segments[0] : undefined;
        if (b - a <= 1e-9) throw new ToolError(`Travel window for ${p.performers.find(x => x.id === id)?.label} is empty.`);
        if (!seg) return windowPath(a, b, C);
        const segments: PathSegment[] = [];
        if (a > 0) segments.push({ id: 'wait', kind: 'hold', startCount: 0, endCount: a });
        segments.push({ ...seg, startCount: a, endCount: b });
        if (b < C) segments.push({ id: 'set', kind: 'hold', startCount: b, endCount: C });
        return { segments };
      };
      const paths: Record<string, PerformerPath | null> = {}, holds: Record<string, Point> = {};
      people.forEach(person => {
        const id = person.id, travels = dist(from[id], to[id]) > 1e-9;
        switch (pattern) {
          case 'hold': holds[id] = from[id]; paths[id] = null; return;
          case 'clear': paths[id] = null; return;
        }
        if (!travels) return;
        switch (pattern) {
          case 'late': { const d = Number(args.counts ?? args.start ?? 2); if (!(d > 0 && d < C)) throw new ToolError(`late needs 0 < counts < ${C}.`); paths[id] = move.paths[id] ? reshape(id, d, C) : latePath(d, C); break; }
          case 'early': { const d = Number(args.counts ?? (args.end !== undefined ? C - Number(args.end) : 2)); if (!(d > 0 && d < C)) throw new ToolError(`early needs 0 < counts < ${C}.`); paths[id] = move.paths[id] ? reshape(id, 0, C - d) : earlyPath(d, C); break; }
          case 'window': { const a = Number(args.start ?? 0), b = Number(args.end ?? C); if (!(a >= 0 && b <= C && b > a)) throw new ToolError(`window needs 0 ≤ start < end ≤ ${C}.`); paths[id] = reshape(id, a, b); break; }
          case 'ripple': { const a = rank.get(id)! * step; if (a >= C) throw new ToolError(`The ripple runs past the move: member ${rank.get(id)! + 1} of ${moving.length} would start at count ${a} of ${C}. Use spread (total stagger in counts) or fewer counts between members.`); paths[id] = a > 0 ? reshape(id, a, C) : (move.paths[id] ?? null); break; }
          case 'cascade': { const b = C - (moving.length - 1 - rank.get(id)!) * step; if (b <= 0) throw new ToolError('The cascade needs more counts than members × counts.'); paths[id] = b < C ? reshape(id, 0, b) : (move.paths[id] ?? null); break; }
          case 'canon': { const t = Number(args.travel ?? Math.max(1, C - (moving.length - 1) * step)), a = rank.get(id)! * step; if (a + t > C + 1e-9) throw new ToolError(`The canon needs ${(moving.length - 1) * step + t} counts; the move has ${C}.`); paths[id] = reshape(id, a, a + t); break; }
          case 'stabs': {
            const hits = (args.hits as number[] | undefined) ?? Array.from({ length: Math.max(1, Math.floor(C / 4)) }, (_, i) => i * 4), burst = Number(args.burst ?? 1);
            const windows = hits.map(h => [h, Math.min(C, h + burst)] as [number, number]).filter(([a, b]) => b > a);
            for (let i = 1; i < windows.length; i++) if (windows[i][0] < windows[i - 1][1]) throw new ToolError('Stab windows overlap; space the hits or shorten the burst.');
            const segments: PathSegment[] = []; let at = 0;
            windows.forEach(([a, b], i) => { if (a > at) segments.push({ id: `h${i}`, kind: 'hold', startCount: at, endCount: a }); segments.push({ id: `m${i}`, kind: 'line', startCount: a, endCount: b, ...(i < windows.length - 1 ? { to: lerp(from[id], to[id], (i + 1) / windows.length) } : {}) }); at = b; });
            if (at < C) segments.push({ id: 'set', kind: 'hold', startCount: at, endCount: C });
            paths[id] = { segments }; break;
          }
        }
      });
      if (!Object.keys(paths).length) throw new ToolError(`${pattern} changes nobody: none of ${labels(people, 8)} travels in the move into ${setLabel(p, index)} (their dots are the same in both sets). Schedule members who move, or change the destination first.`);
      const { project, notes } = edit(s, `${pattern} timing for ${people.length} performer(s) into ${setLabel(p, index)}`, draft => {
        const n = Object.keys(holds).length ? placeDots(draft, index, holds) : [];
        const m = draft.moves[index - 1];
        for (const [id, path] of Object.entries(paths)) { if (path) m.paths[id] = path; else delete m.paths[id]; }
        return n;
      });
      return { summary: `${pattern} timing on ${Object.keys(paths).length} performer(s) in the move into ${setLabel(project, index)}.`, data: { order: people.map(x => x.label).slice(0, 60), incomingMove: moveReport(project, index, new Set(people.map(x => x.id)), s), ...(notes.length ? { notes } : {}) } };
    },
  },
  {
    name: 'path_curve', title: 'Curve individual paths',
    description: 'Bends performers’ travel into a set: bulge (yards or "3 steps"; positive bows to the left of travel, negative to the right) or via (a point the path passes near, as a smooth cubic). Use to route around a form or to give a move a visual sweep.',
    inputSchema: S.obj({ session, set: setRef, members: memberSel, bulge: lengthS, via: pointS }, ['session', 'set', 'members']),
    run(args, ctx) {
      const s = sessionOf(ctx, args), p = s.project, index = setIndex(p, args.set);
      if (index === 0) throw new ToolError('Set 1 has no incoming move.');
      const people = members(s, args.members, 'members', p.sets[index - 1].positions), move = p.moves[index - 1], from = p.sets[index - 1].positions, to = p.sets[index].positions, out: Record<string, PerformerPath> = {}, skipped: string[] = [];
      for (const person of people) {
        const a = from[person.id], b = to[person.id];
        if (dist(a, b) < .05) { skipped.push(person.label); continue; }
        let path: PerformerPath | undefined;
        if (args.via !== undefined) {
          const v = point(p, args.via as PointInput, 'via');
          // A cubic through v at its midpoint: control points chosen so B(1/2) = v.
          const k = P((8 * v.x - a.x - b.x) / 6, (8 * v.y - a.y - b.y) / 6);
          const inside = (q: Point) => q.x >= 0 && q.y >= 0 && q.x <= p.field.width && q.y <= p.field.height;
          if (inside(k)) path = { segments: [{ id: 'via', kind: 'cubic', startCount: 0, endCount: move.counts, control1: k, control2: k }] };
        } else path = detourPath(a, b, length((args.bulge ?? '2 steps') as never, 'yards', 'bulge'), move.counts, p.field);
        if (path) out[person.id] = path; else skipped.push(person.label);
      }
      const { project } = edit(s, `Curve ${Object.keys(out).length} path(s) into ${setLabel(p, index)}`, draft => { Object.assign(draft.moves[index - 1].paths, out); });
      return { summary: `Curved ${Object.keys(out).length} path(s)${skipped.length ? `; skipped ${skipped.length} (holding or handles off the field)` : ''}.`, data: { skipped, incomingMove: moveReport(project, index, new Set(people.map(x => x.id)), s) } };
    },
  },
  {
    name: 'directions_set', title: 'Marching directions',
    description: 'Declares how performers march in a move (forward, backward, sideways/slide) so section/direction stride rules apply and drill_lint checks backward marching. Use direction "clear" to remove.',
    inputSchema: S.obj({ session, set: setRef, members: memberSel, direction: S.enum(['forward', 'backward', 'sideways', 'clear']) }, ['session', 'set', 'members', 'direction']),
    run(args, ctx) {
      const s = sessionOf(ctx, args), index = setIndex(s.project, args.set);
      if (index === 0) throw new ToolError('Set 1 has no incoming move.');
      const people = members(s, args.members, 'members', s.project.sets[index - 1].positions), d = String(args.direction);
      edit(s, `Declare ${d} for ${people.length} performer(s)`, draft => {
        const m = draft.moves[index - 1], dirs = { ...(m.marchingDirections ?? {}) };
        for (const x of people) { if (d === 'clear') delete dirs[x.id]; else dirs[x.id] = d as 'forward'; }
        if (Object.keys(dirs).length) m.marchingDirections = dirs; else delete m.marchingDirections;
      });
      return { summary: `${people.length} performer(s) marked ${d}.` };
    },
  },
  {
    name: 'route_create', title: 'Create a route',
    description: 'Adds shared route geometry for group movement: kind ellipse/circle {center, radius | radiusX, radiusY, startAngle (where the seam sits, default 90 = front), rotation}, curve {through: [points], closed} (smooth) or polyline {through, closed}. Returns its ID and length.',
    inputSchema: S.obj({ session, name: S.str(), kind: S.enum(['ellipse', 'circle', 'curve', 'polyline']), center: pointS, radius: lengthS, radiusX: lengthS, radiusY: lengthS, startAngle: { type: ['number', 'string'] }, rotation: S.num(), through: S.arr(pointS), closed: S.bool() }, ['session']),
    run(args, ctx) {
      const s = sessionOf(ctx, args), route = routeFromSpec(s.project, args, 'route');
      const { project } = edit(s, `Create route ${route.name}`, draft => { if ((draft.sharedRoutes ?? []).some(r => r.name.toLowerCase() === route.name.toLowerCase())) throw new ToolError(`A route named ${route.name} exists.`); draft.sharedRoutes = [...(draft.sharedRoutes ?? []), route]; });
      const L = compileRoute(route).length;
      return { summary: `Route ${route.name} (${route.id}): ${route.closed ? 'closed' : 'open'}, ${Math.round(L * 100) / 100} yd (${Math.round(L / STEP)} steps).`, data: { id: route.id, name: route.name, closed: route.closed, lengthYards: L, lengthSteps: L / STEP, routes: project.sharedRoutes!.length } };
    },
  },
  {
    name: 'group_motion', title: 'Group movement',
    description: 'Moves a group along a shared route for the move into a set: conveyor (everyone rides the route together at fixed intervals; closed routes default to even spacing), follow (follow the leader: each member retraces the leader’s path `delay` counts later) or countermarch (follow with a reverse cue). Phases carry forward automatically from the same group on the same route in the previous move; otherwise members are placed by projecting the leader onto the route. Members not on the route get straight entry connectors (entry counts, computed when omitted) unless prepare is "source" (rewrite the previous set’s dots onto the route). Give speed (yd/count), travel (leader yards), laps (closed routes) or let it default to 1 step per count. Destination dots are written to the set. Reports passing counts and spacing warnings.',
    inputSchema: S.obj({ session, set: setRef, mode: S.enum(['conveyor', 'follow', 'countermarch']), route: { description: 'Route ID/name, or an inline route spec (as route_create).' }, members: memberSel, speed: { type: ['number', 'string'], description: 'Yards per count along the route, or a step size such as "8 to 5" (per marching step: in compound meters a step spans the beat group, so this is safer than yards per count).' }, travel: lengthS, laps: S.num('Closed routes: laps for the leader.'), direction: { type: 'integer', enum: [1, -1], description: '+1 along the route’s drawn direction, -1 against it.' }, interval: lengthS, delay: S.num('follow/countermarch: counts between successive members (default interval / speed).'), cues: S.arr(S.obj({ count: S.num(), direction: { type: 'integer', enum: [-1, 0, 1] } }, ['count', 'direction']), 'Stop/go/reverse cues on the route clock (0 = when route travel starts).'), reverseAt: S.num('countermarch: route-clock count where the column reverses.'), entry: S.num('Counts of straight connector onto the route.'), exit: S.num('Counts of connector from the route to existing destination dots.'), prepare: S.enum(['connectors', 'source', 'none'], 'When members are not on the route: entry connectors (default), rewrite the previous set onto the route, or fail.'), order: S.enum(['given', 'along-route'], 'Member order: as given (leader first) or by where they stand along the route.'), name: S.str('Group name.'), endpointPolicy: S.enum(['reject', 'hold'], 'Open routes: reject running off the ends (default) or hold at the ends.') }, ['session', 'set', 'mode', 'route', 'members']),
    run(args, ctx) {
      const s = sessionOf(ctx, args), p = s.project, index = setIndex(p, args.set);
      if (index === 0) throw new ToolError('Group movement needs a move: name a set after Set 1.');
      const moveIndex = index - 1, move = p.moves[moveIndex], mode = String(args.mode) as GroupMotion['mode'];
      let route = findRoute(p, args.route), newRoute: SharedRoute | undefined;
      if (!route) {
        if (typeof args.route === 'string') throw new ToolError(`No route “${args.route}”. Routes: ${(p.sharedRoutes ?? []).map(r => r.name).join(', ') || 'none'}. Create one with route_create or pass a spec.`);
        route = newRoute = routeFromSpec(p, args.route as Record<string, unknown>, 'route');
      }
      const compiled = compileRoute(route), L = compiled.length;
      let people = members(s, args.members, 'members', p.sets[moveIndex].positions);
      if (people.length < 2) throw new ToolError('Group movement needs at least two members.');
      const from = p.sets[moveIndex].positions, warnings: string[] = [], snap: Record<string, Point> = {};
      const direction = Number(args.direction ?? 1) as 1 | -1;
      const proj = new Map(people.map(x => [x.id, routeProject(route!, from[x.id])]));
      if ((args.order ?? (mode === 'conveyor' ? 'along-route' : 'given')) === 'along-route') {
        // Leader is the member furthest along the travel direction.
        people = [...people].sort((a, b) => direction * (proj.get(b.id)!.distance - proj.get(a.id)!.distance));
      }
      const ids = people.map(x => x.id);
      // Carry forward: the same members ended the previous move on this route.
      const prior = moveIndex > 0 ? p.moves[moveIndex - 1].groupMotions?.find(g => g.routeId === route!.id && g.members.length === ids.length && g.members.every(id => ids.includes(id))) : undefined;
      let phase: number, interval: number, entry = Number(args.entry ?? 0), carried = false, offsetDirection = (-direction) as -1 | 1;
      const counts = move.counts, exit = Number(args.exit ?? 0);
      if (prior && !args.entry) {
        const priorMove = p.moves[moveIndex - 1], priorDuration = priorMove.counts - prior.entryCounts - prior.exitCounts;
        if (prior.exitCounts === 0) {
          const ends = prior.members.map((id, r) => [id, memberDistance(prior, r, priorDuration)] as const);
          if (mode === prior.mode || (mode !== 'conveyor' && prior.mode !== 'conveyor')) {
            if (mode === 'conveyor' && prior.mode === 'conveyor') { people = prior.members.map(id => people.find(x => x.id === id)!); phase = leaderDistance(prior, priorDuration); interval = prior.interval; offsetDirection = prior.offsetDirection; carried = true; }
            else if (mode !== 'conveyor') { const leader = ends.reduce((b, e) => direction * (e[1] - b[1]) > 0 ? e : b); people = [...prior.members].sort((a, b) => direction * ((ends.find(e => e[0] === b)![1]) - (ends.find(e => e[0] === a)![1]))).map(id => people.find(x => x.id === id)!); phase = leader[1]; interval = Math.abs(prior.speed * prior.delay) || prior.interval; carried = true; }
          }
        }
      }
      // Speed in yd/count, or as a step size ("8 to 5") read per marching step, so compound meters (counts on the eighth) march the size asked.
      const pulseHere = pulseAt(s.project, setStartCount(s.project, index - 1) + s.project.moves[index - 1].counts / 2);
      const stepSize = typeof args.speed === 'string' ? /^\s*(\d+(?:\.\d+)?)\s*(?:to|-|:)\s*5\s*$/i.exec(args.speed) : null;
      if (typeof args.speed === 'string' && !stepSize && !Number.isFinite(Number(args.speed))) throw new ToolError('speed must be yards per count or a step size such as "8 to 5".');
      const speedArg = stepSize ? 5 / Number(stepSize[1]) / pulseHere : args.speed !== undefined ? Number(args.speed) : undefined;
      if (!carried && args.interval === undefined && people.every(x => proj.get(x.id)!.offset < .1)) {
        // Members already standing on the route at an even spacing keep it: no re-spacing connectors.
        const ds = people.map(x => proj.get(x.id)!.distance), gaps = ds.slice(1).map((d, k) => { const g = direction * (ds[k] - d); return route!.closed ? ((g % L) + L) % L : g; });
        const avg = gaps.reduce((a, b) => a + b, 0) / gaps.length;
        if (avg > .05 && gaps.every(g => Math.abs(g - avg) <= .05 * avg + .02)) { interval = avg; warnings.push(`Interval ${Math.round(avg * 100) / 100} yd (${Math.round(avg / STEP * 10) / 10} steps) taken from where the members stand on the route.`); }
      }
      interval ??= args.interval !== undefined ? length(args.interval as never, 'yards', 'interval') : mode === 'conveyor' && route.closed ? L / people.length : 2 * STEP;
      const memberIds = people.map(x => x.id);
      if (!carried) {
        const leaderProj = proj.get(memberIds[0])!;
        phase = leaderProj.distance;
        const onRoute = memberIds.every((id, r) => {
          const want = mode === 'conveyor' ? phase! + offsetDirection * r * interval! : phase! - direction * r * interval!;
          return dist(compiled.atDistance(want), from[id]) < 1e-6;
        });
        const prepare = String(args.prepare ?? 'connectors');
        const offsets = memberIds.map((id, r) => dist(compiled.atDistance(mode === 'conveyor' ? phase! + offsetDirection * r * interval! : phase! - direction * r * interval!), from[id]));
        if (!onRoute && Math.max(...offsets) <= .1 && prepare !== 'none') {
          // Within a tenth of a yard: snap the previous set's dots onto the route instead of adding connectors.
          memberIds.forEach((id, r) => { snap[id] = compiled.atDistance(mode === 'conveyor' ? phase! + offsetDirection * r * interval! : phase! - direction * r * interval!); });
          warnings.push(`Snapped ${memberIds.length} dot(s) in the previous set onto the route (moved at most ${Math.round(Math.max(...offsets) * 1000) / 1000} yd).`);
        } else if (!onRoute) {
          if (prepare === 'none') throw new ToolError(`${people.length} members are not standing on ${route.name} at ${Math.round(interval * 100) / 100} yd intervals. Use prepare: "connectors" or "source".`);
          if (prepare === 'connectors' && !args.entry) {
            const far = Math.max(...memberIds.map((id, r) => dist(from[id], compiled.atDistance(mode === 'conveyor' ? phase! + offsetDirection * r * interval! : phase! - direction * r * interval!))));
            entry = Math.max(1, Math.ceil(far / .8));
            const farthest = memberIds.map((id, r) => ({ id, d: offsets[r] })).sort((a, b) => b.d - a.d).slice(0, 3).map(x => `${p.performers.find(q => q.id === x.id)!.label} ${Math.round(x.d * 10) / 10} yd`).join(', ');
            if (entry > counts / 2) throw new ToolError(`Getting onto ${route.name} needs about ${entry} counts of a ${counts}-count move (farthest from their route spots: ${farthest}). Place them on the route in the previous set first (form_place shape {type: "route", route: "${route.name}"}), or use prepare: "source".`);
            warnings.push(`Members join the route with ${entry}-count entry connectors: they are not at the group’s spacing (${Math.round(interval * 100) / 100} yd behind the leader at ${Math.round(phase! * 10) / 10} yd along the route; farthest ${farthest}). Give interval to match how they stand, or place them on the route first.`);
          }
        }
      }
      const duration = counts - entry - exit;
      if (duration <= 0) throw new ToolError('Entry and exit connectors leave no time on the route.');
      let speed = speedArg ?? (args.travel !== undefined ? length(args.travel as never, 'yards', 'travel') / duration : args.laps !== undefined ? Number(args.laps) * L / duration : STEP);
      speed = Math.abs(speed);
      let cues = (args.cues as GroupMotion['cues'] | undefined)?.map(c => ({ count: c.count, direction: (c.direction * direction) as -1 | 0 | 1 })) ?? [{ count: 0, direction }];
      if (mode === 'countermarch') {
        const at = Number(args.reverseAt ?? duration / 2);
        if (!args.cues) cues = [{ count: 0, direction }, { count: at, direction: (-direction) as -1 | 1 }];
      }
      if (cues[0].count > 0) cues = [{ count: 0, direction: cues[0].direction === 0 ? direction : cues[0].direction }, ...cues];
      const delay = mode === 'conveyor' ? 0 : Number(args.delay ?? interval / speed);
      const history = mode === 'conveyor' ? 0 : (people.length - 1) * delay;
      if (mode !== 'conveyor' && cues[0].count > -history) cues[0] = { ...cues[0], count: -history };
      const g: GroupMotion = { id: `${s.project.moves[moveIndex].id}-g${(move.groupMotions?.length ?? 0) + 1}-${Date.now().toString(36)}`.slice(0, 128), name: String(args.name ?? `${mode} ${route.name}`).slice(0, 80), routeId: route.id, mode, members: memberIds, delay, interval: mode === 'conveyor' ? interval : Math.max(.01, interval), offsetDirection, phase: phase!, speed, entryCounts: entry, exitCounts: exit, endpointPolicy: (args.endpointPolicy as 'hold' | 'reject') ?? 'reject', cues };
      if (cues.some(c => c.direction === 0) && mode !== 'conveyor') warnings.push('Stop cues in follow mode compress spacing: followers keep moving while the leader stops. Use a conveyor if the line should stop together.');
      if (route.closed && mode === 'conveyor' && people.length * interval > L * 1.005 + .02) throw new ToolError(`${people.length} members at ${Math.round(interval * 100) / 100} yd need ${Math.round(people.length * interval * 10) / 10} yd; ${route.name} is ${Math.round(L * 10) / 10} yd around. Reduce the interval or use a bigger route.`);
      if (!route.closed && g.endpointPolicy === 'reject') {
        for (let r = 0; r < people.length; r++) for (let k = 0; k <= 32; k++) {
          const d = memberDistance(g, r, duration * k / 32);
          if (d < -1e-6 || d > L + 1e-6) throw new ToolError(`${people[r].label} runs off the ${d < 0 ? 'start' : 'end'} of ${route.name} (${Math.round(d * 10) / 10} yd of ${Math.round(L * 10) / 10}). Reduce travel or delay, move the phase, choose endpointPolicy "hold", or lengthen the route.`);
        }
      }
      // Destination dots: where each member is when route travel ends.
      const updates: Record<string, Point> = {};
      memberIds.forEach((id, r) => { if (!exit) updates[id] = compiled.atDistance(memberDistance(g, r, duration)); });
      const prepared: Record<string, Point> = {};
      if (!carried && String(args.prepare ?? 'connectors') === 'source' && !entry) memberIds.forEach((id, r) => { prepared[id] = compiled.atDistance(memberDistance(g, r, 0)); });
      // Passing counts for follow/countermarch: when two members are at the same route distance.
      const passes: { pair: string; atCount: number }[] = [];
      if (mode !== 'conveyor') for (let a = 0; a < people.length && passes.length < 20; a++) for (let b = a + 1; b < people.length && passes.length < 20; b++) {
        let prev = memberDistance(g, a, 0) - memberDistance(g, b, 0);
        for (let k = 1; k <= 64; k++) { const t = duration * k / 64, d = memberDistance(g, a, t) - memberDistance(g, b, t); if (Math.sign(d) !== Math.sign(prev) && Math.abs(prev) > 1e-9) { passes.push({ pair: `${people[a].label}/${people[b].label}`, atCount: Math.round((entry + t) * 4) / 4 }); break; } prev = d; }
      }
      const { project, notes } = edit(s, `${mode} on ${route.name} into ${setLabel(p, index)}`, draft => {
        if (newRoute) draft.sharedRoutes = [...(draft.sharedRoutes ?? []), newRoute];
        const n: string[] = [];
        if (Object.keys(prepared).length) n.push(...placeDots(draft, moveIndex, prepared), `Rewrote ${Object.keys(prepared).length} dot(s) in ${setLabel(draft, moveIndex)} onto the route.`);
        if (Object.keys(snap).length) n.push(...placeDots(draft, moveIndex, snap, { keepPaths: true }));
        const m = draft.moves[moveIndex];
        if (m.groupMotions) { m.groupMotions = m.groupMotions.filter(x => !x.members.some(id => memberIds.includes(id))); if (!m.groupMotions.length) delete m.groupMotions; }
        n.push(...placeDots(draft, index, updates, { keepPaths: true }));
        for (const id of memberIds) delete draft.moves[moveIndex].paths[id];
        const target = draft.moves[moveIndex];
        target.groupMotions = [...(target.groupMotions ?? []), g];
        return n;
      });
      // The leader's real travel, stop cues included, and the step size it marches per beat.
      const travelled = Math.abs(leaderDistance(g, duration) - leaderDistance(g, 0)), perStep = strideText(speed * pulseHere);
      return { summary: `${mode} of ${people.length} on ${route.name} into ${setLabel(project, index)}: ${Math.round(travelled * 100) / 100} yd for the leader at ${Math.round(speed * 1000) / 1000} yd/count (${perStep} per ${pulseHere === 1 ? 'count' : `step of ${Math.round(pulseHere * 100) / 100} counts`})${g.cues.some(c => c.direction === 0) ? ', stops included' : ''}${carried ? ' (phase carried forward)' : ''}${entry ? `, ${entry}-count entry` : ''}.`, data: { group: { name: g.name, mode, route: route.name, leader: people[0].label, order: labels(people, 40), phase: g.phase, speed, interval: g.interval, delay, entryCounts: entry, exitCounts: exit, cues: g.cues, carried }, passes, warnings, set: setFacts(project, index), incomingMove: moveReport(project, index, new Set(memberIds), s), ...(notes.length ? { notes } : {}) } };
    },
  },
];
export { generateFormation };
