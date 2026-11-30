// Drill-language inputs: performers by label, section, group or range; sets by number or name; points as yard lines and
// hashes; lengths in steps or yards. Every resolver fails with a message that names what exists.
import { coordinateDescription, coordinateReferences } from '../coordinates';
import { isCustomSurface, unitInYards, type SurfaceUnit } from '../surfaces';
import { naturalCompare } from '../authoring/assignment';
import { STEP } from '../authoring/geometry';
import { routeProject } from '../authoring/routes';
import { ToolError } from './server';
import type { Performer, Point, Project } from '../types';

export type PointInput = string | { x: number; y: number; unit?: SurfaceUnit } | { side?: 1 | 2; yardLine: number; stepsInside?: number; reference: string; stepsInFront?: number };
export type MemberInput = string | string[] | { include: string | string[]; exclude?: string | string[] };
export type LengthInput = number | string;

const lower = (s: string) => s.trim().toLowerCase();
const singular = (s: string) => lower(s).replace(/(ies)$/, 'y').replace(/(es|s)$/, '');

/** Sets are numbered from 1 (the opening picture is Set 1). Numbers are positions; strings match an ID or name first. */
export function setIndex(project: Project, ref: unknown, label = 'set'): number {
  if (typeof ref === 'number') {
    if (!Number.isInteger(ref) || ref < 1 || ref > project.sets.length) throw new ToolError(`${label} ${ref} does not exist. Sets are numbered 1–${project.sets.length} (Set 1 is the opening picture).`);
    return ref - 1;
  }
  if (typeof ref !== 'string' || !ref.trim()) throw new ToolError(`Give the ${label} as a number (1–${project.sets.length}), ID or name.`);
  const text = ref.trim();
  const byId = project.sets.findIndex(s => s.id === text);
  if (byId >= 0) return byId;
  const byName = project.sets.findIndex(s => lower(s.name) === lower(text));
  if (byName >= 0) return byName;
  const numbered = /^(?:set\s*)?(\d+)$/i.exec(text);
  if (numbered) return setIndex(project, Number(numbered[1]), label);
  if (lower(text) === 'last') return project.sets.length - 1;
  throw new ToolError(`No ${label} named “${text}”. Sets: ${project.sets.slice(0, 40).map((s, i) => `${i + 1} ${s.name}`).join(', ')}${project.sets.length > 40 ? ', …' : ''}.`);
}
export const setLabel = (project: Project, index: number) => `Set ${index + 1}${project.sets[index].name && project.sets[index].name !== String(index + 1) ? ` “${project.sets[index].name}”` : ''}`;

function labelRange(project: Project, token: string): Performer[] | undefined {
  const m = /^([A-Za-z]*)(\d+)\s*(?:-|–|\.\.)\s*([A-Za-z]*)(\d+)$/.exec(token.trim());
  if (!m || (m[3] && lower(m[3]) !== lower(m[1]))) return undefined;
  const prefix = lower(m[1]), a = Number(m[2]), b = Number(m[4]), lo = Math.min(a, b), hi = Math.max(a, b);
  const found: Performer[] = [];
  for (let n = lo; n <= hi; n++) {
    const p = project.performers.find(q => lower(q.label) === `${prefix}${n}`);
    if (p) found.push(p);
  }
  if (!found.length) return undefined;
  return a <= b ? found : found.reverse();
}

