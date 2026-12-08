// Phrase-level writing: a picture that develops section by section over a phrase, and guard work written as phrases.
import { sampleProject, setStartCount } from '../../domain';
import { splitStaging } from '../../staging';
import { sampleMovement } from '../../movementPaths';
import { effectiveMove } from '../../groupMotion';
import { resolveAnalysisRules } from '../../analysis/rules';
import { windowPath } from '../../authoring/paths';
import { centroid, dist } from '../../authoring/geometry';
import { CHOREOGRAPHY_LIMITS, incompatibleFlagPerformers } from '../../choreography';
import { compileScore, scoreSpanAt } from '../../score';
import { tempoAt } from '../../tempo';
import { S } from '../schema';
import { ToolError, type Tool } from '../server';
import { edit, measureOf, members, sessionOf, type Context } from '../context';
import { setIndex, setLabel } from '../resolve';
import { judged, kindOf, stepLimitFor } from '../strides';
import { moversOf, tally, timedTrack, type Mover } from '../transit';
import { sectionKind } from '../cast';
import { RIPPLE_ORDERS, cueText, labelRanges, notesWith, readScore, type ScoreCue, type ScoreKind } from '../visualScore';
import { applyPlans, moveLintCount, moveReport, planPlacements } from './forms';
import { putCues, takeCues } from '../retime';
import { guardForms, guardRole, moveLintWarnings, profileFor } from './lint';
import { landInTurn, type LandResult } from '../reassign';
import { renumber, uniqueSetId } from './project';
import { renderSetImage } from './render';
import type { ChoreographyCue, Performer, Point, Project } from '../../types';

const session = S.str('Session ID.');
const round = (n: number, k = 100) => Math.round(n * k) / k;
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / Math.max(1, v.length);

/** Counts per bar and per marching step at a count (4/4: 4 and 1; 6/8: 6 and 3; 7/8 2+2+3: 7 and about 2.3). */
export function barAt(project: Project, count: number): { bar: number; step: number; tempo: number; beats: number[] } {
  let bar = 4, step = 1, beats = [0, 1, 2, 3];
  try {
    const meter = scoreSpanAt(compileScore(project), count).meter;
    bar = meter.denominator === 16 ? meter.numerator / 2 : meter.numerator;
    beats = Array.from({ length: Math.max(1, Math.floor(bar)) }, (_, k) => k);
    if ((meter.denominator === 8 || meter.denominator === 16) && meter.numerator > 3) {
      step = bar / meter.grouping.length;
      // Beat groups (2+2+3): gestures start where the beats fall.
      const unit = meter.denominator === 16 ? .5 : 1;
      beats = meter.grouping.reduce((acc: number[], g: number) => [...acc, acc[acc.length - 1] + g * unit], [0]).slice(0, -1);
    }
  } catch { /* no score: 4/4 */ }
  return { bar, step, tempo: tempoAt(project, count), beats };
}

/** Whether a member stands still over counts [a, b) of the move into a set: no count of it moves them more than 0.05 yd. */
export function stillness(project: Project, index: number, ids: string[]): (id: string, a: number, b: number) => boolean {
  const move = effectiveMove(project, index - 1), C = move.counts, from = project.sets[index - 1].positions, to = project.sets[index].positions;
  const n = Math.max(1, Math.ceil(C - 1e-9)), moving = new Map<string, boolean[]>();
  for (const id of ids) {
    if (!from[id] || !to[id]) continue;
    const at = (t: number) => sampleMovement(from[id], to[id], move.paths[id], Math.min(C, t), C, move.transition), row: boolean[] = [];
    let p = at(0);
    for (let k = 0; k < n; k++) { const q = at(k + 1); row.push(Math.hypot(q.x - p.x, q.y - p.y) > .05); p = q; }
    moving.set(id, row);
  }
  return (id, a, b) => { const row = moving.get(id); if (!row) return true; for (let k = Math.max(0, Math.floor(a + 1e-9)); k < Math.min(n, Math.ceil(b - 1e-9)); k++) if (row[k]) return false; return true; };
}

/** When each member lands on its dot in the move into a set, to a quarter count: the count after which it stays there (0: it never left). */
export function landingsOf(project: Project, index: number, ids: string[]): Map<string, number> {
  const move = effectiveMove(project, index - 1), C = move.counts, from = project.sets[index - 1].positions, to = project.sets[index].positions, out = new Map<string, number>();
  for (const id of ids) {
    if (!from[id] || !to[id]) continue;
    let land = 0;
    for (let t = Math.ceil(C * 4 - 1e-9) / 4 - .25; t > -1e-9; t -= .25) {
      const p = sampleMovement(from[id], to[id], move.paths[id], Math.min(C, t), C, move.transition);
      if (Math.hypot(p.x - to[id].x, p.y - to[id].y) > .001) { land = Math.min(C, t + .25); break; }
    }
    out.set(id, round(land, 100));
  }
  return out;
}

/**
 * The landings of a move that lands in turn (a build), or undefined: at least two members (four, or a quarter of those
 * travelling) land a count or more before the arrival, on three or more counts spread over two or more, or on two a bar apart.
 */
export function buildLandings(project: Project, index: number, ids: string[], bar: number): Map<string, number> | undefined {
  const land = landingsOf(project, index, ids), C = project.moves[index - 1].counts, movers = [...land.values()].filter(t => t > 1e-9);
  const early = movers.filter(t => t <= C - 1 + 1e-9), marks = [...new Set(movers)].sort((a, b) => a - b);
  const spread = marks.length >= 3 ? marks[marks.length - 1] - marks[0] >= 2 - 1e-9 : marks.length === 2 && marks[1] - marks[0] >= bar - 1e-9;
  return early.length >= 2 && (early.length >= 4 || early.length >= movers.length / 4) && spread ? land : undefined;
}

// ---------------------------------------------------------------------------------------------------------------------
// Staggered development

interface Group { name: string; ids: string[] }
const ORDERS = ['clear', 'nearest-first', 'farthest-first', 'front-to-back', 'back-to-front', 'side1-to-side2', 'side2-to-side1', 'center-out', 'outside-in'] as const;

function orderGroups(groups: Group[], to: Record<string, Point>, from: Record<string, Point>, order: unknown): Group[] {
  if (Array.isArray(order)) {
    const names = order.map(x => String(x).toLowerCase());
    const rank = (g: Group) => { const k = names.indexOf(g.name.toLowerCase()); return k < 0 ? names.length : k; };
    const listed = [...groups].sort((a, b) => rank(a) - rank(b));
    const missing = names.filter(n => !groups.some(g => g.name.toLowerCase() === n));
    if (missing.length) throw new ToolError(`order names ${missing.join(', ')}, not a group here. Groups: ${groups.map(g => g.name).join(', ')}.`);
    return listed;
  }
  const how = String(order ?? 'nearest-first');
  if (!(ORDERS as readonly string[]).includes(how)) throw new ToolError(`order must be a list of group names or one of ${ORDERS.join(', ')}.`);
  const all = groups.flatMap(g => g.ids.map(id => to[id])), c = centroid(all);
  const key = (g: Group) => {
    const pts = g.ids.map(id => to[id]), m = centroid(pts);
    switch (how) {
      case 'farthest-first': return -mean(g.ids.map(id => dist(from[id], to[id])));
      case 'front-to-back': return -m.y;
      case 'back-to-front': return m.y;
      case 'side1-to-side2': return m.x;
      case 'side2-to-side1': return -m.x;
      // Equal distances (a ring) build from the front round both ways.
      case 'center-out': return Math.round(dist(m, c) * 2) / 2 * 1000 + Math.abs(Math.atan2(m.x - c.x, m.y - c.y));
      case 'outside-in': return -Math.round(dist(m, c) * 2) / 2 * 1000 + Math.abs(Math.atan2(m.x - c.x, m.y - c.y));
      default: return mean(g.ids.map(id => dist(from[id], to[id])));
    }
  };
  return [...groups].sort((a, b) => key(a) - key(b) || a.name.localeCompare(b.name));
}

/** Needs in arrivals of `size` (the slowest of each): fastest first for arrivals, slowest first for departures. */
function slotNeeds(style: string, needs: number[], size: number): number[] {
  const sorted = [...needs].sort((a, b) => style === 'leave' ? b - a : a - b), out: number[] = [];
  for (let k = 0; k < sorted.length; k += size) out.push(Math.max(...sorted.slice(k, k + size)));
  return out;
}
/** The widest gap between successive arrivals (or departures) that every group's stride need allows, in the best order. */
function widestGap(style: string, sn: number[], C: number): number {
  const S = sn.length;
  if (S < 2) return 0;
  let g = Infinity;
  if (style === 'leave') for (let j = 1; j < S; j++) g = Math.min(g, (C - sn[j]) / j);
  else if (style === 'canon') g = (C - Math.max(...sn)) / (S - 1);
  else for (let j = 0; j < S - 1; j++) g = Math.min(g, (C - sn[j]) / (S - 1 - j));
  // Arrivals spread over at most two thirds of the move, so the last groups still travel.
  return Math.max(0, Math.min(g, C * 2 / 3 / (S - 1)));
}
interface Schedule { groups: Group[]; windows: [number, number][]; slots: number; size: number; gap: number; gapMax: number; outOfTurn: string[] }
/** Who may land when, so nobody is walked through: groups that must land no earlier than others, and not before a count. */
interface Landing { after: Map<string, Set<string>>; notBefore: Map<string, number> }
interface Short { short: true; slots: number; size: number; gapMax: number }
/**
 * When each group travels: `size` groups land (or leave) together, arrivals a whole number of beats apart, as wide apart as
 * every stride need allows. Groups keep the order asked for, except that one who cannot make its turn lands later (leaves
 * sooner) than its turn: long trips land last.
 */
function scheduleFor(style: string, groups: Group[], needOf: Map<string, number>, C: number, beat: number, size: number, gapWanted?: number, landing?: Landing): Schedule | Short {
  const K = groups.length, sn = slotNeeds(style, groups.map(g => needOf.get(g.name)!), size), S = sn.length, gapMax = widestGap(style, sn, C);
  let gap = gapWanted !== undefined ? Math.min(gapWanted, gapMax) : gapMax;
  gap = gap >= beat - 1e-9 ? Math.floor(gap / beat + 1e-9) * beat : Math.floor(gap * 4 + 1e-9) / 4;
  if (S < 2 || gap < .25 || (gapWanted === undefined && gap < beat - 1e-9)) return { short: true, slots: S, size, gapMax };
  const cap = (j: number) => j < S - 1 ? size : K - (S - 1) * size, slotOf = new Map<string, number>(), queue = [...groups];
  const ready = (g: Group, t: number) => needOf.get(g.name)! <= t + 1e-9 && (landing?.notBefore.get(g.name) ?? 0) <= t + 1e-9;
  // A group waits for the groups whose path passes its spots: they land in the same arrival or before it.
  const waits = (g: Group) => [...(landing?.after.get(g.name) ?? [])].some(x => !slotOf.has(x));
  if (style === 'leave') {
    // The last to leave have least time: of those late in the order, the ones who can still make it.
    for (let j = S - 1; j >= 0; j--) { let n = cap(j); for (let q = queue.length - 1; q >= 0 && n > 0; q--) if (ready(queue[q], C - j * gap)) { slotOf.set(queue[q].name, j); queue.splice(q, 1); n--; } }
  } else if (style === 'canon') {
    groups.forEach((g, k) => slotOf.set(g.name, Math.min(S - 1, Math.floor(k / size)))); queue.length = 0;
  } else {
    for (let j = 0; j < S; j++) {
      let n = cap(j), placed = true;
      while (n > 0 && placed) { placed = false; for (let q = 0; q < queue.length && n > 0;) if (ready(queue[q], C - (S - 1 - j) * gap) && !waits(queue[q])) { slotOf.set(queue[q].name, j); queue.splice(q, 1); n--; placed = true; } else q++; }
    }
  }
  for (const g of queue) slotOf.set(g.name, style === 'leave' ? 0 : S - 1);
  const ordered = [...groups].sort((a, b) => slotOf.get(a.name)! - slotOf.get(b.name)!);
  const outOfTurn = groups.filter((g, k) => style === 'leave' ? slotOf.get(g.name)! < Math.floor(k / size) : slotOf.get(g.name)! > Math.floor(k / size)).map(g => g.name);
  const windows = ordered.map((g): [number, number] => { const j = slotOf.get(g.name)!; return style === 'leave' ? [j * gap, C] : style === 'canon' ? [j * gap, j * gap + C - (S - 1) * gap] : [0, C - (S - 1 - j) * gap]; });
  return { groups: ordered, windows, slots: S, size, gap, gapMax, outOfTurn };
}

/** Where a set lands in the music, for a borrow's cost: "on the downbeat of m53" or "on beat 3 of m53". */
function arrivalBeat(project: Project, i: number, earlier = 0): string {
  const m = measureOf(project, setStartCount(project, i) - earlier);
  return !m ? '' : Math.abs(m.beat - 1) < 1e-6 ? `on the downbeat of m${m.measure}` : `on beat ${round(m.beat)} of m${m.measure}`;
}
/** The last count at which a track comes within r of a point (-1 if it never does). */
function lastNear(tr: { t: number[]; p: Point[] }, q: Point, r: number): number {
  let last = -1;
  for (let k = 0; k + 1 < tr.t.length; k++) {
    const a = tr.p[k], b = tr.p[k + 1], dx = b.x - a.x, dy = b.y - a.y, fx = a.x - q.x, fy = a.y - q.y;
    const A = dx * dx + dy * dy, B = 2 * (fx * dx + fy * dy), Cq = fx * fx + fy * fy - r * r;
    let u = -1;
    if (A < 1e-12) u = Cq < 0 ? 1 : -1;
    else { const disc = B * B - 4 * A * Cq; if (disc >= 0) { const u2 = (-B + Math.sqrt(disc)) / (2 * A), u1 = (-B - Math.sqrt(disc)) / (2 * A); if (u2 >= 0 && u1 <= 1) u = Math.min(1, u2); } }
    if (u >= 0) last = Math.max(last, tr.t[k] + (tr.t[k + 1] - tr.t[k]) * u);
  }
  return last;
}
/** Groups that would wait for each other (a cycle) are not held back by it: trades or the order settle them. */
function dropMutualWaits(after: Map<string, Set<string>>, names: string[]): void {
  const index = new Map<string, number>(), low = new Map<string, number>(), stack: string[] = [], on = new Set<string>(), comp = new Map<string, number>();
  let n = 0, c = 0;
  const visit = (v: string) => {
    index.set(v, n); low.set(v, n); n++; stack.push(v); on.add(v);
    for (const w of after.get(v) ?? []) { if (!index.has(w)) { visit(w); low.set(v, Math.min(low.get(v)!, low.get(w)!)); } else if (on.has(w)) low.set(v, Math.min(low.get(v)!, index.get(w)!)); }
    if (low.get(v) === index.get(v)) { let w: string; do { w = stack.pop()!; on.delete(w); comp.set(w, c); } while (w !== v); c++; }
  };
  for (const g of names) if (!index.has(g)) visit(g);
  for (const [g, set] of after) for (const x of [...set]) if (comp.get(x) === comp.get(g)) set.delete(x);
}
interface DryRun { ok: boolean; text: string; gap?: number; slots?: number }
type TryWay = (alt: Record<string, unknown>) => Promise<DryRun>;
/** The gist of a refusal, for a list of ways that were tried. */
function gist(text: string): string {
  if (/^No room/.test(text)) return 'no room a beat apart';
  const worse = text.match(/\(((?:dangers|lint close passes)[^()]*)\)/);
  if (worse) return worse[1];
  if (/over their step limit/.test(text)) return 'oversteps in the move before';
  const one = text.match(/would (land them all|have them all leave) at count ([\d.]+)/);
  if (one) return `${one[1] === 'land them all' ? 'all land' : 'all leave'} at count ${one[2]}: no build`;
  return text.split(/[.:;]/)[0].slice(0, 80);
}

