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
import { labels, measureOf, members, sessionOf, type Context } from '../context';
import { setIndex, steps } from '../resolve';
import { moveConflicts, strideText, trackStats, pulseAt } from '../metrics';
import dci from '../profiles/dci-world-class.json';
import hs from '../profiles/high-school.json';
import indoor from '../profiles/indoor.json';
import college from '../profiles/college-band.json';
import type { Session } from '../session';
import type { Performer, Project } from '../../types';

export interface LintProfile {
  name: string; title: string; notes?: string;
  stepSize: { kinds: SectionKind[]; direction: 'forward' | 'backward' | 'sideways' | 'any'; bands: [number, number][] }[];
  interval: { unevenRatio: number; crampedSteps: number }; frontSideline: { marchingClearanceYards: number };
  guard: { setMinimumYards: number; moveMinimumYards: number }; soloist: { laneYards: number; depthYards: number };
  hold: { maxStaticCounts: number; maxSectionStaticCounts?: number }; repeat: { meanYards: number; shapeTolerance?: number; minCounts?: number }; sectionSplit: { gapYards: number }; edges: { marginYards: number };
  phasing?: { bands: [number, number][] }; interleave?: { impactCohesion: number; noteCohesion: number };
  downbeats: boolean; backfieldImpact: { keywords: string[]; brassBehindBackHash: number };
  exceptions: { rule: string; sets?: number[]; performers?: string[]; reason: string }[];
}
export const PROFILES: Record<string, LintProfile> = Object.fromEntries([dci, hs, indoor, college].map(p => [p.name, p as unknown as LintProfile]));
export interface LintWarning { rule: string; severity: 'info' | 'warning'; set: number; performers: string[]; rationale: string; data?: Record<string, unknown> }

