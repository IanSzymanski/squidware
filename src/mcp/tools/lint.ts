// Drill style lint: valid drill that is hard to perform or reads poorly. Profiles are editable JSON data.
import fs from 'node:fs';
import path from 'node:path';
import { setStartCount } from '../../domain';
import { tempoAt } from '../../tempo';
import { coordinateReferences } from '../../coordinates';
import { isCustomSurface } from '../../surfaces';
import { generateFormation } from '../../formationGeometry';
import { bezierFormationPoints } from '../../bezierFormations';
import { centroid, dist, dist2 } from '../../authoring/geometry';
import { effectiveMove } from '../../groupMotion';
import { S } from '../schema';
import { ToolError, type Tool } from '../server';
import { sectionKind, type SectionKind } from '../cast';
export { PROFILES, limitFor, type LintProfile };
import { labels, measureOf, members, sessionOf, type Context } from '../context';
import { setIndex, steps } from '../resolve';
import { moveConflicts, moveFrames, strideText, trackStats, pulseAt } from '../metrics';
import { judgedDirection, moveTempo, moveTempos } from '../strides';
import { PROFILES, limitFor, type LintProfile } from '../profiles';
import type { Session } from '../session';
import type { Performer, Project } from '../../types';

export interface LintWarning { rule: string; severity: 'info' | 'warning'; set: number; performers: string[]; rationale: string; data?: Record<string, unknown> }

const kindOf = (project: Project, s: Session, p: Performer): SectionKind => s.fixed.has(p.id) ? 'pit' : sectionKind(project.sections.find(x => x.id === p.sectionId)!);
/** Single-linkage clusters of points: indices grouped when chained within `gap`. */
function clusters(points: { x: number; y: number }[], gap: number): number[][] {
  const parent = points.map((_, i) => i), find = (i: number): number => parent[i] === i ? i : (parent[i] = find(parent[i]));
  for (let i = 0; i < points.length; i++) for (let j = i + 1; j < points.length; j++) if (dist(points[i], points[j]) <= gap) parent[find(i)] = find(j);
  const groups = new Map<number, number[]>();
  points.forEach((_, i) => { const r = find(i); groups.set(r, [...(groups.get(r) ?? []), i]); });
  return [...groups.values()].sort((a, b) => b.length - a.length);
}

/** Whether a performer travels in a move (dots apart, or a path that leaves and returns). */
function travels(p: Project, m: number, id: string): boolean {
  const a = p.sets[m].positions[id], b = p.sets[m + 1].positions[id];
  if (dist(a, b) > .5) return true;
  const path = effectiveMove(p, m)?.paths[id];
  return !!path?.segments.some(seg => seg.kind === 'cubic' || (seg.kind === 'line' && !!seg.to && dist(seg.to, a) > .5));
}
/** Positions with translation and size removed: two pictures that differ only by a move or a resize compare equal. */
function normalized(points: { x: number; y: number }[]) {
  const c = centroid(points), centered = points.map(q => ({ x: q.x - c.x, y: q.y - c.y }));
  const size = Math.sqrt(centered.reduce((a, q) => a + q.x * q.x + q.y * q.y, 0) / Math.max(1, points.length)) || 1;
  return centered.map(q => ({ x: q.x / size, y: q.y / size }));
}
const centred = (points: { x: number; y: number }[]) => { const c = centroid(points); return points.map(q => ({ x: q.x - c.x, y: q.y - c.y })); };
/** Mean distance from each point to the nearest point of the other set, both ways: shape difference with no regard to who stands where. */
function chamfer(a: { x: number; y: number }[], b: { x: number; y: number }[]): number {
  const one = (u: typeof a, v: typeof a) => u.reduce((acc, q) => acc + Math.sqrt(Math.min(...v.map(r => dist2(q, r)))), 0) / Math.max(1, u.length);
  return (one(a, b) + one(b, a)) / 2;
}
/** Whether most of a group travels far in a move (out and back counts as re-staging). */
const framesCache = new WeakMap<Project, Map<number, ReturnType<typeof moveFrames>>>();
function travelsFar(p: Project, m: number, ids: string[], yards: number): boolean {
  let cache = framesCache.get(p); if (!cache) framesCache.set(p, cache = new Map());
  let f = cache.get(m); if (!f) cache.set(m, f = moveFrames(p, m, 1));
  const { frames } = f, start = p.sets[m].positions;
  return ids.filter(id => frames.some(f => dist(f[id], start[id]) > yards)).length >= ids.length / 2;
}
export const median = (v: number[]) => { const a = [...v].sort((x, y) => x - y); return a[Math.floor(a.length / 2)]; };
/** Where the guard stands against the band in one set: featured (in front of it centrally, or inside it), framing (beside or behind it), or neither. */
export function guardRole(pos: Record<string, { x: number; y: number }>, guard: string[], body: string[], _axis: number, sectionOf?: (id: string) => string, forms?: string[][]): 'feature' | 'frame' | 'other' {
  const bx = body.map(id => pos[id].x), by = body.map(id => pos[id].y), x0 = Math.min(...bx), x1 = Math.max(...bx), y0 = Math.min(...by), y1 = Math.max(...by);
  const gs = guard.map(id => pos[id]), width = Math.max(1, x1 - x0), cx = (x0 + x1) / 2;
  // In front of the band means in front of the nearest members of the band, not merely forward of its middle.
  const frontAt = (x: number) => { const near = body.filter(id => Math.abs(pos[id].x - x) < 3).map(id => pos[id].y); return near.length ? Math.max(...near) : -Infinity; };
  const ahead = (q: { x: number; y: number }) => q.y > frontAt(q.x) + .5 && Math.abs(q.x - cx) <= .3 * width + 4;
  const inside = (q: { x: number; y: number }) => q.x > x0 + 2 && q.x < x1 - 2 && q.y > y0 + 2 && q.y < y1 - 2 && q.y <= frontAt(q.x) + .5;
  // A group features when most of it stands inside an opening of the form, or in front of the band near the middle of the
  // picture without spanning most of it (a line across the whole front, or two flanking groups, is a frame).
  const features = (ids: string[]) => {
    const qs = ids.map(id => pos[id]), span = Math.max(...qs.map(q => q.x)) - Math.min(...qs.map(q => q.x));
    return qs.filter(inside).length >= qs.length / 2 || (qs.filter(ahead).length >= qs.length / 2 && span <= .6 * width);
  };
  // A feature: the guard as a whole, or any guard section of four or more (a rifle or sabre feature on its own counts).
  if (features(guard)) return 'feature';
  if (sectionOf) {
    const bySection = new Map<string, string[]>(); for (const id of guard) bySection.set(sectionOf(id), [...(bySection.get(sectionOf(id)) ?? []), id]);
    if ([...bySection.values()].some(ids => ids.length >= 4 && features(ids))) return 'feature';
  }
  // Or any placed guard form of four or more: half the flags front and centre while the rest frame is still a feature.
  if (forms?.some(ids => ids.length >= 4 && features(ids))) return 'feature';
  const out = gs.filter(q => q.x < x0 - 1 || q.x > x1 + 1 || q.y < y0 - 1).length;
  return out >= .7 * gs.length ? 'frame' : 'other';
}
/** Guard members of each live form in a set, parts of one union or mirror taken together (a split ring stays one frame). */
export function guardForms(set: Project['sets'][number], guard: ReadonlySet<string>): string[][] {
  const groups = new Map<string, string[]>();
  for (const f of set.liveFormations ?? []) {
    const ids = f.members.map(m => m.performerId).filter(id => guard.has(id)), base = f.name.replace(/\s+\d+$/, '');
    if (ids.length) groups.set(base, [...(groups.get(base) ?? []), ...ids]);
  }
  return [...groups.values()].filter(ids => ids.length >= 4);
}
/** Whether dots taken in label order run in one direction along their main axis. */
export function inVoiceOrder(pts: { x: number; y: number }[]): boolean {
  const c = centroid(pts); let sxx = 0, syy = 0, sxy = 0;
  for (const q of pts) { sxx += (q.x - c.x) ** 2; syy += (q.y - c.y) ** 2; sxy += (q.x - c.x) * (q.y - c.y); }
  const angle = Math.atan2(2 * sxy, sxx - syy) / 2, u = { x: Math.cos(angle), y: Math.sin(angle) };
  const along = pts.map(q => (q.x - c.x) * u.x + (q.y - c.y) * u.y);
  // A closed ring (arc or circle) is read in its own order around the centre.
  const spread = Math.max(...along) - Math.min(...along); if (spread < 1e-6) return true;
  const up = along.every((v, k) => k === 0 || v >= along[k - 1] - .3), down = along.every((v, k) => k === 0 || v <= along[k - 1] + .3);
  if (up || down) return true;
  const ang = pts.map(q => Math.atan2(q.y - c.y, q.x - c.x)), steps = ang.slice(1).map((a, k) => { let d = a - ang[k]; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; });
  if (steps.every(d => d > 0) || steps.every(d => d < 0)) return true;
  // A loose cluster has no line to be in order along; only lines and arcs are judged.
  const mean = (sxx + syy) / 2, det = Math.sqrt(((sxx - syy) / 2) ** 2 + sxy * sxy), minor = mean - det, major = mean + det;
  return minor / Math.max(1e-9, major) > .3;
}
const naturalOrder = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });
const isImpact = (profile: LintProfile, text: string) => profile.backfieldImpact.keywords.some(k => new RegExp(`\\b${k}\\b`, 'i').test(text));