type Sess = ReturnType<typeof sessionOf>;
/**
 * Who may trade dots in a development. A trade swaps two members' drill from the developed set to the end of the show, so
 * only the move into the set changes. Travelling winds and guard of one section (and one form, building by form) who carry
 * the same cues and declared direction into the set and the same equipment, hold no role, and are not pinned, ordered or
 * forbidden a slot, nor listed by name in a ripple, from the set on.
 */
function tradeClasses(s: Sess, draft: Project, index: number, movers: Performer[], formOf: (p: Performer) => string, byForm: boolean): string[][] {
  const mi = index - 1, score = readScore(draft);
  const bound = new Set(draft.sets.slice(index).flatMap(set => (set.liveFormations ?? []).flatMap(f => { const c = f.assignmentConstraints; return c ? [...c.pins, ...c.forbidden].map(x => x.performerId).concat(c.orderedGroups.flatMap(g => g.performerIds), Object.keys(c.roles)) : []; })));
  for (const c of score) if (c.set > index && c.ripple && (c.order ?? 'listed') === 'listed') c.performers.forEach(id => bound.add(id));
  const cues = [
    ...(draft.choreography ?? []).filter(c => c.moveId === draft.moves[mi].id).map(c => ({ key: `c:${c.id}`, ids: c.performerIds })),
    ...score.map((c, k) => ({ c, k })).filter(({ c }) => c.set === index || (c.set < index && (c.kind === 'silk' || c.kind === 'equipment'))).map(({ c, k }) => ({ key: `v:${k}`, ids: c.performers })),
  ];
  const sig = (id: string) => `${cues.filter(c => c.ids.includes(id)).map(c => c.key).join(',')}|${draft.moves[mi].marchingDirections?.[id] ?? ''}`;
  const classes = new Map<string, string[]>();
  for (const p of movers) {
    const kind = kindOf(draft, s, p);
    if ((kind !== 'brass' && kind !== 'woodwind' && kind !== 'guard') || s.roles[p.id] || bound.has(p.id)) continue;
    const key = `${p.sectionId}|${byForm ? formOf(p) : ''}|${sig(p.id)}`;
    classes.set(key, [...(classes.get(key) ?? []), p.id]);
  }
  return [...classes.values()].filter(c => c.length > 1);
}

/** Trades within the classes that clear the developed move, or none. */
function tradeSpots(s: Sess, draft: Project, index: number, windowOf: Map<string, [number, number]>, movers: string[], classes: string[][]): LandResult | undefined {
  const mi = index - 1, C = draft.moves[mi].counts, from = draft.sets[mi].positions, to = draft.sets[index].positions;
  const person = new Map(draft.performers.map(p => [p.id, p])), jp = judged(s, mi, draft), traders = new Set(classes.flat());
  const lim = { winds: .75, battery: 1, guard: 1, ...profileFor(s, draft).passes };
  const passLimit = (id: string) => { const k = kindOf(draft, s, person.get(id)!); return k === 'pit' ? 0 : k === 'battery' ? lim.battery : k === 'guard' ? lim.guard : lim.winds; };
  const spacing = (id: string) => resolveAnalysisRules(jp, mi, person.get(id)!).minimumSpacing;
  const canReach = (id: string, spot: Point, w: [number, number]) => dist(from[id], spot) <= (stepLimitFor(s, draft, mi, person.get(id)!, from[id], spot) ?? resolveAnalysisRules(jp, mi, person.get(id)!).maximumStride) * (w[1] - w[0]) + 1e-9;
  // Everyone else in the developed move: those outside it as they travel, and movers who keep their dots on their windows.
  const fixed: Mover[] = [...moversOf(jp, index, new Set(movers)), ...movers.filter(id => !traders.has(id)).map(id => { const [a, b] = windowOf.get(id)!; return { id, spacing: spacing(id), track: timedTrack(from[id], to[id], C, a, b) }; })];
  const r = landInTurn({ C, from, to, windowOf, classes, fixed, spacing, passLimit, canReach });
  return r.swaps.length && r.after < r.before ? r : undefined;
}

/**
 * Writes trades into the show: from the developed set to the end, whoever now stands on a spot takes over its drill (dots,
 * facings, poses, slots in forms, paths, declared directions, group movement and cues), so every later move is the same
 * on the field and only the move into the set changes. Returns an undo.
 */
function applyTrades(draft: Project, index: number, r: LandResult): () => void {
  const map = (id: string) => r.holder.get(id) ?? id, moved = [...r.holder].filter(([a, b]) => a !== b);
  const saved = { sets: draft.sets.slice(index).map(set => ({ ...set, positions: { ...set.positions } })), moves: draft.moves.slice(index), choreography: draft.choreography };
  const keyed = <T,>(rec: Record<string, T> | undefined): Record<string, T> | undefined => { if (!rec) return rec; const out = { ...rec }; for (const [a] of moved) delete out[a]; for (const [a, b] of moved) if (a in rec) out[b] = rec[a]; return out; };
  const score = readScore(draft);
  for (let k = index; k < draft.sets.length; k++) {
    const set = draft.sets[k], pos = { ...set.positions };
    // Positions change in place: the caller holds this set's positions.
    for (const [a, b] of moved) set.positions[b] = pos[a];
    const cues = score.filter(c => c.set === k);
    draft.sets[k] = { ...set, positions: set.positions,
      ...(set.facings ? { facings: keyed(set.facings) } : {}), ...(set.staging ? { staging: keyed(set.staging) } : {}),
      ...(set.liveFormations ? { liveFormations: set.liveFormations.map(f => ({ ...f, members: f.members.map(m => ({ ...m, performerId: map(m.performerId) })) })) } : {}),
      ...(k > index && cues.some(c => c.performers.some(id => r.holder.has(id) && map(id) !== id)) ? { notes: notesWith(draft, k, cues.map(c => ({ ...c, performers: c.performers.map(map) }))) } : {}) };
  }
  for (let k = index; k < draft.moves.length; k++) {
    const m = draft.moves[k];
    draft.moves[k] = { ...m, paths: keyed(m.paths)!, ...(m.marchingDirections ? { marchingDirections: keyed(m.marchingDirections) } : {}), ...(m.groupMotions ? { groupMotions: m.groupMotions.map(g => ({ ...g, members: g.members.map(map) })) } : {}) };
  }
  const later = new Set(draft.moves.slice(index).map(m => m.id));
  if (draft.choreography) draft.choreography = draft.choreography.map(c => later.has(c.moveId) ? { ...c, performerIds: c.performerIds.map(map) } : c);
  return () => {
    saved.sets.forEach((set, j) => { const live = draft.sets[index + j].positions; for (const id of Object.keys(live)) live[id] = set.positions[id]; draft.sets[index + j] = { ...set, positions: live }; });
    saved.moves.forEach((m, j) => { draft.moves[index + j] = m; });
    draft.choreography = saved.choreography;
  };
}

