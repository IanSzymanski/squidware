// Clearing a lint close pass: the timing, path and dot changes that could part one pair, alone and two at a time, screened
// against everyone in the move by the lint's own passing distances. The caller validates the best with the full checks.
import { effectiveMove } from '../groupMotion';
import { sampleMovement } from '../movementPaths';
import { bowWindowPath, windowPath } from '../authoring/paths';
import { dist } from '../authoring/geometry';
import { timingOnly } from './transit';
import type { PerformerPath, Point, Project } from '../types';

/** One member's new travel: a path (null: straight over the whole move) and/or a new dot. */
export interface Change { id: string; path?: PerformerPath | null; dot?: Point }
export interface PassFix { changes: Change[]; text: string; parts: string[]; pair: string; before: number; after: number; delta: number; /** A member timed 4 counts or more away from the form it travels with. */ lone?: boolean }
export interface SearchBase {
  project: Project; mi: number;
  /** The closest a pair may pass by the lint (0: not judged). */
  passing: (a: string, b: string) => number;
  /** A member's step limit in yards per count for travel from their dot in the set before to `to`. */
  limit: (id: string, to: Point) => number;
  /** The group a member's timing can move with: their form at the destination, else their section. */
  groupOf: (id: string) => { name: string; ids: string[] } | undefined;
  label: (id: string) => string;
  /** Members whose travel may change (not in group movement, not fixed). */
  free: (id: string) => boolean;
  field: Project['field'];
}
export interface PassSearch extends SearchBase {
  /** The pairs to part (performer ids). */
  pairs: [string, string][];
}
export interface StepSearch extends SearchBase {
  /** The members over their step limit. */
  members: string[];
  /** Counts in the move's longest step, to read a stride as steps per 5 yards. */
  group: number;
  /** A member's section name, to name part of a form that leaves together. */
  sectionOf: (id: string) => string;
}

const PER_COUNT = 8;
type Track = { p: Float64Array; x0: number; x1: number; y0: number; y1: number };

export interface PassSearchResult {
  fixes: PassFix[];
  /** Per pair (or member), the most room any change found without making the move worse, cleared or not. */
  nearest: Map<string, { after: number; need: number; text: string }>;
  /** Step search: each member's stride now and the limit, in steps per 5 yards. */
  measured?: Map<string, { now: number; need: number }>;
}

