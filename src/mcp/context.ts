// Shared tool plumbing: the session store, set/move facts in drill terms, and safe edits that keep paths consistent.
import { tempoAt } from '../tempo';
import { countToSeconds, setStartCount, totalCounts } from '../domain';
import { compileScore, scorePosition } from '../score';
import { naturalCompare } from '../authoring/assignment';
import { resolveMembers, setIndex, type MemberInput } from './resolve';
import { Sessions, detachMoved, type Session } from './session';
import { syncMusic } from './timing';
import type { Move, Performer, Point, Project } from '../types';

export interface Context { sessions: Sessions; cwd: string }
export const createContext = (cwd = process.cwd()): Context => ({ sessions: new Sessions(), cwd });

export const sessionOf = (ctx: Context, args: Record<string, unknown>) => ctx.sessions.get(args.session);
export const who = (s: Session, positions?: Record<string, Point>) => ({ roles: s.roles, fixed: s.fixed, positions, set: s.project.sets.find(x => x.positions === positions),
  staging: !!positions && !!s.staging && Object.entries(s.staging).every(([id, q]) => s.fixed.has(id) || (positions[id] && positions[id].x === q.x && positions[id].y === q.y)) });
/** Resolves selectors; position filters (@side1, @front…), form: and route: read `positions` (default: Set 1). */
export const members = (s: Session, input: unknown, label = 'members', positions?: Record<string, Point>) => resolveMembers(s.project, input as MemberInput, who(s, positions ?? s.project.sets[0]?.positions), label);
export const labels = (people: readonly Performer[], limit = 60) => { const list = people.map(p => p.label); return list.length > limit ? `${list.slice(0, limit).join(', ')} … (+${list.length - limit})` : list.join(', '); };
export const byLabel = (project: Project) => { const m = new Map(project.performers.map(p => [p.id, p])); return (id: string) => m.get(id)?.label ?? id; };

/** Measure and beat for a count, when the project has a score map (or the default 4/4 bars). */
export function measureOf(project: Project, count: number): { measure: number; beat: number; mark: string } | undefined {
  try { const p = scorePosition(compileScore(project), count); return { measure: p.measure, beat: Math.round(p.beat * 1000) / 1000, mark: p.mark }; } catch { return undefined; }
}
/** Everything a drill writer reads off a set: number, name, arrival count, measure, seconds and the incoming move. */
export function setFacts(project: Project, index: number) {
  const set = project.sets[index], arrival = setStartCount(project, index), move = index ? project.moves[index - 1] : undefined;
  const m = measureOf(project, arrival);
  return {
    number: index + 1, id: set.id, name: set.name, arrivalCount: arrival,
    ...(m ? { measure: m.measure, beat: m.beat, ...(m.mark ? { rehearsal: m.mark } : {}) } : {}),
    seconds: Math.round(countToSeconds(project, arrival) * 1000) / 1000,
    ...(move ? { counts: move.counts, tempo: move.tempo, ...(() => { const a = tempoAt(project, arrival - move.counts + .01), b = tempoAt(project, arrival - .01); return Math.abs(a - b) > .5 ? { tempoRamp: `${Math.round(a)}→${Math.round(b)}` } : {}; })(), transition: move.transition } : { opening: true }),
    ...(set.notes ? { notes: set.notes.length > 160 ? `${set.notes.slice(0, 157)}…` : set.notes } : {}),
    ...(set.liveFormations?.length ? { forms: set.liveFormations.map(f => `${f.name} (${f.kind}, ${f.members.length})`) } : {}),
    ...(move?.groupMotions?.length ? { groupMotions: move.groupMotions.map(g => `${g.name} (${g.mode}, ${g.members.length})`) } : {}),
    ...(move && Object.keys(move.paths).length ? { authoredPaths: Object.keys(move.paths).length } : {}),
  };
}
export const showLength = (project: Project) => ({ sets: project.sets.length, counts: totalCounts(project), seconds: Math.round(countToSeconds(project, totalCounts(project)) * 10) / 10 });

/** A candidate edit on a deep copy; commit validates and applies the music timeline. */
export function edit(s: Session, label: string, mutate: (draft: Project) => void | string[]): { project: Project; notes: string[] } {
  const draft = structuredClone(s.project);
  const notes = mutate(draft) || [];
  const project = s.commit(label, draft, s.music ? p => syncMusic(p, s.music!) : undefined);
  return { project, notes };
}

/**
 * Moves dots in one set. Members leave any live formation they no longer match; incoming individual paths for moved
 * members are cleared (they were drawn for the old destination) and group movement touching them in either adjacent
 * move is removed. Returns notes describing what was cleared.
 */
export function placeDots(draft: Project, index: number, updates: Record<string, Point>, options: { keepPaths?: boolean } = {}): string[] {
  const notes: string[] = [];
  const set = draft.sets[index], before = { ...set.positions };
  const moved = Object.keys(updates).filter(id => { const a = before[id], b = updates[id]; return !a || Math.abs(a.x - b.x) > 1e-12 || Math.abs(a.y - b.y) > 1e-12; });
  for (const [id, p] of Object.entries(updates)) set.positions[id] = { x: p.x, y: p.y };
  draft.sets[index] = detachMoved(set, before);
  if (!moved.length) return notes;
  const movedSet = new Set(moved), label = byLabel(draft);
  const incoming = index > 0 ? draft.moves[index - 1] : undefined, outgoing = draft.moves[index];
  if (incoming && !options.keepPaths) {
    const cleared = moved.filter(id => incoming.paths[id]);
    cleared.forEach(id => delete incoming.paths[id]);
    if (cleared.length) notes.push(`Cleared ${cleared.length} incoming path(s) drawn for the old dots: ${cleared.map(label).slice(0, 20).join(', ')}.`);
  }
  for (const move of [incoming, outgoing]) {
    if (!move?.groupMotions?.length) continue;
    const removed = move.groupMotions.filter(g => g.members.some(id => movedSet.has(id)));
    if (removed.length) {
      move.groupMotions = move.groupMotions.filter(g => !removed.includes(g));
      if (!move.groupMotions.length) delete move.groupMotions;
      notes.push(`Removed group movement ${removed.map(g => `“${g.name}”`).join(', ')} in the move ${move === incoming ? 'into' : 'out of'} this set; its members now travel straight. Re-run group_motion if you still want it.`);
    }
  }
  return notes;
}

export function moveIndexForSet(project: Project, ref: unknown): number {
  const index = setIndex(project, ref);
  if (index === 0) throw new Error('Set 1 is the opening picture; it has no incoming move. Name the destination set of the move.');
  return index - 1;
}
export const sortedLabels = (people: Performer[]) => [...people].sort((a, b) => naturalCompare(a.label, b.label));
export const isMoving = (move: Move, project: Project, index: number, id: string) => {
  const a = project.sets[index].positions[id], b = project.sets[index + 1].positions[id];
  return !!move.paths[id] || !!move.groupMotions?.some(g => g.members.includes(id)) || a.x !== b.x || a.y !== b.y;
};
