// Ensembles: presets for common group types, custom section specs, labels, roles and the opening staging block.
import { generateFormation } from '../formationGeometry';
import { PROJECT_LIMITS } from '../projectValidation';
import { isCustomSurface } from '../surfaces';
import { ToolError } from './server';
import type { Performer, Point, Project, Section } from '../types';

export type SectionKind = 'brass' | 'woodwind' | 'battery' | 'pit' | 'guard' | 'other';
export interface SectionSpec { equipment?: string; name: string; count: number; label?: string; singular?: string; color?: string; id?: string; kind?: SectionKind; fixed?: boolean; names?: string[] }
export interface CastPreset { id: string; title: string; field: 'college' | 'high-school' | 'indoor'; tempo: number; sections: SectionSpec[]; roles?: Record<string, string> }

const PIT_165 = ['Synthesizer', 'Marimba 1', 'Vibraphone 1', 'Marimba 2', 'Vibraphone 2', 'Marimba 3', 'Timpani', 'Marimba 4', 'Vibraphone 3', 'Xylophone & crotales', 'Drum kit', 'Electric bass', 'Electric guitar'];
export const PRESETS: CastPreset[] = [
  { id: 'dci-world-class-165', title: 'DCI World Class corps (165): 84 brass, 24 battery, 13 front ensemble, 44 guard', field: 'college', tempo: 120, roles: { S1: 'soloist', TB1: 'soloist' }, sections: [
    { id: 'sec-sop', name: 'Sopranos', label: 'S', singular: 'Soprano', count: 24, color: '#f6c445', kind: 'brass' }, { id: 'sec-mel', name: 'Mellophones', label: 'M', singular: 'Mellophone', count: 16, color: '#f2873a', kind: 'brass' },
    { id: 'sec-tbn', name: 'Trombones', label: 'TB', singular: 'Trombone', count: 8, color: '#e95b4f', kind: 'brass' }, { id: 'sec-bar', name: 'Baritones', label: 'BR', singular: 'Baritone', count: 8, color: '#c77dff', kind: 'brass' },
    { id: 'sec-eup', name: 'Euphoniums', label: 'E', singular: 'Euphonium', count: 12, color: '#9a8cff', kind: 'brass' }, { id: 'sec-tub', name: 'Tubas', label: 'T', singular: 'Tuba', count: 16, color: '#6f9bff', kind: 'brass' },
    { id: 'sec-snr', name: 'Snares', label: 'SD', singular: 'Snare', count: 10, color: '#ffffff', kind: 'battery' }, { id: 'sec-ten', name: 'Tenors', label: 'TD', singular: 'Tenor', count: 5, color: '#7fe3ff', kind: 'battery' },
    { id: 'sec-bas', name: 'Bass drums', label: 'BD', singular: 'Bass', count: 5, color: '#22c7e6', kind: 'battery' }, { id: 'sec-cym', name: 'Cymbals', label: 'CY', singular: 'Cymbal', count: 4, color: '#f1e3b0', kind: 'battery' },
    { id: 'sec-pit', name: 'Front ensemble', label: 'FE', singular: 'Front ensemble', count: 13, color: '#a6b0bf', kind: 'pit', fixed: true, names: PIT_165 },
    { id: 'sec-flg', name: 'Guard · flags', label: 'F', singular: 'Flag', count: 24, color: '#ffa8cf', kind: 'guard' }, { id: 'sec-rif', name: 'Guard · rifles', label: 'R', singular: 'Rifle', count: 12, color: '#f0569f', kind: 'guard' },
    { id: 'sec-sab', name: 'Guard · sabres', label: 'X', singular: 'Sabre', count: 8, color: '#c552e0', kind: 'guard' },
  ] },
  { id: 'dci-open-class-80', title: 'Open Class corps (80): 40 brass, 14 battery, 8 front ensemble, 18 guard', field: 'college', tempo: 120, sections: [
    { name: 'Trumpets', label: 'T', count: 12, color: '#f6c445', kind: 'brass' }, { name: 'Mellophones', label: 'M', count: 8, color: '#f2873a', kind: 'brass' },
    { name: 'Baritones', label: 'B', count: 10, color: '#c77dff', kind: 'brass' }, { name: 'Tubas', label: 'TU', singular: 'Tuba', count: 10, color: '#6f9bff', kind: 'brass' },
    { name: 'Snares', label: 'SD', singular: 'Snare', count: 6, color: '#ffffff', kind: 'battery' }, { name: 'Tenors', label: 'TD', singular: 'Tenor', count: 3, color: '#7fe3ff', kind: 'battery' },
    { name: 'Bass drums', label: 'BD', singular: 'Bass', count: 5, color: '#22c7e6', kind: 'battery' }, { name: 'Front ensemble', label: 'FE', count: 8, color: '#a6b0bf', kind: 'pit', fixed: true },
    { name: 'Flags', label: 'F', count: 12, color: '#ffa8cf', kind: 'guard' }, { name: 'Rifles', label: 'R', count: 6, color: '#f0569f', kind: 'guard' },
  ] },
  { id: 'high-school-band-72', title: 'High school band (72): 52 winds, 7 battery, 5 front ensemble, 8 guard', field: 'high-school', tempo: 144, sections: [
    { name: 'Flutes', label: 'FL', singular: 'Flute', count: 6, color: '#b9e8ff', kind: 'woodwind' }, { name: 'Clarinets', label: 'CL', singular: 'Clarinet', count: 8, color: '#b9a1e5', kind: 'woodwind' },
    { name: 'Alto saxes', label: 'AS', singular: 'Alto sax', count: 6, color: '#d9b3ff', kind: 'woodwind' }, { name: 'Tenor saxes', label: 'TS', singular: 'Tenor sax', count: 2, color: '#e7c6ff', kind: 'woodwind' },
    { name: 'Trumpets', label: 'TP', singular: 'Trumpet', count: 10, color: '#f6c445', kind: 'brass' }, { name: 'Mellophones', label: 'MP', singular: 'Mellophone', count: 6, color: '#f2873a', kind: 'brass' },
    { name: 'Trombones', label: 'TB', singular: 'Trombone', count: 6, color: '#e95b4f', kind: 'brass' }, { name: 'Baritones', label: 'BR', singular: 'Baritone', count: 4, color: '#c77dff', kind: 'brass' },
    { name: 'Sousaphones', label: 'SS', singular: 'Sousaphone', count: 4, color: '#6f9bff', kind: 'brass' },
    { name: 'Snares', label: 'SD', singular: 'Snare', count: 3, color: '#ffffff', kind: 'battery' }, { name: 'Tenors', label: 'TD', singular: 'Tenor', count: 1, color: '#7fe3ff', kind: 'battery' },
    { name: 'Bass drums', label: 'BD', singular: 'Bass', count: 3, color: '#22c7e6', kind: 'battery' }, { name: 'Front ensemble', label: 'FE', count: 5, color: '#a6b0bf', kind: 'pit', fixed: true },
    { name: 'Color guard', label: 'G', singular: 'Guard', count: 8, color: '#ffa8cf', kind: 'guard' },
  ] },
  { id: 'small-band-40', title: 'Small band (40): 27 winds, 5 battery, 4 front ensemble, 4 guard', field: 'high-school', tempo: 138, sections: [
    { name: 'Flutes', label: 'FL', singular: 'Flute', count: 4, color: '#b9e8ff', kind: 'woodwind' }, { name: 'Clarinets', label: 'CL', singular: 'Clarinet', count: 4, color: '#b9a1e5', kind: 'woodwind' },
    { name: 'Saxophones', label: 'SX', singular: 'Saxophone', count: 4, color: '#d9b3ff', kind: 'woodwind' }, { name: 'Trumpets', label: 'TP', singular: 'Trumpet', count: 6, color: '#f6c445', kind: 'brass' },
    { name: 'Mellophones', label: 'MP', singular: 'Mellophone', count: 2, color: '#f2873a', kind: 'brass' }, { name: 'Low brass', label: 'LB', count: 7, color: '#9a8cff', kind: 'brass' },
    { name: 'Battery', label: 'D', singular: 'Drummer', count: 5, color: '#ffffff', kind: 'battery' }, { name: 'Front ensemble', label: 'FE', count: 4, color: '#a6b0bf', kind: 'pit', fixed: true },
    { name: 'Color guard', label: 'G', singular: 'Guard', count: 4, color: '#ffa8cf', kind: 'guard' },
  ] },
  { id: 'college-band-220', title: 'College marching band (220): 168 winds, 28 battery, 24 guard', field: 'college', tempo: 152, sections: [
    { name: 'Piccolos', label: 'PC', singular: 'Piccolo', count: 12, color: '#b9e8ff', kind: 'woodwind' }, { name: 'Clarinets', label: 'CL', singular: 'Clarinet', count: 20, color: '#b9a1e5', kind: 'woodwind' },
    { name: 'Alto saxes', label: 'AS', singular: 'Alto sax', count: 16, color: '#d9b3ff', kind: 'woodwind' }, { name: 'Tenor saxes', label: 'TS', singular: 'Tenor sax', count: 8, color: '#e7c6ff', kind: 'woodwind' },
    { name: 'Trumpets', label: 'TP', singular: 'Trumpet', count: 36, color: '#f6c445', kind: 'brass' }, { name: 'Mellophones', label: 'MP', singular: 'Mellophone', count: 20, color: '#f2873a', kind: 'brass' },
    { name: 'Trombones', label: 'TB', singular: 'Trombone', count: 24, color: '#e95b4f', kind: 'brass' }, { name: 'Baritones', label: 'BR', singular: 'Baritone', count: 16, color: '#c77dff', kind: 'brass' },
    { name: 'Sousaphones', label: 'SS', singular: 'Sousaphone', count: 16, color: '#6f9bff', kind: 'brass' },
    { name: 'Snares', label: 'SD', singular: 'Snare', count: 10, color: '#ffffff', kind: 'battery' }, { name: 'Tenors', label: 'TD', singular: 'Tenor', count: 5, color: '#7fe3ff', kind: 'battery' },
    { name: 'Bass drums', label: 'BD', singular: 'Bass', count: 6, color: '#22c7e6', kind: 'battery' }, { name: 'Cymbals', label: 'CY', singular: 'Cymbal', count: 7, color: '#f1e3b0', kind: 'battery' },
    { name: 'Color guard', label: 'G', singular: 'Guard', count: 24, color: '#ffa8cf', kind: 'guard' },
  ] },
  { id: 'indoor-percussion-32', title: 'Indoor percussion ensemble (32): 19 battery, 13 front ensemble, indoor floor', field: 'indoor', tempo: 132, sections: [
    { name: 'Snares', label: 'SD', singular: 'Snare', count: 8, color: '#ffffff', kind: 'battery' }, { name: 'Tenors', label: 'TD', singular: 'Tenor', count: 4, color: '#7fe3ff', kind: 'battery' },
    { name: 'Bass drums', label: 'BD', singular: 'Bass', count: 5, color: '#22c7e6', kind: 'battery' }, { name: 'Cymbals', label: 'CY', singular: 'Cymbal', count: 2, color: '#f1e3b0', kind: 'battery' },
    { name: 'Front ensemble', label: 'FE', count: 13, color: '#a6b0bf', kind: 'pit', fixed: true, names: ['Marimba 1', 'Marimba 2', 'Marimba 3', 'Marimba 4', 'Vibraphone 1', 'Vibraphone 2', 'Vibraphone 3', 'Xylophone', 'Timpani', 'Synthesizer 1', 'Synthesizer 2', 'Electric bass', 'Auxiliary'] },
  ] },
  { id: 'winter-guard-24', title: 'Winter guard (24): flags, rifles and sabres on an indoor floor', field: 'indoor', tempo: 72, sections: [
    { name: 'Flags', label: 'F', singular: 'Flag', count: 14, color: '#ffa8cf', kind: 'guard' }, { name: 'Rifles', label: 'R', singular: 'Rifle', count: 6, color: '#f0bf62', kind: 'guard' },
    { name: 'Sabres', label: 'S', singular: 'Sabre', count: 4, color: '#85c9dd', kind: 'guard' },
  ] },
];
export const INDOOR_FLOOR = { preset: 'indoor' as const, width: 28, height: 16 + 2 / 3, unit: 'ft' as const, referenceInterval: 6 };

