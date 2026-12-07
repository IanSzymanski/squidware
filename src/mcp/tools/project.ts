// Project I/O, cast, sets, timing, rules and history tools.
import { putCues, takeCues } from '../retime';
import fs from 'node:fs';
import path from 'node:path';
import { createBlankProject, parseProject, serializeProject, setStartCount, totalCounts, validateProject, countToSeconds, secondsToCount } from '../../domain';
import { FOOTBALL_SURFACE, isCustomSurface, type Surface } from '../../surfaces';
import { PROJECT_LIMITS } from '../../projectValidation';
import { compileScore, countForScore } from '../../score';
import { tempoAt } from '../../tempo';
import { rescaleGroupMotions } from '../../groupMotion';
import { sampleMovement } from '../../movementPaths';
import { copyStaging, splitStaging } from '../../staging';
import { sampleProject } from '../../domain';
import { S } from '../schema';
import { ToolError, type Tool } from '../server';
import { structuredError, type Session } from '../session';
import { withPlainNotes } from '../visualScore';
import { buildCast, INDOOR_FLOOR, PRESETS, sectionKind, stagingPositions, type SectionSpec } from '../cast';
import { limitFor, PROFILES } from './lint';
import { fromBeats, fromMidi, fromMusicXml, fromSections, fromSquidwriter, musicCues, musicPosition, musicSeconds, musicTempo, measureCount, nominalSeconds, fitAnchors, meterLabel } from '../timing';
import { applyPatch, diffMarkdown, diffProjects, type PatchOp } from '../patch';
import { edit, labels, measureOf, members, sessionOf, setFacts, showLength, type Context } from '../context';
import { setIndex, setLabel, length } from '../resolve';
import type { Project, ProjectAnalysisRules } from '../../types';

const session = S.str('Session ID from project_open or project_create.');
const setRef = (d = 'Set: number (1 = opening picture), ID or name.') => ({ type: ['integer', 'string'], description: d });
const memberSel = { description: 'Performers: labels ("S1"), ranges ("S1-S12"), section names, group names, "role:soloist", "all" (everyone except fixed front ensemble), "everyone"; a list, or {include, exclude}.' };
const ROLE_PREFIX = 'Role: ', FIXED_GROUP = 'Fixed: front ensemble', STRIDE_PREFIX = 'Stride profile: ';

function readText(ctx: Context, file: string) {
  const full = path.resolve(ctx.cwd, file);
  if (!fs.existsSync(full)) throw new ToolError(`No file at ${full}.`);
  return { full, text: fs.readFileSync(full, 'utf8') };
}
/** Roles and fixed members survive save/reopen as clearly named selection groups. */
function restoreMetadata(s: Session) {
  s.roles = {}; s.fixed = new Set(); s.strideProfile = undefined;
  for (const g of s.project.selectionGroups ?? []) {
    if (g.name.startsWith(ROLE_PREFIX)) for (const id of g.performerIds) s.roles[id] = g.name.slice(ROLE_PREFIX.length);
    if (g.name === FIXED_GROUP) g.performerIds.forEach(id => s.fixed.add(id));
    if (g.name.startsWith(STRIDE_PREFIX) && PROFILES[g.name.slice(STRIDE_PREFIX.length)]) s.strideProfile = g.name.slice(STRIDE_PREFIX.length);
  }
  if (!s.fixed.size) for (const sec of s.project.sections) if (sectionKind(sec) === 'pit') s.project.performers.filter(p => p.sectionId === sec.id).forEach(p => s.fixed.add(p.id));
}
function metadataGroups(project: Project, roles: Record<string, string>, fixed: Set<string>, stride?: string) {
  const plain = (project.selectionGroups ?? []).filter(g => !g.name.startsWith(ROLE_PREFIX) && g.name !== FIXED_GROUP && !g.name.startsWith(STRIDE_PREFIX));
  const byRole = new Map<string, string[]>();
  for (const [id, role] of Object.entries(roles)) if (project.performers.some(p => p.id === id)) byRole.set(role, [...(byRole.get(role) ?? []), id]);
  const groups = [...plain, ...[...byRole].map(([role, ids], i) => ({ id: `role-${i + 1}-${role.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}`, name: `${ROLE_PREFIX}${role}`.slice(0, 80), performerIds: ids })),
    ...(fixed.size ? [{ id: 'fixed-front-ensemble', name: FIXED_GROUP, performerIds: project.performers.filter(p => fixed.has(p.id)).map(p => p.id) }] : []),
    ...(stride ? [{ id: 'stride-profile', name: `${STRIDE_PREFIX}${stride}`, performerIds: [] }] : [])];
  if (groups.length > PROJECT_LIMITS.selectionGroups) throw new ToolError(`At most ${PROJECT_LIMITS.selectionGroups} selection groups (including roles) are allowed.`);
  return groups.length ? groups : undefined;
}

export function summary(s: Session, detail = false) {
  const p = s.project;
  return {
    session: s.id, title: p.title, ensemble: p.ensemble, schemaVersion: p.schemaVersion, path: s.path,
    field: isCustomSurface(p.field) ? { preset: p.field.preset, width: p.field.width, height: p.field.height, unit: p.field.unit } : { preset: p.field.preset },
    performers: p.performers.length, sections: p.sections.map(sec => ({ id: sec.id, name: sec.name, count: p.performers.filter(x => x.sectionId === sec.id).length, labels: `${p.performers.find(x => x.sectionId === sec.id)?.label ?? ''}…` })),
    ...showLength(p), music: s.music ? { source: s.music.source, counts: s.music.totalCounts, remainingCounts: Math.max(0, s.music.totalCounts - totalCounts(p)) } : undefined,
    setList: p.sets.map((_, i) => detail ? setFacts(p, i) : { number: i + 1, name: p.sets[i].name, arrivalCount: setStartCount(p, i), ...(i ? { counts: p.moves[i - 1].counts } : {}), ...(measureOf(p, setStartCount(p, i)) ? { measure: measureOf(p, setStartCount(p, i))!.measure } : {}) }),
    routes: (p.sharedRoutes ?? []).map(r => ({ id: r.id, name: r.name, closed: r.closed })),
    groups: (p.selectionGroups ?? []).map(g => `${g.name} (${g.performerIds.length})`),
    roles: Object.fromEntries(Object.entries(s.roles).map(([id, role]) => [p.performers.find(x => x.id === id)?.label ?? id, role])),
    fixed: s.fixed.size ? labels(p.performers.filter(x => s.fixed.has(x.id)), 20) : undefined,
    rules: p.analysisRules ?? 'default (1 yd minimum spacing, 1.25 yd/count maximum stride)',
    revision: s.revision, undo: s.history.length,
  };
}

function fieldOf(input: unknown): Surface {
  if (input === undefined || input === 'college') return { ...FOOTBALL_SURFACE };
  if (input === 'high-school') return { ...FOOTBALL_SURFACE, preset: 'high-school' };
  if (input === 'indoor') return { ...INDOOR_FLOOR };
  if (input && typeof input === 'object') {
    const f = input as Record<string, unknown>;
    const unit = (f.unit as 'yd' | 'ft' | 'm' | undefined) ?? 'ft', toYd = unit === 'ft' ? 1 / 3 : unit === 'm' ? 1 / .9144 : 1;
    return { preset: (f.preset as 'indoor' | 'custom') ?? 'custom', width: Number(f.width) * toYd, height: Number(f.height) * toYd, unit, referenceInterval: Number(f.referenceInterval ?? (unit === 'ft' ? 6 : unit === 'm' ? 2 : 2)) };
  }
  throw new ToolError('field must be "college", "high-school", "indoor" or {width, height, unit: "ft"|"m"|"yd", referenceInterval} in that unit.');
}

