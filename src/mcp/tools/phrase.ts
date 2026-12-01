// Phrase-level writing: a picture that develops section by section over a phrase, and guard work written as phrases.
import { sampleProject, setStartCount } from '../../domain';
import { splitStaging } from '../../staging';
import { sampleMovement } from '../../movementPaths';
import { resolveAnalysisRules } from '../../analysis/rules';
import { windowPath } from '../../authoring/paths';
import { centroid, dist } from '../../authoring/geometry';
import { CHOREOGRAPHY_LIMITS, incompatibleFlagPerformers } from '../../choreography';
import { compileScore, scoreSpanAt } from '../../score';
import { tempoAt } from '../../tempo';
import { S } from '../schema';
import { ToolError, type Tool } from '../server';
import { edit, members, sessionOf, type Context } from '../context';
import { setIndex, setLabel } from '../resolve';
import { judged, stepLimitFor } from '../strides';
import { moversOf, tally, timedTrack, type Mover } from '../transit';
import { sectionKind } from '../cast';
import { RIPPLE_ORDERS, cueText, notesWith, readScore, type ScoreCue, type ScoreKind } from '../visualScore';
import { applyPlans, moveLintCount, moveReport, planPlacements } from './forms';
import { guardForms, guardRole, moveLintWarnings } from './lint';
import { renumber, uniqueSetId } from './project';
import { renderSetImage } from './render';
import type { ChoreographyCue, Performer, Point, Project } from '../../types';

const session = S.str('Session ID.');
const round = (n: number, k = 100) => Math.round(n * k) / k;
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / Math.max(1, v.length);

