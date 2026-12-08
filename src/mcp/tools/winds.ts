// Wind phrases: the winds' horn and body work over a range of sets, in parts (the melody, the accompaniment, the sections
// resting), phrased to the music and kept off the counts the guard's big tosses are in the air.
import { setStartCount } from '../../domain';
import { effectiveMove } from '../../groupMotion';
import { sampleMovement } from '../../movementPaths';
import { facingAt, sampleFacings } from '../../performerFacing';
import { centroid } from '../../authoring/geometry';
import { PROJECT_LIMITS } from '../../projectValidation';
import { S } from '../schema';
import { ToolError, type Tool } from '../server';
import { edit, members, sessionOf, type Context } from '../context';
import { setIndex, setLabel } from '../resolve';
import { sectionKind } from '../cast';
import { BODY, HORN, cueText, labelRanges, notesWith, readScore, type ScoreCue, type ScoreKind } from '../visualScore';
import { barAt, buildLandings, stillness } from './phrase';
import type { Performer, Project, Section } from '../../types';

const session = S.str('Session ID.');
const round = (n: number, k = 100) => Math.round(n * k) / k;
type Part = 'melody' | 'accompaniment' | 'tacet';
type Family = 'high brass' | 'low brass' | 'woodwinds';
const HIGH = /trumpet|soprano|cornet|flugel|mello/i, LOW = /trombone|baritone|euph|tuba|sousa|contra|bass/i;
const familyOf = (sec: Section): Family => sectionKind(sec) === 'woodwind' ? 'woodwinds' : LOW.test(sec.name) ? 'low brass' : 'high brass';
const FAMILY_RANK: Record<Family, number> = { 'low brass': 0, woodwinds: 1, 'high brass': 2 };
const HELD = new Set<string>(['lunge', 'kneel', 'jump']), BODY_SET = new Set<string>(BODY), HORN_SET = new Set<string>(HORN);
const BIG_TOSS = new Set(['double', 'triple', 'quad']);

interface WStep { cue: ScoreKind; angle?: number; toward?: string; order?: ScoreCue['order']; spread?: number; half?: 1 | 2; band?: boolean; who?: string[] }
interface WLaid { step: WStep; start: number; end: number; prio: number }
interface WindInput {
  part: Part; tempo: number; bar: number; beats: number[]; C: number; hits: number[]; climax: boolean; style: string;
  seed: number; rank: number; size: number; toward?: 'side 1' | 'side 2'; slides: [number, number][];
  /** In a build: the unit's members landing a count or more before the arrival, by landing; the arrival's hit is for the rest. */
  landings: { at: number; ids: string[] }[]; arrivers: string[];
  still: (a: number, b: number) => boolean; lateral: (a: number, b: number) => boolean; clear: (a: number, b: number) => boolean;
  blocked: { n: number };
}

/**
 * One unit's horn and body work over a move, in four-bar phrases (a two-bar tag ends a six-bar move). Every playing unit lifts
 * its horns into each hit, rippled (the arrival's lift takes a bar, two at the climax or in a ballad; a hit inside the move
 * pops on a beat; in a build each group lifts on its own landing and holds to the arrival, or pops there when it lands
 * long before), and plays to the box: a slide (a horn swing to the box) wherever it travels across the field. The melody
 * keeps its body quiet: a lunge on the sustain where it holds, a lean back into the climax, a kneel at a ballad's held
 * ending. The accompaniment sweeps its horns for a bar (out from the centre, or toward the middle of the field; the units a
 * bar apart) and sways or lunges on the sustain. A resting unit has its horns down and the body carries the phrase: a
 * gesture, a turn, a lunge where it holds, an accent on the hit. Body moves never start while a big guard toss is in the air.
 */