const PALETTE = ['#f6c445', '#f2873a', '#e95b4f', '#c77dff', '#9a8cff', '#6f9bff', '#ffffff', '#7fe3ff', '#22c7e6', '#f1e3b0', '#a6b0bf', '#ffa8cf', '#f0569f', '#c552e0', '#8ee07a', '#e0d27a'];
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'section';
export function sectionKind(section: Pick<Section, 'name'>, explicit?: SectionKind): SectionKind {
  if (explicit) return explicit;
  const n = section.name.toLowerCase();
  if (/front ensemble|\bpit\b|marimba|vibe|keyboard|synth/.test(n)) return 'pit';
  if (/guard|flag|rifle|sabre|saber|dance/.test(n)) return 'guard';
  if (/snare|tenor drum|tenors|quad|bass drum|basses|cymbal|battery|drum|percussion/.test(n)) return 'battery';
  if (/flute|piccolo|clarinet|sax|oboe|bassoon|woodwind/.test(n)) return 'woodwind';
  if (/trumpet|soprano|cornet|mello|horn|trombone|baritone|euph|tuba|sousa|brass/.test(n)) return 'brass';
  return 'other';
}

/** Builds sections and performers. Labels are prefix + number and stay unique across the cast. */
/** What a section carries, read from its name (flags, rifles, sabres, instruments), so guard cues and 3D models work out of the box. */
export function equipmentFor(name: string, kind?: string): string | undefined {
  const t = name.toLowerCase();
  const table: [RegExp, string][] = [[/flag|color guard|colour guard/, 'flag'], [/rifle/, 'guard-rifle'], [/sab(re|er)/, 'guard-saber'], [/soprano|trumpet|cornet/, 'trumpet'], [/mello/, 'mellophone'], [/trombone/, 'trombone'],
    [/baritone|euphonium/, 'euphonium'], [/tuba|sousaphone|contra/, 'tuba'], [/flute|piccolo/, 'flute'], [/clarinet/, 'clarinet'], [/sax/, 'saxophone'], [/snare/, 'snare'], [/tenor(?! sax)|quad/, 'tenors'], [/bass drum/, 'bass-drum']];
  const hit = table.find(([re]) => re.test(t))?.[1];
  return hit ?? (kind === 'guard' ? 'flag' : undefined);
}
/** A section name in the singular for performer names: Mellophones → Mellophone, Saxes → Sax, Brass stays Brass. */
export function singularOf(name: string): string {
  const n = name.trim();
  if (/ies$/i.test(n)) return `${n.slice(0, -3)}y`;
  if (/(ch|sh|ss|x|z)es$/i.test(n)) return n.slice(0, -2);
  if (/(ss|us|is)$/i.test(n)) return n;
  return /s$/i.test(n) ? n.slice(0, -1) : n;
}
// Customary label prefixes, most specific first, so trumpets and trombones (or tenor saxes and tenors) never share one.
const ABBREVIATIONS: [RegExp, string][] = [[/piccolo/i, 'PC'], [/flute/i, 'FL'], [/bass clarinet/i, 'BC'], [/clarinet/i, 'CL'], [/alto sax/i, 'AS'], [/tenor sax/i, 'TS'],
  [/bari(tone)? sax/i, 'BS'], [/sax/i, 'SX'], [/trumpet|cornet/i, 'TP'], [/mellophone|horn/i, 'MP'], [/trombone/i, 'TB'], [/euphonium/i, 'EU'], [/baritone/i, 'BR'],
  [/sousaphone/i, 'SS'], [/tuba/i, 'TU'], [/snare/i, 'SD'], [/tenor/i, 'TD'], [/bass drum|^basses$/i, 'BD'], [/cymbal/i, 'CY'], [/front ensemble|pit|keyboard|mallet/i, 'FE'],
  [/rifle/i, 'R'], [/sab(re|er)/i, 'SB'], [/flag|guard/i, 'G'], [/dancer/i, 'D']];