/** The sampled tracks, the screen against everyone in the move, and the timing helpers both searches share. */
function kit(o: SearchBase) {
  const { project, mi } = o, move = project.moves[mi], eff = effectiveMove(project, mi), C = move.counts, N = Math.max(8, Math.round(C * PER_COUNT));
  const from = project.sets[mi].positions, to = project.sets[mi + 1].positions;
  const everyone = project.performers.map(p => p.id).filter(id => from[id] && to[id]);
  const track = (id: string, path: PerformerPath | undefined, dot: Point): Track => {
    const p = new Float64Array(2 * (N + 1)); let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let k = 0; k <= N; k++) { const q = sampleMovement(from[id], dot, path, C * k / N, C, eff.transition); p[2 * k] = q.x; p[2 * k + 1] = q.y; x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
    return { p, x0, x1, y0, y1 };
  };
  const base = new Map(everyone.map(id => [id, track(id, eff.paths[id], to[id])]));
  const reach = 1.25;
  const closest = (A: Track, B: Track) => {
    if (B.x0 > A.x1 + reach || A.x0 > B.x1 + reach || B.y0 > A.y1 + reach || A.y0 > B.y1 + reach) return Infinity;
    let m = Infinity; for (let k = 0; k < A.p.length; k += 2) { const dx = A.p[k] - B.p[k], dy = A.p[k + 1] - B.p[k + 1], d = dx * dx + dy * dy; if (d < m) m = d; }
    return Math.sqrt(m);
  };
  // What a pair costs, as the lint counts it: inside its passing distance, how far inside, and a near collision.
  type Cost = { pass: number; depth: number; near: number };
  const cost = (d: number, t: number): Cost => ({ pass: t > 0 && d < t - 1e-6 ? 1 : 0, depth: t > 0 && d < t ? t - d : 0, near: d < .5 ? 1 : 0 });
  const baseCost = new Map<string, Cost>();
  const pairCost = (a: string, b: string) => { const k = a < b ? `${a}|${b}` : `${b}|${a}`; let v = baseCost.get(k); if (v === undefined) { v = cost(closest(base.get(a)!, base.get(b)!), o.passing(a, b)); baseCost.set(k, v); } return v; };
  // How a set of changes moves the close passes, their depth and the near collisions of every pair it touches.
  const screen = (tracks: Map<string, Track>) => {
    const out = { passes: 0, depth: 0, near: 0 };
    for (const [x, tx] of tracks) for (const y of everyone) {
      if (y === x) continue;
      const ty = tracks.get(y);
      if (ty && y < x) continue;
      const now = cost(closest(tx, ty ?? base.get(y)!), o.passing(x, y)), was = pairCost(x, y);
      out.passes += now.pass - was.pass; out.depth += now.depth - was.depth; out.near += now.near - was.near;
    }
    return out;
  };
  // A member's travel window: the whole move, or the one window of a member who already holds then goes.
  const windowOf = (id: string): [number, number] | undefined => {
    const path = move.paths[id]; if (!path) return [0, C];
    if (!timingOnly(path)) return undefined;
    const go = path.segments.filter(s => s.kind === 'line'); return go.length === 1 ? [go[0].startCount, go[0].endCount] : undefined;
  };
  const moves = (id: string) => dist(from[id], to[id]) > 1e-6;
  // Peak speed of a sampled track, in yards per count.
  const speed = (t: Track) => { let m = 0; for (let k = 2; k < t.p.length; k += 2) m = Math.max(m, Math.hypot(t.p[k] - t.p[k - 2], t.p[k + 1] - t.p[k - 1])); return m * N / C; };
  const within = (id: string, t: Track, dot: Point) => speed(t) <= o.limit(id, dot) * 1.001 + 1e-9;
  const pathFor = (w: [number, number]) => w[0] < 1e-9 && w[1] > C - 1e-9 ? null : windowPath(w[0], w[1], C);
  const counts = (n: number) => `${Math.round(n * 100) / 100} count${Math.abs(n - 1) < 1e-9 ? '' : 's'}`;
  const timing = (who: string, w: [number, number], was: [number, number], plural = false) => {
    if (was[0] < 1e-9 && was[1] > C - 1e-9) {
      if (w[1] > C - 1e-9) return `${who} hold${plural ? '' : 's'} ${counts(w[0])}, then go${plural ? '' : 'es'}`;
      if (w[0] < 1e-9) return `${who} arrive${plural ? '' : 's'} ${counts(C - w[1])} early`;
    }
    return `${who} travel${plural ? '' : 's'} counts ${Math.round(w[0] * 100) / 100}–${Math.round(w[1] * 100) / 100} (was ${Math.round(was[0] * 100) / 100}–${Math.round(was[1] * 100) / 100})`;
  };
  return { move, C, N, from, to, track, base, closest, screen, windowOf, moves, speed, within, pathFor, timing, counts };
}
interface Option { changes: Change[]; text: string; tracks: Map<string, Track>; kind: 'time' | 'bow' | 'dot' | 'group' | 'straight'; who: string; w?: [number, number]; size: number; lone?: boolean }