/** Expands one selector token into performers, in a stable drill order (sections in roster order, labels naturally). */
export interface Who { roles?: Record<string, string>; fixed?: ReadonlySet<string>; positions?: Record<string, Point>; set?: import('../types').DrillSet; /** The positions are still the cast's staging block. */ staging?: boolean }
const KINDS: Record<string, string[]> = { brass: ['brass'], woodwinds: ['woodwind'], woodwind: ['woodwind'], winds: ['brass', 'woodwind'], horns: ['brass'], battery: ['battery'], drums: ['battery'], drumline: ['battery'], percussion: ['battery', 'pit'], guard: ['guard'], 'color guard': ['guard'], pit: ['pit'], 'front ensemble': ['pit'] };
/** Section kind from its name (brass, woodwind, battery, pit, guard). */
export function kindOfName(name: string): string {
  const n = name.toLowerCase();
  if (/front ensemble|\bpit\b|marimba|vibe|keyboard|synth/.test(n)) return 'pit';
  if (/guard|flag|rifle|sabre|saber|dance/.test(n)) return 'guard';
  if (/snare|tenor drum|tenors|quad|bass drum|basses|cymbal|battery|drum|percussion/.test(n)) return 'battery';
  if (/flute|piccolo|clarinet|sax|oboe|bassoon|woodwind/.test(n)) return 'woodwind';
  if (/trumpet|soprano|cornet|mello|horn|trombone|baritone|euph|tuba|sousa|brass/.test(n)) return 'brass';
  return 'other';
}
export function expandToken(project: Project, token: string, who: Who = {}): Performer[] {
  const roles = who.roles ?? {};
  let t = token.trim();
  if (!t) throw new ToolError('An empty performer selector was given.');
  if (t.includes('&')) {
    // Intersection: "brass & route:Fault", "Sopranos & @side1" style filters combine left to right.
    const parts = t.split('&').map(x => x.trim()).filter(Boolean);
    let keep = expandToken(project, parts[0], who);
    for (const part of parts.slice(1)) { const ids = new Set(expandToken(project, part.startsWith('@') ? `everyone${part}` : part, who).map(p => p.id)); keep = keep.filter(p => ids.has(p.id)); }
    if (!keep.length) throw new ToolError(`“${t}” selects nobody.`);
    return keep;
  }
  const at = /^(.*?)\s*@\s*(side\s*1|side\s*2|side1|side2|front|back|s1|s2)$/i.exec(t);
  if (at) {
    if (!who.positions) throw new ToolError(`“${t}”: position filters (@side1, @side2, @front, @back) need a set to read positions from.`);
    if (who.staging) throw new ToolError(`“${t}” reads Set 1, which is still the cast’s staging block, so its sides and depth are arbitrary. Place Set 1 first, or split by labels or groups (groups_set).`);
    const where = at[2].toLowerCase().replace(/\s+/g, ''), mid = project.field.width / 2, depth = project.field.height / 2, pos = who.positions;
    const keep = (id: string) => where === 'side1' || where === 's1' ? pos[id].x < mid : where === 'side2' || where === 's2' ? pos[id].x >= mid : where === 'front' ? pos[id].y >= depth : pos[id].y < depth;
    return expandToken(project, at[1] || 'all', who).filter(p => keep(p.id));
  }
  const key = lower(t);
  if (key === 'everyone' || key === 'whole ensemble') return [...project.performers];
  if (key === 'all' || key === '*' || key === 'marching') return project.performers.filter(p => !who.fixed?.has(p.id));
  const located = /^(form|route)\s*:\s*(.+)$/i.exec(t);
  if (located) {
    const what = located[1].toLowerCase(), name = lower(located[2]);
    if (what === 'form') {
      const forms = who.set?.liveFormations ?? [], form = forms.find(f => lower(f.name) === name) ?? forms.find(f => lower(f.name).startsWith(name));
      if (!form) throw new ToolError(`No live formation “${located[2]}” in this set. Forms: ${forms.map(f => f.name).join(', ') || 'none'}.`);
      const ids = new Set(form.members.map(m => m.performerId));
      return project.performers.filter(p => ids.has(p.id));
    }
    const route = project.sharedRoutes?.find(r => r.id === located[2] || lower(r.name) === name);
    if (!route) throw new ToolError(`No route “${located[2]}”. Routes: ${(project.sharedRoutes ?? []).map(r => r.name).join(', ') || 'none'}.`);
    if (!who.positions) throw new ToolError(`“${t}” needs a set to read positions from.`);
    const pos = who.positions, near = project.performers.filter(p => routeProject(route, pos[p.id]).offset < .1);
    if (!near.length) throw new ToolError(`Nobody stands on route ${route.name} in this set.`);
    return near.sort((a, b) => routeProject(route, pos[b.id]).distance - routeProject(route, pos[a.id]).distance);
  }
  const prefixed = /^(section|group|role|label|id)\s*:\s*(.+)$/i.exec(t);
  const kind = prefixed ? lower(prefixed[1]) : undefined, value = prefixed ? prefixed[2].trim() : t;
  const v = lower(value);
  if (!kind || kind === 'id') { const p = project.performers.find(q => q.id === value); if (p) return [p]; }
  if (!kind || kind === 'label') { const p = project.performers.find(q => lower(q.label) === v); if (p) return [p]; }
  if (!kind || kind === 'section') {
    const section = project.sections.find(s => s.id === value || lower(s.name) === v) ?? project.sections.find(s => singular(s.name) === singular(value));
    if (section) return project.performers.filter(p => p.sectionId === section.id).sort((a, b) => naturalCompare(a.label, b.label));
  }
  if (!kind || kind === 'group') {
    const group = project.selectionGroups?.find(g => g.id === value || lower(g.name) === v);
    if (group) return group.performerIds.map(id => project.performers.find(p => p.id === id)!).filter(Boolean);
  }
  if (!kind || kind === 'role') {
    const ids = Object.entries(roles).filter(([, role]) => lower(role) === v || singular(role) === singular(value)).map(([id]) => id);
    if (ids.length) return project.performers.filter(p => ids.includes(p.id));
  }
  if (!kind) { const range = labelRange(project, t); if (range) return range; }
  if (!kind && KINDS[key]) {
    const wanted = KINDS[key], ids = new Set(project.sections.filter(sec => wanted.includes(kindOfName(sec.name))).map(sec => sec.id));
    const found = project.performers.filter(p => ids.has(p.sectionId) && (key === 'pit' || key === 'front ensemble' || key === 'percussion' || !who.fixed?.has(p.id)));
    if (found.length) return found;
  }
  const sections = project.sections.map(s => s.name).join(', ');
  const groups = project.selectionGroups?.map(g => g.name).join(', ');
  throw new ToolError(`No performer, section${groups ? ', group' : ''}, kind (brass, winds, battery, guard, pit) or label range matches “${t}”. Sections: ${sections}.${groups ? ` Groups: ${groups}.` : ''} Add @side1, @side2, @front or @back to filter by position; form:<name> and route:<name> select by live formation or route. Labels look like ${project.performers.slice(0, 3).map(p => p.label).join(', ')}; ranges like ${project.performers[0]?.label ?? 'S1'}-${project.performers[Math.min(3, project.performers.length - 1)]?.label ?? 'S4'}.`);
}