/** A label prefix for a section without one: the customary abbreviation, else letters of its name, never one already taken. */
function defaultPrefix(name: string, taken: ReadonlySet<string>): string {
  const letters = name.replace(/[^A-Za-z]/g, '').toUpperCase(), known = ABBREVIATIONS.find(([re]) => re.test(name))?.[1];
  const tries = [known, letters.slice(0, 2), letters.slice(0, 3), letters[0] && letters.length > 2 ? letters[0] + letters[letters.length - 1] : undefined].filter((x): x is string => !!x);
  for (const t of tries) if (!taken.has(t)) return t;
  const base = tries[0] ?? 'P';
  for (let k = 0; k < 26; k++) { const t = `${base}${String.fromCharCode(65 + k)}`.slice(0, 12); if (!taken.has(t)) return t; }
  return '';
}
export function buildCast(specs: SectionSpec[]): { sections: Section[]; performers: Performer[]; fixed: string[]; kinds: Record<string, SectionKind> } {
  if (!specs.length) throw new ToolError('Give at least one section.');
  const total = specs.reduce((n, s) => n + s.count, 0);
  if (total > PROJECT_LIMITS.performers) throw new ToolError(`${total} performers exceeds the ${PROJECT_LIMITS.performers}-performer limit.`);
  if (specs.length > PROJECT_LIMITS.sections) throw new ToolError(`At most ${PROJECT_LIMITS.sections} sections are supported.`);
  const usedIds = new Set<string>(), usedLabels = new Set<string>(), prefixes = new Set(specs.filter(x => x.label).map(x => x.label!.toUpperCase().slice(0, 12)));
  const sections: Section[] = [], performers: Performer[] = [], fixed: string[] = [], kinds: Record<string, SectionKind> = {};
  specs.forEach((spec, si) => {
    if (!Number.isInteger(spec.count) || spec.count < 1) throw new ToolError(`Section ${spec.name || si + 1} needs a positive whole count.`);
    if (!spec.name?.trim() || spec.name.length > PROJECT_LIMITS.text.sectionName) throw new ToolError(`Section ${si + 1} needs a name of 1–${PROJECT_LIMITS.text.sectionName} characters.`);
    let id = spec.id ?? `sec-${slug(spec.name)}`, k = 2;
    while (usedIds.has(id)) id = `${spec.id ?? `sec-${slug(spec.name)}`}-${k++}`;
    usedIds.add(id);
    const color = spec.color ?? PALETTE[si % PALETTE.length];
    if (!/^#[0-9a-f]{6}$/i.test(color)) throw new ToolError(`Section ${spec.name}: color must be #rrggbb.`);
    const carried = spec.equipment ?? equipmentFor(spec.name, spec.kind);
    sections.push({ id, name: spec.name.trim(), color: color.toLowerCase(), ...(carried ? { equipment: carried } : {}) });
    kinds[id] = sectionKind(spec, spec.kind);
    const prefix = spec.label ? spec.label.toUpperCase().slice(0, 12) : defaultPrefix(spec.name, prefixes) || `P${si + 1}`;
    prefixes.add(prefix);
    const singular = spec.singular ?? singularOf(spec.name);
    for (let i = 1; i <= spec.count; i++) {
      const label = `${prefix}${i}`;
      if (usedLabels.has(label.toLowerCase())) throw new ToolError(`Label ${label} is used twice. Give section ${spec.name} a different label prefix.`);
      usedLabels.add(label.toLowerCase());
      const pid = `${id.replace(/^sec-/, '')}-${String(i).padStart(2, '0')}`.slice(0, 128);
      const name = (spec.names?.[i - 1] ?? `${singular} ${i}`).slice(0, PROJECT_LIMITS.text.performerName);
      performers.push({ id: pid, label, name, sectionId: id });
      if (spec.fixed) fixed.push(pid);
    }
  });
  return { sections, performers, fixed, kinds };
}

/** Opening staging: sections in blocks at a 2-step interval across the middle of the field; fixed sections on the front edge. */
export function stagingPositions(project: Pick<Project, 'field' | 'performers'>, fixed: ReadonlySet<string>): Record<string, Point> {
  const field = project.field, custom = isCustomSurface(field), interval = custom ? 1.25 : 1.25;
  const marching = project.performers.filter(p => !fixed.has(p.id)), pit = project.performers.filter(p => fixed.has(p.id));
  const positions: Record<string, Point> = {};
  const columns = Math.max(1, Math.min(Math.floor((field.width * .7) / interval), Math.ceil(Math.sqrt(marching.length * 2.2))));
  const rows = Math.ceil(marching.length / columns);
  const block = generateFormation('block', rows * columns, { center: { x: field.width / 2, y: field.height / 2 - (custom ? 1 : 3) }, width: (columns - 1) * interval, height: (rows - 1) * interval, rotation: 0, columns });
  marching.forEach((p, i) => { positions[p.id] = block[i]; });
  if (pit.length) {
    const spacing = custom ? Math.min(2, field.width * .8 / pit.length) : Math.min(3.5, 60 / pit.length);
    const y = field.height - (custom ? .75 : .5);
    pit.forEach((p, i) => { positions[p.id] = { x: field.width / 2 + (i - (pit.length - 1) / 2) * spacing, y }; });
  }
  return positions;
}
