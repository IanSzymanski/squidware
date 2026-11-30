// Editing sessions: one validated project snapshot per session, named undo/redo, and the imported music timeline.
import { validateProject } from '../domain';
import { pruneAssignmentConstraints } from '../assignmentConstraints';
import { ToolError } from './server';
import type { Point, DrillSet, Project } from '../types';

export interface MusicTimeline {
  source: string; totalCounts: number; firstMeasure: number; pickupCounts: number;
  meter: { numerator: number; denominator: number; grouping: number[] };
  meters: { count: number; meter: { numerator: number; denominator: number; grouping: number[] } }[];
  tempo: { startCount: number; endCount: number; startTempo: number; endTempo: number }[];
  holds: { count: number; seconds: number }[];
  marks: { count: number; label: string }[];
  /** Optional measured times (seconds after the recording offset) for chosen counts. */
  anchors: { count: number; seconds: number }[];
  /** Extra anchors always applied (movement downbeats, big hits). */
  movements: { title: string; startCount: number; counts: number }[];
  /** Exact recording time of any count, when the source provides it. */
  times?: number[];
}
export interface HistoryEntry { label: string; project: Project; time: number }
export interface FindingRecord { id: string; moveIndex: number; issue: import('../types').TransitionIssue; data: Record<string, unknown> }
export interface Suggestion { id: string; label: string; project: Project; moveIndex: number; summary: Record<string, unknown> }

const HISTORY_LIMIT = 40;

/** Turns codec messages into {path, message}: "Invalid project: moves[3].counts must be…" gives path moves[3].counts. */
export function structuredError(e: unknown, fallbackPath = ''): { path: string; message: string } {
  const message = (e as Error)?.message ?? String(e);
  const m = /^Invalid project:\s+(\S+)\s+([\s\S]*)$/.exec(message);
  if (m) return { path: m[1].replace(/:$/, ''), message: m[2] };
  return { path: fallbackPath, message };
}

export class Session {
  history: HistoryEntry[] = [];
  future: HistoryEntry[] = [];
  music?: MusicTimeline;
  roles: Record<string, string> = {};
  /** Performers that stay put unless named explicitly (a front ensemble on the sideline). */
  fixed = new Set<string>();
  /** The staging block cast_create stands everyone in; position filters on it would split arbitrarily. */
  staging?: Record<string, Point>;
  /** The drill_lint profile every stride check judges by, move by move at that move's tempo (rules_set profile). */
  strideProfile?: string;
  findings = new Map<string, FindingRecord>();
  suggestions = new Map<string, Suggestion>();
  audio?: { path: string; name: string; size: number };
  revision = 0;
  constructor(readonly id: string, public project: Project, public path?: string) {}

  /** Validates a whole candidate project and makes it current; on failure the session is unchanged. */
  commit(label: string, candidate: Project, sync?: (p: Project) => Project): Project {
    let next = candidate;
    try {
      if (sync) next = sync(next);
      next = validateProject(next);
    } catch (e) {
      const err = structuredError(e);
      throw new ToolError(`${label} was not applied: ${err.path ? `${err.path} ` : ''}${err.message}`, { errors: [err] });
    }
    this.history.push({ label, project: this.project, time: Date.now() });
    if (this.history.length > HISTORY_LIMIT) this.history.shift();
    this.future = [];
    this.project = next;
    this.revision++;
    this.findings.clear();
    this.suggestions.clear();
    return next;
  }
  undo(steps = 1): string[] {
    const labels: string[] = [];
    for (let i = 0; i < steps && this.history.length; i++) {
      const entry = this.history.pop()!;
      this.future.push({ label: entry.label, project: this.project, time: Date.now() });
      this.project = entry.project; labels.push(entry.label);
    }
    if (labels.length) { this.revision++; this.findings.clear(); this.suggestions.clear(); }
    return labels;
  }
  redo(steps = 1): string[] {
    const labels: string[] = [];
    for (let i = 0; i < steps && this.future.length; i++) {
      const entry = this.future.pop()!;
      this.history.push({ label: entry.label, project: this.project, time: Date.now() });
      this.project = entry.project; labels.push(entry.label);
    }
    if (labels.length) { this.revision++; this.findings.clear(); this.suggestions.clear(); }
    return labels;
  }
}

export class Sessions {
  private map = new Map<string, Session>();
  private next = 1;
  create(project: Project, path?: string): Session {
    const session = new Session(`s${this.next++}`, project, path);
    this.map.set(session.id, session);
    return session;
  }
  get(id: unknown): Session {
    const s = typeof id === 'string' ? this.map.get(id) : undefined;
    if (!s) throw new ToolError(`Unknown session ${JSON.stringify(id)}. Open sessions: ${[...this.map.keys()].join(', ') || 'none'}. Use project_open or project_create.`);
    return s;
  }
  close(id: string) { return this.map.delete(id); }
  list() { return [...this.map.values()]; }
}

/** Removes from live formations every member whose dot changed, as the editor does for direct position edits. */
export function detachMoved(set: DrillSet, before: Record<string, { x: number; y: number }>): DrillSet {
  if (!set.liveFormations?.length) return set;
  const shapes = set.liveFormations.flatMap(shape => {
    const members = shape.members.filter(({ performerId }) => {
      const a = before[performerId], b = set.positions[performerId];
      return !!a && !!b && a.x === b.x && a.y === b.y;
    });
    if (members.length === shape.members.length) return [shape];
    if (!members.length) return [];
    const constraints = shape.assignmentConstraints ? pruneAssignmentConstraints(shape.assignmentConstraints, members) : undefined;
    const { assignmentConstraints: _c, ...rest } = shape;
    return [{ ...rest, members, ...(constraints ? { assignmentConstraints: constraints } : {}), ...(shape.scatter ? { scatter: { ...shape.scatter, pinnedSlots: shape.scatter.pinnedSlots.filter(slot => members.some(m => m.slot === slot)) } } : {}) }];
  });
  const { liveFormations: _old, ...plain } = set;
  return shapes.length ? { ...plain, liveFormations: shapes } : plain;
}