async function develop(args: Record<string, unknown>, ctx: Context, dry = false): Promise<{ summary: string; data: Record<string, unknown>; images?: unknown[] } | DryRun> {
  const s = sessionOf(ctx, args), index = setIndex(s.project, args.set);
  // Each way through a refusal offers is tried first (a dry run of the same call with that change) and offered only if it passes.
  const tryWay: TryWay | undefined = args._nested ? undefined : async alt => {
    try { const r = await develop({ ...args, ...alt, _nested: true, sets: false, image: false }, ctx, true); return r as DryRun; } catch (e) { return { ok: false, text: e instanceof Error ? e.message : String(e) }; }
  };
  if (index === 0) throw new ToolError('Set 1 is the opening picture; develop the move into a later set.');
  const mi = index - 1;
  const plans = args.placements ? planPlacements(s, index, args.placements as Record<string, unknown>[]) : undefined;
  const draft = structuredClone(s.project);
  if (plans) applyPlans(draft, index, plans, false);
  const retimed: string[] = [];
  // borrow: the set before arrives that many counts earlier, so the development has them too (the show keeps its length).
  const borrow = args.borrow === undefined ? 0 : Number(args.borrow);
  if (borrow) {
    if (!(Number.isInteger(borrow) && borrow > 0)) throw new ToolError('borrow is a whole number of counts to take from the move before.');
    if (mi < 1) throw new ToolError(`borrow takes counts from the move into ${setLabel(s.project, mi)}, and Set 1 has no move into it.`);
    const prev = draft.moves[mi - 1], cur = draft.moves[mi];
    if (prev.counts - borrow < 2) throw new ToolError(`The move into ${setLabel(s.project, mi)} has ${prev.counts} counts; it can lend at most ${Math.max(0, prev.counts - 2)}.`);
    if (prev.groupMotions?.length || cur.groupMotions?.length) throw new ToolError('borrow changes the counts of two moves, and one of them has group movement; develop without borrowing, or remove the group movement first.');
    // The move before must still be marchable in fewer counts, and no tighter.
    const jprev = judged(s, mi - 1, draft), was = draft.sets[mi - 1].positions, at = draft.sets[mi].positions, shorter = prev.counts - borrow;
    const over = draft.performers.filter(p => !s.fixed.has(p.id) && was[p.id] && at[p.id] && dist(was[p.id], at[p.id]) / shorter > (stepLimitFor(s, draft, mi - 1, p, was[p.id], at[p.id]) ?? resolveAnalysisRules(jprev, mi - 1, p).maximumStride) + 1e-9);
    const fewer = async () => { if (!tryWay) return ''; for (let n = borrow - 1; n >= 1; n--) { const r = await tryWay({ borrow: n }); if (r.ok) return ` borrow: ${n} passes (${setLabel(s.project, mi)} then arrives ${arrivalBeat(s.project, mi, n)}; ${r.text}).`; } return ' No smaller borrow passes either.'; };
    if (over.length) throw new ToolError(`Taking ${borrow} counts from the move into ${setLabel(s.project, mi)} would put ${over.length} performer(s) over their step limit there (${over.slice(0, 6).map(p => p.label).join(', ')}).${await fewer()}`);
    const lintBefore = moveLintCount(s, draft, mi);
    // Cues keep their counts in the show: the ones now past the earlier arrival move into the developed move.
    const taken = takeCues(draft, mi, index);
    const rescale = (m: typeof prev, k: number) => { for (const path of Object.values(m.paths)) for (const seg of path.segments) { seg.startCount = round(seg.startCount * k, 1e6); seg.endCount = round(seg.endCount * k, 1e6); } };
    rescale(prev, shorter / prev.counts); rescale(cur, (cur.counts + borrow) / cur.counts);
    prev.counts = shorter; cur.counts += borrow;
    const lintAfter = moveLintCount(s, draft, mi);
    if (!args.force && (lintAfter.passes > lintBefore.passes || lintAfter.steps > lintBefore.steps)) {
      const w = moveLintWarnings(s, draft, mi).find(x => x.rule === 'close-pass' || x.rule === 'step-size');
      throw new ToolError(`Taking ${borrow} counts from the move into ${setLabel(s.project, mi)} would make it worse (lint close passes ${lintBefore.passes} → ${lintAfter.passes}, step-size warnings for ${lintBefore.steps} → ${lintAfter.steps} performer(s)${w ? `: ${w.rationale.split('. ')[0]}` : ''}); nothing changed.${await fewer()} force: true borrows anyway.`);
    }
    retimed.push(...putCues(draft, mi, index, taken));
  }
  const C = draft.moves[mi].counts;
  const from = draft.sets[mi].positions, to = draft.sets[index].positions, move = draft.moves[mi];
  const grouped = new Set(move.groupMotions?.flatMap(g => g.members) ?? []);
  const pool = args.members !== undefined ? members(s, args.members, 'members', from) : plans ? plans.flatMap(p => p.people) : s.project.performers.filter(p => !s.fixed.has(p.id));
  const movers = pool.filter(p => !grouped.has(p.id) && from[p.id] && to[p.id] && dist(from[p.id], to[p.id]) > 1e-6);
  if (movers.length < 2) throw new ToolError(`Nobody to develop: ${movers.length ? 'only one performer travels' : 'none of them travels'} in the move into ${setLabel(s.project, index)}${grouped.size ? ' (members in group movement are left to it)' : ''}. Place the new picture first (placements) or name members who move.`);
  const style = String(args.style ?? 'arrive');
  if (!['arrive', 'leave', 'canon', 'grow'].includes(style)) throw new ToolError('style must be arrive, leave, canon or grow.');
  const by = String(args.by ?? (style === 'grow' ? 'member' : 'section'));
  const sectionName = (p: Performer) => s.project.sections.find(x => x.id === p.sectionId)?.name ?? p.sectionId;
  const formName = (p: Performer) => plans?.find(pl => pl.people.some(x => x.id === p.id))?.name ?? draft.sets[index].liveFormations?.find(f => f.members.some(m => m.performerId === p.id))?.name.replace(/\s+\d+$/, '') ?? sectionName(p);
  const keyOf = by === 'member' ? (p: Performer) => p.label : by === 'form' ? formName : sectionName;
  const byKey = new Map<string, string[]>();
  for (const p of movers) byKey.set(keyOf(p), [...(byKey.get(keyOf(p)) ?? []), p.id]);
  let groups: Group[] = [...byKey].map(([name, ids]) => ({ name, ids }));
  if (groups.length < 2) {
    const ways: [string, Record<string, unknown>][] = [['by: "member"', { by: 'member' }]];
    if (by === 'section' && new Set(movers.map(formName)).size > 1) ways.unshift(['by: "form"', { by: 'form' }]);
    const checked = await checkedWays(tryWay, ways);
    throw new ToolError(`Only one ${by} travels (${groups[0].name}): nothing to land in turn.${checked.text}`, waysData(checked.list));
  }
  const orderArg =args.order ?? (style === 'grow' || by === 'member' ? 'center-out' : 'clear');
  if (orderArg !== 'clear') groups = orderGroups(groups, to, from, orderArg);
  // How long each group needs to travel within its stride limit at this move's tempo.
  const jp = judged(s, mi, draft), person = new Map(draft.performers.map(p => [p.id, p]));
  const limit = (id: string) => stepLimitFor(s, draft, mi, person.get(id)!, from[id], to[id]) ?? resolveAnalysisRules(jp, mi, person.get(id)!).maximumStride;
  // Counts each group needs at its stride limit (timing written here never goes over it: analysis_run flags any step that does).
  const needOf = new Map(groups.map(g => [g.name, Math.max(...g.ids.map(id => dist(from[id], to[id]) / limit(id)))]));
  const tripOf = new Map(groups.map(g => [g.name, Math.max(...g.ids.map(id => dist(from[id], to[id])))]));
  const tooLong = groups.filter(g => needOf.get(g.name)! > C + 1e-6);
  if (tooLong.length) throw new ToolError(`${tooLong.map(g => g.name).slice(0, 6).join(', ')} cannot reach the new picture in ${C} counts even moving the whole time (they need about ${Math.ceil(Math.max(...tooLong.map(g => needOf.get(g.name)!)))}). Give the move more counts or bring the picture closer (form_place fit).`);
  const { step } = barAt(draft, setStartCount(draft, mi) + C / 2), beat = Math.max(1, step);
  const gapWanted = args.gap === undefined ? undefined : Number(args.gap), widest = args._widest as { gap: number; worse: string } | undefined;
  const needs = groups.map(g => needOf.get(g.name)!), K = groups.length;
  // Arrivals a beat apart at least: single members land in small groups; sections and forms one at a time unless size says.
  let size = args.size === undefined ? 1 : Number(args.size);
  if (args.size !== undefined && !(Number.isInteger(size) && size >= 1)) throw new ToolError('size is how many groups (or members) land together: a whole number, 1 or more.');
  if (args.size === undefined && by === 'member' && gapWanted === undefined) {
    size = Math.max(1, Math.ceil(K / (Math.floor(C * 2 / 3 / beat) + 1)));
    while (size < K && widestGap(style, slotNeeds(style, needs, size), C) < beat - 1e-9) size++;
  }
  const ids = new Set(movers.map(p => p.id)), others: Mover[] = moversOf(jp, index, ids);
  const spacing = (id: string) => resolveAnalysisRules(jp, mi, person.get(id)!).minimumSpacing;
  const developedBy = (gs: Group[], ws: [number, number][]) => { const w = new Map<string, [number, number]>(); gs.forEach((g, k) => g.ids.forEach(id => w.set(id, ws[k]))); return tally(movers.map(p => { const [a, b] = w.get(p.id)!; return { id: p.id, spacing: spacing(p.id), track: timedTrack(from[p.id], to[p.id], C, a, b) }; }), others); };
  let plan = scheduleFor(style, groups, needOf, C, beat, size, gapWanted), planOrder = groups;
  if (orderArg === 'clear' && !('short' in plan)) {
    // The order that passes fewest people: every order for a few groups, else swaps from the nearest-first order.
    const tryOrder = (gs: Group[]) => { const sc = scheduleFor(style, gs, needOf, C, beat, size, gapWanted); return { gs, sc, score: 'short' in sc ? Infinity : (t => 3 * t.danger + t.close)(developedBy(sc.groups, sc.windows)) }; };
    const start = orderGroups(groups, to, from, 'nearest-first');
    let best = tryOrder(start);
    const perms = (list: Group[]): Group[][] => list.length <= 1 ? [list] : list.flatMap((x, i) => perms([...list.slice(0, i), ...list.slice(i + 1)]).map(r => [x, ...r]));
    if (groups.length <= 6) for (const gs of perms(start)) { const t = tryOrder(gs); if (t.score < best.score) best = t; }
    else for (let round2 = 0; round2 < 3; round2++) for (let i = 0; i + 1 < best.gs.length; i++) { const gs = [...best.gs]; [gs[i], gs[i + 1]] = [gs[i + 1], gs[i]]; const t = tryOrder(gs); if (t.score < best.score) best = t; }
    plan = best.sc; planOrder = best.gs;
  }
  if ('short' in plan) { const nr = await noRoom(s, draft, index, style, by, groups, needOf, tripOf, C, beat, plan, borrow, new Set(movers.map(formName)).size, tryWay); throw new ToolError(nr.text, waysData(nr.list)); }
  // Close passes with everyone travelling straight, and as developed.
  const straight = tally(movers.map(p => ({ id: p.id, spacing: spacing(p.id), track: timedTrack(from[p.id], to[p.id], C, 0, C) })), others);
  const developedOf = (w: Map<string, [number, number]>) => tally(movers.map(p => { const [a, b] = w.get(p.id)!; return { id: p.id, spacing: spacing(p.id), track: timedTrack(from[p.id], to[p.id], C, a, b) }; }), others);
  const writePaths = (w: Map<string, [number, number]>) => { for (const p of movers) { const [a, b] = w.get(p.id)!; if (a > 1e-9 || b < C - 1e-9) move.paths[p.id] = windowPath(a, b, C); else delete move.paths[p.id]; } };
  const was = moveLintCount(s, draft, index);
  // Builds that land. Members of a section trade dots so the ones landing first are not walked through by the ones still
  // travelling: each spot keeps its turn and its drill to the end of the show, and who fills it changes (kept only if the
  // move gets cleaner). Where the order still lands someone on a spot that another must walk through, that one waits for
  // the other to pass, round by round, so the order bends only where it must.
  const classes = args.reassign !== false ? tradeClasses(s, draft, index, movers, formName, by === 'form') : [];
  const groupOf = new Map(groups.flatMap(g => g.ids.map(id => [id, g.name] as const)));
  const passLim = (() => { const l = { winds: .75, battery: 1, guard: 1, ...profileFor(s, draft).passes }; return (id: string) => { const k = kindOf(draft, s, person.get(id)!); return k === 'pit' ? 0 : k === 'battery' ? l.battery : k === 'guard' ? l.guard : l.winds; }; })();
  const near = (a: string, b: string) => passLim(a) && passLim(b) ? Math.max(passLim(a), passLim(b)) + .25 : 0;
  interface Wait { g: string; after?: string; notBefore?: number }
  interface Attempt { plan: Schedule; windowOf: Map<string, [number, number]>; developed: ReturnType<typeof tally>; now: { passes: number; steps: number }; trade?: LandResult; untraded?: { passes: number; danger: number }; waits: Wait[]; needs?: Map<string, number> }
  const waitsIn = (w: Map<string, [number, number]>, spotOf: (id: string) => string): Wait[] => {
    const out: Wait[] = [];
    for (const { a, b, d, t: at } of developedOfPairs(w)) {
      const r = near(a, b); if (!r || d >= r) continue;
      // Who is landing: the one whose window ends first, within a count and a half of the pass (so the pass is at their spot).
      const ea = w.get(a)?.[1] ?? Infinity, eb = w.get(b)?.[1] ?? Infinity, la = ea < eb - 1e-6 && ea <= at + 1.5, lb = eb < ea - 1e-6 && eb <= at + 1.5;
      if (la === lb) continue;
      const [landed, passer] = la ? [a, b] : [b, a], g = groupOf.get(spotOf(landed))!;
      if (w.has(passer)) { const pg = groupOf.get(spotOf(passer))!; if (pg !== g) out.push({ g, after: pg }); }
      else { const o = others.find(x => x.id === passer)!, last = lastNear(o.track, to[landed], r); if (last > 0) out.push({ g, notBefore: last }); }
    }
    return out;
  };
  const developedOfPairs = (w: Map<string, [number, number]>) => tally(movers.map(p => { const [a, b] = w.get(p.id)!; return { id: p.id, spacing: Math.max(spacing(p.id), 1.25), track: timedTrack(from[p.id], to[p.id], C, a, b) }; }), others, true).pairs ?? [];
  const attempt = (pl: Schedule, landing?: Landing): Attempt => {
    const w = new Map<string, [number, number]>(); pl.groups.forEach((g, k) => g.ids.forEach(id => w.set(id, pl.windows[k])));
    writePaths(w);
    const developed = developedOf(w), now = moveLintCount(s, draft, index);
    let out: Attempt = { plan: pl, windowOf: w, developed, now, waits: [] };
    const r = classes.length && (developed.danger + developed.close > 0 || now.passes > 0) ? tradeSpots(s, draft, index, w, movers.map(p => p.id), classes) : undefined;
    if (r) {
      const undo = applyTrades(draft, index, r);
      writePaths(r.windowOf);
      let dev2 = developedOf(r.windowOf), now2 = moveLintCount(s, draft, index), w2 = r.windowOf, pl2 = pl, needs: Map<string, number> | undefined;
      // Each spot keeps its turn, but its time is now its new holder's: retimed, nobody lands late for a trip they no longer make.
      if (style !== 'canon') {
        const holderOf = (d: string) => r.holder.get(d) ?? d;
        const need2 = new Map(planOrder.map(g => [g.name, Math.max(...g.ids.map(d => { const m = holderOf(d); return dist(from[m], to[m]) / limit(m); }))]));
        const re = scheduleFor(style, planOrder, need2, C, beat, size, gapWanted, landing);
        if (!('short' in re) && re.outOfTurn.length <= pl.outOfTurn.length) {
          const w3 = new Map<string, [number, number]>(); re.groups.forEach((g, k) => g.ids.forEach(d => w3.set(holderOf(d), re.windows[k])));
          writePaths(w3);
          const dev3 = developedOf(w3), now3 = moveLintCount(s, draft, index);
          if (dev3.danger <= dev2.danger && now3.passes <= now2.passes && now3.steps <= now2.steps) { dev2 = dev3; now2 = now3; w2 = w3; pl2 = re; needs = need2; }
        }
      }
      const cleaner = dev2.danger < developed.danger || now2.passes < now.passes || (now2.passes === now.passes && dev2.close < developed.close);
      if (cleaner && dev2.danger <= developed.danger && now2.passes <= now.passes && now2.steps <= now.steps) {
        const spotOf = new Map([...r.holder].map(([spot, who]) => [who, spot]));
        out = { plan: pl2, windowOf: w2, developed: dev2, now: now2, trade: { ...r, windowOf: w2 }, untraded: { passes: now.passes, danger: developed.danger }, waits: waitsIn(w2, id => spotOf.get(id) ?? id), needs };
      }
      undo();
    }
    if (!out.trade) out.waits = waitsIn(w, id => id);
    return out;
  };
  const fair = (x: Attempt) => x.developed.danger <= straight.danger && x.now.passes <= was.passes && x.now.steps <= was.steps;
  const cost = (x: Attempt) => x.developed.danger * 1e6 + (x.now.passes + x.now.steps) * 1e3 + x.developed.close;
  // How well a schedule keeps the order asked for: the correlation of each group's turn with when it lands.
  const keepsOrder = (pl: Schedule) => {
    const end = new Map(pl.groups.map((g, k) => [g.name, pl.windows[k][1]])), xs = planOrder.map((_, k) => Math.floor(k / size)), ys = planOrder.map(g => end.get(g.name)!);
    const mx = mean(xs), my = mean(ys), sxy = xs.reduce((a, x, k) => a + (x - mx) * (ys[k] - my), 0), sx = Math.sqrt(xs.reduce((a, x) => a + (x - mx) ** 2, 0)), sy = Math.sqrt(ys.reduce((a, y) => a + (y - my) ** 2, 0));
    return sx < 1e-9 || sy < 1e-9 ? 1 : sxy / sx / sy;
  };
  let chosen = attempt(plan);
  if (!fair(chosen) && (style === 'arrive' || style === 'grow')) {
    const landing: Landing = { after: new Map(), notBefore: new Map() };
    let cur = chosen;
    // A dry run searches as far as the call itself, so a way through it checks is the build the call would make.
    for (let round = 0; round < 4 && !fair(chosen); round++) {
      let added = false;
      for (const c of cur.waits) {
        if (c.after) { const set = landing.after.get(c.g) ?? new Set<string>(); if (!set.has(c.after)) { set.add(c.after); landing.after.set(c.g, set); added = true; } }
        else if (c.notBefore! > (landing.notBefore.get(c.g) ?? 0) + 1e-6) { landing.notBefore.set(c.g, c.notBefore!); added = true; }
      }
      if (!added) break;
      dropMutualWaits(landing.after, planOrder.map(g => g.name));
      const pl = scheduleFor(style, planOrder, needOf, C, beat, size, gapWanted, landing);
      if ('short' in pl) break;
      // A wait that turns an order asked for round is not the build asked for ("clear" asks for none).
      if (orderArg !== 'clear' && keepsOrder(pl) < .8) break;
      cur = attempt(pl, landing);
      if (cost(cur) < cost(chosen)) chosen = cur;
    }
  }
  plan = chosen.plan;
  if (chosen.needs) for (const [g, n] of chosen.needs) needOf.set(g, n);
  let { windows } = plan;
  const { gap, gapMax } = plan;
  groups = plan.groups;
  let windowOf = chosen.windowOf, developed = chosen.developed, now = chosen.now;
  if (chosen.trade) applyTrades(draft, index, chosen.trade);
  writePaths(windowOf);
  const traded = chosen.trade ? { r: chosen.trade, passes: chosen.untraded!.passes, danger: chosen.untraded!.danger } : undefined;
  let outOfTurn = plan.outOfTurn;
  const label = (id: string) => person.get(id)!.label;
  if (traded && by === 'member') {
    // Member builds: each spot keeps its window, so the groups are read off the spots again.
    const idOf = new Map(movers.map(p => [p.label, p.id]));
    const order = movers.map(p => p.id).sort((a, b) => windowOf.get(a)![1] - windowOf.get(b)![1] || windowOf.get(a)![0] - windowOf.get(b)![0] || label(a).localeCompare(label(b), undefined, { numeric: true }));
    groups = order.map(id => ({ name: label(id), ids: [id] })); windows = order.map(id => windowOf.get(id)!);
    for (const id of order) needOf.set(label(id), dist(from[id], to[id]) / limit(id));
    outOfTurn = outOfTurn.map(n => label(traded!.r.holder.get(idOf.get(n)!) ?? idOf.get(n)!));
  }
  // How late the latest group lands after its turn, in counts.
  const lateBy = style === 'leave' || style === 'canon' ? 0 : (() => { const end = new Map(plan.groups.map((g, k) => [g.name, plan.windows[k][1]])); return Math.max(0, ...planOrder.map((g, k) => end.get(g.name)! - (C - (plan.slots - 1 - Math.min(plan.slots - 1, Math.floor(k / size))) * gap))); })();
  // A development is kept only if it adds no dangers against everyone travelling together and no close pass or step-size
  // warning in the lint of the move as written (force writes it anyway). Passing inside the interval, but not closer than
  // lint allows, is reported and kept: a build has traffic.
  const together = straight.danger + straight.close, apart = developed.danger + developed.close;
  if (!args.force && (developed.danger > straight.danger || now.passes > was.passes || now.steps > was.steps)) {
    // No gap given: the widest the strides allow is tried first; when it is worse, the widest whole-beat gap that passes.
    if (gapWanted === undefined) {
      const worse = `${developed.danger > straight.danger ? `dangers ${straight.danger} → ${developed.danger}, ` : ''}lint close passes ${was.passes} → ${now.passes}${now.steps > was.steps ? `, step-size warnings for ${was.steps} → ${now.steps} performer(s)` : ''}`;
      for (let g = Math.ceil(gap / beat - 1e-9) * beat - beat; g >= beat - 1e-9; g -= beat) {
        const r = await develop({ ...args, gap: g, _nested: true, sets: false, image: false }, ctx, true).then(x => x as DryRun, () => undefined);
        if (!r?.ok) continue;
        if (dry) return r;
        return develop({ ...args, gap: g, _widest: { gap: round(gap), worse } }, ctx);
      }
    }
    const ways: [string, Record<string, unknown>][] = [];
    if (orderArg !== 'clear') ways.push(['order: "clear" (the order that passes fewest people)', { order: 'clear' }]);
    if (by === 'section' && new Set(movers.map(formName)).size > 1) ways.push(['by: "form"', { by: 'form' }]);
    if (by === 'member') ways.push(['by: "section"', { by: 'section', size: undefined }], [`size: ${size + 1}`, { size: size + 1 }]);
    if (style !== 'leave') ways.push(['style: "leave"', { style: 'leave' }]);
    // (With no gap given, every narrower whole-beat gap has been tried already.)
    if (gapWanted !== undefined && gap >= 2 * beat - 1e-9) ways.push([`gap: ${round(Math.max(beat, Math.floor(gap / 2 / beat) * beat))}`, { gap: Math.max(beat, Math.floor(gap / 2 / beat) * beat) }]);
    if (args.reassign === false) ways.push(['reassign: true (members trade dots within their section)', { reassign: true }]);
    // Sections outside the build that it now crosses: developed with it, they are timed with it.
    const crossers = new Set<string>(), tracks = movers.map(p => { const [a, b] = windowOf.get(p.id)!; return { id: p.id, spacing: Math.max(spacing(p.id), 1.25), track: timedTrack(from[p.id], to[p.id], C, a, b) }; });
    for (const { a, b, d } of tally(tracks, others, true).pairs ?? []) { const o = ids.has(a) ? (ids.has(b) ? undefined : b) : a; if (o && d < near(a, b)) crossers.add(o); }
    const secs = [...new Set(others.filter(o => crossers.has(o.id) && dist(o.track.p[0], o.track.p[o.track.p.length - 1]) > 1e-6).map(o => sectionName(person.get(o.id)!)))].slice(0, 3);
    const list = (x: unknown) => (Array.isArray(x) ? x : [x]) as unknown[], am = args.members as unknown;
    if (secs.length && am !== undefined) {
      const merged = typeof am === 'object' && !Array.isArray(am) ? { ...(am as Record<string, unknown>), include: [...list((am as Record<string, unknown>).include), ...secs] } : [...list(am), ...secs];
      ways.push([`members: ${JSON.stringify(merged)} (${secs.join(' and ')} cross the build: developed with it, they are timed with it)`, { members: merged }]);
    }
    const checked = await checkedWays(tryWay, ways);
    throw new ToolError(`Developing ${groups.length} group(s) in turn into ${setLabel(s.project, index)} would make the move worse than everyone travelling together (${developed.danger > straight.danger ? `dangers ${straight.danger} → ${developed.danger}; ` : ''}lint close passes ${was.passes} → ${now.passes}${now.steps > was.steps ? `, step-size warnings for ${was.steps} → ${now.steps} performer(s)` : ''}${traded ? ', even with members trading dots' : ''}); nothing changed.${checked.text} force: true develops anyway.`, waysData(checked.list));
  }
  // A build lands (or leaves) in turn: when the groups that cannot make an earlier turn all end up on one count, there is no build.
  const marks = [...new Set(windows.map(w => round(style === 'leave' ? w[0] : w[1])))].sort((x, y) => x - y);
  const oneCount = groups.length > 1 && marks.length < 2;
  if (oneCount && (!args.force || dry)) {
    const ways: [string, Record<string, unknown>][] = dry ? [] : [...(orderArg !== 'clear' ? [['order: "clear" (the order that passes fewest people)', { order: 'clear' }] as [string, Record<string, unknown>]] : []), ...(style !== 'leave' ? [['style: "leave"', { style: 'leave' }] as [string, Record<string, unknown>]] : [])];
    const checked = await checkedWays(tryWay, ways);
    throw new ToolError(`Developing ${groups.length} group(s) in turn into ${setLabel(s.project, index)} would ${style === 'leave' ? 'have them all leave' : 'land them all'} at count ${marks[0]}${outOfTurn.length ? ` (${outOfTurn.slice(0, 3).join(', ')}${outOfTurn.length > 3 ? '…' : ''} ${style === 'leave' ? 'leave before their turn: they travel farthest' : 'land after their turn: they travel farthest, or wait until no one still travelling will pass their spot'})` : ''}, so there is no build to see; nothing changed.${checked.text}`, waysData(checked.list));
  }
  const rows = groups.map((g, k) => ({ group: g.name, members: g.ids.length, travels: `${round(windows[k][0])}–${round(windows[k][1])}`, needs: round(needOf.get(g.name)!, 10) }));
  const span = `from count ${round(Math.min(...windows.map(w => w[1])))} to ${round(Math.max(...windows.map(w => w[1])))}`;
  const forcedTogether = oneCount ? ` Every group ${style === 'leave' ? 'leaves' : 'lands'} at count ${marks[0]}, so there is no build to see (forced).` : '';
  const turn = outOfTurn.length ? ` (${outOfTurn.length > 3 ? `${outOfTurn.length} of them` : outOfTurn.join(', ')} ${style === 'leave' ? 'leave before their turn' : `land after their turn${lateBy > 1e-6 ? `, at most ${round(lateBy)} count(s) late` : ''}`}${traded && by === 'member' ? '' : style === 'leave' ? ': they travel farthest' : ': they travel farthest, or wait until no one still travelling will pass their spot'})` : '';
  const text = by === 'member' && style !== 'leave' && style !== 'canon'
    ? `${groups.length} members land ${size > 1 ? `${size} at a time` : 'one by one'} in ${plan.slots} arrivals ${round(gap)} count(s) apart, ${span}, ${String(orderArg).replace(/-/g, ' ')}${turn}`
    : style === 'leave' ? `${by === 'member' ? `${groups.length} members leave ${size > 1 ? `${size} at a time` : 'one by one'} in ${plan.slots} departures` : `${groups.map(g => g.name).slice(0, 8).join(', ')}${groups.length > 8 ? '…' : ''} leave${size > 1 ? ` ${size} at a time` : ''}`} ${round(gap)} count(s) apart, from count ${round(Math.min(...windows.map(w => w[0])))} to ${round(Math.max(...windows.map(w => w[0])))}${by === 'member' ? `, ${String(orderArg).replace(/-/g, ' ')}` : ''}, and land together${turn}`
    : style === 'canon' ? `${groups.length} groups travel in canon, ${round(gap)} count(s) apart` : `${groups.slice(0, 8).map((g, k) => `${g.name} ${k === groups.length - 1 ? 'land' : 'in'} at ${round(windows[k][1])}`).join(', ')}${groups.length > 8 ? '…' : ''}${turn}`;
  // Who took whose dot: pairs trade (A↔B); in a ring each moves onto the dot of the next one named (A→B→C→A).
  const trades: string[] = [];
  if (traded) {
    const seen = new Set<string>(), h = traded.r.holder;
    for (const start of h.keys()) {
      if (seen.has(start) || h.get(start) === start) continue;
      const ring: string[] = []; for (let x = start; !seen.has(x); x = h.get(x)!) { seen.add(x); ring.push(x); }
      const chain = [...ring].reverse();
      trades.push(ring.length === 2 ? `${label(ring[0])}↔${label(ring[1])}` : [...chain, chain[0]].map(label).join('→'));
    }
  }
  const tradedCount = traded ? [...traded.r.holder].filter(([a, b]) => a !== b).length : 0;
  const tradeText = traded ? ` ${tradedCount} members traded dots within their section${by === 'member' ? ', each spot keeping its turn,' : ''} so nobody is walked through on the way in (${trades.slice(0, 6).join(', ')}${trades.length > 6 ? '…' : ''}${trades.some(x => x.includes('→')) ? '; A→B: A takes B’s dot' : ''}); with the dots as placed this build had ${traded.passes} lint close pass(es)${traded.danger !== developed.danger ? ` and ${traded.danger} danger(s)` : ''}. Each keeps the new dot’s drill to the end of the show.` : '';
  if (dry) return { ok: true, gap: round(gap), slots: plan.slots, text: `${marks.length} ${style === 'leave' ? 'departures' : 'arrivals'} ${marks.length === plan.slots ? `${round(gap)} count(s) apart` : `from count ${marks[0]} to ${marks[marks.length - 1]}`}, lint close passes ${was.passes} → ${now.passes}${traded ? `, ${tradedCount} members trade dots` : ''}` };
  // Sections or forms landing (or leaving) under 0.6 s apart read from the box as one ripple, not as landings: say so, with the
  // changes that space them out, each checked (before anything is written, so each is tried on the move as it was).
  let ripple: { secondsApart: number; tempo: number; readable: string[] } | undefined;
  if (tryWay && by !== 'member' && plan.slots >= 3) {
    const tempo = barAt(draft, setStartCount(draft, mi) + C / 2).tempo, apart = gap * 60 / tempo;
    if (apart < .6 - 1e-9) {
      const ways: [string, Record<string, unknown>][] = [], forms = new Set(movers.map(formName)).size, g = Math.ceil(.6 * tempo / 60 / beat - 1e-9) * beat;
      if (g <= gapMax + 1e-9) ways.push([`gap: ${round(g)}`, { gap: g }]);
      // Fewer arrivals, at the widest gap they allow.
      if (size === 1 && groups.length >= 4) ways.push([`size: 2${gapWanted !== undefined ? ' with no gap' : ''}`, { size: 2, gap: undefined }]);
      if (by === 'section' && forms > 1 && forms < groups.length) ways.push([`by: "form"${gapWanted !== undefined ? ' with no gap' : ''}`, { by: 'form', gap: undefined }]);
      const readable: string[] = [];
      for (const [label, alt] of ways) { const r = await tryWay(alt); if (r.ok && r.gap !== undefined && r.gap * 60 / tempo >= .6 - 1e-9) readable.push(`${label} (${r.text})`); }
      ripple = { secondsApart: round(apart), tempo: Math.round(tempo), readable };
    }
  }
  const rippleText = ripple ? ` At ${ripple.tempo} steps/min ${style === 'leave' ? 'departures' : 'arrivals'} ${round(gap)} count(s) apart come ${ripple.secondsApart} s apart: from the box the ${by === 'form' ? 'forms' : 'sections'} ${style === 'leave' ? 'setting off' : 'landing'} read as one ripple.${ripple.readable.length ? ` Half a second or more apart (each checked): ${ripple.readable.join('; ')}.` : ' No checked change spaces them half a second apart here; borrow counts from the move before (borrow) or give the move more counts.'}` : '';
  // sets: a set at each arrival so the development reads in the drill book (the move is split there, motion unchanged); at
  // most six, so a build of many small arrivals gets a set every few of them.
  let written: { name: string; at: number }[] = [];
  if (args.sets) {
    if (move.groupMotions?.length) throw new ToolError('sets: true splits the move, and this move has group movement; develop without sets, or remove the group movement first.');
    let breaks = [...new Set(windows.map(([, b]) => b).filter(t => t > 1e-6 && t < C - 1e-6).map(t => round(t, 1000)))].sort((a, b) => a - b);
    if (breaks.length > 6) { const every = Math.ceil(breaks.length / 6); breaks = breaks.filter((_, k) => (breaks.length - 1 - k) % every === every - 1 || k === breaks.length - 1).slice(-6); }
    // The cues timed in the move keep their counts in the show and go to the new set each now falls in.
    const taken = takeCues(draft, index, index);
    written = splitMove(draft, index, breaks, groups, windows, String(args.name ?? draft.sets[index].name ?? ''));
    retimed.push(...putCues(draft, index, index + written.length, taken));
  }
  const editLabel = `Develop ${groups.length} group(s) ${style === 'leave' ? 'leaving' : 'arriving'} in turn into ${setLabel(s.project, index)}`;
  const { project } = edit(s, editLabel, d => { d.sets = draft.sets; d.moves = draft.moves; d.choreography = draft.choreography; if (!d.choreography) delete d.choreography; if (written.length) renumber(d); });
  const dest = index + written.length;
  const lint = moveLintWarnings(s, project, dest).map(w => `${w.rule}: ${w.rationale}`);
  const images = args.image ? [await renderSetImage(project, dest, { paths: 'incoming', width: Number(args.imageWidth ?? 1100) })] : undefined;
  const later = written.length && dest + 1 < project.sets.length ? ` Later sets are renumbered: the old Set ${index + 2} is now Set ${dest + 2}.` : '';
  return {
    summary: `${style === 'grow' ? 'The picture grows' : 'Developed'} in ${setLabel(project, dest)}: ${text}${borrow ? ` (over ${C} counts: ${setLabel(project, mi)} now arrives ${borrow} count${borrow === 1 ? '' : 's'} earlier, ${arrivalBeat(project, mi)})` : ''}${gap < gapMax - 1e-6 && gapWanted !== undefined && gapWanted > gap ? ` (gap ${gapWanted} would push someone over the stride limit; used ${round(gap)})` : ''}${widest ? ` (gap ${round(gap)}, the widest that passes: at ${widest.gap}, the widest the strides allow, ${widest.worse})` : ''}. Lint close passes ${was.passes} → ${now.passes}${developed.danger || straight.danger ? `; dangers ${straight.danger} travelling together → ${developed.danger} developed` : ''}${apart !== together ? `; pairs passing inside their interval ${together} → ${apart}` : ''}.${tradeText}${written.length ? ` Wrote ${written.length} set(s) on the arrivals: ${written.map(w => `“${w.name}” at count ${round(w.at)}`).join(', ')}.${later}` : ''}${retimed.length ? ` ${retimed.length} cue(s) crossed a new set boundary and moved: ${retimed.slice(0, 3).join('; ')}${retimed.length > 3 ? '…' : ''}.` : ''}${lint.length ? ` Lint: ${lint.length} warning(s) in the move.` : ''}${forcedTogether}${rippleText}`,
    data: { style, by, size, gap: round(gap), gapMax: round(gapMax), ...(widest ? { widestPassing: true } : {}), ...(ripple ? { readsAsRipple: ripple } : {}), arrivals: plan.slots, groups: rows, ...(outOfTurn.length ? { outOfTurn } : {}), closePasses: { together, developed: apart, danger: developed.danger, lintBefore: was.passes, lintAfter: now.passes }, ...(traded ? { traded: trades } : {}), ...(written.length ? { sets: written } : {}), ...(retimed.length ? { cuesMoved: retimed } : {}), ...(lint.length ? { lint } : {}), incomingMove: moveReport(project, dest, ids, s) },
    images,
  };
}

