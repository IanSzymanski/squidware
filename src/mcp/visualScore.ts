// The visual score: horn angles and swings, body work and guard equipment cues inside moves, kept in each set's notes
// as a readable block ("Visual score:" then one "•" line per cue) so the file format and the app's notes panel carry it.
import { setStartCount } from '../domain';
import { centroid } from '../authoring/geometry';
import { sectionKind, type SectionKind } from './cast';
import type { Performer, Point, Project } from '../types';

export const HEADER = 'Visual score:';
export const HORN = ['horns-up', 'horns-down', 'horns-level', 'horn-swing'] as const;
export const BODY = ['kneel', 'lunge', 'lean', 'lean-back', 'contract', 'jump', 'turn'] as const;
export const EQUIPMENT = ['toss', 'spin', 'drop'] as const;
export const STATE = ['silk', 'equipment'] as const;
export const SCORE_KINDS = [...HORN, ...BODY, ...EQUIPMENT, ...STATE, 'note'] as const;
export type ScoreKind = typeof SCORE_KINDS[number];
export const TOSS: Record<string, number> = { flat: 2, single: 3.5, double: 5.5, triple: 7.5, quad: 9.5 };
export const RIPPLE_ORDERS = ['side1-to-side2', 'side2-to-side1', 'front-to-back', 'back-to-front', 'center-out', 'ends-in', 'listed'] as const;

export interface ScoreCue {
  /** Destination set index of the move the cue lives in, and counts within that move (0 = leaving the previous set). */
  set: number; start: number; end: number; kind: ScoreKind; performers: string[];
  angle?: number; toward?: string; toss?: string; color?: string; equipment?: string; text?: string;
  /** Ripple: each performer starts `ripple` counts after the previous one, in `order`; start–end spans the whole ripple. */
  ripple?: number; order?: typeof RIPPLE_ORDERS[number];
}

const round = (n: number) => Math.round(n * 100) / 100;
/** Labels compressed into ranges ("S1-S12, M3"); in the order given when `ordered` (a listed ripple), only rising runs compressed. */
export function labelRanges(project: Project, ids: string[], ordered = false): string {
  const set = new Set(ids), out: string[] = [], byId = new Map(project.performers.map(p => [p.id, p]));
  const people = ordered ? [...set].flatMap(id => byId.get(id) ?? []) : project.performers.filter(p => set.has(p.id));
  let run: { prefix: string; from: number; to: number; first: string; last: string } | undefined;
  const flush = () => { if (run) out.push(run.from === run.to ? run.first : `${run.first}-${run.last}`); run = undefined; };
  for (const p of people) {
    const m = /^(.*?)(\d+)$/.exec(p.label);
    if (m && run && run.prefix === m[1] && Number(m[2]) === run.to + 1) { run.to++; run.last = p.label; continue; }
    flush();
    run = m ? { prefix: m[1], from: Number(m[2]), to: Number(m[2]), first: p.label, last: p.label } : { prefix: `\u0000${p.label}`, from: 0, to: 0, first: p.label, last: p.label };
  }
  flush();
  return out.join(', ');
}
/** A cue's performers as labels: a listed ripple keeps its order. */
export const cueLabels = (project: Project, c: Pick<ScoreCue, 'performers' | 'order' | 'ripple'>) => labelRanges(project, c.performers, !!c.ripple && c.order === 'listed');
function parseLabels(project: Project, text: string): string[] {
  const byLabel = new Map(project.performers.map(p => [p.label.toLowerCase(), p.id])), ids: string[] = [];
  for (const token of text.split(/,\s*/).map(t => t.trim()).filter(Boolean)) {
    const direct = byLabel.get(token.toLowerCase());
    if (direct) { ids.push(direct); continue; }
    const m = /^([A-Za-z]+)(\d+)-([A-Za-z]*)(\d+)$/.exec(token);
    if (!m) continue;
    for (let k = Number(m[2]); k <= Number(m[4]); k++) { const id = byLabel.get(`${m[1]}${k}`.toLowerCase()); if (id) ids.push(id); }
  }
  return [...new Set(ids)];
}