export function searchPassFixes(o: PassSearch): PassSearchResult {
  const { move, C, from, to, track, base, closest, screen, windowOf, moves, within, pathFor, timing } = kit(o);
  const windows = (w: [number, number]): [number, number][] => {
    const out: [number, number][] = [];
    for (const d of [1, 2, 3, 4, 5, 6, 8]) for (const [a, b] of [[w[0] + d, w[1]], [w[0], w[1] - d], [w[0] - d, w[1]], [w[0], w[1] + d], [w[0] + d, w[1] + d], [w[0] - d, w[1] - d]] as [number, number][]) {
      if (a < -1e-9 || b > C + 1e-9 || b - a < 1 - 1e-9) continue;
      if (!out.some(x => Math.abs(x[0] - a) < 1e-9 && Math.abs(x[1] - b) < 1e-9)) out.push([a, b]);
    }
    return out;
  };
  // One member of a form travelling together, timed 4 counts or more away from it, reads from the box as a mistake.
  const lone = (id: string, w: [number, number], nw: [number, number]) => {
    const g = o.groupOf(id); if (!g || Math.max(Math.abs(nw[0] - w[0]), Math.abs(nw[1] - w[1])) < 4 - 1e-9) return false;
    return g.ids.filter(x => x !== id && o.free(x) && moves(x) && (() => { const xw = windowOf(x); return !!xw && Math.abs(xw[0] - w[0]) < 1e-9 && Math.abs(xw[1] - w[1]) < 1e-9; })()).length >= 2;
  };
  const single = (id: string): Option[] => {
    const out: Option[] = [], w = windowOf(id), name = o.label(id);
    if (!o.free(id) || !moves(id)) return out;
    if (w) {
      for (const nw of windows(w)) {
        const path = pathFor(nw), t = track(id, path ?? undefined, to[id]);
        if (within(id, t, to[id])) out.push({ changes: [{ id, path }], text: timing(name, nw, w), tracks: new Map([[id, t]]), kind: 'time', who: id, w: nw, size: 1, lone: lone(id, w, nw) });
      }
      for (const off of [.5, -.5, .75, -.75, 1, -1, 1.25, -1.25, 1.5, -1.5, 2, -2, 3, -3]) {
        const path = bowWindowPath(from[id], to[id], off, w[0], w[1], C, o.field); if (!path) continue;
        const t = track(id, path, to[id]);
        if (within(id, t, to[id])) out.push({ changes: [{ id, path }], text: `${name} bows ${Math.abs(off)} yd to the ${off > 0 ? 'left' : 'right'} of travel`, tracks: new Map([[id, t]]), kind: 'bow', who: id, w, size: 1 });
      }
    }
    // The last few tenths: the dot moves sideways off the other's line, or back along the travel.
    const d = dist(from[id], to[id]), side = { x: -(to[id].y - from[id].y) / d, y: (to[id].x - from[id].x) / d }, back = { x: -(to[id].x - from[id].x) / d, y: -(to[id].y - from[id].y) / d };
    for (const [v, off, what] of [[side, .3, 'left'], [side, -.3, 'right'], [side, .6, 'left'], [side, -.6, 'right'], [back, .3, 'back'], [back, .6, 'back']] as [Point, number, string][]) {
      const dot = { x: to[id].x + v.x * off, y: to[id].y + v.y * off }, t = track(id, move.paths[id], dot);
      if (within(id, t, dot)) out.push({ changes: [{ id, dot }], text: what === 'back' ? `${name}'s dot comes ${off} yd back along the travel` : `${name}'s dot moves ${Math.abs(off)} yd to the ${what} of travel`, tracks: new Map([[id, t]]), kind: 'dot', who: id, size: 1 });
    }
    // The member's whole form (or section) moves its timing together, so the form keeps its shape on the way.
    const g = o.groupOf(id), gw = w;
    if (g && gw && g.ids.length > 1) {
      const ids = g.ids.filter(x => o.free(x) && moves(x) && (() => { const xw = windowOf(x); return !!xw && Math.abs(xw[0] - gw[0]) < 1e-9 && Math.abs(xw[1] - gw[1]) < 1e-9; })());
      if (ids.length > 1) for (const nw of windows(gw).filter(x => (x[0] >= gw[0] - 1e-9 && x[1] <= gw[1] + 1e-9))) {
        const path = pathFor(nw), tracks = new Map(ids.map(x => [x, track(x, path ?? undefined, to[x])]));
        if (ids.every(x => within(x, tracks.get(x)!, to[x]))) out.push({ changes: ids.map(x => ({ id: x, path })), text: timing(`${g.name} (${ids.length})`, nw, gw, true), tracks, kind: 'group', who: id, w: nw, size: ids.length });
      }
    }
    return out;
  };
  const merged = (a: Option, b: Option): Option | undefined => {
    if ([...a.tracks.keys()].some(id => b.tracks.has(id))) return undefined;
    return { changes: [...a.changes, ...b.changes], text: `${a.text}; ${b.text}`, tracks: new Map([...a.tracks, ...b.tracks]), kind: a.kind, who: a.who, size: a.size + b.size, lone: a.lone || b.lone };
  };
  const out: PassFix[] = [], nearest = new Map<string, { after: number; need: number; text: string }>();
  for (const [a, b] of o.pairs) {
    const t = o.passing(a, b), was = closest(base.get(a)!, base.get(b)!), pair = `${o.label(a)}/${o.label(b)}`;
    const sep = (x: Option) => closest(x.tracks.get(a) ?? base.get(a)!, x.tracks.get(b) ?? base.get(b)!);
    type Scored = Option & { passes: number; depth: number; near: number; after: number; elsewhere: number };
    // elsewhere: close passes added or cleared beyond this pair.
    const score = (x: Option): Scored => { const sc = screen(x.tracks), after = sep(x); return { ...x, ...sc, after, elsewhere: sc.passes - ((after < t - 1e-6 ? 1 : 0) - 1) }; };
    const singles = [...single(a), ...single(b)].map(score);
    // Two changes together: the best of each side, and a member's timing with a bow on the new window.
    const helpful = singles.filter(x => x.after > was + .02 && x.near <= 0).sort((x, y) => y.after - x.after || x.passes - y.passes || x.depth - y.depth);
    const side = (id: string) => helpful.filter(x => x.who === id).slice(0, 8);
    const pairs: Scored[] = [];
    for (const x of side(a)) for (const y of side(b)) { const m = merged(x, y); if (m) pairs.push(score(m)); }
    for (const id of [a, b]) {
      const w = windowOf(id); if (!w || !o.free(id) || !moves(id)) continue;
      const times = helpful.filter(x => x.who === id && x.kind === 'time').slice(0, 4), bows = helpful.filter(x => x.who === id && x.kind === 'bow').slice(0, 4);
      for (const tm of times) for (const bw of bows) {
        const off = Number(/bows ([\d.]+) yd to the (left|right)/.exec(bw.text)?.[1]) * (/to the left/.test(bw.text) ? 1 : -1);
        const path = bowWindowPath(from[id], to[id], off, tm.w![0], tm.w![1], C, o.field); if (!path) continue;
        const tr = track(id, path, to[id]); if (!within(id, tr, to[id])) continue;
        pairs.push(score({ changes: [{ id, path }], text: `${tm.text}, bowing ${Math.abs(off)} yd to the ${off > 0 ? 'left' : 'right'} of travel`, tracks: new Map([[id, tr]]), kind: 'bow', who: id, w: tm.w, size: 1, lone: tm.lone }));
      }
    }
    const tried = [...singles, ...pairs], best = tried.filter(x => x.elsewhere <= 0 && x.near <= 0).sort((x, y) => y.after - x.after)[0];
    // Reported only where it widens the pair; a change that leaves it as close or closer is no lead.
    if (best && best.after > was + .05) nearest.set(pair, { after: best.after, need: t, text: best.text });
    // Cleared in the samples with fewer close passes on the whole and no near collision added: a member kept with its form,
    // then the fewest people changed, the fewest passes, the least depth.
    const cleared = tried.filter(x => x.after >= t + .02 && x.passes < 0 && x.near <= 0).sort((x, y) => Number(!!x.lone) - Number(!!y.lone) || x.size - y.size || x.passes - y.passes || x.depth - y.depth);
    const seen = new Set<string>();
    for (const x of cleared) { if (seen.has(x.text)) continue; seen.add(x.text); out.push({ changes: x.changes, text: x.text, parts: x.text.split('; '), pair, before: was, after: x.after, delta: x.passes + x.depth / 10, ...(x.lone ? { lone: true } : {}) }); if (seen.size >= 10) break; }
  }
  return { fixes: out, nearest };
}