/** The ways through a refusal, each tried first: the ones that pass with their numbers, the others with why not. */
async function checkedWays(tryWay: TryWay | undefined, ways: [string, Record<string, unknown>][]): Promise<{ text: string; list: CheckedWay[] }> {
  if (!tryWay || !ways.length) return { text: '', list: [] };
  const ok: string[] = [], no: string[] = [], list: CheckedWay[] = [];
  for (const [label, alt] of ways) { const r = await tryWay(alt); list.push(wayOf(alt, r.ok, r.ok ? r.text : gist(r.text))); if (r.ok) ok.push(`${label} (${r.text})`); else no.push(`${label} (${gist(r.text)})`); }
  return { text: `${ok.length ? ` Ways through (each checked): ${ok.join('; ')}.` : ' None of the usual ways through passes here.'}${no.length ? ` Checked and refused: ${no.join('; ')}.` : ''}`, list };
}
/** A way through as the arguments to change: `args` to add or replace, `omit` to leave out (an unset field). */
interface CheckedWay { args: Record<string, unknown>; omit?: string[]; passes: boolean; result: string }
const wayOf = (alt: Record<string, unknown>, passes: boolean, result: string): CheckedWay => {
  const omit = Object.keys(alt).filter(k => alt[k] === undefined);
  return { args: Object.fromEntries(Object.entries(alt).filter(([, v]) => v !== undefined)), ...(omit.length ? { omit } : {}), passes, result };
};
/** The ways through of a refusal as data: those that pass, then those checked and refused. */
const waysData = (list: CheckedWay[]) => list.length ? { waysThrough: list.filter(w => w.passes).map(({ passes: _p, ...w }) => w), refused: list.filter(w => !w.passes).map(({ passes: _p, ...w }) => w) } : undefined;