export function cueText(c: Omit<ScoreCue, 'set' | 'performers'>): string {
  const span = c.end > c.start ? `${round(c.start)}–${round(c.end)}` : `${round(c.start)}`;
  const args = [c.kind === 'horns-up' || c.kind === 'horns-down' ? (c.angle !== undefined ? `${round(c.angle)}°` : '') : '', c.toward ?? '', c.toss ?? '', c.color ?? '', c.equipment ?? '', c.text ? `“${c.text.replace(/[|“”]/g, '')}”` : '', c.ripple ? `ripple ${round(c.ripple)} ${c.order ?? 'listed'}` : ''].filter(Boolean).join(' ');
  return `${span} ${c.kind}${args ? ` ${args}` : ''}`;
}
const LINE = /^•\s*(\d+(?:\.\d+)?)(?:\s*[–-]\s*(\d+(?:\.\d+)?))?\s+([a-z-]+)(.*?)\s*\|\s*(.+)$/;
function parseLine(project: Project, set: number, line: string): ScoreCue | undefined {
  const m = LINE.exec(line.trim()); if (!m || !(SCORE_KINDS as readonly string[]).includes(m[3])) return undefined;
  const kind = m[3] as ScoreKind, start = Number(m[1]), end = m[2] === undefined ? start : Number(m[2]), rest = m[4].trim(), performers = parseLabels(project, m[5]);
  if (!performers.length) return undefined;
  const cue: ScoreCue = { set, start, end, kind, performers };
  const text = /“([^”]*)”/.exec(rest); if (text) cue.text = text[1];
  const ripple = /ripple\s+(\d+(?:\.\d+)?)\s+([a-z0-9-]+)/.exec(rest); if (ripple) { cue.ripple = Number(ripple[1]); cue.order = (RIPPLE_ORDERS as readonly string[]).includes(ripple[2]) ? ripple[2] as ScoreCue['order'] : 'listed'; }
  const plain = rest.replace(/“[^”]*”/, '').replace(/ripple\s+\S+\s+\S+/, '').trim();
  const angle = /(-?\d+(?:\.\d+)?)°/.exec(plain); if (angle) cue.angle = Number(angle[1]);
  if (kind === 'horn-swing') cue.toward = plain.replace(/(-?\d+(?:\.\d+)?)°/, '').trim() || 'box';
  if (kind === 'toss') cue.toss = plain.split(/\s+/)[0] || 'single';
  if (kind === 'silk') cue.color = /#[0-9a-f]{6}/i.exec(plain)?.[0];
  if (kind === 'equipment') cue.equipment = plain.split(/\s+/)[0];
  return cue;
}

/** Every score cue in the show, in time order. */
export function readScore(project: Project): ScoreCue[] {
  const out: ScoreCue[] = [];
  project.sets.forEach((set, i) => {
    const at = set.notes.indexOf(HEADER); if (at < 0 || i === 0) return;
    for (const line of set.notes.slice(at + HEADER.length).split('\n')) { const c = line.trim().startsWith('•') ? parseLine(project, i, line) : undefined; if (c) out.push(c); }
  });
  return out.sort((a, b) => a.set - b.set || a.start - b.start);
}
/**
 * New plain notes for a set that keep its visual score: the cues stay unless the new text carries its own
 * "Visual score:" block (an edit of the score itself). Returns the notes and how many cue lines were kept.
 */
export function withPlainNotes(current: string, text: string): { notes: string; kept: number; replaced?: [number, number] } {
  const at = current.indexOf(HEADER), block = at < 0 ? '' : current.slice(at), cues = (t: string) => t.slice(Math.max(0, t.indexOf(HEADER))).split('\n').filter(l => l.trim().startsWith('•')).length;
  if (text.includes(HEADER)) return { notes: text, kept: 0, replaced: [block ? cues(block) : 0, cues(text)] };
  if (!block) return { notes: text, kept: 0 };
  const plain = text.replace(/\s+$/, '');
  return { notes: `${plain}${plain ? '\n\n' : ''}${block}`, kept: block.split('\n').filter(l => l.trim().startsWith('•')).length };
}
/** The set's notes with its score block replaced by these cues (or removed when there are none). */
export function notesWith(project: Project, index: number, cues: ScoreCue[]): string {
  const notes = project.sets[index].notes, at = notes.indexOf(HEADER), plain = (at < 0 ? notes : notes.slice(0, at)).replace(/\s+$/, '');
  if (!cues.length) return plain;
  const lines = [...cues].sort((a, b) => a.start - b.start).map(c => `• ${cueText(c)} | ${cueLabels(project, c)}`);
  return `${plain ? `${plain}\n\n` : ''}${HEADER}\n${lines.join('\n')}`;
}

