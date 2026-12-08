// The app's own show-wide analysis as data, explanations, and repair suggestions that are validated before they are offered.
import { TransitionAnalyzer } from '../../analysis/engine';
import { transitionInput, type AnalysisInput } from '../../analysis/input';
import { resolveAnalysisRules } from '../../analysis/rules';
import { effectiveMove } from '../../groupMotion';
import { sampleMovement } from '../../movementPaths';
import { setStartCount, validateProject } from '../../domain';
import { minTravelAssignment } from '../../authoring/assignment';
import { detourPath, earlyPath, latePath, windowPath } from '../../authoring/paths';
import { dist } from '../../authoring/geometry';
import { S } from '../schema';
import { ToolError, type Tool } from '../server';
import { measureOf, sessionOf, setFacts, byLabel, type Context } from '../context';
import { setIndex, setLabel, steps } from '../resolve';
import { sectionStrides, moveConflicts, stepText, pulseAt, longestGroupAt } from '../metrics';
import { diffMarkdown, diffProjects } from '../patch';
import { detachMoved, type FindingRecord, type Session } from '../session';
import { judged, inferredIn, kindOf } from '../strides';
import { crampedPairs, lint, median, moveLintWarnings, phasingWarnings, profileFor, type LintWarning } from './lint';
import { searchPassFixes, searchStepFixes, type Change } from '../clearPass';
import { remapLive, revoiceGroup } from './forms';
import { applySequence, moversOf, planSequence, sequenceDelays, sequenceGroups, sequenceText, timingOnly, weight } from '../transit';
import { moveTempo, stepLimitFor } from '../strides';
import type { LiveFormation, Point, Project, TransitionIssue } from '../../types';

const session = S.str('Session ID.');
const yieldNow = () => Promise.resolve();
let epoch = 1000;

export interface MoveResult { moveIndex: number; issues: TransitionIssue[]; elapsedMs: number; error?: string; pairs?: number }
export async function analyzeMove(project: Project, index: number, analyzer = new TransitionAnalyzer(), only?: Set<string>, s?: Pick<Session, 'strideProfile' | 'fixed'>): Promise<MoveResult> {
  const started = performance.now();
  try {
    if (s && index > 0) project = judged(s, index - 1, project);
    let input = transitionInput(project, index, ++epoch);
    if (!input) return { moveIndex: index - 1, issues: [], elapsedMs: 0 };
    if (only) input = { ...input, tracks: input.tracks.filter(t => only.has(t.id)), projectKey: `${input.projectKey}:subset` } as AnalysisInput;
    const result = await analyzer.analyze(input, () => false, yieldNow);
    return { moveIndex: index - 1, issues: result?.issues ?? [], elapsedMs: performance.now() - started, pairs: result?.stats.exactPairs };
  } catch (e) { return { moveIndex: index - 1, issues: [], elapsedMs: performance.now() - started, error: (e as Error).message }; }
}

/** Positions of two performers near a count, for measuring and explaining a finding. */
function pairTrack(project: Project, moveIndex: number, ids: string[], center: number, span: number, n: number) {
  const move = effectiveMove(project, moveIndex), from = project.sets[moveIndex].positions, to = project.sets[moveIndex + 1].positions;
  const lo = Math.max(0, center - span), hi = Math.min(move.counts, center + span);
  return Array.from({ length: n + 1 }, (_, k) => {
    const t = lo + (hi - lo) * k / n;
    return { local: t, at: Object.fromEntries(ids.map(id => [id, sampleMovement(from[id], to[id], move.paths[id], t, move.counts, move.transition)])) as Record<string, Point> };
  });
}
function measure(project: Project, moveIndex: number, issue: TransitionIssue) {
  const start = setStartCount(project, moveIndex), counts = project.moves[moveIndex].counts;
  const local = Math.max(0, Math.min(counts, (issue.atCount ?? start + counts / 2) - start));
  if (issue.type === 'collision' && issue.performerIds.length === 2) {
    const [a, b] = issue.performerIds;
    let best = { d: Infinity, t: local };
    for (const pass of [{ c: local, s: Math.max(1, counts / 8), n: 64 }]) for (const x of pairTrack(project, moveIndex, [a, b], pass.c, pass.s, pass.n)) { const d = dist(x.at[a], x.at[b]); if (d < best.d) best = { d, t: x.local }; }
    for (const x of pairTrack(project, moveIndex, [a, b], best.t, counts / 64 + .05, 32)) { const d = dist(x.at[a], x.at[b]); if (d < best.d) best = { d, t: x.local }; }
    return { distance: best.d, local: best.t };
  }
  if (issue.type === 'stride' && issue.performerIds.length === 1) {
    const id = issue.performerIds[0], n = Math.max(32, counts * 16), track = pairTrack(project, moveIndex, [id], counts / 2, counts / 2, n);
    let peak = 0, at = local;
    for (let k = 1; k < track.length; k++) { const v = dist(track[k].at[id], track[k - 1].at[id]) / (track[k].local - track[k - 1].local); if (v > peak) { peak = v; at = (track[k].local + track[k - 1].local) / 2; } }
    return { stride: Math.max(peak, issue.measurement?.lower ?? 0), local: at };
  }
  return { local };
}

export function findingRecord(project: Project, moveIndex: number, issue: TransitionIssue, n: number): FindingRecord {
  const label = byLabel(project), m = measure(project, moveIndex, issue), start = setStartCount(project, moveIndex);
  const people = issue.performerIds.map(id => project.performers.find(p => p.id === id)!).filter(Boolean);
  const inferred = inferredIn(project), rules = people.map(p => { const r = resolveAnalysisRules(project, moveIndex, p); return inferred?.has(p.id) ? { ...r, context: r.context.replace(/ declared$/, ' inferred from travel') } : r; });
  const sections = [...new Set(people.map(p => project.sections.find(s => s.id === p.sectionId)?.name))];
  const at = start + m.local, pos = measureOf(project, at);
  const data: Record<string, unknown> = {
    id: `F${moveIndex + 2}.${n}`, type: issue.type, severity: issue.severity, certainty: issue.certainty ?? 'confirmed',
    move: { fromSet: moveIndex + 1, toSet: moveIndex + 2, name: project.sets[moveIndex + 1].name, counts: project.moves[moveIndex].counts },
    performers: issue.performerIds.map(label), sections, atCount: Math.round(at * 100) / 100, localCount: Math.round(m.local * 100) / 100,
    ...(pos ? { measure: pos.measure, beat: Math.round(pos.beat * 100) / 100 } : {}),
    ...(m.distance !== undefined ? { distanceYards: Math.round(m.distance * 1000) / 1000, distanceSteps: steps(m.distance), minimumYards: Math.max(...rules.map(r => r.minimumSpacing)) } : {}),
    ...(m.stride !== undefined ? (() => { const at = start + project.moves[moveIndex].counts / 2, pulse = pulseAt(project, at), group = longestGroupAt(project, at); const digits = stepText(m.stride!, group) === stepText(rules[0].maximumStride, group) ? 2 : 1; return { strideYardsPerCount: Math.round(m.stride! * 1000) / 1000, stepSize: stepText(m.stride!, group, digits), maximumYardsPerCount: rules[0].maximumStride, allowedStepSize: stepText(rules[0].maximumStride, group, digits), ...(pulse !== 1 ? { countsPerStep: Math.round(pulse * 100) / 100, longestStepCounts: group } : {}) }; })() : {}),
    ...(issue.countRange ? { countRange: issue.countRange.map(c => Math.round(c * 100) / 100) } : {}),
    ...(issue.propIds?.length ? { props: issue.propIds } : {}),
    rule: rules.map(r => r.context).filter(Boolean).join('; ') || 'production defaults',
    message: issue.message,
  };
  // The engine words strides in counts per 5 yards (or yards per count on curved paths); say it in step sizes on the
  // longest step, as drill_lint does, and say "inferred from travel" where the direction was inferred, as the rule does.
  if (issue.type === 'stride' && data.stepSize) {
    const group = (data.longestStepCounts as number | undefined) ?? 1, limit = (max: string) => `over the ${data.allowedStepSize} allowed (${Math.round(Number(max) * 1000) / 1000} yd per count${group !== 1 ? ` on ${group}-count steps` : ''})`;
    data.message = issue.message
      .replace(/; (peak )?[\d.]+ steps per 5 yards\. Limit ([\d.]+) yd\/count \(minimum [\d.]+ steps per 5 yd\); /, (_m, peak: string | undefined, max: string) => `; ${peak ? 'peak ' : ''}step ${data.stepSize}, ${limit(max)}; `)
      .replace(/(possible )?peak stride bounded [\d.]+–[\d.]+ yd\/count\. Limit ([\d.]+) yd\/count \(minimum [\d.]+ steps per 5 yd\); /, (_m, possible: string | undefined, max: string) => `${possible ?? ''}peak step ${data.stepSize}, ${limit(max)}; `);
  }
  if (people.length && people.every(p => inferred?.has(p.id))) data.message = String(data.message).replace(/ declared(?=[.;/ ]|$)/g, ' inferred from travel');
  return { id: data.id as string, moveIndex, issue, data };
}

async function runAnalysis(s: Session, which: number[]) {
  const analyzer = new TransitionAnalyzer(), results: MoveResult[] = [];
  for (const i of which) results.push(await analyzeMove(s.project, i, analyzer, undefined, s));
  s.findings.clear();
  const findings: FindingRecord[] = [];
  for (const r of results) { const p = judged(s, r.moveIndex, s.project); r.issues.forEach((issue, k) => { const f = findingRecord(p, r.moveIndex, issue, k + 1); s.findings.set(f.id, f); findings.push(f); }); }
  return { results, findings };
}
const moveList = (project: Project, input: unknown): number[] => {
  if (input === undefined || input === 'all') return project.sets.map((_, i) => i).filter(i => i > 0 || !!project.stagingObjects?.length && !!project.clearanceRules);
  const list = Array.isArray(input) ? input : [input];
  return list.map(v => setIndex(project, v)).filter(i => i > 0);
};

/** Neighbourhood of a finding: performers whose travel passes near the pair’s travel. */
function neighbourhood(project: Project, moveIndex: number, ids: string[], radius = 5): Set<string> {
  const from = project.sets[moveIndex].positions, to = project.sets[moveIndex + 1].positions;
  const box = ids.reduce((b, id) => ({ x0: Math.min(b.x0, from[id].x, to[id].x), x1: Math.max(b.x1, from[id].x, to[id].x), y0: Math.min(b.y0, from[id].y, to[id].y), y1: Math.max(b.y1, from[id].y, to[id].y) }), { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity });
  return new Set(project.performers.filter(p => { const a = from[p.id], b = to[p.id]; return Math.max(a.x, b.x) >= box.x0 - radius && Math.min(a.x, b.x) <= box.x1 + radius && Math.max(a.y, b.y) >= box.y0 - radius && Math.min(a.y, b.y) <= box.y1 + radius; }).map(p => p.id));
}
/** Performers whose travel comes within `radius` of these performers' travel, whatever the timing (segment to segment). */
function pathNeighbourhood(project: Project, moveIndex: number, ids: string[], radius: number): Set<string> {
  const from = project.sets[moveIndex].positions, to = project.sets[moveIndex + 1].positions;
  const segPoint = (p: Point, a: Point, b: Point) => { const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l)) : 0; return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy); };
  const cross = (a: Point, b: Point, c: Point, d: Point) => { const o = (p: Point, q: Point, r: Point) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; };
  const segDist = (a: Point, b: Point, c: Point, d: Point) => cross(a, b, c, d) ? 0 : Math.min(segPoint(a, c, d), segPoint(b, c, d), segPoint(c, a, b), segPoint(d, a, b));
  return new Set(project.performers.filter(p => from[p.id] && to[p.id] && ids.some(id => id === p.id || segDist(from[p.id], to[p.id], from[id], to[id]) < radius)).map(p => p.id));
}
const score = (issues: TransitionIssue[]) => issues.reduce((n, i) => n + (i.severity === 'danger' ? 3 : 1), 0);