function composeWinds(o: WindInput): WLaid[] {
  const { part, tempo, bar, beats, C, style, seed, size, rank } = o;
  const cps = tempo / 60, slow = tempo < 90 || style === 'ballad', big = o.climax || style === 'impact' || style === 'feature';
  const beat = bar / Math.max(1, beats.length), playing = part !== 'tacet', out: WLaid[] = [];
  const snap = (t: number) => {
    if (t <= 0 || t >= C) return Math.max(0, Math.min(C, t));
    const b = Math.floor(t / bar + 1e-9), off = t - b * bar;
    let best = 0; for (const x of [...beats, bar]) if (Math.abs(x - off) < Math.abs(best - off) - 1e-9) best = x;
    return b * bar + best;
  };
  // Whole beats lasting at least s seconds at this tempo.
  const secs = (s: number) => Math.max(1, Math.ceil(s * cps / beat - 1e-9) * beat);
  const put = (step: WStep, a: number, b: number, prio: number) => {
    const x = round(snap(a)), y = round(snap(b));
    if (y - x < .99) return false;
    out.push({ step, start: x, end: y, prio }); return true;
  };
  // A body move; one landing on a hit lands with everyone (the guard catches there too), so a toss in the air does not stop it.
  const body = (cue: ScoreKind, a: number, b: number, alt?: ScoreKind, onHit = false) => {
    const x = round(snap(a)), y = round(snap(Math.min(b, C)));
    if (y - x < .99 || out.some(l => BODY_SET.has(l.step.cue) && l.start < y - 1e-9 && l.end > x + 1e-9)) return false;
    if (!onHit && !o.clear(x, y)) { o.blocked.n++; return false; }
    const c = HELD.has(cue) && !o.still(x, y) ? alt : cue;
    if (!c || (HELD.has(c) && !o.still(x, y))) return false;
    out.push({ step: { cue: c }, start: x, end: y, prio: 3 }); return true;
  };
  const lifts: [number, number][] = [], rejoin: string[] = [];
  // A group landing within reach of the arrival lifts on its landing and holds there; one landing long before pops on its
  // landing and lifts again with the arrival.
  const arrivalLift = o.climax || slow ? 2 * bar : bar, holdMax = Math.max((o.climax ? 4 : 2) * bar, arrivalLift + bar), pop = Math.max(1, beat);
  if (playing) for (const g of o.landings) {
    const hold = C - g.at <= holdMax + 1e-9, end = hold ? C : g.at;
    if (put({ cue: 'horns-up', angle: o.climax ? 45 : big ? 30 : slow ? 20 : 25, who: g.ids }, g.at - pop, end, 0)) lifts.push([g.at - pop, end]);
    if (!hold) rejoin.push(...g.ids);
  }
  const arriving = o.landings.length ? [...o.arrivers, ...rejoin] : undefined;
  if (playing) for (const h of o.hits) {
    const arrival = h >= C - 1e-9, lift = Math.min(h, arrival ? arrivalLift : Math.max(1, beat)), n = arrival && arriving ? arriving.length : size;
    if (arrival && arriving && !arriving.length) continue;
    const spread = n >= 6 ? Math.min(lift - 1, o.climax && arrival ? 2 : Math.max(.5, bar / 4)) : 0;
    const step: WStep = { cue: 'horns-up', angle: o.climax && arrival ? 45 : big ? 30 : slow ? 20 : 25, ...(spread >= .25 ? { order: part === 'melody' ? 'center-out' : 'ends-in', spread } : {}), ...(o.climax && arrival ? { band: true } : {}), ...(arrival && arriving ? { who: arriving } : {}) };
    if (put(step, h - lift, h, 0)) lifts.push([h - lift, h]);
  } else put({ cue: 'horns-down' }, 0, C, 1);
  const inLift = (a: number, b: number) => lifts.some(([x, y]) => a < y - 1e-9 && b > x + 1e-9);
  const plen = C >= 4 * bar ? 4 * bar : C, starts: number[] = [], sweeps: [number, number][] = [];
  for (let t = 0; t < C - 1e-6; t += plen) starts.push(t);
  if (starts.length > 1 && C - starts[starts.length - 1] < 2 * bar) starts.pop();
  starts.forEach((P, k) => {
    const end = k + 1 < starts.length ? starts[k + 1] : C, L = end - P, s2 = seed + k, last = k === starts.length - 1;
    const hitIn = o.hits.filter(h => h > P + 1e-9 && h <= end + 1e-9).pop(), accentAt = hitIn ?? end, onHit = hitIn !== undefined;
    // Every playing wind leans back into the climax, horns to the sky.
    if (playing && o.climax && last) body('lean-back', C - Math.max(secs(.8), bar / 2), C, undefined, true);
    if (part === 'melody') {
      // A ballad's held ending kneels for its last two bars; otherwise a lunge on the sustain where it holds (a bar long in a ballad).
      if (slow && last && body('kneel', end - 2 * bar, end)) return;
      if (L >= 4 * bar) body('lunge', P + 2 * bar, P + 2 * bar + (slow ? bar : secs(.8)));
      return;
    }
    if (part === 'accompaniment') {
      const bars = Math.max(1, Math.round(L / bar)), tries = bars >= 3 ? [1 + rank % 2, 2 - rank % 2, 0] : [0, 1].filter(x => x < bars);
      let swept = -1;
      for (const j of tries) {
        const a0 = P + j * bar, a1 = Math.min(end, a0 + (slow ? 2 : 1) * bar);
        if (a1 - a0 < .99 || inLift(a0, a1)) continue;
        if (!o.clear(a0, a1)) { o.blocked.n++; continue; }
        // Travelling across the field, the sweep is the horns following the travel for a bar (the slide stops there).
        if (!o.lateral(a0, a1)) {
          if (s2 % 2 === 0 || !o.toward) { put({ cue: 'horn-swing', toward: 'side 1', half: 1 }, a0, a1, 2); put({ cue: 'horn-swing', toward: 'side 2', half: 2 }, a0, a1, 2); }
          else put({ cue: 'horn-swing', toward: o.toward }, a0, a1, 2);
        }
        sweeps.push([a0, a1]); swept = j; break;
      }
      // The sustain after the sweep, before the hit (or after a hit early in the phrase).
      const sus = swept >= 0 ? P + (swept + (slow ? 2 : 1)) * bar : P + 2 * bar, until = sus < accentAt - .5 ? accentAt : end;
      if (sus < until - .5) body(slow ? 'lean' : 'lunge', sus, Math.min(until, sus + (slow ? 2 * bar : secs(.8))), 'lean');
      return;
    }
    // The accent on the hit: a jump where they hold, else a lean back (a contract when the phrase has leaned back already).
    const accent = () => body('jump', accentAt - secs(.4), accentAt, out.some(l => l.step.cue === 'lean-back' && l.start >= P - 1e-9) ? 'contract' : 'lean-back', onHit);
    if (L < 2 * bar) { accent(); return; }
    if (slow) {
      body('turn', P, P + bar); body('lean-back', P + bar + beat, end - (last ? 2 * bar : beat));
      if (last) body('kneel', end - 2 * bar, end);
      return;
    }
    // Three shapes of phrase, in turn, so a section resting for several sets does not repeat itself.
    const turnLen = Math.max(secs(1), Math.min(bar, 2 * beat)), shape = L >= 4 * bar ? s2 % 3 : 0;
    if (shape === 0) {
      body(s2 % 2 ? 'contract' : 'lean', P + beat, P + beat + secs(.6));
      if (!body('turn', P + bar, P + bar + turnLen)) body('lean-back', P + bar, P + bar + secs(.8));
      if (L >= 4 * bar) body('lunge', P + 2 * bar, P + 2 * bar + secs(.8), 'lean');
    } else if (shape === 1) {
      body('turn', P, P + turnLen);
      body('contract', P + bar + beat, P + bar + beat + secs(.6));
      body('lean-back', P + 2 * bar, P + 3 * bar - beat);
    } else {
      body('lean', P, P + 2 * bar - beat);
      if (!body('turn', P + 2 * bar, P + 2 * bar + turnLen)) body('kneel', P + 2 * bar, P + 3 * bar);
    }
    accent();
  });
  if (playing) for (const [a0, a1] of o.slides) {
    let pieces: [number, number][] = [[a0, a1]];
    for (const [x, y] of sweeps) pieces = pieces.flatMap(([p, q]): [number, number][] => q <= x || p >= y ? [[p, q]] : ([[p, x], [y, q]] as [number, number][]).filter(([u, v]) => v - u >= 2));
    for (const [p, q] of pieces) if (q - p >= 2) put({ cue: 'horn-swing', toward: 'box' }, p, q, 1);
  }
  return out.sort((x, y) => x.start - y.start || x.end - y.end);
}

