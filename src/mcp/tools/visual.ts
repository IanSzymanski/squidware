// The visual layer written on top of the drill: facings, body and flag cues, equipment and colours, props, and the
// coordinate (dot) sheets performers learn from.
import fs from 'node:fs';
import path from 'node:path';
import { coordinateDescription, type CoordinatePrecision } from '../../coordinates';
import { directionFromFacing, facingAt, performerTurn } from '../../performerFacing';
import { CHOREOGRAPHY_LIMITS, incompatibleFlagPerformers } from '../../choreography';
import { equipmentKey, guardCatalog, instrumentCatalog } from '../../equipment';
import { frontEnsembleCatalog, isFrontEnsembleModel, type FrontEnsembleModel } from '../../frontEnsemble';
import { STAGING_LIMITS, type StagingPose } from '../../staging';
import { isCustomSurface } from '../../surfaces';
import { effectiveMove } from '../../groupMotion';
import { sampleProject, setStartCount } from '../../domain';
import { centroid } from '../../authoring/geometry';
import { S } from '../schema';
import { ToolError, type Tool } from '../server';
import type { Session } from '../session';
import { edit, labels, measureOf, members, sessionOf, sortedLabels, type Context } from '../context';
import { angle, length, point, setIndex, type PointInput } from '../resolve';
import { HORN, RIPPLE_ORDERS, SCORE_KINDS, TOSS, cueLabels, cueText, cuesFor, labelRanges, notesWith, readScore, towardFacing, unsuited, type ScoreCue, type ScoreKind } from '../visualScore';
import type { ChoreographyCue, MarchingDirection, Performer, Point, Project } from '../../types';

const session = S.str('Session ID.');
const setRef = { type: ['integer', 'string'], description: 'Set: number, ID or name.' };
const memberSel = { description: 'Performers (labels, ranges, sections, groups, role:<name>, all). Default all.' };
const pointS = { description: 'Point: {x, y} yards or drill text ("50, front hash").' };
const lengthS = { type: ['number', 'string'], description: 'Yards or "4 steps".' };

const wrap = (a: number) => { const r = Math.round((((a % 360) + 360) % 360) * 100) / 100; return r >= 360 ? 0 : r; };
/** Stored facings face the front sideline at 0 and Side 2 at 90; field angles point to Side 2 at 0 and the front at 90. */
export const facingFromFieldAngle = (deg: number) => wrap(90 - deg);
const facingToward = (from: Point, to: Point) => wrap(Math.atan2(to.x - from.x, to.y - from.y) * 180 / Math.PI);
const COMPASS = ['front', 'front angled to Side 2', 'Side 2', 'back angled to Side 2', 'back', 'back angled to Side 1', 'Side 1', 'front angled to Side 1'];
export const facingWords = (a: number) => COMPASS[Math.round(wrap(a) / 45) % 8];
const BOX_DEPTH = 30, HELD_TURN = 15;
const round2 = (n: number) => Math.round(n * 100) / 100;

function setRange(project: Project, args: Record<string, unknown>): number[] {
  const a = setIndex(project, args.set), b = args.through === undefined ? a : setIndex(project, args.through, 'through');
  if (b < a) throw new ToolError('through must be the same set or a later one.');
  return Array.from({ length: b - a + 1 }, (_, k) => a + k);
}

/** Where a group aims: the press box, the group's own centre, other performers, or any point. */
function aimPoint(s: Session, index: number, input: unknown, people: readonly Performer[]): Point {
  const project = s.project, pos = project.sets[index].positions;
  if (typeof input === 'string') {
    const t = input.trim().toLowerCase();
    if (/^(the )?(press )?box$/.test(t)) return { x: project.field.width / 2, y: project.field.height + BOX_DEPTH };
    if (['center', 'centre', 'centroid', 'form center', 'inward'].includes(t)) return centroid(people.map(p => pos[p.id]));
    if (!/[,;]/.test(t) && !/\d+\s*(yd|ft|steps?)/.test(t)) {
      try { const who = members(s, input, 'toward', pos); if (who.length) return centroid(who.map(p => pos[p.id])); } catch { /* not a selector: read it as a point */ }
    }
  }
  return point(project, input as PointInput, 'toward');
}

/** Heading of travel arriving at (or leaving) a set, sampled from the real paths and group movement. */
function travelHeadings(project: Project, index: number, which: 'incoming' | 'outgoing', ids: readonly string[]): Record<string, number> {
  const out: Record<string, number> = {};
  if (which === 'incoming' ? index === 0 : index >= project.sets.length - 1) return out;
  const lo = setStartCount(project, which === 'incoming' ? index - 1 : index), hi = setStartCount(project, which === 'incoming' ? index : index + 1);
  const there = project.sets[index].positions, pending = new Set(ids);
  for (const dt of [.25, .5, 1, 2, 4, 8, 16, 32, 64, 128]) {
    if (!pending.size) break;
    const step = Math.min(dt, hi - lo), sample = sampleProject(project, which === 'incoming' ? hi - step : lo + step).positions;
    for (const id of [...pending]) {
      const q = sample[id], p = there[id];
      if (!q || !p) continue;
      const v = which === 'incoming' ? { x: p.x - q.x, y: p.y - q.y } : { x: q.x - p.x, y: q.y - p.y };
      if (Math.hypot(v.x, v.y) > .02) { out[id] = wrap(Math.atan2(v.x, v.y) * 180 / Math.PI); pending.delete(id); }
    }
    if (step >= hi - lo) break;
  }
  return out;
}

/** Marching directions implied by a facing held through a move (forward, backward or sideways); turning members are left alone. */
function inferDirections(draft: Project, moveIndex: number, ids: readonly string[]): Record<MarchingDirection, number> {
  const tally = { forward: 0, backward: 0, sideways: 0 } as Record<MarchingDirection, number>;
  const move = draft.moves[moveIndex];
  if (!move) return tally;
  const a = draft.sets[moveIndex], b = draft.sets[moveIndex + 1], eff = effectiveMove(draft, moveIndex);
  const dirs = { ...(move.marchingDirections ?? {}) };
  for (const id of ids) {
    const start = facingAt(a.facings, id), end = facingAt(b.facings, id);
    if (start === undefined || end === undefined) continue;
    // A facing that drifts a few degrees (horns to the box while travelling) still marches one way; real turns are left alone.
    const turn = performerTurn(start, end);
    if (Math.abs(turn) > HELD_TURN) continue;
    const held = wrap(start + turn / 2), d = directionFromFacing(a.positions[id], b.positions[id], eff.paths[id], held, held);
    if (!d) continue;
    dirs[id] = d; tally[d]++;
  }
  if (Object.keys(dirs).length) move.marchingDirections = dirs; else delete move.marchingDirections;
  return tally;
}