/** A move's lint by rule: step-size warnings and the performers in them, close-pass pairs and the closest, pairs with guard inside the equipment room, every other rule. */
function lintTally(s: Session, project: Project, k: number) {
  const w = k < project.sets.length ? moveLintWarnings(s, project, k) : [], step = w.filter(x => x.rule === 'step-size'), pass = w.filter(x => x.rule === 'close-pass'), guard = w.filter(x => x.rule === 'guard-spacing-move');
  const pairs = pass.flatMap(x => (x.data?.pairs as { yards: number }[] | undefined) ?? []);
  // The warnings list the closest twelve pairs and count them all.
  const count = (list: LintWarning[]) => list.reduce((n, x) => n + Number(x.data?.count ?? (x.data?.pairs as unknown[] | undefined)?.length ?? 0), 0);
  // Every other rule counted too: a nudge may not add one.
  const other: Record<string, number> = {}; for (const x of w) if (x.rule !== 'step-size' && x.rule !== 'close-pass' && x.rule !== 'guard-spacing-move' && x.severity === 'warning') other[x.rule] = (other[x.rule] ?? 0) + Math.max(1, x.performers.length);
  return { step: step.length, stepPeople: step.reduce((a, x) => a + x.performers.length, 0), passes: count(pass), closest: Math.min(1, ...pairs.map(x => x.yards)), guard: count(guard), other };
}
type LintTally = ReturnType<typeof lintTally>;
/** Whether b is worse than a on any rule (a fixed close pass never pays for a new step-size warning or guard pair). */
const worseLint = (a: LintTally, b: LintTally) => b.step > a.step || b.stepPeople > a.stepPeople || b.passes > a.passes || (b.passes === a.passes && b.closest < a.closest - 1e-6) || b.guard > a.guard || Object.entries(b.other).some(([rule, n]) => n > (a.other[rule] ?? 0));

/** Fixes beyond local tweaks: where the findings come from and what to restage. */
function structuralHints(project: Project, mi: number, issues: TransitionIssue[], best?: { findingsAfter: number; dangerAfter: number }, offered: string[] = [], checked?: { voiced: Map<string, 'same' | 'tried'>; sequenced: boolean }): string[] {
  const hints: string[] = [], dest = project.sets[mi + 1], label = new Map(project.performers.map(p => [p.id, p]));
  const formOf = (id: string) => dest.liveFormations?.find(f => f.members.some(m => m.performerId === id))?.name ?? project.sections.find(x => x.id === label.get(id)?.sectionId)?.name ?? 'dots';
  const pairs = issues.filter(i => i.performerIds.length === 2 && i.type === 'collision');
  // Parts of one placement are named "Name 1", "Name 2"…: crossings between them happen inside one placement.
  const placementOf = (id: string) => formOf(id).replace(/\s+\d+$/, '');
  const across = new Map<string, number>(), within = new Map<string, number>();
  for (const i of pairs) {
    const a = placementOf(i.performerIds[0]), b = placementOf(i.performerIds[1]);
    if (a === b) within.set(a, (within.get(a) ?? 0) + 1); else { const key = [a, b].sort().join(' × '); across.set(key, (across.get(key) ?? 0) + 1); }
  }
  const inside = [...within].sort((x, y) => y[1] - x[1]).slice(0, 3);
  // Advice already followed is not given again: a group re-voiced here without a better voicing on its dots, and sections
  // that no stagger helps, are as a form_place call with assign "voiced" and sequence: true would leave them.
  const settled = (name: string) => { const st = [...(checked?.voiced ?? [])].filter(([n]) => n === name || n.replace(/\s+\d+$/, '') === name).map(([, v]) => v); return !!checked?.sequenced && !offered.includes('sequence') && st.length > 0 && st.every(v => v === 'same' || !offered.includes('revoice')); };
  const restage = 'add a set halfway (set_add after, arriveAt) so they pass at different times, or restage (another shape or assignment, or a destination that leaves a lane)';
  const tried = offered.some(x => x === 'revoice' || x === 'sequence') ? 'The suggestions above re-voice or sequence it; if none clears it' : 'Re-voicing it on its own dots and sequencing its sections did not clear it here';
  const same = (name: string) => [...(checked?.voiced ?? [])].filter(([n]) => n === name || n.replace(/\s+\d+$/, '') === name).every(([, v]) => v === 'same');
  const done = inside.filter(([k]) => settled(k)), open = inside.filter(([k]) => !settled(k));
  if (done.length) hints.push(`${done.map(([k, n]) => `${k} (${n})`).join(', ')}: members of one placement cross each other on the way in. ${done.every(([k]) => same(k)) ? 'Each is already voiced on its dots' : 'Re-voicing on these dots does not clear it'} and no stagger of the sections helps (both checked here), so placing it again with assign: "voiced" and sequence: true would not change this move: ${restage}.`);
  if (open.length) hints.push(`${open.map(([k, n]) => `${k} (${n})`).join(', ')}: members of one placement cross each other on the way in. ${tried}: place it again with assign: "voiced" (sections together in the order and direction that pass fewest people) and sequence: true (sections leave in turn), or add a set halfway (set_add after, arriveAt).`);
  const top = [...across].sort((x, y) => y[1] - x[1]).slice(0, 3);
  if (top.length && top.reduce((n, [, k]) => n + k, 0) * 2 >= pairs.length) {
    const both = top.filter(([k]) => k.split(' × ').every(settled)), rest = top.filter(([k]) => !k.split(' × ').every(settled));
    if (both.length) hints.push(`${both.map(([k, n]) => `${k} (${n})`).join(', ')}: these groups' paths cross. ${both.every(([k]) => k.split(' × ').every(same)) ? "Each is already voiced against the other's paths" : "Re-voicing either on its dots does not clear them"} and no stagger of their sections helps (checked here), so placing both again in one form_place call with assign: "voiced" and sequence: true would not change this move: ${restage}.`);
    if (rest.length) hints.push(`${rest.map(([k, n]) => `${k} (${n})`).join(', ')}: these groups' paths cross. ${offered.some(x => x === 'revoice' || x === 'sequence' || x === 'regroup') ? 'The suggestions above re-voice one group on its own dots or start a group late or early; if none clears them' : 'Re-voicing each group on its own dots and starting either late or early did not clear them here'}: place both in one form_place call with assign: "voiced" and sequence: true, bring one group in from the other side of its form, or add a set halfway (set_add after, arriveAt).`);
  }
  const strides = issues.filter(i => i.type === 'stride').length;
  if (strides >= 3) hints.push(`${strides} step-size findings: add counts, split the move with a set halfway (set_add arriveAt), or bring the destination closer (form_place fit).`);
  if (best ? best.dangerAfter > 0 : issues.some(i => i.severity === 'danger')) hints.push('Dangers remain after every local fix: restage this move (another assignment such as section-runs, a different destination, or an intermediate set).');
  return hints;
}

type LintRule = 'close-pass' | 'guard-spacing-move' | 'step-size';
const clearPasses = (s: Session, base: Project, index: number, only: string[] | undefined, max: number, register = true) => clearLint(s, base, index, 'close-pass', only, max, register);
/**
 * repair_suggest lint: clears the move's close-pass, guard spacing or step-size warning. A pair is parted by the timing, bows
 * and dots of either member, their form's timing, and two of these together, screened by the lint's own distances. A member
 * over the step limit gets more time (their form leaving earlier with them, or they alone; a later landing last), a bow
 * travelled straight, or the dot a little closer. The best are checked like every repair (no danger, step-size finding or
 * other lint warning added, the next move no worse) and must lower the warning's count. A pass that clears may stay inside
 * the interval: the findings may rise by as many as it clears.
 */