const offFront = (heading: number) => Math.abs(((heading % 360) + 540) % 360 - 180);
/**
 * Per count of the move: the share of a unit travelling, travelling across the field (horns toward a sideline unless they
 * slide) and travelling toward the back facing it. Facings as set where most travellers have one, else the unit's mean
 * heading, so a diagonal does not flicker between the two.
 */
function motionOf(project: Project, index: number, ids: string[]) {
  const move = effectiveMove(project, index - 1), C = move.counts, from = project.sets[index - 1].positions, to = project.sets[index].positions;
  const n = Math.max(1, Math.ceil(C - 1e-9)), N = Math.max(1, ids.length), moving: number[] = [], lateral: number[] = [], away: number[] = [];
  const at = (id: string, t: number) => sampleMovement(from[id], to[id], move.paths[id], Math.min(C, t), C, move.transition);
  for (let k = 0; k < n; k++) {
    const facings = sampleFacings(project, index, Math.min(1, (k + .5) / C));
    let mv = 0, ux = 0, uy = 0, faced = 0, fl = 0, fa = 0;
    for (const id of ids) {
      const p0 = at(id, k), p1 = at(id, k + 1), dx = p1.x - p0.x, dy = p1.y - p0.y, d = Math.hypot(dx, dy);
      if (d <= .05) continue;
      mv++; ux += dx / d; uy += dy / d;
      const f = facingAt(facings, id);
      if (f !== undefined) { faced++; const off = offFront(f); if (off > 50 && off < 130) fl++; else if (off >= 130) fa++; }
    }
    moving.push(mv / N);
    if (faced > mv / 2) { lateral.push(fl / N); away.push(fa / N); continue; }
    const off = mv ? offFront(Math.atan2(ux, uy) * 180 / Math.PI) : 0;
    lateral.push(off > 50 && off < 130 ? mv / N : 0); away.push(off >= 130 ? mv / N : 0);
  }
  return { n, moving, lateral, away };
}

/** A wind section staged in front of the other winds, near the middle and not spanning most of the picture (a soloist line). */
function frontFeature(pos: Record<string, { x: number; y: number }>, ids: string[], rest: string[]): boolean {
  const rx = rest.map(id => pos[id].x), x0 = Math.min(...rx), x1 = Math.max(...rx), width = Math.max(1, x1 - x0), cx = (x0 + x1) / 2;
  const frontAt = (x: number) => { const near = rest.filter(id => Math.abs(pos[id].x - x) < 3).map(id => pos[id].y); return near.length ? Math.max(...near) : -Infinity; };
  const qs = ids.map(id => pos[id]), span = Math.max(...qs.map(q => q.x)) - Math.min(...qs.map(q => q.x));
  return qs.filter(q => q.y > frontAt(q.x) + 1.5 && Math.abs(q.x - cx) <= .3 * width + 4).length >= .6 * qs.length && span <= .6 * width;
}