/** Counts per bar and per marching step at a count (4/4: 4 and 1; 6/8: 6 and 3; 7/8 2+2+3: 7 and about 2.3). */
function barAt(project: Project, count: number): { bar: number; step: number; tempo: number } {
  let bar = 4, step = 1;
  try {
    const meter = scoreSpanAt(compileScore(project), count).meter;
    bar = meter.denominator === 16 ? meter.numerator / 2 : meter.numerator;
    if ((meter.denominator === 8 || meter.denominator === 16) && meter.numerator > 3) step = bar / meter.grouping.length;
  } catch { /* no score: 4/4 */ }
  return { bar, step, tempo: tempoAt(project, count) };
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

/** Windows [start, end] for K groups in a move of C counts, as wide apart as every group's stride need allows. */
function windowsFor(style: string, needs: number[], C: number, gapWanted: number | undefined, grid: number): { windows: [number, number][]; gap: number; gapMax: number } {
  const K = needs.length;
  if (K < 2) return { windows: needs.map(() => [0, C] as [number, number]), gap: 0, gapMax: 0 };
  let gapMax = Infinity;
  for (let k = 0; k < K; k++) {
    if (style === 'leave' && k > 0) gapMax = Math.min(gapMax, (C - needs[k]) / k);
    if ((style === 'arrive' || style === 'grow') && k < K - 1) gapMax = Math.min(gapMax, (C - needs[k]) / (K - 1 - k));
  }
  if (style === 'canon') gapMax = (C - Math.max(...needs)) / (K - 1);
  // Arrivals spread over at most two thirds of the move, so the last groups still travel.
  gapMax = Math.max(0, Math.min(gapMax, C * 2 / 3 / (K - 1)));
  let gap = gapWanted !== undefined ? Math.min(gapWanted, gapMax) : gapMax;
  if (gap >= grid) gap = Math.floor(gap / grid + 1e-9) * grid; else gap = Math.floor(gap * 4) / 4;
  const windows = needs.map((_, k): [number, number] => {
    if (style === 'leave') return [k * gap, C];
    if (style === 'canon') { const L = C - (K - 1) * gap; return [k * gap, k * gap + L]; }
    return [0, C - (K - 1 - k) * gap];
  });
  return { windows, gap, gapMax };
}

async function develop(args: Record<string, unknown>, ctx: Context) {
  const s = sessionOf(ctx, args), index = setIndex(s.project, args.set);
  if (index === 0) throw new ToolError('Set 1 is the opening picture; develop the move into a later set.');
  const mi = index - 1;
  const plans = args.placements ? planPlacements(s, index, args.placements as Record<string, unknown>[]) : undefined;
  const draft = structuredClone(s.project);
  if (plans) applyPlans(draft, index, plans, false);
  // borrow: the set before arrives that many counts earlier, so the development has them too (the show keeps its length).
  const borrow = args.borrow === undefined ? 0 : Number(args.borrow);
  if (borrow) {
    if (!(Number.isInteger(borrow) && borrow > 0)) throw new ToolError('borrow is a whole number of counts to take from the move before.');
    if (mi < 1) throw new ToolError(`borrow takes counts from the move into ${setLabel(s.project, mi)}, and Set 1 has no move into it.`);
    const prev = draft.moves[mi - 1], cur = draft.moves[mi];
    if (prev.counts - borrow < 2) throw new ToolError(`The move into ${setLabel(s.project, mi)} has ${prev.counts} counts; it can lend at most ${Math.max(0, prev.counts - 2)}.`);
    if (prev.groupMotions?.length || cur.groupMotions?.length) throw new ToolError('borrow changes the counts of two moves, and one of them has group movement; develop without borrowing, or remove the group movement first.');
    const cued = readScore(draft).filter(c => c.set === mi || c.set === index).length + (draft.choreography ?? []).filter(c => c.moveId === prev.id || c.moveId === cur.id).length;
    if (cued) throw new ToolError(`borrow changes when the moves into ${setLabel(s.project, mi)} and ${setLabel(s.project, index)} start and end, and they already have ${cued} visual cue(s) timed in them: develop first and write the cues after.`);
    // The move before must still be marchable in fewer counts.
    const jprev = judged(s, mi - 1, draft), was = draft.sets[mi - 1].positions, at = draft.sets[mi].positions, shorter = prev.counts - borrow;
    const over = draft.performers.filter(p => !s.fixed.has(p.id) && was[p.id] && at[p.id] && dist(was[p.id], at[p.id]) / shorter > (stepLimitFor(s, draft, mi - 1, p, was[p.id], at[p.id]) ?? resolveAnalysisRules(jprev, mi - 1, p).maximumStride) + 1e-9);
    if (over.length) throw new ToolError(`Taking ${borrow} counts from the move into ${setLabel(s.project, mi)} would put ${over.length} performer(s) over their step limit there (${over.slice(0, 6).map(p => p.label).join(', ')}): borrow fewer counts.`);
    const rescale = (m: typeof prev, k: number) => { for (const path of Object.values(m.paths)) for (const seg of path.segments) { seg.startCount = round(seg.startCount * k, 1e6); seg.endCount = round(seg.endCount * k, 1e6); } };
    rescale(prev, shorter / prev.counts); rescale(cur, (cur.counts + borrow) / cur.counts);
    prev.counts = shorter; cur.counts += borrow;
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
  const orderArg = args.order ?? (style === 'grow' || by === 'member' ? 'center-out' : 'clear');
  if (orderArg !== 'clear') groups = orderGroups(groups, to, from, orderArg);
  // How long each group needs to travel within its stride limit at this move's tempo.
  const jp = judged(s, mi, draft), person = new Map(draft.performers.map(p => [p.id, p]));
  const limit = (id: string) => stepLimitFor(s, draft, mi, person.get(id)!, from[id], to[id]) ?? resolveAnalysisRules(jp, mi, person.get(id)!).maximumStride;
  // Counts each group needs at its stride limit (timing written here never goes over it: analysis_run flags any step that does).
  const needs = groups.map(g => Math.max(...g.ids.map(id => dist(from[id], to[id]) / limit(id))));
  const tooLong = groups.filter((_, k) => needs[k] > C + 1e-6);
  if (tooLong.length) throw new ToolError(`${tooLong.map(g => g.name).slice(0, 6).join(', ')} cannot reach the new picture in ${C} counts even moving the whole time (they need about ${Math.ceil(Math.max(...needs))}). Give the move more counts or bring the picture closer (form_place fit).`);
  const { step } = barAt(draft, setStartCount(draft, mi) + C / 2);
  const grid = by === 'member' ? .25 : Math.max(1, step);
  const ids = new Set(movers.map(p => p.id)), others: Mover[] = moversOf(jp, index, ids);
  const spacing = (id: string) => resolveAnalysisRules(jp, mi, person.get(id)!).minimumSpacing;
  const developedBy = (gs: Group[], ws: [number, number][]) => { const w = new Map<string, [number, number]>(); gs.forEach((g, k) => g.ids.forEach(id => w.set(id, ws[k]))); return tally(movers.map(p => { const [a, b] = w.get(p.id)!; return { id: p.id, spacing: spacing(p.id), track: timedTrack(from[p.id], to[p.id], C, a, b) }; }), others); };
  if (orderArg === 'clear') {
    // The order that passes fewest people: every order for a few groups, else swaps from the nearest-first order.
    const needOf = new Map(groups.map((g, k) => [g.name, needs[k]]));
    const tryOrder = (gs: Group[]) => { const ns = gs.map(g => needOf.get(g.name)!), w = windowsFor(style, ns, C, args.gap === undefined ? undefined : Number(args.gap), grid); return { gs, score: w.gap < .25 ? Infinity : (t => 3 * t.danger + t.close)(developedBy(gs, w.windows)) }; };
    const start = orderGroups(groups, to, from, 'nearest-first');
    let best = tryOrder(start);
    const perms = (list: Group[]): Group[][] => list.length <= 1 ? [list] : list.flatMap((x, i) => perms([...list.slice(0, i), ...list.slice(i + 1)]).map(r => [x, ...r]));
    if (groups.length <= 6) for (const gs of perms(start)) { const t = tryOrder(gs); if (t.score < best.score) best = t; }
    else for (let round2 = 0; round2 < 3; round2++) for (let i = 0; i + 1 < best.gs.length; i++) { const gs = [...best.gs]; [gs[i], gs[i + 1]] = [gs[i + 1], gs[i]]; const t = tryOrder(gs); if (t.score < best.score) best = t; }
    groups = best.gs;
    needs.splice(0, needs.length, ...groups.map(g => needOf.get(g.name)!));
  }
  const { windows, gap, gapMax } = windowsFor(style, needs, C, args.gap === undefined ? undefined : Number(args.gap), grid);
  if (gap < .25) throw new ToolError(`No room to develop in turn: the slowest groups need nearly the whole move (${round(Math.max(...needs), 10)} of ${C} counts). Give the move more counts (borrow: N takes them from the move before, which then arrives N counts earlier), develop fewer groups (by: "section" or "form"), or bring the picture closer.`);
  // Close passes with everyone travelling straight, and as developed.
  const straight = tally(movers.map(p => ({ id: p.id, spacing: spacing(p.id), track: timedTrack(from[p.id], to[p.id], C, 0, C) })), others);
  const windowOf = new Map<string, [number, number]>(); groups.forEach((g, k) => g.ids.forEach(id => windowOf.set(id, windows[k])));
  const developed = tally(movers.map(p => { const [a, b] = windowOf.get(p.id)!; return { id: p.id, spacing: spacing(p.id), track: timedTrack(from[p.id], to[p.id], C, a, b) }; }), others);
  const was = moveLintCount(s, draft, index);
  for (const p of movers) { const [a, b] = windowOf.get(p.id)!; if (a > 1e-9 || b < C - 1e-9) move.paths[p.id] = windowPath(a, b, C); else delete move.paths[p.id]; }
  // A development is kept only if it adds no dangers or close passes against everyone travelling together, by the plan's
  // count and by the lint on the move as written (force writes it anyway).
  const now = moveLintCount(s, draft, index), together = straight.danger + straight.close, apart = developed.danger + developed.close;
  if (!args.force && (developed.danger > straight.danger || apart > together || now.passes > was.passes || now.steps > was.steps)) {
    throw new ToolError(`Developing ${groups.length} group(s) in turn into ${setLabel(s.project, index)} would make the move worse than everyone travelling together (close passes ${together} → ${apart}${developed.danger || straight.danger ? `, danger ${straight.danger} → ${developed.danger}` : ''}; lint close passes ${was.passes} → ${now.passes}${now.steps > was.steps ? `, step-size warnings for ${was.steps} → ${now.steps} performer(s)` : ''}); nothing changed. ${orderArg !== 'clear' ? 'Try order: "clear" (the order that passes fewest people), ' : 'Try '}by: "form" or fewer groups, a smaller gap, or a picture whose sections do not cross on the way; force: true develops anyway.`);
  }
  // sets: a set at each arrival so the development reads in the drill book (the move is split there, motion unchanged).
  let written: { name: string; at: number }[] = [];
  if (args.sets) {
    if (move.groupMotions?.length) throw new ToolError('sets: true splits the move, and this move has group movement; develop without sets, or remove the group movement first.');
    const cues = readScore(draft).filter(c => c.set === index).length + (draft.choreography ?? []).filter(c => c.moveId === move.id).length;
    if (cues) throw new ToolError(`sets: true splits the move, and the move into ${setLabel(s.project, index)} already has ${cues} visual cue(s) timed in it: develop first and write the cues after, or develop without sets.`);
    const breaks = [...new Set(windows.map(([, b]) => b).filter(t => t > 1e-6 && t < C - 1e-6).map(t => round(t, 1000)))].sort((a, b) => a - b);
    written = splitMove(draft, index, breaks, groups, windows, String(args.name ?? draft.sets[index].name ?? ''));
  }
  const label = `Develop ${groups.length} group(s) ${style === 'leave' ? 'leaving' : 'arriving'} in turn into ${setLabel(s.project, index)}`;
  const { project } = edit(s, label, d => { d.sets = draft.sets; d.moves = draft.moves; if (written.length) renumber(d); });
  const dest = index + written.length;
  const lint = moveLintWarnings(s, project, dest).map(w => `${w.rule}: ${w.rationale}`);
  const rows = groups.map((g, k) => ({ group: g.name, members: g.ids.length, travels: `${round(windows[k][0])}–${round(windows[k][1])}`, needs: round(needs[k], 10) }));
  const span = `from count ${round(Math.min(...windows.map(w => w[1])))} to ${round(Math.max(...windows.map(w => w[1])))}`;
  const text = by === 'member' && style !== 'leave' && style !== 'canon' ? `${groups.length} members land one by one ${span}, ${String(orderArg).replace(/-/g, ' ')}` : style === 'leave' ? `${groups.map(g => g.name).slice(0, 8).join(', ')}${groups.length > 8 ? '…' : ''} leave ${round(gap)} count(s) apart and land together` : style === 'canon' ? `${groups.length} groups travel in canon, ${round(gap)} count(s) apart` : `${groups.slice(0, 8).map((g, k) => `${g.name} ${k === groups.length - 1 ? 'land' : 'in'} at ${round(windows[k][1])}`).join(', ')}${groups.length > 8 ? '…' : ''}`;
  const images = args.image ? [await renderSetImage(project, dest, { paths: 'incoming', width: Number(args.imageWidth ?? 1100) })] : undefined;
  return {
    summary: `${style === 'grow' ? 'The picture grows' : 'Developed'} in ${setLabel(project, dest)}: ${text}${borrow ? ` (over ${C} counts: ${setLabel(project, mi)} now arrives ${borrow} counts earlier)` : ''}${gap < gapMax - 1e-6 && args.gap !== undefined && Number(args.gap) > gap ? ` (gap ${args.gap} would push someone over the stride limit; used ${round(gap)})` : ''}. Close passes ${straight.danger + straight.close} travelling together → ${developed.danger + developed.close} developed${developed.danger ? ` (${developed.danger} danger)` : ''}.${written.length ? ` Wrote ${written.length} set(s) on the arrivals: ${written.map(w => `“${w.name}” at count ${round(w.at)}`).join(', ')}.` : ''}${lint.length ? ` Lint: ${lint.length} warning(s) in the move.` : ''}`,
    data: { style, by, gap: round(gap), gapMax: round(gapMax), groups: rows, closePasses: { together: straight.danger + straight.close, developed: developed.danger + developed.close, danger: developed.danger }, ...(written.length ? { sets: written } : {}), ...(lint.length ? { lint } : {}), incomingMove: moveReport(project, dest, ids, s) },
    images,
  };
}

/** Splits the move into `index` at the given counts, keeping every developing member's motion exactly (windows re-based per part). */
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
    const arrived = groups.filter((_, j) => Math.abs(windows[j][1] - t) < 1e-3).map(g => g.name);
    const who = `${arrived.slice(0, 3).join(', ')}${arrived.length > 3 ? '…' : ''} in`, name = base && !/^\d+$/.test(base) ? `${base} · ${who}` : who;
    out.push({ name, at: t });
    const facings = sampleProject(draft, start + t).facings;
    return { id: '', name, notes: `Staggered development: ${arrived.join(', ')} arrive.`, positions: Object.fromEntries(draft.performers.map(p => [p.id, at(p.id, t)])), ...(facings ? { facings } : {}), ...(stagings[k] ? { staging: stagings[k] } : {}) };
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

type Laid = { step: Step; start: number; end: number };
/**
 * A guard phrase composed to the music rather than laid out in one-bar cells. The move is cut into musical phrases of four
 * bars (two when short). Each phrase states its equipment in bar 1 with a body gesture across the bar line, works it in
 * bar 2 (a named move, or on a feature a drop with body work while the equipment is down and a written pick-up), throws in
 * bar 3 to catch on the downbeat of bar 4 (or on a wind hit inside the phrase), and lands bar 4 with an accent. Ballads
 * sustain flag work and throw singles. The arrival is the biggest moment: a rippled double or triple for a feature, flags
 * up and a lunge for a frame.
 */
const WORK: Record<string, string[]> = {
  flag: ['flag swings across the body', 'figure-eights', 'fan pass overhead', 'flag spins low to the floor'],
  rifle: ['flat spins', 'spin to the shoulder', 'parade rest to present', 'one-hand spins'],
  sabre: ['flourish', 'salute', 'slices', 'blade spins'],
  other: ['equipment work', 'equipment work', 'equipment work', 'equipment work'],
};
function composePhrase(kind: 'flag' | 'rifle' | 'sabre' | 'other', tempo: number, bar: number, C: number, featured: boolean, seed: number, style: string, size: number, hits: number[]): Laid[] {
  const slow = tempo < 90 || style === 'ballad', fast = tempo >= 140 || style === 'drive', big = featured || style === 'feature' || style === 'impact';
  const flag = kind === 'flag', out: Laid[] = [];
  const put = (step: Step, start: number, end: number) => { const a = round(Math.max(0, start)), b = round(Math.min(C, end)); if (b - a >= .99) out.push({ step, start: a, end: b }); };
  const bodies = ['lean', 'turn', 'contract', 'lean-back'], accents = big ? ['lunge', 'jump', 'kneel'] : ['lunge', 'contract', 'lean'];
  const rippleOf = (k: number) => size >= 8 ? { ripple: (seed + k) % 2 ? 'side1-to-side2' : 'center-out', spread: Math.min(2, bar / 2) } : {};
  const plen = C >= 4 * bar ? 4 * bar : Math.max(2 * bar, Math.min(C, 4 * bar));
  const starts: number[] = []; for (let t = 0; t < C - 1e-6; t += plen) starts.push(t);
  if (starts.length > 1 && C - starts[starts.length - 1] < 2 * bar) starts.pop();
  starts.forEach((P, k) => {
    const end = k + 1 < starts.length ? starts[k + 1] : C, L = end - P, last = k === starts.length - 1, s2 = seed + k;
    const body = bodies[s2 % bodies.length], accent = accents[s2 % accents.length], work = WORK[kind][s2 % 4];
    const gesture = () => put({ cue: body }, P + bar / 2, P + bar + bar / 2);
    if (L < 2 * bar) { put({ cue: last && big ? 'toss' : 'spin', ...(last && big ? { toss: 'double', ...rippleOf(k) } : {}) }, P, end); return; }
    if (L < 4 * bar) {
      // A short phrase: state the equipment, then throw (a feature) or show the flags (a frame) to the end.
      put({ cue: 'spin' }, P, P + bar); gesture();
      if (big) put({ cue: 'toss', toss: last ? 'double' : 'single', ...rippleOf(k) }, P + bar, end);
      else { put(flag ? { cue: 'flag-up' } : { cue: 'note', text: work }, P + bar, end); put({ cue: accent }, end - Math.min(2, bar / 2), end); }
      return;
    }
    // The catch: a wind hit in the second half of the phrase, else the downbeat of its last bar (the arrival on the last).
    const hit = hits.filter(h => h >= P + 2 * bar && h <= end - (last ? 0 : 1)).pop();
    const catchAt = hit ?? (last && big ? C : P + 3 * bar), tossLen = Math.min(bar, catchAt - P - 2 * bar + bar);
    if (slow) {
      put(flag ? { cue: 'flag-up' } : { cue: 'spin' }, P, P + 2 * bar); gesture();
      put({ cue: 'note', text: work }, P + 2 * bar, catchAt - tossLen);
      put({ cue: 'toss', toss: last && big ? 'double' : 'single', ...(last || big ? rippleOf(k) : {}) }, catchAt - tossLen, catchAt);
      if (catchAt < end - 1) put({ cue: last ? 'kneel' : 'lean-back' }, catchAt, end);
      return;
    }
    put({ cue: 'spin' }, P, P + bar); gesture();
    if (big && L >= 4 * bar && s2 % 2 === 0 && catchAt - tossLen >= P + 2 * bar) {
      // The feature puts the equipment down for a bar: body work while it is down, then the pick-up.
      put({ cue: 'drop' }, P + bar, P + 2 * bar);
      put({ cue: accent === 'kneel' ? 'kneel' : 'jump' }, P + bar + .5, P + 2 * bar - 1);
      put({ cue: 'note', text: `pick up the ${kind === 'other' ? 'equipment' : kind}` }, P + 2 * bar - 1, P + 2 * bar);
    } else put({ cue: 'note', text: work }, P + bar, catchAt - tossLen);
    put({ cue: 'toss', toss: big ? (last ? (fast ? 'double' : 'triple') : 'double') : 'single', ...(big || last ? rippleOf(k) : {}) }, catchAt - tossLen, catchAt);
    if (catchAt < end - .5) {
      put({ cue: accent }, catchAt, Math.min(end, catchAt + Math.max(1, bar / 2)));
      put(flag ? { cue: 'flag-up' } : { cue: 'spin' }, catchAt + Math.max(1, bar / 2), end);
    }
  });
  return out.sort((x, y) => x.start - y.start || x.end - y.end);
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
  const written: { set: number; section: string; cues: string[] }[] = [], skipped: string[] = [];
  edit(s, `Guard phrases in ${sets.length === 1 ? setLabel(project, sets[0]) : `Sets ${sets[0] + 1}–${sets[sets.length - 1] + 1}`}`, draft => {
    for (const index of sets) {
      const move = draft.moves[index - 1], C = move.counts, mid = setStartCount(draft, index - 1) + C / 2, { bar, tempo } = barAt(draft, mid);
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
      for (const { sec, people, form } of units) {
        const ids = people.map(p => p.id), name = `${draft.sections.find(x => x.id === sec)?.name ?? sec}${form ? ` (${form})` : ''}`;
        const has = score.some(c => c.performers.some(id => ids.includes(id))) || chor.some(c => c.moveId === move.id && c.performerIds.some(id => ids.includes(id)));
        if (has && !args.replace) { skipped.push(`${setLabel(draft, index)} ${name}`); continue; }
        if (has) {
          score = score.flatMap(c => { const rest = c.performers.filter(id => !ids.includes(id)); return rest.length ? [{ ...c, performers: rest }] : []; });
          draft.choreography = (draft.choreography ?? []).flatMap(c => c.moveId !== move.id ? [c] : (() => { const rest = c.performerIds.filter(id => !ids.includes(id)); return rest.length ? [{ ...c, performerIds: rest }] : []; })());
          if (!draft.choreography.length) delete draft.choreography;
        }
        const flags = incompatibleFlagPerformers(draft, ids).length === 0;
        const kind = flags ? 'flag' : /rifle/i.test(name) ? 'rifle' : /sabre|saber/i.test(name) ? 'sabre' : 'other';
        const featured = bodyIds.length >= 4 && guardRole(draft.sets[index].positions, ids, bodyIds, draft.field.width / 2) === 'feature';
        // Wind hits in this move: where a horns-up or horn swing lands.
        const hits = [...new Set(score.filter(c => (c.kind === 'horns-up' || c.kind === 'horn-swing') && !c.performers.some(id => ids.includes(id))).map(c => round(c.end)))].sort((x, y) => x - y);
        const laid = given ? layOut(given.map(x => ({ ...x })), C) : composePhrase(kind, tempo, bar, C, featured, index + units.findIndex(u => u.people === people), style, ids.length, hits), cues: string[] = [];
        for (const { step, start, end } of laid) {
          let cue = step.cue;
          if ((cue === 'flag-up' || cue === 'silk') && !flags) cue = cue === 'flag-up' ? 'spin' : '';
          if (!cue) continue;
          if (cue === 'flag-up') {
            if (end - start < 2 * CHOREOGRAPHY_LIMITS.transitionMin) continue;
            const used = new Set((draft.choreography ?? []).map(c => c.id)); let n = used.size + 1; while (used.has(`cue-${n}`)) n++;
            const entry: ChoreographyCue = { id: `cue-${n}`, moveId: move.id, fromSetId: move.fromSetId, toSetId: move.toSetId, performerIds: ids, start, end, transition: Math.max(CHOREOGRAPHY_LIMITS.transitionMin, Math.min(1, (end - start) / 2)), preset: 'flag-up' };
            draft.choreography = [...(draft.choreography ?? []), entry]; cues.push(`${start}–${end} flag-up`); continue;
          }
          const entry: ScoreCue = { set: index, start, end: cue === 'silk' ? start : end, kind: cue as ScoreKind, performers: ids };
          if (cue === 'toss') entry.toss = step.toss ?? 'single';
          if (cue === 'silk') { if (!step.color) continue; entry.color = step.color; }
          if (cue === 'note') entry.text = String(step.text ?? 'work').slice(0, 80);
          if (step.ripple && ids.length > 1 && cue !== 'silk') {
            const spread = Math.min(step.spread ?? Math.min(2, (end - start) / 2), (end - start) - 1);
            if (spread > 0) { entry.ripple = round(spread / (ids.length - 1), 10000); entry.order = step.ripple as ScoreCue['order']; }
          }
          score.push(entry); cues.push(cueText(entry));
        }
        if (cues.length) written.push({ set: index + 1, section: name, cues });
      }
      draft.sets[index].notes = notesWith(draft, index, score);
    }
  });
  if (!written.length) return { summary: `No phrase written: ${skipped.length ? `every section already has work in ${skipped.length === 1 ? 'that set' : 'those sets'} (replace: true rewrites it)` : 'nothing to write'}.`, data: { written, skipped } };
  const setsDone = [...new Set(written.map(w => w.set))], short = (w: typeof written[number]) => `${w.section} in Set ${w.set}: ${w.cues.map(c => c.replace(/^[\d.]+(–[\d.]+)? /, '')).join(', ')}`;
  return { summary: `Wrote ${written.length} guard phrase(s) in ${setsDone.length === 1 ? `Set ${setsDone[0]}` : `Sets ${setsDone[0]}–${setsDone[setsDone.length - 1]}`}, for example ${written.slice(0, 2).map(short).join('; ')} (every cue with its counts in written[] and visual_score).${skipped.length ? ` Left ${skipped.length} section-set(s) that already had work (replace: true rewrites them).` : ''}`, data: { written, skipped } };
}

const placementsS = { type: 'array', items: { type: 'object' }, description: 'Optional: place the new picture first, exactly as form_place placements.' };
export const phraseTools: Tool<Context>[] = [
  {
    name: 'staggered_development', title: 'Staggered development',
    description: 'Develops a picture over a phrase, as drill writers stage a build: the sections (or forms, or single members) reach the new picture in turn instead of all at once. Give placements to place the picture first (as form_place), or develop the move into a set already placed. style: "arrive" (everyone leaves together and the groups land in turn, default), "leave" (the groups peel off in turn and land together), "canon" (equal travel, staggered), "grow" (the form builds member by member, from its centre out unless order says otherwise). by: section (default), form or member. order: clear (default for sections and forms: the order that passes fewest people), nearest-first, farthest-first, front-to-back, back-to-front, side1-to-side2, side2-to-side1, center-out, outside-in, or a list of group names. The counts between arrivals are as wide as every group’s stride limit allows (gap asks for fewer). sets: true writes a set at each arrival, so the development reads in the drill book and on the dot sheets. Reports each group’s window, the close passes travelling together and developed, and the move’s lint.',
    inputSchema: S.obj({ session, set: { type: ['integer', 'string'], description: 'Destination set of the move to develop.' }, placements: placementsS, members: { description: 'Who develops (default: the placed members, or everyone who moves).' }, style: S.enum(['arrive', 'leave', 'canon', 'grow']), by: S.enum(['section', 'form', 'member']), order: { description: 'Order of the groups: a keyword or a list of group names.' }, gap: S.num('Counts between successive arrivals (or departures); default as wide as strides allow.'), sets: S.bool('Write a set at each arrival.'), borrow: S.int('Counts to take from the move before: the set before arrives that much earlier and the development starts sooner (the show keeps its length).', { minimum: 1 }), force: S.bool('Develop even when it adds close passes or dangers against everyone travelling together (refused otherwise).'), name: S.str('Base name for the arrival sets.'), image: S.bool(), imageWidth: S.int() }, ['session', 'set']),
    run: (args, ctx) => develop(args, ctx),
  },
  {
    name: 'guard_phrase', title: 'Guard phrases',
    description: 'Writes the guard’s work as phrases over the counts of each move: equipment (spin, toss flat to quad, drop, flag-up, silk changes) and body work (lunge, lean, lean-back, contract, kneel, jump, turn), rippled where a ripple reads. For each guard section (or the members given) in a set or a range of sets (set to through). phrase gives the steps in order, [{cue: "spin", counts: 4}, {cue: "toss", toss: "double", counts: 4, ripple: "center-out"}, {cue: "silk", color: "gold"}], laid from count 0 and repeated to the end of the move. Without phrase the tool writes one that suits each move: its tempo and bar length, the equipment, and whether the section is featured in the set it lands in (a feature lands on a big toss rippled from the centre; a frame on flags up or a spin), turned a step every set so neighbours differ; style drive, ballad, impact or feature leans it. Section-sets that already carry work are left alone unless replace: true, so a range fills every set.',
    inputSchema: S.obj({ session, set: { type: ['integer', 'string'], description: 'First destination set.' }, through: { type: ['integer', 'string'], description: 'Last destination set (default: set).' }, members: { description: 'Guard performers (default: every guard section, each phrased on its own).' }, phrase: { type: 'array', items: { type: 'object', properties: { cue: { type: 'string', enum: GUARD_CUES }, counts: { type: 'number' }, toss: { type: 'string', enum: ['flat', 'single', 'double', 'triple', 'quad'] }, ripple: { type: 'string', enum: [...RIPPLE_ORDERS] }, spread: { type: 'number' }, color: { type: 'string' }, text: { type: 'string' } }, required: ['cue'] }, description: 'Steps in order, repeated over the move.' }, style: S.enum(['auto', 'drive', 'ballad', 'impact', 'feature']), replace: S.bool('Rewrite work already written for these sections in these sets.') }, ['session', 'set']),
    run: (args, ctx) => guardPhrase(args, ctx),
  },
];
