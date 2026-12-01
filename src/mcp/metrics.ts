// Movement measurements from the real sampling model (paths, schedules and group movement included).
import { effectiveMove } from '../groupMotion';
import { sampleMovement } from '../movementPaths';
import { resolveAnalysisRules, marchingDirection } from '../analysis/rules';
import { dist } from '../authoring/geometry';
import { compileScore, scoreSpanAt } from '../score';
import type { Move, Point, Project } from '../types';

/** Counts per marching step at a count: 1 in simple meters; compound eighth-note meters step on each beat group (6/8 → 3). */
export function pulseAt(project: Project, count: number): number {
  try {
    const meter = scoreSpanAt(compileScore(project), count).meter;
    if (meter.denominator === 8 && meter.numerator > 3) return meter.numerator / meter.grouping.length;
    if (meter.denominator === 16 && meter.numerator > 3) return meter.numerator / meter.grouping.length / 2;
    return 1;
  } catch { return 1; }
}
/** Counts in the longest marching step at a count: 3 in 2+2+3 or 3+3 (eighths), 1 in simple meters. Steps in uneven
 * meters are not all the same length, and a steady pace makes its biggest step on the longest group. */
export function longestGroupAt(project: Project, count: number): number {
  try {
    const meter = scoreSpanAt(compileScore(project), count).meter, longest = Math.max(...meter.grouping);
    if (meter.denominator === 8 && meter.numerator > 3) return longest;
    if (meter.denominator === 16 && meter.numerator > 3) return longest / 2;
    return 1;
  } catch { return 1; }
}
/** Step size of a stride (yards per count) as drill writers say it, per marching step. */
export const stepText = (ydPerCount: number, pulse = 1, digits = 1) => strideText(ydPerCount * pulse, digits);

export const strideText = (ydPerCount: number, digits = 1) => ydPerCount <= 1e-6 ? 'hold' : `${(Math.round(5 / ydPerCount * 10 ** digits) / 10 ** digits).toString()} to 5`;
export interface TrackStats { id: string; distance: number; peakStride: number; averageStride: number; peakAt: number; direction: 'forward' | 'backward' | 'sideways' | 'hold' | 'mixed' }

/** Positions of every performer at `samples + 1` evenly spaced moments of a move. */
export function moveFrames(project: Project, moveIndex: number, perCount = 4): { counts: number; times: number[]; frames: Record<string, Point>[]; move: Move } {
  const move = effectiveMove(project, moveIndex), from = project.sets[moveIndex].positions, to = project.sets[moveIndex + 1].positions;
  const steps = Math.max(2, Math.min(4096, Math.ceil(move.counts * perCount)));
  const times = Array.from({ length: steps + 1 }, (_, k) => move.counts * k / steps);
  const frames = times.map(t => Object.fromEntries(project.performers.map(p => [p.id, sampleMovement(from[p.id], to[p.id], move.paths[p.id], t, move.counts, move.transition)])));
  return { counts: move.counts, times, frames, move };
}

/** Travel, average and peak stride (yards per count, from short sampled intervals) and the dominant marching direction. */
export function trackStats(project: Project, moveIndex: number, perCount = 8): TrackStats[] {
  const { times, frames } = moveFrames(project, moveIndex, perCount);
  const counts = times.at(-1)!;
  return project.performers.map(p => {
    let distance = 0, peak = 0, peakAt = 0, forward = 0, backward = 0, sideways = 0;
    for (let k = 1; k < frames.length; k++) {
      const a = frames[k - 1][p.id], b = frames[k][p.id], d = dist(a, b), dt = times[k] - times[k - 1];
      distance += d;
      // Peak over a one-count window smooths sampling noise without hiding real bursts.
      if (d / dt > peak) { peak = d / dt; peakAt = (times[k] + times[k - 1]) / 2; }
      const dy = b.y - a.y, dx = Math.abs(b.x - a.x);
      if (Math.abs(dy) >= dx) { if (dy > 0) forward += d; else backward += d; } else sideways += d;
    }
    const total = forward + backward + sideways;
    const direction = total < 1e-6 ? 'hold' : forward / total > .6 ? 'forward' : backward / total > .6 ? 'backward' : sideways / total > .6 ? 'sideways' : 'mixed';
    return { id: p.id, distance, peakStride: peak, averageStride: distance / counts, peakAt, direction };
  });
}

/** Closest approaches below `spacing` between any two performers during a move (grid-hashed per frame). */
export function moveConflicts(project: Project, moveIndex: number, perCount = 4, spacingOverride?: number) {
  const { times, frames } = moveFrames(project, moveIndex, perCount);
  const rules = new Map(project.performers.map(p => [p.id, resolveAnalysisRules(project, moveIndex, p)]));
  const ids = project.performers.map(p => p.id);
  const cell = Math.max(.5, spacingOverride ?? Math.max(...[...rules.values()].map(r => r.minimumSpacing)));
  const best = new Map<string, { a: string; b: string; distance: number; at: number; rule: number }>();
  frames.forEach((frame, k) => {
    const grid = new Map<string, string[]>();
    for (const id of ids) { const p = frame[id], key = `${Math.floor(p.x / cell)},${Math.floor(p.y / cell)}`; const list = grid.get(key); if (list) list.push(id); else grid.set(key, [id]); }
    for (const [key, list] of grid) {
      const [gx, gy] = key.split(',').map(Number);
      for (let dx = 0; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        if (dx === 0 && dy === -1) continue;
        const other = dx === 0 && dy === 0 ? list : grid.get(`${gx + dx},${gy + dy}`); if (!other) continue;
        for (let i = 0; i < list.length; i++) for (let j = other === list ? i + 1 : 0; j < other.length; j++) {
          const a = list[i], b = other[j], d = dist(frame[a], frame[b]);
          const rule = spacingOverride ?? Math.max(rules.get(a)!.minimumSpacing, rules.get(b)!.minimumSpacing);
          if (d >= rule - 1e-9) continue;
          const pair = a < b ? `${a}|${b}` : `${b}|${a}`, old = best.get(pair);
          if (!old || d < old.distance) best.set(pair, { a: a < b ? a : b, b: a < b ? b : a, distance: d, at: times[k], rule });
        }
      }
    }
  });
  return [...best.values()].sort((x, y) => x.distance - y.distance);
}

export function sectionStrides(project: Project, moveIndex: number) {
  const start = project.moves.slice(0, moveIndex).reduce((n, m) => n + m.counts, 0), pulse = pulseAt(project, start + project.moves[moveIndex].counts / 2);
  const stats = trackStats(project, moveIndex), bySection = new Map<string, { peak: number; who: string; average: number }>();
  const performer = new Map(project.performers.map(p => [p.id, p]));
  for (const t of stats) {
    const p = performer.get(t.id)!, entry = bySection.get(p.sectionId);
    if (!entry || t.peakStride > entry.peak) bySection.set(p.sectionId, { peak: t.peakStride, who: p.label, average: Math.max(entry?.average ?? 0, t.averageStride) });
  }
  return project.sections.filter(s => bySection.has(s.id)).map(s => { const e = bySection.get(s.id)!; return { section: s.name, peakStride: round(e.peak), peakStepSize: stepText(e.peak, pulse), largestAverage: stepText(e.average, pulse), who: e.who }; });
}
export const round = (n: number, k = 1000) => Math.round(n * k) / k;
export { marchingDirection };