/** Runs of counts where ok holds, gaps of one count bridged, at least `min` counts long. */
const runs = (v: number[], ok: (x: number) => boolean, min: number): [number, number][] => {
  const out: [number, number][] = []; let s = -1;
  for (let k = 0; k <= v.length; k++) {
    if (k < v.length && ok(v[k])) { if (s < 0) s = k; continue; }
    if (s < 0) continue;
    if (k + 1 < v.length && ok(v[k + 1])) continue;
    if (k - s >= min) out.push([s, k]);
    s = -1;
  }
  return out;
};
const list = (xs: string[]) => xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;

function windPhrase(args: Record<string, unknown>, ctx: Context) {
  const s = sessionOf(ctx, args), project = s.project;
  const a = setIndex(project, args.set), b = args.through === undefined ? a : setIndex(project, args.through, 'through');
  if (b < a) throw new ToolError('through must be the same set or a later one.');
  const sets = Array.from({ length: b - a + 1 }, (_, k) => a + k).filter(i => i > 0);
  if (!sets.length) throw new ToolError('Set 1 has no incoming move; write phrases into later sets.');
  const secOf = new Map(project.sections.map(x => [x.id, x]));
  const isWind = (p: Performer) => { const k = sectionKind(secOf.get(p.sectionId)!); return (k === 'brass' || k === 'woodwind') && !s.fixed.has(p.id); };
  const chosen = args.members !== undefined ? members(s, args.members).filter(isWind) : project.performers.filter(isWind);
  if (!chosen.length) throw new ToolError('No winds to phrase: name wind members (for example "brass" or "Mellophones") or add brass or woodwind sections.');
  const inChosen = new Set(chosen.map(p => p.id));
  const melodyGiven = args.melody === undefined ? undefined : new Set(members(s, args.melody, 'melody').map(p => p.id).filter(id => inChosen.has(id)));
  const tacet = new Set(args.tacet === undefined ? [] : members(s, args.tacet, 'tacet').map(p => p.id).filter(id => inChosen.has(id)));
  if (melodyGiven && !melodyGiven.size) throw new ToolError('melody names no wind player among those being phrased.');
  if (melodyGiven && [...melodyGiven].some(id => tacet.has(id))) throw new ToolError('melody and tacet name the same players: a section cannot carry the melody while it rests.');
  const style = String(args.style ?? 'auto');
  if (!['auto', 'drive', 'ballad', 'impact', 'feature'].includes(style)) throw new ToolError('style must be auto, drive, ballad, impact or feature.');
  const climaxAt = args.climax === undefined ? -1 : setIndex(project, args.climax, 'climax');
  // Hits: counts within each move (or {set, count}); by default each set's arrival.
  const hitsFor = new Map<number, number[]>();
  if (args.hits !== undefined) {
    if (!Array.isArray(args.hits)) throw new ToolError('hits must be a list of counts within each move, or of {set, count}.');
    for (const h of args.hits as unknown[]) {
      const one = typeof h === 'number' ? { at: sets, count: h } : h && typeof h === 'object' ? { at: [setIndex(project, (h as { set: unknown }).set, 'hits set')], count: Number((h as { count: unknown }).count) } : undefined;
      if (!one || !Number.isFinite(one.count)) throw new ToolError('hits must be a list of counts within each move, or of {set, count}.');
      for (const i of one.at) {
        if (!sets.includes(i)) throw new ToolError(`hits names ${setLabel(project, i)}, outside the sets being phrased (${setLabel(project, sets[0])} to ${setLabel(project, sets[sets.length - 1])}).`);
        const C = project.moves[i - 1].counts;
        if (one.count <= 0 || one.count > C + 1e-9) throw new ToolError(`A hit at count ${one.count} is outside the move into ${setLabel(project, i)} (counts 0 to ${C}; the arrival is ${C}).`);
        hitsFor.set(i, [...(hitsFor.get(i) ?? []), one.count]);
      }
    }
  }
  const guardIds = new Set(project.performers.filter(p => sectionKind(secOf.get(p.sectionId)!) === 'guard').map(p => p.id));
  const written: { set: number; unit: string; part: Part; cues: string[] }[] = [], skipped: string[] = [], around: string[] = [], notes: string[] = [];
  const tally = { melody: new Map<string, number>(), accompaniment: new Map<string, number>(), tacet: new Map<string, number>() };
  const names = { melody: new Set<string>(), accompaniment: new Set<string>(), tacet: new Set<string>() };
  const blocked = { n: 0 }, blockedSets = new Set<number>(), climaxSets: number[] = [], slideSets = new Set<number>(), builds = new Map<number, Map<string, number>>(), bandSets = new Set<number>();
  let trimmed = 0, melodyWhy = melodyGiven ? 'as given' : '';
  edit(s, `Wind phrases in ${sets.length === 1 ? setLabel(project, sets[0]) : `Sets ${sets[0] + 1}–${sets[sets.length - 1] + 1}`}`, draft => {
    for (const index of sets) {
      const move = draft.moves[index - 1], C = move.counts, mid = setStartCount(draft, index - 1) + C / 2, { bar, tempo, beats } = barAt(draft, mid);
      const pos = draft.sets[index].positions, axis = draft.field.width / 2, hits = [...new Set(hitsFor.get(index) ?? (args.hits === undefined ? [C] : []))].sort((x, y) => x - y);
      let score = readScore(draft).filter(c => c.set === index);
      // The melody: as given; else a wind section staged in front of (or inside) the other winds; else the trumpets (or
      // sopranos) and mellophones.
      let melody = melodyGiven;
      if (!melody) {
        const playing = chosen.filter(p => !tacet.has(p.id)), bySec = new Map<string, string[]>();
        for (const p of playing) bySec.set(p.sectionId, [...(bySec.get(p.sectionId) ?? []), p.id]);
        const featured = [...bySec.values()].filter(ids => { const rest = playing.filter(p => !ids.includes(p.id)).map(p => p.id); return rest.length >= 4 && ids.length <= .4 * playing.length && frontFeature(pos, ids, rest); }).flat();
        const high = playing.filter(p => HIGH.test(secOf.get(p.sectionId)!.name)).map(p => p.id);
        melody = new Set(featured.length ? featured : high.length ? high : playing.filter(p => familyOf(secOf.get(p.sectionId)!) === 'woodwinds').map(p => p.id));
        const why = featured.length ? 'staged in front' : 'by name';
        melodyWhy = !melodyWhy || melodyWhy === why ? why : 'by name, or staged in front where a section is';
      }
      const partOf = (id: string): Part => tacet.has(id) ? 'tacet' : melody!.has(id) ? 'melody' : 'accompaniment';
      // A build (the winds landing in turn): each group's hit is on its own landing rather than on the set's arrival.
      const landed = args.hits === undefined ? buildLandings(draft, index, chosen.filter(p => !tacet.has(p.id)).map(p => p.id), bar) : undefined;
      if (landed) builds.set(index, landed);
      // Units: the melody as one; the others by family (low brass, woodwinds, high brass), answering in that order.
      const units = new Map<string, { part: Part; family: Family; people: Performer[] }>();
      for (const p of chosen) {
        const part = partOf(p.id), family = familyOf(secOf.get(p.sectionId)!), key = part === 'melody' ? 'melody' : `${part}|${family}`;
        if (!units.has(key)) units.set(key, { part, family, people: [] });
        units.get(key)!.people.push(p);
      }
      const nameOf = (people: Performer[]) => list([...new Set(people.map(p => p.sectionId))].map(id => {
        const sec = secOf.get(id)!, mine = people.filter(p => p.sectionId === id), all = chosen.filter(p => p.sectionId === id);
        return mine.length === all.length ? sec.name : `${sec.name} (${labelRanges(draft, mine.map(p => p.id))})`;
      }));
      // The guard's big tosses in this move: no wind body move or sweep starts while one is in the air.
      const air = score.filter(c => c.kind === 'toss' && BIG_TOSS.has(c.toss ?? '') && c.performers.some(id => guardIds.has(id))).map(c => [c.start, c.end] as const);
      const clear = (x: number, y: number) => !air.some(([w0, w1]) => x < w1 - 1e-9 && y > w0 + 1e-9);
      const busy = new Map<string, [number, number, boolean][]>();
      const mark = (id: string, x: number, y: number, horn: boolean) => busy.set(id, [...(busy.get(id) ?? []), [x, y, horn]]);
      const fresh: { entry: ScoreCue; prio: number; unit: string; part: Part; band?: boolean }[] = [];
      const ranked = [...units.values()].sort((x, y) => FAMILY_RANK[x.family] - FAMILY_RANK[y.family]);
      let answer = 0;
      const awayHere: { names: string[]; from: number; to: number }[] = [];
      for (const u of ranked) {
        const ids = u.people.map(p => p.id), name = nameOf(u.people), own = new Set(ids);
        for (const c of score) if (c.end - c.start > 1e-6) for (const id of c.performers) if (own.has(id)) mark(id, c.start, c.end, HORN_SET.has(c.kind));
        for (const c of draft.choreography ?? []) if (c.moveId === move.id && c.preset !== 'flag-up') for (const id of c.performerIds) if (own.has(id)) mark(id, c.start, c.end, false);
        const has = ids.some(id => busy.has(id));
        const coverage = ids.reduce((acc, id) => { const iv = [...(busy.get(id) ?? [])].sort((x, y) => x[0] - y[0]); let t = 0, sum = 0; for (const [x, y] of iv) { const st = Math.max(x, t); if (y > st) { sum += y - st; t = y; } } return acc + Math.min(1, sum / C); }, 0) / ids.length;
        if (has && !args.replace && coverage >= .5) { skipped.push(`${setLabel(draft, index)} ${name}`); continue; }
        if (has && args.replace) {
          score = score.flatMap(c => { if (c.kind === 'silk' || c.kind === 'equipment') return [c]; const rest = c.performers.filter(id => !own.has(id)); return rest.length === c.performers.length ? [c] : rest.length ? [{ ...c, performers: rest }] : []; });
          draft.choreography = (draft.choreography ?? []).flatMap(c => c.moveId !== move.id || c.preset === 'flag-up' ? [c] : (() => { const rest = c.performerIds.filter(id => !own.has(id)); return rest.length ? [{ ...c, performerIds: rest }] : []; })());
          if (!draft.choreography.length) delete draft.choreography;
          for (const id of ids) busy.delete(id);
        }
        if (has && !args.replace) around.push(`${setLabel(draft, index)} ${name}`);
        const stands = stillness(draft, index, ids), m = motionOf(draft, index, ids), ks = (x: number, y: number) => { const out: number[] = []; for (let k = Math.max(0, Math.floor(x + 1e-9)); k < Math.min(m.n, Math.ceil(y - 1e-9)); k++) out.push(k); return out; };
        const slides = u.part === 'tacet' ? [] : runs(m.lateral, x => x >= .5, Math.min(4, bar));
        if (slides.length) slideSets.add(index + 1);
        const awayRuns = u.part === 'tacet' ? [] : runs(m.away, x => x >= .5, 4);
        if (awayRuns.length) awayHere.push({ names: [...new Set(u.people.map(p => secOf.get(p.sectionId)!.name))], from: awayRuns[0][0], to: awayRuns[0][1] });
        const cx = centroid(ids.map(id => pos[id])).x, toward: 'side 1' | 'side 2' | undefined = Math.abs(cx - axis) > 4 ? (cx < axis ? 'side 2' : 'side 1') : undefined;
        const climax = index === draft.sets.length - 1 || index === climaxAt;
        const before = blocked.n;
        const early = new Map<number, string[]>();
        if (landed && u.part !== 'tacet') for (const id of ids) { const t = landed.get(id) ?? 0; if (t > 1e-9 && t <= C - 1 + 1e-9) early.set(t, [...(early.get(t) ?? []), id]); }
        const landings = [...early].sort((x, y) => x[0] - y[0]).map(([at, who]) => ({ at, ids: who })), landers = new Set(landings.flatMap(g => g.ids));
        const laid = composeWinds({ part: u.part, tempo, bar, beats, C, hits, climax, style, seed: index + FAMILY_RANK[u.family], rank: u.part === 'accompaniment' ? answer++ : 0, size: ids.length, toward, slides,
          landings, arrivers: ids.filter(id => !landers.has(id)),
          still: (x, y) => ks(x, y).every(k => m.moving[k] <= .25), lateral: (x, y) => { const v = ks(x, y); return v.length > 0 && v.reduce((acc, k) => acc + m.lateral[k], 0) / v.length >= .5; }, clear, blocked });
        if (blocked.n > before) blockedSets.add(index + 1);
        if (climax && u.part !== 'tacet' && !climaxSets.includes(index + 1)) climaxSets.push(index + 1);
        const free = (who: string[], x: number, y: number, horn: boolean) => who.filter(id => !(busy.get(id) ?? []).some(([p, q, h]) => h === horn && p < y - 1e-6 && q > x + 1e-6));
        for (const l of laid) {
          // A sweep out from the centre: the half on the Side 1 side swings to Side 1, the other half to Side 2.
          // A lunge, kneel or jump is the section's only where it holds; a member still travelling there sits it out.
          // A member whose horns came up within the bar before (a pop already written) does not lift again.
          const pool = l.step.who ?? (l.step.half ? ids.filter(id => (pos[id].x < cx) === (l.step.half === 1)) : ids), who = free(pool, l.start, l.end, HORN_SET.has(l.step.cue)).filter(id => !HELD.has(l.step.cue) || stands(id, l.start, l.end))
            .filter(id => l.step.cue !== 'horns-up' || !score.some(c => c.kind === 'horns-up' && c.performers.includes(id) && c.end >= l.start - bar - 1e-9 && c.end <= l.end + 1e-9));
          if (!who.length || who.length < Math.ceil(pool.length / 2)) continue;
          const entry: ScoreCue = { set: index, start: l.start, end: l.end, kind: l.step.cue, performers: who };
          if (l.step.angle !== undefined) entry.angle = l.step.angle;
          if (l.step.toward) entry.toward = l.step.toward;
          if (l.step.order && who.length > 1) { const sp = Math.min(l.step.spread ?? 1, l.end - l.start - 1); if (sp >= .25) { entry.ripple = round(sp / (who.length - 1), 10000); entry.order = l.step.order; } }
          fresh.push({ entry, prio: l.prio, unit: name, part: u.part, band: l.step.band });
        }
        names[u.part].add(name);
      }
      if (awayHere.length) notes.push(`${list(awayHere.flatMap(x => x.names))} travel toward the back sideline in Set ${index + 1} (counts ${Math.min(...awayHere.map(x => x.from))}–${Math.max(...awayHere.map(x => x.to))}) facing their travel, so they play away from the box; facings_set {face: "box"} marches them backward.`);
      // At the climax every playing wind lifts into the arrival in one ripple from the centre of the band.
      const band = fresh.filter(f => f.band);
      if (band.length) bandSets.add(index + 1);
      if (band.length > 1) {
        const who = [...new Set(band.flatMap(f => f.entry.performers))], start = Math.min(...band.map(f => f.entry.start)), end = Math.max(...band.map(f => f.entry.end));
        const sp = Math.min(2, end - start - 1);
        for (const f of band) fresh.splice(fresh.indexOf(f), 1);
        fresh.push({ entry: { set: index, start, end, kind: 'horns-up', angle: 45, performers: who, ...(who.length > 1 && sp >= .25 ? { ripple: round(sp / (who.length - 1), 10000), order: 'center-out' as const } : {}) }, prio: 0, unit: 'All playing winds', part: 'melody' });
      }
      // The set's notes hold at most PROJECT_LIMITS.text.notes characters: body work goes first, then sweeps, never the hits.
      let cues = [...score, ...fresh.map(f => f.entry)];
      if (notesWith(draft, index, cues).length > PROJECT_LIMITS.text.notes) {
        const order = [...fresh].sort((x, y) => y.prio - x.prio || y.entry.start - x.entry.start);
        while (order.length && order[0].prio > 0 && notesWith(draft, index, cues).length > PROJECT_LIMITS.text.notes) { const f = order.shift()!; fresh.splice(fresh.indexOf(f), 1); trimmed++; cues = [...score, ...fresh.map(x => x.entry)]; }
      }
      draft.sets[index].notes = notesWith(draft, index, cues);
      const byUnit = new Map<string, { part: Part; cues: string[] }>();
      for (const f of fresh) {
        const kind = f.entry.kind === 'horns-up' ? 'hit' : f.entry.kind === 'horn-swing' ? (f.entry.toward === 'box' ? 'slide' : 'sweep') : f.entry.kind;
        tally[f.part].set(kind, (tally[f.part].get(kind) ?? 0) + 1);
        if (!byUnit.has(f.unit)) byUnit.set(f.unit, { part: f.part, cues: [] });
        byUnit.get(f.unit)!.cues.push(f.entry.performers.length < chosen.length && f.entry.kind === 'horn-swing' && f.entry.toward !== 'box' ? `${cueText(f.entry)} (${labelRanges(draft, f.entry.performers)})` : cueText(f.entry));
      }
      for (const [unit, w] of byUnit) written.push({ set: index + 1, unit, part: w.part, cues: w.cues });
    }
  });
  if (!written.length) return { summary: `No wind phrase written: ${skipped.length ? `every unit already has most of its work in ${skipped.length === 1 ? 'that set' : 'those sets'} (replace: true rewrites it)` : 'nothing to write'}.`, data: { written, skipped } };
  const setsDone = [...new Set(written.map(w => w.set))], range = setsDone.length === 1 ? `Set ${setsDone[0]}` : `Sets ${setsDone[0]}–${setsDone[setsDone.length - 1]}`;
  // Each build's landings before the arrival.
  const landingRows = [...builds].sort((x, y) => x[0] - y[0]).map(([i, m]) => {
    const C = project.moves[i - 1].counts, by = new Map<number, string[]>();
    for (const [id, t] of m) if (t > 1e-9 && t <= C - 1 + 1e-9) by.set(t, [...(by.get(t) ?? []), id]);
    const rows = [...by].sort((x, y) => x[0] - y[0]);
    return { set: i + 1, counts: rows.map(r => r[0]), groups: rows.map(([count, ids]) => ({ count, members: labelRanges(project, ids) })) };
  }).filter(r => r.counts.length);
  // At the climax: the arrival's lift in one ripple from the centre, and in a build each group's 45° lift on its landing.
  const rippled = climaxSets.filter(n => bandSets.has(n)), stacked = climaxSets.filter(n => landingRows.some(r => r.set === n));
  const climaxText = !rippled.length && !stacked.length ? '' : `; at the climax (Set ${climaxSets.join(', ')}) ${[stacked.length ? `each group lifts 45° on its landing and holds to the arrival${climaxSets.length > 1 ? ` (Set ${stacked.join(', ')})` : ''}` : '', rippled.length ? `every playing wind ${stacked.length ? 'still travelling ' : ''}lifts 45° into the arrival in one ripple from the centre${climaxSets.length > 1 && stacked.length ? ` (Set ${rippled.join(', ')})` : ''}` : ''].filter(Boolean).join(', and ')}`;
  const WORDS: Record<string, [string, string]> = { hit: ['horn lift into a hit', 'horn lifts into hits'], slide: ['slide to the box', 'slides to the box'], sweep: ['horn sweep', 'horn sweeps'] };
  const counted = (part: Part) => [...tally[part]].sort((x, y) => y[1] - x[1]).map(([k, n]) => k === 'horns-down' ? 'horns down' : `${n} ${(WORDS[k] ?? [k, `${k}s`])[n === 1 ? 0 : 1]}`).join(', ');
  const partText = (part: Part, label: string, why = '') => names[part].size ? `${label} ${list([...names[part]])}${why}: ${counted(part)}` : '';
  const total = written.reduce((acc, w) => acc + w.cues.length, 0);
  const lines = [
    `Wrote wind phrases in ${range} (${total} cues).`,
    `${[partText('melody', 'Melody', ` (${melodyWhy}; melody changes it)`), partText('accompaniment', 'Accompaniment'), partText('tacet', 'Resting (tacet)')].filter(Boolean).join('. ')}.`,
    `Hits: ${args.hits === undefined ? 'each set’s arrival (hits puts them on the music)' : `${[...hitsFor].sort((x, y) => x[0] - y[0]).map(([i, h]) => `Set ${i + 1} at ${h.join(', ')}`).join('; ')}`}${landingRows.length ? `; in the build${landingRows.length > 1 ? 's' : ''} each group lifts on its own landing (${landingRows.map(r => `Set ${r.set}: ${r.counts.length > 6 ? `${r.counts.length} landings from ${r.counts[0]} to ${r.counts[r.counts.length - 1]}` : `at ${r.counts.join(', ')}`}`).join('; ')}) and holds its horns up to the arrival when it lands within two bars of it (four at the climax)` : ''}${climaxText}.`,
    slideSets.size ? `Slides (horns to the box while travelling across the field) in ${list([...slideSets].map(n => `Set ${n}`))}.` : '',
    blocked.n ? `Kept ${blocked.n} body move(s) or sweep(s) off the counts the guard’s doubles and bigger are in the air (${list([...blockedSets].map(n => `Set ${n}`))}), so the eye goes to the toss.` : '',
    `For example ${written.slice(0, 2).map(w => `${w.unit} in Set ${w.set}: ${w.cues.slice(0, 4).join(', ')}`).join('; ')} (every cue in written[] and visual_score).`,
    around.length ? `Phrased around work already written in ${around.length} unit-set(s): those members sit out the cues it overlaps.` : '',
    skipped.length ? `Left ${skipped.length} unit-set(s) whose work was mostly written already (replace: true rewrites them).` : '',
    trimmed ? `Left out ${trimmed} body cue(s) where a set's notes would pass ${PROJECT_LIMITS.text.notes} characters.` : '',
    notes.length ? `Note: ${notes.slice(0, 3).join(' ')}${notes.length > 3 ? ` (${notes.length - 3} more in notes[])` : ''}` : '',
  ];
  return { summary: lines.filter(Boolean).join(' '), data: { written, parts: { melody: [...names.melody], accompaniment: [...names.accompaniment], tacet: [...names.tacet] }, hits: Object.fromEntries([...sets].map(i => [i + 1, hitsFor.get(i) ?? (args.hits === undefined ? [project.moves[i - 1].counts] : [])])), ...(landingRows.length ? { landings: Object.fromEntries(landingRows.map(r => [r.set, r.groups])) } : {}), blocked: blocked.n, ...(notes.length ? { notes } : {}), ...(skipped.length ? { skipped } : {}), ...(around.length ? { around } : {}), ...(trimmed ? { trimmed } : {}) } };
}