async function clearLint(s: Session, base: Project, index: number, rule: LintRule, only: string[] | undefined, max: number, register = true) {
  const mi = index - 1, label = byLabel(base), idOf = new Map(base.performers.map(p => [p.label, p.id])), move = base.moves[mi];
  const pairsRule = rule !== 'step-size', profile = profileFor(s, base), guardMin = profile.guard.moveMinimumYards;
  const key = (name: string) => name.split('/').map(x => x.trim()).sort().join('/');
  const wanted = only?.length ? new Set(only.map(key)) : undefined;
  type Target = { name: string; ids: string[]; yards?: number };
  // The pairs of the move's warning (closest first) or the members in it, the ones asked for.
  const warningIn = (project: Project) => moveLintWarnings(s, project, index).filter(x => x.rule === rule);
  const pairsOf = (w: LintWarning[]) => w.flatMap(x => (x.data?.pairs ?? []) as { pair: string; yards: number }[]);
  const targetsIn = (project: Project): Target[] => {
    const w = warningIn(project), all: Target[] = pairsRule ? pairsOf(w).map(x => ({ name: x.pair, ids: x.pair.split('/').map(l => idOf.get(l)!), yards: x.yards })) : [...new Set(w.flatMap(x => x.performers))].map(l => ({ name: l, ids: [idOf.get(l)!] }));
    return all.filter(x => x.ids.every(Boolean) && (!wanted || wanted.has(key(x.name))));
  };
  const noun = rule === 'close-pass' ? 'close-pass' : rule === 'guard-spacing-move' ? 'guard spacing' : 'step-size';
  const listed = targetsIn(base);
  if (!listed.length) {
    const w = warningIn(base);
    if (!w.length) return { summary: `No ${noun} warning in the move into ${setLabel(base, index)}.`, data: { suggestions: [] }, found: [] };
    throw new ToolError(`None of ${only!.join(', ')} is in the ${noun} warning of the move into ${setLabel(base, index)} (${(pairsRule ? pairsOf(w).map(x => `${x.pair} ${x.yards} yd`) : [...new Set(w.flatMap(x => x.performers))]).join(', ')}).`);
  }
  const lim = { winds: .75, battery: 1, guard: 1, ...profile.passes };
  const kind = new Map(base.performers.map(p => [p.id, kindOf(base, s, p)]));
  const needs = (id: string) => { const k = kind.get(id); return k === 'pit' ? 0 : k === 'battery' ? lim.battery : k === 'guard' ? lim.guard : lim.winds; };
  const closeNeed = (a: string, b: string) => needs(a) && needs(b) ? Math.max(needs(a), needs(b)) : 0;
  // Pairs with guard need the profile's equipment room in a move (the pit too, as the lint counts them); the rest their passing distance.
  const roomNeed = (a: string, b: string) => kind.get(a) === 'guard' || kind.get(b) === 'guard' ? Math.max(guardMin, closeNeed(a, b)) : closeNeed(a, b);
  const grouped = new Set(move.groupMotions?.flatMap(g => g.members) ?? []), jb = judged(s, mi, base), person = new Map(base.performers.map(p => [p.id, p]));
  const fromP = base.sets[mi].positions;
  let searched = 0;
  const search = (project: Project, targets: Target[]) => {
    const t0 = performance.now(), dest = project.sets[index];
    const formOf = (id: string) => dest.liveFormations?.find(f => f.members.some(m => m.performerId === id));
    const common = {
      project, mi, field: base.field, label,
      limit: (id: string, to: Point) => stepLimitFor(s, project, mi, person.get(id)!, fromP[id], to) ?? resolveAnalysisRules(jb, mi, person.get(id)!).maximumStride,
      groupOf: (id: string) => { const f = formOf(id); if (f) return { name: f.name, ids: f.members.map(m => m.performerId) }; const sec = base.sections.find(x => x.id === person.get(id)!.sectionId); return sec ? { name: sec.name, ids: base.performers.filter(x => x.sectionId === sec.id).map(x => x.id) } : undefined; },
      free: (id: string) => !grouped.has(id) && !s.fixed.has(id),
    };
    const r = rule === 'step-size' ? searchStepFixes({ ...common, passing: roomNeed, members: targets.map(x => x.ids[0]), group: moveTempo(project, mi).group, sectionOf: id => base.sections.find(x => x.id === person.get(id)?.sectionId)?.name ?? '' })
      : searchPassFixes({ ...common, passing: rule === 'close-pass' ? closeNeed : roomNeed, pairs: targets.map(x => x.ids as [string, string]) });
    searched += performance.now() - t0;
    return r;
  };
  const apply = (project: Project, changes: Change[]) => {
    const d: Project = { ...project, sets: project.sets.map((st, k) => k === index ? { ...st, positions: { ...st.positions } } : st), moves: project.moves.map((m, k) => k === mi ? { ...m, paths: { ...m.paths } } : m) };
    for (const c of changes) {
      if (c.path === null) delete d.moves[mi].paths[c.id]; else if (c.path) d.moves[mi].paths[c.id] = structuredClone(c.path);
      if (c.dot) { const prior = { ...d.sets[index].positions }; d.sets[index].positions[c.id] = c.dot; d.sets[index] = detachMoved(d.sets[index], prior); }
    }
    return d;
  };
  const dangers = (issues: TransitionIssue[]) => issues.filter(i => i.severity === 'danger').length, strides = (issues: TransitionIssue[]) => issues.filter(i => i.type === 'stride').length;
  // The warning's own count, and every other rule, which may not get worse.
  const metric = (l: LintTally) => rule === 'close-pass' ? l.passes : rule === 'guard-spacing-move' ? l.guard : l.stepPeople;
  const otherWorse = (was: LintTally, now: LintTally) => now.step > was.step || (rule !== 'step-size' && now.stepPeople > was.stepPeople) || (rule !== 'close-pass' && now.passes > was.passes) || (rule !== 'guard-spacing-move' && now.guard > was.guard) || Object.entries(now.other).some(([r, n]) => n > (was.other[r] ?? 0));
  type State = { project: Project; lint: LintTally; issues: TransitionIssue[] };
  const start: State = { project: base, lint: lintTally(s, base, index), issues: (await analyzeMove(base, index, undefined, undefined, s)).issues };
  const nextLintBefore = lintTally(s, base, index + 1), crampedBefore = crampedPairs(s, base, index).length;
  let nextBefore: number | undefined;
  const nextScore = async (project: Project) => { const r = await analyzeMove(project, index + 1, undefined, undefined, s); return r.error ? Infinity : score(r.issues); };
  type Checked = State & { text: string; pair: string; yards: [number, number]; changes: Change[]; order: number; lone?: boolean };
  // The full analysis is the slow part: at most 24 per call, 6 when the move has more trouble than a repair can clear.
  let analyses = 0, checks = 0;
  const cap = metric(start.lint) > 6 ? 6 : 24, checkCap = metric(start.lint) > 6 ? 12 : 60;
  // A fix is kept only if it lowers the warning's count from the state it starts from, no other rule worse, no danger or
  // step-size finding added, and the findings up by no more than the passes it cleared (a cleared pass may stay inside the interval).
  const check = async (from: State, changes: Change[], text: string, pair: string, yards: [number, number], order = 0, lone = false): Promise<Checked | undefined> => {
    if (++checks > checkCap) return undefined;
    let project: Project; try { project = validateProject(apply(from.project, changes)); } catch { return undefined; }
    const lint = lintTally(s, project, index), was = from.lint;
    if (metric(lint) >= metric(was) || otherWorse(was, lint)) return undefined;
    const dotsMoved = Object.keys(base.sets[index].positions).some(id => dist(base.sets[index].positions[id], project.sets[index].positions[id]) > 1e-9);
    if (dotsMoved && crampedPairs(s, project, index).length > crampedBefore) return undefined;
    if (dotsMoved && index + 1 < base.sets.length && worseLint(nextLintBefore, lintTally(s, project, index + 1))) return undefined;
    if (++analyses > cap) return undefined;
    const full = await analyzeMove(project, index, undefined, undefined, s);
    if (full.error || dangers(full.issues) > dangers(from.issues) || strides(full.issues) > strides(from.issues) || full.issues.length > from.issues.length + (pairsRule ? metric(was) - metric(lint) : 0)) return undefined;
    if (dotsMoved && index + 1 < base.sets.length) { nextBefore ??= await nextScore(base); if (await nextScore(project) > nextBefore) return undefined; }
    return { project, lint, issues: full.issues, text, pair, yards, changes, order, lone };
  };
  // Round one: up to three checked fixes per pair (or member), each from the move as it is. Then, fix by fix, the best for the
  // first left, searched again on the move as fixed so far, until none is left or none of the rest can be cleared.
  const first = search(base, listed), singles: Checked[] = [], firstChecked = new Map<string, Checked | undefined>();
  const measured = first.measured;
  // Members over the step limit, the worst first.
  if (measured) listed.sort((a, b) => (measured.get(a.ids[0])?.now ?? 99) - (measured.get(b.ids[0])?.now ?? 99));
  for (const f of first.fixes) {
    const tries = first.fixes.filter(x => x.pair === f.pair && firstChecked.has(x.text)).length;
    if (singles.filter(x => x.pair === f.pair).length >= 3 || tries >= 5) continue;
    const c = await check(start, f.changes, f.text, f.pair, [f.before, f.after], first.fixes.indexOf(f), !!f.lone); firstChecked.set(f.text, c); if (c) singles.push(c);
  }
  const steps: Checked[] = [];
  let state: State = start, fixes = first.fixes;
  for (let round = 0; round < 6; round++) {
    let took: Checked | undefined;
    for (const f of fixes.slice(0, 12)) { took = round === 0 && firstChecked.has(f.text) ? firstChecked.get(f.text) : await check(state, f.changes, f.text, f.pair, [f.before, f.after], 0, !!f.lone); if (took) break; }
    if (!took) break;
    steps.push(took); state = took;
    const left = targetsIn(state.project);
    if (!left.length) break;
    fixes = search(state.project, left).fixes;
  }
  const offered: Checked[] = [];
  if (steps.length > 1) offered.push({ ...state, text: steps.map(x => x.text).join('; '), pair: steps.map(x => x.pair).join(', '), yards: [Math.min(...steps.map(x => x.yards[0])), Math.min(...steps.map(x => x.yards[1]))], changes: steps.flatMap(x => x.changes), order: -1, lone: steps.some(x => x.lone) });
  for (const c of singles) if (!offered.some(o => o.text === c.text)) offered.push(c);
  // Pairs: a member kept with its form, then the fewest people changed. Steps: the search's own order, a form leaving together first.
  offered.sort((a, b) => dangers(a.issues) - dangers(b.issues) || strides(a.issues) - strides(b.issues) || metric(a.lint) - metric(b.lint) || a.lint.passes - b.lint.passes || Number(!!a.lone) - Number(!!b.lone) || (pairsRule ? a.changes.length - b.changes.length : a.order - b.order) || a.issues.length - b.issues.length);
  offered.splice(max);
  if (register) s.suggestions.clear();
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const strategy = rule === 'close-pass' ? 'clear-pass' : rule === 'guard-spacing-move' ? 'clear-guard' : 'clear-step';
  const limitOf = (name: string) => measured?.get(idOf.get(name.split(', ')[0]) ?? '')?.need;
  const out = offered.map((c, k) => {
    const id = `R${index}.${k + 1}`;
    if (register) s.suggestions.set(id, { id, label: c.text, project: c.project, moveIndex: mi, summary: {} });
    const what = pairsRule ? { pair: c.pair, yards: { before: r2(c.yards[0]), after: r2(c.yards[1]) } } : { member: c.pair, stepsPer5: { before: c.yards[0], after: c.yards[1], limit: limitOf(c.pair) } };
    return { id, strategy, description: c.text, ...what, findingsBefore: start.issues.length, findingsAfter: c.issues.length, dangerBefore: dangers(start.issues), dangerAfter: dangers(c.issues), strideAfter: strides(c.issues), closePassesBefore: start.lint.passes, closePassesAfter: c.lint.passes, ...(rule === 'close-pass' ? {} : { rule, lintBefore: metric(start.lint), lintAfter: metric(c.lint) }), remaining: c.issues.slice(0, 5).map((i, n) => findingRecord(judged(s, mi, c.project), mi, i, n + 1).data), diff: diffMarkdown(diffProjects(base, c.project)) };
  });
  const shown = listed.slice(0, 4).map(x => pairsRule ? `${x.name} ${x.yards} yd` : (() => { const m = measured?.get(x.ids[0]); return m ? `${x.name} ${m.now} to 5, limit ${m.need}` : x.name; })()).join(', ');
  const what = `${listed.length} ${rule === 'close-pass' ? 'close pass(es)' : rule === 'guard-spacing-move' ? `pair(s) with guard inside ${guardMin} yd` : 'member(s) over the step limit'} in the move into ${setLabel(base, index)} (${shown}${listed.length > 4 ? '…' : ''})`;
  const tried = pairsRule ? 'staggers, window shifts, bows (timed members too), nudges and form timing, alone and two at a time' : 'more time (the form leaving earlier with them, or they alone; a later landing), a bow travelled straight, and the dot up to a yard closer';
  const roomText = (name: string, n: { after: number; need: number; text: string }) => pairsRule ? `${name} widens to ${r2(n.after)} yd at best, short of ${r2(n.need)} (${n.text})` : `${name} comes to ${n.after} to 5 at best, short of ${n.need} (${n.text})`;
  // The most room any change found for each pair (or the smallest step for each member), cleared or not.
  const room = listed.map(x => { const n = first.nearest.get(x.name); return pairsRule ? { pair: x.name, yards: x.yards, need: r2(rule === 'close-pass' ? closeNeed(x.ids[0], x.ids[1]) : roomNeed(x.ids[0], x.ids[1])), ...(n ? { best: r2(n.after), change: n.text } : {}) } : { member: x.name, stepsPer5: measured?.get(x.ids[0])?.now, need: measured?.get(x.ids[0])?.need, ...(n ? { best: n.after, change: n.text } : {}) }; });
  if (!out.length) {
    const near = [...first.nearest].sort((a, b) => pairsRule ? b[1].after - a[1].after : b[1].after - a[1].after).slice(0, 3).map(([name, n]) => roomText(name, n));
    const restage = pairsRule ? 'Restage the crossing: another assignment for one of the groups, a set halfway (set_add after, arriveAt) so they pass at different times, or a destination that leaves a lane.' : 'Give the move more counts (repair_suggest with strategies: ["extend"], or borrow from the move before), bring the destination closer (form_place fit), or reassign.';
    return { summary: `No change tried here ${pairsRule ? 'clears' : 'fixes'} ${what}: ${tried}${first.fixes.length ? `; ${first.fixes.length} cleared ${pairsRule ? 'a pair' : 'a member'} in the samples but added a warning, a danger or findings elsewhere` : ''}.${near.length ? ` ${near.join('; ')}.` : ''} ${restage}`, data: { suggestions: [], room, searchedMs: Math.round(searched) }, found: [] };
  }
  const best = out[0], o0 = offered[0], remain = metric(o0.lint), lim0 = limitOf(o0.pair);
  const n = remain ? [...first.nearest].find(([name]) => !o0.pair.includes(name)) : undefined;
  const leftNote = remain ? ` ${remain} ${rule === 'close-pass' ? 'close pass(es) remain' : rule === 'guard-spacing-move' ? 'pair(s) with guard remain inside the room' : 'member(s) remain over the step limit'}: none of ${tried} ${pairsRule ? 'clears' : 'fixes'} them${n ? ` (${roomText(n[0], n[1])})` : ''}.` : '';
  const tally = rule === 'close-pass' ? `lint close passes ${best.closePassesBefore} → ${best.closePassesAfter}` : `${rule === 'guard-spacing-move' ? 'lint guard pairs' : 'members over the step limit'} ${metric(start.lint)} → ${remain}`;
  const change = pairsRule ? `${o0.pair} ${r2(o0.yards[0])} → ${r2(o0.yards[1])} yd` : `${o0.pair} ${o0.yards[0]} → ${o0.yards[1]} to 5${lim0 ? `, limit ${lim0}` : ''}`;
  return { summary: `${out.length} validated fix(es) for ${what}; best: ${best.description} (${change}; ${tally}; findings ${best.findingsBefore} → ${best.findingsAfter}). Apply with repair_apply.${leftNote}`, data: { suggestions: out, room, searchedMs: Math.round(searched) }, found: out.map((entry, k) => ({ entry, project: offered[k].project })) };
}