function castInto(project: Project, specs: SectionSpec[], s: Session) {
  const cast = buildCast(specs);
  project.sections = cast.sections; project.performers = cast.performers;
  s.fixed = new Set(cast.fixed);
  const positions = stagingPositions(project, s.fixed);
  s.staging = { ...positions };
  project.sets = [{ id: project.sets[0]?.id ?? 'set-001', name: project.sets[0]?.name ?? '1', notes: project.sets[0]?.notes ?? '', positions }];
  project.moves = [];
  return cast;
}

export const projectTools: Tool<Context>[] = [
  {
    name: 'project_create', title: 'Create a production',
    description: 'Starts a new production in a new session. Optionally creates the cast from a preset (see cast_presets in project_summary or the squidware://presets resource) or section specs, and sets the field. The cast lands in a staging block in Set 1 (fixed front ensemble on the front sideline). Returns the session ID and summary.',
    inputSchema: S.obj({ title: S.str('Show title.'), ensemble: S.str('Ensemble name.'), field: { description: '"college" (default), "high-school" (high school hashes), "indoor" (84×50 ft floor) or {width, height, unit, referenceInterval} for a custom floor.' },
      preset: S.enum(PRESETS.map(p => p.id), 'Cast preset.'), sections: S.arr(S.obj({ name: S.str(), count: S.int(), label: S.str('Label prefix, e.g. S for S1, S2…'), singular: S.str(), color: S.str('#rrggbb'), kind: S.enum(['brass', 'woodwind', 'battery', 'pit', 'guard', 'other']), fixed: S.bool('Stays put (front ensemble).'), names: S.arr(S.str()) }, ['name', 'count']), 'Custom sections (instead of a preset).'),
      tempo: S.num('Opening tempo, counts per minute.'), meter: S.str('Opening meter, e.g. 4/4.') }),
    run(args, ctx) {
      const preset = args.preset ? PRESETS.find(p => p.id === args.preset)! : undefined;
      const project = createBlankProject();
      project.id = `show-${Date.now().toString(36)}`;
      project.title = String(args.title ?? 'Untitled show').slice(0, 160);
      project.ensemble = String(args.ensemble ?? preset?.title.split(':')[0] ?? 'Ensemble').slice(0, 160);
      project.field = fieldOf(args.field ?? preset?.field);
      project.openingTiming = { tempo: Number(args.tempo ?? preset?.tempo ?? 120), transition: 'linear' };
      project.sets[0] = { id: 'set-001', name: '1', notes: '', positions: {} };
      const s = ctx.sessions.create(validateProject({ ...project, performers: [], sections: project.sections }));
      if (preset || args.sections) {
        const specs = (args.sections as SectionSpec[] | undefined) ?? preset!.sections;
        const draft = structuredClone(s.project);
        castInto(draft, specs, s);
        if (preset?.roles) for (const [lab, role] of Object.entries(preset.roles)) { const p = draft.performers.find(x => x.label === lab); if (p) s.roles[p.id] = role; }
        draft.selectionGroups = metadataGroups(draft, s.roles, s.fixed, s.strideProfile);
        if (args.meter) draft.meter = { ...(fromSections([{ meter: String(args.meter), measures: 1, tempo: 120 }]).meter) };
        s.project = validateProject(draft);
      }
      const surface = isCustomSurface(project.field) ? `a floor of ${Math.round(project.field.width * 3)} × ${Math.round(project.field.height * 3)} ft` : `a ${project.field.preset} field`;
      return { summary: `Created ${s.id}: “${s.project.title}” with ${s.project.performers.length} performers on ${surface}.`, data: summary(s) };
    },
  },
  {
    name: 'project_open', title: 'Open a .squid file',
    description: 'Opens a Squidware project (.squid, any supported schema version) into a new session. Returns the session ID and summary. Older files are migrated in memory; saving writes the least schema version the content needs.',
    inputSchema: S.obj({ path: S.str('Path to a .squid file (relative paths resolve from the server’s working directory).') }, ['path']),
    annotations: { readOnlyHint: true },
    run(args, ctx) {
      const { full, text } = readText(ctx, String(args.path));
      let project: Project;
      try { project = parseProject(text); } catch (e) { const err = structuredError(e); throw new ToolError(`Cannot open ${full}: ${err.path ? `${err.path} ` : ''}${err.message}`, { errors: [err] }); }
      const s = ctx.sessions.create(project, full);
      restoreMetadata(s);
      const raw = JSON.parse(text.replace(/^﻿/, '')) as { schemaVersion?: number };
      const warnings = raw.schemaVersion !== project.schemaVersion && raw.schemaVersion === 1 ? ['Migrated from schema version 1.'] : [];
      return { summary: `Opened ${path.basename(full)} as ${s.id}: ${project.performers.length} performers, ${project.sets.length} sets, ${totalCounts(project)} counts.`, data: { ...summary(s), fileSchemaVersion: raw.schemaVersion, warnings } };
    },
  },
  {
    name: 'project_validate', title: 'Validate',
    description: 'Runs the codec’s full validation on the session (or a file) and returns structured errors {path, message}. A valid session returns no errors.',
    inputSchema: S.obj({ session: S.str('Session to validate.'), path: S.str('Or a .squid file to validate.') }),
    annotations: { readOnlyHint: true },
    run(args, ctx) {
      let input: unknown;
      if (args.path) { const { text } = readText(ctx, String(args.path)); try { input = JSON.parse(text.replace(/^﻿/, '')); } catch { return { summary: 'Not valid JSON.', data: { valid: false, errors: [{ path: '', message: 'This is not valid JSON.' }] } }; } }
      else input = sessionOf(ctx, args).project;
      const errors = locateErrors(input);
      return { summary: errors.length ? `${errors.length} problem(s): ${errors.map(e => `${e.path || '(project)'} ${e.message}`).slice(0, 3).join('; ')}` : 'Valid.', data: { valid: !errors.length, errors } };
    },
  },
  {
    name: 'project_save', title: 'Save',
    description: 'Writes the session as canonical .squid JSON using the least schema version its content requires (raise it with minVersion). Refuses to replace an existing file unless overwrite is true.',
    inputSchema: S.obj({ session, path: S.str('Destination .squid path; defaults to the file the session was opened from.'), overwrite: S.bool('Replace an existing file.'), minVersion: S.int('Lowest schema version to write.', { minimum: 2, maximum: 20 }) }, ['session']),
    annotations: { destructiveHint: true },
    run(args, ctx) {
      const s = sessionOf(ctx, args), target = args.path ? path.resolve(ctx.cwd, String(args.path)) : s.path;
      if (!target) throw new ToolError('Give a path to save a new production.');
      if (fs.existsSync(target) && !args.overwrite) throw new ToolError(`${target} exists. Pass overwrite: true to replace it.`);
      let text = serializeProject(s.project);
      const written = (JSON.parse(text) as { schemaVersion: number }).schemaVersion, min = Number(args.minVersion ?? 0);
      if (min > written) {
        if ((min === 3 && !s.project.tempoMap) || (min === 4 && !s.project.audioAnchors?.length)) throw new ToolError(`Schema version ${min} requires ${min === 3 ? 'a tempo map' : 'recording anchors'}.`);
        const data = JSON.parse(text); data.schemaVersion = min; text = `${JSON.stringify(data)}\n`; parseProject(text);
      }
      fs.mkdirSync(path.dirname(target), { recursive: true });
      const temp = `${target}.tmp-${process.pid}`;
      fs.writeFileSync(temp, text); fs.renameSync(temp, target);
      s.path = target;
      return { summary: `Saved ${path.basename(target)} (schema ${Math.max(min, written)}, ${(text.length / 1024).toFixed(0)} KiB).`, data: { path: target, schemaVersion: Math.max(min, written), bytes: Buffer.byteLength(text) } };
    },
  },
  {
    name: 'project_summary', title: 'Summary',
    description: 'The production at a glance: cast by section, every set with arrival count, counts, measure and tempo (detail: true adds notes, forms, group movement and paths), routes, groups, roles and analysis rules.',
    inputSchema: S.obj({ session, detail: S.bool('Include notes, live formations and motion per set.') }, ['session']),
    annotations: { readOnlyHint: true },
    run(args, ctx) { const s = sessionOf(ctx, args); const d = summary(s, !!args.detail); return { summary: `“${s.project.title}”: ${d.performers} performers, ${d.sets} sets, ${d.counts} counts (${d.seconds} s).`, data: d }; },
  },
  {
    name: 'session_close', title: 'Close a session', description: 'Discards a session (unsaved edits are lost).',
    inputSchema: S.obj({ session }, ['session']), annotations: { destructiveHint: true },
    run(args, ctx) { sessionOf(ctx, args); ctx.sessions.close(String(args.session)); return { summary: `Closed ${args.session}.` }; },
  },
  {
    name: 'session_list', title: 'List sessions', description: 'Open sessions with titles, paths and revision counts.',
    inputSchema: S.obj({}), annotations: { readOnlyHint: true },
    run(_args, ctx) { const list = ctx.sessions.list().map(s => ({ session: s.id, title: s.project.title, path: s.path, revision: s.revision, sets: s.project.sets.length })); return { summary: `${list.length} session(s).`, data: { sessions: list } }; },
  },
  {
    name: 'cast_create', title: 'Create the cast',
    description: `Replaces the cast with a preset or custom sections, labels them (prefix + number, unique, ≤32 characters) and stages everyone in Set 1 (marching members in a block at 2-step intervals; fixed sections such as the front ensemble on the front sideline). Only allowed while the show has one set. Presets: ${PRESETS.map(p => `${p.id} — ${p.title}`).join('; ')}.`,
    inputSchema: S.obj({ session, preset: S.enum(PRESETS.map(p => p.id)), sections: S.arr(S.obj({ name: S.str(), count: S.int(), label: S.str(), singular: S.str(), color: S.str(), kind: S.enum(['brass', 'woodwind', 'battery', 'pit', 'guard', 'other']), fixed: S.bool(), names: S.arr(S.str()) }, ['name', 'count'])) }, ['session']),
    run(args, ctx) {
      const s = sessionOf(ctx, args);
      if (s.project.sets.length > 1) throw new ToolError('cast_create replaces the whole cast and only runs while the show has one set. Use project_patch to edit performers in a written show.');
      const preset = args.preset ? PRESETS.find(p => p.id === args.preset) : undefined;
      if (!preset && !args.sections) throw new ToolError('Give a preset or sections.');
      const specs = (args.sections as SectionSpec[] | undefined) ?? preset!.sections;
      const { project } = edit(s, 'Create cast', draft => {
        castInto(draft, specs, s);
        s.roles = {};
        if (preset?.roles) for (const [lab, role] of Object.entries(preset.roles)) { const p = draft.performers.find(x => x.label === lab); if (p) s.roles[p.id] = role; }
        draft.selectionGroups = metadataGroups(draft, s.roles, s.fixed, s.strideProfile);
      });
      return { summary: `Cast: ${project.performers.length} performers in ${project.sections.length} sections.`, data: { sections: project.sections.map(sec => ({ name: sec.name, count: project.performers.filter(p => p.sectionId === sec.id).length, labels: labels(project.performers.filter(p => p.sectionId === sec.id), 4) })), fixed: labels(project.performers.filter(p => s.fixed.has(p.id)), 20), roles: Object.fromEntries(Object.entries(s.roles).map(([id, r]) => [project.performers.find(p => p.id === id)!.label, r])) } };
    },
  },
  {
    name: 'cast_roles', title: 'Assign roles',
    description: 'Tags performers with roles (soloist, rifle-feature, tuba-captain…) used by role:<name> selectors, form_place role slots and drill_lint (soloists hidden behind forms). Also marks performers fixed (true) or free (false) via fixed. Roles persist in the file as “Role: …” selection groups.',
    inputSchema: S.obj({ session, roles: { type: 'object', description: 'Map of performer selector → role name ("" removes the role).', additionalProperties: { type: 'string' } }, fixed: { type: 'object', description: 'Map of performer selector → true (stays put, like a front ensemble) or false.', additionalProperties: { type: 'boolean' } } }, ['session']),
    run(args, ctx) {
      const s = sessionOf(ctx, args), changed: string[] = [];
      const roles = { ...s.roles }, fixed = new Set(s.fixed);
      for (const [sel, role] of Object.entries((args.roles ?? {}) as Record<string, string>)) for (const p of members(s, sel)) { if (role) roles[p.id] = role.slice(0, 40); else delete roles[p.id]; changed.push(`${p.label}=${role || '—'}`); }
      for (const [sel, on] of Object.entries((args.fixed ?? {}) as Record<string, boolean>)) for (const p of members(s, sel)) { if (on) fixed.add(p.id); else fixed.delete(p.id); changed.push(`${p.label} ${on ? 'fixed' : 'free'}`); }
      edit(s, 'Assign roles', draft => { draft.selectionGroups = metadataGroups(draft, roles, fixed, s.strideProfile); });
      s.roles = roles; s.fixed = fixed;
      return { summary: `Updated ${changed.length} role/fixed tag(s).`, data: { changed } };
    },
  },
  {
    name: 'groups_set', title: 'Selection groups',
    description: 'Creates or replaces named selection groups (usable as selectors everywhere, and saved in the file), e.g. {"Wing 1": "S1-S6, M1-M4"}.',
    inputSchema: S.obj({ session, groups: { type: ['array', 'object'], description: 'A map {"Wing 1": "S1-S6, M1-M4"} or a list [{name, members}].' }, replace: S.bool('Drop existing groups not listed (role and fixed groups are kept).') }, ['session', 'groups']),
    run(args, ctx) {
      const s = sessionOf(ctx, args), raw = args.groups;
      const list: { name: string; members: unknown }[] = Array.isArray(raw) ? raw as { name: string; members: unknown }[] : Object.entries(raw as Record<string, unknown>).map(([name, members]) => ({ name, members }));
      list.forEach((g, i) => { if (typeof g?.name !== 'string' || !g.name.trim() || g.members === undefined) throw new ToolError(`groups[${i}] needs a name and members.`); });
      const { project } = edit(s, 'Set selection groups', draft => {
        const keep = (draft.selectionGroups ?? []).filter(g => !args.replace || g.name.startsWith(ROLE_PREFIX) || g.name === FIXED_GROUP || g.name.startsWith(STRIDE_PREFIX)).filter(g => !list.some(n => n.name.toLowerCase() === g.name.toLowerCase()));
        const added = list.map((g, i) => ({ id: `group-${Date.now().toString(36)}-${i}`, name: g.name.trim().slice(0, 80), performerIds: members(s, g.members, `groups[${i}].members`).map(p => p.id) }));
        draft.selectionGroups = [...keep, ...added];
      });
      return { summary: `${project.selectionGroups?.length ?? 0} selection group(s).`, data: { groups: project.selectionGroups?.map(g => ({ name: g.name, members: g.performerIds.length })) } };
    },
  },
  {
    name: 'cast_list', title: 'List performers', description: 'Performers (label, name, section, role, fixed) for a selector, with their dot in a set.',
    inputSchema: S.obj({ session, members: memberSel, set: setRef('Set for positions (default: 1).') }, ['session']), annotations: { readOnlyHint: true },
    run(args, ctx) {
      const s = sessionOf(ctx, args), people = args.members === undefined ? s.project.performers : members(s, args.members), i = args.set === undefined ? 0 : setIndex(s.project, args.set);
      const sec = new Map(s.project.sections.map(x => [x.id, x.name]));
      return { summary: `${people.length} performer(s).`, data: { performers: people.map(p => ({ label: p.label, id: p.id, name: p.name, section: sec.get(p.sectionId), ...(s.roles[p.id] ? { role: s.roles[p.id] } : {}), ...(s.fixed.has(p.id) ? { fixed: true } : {}), at: (() => { const q = s.project.sets[i].positions[p.id]; return { x: Math.round(q.x * 1000) / 1000, y: Math.round(q.y * 1000) / 1000 }; })() })) } };
    },
  },
  {
    name: 'set_add', title: 'Add a set',
    description: 'Adds a set after the last set (or after `after`). The new set holds the previous picture (or copies `copyFrom`); then shape it with form_place, move_transform or group_motion. Give the incoming move’s length as counts, or arriveAt a music position ({measure, beat}, {mark: "B"}, or {count}). With imported music, the move’s tempo follows the music.',
    inputSchema: S.obj({ session, counts: S.int('Counts in the incoming move.', { minimum: 1, maximum: 1024 }), arriveAt: S.obj({ count: S.num(), measure: S.int('Measure number; with mark, the measure counted inside that mark (1 = its first bar).'), beat: S.num(), mark: S.str('Rehearsal mark label (or its start, e.g. "B").') }, [], 'Arrival position in the music instead of counts.'),
      name: S.str('Set name (defaults to its number).'), notes: S.str('Design notes for the staff (shown on charts).'), after: setRef('Insert after this set. With arriveAt (or split: true and counts) inside the following move, the move is split: the new set holds the picture at that count and later sets keep their arrival; otherwise later sets shift.'), split: S.bool('With after and counts: split the following move instead of shifting later sets.'), copyFrom: setRef('Start from this set’s picture instead of holding the previous one.'), tempo: S.num('Tempo of the incoming move (counts/min) when no music is imported.'), transition: S.enum(['linear', 'ease'], 'Easing of straight travel (default linear).') }, ['session']),
    run(args, ctx) {
      const s = sessionOf(ctx, args), p = s.project;
      const after = args.after === undefined ? p.sets.length - 1 : setIndex(p, args.after, 'after');
      const start = setStartCount(p, after);
      let counts = args.counts as number | undefined;
      if (args.arriveAt && counts !== undefined) throw new ToolError('Give counts or arriveAt, not both.');
      if (args.arriveAt) {
        const a = args.arriveAt as { count?: number; measure?: number; beat?: number; mark?: string };
        if (a.count !== undefined && (a.mark !== undefined || a.measure !== undefined)) throw new ToolError('arriveAt takes count, or a measure (with beat), or a mark (with an optional measure inside it), not count with the others.');
        let target: number;
        if (a.count !== undefined) target = a.count;
        else if (a.mark !== undefined && a.measure !== undefined) {
          // A measure counted inside a rehearsal mark: {mark: "B", measure: 5} is the fifth bar of B.
          if (!s.music) throw new ToolError('Measures inside a mark need imported music (timing_import).');
          const marks = s.music.marks, hit = marks.find(m => m.label.toLowerCase() === a.mark!.toLowerCase()) ?? marks.find(m => m.label.toLowerCase().startsWith(a.mark!.toLowerCase()));
          if (!hit) throw new ToolError(`No rehearsal mark “${a.mark}”. Marks: ${marks.map(m => m.label).slice(0, 30).join(', ')}.`);
          target = measureCount(s.music, musicPosition(s.music, hit.count).measure + a.measure - 1, a.beat ?? 1);
        } else if (a.mark !== undefined) {
          const marks = s.music?.marks ?? p.score?.marks ?? [];
          const hit = marks.find(m => m.label.toLowerCase() === a.mark!.toLowerCase()) ?? marks.find(m => m.label.toLowerCase().startsWith(a.mark!.toLowerCase()) && m.count > start) ?? marks.find(m => m.label.toLowerCase().includes(a.mark!.toLowerCase()) && m.count > start);
          if (!hit) throw new ToolError(`No rehearsal mark “${a.mark}” after count ${start}. Marks: ${marks.map(m => `${m.label}@${m.count}`).slice(0, 30).join(', ')}.`);
          target = hit.count;
        } else if (a.measure !== undefined) target = s.music ? measureCount(s.music, a.measure, a.beat ?? 1) : (() => { try { return countForScore(compileScore({ ...p, moves: [...p.moves, { counts: 100000 }] } as unknown as Project), a.measure!, a.beat ?? 1); } catch (e) { throw new ToolError((e as Error).message); } })();
        else throw new ToolError('arriveAt needs count, measure or mark.');
        counts = target - start;
        if (!(counts >= 1)) throw new ToolError(`That arrival (count ${target}) is not after Set ${after + 1}’s arrival at count ${start}.`);
      }
      if (!counts || !Number.isInteger(counts)) throw new ToolError('Give counts (a whole number) or arriveAt.');
      if (p.sets.length >= PROJECT_LIMITS.sets) throw new ToolError(`A production holds at most ${PROJECT_LIMITS.sets} sets.`);
      // A set inserted inside an existing move splits it: the sets after it keep their arrival, and the new set holds the
      // picture as it stands at that count of the move (the halfway picture to reshape).
      const following = p.moves[after];
      if (args.after !== undefined && following && (args.arriveAt || args.split) && counts < following.counts) {
        const at = counts, rest = following.counts - at, mid = Object.fromEntries(p.performers.map(x => [x.id, sampleMovement(p.sets[after].positions[x.id], p.sets[after + 1].positions[x.id], following.paths[x.id], at, following.counts, following.transition)]));
        const dropped = Object.keys(following.paths).length + (following.groupMotions?.length ?? 0);
        let newIndex = 0;
        // Facings and props as they stand at that count, as the app's own split does; the props' remaining travel moves on.
        const facings = sampleProject(p, setStartCount(p, after) + at).facings;
        let retimed: string[] = [];
        const { project } = edit(s, `Split the move into Set ${after + 2} at count ${at}`, draft => {
          // Cues keep their counts in the show: those before the cut go to the new set's move.
          const taken = takeCues(draft, after + 1, after + 1);
          const from = draft.sets[after], to = draft.sets[after + 1], staging = from.staging && to.staging ? splitStaging(from, to, at / following.counts) : undefined;
          const id = uniqueSetId(draft), set = { id, name: String(args.name ?? ''), notes: String(args.notes ?? ''), positions: mid, ...(facings ? { facings } : {}), ...(staging ? { staging: staging.middle } : {}) };
          newIndex = after + 1;
          draft.sets.splice(newIndex, 0, set);
          if (staging) draft.sets[newIndex + 1] = { ...draft.sets[newIndex + 1], staging: staging.arrival };
          const old = draft.moves[after];
          draft.moves.splice(after, 1, { id: `move-${id}`, fromSetId: draft.sets[after].id, toSetId: id, counts: at, tempo: old.tempo, transition: old.transition, paths: {} }, { ...old, fromSetId: id, counts: rest, paths: {}, groupMotions: undefined });
          delete draft.moves[after + 1].groupMotions;
          if (!set.name) set.name = String(newIndex + 1);
          renumber(draft);
          retimed = putCues(draft, newIndex, newIndex + 1, taken);
        });
        return { summary: `Added ${setLabel(project, newIndex)} inside the move: it arrives at count ${setStartCount(project, newIndex)} with the picture as it stood then, and ${setLabel(project, newIndex + 1)} keeps its arrival (${rest} counts later).${retimed.length ? ` ${retimed.length} cue(s) crossed the cut and moved whole into one move: ${retimed.slice(0, 3).join('; ')}${retimed.length > 3 ? '…' : ''}.` : ''}${dropped ? ` The move's ${dropped} path(s) and group movement were drawn for the whole move and were cleared: both halves travel straight.` : ''}`, data: { set: setFacts(project, newIndex), split: { counts: at, rest }, ...(retimed.length ? { cuesMoved: retimed } : {}) } };
      }
      const source = args.copyFrom === undefined ? after : setIndex(p, args.copyFrom, 'copyFrom');
      let newIndex = 0;
      const { project } = edit(s, `Add set after ${after + 1}`, draft => {
        const id = uniqueSetId(draft), positions = structuredClone(draft.sets[source].positions);
        const from = draft.sets[source];
        const set = { id, name: String(args.name ?? ''), notes: String(args.notes ?? ''), positions, ...(from.liveFormations ? { liveFormations: structuredClone(from.liveFormations) } : {}), ...(from.facings ? { facings: { ...from.facings } } : {}), ...(from.staging ? { staging: copyStaging(from) } : {}) };
        newIndex = after + 1;
        draft.sets.splice(newIndex, 0, set);
        const move = { id: `move-${id}`, fromSetId: draft.sets[after].id, toSetId: id, counts: counts!, tempo: Number(args.tempo ?? draft.moves[after - 1]?.tempo ?? draft.openingTiming.tempo), transition: (args.transition as 'linear' | 'ease') ?? 'linear', paths: {} };
        if (newIndex < draft.sets.length - 1) {
          const next = draft.moves[after];
          next.fromSetId = id;
          if (args.copyFrom === undefined) { /* the next move keeps its paths: they still start from the same picture */ } else { next.paths = {}; delete next.groupMotions; }
        }
        draft.moves.splice(after, 0, move);
        if (!set.name) set.name = String(newIndex + 1);
        renumber(draft);
      });
      return { summary: `Added ${setLabel(project, newIndex)}: ${counts} counts, arriving at count ${setStartCount(project, newIndex)}${measureOf(project, setStartCount(project, newIndex)) ? ` (m${measureOf(project, setStartCount(project, newIndex))!.measure} beat ${measureOf(project, setStartCount(project, newIndex))!.beat})` : ''}.`, data: { set: setFacts(project, newIndex), musicRemaining: s.music ? s.music.totalCounts - totalCounts(project) : undefined } };
    },
  },
  {
    name: 'set_update', title: 'Edit a set',
    description: 'Renames a set, edits its notes, or changes its incoming move: counts (paths and group movement rescale with it), tempo or easing.',
    inputSchema: S.obj({ session, set: setRef(), name: S.str(), notes: S.str(), counts: S.int('New length of the incoming move.', { minimum: 1, maximum: 1024 }), tempo: S.num(), transition: S.enum(['linear', 'ease']) }, ['session', 'set']),
    run(args, ctx) {
      const s = sessionOf(ctx, args), i = setIndex(s.project, args.set);
      let kept = 0, replaced: [number, number] | undefined;
      const { project } = edit(s, `Edit ${setLabel(s.project, i)}`, draft => {
        const set = draft.sets[i];
        if (args.name !== undefined) set.name = String(args.name);
        // Notes replace the set's text but keep its visual score, unless the text brings its own score block.
        if (args.notes !== undefined) { const next = withPlainNotes(set.notes, String(args.notes)); set.notes = next.notes; kept = next.kept; replaced = next.replaced; }
        if (args.counts !== undefined || args.tempo !== undefined || args.transition !== undefined) {
          if (i === 0) { if (args.tempo !== undefined) draft.openingTiming.tempo = Number(args.tempo); if (args.counts !== undefined) throw new ToolError('Set 1 is the opening picture and has no incoming counts.'); return; }
          const move = draft.moves[i - 1];
          if (args.counts !== undefined && args.counts !== move.counts) {
            const ratio = Number(args.counts) / move.counts;
            for (const p of Object.values(move.paths)) for (const seg of p.segments) { seg.startCount *= ratio; seg.endCount *= ratio; }
            move.groupMotions = rescaleGroupMotions(move.groupMotions, move.counts, Number(args.counts));
            if (!move.groupMotions) delete move.groupMotions;
            move.counts = Number(args.counts);
          }
          if (args.tempo !== undefined) move.tempo = Number(args.tempo);
          if (args.transition !== undefined) move.transition = args.transition as 'linear' | 'ease';
        }
      });
      return { summary: `Updated ${setLabel(project, i)}.${kept ? ` Its visual score (${kept} cue line(s)) was kept; to edit cues use visual_cue, or include a "Visual score:" block in notes.` : ''}${replaced ? ` The notes bring their own visual score: ${replaced[0]} cue line(s) replaced by ${replaced[1]} (lines start with "•"; others are not read as cues).` : ''}`, data: { set: setFacts(project, i) } };
    },
  },
  {
    name: 'set_delete', title: 'Delete a set',
    description: 'Deletes a set. Its incoming and outgoing moves merge into one straight move of their combined counts (paths and group movement on them are dropped).',
    inputSchema: S.obj({ session, set: setRef() }, ['session', 'set']), annotations: { destructiveHint: true },
    run(args, ctx) {
      const s = sessionOf(ctx, args), i = setIndex(s.project, args.set);
      if (s.project.sets.length === 1) throw new ToolError('A production needs at least one set.');
      const name = setLabel(s.project, i);
      const { project } = edit(s, `Delete ${name}`, draft => {
        if (i === 0) { draft.sets.splice(0, 1); draft.moves.splice(0, 1); }
        else if (i === draft.sets.length - 1) { draft.sets.splice(i, 1); draft.moves.splice(i - 1, 1); }
        else {
          const into = draft.moves[i - 1], out = draft.moves[i];
          draft.moves.splice(i - 1, 2, { ...into, toSetId: out.toSetId, counts: into.counts + out.counts, paths: {}, groupMotions: undefined, marchingDirections: undefined });
          draft.sets.splice(i, 1);
          const merged = draft.moves[i - 1]; delete merged.groupMotions; delete merged.marchingDirections;
        }
        renumber(draft);
      });
      return { summary: `Deleted ${name}; ${project.sets.length} sets remain.`, data: showLength(project) };
    },
  },
  {
    name: 'timing_import', title: 'Import music timing',
    description: 'Builds the show’s musical skeleton: tempo regions with ramps, fermatas/pauses, meter changes and rehearsal marks (plus exact recording times when the source has them). Sources: {kind:"sections", sections:[{label, measures, meter:"4/4" (odd meters state their grouping: "7/8:3+2+2" or "7/8 (2+2+3)"; the default 7/8 is 2+2+3), tempo, endTempo?, tempoUnit?, fermata?, movement?} | {pause: seconds}]}, {kind:"squidwriter", path|data}, {kind:"musicxml", path|data}, {kind:"midi", path}, {kind:"beats", beats:[seconds…], meter}. The music stays in the session and is applied as sets are added (timing only covers counts already written). skeleton: "marks" adds one held set per rehearsal mark. Counts are the meter’s denominator beats (6/8 counts eighth notes).',
    inputSchema: S.obj({ session, source: S.obj({ kind: S.enum(['sections', 'squidwriter', 'musicxml', 'midi', 'beats']), path: S.str(), data: S.any('Inline source (JSON object for squidwriter, text for musicxml).'), sections: S.arr(S.any()), beats: S.arr(S.num()), meter: S.str(), firstDownbeat: S.int(), pickupCounts: S.int(), firstMeasure: S.int(), fermataSeconds: S.num() }, ['kind']),
      skeleton: S.enum(['none', 'marks'], 'Create held sets at every rehearsal mark (default none).') }, ['session', 'source']),
    run(args, ctx) {
      const s = sessionOf(ctx, args), src = args.source as Record<string, unknown>;
      const fileText = () => src.path ? readText(ctx, String(src.path)).text : typeof src.data === 'string' ? src.data : JSON.stringify(src.data);
      let music;
      switch (src.kind) {
        case 'sections': music = fromSections((src.sections ?? []) as never[], { pickupCounts: src.pickupCounts as number | undefined, firstMeasure: src.firstMeasure as number | undefined }); break;
        case 'squidwriter': music = fromSquidwriter(src.data && typeof src.data === 'object' ? src.data : JSON.parse(fileText())); break;
        case 'musicxml': music = fromMusicXml(fileText(), { fermataSeconds: src.fermataSeconds as number | undefined }); break;
        case 'midi': { if (!src.path) throw new ToolError('MIDI import needs path.'); music = fromMidi(new Uint8Array(fs.readFileSync(path.resolve(ctx.cwd, String(src.path))))); break; }
        case 'beats': music = fromBeats((src.beats ?? []) as number[], { meter: src.meter as string | undefined, firstDownbeat: src.firstDownbeat as number | undefined }); break;
        default: throw new ToolError('Unknown source kind.');
      }
      const previous = s.music;
      s.music = music;
      try {
        edit(s, 'Import music timing', draft => {
          if (args.skeleton === 'marks') {
            let at = setStartCount(draft, draft.sets.length - 1);
            for (const mark of music.marks.filter(m => m.count > at)) {
              if (draft.sets.length >= PROJECT_LIMITS.sets) break;
              const id = uniqueSetId(draft), last = draft.sets.at(-1)!;
              draft.sets.push({ id, name: mark.label.slice(0, 160), notes: '', positions: structuredClone(last.positions) });
              draft.moves.push({ id: `move-${id}`, fromSetId: last.id, toSetId: id, counts: mark.count - at, tempo: 120, transition: 'linear', paths: {} });
              at = mark.count;
            }
          }
        });
      } catch (e) { s.music = previous; throw e; }
      const seconds = music.times?.at(-1) ?? nominalSeconds(music)(music.totalCounts);
      const lastMeasure = musicPosition(music, Math.max(0, music.totalCounts - 1)).measure;
      return { summary: `Music: ${music.totalCounts} counts, m${music.firstMeasure}–${lastMeasure}, ${Math.round(seconds * 10) / 10} s, ${music.tempo.length} tempo region(s), ${music.holds.length} hold(s), ${music.meters.length} meter change(s), ${music.marks.length} mark(s).`, data: { counts: music.totalCounts, seconds: Math.round(seconds * 1000) / 1000, measures: [music.firstMeasure, lastMeasure], meter: meterLabel(music.meter), tempoRegions: music.tempo.length, holds: music.holds, meterChanges: music.meters.map(m => ({ count: m.count, meter: meterLabel(m.meter) })), marks: music.marks, movements: music.movements, exactTimes: !!music.times, sets: s.project.sets.length, drillCounts: totalCounts(s.project) } };
    },
  },
  {
    name: 'music_cues', title: 'Music cues',
    description: 'Musical events for planning set boundaries: movements, rehearsal marks, meter and tempo changes, ramps and fermatas, each with count, measure, beat and seconds. Filter by count range.',
    inputSchema: S.obj({ session, from: S.num('First count.'), to: S.num('Last count.') }, ['session']), annotations: { readOnlyHint: true },
    run(args, ctx) {
      const s = sessionOf(ctx, args);
      if (!s.music) throw new ToolError('No music imported in this session. Use timing_import first.');
      const cues = musicCues(s.music).filter(c => (args.from === undefined || c.count >= Number(args.from)) && (args.to === undefined || c.count <= Number(args.to)));
      return { summary: `${cues.length} cue(s); drill covers ${totalCounts(s.project)} of ${s.music.totalCounts} counts.`, data: { cues: cues.map(({ drillCounts: _d, ...c }) => c), drillCounts: totalCounts(s.project), musicCounts: s.music.totalCounts } };
    },
  },
  {
    name: 'count_info', title: 'Count ↔ measure ↔ seconds',
    description: 'Converts between show count, measure/beat and seconds, and says which set/move the moment falls in. Give one of count, {measure, beat}, seconds, or set (its arrival).',
    inputSchema: S.obj({ session, count: S.num(), measure: S.int(), beat: S.num(), seconds: S.num(), set: setRef() }, ['session']), annotations: { readOnlyHint: true },
    run(args, ctx) {
      const s = sessionOf(ctx, args), p = s.project, total = totalCounts(p);
      let count: number;
      if (args.count !== undefined) count = Number(args.count);
      else if (args.set !== undefined) count = setStartCount(p, setIndex(p, args.set));
      else if (args.measure !== undefined) count = s.music ? measureCount(s.music, Number(args.measure), Number(args.beat ?? 1)) : countForScore(compileScore(p), Number(args.measure), Number(args.beat ?? 1));
      else if (args.seconds !== undefined) count = secondsToCount(p, Number(args.seconds));
      else throw new ToolError('Give count, measure, seconds or set.');
      const inDrill = count <= total;
      const where = inDrill ? sampleProject(p, count) : undefined;
      const pos = s.music ? musicPosition(s.music, count) : measureOf(p, Math.min(count, total));
      const secs = inDrill ? countToSeconds(p, count) : s.music ? (musicSeconds(s.music, count) ?? nominalSeconds(s.music)(count)) : undefined;
      return { summary: `Count ${Math.round(count * 1000) / 1000}${pos ? ` = m${pos.measure} beat ${pos.beat}` : ''}${secs !== undefined ? ` = ${Math.round(secs * 1000) / 1000} s` : ''}${where ? `, ${where.setIndex === 0 ? 'Set 1' : `move into Set ${where.setIndex + 1}, count ${Math.round(where.localCount * 1000) / 1000} of ${p.moves[where.setIndex - 1].counts}`}` : ' (beyond the written drill)'}.`,
        data: { count, ...(pos ? { measure: pos.measure, beat: pos.beat, ...(pos.mark ? { rehearsal: pos.mark } : {}) } : {}), seconds: secs, tempo: inDrill ? tempoAt(p, count) : s.music ? musicTempo(s.music, count) : undefined, ...(where ? { set: where.setIndex + 1, localCount: where.localCount, ...(where.setIndex ? { moveCounts: p.moves[where.setIndex - 1].counts } : {}) } : { beyondDrill: true }) } };
    },
  },
  {
    name: 'anchors_fit', title: 'Fit recording anchors',
    description: 'Adds recording anchors only where the tempo map misses a set arrival by more than tolerance seconds (plus any extraCounts such as movement downbeats and big hits), using the imported music’s exact times or times you give. Reports the worst drift before and after.',
    inputSchema: S.obj({ session, tolerance: S.num('Seconds (default 0.001).'), times: S.arr(S.obj({ count: S.num(), seconds: S.num() }, ['count', 'seconds']), 'Recording times for counts (instead of the imported times).'), extraCounts: S.arr(S.int(), 'Counts that always get an anchor.') }, ['session']),
    run(args, ctx) {
      const s = sessionOf(ctx, args), tolerance = Number(args.tolerance ?? .001);
      const given = args.times as { count: number; seconds: number }[] | undefined;
      const lookup = given ? (c: number) => given.find(t => t.count === c)?.seconds : s.music?.times ? (c: number) => musicSeconds(s.music!, c) : undefined;
      if (!lookup) throw new ToolError('No recording times: import a source with exact times (Squidwriter, beats) or pass times.');
      const fit = fitAnchors(s.project, s.music ?? fromSections([{ measures: 1, tempo: 120 }]), lookup, tolerance, (args.extraCounts ?? []) as number[]);
      if (s.music) s.music.anchors = fit.anchors;
      const { project } = edit(s, 'Fit recording anchors', draft => { if (!s.music) { if (fit.anchors.length) draft.audioAnchors = fit.anchors; else delete draft.audioAnchors; } });
      let worstAfter = 0;
      project.sets.forEach((_, i) => { const c = setStartCount(project, i), want = lookup(c); if (c > 0 && want !== undefined) worstAfter = Math.max(worstAfter, Math.abs(countToSeconds(project, c) - want)); });
      return { summary: `${fit.anchors.length} anchor(s); worst set-arrival drift ${(fit.worstBefore * 1000).toFixed(2)} ms → ${(worstAfter * 1000).toFixed(2)} ms.`, data: { anchors: fit.anchors, worstBeforeMs: fit.worstBefore * 1000, worstAfterMs: worstAfter * 1000 } };
    },
  },
  {
    name: 'rules_set', title: 'Analysis rules',
    description: 'Sets the production’s spacing and stride rules (saved in the file): defaults {minimumSpacing yd, maximumStride yd/count}, per-section overrides and per-direction (forward/backward/sideways) overrides. Lengths accept "2 steps" or yards; stride accepts "6 to 5" (steps per 5 yards) or yd/count.',
    inputSchema: S.obj({ session, defaults: S.obj({ minimumSpacing: { type: ['number', 'string'] }, maximumStride: { type: ['number', 'string'] } }), directions: { type: 'object', additionalProperties: true }, sections: S.arr(S.obj({ section: S.str(), minimumSpacing: { type: ['number', 'string'] }, maximumStride: { type: ['number', 'string'] }, directions: { type: 'object', additionalProperties: true } }, ['section'])), clear: S.bool('Return to default rules.'), profile: S.enum(['dci-world-class', 'high-school', 'college-band', 'indoor'], 'Seed per-section stride rules (forward, backward, sideways) and guard spacing from a drill_lint profile at the show’s median tempo, so analysis and lint agree.') }, ['session']),
    run(args, ctx) {
      const s = sessionOf(ctx, args);
      const stride = (v: unknown) => { if (v === undefined) return undefined; if (typeof v === 'number') return v; const m = /^\s*(\d+(?:\.\d+)?)\s*(?:-|\s)?\s*to\s*(?:-|\s)?\s*5\s*$/i.exec(String(v)); if (m) return 5 / Number(m[1]); return length(String(v), 'yards', 'maximumStride'); };
      const spacing = (v: unknown) => v === undefined ? undefined : length(v as string | number, 'yards', 'minimumSpacing');
      const pick = (o: Record<string, unknown> | undefined) => o ? Object.fromEntries(Object.entries({ minimumSpacing: spacing(o.minimumSpacing), maximumStride: stride(o.maximumStride) }).filter(([, v]) => v !== undefined)) : undefined;
      const dirs = (o: unknown) => o ? Object.fromEntries(Object.entries(o as Record<string, Record<string, unknown>>).map(([k, v]) => [k, pick(v)])) : undefined;
      let seeded = '';
      const strideName = args.profile ? String(args.profile) : undefined;
      const { project } = edit(s, 'Set analysis rules', draft => {
        // An explicit profile is judged move by move; explicit rules or clear replace it.
        draft.selectionGroups = metadataGroups(draft, s.roles, s.fixed, strideName);
        if (args.clear) { delete draft.analysisRules; return; }
        const base = draft.analysisRules ?? { defaults: { minimumSpacing: 1, maximumStride: 1.25 } };
        if (args.profile) {
          const prof = PROFILES[String(args.profile)];
          if (!prof) throw new ToolError(`Unknown profile ${String(args.profile)}.`);
          // The count-weighted median tempo of the drill so far (or the opening tempo).
          const tempos = draft.moves.flatMap((m, i) => Array.from({ length: m.counts }, (_, k) => tempoAt(draft, setStartCount(draft, i) + k + .5))).sort((a, b) => a - b);
          const tempo = tempos.length ? tempos[Math.floor(tempos.length / 2)] : draft.openingTiming.tempo;
          const entries: NonNullable<ProjectAnalysisRules['sections']> = [], notes: string[] = [];
          for (const sec of draft.sections) {
            const people = draft.performers.filter(x => x.sectionId === sec.id);
            if (!people.length || people.every(x => s.fixed.has(x.id))) continue;
            const kind = sectionKind(sec), at = (d: string) => limitFor(prof, kind, d, tempo);
            const fwd = at('forward') ?? at('any'); if (!fwd) continue;
            const back = at('backward'), side = at('sideways');
            entries.push({ sectionId: sec.id, maximumStride: 5 / fwd, ...(kind === 'guard' ? { minimumSpacing: prof.guard.moveMinimumYards } : {}),
              ...(kind !== 'guard' && (back || side) ? { directions: { ...(back ? { backward: { maximumStride: 5 / back } } : {}), ...(side ? { sideways: { maximumStride: 5 / side } } : {}) } } : {}) });
            notes.push(`${sec.name} ${fwd} to 5${back && kind !== 'guard' ? ` (backward ${back}, sideways ${side ?? fwd})` : ''}`);
          }
          draft.analysisRules = { defaults: base.defaults, ...(base.directions ? { directions: base.directions } : {}), sections: entries };
          seeded = `Stride profile ${prof.name}: every check (analysis_run, form_place fit, repair_suggest, drill_lint, show_critique) now judges each move at that move's own tempo and pulse, with the profile's limits by section and direction (declared, from authored facing, else inferred from travel). Saved with the file. The app's own Problems panel gets the median-tempo rules (${Math.round(tempo)} counts/min): ${notes.join('; ')}.`;
          return;
        }
        const rules: ProjectAnalysisRules = { defaults: { ...base.defaults, ...(pick(args.defaults as Record<string, unknown>) ?? {}) } };
        const d = dirs(args.directions) ?? base.directions; if (d) rules.directions = d;
        const sections = [...(base.sections ?? [])];
        for (const sec of (args.sections ?? []) as Record<string, unknown>[]) {
          const found = draft.sections.find(x => x.id === sec.section || x.name.toLowerCase() === String(sec.section).toLowerCase());
          if (!found) throw new ToolError(`Unknown section ${sec.section}.`);
          const entry = { sectionId: found.id, ...pick(sec), ...(sec.directions ? { directions: dirs(sec.directions) } : {}) };
          const at = sections.findIndex(x => x.sectionId === found.id);
          if (at >= 0) sections[at] = entry; else sections.push(entry);
        }
        if (sections.length) rules.sections = sections;
        draft.analysisRules = rules;
      });
      const hadProfile = s.strideProfile && !strideName;
      s.strideProfile = strideName;
      return { summary: seeded || `Analysis rules updated.${hadProfile ? ' The stride profile no longer applies: these rules are used as stored for every move.' : ''}`, data: { rules: project.analysisRules ?? 'default', ...(strideName ? { strideProfile: strideName } : {}) } };
    },
  },
  {
    name: 'project_patch', title: 'Patch (atomic JSON edits)',
    description: 'Applies JSON-patch operations ({op: add|remove|replace|move|copy|test, path: "/sets/3/notes", value}) to the project JSON atomically with full validation. On failure nothing changes and every failing operation/path is reported. Returns the inverse patch to undo exactly.',
    inputSchema: S.obj({ session, operations: S.arr(S.obj({ op: S.enum(['add', 'remove', 'replace', 'move', 'copy', 'test']), path: S.str(), value: S.any(), from: S.str() }, ['op', 'path']), undefined, { minItems: 1 }), label: S.str('Undo label.') }, ['session', 'operations']),
    run(args, ctx) {
      const s = sessionOf(ctx, args), ops = args.operations as PatchOp[];
      let result;
      try { result = applyPatch(s.project, ops); } catch (e) { throw new ToolError(`Patch not applied: ${(e as Error).message}`, { errors: [{ path: '', message: (e as Error).message }] }); }
      try { validateProject(result.doc); } catch (e) {
        const errors = [structuredError(e)];
        ops.forEach((op, i) => { try { validateProject(applyPatch(s.project, [op]).doc); } catch (inner) { const err = structuredError(inner); if (!errors.some(x => x.path === err.path && x.message === err.message)) errors.push({ ...err, path: err.path || op.path }); errors.at(-1)!.message += ` (operations[${i}] ${op.op} ${op.path})`; } });
        throw new ToolError(`Patch not applied: ${errors.map(e => `${e.path} ${e.message}`).join('; ')}`, { errors });
      }
      s.commit(String(args.label ?? `Patch (${ops.length} operation${ops.length === 1 ? '' : 's'})`), result.doc);
      return { summary: `Applied ${ops.length} operation(s).`, data: { inverse: result.inverse, revision: s.revision } };
    },
  },
  {
    name: 'project_diff', title: 'Diff',
    description: 'Compares the session with another session, a .squid file, or its own state `history` steps ago: performers, sets added/removed/renamed, dots moved more than epsilon yards, live forms, move timing/paths/group movement, and arrival-time drift. Includes markdown suitable for a PR description.',
    inputSchema: S.obj({ session, against: S.obj({ session: S.str(), path: S.str(), history: S.int('Steps back in this session’s undo history.') }), history: S.int('Shortcut for against: {history}.'), epsilon: S.num('Yards (default 0.01).') }, ['session']), annotations: { readOnlyHint: true },
    run(args, ctx) {
      const s = sessionOf(ctx, args), a = (args.against ?? (args.history !== undefined ? { history: args.history } : {})) as Record<string, unknown>;
      let before: Project;
      if (a.session) before = ctx.sessions.get(a.session).project;
      else if (a.path) before = parseProject(readText(ctx, String(a.path)).text);
      else if (a.history !== undefined) { const k = Number(a.history); if (k < 1 || k > s.history.length) throw new ToolError(`History has ${s.history.length} step(s).`); before = s.history[s.history.length - k].project; }
      else throw new ToolError('Give against {session | path | history} or history (steps back).');
      const d = diffProjects(before, s.project, Number(args.epsilon ?? .01));
      return { summary: d.unchanged ? 'No changes.' : `${d.sets.moved.length} set(s) with moved dots, ${d.moves.length} changed move(s), ${d.sets.added.length} added and ${d.sets.removed.length} removed set(s)${d.other.length ? `; also ${d.other.slice(0, 6).join('; ')}${d.other.length > 6 ? ', …' : ''}` : ''}.`, data: { ...d, markdown: diffMarkdown(d) } };
    },
  },
  {
    name: 'history_list', title: 'History', description: 'Named undo/redo steps for the session, newest first.',
    inputSchema: S.obj({ session }, ['session']), annotations: { readOnlyHint: true },
    run(args, ctx) { const s = sessionOf(ctx, args); return { summary: `${s.history.length} undo step(s), ${s.future.length} redo step(s).`, data: { undo: [...s.history].reverse().map((h, i) => ({ steps: i + 1, label: h.label, time: new Date(h.time).toISOString() })), redo: [...s.future].reverse().map((h, i) => ({ steps: i + 1, label: h.label })) } }; },
  },
  {
    name: 'history_undo', title: 'Undo', description: 'Undoes the last edits (default 1 step).',
    inputSchema: S.obj({ session, steps: S.int(undefined, { minimum: 1 }) }, ['session']),
    run(args, ctx) { const s = sessionOf(ctx, args), done = s.undo(Number(args.steps ?? 1)); if (!done.length) throw new ToolError('Nothing to undo.'); return { summary: `Undid: ${done.join('; ')}.`, data: { undone: done, revision: s.revision } }; },
  },
  {
    name: 'history_redo', title: 'Redo', description: 'Redoes undone edits (default 1 step).',
    inputSchema: S.obj({ session, steps: S.int(undefined, { minimum: 1 }) }, ['session']),
    run(args, ctx) { const s = sessionOf(ctx, args), done = s.redo(Number(args.steps ?? 1)); if (!done.length) throw new ToolError('Nothing to redo.'); return { summary: `Redid: ${done.join('; ')}.`, data: { redone: done, revision: s.revision } }; },
  },
];

export function uniqueSetId(project: Project) {
  const used = new Set(project.sets.map(s => s.id));
  for (let n = project.sets.length + 1; ; n++) { const id = `set-${String(n).padStart(3, '0')}`; if (!used.has(id)) return id; }
}
/** Sets named only by a number keep matching their position after inserts and deletes. */
export function renumber(project: Project) { project.sets.forEach((set, i) => { if (/^\d+$/.test(set.name)) set.name = String(i + 1); }); }

/** Full validation with localization: codec messages carry paths; others are found by removing optional parts. */
export function locateErrors(input: unknown): { path: string; message: string }[] {
  const errors: { path: string; message: string }[] = [];
  let current: Record<string, unknown>;
  try { current = structuredClone(input) as Record<string, unknown>; } catch { return [{ path: '', message: 'The project is not plain JSON data.' }]; }
  for (let guard = 0; guard < 20; guard++) {
    let failure: unknown;
    try { validateProject(current); break; } catch (e) { failure = e; }
    const err = structuredError(failure);
    let located = err.path;
    if (!located) located = culprit(current, err.message);
    errors.push({ path: located, message: err.message });
    if (!located || !removeOptional(current, located)) break;
  }
  return errors;
}
function culprit(doc: Record<string, unknown>, message: string): string {
  const fails = (d: Record<string, unknown>) => { try { validateProject(d); return false; } catch (e) { return structuredError(e).message === message; } };
  const candidates: string[] = ['tempoMap', 'audioAnchors', 'score', 'meter', 'choreography', 'stagingObjects', 'cameraViews', 'clearanceRules', 'analysisRules', 'rehearsal', 'selectionGroups', 'snapping'];
  for (const key of candidates) if (key in doc) { const d = structuredClone(doc); delete d[key]; if (!fails(d)) return key; }
  const sets = (doc.sets ?? []) as Record<string, unknown>[], moves = (doc.moves ?? []) as Record<string, unknown>[];
  for (let i = 0; i < sets.length; i++) if (sets[i] && 'liveFormations' in sets[i]) { const d = structuredClone(doc); delete (d.sets as Record<string, unknown>[])[i].liveFormations; if (!fails(d)) return `sets[${i}].liveFormations`; }
  for (let i = 0; i < moves.length; i++) if (moves[i] && 'groupMotions' in moves[i]) { const d = structuredClone(doc); delete (d.moves as Record<string, unknown>[])[i].groupMotions; if (!fails(d)) return `moves[${i}].groupMotions`; }
  if ('sharedRoutes' in doc) { const d = structuredClone(doc); delete d.sharedRoutes; (d.moves as Record<string, unknown>[] | undefined)?.forEach(m => delete m.groupMotions); if (!fails(d)) return 'sharedRoutes'; }
  return '';
}
function removeOptional(doc: Record<string, unknown>, at: string): boolean {
  const optional = /^(?:(tempoMap|audioAnchors|score|meter|choreography|stagingObjects|cameraViews|clearanceRules|analysisRules|rehearsal|selectionGroups|snapping|sharedRoutes)|sets\[(\d+)\]\.(liveFormations|facings|staging)|moves\[(\d+)\]\.(groupMotions|marchingDirections|paths)(?:\.([A-Za-z0-9_-]+))?)/.exec(at);
  if (!optional) return false;
  if (optional[1]) { delete doc[optional[1]]; if (optional[1] === 'sharedRoutes') (doc.moves as Record<string, unknown>[] | undefined)?.forEach(m => delete m.groupMotions); return true; }
  if (optional[2]) { delete ((doc.sets as Record<string, unknown>[])[Number(optional[2])] ?? {})[optional[3]]; return true; }
  const move = (doc.moves as Record<string, unknown>[])[Number(optional[4])];
  if (!move) return false;
  if (optional[5] === 'paths') { if (optional[6]) delete (move.paths as Record<string, unknown>)[optional[6]]; else move.paths = {}; }
  else delete move[optional[5]];
  return true;
}