const COLORS: Record<string, string> = {
  red: '#d32f2f', crimson: '#b71c1c', maroon: '#7b1e2b', burgundy: '#7a1f3d', orange: '#ef6c00', gold: '#d4a017', yellow: '#f2c40f',
  green: '#2e7d32', emerald: '#1b8a5a', teal: '#00897b', cyan: '#00acc1', blue: '#1e63d6', royal: '#2448b8', navy: '#1a2a5a',
  purple: '#6a1b9a', violet: '#8e44ad', magenta: '#c2185b', pink: '#e78fb3', white: '#ffffff', silver: '#c0c0c0', gray: '#808080', grey: '#808080', black: '#111111',
};
function hexColor(input: unknown, label: string): string {
  const t = String(input).trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(t)) return t;
  if (/^#[0-9a-f]{3}$/.test(t)) return `#${[...t.slice(1)].map(c => c + c).join('')}`;
  const named = COLORS[t];
  if (named) return named;
  throw new ToolError(`${label} must be a hex colour such as "#1e63d6" or one of: ${Object.keys(COLORS).join(', ')}.`);
}

const sameSpot = (a: StagingPose, b: StagingPose) => a.x === b.x && a.y === b.y && a.width === b.width && a.depth === b.depth && a.height === b.height && a.angle === b.angle && a.visible === b.visible;
function findProp(project: Project, ref: unknown) {
  const t = String(ref ?? '').trim().toLowerCase(), list = project.stagingObjects ?? [];
  const hit = list.find(o => o.id.toLowerCase() === t) ?? list.find(o => o.name.toLowerCase() === t);
  if (!hit) throw new ToolError(`No prop “${String(ref)}”. Props: ${list.map(o => o.name).join(', ') || 'none (add one with props_add)'}.`);
  return hit;
}