/** Resolves a selector (string, list, or {include, exclude}) to unique performers in the order given. */
export function resolveMembers(project: Project, input: MemberInput | undefined, who: Who = {}, label = 'members'): Performer[] {
  if (input === undefined) throw new ToolError(`Choose ${label}: labels (S1), ranges (S1-S12), sections, groups, roles, "all" (everyone except fixed front ensemble) or "everyone".`);
  if (typeof input === 'object' && !Array.isArray(input)) {
    const keep = resolveMembers(project, input.include, who, label);
    const drop = new Set(input.exclude === undefined ? [] : resolveMembers(project, input.exclude, who, label).map(p => p.id));
    const out = keep.filter(p => !drop.has(p.id));
    if (!out.length) throw new ToolError(`The ${label} selection is empty after exclusions.`);
    return out;
  }
  const tokens = (Array.isArray(input) ? input : input.split(/\s*,\s*/)).flatMap(t => typeof t === 'string' ? [t] : []);
  const seen = new Set<string>(), out: Performer[] = [];
  for (const token of tokens) {
    const exclude = token.trim().startsWith('-') && !/^-\d/.test(token.trim()) && token.trim().length > 1;
    const people = expandToken(project, exclude ? token.trim().slice(1) : token, who);
    if (exclude) { for (const p of people) { if (seen.delete(p.id)) out.splice(out.findIndex(q => q.id === p.id), 1); } continue; }
    for (const p of people) if (!seen.has(p.id)) { seen.add(p.id); out.push(p); }
  }
  if (!out.length) throw new ToolError(`The ${label} selection is empty.`);
  return out;
}