/**
 * Bringing members over their step limit back within it, as a drill writer would: the member's form (or section) leaves
 * earlier together so the departure stays one event, then the member alone, then arriving later (the landing is often the
 * phrase's hit, so it moves last), a bow travelled straight, and the dot up to a yard closer along the travel. Each is
 * screened against everyone in the move by the lint's passing distances; the caller validates the best with the full checks.
 */
export function searchStepFixes(o: StepSearch): PassSearchResult {
  const { move, C, from, to, track, base, screen, windowOf, moves, speed, within, pathFor, counts } = kit(o);
  const per5 = (v: number) => 5 / (Math.max(1e-9, v) * o.group), r1 = (v: number) => Math.round(v * 10) / 10, at = (n: number) => Math.round(n * 100) / 100;
  // In the drill writer's terms: the hold shortened with the landing kept, else a later landing, else the new window.
  const timing = (who: string, w: [number, number], was: [number, number], plural = false) => {
    const s = plural ? '' : 's';
    if (Math.abs(w[1] - was[1]) < 1e-9) return w[0] < 1e-9 ? `${who} leave${s} at the start of the move instead of holding ${counts(was[0])} (landing on count ${at(was[1])} as before)` : `${who} hold${s} ${counts(w[0])} instead of ${at(was[0])} (landing on count ${at(was[1])} as before)`;
    if (Math.abs(w[0] - was[0]) < 1e-9) return `${who} land${s} ${counts(w[1] - was[1])} later, on count ${at(w[1])} of ${at(C)}`;
    return `${who} travel${s} counts ${at(w[0])}–${at(w[1])} (was ${at(was[0])}–${at(was[1])})`;
  };
  const out: PassFix[] = [], nearest = new Map<string, { after: number; need: number; text: string }>(), measured = new Map<string, { now: number; need: number }>();
  // Wider windows, smallest first: leave earlier (the landing kept), arrive later, then both.
  const wider = (w: [number, number]): [number, number][] => {
    const all: [number, number][] = [];
    for (const d of [1, 2, 3, 4, 5, 6, 8, 10, 12, 16]) for (const [a, b] of [[Math.max(0, w[0] - d), w[1]], [w[0], Math.min(C, w[1] + d)], [Math.max(0, w[0] - d), Math.min(C, w[1] + d)]] as [number, number][]) {
      if (a > w[0] + 1e-9 || b < w[1] - 1e-9 || (Math.abs(a - w[0]) < 1e-9 && Math.abs(b - w[1]) < 1e-9)) continue;
      if (!all.some(x => Math.abs(x[0] - a) < 1e-9 && Math.abs(x[1] - b) < 1e-9)) all.push([a, b]);
    }
    const grow = (x: [number, number]) => x[1] - x[0] - (w[1] - w[0]);
    return all.sort((x, y) => grow(x) - grow(y) || Math.abs(x[1] - w[1]) - Math.abs(y[1] - w[1]));
  };
  // A bow: holds around one curve, which can be travelled straight in the same window.
  const bowWindow = (id: string): [number, number] | undefined => {
    const path = move.paths[id]; if (!path) return undefined;
    const go = path.segments.filter(seg => seg.kind !== 'hold');
    return go.length === 1 && go[0].kind === 'cubic' && !go[0].to ? [go[0].startCount, go[0].endCount] : undefined;
  };
  for (const id of o.members) {
    const name = o.label(id), limit = o.limit(id, to[id]), now = speed(base.get(id)!);
    measured.set(id, { now: r1(per5(now)), need: r1(per5(limit)) });
    if (!o.free(id) || !moves(id) || now <= limit * 1.001) continue;
    const ok = within;
    const options: (Option & { rank: number; after: number })[] = [];
    const add = (x: Option, rank: number) => { const t = x.tracks.get(id); if (t) options.push({ ...x, rank, after: speed(t) }); };
    const w = windowOf(id), bw = bowWindow(id);
    if (w) {
      // The form (or section) that leaves with this member moves its window with them.
      const g = o.groupOf(id), mates = g ? g.ids.filter(x => o.free(x) && moves(x) && (() => { const xw = windowOf(x); return !!xw && Math.abs(xw[0] - w[0]) < 1e-9 && Math.abs(xw[1] - w[1]) < 1e-9; })()) : [];
      // Part of a form (one section of it, as a build times them) is named by its section.
      const secs = new Set(mates.map(o.sectionOf)), who = !g || mates.length === g.ids.length || secs.size !== 1 ? g?.name ?? '' : [...secs][0];
      for (const nw of wider(w)) {
        const path = pathFor(nw);
        if (g && mates.length > 1) {
          const tracks = new Map(mates.map(x => [x, track(x, path ?? undefined, to[x])]));
          if (mates.every(x => ok(x, tracks.get(x)!, to[x]))) add({ changes: mates.map(x => ({ id: x, path })), text: timing(`${who} (${mates.length})`, nw, w, true), tracks, kind: 'group', who: id, w: nw, size: mates.length }, 0);
        }
        const t = track(id, path ?? undefined, to[id]);
        if (ok(id, t, to[id])) add({ changes: [{ id, path }], text: timing(name, nw, w), tracks: new Map([[id, t]]), kind: 'time', who: id, w: nw, size: 1 }, 1);
      }
    }
    if (bw) for (const nw of [bw, ...wider(bw)]) {
      const path = pathFor(nw), t = track(id, path ?? undefined, to[id]);
      if (ok(id, t, to[id])) add({ changes: [{ id, path }], text: `${name} travels straight instead of bowing${nw === bw ? '' : `, ${timing(name, nw, bw).replace(`${name} `, '')}`}`, tracks: new Map([[id, t]]), kind: 'straight', who: id, w: nw, size: 1 }, 2);
    }
    // The dot up to a yard closer along the travel, just enough to bring the stride within the limit.
    const d = dist(from[id], to[id]), cut = Math.ceil((d * (1 - limit / now) + .05) * 10) / 10;
    if (cut > 0 && cut <= 1 + 1e-9) {
      const dot = { x: to[id].x - (to[id].x - from[id].x) / d * cut, y: to[id].y - (to[id].y - from[id].y) / d * cut }, t = track(id, move.paths[id], dot);
      if (ok(id, t, dot)) add({ changes: [{ id, dot }], text: `${name}'s dot comes ${cut} yd back along the travel`, tracks: new Map([[id, t]]), kind: 'dot', who: id, size: 1 }, 3);
    }
    const screened = options.map(x => ({ ...x, ...screen(x.tracks) })).filter(x => x.passes <= 0 && x.near <= 0);
    const best = [...screened].sort((x, y) => x.after - y.after)[0] ?? [...options].sort((x, y) => x.after - y.after)[0];
    if (best) nearest.set(name, { after: r1(per5(best.after)), need: r1(per5(limit)), text: best.text });
    // The best of each kind in turn (form, member alone, straight, dot), then the next of each.
    const seen = new Set<string>(), nth = new Map<number, number>(), turn = (x: { rank: number }) => { const n = nth.get(x.rank) ?? 0; nth.set(x.rank, n + 1); return n; };
    const ordered = screened.sort((p, q) => p.rank - q.rank).map(x => ({ x, n: turn(x) })).sort((p, q) => p.n - q.n || p.x.rank - q.x.rank).map(({ x }) => x);
    for (const x of ordered) { if (seen.has(x.text)) continue; seen.add(x.text); out.push({ changes: x.changes, text: x.text, parts: [x.text], pair: name, before: r1(per5(now)), after: r1(per5(x.after)), delta: x.passes + x.depth / 10 }); if (seen.size >= 6) break; }
  }
  return { fixes: out, nearest, measured };
}