export interface Pose {
  kind: SectionKind; facing?: number; equipment?: string; silk?: string;
  /** Horn angle in degrees above level (negative: down) and extra yaw from a swing. */
  horn?: number; yaw?: number;
  body?: { kind: typeof BODY[number] | 'plie' | 'second'; amount: number };
  /** Equipment in the air: height in yards and spin in turns. */
  toss?: { height: number; turns: number }; spin?: number; drop?: number; flagUp?: number;
  labels?: string[];
}
const ease = (t: number) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
/** How strongly a cue holds at local count t: eased in and out over `transition` counts. */
function weight(start: number, end: number, t: number, transition: number): number {
  if (t < start || t > end) return 0;
  const tr = Math.max(.01, Math.min(transition, (end - start) / 2));
  return Math.min(ease((t - start) / tr), ease((end - t) / tr), 1);
}
/** How long each performer holds a cue: the whole cue, less the ripple's spread. */
export const span = (c: ScoreCue) => Math.max(0, c.end - c.start - (c.ripple ?? 0) * Math.max(0, c.performers.length - 1));
export function rippleOffsets(project: Project, cue: ScoreCue): Map<string, number> {
  const out = new Map<string, number>(); if (!cue.ripple) return out;
  const pos = project.sets[cue.set].positions, ids = [...cue.performers], c = centroid(ids.map(id => pos[id])), axis = project.field.width / 2;
  const key: Record<string, (id: string) => number> = {
    'side1-to-side2': id => pos[id].x, 'side2-to-side1': id => -pos[id].x, 'front-to-back': id => -pos[id].y, 'back-to-front': id => pos[id].y,
    'center-out': id => Math.abs(pos[id].x - (Math.abs(c.x - axis) < 2 ? axis : c.x)), 'ends-in': id => -Math.abs(pos[id].x - c.x), listed: () => 0,
  };
  const order = cue.order && cue.order !== 'listed' ? [...ids].sort((a, b) => key[cue.order!](a) - key[cue.order!](b)) : ids;
  order.forEach((id, k) => out.set(id, k * cue.ripple!));
  return out;
}
/** Field direction a swing turns horns toward, as a stored facing (0 = front, 90 = Side 2). */
export function towardFacing(toward: string | undefined): number | undefined {
  const t = (toward ?? 'box').toLowerCase().trim();
  if (/^-?\d+(\.\d+)?$/.test(t)) return ((90 - Number(t)) % 360 + 360) % 360;
  return t === 'box' || t === 'front' ? 0 : /side\s*2/.test(t) ? 90 : /side\s*1/.test(t) ? 270 : t === 'back' ? 180 : undefined;
}

