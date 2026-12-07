// Transition planning: who passes whom, how closely. Conflicts between timed tracks, a voiced assignment that keeps sections
// together and picks the section order and direction with the fewest close passes, and section sequencing (who leaves first).
import { effectiveMove } from '../groupMotion';
import { sampleMovement } from '../movementPaths';
import { resolveAnalysisRules } from '../analysis/rules';
import { centroid, dist, dist2 } from '../authoring/geometry';
import { minTravelAssignment, naturalCompare } from '../authoring/assignment';
import { compileScore, scoreSpanAt } from '../score';
import { setStartCount } from '../domain';
import { earlyPath, latePath, windowPath } from '../authoring/paths';
import type { Performer, Point, Project } from '../types';

/** A performer's travel through a move: positions at increasing local counts, straight between them. */
export interface Track { t: number[]; p: Point[]; x0: number; x1: number; y0: number; y1: number; /** Start and end when the path is straight on the field (whatever its timing). */ seg?: [Point, Point] }
export interface Mover { id: string; track: Track; spacing: number }

export function track(t: number[], p: Point[]): Track {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const q of p) { if (q.x < x0) x0 = q.x; if (q.x > x1) x1 = q.x; if (q.y < y0) y0 = q.y; if (q.y > y1) y1 = q.y; }
  return { t, p, x0, x1, y0, y1 };
}
export const straightTrack = (a: Point, b: Point, counts: number): Track => ({ ...track([0, counts], [a, b]), seg: [a, b] });
/** Holds on `a` until `start`, travels straight to `b` by `end`, then holds. */
export function timedTrack(a: Point, b: Point, counts: number, start: number, end: number): Track {
  if (start <= 1e-9 && end >= counts - 1e-9) return straightTrack(a, b, counts);
  const t = [0], p = [a];
  if (start > 1e-9) { t.push(start); p.push(a); }
  t.push(end); p.push(b);
  if (end < counts - 1e-9) { t.push(counts); p.push(b); }
  return { ...track(t, p), seg: [a, b] };
}

function at(tr: Track, k: number, time: number): Point {
  const t0 = tr.t[k], t1 = tr.t[k + 1], a = tr.p[k], b = tr.p[k + 1];
  if (t1 - t0 <= 1e-12) return b;
  const u = (time - t0) / (t1 - t0);
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
}
/** Closest approach of two tracks over the same move (both piecewise straight in time). */
export function closest(A: Track, B: Track): { d: number; t: number } {
  let ia = 0, ib = 0, best = Infinity, when = 0, s = 0;
  const end = Math.min(A.t[A.t.length - 1], B.t[B.t.length - 1]);
  while (s < end - 1e-12) {
    while (ia < A.t.length - 2 && A.t[ia + 1] <= s + 1e-12) ia++;
    while (ib < B.t.length - 2 && B.t[ib + 1] <= s + 1e-12) ib++;
    const e = Math.min(A.t[ia + 1], B.t[ib + 1], end);
    const a0 = at(A, ia, s), a1 = at(A, ia, e), b0 = at(B, ib, s), b1 = at(B, ib, e);
    const rx = a0.x - b0.x, ry = a0.y - b0.y, dx = (a1.x - b1.x) - rx, dy = (a1.y - b1.y) - ry, dd = dx * dx + dy * dy;
    const u = dd > 1e-12 ? Math.max(0, Math.min(1, -(rx * dx + ry * dy) / dd)) : 0;
    const d = Math.hypot(rx + dx * u, ry + dy * u);
    if (d < best) { best = d; when = s + (e - s) * u; }
    if (e <= s + 1e-12) break;
    s = e;
  }
  if (!Number.isFinite(best)) { const d = dist(A.p[0], B.p[0]); return { d, t: 0 }; }
  return { d: best, t: when };
}
const properCross = (a: Point, b: Point, c: Point, d: Point) => {
  const o = (p: Point, q: Point, r: Point) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  return o(a, b, c) * o(a, b, d) < -1e-12 && o(c, d, a) * o(c, d, b) < -1e-12;
};

export interface Tally { danger: number; close: number; crossings: number; pairs?: { a: string; b: string; d: number; t: number }[] }
/** Close passes of a group's tracks with each other and with everyone else: under half the pair's spacing is a danger. */
export function tally(group: Mover[], others: Mover[], keepPairs = false): Tally {
  const all = [...group.map(m => ({ m, g: true })), ...others.map(m => ({ m, g: false }))].sort((a, b) => a.m.track.x0 - b.m.track.x0);
  const reach = Math.max(1, ...all.map(a => a.m.spacing));
  const out: Tally = { danger: 0, close: 0, crossings: 0, ...(keepPairs ? { pairs: [] } : {}) };
  for (let i = 0; i < all.length; i++) {
    const A = all[i], ta = A.m.track;
    for (let j = i + 1; j < all.length; j++) {
      const B = all[j], tb = B.m.track;
      if (tb.x0 > ta.x1 + reach) break;
      if (!A.g && !B.g) continue;
      const sp = Math.max(A.m.spacing, B.m.spacing);
      if (tb.x0 > ta.x1 + sp || tb.y0 > ta.y1 + sp || ta.y0 > tb.y1 + sp) continue;
      if (A.g && B.g && ta.seg && tb.seg && properCross(ta.seg[0], ta.seg[1], tb.seg[0], tb.seg[1])) out.crossings++;
      const c = closest(ta, tb);
      if (c.d < sp - 1e-9) {
        if (c.d < sp / 2) out.danger++; else out.close++;
        out.pairs?.push({ a: A.m.id, b: B.m.id, d: c.d, t: c.t });
      }
    }
  }
  out.pairs?.sort((x, y) => x.d - y.d);
  return out;
}
export const weight = (t: Pick<Tally, 'danger' | 'close'>) => 3 * t.danger + t.close;