const unitFactor: Record<string, number> = { step: STEP, steps: STEP, st: STEP, yd: 1, yds: 1, yard: 1, yards: 1, ft: 1 / 3, feet: 1 / 3, foot: 1 / 3, m: 1 / .9144, meter: 1 / .9144, meters: 1 / .9144 };
/** Lengths: numbers use the default unit; strings may say steps, yards, feet or meters ("4 steps", "2.5 yd"). */
export function length(input: LengthInput, defaultUnit: 'yards' | 'steps' = 'yards', label = 'length'): number {
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) throw new ToolError(`${label} must be finite.`);
    return defaultUnit === 'steps' ? input * STEP : input;
  }
  const m = /^\s*(-?\d+(?:\.\d+)?|-?\.\d+)\s*([a-z]+)?\s*$/i.exec(String(input));
  if (!m) throw new ToolError(`${label} “${input}” is not a length. Use a number or text such as "4 steps", "2.5 yd", "10 ft".`);
  const unit = m[2]?.toLowerCase();
  if (unit && !unitFactor[unit]) throw new ToolError(`${label}: unknown unit “${m[2]}”. Use steps, yd, ft or m.`);
  return Number(m[1]) * (unit ? unitFactor[unit] : defaultUnit === 'steps' ? STEP : 1);
}
export const steps = (yards: number) => Math.round(yards / STEP * 100) / 100;
export const stepsPerFive = (yardsPerCount: number) => yardsPerCount <= 1e-9 ? null : Math.round(5 / yardsPerCount * 10) / 10;

const NUM = String.raw`(\d+(?:\.\d+)?|\.\d+)`;
function referenceY(project: Project, name: string): number | undefined {
  const n = lower(name).replace(/\bthe\b/g, '').replace(/\s+/g, ' ').trim();
  const alias: Record<string, string> = { fh: 'front hash', bh: 'back hash', fsl: 'front sideline', bsl: 'back sideline', 'front side line': 'front sideline', 'back side line': 'back sideline', 'home hash': 'back hash', 'visitor hash': 'front hash' };
  const canonical = alias[n] ?? n;
  return coordinateReferences(project.field).find(r => r.name === canonical)?.y;
}

/** Parses football drill coordinates, forgivingly: "S1 4 outside 40, 8 behind front hash", "Side 2: 2 inside the 35; on BH", "50, FH". */
export function parseDrillPoint(project: Project, text: string): Point {
  const field = project.field;
  const raw = text.trim();
  if (isCustomSurface(field)) {
    const m = new RegExp(String.raw`^x\s*${NUM}\s*(yd|ft|m)?\s*[,;]?\s*y\s*${NUM}\s*(yd|ft|m)?$`, 'i').exec(raw);
    if (!m) throw new ToolError(`On ${field.preset === 'indoor' ? 'an indoor floor' : 'a custom stage'}, give points as {x, y} or "x 30 ft, y 20 ft" (origin back-left, y toward the audience).`);
    const unit = (m[2] ?? m[4] ?? field.unit) as SurfaceUnit;
    return { x: unitInYards(Number(m[1]), unit), y: unitInYards(Number(m[3]), unit) };
  }
  const named = lower(raw);
  if (named === 'center' || named === 'midfield' || named === 'center of the field') return { x: field.width / 2, y: field.height / 2 };
  const parts = raw.split(/\s*[;,]\s*/).filter(Boolean);
  if (parts.length !== 2) throw new ToolError(`Point “${text}” needs two parts: a yard-line part and a front/back part, e.g. "S1 4 outside 40, 8 behind front hash" or "50, front hash".`);
  let [h, v] = parts.map(s => lower(s).replace(/\s+/g, ' '));
  let side: 1 | 2 | null = null;
  const sideMatch = /^(?:side\s*([12])|s([12]))\s*:?\s*/.exec(h) ?? /\s*(?:side\s*([12])|s([12]))$/.exec(h);
  if (sideMatch) { side = Number(sideMatch[1] ?? sideMatch[2]) as 1 | 2; h = h.replace(sideMatch[0], '').trim(); }
  const unitOf = (u?: string) => u ? (u.startsWith('st') ? STEP : 1) : STEP;
  let fromGoal: number;
  const hOn = /^(?:on\s+)?(?:the\s+)?(goal(?: line)?|g|\d+(?:\.\d+)?)(?:\s*(?:yd|yard)?(?:[- ]line)?)?$/.exec(h);
  const hOff = new RegExp(String.raw`^${NUM}\s*(steps?|st|yards?|yds?|yd)?\s*(inside|outside|in|out|i|o)\s*(?:of\s+)?(?:the\s+)?(goal(?: line)?|g|\d+(?:\.\d+)?)(?:\s*(?:yd|yard)?(?:[- ]line)?)?$`).exec(h);
  const line = (s: string) => s.startsWith('g') ? 0 : Number(s);
  if (hOn) fromGoal = line(hOn[1]);
  else if (hOff) {
    const amount = Number(hOff[1]) * unitOf(hOff[2]), inside = hOff[3].startsWith('i');
    fromGoal = line(hOff[4]) + (inside ? amount : -amount);
    if (line(hOff[4]) > field.width / 2) throw new ToolError(`Yard line ${hOff[4]} is past midfield; name yard lines 0–50 from a goal line with a side.`);
  } else throw new ToolError(`Can't read “${parts[0]}”. Write "S1 4 steps outside the 40", "on the 50" or "side 2: 2 inside 35".`);
  if (fromGoal < 0 || fromGoal > field.width / 2 + 1e-9) {
    if (fromGoal > field.width / 2 && side) throw new ToolError(`“${parts[0]}” crosses the 50; use the other side with "outside the 50".`);
    if (fromGoal < -10) throw new ToolError(`“${parts[0]}” is off the field.`);
  }
  if (side === null && Math.abs(fromGoal - field.width / 2) > 1e-9) throw new ToolError(`“${parts[0]}” needs a side: prefix it with S1 or S2 (Side 1 is the left of the chart).`);
  const x = side === 2 ? field.width - fromGoal : fromGoal;
  const vOn = /^(?:on\s+)?(?:the\s+)?(.+)$/.exec(v)!;
  const vOff = new RegExp(String.raw`^${NUM}\s*(steps?|st|yards?|yds?|yd)?\s*(behind|in front of|front of|infront of|ahead of|back of|bk|fr|b|f)\s*(?:the\s+)?(.+)$`).exec(v);
  let y: number | undefined;
  if (vOff) { const base = referenceY(project, vOff[4]); if (base !== undefined) { const amount = Number(vOff[1]) * unitOf(vOff[2]); y = base + (/^(behind|back of|bk|b)$/.test(vOff[3]) ? -amount : amount); } }
  if (y === undefined) y = referenceY(project, vOn[1]);
  if (y === undefined) throw new ToolError(`Can't read “${parts[1]}”. Write "8 steps behind the front hash", "on the back hash", "4 in front of FSL" (FH, BH, FSL, BSL accepted).`);
  return { x, y };
}

