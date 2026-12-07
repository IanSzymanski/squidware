// Cues that keep their place in the music when set boundaries move (a split move, counts borrowed from the move before).
import { setStartCount } from '../domain';
import { CHOREOGRAPHY_LIMITS } from '../choreography';
import { labelRanges, notesWith, readScore, type ScoreCue } from './visualScore';
import type { ChoreographyCue, Project } from '../types';

type Timed<T> = T & { abs0: number; abs1: number };
export interface TakenCues { score: Timed<ScoreCue>[]; choreo: Timed<ChoreographyCue>[] }

/** Takes the cues of the moves into sets first..last out of the project, timed by their counts in the show. */
export function takeCues(project: Project, first: number, last: number): TakenCues {
  const score = readScore(project).filter(c => c.set >= first && c.set <= last).map(c => {
    const t0 = setStartCount(project, c.set - 1);
    return { ...c, abs0: t0 + c.start, abs1: t0 + c.end };
  });
  for (let i = Math.max(1, first); i <= last; i++) project.sets[i] = { ...project.sets[i], notes: notesWith(project, i, []) };
  const ids = new Set(project.moves.slice(Math.max(0, first - 1), last).map(m => m.id));
  const choreo = (project.choreography ?? []).filter(c => ids.has(c.moveId)).map(c => {
    const t0 = setStartCount(project, project.moves.findIndex(m => m.id === c.moveId));
    return { ...c, abs0: t0 + c.start, abs1: t0 + c.end };
  });
  if (choreo.length) project.choreography = project.choreography!.filter(c => !ids.has(c.moveId));
  return { score, choreo };
}

const r = (n: number) => Math.round(n * 100) / 100;

/**
 * Puts taken cues back into the moves into sets first..last as they now stand. Each keeps its count in the show; one that
 * now crosses a set boundary moves whole into the move holding most of it (clipped only when longer than that move).
 * Returns a line for each cue that moved or was clipped.
 */
export function putCues(project: Project, first: number, last: number, taken: TakenCues): string[] {
  const spans: { i: number; a: number; b: number }[] = [];
  for (let i = Math.max(1, first); i <= last; i++) spans.push({ i, a: setStartCount(project, i - 1), b: setStartCount(project, i) });
  const notes: string[] = [];
  const place = (a0: number, a1: number, what: () => string) => {
    let best = spans[0], most = -Infinity;
    for (const sp of spans) {
      const overlap = a1 > a0 ? Math.min(a1, sp.b) - Math.max(a0, sp.a) : (a0 >= sp.a && a0 <= sp.b ? 0 : -Math.min(Math.abs(a0 - sp.a), Math.abs(a0 - sp.b)));
      if (overlap > most + 1e-9) { most = overlap; best = sp; }
    }
    const L = best.b - best.a;
    let s0 = a0 - best.a, s1 = a1 - best.a, how = '';
    if (s1 - s0 > L + 1e-9) { s0 = Math.max(0, s0); s1 = Math.min(L, s1); how = 'clipped to the move'; }
    else if (s0 < -1e-9) { how = `${r(-s0)} count(s) later`; s1 -= s0; s0 = 0; }
    else if (s1 > L + 1e-9) { how = `${r(s1 - L)} count(s) earlier`; s0 -= s1 - L; s1 = L; }
    if (how) notes.push(`${what()} → the move into ${project.sets[best.i].name ? `“${project.sets[best.i].name}”` : `Set ${best.i + 1}`} at ${r(s0)}–${r(s1)} (${how})`);
    return { set: best.i, start: r(s0), end: r(s1) };
  };
  const bySet = new Map<number, ScoreCue[]>();
  for (const { abs0, abs1, ...c } of taken.score) {
    const at = place(abs0, abs1, () => `${c.kind} ${c.text ?? c.toss ?? ''} (${labelRanges(project, c.performers)})`.replace(/\s+\(/, ' ('));
    bySet.set(at.set, [...(bySet.get(at.set) ?? []), { ...c, set: at.set, start: at.start, end: at.end }]);
  }
  for (const [i, cues] of bySet) project.sets[i] = { ...project.sets[i], notes: notesWith(project, i, [...readScore(project).filter(c => c.set === i), ...cues]) };
  if (taken.choreo.length) {
    const back = taken.choreo.map(({ abs0, abs1, ...c }) => {
      const at = place(abs0, abs1, () => `${c.preset} (${labelRanges(project, c.performerIds)})`), move = project.moves[at.set - 1];
      return { ...c, moveId: move.id, fromSetId: move.fromSetId, toSetId: move.toSetId, start: at.start, end: at.end, transition: Math.max(CHOREOGRAPHY_LIMITS.transitionMin, Math.min(c.transition, (at.end - at.start) / 2)) } as ChoreographyCue;
    });
    project.choreography = [...(project.choreography ?? []), ...back];
  }
  return notes;
}