/** Every performer's pose at a show count: facings, equipment state (silk and equipment changes so far) and the cues active now. */
/** The score read once, with each cue's start count and ripple, for posing many frames of one project. */
export interface ScoreTimeline { cues: ScoreCue[]; starts: number[]; ripples: Map<string, number>[] }
export function scoreTimeline(project: Project): ScoreTimeline {
  const cues = readScore(project);
  return { cues, starts: cues.map(c => setStartCount(project, c.set - 1)), ripples: cues.map(c => rippleOffsets(project, c)) };
}
export function posesAt(project: Project, count: number, facings?: Readonly<Record<string, number>>, timeline: ScoreTimeline = scoreTimeline(project)): Record<string, Pose> {
  const kinds = new Map(project.sections.map(s => [s.id, sectionKind(s)])), equip = new Map(project.sections.map(s => [s.id, s.equipment]));
  const out: Record<string, Pose> = {};
  for (const p of project.performers) out[p.id] = { kind: kinds.get(p.sectionId) ?? 'other', facing: facings?.[p.id], equipment: p.appearance?.equipment ?? equip.get(p.sectionId), silk: p.appearance?.flagColor };
  for (let k = 0; k < timeline.cues.length; k++) {
    const c = timeline.cues[k], local = count - timeline.starts[k], ripple = timeline.ripples[k];
    for (const id of c.performers) {
      const pose = out[id]; if (!pose) continue;
      const t0 = c.start + (ripple.get(id) ?? 0), t1 = Math.max(t0, t0 + span(c));
      if (c.kind === 'silk' || c.kind === 'equipment') { if (local >= t0) { if (c.kind === 'silk' && c.color) pose.silk = c.color; if (c.kind === 'equipment' && c.equipment) pose.equipment = c.equipment; } continue; }
      const w = weight(t0, t1, local, 1); if (w <= 0) continue;
      const u = (local - t0) / Math.max(1e-6, t1 - t0);
      if (c.kind === 'horns-up') pose.horn = (c.angle ?? 30) * w;
      else if (c.kind === 'horns-down') pose.horn = -(c.angle ?? 45) * w;
      else if (c.kind === 'horns-level') pose.horn = 0;
      else if (c.kind === 'horn-swing') { const target = towardFacing(c.toward); if (target !== undefined && pose.facing !== undefined) { let d = target - pose.facing; while (d > 180) d -= 360; while (d < -180) d += 360; pose.yaw = d * w; } }
      else if ((BODY as readonly string[]).includes(c.kind)) { pose.body = { kind: c.kind as typeof BODY[number], amount: c.kind === 'jump' ? Math.sin(Math.PI * Math.min(1, Math.max(0, u))) : c.kind === 'turn' ? u : w }; }
      else if (c.kind === 'toss') { const h = TOSS[c.toss ?? 'single'] ?? TOSS.single; pose.toss = { height: 4 * h * u * (1 - u), turns: (Object.keys(TOSS).indexOf(c.toss ?? 'single') || 1) * u }; }
      else if (c.kind === 'spin') pose.spin = u;
      else if (c.kind === 'drop') pose.drop = w;
      if (c.kind !== 'note') (pose.labels ??= []).push(c.kind === 'toss' ? `${c.toss ?? 'single'} toss` : c.kind);
      else if (c.text) (pose.labels ??= []).push(c.text);
    }
  }
  // Core choreography: flags up, second and plié.
  for (const c of project.choreography ?? []) {
    const index = project.sets.findIndex(s => s.id === c.toSetId); if (index < 1) continue;
    const local = count - setStartCount(project, index - 1), w = weight(c.start, c.end, local, c.transition); if (w <= 0) continue;
    for (const id of c.performerIds) { const pose = out[id]; if (!pose) continue; if (c.preset === 'flag-up') pose.flagUp = w; else pose.body = { kind: c.preset, amount: w }; }
  }
  return out;
}

/** Cues that touch a performer in the move into a set, as dot-sheet text. */
export function cuesFor(project: Project, index: number, id: string, cues = readScore(project)): string[] {
  return cues.filter(c => c.set === index && c.performers.includes(id)).map(c => { const off = rippleOffsets(project, c).get(id) ?? 0; return cueText({ ...c, start: c.start + off, end: c.start + off + span(c), ripple: undefined }); });
}
/** Who a cue suits: horn cues need wind players, equipment cues need guard carriers, silk needs flags. */
export function unsuited(project: Project, kind: ScoreKind, people: Performer[]): Performer[] {
  const kindOf = (p: Performer) => sectionKind(project.sections.find(s => s.id === p.sectionId)!);
  const equipmentOf = (p: Performer) => p.appearance?.equipment ?? project.sections.find(s => s.id === p.sectionId)?.equipment ?? '';
  if ((HORN as readonly string[]).includes(kind)) return people.filter(p => kindOf(p) !== 'brass' && kindOf(p) !== 'woodwind');
  if ((EQUIPMENT as readonly string[]).includes(kind)) return people.filter(p => kindOf(p) !== 'guard');
  if (kind === 'silk') return people.filter(p => !/flag/.test(equipmentOf(p)));
  return [];
}
export const centreOf = (pts: Point[]) => centroid(pts);