type Judge = Pick<Session, 'project' | 'fixed' | 'strideProfile'>;
/** Step-size notes for the move into set index i, judged by the shared stride model (declared or authored direction, else travel). */
export function stepSizeWarnings(s: Judge, profile: LintProfile, p: Project, i: number, stats = trackStats(p, i - 1)): LintWarning[] {
  const move = p.moves[i - 1], tempo = moveTempo(p, i - 1), pulse = tempo.pulse, n = i + 1, out: LintWarning[] = [];
  const over: Record<string, { who: string[]; worst: number; limit: number; direction: string; at?: number }> = {}, inferred = new Set<string>();
  // Legal strides that cost the winds' sound: past the profile's sound stride above its tempo (an info note).
  const sound = profile.soundStride, loud: Record<string, { who: string[]; worst: number; tempo: number }> = {};
  const heard = (person: { label: string; sectionId: string }, kind: string, stepsPer5: number, spm: number) => {
    if (!sound || (kind !== 'brass' && kind !== 'woodwind') || spm <= sound.aboveTempo || stepsPer5 + 1e-6 >= sound.stepsPer5) return;
    const e = loud[person.sectionId] ??= { who: [], worst: Infinity, tempo: spm };
    if (!e.who.includes(person.label)) e.who.push(person.label);
    if (stepsPer5 < e.worst) { e.worst = stepsPer5; e.tempo = spm; }
  };
  // A move that changes pulse or tempo is judged count by count, each count against its own limit.
  const tempos = moveTempos(p, i - 1), frames = tempos ? moveFrames(p, i - 1, 2) : undefined;
  for (const t of stats) {
    const person = p.performers.find(x => x.id === t.id)!, kind = kindOfPerformer(p, s, person);
    if (kind === 'pit' || t.distance < .25) continue;
    const j = judgedDirection(p, i - 1, person, kind, t.direction);
    if (j.inferred) inferred.add(`${person.sectionId}:${j.direction}`);
    if (tempos && frames) {
      // Worst count: this count's travel against this count's limit (steps on its longest beat group, at its tempo).
      let worst: { ratio: number; stepsPer5: number; limit: number; at: number } | undefined;
      tempos.forEach((tc, c) => {
        const lim = limitFor(profile, kind, j.direction, tc.stepsPerMinute); if (!lim) return;
        const k0 = Math.min(frames.frames.length - 1, c * 2), k1 = Math.min(frames.frames.length - 1, c * 2 + 2);
        const speed = dist(frames.frames[k0][t.id], frames.frames[Math.min(k0 + 1, k1)][t.id]) + dist(frames.frames[Math.min(k0 + 1, k1)][t.id], frames.frames[k1][t.id]);
        if (speed < 1e-6) return;
        const stepsPer5 = 5 / (speed * tc.group), ratio = lim / stepsPer5;
        if (stepsPer5 + 1e-6 >= lim) heard(person, kind, stepsPer5, tc.stepsPerMinute);
        if (!worst || ratio > worst.ratio) worst = { ratio, stepsPer5, limit: lim, at: c };
      });
      if (worst && worst.stepsPer5 + 1e-6 < worst.limit) {
        const key = `${person.sectionId}:${j.direction}`, e = over[key] ??= { who: [], worst: Infinity, limit: worst.limit, direction: j.direction };
        e.who.push(person.label); if (worst.stepsPer5 / worst.limit < e.worst / e.limit) { e.worst = worst.stepsPer5; e.limit = worst.limit; e.at = worst.at; }
      }
      continue;
    }
    const limit = limitFor(profile, kind, j.direction, tempo.stepsPerMinute); if (!limit) continue;
    const stepsPer5 = 5 / (t.peakStride * tempo.group);
    if (stepsPer5 + 1e-6 >= limit) heard(person, kind, stepsPer5, tempo.stepsPerMinute);
    if (stepsPer5 + 1e-6 < limit) {
      const key = `${person.sectionId}:${j.direction}`, e = over[key] ??= { who: [], worst: Infinity, limit, direction: j.direction };
      e.who.push(person.label); e.worst = Math.min(e.worst, stepsPer5);
    }
  }
  for (const [id, e] of Object.entries(loud)) {
    const section = p.sections.find(x => x.id === id)!.name, r1 = (v: number) => Math.round(v * 10) / 10;
    out.push({ rule: 'stride-sound', severity: 'info', set: n, performers: e.who, rationale: `${section} take up to ${r1(e.worst)} to 5 at ${Math.round(e.tempo)} steps/min: within this profile's limits, but past ${sound!.stepsPer5} to 5 above ${sound!.aboveTempo} the sound suffers. Give the move counts where the music is exposed.`, data: { tempo: Math.round(e.tempo), worstStepsPer5: r1(e.worst), soundStepsPer5: sound!.stepsPer5 } });
  }
  for (const [key, e] of Object.entries(over)) {
    const section = p.sections.find(x => x.id === key.split(':')[0])!.name;
    // Any step over the limit is a warning, as analysis_run counts it.
    out.push({ rule: 'step-size', severity: 'warning', set: n, performers: e.who, rationale: `${section} ${e.direction === 'any' ? '' : `marching ${e.direction}${inferred.has(key) ? ' (inferred from travel; declare with directions_set)' : ''} `}take up to ${Math.round(e.worst * 10) / 10 === e.limit ? Math.round(e.worst * 100) / 100 : Math.round(e.worst * 10) / 10} to 5 ${e.at !== undefined && tempos ? `at count ${e.at + 1} of the move (it changes pulse or tempo, so each count is judged on its own: ${Math.round(tempos[e.at].stepsPerMinute)} steps/min${tempos[e.at].group !== 1 ? `, ${tempos[e.at].group}-count steps` : ''})` : `at ${Math.round(tempo.stepsPerMinute)} steps/min${pulse !== 1 ? ` (${Math.round(tempo.countsPerMinute)} counts/min; judged on the longest step, ${tempo.group} counts${Math.abs(tempo.group - pulse) > 1e-6 ? `, of an uneven ${Math.round(pulse * 100) / 100}-count average` : ''})` : ''}`}; this profile allows steps up to ${e.limit} to 5 (${e.limit} or more steps per 5 yards). About ${Math.ceil(move.counts * e.limit / e.worst - 1e-9)} counts would fit this travel (the move has ${move.counts}); or cut the longest travel by ${Math.ceil((1 - e.worst / e.limit) * 100)}%, reassign, or declare a slide.`, data: { tempo: Math.round(tempo.stepsPerMinute), worstStepsPer5: Math.round(e.worst * 10) / 10, limitStepsPer5: e.limit, countsNeeded: Math.ceil(move.counts * e.limit / e.worst - 1e-9), travelCutPercent: Math.ceil((1 - e.worst / e.limit) * 100) } });
  }
  return out;
}
/** Passes closer than a marcher can safely go by: winds under one threshold, drums and equipment under a wider one. */
export function closePassWarnings(s: Judge, profile: LintProfile, p: Project, i: number): LintWarning[] {
  const lim = { winds: .75, battery: 1, guard: 1, ...profile.passes }, label = new Map(p.performers.map(x => [x.id, x.label]));
  const kind = new Map(p.performers.map(x => [x.id, kindOfPerformer(p, s, x)]));
  const needs = (id: string) => { const k = kind.get(id); return k === 'pit' ? 0 : k === 'battery' ? lim.battery : k === 'guard' ? lim.guard : lim.winds; };
  const close = moveConflicts(p, i - 1, 8, Math.max(lim.winds, lim.battery, lim.guard)).filter(c => needs(c.a) && needs(c.b) && c.distance < Math.max(needs(c.a), needs(c.b)) - 1e-6);
  if (!close.length) return [];
  const worst = close[0];
  // Someone standing still cannot be timed out of the way: the mover's path has to go round them.
  const still = (id: string) => { const a = p.sets[i - 1].positions[id], b = p.sets[i].positions[id]; return !!a && !!b && a.x === b.x && a.y === b.y && !p.moves[i - 1].paths[id] && !p.moves[i - 1].groupMotions?.some(g => g.members.includes(id)); };
  const parked = close.filter(c => still(c.a) !== still(c.b)).map(c => still(c.a) ? [c.b, c.a] : [c.a, c.b]);
  const advice = parked.length === close.length ? `${parked.slice(0, 3).map(([m, st]) => `${label.get(m)} walks past ${label.get(st)}, who stands still`).join('; ')}: bow the walker's path round them (path_curve with bulge or through a point beside them, or repair_suggest detour), or move the ones standing still out of the way.` : `Stagger one of each pair (move_schedule or repair_suggest), bow a path, or reassign.${parked.length ? ` ${parked.slice(0, 2).map(([m, st]) => `${label.get(m)} walks past ${label.get(st)}, who stands still: bow ${label.get(m)}'s path round.`).join(' ')}` : ''}`;
  return [{ rule: 'close-pass', severity: 'warning', set: i + 1, performers: [...new Set(close.flatMap(c => [label.get(c.a)!, label.get(c.b)!]))].slice(0, 20), rationale: `${close.length} pair(s) pass closer than they can march by (winds ${lim.winds} yd, drums ${lim.battery} yd, equipment ${lim.guard} yd): closest ${label.get(worst.a)}/${label.get(worst.b)} at ${Math.round(worst.distance * 100) / 100} yd near count ${Math.round(worst.at * 4) / 4}. ${advice}`, data: { count: close.length, pairs: close.slice(0, 12).map(c => ({ pair: `${label.get(c.a)}/${label.get(c.b)}`, yards: Math.round(c.distance * 100) / 100, atCount: Math.round(c.at * 4) / 4 })) } }];
}
/** Pairs with guard closer during the move than equipment needs (the profile's guard room in a move). */
export function guardMoveWarnings(s: Judge, profile: LintProfile, p: Project, i: number): LintWarning[] {
  const label = new Map(p.performers.map(x => [x.id, x.label])), guard = new Set(p.performers.filter(x => kindOfPerformer(p, s, x) === 'guard').map(x => x.id));
  if (!guard.size) return [];
  const near = moveConflicts(p, i - 1, 4, profile.guard.moveMinimumYards).filter(c => guard.has(c.a) || guard.has(c.b));
  if (!near.length) return [];
  const r2 = (v: number) => Math.round(v * 100) / 100;
  return [{ rule: 'guard-spacing-move', severity: 'warning', set: i + 1, performers: [...new Set(near.flatMap(c => [label.get(c.a)!, label.get(c.b)!]))].slice(0, 20), rationale: `${near.length} pair(s) with guard come within ${profile.guard.moveMinimumYards} yd during the move (closest ${r2(near[0].distance)} yd at count ${Math.round(near[0].at * 4) / 4}); equipment needs room. Time the guard past them (move_schedule), bow a path, or repair_suggest with lint: "guard-spacing-move".`, data: { count: near.length, limit: profile.guard.moveMinimumYards, pairs: near.slice(0, 12).map(c => ({ pair: `${label.get(c.a)}/${label.get(c.b)}`, yards: r2(c.distance), atCount: Math.round(c.at * 4) / 4 })) } }];
}
/** The battery's front-to-back distance from the winds at a set (median to median), past what the ensemble keeps together at its tempo. */
export function phasingWarnings(s: Judge, profile: LintProfile, p: Project, i: number): LintWarning[] {
  const pos = p.sets[i].positions, kind = new Map(p.performers.map(x => [x.id, kindOfPerformer(p, s, x)]));
  const battery = p.performers.filter(x => kind.get(x.id) === 'battery' && pos[x.id]), winds = p.performers.filter(x => (kind.get(x.id) === 'brass' || kind.get(x.id) === 'woodwind') && pos[x.id]);
  const tempoHere = tempoAt(p, setStartCount(p, i)) / pulseAt(p, setStartCount(p, i)), limit = (profile.phasing?.bands ?? [[120, 16], [160, 13], [400, 11]]).find(([max]) => tempoHere <= max)?.[1];
  if (battery.length < 3 || winds.length < 4 || !limit) return [];
  // Front-to-back separation of the medians: what the audience hears as drums and horns arriving apart.
  const by = median(battery.map(x => pos[x.id].y)), wy = median(winds.map(x => pos[x.id].y)), gap = Math.abs(wy - by);
  if (gap <= limit) return [];
  return [{ rule: 'phasing', severity: 'warning', set: i + 1, performers: [], rationale: `The battery stands ${Math.round(gap * 10) / 10} yd ${by < wy ? 'behind' : 'in front of'} the winds (front to back, median to median) at ${Math.round(tempoHere)} counts/min; past about ${limit} yd at this tempo drums and horns reach the audience apart and the winds hear the battery late. Bring the battery within ${limit} yd${by < wy ? ' behind the winds' : ''} (repair_suggest with lint: "phasing" checks the moves on both sides), or thin the texture here.`, data: { yards: Math.round(gap * 10) / 10, limit, tempo: Math.round(tempoHere), battery: by < wy ? 'behind' : 'in front' } }];
}
/** Step-size, close-pass and guard spacing warnings for one move of a candidate project (repairs must not add any). */
export function moveLintWarnings(s: Pick<Session, 'fixed' | 'strideProfile' | 'project'>, project: Project, index: number): LintWarning[] {
  if (index < 1) return [];
  const profile = profileFor(s, project), j = { ...s, project };
  return [...stepSizeWarnings(j, profile, project, index), ...closePassWarnings(j, profile, project, index), ...guardMoveWarnings(j, profile, project, index)].filter(w => w.severity === 'warning');
}
/** Pairs standing closer than the profile's cramped spacing (or guard set room) at a set, as drill_lint counts them. */
export function crampedPairs(s: Pick<Session, 'fixed' | 'strideProfile' | 'project'>, project: Project, index: number): string[] {
  const profile = profileFor(s, project), pos = project.sets[index].positions, label = new Map(project.performers.map(x => [x.id, x.label]));
  const kind = new Map(project.performers.map(x => [x.id, kindOfPerformer(project, s, x)])), ids = Object.keys(pos).filter(id => kind.get(id) !== 'pit'), out: string[] = [];
  for (let a = 0; a < ids.length; a++) for (let b = a + 1; b < ids.length; b++) {
    const d = dist(pos[ids[a]], pos[ids[b]]), guard = kind.get(ids[a]) === 'guard' || kind.get(ids[b]) === 'guard';
    if (d < profile.interval.crampedSteps * .625 - 1e-6 || (guard && d < profile.guard.setMinimumYards - 1e-6)) out.push(`${label.get(ids[a])}/${label.get(ids[b])}`);
  }
  return out;
}
/** The profile a session lints with by default: its stride profile, else the one for its field. */
export function profileFor(s: Pick<Session, 'strideProfile'>, project: Project): LintProfile {
  return (s.strideProfile && PROFILES[s.strideProfile]) || PROFILES[isCustomSurface(project.field) ? 'indoor' : project.field.preset === 'high-school' ? 'high-school' : 'dci-world-class'];
}
const kindOfPerformer = (project: Project, s: Pick<Session, 'fixed'>, p: Performer) => kindOf(project, s as Session, p);