export function point(project: Project, input: PointInput, label = 'point'): Point {
  let p: Point;
  if (typeof input === 'string') p = parseDrillPoint(project, input);
  else if (input && typeof input === 'object' && 'x' in input) {
    if (!Number.isFinite(input.x) || !Number.isFinite(input.y)) throw new ToolError(`${label} needs finite x and y.`);
    p = input.unit ? { x: unitInYards(input.x, input.unit), y: unitInYards(input.y, input.unit) } : { x: input.x, y: input.y };
  } else if (input && typeof input === 'object' && 'yardLine' in input) {
    const fromGoal = input.yardLine + (input.stepsInside ?? 0) * STEP, base = referenceY(project, input.reference);
    if (base === undefined) throw new ToolError(`${label}.reference must be front hash, back hash, front sideline or back sideline.`);
    p = { x: input.side === 2 ? project.field.width - fromGoal : fromGoal, y: base + (input.stepsInFront ?? 0) * STEP };
  } else throw new ToolError(`${label} must be {x, y} in yards (origin: Side 1 goal line, back sideline) or drill text such as "S1 4 outside 40, 8 behind FH".`);
  return p;
}
export function inField(project: Project, p: Point, tolerance = 1e-6) {
  return p.x >= -tolerance && p.y >= -tolerance && p.x <= project.field.width + tolerance && p.y <= project.field.height + tolerance;
}
export const describe = (project: Project, p: Point) => coordinateDescription(p, project.field, { coordinatePrecision: 'quarter' });
export const yardsOut = (p: Point) => ({ x: Math.round(p.x * 1000) / 1000 || 0, y: Math.round(p.y * 1000) / 1000 || 0 });

/** Field angles in degrees: 0 toward Side 2, 90 toward the front sideline (audience), 180 toward Side 1, 270 toward the back. */
export function angle(input: number | string | undefined, fallback = 0): number {
  if (input === undefined) return fallback;
  if (typeof input === 'number') return input;
  const named: Record<string, number> = { 'side 2': 0, side2: 0, right: 0, front: 90, audience: 90, forward: 90, 'side 1': 180, side1: 180, left: 180, back: 270, backfield: 270, backward: 270 };
  const v = named[lower(input)];
  if (v === undefined) throw new ToolError(`Angle “${input}”: use degrees (0 = toward Side 2, 90 = toward the front sideline) or front/back/side 1/side 2.`);
  return v;
}