/** Everyone not excluded, as they travel in the move into set `index` now (paths and group movement sampled). */
export function moversOf(project: Project, index: number, exclude: Set<string>, perCount = 2): Mover[] {
  if (index < 1) return [];
  const mi = index - 1, move = effectiveMove(project, mi), from = project.sets[mi].positions, to = project.sets[index].positions, C = move.counts;
  const n = Math.max(2, Math.ceil(C * perCount));
  return project.performers.filter(p => !exclude.has(p.id) && from[p.id] && to[p.id]).map(p => {
    const spacing = resolveAnalysisRules(project, mi, p).minimumSpacing;
    if (!move.paths[p.id]) return { id: p.id, spacing, track: straightTrack(from[p.id], to[p.id], C) };
    const t = Array.from({ length: n + 1 }, (_, k) => C * k / n);
    return { id: p.id, spacing, track: track(t, t.map(x => sampleMovement(from[p.id], to[p.id], move.paths[p.id], x, C, move.transition))) };
  });
}

/** Local counts inside a move where a marching step starts (every count in simple meters, each beat group in compound ones). */
export function stepStarts(project: Project, index: number): number[] {
  const mi = index - 1, start = setStartCount(project, mi), C = project.moves[mi].counts, out: number[] = [];
  let score: ReturnType<typeof compileScore> | undefined;
  try { score = compileScore(project); } catch { /* no score: every count */ }
  for (let k = 1; k < C; k++) {
    if (!score) { out.push(k); continue; }
    const span = scoreSpanAt(score, start + k), meter = span.meter;
    if (meter.denominator === 8 && meter.numerator > 3 || meter.denominator === 16 && meter.numerator > 3) {
      // Beat-group starts within the bar.
      const bar = meter.numerator, into = ((start + k - span.count) % bar + bar) % bar;
      let acc = 0; const starts = meter.grouping.map(g => { const v = acc; acc += g; return v; });
      if (starts.some(v => Math.abs(v - into) < 1e-6)) out.push(k);
    } else out.push(k);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// Voiced assignment

export interface Lane { slots: number[]; closed: boolean }
export type Layout = { kind: 'lanes'; lanes: Lane[] } | { kind: 'deep' };
export interface VoicedInput {
  people: Performer[]; from: Point[]; points: Point[]; layout: Layout; counts: number;
  /** Section ids per lane (ranks), front lane first; without it, all lanes form one sequence. */
  laneSections?: string[][];
  /** Allowed orders along a lane (either direction), e.g. drumline voicings; sections missing from the group are skipped. */
  patterns?: string[][];
  /** A fixed order along the lane (either direction), or from the centre out with symmetric. */
  order?: string[];
  symmetric?: 'center-out' | 'outside-in';
  /** Deep shapes: band only front to back (layers) or only side to side (columns). */
  bands?: 'layers' | 'columns';
  axis: number; voice: Set<string>; pinned: Map<number, number>; spacing: number[]; others: Mover[];
  limit: (i: number, to: Point) => number | undefined;
  /** Patterns read one way only (a block's snares stay in front). */
  oneWay?: boolean;
  /** Section names by id (cymbals may stand behind the bass line). */
  sectionNames?: Map<string, string>;
  /** Take the best candidate by the cheap proxy without judging close passes (for fit's slide search). */
  quick?: boolean;
}
export interface VoicedResult { slotOf: number[]; lanes: { sections: string[]; slots: number[]; kind: string }[]; tally: Tally; overs: number; travel: number; tried: number; nextBest?: { passes: number; danger: number; crossings: number; overs: number }
  /** The same dots taken by nearest travel with sections free to mix (inside each rank on ranked shapes), for comparison. */
  plain?: { passes: number; danger: number; overs: number } }

const permutations = <T,>(list: T[]): T[][] => list.length <= 1 ? [list] : list.flatMap((x, i) => permutations([...list.slice(0, i), ...list.slice(i + 1)]).map(rest => [x, ...rest]));

/** Each section in one contiguous run (or mirrored halves with symmetric), voice sections in label order, with the order,
 * direction and ring offset that give the fewest close passes against everyone else in the move. */
export function voicedAssign(input: VoicedInput): VoicedResult {
  const { people, from, points, counts, pinned } = input, n = people.length;
  const bySection = new Map<string, number[]>();
  people.forEach((p, i) => { if (pinned.has(i)) return; const list = bySection.get(p.sectionId); if (list) list.push(i); else bySection.set(p.sectionId, [i]); });
  for (const list of bySection.values()) list.sort((a, b) => naturalCompare(people[a].label, people[b].label));
  const taken = new Set(pinned.values());
  const sectionCentre = new Map([...bySection].map(([sec, ids]) => [sec, centroid(ids.map(i => from[i]))]));

  // Problems: ordered slot sequences, each with the sections that fill it and how its candidate orders are formed.
  interface Problem { seqs: { slots: number[]; closed: boolean; kind: string }[]; sections: string[] }
  const problems: Problem[] = [];
  const clean = (slots: number[]) => slots.filter(k => !taken.has(k));
  const symmetricOrder = (slots: number[], closed: boolean) => {
    const how = input.symmetric!, q = (v: number) => Math.round(v * 1e6) / 1e6;
    if (closed) {
      const c = centroid(slots.map(k => points[k])), off = (k: number) => { let a = Math.atan2(points[k].y - c.y, points[k].x - c.x) - Math.PI / 2; while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return q(Math.abs(a)); };
      return [...slots].sort((a, b) => (how === 'outside-in' ? -1 : 1) * (off(a) - off(b)) || points[a].x - points[b].x);
    }
    const ax = (k: number) => q(Math.abs(points[k].x - input.axis));
    return [...slots].sort((a, b) => (how === 'outside-in' ? -1 : 1) * (ax(a) - ax(b)) || q(points[b].y) - q(points[a].y) || points[a].x - points[b].x);
  };
  if (input.layout.kind === 'deep') {
    const open = clean(points.map((_, k) => k));
    const layers = [...open].sort((a, b) => points[b].y - points[a].y || points[a].x - points[b].x);
    const columns = [...open].sort((a, b) => points[a].x - points[b].x || points[b].y - points[a].y);
    const seqs = input.bands === 'columns' ? [{ slots: columns, closed: false, kind: 'columns' }] : input.bands === 'layers' ? [{ slots: layers, closed: false, kind: 'layers' }] : [{ slots: layers, closed: false, kind: 'layers' }, { slots: columns, closed: false, kind: 'columns' }];
    problems.push({ seqs, sections: [...bySection.keys()] });
  } else {
    const lanes = input.layout.lanes.map(l => ({ slots: clean(l.slots), closed: l.closed }));
    if (input.laneSections && input.laneSections.length === lanes.length) lanes.forEach((l, k) => problems.push({ seqs: [{ slots: input.symmetric ? symmetricOrder(l.slots, l.closed) : l.slots, closed: l.closed && !input.symmetric, kind: input.symmetric ? 'symmetric' : l.closed ? 'ring' : 'lane' }], sections: input.laneSections![k].filter(sec => bySection.has(sec)) }));
    else {
      const all = lanes.flatMap(l => l.slots), closed = lanes.length === 1 && lanes[0].closed;
      problems.push({ seqs: [{ slots: input.symmetric ? symmetricOrder(all, closed) : all, closed: closed && !input.symmetric, kind: input.symmetric ? 'symmetric' : closed ? 'ring' : 'lane' }], sections: [...bySection.keys()] });
    }
  }
  for (const pr of problems) {
    const need = pr.sections.reduce((a, sec) => a + bySection.get(sec)!.length, 0);
    for (const sq of pr.seqs) if (sq.slots.length !== need) throw new Error(`voiced: ${sq.slots.length} dot(s) for ${need} performer(s) in one rank.`);
  }

  // Candidate orders of sections for one problem, ranked by a cheap proxy (members × squared distance from where the
  // section stands to the centre of its run), then the best few are judged by close passes.
  type Candidate = { seq: number; order: string[]; offset: number; proxy: number };
  const candidatesFor = (pr: Problem): Candidate[] => {
    const secs = pr.sections, out: Candidate[] = [];
    let orders: string[][];
    if (input.patterns) {
      const present = input.patterns.map(pat => pat.filter(sec => secs.includes(sec))).filter(pat => pat.length === secs.length);
      orders = present.length ? present.flatMap(pat => input.symmetric || input.oneWay ? [pat] : [pat, [...pat].reverse()]) : permutations(secs);
    } else if (input.order?.length) {
      const fixed = input.order.filter(sec => secs.includes(sec)), rest = secs.filter(sec => !fixed.includes(sec));
      const full = [...fixed, ...rest];
      orders = input.symmetric || input.oneWay ? [full] : [full, [...full].reverse()];
    } else if (secs.length <= (pr.seqs.some(sq => sq.closed) ? 5 : 7)) orders = permutations(secs);
    else {
      // Many sections: start from the order they stand in along the lane and improve by swaps and moves.
      const sq = pr.seqs[0].slots, first = points[sq[0]], last = points[sq[sq.length - 1]], d = { x: last.x - first.x, y: last.y - first.y };
      const base = [...secs].sort((a, b) => (sectionCentre.get(a)!.x * d.x + sectionCentre.get(a)!.y * d.y) - (sectionCentre.get(b)!.x * d.x + sectionCentre.get(b)!.y * d.y));
      const set = new Map<string, string[]>([[base.join('|'), base], [[...base].reverse().join('|'), [...base].reverse()]]);
      for (const o of [base, [...base].reverse()]) for (let i = 0; i < o.length; i++) for (let j = 0; j < o.length; j++) if (i !== j) { const m = [...o]; const [x] = m.splice(i, 1); m.splice(j, 0, x); set.set(m.join('|'), m); }
      orders = [...set.values()];
    }
    // Mirrored halves split every section in two except the one at the centre: a voice section (the bass line) takes the
    // centre, so it stays one run in voice order (first from the centre out, last from the outside in).
    const voiced = input.symmetric && pr.seqs.some(sq => sq.kind === 'symmetric') ? secs.find(sec => input.voice.has(sec) && (bySection.get(sec)?.length ?? 0) > 1) : undefined;
    if (voiced) {
      const atCentre = (o: string[]) => (input.symmetric === 'outside-in' ? o[o.length - 1] : o[0]) === voiced;
      const kept = orders.filter(atCentre), rest = secs.filter(sec => sec !== voiced);
      orders = kept.length ? kept : [input.symmetric === 'outside-in' ? [...rest, voiced] : [voiced, ...rest]];
    }
    pr.seqs.forEach((sq, si) => {
      const N = sq.slots.length, px = [0], py = [0];
      const ring = sq.closed ? [...sq.slots, ...sq.slots] : sq.slots;
      for (const k of ring) { px.push(px[px.length - 1] + points[k].x); py.push(py[py.length - 1] + points[k].y); }
      for (const order of orders) for (let off = 0; off < (sq.closed ? N : 1); off++) {
        let atk = off, cost = 0;
        for (const sec of order) {
          const m = bySection.get(sec)!.length, c = sectionCentre.get(sec)!;
          if (m) { const cx = (px[atk + m] - px[atk]) / m, cy = (py[atk + m] - py[atk]) / m; cost += m * ((cx - c.x) ** 2 + (cy - c.y) ** 2); }
          atk += m;
        }
        out.push({ seq: si, order, offset: off, proxy: cost });
      }
    });
    out.sort((a, b) => a.proxy - b.proxy);
    // Keep the best by proxy, then the best offset of each further order (on rings) so every voicing is considered.
    const keep: Candidate[] = [], seen = new Set<string>();
    for (const c of out) {
      const key = `${c.seq}|${c.order.join('|')}`;
      if (keep.length < 28 || (!seen.has(key) && keep.length < 48)) { keep.push(c); seen.add(key); }
      if (keep.length >= 48) break;
    }
    return input.quick ? keep.slice(0, 1) : keep;
  };

  // Members of one section on their run: label order (both directions) for voice sections, else minimum travel.
  const runCache = new Map<string, number[]>();
  const runFor = (pr: Problem, c: Candidate, sec: string, run: number[]): number[] => {
    const key = `${sec}|${run.join(',')}`, hit = runCache.get(key); if (hit) return hit;
    const ids = bySection.get(sec)!;
    let pick: number[];
    if (input.voice.has(sec) && ids.length > 1) {
      // Label order along the run, in whichever direction crosses less inside the section (then travels less).
      const ordered = pr.seqs[c.seq].kind === 'lane' || pr.seqs[c.seq].kind === 'ring' ? run : alongAxis(run);
      const tries = [ordered, [...ordered].reverse()].map(slots => {
        const movers = ids.map((i, k) => ({ id: String(i), spacing: input.spacing[i], track: straightTrack(from[i], points[slots[k]], counts) }));
        const t = tally(movers, []), travel = ids.reduce((a, i, k) => a + dist2(from[i], points[slots[k]]), 0);
        return { slots, w: weight(t) * 1e6 + t.crossings * 1e3 + travel };
      });
      pick = tries[0].w <= tries[1].w ? tries[0].slots : tries[1].slots;
    } else {
      const m = minTravelAssignment(ids.map(i => from[i]), run.map(k => points[k]));
      pick = m.map(k => run[k]);
    }
    runCache.set(key, pick);
    return pick;
  };
  const alongAxis = (slots: number[]) => {
    const c = centroid(slots.map(k => points[k]));
    let sxx = 0, syy = 0, sxy = 0; for (const k of slots) { const dx = points[k].x - c.x, dy = points[k].y - c.y; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
    const a = Math.atan2(2 * sxy, sxx - syy) / 2, u = { x: Math.cos(a), y: Math.sin(a) };
    return [...slots].sort((p, q) => (points[p].x - c.x) * u.x + (points[p].y - c.y) * u.y - ((points[q].x - c.x) * u.x + (points[q].y - c.y) * u.y));
  };
  const apply = (pr: Problem, c: Candidate, slotOf: number[]) => {
    const sq = pr.seqs[c.seq], N = sq.slots.length;
    let atk = c.offset;
    for (const sec of c.order) {
      const m = bySection.get(sec)!.length, run = Array.from({ length: m }, (_, k) => sq.slots[(atk + k) % N]);
      runFor(pr, c, sec, run).forEach((slot, k) => { slotOf[bySection.get(sec)![k]] = slot; });
      atk += m;
    }
  };
  const evaluate = (slotOf: number[]) => {
    const movers = people.map((p, i) => ({ id: p.id, spacing: input.spacing[i], track: straightTrack(from[i], points[slotOf[i]], counts) }));
    const t = tally(movers, input.others);
    let overs = 0, travel = 0;
    people.forEach((_, i) => { const d = dist(from[i], points[slotOf[i]]), lim = input.limit(i, points[slotOf[i]]); travel += d * d; if (lim !== undefined && d / counts > lim) overs++; });
    return { tally: t, overs, travel, key: [weight(t) + 2 * overs, t.crossings, travel] as const };
  };
  const better = (a: readonly number[], b: readonly number[]) => a[0] < b[0] - 1e-9 || (Math.abs(a[0] - b[0]) <= 1e-9 && (a[1] < b[1] || (a[1] === b[1] && a[2] < b[2] - 1e-6)));

  const slotOf = Array<number>(n).fill(-1);
  pinned.forEach((slot, i) => { slotOf[i] = slot; });
  const lists = problems.map(candidatesFor), chosen = lists.map(l => l[0]);
  problems.forEach((pr, k) => apply(pr, chosen[k], slotOf));
  const laneList = () => problems.map((pr, k) => {
    const c = chosen[k], sq = pr.seqs[c.seq], N = sq.slots.length;
    return { sections: c.order, slots: Array.from({ length: N }, (_, j) => sq.slots[(c.offset + j) % N]), kind: sq.kind };
  });
  if (input.quick) return { slotOf, lanes: laneList(), tally: { danger: 0, close: 0, crossings: 0 }, overs: 0, travel: 0, tried: 0 };
  // Drumline convention, worth one crossing: in a block filled front to back the bass line stands behind the snares and
  // tenors (cymbals may stand behind it), so a tie in passes puts the basses back.
  const ahead = (pr: Problem, c: Candidate) => {
    if (pr.seqs[c.seq].kind !== 'layers') return 0;
    const v = c.order.findIndex(sec => input.voice.has(sec));
    return v >= 0 && c.order.slice(v + 1).some(sec => !input.voice.has(sec) && !/cymbal/i.test(input.sectionNames?.get(sec) ?? '')) ? 1 : 0;
  };
  const judge = (slots: number[], cs: Candidate[]) => { const e = evaluate(slots), pen = cs.reduce((a, c, k) => a + ahead(problems[k], c), 0); return { ...e, key: [e.key[0], e.key[1] + pen, e.key[2]] as const }; };
  let best = judge(slotOf, chosen), tried = 1, second: ReturnType<typeof judge> | undefined;
  const seen = new Set([slotOf.join(',')]);
  // Coordinate descent across ranks: each rank picks its best candidate with the others held.
  for (let round = 0; round < (problems.length > 1 ? 2 : 1); round++) {
    problems.forEach((pr, k) => {
      for (const c of lists[k]) {
        if (c === chosen[k]) continue;
        const trial = [...slotOf]; apply(pr, c, trial);
        const sig = trial.join(','); if (seen.has(sig)) continue; seen.add(sig);
        const e = judge(trial, chosen.map((x, j) => j === k ? c : x)); tried++;
        if (better(e.key, best.key)) { second = best; best = e; chosen[k] = c; apply(pr, c, slotOf); }
        else if (!second || better(e.key, second.key)) second = e;
      }
    });
  }
  // What keeping sections together costs: the same dots by nearest travel, sections free to mix inside each rank.
  const plainSlots = Array<number>(n).fill(-1); pinned.forEach((slot, i) => { plainSlots[i] = slot; });
  for (const pr of problems) {
    const who = pr.sections.flatMap(sec => bySection.get(sec)!), slots = pr.seqs[0].slots, m = minTravelAssignment(who.map(i => from[i]), slots.map(k => points[k]));
    who.forEach((i, j) => { plainSlots[i] = slots[m[j]]; });
  }
  const plain = plainSlots.every(k => k >= 0) ? evaluate(plainSlots) : undefined;
  return { slotOf, lanes: laneList(), tally: best.tally, overs: best.overs, travel: best.travel, tried, ...(plain ? { plain: { passes: plain.tally.danger + plain.tally.close, danger: plain.tally.danger, overs: plain.overs } } : {}), ...(second ? { nextBest: { passes: second.tally.danger + second.tally.close, danger: second.tally.danger, crossings: second.tally.crossings, overs: second.overs } } : {}) };
}

/** Lanes of a shape: each rank is one ordered lane (parts chained end to end, mirrored halves joined at the 50). */
export function lanesOf(points: Point[], parts: { slots: number[]; rank?: number }[]): Lane[] {
  const byRank = new Map<number, number[][]>();
  for (const part of parts) { if (!part.slots.length) continue; const r = part.rank ?? 0; byRank.set(r, [...(byRank.get(r) ?? []), part.slots]); }
  return [...byRank.keys()].sort((a, b) => a - b).map(r => {
    const pieces = byRank.get(r)!.map(s => [...s]);
    let chain = pieces.shift()!;
    if (pieces.length) {
      // Start from the piece end farthest from everything else, then keep joining the nearest piece end.
      const ends = (s: number[]) => [s[0], s[s.length - 1]];
      const others = pieces.flatMap(ends);
      const far = (k: number) => Math.min(...others.map(o => dist(points[k], points[o])));
      if (far(chain[0]) < far(chain[chain.length - 1])) chain.reverse();
      while (pieces.length) {
        const tail = points[chain[chain.length - 1]];
        let bi = 0, flip = false, bd = Infinity;
        pieces.forEach((s, i) => { const a = dist(tail, points[s[0]]), b = dist(tail, points[s[s.length - 1]]); if (a < bd) { bd = a; bi = i; flip = false; } if (b < bd) { bd = b; bi = i; flip = true; } });
        const next = pieces.splice(bi, 1)[0]; chain = [...chain, ...(flip ? next.reverse() : next)];
      }
    }
    const gaps = chain.slice(1).map((k, i) => dist(points[k], points[chain[i]])).sort((a, b) => a - b);
    const typical = gaps.length ? gaps[Math.floor(gaps.length / 2)] : 0;
    const closed = chain.length > 3 && typical > 0 && dist(points[chain[0]], points[chain[chain.length - 1]]) < typical * 1.6;
    return { slots: chain, closed };
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Sequencing: which section leaves first

export interface SeqMember { id: string; from: Point; to: Point; spacing: number; limit?: number }
export interface SeqGroup { name: string; members: SeqMember[] }
export interface SeqStep { group: string; mode: 'late' | 'early'; counts: number }
export interface SeqPlan { steps: SeqStep[]; before: Tally; after: Tally; tried: number; /** Single members re-timed after the section plan: [start, end] of their travel. */ members?: Record<string, [number, number]> }

/** Picks, for each group, a late start or early arrival (or neither) that leaves the fewest close passes, within each member's stride limit. */
export function planSequence(counts: number, groups: SeqGroup[], others: Mover[], delays: number[], options: { early?: boolean; maxGroups?: number } = {}): SeqPlan {
  const movers = (choice: (SeqStep | undefined)[]) => groups.flatMap((g, k) => g.members.map(m => {
    const c = choice[k], start = c?.mode === 'late' ? c.counts : 0, end = c?.mode === 'early' ? counts - c.counts : counts;
    return { id: m.id, spacing: m.spacing, track: timedTrack(m.from, m.to, counts, start, end) };
  }));
  const options_ = groups.map(g => {
    const list: (SeqStep | undefined)[] = [undefined];
    for (const d of delays) {
      if (!(d > 0 && d < counts)) continue;
      const fits = g.members.every(m => m.limit === undefined || dist(m.from, m.to) / (counts - d) <= m.limit);
      if (!fits) continue;
      list.push({ group: g.name, mode: 'late', counts: d });
      if (options.early !== false) list.push({ group: g.name, mode: 'early', counts: d });
    }
    return list;
  });
  const score = (choice: (SeqStep | undefined)[]) => { const t = tally(movers(choice), others); const used = choice.filter(Boolean) as SeqStep[]; return { t, key: [weight(t), used.length, used.reduce((a, s) => a + s.counts, 0)] }; };
  const better = (a: number[], b: number[]) => { for (let k = 0; k < a.length; k++) { if (a[k] < b[k] - 1e-9) return true; if (a[k] > b[k] + 1e-9) return false; } return false; };
  let choice: (SeqStep | undefined)[] = groups.map(() => undefined);
  const start = score(choice);
  let best = start, tried = 1;
  const consider = (cur: (SeqStep | undefined)[]) => { const s = score(cur); tried++; if (better(s.key, best.key)) { best = s; choice = [...cur]; } };
  const total = options_.reduce((a, o) => a * o.length, 1);
  if (total <= 2500) {
    const walk = (k: number, cur: (SeqStep | undefined)[]) => {
      if (k === groups.length) { consider(cur); return; }
      for (const o of options_[k]) { cur[k] = o; walk(k + 1, cur); }
    };
    walk(0, groups.map(() => undefined));
  } else {
    // Seeds: a cascade in the order the groups stand along their travel (the front of the travel leaves first), either way.
    const travel = groups.reduce((v, g) => g.members.reduce((w, m) => ({ x: w.x + m.to.x - m.from.x, y: w.y + m.to.y - m.from.y }), v), { x: 0, y: 0 });
    const along = (g: SeqGroup) => g.members.reduce((a, m) => a + m.from.x * travel.x + m.from.y * travel.y, 0) / Math.max(1, g.members.length);
    const frontFirst = groups.map((_, k) => k).sort((a, b) => along(groups[b]) - along(groups[a]));
    for (const order of [frontFirst, [...frontFirst].reverse()]) for (const d of delays) {
      const cur: (SeqStep | undefined)[] = groups.map(() => undefined);
      order.forEach((g, rank) => { const want = rank * d; if (!want) return; const o = options_[g].find(x => x?.mode === 'late' && x.counts === want) ?? options_[g].filter(x => x?.mode === 'late' && x.counts <= want).pop(); cur[g] = o; });
      consider(cur);
    }
    // Descend from the best seed and from no stagger at all, one group at a time, and keep the better end.
    const descend = (from: (SeqStep | undefined)[]) => {
      let cur = [...from], cs = score(cur);
      for (let round = 0; round < 3; round++) {
        let improved = false;
        for (let k = 0; k < groups.length; k++) for (const o of options_[k]) { const next = [...cur]; next[k] = o; const ns = score(next); tried++; if (better(ns.key, cs.key)) { cur = next; cs = ns; improved = true; } }
        if (!improved) break;
      }
      return { cur, cs };
    };
    for (const d of [descend(choice), descend(groups.map(() => undefined))]) if (better(d.cs.key, best.key)) { best = d.cs; choice = d.cur; }
  }
  return { steps: choice.filter(Boolean) as SeqStep[], before: start.t, after: best.t, tried };
}

/** Delays worth trying in a move: step starts, thinned to at most `max`, preferring early ones. */
export function sequenceDelays(project: Project, index: number, max = 6): number[] {
  const C = project.moves[index - 1].counts, starts = stepStarts(project, index).filter(k => k <= C * .6);
  if (starts.length <= max) return starts;
  // Every other step start in simple meters reads as a musical gap (2, 4, 6...); thin evenly beyond that.
  const even = starts.filter(k => Math.abs(k / 2 - Math.round(k / 2)) < 1e-9);
  const pool = even.length >= 3 ? even : starts;
  if (pool.length <= max) return pool;
  return Array.from({ length: max }, (_, i) => pool[Math.round(i * (pool.length - 1) / (max - 1))]).filter((v, i, a) => a.indexOf(v) === i);
}

/** "Tenors leave first; Bass drums hold 4 counts" for a plan. */
export function sequenceText(plan: SeqStep[], groups: string[]): string {
  if (!plan.length) return 'no stagger helps';
  const late = plan.filter(s => s.mode === 'late').sort((a, b) => a.counts - b.counts), early = plan.filter(s => s.mode === 'early');
  const first = groups.filter(g => !plan.some(s => s.group === g));
  const parts = [
    ...(first.length && late.length ? [`${first.join(', ')} leave${first.length === 1 && !/s$/.test(first[0]) ? 's' : ''} first`] : []),
    ...late.map(s => `${s.group} hold${/s$/.test(s.group) ? '' : 's'} ${s.counts}`),
    ...early.map(s => `${s.group} arrive${/s$/.test(s.group) ? '' : 's'} ${s.counts} early`),
  ];
  return parts.join('; ');
}

/** Groups for planSequence: the travelling members of each section among `ids` (straight travel only; paths and group movement are left alone). */
/** Paths that only hold and travel straight (what late, early, window and sequence write): the travel is straight on the field. */
export const timingOnly = (path: Project['moves'][number]['paths'][string] | undefined) => !!path && path.segments.every(seg => seg.kind === 'hold' || (seg.kind === 'line' && !('to' in seg && seg.to)));
export function sequenceGroups(project: Project, index: number, ids: Iterable<string>, limitOf: (p: Performer, from: Point, to: Point) => number | undefined, keyOf?: (p: Performer) => string, retime = false): SeqGroup[] {
  const mi = index - 1, move = project.moves[mi], from = project.sets[mi].positions, to = project.sets[index].positions;
  const grouped = new Set(move.groupMotions?.flatMap(g => g.members) ?? []), wanted = new Set(ids);
  const name = (p: Performer) => keyOf ? keyOf(p) : project.sections.find(x => x.id === p.sectionId)?.name ?? p.sectionId;
  const out = new Map<string, SeqGroup>();
  for (const p of project.performers) {
    if (!wanted.has(p.id) || grouped.has(p.id) || (move.paths[p.id] && !(retime && timingOnly(move.paths[p.id]))) || !from[p.id] || !to[p.id] || dist(from[p.id], to[p.id]) < 1e-6) continue;
    const key = name(p), g = out.get(key) ?? { name: key, members: [] };
    g.members.push({ id: p.id, from: from[p.id], to: to[p.id], spacing: resolveAnalysisRules(project, mi, p).minimumSpacing, limit: limitOf(p, from[p.id], to[p.id]) });
    out.set(key, g);
  }
  return [...out.values()];
}
/** Writes a sequence as hold-then-go or arrive-early paths (what move_schedule late and early write). */
export function applySequence(draft: Project, index: number, groups: SeqGroup[], steps: SeqStep[], members: Record<string, [number, number]> = {}) {
  const move = draft.moves[index - 1], C = move.counts;
  for (const step of steps) for (const m of groups.find(g => g.name === step.group)?.members ?? []) move.paths[m.id] = step.mode === 'late' ? latePath(step.counts, C) : earlyPath(step.counts, C);
  for (const [id, [a, b]] of Object.entries(members)) move.paths[id] = windowPath(a, b, C);
}

/** Close passes of the groups (timed as `steps` say) with each other and everyone else. */
export function scheduleTally(counts: number, groups: SeqGroup[], steps: SeqStep[], others: Mover[], keepPairs = false): Tally {
  const movers = groups.flatMap(g => { const c = steps.find(x => x.group === g.name); return g.members.map(m => ({ id: m.id, spacing: m.spacing, track: timedTrack(m.from, m.to, counts, c?.mode === 'late' ? c.counts : 0, c?.mode === 'early' ? counts - c.counts : counts) })); });
  return tally(movers, others, keepPairs);
}
/** Members whose steps would go over their limit with this schedule. */
export function scheduleOvers(counts: number, groups: SeqGroup[], steps: SeqStep[]): string[] {
  return groups.flatMap(g => { const c = steps.find(x => x.group === g.name), time = counts - (c?.counts ?? 0); return g.members.filter(m => m.limit !== undefined && dist(m.from, m.to) / time > m.limit).map(m => m.id); });
}

/** The groups that take part in close passes now, with everyone else as fixed movers: what is worth sequencing. */
export function involvedGroups(counts: number, groups: SeqGroup[], others: Mover[]): { groups: SeqGroup[]; others: Mover[] } {
  const tracks = groups.flatMap(g => g.members.map(m => ({ id: m.id, spacing: m.spacing, track: straightTrack(m.from, m.to, counts) })));
  const pairs = tally(tracks, others, true).pairs ?? [], hit = new Set(pairs.flatMap(x => [x.a, x.b]));
  const keep = groups.filter(g => g.members.some(m => hit.has(m.id)));
  const rest = groups.filter(g => !keep.includes(g)).flatMap(g => g.members.map(m => ({ id: m.id, spacing: m.spacing, track: straightTrack(m.from, m.to, counts) })));
  return { groups: keep, others: [...others, ...rest] };
}

/** planSequence on the groups in close passes, widened (at most twice) to groups its own plan brings into new close passes. */
export function planInvolved(counts: number, groups: SeqGroup[], others: Mover[], delays: number[]): { plan: SeqPlan; groups: SeqGroup[] } | undefined {
  let pick = involvedGroups(counts, groups, others);
  if (!pick.groups.length) return undefined;
  let plan = planSequence(counts, pick.groups, pick.others, delays);
  for (let round = 0; round < 2 && plan.after.danger + plan.after.close > 0; round++) {
    const pairs = scheduleTally(counts, pick.groups, plan.steps, pick.others, true).pairs ?? [], hit = new Set(pairs.flatMap(x => [x.a, x.b]));
    const more = groups.filter(g => !pick.groups.includes(g) && g.members.some(m => hit.has(m.id)));
    if (!more.length) break;
    const wider = [...pick.groups, ...more], ids = new Set(wider.flatMap(g => g.members.map(m => m.id)));
    const next = { groups: wider, others: [...others, ...groups.filter(g => !wider.includes(g)).flatMap(g => g.members.map(m => ({ id: m.id, spacing: m.spacing, track: straightTrack(m.from, m.to, counts) })))].filter(m => !ids.has(m.id)) };
    const p2 = planSequence(counts, next.groups, next.others, delays);
    if (weight(p2.after) < weight(plan.after)) { plan = p2; pick = next; } else break;
  }
  return { plan, groups: pick.groups };
}

/** After a section plan: members still in close passes hold a little longer or arrive a little sooner, one at a time,
 * within their stride limits, while that lowers the close passes. */
export function refineMembers(counts: number, groups: SeqGroup[], plan: SeqPlan, others: Mover[], rounds = 8): SeqPlan {
  const member = new Map(groups.flatMap(g => g.members.map(m => [m.id, m] as const)));
  const window = new Map<string, [number, number]>();
  for (const g of groups) { const st = plan.steps.find(x => x.group === g.name); for (const m of g.members) window.set(m.id, [st?.mode === 'late' ? st.counts : 0, st?.mode === 'early' ? counts - st.counts : counts]); }
  const movers = () => [...window].map(([id, [a, b]]) => { const m = member.get(id)!; return { id, spacing: m.spacing, track: timedTrack(m.from, m.to, counts, a, b) }; });
  let best = tally(movers(), others, true), changed: Record<string, [number, number]> = {};
  for (let round = 0; round < rounds && best.danger + best.close > 0; round++) {
    const ids = [...new Set((best.pairs ?? []).flatMap(x => [x.a, x.b]))].filter(id => member.has(id));
    let pick: { id: string; w: [number, number]; t: Tally } | undefined;
    for (const id of ids) {
      const m = member.get(id)!, [a, b] = window.get(id)!;
      for (const d of [1, 2, 3, 4]) for (const w of [[a + d, b], [a, b - d]] as [number, number][]) {
        if (w[1] - w[0] < 1 || (m.limit !== undefined && dist(m.from, m.to) / (w[1] - w[0]) > m.limit)) continue;
        window.set(id, w); const t = tally(movers(), others, true); window.set(id, [a, b]);
        if (weight(t) < weight(pick?.t ?? best)) pick = { id, w, t };
      }
    }
    if (!pick) break;
    window.set(pick.id, pick.w); changed = { ...changed, [pick.id]: pick.w }; best = pick.t;
  }
  return Object.keys(changed).length ? { ...plan, after: best, members: changed } : plan;
}