/** A block of dots moved front to back at one set; live forms that move whole move with it, the rest let their moved members go. */
function shiftAt(project: Project, index: number, ids: string[], dy: number): Project | undefined {
  const set = project.sets[index], moved = new Set(ids);
  if ([project.moves[index - 1], project.moves[index]].some(m => m?.groupMotions?.some(g => g.members.some(id => moved.has(id))))) return undefined;
  const positions = { ...set.positions };
  for (const id of ids) { const q = positions[id]; if (!q || q.y + dy < 0 || q.y + dy > project.field.height) return undefined; positions[id] = { x: q.x, y: q.y + dy }; }
  const whole = (f: LiveFormation) => f.members.every(m => moved.has(m.performerId)), m = (q: Point) => ({ x: q.x, y: q.y + dy });
  const live = set.liveFormations?.map(f => !whole(f) ? f : { ...f, options: { ...f.options, center: m(f.options.center) }, ...(f.bezier ? { bezier: { ...f.bezier, anchors: f.bezier.anchors.map(a => ({ ...a, point: m(a.point), incoming: m(a.incoming), outgoing: m(a.outgoing) })) } } : {}), ...(f.scatter ? { scatter: { ...f.scatter, points: f.scatter.points.map(m), region: { ...f.scatter.region, vertices: f.scatter.region.vertices.map(m) } } } : {}) });
  // Members of a form that moved whole count as unmoved, so only partly moved forms let members go.
  const stayed = new Set((live ?? []).filter(f => whole(f)).flatMap(f => f.members.map(x => x.performerId)));
  const before = Object.fromEntries(Object.entries(set.positions).map(([id, q]) => [id, stayed.has(id) ? positions[id] : q]));
  const next = detachMoved({ ...set, positions, ...(live ? { liveFormations: live } : {}) }, before);
  try { return validateProject({ ...project, sets: project.sets.map((x, k) => k === index ? next : x) }); } catch { return undefined; }
}

/**
 * repair_suggest lint: "phasing": brings the battery within the phasing distance of the winds at a set, front to back, as a
 * drill writer would: the battery whole steps toward the winds, the winds toward the battery, or both part of the way, each
 * as a block (live forms move with it). Each is checked on the moves on both sides (no danger or step-size finding added, no
 * more findings) and by drill_lint at this set and the next (no other warning added).
 */
async function clearPhasing(s: Session, base: Project, index: number, max: number) {
  const profile = profileFor(s, base), w = phasingWarnings(s, profile, base, index)[0];
  if (!w) return { summary: `No phasing warning at ${setLabel(base, index)}.`, data: { suggestions: [] } };
  const gap = Number(w.data!.yards), exact = phasingGap(s, base, index, false), limit = Number(w.data!.limit), behind = w.data!.battery === 'behind', STEP = 5 / 8;
  const kind = new Map(base.performers.map(p => [p.id, kindOf(base, s, p)])), pos = base.sets[index].positions;
  const battery = base.performers.filter(p => kind.get(p.id) === 'battery' && pos[p.id]).map(p => p.id), winds = base.performers.filter(p => (kind.get(p.id) === 'brass' || kind.get(p.id) === 'woodwind') && pos[p.id]).map(p => p.id);
  // The fewest whole steps that bring it within the limit; y grows toward the audience.
  const need = Math.max(1, Math.ceil((exact - limit) / STEP - 1e-9)), toward = behind ? 1 : -1;
  const fwd = (d: number) => d > 0 ? 'forward' : 'back', st = (k: number) => `${k} step${k === 1 ? '' : 's'}`;
  const ways: { text: string; shifts: [string[], number][] }[] = [
    ...[need, need + 1, need + 2].map(k => ({ text: `The battery moves ${st(k)} ${fwd(toward)} as a block`, shifts: [[battery, toward * k * STEP]] as [string[], number][] })),
    ...[need, need + 1].map(k => ({ text: `The winds move ${st(k)} ${fwd(-toward)} as a block`, shifts: [[winds, -toward * k * STEP]] as [string[], number][] })),
    ...(need >= 2 ? [{ text: `The battery moves ${st(Math.ceil(need / 2))} ${fwd(toward)} and the winds ${st(Math.floor(need / 2))} ${fwd(-toward)}`, shifts: [[battery, toward * Math.ceil(need / 2) * STEP], [winds, -toward * Math.floor(need / 2) * STEP]] as [string[], number][] }] : []),
  ];
  const moves = [index, index + 1].filter(k => k >= 1 && k < base.sets.length);
  const weightOf = (x: LintWarning) => Number(x.data?.count ?? /^(\d+) (?:pair|member)/.exec(x.rationale)?.[1] ?? Math.max(1, x.performers.length));
  const tallyOf = (project: Project) => { const by: Record<string, number> = {}; for (const x of lint({ ...s, project } as Session, profile, { sets: moves.length ? [...new Set([index, ...moves])] : [index] }).warnings) if (x.severity === 'warning') by[x.rule] = (by[x.rule] ?? 0) + weightOf(x); return by; };
  const findings = async (project: Project) => Promise.all(moves.map(async k => (await analyzeMove(project, k, undefined, undefined, s)).issues));
  const lintBefore = tallyOf(base), before = await findings(base), dangers = (i: TransitionIssue[]) => i.filter(x => x.severity === 'danger').length, strides = (i: TransitionIssue[]) => i.filter(x => x.type === 'stride').length;
  const kept: { text: string; project: Project; issues: TransitionIssue[][]; people: number; yards: number; paired: boolean }[] = [];
  const worseOf = (project: Project) => { const now = tallyOf(project); return Object.entries(now).filter(([r, n]) => r !== 'phasing' && n > (lintBefore[r] ?? 0)); };
  // A shift that only adds close passes or guard pairs gets the validated fix for each move it made worse, as a writer would.
  const withFix = async (start: Project) => {
    let project = start; const texts: string[] = [];
    for (const k of moves) for (const rule of ['close-pass', 'guard-spacing-move'] as const) {
      const w = (p: Project) => moveLintWarnings(s, p, k).filter(x => x.rule === rule), n = (p: Project) => w(p).reduce((a, x) => a + weightOf(x), 0);
      if (n(project) <= n(base)) continue;
      // Only the pairs the shift brought in are searched.
      const pairs = (p: Project) => w(p).flatMap(x => ((x.data?.pairs ?? []) as { pair: string }[]).map(q => q.pair)), had = new Set(pairs(base)), fresh = pairs(project).filter(x => !had.has(x));
      const best = (await clearLint(s, project, k, rule, fresh.length ? fresh : undefined, 3, false)).found[0];
      if (!best) return undefined;
      project = best.project; texts.push(`${best.entry.description} in the move into Set ${k + 1}`);
    }
    return texts.length ? { project, texts } : undefined;
  };
  // Each way's refusal, in the order tried; a shift that only adds passes waits for the pass fix below.
  const why = new Map<number, string>(), passOnly: { n: number; project: Project; added: number }[] = [];
  const consider = async (n: number, text: string, project: Project, extra: number) => {
    const way = ways[n], after = await findings(project), bad = moves.map((k, m) => dangers(after[m]) > dangers(before[m]) ? `dangers ${dangers(before[m])} → ${dangers(after[m])} into ${setLabel(base, k)}` : strides(after[m]) > strides(before[m]) ? `step-size findings ${strides(before[m])} → ${strides(after[m])} into ${setLabel(base, k)}` : after[m].length > before[m].length ? `findings ${before[m].length} → ${after[m].length} into ${setLabel(base, k)}` : '').filter(Boolean);
    if (bad.length) { why.set(n, `${text}: ${bad.join(', ')}`); return false; }
    kept.push({ text, project, issues: after, people: way.shifts.reduce((a, [ids]) => a + ids.length, 0) + extra, yards: way.shifts.reduce((a, [ids, dy]) => a + ids.length * Math.abs(dy), 0), paired: extra > 0 });
    return true;
  };
  for (const [n, way] of ways.entries()) {
    let project: Project | undefined = base;
    for (const [ids, dy] of way.shifts) project = project && shiftAt(project, index, ids, dy);
    if (!project) { why.set(n, `${way.text}: leaves the field or breaks group movement`); continue; }
    if (phasingWarnings(s, profile, project, index).length) { why.set(n, `${way.text}: still too far apart`); continue; }
    const worse = worseOf(project);
    if (worse.length) {
      why.set(n, `${way.text}: ${worse.map(([r, m]) => `${r} ${lintBefore[r] ?? 0} → ${m}`).join(', ')}`);
      if (worse.every(([r]) => r === 'close-pass' || r === 'guard-spacing-move')) passOnly.push({ n, project, added: worse.reduce((a, [r, m]) => a + m - (lintBefore[r] ?? 0), 0) });
      continue;
    }
    await consider(n, way.text, project, 0);
  }
  // With no shift clean on its own, the ones that add fewest passes get those passes fixed (two tried, the first that holds kept).
  if (!kept.length) for (const c of passOnly.sort((x, y) => x.added - y.added || x.n - y.n).slice(0, 2)) {
    const fix = await withFix(c.project);
    if (!fix) { why.set(c.n, `${why.get(c.n)} (no validated fix clears the pass)`); continue; }
    if (phasingWarnings(s, profile, fix.project, index).length || worseOf(fix.project).length) { why.set(c.n, `${why.get(c.n)} (the pass fix adds other lint)`); continue; }
    if (await consider(c.n, `${ways[c.n].text}; ${fix.texts.join('; ')}`, fix.project, fix.texts.length)) { why.delete(c.n); break; }
  }
  const refused = [...why].sort((x, y) => x[0] - y[0]).map(([, t]) => t);
  s.suggestions.clear();
  const total = (i: TransitionIssue[][]) => i.reduce((a, x) => a + x.length, 0);
  // The fewest findings, a shift alone before one that needs a pass fixed, then the fewest people moved, the least.
  kept.sort((a, b) => total(a.issues) - total(b.issues) || Number(a.paired) - Number(b.paired) || a.people - b.people || a.yards - b.yards);
  const out = kept.slice(0, max).map((k, n) => {
    const id = `R${index}.${n + 1}`, apart = phasingGap(s, k.project, index);
    s.suggestions.set(id, { id, label: k.text, project: k.project, moveIndex: index - 1, summary: {} });
    return { id, strategy: 'phasing', description: k.text, yards: { before: gap, after: apart, limit }, findingsBefore: total(before), findingsAfter: total(k.issues), diff: diffMarkdown(diffProjects(base, k.project)) };
  });
  const head = `The battery stands ${gap} yd ${behind ? 'behind' : 'in front of'} the winds at ${setLabel(base, index)} (limit ${limit} yd at this tempo)`;
  if (!out.length) return { summary: `${head}; no block shift tried here clears it without making the moves on either side or the lint worse: ${refused.slice(0, 4).join('; ')}. Restage the battery's form nearer the winds (form_place), or thin the texture here.`, data: { suggestions: [], refused } };
  return { summary: `${head}. ${out.length} validated fix(es); best: ${out[0].description} (${gap} → ${out[0].yards.after} yd apart; findings ${out[0].findingsBefore} → ${out[0].findingsAfter} in the moves into and out of the set; no other lint warning added). Apply with repair_apply.`, data: { suggestions: out, ...(refused.length ? { refused } : {}) } };
}
/** The battery's front-to-back distance from the winds at a set, median to median. */
function phasingGap(s: Pick<Session, 'fixed'>, project: Project, index: number, rounded = true) {
  const pos = project.sets[index].positions, kind = new Map(project.performers.map(p => [p.id, kindOf(project, s as Session, p)]));
  const y = (k: (x: string) => boolean) => median(project.performers.filter(p => k(kind.get(p.id)!) && pos[p.id]).map(p => pos[p.id].y));
  if (!rounded) return Math.abs(y(k => k === 'battery') - y(k => k === 'brass' || k === 'woodwind'));
  return Math.round(Math.abs(y(k => k === 'battery') - y(k => k === 'brass' || k === 'woodwind')) * 10) / 10;
}

