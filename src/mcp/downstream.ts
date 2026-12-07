// The cost of an edit beyond the move it was made for: when a call moves dots in a set, the move out of that set changes
// too. Every tool is wrapped so a call that leaves that move worse (lint close passes, step-size warnings, dangers) says so.
import { moveLintWarnings } from './tools/lint';
import { moversOf, tally } from './transit';
import type { Context } from './context';
import type { Session } from './session';
import type { Tool } from './server';
import type { Project } from '../types';

interface Cost { passes: number; steps: number; danger: number; who: string[] }
function costOf(s: Session, project: Project, index: number): Cost {
  const w = moveLintWarnings(s, project, index), step = w.filter(x => x.rule === 'step-size'), pass = w.filter(x => x.rule === 'close-pass');
  const pairs = pass.flatMap(x => ((x.data?.pairs as { pair?: string }[] | undefined) ?? []).map(p => p.pair ?? '')).filter(Boolean);
  return { passes: pass.reduce((a, x) => a + Number(/^(\d+) pair/.exec(x.rationale)?.[1] ?? ((x.data?.pairs as unknown[] | undefined)?.length ?? 0)), 0), steps: step.reduce((a, x) => a + x.performers.length, 0), danger: tally(moversOf(project, index, new Set()), []).danger, who: [...step.flatMap(x => x.performers), ...pairs] };
}
const moved = (a: Project['sets'][number], b: Project['sets'][number]) => Object.keys(b.positions).some(id => { const p = a.positions[id], q = b.positions[id]; return !p || Math.abs(p.x - q.x) > 1e-9 || Math.abs(p.y - q.y) > 1e-9; });

export interface Downstream { set: number; closePasses: [number, number]; stepSize: [number, number]; dangers: [number, number]; heldOldPicture?: boolean }
/** The moves out of the sets an edit moved dots in, where the edit made them worse. */
export function downstreamOf(s: Session, before: Project, after: Project): { text: string; data: Downstream[] } | undefined {
  if (before.sets.length !== after.sets.length || before.sets.some((x, k) => x.id !== after.sets[k].id)) return undefined;
  const out: Downstream[] = [], lines: string[] = [];
  for (let k = 0; k + 1 < after.sets.length; k++) {
    if (!moved(before.sets[k], after.sets[k]) || moved(before.sets[k + 1], after.sets[k + 1])) continue;
    const was = costOf(s, before, k + 1), now = costOf(s, after, k + 1);
    if (now.passes <= was.passes && now.steps <= was.steps && now.danger <= was.danger) continue;
    // The next set may still hold this set's old picture (added as a copy and not placed yet).
    const held = !moved(before.sets[k], before.sets[k + 1]);
    const d: Downstream = { set: k + 2, closePasses: [was.passes, now.passes], stepSize: [was.steps, now.steps], dangers: [was.danger, now.danger], ...(held ? { heldOldPicture: true } : {}) };
    out.push(d);
    const parts = [now.passes > was.passes ? `lint close passes ${was.passes} → ${now.passes}` : '', now.steps > was.steps ? `step-size warnings ${was.steps} → ${now.steps}` : '', now.danger > was.danger ? `dangers ${was.danger} → ${now.danger}` : ''].filter(Boolean);
    const fresh = now.who.filter(x => !was.who.includes(x)).slice(0, 4);
    lines.push(held
      ? `Set ${k + 2} still stands where Set ${k + 1} stood before this edit, so the move into it now travels back (${parts.join(', ')}): place Set ${k + 2} next.`
      : `The move out of Set ${k + 1} (into Set ${k + 2}) got worse: ${parts.join(', ')}${fresh.length ? ` (${fresh.join(', ')})` : ''}. Fix it there: repair_suggest {set: ${k + 2}}, form_place {set: ${k + 2}, fit: true}, or move_schedule {set: ${k + 2}, pattern: "sequence"}.`);
  }
  return out.length ? { text: lines.join(' '), data: out } : undefined;
}

/** The tool, reporting the downstream cost of any call that moves dots in a set followed by another. */
export function withDownstream(tool: Tool<Context>): Tool<Context> {
  return {
    ...tool,
    run: async (args, ctx) => {
      let s: Session | undefined;
      try { s = typeof args.session === 'string' ? ctx.sessions.get(args.session) : undefined; } catch { s = undefined; }
      const before = s?.project, out = await tool.run(args, ctx);
      if (!s || !before || s.project === before) return out;
      const cost = downstreamOf(s, before, s.project);
      if (!cost) return out;
      const data = out.data !== undefined && typeof out.data === 'object' && !Array.isArray(out.data) ? { ...(out.data as object), downstream: cost.data } : out.data ?? { downstream: cost.data };
      return { ...out, summary: `${out.summary} Downstream: ${cost.text}`, data };
    },
  };
}