const kindOf = (project: Project, s: Session, p: Performer): SectionKind => s.fixed.has(p.id) ? 'pit' : sectionKind(project.sections.find(x => x.id === p.sectionId)!);
export function limitFor(profile: LintProfile, kind: SectionKind, direction: string, tempo: number): number | undefined {
  const rule = profile.stepSize.find(r => r.kinds.includes(kind) && (r.direction === direction || r.direction === 'any')) ?? profile.stepSize.find(r => r.kinds.includes(kind) && r.direction === 'forward');
  return rule?.bands.find(([max]) => tempo <= max)?.[1];
}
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
const isImpact = (profile: LintProfile, text: string) => profile.backfieldImpact.keywords.some(k => new RegExp(`\\b${k}\\b`, 'i').test(text));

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
    // Step size against tempo, direction and section.
    if (i > 0) {
      const move = p.moves[i - 1], start = setStartCount(p, i - 1), pulse = pulseAt(p, start + move.counts / 2), tempo = tempoAt(p, start + move.counts / 2) / pulse, stats = trackStats(p, i - 1);
      const over: Record<string, { who: string[]; worst: number; limit: number; direction: string }> = {}, inferred = new Set<string>();
      for (const t of stats) {
        const person = p.performers.find(x => x.id === t.id)!, kind = kinds.get(t.id)!;
        if (kind === 'pit' || t.distance < .25) continue;
        const declared = move.marchingDirections?.[t.id], direction = declared ?? (kind === 'guard' ? 'any' : t.direction === 'mixed' || t.direction === 'hold' ? 'forward' : t.direction);
        if (!declared && direction !== 'any') inferred.add(`${person.sectionId}:${direction}`);
        const limit = limitFor(profile, kind, direction, tempo); if (!limit) continue;
        const stepsPer5 = 5 / (t.peakStride * pulse);
        if (stepsPer5 + 1e-6 < limit) {
          const key = `${person.sectionId}:${direction}`, e = over[key] ??= { who: [], worst: Infinity, limit, direction };
          e.who.push(person.label); e.worst = Math.min(e.worst, stepsPer5);
        }
      }
      for (const [key, e] of Object.entries(over)) {
        const section = p.sections.find(x => x.id === key.split(':')[0])!.name;
        out.push({ rule: 'step-size', severity: e.worst < e.limit * .9 ? 'warning' : 'info', set: n, performers: e.who, rationale: `${section} ${e.direction === 'any' ? '' : `marching ${e.direction}${inferred.has(key) ? ' (inferred from travel; declare with directions_set)' : ''} `}take up to ${Math.round(e.worst * 10) / 10}-to-5 at ${Math.round(tempo)} steps/min; this profile allows ${e.limit}-to-5 or smaller. About ${Math.ceil(move.counts * e.limit / e.worst - 1e-9)} counts would fit this travel (the move has ${move.counts}); or cut the longest travel by ${Math.ceil((1 - e.worst / e.limit) * 100)}%, reassign, or declare a slide.`, data: { tempo: Math.round(tempo), worstStepsPer5: Math.round(e.worst * 10) / 10, limitStepsPer5: e.limit, countsNeeded: Math.ceil(move.counts * e.limit / e.worst - 1e-9), travelCutPercent: Math.ceil((1 - e.worst / e.limit) * 100) } });
      }
      // Holds with no visual change.
      const still = stats.every(t => t.distance < .05);
      if (still && move.counts > profile.hold.maxStaticCounts) out.push({ rule: 'long-hold', severity: 'info', set: n, performers: [], rationale: `Nobody moves for ${move.counts} counts. Long holds read as static unless body, equipment or staging carries the moment.`, data: { counts: move.counts } });
      // Guard equipment room while moving.
      const guardIds = new Set(p.performers.filter(x => kinds.get(x.id) === 'guard').map(x => x.id));
      if (guardIds.size) {
        const near = moveConflicts(p, i - 1, 4, profile.guard.moveMinimumYards).filter(c => guardIds.has(c.a) || guardIds.has(c.b));
        if (near.length) out.push({ rule: 'guard-spacing-move', severity: 'warning', set: n, performers: [...new Set(near.flatMap(c => [label.get(c.a)!, label.get(c.b)!]))].slice(0, 20), rationale: `${near.length} pair(s) with guard come within ${profile.guard.moveMinimumYards} yd during the move (closest ${Math.round(near[0].distance * 100) / 100} yd at count ${Math.round(near[0].at * 4) / 4}); equipment needs room.` });
      }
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
      const front = marching.filter(x => pos[x.id].y > p.field.height - profile.frontSideline.marchingClearanceYards);
      if (front.length) out.push({ rule: 'front-sideline', severity: 'warning', set: n, performers: front.map(x => x.label).slice(0, 20), rationale: `${front.length} marching member(s) within ${profile.frontSideline.marchingClearanceYards} yd of the front sideline crowd the front ensemble and block its sightline.` });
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
    const tempoHere = tempoAt(p, setStartCount(p, i)) / pulseAt(p, setStartCount(p, i)), phaseLimit = (profile.phasing?.bands ?? [[120, 16], [160, 13], [400, 11]]).find(([max]) => tempoHere <= max)?.[1];
    if (battery.length >= 3 && winds.length >= 4 && phaseLimit) {
      // Front-to-back separation of the medians: what the audience hears as drums and horns arriving apart.
      const median = (v: number[]) => { const a = [...v].sort((x, y) => x - y); return a[Math.floor(a.length / 2)]; };
      const by = median(battery.map(x => pos[x.id].y)), wy = median(winds.map(x => pos[x.id].y)), gap = Math.abs(wy - by);
      if (gap > phaseLimit) out.push({ rule: 'phasing', severity: 'warning', set: n, performers: [], rationale: `The battery stands ${Math.round(gap * 10) / 10} yd ${by < wy ? 'behind' : 'in front of'} the winds (front to back, median to median) at ${Math.round(tempoHere)} counts/min; past about ${phaseLimit} yd at this tempo drums and horns reach the audience apart and the winds hear the battery late. Bring the battery within ${phaseLimit} yd${by < wy ? ' behind the winds' : ''}, or thin the texture here.`, data: { yards: Math.round(gap * 10) / 10, limit: phaseLimit, tempo: Math.round(tempoHere) } });
    }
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
  // Sections parked for long stretches.
  const staticLimit = profile.hold.maxSectionStaticCounts ?? profile.hold.maxStaticCounts * 1.5;
  for (const sec of p.sections) {
    const people = marching.filter(x => x.sectionId === sec.id); if (people.length < 2 || !p.moves.length) continue;
    const guard = kinds.get(people[0].id) === 'guard', limit = staticLimit * (guard ? 1.5 : 1);
    let from = -1, counts = 0;
    const flush = (endMove: number) => {
      const lastSet = endMove + 1;
      if (from >= 0 && counts > limit && which.some(k => k >= from && k <= lastSet)) out.push({ rule: 'section-static', severity: 'warning', set: lastSet + 1, performers: people.map(x => x.label).slice(0, 12), rationale: `${sec.name} hold their dots from Set ${from + 1} to Set ${lastSet + 1} (${counts} counts)${guard ? ', equipment work or not' : ''}. A section parked that long drops out of the picture; re-stage it every phrase or two.`, data: { fromSet: from + 1, toSet: lastSet + 1, counts } });
      from = -1; counts = 0;
    };
    for (let m = 0; m < p.moves.length; m++) {
      const still = people.filter(x => !travels(p, m, x.id)).length >= .8 * people.length;
      if (still) { if (from < 0) from = m; counts += p.moves[m].counts; } else flush(m - 1);
    }
    flush(p.moves.length - 1);
  }
  // The same picture moved or resized across several sets.
  if (marching.length >= 4) {
    const shapes = p.sets.map(set => normalized(marching.map(x => set.positions[x.id]))), tol = profile.repeat.shapeTolerance ?? .06, minCounts = profile.repeat.minCounts ?? 32;
    const alike = (a: number, b: number) => Math.sqrt(shapes[a].reduce((acc, q, k) => acc + dist2(q, shapes[b][k]), 0) / shapes[a].length) < tol;
    for (let k = 0; k < p.sets.length - 1;) {
      let j = k; while (j + 1 < p.sets.length && alike(j, j + 1)) j++;
      const counts = p.moves.slice(k, j).reduce((a, m) => a + m.counts, 0);
      if (j - k >= 2 && counts >= minCounts && which.some(x => x > k && x <= j)) out.push({ rule: 'repeated-picture', severity: 'warning', set: j + 1, performers: [], rationale: `Sets ${k + 1}–${j + 1} keep one picture, only moved or resized, for ${counts} counts. Develop it: change the shape, the depth or who leads, or let a section break out.`, data: { fromSet: k + 1, toSet: j + 1, counts } });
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
    inputSchema: S.obj({ session: S.str('Session ID.'), profile: S.enum(Object.keys(PROFILES)), profilePath: S.str('A custom profile JSON file (same shape as squidware://profiles/<name>).'), sets: { description: 'Sets to lint (default all).' }, features: S.arr(S.obj({ sets: S.arr({ type: ['integer', 'string'] }), members: { description: 'Featured performers/sections.' } }, ['sets', 'members']), 'Musical features: sections that should read as one group in these sets.'), exceptions: S.arr(S.obj({ rule: S.str(), sets: S.arr(S.int()), performers: S.arr(S.str()), reason: S.str() }, ['rule', 'reason'])) }, ['session']),
    annotations: { readOnlyHint: true },
    run(args, ctx) {
      const s = sessionOf(ctx, args);
      let profile: LintProfile;
      if (args.profilePath) { const full = path.resolve(ctx.cwd, String(args.profilePath)); if (!fs.existsSync(full)) throw new ToolError(`No profile at ${full}.`); profile = { ...PROFILES['dci-world-class'], ...JSON.parse(fs.readFileSync(full, 'utf8')) }; }
      else profile = PROFILES[String(args.profile ?? (isCustomSurface(s.project.field) ? 'indoor' : s.project.field.preset === 'high-school' ? 'high-school' : 'dci-world-class'))];
      profile = { ...profile, exceptions: [...profile.exceptions, ...((args.exceptions ?? []) as LintProfile['exceptions'])] };
      const setsArg = args.sets === undefined || args.sets === 'all' ? undefined : (Array.isArray(args.sets) ? args.sets : [args.sets]).map(v => setIndex(s.project, v));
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