export function lint(s: Session, profile: LintProfile, options: { sets?: number[]; features?: { sets: number[]; members: string[] }[] } = {}): { warnings: LintWarning[]; excepted: (LintWarning & { reason: string })[] } {
  const p = s.project, out: LintWarning[] = [], label = new Map(p.performers.map(x => [x.id, x.label]));
  const which = options.sets ?? p.sets.map((_, i) => i);
  const kinds = new Map(p.performers.map(x => [x.id, kindOf(p, s, x)]));
  const marching = p.performers.filter(x => kinds.get(x.id) !== 'pit');
  const refs = isCustomSurface(p.field) ? [] : coordinateReferences(p.field);
  const backHash = refs.find(r => r.name === 'back hash')?.y ?? p.field.height * .38;
  const splits: Record<string, { set: number; groups: number; featured: boolean; away: string[] }[]> = {};
  const cohesionBySet: { set: number; cohesion: number }[] = [], mixedSets: number[] = [];
  for (const i of which) {
    const set = p.sets[i], n = i + 1, pos = set.positions;
    // Step size against tempo, direction and section, and passes too close to march through.
    if (i > 0) {
      const move = p.moves[i - 1], stats = trackStats(p, i - 1);
      out.push(...stepSizeWarnings(s, profile, p, i, stats), ...closePassWarnings(s, profile, p, i));
      // Holds with no visual change.
      const still = stats.every(t => t.distance < .05);
      if (still && move.counts > profile.hold.maxStaticCounts) out.push({ rule: 'long-hold', severity: 'info', set: n, performers: [], rationale: `Nobody moves for ${move.counts} counts. Long holds read as static unless body, equipment or staging carries the moment.`, data: { counts: move.counts } });
      // Guard equipment room while moving.
      out.push(...guardMoveWarnings(s, profile, p, i));
    }
    // Static spacing: cramped dots and guard equipment room at the set.
    const cramped: string[] = [], guardTight: string[] = [];
    const ids = Object.keys(pos);
    for (let a = 0; a < ids.length; a++) for (let b = a + 1; b < ids.length; b++) {
      const d = dist(pos[ids[a]], pos[ids[b]]);
      if (d < profile.interval.crampedSteps * .625 - 1e-6 && kinds.get(ids[a]) !== 'pit' && kinds.get(ids[b]) !== 'pit') cramped.push(`${label.get(ids[a])}/${label.get(ids[b])}`);
      if ((kinds.get(ids[a]) === 'guard' || kinds.get(ids[b]) === 'guard') && d < profile.guard.setMinimumYards - 1e-6 && kinds.get(ids[a]) !== 'pit' && kinds.get(ids[b]) !== 'pit') guardTight.push(`${label.get(ids[a])}/${label.get(ids[b])}`);
    }
    if (cramped.length) out.push({ rule: 'cramped', severity: 'warning', set: n, performers: cramped.slice(0, 20), rationale: `${cramped.length} pair(s) stand closer than ${profile.interval.crampedSteps} steps; performers need room to march and play.` });
    if (guardTight.length) out.push({ rule: 'guard-spacing', severity: 'warning', set: n, performers: guardTight.slice(0, 20), rationale: `${guardTight.length} pair(s) with guard are under ${profile.guard.setMinimumYards} yd apart at the set; flags, rifles and sabres need a full swing.` });
    // Uneven intervals along live forms.
    for (const f of set.liveFormations ?? []) {
      if (f.kind === 'block' || f.scatter || f.members.length < 4) continue;
      const pts = f.bezier ? bezierFormationPoints(f.bezier, f.slotCount) : generateFormation(f.kind, f.slotCount, f.options);
      const occupied = f.members.map(m => m.slot).sort((a, b) => a - b), gaps = occupied.slice(1).map((slot, k) => dist(pts[slot], pts[occupied[k]]) / (slot - occupied[k]));
      if (f.kind === 'circle') gaps.push(dist(pts[occupied[0]], pts[occupied.at(-1)!]) / (f.slotCount - occupied.at(-1)! + occupied[0]));
      const ratio = Math.max(...gaps) / Math.max(1e-6, Math.min(...gaps));
      if (ratio > profile.interval.unevenRatio) out.push({ rule: 'uneven-interval', severity: 'info', set: n, performers: f.members.map(m => label.get(m.performerId)!).slice(0, 8), rationale: `“${f.name}” spaces neighbours from ${steps(Math.min(...gaps))} to ${steps(Math.max(...gaps))} steps (×${Math.round(ratio * 100) / 100}); uneven intervals read as mistakes. Use arc-length shapes (curve/arc types) or a circle.` });
    }
    // Front-sideline clearance in front of a front ensemble.
    const pit = p.performers.filter(x => kinds.get(x.id) === 'pit');
    if (pit.length) {
      // Clearance from the front ensemble's back edge: a second row of instruments sits further upstage than the sideline.
      const edge = Math.min(p.field.height, ...pit.map(x => pos[x.id].y)), deep = edge < p.field.height - .5;
      // Only in front of the pit itself (its width plus its instruments and a few yards): nobody needs room from it elsewhere.
      const px = pit.map(x => pos[x.id].x), left = Math.min(...px) - 4, right = Math.max(...px) + 4;
      const front = marching.filter(x => pos[x.id].y > edge - profile.frontSideline.marchingClearanceYards && pos[x.id].x > left && pos[x.id].x < right);
      if (front.length) out.push({ rule: 'front-sideline', severity: 'warning', set: n, performers: front.map(x => x.label).slice(0, 20), rationale: `${front.length} marching member(s) within ${profile.frontSideline.marchingClearanceYards} yd of ${deep ? `the front ensemble's back row (${Math.round((p.field.height - edge) * 10) / 10} yd from the front sideline)` : 'the front sideline'} crowd the front ensemble and block its sightline.` });
    }
    // Edges of the field.
    const edge = marching.filter(x => { const q = pos[x.id]; return q.x < profile.edges.marginYards || q.x > p.field.width - profile.edges.marginYards || q.y < profile.edges.marginYards || (!pit.length && q.y > p.field.height - profile.edges.marginYards); });
    if (edge.length) out.push({ rule: 'field-edge', severity: 'info', set: n, performers: edge.map(x => x.label).slice(0, 20), rationale: `${edge.length} member(s) within ${profile.edges.marginYards} yd of a field edge.` });
    // Soloists hidden behind forms.
    for (const [id, role] of Object.entries(s.roles)) {
      if (!/solo|feature/i.test(role) || !pos[id]) continue;
      // Only when the soloist stands out of the forms (or the passage is listed as featuring them).
      const inForm = set.liveFormations?.some(f => f.members.some(m => m.performerId === id));
      const listed = options.features?.filter(f => f.members.includes(id)) ?? [];
      if (listed.length ? !listed.some(f => f.sets.includes(n)) : inForm) continue;
      const q = pos[id], blockers = marching.filter(x => x.id !== id && Math.abs(pos[x.id].x - q.x) <= profile.soloist.laneYards && pos[x.id].y > q.y + .5 && pos[x.id].y < q.y + profile.soloist.depthYards);
      if (blockers.length >= 2) out.push({ rule: 'soloist-hidden', severity: 'warning', set: n, performers: [label.get(id)!, ...blockers.map(x => x.label).slice(0, 6)], rationale: `${label.get(id)} (${role}) has ${blockers.length} performers directly in front within ${profile.soloist.depthYards} yd; the soloist is hidden from the audience.` });
    }
    // Sections split apart (collected per section below).
    for (const sec of p.sections) {
      const people = marching.filter(x => x.sectionId === sec.id); if (people.length < 4) continue;
      const groups = clusters(people.map(x => pos[x.id]), profile.sectionSplit.gapYards);
      if (groups.length > 1 && groups[1].length >= 2) {
        const featured = !!options.features?.some(f => f.sets.includes(n) && people.filter(x => f.members.includes(x.id)).length * 2 >= people.length);
        (splits[sec.id] ??= []).push({ set: n, groups: groups.length, featured, away: groups.slice(1).flatMap(g => g.map(k => people[k].label)) });
      }
    }
    // Impact moments with brass deep in the backfield.
    if (!isCustomSurface(p.field) && profile.backfieldImpact.keywords.some(k => new RegExp(`\\b${k}\\b`, 'i').test(set.notes))) {
      const brass = marching.filter(x => kinds.get(x.id) === 'brass' || kinds.get(x.id) === 'woodwind');
      const deep = brass.filter(x => pos[x.id].y < backHash);
      if (brass.length && deep.length / brass.length > profile.backfieldImpact.brassBehindBackHash) out.push({ rule: 'backfield-impact', severity: 'warning', set: n, performers: deep.map(x => x.label).slice(0, 20), rationale: `The notes call this an impact, but ${Math.round(100 * deep.length / brass.length)}% of the winds stand behind the back hash; impacts project best between the hashes or forward.` });
    }
    // Battery against the winds: front-to-back separation the ensemble can keep in time at this tempo.
    const battery = marching.filter(x => kinds.get(x.id) === 'battery'), winds = marching.filter(x => kinds.get(x.id) === 'brass' || kinds.get(x.id) === 'woodwind');
    out.push(...phasingWarnings(s, profile, p, i));
    // Sections mixed together: share of wind players whose nearest neighbour is from their own section.
    // At an impact every wind section counts; in a featured passage only the featured sections do.
    const impactHere = isImpact(profile, `${set.name} ${set.notes}`), featureHere = options.features?.filter(f => f.sets.includes(n)) ?? [];
    const featuredIds = new Set(featureHere.flatMap(f => f.members));
    const windSections = p.sections.filter(sec => winds.filter(x => x.sectionId === sec.id).length >= 4 && (impactHere || !featureHere.length || winds.some(x => x.sectionId === sec.id && featuredIds.has(x.id))));
    if (windSections.length >= 2) {
      const pool = [...winds, ...battery], counted = winds.filter(x => windSections.some(sec => sec.id === x.sectionId));
      const same = counted.filter(x => { let best: Performer | undefined, bd = Infinity; for (const y of pool) { if (y.id === x.id) continue; const d = dist2(pos[x.id], pos[y.id]); if (d < bd) { bd = d; best = y; } } return best?.sectionId === x.sectionId; }).length;
      const cohesion = same / Math.max(1, counted.length), limits = profile.interleave ?? { impactCohesion: .5, noteCohesion: .35 };
      cohesionBySet.push({ set: n, cohesion });
      const impact = impactHere || featureHere.length > 0;
      if (impact && cohesion < limits.impactCohesion) out.push({ rule: 'interleaved-sections', severity: 'warning', set: n, performers: [], rationale: `At this ${impactHere ? 'impact' : 'feature'} only ${Math.round(cohesion * 100)}% of the ${impactHere ? 'wind' : 'featured'} players stand next to their own section; mixed sections blur the sound and the picture. Keep sections in runs or blocks (assign section-runs, section-ranks or section-columns).`, data: { cohesion: Math.round(cohesion * 100) / 100 } });
      else if (cohesion < limits.noteCohesion) mixedSets.push(n);
    }
    // Arrivals off the downbeat.
    if (profile.downbeats && i > 0) {
      const m = measureOf(p, setStartCount(p, i));
      if (m && m.beat !== 1) out.push({ rule: 'off-downbeat', severity: 'info', set: n, performers: [], rationale: `Set ${n} arrives on beat ${m.beat} of m${m.measure}; most sets land on a downbeat or the phrase’s hit. Confirm it matches the music.` });
    }
  }
  for (const [sectionId, list] of Object.entries(splits)) {
    const name = p.sections.find(x => x.id === sectionId)!.name, featured = list.filter(x => x.featured);
    for (const f of featured) out.push({ rule: 'section-split', severity: 'warning', set: f.set, performers: f.away.slice(0, 12), rationale: `${name} stand in ${f.groups} groups more than ${profile.sectionSplit.gapYards} yd apart while the music features them; a split section is harder to balance and hear.` });
    const others = list.filter(x => !x.featured);
    if (others.length) out.push({ rule: 'section-split', severity: 'info', set: others[0].set, performers: [], rationale: `${name} are split into separate groups (gaps over ${profile.sectionSplit.gapYards} yd) in sets ${others.map(x => x.set).join(', ')}. Fine for staging choices; list featured passages with features to check them.`, data: { sets: others.map(x => x.set) } });
  }
  if (mixedSets.length) out.push({ rule: 'interleaved-sections', severity: 'info', set: mixedSets[0], performers: [], rationale: `Wind sections stand mixed (under ${Math.round((profile.interleave?.noteCohesion ?? .35) * 100)}% beside their own section) in sets ${mixedSets.join(', ')}. Fine for blend; for balance and clean pictures keep sections in runs or blocks.`, data: { sets: mixedSets } });
  // Sections parked for long stretches: no travel, or the same shape in the same place (dots traded or nudged count as parked).
  // Same place and shape scale with the surface (an indoor floor is a fraction of a football field) and with each section's size.
  const staticLimit = profile.hold.maxSectionStaticCounts ?? profile.hold.maxStaticCounts * 1.5, region = (profile.staging?.regionYards ?? 4) * Math.max(.4, Math.min(1, p.field.width / 100)), shapeYards = profile.staging?.shapeYards ?? 1.5;
  const spread = (pts: { x: number; y: number }[]) => { const c = centroid(pts); return Math.sqrt(pts.reduce((a, q) => a + dist2(q, c), 0) / Math.max(1, pts.length)); };
  for (const sec of p.sections) {
    const people = marching.filter(x => x.sectionId === sec.id); if (people.length < 2 || !p.moves.length) continue;
    const guard = kinds.get(people[0].id) === 'guard', limit = staticLimit * (guard ? 1.5 : 1);
    let from = -1, counts = 0, raw = 0, how = '';
    const flush = (endMove: number) => {
      const lastSet = endMove + 1;
      if (from >= 0 && counts > limit && which.some(k => k >= from && k <= lastSet)) out.push({ rule: 'section-static', severity: 'warning', set: lastSet + 1, performers: people.map(x => x.label).slice(0, 12), rationale: `${sec.name} ${how || 'hold their dots'} from Set ${from + 1} to Set ${lastSet + 1} (${Math.round(raw)} counts)${guard ? ', equipment work or not' : ''}. A section parked that long drops out of the picture; re-stage it every phrase or two: a new shape, a new place on the field, or a feature.`, data: { fromSet: from + 1, toSet: lastSet + 1, counts: Math.round(raw) } });
      from = -1; counts = 0; raw = 0; how = '';
    };
    for (let m = 0; m < p.moves.length; m++) {
      const still = people.filter(x => !travels(p, m, x.id)).length >= .8 * people.length;
      // Compare with the first set of the run, so slow drift adds up instead of resetting every move.
      const anchor = from >= 0 ? from : m, a = people.map(x => p.sets[anchor].positions[x.id]), b = people.map(x => p.sets[m + 1].positions[x.id]);
      const kept = !still && dist(centroid(a), centroid(b)) < region && chamfer(centred(a), centred(b)) < Math.min(shapeYards, Math.max(.35, .2 * spread(a)));
      // Riding round a ring that stays put still leaves the same picture: members trade places along the shape (most end far
      // from where they started), so it counts as parked, at two thirds of the time. Travelling out and back is not riding.
      const away = people.filter(x => dist(p.sets[m].positions[x.id], p.sets[m + 1].positions[x.id]) > Math.max(1, .5 * spread(a))).length >= people.length / 2;
      const far = kept && travelsFar(p, m, people.map(x => x.id), region), riding = far && away, same = kept && !far;
      if (still || same || riding) {
        // Riding counts two thirds for winds and drums; the guard's longer limit already allows for equipment work in place.
        if (from < 0) from = m; counts += p.moves[m].counts * (riding && !guard ? 2 / 3 : 1); raw += p.moves[m].counts;
        if (riding) how = 'ride the same shape in the same place (travel along it does not change the picture)'; else if (same && !how) how = 'keep the same shape in the same place (dots traded or nudged)';
      } else flush(m - 1);
    }
    flush(p.moves.length - 1);
  }
  // The guard only framing the band: never in front of it or inside it.
  const guardPeople = marching.filter(x => kinds.get(x.id) === 'guard'), windsAll = marching.filter(x => kinds.get(x.id) === 'brass' || kinds.get(x.id) === 'woodwind'), batteryAll = marching.filter(x => kinds.get(x.id) === 'battery');
  const body = windsAll.length >= 4 ? windsAll : batteryAll;
  if (guardPeople.length >= 4 && body.length >= 4 && p.sets.length >= 6) {
    const sectionOfId = (id: string) => p.performers.find(x => x.id === id)!.sectionId;
    const guardIds = new Set(guardPeople.map(x => x.id));
    const roles = p.sets.map(set => guardRole(set.positions, [...guardIds], body.map(x => x.id), p.field.width / 2, sectionOfId, guardForms(set, guardIds)));
    const featured = roles.filter(r => r === 'feature').length, framing = roles.filter(r => r === 'frame').length;
    const share = profile.staging?.guardFrameShare ?? .7;
    if (!featured && framing >= share * p.sets.length) out.push({ rule: 'guard-frame', severity: 'warning', set: p.sets.length, performers: [], rationale: `The guard frames the band (flanks, corners or behind it) in ${framing} of ${p.sets.length} sets and never reads as featured: no guard section or placed guard form of four or more stands mostly inside an opening of the form, or in front of the band near the middle of the picture without spanning most of it (a front line across the band or two flanking groups count as framing). Give the guard (or one of its sections) staged features phrased to the music: front and centre with the band behind it, or inside an opening in the form.`, data: { framing, featured, sets: p.sets.length } });
    // Each guard section of four or more needs its own feature: rifles featured once do not make the flags more than a frame.
    const sections = [...new Set(guardPeople.map(x => x.sectionId))].map(id => ({ id, ids: guardPeople.filter(x => x.sectionId === id).map(x => x.id) })).filter(x => x.ids.length >= 4);
    if (featured && sections.length > 1) for (const sec of sections) {
      const own = new Set(sec.ids), r = p.sets.map(set => guardRole(set.positions, sec.ids, body.map(x => x.id), p.field.width / 2, undefined, guardForms(set, own)));
      const f = r.filter(x => x === 'feature').length, fr = r.filter(x => x === 'frame').length, name = p.sections.find(x => x.id === sec.id)?.name ?? 'A guard section';
      if (!f && fr >= share * p.sets.length) out.push({ rule: 'guard-frame', severity: 'warning', set: p.sets.length, performers: p.performers.filter(x => x.sectionId === sec.id).map(x => x.label).slice(0, 12), rationale: `${name} frame the band in ${fr} of ${p.sets.length} sets and are never featured: not in front of the band near the middle of the picture, nor inside an opening of the form. Give them a moment: front and centre with the band opened behind them (feature_stage), or inside the form.` });
    }
  }
  // A battery parked at the 50 all show.
  if (batteryAll.length >= 3 && windsAll.length >= 4 && p.sets.length >= 6) {
    const axis = p.field.width / 2, centred50 = p.sets.filter(set => Math.abs(centroid(batteryAll.map(x => set.positions[x.id])).x - axis) < (profile.staging?.batteryCentreYards ?? 4)).length;
    const forward = p.sets.filter(set => median(batteryAll.map(x => set.positions[x.id].y)) > median(windsAll.map(x => set.positions[x.id].y)) + 1).length;
    if (centred50 >= (profile.staging?.batteryCentreShare ?? .8) * p.sets.length && !forward) out.push({ rule: 'battery-parked', severity: 'warning', set: p.sets.length, performers: [], rationale: `The battery stands at the 50 in ${centred50} of ${p.sets.length} sets and never in front of the winds. Move it through the form: off-centre with the visual, inside the brass, and forward for at least one feature.`, data: { centred: centred50, sets: p.sets.length } });
  }
  // Bass drums: voice order across the line, and the line kept together.
  for (const sec of p.sections.filter(x => /bass drum|basses/i.test(x.name))) {
    const basses = marching.filter(x => x.sectionId === sec.id).sort((a, b) => naturalOrder(a.label, b.label)); if (basses.length < 3) continue;
    const bad: number[] = [], split: number[] = [];
    for (const i of which) {
      const pts = basses.map(x => p.sets[i].positions[x.id]);
      if (!inVoiceOrder(pts)) bad.push(i + 1);
      if (clusters(pts, profile.staging?.bassGapYards ?? 4.5).length > 1) split.push(i + 1);
    }
    if (bad.length) out.push({ rule: 'bass-order', severity: 'warning', set: bad[0], performers: basses.map(x => x.label), rationale: `${sec.name} stand out of voice order in sets ${bad.slice(0, 15).join(', ')}${bad.length > 15 ? '…' : ''}: split parts travel down the line in order, so keep the basses in order (${basses[0].label} to ${basses.at(-1)!.label}, or reversed) along their line. assign: "roster" or order: "label" keeps it.`, data: { sets: bad } });
    if (split.length) out.push({ rule: 'bass-split', severity: 'warning', set: split[0], performers: basses.map(x => x.label), rationale: `${sec.name} are split apart (gaps over ${profile.staging?.bassGapYards ?? 4.5} yd) in sets ${split.slice(0, 15).join(', ')}${split.length > 15 ? '…' : ''}; split-note passages need the line together. Keep them in one line or arc, or document the choice as an exception.`, data: { sets: split } });
  }
  // The same picture moved, resized or rotated through itself (a conveyor) across several sets.
  if (marching.length >= 4) {
    const shapes = p.sets.map(set => normalized(marching.map(x => set.positions[x.id]))), tol = profile.repeat.shapeTolerance ?? .06, outline = profile.repeat.outlineTolerance ?? .04, minCounts = profile.repeat.minCounts ?? 32;
    // Same picture: the same dots (moved or resized), or the same outline whoever stands where (a conveyor flowing through itself).
    const alike = (a: number, b: number) => Math.sqrt(shapes[a].reduce((acc, q, k) => acc + dist2(q, shapes[b][k]), 0) / shapes[a].length) < tol || chamfer(shapes[a], shapes[b]) < outline;
    for (let k = 0; k < p.sets.length - 1;) {
      let j = k; while (j + 1 < p.sets.length && alike(k, j + 1)) j++;
      const counts = p.moves.slice(k, j).reduce((a, m) => a + m.counts, 0);
      if (j - k >= 2 && counts >= minCounts && which.some(x => x > k && x <= j)) out.push({ rule: 'repeated-picture', severity: 'warning', set: j + 1, performers: [], rationale: `Sets ${k + 1}–${j + 1} keep one picture, only moved, resized or flowing through itself, for ${counts} counts. Develop it: change the shape, the depth or who leads, or let a section break out.`, data: { fromSet: k + 1, toSet: j + 1, counts } });
      k = Math.max(j, k + 1);
    }
  }
  // Repeated pictures (not adjacent).
  for (let a = 0; a < p.sets.length; a++) for (let b = a + 2; b < p.sets.length; b++) {
    if (!which.includes(b)) continue;
    const ids = p.performers.map(x => x.id), mean = ids.reduce((sum, id) => sum + dist(p.sets[a].positions[id], p.sets[b].positions[id]), 0) / ids.length;
    if (mean < profile.repeat.meanYards) out.push({ rule: 'repeated-picture', severity: 'info', set: b + 1, performers: [], rationale: `Set ${b + 1} repeats Set ${a + 1} (mean difference ${Math.round(mean * 100) / 100} yd). Intentional recaps are fine; otherwise vary the picture.` });
  }
  const exceptions = profile.exceptions;
  const excepted: (LintWarning & { reason: string })[] = [], warnings: LintWarning[] = [];
  for (const w of out) {
    const ex = exceptions.find(e => e.rule === w.rule && (!e.sets || e.sets.includes(w.set)) && (!e.performers || e.performers.some(lab => w.performers.includes(lab))));
    if (ex) excepted.push({ ...w, reason: ex.reason }); else warnings.push(w);
  }
  return { warnings, excepted };
}

export const lintTools: Tool<Context>[] = [
  {
    name: 'drill_lint', title: 'Drill style lint',
    description: `Flags drill that is valid but hard to perform or reads poorly: step size against tempo, direction and section (backward and battery limits are tighter), cramped dots, uneven intervals along forms, guard equipment room at sets and in moves, front-sideline clearance for a front ensemble, field edges, soloists hidden behind forms, sections split apart (warning when you list them as featured), impact sets with winds deep in the backfield, wind sections mixed together at impacts (interleaved-sections), the battery too far from the winds for the tempo (phasing), sections parked for too long (section-static), long full-band holds, the same picture only moved or resized across sets and repeated pictures (repeated-picture), and arrivals off the downbeat. Step-size notes say how many counts would fit. Profiles (editable JSON data): ${Object.keys(PROFILES).join(', ')}, or profilePath to your own file. exceptions document intentional choices.`,
    inputSchema: S.obj({ session: S.str('Session ID.'), profile: S.enum(Object.keys(PROFILES)), profilePath: S.str('A custom profile JSON file (same shape as squidware://profiles/<name>).'), sets: { description: 'Sets to lint (default all).' }, set: { description: 'One set to lint (same as sets with one entry).' }, features: S.arr(S.obj({ sets: S.arr({ type: ['integer', 'string'] }), members: { description: 'Featured performers/sections.' } }, ['sets', 'members']), 'Musical features: sections that should read as one group in these sets.'), exceptions: S.arr(S.obj({ rule: S.str(), sets: S.arr(S.int()), performers: S.arr(S.str()), reason: S.str() }, ['rule', 'reason'])) }, ['session']),
    annotations: { readOnlyHint: true },
    run(args, ctx) {
      const s = sessionOf(ctx, args);
      let profile: LintProfile;
      if (args.profilePath) { const full = path.resolve(ctx.cwd, String(args.profilePath)); if (!fs.existsSync(full)) throw new ToolError(`No profile at ${full}.`); profile = { ...PROFILES['dci-world-class'], ...JSON.parse(fs.readFileSync(full, 'utf8')) }; }
      else profile = args.profile ? PROFILES[String(args.profile)] : profileFor(s, s.project);
      profile = { ...profile, exceptions: [...profile.exceptions, ...((args.exceptions ?? []) as LintProfile['exceptions'])] };
      const asked = args.sets ?? args.set;
      const setsArg = asked === undefined || asked === 'all' ? undefined : (Array.isArray(asked) ? asked : [asked]).map(v => setIndex(s.project, v));
      const features = (args.features as { sets: (number | string)[]; members: unknown }[] | undefined)?.map(f => ({ sets: f.sets.map(v => setIndex(s.project, v) + 1), members: members(s, f.members).map(x => x.id) }));
      const result = lint(s, profile, { sets: setsArg, features });
      const byRule: Record<string, number> = {};
      for (const w of result.warnings) byRule[w.rule] = (byRule[w.rule] ?? 0) + 1;
      const warnings = result.warnings.filter(w => w.severity === 'warning').length;
      return { summary: `${profile.name}: ${result.warnings.length} note(s) (${warnings} warning(s))${result.excepted.length ? `, ${result.excepted.length} documented exception(s)` : ''}. ${Object.entries(byRule).map(([k, v]) => `${k} ${v}`).join(', ')}`, data: { profile: profile.name, byRule, warnings: result.warnings, documentedExceptions: result.excepted } };
    },
  },
];
export { labels, strideText };