const csvCell = (v: unknown) => { const t = v === undefined || v === null ? '' : String(v); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
const INLINE_LIMIT = 60_000;

export const visualTools: Tool<Context>[] = [
  {
    name: 'facings_set', title: 'Facings',
    description: 'Sets which way performers face at a set (and, with through, every set up to that one). Give one of: face (field degrees, 0 = Side 2, 90 = front; or front, back, side 1, side 2, box, inward, outward), toward or away (a point, performers such as "Snares" or "S1", "center" of the selection, or "box" = the press box), travel ("incoming": the heading they arrive on; "outgoing": the heading they leave on), or clear: true. Facings held through a move also set its marching directions (forward, backward, sideways) so the stride rules and drill_lint judge backward and slide travel correctly; set inferDirections false to skip that.',
    inputSchema: S.obj({ session, set: setRef, through: setRef, members: memberSel, face: { type: ['number', 'string'] }, toward: pointS, away: pointS, travel: S.enum(['incoming', 'outgoing']), clear: S.bool(), inferDirections: S.bool() }, ['session', 'set']),
    run(args, ctx) {
      const s = sessionOf(ctx, args), range = setRange(s.project, args);
      const modes = ['face', 'toward', 'away', 'travel', 'clear'].filter(k => args[k] !== undefined && args[k] !== false);
      if (modes.length !== 1) throw new ToolError('Give exactly one of face (degrees or front/back/side 1/side 2/box/inward/outward), toward or away (a point, performers, "center" or "box"), travel ("incoming" or "outgoing"), or clear: true.');
      let mode = modes[0], aim: unknown = args[mode];
      if (mode === 'face' && typeof aim === 'string') {
        const t = aim.trim().toLowerCase();
        if (/^(the )?(press )?box$/.test(t)) { mode = 'toward'; aim = 'box'; }
        else if (['inward', 'in', 'center', 'centre'].includes(t)) { mode = 'toward'; aim = 'center'; }
        else if (['outward', 'out'].includes(t)) { mode = 'away'; aim = 'center'; }
      }
      const lines: string[] = [], directionNotes: string[] = [], data: { set: number; facings: { label: string; degrees: number; facing: string }[] }[] = [];
      let missing = 0, total = 0;
      const touched = new Map<number, string[]>();
      const { project } = edit(s, `Facings (${mode}) at Set ${range[0] + 1}${range.length > 1 ? `–${range.at(-1)! + 1}` : ''}`, draft => {
        for (const index of range) {
          const people = members(s, args.members ?? 'all', 'members', s.project.sets[index].positions), pos = draft.sets[index].positions;
          const next: Record<string, number | undefined> = {};
          if (mode === 'clear') people.forEach(p => { next[p.id] = undefined; });
          else if (mode === 'travel') {
            const headings = travelHeadings(draft, index, args.travel === 'outgoing' ? 'outgoing' : 'incoming', people.map(p => p.id));
            people.forEach(p => { if (headings[p.id] === undefined) missing++; else next[p.id] = headings[p.id]; });
          } else if (mode === 'face') { const f = facingFromFieldAngle(angle(aim as number | string)); people.forEach(p => { next[p.id] = f; }); }
          else {
            const target = aimPoint(s, index, aim, people);
            people.forEach(p => { const at = pos[p.id]; if (Math.hypot(at.x - target.x, at.y - target.y) < .05) { missing++; return; } next[p.id] = mode === 'away' ? wrap(facingToward(at, target) + 180) : facingToward(at, target); });
          }
          const facings: Record<string, number> = { ...(draft.sets[index].facings ?? {}) };
          for (const [id, v] of Object.entries(next)) { if (v === undefined) delete facings[id]; else facings[id] = v; }
          if (Object.keys(facings).length) draft.sets[index].facings = facings; else delete draft.sets[index].facings;
          total += Object.keys(next).length;
          const tally = new Map<string, number>();
          for (const v of Object.values(next)) if (v !== undefined) tally.set(facingWords(v), (tally.get(facingWords(v)) ?? 0) + 1);
          if (index === range[0] || range.length <= 4) lines.push(`Set ${index + 1}: ${mode === 'clear' ? `cleared ${people.length}` : [...tally].sort((x, y) => y[1] - x[1]).map(([w, n]) => `${n} ${w}`).join('; ') || 'no change'}.`);
          data.push({ set: index + 1, facings: sortedLabels(people).filter(p => next[p.id] !== undefined).slice(0, 200).map(p => ({ label: p.label, degrees: next[p.id]!, facing: facingWords(next[p.id]!) })) });
          touched.set(index, people.map(p => p.id));
        }
        // Directions follow once every facing in the range is written: each touched move is inferred once.
        if (args.inferDirections === false) return;
        for (let m = Math.max(0, range[0] - 1); m <= Math.min(draft.moves.length - 1, range.at(-1)!); m++) {
          const ids = [...new Set([...(touched.get(m) ?? []), ...(touched.get(m + 1) ?? [])])];
          const t = inferDirections(draft, m, ids), n = t.forward + t.backward + t.sideways;
          if (n) directionNotes.push(`Move into Set ${m + 2}: ${[t.forward && `${t.forward} forward`, t.backward && `${t.backward} backward`, t.sideways && `${t.sideways} sideways`].filter(Boolean).join(', ')}.`);
        }
      });
      const unchanged = missing ? ` ${missing} performer(s) kept their facing (${mode === 'travel' ? 'no travel in that move' : 'standing on the target'}).` : '';
      const later = range.at(-1)! < project.sets.length - 1 && mode !== 'clear' && !project.sets[range.at(-1)! + 1].facings ? ' Later sets have no facings yet; extend with through, or add sets after this one (set_add copies facings).' : '';
      return { summary: `${lines.join(' ')}${range.length > 4 ? ` Same rule through Set ${range.at(-1)! + 1}.` : ''}${unchanged}${directionNotes.length ? ` Marching directions from facings: ${directionNotes.slice(0, 6).join(' ')}` : ''}${later}`, data: { sets: data, performersSet: total } };
    },
  },
  {
    name: 'visual_cue', title: 'Visual cues: horns, body, equipment',
    description: `Adds a visual cue inside the move into a set; start and end are counts within that move (0 = the set it leaves, the move's counts = arrival). Vocabulary:
- horns: "horns-up" (angle degrees above level, default 30), "horns-down" (default 45), "horns-level", "horn-swing" (toward: box, side 1, side 2, back, or a field angle); wind players only.
- body: "kneel", "lunge", "lean", "lean-back", "contract", "jump", "turn" (a full turn over the cue), plus the app's 3D presets "second" (turnout ${CHOREOGRAPHY_LIMITS.turnout.min}–${CHOREOGRAPHY_LIMITS.turnout.max}°) and "plie" (depth ${CHOREOGRAPHY_LIMITS.depth.min}–${CHOREOGRAPHY_LIMITS.depth.max}).
- guard equipment: "flag-up" (flag carriers), "toss" (toss: flat, single, double, triple, quad), "spin", "drop"; guard only.
- changes that last until changed: "silk" (color: hex or a colour name; flag carriers) and "equipment" (equipment: flag, guard-rifle, guard-saber, …), from start onward.
- "note" (text): anything else, kept on the cue sheet.
ripple (counts) starts each performer that much after the previous, in order (or spread: the counts from the first start to the last, whatever the group's size); start–end then spans the whole ripple, each performer holding the cue for that span less the spread (side1-to-side2, side2-to-side1, front-to-back, back-to-front, center-out, ends-in, listed). Cues show in render_set and render_move with view "box", on dot sheets and in visual_score. flag-up, second and plie also drive the app's 3D view; the rest are kept in the set's notes under "Visual score:". clear: true removes the move's cues (for members, or all).`,
    inputSchema: S.obj({ session, set: { ...setRef, description: 'Destination set of the move.' }, members: memberSel, cue: S.enum(['flag-up', 'second', 'plie', ...SCORE_KINDS]), start: S.num(), end: S.num(), transition: S.num(), turnout: S.num(), depth: S.num(), angle: S.num('Horn angle in degrees.'), toward: { type: ['string', 'number'], description: 'horn-swing target: box, side 1, side 2, back, or a field angle.' }, toss: S.enum(Object.keys(TOSS)), color: S.str('silk colour.'), equipment: S.str('equipment change.'), text: S.str('note text.'), ripple: S.num('Counts between successive performers.'), spread: S.num('Instead of ripple: counts from the first performer starting to the last (the ripple is spread / (performers - 1)).'), order: S.enum([...RIPPLE_ORDERS]), clear: S.bool() }, ['session', 'set']),
    run(args, ctx) {
      const s = sessionOf(ctx, args), index = setIndex(s.project, args.set);
      if (index === 0) throw new ToolError('Set 1 has no incoming move; cue the move into a later set.');
      const move = s.project.moves[index - 1];
      if (args.clear) {
        const people = args.members === undefined ? undefined : new Set(members(s, args.members).map(p => p.id));
        let removed = 0;
        edit(s, `Clear cues in the move into Set ${index + 1}`, draft => {
          const kept: ChoreographyCue[] = [];
          for (const c of draft.choreography ?? []) {
            if (c.moveId !== move.id) { kept.push(c); continue; }
            const rest = people ? c.performerIds.filter(id => !people.has(id)) : [];
            removed += c.performerIds.length - rest.length;
            if (rest.length) kept.push({ ...c, performerIds: rest });
          }
          if (kept.length) draft.choreography = kept; else delete draft.choreography;
          const score = readScore(draft).filter(c => c.set === index), left = score.flatMap(c => { const rest = people ? c.performers.filter(id => !people.has(id)) : []; removed += c.performers.length - rest.length; return rest.length ? [{ ...c, performers: rest }] : []; });
          draft.sets[index].notes = notesWith(draft, index, left);
        });
        return { summary: `Removed ${removed} performer cue(s) from the move into Set ${index + 1}.` };
      }
      const cue = String(args.cue ?? '');
      if (!['flag-up', 'second', 'plie', ...SCORE_KINDS].includes(cue)) throw new ToolError(`cue must be one of flag-up, second, plie, ${SCORE_KINDS.join(', ')}.`);
      const people = members(s, args.members ?? 'all', 'members', s.project.sets[index - 1].positions);
      const state = cue === 'silk' || cue === 'equipment';
      const start = Number(args.start ?? 0), end = Number(args.end ?? (state ? start : move.counts));
      if (!(start >= 0 && end <= move.counts && end >= start && (state || end > start))) throw new ToolError(`start and end must lie within the move (0–${move.counts} counts), end after start.`);
      const m0 = measureOf(s.project, setStartCount(s.project, index - 1) + start), when = `counts ${start}${end > start ? `–${end}` : ''} of ${move.counts} in the move into Set ${index + 1}${m0 ? ` (from m${m0.measure} beat ${m0.beat})` : ''}`;
      if (cue === 'flag-up' || cue === 'second' || cue === 'plie') {
        if (end - start < 2 * CHOREOGRAPHY_LIMITS.transitionMin) throw new ToolError(`A cue needs at least ${2 * CHOREOGRAPHY_LIMITS.transitionMin} counts to ease in and out.`);
        const transition = Math.max(CHOREOGRAPHY_LIMITS.transitionMin, Math.min(Number(args.transition ?? 1), (end - start) / 2));
        if (cue === 'flag-up') {
          const bad = incompatibleFlagPerformers(s.project, people.map(p => p.id));
          if (bad.length) throw new ToolError(`${bad.length} selected performer(s) carry no flag: ${labels(bad, 20)}. Give them flags with equipment_set {equipment: "flag"} or narrow members (for example "Flags").`);
        }
        const turnout = Number(args.turnout ?? CHOREOGRAPHY_LIMITS.turnout.default), depth = Number(args.depth ?? CHOREOGRAPHY_LIMITS.depth.default);
        const used = new Set((s.project.choreography ?? []).map(c => c.id));
        let n = used.size + 1; while (used.has(`cue-${n}`)) n++;
        const base = { id: `cue-${n}`, moveId: move.id, fromSetId: move.fromSetId, toSetId: move.toSetId, performerIds: people.map(p => p.id), start, end, transition };
        const entry: ChoreographyCue = cue === 'flag-up' ? { ...base, preset: 'flag-up' } : cue === 'second' ? { ...base, preset: 'second', turnout } : { ...base, preset: 'plie', turnout, depth };
        edit(s, `Cue ${cue} for ${people.length} in the move into Set ${index + 1}`, draft => { draft.choreography = [...(draft.choreography ?? []), entry]; });
        return { summary: `Cue ${entry.id}: ${cue} for ${people.length} performer(s), ${when}.`, data: { cue: entry } };
      }
      const kind = cue as ScoreKind, bad = unsuited(s.project, kind, people);
      if (bad.length) throw new ToolError(`${kind} is for ${(HORN as readonly string[]).includes(kind) ? 'wind players' : kind === 'silk' ? 'flag carriers' : 'the guard'}; ${bad.length} selected performer(s) are not: ${labels(bad, 20)}. Narrow members${kind === 'silk' ? ' or give them flags with equipment_set' : ''}.`);
      const entry: ScoreCue = { set: index, start, end, kind, performers: people.map(p => p.id) };
      if (args.angle !== undefined) entry.angle = Number(args.angle);
      if (kind === 'horn-swing') { entry.toward = String(args.toward ?? 'box'); if (towardFacing(entry.toward) === undefined) throw new ToolError('toward must be box, side 1, side 2, back or a field angle in degrees.'); }
      if (kind === 'toss') entry.toss = String(args.toss ?? 'single');
      if (kind === 'silk') { if (args.color === undefined) throw new ToolError('silk needs color.'); entry.color = hexColor(args.color, 'color'); }
      if (kind === 'equipment') { const key = String(args.equipment ?? '').trim().toLowerCase(); if (!key) throw new ToolError('equipment needs the new equipment, for example guard-rifle.'); entry.equipment = equipmentKey(key) ?? key; }
      if (kind === 'note') { if (!args.text) throw new ToolError('note needs text.'); entry.text = String(args.text).slice(0, 80); }
      // spread is the friendlier way to say it for big groups: the whole ripple takes that many counts.
      if (args.spread !== undefined && args.ripple !== undefined) throw new ToolError('Give ripple (counts between performers) or spread (counts from the first to the last), not both.');
      if (args.spread !== undefined) { const spread = Number(args.spread); if (!(spread > 0)) throw new ToolError('spread must be a positive number of counts.'); args = { ...args, ripple: Math.round(spread / Math.max(1, people.length - 1) * 10000) / 10000 }; }
      if (args.ripple !== undefined) { entry.ripple = Number(args.ripple); entry.order = (args.order as ScoreCue['order']) ?? 'side1-to-side2'; if (!(entry.ripple > 0)) throw new ToolError('ripple must be a positive number of counts.'); }
      // start–end spans the whole ripple: each performer holds the cue for that span less the ripple's spread.
      const each = (end - start) - (entry.ripple ?? 0) * (people.length - 1);
      if (entry.ripple && each < .5) throw new ToolError(`With ripple ${entry.ripple} over ${people.length} performers the last one starts at count ${round2(start + entry.ripple * (people.length - 1))}, leaving ${round2(Math.max(0, each))} count(s) for each; widen start–end or shorten the ripple.`);
      edit(s, `Cue ${kind} for ${people.length} in the move into Set ${index + 1}`, draft => { draft.sets[index].notes = notesWith(draft, index, [...readScore(draft).filter(c => c.set === index), entry]); });
      return { summary: `${cueText(entry)} for ${people.length} performer(s) (${cueLabels(s.project, entry)}), ${when}.`, data: { cue: { ...entry, set: index + 1, performers: cueLabels(s.project, entry) } } };
    },
  },
  {
    name: 'visual_score', title: 'Visual score (cue sheet)',
    description: 'The show’s visual cue sheet in time order: every horn, body and equipment cue, silk and equipment change and 3D pose cue, with set, counts, measure and performers. sets narrows it; members lists only cues that touch those performers.',
    inputSchema: S.obj({ session, sets: { description: 'Destination sets: a number, name, list or "5-12" (default all).' }, members: memberSel }, ['session']),
    annotations: { readOnlyHint: true },
    run(args, ctx) {
      const s = sessionOf(ctx, args), p = s.project, only = args.members === undefined ? undefined : new Set(members(s, args.members).map(x => x.id));
      const range = typeof args.sets === 'string' && /^\s*\d+\s*-\s*\d+\s*$/.test(args.sets) ? (() => { const [a, b] = String(args.sets).split('-').map(Number); return new Set(Array.from({ length: Math.abs(b - a) + 1 }, (_, k) => Math.min(a, b) + k - 1)); })() : args.sets === undefined || args.sets === 'all' ? undefined : new Set((Array.isArray(args.sets) ? args.sets : [args.sets]).map(v => setIndex(p, v)));
      const rows: { set: number; start: number; end: number; measure?: string; cue: string; performers: string }[] = [];
      for (const c of readScore(p)) {
        if (range && !range.has(c.set)) continue;
        const ids = only ? c.performers.filter(id => only.has(id)) : c.performers; if (!ids.length) continue;
        const m = measureOf(p, setStartCount(p, c.set - 1) + c.start);
        rows.push({ set: c.set + 1, start: c.start, end: c.end, ...(m ? { measure: `m${m.measure}.${m.beat}` } : {}), cue: cueText(c), performers: cueLabels(p, { ...c, performers: ids }) });
      }
      for (const c of p.choreography ?? []) {
        const i = p.sets.findIndex(x => x.id === c.toSetId); if (range && !range.has(i)) continue;
        const ids = only ? c.performerIds.filter(id => only.has(id)) : c.performerIds; if (!ids.length) continue;
        const m = measureOf(p, setStartCount(p, i - 1) + c.start);
        rows.push({ set: i + 1, start: c.start, end: c.end, ...(m ? { measure: `m${m.measure}.${m.beat}` } : {}), cue: `${c.start}–${c.end} ${c.preset} (3D)`, performers: labelRanges(p, ids) });
      }
      rows.sort((a, b) => a.set - b.set || a.start - b.start);
      const line = (r: typeof rows[number]) => `Set ${r.set}${r.measure ? ` ${r.measure}` : ''}: ${r.cue} · ${r.performers}`;
      if (rows.length <= 120) return { summary: rows.length ? rows.map(line).join('\n') : 'No visual cues yet.', data: { cues: rows } };
      // A long sheet: every set in one line (how many cues of each kind), then how to list any range in full.
      const kindOf = (cue: string) => /\(3D\)$/.test(cue) ? cue.replace(/^[\d.–]+ /, '').replace(/ \(3D\)$/, '') : (/^[\d.]+(?:–[\d.]+)? ([a-z-]+)/.exec(cue)?.[1] ?? 'cue');
      const sets = [...new Set(rows.map(r => r.set))].map(n => {
        const mine = rows.filter(r => r.set === n), kinds = new Map<string, number>(); for (const r of mine) kinds.set(kindOf(r.cue), (kinds.get(kindOf(r.cue)) ?? 0) + 1);
        return `Set ${n}: ${mine.length} cue(s): ${[...kinds].sort((a, b) => b[1] - a[1]).map(([k, c]) => `${k} ×${c}`).join(', ')}`;
      });
      return { summary: `${rows.length} cue lines in ${sets.length} set(s), too many to list here; by set:\n${sets.join('\n')}\nvisual_score {sets: "5-8"} lists a range in full (data.cues holds every line now).`, data: { cues: rows } };
    },
  },
  {
    name: 'equipment_set', title: 'Equipment and colours',
    description: `Sets what performers carry and wear: equipment (${[...Object.keys(instrumentCatalog), ...Object.keys(guardCatalog)].join(', ')}, aliases such as rifle, sabre, quads, sousaphone, or none), flagColor and costumeColor (hex "#rrggbb" or a colour name). Give section instead of members to set a section's default equipment. Flag cues (visual_cue flag-up) need flag carriers.`,
    inputSchema: S.obj({ session, members: memberSel, section: S.str('Section name or ID.'), equipment: S.str(), flagColor: S.str(), costumeColor: S.str(), set: { ...setRef, description: 'Change equipment or flag colour from this set on (a silk or equipment change at the start of the move into it), instead of for the whole show.' }, at: S.num('Count within the move into set where the change happens (default 0).') }, ['session']),
    run(args, ctx) {
      const s = sessionOf(ctx, args);
      const key = args.equipment === undefined ? undefined : String(args.equipment).trim().toLowerCase();
      const resolved = key === undefined ? undefined : key === 'none' ? 'none' : equipmentKey(key) ?? key;
      if (resolved !== undefined && !/^[a-z0-9][a-z0-9-]{0,39}$/.test(resolved)) throw new ToolError('equipment must be a catalogue name such as flag, guard-rifle, trumpet, or a short lowercase identifier.');
      const custom = resolved !== undefined && resolved !== 'none' && !equipmentKey(resolved);
      const from = args.set === undefined ? 0 : setIndex(s.project, args.set);
      if (from > 0) {
        // A change from a set on: silk and equipment cues in the visual score, applied in renders and dot sheets from then on.
        if (args.costumeColor !== undefined) throw new ToolError('Costume colour is show-wide; leave out set to change it.');
        if (resolved === undefined && args.flagColor === undefined) throw new ToolError('Give equipment or flagColor to change from that set.');
        const people = args.section !== undefined ? members(s, String(args.section)) : members(s, args.members ?? 'all');
        const at = Number(args.at ?? 0), counts = s.project.moves[from - 1].counts;
        if (!(at >= 0 && at <= counts)) throw new ToolError(`at must be within the move (0–${counts}).`);
        const cues: ScoreCue[] = [];
        if (resolved !== undefined) cues.push({ set: from, start: at, end: at, kind: 'equipment', equipment: resolved, performers: people.map(p => p.id) });
        if (args.flagColor !== undefined) {
          const carriers = people.filter(p => !unsuited(s.project, 'silk', [p]).length || /flag/.test(resolved ?? ''));
          if (!carriers.length) throw new ToolError('None of these performers carries a flag; give them flags first (equipment: "flag").');
          cues.push({ set: from, start: at, end: at, kind: 'silk', color: hexColor(args.flagColor, 'flagColor'), performers: carriers.map(p => p.id) });
        }
        edit(s, `Equipment change for ${people.length} from Set ${from + 1}`, draft => { draft.sets[from].notes = notesWith(draft, from, [...readScore(draft).filter(c => c.set === from), ...cues]); });
        const change = cues.map(c => c.kind === 'equipment' ? `equipment to ${c.equipment}` : c.kind === 'silk' ? `silk to ${c.color}` : cueText(c)).join(', ');
        return { summary: `From count ${at} of the move into Set ${from + 1}: ${change} for ${people.length} performer(s). Renders, dot sheets and visual_score show it from then on; the app's 3D view keeps the show-wide colours.` };
      }
      if (args.section !== undefined) {
        const t = String(args.section).trim().toLowerCase(), sec = s.project.sections.find(x => x.id.toLowerCase() === t || x.name.toLowerCase() === t);
        if (!sec) throw new ToolError(`No section “${String(args.section)}”. Sections: ${s.project.sections.map(x => x.name).join(', ')}.`);
        if (resolved === undefined) throw new ToolError('Give equipment for the section.');
        edit(s, `Equipment ${resolved} for ${sec.name}`, draft => { const d = draft.sections.find(x => x.id === sec.id)!; d.equipment = resolved; });
        return { summary: `${sec.name} carries ${resolved} by default.${custom ? ' (Not in the catalogue: shown as a label only.)' : ''}` };
      }
      if (resolved === undefined && args.flagColor === undefined && args.costumeColor === undefined) throw new ToolError('Give equipment, flagColor or costumeColor.');
      const people = members(s, args.members ?? 'all');
      const flag = args.flagColor === undefined ? undefined : hexColor(args.flagColor, 'flagColor'), costume = args.costumeColor === undefined ? undefined : hexColor(args.costumeColor, 'costumeColor');
      edit(s, `Appearance for ${people.length} performer(s)`, draft => {
        const ids = new Set(people.map(p => p.id));
        for (const p of draft.performers) {
          if (!ids.has(p.id)) continue;
          const a = { ...(p.appearance ?? {}) };
          if (resolved !== undefined) a.equipment = resolved;
          if (flag !== undefined) a.flagColor = flag;
          if (costume !== undefined) a.costumeColor = costume;
          p.appearance = a;
        }
      });
      const parts = [resolved !== undefined && `equipment ${resolved}`, flag && `flag colour ${flag}`, costume && `costume ${costume}`].filter(Boolean);
      return { summary: `${people.length} performer(s): ${parts.join(', ')}.${custom ? ' (Equipment not in the catalogue: shown as a label only.)' : ''}` };
    },
  },
  {
    name: 'props_add', title: 'Add a prop',
    description: `Adds a staging object (prop, platform, panel or a front-ensemble instrument model: ${Object.keys(frontEnsembleCatalog).join(', ')}) with a pose in every set. at is its centre; width, depth and height in yards (or "6 ft"); angle in degrees; firstSet/lastSet bound where it is visible (hidden elsewhere, same spot). Move it later with props_place. Up to ${STAGING_LIMITS.count} props.`,
    inputSchema: S.obj({ session, name: S.str(), model: S.enum(Object.keys(frontEnsembleCatalog)), at: pointS, width: lengthS, depth: lengthS, height: lengthS, angle: S.num(), footprint: S.enum(['circle']), firstSet: setRef, lastSet: setRef }, ['session', 'name', 'at']),
    run(args, ctx) {
      const s = sessionOf(ctx, args), p = s.project, name = String(args.name).trim();
      if ((p.stagingObjects ?? []).some(o => o.name.toLowerCase() === name.toLowerCase())) throw new ToolError(`A prop named ${name} exists; move it with props_place.`);
      const model = args.model === undefined ? undefined : String(args.model);
      if (model !== undefined && !isFrontEnsembleModel(model)) throw new ToolError(`model must be one of ${Object.keys(frontEnsembleCatalog).join(', ')}.`);
      const dims = model ? frontEnsembleCatalog[model as FrontEnsembleModel] : { width: 2, depth: 1, height: 1 };
      const size = (k: 'width' | 'depth' | 'height') => args[k] === undefined ? dims[k] : length(args[k] as never, 'yards', k);
      const at = point(p, args.at as PointInput, 'at'), first = args.firstSet === undefined ? 0 : setIndex(p, args.firstSet, 'firstSet'), last = args.lastSet === undefined ? p.sets.length - 1 : setIndex(p, args.lastSet, 'lastSet');
      const ids = new Set([...p.performers.map(x => x.id), ...(p.stagingObjects ?? []).map(o => o.id)]);
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'prop';
      let id = `prop-${slug}`, k = 2; while (ids.has(id)) id = `prop-${slug}-${k++}`;
      const pose = { x: at.x, y: at.y, width: size('width'), depth: size('depth'), height: size('height'), angle: wrap(Number(args.angle ?? 0)) };
      edit(s, `Add prop ${name}`, draft => {
        draft.stagingObjects = [...(draft.stagingObjects ?? []), { id, name, ...(model ? { model: model as FrontEnsembleModel } : {}), ...(args.footprint ? { footprint: 'circle' as const } : {}) }];
        draft.sets.forEach((set, i) => { set.staging = { ...(set.staging ?? {}), [id]: { ...pose, visible: i >= first && i <= last } }; });
      });
      return { summary: `Prop ${name} (${id}) at ${Math.round(at.x * 100) / 100}, ${Math.round(at.y * 100) / 100} yd, ${pose.width}×${pose.depth}×${pose.height} yd, visible ${args.lastSet === undefined ? `from Set ${first + 1} on (sets added later keep it)` : `Sets ${first + 1}–${last + 1}`}.`, data: { id, pose } };
    },
  },
  {
    name: 'props_place', title: 'Move a prop',
    description: 'Moves, resizes, turns, shows or hides a prop at a set (through: a range). By default later sets that had it in the old spot follow it. travelStart/travelEnd (counts within the incoming move) time when it moves, as when the guard carries a panel.',
    inputSchema: S.obj({ session, prop: S.str('Prop name or ID.'), set: setRef, through: setRef, at: pointS, width: lengthS, depth: lengthS, height: lengthS, angle: S.num(), visible: S.bool(), travelStart: S.num(), travelEnd: S.num(), carry: S.bool() }, ['session', 'prop', 'set']),
    run(args, ctx) {
      const s = sessionOf(ctx, args), p = s.project, prop = findProp(p, args.prop), range = setRange(p, args);
      const at = args.at === undefined ? undefined : point(p, args.at as PointInput, 'at');
      let followed = 0;
      edit(s, `Place prop ${prop.name}`, draft => {
        const before = draft.sets.map(set => set.staging?.[prop.id]);
        for (const index of range) {
          const old = before[index]!, pose: StagingPose = { ...old };
          if (at) { pose.x = at.x; pose.y = at.y; }
          for (const k of ['width', 'depth', 'height'] as const) if (args[k] !== undefined) pose[k] = length(args[k] as never, 'yards', k);
          if (args.angle !== undefined) pose.angle = wrap(Number(args.angle));
          if (args.visible !== undefined) pose.visible = !!args.visible;
          if (args.travelStart !== undefined || args.travelEnd !== undefined) {
            if (index === 0) throw new ToolError('Set 1 has no incoming move to time.');
            const counts = draft.moves[index - 1].counts, a = Number(args.travelStart ?? 0), b = Number(args.travelEnd ?? counts);
            if (!(a >= 0 && b <= counts && b > a)) throw new ToolError(`travelStart and travelEnd must lie within the move (0–${counts}).`);
            if (a > 0 || b < counts) pose.travel = { start: a / counts, end: b / counts }; else delete pose.travel;
          }
          draft.sets[index].staging = { ...draft.sets[index].staging!, [prop.id]: pose };
        }
        const lastIndex = range.at(-1)!, old = before[lastIndex]!, now = draft.sets[lastIndex].staging![prop.id];
        if (args.carry !== false && args.through === undefined) {
          for (let k = lastIndex + 1; k < draft.sets.length && before[k] && sameSpot(before[k]!, old); k++) {
            const { travel: _t, ...rest } = now;
            draft.sets[k].staging = { ...draft.sets[k].staging!, [prop.id]: { ...rest, ...(before[k]!.travel ? { travel: before[k]!.travel } : {}) } };
            followed++;
          }
        }
      });
      return { summary: `${prop.name} placed at Set ${range[0] + 1}${range.length > 1 ? `–${range.at(-1)! + 1}` : ''}${followed ? `; ${followed} later set(s) follow` : ''}.` };
    },
  },
  {
    name: 'pit_layout', title: 'Front ensemble layout',
    description: `Lays out the front ensemble along the front sideline: one instrument prop per player (${Object.keys(frontEnsembleCatalog).join(', ')}) with its real footprint, each player standing behind their instrument facing the audience, in every set. instruments lists models in order from Side 1 (default: marimbas and vibraphones in the middle, keyboards, timpani and racks at the ends); gap is the space between instruments (default 0.75 yd); center defaults to the 50.`,
    inputSchema: S.obj({ session, members: memberSel, instruments: S.arr(S.enum(Object.keys(frontEnsembleCatalog))), gap: lengthS, center: pointS, depthFromSideline: lengthS, rows: S.int('1 (default) or 2: keyboards in front, timpani, synths and racks in a second row behind them.') }, ['session']),
    run(args, ctx) {
      const s = sessionOf(ctx, args), p = s.project;
      // A list of members keeps its order from Side 1; any other selector runs in label order.
      const people = args.members === undefined ? sortedLabels(p.performers.filter(x => s.fixed.has(x.id))) : Array.isArray(args.members) ? (args.members as unknown[]).flatMap(m => members(s, m, 'members')) : sortedLabels(members(s, args.members, 'members'));
      if (!people.length) throw new ToolError('No front ensemble: give members (for example "pit").');
      const n = people.length, defaults: FrontEnsembleModel[] = [];
      // Keyboards in the middle, voices and percussion outward.
      const middle: FrontEnsembleModel[] = ['marimba', 'vibraphone', 'marimba', 'vibraphone', 'xylophone', 'marimba', 'vibraphone', 'marimba'], ends: FrontEnsembleModel[] = ['synth', 'timpani', 'rack', 'rack'];
      for (let k = 0; k < n; k++) defaults.push(k < n - ends.length || n <= 4 ? middle[k % middle.length] : ends[k - (n - ends.length)]);
      const models = ((args.instruments as FrontEnsembleModel[] | undefined) ?? defaults).slice(0, n);
      if (models.length < n) throw new ToolError(`instruments lists ${models.length} for ${n} players; give one per player.`);
      const gap = args.gap === undefined ? (isCustomSurface(p.field) ? .3 : .75) : length(args.gap as never, 'yards', 'gap');
      const c = args.center === undefined ? { x: p.field.width / 2, y: p.field.height } : point(p, args.center as PointInput, 'center');
      const sideline = args.depthFromSideline === undefined ? .25 : length(args.depthFromSideline as never, 'yards', 'depthFromSideline');
      // Two rows put keyboards in front and timpani, keyboards and racks behind their players.
      const keyboard = (m: FrontEnsembleModel) => m === 'marimba' || m === 'vibraphone' || m === 'xylophone';
      const rows = Number(args.rows ?? 1) === 2 ? [models.map((_, k) => k).filter(k => keyboard(models[k])), models.map((_, k) => k).filter(k => !keyboard(models[k]))] : [models.map((_, k) => k)];
      const placed: { model: FrontEnsembleModel; at: Point; d: typeof frontEnsembleCatalog[FrontEnsembleModel]; player: Performer }[] = [];
      let front = Math.min(p.field.height, c.y) - sideline, total = 0;
      for (const row of rows.filter(r => r.length)) {
        const width = row.reduce((a, k) => a + frontEnsembleCatalog[models[k]].width, 0) + gap * (row.length - 1), depth = Math.max(...row.map(k => frontEnsembleCatalog[models[k]].depth));
        if (width > p.field.width) throw new ToolError(`The instruments need ${Math.round(width * 10) / 10} yd side to side; the floor is ${Math.round(p.field.width * 10) / 10} yd. Use rows: 2, narrow the gap or list fewer.`);
        total = Math.max(total, width);
        let x = Math.max(0, Math.min(p.field.width - width, c.x - width / 2));
        for (const k of row) { const d = frontEnsembleCatalog[models[k]]; placed.push({ model: models[k], at: { x: x + d.width / 2, y: front - depth / 2 }, d, player: people[k] }); x += d.width + gap; }
        front -= depth + 1.6;
      }
      const used = new Set([...p.performers.map(q => q.id), ...(p.stagingObjects ?? []).map(o => o.id)]);
      const counts = new Map<string, number>();
      edit(s, `Front ensemble layout (${n})`, draft => {
        const keep = (draft.stagingObjects ?? []).filter(o => !o.id.startsWith('pit-'));
        const objects = placed.map(pl => { const k = (counts.get(pl.model) ?? 0) + 1; counts.set(pl.model, k); let id = `pit-${pl.model}-${k}`; while (used.has(id)) id += '-b'; return { id, name: `${frontEnsembleCatalog[pl.model].name.split(' /')[0]} ${k}`, model: pl.model }; });
        draft.stagingObjects = [...keep, ...objects];
        for (const set of draft.sets) {
          const staging: Record<string, StagingPose> = Object.fromEntries(Object.entries(set.staging ?? {}).filter(([id]) => keep.some(o => o.id === id)));
          placed.forEach((pl, k) => { staging[objects[k].id] = { x: pl.at.x, y: pl.at.y, width: pl.d.width, depth: pl.d.depth, height: pl.d.height, angle: 0, visible: true }; });
          set.staging = staging;
          set.positions = { ...set.positions, ...Object.fromEntries(placed.map(pl => [pl.player.id, { x: pl.at.x, y: Math.max(0, pl.at.y - pl.d.depth / 2 - .7) }])) };
          set.facings = { ...(set.facings ?? {}), ...Object.fromEntries(placed.map(pl => [pl.player.id, 0])) };
        }
      });
      return { summary: `Front ensemble: ${placed.map(pl => `${pl.player.label} ${pl.model}`).join(', ')}; ${Math.round(total * 10) / 10} yd wide, centred at ${Math.round(c.x * 10) / 10}.`, data: { players: placed.map(pl => ({ label: pl.player.label, instrument: pl.model, x: Math.round(pl.at.x * 100) / 100 })) } };
    },
  },
  {
    name: 'dot_sheets', title: 'Coordinate (dot) sheets',
    description: 'Per-performer coordinate sheets as performers learn them: each set with its measure, counts, side-to-side and front-to-back coordinates in 8-to-5 steps (the app’s wording) and facing. Markdown (one table per performer), CSV or JSON. path writes a file (needed for large casts); precision whole, half, quarter (default) or decimal.',
    inputSchema: S.obj({ session, members: memberSel, format: S.enum(['markdown', 'csv', 'json']), precision: S.enum(['whole', 'half', 'quarter', 'decimal']), fromSet: setRef, toSet: setRef, path: S.str('File to write (relative to the server working directory).'), overwrite: S.bool() }, ['session']),
    run(args, ctx) {
      const s = sessionOf(ctx, args), p = s.project, people = sortedLabels(members(s, args.members ?? 'everyone'));
      const first = args.fromSet === undefined ? 0 : setIndex(p, args.fromSet, 'fromSet'), last = args.toSet === undefined ? p.sets.length - 1 : setIndex(p, args.toSet, 'toSet');
      if (last < first) throw new ToolError('toSet must be at or after fromSet.');
      const precision = String(args.precision ?? 'quarter') as CoordinatePrecision, format = String(args.format ?? 'markdown');
      const section = new Map(p.sections.map(x => [x.id, x.name]));
      const facts = Array.from({ length: last - first + 1 }, (_, k) => { const i = first + k, m = measureOf(p, setStartCount(p, i)); return { i, set: i + 1, name: p.sets[i].name, measure: m?.measure, beat: m?.beat, mark: m?.mark, counts: i ? p.moves[i - 1].counts : undefined }; });
      const score = readScore(p), core = p.choreography ?? [];
      const cueList = (i: number, id: string) => [...cuesFor(p, i, id, score), ...core.filter(c => c.toSetId === p.sets[i].id && c.performerIds.includes(id)).map(c => `${c.start}–${c.end} ${c.preset}`)].join('; ');
      const rows = people.flatMap(person => facts.map(f => {
        const at = p.sets[f.i].positions[person.id], text = coordinateDescription(at, p.field, { coordinatePrecision: precision }), cut = text.indexOf('; ');
        const facing = facingAt(p.sets[f.i].facings, person.id);
        return { label: person.label, name: person.name, section: section.get(person.sectionId) ?? '', set: f.set, setName: f.name, measure: f.measure, beat: f.beat, rehearsal: f.mark || undefined, counts: f.counts, sideToSide: cut < 0 ? text : text.slice(0, cut), frontToBack: cut < 0 ? '' : text.slice(cut + 2), x: Math.round(at.x * 1000) / 1000, y: Math.round(at.y * 1000) / 1000, facing: facing === undefined ? undefined : facingWords(facing), visual: cueList(f.i, person.id) || undefined };
      }));
      let text: string;
      if (format === 'csv') {
        const keys = ['label', 'name', 'section', 'set', 'setName', 'measure', 'beat', 'rehearsal', 'counts', 'sideToSide', 'frontToBack', 'x', 'y', 'facing', 'visual'] as const;
        text = [keys.join(','), ...rows.map(r => keys.map(k => csvCell(r[k])).join(','))].join('\n') + '\n';
      } else if (format === 'json') text = JSON.stringify(rows, null, 1);
      else {
        const out = [`# ${p.title || 'Production'}: coordinate sheets`, '', '8-to-5 steps (1 step = 0.625 yd). Side 1 is on the left facing the field from the stands; inside means toward the 50.', ''];
        for (const person of people) {
          out.push(`## ${person.label}${person.name ? ` · ${person.name}` : ''} · ${section.get(person.sectionId) ?? ''}`, '', '| Set | Measure | Counts | Side to side | Front to back | Facing | Visual (counts in the move) |', '| --- | --- | --- | --- | --- | --- | --- |');
          for (const r of rows) if (r.label === person.label) out.push(`| ${r.set}${r.setName && r.setName !== String(r.set) ? ` ${r.setName}` : ''} | ${r.measure === undefined ? '' : `${r.measure}${r.beat && r.beat !== 1 ? `.${r.beat}` : ''}${r.rehearsal ? ` (${r.rehearsal})` : ''}`} | ${r.counts ?? '–'} | ${r.sideToSide} | ${r.frontToBack} | ${r.facing ?? ''} | ${r.visual ?? ''} |`);
          out.push('');
        }
        text = out.join('\n');
      }
      if (args.path !== undefined) {
        const file = path.resolve(ctx.cwd, String(args.path));
        if (fs.existsSync(file) && !args.overwrite) throw new ToolError(`${file} exists; pass overwrite: true to replace it.`);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        const tmp = `${file}.tmp-${process.pid}`; fs.writeFileSync(tmp, text); fs.renameSync(tmp, file);
        return { summary: `Wrote ${format} coordinate sheets for ${people.length} performer(s) × ${facts.length} set(s) to ${file} (${Math.round(text.length / 1024)} KB).`, data: { path: file, performers: people.length, sets: facts.length, preview: rows.slice(0, facts.length) } };
      }
      if (text.length > INLINE_LIMIT) throw new ToolError(`The sheets run to ${Math.round(text.length / 1024)} KB; give path to write them to a file, or narrow members or the set range.`);
      return { summary: `Coordinate sheets for ${people.length} performer(s) × ${facts.length} set(s).\n\n${text}`, data: { rows } };
    },
  },
];