export const windTools: Tool<Context>[] = [
  {
    name: 'wind_phrase', title: 'Wind phrases',
    description: 'Writes the winds’ horn and body work as phrases over the counts of each move in a set or a range of sets (set to through), in parts, four-bar phrases with cues on the beats (the beat groups of 7/8 included). The melody (melody; default a wind section staged in front of the other winds, else the trumpets or sopranos and mellophones) plays to the box: a slide (horn swing to the box) wherever it travels across the field, horns up into every hit rippled from the centre, a lunge on the sustain only where it holds, a lean back into the climax, a kneel at a ballad’s held ending. The other playing winds accompany: a horn sweep for a bar each phrase (out from the centre, or toward the middle of the field; low brass, woodwinds and high brass a bar apart), a sway or a lunge on the sustain, the hits with the melody. Sections that rest (tacet) put their horns down and the body carries the phrase: a gesture, a turn, a lunge where they hold, an accent on the hit. hits: counts within each move ([12, 16]) or [{set, count}] where the band hits; default each set’s arrival, and in a build (staggered_development, a cascade: the winds landing in turn) each group’s own landing: a group landing within two bars of the arrival (four at the climax) lifts there and holds its horns up to it, one landing earlier pops on its landing and lifts again with the arrival. Members whose horns came up in the bar before are not lifted again. Body moves that need the feet (lunge, kneel, jump) are written only where the section holds, and never for a member still travelling there, and no body move or sweep starts while the guard’s doubles and bigger are in the air, so the eye goes to the toss. At the climax (climax, or the show’s last set) every playing wind lifts 45° into the arrival in one ripple (in a build, on its landing). Work already written stays (its members sit out the cues it overlaps; replace: true rewrites). Run it before guard_phrase and the guard catches on the wind hits. Says where a section plays away from the box (travelling toward the back facing its travel).',
    inputSchema: S.obj({ session, set: { type: ['integer', 'string'], description: 'First destination set.' }, through: { type: ['integer', 'string'], description: 'Last destination set (default: set).' }, members: { description: 'Wind performers to phrase (default: every brass and woodwind section).' }, melody: { description: 'Who carries the melody in these sets (sections or members).' }, tacet: { description: 'Who rests in these sets (sections or members): horns down, body work.' }, hits: { type: 'array', items: { type: ['number', 'object'] }, description: 'Counts within each move where the band hits, or {set, count} for one set. Default: each set’s arrival, or in a build each group’s landing.' }, style: S.enum(['auto', 'drive', 'ballad', 'impact', 'feature']), climax: { type: ['integer', 'string'], description: 'The set that carries the climax: its arrival gets the band’s 45° lift in one ripple (the show’s last set always does).' }, replace: S.bool('Rewrite wind work already written for these players in these sets.') }, ['session', 'set']),
    run: (args, ctx) => windPhrase(args, ctx),
  },
];
