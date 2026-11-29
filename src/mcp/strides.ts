// One stride model for every check: a drill_lint profile's tempo bands, judged move by move at that move's tempo and pulse.
import { setStartCount } from '../domain';
import { tempoAt } from '../tempo';
import { DEFAULT_ANALYSIS_RULES, marchingDirection } from '../analysis/rules';
import { PROJECT_LIMITS } from '../projectValidation';
import { sectionKind, type SectionKind } from './cast';
import { pulseAt, trackStats, type TrackStats } from './metrics';
import { PROFILES, limitFor, type LintProfile } from './profiles';
import type { Performer, Project, ProjectAnalysisRules, SectionAnalysisRules, MarchingDirection } from '../types';

export type JudgedDirection = MarchingDirection | 'any';
export interface MoveTempo { countsPerMinute: number; pulse: number; stepsPerMinute: number }
interface Judging { strideProfile?: string; fixed: ReadonlySet<string> }

/** Tempo of a move at its midpoint, in counts and in marching steps per minute (compound meters step on the beat group). */
export function moveTempo(project: Project, moveIndex: number): MoveTempo {
  const mid = setStartCount(project, moveIndex) + project.moves[moveIndex].counts / 2, pulse = pulseAt(project, mid), countsPerMinute = tempoAt(project, mid);
  return { countsPerMinute, pulse, stepsPerMinute: countsPerMinute / pulse };
}
export const profileOf = (s: Judging): LintProfile | undefined => s.strideProfile ? PROFILES[s.strideProfile] : undefined;
export const kindOf = (project: Project, s: Pick<Judging, 'fixed'>, p: Performer): SectionKind => s.fixed.has(p.id) ? 'pit' : sectionKind(project.sections.find(x => x.id === p.sectionId)!);

/** Direction a performer is judged in: declared, then authored facing, then the way they travel. Guard and other sections use the any-direction bands. */
export function judgedDirection(project: Project, moveIndex: number, p: Performer, kind: SectionKind, travel?: TrackStats['direction']): { direction: JudgedDirection; inferred: boolean } {
  if (kind === 'guard' || kind === 'other') return { direction: 'any', inferred: false };
  const core = marchingDirection(project, moveIndex, p.id);
  if (core.direction !== 'unknown') return { direction: core.direction, inferred: false };
  return { direction: travel === 'backward' || travel === 'sideways' ? travel : 'forward', inferred: !!travel && travel !== 'hold' };
}
/** Direction of a straight-line step, as lint infers it from travel. */
export function travelDirection(from: { x: number; y: number }, to: { x: number; y: number }): TrackStats['direction'] {
  const dx = Math.abs(to.x - from.x), dy = to.y - from.y;
  if (dx < 1e-6 && Math.abs(dy) < 1e-6) return 'hold';
  return Math.abs(dy) >= dx ? (dy > 0 ? 'forward' : 'backward') : 'sideways';
}

/** Smallest allowed steps per 5 yards and the matching yards per count for one section kind and direction in one move. */
export function strideLimit(profile: LintProfile, kind: SectionKind, direction: JudgedDirection, tempo: MoveTempo): { stepsPer5: number; ydPerCount: number } | undefined {
  const stepsPer5 = limitFor(profile, kind, direction, tempo.stepsPerMinute);
  return stepsPer5 ? { stepsPer5, ydPerCount: clamp(5 / (stepsPer5 * tempo.pulse)) } : undefined;
}
const clamp = (v: number) => Math.min(PROJECT_LIMITS.analysisThreshold.max, Math.max(PROJECT_LIMITS.analysisThreshold.min, Math.round(v * 1e6) / 1e6));

/**
 * The project as one move is judged when a stride profile is set: per-section stride rules at this move's tempo and pulse,
 * and travel-inferred directions where none is declared or authored, so analysis, fit, repair and lint agree.
 * Without a profile the project's own rules apply unchanged.
 */
const inferredBy = new WeakMap<Project, Set<string>>();
/** Performers whose judged direction was inferred from travel in a project returned by judged(). */
export const inferredIn = (project: Project) => inferredBy.get(project);
export function judged(s: Judging, moveIndex: number, project: Project): Project {
  const profile = profileOf(s);
  if (!profile || moveIndex < 0 || moveIndex >= project.moves.length) return project;
  const rules = judgedRules(s, profile, project, moveIndex), move = project.moves[moveIndex];
  const stats = new Map(trackStats(project, moveIndex, 4).map(t => [t.id, t.direction]));
  const directions: Record<string, MarchingDirection> = { ...move.marchingDirections }, inferred = new Set<string>();
  for (const p of project.performers) {
    if (s.fixed.has(p.id) || directions[p.id]) continue;
    const j = judgedDirection(project, moveIndex, p, kindOf(project, s, p), stats.get(p.id));
    if (j.inferred && j.direction !== 'any') { directions[p.id] = j.direction; inferred.add(p.id); }
  }
  const out = { ...project, analysisRules: rules, moves: project.moves.map((m, i) => i === moveIndex ? { ...m, marchingDirections: directions } : m) };
  inferredBy.set(out, inferred);
  return out;
}
export function judgedRules(s: Judging, profile: LintProfile, project: Project, moveIndex: number): ProjectAnalysisRules {
  const tempo = moveTempo(project, moveIndex), defaults = { ...DEFAULT_ANALYSIS_RULES, ...project.analysisRules?.defaults };
  const sections: SectionAnalysisRules[] = [];
  for (const sec of project.sections) {
    const people = project.performers.filter(x => x.sectionId === sec.id && !s.fixed.has(x.id));
    if (!people.length) continue;
    const kind = sectionKind(sec), loose = kind === 'guard' || kind === 'other';
    const main = strideLimit(profile, kind, loose ? 'any' : 'forward', tempo); if (!main) continue;
    const back = loose ? undefined : strideLimit(profile, kind, 'backward', tempo), side = loose ? undefined : strideLimit(profile, kind, 'sideways', tempo);
    const stored = project.analysisRules?.sections?.find(x => x.sectionId === sec.id)?.minimumSpacing;
    const spacing = kind === 'guard' ? Math.max(profile.guard.moveMinimumYards, stored ?? 0) : stored;
    sections.push({ sectionId: sec.id, maximumStride: main.ydPerCount, ...(spacing ? { minimumSpacing: spacing } : {}),
      ...(back || side ? { directions: { forward: { maximumStride: main.ydPerCount }, ...(back ? { backward: { maximumStride: back.ydPerCount } } : {}), ...(side ? { sideways: { maximumStride: side.ydPerCount } } : {}) } } : {}) });
  }
  return { defaults, sections };
}
/** Per-performer limit in yards per count for a straight step from `from` to `to` in this move (what fit and repair aim under). */
export function stepLimitFor(s: Judging, project: Project, moveIndex: number, p: Performer, from: { x: number; y: number }, to: { x: number; y: number }): number | undefined {
  const profile = profileOf(s); if (!profile) return undefined;
  const kind = kindOf(project, s, p); if (kind === 'pit') return undefined;
  const j = judgedDirection(project, moveIndex, p, kind, travelDirection(from, to));
  return strideLimit(profile, kind, j.direction, moveTempo(project, moveIndex))?.ydPerCount;
}