export const analysisTools: Tool<Context>[] = [
  {
    name: 'analysis_run', title: 'Analyze moves',
    description: 'Runs Squidware’s show-wide spacing and stride analysis (the same engine as the Problems panel, including curves, holds and group movement) for every move or chosen destination sets. Findings come back as data: id, type (collision/stride/clearance), severity, performers, sections, show count, count within the move, measure, measured distance (yards and steps) or peak step size, and the rule that applied. Also per-move largest step size per section and closest approach. Use analysis_explain for detail and repair_suggest for fixes.',
    inputSchema: S.obj({ session, sets: { description: 'Destination sets of the moves to check: "all" (default), a number/name, or a list.' }, set: { description: 'One destination set (same as sets with one entry).' }, limit: S.int('Most findings to return (default 200; dangers first, then in show order).') }, ['session']),
    annotations: { readOnlyHint: true },
    async run(args, ctx) {
      const s = sessionOf(ctx, args), which = moveList(s.project, args.sets ?? args.set);
      const { results, findings } = await runAnalysis(s, which);
      const errors = results.filter(r => r.error).map(r => ({ set: r.moveIndex + 2, error: r.error }));
      const moves = results.filter(r => r.moveIndex >= 0).map(r => {
        const close = moveConflicts(s.project, r.moveIndex, 4, 3)[0], label = byLabel(s.project);
        return { set: r.moveIndex + 2, name: s.project.sets[r.moveIndex + 1].name, findings: r.issues.length, ...(r.error ? { error: r.error } : {}), closestApproach: close ? { pair: `${label(close.a)}/${label(close.b)}`, yards: Math.round(close.distance * 100) / 100, atLocalCount: Math.round(close.at * 4) / 4 } : undefined, largestStepBySection: sectionStrides(s.project, r.moveIndex).map(x => `${x.section} ${x.peakStepSize}`) };
      });
      const limit = Number(args.limit ?? 200), counts = { collision: 0, stride: 0, clearance: 0, danger: 0, warning: 0 };
      for (const f of findings) { counts[f.issue.type]++; counts[f.issue.severity]++; }
      return { summary: `${findings.length} finding(s) in ${which.length} move(s)${errors.length ? `, ${errors.length} move(s) could not be checked` : ''}: ${counts.collision} spacing, ${counts.stride} step-size, ${counts.clearance} clearance (${counts.danger} danger).`, data: { findings: [...findings].sort((a, b) => (a.issue.severity === 'danger' ? 0 : 1) - (b.issue.severity === 'danger' ? 0 : 1)).slice(0, limit).map(f => f.data), total: findings.length, ...(findings.length > limit ? { truncated: `${findings.length - limit} more; dangers are listed first, and moves[] counts every move` } : {}), counts, errors, moves } };
    },
  },
  {
    name: 'analysis_explain', title: 'Explain a finding',
    description: 'Detail for one finding from the last analysis_run: both performers’ positions sampled around the flagged count with their distance, how each travels (straight, curved, timed, group movement), the rule that applied (section and direction overrides) and the repair strategies likely to help.',
    inputSchema: S.obj({ session, finding: S.str('Finding ID such as F12.1.') }, ['session', 'finding']),
    annotations: { readOnlyHint: true },
    run(args, ctx) {
      const s = sessionOf(ctx, args), f = s.findings.get(String(args.finding));
      if (!f) throw new ToolError(`No finding ${args.finding} in the last analysis of this revision. Run analysis_run again (edits clear findings).`);
      const p = s.project, ids = f.issue.performerIds, move = effectiveMove(p, f.moveIndex), local = Number((f.data.localCount as number) ?? 0);
      const track = pairTrack(p, f.moveIndex, ids, local, 2, 8).map(x => ({ localCount: Math.round(x.local * 100) / 100, positions: Object.fromEntries(Object.entries(x.at).map(([id, q]) => [byLabel(p)(id), { x: Math.round(q.x * 100) / 100, y: Math.round(q.y * 100) / 100 }])), ...(ids.length === 2 ? { distanceYards: Math.round(dist(x.at[ids[0]], x.at[ids[1]]) * 1000) / 1000 } : {}) }));
      const travel = ids.map(id => {
        const g = move.groupMotions?.find(x => x.members.includes(id)), own = p.moves[f.moveIndex].paths[id];
        const kind = g ? `group movement “${g.name}” (${g.mode}, member ${g.members.indexOf(id) + 1}/${g.members.length})` : !own ? 'straight' : own.segments.some(x => x.kind === 'hold') ? 'timed path with holds' : own.segments.some(x => x.kind === 'cubic') ? 'curved path' : 'timed straight path';
        const a = p.sets[f.moveIndex].positions[id], b = p.sets[f.moveIndex + 1].positions[id];
        return { performer: byLabel(p)(id), travel: kind, yards: Math.round(dist(a, b) * 100) / 100, rule: resolveAnalysisRules(judged(s, f.moveIndex, p), f.moveIndex, p.performers.find(x => x.id === id)!) };
      });
      const grouped = travel.some(t => t.travel.startsWith('group'));
      const suggestions = f.issue.type === 'stride' ? ['extend (more counts, if the music allows)', 'reassign (shorter travel inside the section)', 'move the destination closer'] : grouped ? ['adjust group spacing/interval or cues', 'move one member out of the group'] : ['stagger (hold then go / arrive early)', 'detour (bow one path)', 'swap (exchange destinations)', 'reassign (joint minimum travel for the cluster)'];
      return { summary: `${f.id}: ${f.data.type} between ${(f.data.performers as string[]).join(' and ')} near count ${f.data.atCount}.`, data: { finding: f.data, track, travel, suggestions } };
    },
  },
  {
    name: 'analysis_budget', title: 'Analysis cost', description: 'Time spent analysing each move (and pairs checked), to spot pathological inputs before running repairs or long loops.',
    inputSchema: S.obj({ session }, ['session']), annotations: { readOnlyHint: true },
    async run(args, ctx) {
      const s = sessionOf(ctx, args), analyzer = new TransitionAnalyzer(), rows: { set: number; ms: number; pairs?: number; findings: number; error?: string }[] = [];
      for (let i = 1; i < s.project.sets.length; i++) { const r = await analyzeMove(s.project, i, analyzer, undefined, s); rows.push({ set: i + 1, ms: Math.round(r.elapsedMs * 10) / 10, pairs: r.pairs, findings: r.issues.length, ...(r.error ? { error: r.error } : {}) }); }
      const total = rows.reduce((n, r) => n + r.ms, 0);
      return { summary: `Analysis takes ${Math.round(total)} ms for ${rows.length} moves; slowest Set ${[...rows].sort((a, b) => b.ms - a.ms)[0]?.set ?? '—'}.`, data: { totalMs: Math.round(total), moves: rows } };
    },
  },
  {
    name: 'repair_suggest', title: 'Suggest repairs',
    description: 'Proposes concrete, validated fixes for the findings in the move into a set. Strategies: stagger (hold-then-go or arrive-early for one performer of a pair), detour (bow one path ±1–3 yd), nudge (for the last few percent: a destination moved up to about half a yard, toward the start for a step just over the limit, or sideways for a pass just inside the passing distance; or a held start released a count or two sooner), swap (exchange two same-section destinations), reassign (joint minimum-travel re-assignment of the cluster around the finding, same destination dots), clear-lane (stagger or bow a nearby third performer), wave (staggered departures for the whole group along its direction of travel, for systemic compression), regroup (a whole crossing form or section leaves late or arrives early, so two groups pass at different times), sequence (the sections in the findings leave in turn: "Tenors leave first; Bass drums hold 4", chosen within stride limits), revoice (a crossing placement re-assigned on its own dots with its sections kept together and the order and direction that pass fewest people, as form_place assign voiced), section-reassign (joint minimum-travel re-assignment of a whole section to its own dots), extend (add counts to the move: changes the show’s timing), combined (the validated fixes that change different people applied together while each still helps, such as two nudges in one suggestion; and a greedy sequence of the best local fixes). Every suggestion is validated: it must lower the findings and may not add or worsen a step-size or close-pass lint warning in the move. Each suggestion lists the findings before and after and a diff; apply one with repair_apply.',
    inputSchema: S.obj({ session, set: { type: ['integer', 'string'], description: 'Destination set of the move to repair.' }, strategies: S.arr(S.enum(['stagger', 'detour', 'nudge', 'swap', 'reassign', 'clear-lane', 'wave', 'regroup', 'sequence', 'revoice', 'section-reassign', 'extend', 'combined'])), maxSuggestions: S.int('Default 8.'), lint: S.enum(['close-pass', 'guard-spacing-move', 'step-size', 'phasing'], 'Clear this lint warning instead of lowering the findings. close-pass and guard-spacing-move (pairs with guard inside the equipment room in the move): for each pair, staggers and window shifts, bows (timed members too), nudges and the form\'s timing, alone and two at a time; one member timed 4 counts or more away from the form it travels with comes after the rest. step-size: for each member over the limit, more time (their form leaving earlier with them, or they alone; a later landing last), a bow travelled straight, or the dot up to a yard closer. phasing (the battery too far in front of or behind the winds at the set): the battery, the winds or both moved whole steps front to back as a block, checked on the moves on both sides and by drill_lint; when every shift only adds a close pass or guard pair, the one adding fewest comes with that pass’s validated fix. Every fix is checked: it must lower the warning\'s count and add no danger, step-size finding or other warning; data.room gives the most room (or smallest step) any change found for each pair or member.'), pairs: S.arr(S.str(), 'With lint close-pass or guard-spacing-move: only these pairs ("CL8/SD3").'), members: S.arr(S.str(), 'With lint step-size: only these members ("T6").') }, ['session', 'set']),
    async run(args, ctx) {
      const s = sessionOf(ctx, args), base = s.project, index = setIndex(base, args.set);
      // Phasing is judged at the set itself, Set 1 included.
      if (args.lint === 'phasing') return clearPhasing(s, base, index, Number(args.maxSuggestions ?? 8));
      if (index === 0) throw new ToolError('Set 1 has no incoming move.');
      if (args.lint) { const r = await clearLint(s, base, index, args.lint as LintRule, (args.lint === 'step-size' ? args.members : args.pairs) as string[] | undefined, Number(args.maxSuggestions ?? 8)); return { summary: r.summary, data: r.data }; }
      const mi = index - 1, strategies = new Set((args.strategies as string[] | undefined) ?? ['stagger', 'detour', 'nudge', 'swap', 'reassign', 'clear-lane', 'regroup', 'sequence', 'revoice', 'section-reassign', 'combined']);
      const before = await analyzeMove(base, index, undefined, undefined, s);
      if (before.error) throw new ToolError(`The move could not be analysed: ${before.error}`);
      if (!before.issues.length) return { summary: `No findings in the move into ${setLabel(base, index)}.`, data: { suggestions: [] } };
      const label = byLabel(base), t0 = performance.now(), tick: Record<string, number> = {};
      type Candidate = { strategy: string; description: string; project: Project; focus?: Set<string>; stride?: boolean };
      const candidates: Candidate[] = [];
      const counts = base.moves[mi].counts, grouped = new Set(base.moves[mi].groupMotions?.flatMap(g => g.members) ?? []);
      const free = (id: string) => !grouped.has(id) && !base.moves[mi].paths[id] && dist(base.sets[mi].positions[id], base.sets[index].positions[id]) > 1e-6;
      // Members who already hold then go (late, early, sequence) travel straight in one window: that window can move too.
      const windowOf = (id: string): [number, number] | undefined => {
        const path = base.moves[mi].paths[id];
        if (grouped.has(id) || !timingOnly(path) || dist(base.sets[mi].positions[id], base.sets[index].positions[id]) < 1e-6) return undefined;
        const travel = path!.segments.filter(seg => seg.kind === 'line');
        return travel.length === 1 ? [travel[0].startCount, travel[0].endCount] : undefined;
      };
      let focusNow: Set<string> | undefined, strideNow = false;
      const variantFull = (strategy: string, description: string, change: (d: Project) => void) => variant(strategy, description, change, true);
      // Candidates copy only what they change (this move's paths, the destination dots); a full copy for anything else.
      // They are validated when offered, so the many that rank poorly cost almost nothing.
      const light = (p: Project): Project => ({ ...p, sets: p.sets.map((st, k) => k === index ? { ...st, positions: { ...st.positions } } : st), moves: p.moves.map((m, k) => k === mi ? { ...m, paths: { ...m.paths } } : m) });
      const variant = (strategy: string, description: string, change: (d: Project) => void, full = false) => { const d = full ? structuredClone(base) : light(base); try { change(d); candidates.push({ strategy, description, project: d, focus: focusNow, ...(strideNow ? { stride: true } : {}) }); } catch { /* invalid candidates are never offered */ } };
      // One pass per crossing pair: the lint's close passes first (the ship gate counts them), then the worst findings;
      // findings that repeat a pair add nothing new to try.
      const byLabelId = new Map(base.performers.map(x => [x.label, x.id]));
      const passPairs = moveLintWarnings(s, base, index).filter(w => w.rule === 'close-pass').flatMap(w => (w.data?.pairs as { pair: string }[] | undefined) ?? [])
        .map(x => x.pair.split('/').map(l => byLabelId.get(l)!)).filter(ids => ids.every(Boolean)).map(ids => ({ performerIds: ids, type: 'collision' } as unknown as TransitionIssue));
      const pairs = [...passPairs, ...before.issues.filter(i => i.type === 'collision')].filter((i, k, all) => all.findIndex(j => [...j.performerIds].sort().join() === [...i.performerIds].sort().join()) === k).slice(0, 8);
      const transition = base.moves[mi].transition, fromP = base.sets[mi].positions, toP = base.sets[index].positions;
      // Closest approach of a pair over the move: a cheap screen so only paths that separate the pair are analysed.
      const separation = (a: string, b: string, pathA = base.moves[mi].paths[a], pathB = base.moves[mi].paths[b]) => {
        let m = Infinity;
        for (let t = 0; t <= counts + 1e-9; t += .25) m = Math.min(m, dist(sampleMovement(fromP[a], toP[a], pathA, t, counts, transition), sampleMovement(fromP[b], toP[b], pathB, t, counts, transition)));
        return m;
      };
      for (const issue of pairs) {
        const [a, b] = issue.performerIds;
        // Score local fixes among the people whose travel passes near the pair's (bows reach 2 yd); the whole move confirms them.
        focusNow = pathNeighbourhood(base, mi, issue.performerIds, 3.5);
        // A change helps when it separates the pair clearly, or just enough to clear the widest passing distance (1 yd).
        const now = separation(a, b), helps = (id: string, path: Project['moves'][number]['paths'][string]) => { const sep = id === a ? separation(a, b, path) : separation(a, b, undefined, path); return sep > now + .1 || (now < 1 && sep >= 1.02); };
        for (const id of [a, b].filter(id => !free(id) && windowOf(id))) {
          // Re-time a member who already holds then goes: hold longer, or arrive sooner.
          const [w0, w1] = windowOf(id)!;
          if (strategies.has('stagger')) for (const d of [1, 2, 4, 6]) {
            if (w0 + d < w1 - 1) { const late = windowPath(w0 + d, w1, counts); if (helps(id, late)) variant('stagger', `${label(id)} holds ${d} count(s) longer (leaves at count ${w0 + d})`, p => { p.moves[mi].paths[id] = late; }); }
            if (w1 - d > w0 + 1) { const early = windowPath(w0, w1 - d, counts); if (helps(id, early)) variant('stagger', `${label(id)} arrives ${d} count(s) sooner (by count ${w1 - d})`, p => { p.moves[mi].paths[id] = early; }); }
          }
        }
        for (const id of [a, b].filter(free)) {
          if (strategies.has('stagger')) for (const d of [1, 2, 4, 6].filter(d => d < counts)) {
            const late = latePath(d, counts), early = earlyPath(d, counts);
            if (helps(id, late)) variant('stagger', `${label(id)} holds ${d} count(s), then goes`, p => { p.moves[mi].paths[id] = late; });
            if (helps(id, early)) variant('stagger', `${label(id)} arrives ${d} count(s) early`, p => { p.moves[mi].paths[id] = early; });
          }
          // Passing someone who stands still: timing cannot help, so wider bows go round them.
          const other = id === a ? b : a, still = dist(base.sets[mi].positions[other], base.sets[index].positions[other]) < 1e-6 && !base.moves[mi].paths[other];
          if (strategies.has('detour')) for (const off of still ? [1, -1, 2, -2, 3, -3, 4, -4] : [1, -1, 2, -2]) {
            const path = detourPath(base.sets[mi].positions[id], base.sets[index].positions[id], off, counts, base.field);
            if (path && helps(id, path)) variant('detour', `${label(id)} bows ${Math.abs(off)} yd to the ${off > 0 ? 'left' : 'right'} of travel`, p => { p.moves[mi].paths[id] = path; });
          }
        }
        const pa = base.performers.find(p => p.id === a)!, pb = base.performers.find(p => p.id === b)!;
        // The last few percent: one destination moved sideways off the other's line, about half a yard at most.
        if (strategies.has('nudge') && now > .5) for (const id of [a, b].filter(id => !grouped.has(id))) {
          const p0 = base.sets[mi].positions[id], p1 = base.sets[index].positions[id], d = dist(p0, p1);
          const side = d > 1e-6 ? { x: -(p1.y - p0.y) / d, y: (p1.x - p0.x) / d } : { x: 1, y: 0 };
          for (const off of [.3, -.3, .6, -.6]) {
            const to = { x: p1.x + side.x * off, y: p1.y + side.y * off };
            const path = base.moves[mi].paths[id];
            const sep = (() => { let m = Infinity; const other = id === a ? b : a; for (let t = 0; t <= counts + 1e-9; t += .25) m = Math.min(m, dist(sampleMovement(fromP[id], to, path, t, counts, transition), sampleMovement(fromP[other], toP[other], base.moves[mi].paths[other], t, counts, transition))); return m; })();
            if (sep > now + .1 || (now < 1 && sep >= 1.02)) variant('nudge', `${label(id)}'s dot moves ${Math.abs(off)} yd to the ${off > 0 ? 'left' : 'right'} of travel`, q => { const before = { ...q.sets[index].positions }; q.sets[index].positions[id] = to; q.sets[index] = detachMoved(q.sets[index], before); });
          }
        }
        if (strategies.has('swap') && pa.sectionId === pb.sectionId && !grouped.has(a) && !grouped.has(b)) variant('swap', `${label(a)} and ${label(b)} exchange destinations`, p => { const before = { ...p.sets[index].positions }, t = p.sets[index].positions[a]; p.sets[index].positions[a] = p.sets[index].positions[b]; p.sets[index].positions[b] = t; p.sets[index] = detachMoved(p.sets[index], before); delete p.moves[mi].paths[a]; delete p.moves[mi].paths[b]; });
        if (strategies.has('reassign')) {
          const near = [...neighbourhood(base, mi, [a, b], 3)].filter(id => !grouped.has(id) && base.performers.find(p => p.id === id)!.sectionId === pa.sectionId);
          if (near.length >= 2 && near.length <= 40) variant('reassign', `Joint minimum-travel re-assignment of ${near.length} ${base.sections.find(x => x.id === pa.sectionId)?.name ?? ''} around ${label(a)}/${label(b)}`, p => {
            const before = { ...p.sets[index].positions }, slots = near.map(id => p.sets[index].positions[id]), pick = minTravelAssignment(near.map(id => p.sets[mi].positions[id]), slots);
            near.forEach((id, k) => { p.sets[index].positions[id] = slots[pick[k]]; delete p.moves[mi].paths[id]; });
            p.sets[index] = detachMoved(p.sets[index], before);
          });
        }
        if (strategies.has('clear-lane')) {
          const mid = sampleMovement(base.sets[mi].positions[a], base.sets[index].positions[a], undefined, (issue.atCount ?? 0) - setStartCount(base, mi), counts);
          const third = base.performers.filter(p => p.id !== a && p.id !== b && free(p.id)).map(p => ({ id: p.id, d: dist(sampleMovement(base.sets[mi].positions[p.id], base.sets[index].positions[p.id], undefined, (issue.atCount ?? 0) - setStartCount(base, mi), counts), mid) })).sort((x, y) => x.d - y.d).slice(0, 3);
          for (const t of third) for (const d of [2, 4]) if (d < counts) variant('clear-lane', `${label(t.id)} (nearby) holds ${d} count(s) to clear the lane`, p => { p.moves[mi].paths[t.id] = latePath(d, counts); });
        }
      }
      focusNow = undefined;
      if (strategies.has('wave') && before.issues.length >= 4) {
        // Whole-group staggered departures along the direction of travel: the front of the group leaves first.
        const movers = base.performers.filter(p => free(p.id)), from = base.sets[mi].positions, to = base.sets[index].positions;
        const dir = movers.reduce((v, p) => ({ x: v.x + to[p.id].x - from[p.id].x, y: v.y + to[p.id].y - from[p.id].y }), { x: 0, y: 0 }), len = Math.hypot(dir.x, dir.y) || 1;
        const along = (id: string) => (from[id].x * dir.x + from[id].y * dir.y) / len;
        for (const [label, sign] of [['front of the travel first', -1], ['back of the travel first', 1]] as const) for (const spread of [counts / 4, counts / 2]) {
          const order = [...movers].sort((x, y) => sign * (along(x.id) - along(y.id)));
          variant('wave', `Staggered departures, ${label}, spread over ${Math.round(spread * 100) / 100} counts`, p => { order.forEach((m, k) => { const wait = spread * k / Math.max(1, order.length - 1); if (wait > 1e-9 && wait < counts) p.moves[mi].paths[m.id] = latePath(wait, counts); }); });
        }
      }
      // Structural fixes that can be applied: a whole crossing group leaves late or arrives early, or a whole section is re-assigned.
      const formOf = (id: string) => base.sets[index].liveFormations?.find(f => f.members.some(m => m.performerId === id))?.name ?? base.sections.find(x => x.id === base.performers.find(p => p.id === id)?.sectionId)?.name ?? '';
      const involved = new Map<string, number>();
      for (const i of before.issues) for (const id of i.performerIds) involved.set(formOf(id), (involved.get(formOf(id)) ?? 0) + 1);
      const groupIds = (name: string) => base.performers.filter(p => formOf(p.id) === name && free(p.id)).map(p => p.id);
      // Whole-group fixes are scored first on the findings' neighbourhood plus the group, then confirmed on the whole move.
      const around = new Set(before.issues.flatMap(i => [...neighbourhood(base, mi, i.performerIds, 4)]));
      const collisions = before.issues.filter(i => i.type === 'collision').length;
      const delays = sequenceDelays(base, index, 6);
      const jb = judged(s, mi, base), limitOf = (p: Project['performers'][number], a: Point, b: Point) => stepLimitFor(s, base, mi, p, a, b) ?? resolveAnalysisRules(jb, mi, p).maximumStride;
      // A group that holds d counts travels the same way in fewer counts: only holds that keep every step within its limit.
      const fitsIn = (ids: string[], time: number) => ids.every(id => { const p = base.performers.find(x => x.id === id)!, a = base.sets[mi].positions[id], b = base.sets[index].positions[id]; return dist(a, b) / time <= limitOf(p, a, b); });
      // A step a few percent over the limit: the destination comes in along the travel line (half a yard at most), or a
      // performer who holds then goes leaves a count or two sooner.
      if (strategies.has('nudge')) for (const issue of before.issues.filter(i => i.type === 'stride' && i.performerIds.length === 1)) {
        const id = issue.performerIds[0], person = base.performers.find(p => p.id === id)!, a0 = base.sets[mi].positions[id], b0 = base.sets[index].positions[id];
        if (grouped.has(id) || (base.moves[mi].paths[id] && !windowOf(id))) continue;
        const [w0, w1] = windowOf(id) ?? [0, counts], d = dist(a0, b0), lim = limitOf(person, a0, b0);
        if (!(lim > 0) || d < 1e-6) continue;
        focusNow = pathNeighbourhood(base, mi, [id], 3.5); strideNow = true;
        const need = d - lim * (w1 - w0) * .995;
        if (need > 0 && need <= .6) {
          const to = { x: b0.x - (b0.x - a0.x) / d * (need + .05), y: b0.y - (b0.y - a0.y) / d * (need + .05) };
          variant('nudge', `${label(id)}'s dot comes ${Math.round((need + .05) * 100) / 100} yd closer along the travel`, q => { const before = { ...q.sets[index].positions }; q.sets[index].positions[id] = to; q.sets[index] = detachMoved(q.sets[index], before); });
        }
        for (const k of [1, 2]) {
          if (w0 - k >= 0 && d / (w1 - w0 + k) <= lim) { const path = windowPath(w0 - k, w1, counts); variant('nudge', `${label(id)} leaves ${k} count(s) sooner (travels counts ${w0 - k} to ${w1})`, q => { q.moves[mi].paths[id] = path; }); }
          if (w1 + k <= counts && d / (w1 - w0 + k) <= lim) { const path = windowPath(w0, w1 + k, counts); variant('nudge', `${label(id)} arrives ${k} count(s) later (travels counts ${w0} to ${w1 + k})`, q => { q.moves[mi].paths[id] = path; }); }
        }
        strideNow = false;
      }
      if (strategies.has('regroup') && collisions >= 2) for (const [name] of [...involved].sort((a, b) => b[1] - a[1]).slice(0, 2)) {
        const ids = groupIds(name); if (ids.length < 2) continue;
        focusNow = new Set([...around, ...ids]);
        for (const d of [2, Math.max(3, Math.round(counts / 4))].filter((d, k, a) => d > 0 && d < counts && a.indexOf(d) === k && fitsIn(ids, counts - d))) {
          variant('regroup', `${name} (${ids.length}) leave ${d} count(s) late`, p => { for (const id of ids) p.moves[mi].paths[id] = latePath(d, counts); });
          variant('regroup', `${name} (${ids.length}) arrive ${d} count(s) early`, p => { for (const id of ids) p.moves[mi].paths[id] = earlyPath(d, counts); });
        }
      }
      // Sections leave in turn: the sections in the findings (and in the close passes), timed within their stride limits.
      // What re-voicing and sequencing found here, so the structural advice does not send the caller round to them again.
      const voiced = new Map<string, 'same' | 'tried'>();
      let sequenced = false;
      if (strategies.has('sequence')) {
        const secs = new Set([...before.issues, ...passPairs].flatMap(i => i.performerIds).map(id => base.performers.find(p => p.id === id)?.sectionId).filter(Boolean));
        const groups = sequenceGroups(jb, index, base.performers.filter(p => secs.has(p.sectionId) && free(p.id)).map(p => p.id), limitOf);
        sequenced = true;
        if (groups.length) {
          const ids = new Set(groups.flatMap(g => g.members.map(m => m.id))), others = moversOf(jb, index, ids);
          focusNow = new Set([...around, ...ids]);
          // The whole plan, and each section alone (the others as they travel now), so a lighter fix is on offer too.
          const plans = [{ plan: planSequence(counts, groups, others, delays), names: groups.map(g => g.name) }];
          if (groups.length > 1) for (const g of groups) plans.push({ plan: planSequence(counts, [g], moversOf(jb, index, new Set(g.members.map(m => m.id))), delays), names: [g.name] });
          const offered = new Set<string>();
          for (const { plan, names } of plans) {
            if (!plan.steps.length || weight(plan.after) >= weight(plan.before)) continue;
            const text = sequenceText(plan.steps, names); if (offered.has(text)) continue; offered.add(text);
            variant('sequence', `Sequence: ${text}`, p => applySequence(p, index, groups, plan.steps));
          }
        }
      }
      // A crossing placement re-voiced on its own dots against everyone else's paths.
      if (strategies.has('revoice')) for (const [name] of [...involved, ...passPairs.flatMap(i => i.performerIds.map(id => [formOf(id), 0] as const))].sort((a, b) => b[1] - a[1]).filter(([n], k, all) => all.findIndex(([m]) => m === n) === k).slice(0, 3)) {
        const r = revoiceGroup(s, base, index, name); voiced.set(name, r ? 'tried' : 'same'); if (!r) continue;
        focusNow = new Set([...around, ...Object.keys(r.updates)]);
        variantFull('revoice', `Re-voice ${name} on its own dots: ${r.text}`, p => {
          const prior = { ...p.sets[index].positions };
          for (const [id, q] of Object.entries(r.updates)) { p.sets[index].positions[id] = q; delete p.moves[mi].paths[id]; }
          p.sets[index] = remapLive(p.sets[index], prior, id => p.performers.find(x => x.id === id)?.sectionId);
        });
      }
      const perSection = new Map<string, number>();
      for (const i of before.issues) for (const id of i.performerIds) { const sec = base.performers.find(p => p.id === id)!.sectionId; perSection.set(sec, (perSection.get(sec) ?? 0) + 1); }
      if (strategies.has('section-reassign')) for (const [sec] of [...perSection].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 2)) {
        const ids = base.performers.filter(p => p.sectionId === sec && !grouped.has(p.id)).map(p => p.id); if (ids.length < 2) continue;
        focusNow = new Set([...around, ...ids]);
        variant('section-reassign', `Re-assign all ${ids.length} ${base.sections.find(x => x.id === sec)?.name ?? ''} to the same dots by joint minimum travel`, p => {
          const prior = { ...p.sets[index].positions }, slots = ids.map(id => p.sets[index].positions[id]), pick = minTravelAssignment(ids.map(id => p.sets[mi].positions[id]), slots);
          ids.forEach((id, k) => { p.sets[index].positions[id] = slots[pick[k]]; delete p.moves[mi].paths[id]; });
          p.sets[index] = detachMoved(p.sets[index], prior);
        });
      }
      focusNow = undefined;
      if (strategies.has('extend')) for (const extra of [2, 4]) variantFull('extend', `Extend the move to ${counts + extra} counts (later sets arrive ${extra} counts later)`, p => { const m = p.moves[mi]; const r = (counts + extra) / counts; for (const path of Object.values(m.paths)) for (const seg of path.segments) { seg.startCount *= r; seg.endCount *= r; } m.counts += extra; delete m.groupMotions; });
      tick.generate = performance.now() - t0;
      // Evaluate on the neighbourhood first, then confirm on the whole move.
      // Each local fix is judged on its own neighbourhood; whole-group strategies on the whole move.
      const focus = new Set(before.issues.flatMap(i => [...neighbourhood(base, mi, i.performerIds, 4)]));
      // Ranking is geometric and fast: sampled closest approaches of the pairs a candidate changes, against the same pairs
      // in the current move. Only the best-ranked candidates are confirmed by the full analysis below.
      const spacing = 1, everyone = base.performers.filter(p => !s.fixed.has(p.id)).map(p => p.id);
      const fastScore = (project: Project, changed: string[], area: Iterable<string>) => {
        const move = effectiveMove(project, mi), from = project.sets[mi].positions, to = project.sets[index].positions, n = Math.max(8, Math.round(move.counts * 4));
        const ids = [...new Set([...changed, ...area])].filter(id => from[id] && to[id]), track = new Map(ids.map(id => [id, Array.from({ length: n + 1 }, (_, k) => sampleMovement(from[id], to[id], move.paths[id], move.counts * k / n, move.counts, move.transition))]));
        let total = 0; const done = new Set<string>();
        for (const c of changed) { const A = track.get(c); if (!A) continue; for (const o of ids) {
          if (o === c) continue; const key = c < o ? `${c}|${o}` : `${o}|${c}`; if (done.has(key)) continue; done.add(key);
          const B = track.get(o)!; let m = Infinity; for (let k = 0; k <= n; k++) m = Math.min(m, Math.hypot(A[k].x - B[k].x, A[k].y - B[k].y));
          total += m < .5 ? 3 : m < spacing ? 1 : 0;
        } }
        return total;
      };
      const changedBy = (project: Project) => everyone.filter(id => JSON.stringify(project.moves[mi].paths[id]) !== JSON.stringify(base.moves[mi].paths[id]) || dist(project.sets[index].positions[id], base.sets[index].positions[id]) > 1e-9);
      const scored: (Candidate & { local: number })[] = [];
      for (const c of candidates) {
        const changed = changedBy(c.project); if (!changed.length) continue;
        const area = c.focus ?? new Set(everyone), local = fastScore(c.project, changed, area) - fastScore(base, changed, area);
        // A stride fix changes no passes: it is kept if it makes none closer.
        if (local < 0 || (c.stride && local <= 0)) scored.push({ ...c, local });
      }
      scored.sort((x, y) => x.local - y.local);
      tick.local = performance.now() - t0 - tick.generate;
      const dangers = (issues: TransitionIssue[]) => issues.filter(i => i.severity === 'danger').length;
      const out: { id: string; strategy: string; description: string; findingsBefore: number; findingsAfter: number; dangerBefore: number; dangerAfter: number; strideAfter: number; closePassesBefore: number; closePassesAfter: number; remaining: unknown[]; diff: string }[] = [];
      s.suggestions.clear();
      // A repair is offered only if it lowers the findings and makes no lint rule worse, rule by rule (a fixed close pass
      // never pays for a new step-size warning): step-size warnings and the performers in them, and close-pass pairs.
      const lintParts = (project: Project, k: number) => lintTally(s, project, k);
      const lintBefore = lintParts(base, index), nextLintBefore = lintParts(base, index + 1);
      // A repair that moves destination dots also changes where the next move starts: it must not make that move worse.
      let nextBefore: number | undefined;
      const nextScore = async (project: Project) => { const r = await analyzeMove(project, index + 1, undefined, undefined, s); return r.error ? Infinity : score(r.issues); };
      let crampedBefore: number | undefined;
      const offer = async (raw: Candidate) => {
        let c: Candidate; try { c = { ...raw, project: validateProject(raw.project) }; } catch { return; }
        // The lint checks are cheap, so they run before the full analysis.
        if (worseLint(lintBefore, lintParts(c.project, index))) return;
        const movesDots = index + 1 < base.sets.length && Object.keys(base.sets[index].positions).some(id => dist(base.sets[index].positions[id], c.project.sets[index].positions[id]) > 1e-9);
        // A repair that moves dots may not leave anyone standing closer than the profile allows at the set.
        const dotsMoved = Object.keys(base.sets[index].positions).some(id => dist(base.sets[index].positions[id], c.project.sets[index].positions[id]) > 1e-9);
        if (dotsMoved && crampedPairs(s, c.project, index).length > (crampedBefore ??= crampedPairs(s, base, index).length)) return;
        if (movesDots && worseLint(nextLintBefore, lintParts(c.project, index + 1))) return;
        const full = await analyzeMove(c.project, index, undefined, undefined, s), lintAfter = lintParts(c.project, index);
        // Better means fewer findings, or as many with fewer close passes (the gate counts those).
        const passBetter = lintAfter.passes < lintBefore.passes || (lintAfter.passes === lintBefore.passes && lintAfter.closest > lintBefore.closest + .05);
        if (full.error || score(full.issues) > score(before.issues) || (score(full.issues) === score(before.issues) && !passBetter)) return;
        // Fewer findings overall is not enough: a repair may not add a step-size finding or a danger.
        if (full.issues.filter(i => i.type === 'stride').length > before.issues.filter(i => i.type === 'stride').length || dangers(full.issues) > dangers(before.issues)) return;
        if (movesDots) {
          nextBefore ??= await nextScore(base);
          if (await nextScore(c.project) > nextBefore) return;
        }
        const id = `R${index}.${out.length + 1}`;
        const d = diffProjects(base, c.project);
        s.suggestions.set(id, { id, label: c.description, project: c.project, moveIndex: mi, summary: {} });
        out.push({ id, strategy: c.strategy, description: c.description, findingsBefore: before.issues.length, findingsAfter: full.issues.length, dangerBefore: dangers(before.issues), dangerAfter: dangers(full.issues), strideAfter: full.issues.filter(i => i.type === 'stride').length, closePassesBefore: lintBefore.passes, closePassesAfter: lintAfter.passes, remaining: full.issues.slice(0, 5).map((i, k) => findingRecord(judged(s, mi, c.project), mi, i, k + 1).data), diff: diffMarkdown(d) });
      };
      const seen = new Set<string>();
      // At least eight are confirmed so the ranking below (dangers, then step sizes, then close passes) sees the real best.
      const confirm = Math.max(8, Number(args.maxSuggestions ?? 8));
      for (const c of scored) { if (out.length >= confirm - (strategies.has('combined') ? 1 : 0)) break; if (seen.has(c.description)) continue; seen.add(c.description); await offer(c); }
      tick.offers = performance.now() - t0 - tick.generate - tick.local;
      if (strategies.has('combined') && scored.length) {
        // Greedy: keep applying the best local fix while the whole move improves.
        let current = base; const steps: string[] = [];
        // Greedy on the fast geometric score over the findings' neighbourhood; the full analysis confirms the result in offer().
        let fastCurrent = fastScore(base, [...focus], focus);
        for (let round = 0; round < 6; round++) {
          let best: { project: Project; description: string; score: number } | undefined;
          for (const c of scored.filter(c => c.strategy !== 'wave').slice(0, 10)) {
            if (steps.includes(c.description)) continue;
            const d = light(current); const mv = d.moves[mi], src = c.project.moves[mi];
            for (const id of Object.keys(src.paths)) if (JSON.stringify(src.paths[id]) !== JSON.stringify(base.moves[mi].paths[id])) mv.paths[id] = structuredClone(src.paths[id]);
            if (c.strategy === 'swap' || c.strategy === 'reassign' || c.strategy === 'section-reassign' || c.strategy === 'revoice') {
              const prior = { ...d.sets[index].positions }, moved = Object.entries(c.project.sets[index].positions).filter(([id, q]) => dist(q, base.sets[index].positions[id]) > 1e-9);
              // Dots that change hands clear their incoming paths (they were drawn for the old dots).
              d.sets[index].positions = { ...d.sets[index].positions, ...Object.fromEntries(moved) };
              for (const [id] of moved) if (!c.project.moves[mi].paths[id]) delete mv.paths[id];
              d.sets[index] = detachMoved(d.sets[index], prior);
            }
            const checked = d;
            const value = fastScore(checked, [...focus], focus);
            if (value < (best?.score ?? fastCurrent)) best = { project: checked, description: c.description, score: value };
          }
          if (!best) break;
          current = best.project; fastCurrent = best.score; steps.push(best.description);
          if (!fastCurrent) break;
        }
        if (steps.length > 1) await offer({ strategy: 'combined', description: steps.join('; '), project: current });
      }
      // The validated fixes that change different people, applied together while each still helps: two nudges in one call.
      if (strategies.has('combined') && out.length > 1) {
        const key = (x: typeof out[number]) => [x.dangerAfter, x.strideAfter, x.closePassesAfter, x.findingsAfter];
        const less = (a: number[], b: number[]) => { const k = a.findIndex((v, j) => v !== b[j]); return k >= 0 && a[k] < b[k]; };
        const measure = async (p: Project) => { const f = await analyzeMove(p, index, undefined, undefined, s); return f.error ? undefined : [dangers(f.issues), f.issues.filter(i => i.type === 'stride').length, lintParts(p, index).passes, f.issues.length]; };
        // A fix's paths and moved dots laid over the fixes kept so far (moved dots leave their live forms, as the fix did).
        const merge = (current: Project, from: Project) => {
          const d = light(current), src = from.moves[mi].paths, was = base.moves[mi].paths;
          for (const id of new Set([...Object.keys(src), ...Object.keys(was)])) if (JSON.stringify(src[id]) !== JSON.stringify(was[id])) { if (src[id]) d.moves[mi].paths[id] = structuredClone(src[id]); else delete d.moves[mi].paths[id]; }
          const prior = { ...d.sets[index].positions }, moved = Object.entries(from.sets[index].positions).filter(([id, q]) => dist(q, base.sets[index].positions[id]) > 1e-9);
          if (moved.length) { Object.assign(d.sets[index].positions, Object.fromEntries(moved)); d.sets[index] = detachMoved(d.sets[index], prior); }
          return d;
        };
        const ranked = out.filter(x => !['combined', 'wave', 'revoice', 'extend'].includes(x.strategy)).sort((a, b) => { const ka = key(a), kb = key(b); return less(ka, kb) ? -1 : less(kb, ka) ? 1 : 0; });
        if (ranked.length > 1) {
          let current = s.suggestions.get(ranked[0].id)!.project, best = key(ranked[0]);
          const parts = [ranked[0].description], used = new Set(changedBy(current));
          for (const x of ranked.slice(1, 7)) {
            const from = s.suggestions.get(x.id)!.project, who = changedBy(from);
            if (who.some(id => used.has(id))) continue;
            const trial = merge(current, from), k = await measure(trial);
            if (k && less(k, best)) { current = trial; best = k; parts.push(x.description); for (const id of who) used.add(id); }
          }
          if (parts.length > 1 && !seen.has(parts.join('; '))) await offer({ strategy: 'combined', description: parts.join('; '), project: current });
        }
      }
      tick.combined = performance.now() - t0 - tick.generate - tick.local - tick.offers;
      if (process.env.SQUIDWARE_DEBUG_REPAIR) process.stderr.write(`repair ${index + 1}: ${candidates.length} candidates, ${scored.length} improve locally; ms ${JSON.stringify(Object.fromEntries(Object.entries(tick).map(([k, v]) => [k, Math.round(v)])))}\n`);
      // A lint close pass left by every fix above: the close-pass search parts it directly (staggers, bows and dots together).
      let passNote = '';
      // Only the last few: a move with many close passes needs restaging, not a bow for each.
      if (!args.strategies && lintBefore.passes > 0 && lintBefore.passes <= 6 && (out.length ? Math.min(...out.map(x => x.closePassesAfter)) : lintBefore.passes) > 0) {
        const r = await clearPasses(s, base, index, undefined, 4, false);
        for (const f of r.found) { const id = `P${out.length + 1}`; s.suggestions.set(id, { id, label: f.entry.description, project: f.project, moveIndex: mi, summary: {} }); out.push({ ...f.entry, id }); }
        if (!r.found.length) passNote = ` Close passes: ${r.summary}`;
      }
      // The ship gate counts dangers, step-size findings and close passes, in that order of harm.
      out.sort((a, b) => a.dangerAfter - b.dangerAfter || a.strideAfter - b.strideAfter || a.closePassesAfter - b.closePassesAfter || a.findingsAfter - b.findingsAfter);
      out.splice(Number(args.maxSuggestions ?? 8));
      const stored = out.map(x => s.suggestions.get(x.id)!);
      s.suggestions.clear();
      out.forEach((x, k) => { x.id = `R${index}.${k + 1}`; s.suggestions.set(x.id, { ...stored[k], id: x.id }); });
      // When the best suggestion clears the move, or leaves only passes inside the interval (no danger, step-size finding or
      // lint warning), the structural options are noise.
      const clean = (x: typeof out[number] | undefined) => !!x && (x.findingsAfter === 0 || (x.dangerAfter === 0 && x.strideAfter === 0 && x.closePassesAfter === 0 && lintBefore.step === 0));
      const structural = clean(out[0]) ? [] : structuralHints(base, mi, before.issues, out[0], out.map(x => x.strategy), { voiced, sequenced });
      const tally = (n: number, d: number) => `${n} finding(s)${d ? `, ${d} danger` : ''}`;
      const better = (x: typeof out[number]) => x.findingsAfter < x.findingsBefore || x.dangerAfter < x.dangerBefore || x.closePassesAfter < x.closePassesBefore;
      const head = out[0] ? (better(out[0]) ? `best: ${out[0].description} (${tally(out[0].findingsBefore, out[0].dangerBefore)} → ${tally(out[0].findingsAfter, out[0].dangerAfter)}${out[0].closePassesAfter !== out[0].closePassesBefore ? `; lint close passes ${out[0].closePassesBefore} → ${out[0].closePassesAfter}` : ''})` : `no local fix lowers the count; least bad: ${out[0].description}`) : 'no local fix helps';
      return { summary: `${out.length} validated suggestion(s) for ${tally(before.issues.length, dangers(before.issues))} in the move into ${setLabel(base, index)}; ${head}.${passNote}${structural.length ? ` Structural options: ${structural.join(' ')}` : ''}`, data: { set: setFacts(base, index), ...(structural.length ? { structural } : {}), findings: before.issues.map((i, k) => findingRecord(judged(s, mi, base), mi, i, k + 1).data), suggestions: out } };
    },
  },
  {
    name: 'repair_apply', title: 'Apply a repair', description: 'Applies a suggestion from the last repair_suggest (one named undo step).',
    inputSchema: S.obj({ session, suggestion: S.str('Suggestion ID such as R12.1.') }, ['session', 'suggestion']),
    async run(args, ctx) {
      const s = sessionOf(ctx, args), sug = s.suggestions.get(String(args.suggestion));
      if (!sug) throw new ToolError(`No suggestion ${args.suggestion} for the current revision. Run repair_suggest again.`);
      s.commit(`Repair: ${sug.label}`, sug.project);
      const after = await analyzeMove(s.project, sug.moveIndex + 1, undefined, undefined, s);
      return { summary: `Applied ${sug.id}: ${sug.label}. ${after.issues.length} finding(s) remain in that move.`, data: { remaining: after.issues.map((i, k) => findingRecord(judged(s, sug.moveIndex, s.project), sug.moveIndex, i, k + 1).data) } };
    },
  },
];