/** Why a development has no room a beat apart, and the ways through, each checked, with their numbers. */
async function noRoom(s: Sess, draft: Project, index: number, style: string, by: string, groups: Group[], needOf: Map<string, number>, tripOf: Map<string, number>, C: number, beat: number, short: Short, borrowed: number, forms: number, tryWay?: TryWay): Promise<{ text: string; list: CheckedWay[] }> {
  const mi = index - 1, K = groups.length, needs = groups.map(g => needOf.get(g.name)!), what = by === 'member' ? 'members' : by === 'form' ? 'forms' : 'sections';
  const slowest = [...groups].sort((a, b) => needOf.get(b.name)! - needOf.get(a.name)!).slice(0, 3);
  const beats = beat === 1 ? 'a count' : `a beat (${round(beat)} counts)`;
  const spread = short.slots > 1 ? `${short.slots} arrivals${short.size > 1 ? ` of ${short.size}` : ''} would come ${round(short.gapMax)} count(s) apart` : 'not even two arrivals fit';
  const head = `No room to develop ${K} ${what} in turn ${beats} apart into ${setLabel(s.project, index)}: the move has ${C} counts, the slowest need most of them at their step limit (${slowest.map(g => `${g.name} ${round(needOf.get(g.name)!, 10)} counts for ${round(tripOf.get(g.name)!, 10)} yd`).join(', ')}), and ${spread}.`;
  if (!tryWay) return { text: head, list: [] };
  // Each family of ways is tried in order; the first that passes is offered.
  type Way = { label: string; alt: Record<string, unknown>; why: string };
  const families: Way[][] = [];
  const fits = (counts: number, from = 1) => { for (let k = from; k < K; k++) if (widestGap(style, slotNeeds(style, needs, k), counts) >= beat - 1e-9) return k; return 0; };
  const size = short.size < K ? fits(C, short.size + 1) : 0;
  if (size) families.push(Array.from({ length: Math.max(0, Math.min(K - 1, size + 2) - size + 1) }, (_, j) => size + j).map(k => ({ label: `size: ${k}`, alt: { size: k }, why: `${k} ${what} land together, ${Math.ceil(K / k)} arrivals` })));
  if (by === 'section' && forms > 1 && forms < K) families.push([{ label: 'by: "form"', alt: { by: 'form' }, why: `${forms} larger groups` }]);
  // Counts from the move before: the set before then arrives early, which costs its downbeat unless a whole bar is taken.
  const prev = mi >= 1 ? draft.moves[mi - 1] : undefined, borrows: number[] = [];
  if (prev && !borrowed) {
    for (let n = 1; n <= prev.counts - 2; n++) {
      const k = by === 'member' ? fits(C + n) : widestGap(style, slotNeeds(style, needs, short.size), C + n) >= beat - 1e-9 ? short.size : 0;
      if (k && (by !== 'member' || Math.ceil(K / k) >= Math.min(4, K))) borrows.push(n);
    }
    const lands = (n: number) => `${setLabel(draft, mi)} then arrives ${n} count${n === 1 ? '' : 's'} earlier, ${arrivalBeat(draft, mi, n)}, marching its move in ${prev.counts - n}`;
    families.push(borrows.slice(0, 4).map(n => ({ label: `borrow: ${n}`, alt: { borrow: n }, why: lands(n) })));
  }
  if (style !== 'leave' && widestGap('leave', slotNeeds('leave', needs, short.size), C) >= beat - 1e-9) families.push([{ label: 'style: "leave"', alt: { style: 'leave' }, why: 'they peel off in turn and land together' }]);
  const g = Math.max(.25, Math.floor(short.gapMax * 4) / 4);
  families.push([{ label: `gap: ${g}`, alt: { gap: g }, why: 'lands them that far apart anyway: a ripple more than a build' }]);
  const ok: string[] = [], no: string[] = [], list: CheckedWay[] = [];
  let borrowed1 = 0;
  for (const fam of families) {
    let refused = '', first: CheckedWay | undefined;
    const hit = await (async () => { for (const w of fam) { const r = await tryWay(w.alt); if (r.ok) return { w, r }; if (!refused) { refused = `${w.label} (${gist(r.text)})`; first = wayOf(w.alt, false, gist(r.text)); } } return undefined; })();
    if (hit) { ok.push(`${hit.w.label} (${hit.w.why}; ${hit.r.text})`); list.push(wayOf(hit.w.alt, true, `${hit.w.why}; ${hit.r.text}`)); if ('borrow' in hit.w.alt) borrowed1 = Number(hit.w.alt.borrow); }
    else if (refused) { no.push(refused); list.push(first!); }
  }
  // A borrow that lands off the beat: the smallest that keeps the downbeat, if one passes.
  const downbeat = (n: number) => /downbeat/.test(arrivalBeat(draft, mi, n));
  if (prev && borrowed1 && downbeat(0) && !downbeat(borrowed1)) {
    for (const n of borrows.filter(n => n > borrowed1 && downbeat(n)).slice(0, 2)) {
      const r = await tryWay({ borrow: n });
      if (r.ok) { ok.push(`borrow: ${n} keeps the downbeat (${setLabel(draft, mi)} arrives ${arrivalBeat(draft, mi, n)}; ${r.text})`); list.push(wayOf({ borrow: n }, true, `keeps the downbeat (${setLabel(draft, mi)} arrives ${arrivalBeat(draft, mi, n)}); ${r.text}`)); break; }
    }
  }
  // A nearer picture: how much shorter the slowest trips must be for arrivals a beat apart, as asked (a design change, not tried).
  let nearer = '';
  if (style !== 'leave' && style !== 'canon' && (short.slots - 1) * beat <= C * 2 / 3 + 1e-9) {
    const sorted = [...groups].sort((a, b) => needOf.get(a.name)! - needOf.get(b.name)!);
    let yards = 0; const who: string[] = [];
    for (let j = 0; j < short.slots - 1; j++) {
      const chunk = sorted.slice(j * short.size, (j + 1) * short.size), allowed = C - (short.slots - 1 - j) * beat;
      for (const gr of chunk) { const need = needOf.get(gr.name)!; if (need > allowed + 1e-9) { yards = Math.max(yards, (need - allowed) * tripOf.get(gr.name)! / need); who.push(gr.name); } }
    }
    if (yards > 0) nearer = ` Or bring the picture nearer (not tried: it is a new picture): the slowest trips (${who.slice(0, 3).map(n => `${n} ${round(tripOf.get(n)!, 10)} yd`).join(', ')}) would each need to be about ${round(yards + .05, 10)} yd shorter.`;
  }
  return { text: `${head}${ok.length ? ` Ways through (each checked): ${ok.join('; ')}.` : ' None of the usual ways through passes here.'}${no.length ? ` Checked and refused: ${no.join('; ')}.` : ''}${nearer}`, list };
}

function splitMove(draft: Project, index: number, breaks: number[], groups: Group[], windows: [number, number][], base: string): { name: string; at: number }[] {
  if (!breaks.length) return [];
  const mi = index - 1, move = draft.moves[mi], C = move.counts, from = draft.sets[mi].positions, to = draft.sets[index].positions;
  const windowOf = new Map<string, [number, number]>(); groups.forEach((g, k) => g.ids.forEach(id => windowOf.set(id, windows[k])));
  const at = (id: string, t: number) => sampleMovement(from[id], to[id], move.paths[id], t, C, move.transition);
  const cuts = [0, ...breaks, C], out: { name: string; at: number }[] = [];
  // Props split their travel across the new sets in turn, as the app's own split does; facings are sampled at each cut.
  let before = draft.sets[mi], after = draft.sets[index], done = 0;
  const stagings = breaks.map(t => {
    if (!before.staging || !after.staging) return undefined;
    const f = t / C, { middle, arrival } = splitStaging(before, after, (f - done) / (1 - done));
    before = { ...before, staging: middle }; after = { ...after, staging: arrival }; done = f;
    return middle;
  });
  const start = setStartCount(draft, mi);
  const newSets = breaks.map((t, k) => {
    const arrived = groups.filter((_, j) => windows[j][1] <= t + 1e-3 && windows[j][1] > (k ? breaks[k - 1] : 0) + 1e-3).map(g => g.name);
    const who = `${arrived.slice(0, 3).join(', ')}${arrived.length > 3 ? '…' : ''} in`, name = base && !/^\d+$/.test(base) ? `${base} · ${who}` : who;
    out.push({ name, at: t });
    const facings = sampleProject(draft, start + t).facings;
    return { id: '', name, notes: `Staggered development: ${arrived.slice(0, 12).join(', ')}${arrived.length > 12 ? ` and ${arrived.length - 12} more` : ''} arrive.`, positions: Object.fromEntries(draft.performers.map(p => [p.id, at(p.id, t)])), ...(facings ? { facings } : {}), ...(stagings[k] ? { staging: stagings[k] } : {}) };
  });
  if (after.staging && stagings.some(Boolean)) draft.sets[index] = { ...draft.sets[index], staging: after.staging };
  const parts = cuts.slice(1).map((end, j) => {
    const a = cuts[j], len = end - a, paths: typeof move.paths = {};
    for (const [id, [s0, e0]] of windowOf) {
      const s1 = Math.max(s0, a), e1 = Math.min(e0, end);
      if (e1 - s1 <= 1e-9) continue;
      if (s1 - a > 1e-9 || end - e1 > 1e-9) paths[id] = windowPath(s1 - a, e1 - a, len);
    }
    return { counts: len, paths };
  });
  // Insert the sets and moves: the first part keeps the move's identity up to the first cut.
  // Ids one at a time, each unique against the sets so far.
  const taken: Project['sets'] = [...draft.sets];
  for (const ns of newSets) { ns.id = uniqueSetId({ ...draft, sets: taken } as Project); taken.push({ id: ns.id, name: ns.name, notes: '', positions: {} }); }
  draft.sets.splice(index, 0, ...newSets.map(({ id, name, notes, positions, ...rest }) => ({ id, name, notes, positions, ...rest })));
  const chain = [draft.sets[mi], ...newSets.map(ns => draft.sets.find(x => x.id === ns.id)!), draft.sets[index + newSets.length]];
  const moves = parts.map((part, j) => ({ ...(j === parts.length - 1 ? move : { id: `move-${chain[j + 1].id}`, tempo: move.tempo, transition: move.transition }), fromSetId: chain[j].id, toSetId: chain[j + 1].id, counts: round(part.counts, 1e6), paths: part.paths, ...(move.marchingDirections ? { marchingDirections: move.marchingDirections } : {}) }));
  delete (moves[moves.length - 1] as { groupMotions?: unknown }).groupMotions;
  draft.moves.splice(mi, 1, ...moves as typeof draft.moves);
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// Guard phrases

type Step = { cue: string; counts?: number; toss?: string; ripple?: string; spread?: number; color?: string; text?: string };
const GUARD_CUES = ['spin', 'toss', 'drop', 'flag-up', 'silk', 'kneel', 'lunge', 'lean', 'lean-back', 'contract', 'jump', 'turn', 'note'];
/** Moves that need the member standing still (equipment on the floor, the feet planted), and what a member who travels does instead. */
const FEET: Record<string, ScoreKind> = { kneel: 'contract', lunge: 'lean', jump: 'turn', drop: 'spin' };

type Laid = { step: Step; start: number; end: number };
/** A section's part in a set: the lead (a feature, or the section that carries the phrase), an answer (throws a bar earlier, so
 * tosses never coincide) or support (frames a feature: holds and body work, no toss over it). */
type Voice = 'lead' | 'answer' | 'support';
const TOSSES = ['single', 'double', 'triple', 'quad'] as const;
/** Seconds in the air a toss needs, release to catch. */
const AIR: Record<string, number> = { single: .7, double: 1.2, triple: 1.7, quad: 2.2 };
/**
 * A guard phrase composed to the music rather than laid out in one-bar cells. The move is cut into musical phrases of four
 * bars (a two-bar tag ends a six-bar move). The lead states its equipment in bar 1 with a body gesture on a beat across the
 * bar line, works it in bar 2 (a named move, or on a feature a drop with body work and a written pick-up over two bars when
 * the tempo allows), throws in bar 3 to catch on the downbeat of bar 4 (or on a wind hit inside the phrase) and lands bar 4
 * with an accent. An answer works in bar 1, throws in bar 2 to catch on the downbeat of bar 3 and holds through the lead's
 * throw; support frames: equipment held, body work while the feature throws, the accent on its catch. Every toss gets the
 * air time it needs at the tempo (a double that does not fit becomes a single). At the climax (and the show's last set)
 * the arrival is layered: the lead's biggest toss that fits, the others a size smaller, rippled.
 */
const WORK: Record<string, string[]> = {
  flag: ['flag swings across the body', 'figure-eights', 'fan pass overhead', 'flag spins low to the floor'],
  rifle: ['flat spins', 'spin to the shoulder', 'parade rest to present', 'one-hand spins'],
  sabre: ['flourish', 'salute', 'slices', 'blade spins'],
  other: ['equipment work', 'equipment work', 'equipment work', 'equipment work'],
};
interface PhraseInput {
  kind: 'flag' | 'rifle' | 'sabre' | 'other'; tempo: number; bar: number; beats: number[]; C: number; featured: boolean; voice: Voice; rank: number; climax: boolean; leadArrives: boolean; seed: number; style: string; size: number; hits: number[];
  /** In a build, the count the unit lands on: its catch there when that falls in the second half of a phrase. */
  land?: number;
  /** Whether the whole unit stands still over [a, b) (equipment on the floor needs it). */
  still?: (a: number, b: number) => boolean;
  /** At the climax, the biggest toss the others may throw: a size under the lead's arrival toss (below a single, none). */
  cap?: number;
}
function composePhrase(o: PhraseInput): Laid[] {
  const { kind, tempo, bar, beats, C, voice, seed, style, size, hits } = o;
  const slow = tempo < 90 || style === 'ballad', fast = tempo >= 140 || style === 'drive';
  const big = voice === 'lead' && (o.featured || style === 'feature' || style === 'impact'), climax = o.climax || style === 'impact';
  const flag = kind === 'flag', out: Laid[] = [], cps = tempo / 60;
  // Every boundary on a beat (the beat groups of 7/8 included).
  const snap = (t: number) => {
    if (t <= 0 || t >= C) return t;
    const b = Math.floor(t / bar + 1e-9), off = t - b * bar;
    let best = 0; for (const x of [...beats, bar]) if (Math.abs(x - off) < Math.abs(best - off) - 1e-9) best = x;
    return b * bar + best;
  };
  const snapDown = (t: number) => { if (t <= 0) return 0; const b = Math.floor(t / bar + 1e-9), off = t - b * bar; let best = 0; for (const x of beats) if (x <= off + 1e-9) best = Math.max(best, x); return b * bar + best; };
  const put = (step: Step, start: number, end: number) => { const a = round(Math.max(0, snap(start))), b = round(Math.min(C, snap(end))); if (b - a >= .99) out.push({ step, start: a, end: b }); };
  const bodies = ['lean', 'turn', 'contract', 'lean-back'], accents = big ? ['lunge', 'jump', 'kneel'] : ['lunge', 'contract', 'lean'];
  // A ripple spreads over about half a second (a count or two), so each toss keeps its air time.
  const spread = Math.min(2, bar / 2, Math.max(1, Math.round(cps) / 2));
  const rippleOf = (k: number, order?: string) => size >= 8 ? { ripple: order ?? ((seed + k) % 2 ? 'side1-to-side2' : 'center-out'), spread } : {};
  // A toss caught at `catchAt`, as big as wanted and as the air time at this tempo allows, released no sooner than
  // `earliest`; a window too short for even a single becomes a spin.
  const toss = (want: typeof TOSSES[number] | 'none', catchAt: number, earliest: number, ripple: { spread?: number }) => {
    const extra = ripple.spread ?? 0, room = catchAt - earliest, air = want === 'none' ? 0 : AIR[want] * cps;
    // Released on a beat, early enough for the air time wanted when there is room.
    const from = Math.max(snapDown(earliest + .001) >= earliest - 1e-9 ? snapDown(earliest + .001) : earliest, snapDown(catchAt - Math.max(Math.min(bar, room), air + extra)));
    const len = catchAt - from;
    let k = want === 'none' ? -1 : TOSSES.indexOf(want);
    while (k >= 0 && AIR[TOSSES[k]] * cps + extra > len + 1e-9) k--;
    if (k < 0) { if (len >= .99) out.push({ step: { cue: 'spin' }, start: round(from), end: round(catchAt) }); return; }
    out.push({ step: { cue: 'toss', toss: TOSSES[k], ...ripple }, start: round(from), end: round(catchAt) });
  };
  const lead = voice === 'lead', support = voice === 'support';
  // The arrival's toss at the climax: the biggest the lead can throw; the others a size under the lead's (none under a single).
  const under = (want: typeof TOSSES[number]): typeof TOSSES[number] | 'none' => lead || o.cap === undefined ? want : o.cap >= 0 ? TOSSES[o.cap] : 'none';
  const finalWant = () => lead ? (big || climax ? (fast ? 'triple' : 'quad') : 'double') : under(climax ? (big ? 'triple' : 'double') : 'single');
  const plen = C >= 4 * bar ? 4 * bar : Math.max(2 * bar, Math.min(C, 4 * bar));
  const starts: number[] = []; for (let t = 0; t < C - 1e-6; t += plen) starts.push(t);
  if (starts.length > 1 && C - starts[starts.length - 1] < 2 * bar) starts.pop();
  starts.forEach((P, k) => {
    const end = k + 1 < starts.length ? starts[k + 1] : C, L = end - P, last = k === starts.length - 1, s2 = seed + k;
    const body = bodies[s2 % bodies.length], accent = accents[s2 % accents.length], work = WORK[kind][(s2 + (lead ? 0 : 1)) % 4];
    const gesture = () => put({ cue: body }, P + bar / 2, P + bar + bar / 2);
    const arrival = last && (big || climax);
    if (L < 2 * bar) {
      if (arrival && !support) toss(finalWant(), end, P, rippleOf(k, 'center-out')); else put({ cue: lead ? 'spin' : accent }, P, end);
      return;
    }
    if (L < 4 * bar) {
      // A tag (the 2 of a 4+2): a new move with a body gesture, then the landing on the arrival.
      const tagWork = WORK[kind][(s2 + 2) % 4];
      put(support ? (flag ? { cue: 'flag-up' } : { cue: 'note', text: 'equipment held, framing the feature' }) : { cue: 'note', text: tagWork }, P, P + bar); gesture();
      if (arrival && (!support || climax)) toss(finalWant(), end, P + bar / 2, rippleOf(k, lead ? 'center-out' : 'side1-to-side2'));
      else { put(flag ? { cue: 'flag-up' } : { cue: 'spin' }, P + bar, end - Math.min(2, bar / 2)); put({ cue: accent }, end - Math.min(2, bar / 2), end); }
      return;
    }
    // The lead's catch: a wind hit in the second half of the phrase, else the downbeat of its last bar (the arrival when the
    // phrase lands the move on a feature or the climax). Everyone lands their accent on it.
    const own = o.land !== undefined && o.land >= P + 2 * bar - 1e-9 && o.land <= end - (last ? 0 : 1) + 1e-9 ? o.land : undefined;
    const hit = own ?? hits.filter(h => h >= P + 2 * bar && h <= end - (last ? 0 : 1)).pop();
    const catchAt = hit ?? (last && (arrival || o.leadArrives) ? C : P + 3 * bar);
    if (slow) {
      // Ballads: sustained flags and long lines; only the lead throws, a single (larger at the climax).
      put(flag ? { cue: 'flag-up' } : { cue: 'spin' }, P, P + 2 * bar); gesture();
      put({ cue: 'note', text: support ? 'equipment held, framing the feature' : work }, P + 2 * bar, catchAt - bar);
      if (lead || (arrival && climax)) toss(arrival ? (lead ? (climax ? 'double' : 'single') : under('single')) : 'single', catchAt, catchAt - bar - 1, last || big ? rippleOf(k) : {});
      else put({ cue: body === 'lean' ? 'contract' : 'lean' }, catchAt - bar, catchAt);
      if (catchAt < end - 1) put({ cue: last ? 'kneel' : 'lean-back' }, catchAt, end);
      return;
    }
    if (voice === 'answer') {
      // Answers throw ahead of the lead, a bar apart (the first in bar 2 to catch on the downbeat of bar 3, the next in bar 1),
      // so the tosses run in canon toward the lead's; then they hold through its throw and land the accent with it.
      const answerAt = Math.max(P + bar, P + 2 * bar - (o.rank - 1) * bar);
      put({ cue: 'note', text: work }, P, arrival && climax ? P + bar : answerAt - 1); gesture();
      if (arrival && climax) { put(flag ? { cue: 'flag-up' } : { cue: 'spin' }, P + bar, catchAt - 2 * bar); toss(finalWant(), catchAt, catchAt - 2 * bar, rippleOf(k, 'side1-to-side2')); return; }
      toss(fast ? 'single' : 'double', answerAt, answerAt - P >= 2 * bar ? P + bar : P, {});
      put(flag ? { cue: 'flag-up' } : { cue: 'spin' }, answerAt, catchAt);
      put({ cue: accent }, catchAt, Math.min(end, catchAt + Math.max(1, bar / 2)));
      if (catchAt + Math.max(1, bar / 2) < end - .5) put({ cue: 'spin' }, catchAt + Math.max(1, bar / 2), end);
      return;
    }
    if (support) {
      // Support frames the feature: equipment stated and held, body work while the feature throws, the accent on its catch.
      put(flag ? { cue: 'flag-up' } : { cue: 'spin' }, P, P + bar); gesture();
      put({ cue: 'note', text: work }, P + bar, P + 2 * bar);
      if (arrival && climax) toss(finalWant(), catchAt, P + 2 * bar, rippleOf(k, 'ends-in'));
      else { put({ cue: 'note', text: 'equipment held, framing the feature' }, P + 2 * bar, catchAt); put({ cue: s2 % 2 ? 'kneel' : 'contract' }, P + 2 * bar + bar / 2, catchAt); }
      if (catchAt < end - .5) put({ cue: accent }, catchAt, Math.min(end, catchAt + Math.max(1, bar / 2)));
      return;
    }
    put({ cue: 'spin' }, P, P + bar); gesture();
    // A feature puts the equipment down over two bars when the tempo gives it time (2.5 s at least, a pick-up of 0.8 s) and
    // it stands still to pick it up again: body work while it is down, then the pick-up; this phrase lands on the accent.
    const dropSec = 2 * bar / cps, pick = Math.max(1, Math.ceil(.8 * cps));
    if (big && !arrival && s2 % 2 === 0 && dropSec >= 2.5 && end - P >= 4 * bar && !hit && (o.still?.(P + bar, P + 3 * bar) ?? true)) {
      put({ cue: 'drop' }, P + bar, P + 3 * bar);
      put({ cue: accent === 'kneel' ? 'kneel' : 'jump' }, P + bar + Math.max(1, bar / 4), P + 3 * bar - pick);
      put({ cue: 'note', text: `pick up the ${kind === 'other' ? 'equipment' : kind}` }, P + 3 * bar - pick, P + 3 * bar);
      put({ cue: accent }, P + 3 * bar, Math.min(end, P + 3 * bar + Math.max(1, bar / 2)));
      if (P + 3 * bar + Math.max(1, bar / 2) < end - .5) put(flag ? { cue: 'flag-up' } : { cue: 'spin' }, P + 3 * bar + Math.max(1, bar / 2), end);
      return;
    }
    put({ cue: 'note', text: work }, P + bar, catchAt - 1);
    // A hit on the downbeat of bar 3 is thrown for in bar 2.
    toss(arrival ? finalWant() : big ? 'double' : 'single', catchAt, Math.min(P + 2 * bar - (arrival ? bar : 0), catchAt - bar), big || last ? rippleOf(k) : {});
    if (catchAt < end - .5) {
      put({ cue: accent }, catchAt, Math.min(end, catchAt + Math.max(1, bar / 2)));
      put(flag ? { cue: 'flag-up' } : { cue: 'spin' }, catchAt + Math.max(1, bar / 2), end);
    }
  });
  // A toss released early for its air time cuts the equipment work before it short (body cues may run under it).
  const held = (c: string) => c === 'note' || c === 'spin' || c === 'flag-up' || c === 'drop';
  for (const t of out.filter(x => x.step.cue === 'toss')) for (const x of out) if (x !== t && held(x.step.cue) && x.end > t.start + 1e-9 && x.start < t.end - 1e-9) x.end = x.start < t.start - 1e-9 ? t.start : x.start;
  return out.filter(x => x.end - x.start >= .99 || x.step.cue === 'toss').sort((x, y) => x.start - y.start || x.end - y.end);
}

/** Lays steps over a move: in order from count 0, repeating, with the arrival step (if marked) on the last counts. */
function layOut(steps: Step[], C: number): { step: Step; start: number; end: number }[] {
  const arrival = steps.find(x => x.text === 'arrival'), body = steps.filter(x => x !== arrival);
  const lastLen = arrival ? Math.min(arrival.counts ?? 4, C / 2) : 0, room = C - lastLen, out: { step: Step; start: number; end: number }[] = [];
  let t = 0, k = 0;
  while (body.length && t < room - 1.5 && k < 64) {
    // Each pass through the steps starts one step later, so a long move does not repeat itself exactly.
    const pass = Math.floor(k / body.length), st = body[(k + pass) % body.length], len = Math.min(st.counts ?? 4, room - t);
    if (len >= 1.5) out.push({ step: st, start: round(t), end: round(t + len) });
    t += len; k++;
  }
  if (arrival && lastLen >= 1.5) out.push({ step: { ...arrival, text: undefined }, start: round(C - lastLen), end: C });
  return out;
}

function guardPhrase(args: Record<string, unknown>, ctx: Context) {
  const s = sessionOf(ctx, args), project = s.project;
  const a = setIndex(project, args.set), b = args.through === undefined ? a : setIndex(project, args.through, 'through');
  if (b < a) throw new ToolError('through must be the same set or a later one.');
  const sets = Array.from({ length: b - a + 1 }, (_, k) => a + k).filter(i => i > 0);
  if (!sets.length) throw new ToolError('Set 1 has no incoming move; write phrases into later sets.');
  const guardSections = project.sections.filter(sec => sectionKind(sec) === 'guard').map(sec => sec.id);
  const chosen = args.members !== undefined ? members(s, args.members) : project.performers.filter(p => guardSections.includes(p.sectionId));
  if (!chosen.length) throw new ToolError('No guard to phrase: name members (for example "Flags") or add a guard section.');
  const bySection = new Map<string, Performer[]>(); for (const p of chosen) bySection.set(p.sectionId, [...(bySection.get(p.sectionId) ?? []), p]);
  const style = String(args.style ?? 'auto');
  if (!['auto', 'drive', 'ballad', 'impact', 'feature'].includes(style)) throw new ToolError('style must be auto, drive, ballad, impact or feature.');
  const given = args.phrase as Step[] | undefined;
  if (given) for (const st of given) {
    if (!GUARD_CUES.includes(st.cue)) throw new ToolError(`phrase cue ${st.cue} is not guard work; use ${GUARD_CUES.join(', ')}.`);
    if (st.ripple !== undefined && !(RIPPLE_ORDERS as readonly string[]).includes(st.ripple)) throw new ToolError(`phrase ripple must be one of ${RIPPLE_ORDERS.join(', ')}.`);
  }
  const winds = project.performers.filter(p => { const k = sectionKind(project.sections.find(x => x.id === p.sectionId)!); return (k === 'brass' || k === 'woodwind') && !s.fixed.has(p.id); }).map(p => p.id);
  const battery = project.performers.filter(p => sectionKind(project.sections.find(x => x.id === p.sectionId)!) === 'battery' && !s.fixed.has(p.id)).map(p => p.id);
  const bodyIds = winds.length >= 4 ? winds : battery;
  const written: { set: number; section: string; voice: Voice; cues: string[] }[] = [], skipped: string[] = [], around: string[] = [];
  const travelNotes: { set: number; unit: string; cue: string; instead: string; members: string; counts: string }[] = [];
  const soloNotes: { set: number; unit: string; soloists: string; counts: string; holds: 'soloist' | 'section' }[] = [];
  const layered: { set: number; lead: string; toss: string; others: string }[] = [];
  const landingNotes: { set: number; unit: string; at: number; how: 'catch' | 'accent' }[] = [];
  const solo = (id: string) => /solo/i.test(s.roles[id] ?? '');
  const labelOf = (ids: readonly string[]) => labelRanges(project, [...ids]);
  const climaxAt = args.climax === undefined ? -1 : setIndex(project, args.climax, 'climax');
  edit(s, `Guard phrases in ${sets.length === 1 ? setLabel(project, sets[0]) : `Sets ${sets[0] + 1}–${sets[sets.length - 1] + 1}`}`, draft => {
    for (const index of sets) {
      const move = draft.moves[index - 1], C = move.counts, mid = setStartCount(draft, index - 1) + C / 2, { bar, tempo, beats } = barAt(draft, mid);
      let score = readScore(draft).filter(c => c.set === index);
      const chor = draft.choreography ?? [];
      // A section split across placed forms that play different parts (half the flags featured in front, half framing)
      // is phrased form by form; otherwise as one section.
      const units: { sec: string; people: Performer[]; form?: string }[] = [];
      for (const [sec, people] of bySection) {
        const own = new Set(people.map(p => p.id)), forms = guardForms(draft.sets[index], own);
        const roles = forms.map(f => bodyIds.length >= 4 ? guardRole(draft.sets[index].positions, f, bodyIds, draft.field.width / 2) : 'other');
        const covered = new Set(forms.flat()), rest = people.filter(p => !covered.has(p.id));
        // Members in no placed form (moved by a transform, say) are phrased together as the rest of the section.
        const parts = rest.length >= 4 ? [...forms, rest.map(p => p.id)] : forms.map(f => [...f]), partRoles = rest.length >= 4 ? [...roles, 'other'] : roles;
        // A few strays join the first part that is not featured.
        const host = partRoles.findIndex(r => r !== 'feature');
        if (rest.length && rest.length < 4 && host >= 0) parts[host].push(...rest.map(p => p.id));
        if (parts.length > 1 && partRoles.includes('feature') && new Set(partRoles).size > 1 && (rest.length >= 4 || !rest.length || host >= 0)) parts.forEach((f, k) => {
          const name = k < forms.length ? (draft.sets[index].liveFormations ?? []).find(lf => lf.members.some(m => m.performerId === f[0]))?.name.replace(/\s+\d+$/, '') : 'the rest';
          units.push({ sec, people: people.filter(p => f.includes(p.id)), form: name });
        });
        else units.push({ sec, people });
      }
      // Each unit's part: a featured unit leads and the units framing it support (no toss over the feature); with no feature
      // (or all featured) the flags, else the largest unit, lead and the others answer a bar earlier, so tosses never coincide.
      const axis = draft.field.width / 2;
      const info = units.map((u, n) => {
        const ids = u.people.map(p => p.id), name = `${draft.sections.find(x => x.id === u.sec)?.name ?? u.sec}${u.form ? ` (${u.form})` : ''}`;
        const flags = incompatibleFlagPerformers(draft, ids).length === 0;
        const kind: PhraseInput['kind'] = flags ? 'flag' : /rifle/i.test(name) ? 'rifle' : /sabre|saber/i.test(name) ? 'sabre' : 'other';
        return { ...u, n, ids, name, flags, kind, featured: bodyIds.length >= 4 && guardRole(draft.sets[index].positions, ids, bodyIds, axis) === 'feature' };
      });
      const feats = info.filter(u => u.featured), framed = feats.length > 0 && feats.length < info.length;
      const leader = info.length ? (framed ? feats : info).reduce((b, u) => (u.flags && !b.flags) || (u.flags === b.flags && u.ids.length > b.ids.length) ? u : b) : undefined;
      let answers = 0;
      const voiceOf = new Map(info.map(u => [u.n, (u === leader ? 'lead' : framed && !u.featured ? 'support' : 'answer') as Voice]));
      const rankOf = new Map(info.map(u => [u.n, voiceOf.get(u.n) === 'answer' ? ++answers : 0]));
      const climax = index === draft.sets.length - 1 || index === climaxAt;
      // Work already written stays: a unit is phrased around it (the busy members sit those cues out), and left alone only
      // when most of it is already written.
      const busy = new Map<string, [number, number][]>();
      const mark = (id: string, a: number, b: number) => busy.set(id, [...(busy.get(id) ?? []), [a, b]]);
      for (const c of score) if (c.end - c.start > 1e-6) for (const id of c.performers) mark(id, c.start, c.end);
      for (const c of chor) if (c.moveId === move.id) for (const id of c.performerIds) mark(id, c.start, c.end);
      const coverage = (ids: string[]) => ids.reduce((acc, id) => { const iv = [...(busy.get(id) ?? [])].sort((x, y) => x[0] - y[0]); let t = 0, sum = 0; for (const [a0, b0] of iv) { const st = Math.max(a0, t); if (b0 > st) { sum += b0 - st; t = b0; } } return acc + Math.min(1, sum / C); }, 0) / Math.max(1, ids.length);
      // Equipment on the floor and moves that need the feet go only to members standing still over their counts.
      const still = stillness(draft, index, info.flatMap(u => u.ids));
      // A guard build: a unit that lands together (three quarters of it on one count before the arrival) catches there.
      const landed = buildLandings(draft, index, info.flatMap(u => u.ids), bar);
      const landOf = (ids: string[]) => {
        if (!landed) return undefined;
        const n = new Map<number, number>(); for (const id of ids) { const t = landed.get(id) ?? 0; if (t > 1e-9) n.set(t, (n.get(t) ?? 0) + 1); }
        const top = [...n].sort((x, y) => y[1] - x[1] || y[0] - x[0])[0];
        return top && top[1] >= .75 * ids.length && top[0] <= C - 1 + 1e-9 ? top[0] : undefined;
      };
      const compose = (u: typeof info[number], cap?: number) => composePhrase({ kind: u.kind, tempo, bar, beats, C, featured: u.featured, voice: voiceOf.get(u.n)!, rank: rankOf.get(u.n)!, climax, leadArrives: !!leader && (leader.featured || climax || style === 'feature' || style === 'impact'), seed: index + u.n, style, size: u.ids.length,
        // Wind hits in this move: where a horns-up lands (wind_phrase lifts the horns into each hit; swings and slides are not hits).
        hits: [...new Set(score.filter(c => c.kind === 'horns-up' && !c.performers.some(id => u.ids.includes(id))).map(c => round(c.end)))].sort((x, y) => x - y),
        still: (x, y) => u.ids.every(id => still(id, x, y)), cap, land: landOf(u.ids) });
      // At the climax the others throw a size under the lead's arrival toss, as composed (or as written, when the lead's is kept).
      let cap: number | undefined;
      if ((climax || style === 'impact') && leader && !given) {
        const kept = leader.ids.some(id => busy.has(id)) && !args.replace && coverage(leader.ids) >= .5;
        const tosses = kept ? score.filter(c => c.kind === 'toss' && c.performers.some(id => leader.ids.includes(id))).map(c => ({ toss: String(c.toss ?? 'single'), end: c.end }))
          : compose(leader).filter(l => l.step.cue === 'toss').map(l => ({ toss: String(l.step.toss ?? 'single'), end: l.end }));
        const top = tosses.sort((x, y) => y.end - x.end)[0], k = top ? TOSSES.indexOf(top.toss as typeof TOSSES[number]) : -1;
        if (k >= 0 && info.length > 1) { cap = k - 1; layered.push({ set: index + 1, lead: leader.name, toss: TOSSES[k], others: cap >= 0 ? TOSSES[cap] : 'none' }); }
      }
      for (const u of info) {
        const { ids, name, flags } = u, voice = voiceOf.get(u.n)!;
        const has = ids.some(id => busy.has(id));
        if (has && !args.replace && coverage(ids) >= .5) { skipped.push(`${setLabel(draft, index)} ${name}`); continue; }
        // A soloist of the section never tosses on the section's counts: the soloist holds through the section's tosses, and
        // the section holds while a toss written for the soloist is in the air. The soloist's own solo stays, even on replace.
        const soloists = new Set(project.performers.filter(p => p.sectionId === u.sec && solo(p.id)).map(p => p.id));
        const solo1 = (who: string[]) => who.length > 0 && who.every(id => soloists.has(id));
        if (has && args.replace) {
          score = score.flatMap(c => { if (solo1(c.performers)) return [c]; const rest = c.performers.filter(id => !ids.includes(id)); return rest.length ? [{ ...c, performers: rest }] : []; });
          draft.choreography = (draft.choreography ?? []).flatMap(c => c.moveId !== move.id || solo1(c.performerIds) ? [c] : (() => { const rest = c.performerIds.filter(id => !ids.includes(id)); return rest.length ? [{ ...c, performerIds: rest }] : []; })());
          if (!draft.choreography.length) delete draft.choreography;
          for (const id of ids) busy.delete(id);
          for (const c of score) if (solo1(c.performers) && c.end - c.start > 1e-6) for (const id of c.performers) if (ids.includes(id)) mark(id, c.start, c.end);
          for (const c of draft.choreography ?? []) if (c.moveId === move.id && solo1(c.performerIds)) for (const id of c.performerIds) if (ids.includes(id)) mark(id, c.start, c.end);
        }
        if (has && !args.replace) around.push(`${setLabel(draft, index)} ${name}`);
        const laid = given ? layOut(given.map(x => ({ ...x })), C) : compose(u, voice === 'lead' ? undefined : cap), cues: string[] = [];
        const at = given ? undefined : landOf(ids);
        if (at !== undefined) { const caught = laid.some(l => l.step.cue === 'toss' && Math.abs(l.end - at) < 1e-6); if (caught || laid.some(l => Math.abs(l.start - at) < 1e-6)) landingNotes.push({ set: index + 1, unit: name, at, how: caught ? 'catch' : 'accent' }); }
        const soloAir = score.filter(c => c.kind === 'toss' && solo1(c.performers)).map(c => [c.start, c.end, c.performers] as const);
        // Members who already have work over a cue's counts sit that cue out; a cue most of the unit would sit out is dropped.
        const free = (a0: number, b0: number) => ids.filter(id => !(busy.get(id) ?? []).some(([x, y]) => x < b0 - 1e-6 && y > a0 + 1e-6));
        const write = (cue: string, who: string[], step: Step, start: number, end: number, text?: string) => {
          if (cue === 'flag-up') {
            if (end - start < 2 * CHOREOGRAPHY_LIMITS.transitionMin) return;
            const used = new Set((draft.choreography ?? []).map(c => c.id)); let n = used.size + 1; while (used.has(`cue-${n}`)) n++;
            const entry: ChoreographyCue = { id: `cue-${n}`, moveId: move.id, fromSetId: move.fromSetId, toSetId: move.toSetId, performerIds: who, start, end, transition: Math.max(CHOREOGRAPHY_LIMITS.transitionMin, Math.min(1, (end - start) / 2)), preset: 'flag-up' };
            draft.choreography = [...(draft.choreography ?? []), entry]; cues.push(`${start}–${end} flag-up`); return;
          }
          const entry: ScoreCue = { set: index, start, end: cue === 'silk' ? start : end, kind: cue as ScoreKind, performers: who };
          if (cue === 'toss') entry.toss = step.toss ?? 'single';
          if (cue === 'silk') { if (!step.color) return; entry.color = step.color; }
          if (cue === 'note') entry.text = String(text ?? step.text ?? 'work').slice(0, 80);
          if (step.ripple && cue === step.cue && who.length > 1 && cue !== 'silk') {
            const spread = Math.min(step.spread ?? Math.min(2, (end - start) / 2), (end - start) - 1);
            if (spread > 0) { entry.ripple = round(spread / (who.length - 1), 10000); entry.order = step.ripple as ScoreCue['order']; }
          }
          score.push(entry); cues.push(cueText(entry));
        };
        for (const { step, start, end } of laid) {
          let cue: string = step.cue, text: string | undefined;
          if ((cue === 'flag-up' || cue === 'silk') && !flags) cue = cue === 'flag-up' ? 'spin' : '';
          if (!cue) continue;
          let who = free(start, cue === 'silk' ? start + .01 : end);
          if (who.length < Math.max(1, Math.ceil(ids.length / 2))) continue;
          const also: [string, string[], string?][] = [];
          if (cue === 'toss' && who.some(id => !soloists.has(id))) {
            const over = soloAir.find(([a0, b0]) => a0 < end - 1e-6 && b0 > start + 1e-6);
            if (over) {
              cue = flags && end - start >= 2 * CHOREOGRAPHY_LIMITS.transitionMin ? 'flag-up' : 'note'; text = 'equipment held while the soloist tosses';
              soloNotes.push({ set: index + 1, unit: name, soloists: labelOf(over[2]), counts: `${start}–${end}`, holds: 'section' });
            } else if (who.some(id => soloists.has(id))) {
              const solos = who.filter(id => soloists.has(id)); who = who.filter(id => !soloists.has(id));
              also.push(['note', solos, 'holds while the section tosses']);
              soloNotes.push({ set: index + 1, unit: name, soloists: labelOf(solos), counts: `${start}–${end}`, holds: 'soloist' });
            }
          }
          const instead = FEET[cue];
          if (instead) {
            const go = who.filter(id => !still(id, start, end));
            if (go.length) {
              const stay = who.filter(id => !go.includes(id)), most = stay.length >= Math.max(1, Math.ceil(ids.length / 2));
              if (most) { who = stay; also.push([instead, go]); } else cue = instead;
              travelNotes.push({ set: index + 1, unit: name, cue: step.cue, instead, members: most ? labelOf(go) : 'most of them', counts: `${start}–${end}` });
            }
          }
          write(cue, who, step, start, end, text);
          for (const [c2, w2, t2] of also) write(c2, w2, step, start, end, t2);
        }
        if (cues.length) written.push({ set: index + 1, section: name, voice, cues });
      }
      draft.sets[index].notes = notesWith(draft, index, score);
    }
  });
  if (!written.length) return { summary: `No phrase written: ${skipped.length ? `every section already has most of its work in ${skipped.length === 1 ? 'that set' : 'those sets'} (replace: true rewrites it)` : 'nothing to write'}.`, data: { written, skipped } };
  const setsDone = [...new Set(written.map(w => w.set))], short = (w: typeof written[number]) => `${w.section} in Set ${w.set}: ${w.cues.map(c => c.replace(/^[\d.]+(–[\d.]+)? /, '')).join(', ')}`;
  // Who leads where: the sets with a feature, then the first few others.
  const parts = setsDone.map(n => { const ws = written.filter(w => w.set === n), lead = ws.find(w => w.voice === 'lead'), sup = ws.filter(w => w.voice === 'support'), ans = ws.filter(w => w.voice === 'answer'); return { n, sup: sup.length, text: lead ? `Set ${n}: ${lead.section} lead${sup.length ? `, ${sup.map(w => w.section).join(' and ')} frame it without tossing over it` : ''}${ans.length ? `, ${ans.map(w => w.section).join(' and ')} answer a bar earlier` : ''}` : '' }; }).filter(x => x.text);
  const roles = [...parts.filter(x => x.sup), ...parts.filter(x => !x.sup)].slice(0, 2).map(x => x.text).join('; ');
  const more = (n: number) => n > 3 ? ` and ${n - 3} more` : '';
  const feet = travelNotes.length ? ` Moves that need the feet only where members stand still: ${travelNotes.slice(0, 3).map(t => `Set ${t.set} ${t.unit} ${t.counts}, ${t.members === 'most of them' ? 'the section travels' : `${t.members} travel${/[,-]/.test(t.members) ? '' : 's'}`}: ${t.instead} instead of ${t.cue}`).join('; ')}${more(travelNotes.length)}.` : '';
  const solos = soloNotes.length ? ` Soloists never toss with their section: ${soloNotes.slice(0, 3).map(n => n.holds === 'soloist' ? `${n.soloists} holds while the ${n.unit} toss (Set ${n.set}, ${n.counts})` : `the ${n.unit} hold while ${n.soloists} tosses (Set ${n.set}, ${n.counts})`).join('; ')}${more(soloNotes.length)}.` : '';
  const lands = landingNotes.length ? ` In the build${new Set(landingNotes.map(l => l.set)).size > 1 ? 's' : ''} each section lands its phrase on its own landing: ${landingNotes.slice(0, 4).map(l => `the ${l.unit} ${l.how === 'catch' ? 'catch' : 'accent'} on ${l.at} (Set ${l.set})`).join(', ')}${landingNotes.length > 4 ? ` and ${landingNotes.length - 4} more` : ''}.` : '';
  const peak = layered.length ? ` At the climax ${layered.map(l => `(Set ${l.set}) the ${l.lead} throw a ${l.toss} and the others ${l.others === 'none' ? 'spin under it' : `a ${l.others}`}`).join('; ')}.` : '';
  return { summary: `Wrote ${written.length} guard phrase(s) in ${setsDone.length === 1 ? `Set ${setsDone[0]}` : `Sets ${setsDone[0]}–${setsDone[setsDone.length - 1]}`}${roles ? ` (${roles})` : ''}, for example ${written.slice(0, 2).map(short).join('; ')} (every cue with its counts in written[] and visual_score).${lands}${peak}${feet}${solos}${around.length ? ` Phrased around work already written in ${around.length} section-set(s): those members sit out the cues it overlaps.` : ''}${skipped.length ? ` Left ${skipped.length} section-set(s) whose work was mostly written already (replace: true rewrites them).` : ''}`,
    data: { written, skipped, ...(around.length ? { around } : {}), ...(layered.length ? { climax: layered } : {}), ...(landingNotes.length ? { landings: landingNotes } : {}), ...(travelNotes.length ? { travelling: travelNotes } : {}), ...(soloNotes.length ? { soloists: soloNotes } : {}) } };
}

const placementsS = { type: 'array', items: { type: 'object' }, description: 'Optional: place the new picture first, exactly as form_place placements.' };
export const phraseTools: Tool<Context>[] = [
  {
    name: 'staggered_development', title: 'Staggered development',
    description: 'Develops a picture over a phrase, as drill writers stage a build: the sections (or forms, or single members) reach the new picture in turn instead of all at once. Give placements to place the picture first (as form_place), or develop the move into a set already placed. style: "arrive" (everyone leaves together and the groups land in turn, default), "leave" (the groups peel off in turn and land together), "canon" (equal travel, staggered), "grow" (the form builds member by member, from its centre out unless order says otherwise). by: section (default), form or member. order: clear (default for sections and forms: the order that passes fewest people), nearest-first, farthest-first, front-to-back, back-to-front, side1-to-side2, side2-to-side1, center-out, outside-in, or a list of group names. Arrivals come a whole number of beats apart, as wide as every group’s stride limit allows, or when that is worse the widest whole-beat gap that passes (data.widestPassing; gap asks for fewer); single members land in small groups (size), and a group that cannot make its turn lands later than it (long trips land last). Members of a section trade dots when that keeps the ones landing first from being walked through by the ones still travelling: each spot keeps its turn, facing and slot in its form, and who fills it changes (winds and guard only, never role holders, pinned members, or anyone holding or on a drawn path in the move out; kept only if the move out gets no worse; reassign: false keeps every dot). When there is no room a beat apart, or the development would make the move worse, it says why and lists the ways through it has tried and that pass (size, by form, borrow with the beat the set before then lands on, style "leave", a smaller gap), the ones it tried that fail, and how much nearer a picture would need to be (also as error.details: waysThrough and refused, each with args to change, omit and the result). It keeps a development only if it adds no danger and no lint close pass or step-size warning; passing inside the interval is reported. borrow takes counts from the move before (checked the same way there; the summary names the beat that set now lands on). sets: true writes a set at each arrival (at most six), so the development reads in the drill book; cues timed in the moves keep their counts in the show (a cue crossing a new boundary moves whole into one move, and is reported). Reports each group’s window, the passes travelling together and developed, and the move’s lint.',
    inputSchema: S.obj({ session, set: { type: ['integer', 'string'], description: 'Destination set of the move to develop.' }, placements: placementsS, members: { description: 'Who develops (default: the placed members, or everyone who moves).' }, style: S.enum(['arrive', 'leave', 'canon', 'grow']), by: S.enum(['section', 'form', 'member']), order: { description: 'Order of the groups: a keyword or a list of group names.' }, size: S.int('Groups (or members) that land together in each arrival: default 1 for sections and forms, and for members the fewest that leaves a beat between arrivals.', { minimum: 1 }), gap: S.num('Counts between successive arrivals (or departures); default as wide as strides allow, in whole beats, else the widest that passes. A gap under a beat is a ripple, written only when asked. Sections or forms under 0.6 s apart read from the box as one ripple: the summary says so and checks gap, size and by changes that space them out (data.readsAsRipple).'), sets: S.bool('Write a set at each arrival.'), borrow: S.int('Counts to take from the move before: the set before arrives that much earlier and the development starts sooner (the show keeps its length).', { minimum: 1 }), force: S.bool('Develop even when it adds close passes or dangers against everyone travelling together (refused otherwise).'), reassign: S.bool('Let members of a section trade dots so the build lands cleanly (default true; false keeps every dot).'), name: S.str('Base name for the arrival sets.'), image: S.bool(), imageWidth: S.int() }, ['session', 'set']),
    run: async (args, ctx) => develop(args, ctx) as Promise<{ summary: string; data: Record<string, unknown> }>,
  },
  {
    name: 'guard_phrase', title: 'Guard phrases',
    description: 'Writes the guard’s work as phrases over the counts of each move: equipment (spin, toss flat to quad, drop, flag-up, silk changes) and body work (lunge, lean, lean-back, contract, kneel, jump, turn), rippled where a ripple reads. For each guard section (or the members given) in a set or a range of sets (set to through). phrase gives the steps in order, [{cue: "spin", counts: 4}, {cue: "toss", toss: "double", counts: 4, ripple: "center-out"}, {cue: "silk", color: "gold"}], laid from count 0 and repeated to the end of the move. Without phrase it composes four-bar phrases to the music (a two-bar tag ends a six-bar move; cues start on the beats, the beat groups of 7/8 included): bar 1 states the equipment with a body gesture, bar 2 works it with a named move, bar 3 throws to catch on the downbeat of bar 4 or on a wind hit, bar 4 lands with an accent. Sections play parts: a featured section leads and the sections framing it support (equipment held and body work while it throws, the accent on its catch, no toss over it); with no feature the flags lead and the others answer, throwing a bar earlier so tosses never coincide. Every toss gets the air time it needs at the tempo (a double too short becomes a single), a feature may put its equipment down over two bars when the tempo allows, ballads throw only from the lead, and at the climax (climax, or the show’s last set) the arrival is layered: the lead’s biggest toss that fits, the others a size under the lead’s (a spin under a single), rippled (data.climax). Moves that need the feet (kneel, lunge, jump) and equipment on the floor go only to members standing still over their counts; a member who travels contracts, leans, turns or spins instead (data.travelling). A soloist (cast_roles) never tosses with its section: it holds through the section’s tosses, the section holds while the soloist’s own toss is up, and replace keeps the solo (data.soloists). In a guard build (sections landing in turn) a section that lands together catches, or lands its accent, on its own landing when that falls in the second half of a phrase (data.landings). style drive, ballad, impact or feature leans it. Work already written stays: the members it involves sit out the cues it overlaps, and a section-set is left alone only when most of it is written (replace: true rewrites).',
    inputSchema: S.obj({ session, set: { type: ['integer', 'string'], description: 'First destination set.' }, through: { type: ['integer', 'string'], description: 'Last destination set (default: set).' }, members: { description: 'Guard performers (default: every guard section, each phrased on its own).' }, phrase: { type: 'array', items: { type: 'object', properties: { cue: { type: 'string', enum: GUARD_CUES }, counts: { type: 'number' }, toss: { type: 'string', enum: ['flat', 'single', 'double', 'triple', 'quad'] }, ripple: { type: 'string', enum: [...RIPPLE_ORDERS] }, spread: { type: 'number' }, color: { type: 'string' }, text: { type: 'string' } }, required: ['cue'] }, description: 'Steps in order, repeated over the move.' }, style: S.enum(['auto', 'drive', 'ballad', 'impact', 'feature']), climax: { type: ['integer', 'string'], description: 'The set that carries the climax: its arrival gets layered tosses (the show’s last set always does).' }, replace: S.bool('Rewrite work already written for these sections in these sets.') }, ['session', 'set']),
    run: (args, ctx) => guardPhrase(args, ctx),
  },
];
