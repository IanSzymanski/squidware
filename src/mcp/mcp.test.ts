import { afterAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { deflateSync } from 'node:zlib';
import { createServer } from './index';
import { validateLiveFormations } from '../liveFormations';
import { parseProject } from '../domain';
import { closestApproach, dist2 } from '../authoring/geometry';
import type { Project } from '../types';

const server = createServer(process.cwd());
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'squidware-mcp-'));
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));
type Out = Record<string, any>;
async function call(name: string, args: Record<string, unknown> = {}): Promise<Out> {
  const r = await server.call(name, args) as { content: { text: string }[]; structuredContent?: Out; isError?: boolean };
  if (r.isError) throw new Error(r.content[0].text);
  return r.structuredContent ?? {};
}
async function fails(name: string, args: Record<string, unknown>): Promise<Out> {
  const r = await server.call(name, args) as { structuredContent: Out; isError?: boolean };
  expect(r.isError).toBe(true);
  return r.structuredContent.error;
}
const sessionProject = (id: string): Project => (server as unknown as { context: { sessions: { get(id: string): { project: Project } } } }).context.sessions.get(id).project;

describe('protocol', () => {
  it('initializes, lists tools with schemas and rejects bad arguments as tool errors', async () => {
    const init = await server.handle({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {} } }) as Out;
    expect(init.result.protocolVersion).toBe('2025-03-26');
    expect(init.result.capabilities.tools).toBeTruthy();
    const list = await server.handle({ jsonrpc: '2.0', id: 2, method: 'tools/list' }) as Out;
    const names = list.result.tools.map((t: Out) => t.name);
    for (const name of ['project_open', 'project_create', 'project_validate', 'project_save', 'project_summary', 'timing_import', 'music_cues', 'anchors_fit', 'cast_create', 'cast_roles', 'groups_set', 'form_place', 'form_preview', 'move_transform', 'move_schedule', 'route_create', 'group_motion', 'analysis_run', 'analysis_explain', 'analysis_budget', 'repair_suggest', 'repair_apply', 'render_set', 'render_contact_sheet', 'render_move', 'query_positions', 'query_nearest', 'query_spacing', 'query_clearance', 'query_free_space', 'drill_lint', 'project_patch', 'project_diff', 'history_list', 'history_undo', 'audio_attach', 'package_build', 'audio_detect_beats', 'audio_check_alignment']) expect(names).toContain(name);
    for (const t of list.result.tools) expect(t.inputSchema.type).toBe('object');
    const bad = await fails('project_open', { file: 'x' });
    expect(bad.message).toMatch(/path is required/);
    const unknown = await server.handle({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'nope', arguments: {} } }) as Out;
    expect(unknown.error.code).toBe(-32602);
    const resources = await server.handle({ jsonrpc: '2.0', id: 4, method: 'resources/read', params: { uri: 'squidware://limits' } }) as Out;
    expect(JSON.parse(resources.result.contents[0].text).project.performers).toBe(500);
  });
});

describe('project I/O', () => {
  it('round-trips the Tether demo byte for byte', async () => {
    const opened = await call('project_open', { path: 'examples/tether-space-show.squid' });
    expect(opened.performers).toBe(165);
    const out = path.join(tmp, 'tether.squid');
    await call('project_save', { session: opened.session, path: out });
    expect(fs.readFileSync(out).equals(fs.readFileSync('examples/tether-space-show.squid'))).toBe(true);
    const refused = await fails('project_save', { session: opened.session, path: out });
    expect(refused.message).toMatch(/overwrite/);
  });
  it('reports validation errors as {path, message}', async () => {
    const bad = JSON.parse(fs.readFileSync('src/fixtures/schema-v2.squid', 'utf8'));
    bad.moves[0].counts = 0;
    const file = path.join(tmp, 'bad.squid'); fs.writeFileSync(file, JSON.stringify(bad));
    const result = await call('project_validate', { path: file });
    expect(result.valid).toBe(false);
    expect(result.errors[0].path).toBe('moves[0].counts');
    expect(result.errors[0].message).toMatch(/integer from 1/);
    const live = JSON.parse(fs.readFileSync('src/fixtures/schema-v2.squid', 'utf8'));
    live.schemaVersion = 7; live.sets[1].liveFormations = [{ id: 'x', name: 'X', kind: 'line', options: { center: { x: 50, y: 20 }, width: 10, height: 0, rotation: 0, columns: 1, assignment: 'position' }, slotCount: 2, members: [{ performerId: Object.keys(live.sets[1].positions)[0], slot: 0 }, { performerId: Object.keys(live.sets[1].positions)[1], slot: 1 }] }];
    fs.writeFileSync(file, JSON.stringify(live));
    const located = await call('project_validate', { path: file });
    expect(located.errors[0].path).toBe('sets[1].liveFormations');
  });
});

describe('cast and timing', () => {
  it('creates the Tether cast from the World Class preset with unique short labels', async () => {
    const s = await call('project_create', { title: 'Preset', preset: 'dci-world-class-165' });
    const counts = Object.fromEntries((s.sections as Out[]).map(x => [x.name, x.count]));
    expect(counts).toMatchObject({ Sopranos: 24, Mellophones: 16, Trombones: 8, Baritones: 8, Euphoniums: 12, Tubas: 16, Snares: 10, Tenors: 5, 'Bass drums': 5, Cymbals: 4, 'Front ensemble': 13, 'Guard · flags': 24, 'Guard · rifles': 12, 'Guard · sabres': 8 });
    const p = sessionProject(s.session), labels = p.performers.map(x => x.label);
    expect(new Set(labels).size).toBe(165);
    expect(labels.every(l => l.length <= 32)).toBe(true);
    expect(s.roles).toMatchObject({ S1: 'soloist', TB1: 'soloist' });
  });
  it('reproduces the demo’s tempo map, holds, score map and anchors from the Squidwriter timing', async () => {
    const tether = parseProject(fs.readFileSync('examples/tether-space-show.squid', 'utf8'));
    const s = await call('project_open', { path: 'examples/tether-space-show.squid' });
    await call('timing_import', { session: s.session, source: { kind: 'squidwriter', path: 'scripts/demo-show/space-show-timing.json' } });
    const fit = await call('anchors_fit', { session: s.session, tolerance: .001, extraCounts: tether.audioAnchors!.map(a => a.count) });
    const p = sessionProject(s.session);
    expect(p.tempoMap).toEqual(tether.tempoMap);
    expect(p.score).toEqual(tether.score);
    expect(p.meter).toEqual(tether.meter);
    expect(p.audioAnchors).toEqual(tether.audioAnchors);
    expect(fit.worstAfterMs).toBeLessThan(1);
    const info = await call('count_info', { session: s.session, measure: 9 });
    expect(info.count).toBe(32);
    const cues = await call('music_cues', { session: s.session, to: 200 });
    expect(cues.cues.some((c: Out) => c.kind === 'fermata' && c.count === 178)).toBe(true);
  });
  it('imports sections, MusicXML and MIDI, and rejects music beyond the limits', async () => {
    const s = await call('project_create', { title: 'Timing', preset: 'small-band-40' });
    const t = await call('timing_import', { session: s.session, source: { kind: 'sections', sections: [{ label: 'A', measures: 4, meter: '4/4', tempo: 120 }, { label: 'B', measures: 2, meter: '7/8', tempo: 300, endTempo: 240 }, { fermata: 3 }, { label: 'C', measures: 2, meter: '6/8', tempo: 132, tempoUnit: 'dotted-quarter' }] } });
    expect(t.counts).toBe(16 + 14 + 12);
    expect(t.meterChanges.map((m: Out) => m.meter)).toEqual(['7/8', '6/8']);
    await call('set_add', { session: s.session, arriveAt: { mark: 'C' } });
    expect(sessionProject(s.session).tempoMap!.holds).toEqual([]);
    await call('set_add', { session: s.session, counts: 4 });
    const p = sessionProject(s.session);
    expect(p.tempoMap!.holds).toEqual([{ count: 30, seconds: 3 }]);
    expect(p.moves[0].counts).toBe(30);
    const xml = `<?xml version="1.0"?><score-partwise><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><direction><direction-type><rehearsal>A</rehearsal></direction-type><sound tempo="96"/></direction><note><duration>4</duration></note></measure><measure number="2"><note><duration>4</duration><notations><fermata/></notations></note></measure><measure number="3"><attributes><time><beats>3</beats><beat-type>4</beat-type></time></attributes><direction><direction-type><words>rit.</words></direction-type></direction><note><duration>3</duration></note></measure><measure number="4"><direction><sound tempo="72"/></direction><note><duration>3</duration></note></measure></part></score-partwise>`;
    const s2 = await call('project_create', { title: 'XML' });
    const x = await call('timing_import', { session: s2.session, source: { kind: 'musicxml', data: xml } });
    expect(x.counts).toBe(14);
    expect(x.holds).toEqual([{ count: 4, seconds: 2.5 }]);
    expect(x.meterChanges).toEqual([{ count: 8, meter: '3/4' }]);
    expect(x.marks[0]).toEqual({ count: 0, label: 'A' });
    const midiPath = path.join(tmp, 'tempo.mid');
    fs.writeFileSync(midiPath, midiFile());
    const s3 = await call('project_create', { title: 'MIDI' });
    const m = await call('timing_import', { session: s3.session, source: { kind: 'midi', path: midiPath } });
    expect(m.counts).toBe(16);
    expect(m.marks[0].label).toBe('Intro');
    const huge = await fails('timing_import', { session: s3.session, source: { kind: 'sections', sections: Array.from({ length: 300 }, (_, i) => ({ label: `S${i}`, measures: 1, tempo: 100 + (i % 2) * 10 })) } });
    expect(huge.message).toMatch(/at most 256/);
  });
});

function midiFile(): Buffer {
  const vlq = (n: number) => { const out = [n & 0x7f]; while ((n >>= 7)) out.unshift((n & 0x7f) | 0x80); return out; };
  const events = [...vlq(0), 0xff, 0x51, 3, 0x07, 0xa1, 0x20, ...vlq(0), 0xff, 0x58, 4, 4, 2, 24, 8, ...vlq(0), 0xff, 0x06, 5, ...Buffer.from('Intro'), ...vlq(0), 0x90, 60, 100, ...vlq(480 * 16), 0x80, 60, 0, ...vlq(0), 0xff, 0x2f, 0];
  const header = Buffer.from([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0x01, 0xe0]);
  const track = Buffer.concat([Buffer.from('MTrk'), Buffer.from([0, 0, 0, events.length]), Buffer.from(events)]);
  return Buffer.concat([header, track]);
}

describe('forms and transitions', () => {
  it('places unions of curves, arcs and circles as valid live formations with joint minimum travel', async () => {
    const s = await call('project_create', { title: 'Forms', preset: 'dci-world-class-165' });
    await call('set_add', { session: s.session, counts: 24 });
    const placed = await call('form_place', { session: s.session, set: 2, placements: [
      { members: ['Sopranos', 'Mellophones'], shape: { type: 'union', parts: [{ type: 'curve', points: ['S1 4 inside 25, 4 behind FH', 'S1 on the 40, 8 behind FH', 'S1 2 inside 45, 4 behind FH'] }, { type: 'curve', points: ['S2 2 inside 45, 4 behind FH', 'S2 on the 40, 8 behind FH', 'S2 4 inside 25, 4 behind FH'] }] } },
      { members: ['Trombones', 'Baritones', 'Euphoniums', 'Tubas'], shape: { type: 'union', parts: [{ type: 'arc', center: '50, 4 behind BH', radius: 8, startAngle: 200, endAngle: 340 }, { type: 'arc', center: '50, 4 behind BH', radius: 11, startAngle: 200, endAngle: 340 }, { type: 'arc', center: '50, 4 behind BH', radius: 14, startAngle: 200, endAngle: 340 }] }, assign: 'section-runs' },
      { members: 'Guard · flags', shape: { type: 'union', parts: [{ type: 'circle', center: 'S1 on the 20, on BH', radius: 4 }, { type: 'circle', center: 'S2 on the 20, on BH', radius: 4 }] } },
    ] });
    expect(placed.placements[0].liveFormations).toHaveLength(2);
    expect(placed.placements[1].liveFormations).toHaveLength(3);
    expect(placed.placements[2].liveFormations).toHaveLength(2);
    const p = sessionProject(s.session);
    expect(validateLiveFormations(p.sets[1].liveFormations, p.sets[1].positions, p.field, p.performers, p.sections.map(x => x.id))).toHaveLength(7);
    // Within each min-travel group, straight simultaneous paths never meet.
    const brass = p.performers.filter(x => ['sec-sop', 'sec-mel'].includes(x.sectionId)).map(x => x.id);
    for (let a = 0; a < brass.length; a++) for (let b = a + 1; b < brass.length; b++) expect(closestApproach(p.sets[0].positions[brass[a]], p.sets[1].positions[brass[a]], p.sets[0].positions[brass[b]], p.sets[1].positions[brass[b]]).distance).toBeGreaterThan(.5);
    const preview = await call('form_preview', { session: s.session, set: 2, placements: [{ members: 'Snares', shape: { type: 'line', center: '50, 6 behind FH', interval: '2 steps' } }] });
    expect(preview.placements[0].intervalSteps.mean).toBeCloseTo(2, 1);
    expect(sessionProject(s.session).sets[1].positions).toEqual(p.sets[1].positions);
    const off = await fails('form_place', { session: s.session, set: 2, placements: [{ members: 'Tubas', shape: { type: 'line', center: 'S1 on the 5, on FH', interval: '4 steps' } }] });
    expect(off.message).toMatch(/off the field/);
  });
  it('rotates on arcs, ripples, and carries a conveyor across moves without manual phase', async () => {
    const s = await call('project_create', { title: 'Motion', preset: 'small-band-40' });
    await call('set_add', { session: s.session, counts: 16 });
    await call('form_place', { session: s.session, set: 2, placements: [{ members: 'Trumpets, Mellophones', shape: { type: 'line', center: '50, 4 behind FH', interval: '2 steps' }, assign: 'by-label' }] });
    await call('set_add', { session: s.session, counts: 16 });
    const turned = await call('move_transform', { session: s.session, set: 3, members: 'Trumpets, Mellophones', op: 'rotate', pivot: 'TP1', degrees: 90 });
    expect(turned.pivot.x).toBeGreaterThan(0);
    let p = sessionProject(s.session);
    expect(Object.keys(p.moves[1].paths)).toHaveLength(7);
    expect(p.sets[2].liveFormations?.[0].options.rotation).toBeCloseTo(90);
    await call('move_schedule', { session: s.session, set: 3, members: 'Trumpets', pattern: 'ripple', counts: 1, order: 'by-label' });
    p = sessionProject(s.session);
    // TP1 is the pivot and does not travel, so the ripple starts with TP2 and TP3 leaves one count later.
    expect(p.moves[1].paths[p.performers.find(x => x.label === 'TP3')!.id].segments[0]).toMatchObject({ kind: 'hold', endCount: 1 });
    await call('route_create', { session: s.session, name: 'Orbit', kind: 'circle', center: '50, 8 behind FH', radius: 8 });
    const tooFar = await fails('group_motion', { session: s.session, set: 3, mode: 'conveyor', route: 'Orbit', members: 'Low brass', speed: .5 });
    expect(tooFar.message).toMatch(/type: "route"/);
    await call('form_place', { session: s.session, set: 3, placements: [{ members: 'Low brass', shape: { type: 'route', route: 'Orbit' } }] });
    await call('set_add', { session: s.session, counts: 16 });
    const first = await call('group_motion', { session: s.session, set: 4, mode: 'conveyor', route: 'Orbit', members: 'Low brass', speed: .5 });
    expect(first.group.entryCounts).toBe(0);
    await call('set_add', { session: s.session, counts: 16 });
    const second = await call('group_motion', { session: s.session, set: 5, mode: 'conveyor', route: 'Orbit', members: 'Low brass', speed: .5 });
    expect(second.group.carried).toBe(true);
    expect(second.group.entryCounts).toBe(0);
    await call('set_add', { session: s.session, counts: 16 });
    const third = await call('group_motion', { session: s.session, set: 6, mode: 'conveyor', route: 'Orbit', members: 'Low brass', speed: .5, cues: [{ count: 0, direction: 1 }, { count: 4, direction: 0 }, { count: 8, direction: 1 }] });
    expect(third.group.carried).toBe(true);
    const follow = await fails('group_motion', { session: s.session, set: 6, mode: 'follow', route: { kind: 'curve', through: ['S1 on the 10, on FH', 'S1 on the 20, on BH'] }, members: 'Flutes', speed: 2, prepare: 'none' });
    expect(follow.message).toMatch(/not standing on/);
  });
});

describe('analysis, repair, lint and queries', () => {
  it('returns the demo’s explained teaching finding as structured data', async () => {
    const s = await call('project_open', { path: 'examples/tether-space-show.squid' });
    const a = await call('analysis_run', { session: s.session, sets: [41] });
    expect(a.total).toBe(1);
    const f = a.findings[0];
    expect(f.performers.sort()).toEqual(['R11', 'R12']);
    expect(f.distanceYards).toBeLessThan(1);
    expect(f.atCount).toBeGreaterThan(0);
    expect(f.measure).toBeGreaterThan(0);
    const e = await call('analysis_explain', { session: s.session, finding: f.id });
    expect(e.track.length).toBeGreaterThan(4);
    expect(e.travel[0].travel).toMatch(/group movement/);
  });
  it('suggests validated repairs that remove a collision', async () => {
    const s = await call('project_create', { title: 'Repair', sections: [{ name: 'Trumpets', count: 2, label: 'T', kind: 'brass' }] });
    await call('dots_set', { session: s.session, set: 1, dots: { T1: 'S1 on the 40, on FH', T2: 'S1 on the 45, 4 behind FH' } });
    await call('set_add', { session: s.session, counts: 16 });
    await call('dots_set', { session: s.session, set: 2, dots: { T1: 'S1 on the 45, 4 behind FH', T2: 'S1 on the 40, on FH' } });
    const before = await call('analysis_run', { session: s.session });
    expect(before.total).toBeGreaterThan(0);
    const r = await call('repair_suggest', { session: s.session, set: 2 });
    expect(r.suggestions.length).toBeGreaterThan(0);
    expect(r.suggestions[0].findingsAfter).toBeLessThan(r.suggestions[0].findingsBefore);
    await call('repair_apply', { session: s.session, suggestion: r.suggestions[0].id });
    const after = await call('analysis_run', { session: s.session });
    expect(after.total).toBeLessThan(before.total);
    const history = await call('history_list', { session: s.session });
    expect(history.undo[0].label).toMatch(/^Repair/);
  });
  it('lints the demo cleanly once its documented exceptions apply', async () => {
    const s = await call('project_open', { path: 'examples/tether-space-show.squid' });
    const exceptions = JSON.parse(fs.readFileSync('examples/tether-lint-exceptions.json', 'utf8')).exceptions;
    const l = await call('drill_lint', { session: s.session, profile: 'dci-world-class', exceptions });
    expect(l.warnings.filter((w: Out) => w.severity === 'warning')).toEqual([]);
    expect(l.documentedExceptions.length).toBeGreaterThan(0);
  }, 60000);
  it('answers spatial questions at counts between sets', async () => {
    const s = await call('project_open', { path: 'examples/tether-space-show.squid' });
    const at = await call('query_positions', { session: s.session, count: 100.5, members: 'R1' });
    expect(at.positions[0].drill).toMatch(/Side|On the/);
    const near = await call('query_nearest', { session: s.session, set: 10, performer: 'S2', k: 3 });
    expect(near.nearest).toHaveLength(3);
    const lane = await call('query_clearance', { session: s.session, set: 1, region: { type: 'front-sideline', width: 2 } });
    expect(lane.inside).toHaveLength(0);
    const pit = await call('query_clearance', { session: s.session, set: 1, members: 'everyone', region: { type: 'front-sideline', width: 2 } });
    expect(pit.inside.length).toBeGreaterThanOrEqual(13);
    const free = await call('query_free_space', { session: s.session, set: 1 });
    expect(free.openAreas.length).toBeGreaterThan(0);
  });
});

describe('visual production', () => {
  it('sets facings with inferred marching directions, cues, equipment, props and dot sheets', async () => {
    const { session } = await call('project_create', { title: 'Visual', preset: 'high-school-band-72' });
    await call('set_add', { session, counts: 16 });
    await call('form_place', { session, set: 2, placements: [{ members: 'winds', shape: { type: 'line', from: 'S1 on the 30, 4 behind FH', to: 'S2 on the 30, 4 behind FH' } }] });
    const box = await call('facings_set', { session, set: 1, through: 2, members: 'winds', face: 'box' });
    expect(box.sets[0].facings.every((f: Out) => f.facing === 'front')).toBe(true);
    let p = sessionProject(session);
    const tp1 = p.performers.find(x => x.label === 'TP1')!.id;
    expect(p.sets[0].facings![tp1]).toBeGreaterThanOrEqual(0);
    expect(p.moves[0].marchingDirections?.[tp1]).toBeDefined();
    await call('facings_set', { session, set: 2, members: 'Snares', toward: { x: 50, y: 0 } });
    p = sessionProject(session);
    const sd = p.performers.find(x => x.label === 'SD1')!.id, at = p.sets[1].positions[sd];
    expect(Math.abs(p.sets[1].facings![sd] - (Math.atan2(50 - at.x, 0 - at.y) * 180 / Math.PI + 360) % 360)).toBeLessThan(.02);
    expect((await fails('visual_cue', { session, set: 2, members: 'brass', cue: 'flag-up', start: 4, end: 12 })).message).toMatch(/carry no flag/);
    await call('equipment_set', { session, members: 'guard', equipment: 'flag', flagColor: 'gold' });
    const cue = await call('visual_cue', { session, set: 2, members: 'guard', cue: 'flag-up', start: 4, end: 12 });
    expect(cue.cue.preset).toBe('flag-up');
    expect((await fails('visual_cue', { session, set: 2, members: 'G1', cue: 'flag-up', start: 8, end: 14 })).message).toMatch(/overlap/);
    await call('props_add', { session, name: 'Riser', at: '50, 8 behind FH', width: '4 yd', depth: '2 yd', height: '1 yd', firstSet: 2 });
    await call('props_place', { session, prop: 'Riser', set: 2, at: '50, 4 behind FH', travelStart: 4, travelEnd: 12 });
    await call('set_add', { session, counts: 8 });
    p = sessionProject(session);
    expect(p.sets[0].staging!['prop-riser'].visible).toBe(false);
    expect(p.sets[2].staging!['prop-riser']).toMatchObject({ x: p.sets[1].staging!['prop-riser'].x, visible: true });
    expect(p.sets[2].facings![tp1]).toBe(p.sets[1].facings![tp1]);
    const sheets = await call('dot_sheets', { session, members: 'TP1', format: 'json' });
    expect(sheets.rows).toHaveLength(3);
    expect(sheets.rows[1].sideToSide).toMatch(/^(Side [12]: .*(yard|goal) line|On the 50)/);
    expect(sheets.rows[1].frontToBack).toMatch(/front hash/);
    const csv = path.join(tmp, 'dots.csv');
    await call('dot_sheets', { session, format: 'csv', path: csv });
    expect(fs.readFileSync(csv, 'utf8').split('\n')[0]).toBe('label,name,section,set,setName,measure,beat,rehearsal,counts,sideToSide,frontToBack,x,y,facing,visual');
    const saved = path.join(tmp, 'visual.squid');
    await call('project_save', { session, path: saved });
    const back = parseProject(fs.readFileSync(saved, 'utf8'));
    expect(back.choreography).toHaveLength(1);
    expect(back.stagingObjects).toHaveLength(1);
  });
});

describe('section-aware staging and design checks', () => {
  it('places sections by rank symmetrically, composes transforms, keeps intervals and critiques the arc', async () => {
    const { session } = await call('project_create', { title: 'Staging', preset: 'dci-world-class-165' });
    await call('pit_layout', { session });
    let p = sessionProject(session);
    expect(p.stagingObjects!.length).toBe(13);
    await call('set_add', { session, counts: 32 });
    const brass = await call('form_place', { session, set: 2, placements: [{ members: 'brass', name: 'Brass', assign: 'section-ranks', rankSections: [['Mellophones', 'Sopranos'], ['Tubas', 'Euphoniums', 'Baritones', 'Trombones']], shape: { type: 'arc', from: 'S1 on the 25, 2 behind FH', to: '50, 0 behind FH', bulge: '3 steps', ranks: 2, rankInterval: '3 steps', mirror: true } }] });
    expect(brass.placements[0].rankSpacingSteps.mean).toBeGreaterThan(2.5);
    p = sessionProject(session);
    const label = new Map(p.performers.map(x => [x.id, x])), sec = (id: string) => p.sections.find(x => x.id === label.get(id)!.sectionId)!.name;
    const front = p.performers.filter(x => ['Mellophones', 'Sopranos'].includes(sec(x.id))).map(x => p.sets[1].positions[x.id]);
    const back = p.performers.filter(x => ['Tubas', 'Euphoniums', 'Baritones', 'Trombones'].includes(sec(x.id))).map(x => p.sets[1].positions[x.id]);
    expect(Math.min(...front.map(q => q.y))).toBeGreaterThan(Math.max(...back.map(q => q.y)) - 3);
    // Centre-out: mellophones (listed first) hold the middle of the front rank, symmetric across the 50.
    const mellos = p.performers.filter(x => sec(x.id) === 'Mellophones').map(x => p.sets[1].positions[x.id]);
    expect(Math.max(...mellos.map(q => Math.abs(q.x - 50)))).toBeLessThan(Math.min(...p.performers.filter(x => sec(x.id) === 'Sopranos').map(x => Math.abs(p.sets[1].positions[x.id].x - 50))) + .01);
    expect(Math.abs(mellos.reduce((a, q) => a + q.x, 0) / mellos.length - 50)).toBeLessThan(.01);
    await call('set_add', { session, counts: 16 });
    const moved = await call('move_transform', { session, set: 3, members: 'brass', op: 'combined', ops: [{ op: 'rotate', degrees: 20, pivot: { form: 'Brass 1', at: 'center' } }, { op: 'translate', back: 4 }] });
    expect(moved.pivot).toBeDefined();
    expect((await fails('move_transform', { session, set: 3, members: 'brass', op: 'rotate' })).message).toMatch(/needs degrees/);
    await call('set_add', { session, counts: 16 });
    await call('move_transform', { session, set: 4, members: 'brass', op: 'scale', factor: .75, preserveIntervals: true });
    p = sessionProject(session);
    // Rank spacing (back rank to the nearest front-rank player) survives the scale; the arc itself tightens.
    const rankGap = (i: number) => { const f = p.performers.filter(x => ['Mellophones', 'Sopranos'].includes(sec(x.id))).map(x => p.sets[i].positions[x.id]); const b = p.performers.filter(x => ['Tubas', 'Euphoniums', 'Baritones', 'Trombones'].includes(sec(x.id))).map(x => p.sets[i].positions[x.id]); return b.reduce((a, q) => a + Math.min(...f.map(r => Math.hypot(q.x - r.x, q.y - r.y))), 0) / b.length; };
    expect(Math.abs(rankGap(3) - rankGap(2)) / rankGap(2)).toBeLessThan(.1);
    const span = (i: number) => { const xs = p.performers.filter(x => ['Mellophones', 'Sopranos'].includes(sec(x.id))).map(x => p.sets[i].positions[x.id].x); return Math.max(...xs) - Math.min(...xs); };
    expect(span(3)).toBeLessThan(span(2) * .9);
    const critique = await call('show_critique', { session });
    expect(critique.notes.some((n: string) => n.startsWith('Density'))).toBe(true);
    expect(critique.sets).toHaveLength(4);
    const lint = await call('drill_lint', { session, profile: 'dci-world-class' });
    // The battery and guard never left the staging block: parked sections are flagged, the moving brass are not.
    const parked = lint.warnings.filter((w: Out) => w.rule === 'section-static').map((w: Out) => w.rationale.split(' hold')[0]);
    expect(parked).toContain('Snares');
    expect(parked).not.toContain('Sopranos');
    expect((await fails('form_place', { session, set: 1, placements: [{ members: 'brass@side1', shape: { type: 'line', from: 'S1 on the 30, on FH', to: 'S1 on the 45, on FH' } }] })).message).toMatch(/staging block/);
  });
});

describe('shape fixes found while writing the test shows', () => {
  it('keeps mirrored and symmetric shapes symmetric by section, spells words and lays out narrow pits', async () => {
    const { session } = await call('project_create', { title: 'Symmetry', preset: 'dci-world-class-165' });
    let p = sessionProject(session);
    expect(p.sections.find(x => x.name === 'Guard · flags')!.equipment).toBe('flag');
    expect(p.sections.find(x => x.name === 'Guard · rifles')!.equipment).toBe('guard-rifle');
    expect(p.sections.find(x => x.name === 'Sopranos')!.equipment).toBe('trumpet');
    await call('set_add', { session, counts: 64 });
    const sec = (id: string) => p.sections.find(x => x.id === p.performers.find(y => y.id === id)!.sectionId)!.name;
    // Dots on the 50 itself (the centre of an odd rank) count on neither side.
    const perSide = (set: number, name: string) => { const xs = p.performers.filter(x => sec(x.id) === name).map(x => p.sets[set].positions[x.id].x); return [xs.filter(x => x < 49.99).length, xs.filter(x => x > 50.01).length]; };
    const mirrored = (set: number, ids: string[]) => ids.every(id => { const q = p.sets[set].positions[id]; return ids.some(o => Math.abs(p.sets[set].positions[o].x - (100 - q.x)) < .01 && Math.abs(p.sets[set].positions[o].y - q.y) < .01); });
    const brass = () => p.performers.filter(x => ['Sopranos', 'Mellophones', 'Trombones', 'Baritones', 'Euphoniums', 'Tubas'].includes(sec(x.id))).map(x => x.id);
    // A mirrored scatter keeps its flipped dots, and section-ranks bands it by depth with sections split evenly across the 50.
    await call('form_place', { session, set: 2, placements: [{ members: 'brass', assign: 'section-ranks', rankSections: [['Mellophones', 'Sopranos'], ['Tubas', 'Euphoniums', 'Baritones', 'Trombones']], shape: { type: 'scatter', region: { type: 'rectangle', from: { x: 26, y: 20 }, to: { x: 49, y: 34 } }, spacing: '2.6 steps', seed: 'sym', mirror: true } }] });
    p = sessionProject(session);
    expect(mirrored(1, brass())).toBe(true);
    for (const name of ['Sopranos', 'Mellophones', 'Trombones', 'Tubas']) { const [l, r] = perSide(1, name); expect(l).toBe(r); }
    const front = p.performers.filter(x => ['Sopranos', 'Mellophones'].includes(sec(x.id))).map(x => p.sets[1].positions[x.id].y);
    const back = p.performers.filter(x => ['Tubas', 'Euphoniums', 'Baritones', 'Trombones'].includes(sec(x.id))).map(x => p.sets[1].positions[x.id].y);
    expect(Math.min(...front)).toBeGreaterThanOrEqual(Math.max(...back) - 1e-6);
    // A symmetric arc (not built with mirror) bands section-columns from the sidelines in.
    await call('set_add', { session, counts: 64 });
    await call('form_place', { session, set: 3, placements: [{ members: 'brass', assign: 'section-columns', sectionOrder: ['Tubas', 'Euphoniums', 'Baritones', 'Trombones', 'Mellophones', 'Sopranos'], shape: { type: 'arc', center: { x: 50, y: 70 }, radius: 40, startAngle: 230, endAngle: 310, ranks: 2, rankInterval: '2.6 steps' } }] });
    p = sessionProject(session);
    for (const name of ['Tubas', 'Trombones', 'Sopranos']) { const [l, r] = perSide(2, name); expect(l).toBe(r); }
    // An even wedge leaves its apex empty and stays symmetric; ranked wedges stack parallel V's.
    await call('set_add', { session, counts: 64 });
    const wedge = await call('form_place', { session, set: 4, placements: [{ members: 'brass', shape: { type: 'wedge', apex: { x: 50, y: 40 }, pointing: 'front', spread: 150, interval: '2.4 steps', ranks: 2, rankInterval: '2.6 steps' } }] });
    expect(wedge.placements[0].rankSpacingSteps.mean).toBeGreaterThan(2.4);
    p = sessionProject(session);
    expect(mirrored(3, brass())).toBe(true);
    // Words read from the stands and keep their dots apart.
    await call('set_add', { session, counts: 64 });
    const word = await call('form_place', { session, set: 5, placements: [{ members: 'brass', shape: { type: 'text', text: 'DCI', center: '50, 4 in front of BH', height: 16 } }] });
    expect(word.placements[0].shape).toMatch(/“DCI” in letters 16 yd tall/);
    expect(word.placements[0].tooClose).toBeUndefined();
    // A narrow indoor floor takes the front ensemble in two rows.
    const indoor = await call('project_create', { title: 'Floor', preset: 'indoor-percussion-32' });
    expect((await fails('pit_layout', { session: indoor.session, gap: '0.75 yd' })).message).toMatch(/rows: 2/);
    const rows = await call('pit_layout', { session: indoor.session, rows: 2 });
    expect(rows.players).toHaveLength(13);
  });
});

describe('round 3: one stride model, staging lint and the visual score', () => {
  it('judges strides the same way in analysis, fit and lint, per move and per step in compound meters', async () => {
    const { session } = await call('project_create', { title: 'Strides', preset: 'dci-open-class-80' });
    await call('timing_import', { session, source: { kind: 'sections', sections: [{ measures: 8, tempo: 72, meter: '4/4' }, { measures: 8, tempo: 168, meter: '6/8' }] } });
    const r = await call('rules_set', { session, profile: 'dci-world-class' });
    expect(r.strideProfile).toBe('dci-world-class');
    await call('set_add', { session, counts: 16 });
    await call('set_add', { session, counts: 24 });
    // 24 counts of 6/8 at 168 eighths = 8 steps at 56 steps/min: a long brass move is legal per step, as lint judges it.
    await call('form_place', { session, set: 3, placements: [{ members: 'Trumpets', shape: { type: 'line', center: '50, 4 behind front hash', length: 16 } }] });
    const a = await call('analysis_run', { session, sets: [3] }), l = await call('drill_lint', { session, sets: [3] });
    const strides = a.findings.filter((f: Out) => f.type === 'stride').length, steps = l.warnings.filter((w: Out) => w.rule === 'step-size' && w.severity === 'warning').length;
    expect(strides > 0).toBe(steps > 0);
    const reopened = path.join(tmp, 'strides.squid');
    await call('project_save', { session, path: reopened });
    const again = await call('project_open', { path: reopened });
    expect((await call('analysis_run', { session: again.session, sets: [3] })).total).toBe(a.total);
    // Names are singular, not truncated.
    const cast = await call('cast_list', { session, members: ['M1', 'R1', 'B1'] });
    expect(cast.performers.map((x: Out) => x.name).sort()).toEqual(['Baritone 1', 'Mellophone 1', 'Rifle 1']);
  }, 60000);
  it('writes, renders and reloads horn, body and equipment cues; clears a feature lane; rejects bad shapes and empty schedules', async () => {
    const { session } = await call('project_create', { title: 'Visual', preset: 'dci-open-class-80' });
    await call('set_add', { session, counts: 16 });
    await call('form_place', { session, set: 2, placements: [{ members: 'Trumpets', shape: { type: 'line', center: '50, front hash', length: 16 } }, { members: 'Flags', shape: { type: 'arc', center: '50, back hash', radius: 10, startAngle: 200, endAngle: 340 } }, { members: 'Rifles', shape: { type: 'line', center: '50, 6 behind back hash', length: 8 } }] });
    await call('visual_cue', { session, set: 2, members: 'Trumpets', cue: 'horns-up', start: 8, end: 16, angle: 40 });
    await call('visual_cue', { session, set: 2, members: 'Rifles', cue: 'toss', toss: 'double', start: 10, end: 14 });
    await call('visual_cue', { session, set: 2, members: 'Mellophones', cue: 'kneel', start: 0, end: 8, ripple: .5, order: 'side1-to-side2' });
    await call('equipment_set', { session, members: 'Flags', flagColor: 'gold', set: 2 });
    expect((await fails('visual_cue', { session, set: 2, members: 'Snares', cue: 'horns-up' })).message).toMatch(/wind players/);
    const score = await call('visual_score', { session });
    expect(score.cues.map((c: Out) => c.cue)).toEqual(expect.arrayContaining(['8–16 horns-up 40°', '10–14 toss double', '0 silk #d4a017']));
    const box = await call('render_set', { session, set: 2, view: 'box', count: 12, zoom: 2.5 });
    expect(box.width).toBe(1200);
    const saved = path.join(tmp, 'cues.squid');
    await call('project_save', { session, path: saved });
    const again = await call('project_open', { path: saved });
    expect((await call('visual_score', { session: again.session })).cues.length).toBe(score.cues.length);
    const sheet = await call('dot_sheets', { session, members: 'R1', format: 'json' });
    expect(sheet.rows[1].visual).toBe('10–14 toss double');
    // Feature lane: the flags in front of the rifles step aside.
    const lane = await call('feature_stage', { session, set: 2, members: 'Rifles' });
    expect(lane.moved.length).toBeGreaterThan(0);
    const p = sessionProject(session), rifles = p.performers.filter(x => x.label.startsWith('R')).map(x => p.sets[1].positions[x.id]);
    const x0 = Math.min(...rifles.map(q => q.x)) - 2, x1 = Math.max(...rifles.map(q => q.x)) + 2, y = Math.min(...rifles.map(q => q.y));
    expect(p.performers.filter(x => !x.label.startsWith('R') && !x.label.startsWith('FE')).some(x => { const q = p.sets[1].positions[x.id]; return q.x > x0 && q.x < x1 && q.y > y + .5; })).toBe(false);
    expect((await fails('form_place', { session, set: 2, placements: [{ members: 'Tubas', shape: { type: 'circle', center: '50, front hash', radious: 6 } }] })).message).toMatch(/did you mean radius/);
    await call('set_add', { session, counts: 8 });
    expect((await fails('move_schedule', { session, set: 3, members: 'Tubas', pattern: 'ripple', spread: 4 })).message).toMatch(/changes nobody/);
    // A hand from a point at an angle, and a one-part union.
    const hand = await call('form_preview', { session, set: 3, placements: [{ members: 'Tubas', shape: { type: 'union', parts: [{ type: 'line', from: '50, front hash', angle: 215, length: 10 }] } }] });
    expect(hand.placements[0].members).toBe(10);
    await call('groups_set', { session, groups: { Hands: 'Tubas' } });
    expect((await call('project_diff', { session, history: 1 })).markdown).toMatch(/group added: Hands/);
  }, 60000);
  it('keeps sections in arcs around a ring, mirrors runs on symmetric shapes and lints staging that never changes', async () => {
    const { session } = await call('project_create', { title: 'Rings', preset: 'dci-open-class-80' });
    await call('set_add', { session, counts: 16 });
    await call('form_place', { session, set: 2, placements: [{ members: ['Trumpets', 'Mellophones', 'Baritones', 'Tubas'], shape: { type: 'circle', center: '50, 4 in front of back hash', radius: 12 }, assign: 'section-runs', order: 'center-out', sectionOrder: ['Trumpets', 'Mellophones', 'Baritones', 'Tubas'] }] });
    const p = sessionProject(session), trumpets = p.sections.find(x => x.name === 'Trumpets')!.id, t = p.performers.filter(x => x.sectionId === trumpets).map(x => p.sets[1].positions[x.id]);
    // The trumpets are one arc at the front of the ring, not split between front and back.
    expect(Math.max(...t.map(q => q.y)) - Math.min(...t.map(q => q.y))).toBeLessThan(6);
    expect(Math.min(...t.map(q => q.y))).toBeGreaterThan(20 + 4 + 2);
    // Bass drums take their dots in voice order along their line, whatever the assignment.
    await call('form_place', { session, set: 2, placements: [{ members: 'Bass drums', shape: { type: 'arc', center: '50, back hash', radius: 6, startAngle: 60, endAngle: 120 }, assign: 'min-travel' }] });
    const bass = sessionProject(session).performers.filter(x => x.label.startsWith('BD')).sort((x, y) => Number(x.label.slice(2)) - Number(y.label.slice(2))).map(x => sessionProject(session).sets[1].positions[x.id].x);
    expect(bass.every((x, k) => k === 0 || x > bass[k - 1])).toBe(true);
    for (let k = 0; k < 6; k++) { await call('set_add', { session, counts: 16 }); await call('dots_shift', { session, set: k + 3, members: 'Bass drums', side2: k % 2 ? 1 : -1 }); }
    const l = await call('drill_lint', { session, profile: 'dci-world-class' });
    expect(l.warnings.some((w: Out) => w.rule === 'section-static' && /Bass drums/.test(w.rationale) && /same shape in the same place/.test(w.rationale))).toBe(true);
    const c = await call('show_critique', { session });
    expect(c.proposals.length).toBeGreaterThan(0);
  }, 60000);
  it('labels custom sections with customary prefixes and critiques a floor by its centre line', async () => {
    const band = await call('project_create', { title: 'Custom', field: 'high-school', sections: [{ name: 'Trumpets', count: 4, kind: 'brass' }, { name: 'Trombones', count: 4, kind: 'brass' },
      { name: 'Tenor saxes', count: 2, kind: 'woodwind' }, { name: 'Tenors', count: 2, kind: 'battery' }, { name: 'Tubas', count: 2, kind: 'brass' }, { name: 'Tubes', count: 2, kind: 'other' }] });
    expect(band.sections.map((x: Out) => x.labels)).toEqual(['TP1…', 'TB1…', 'TS1…', 'TD1…', 'TU1…', 'TUB1…']);
    const { session } = await call('project_create', { title: 'Floor', preset: 'indoor-percussion-32' });
    for (let k = 2; k <= 5; k++) { await call('set_add', { session, counts: 16 }); await call('dots_shift', { session, set: k, members: 'battery', forward: k % 2 ? 2 : -2 }); }
    const c = await call('show_critique', { session });
    const text = c.notes.join(' ');
    expect(text).toMatch(/centre line/);
    expect(text).not.toMatch(/winds/);
    expect(await call('analysis_run', { session, set: 3 })).toHaveProperty('findings');
  }, 60000);
  it('keeps the visual score when set notes are rewritten', async () => {
    const { session } = await call('project_create', { title: 'Cues', preset: 'dci-open-class-80' });
    await call('set_add', { session, counts: 16 });
    await call('visual_cue', { session, set: 2, members: 'Trumpets', cue: 'horns-up', start: 8, end: 12, angle: 30 });
    const updated = await server.call('set_update', { session, set: 2, notes: 'Brass push forward.' }) as { content: { text: string }[] };
    expect(updated.content[0].text).toMatch(/visual score \(1 cue/);
    const score = await call('visual_score', { session });
    expect(score.cues.filter((r: Out) => /horns-up/.test(r.cue))).toHaveLength(1);
    expect(sessionProject(session).sets[1].notes).toMatch(/^Brass push forward\.\n\nVisual score:/);
    // A notes edit that brings its own score block replaces the score.
    await call('set_update', { session, set: 2, notes: 'Brass hold.\n\nVisual score:' });
    expect((await call('visual_score', { session })).cues).toHaveLength(0);
  }, 30000);
  it('opens the picture in front of a feature as a curtain and refuses lanes that cannot open', async () => {
    const { session } = await call('project_create', { title: 'Lane', preset: 'dci-open-class-80' });
    await call('set_add', { session, counts: 32 });
    await call('form_place', { session, set: 2, placements: [
      { members: 'Trumpets', shape: { type: 'line', from: { x: 30, y: 36 }, to: { x: 70, y: 36 } }, name: 'Front' },
      { members: 'Snares', shape: { type: 'line', from: { x: 46, y: 26 }, to: { x: 54, y: 26 } }, name: 'Feature' }] });
    const p0 = sessionProject(session), section = p0.sections.find(x => x.name === 'Trumpets')!.id;
    const before = p0.sets[1].positions, trumpets = p0.performers.filter(p => p.sectionId === section).map(p => p.id);
    // The unplaced guard in this sketch already crosses everyone; force keeps the curtain so its geometry can be checked.
    const refused = await call('feature_stage', { session, set: 2, members: 'Snares', preview: true });
    expect(refused.moved.length).toBeGreaterThan(0);
    const r = await call('feature_stage', { session, set: 2, members: 'Snares', force: true });
    expect(r.moved.length).toBeGreaterThan(0);
    const after = sessionProject(session).sets[1].positions, shift = trumpets.map(id => Math.round((after[id].x - before[id].x) * 100) / 100);
    // Each half of the front slides as one piece, so its intervals survive.
    expect(new Set(shift.filter(d => d < 0)).size).toBe(1);
    expect(new Set(shift.filter(d => d > 0)).size).toBe(1);
    expect(trumpets.every(id => Math.abs(after[id].x - 50) > 6)).toBe(true);
    const wide = await fails('feature_stage', { session, set: 2, members: 'Snares', margin: 40 });
    expect(wide.message).toMatch(/off the field/);
  }, 60000);
  it('keeps the order people stand in and voices a drumline', async () => {
    const { session } = await call('project_create', { title: 'Order', preset: 'dci-open-class-80' });
    await call('form_place', { session, set: 1, placements: [{ members: 'brass', shape: { type: 'block', center: { x: 50, y: 25 }, columns: 10, interval: '2 steps' }, assign: 'section-layers' }] });
    await call('set_add', { session, counts: 16 });
    await call('form_place', { session, set: 2, placements: [
      { members: 'brass', shape: { type: 'arc', center: { x: 50, y: 60 }, radius: 35, startAngle: 235, endAngle: 305, ranks: 2, rankInterval: '2 steps' }, assign: 'keep-order' },
      { members: 'battery', shape: { type: 'arc', center: { x: 50, y: 6 }, radius: 14, startAngle: 60, endAngle: 120 }, assign: 'battery' }] });
    const p = sessionProject(session), brass = new Set(p.performers.filter(x => /^(Trumpets|Mellophones|Baritones|Tubas)$/.test(p.sections.find(s => s.id === x.sectionId)!.name)).map(x => x.id));
    const a = await call('analysis_run', { session, set: 2 });
    expect(a.findings.filter((f: Out) => f.performers.length === 2 && f.performers.every((l: string) => brass.has(p.performers.find(x => x.label === l)!.id)))).toHaveLength(0);
    // Front rows take the front rank.
    const y1 = p.sets[0].positions, y2 = p.sets[1].positions, ids = [...brass], frontNow = ids.filter(id => Math.hypot(y2[id].x - 50, y2[id].y - 60) < 35.6);
    expect(Math.min(...frontNow.map(id => y1[id].y))).toBeGreaterThanOrEqual(Math.max(...ids.filter(id => !frontNow.includes(id)).map(id => y1[id].y)) - 1e-6);
    const bass = p.performers.filter(x => x.label.startsWith('BD')).map(x => p.sets[1].positions[x.id].x);
    const sorted = [...bass].sort((u, v) => u - v);
    expect(sorted[sorted.length - 1] - sorted[0]).toBeLessThan(bass.length * 2.2);
  }, 60000);
  it('voices a drumline on a form centred on the 50, refuses a bad feature placement, and reports cue conflicts', async () => {
    const { session } = await call('project_create', { title: 'Final', preset: 'dci-world-class-165' });
    await call('form_place', { session, set: 1, placements: [{ members: 'battery', shape: { type: 'block', center: { x: 50, y: 20 }, columns: 6, interval: '2 steps' }, assign: 'battery' }] });
    await call('set_add', { session, counts: 16 });
    await call('form_place', { session, set: 2, placements: [{ members: 'battery', shape: { type: 'line', from: { x: 35, y: 18 }, to: { x: 65, y: 18 } }, assign: 'battery' }] });
    const p = sessionProject(session), xs = (prefix: string) => p.performers.filter(x => x.label.startsWith(prefix)).map(x => p.sets[1].positions[x.id].x);
    // The basses stand together, not split across the 50.
    const bd = xs('BD'), others = [...xs('SD'), ...xs('TD'), ...xs('CY')];
    expect(others.filter(x => x > Math.min(...bd) && x < Math.max(...bd))).toHaveLength(0);
    // A feature placed straight through the band is refused, and nothing changes.
    await call('form_place', { session, set: 2, placements: [{ members: 'brass', shape: { type: 'line', from: { x: 25, y: 30 }, to: { x: 75, y: 30 }, ranks: 2 } }, { members: 'Guard', shape: { type: 'block', center: { x: 50, y: 8 }, columns: 11, interval: '3 steps' } }] });
    await call('set_add', { session, counts: 16 });
    const before = JSON.stringify(sessionProject(session).sets[2].positions);
    const r = await call('feature_stage', { session, set: 3, members: 'Guard · flags', shape: { type: 'line', from: { x: 26, y: 30.4 }, to: { x: 74, y: 30.4 } } });
    expect(r.worse?.length).toBeGreaterThan(0);
    expect(JSON.stringify(sessionProject(session).sets[2].positions)).toBe(before);
    const both = await fails('visual_cue', { session, set: 2, members: 'brass', cue: 'horns-up', start: 0, end: 8, ripple: .1, spread: 4 });
    expect(both.message).toMatch(/not both/);
    await call('visual_cue', { session, set: 2, members: 'brass', cue: 'horns-up', start: 0, end: 8 });
    const replaced = await server.call('set_update', { session, set: 2, notes: 'Hold.\n\nVisual score:' }) as { content: { text: string }[] };
    expect(replaced.content[0].text).toMatch(/1 cue line\(s\) replaced by 0/);
  }, 60000);
});

describe('render, patch, diff and audio', () => {
  it('renders deterministic PNGs', async () => {
    const s = await call('project_open', { path: 'examples/tether-space-show.squid' });
    const a = await server.call('render_set', { session: s.session, set: 12, width: 640 }) as Out, b = await server.call('render_set', { session: s.session, set: 12, width: 640 }) as Out;
    expect(a.content[1].data).toBe(b.content[1].data);
    expect(Buffer.from(a.content[1].data, 'base64').subarray(1, 4).toString()).toBe('PNG');
    const box = await server.call('render_set', { session: s.session, set: 12, view: 'box', width: 640 }) as Out, box2 = await server.call('render_set', { session: s.session, set: 12, view: 'box', width: 640 }) as Out;
    expect(box.content[1].data).toBe(box2.content[1].data);
    expect(box.content[1].data).not.toBe(a.content[1].data);
    const gif = path.join(tmp, 'move.gif');
    await call('render_move', { session: s.session, set: 12, format: 'gif', frames: 6, width: 400, out: gif });
    expect(fs.readFileSync(gif).subarray(0, 6).toString()).toBe('GIF89a');
    // Six frames; after the first, each writes only what changed, with the rest transparent.
    const boxGif = path.join(tmp, 'move-box.gif');
    await call('render_move', { session: s.session, set: 12, format: 'gif', view: 'box', frames: 6, width: 400, out: boxGif });
    const bytes = fs.readFileSync(boxGif), controls = [...bytes.keys()].filter(i => bytes[i] === 0x21 && bytes[i + 1] === 0xf9 && bytes[i + 2] === 4);
    expect(controls).toHaveLength(6);
    expect(controls.slice(1).every(i => (bytes[i + 3] & 1) === 1 && bytes[i + 6] === 255)).toBe(true);
  });
  it('applies atomic patches with inverses, refuses invalid ones and diffs stably', async () => {
    const s = await call('project_open', { path: 'examples/tether-space-show.squid' });
    const before = structuredClone(sessionProject(s.session));
    const bad = await fails('project_patch', { session: s.session, operations: [{ op: 'replace', path: '/sets/3/name', value: 'Renamed' }, { op: 'replace', path: '/moves/2/counts', value: 0 }] });
    expect(bad.details.errors.some((e: Out) => e.path === 'moves[2].counts')).toBe(true);
    expect(sessionProject(s.session)).toEqual(before);
    const ok = await call('project_patch', { session: s.session, operations: [{ op: 'replace', path: '/sets/3/name', value: 'Renamed' }, { op: 'replace', path: '/sets/3/positions/sop-01', value: { x: 40, y: 30 } }] });
    const diff = await call('project_diff', { session: s.session, against: { path: 'examples/tether-space-show.squid' } });
    expect(diff.sets.renamed[0]).toMatch(/Renamed/);
    expect(diff.sets.moved[0].performers).toEqual(['S1']);
    expect(diff.markdown).toMatch(/Renamed/);
    await call('project_patch', { session: s.session, operations: ok.inverse });
    expect(sessionProject(s.session)).toEqual(before);
    await call('history_undo', { session: s.session, steps: 2 });
    expect(sessionProject(s.session)).toEqual(before);
  });
  it('detects beats in a click track and builds a package that decodes', async () => {
    const rate = 22050, seconds = 12, samples = new Int16Array(rate * seconds);
    for (let beat = 0; beat < seconds * 2; beat++) { const at = Math.round((0.5 + beat * .5) * rate); for (let i = 0; i < 400; i++) samples[at + i] = Math.round(Math.sin(i / 3) * 20000 * Math.exp(-i / 120)); }
    const wav = Buffer.alloc(44 + samples.byteLength);
    wav.write('RIFF', 0); wav.writeUInt32LE(36 + samples.byteLength, 4); wav.write('WAVE', 8); wav.write('fmt ', 12); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(samples.byteLength, 40);
    Buffer.from(samples.buffer).copy(wav, 44);
    const file = path.join(tmp, 'click.wav'); fs.writeFileSync(file, wav);
    const beats = await call('audio_detect_beats', { path: file });
    expect(beats.bpm).toBeGreaterThan(116); expect(beats.bpm).toBeLessThan(124);
    expect(beats.beats.length).toBeGreaterThan(18);
    const s = await call('project_create', { title: 'Audio', preset: 'small-band-40', tempo: 120 });
    await call('set_add', { session: s.session, counts: 8 });
    await call('audio_attach', { session: s.session, path: file, offsetSeconds: .5 });
    const check = await call('audio_check_alignment', { session: s.session });
    expect(Math.abs(check.worst.driftMs)).toBeLessThan(40);
    const pack = path.join(tmp, 'show.squidpack');
    const built = await call('package_build', { session: s.session, out: pack });
    expect(built.audio.mode).toBe('bundle');
    expect(fs.existsSync(pack)).toBe(true);
    void deflateSync;
  });
});

describe('stdio transport', () => {
  it('serves initialize, tools/list and a tool call over stdio through the launcher', async () => {
    const { spawn } = await import('node:child_process');
    const child = spawn(process.execPath, ['scripts/squidware-mcp.mjs'], { stdio: ['pipe', 'pipe', 'inherit'] });
    const replies: Out[] = [];
    let buffer = '';
    child.stdout.on('data', chunk => { buffer += chunk; let i; while ((i = buffer.indexOf('\n')) >= 0) { replies.push(JSON.parse(buffer.slice(0, i))); buffer = buffer.slice(i + 1); } });
    const send = (m: Out) => child.stdin.write(`${JSON.stringify(m)}\n`);
    send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } } });
    send({ jsonrpc: '2.0', method: 'notifications/initialized' });
    send({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    send({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'project_create', arguments: { title: 'Stdio', preset: 'small-band-40' } } });
    send('not json' as unknown as Out);
    await new Promise<void>((resolve, reject) => { const t = setTimeout(() => reject(new Error(`timed out with ${replies.length} replies`)), 60000); const check = setInterval(() => { if (replies.length >= 4) { clearInterval(check); clearTimeout(t); resolve(); } }, 20); });
    child.stdin.end();
    expect(replies.find(r => r.id === 1)!.result.serverInfo.name).toBe('squidware-mcp');
    expect(replies.find(r => r.id === 2)!.result.tools.length).toBeGreaterThan(40);
    expect(replies.find(r => r.id === 3)!.result.structuredContent.performers).toBe(40);
    expect(replies.some(r => r.error?.code === -32700 || r.error?.code === -32600)).toBe(true);
  }, 90000);
});

describe('round 5: voiced transitions, sequencing and repairs that offer a way through', () => {
  const corps = async () => {
    const { session } = await call('project_create', { title: 'Voiced', preset: 'dci-world-class-165' });
    await call('rules_set', { session, profile: 'dci-world-class' });
    return session;
  };
  const along = (session: string, set: number, prefix: RegExp) => { const p = sessionProject(session); return p.performers.filter(x => prefix.test(x.label)).map(x => ({ label: x.label, ...p.sets[set - 1].positions[x.id] })); };
  it('voices a drumline from where it stands and sequences the sections that still pass close', async () => {
    const session = await corps();
    await call('form_place', { session, set: 1, placements: [
      { members: 'battery', shape: { type: 'block', center: { x: 50, y: 18 }, columns: 5, interval: '2 steps' }, assign: 'battery' },
      { members: 'brass', shape: { type: 'block', center: { x: 50, y: 6 }, columns: 21, interval: '2 steps' } },
      { members: 'Guard', shape: { type: 'line', from: { x: 10, y: 48 }, to: { x: 90, y: 48 } } }] });
    await call('set_add', { session, counts: 24 });
    const line = { type: 'line', from: { x: 37, y: 28 }, to: { x: 63, y: 28 } };
    const plain = await call('form_preview', { session, set: 2, placements: [{ members: 'battery', shape: line, assign: 'battery' }] });
    // The voicing chosen passes no more people than the other drumline voicings, and the report says so.
    expect(plain.placements[0].voicing).toMatch(/Bass drums.*Snares.*Tenors|Tenors.*Snares.*Bass drums/);
    const [here, next] = [...String(plain.placements[0].voicing).matchAll(/(\d+) close pass/g)].map(m => Number(m[1]));
    expect(here).toBeLessThanOrEqual(next);
    const r = await call('form_place', { session, set: 2, sequence: true, placements: [{ members: 'battery', shape: line, assign: 'battery' }] });
    expect(r.sequence.applied).toBe(true);
    expect(r.sequence.closePassesAfter).toBeLessThan(r.sequence.closePassesBefore);
    expect(r.sequence.calls[0].tool).toBe('move_schedule');
    // Basses together, in voice order, from one end.
    const order = along(session, 2, /^(SD|TD|BD|CY)\d/).sort((a, b) => a.x - b.x).map(x => x.label);
    const bd = order.map((l, k) => [l, k] as const).filter(([l]) => l.startsWith('BD'));
    expect(bd[bd.length - 1][1] - bd[0][1]).toBe(4);
    expect(bd.map(([l]) => l).join()).toMatch(/^(BD1,BD2,BD3,BD4,BD5|BD5,BD4,BD3,BD2,BD1)$/);
    // What sequencing wrote is a hold or an early arrival on whole sections, as the analysis sees it.
    const a = await call('analysis_run', { session, set: 2 });
    expect(a.counts.danger).toBe(0);
    // move_schedule sequence: given sections leave in turn, or the tool picks the order.
    // A sequence that would make the move worse than the timing it has now is not written, even when asked for by name.
    const s2 = await fails('move_schedule', { session, set: 2, members: 'battery', pattern: 'sequence', sections: ['Snares', 'Tenors', 'Bass drums', 'Cymbals'], counts: 2 });
    expect(s2.message).toMatch(/would make the move into Set 2 worse \(close passes \d+ → \d+/);
    const auto = await call('move_schedule', { session, set: 2, members: 'battery', pattern: 'sequence' });
    expect(auto.closePassesAfter ?? auto.closePassesBefore).toBeLessThanOrEqual(auto.closePassesBefore);
    const bad = await fails('move_schedule', { session, set: 2, members: 'battery', pattern: 'sequence', sections: ['Snares', 'Tenors', 'Bass drums', 'Cymbals'], counts: 12 });
    expect(bad.message).toMatch(/would leave at count|over their limit/);
  }, 60000);
  it('reads a placed guard form in front of the band as a feature, and a ring split into parts as a frame', async () => {
    const session = await corps();
    const front = Array.from({ length: 12 }, (_, k) => `F${k + 1}`), back = Array.from({ length: 12 }, (_, k) => `F${k + 13}`);
    const band = [{ members: 'brass', shape: { type: 'arc', from: { x: 25, y: 30 }, to: { x: 75, y: 30 }, bulge: 2, ranks: 2, rankInterval: '2.6 steps' } },
      { members: 'battery', shape: { type: 'block', center: { x: 50, y: 20 }, columns: 5, interval: '2 steps' } },
      { members: ['Guard · rifles', 'Guard · sabres'], shape: { type: 'line', from: { x: 5, y: 10 }, to: { x: 5, y: 45 } } }];
    await call('form_place', { session, set: 1, placements: [...band,
      // Half the flags kneel front and centre while the other half frame the back: the front plate is a flag feature.
      { members: front, shape: { type: 'arc', from: { x: 42, y: 42 }, to: { x: 58, y: 42 }, bulge: 1 }, name: 'Front plate' },
      { members: back, shape: { type: 'line', from: { x: 15, y: 8 }, to: { x: 85, y: 8 } }, name: 'Back plate' }] });
    await call('set_add', { session, counts: 16 });
    await call('form_place', { session, set: 2, placements: [...band,
      { members: 'Guard · flags', shape: { type: 'union', mirror: true, counts: [6, 6], parts: [{ type: 'arc', center: { x: 50, y: 25 }, radiusX: 34, radiusY: 20, startAngle: 100, endAngle: 160 }, { type: 'arc', center: { x: 50, y: 25 }, radiusX: 34, radiusY: 20, startAngle: 200, endAngle: 260 }] }, name: 'Ring' }] });
    const c = await call('show_critique', { session });
    expect(c.sets.map((m: Out) => m.guard)).toEqual(['feature', 'frame']);
  }, 60000);
  it('words strides in one unit in both tools, catches a guard riding a ring, and reads forms placed as points', async () => {
    // A 6/8 move: analysis_run and drill_lint both speak in step sizes on the three-count step.
    const units = (await call('project_create', { title: 'Units', preset: 'dci-open-class-80' })).session;
    await call('timing_import', { session: units, source: { kind: 'sections', sections: [{ measures: 8, tempo: 72, meter: '4/4' }, { measures: 8, tempo: 168, meter: '6/8' }] } });
    await call('rules_set', { session: units, profile: 'dci-world-class' });
    await call('set_add', { session: units, counts: 32 });
    await call('form_place', { session: units, set: 2, placements: [{ members: 'Trumpets', shape: { type: 'line', from: { x: 40, y: 10 }, to: { x: 60, y: 10 } } }] });
    await call('set_add', { session: units, counts: 12 });
    await call('form_place', { session: units, set: 3, placements: [{ members: 'Trumpets', shape: { type: 'line', from: { x: 40, y: 22 }, to: { x: 60, y: 22 } } }] });
    const a = await call('analysis_run', { session: units, sets: [3] }), stride = a.findings.find((f: Out) => f.type === 'stride');
    expect(stride.message).not.toMatch(/steps per 5 yards/);
    expect(stride.message).toContain(`step ${stride.stepSize}, over the ${stride.allowedStepSize} allowed`);
    expect(stride.message).toMatch(/on 3-count steps/);
    const lint = (await call('drill_lint', { session: units, sets: [3] })).warnings.find((w: Out) => w.rule === 'step-size');
    expect(lint.severity).toBe('warning');
    expect(lint.rationale).toMatch(/take up to [\d.]+ to 5 .*allows steps up to [\d.]+ to 5 \([\d.]+ or more steps per 5 yards\)/);
    // Flags riding one ring round one interval a set for 128 counts are parked, as wind blocks nudged in place are.
    const { session } = await call('project_create', { title: 'Ride', sections: [{ name: 'Trumpets', count: 8, kind: 'brass' }, { name: 'Tubas', count: 8, kind: 'brass' }, { name: 'Snares', count: 8, kind: 'battery' }, { name: 'Flags', count: 12, kind: 'guard' }] });
    await call('rules_set', { session, profile: 'high-school' });
    const zig = Array.from({ length: 8 }, (_, k) => ({ x: 30 + 3 * k, y: k % 2 ? 22.5 : 20 }));
    await call('form_place', { session, set: 1, placements: [
      { members: 'Trumpets', shape: { type: 'points', points: Array.from({ length: 8 }, (_, k) => ({ x: 30 + 3 * k, y: 30 })) } },
      { members: 'Tubas', shape: { type: 'points', points: Array.from({ length: 8 }, (_, k) => { const t = (30 + k * 120 / 7) * Math.PI / 180; return { x: 40 + 8 * Math.cos(t), y: 10 + 8 * Math.sin(t) }; }) } },
      { members: 'Snares', shape: { type: 'points', points: zig } },
      { members: 'Flags', shape: { type: 'circle', center: { x: 75, y: 30 }, radius: 8 } }] });
    for (let k = 2; k <= 9; k++) {
      await call('set_add', { session, counts: 16 });
      await call('move_transform', { session, set: k, members: 'Flags', op: 'rotate', degrees: 30, pivot: { x: 75, y: 30 } });
      await call('move_transform', { session, set: k, members: ['Trumpets', 'Tubas', 'Snares'], op: 'translate', side2: k % 2 ? -4 : 4 });
    }
    const ride = (await call('drill_lint', { session })).warnings.filter((w: Out) => w.rule === 'section-static' && /Flags ride/.test(w.rationale));
    expect(ride).toHaveLength(1);
    // Dots placed as points have no live form; the critique reads them from where they stand.
    const c = await call('show_critique', { session });
    expect(c.sets[0].forms).toEqual(expect.arrayContaining(['line', 'arc', 'zig-zag']));
    expect(c.sets[0].forms).not.toContain('free (text or points)');
  }, 60000);
  it('says once when a value changed meaning, and every time a parameter is ignored', async () => {
    const fresh = createServer(process.cwd());
    const run = async (name: string, args: Record<string, unknown>) => { const r = await fresh.call(name, args) as { content: { text: string }[]; structuredContent: Out; isError?: boolean }; return { text: r.content[0].text.split('\n')[0], data: r.structuredContent }; };
    const session = (await run('project_create', { title: 'Notices', preset: 'dci-open-class-80' })).data.session;
    await run('set_add', { session, counts: 16 });
    const keep = { members: 'Trumpets', shape: { type: 'line', center: '50, front hash', length: 16 }, assign: 'keep-order', sectionOrder: ['Trumpets'] };
    const first = await run('form_preview', { session, set: 2, placements: [keep] });
    expect(first.data.notices.join(' ')).toMatch(/"keep-order" changed meaning/);
    expect(first.data.notices.join(' ')).toMatch(/placements\[0\]: assign "keep-order" does not read "sectionOrder"/);
    expect(first.text).toMatch(/Notice: /);
    // The meaning change is told once per connection; the ignored parameter every time.
    const again = await run('form_preview', { session, set: 2, placements: [keep] });
    expect(again.data.notices.join(' ')).not.toMatch(/changed meaning/);
    expect(again.data.notices).toHaveLength(1);
    const turn = await run('move_transform', { session, set: 2, members: 'Trumpets', op: 'translate', forward: 2, degrees: 30 });
    expect(turn.data.notices[0]).toMatch(/op "translate" does not read "degrees"/);
    const wave = await run('move_schedule', { session, set: 2, members: 'Trumpets', pattern: 'ripple', counts: 1, spread: 4 });
    expect(wave.data.notices.join(' ')).toMatch(/counts and spread both given: spread .* was used/);
    const clean = await run('move_schedule', { session, set: 2, members: 'Trumpets', pattern: 'late', counts: 2 });
    expect(clean.data.notices).toBeUndefined();
  }, 60000);
  it('says what keeping sections together costs when they stand split', async () => {
    const { session } = await call('project_create', { title: 'Split', sections: [{ name: 'Trumpets', count: 8, label: 'T', kind: 'brass' }, { name: 'Tubas', count: 8, label: 'B', kind: 'brass' }] });
    // Trumpets and tubas alternate along one line; moving straight forward into a line keeps everyone clear.
    const dots: Record<string, unknown> = {};
    for (let k = 0; k < 16; k++) dots[k % 2 ? `B${(k + 1) / 2}` : `T${k / 2 + 1}`] = { x: 35 + 2 * k, y: 20 };
    await call('dots_set', { session, set: 1, dots });
    await call('set_add', { session, counts: 16 });
    const r = await call('form_preview', { session, set: 2, placements: [{ members: 'brass', shape: { type: 'line', from: { x: 35, y: 30 }, to: { x: 65, y: 30 } }, assign: 'voiced' }] });
    expect(r.placements[0].voicing).toMatch(/sections free to mix \(nearest dot, as min-travel\) would pass 0 close pass/);
  }, 60000);
  it('keeps the bass line whole from the centre out, and says when a block splits it over rows', async () => {
    const session = await corps();
    await call('form_place', { session, set: 1, placements: [{ members: 'battery', shape: { type: 'block', center: { x: 50, y: 15 }, columns: 6, interval: '2 steps' }, assign: 'battery' }] });
    await call('set_add', { session, counts: 32 });
    const r = await call('form_preview', { session, set: 2, placements: [{ members: 'battery', shape: { type: 'line', from: { x: 35, y: 25 }, to: { x: 65, y: 25 } }, assign: 'voiced', order: 'center-out' }] });
    expect(r.placements[0].voicing).toMatch(/Bass drums/);
    await call('form_place', { session, set: 2, placements: [{ members: 'battery', shape: { type: 'line', from: { x: 35, y: 25 }, to: { x: 65, y: 25 } }, assign: 'voiced', order: 'center-out' }] });
    const line = along(session, 2, /^(SD|TD|BD|CY)\d/).sort((a, b) => a.x - b.x).map(x => x.label);
    const bd = line.map((l, k) => [l, k] as const).filter(([l]) => l.startsWith('BD'));
    expect(bd[bd.length - 1][1] - bd[0][1]).toBe(bd.length - 1);
    expect(bd.map(([l]) => l).join()).toMatch(/^(BD1,BD2,BD3,BD4,BD5|BD5,BD4,BD3,BD2,BD1)$/);
    const block = await call('form_preview', { session, set: 2, placements: [{ members: 'battery', shape: { type: 'block', center: { x: 50, y: 20 }, columns: 4, interval: '2 steps' }, assign: 'battery' }] });
    expect(block.placements[0].voicing).toMatch(/Bass drums straddle 2 rows \(5 on rows of 4: the 15 snares and tenors ahead of them end mid-row\): place the bass line as its own line/);
    // A scatter has no rows to straddle.
    const scatter = await call('form_preview', { session, set: 2, placements: [{ members: 'battery', shape: { type: 'scatter', region: { type: 'rectangle', from: { x: 30, y: 10 }, to: { x: 70, y: 25 } }, spacing: '2.6 steps', seed: 'drums' }, assign: 'voiced' }] });
    expect(scatter.placements[0].voicing ?? '').not.toMatch(/straddle/);
  }, 60000);
  it('closes the last few percent of a step with a nudge of the dot', async () => {
    const { session } = await call('project_create', { title: 'Nudge', sections: [{ name: 'Trumpets', count: 2, label: 'T', kind: 'brass' }] });
    await call('rules_set', { session, profile: 'high-school' });
    await call('dots_set', { session, set: 1, dots: { T1: { x: 40, y: 10 }, T2: { x: 60, y: 10 } } });
    await call('set_add', { session, counts: 16 });
    await call('dots_set', { session, set: 2, dots: { T1: { x: 40, y: 30.28 }, T2: { x: 60, y: 10 } } });
    expect((await call('analysis_run', { session, set: 2 })).counts.stride).toBe(1);
    const r = await call('repair_suggest', { session, set: 2 });
    const nudge = r.suggestions.find((x: Out) => x.strategy === 'nudge');
    expect(nudge.description).toMatch(/T1's dot comes 0\.\d+ yd closer along the travel/);
    await call('repair_apply', { session, suggestion: nudge.id });
    expect((await call('analysis_run', { session, set: 2 })).counts.stride).toBe(0);
  }, 60000);
  it('offers the nudges for two members together in one suggestion', async () => {
    const { session } = await call('project_create', { title: 'Nudges', sections: [{ name: 'Trumpets', count: 3, label: 'T', kind: 'brass' }] });
    await call('rules_set', { session, profile: 'high-school' });
    await call('dots_set', { session, set: 1, dots: { T1: { x: 30, y: 10 }, T2: { x: 50, y: 10 }, T3: { x: 70, y: 10 } } });
    await call('set_add', { session, counts: 16 });
    await call('dots_set', { session, set: 2, dots: { T1: { x: 30, y: 30.28 }, T2: { x: 50, y: 30.4 }, T3: { x: 70, y: 10 } } });
    expect((await call('analysis_run', { session, set: 2 })).counts.stride).toBe(2);
    const raw = await server.call('repair_suggest', { session, set: 2 }) as Out, r = raw.structuredContent;
    const both = r.suggestions.find((x: Out) => x.strategy === 'combined');
    expect(both.description).toMatch(/^T\d's dot comes 0\.\d+ yd closer along the travel; T\d's dot comes 0\.\d+ yd closer along the travel$/);
    expect(both.strideAfter).toBe(0);
    expect(r.suggestions[0].id).toBe(both.id);
    expect(raw.content[0].text).toMatch(/best: T\d's dot comes .*; T\d's dot comes .* \(2 finding\(s\) → 0 finding\(s\)\)/);
    await call('repair_apply', { session, suggestion: both.id });
    expect((await call('analysis_run', { session, set: 2 })).counts.stride).toBe(0);
  }, 60000);
  it('says when a transform replaces placed dots, voices Set 1 without a move, and fits the last set honestly', async () => {
    const session = await corps();
    const opening = await call('form_place', { session, set: 1, placements: [{ members: 'battery', shape: { type: 'line', from: { x: 35, y: 15 }, to: { x: 65, y: 15 } }, assign: 'battery' }] });
    expect(opening.placements[0].voicing).toMatch(/in the order the sections stand \(Set 1 has no move into it\)/);
    await call('set_add', { session, counts: 16 });
    await call('form_place', { session, set: 2, placements: [{ members: 'battery', shape: { type: 'arc', from: { x: 38, y: 22 }, to: { x: 62, y: 22 }, bulge: 3 } }] });
    const moved = await call('move_transform', { session, set: 2, members: 'battery', op: 'translate', forward: 2 });
    expect(JSON.stringify(moved)).toMatch(/replaced the dots 24 of them had in Set 2 .*use dots_shift/);
    // The last set has no next set: the halfway option lands the form in a set added after it.
    const far = await call('form_preview', { session, set: 2, placements: [{ members: 'battery', shape: { type: 'line', from: { x: 35, y: 50 }, to: { x: 65, y: 50 } }, fit: true }] });
    const options = JSON.stringify(far.placements[0].fitOptions);
    expect(options).toMatch(/a set added after this one/);
    expect(options).toMatch(/the show runs \d+ counts longer/);
  }, 60000);
  it('borrows counts from the move before so a development has room', async () => {
    const session = await corps();
    await call('form_place', { session, set: 1, placements: [{ members: 'brass', shape: { type: 'line', from: { x: 15, y: 10 }, to: { x: 85, y: 10 }, ranks: 2 } }] });
    await call('set_add', { session, counts: 32 });
    await call('set_add', { session, counts: 16 });
    const place = [{ members: 'brass', shape: { type: 'line', from: { x: 15, y: 29.5 }, to: { x: 85, y: 29.5 }, ranks: 2 } }];
    const refused = await fails('staggered_development', { session, set: 3, placements: place });
    expect(refused.message).toMatch(/No room to develop 6 sections in turn a count apart .*Ways through \(each checked\): borrow: 5 \(Set 2 then arrives 5 counts earlier, on beat 4 of m7.*; borrow: 8 keeps the downbeat \(Set 2 arrives on the downbeat of m7.*bring the picture nearer \(not tried: it is a new picture\).*about [\d.]+ yd shorter/);
    const raw = await server.call('staggered_development', { session, set: 3, placements: place, borrow: 8 }) as Out;
    expect(raw.content[0].text).toMatch(/\(over 24 counts: Set 2 now arrives 8 counts earlier, on the downbeat of m7\)/);
    const r = raw.structuredContent;
    expect(r.groups.length).toBeGreaterThan(2);
    expect(sessionProject(session).moves.map(m => m.counts)).toEqual([24, 24]);
    const ends = r.groups.map((g: Out) => Number(String(g.travels).split('–')[1]));
    expect(new Set(ends).size).toBe(ends.length);
    expect((await call('analysis_run', { session })).counts.stride).toBe(0);
  }, 60000);
  it('lands long trips after their turn, and keeps cues on their counts when a development splits or borrows', async () => {
    const session = await corps();
    await call('form_place', { session, set: 1, placements: [{ members: 'brass', shape: { type: 'line', from: { x: 15, y: 10 }, to: { x: 85, y: 10 }, ranks: 2 } }] });
    await call('set_add', { session, counts: 32 });
    await call('set_add', { session, counts: 32 });
    // From the outside in, the ends of a block land first, but those who travel farthest land after their turn.
    const block = [{ members: ['Sopranos', 'Mellophones'], shape: { type: 'block', center: { x: 50, y: 26 }, columns: 20, interval: '4 steps' }, assign: 'min-travel', name: 'Core' }];
    const g = await call('staggered_development', { session, set: 2, placements: block, style: 'grow', order: 'outside-in', force: true });
    expect(g.outOfTurn.length).toBeGreaterThan(0);
    expect(g.text ?? JSON.stringify(g)).toBeTruthy();
    // Cues timed in a move keep their counts in the show when sets are written at the arrivals.
    await call('visual_cue', { session, set: 3, members: 'Sopranos', cue: 'horns-up', start: 20, end: 24, angle: 30 });
    await call('visual_cue', { session, set: 3, members: 'Tubas', cue: 'horns-up', start: 2, end: 6, angle: 30 });
    const before = sessionProject(session), at = (p: typeof before, c: Out) => p.moves.slice(0, c.set - 2).reduce((a, m) => a + m.counts, 0) + c.start;
    const scoreBefore = (await call('visual_score', { session })).cues as Out[];
    const r = await call('staggered_development', { session, set: 3, sets: true, force: true, placements: [{ members: 'brass', shape: { type: 'arc', from: { x: 22, y: 38 }, to: { x: 78, y: 38 }, bulge: 5, ranks: 2 }, name: 'Bow' }] });
    expect(r.sets.length).toBeGreaterThan(0);
    const after = sessionProject(session), scoreAfter = (await call('visual_score', { session })).cues as Out[];
    expect(scoreAfter.length).toBe(scoreBefore.length);
    // Each keeps its count, unless it crossed a new set boundary: then it moved whole into one move and is reported.
    const kept = scoreBefore.map(c => at(before, c)).filter(t => scoreAfter.some(c => at(after, c) === t)).length;
    expect(kept + (r.cuesMoved?.length ?? 0)).toBe(scoreBefore.length);
    expect(scoreAfter.map(c => c.end - c.start).sort()).toEqual(scoreBefore.map(c => c.end - c.start).sort());
    // Borrowing counts moves the cues in the move before into the developed move where their counts now fall.
    await call('set_add', { session, counts: 16 });
    await call('set_add', { session, counts: 16 });
    const last = after.sets.length + 2;
    await call('visual_cue', { session, set: last - 1, members: 'Sopranos', cue: 'horns-up', start: 14, end: 16, angle: 20 });
    const before2 = sessionProject(session), score2 = (await call('visual_score', { session })).cues as Out[];
    const b = await call('staggered_development', { session, set: last, borrow: 4, placements: [{ members: 'brass', shape: { type: 'line', from: { x: 20, y: 30 }, to: { x: 80, y: 30 }, ranks: 2 } }], force: true });
    expect(b.cuesMoved ?? []).toEqual([]);
    const after2 = sessionProject(session), score2b = (await call('visual_score', { session })).cues as Out[];
    expect(score2b.map(c => at(after2, c)).sort((x, y) => x - y)).toEqual(score2.map(c => at(before2, c)).sort((x, y) => x - y));
    expect(score2b.some(c => c.set === last && c.start === 2 && c.end === 4)).toBe(true);
    // set_add inside a move splits it and keeps the cues on their counts too.
    await call('set_add', { session, after: last - 1, arriveAt: { count: after2.moves.slice(0, last - 2).reduce((a, m) => a + m.counts, 0) + 4 } });
    expect(sessionProject(session).moves.reduce((a, m) => a + m.counts, 0)).toBe(after2.moves.reduce((a, m) => a + m.counts, 0));
    const after3 = sessionProject(session), score3 = (await call('visual_score', { session })).cues as Out[];
    expect(score3.map(c => at(after3, c)).sort((x, y) => x - y)).toEqual(score2b.map(c => at(after2, c)).sort((x, y) => x - y));
  }, 90000);
  it('splits sections into mirrored halves on a symmetric form and picks the order from the centre out', async () => {
    const session = await corps();
    // Low brass in mirrored runs, from the centre out: euphoniums, tubas, trombones, baritones.
    await call('form_place', { session, set: 1, placements: [{ members: ['Tubas', 'Euphoniums', 'Baritones', 'Trombones'], shape: { type: 'line', from: { x: 20, y: 20 }, to: { x: 80, y: 20 } }, assign: 'section-runs', order: 'center-out', sectionOrder: ['Euphoniums', 'Tubas', 'Trombones', 'Baritones'] },
      { members: ['Sopranos', 'Mellophones'], shape: { type: 'block', center: { x: 50, y: 8 }, columns: 20, interval: '2 steps' } }, { members: 'battery', shape: { type: 'block', center: { x: 50, y: 40 }, columns: 6 } },
      { members: 'Guard', shape: { type: 'line', from: { x: 10, y: 50 }, to: { x: 90, y: 50 } } }] });
    await call('set_add', { session, counts: 16 });
    const r = await call('form_place', { session, set: 2, placements: [{ members: ['Tubas', 'Euphoniums', 'Baritones', 'Trombones'], shape: { type: 'arc', from: { x: 25, y: 28 }, to: { x: 75, y: 28 }, bulge: 4 }, assign: 'voiced', name: 'Low' }] });
    expect(r.placements[0].voicing).toMatch(/^Euphoniums, Tubas, Trombones, Baritones from the centre out: 0 close pass/);
    expect((await call('analysis_run', { session, set: 2 })).total).toBe(0);
  }, 60000);
  it('keeps whole sections in ranks, the sections in front taking the front rank', async () => {
    const session = await corps();
    await call('form_place', { session, set: 1, placements: [{ members: 'brass', shape: { type: 'block', center: { x: 50, y: 20 }, columns: 14, interval: '2 steps' }, assign: 'section-layers', sectionOrder: ['Mellophones', 'Sopranos', 'Euphoniums', 'Baritones', 'Trombones', 'Tubas'] }] });
    await call('set_add', { session, counts: 24 });
    const r = await call('form_place', { session, set: 2, placements: [{ members: 'brass', shape: { type: 'arc', from: { x: 20, y: 34 }, to: { x: 80, y: 34 }, bulge: 6, ranks: 2, rankInterval: '2 steps' }, assign: 'voiced' }] });
    expect(r.placements[0].voicing).toMatch(/rank 1 [^;]*Mellophones[^;]*; rank 2/);
    expect(r.placements[0].voicing).toMatch(/rank 1 [^;]*Sopranos[^;]*; rank 2/);
    const p = sessionProject(session), rankOf = (id: string) => p.sets[1].liveFormations!.find(f => f.members.some(m => m.performerId === id))!.name;
    for (const sec of p.sections.filter(s2 => ['Sopranos', 'Mellophones', 'Tubas', 'Euphoniums', 'Baritones', 'Trombones'].includes(s2.name))) expect(new Set(p.performers.filter(x => x.sectionId === sec.id).map(x => rankOf(x.id))).size).toBe(1);
    expect(await fails('form_place', { session, set: 2, placements: [{ members: 'Tubas', shape: { type: 'line', from: { x: 20, y: 30 }, to: { x: 40, y: 30 }, ranks: 2 }, assign: 'voiced' }] })).toMatchObject({ message: expect.stringMatching(/2 ranks need at least 2 sections/) });
  }, 60000);
  it('sequences two placements whose paths cross instead of saying no local fix helps', async () => {
    const session = await corps();
    await call('form_place', { session, set: 1, placements: [
      { members: 'Cymbals', shape: { type: 'line', from: { x: 43, y: 20 }, to: { x: 47, y: 20 } }, name: 'Cymbals' },
      { members: 'Tenors', shape: { type: 'line', from: { x: 50, y: 27 }, to: { x: 50, y: 22.5 } }, name: 'Tenors' },
      { members: ['Snares', 'Bass drums'], shape: { type: 'line', from: { x: 60, y: 30 }, to: { x: 75, y: 30 } } },
      { members: 'brass', shape: { type: 'block', center: { x: 50, y: 6 }, columns: 21, interval: '2 steps' } },
      { members: 'Guard', shape: { type: 'line', from: { x: 10, y: 48 }, to: { x: 90, y: 48 } } }] });
    await call('set_add', { session, counts: 32 });
    await call('form_place', { session, set: 2, placements: [
      { members: 'Cymbals', shape: { type: 'line', from: { x: 53, y: 20 }, to: { x: 57, y: 20 } }, name: 'Cymbals' },
      { members: 'Tenors', shape: { type: 'line', from: { x: 50, y: 17.5 }, to: { x: 50, y: 13 } }, name: 'Tenors' }] });
    const r = await call('repair_suggest', { session, set: 2 });
    const best = r.suggestions[0];
    expect(best.strategy).toBe('sequence');
    expect(best.description).toMatch(/Tenors hold \d+|Cymbals hold \d+/);
    expect(best.dangerAfter).toBe(0);
    expect(best.findingsAfter).toBe(0);
    await call('repair_apply', { session, suggestion: best.id });
    expect((await call('analysis_run', { session, set: 2 })).total).toBe(0);
  }, 60000);
  const drumCorps = async (counts: number) => {
    const session = await corps();
    await call('form_place', { session, set: 1, placements: [
      { members: 'battery', shape: { type: 'block', center: { x: 50, y: 20 }, columns: 6, interval: '2 steps' }, assign: 'battery' },
      { members: 'brass', shape: { type: 'block', center: { x: 50, y: 6 }, columns: 21, interval: '2 steps' } },
      { members: 'Guard', shape: { type: 'line', from: { x: 10, y: 50 }, to: { x: 90, y: 50 } } }] });
    await call('set_add', { session, counts });
    return session;
  };
  const drumArc = { type: 'arc', from: { x: 44, y: 26 }, to: { x: 56, y: 26 }, bulge: 1.5, toward: 'front', ranks: 2, rankInterval: 2 };
  it('stages a feature its own placement would spoil by finding a way through, and says which', async () => {
    const session = await drumCorps(12);
    const r = await call('feature_stage', { session, set: 2, members: ['Snares', 'Tenors', 'Bass drums'], shape: drumArc, assign: 'section-ranks', rankSections: [['Snares'], ['Bass drums', 'Tenors']] });
    expect(r.after.danger).toBe(0);
    expect(r.sequence).toBeTruthy();
    const a = await call('analysis_run', { session, set: 2 });
    expect(a.counts.danger).toBe(0);
    // The sections that hold or arrive early carry the timing; snares stay in the front rank.
    const p = sessionProject(session), snares = p.performers.filter(x => x.label.startsWith('SD')).map(x => p.sets[1].positions[x.id].y);
    const back = p.performers.filter(x => /^(TD|BD)/.test(x.label)).map(x => p.sets[1].positions[x.id].y);
    expect(Math.min(...snares)).toBeGreaterThan(Math.max(...back) - 1e-6);
  }, 60000);
  it('refuses with checked options, each with its call, and names the cause in the picture it comes from', async () => {
    const session = await drumCorps(8);
    const before = JSON.stringify(sessionProject(session).sets[1].positions);
    const r = await server.call('feature_stage', { session, set: 2, members: ['Snares', 'Tenors', 'Bass drums'], shape: drumArc, assign: 'section-ranks', rankSections: [['Snares'], ['Bass drums', 'Tenors']] }) as { content: { text: string }[]; structuredContent: Out };
    const text = r.content[0].text, data = r.structuredContent;
    expect(text).toMatch(/^Nothing changed/);
    expect(text).toMatch(/stand mixed in the same rows/);
    expect(data.options.length).toBeGreaterThan(0);
    expect(data.options[0].call.tool).toBe('feature_stage');
    expect(data.options[0].after.danger).toBeLessThan(data.after.danger);
    expect(JSON.stringify(sessionProject(session).sets[1].positions)).toBe(before);
    // Following the first option's call with force keeps what it promised.
    const follow = await call('feature_stage', { session, ...data.options[0].call.args, force: true });
    expect(follow.after.danger).toBe(data.options[0].after.danger);
  }, 60000);
  it('offers the counts a move needs and a halfway picture when fit cannot reach a form', async () => {
    const session = await corps();
    await call('form_place', { session, set: 1, placements: [{ members: 'Sopranos', shape: { type: 'line', from: { x: 35, y: 4 }, to: { x: 65, y: 4 } } },
      { members: { include: 'everyone', exclude: 'Sopranos' }, shape: { type: 'block', center: { x: 15, y: 25 }, columns: 14, interval: '2 steps' } }] });
    await call('set_add', { session, counts: 8 });
    await call('set_add', { session, counts: 32 });
    const far = { members: 'Sopranos', shape: { type: 'arc', from: { x: 35, y: 40 }, to: { x: 65, y: 40 }, bulge: 3 }, fit: true };
    const r = await call('form_preview', { session, set: 2, placements: [far] });
    const opts = r.placements[0].fitOptions;
    expect(r.placements[0].fit).toMatch(/left where asked/);
    const counts = opts.find((o: Out) => /^lengthen the move/.test(o.change));
    expect(counts.calls[0]).toMatchObject({ tool: 'set_update', args: { set: 2 } });
    expect(counts.calls[0].args.counts).toBeGreaterThan(8);
    // Borrowing the counts from the next move keeps later sets where they are.
    const borrow = opts.find((o: Out) => /^take \d+ counts from the move into Set 3/.test(o.change));
    expect(borrow.calls[1].args.set).toBe(3);
    const half = opts.find((o: Out) => /each member as far toward their dot/.test(o.change));
    expect(half.calls[0].args.placements[0].fit).toBe('halfway');
    // Halfway: one fraction for everyone, within the stride limit, and the form lands in the next set.
    const h = await call('form_place', { session, set: 2, placements: [{ ...far, fit: 'halfway' }] });
    expect(h.placements[0].fit).toMatch(/^halfway: everyone \d+% of the way/);
    expect((await call('analysis_run', { session, set: 2 })).counts.stride).toBe(0);
    const p = sessionProject(session), s1 = p.sets[0].positions, s2 = p.sets[1].positions, ys = p.performers.filter(x => x.label.startsWith('S') && !x.label.startsWith('SD')).map(x => (s2[x.id].y - s1[x.id].y));
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(36);
    await call('form_place', { session, set: 3, placements: [{ ...far, fit: false }] });
    expect((await call('analysis_run', { session, set: 3 })).counts.stride).toBe(0);
  }, 60000);
  it('splits a move when a set is added inside it, so later sets keep their arrival', async () => {
    const session = await corps();
    await call('form_place', { session, set: 1, placements: [{ members: 'brass', shape: { type: 'line', from: { x: 20, y: 10 }, to: { x: 80, y: 10 }, ranks: 2 } }] });
    await call('set_add', { session, counts: 16 });
    await call('move_transform', { session, set: 2, members: 'brass', op: 'translate', forward: 16 });
    await call('set_add', { session, counts: 8 });
    const before = sessionProject(session), arrive3 = 24;
    const r = await call('set_add', { session, after: 1, arriveAt: { count: 8 }, name: 'Halfway' });
    expect(r.split).toEqual({ counts: 8, rest: 8 });
    const p = sessionProject(session);
    expect(p.sets.length).toBe(before.sets.length + 1);
    expect(p.moves.slice(0, 3).map(m => m.counts)).toEqual([8, 8, 8]);
    expect(p.moves.slice(0, 3).reduce((a, m) => a + m.counts, 0)).toBe(arrive3);
    const id = p.performers.find(x => x.label === 'S1')!.id;
    expect(p.sets[1].positions[id].y).toBeCloseTo((p.sets[0].positions[id].y + p.sets[2].positions[id].y) / 2, 5);
  }, 60000);
  it('splits a move in a show with props, by hand and by a development', async () => {
    const session = await corps();
    await call('props_add', { session, name: 'Rock', at: { x: 70, y: 8 }, width: 4, depth: 3, height: 1.5 });
    await call('form_place', { session, set: 1, placements: [{ members: 'brass', shape: { type: 'line', from: { x: 15, y: 18 }, to: { x: 85, y: 18 }, ranks: 2 }, name: 'Line' }] });
    await call('set_add', { session, counts: 32, name: 'Bloom' });
    await call('form_place', { session, set: 2, placements: [{ members: 'brass', shape: { type: 'arc', from: { x: 22, y: 30 }, to: { x: 78, y: 30 }, bulge: 5, ranks: 2 }, name: 'Arc' }] });
    // The prop keeps one schedule through the new set; the picture there is the move as it stood at count 16.
    const split = await call('set_add', { session, after: 1, arriveAt: { count: 16 }, name: 'Half' });
    expect(split.set.number).toBe(2);
    let p = sessionProject(session);
    expect(p.sets).toHaveLength(3);
    expect(p.sets.every(set => typeof set.staging === 'object')).toBe(true);
    // A development that writes a set at each arrival works with the prop too.
    await call('set_add', { session, counts: 32, name: 'Wave' });
    const r = await call('staggered_development', { session, set: 4, sets: true, placements: [{ members: 'brass', shape: { type: 'line', from: { x: 20, y: 40 }, to: { x: 80, y: 40 }, ranks: 2 }, name: 'Front' }] });
    p = sessionProject(session);
    expect(r.sets.length).toBeGreaterThan(0);
    expect(p.sets.length).toBe(4 + r.sets.length);
    expect(p.sets.every(set => typeof set.staging === 'object')).toBe(true);
  }, 60000);
  it('develops a picture section by section over a phrase and writes a set at each arrival', async () => {
    const session = await corps();
    await call('form_place', { session, set: 1, placements: [
      { members: 'brass', shape: { type: 'line', from: { x: 15, y: 18 }, to: { x: 85, y: 18 }, ranks: 2 }, assign: 'voiced', name: 'Line' },
      { members: 'battery', shape: { type: 'block', center: { x: 50, y: 6 }, columns: 6 }, assign: 'battery', name: 'Battery' },
      { members: 'Guard', shape: { type: 'line', from: { x: 10, y: 50 }, to: { x: 90, y: 50 } }, name: 'Guard' }] });
    await call('set_add', { session, counts: 32, name: 'Bloom' });
    const r = await call('staggered_development', { session, set: 2, placements: [{ members: 'brass', shape: { type: 'arc', from: { x: 22, y: 30 }, to: { x: 78, y: 30 }, bulge: 5, ranks: 2 }, assign: 'voiced', name: 'Bloom' }], sets: true });
    const ends = r.groups.map((g: Out) => Number(String(g.travels).split('–')[1]));
    expect(ends).toEqual([...ends].sort((a, b) => a - b));
    expect(ends[ends.length - 1]).toBe(32);
    expect(new Set(ends).size).toBe(ends.length);
    expect(r.closePasses.developed).toBeLessThanOrEqual(r.closePasses.together);
    expect(r.sets).toHaveLength(r.groups.length - 1);
    const p = sessionProject(session), dest = p.sets.length - 1;
    expect(p.moves.reduce((a, m) => a + m.counts, 0)).toBe(32);
    expect(p.sets[1].name).toBe(`Bloom · ${r.groups[0].group} in`);
    // The first section to arrive stands on its final dots in the first arrival set; nobody steps over the limit.
    const first = p.performers.filter(x => p.sections.find(sec => sec.id === x.sectionId)!.name === r.groups[0].group);
    for (const x of first) expect(dist2(p.sets[1].positions[x.id], p.sets[dest].positions[x.id])).toBeLessThan(1e-6);
    const a = await call('analysis_run', { session });
    expect(a.counts.stride).toBe(0);
    expect(a.counts.danger).toBe(0);
    // A form grows member by member from its centre out.
    await call('set_add', { session, counts: 24, name: 'Star' });
    const star = [{ members: ['Sopranos', 'Mellophones'], shape: { type: 'circle', center: { x: 50, y: 30 }, radius: 10 }, name: 'Star' }];
    // 40 members cannot land one by one a count apart in 24 counts: they land in small groups, a whole count apart.
    const g = await call('staggered_development', { session, set: dest + 2, placements: star, style: 'grow' });
    expect(g.by).toBe('member');
    expect(g.groups).toHaveLength(40);
    expect(g.size).toBeGreaterThan(1);
    expect(g.gap).toBeGreaterThanOrEqual(1);
    const lands = [...new Set(g.groups.map((x: Out) => Number(String(x.travels).split('–')[1])))] as number[];
    expect(lands.length).toBe(g.arrivals);
    expect(lands.every(t => Number.isInteger(t))).toBe(true);
    expect(g.closePasses.lintAfter).toBeLessThanOrEqual(g.closePasses.lintBefore);
    await expect(call('staggered_development', { session, set: dest + 2, members: 'Tubas' })).rejects.toThrow(/Nobody to develop/);
  }, 60000);
  it('phrases the guard in parts: a feature leads, the frame holds, answers throw ahead, tosses fit the tempo and the beats', async () => {
    const session = await corps();
    await call('timing_import', { session, source: { kind: 'sections', sections: [{ label: 'A', measures: 6, meter: '4/4', tempo: 174 }, { label: 'B', measures: 4, meter: '7/8', tempo: 160, grouping: [2, 2, 3] }, { label: 'C', measures: 4, meter: '4/4', tempo: 152 }] } });
    await call('form_place', { session, set: 1, placements: [{ members: 'brass', shape: { type: 'line', from: { x: 15, y: 18 }, to: { x: 85, y: 18 }, ranks: 2 } },
      { members: 'Guard · flags', shape: { type: 'line', from: { x: 30, y: 40 }, to: { x: 70, y: 40 } } }, { members: ['Guard · rifles', 'Guard · sabres'], shape: { type: 'line', from: { x: 10, y: 8 }, to: { x: 90, y: 8 } } }] });
    await call('set_add', { session, arriveAt: { mark: 'B' } });
    await call('set_add', { session, arriveAt: { mark: 'C' } });
    await call('set_add', { session, counts: 16 });
    // A soloist's toss already written does not keep the rifles from being phrased: the soloist sits out what it overlaps.
    await call('visual_cue', { session, set: 2, members: 'R1', cue: 'toss', toss: 'single', start: 8, end: 12 });
    const r = await call('guard_phrase', { session, set: 2, through: 4 });
    const parts = (set: number) => Object.fromEntries(r.written.filter((w: Out) => w.set === set).map((w: Out) => [w.section, w]));
    expect(parts(2)['Guard · flags'].voice).toBe('lead');
    expect(parts(2)['Guard · rifles'].voice).toBe('support');
    expect(r.around.length).toBeGreaterThan(0);
    // The frame never tosses over the feature, except in the layered arrival of the last set.
    for (const set of [2, 3]) for (const sec of ['Guard · rifles', 'Guard · sabres']) expect(parts(set)[sec].cues.some((c: string) => /toss/.test(c))).toBe(false);
    expect(parts(4)['Guard · rifles'].cues.some((c: string) => /toss/.test(c))).toBe(true);
    expect(r.summary ?? '').toBeDefined();
    // Every toss has its air time at the tempo; cues in 7/8 start on the beat groups (2+2+3).
    const score = (await call('visual_score', { session })).cues as Out[];
    const tempo: Record<number, number> = { 2: 174, 3: 160, 4: 152 }, air: Record<string, number> = { single: .7, double: 1.2, triple: 1.7, quad: 2.2 };
    const count = (labels: string) => labels.split(', ').reduce((n, part) => { const m = /^([A-Z]+)(\d+)-[A-Z]+(\d+)$/.exec(part); return n + (m ? Number(m[3]) - Number(m[2]) + 1 : 1); }, 0);
    const tossed = score.filter(x => / toss (single|double|triple|quad)/.test(x.cue));
    expect(tossed.length).toBeGreaterThan(3);
    for (const c of tossed) {
      const kind = / toss (\w+)/.exec(c.cue)![1], each = c.end - c.start - Number((/ripple ([\d.]+)/.exec(c.cue) ?? [])[1] ?? 0) * (count(c.performers) - 1);
      expect(each * 60 / tempo[c.set]).toBeGreaterThanOrEqual(air[kind] - 1e-6);
    }
    for (const c of score.filter(x => x.set === 3)) expect([0, 2, 4].includes(c.start % 7) || c.start === 0).toBe(true);
    // With no feature, the others answer: their tosses come before the lead's, never on the same counts.
    await call('guard_phrase', { session, set: 2, through: 3, replace: true, members: 'Guard · flags', phrase: [{ cue: 'flag-up', counts: 8 }] });
    await call('form_place', { session, set: 3, placements: [{ members: 'Guard · flags', shape: { type: 'line', from: { x: 30, y: 4 }, to: { x: 70, y: 4 } } }] });
    const a = await call('guard_phrase', { session, set: 3, replace: true });
    const tosses = (sec: string) => a.written.find((w: Out) => w.section === sec).cues.filter((c: string) => /toss/.test(c)).map((c: string) => c.split(' ')[0]);
    expect(a.written.find((w: Out) => w.section === 'Guard · rifles').voice).toBe('answer');
    for (const t of tosses('Guard · rifles')) expect(tosses('Guard · flags')).not.toContain(t);
  }, 90000);
  it('phrases the winds in parts: the melody plays to the box, the accompaniment sweeps, the tacet move, the guard’s tosses stay clear', async () => {
    const session = await corps();
    await call('timing_import', { session, source: { kind: 'sections', sections: ['A', 'B', 'C', 'D'].map(label => ({ label, measures: 4, meter: '4/4', tempo: 150 })) } });
    const block = (y: number, dx = 0) => [{ members: 'Sopranos', shape: { type: 'line', from: { x: 30 + dx, y }, to: { x: 70 + dx, y } } }, { members: 'Mellophones', shape: { type: 'line', from: { x: 35 + dx, y: y - 3 }, to: { x: 65 + dx, y: y - 3 } } },
      { members: ['Trombones', 'Baritones', 'Euphoniums'], shape: { type: 'line', from: { x: 25 + dx, y: y - 6 }, to: { x: 75 + dx, y: y - 6 } } }, { members: 'Tubas', shape: { type: 'line', from: { x: 35 + dx, y: y - 9 }, to: { x: 65 + dx, y: y - 9 } } },
      { members: 'Guard · flags', shape: { type: 'line', from: { x: 30, y: 44 }, to: { x: 70, y: 44 } } }, { members: ['Guard · rifles', 'Guard · sabres'], shape: { type: 'line', from: { x: 10, y: 6 }, to: { x: 90, y: 6 } } }];
    await call('form_place', { session, set: 1, placements: block(32) });
    await call('set_add', { session, arriveAt: { mark: 'B' } }); await call('form_place', { session, set: 2, placements: block(32, 8) });
    await call('set_add', { session, arriveAt: { mark: 'C' } }); await call('form_place', { session, set: 3, placements: block(22, 8) });
    await call('set_add', { session, arriveAt: { mark: 'D' } }); await call('form_place', { session, set: 4, placements: block(22, 8) });
    await call('set_add', { session, counts: 16 }); await call('form_place', { session, set: 5, placements: block(30) });
    // The flags' double in the air over 8–12 of the held move: nothing in the winds moves under it.
    await call('visual_cue', { session, set: 4, members: 'Guard · flags', cue: 'toss', toss: 'double', start: 8, end: 12 });
    expect(JSON.stringify(await fails('wind_phrase', { session, set: 2, melody: 'Trombones', tacet: 'Trombones' }))).toMatch(/cannot carry the melody while it rests/);
    expect(JSON.stringify(await fails('wind_phrase', { session, set: 2, hits: [{ set: 2, count: 20 }] }))).toMatch(/outside the move/);
    const r = await call('wind_phrase', { session, set: 2, through: 5, tacet: 'Trombones' });
    expect(r.parts.melody).toEqual(['Sopranos and Mellophones']);
    expect(r.parts.tacet).toEqual(['Trombones']);
    const cues = (set: number, unit: string) => (r.written.find((w: Out) => w.set === set && w.unit === unit)?.cues ?? []) as string[];
    // The melody slides to the box on the travel across the field and lifts into each arrival; travel toward the back is noted.
    expect(cues(2, 'Sopranos and Mellophones').some(c => /horn-swing box/.test(c))).toBe(true);
    for (const set of [2, 3, 4]) expect(cues(set, 'Sopranos and Mellophones').some(c => /^12–16 horns-up 25°.*center-out/.test(c))).toBe(true);
    expect(r.notes.some((n: string) => /toward the back sideline in Set 3/.test(n))).toBe(true);
    // The accompaniment sweeps its horns; the tacet section rests with its horns down and moves every set.
    expect([2, 3, 4, 5].some(set => cues(set, 'Baritones, Euphoniums and Tubas').some(c => /horn-swing side [12]/.test(c)))).toBe(true);
    for (const set of [2, 3, 4, 5]) {
      expect(cues(set, 'Trombones').some(c => /horns-down/.test(c))).toBe(true);
      expect(cues(set, 'Trombones').filter(c => /lean|contract|turn|lunge|jump|kneel/.test(c)).length).toBeGreaterThanOrEqual(2);
    }
    // Lunges, kneels and jumps only where the section holds (the move into Set 4).
    for (const w of r.written as Out[]) if (w.set !== 4) expect(w.cues.some((c: string) => /lunge|kneel|jump/.test(c))).toBe(false);
    expect(r.written.filter((w: Out) => w.set === 4).some((w: Out) => w.cues.some((c: string) => /lunge|kneel|jump/.test(c)))).toBe(true);
    // Counterpoint: no body move or sweep under the flags' double; the climax (the last set) lifts every playing wind at 45°.
    expect(r.blocked).toBeGreaterThan(0);
    const span = (c: string) => (/^([\d.]+)–([\d.]+)/.exec(c) ?? []).slice(1).map(Number);
    for (const w of r.written.filter((x: Out) => x.set === 4) as Out[]) for (const c of w.cues as string[]) if (/lean|contract|turn|lunge|jump|kneel|horn-swing side/.test(c)) { const [a, b] = span(c); expect(a >= 12 || b <= 8).toBe(true); }
    expect(cues(5, 'All playing winds').some(c => /horns-up 45°.*center-out/.test(c))).toBe(true);
    // Cues on the beats, all on the cue sheet; the guard written after catches on the wind hit.
    const score = (await call('visual_score', { session })).cues as Out[];
    const winds = score.filter(c => c.set >= 2 && !/^F|^R|^X/.test(c.performers));
    expect(winds.length).toBe(r.written.reduce((n: number, w: Out) => n + w.cues.length, 0));
    for (const c of winds) expect(c.start % 1).toBe(0);
    const g = await call('guard_phrase', { session, set: 2, members: 'Guard · flags' });
    expect(g.written[0].cues.some((c: string) => /–16 toss/.test(c))).toBe(true);
    // Written once: a second call leaves it, replace rewrites it without doubling the sheet.
    expect((await call('wind_phrase', { session, set: 2, through: 5 })).written).toHaveLength(0);
    await call('wind_phrase', { session, set: 2, through: 5, tacet: 'Trombones', replace: true });
    expect(((await call('visual_score', { session })).cues as Out[]).filter(c => c.set >= 2 && !/^F|^R|^X/.test(c.performers)).length).toBe(winds.length);
  }, 90000);
  it('reports what an edit did to the move out of the set it changed', async () => {
    const session = await corps();
    const line = (y: number) => [{ members: 'brass', shape: { type: 'line', from: { x: 15, y }, to: { x: 85, y } } }];
    await call('form_place', { session, set: 1, placements: line(18) });
    await call('set_add', { session, counts: 16 }); await call('form_place', { session, set: 2, placements: line(22) });
    await call('set_add', { session, counts: 16 }); await call('form_place', { session, set: 3, placements: line(26) });
    // Mirroring Set 2 sends the whole line through itself on the way to Set 3.
    const r = await call('move_transform', { session, set: 2, members: 'brass', op: 'mirror-sides' });
    expect(r.downstream[0].set).toBe(3);
    expect(r.downstream[0].closePasses[1]).toBeGreaterThan(r.downstream[0].closePasses[0]);
    const text = (await server.call('history_undo', { session }) as Out).content[0].text as string;
    expect(text).not.toMatch(/Downstream/);
    // A set added as a copy and not placed yet is named as such: place it next.
    await call('set_add', { session, counts: 16 });
    const p = await server.call('form_place', { session, set: 3, placements: [{ members: 'brass', shape: { type: 'line', from: { x: 85, y: 30 }, to: { x: 15, y: 30 } }, assign: 'keep-order' }] }) as Out;
    const t = p.content[0].text as string;
    expect(t).toMatch(/Downstream: Set 4 still stands where Set 3 stood before this edit, so the move into it now travels back .*place Set 4 next/);
  }, 60000);
  it('writes guard phrases over a range of sets, every guard section in every set', async () => {
    const session = await corps();
    await call('timing_import', { session, source: { kind: 'sections', sections: [{ label: 'A', measures: 8, meter: '4/4', tempo: 160 }, { label: 'B', measures: 8, tempo: 66 }] } });
    await call('form_place', { session, set: 1, placements: [{ members: 'brass', shape: { type: 'line', from: { x: 15, y: 18 }, to: { x: 85, y: 18 }, ranks: 2 } }, { members: 'Guard', shape: { type: 'line', from: { x: 10, y: 40 }, to: { x: 90, y: 40 } } }] });
    await call('set_add', { session, counts: 16 });
    await call('set_add', { session, arriveAt: { mark: 'B' } });
    await call('set_add', { session, counts: 16 });
    const r = await call('guard_phrase', { session, set: 2, through: 4 });
    expect(r.written).toHaveLength(9);
    const score = await call('visual_score', { session });
    for (const set of [2, 3, 4]) for (const sec of ['F', 'R', 'X']) expect(score.cues.some((c: Out) => c.set === set && String(c.performers).startsWith(sec))).toBe(true);
    // Rifles and sabres never get flags up; big sections ripple their tosses.
    expect(score.cues.filter((c: Out) => /flag-up/.test(c.cue)).every((c: Out) => String(c.performers).startsWith('F'))).toBe(true);
    expect(score.cues.some((c: Out) => /toss .*ripple/.test(c.cue))).toBe(true);
    // Sets with work are kept unless replace.
    expect((await call('guard_phrase', { session, set: 2, through: 4 })).written).toHaveLength(0);
    const given = await call('guard_phrase', { session, set: 3, members: 'Guard · rifles', replace: true, phrase: [{ cue: 'spin', counts: 4 }, { cue: 'toss', toss: 'triple', counts: 4, ripple: 'center-out' }] });
    expect(given.written[0].cues.some((c: string) => /toss triple ripple [\d.]+ center-out/.test(c))).toBe(true);
    await expect(call('guard_phrase', { session, set: 3, phrase: [{ cue: 'horns-up' }] })).rejects.toThrow(/cue|not guard work/);
  }, 60000);
});

describe('round 8: builds that land', () => {
  // Six trumpets in a line whose next dots cross it over: each walks to the far end of the line.
  const crossed = async () => {
    const session = (await call('project_create', { title: 'Trades', sections: [{ name: 'Trumpets', count: 6, label: 'T', kind: 'brass' }] })).session as string;
    await call('rules_set', { session, profile: 'high-school' });
    const at = (y: number, flip: boolean) => Object.fromEntries(Array.from({ length: 6 }, (_, k) => [`T${k + 1}`, { x: flip ? 50 - 2 * k : 40 + 2 * k, y }]));
    await call('dots_set', { session, set: 1, dots: at(20, false) });
    await call('set_add', { session, counts: 16 });
    await call('dots_set', { session, set: 2, dots: at(30, true) });
    await call('set_add', { session, counts: 16 });
    await call('dots_set', { session, set: 3, dots: at(40, true) });
    await call('visual_cue', { session, set: 3, cue: 'horns-up', start: 0, end: 4, members: 'T6' });
    return session;
  };
  const xs = async (session: string, set: number) => Object.fromEntries((await call('query_positions', { session, set, members: 'Trumpets' })).positions.map((p: Out) => [p.label, p.x]));
  it('trades dots within a section so a member build lands in turn, and the later drill and cues follow the dots', async () => {
    const kept = await crossed();
    const k = await call('staggered_development', { session: kept, set: 2, members: 'Trumpets', by: 'member', order: 'side1-to-side2', reassign: false });
    expect(k.traded).toBeUndefined();
    expect(k.closePasses.lintAfter).toBeGreaterThan(0);
    expect((await xs(kept, 2)).T1).toBe(50);
    const session = await crossed();
    const r = await call('staggered_development', { session, set: 2, members: 'Trumpets', by: 'member', order: 'side1-to-side2' });
    expect(r.traded).toEqual(['T6↔T1', 'T5↔T2', 'T4↔T3']);
    expect(r.closePasses).toMatchObject({ danger: 0, lintAfter: 0 });
    // Each spot keeps its turn (side 1 lands first) and the time its new holder needs: nobody lands late.
    expect(r.outOfTurn).toBeUndefined();
    const two = await xs(session, 2);
    expect(two).toEqual({ T1: 40, T2: 42, T3: 44, T4: 46, T5: 48, T6: 50 });
    expect(r.groups.map((g: Out) => two[g.group])).toEqual([40, 42, 44, 46, 48, 50]);
    expect(r.groups.map((g: Out) => g.travels)).toEqual(['0–11', '0–12', '0–13', '0–14', '0–15', '0–16']);
    // From the developed set on, whoever stands on a dot has its drill and its cues.
    expect(await xs(session, 3)).toEqual(two);
    expect((await call('visual_score', { session, sets: 3 })).cues.map((c: Out) => c.performers)).toEqual(['T1']);
    expect((await call('analysis_run', { session })).counts.stride).toBe(0);
    // A single section has nothing to stagger: the way through is checked before it is offered.
    const one = await fails('staggered_development', { session: await crossed(), set: 2, members: 'Trumpets' });
    expect(one.message).toMatch(/^Only one section travels \(Trumpets\): nothing to land in turn\. Ways through \(each checked\): by: "member" \(6 arrivals 1 count\(s\) apart, lint close passes 15 → 0, 6 members trade dots\)\.$/);
    // The same ways as data: the arguments to change and what the check found.
    expect(one.details).toEqual({ waysThrough: [{ args: { by: 'member' }, result: '6 arrivals 1 count(s) apart, lint close passes 15 → 0, 6 members trade dots' }], refused: [] });
    // The way through, called as offered, is the build the check made.
    const way = await call('staggered_development', { session: await crossed(), set: 2, members: 'Trumpets', by: 'member' });
    expect(way).toMatchObject({ arrivals: 6, gap: 1, closePasses: { lintBefore: 15, lintAfter: 0 } });
    expect(way.traded).toHaveLength(3);
  }, 60000);
  // A clarinet walks through two drum ranks that slide sideways (round 7's last close pass, made small). CL1 arrives two
  // counts early, so it holds a timed path; the second rank stands `rank` yd behind the snares (negative: in front).
  const drumline = async (rank: number) => {
    const session = (await call('project_create', { title: 'Pass', sections: [{ name: 'Clarinets', count: 3, label: 'CL', kind: 'woodwind' }, { name: 'Snares', count: 4, label: 'SD', kind: 'battery' }, { name: 'Tenors', count: 4, label: 'TD', kind: 'battery' }] })).session as string;
    await call('rules_set', { session, profile: 'high-school' });
    const drums = (dx: number) => Object.fromEntries([0, 1, 2, 3].flatMap(k => [[`SD${k + 1}`, { x: 46.875 + 1.875 * k + dx, y: 25.875 }], [`TD${k + 1}`, { x: 46.875 + 1.875 * k + dx, y: 25.875 + rank }]]));
    await call('dots_set', { session, set: 1, dots: { CL1: { x: 46.93, y: 17.88 }, CL2: { x: 43, y: 17.88 }, CL3: { x: 55, y: 17.88 }, ...drums(0) } });
    await call('set_add', { session, counts: 27 });
    await call('dots_set', { session, set: 2, dots: { CL1: { x: 49.29, y: 31.8 }, CL2: { x: 43, y: 31.8 }, CL3: { x: 55, y: 31.8 }, ...drums(-3.125) } });
    await call('move_schedule', { session, set: 2, members: 'CL1', pattern: 'early', counts: 2 });
    return session;
  };
  it('clears a named lint warning with timing, bows and dots together, and does not repeat advice already followed', async () => {
    const session = await drumline(-1.5);
    const lint = await call('drill_lint', { session, set: 2 });
    expect(lint.warnings.find((w: Out) => w.rule === 'close-pass').data.count).toBe(2);
    const r = await call('repair_suggest', { session, set: 2, lint: 'close-pass' });
    expect(r.suggestions[0]).toMatchObject({ strategy: 'clear-pass', closePassesBefore: 2, closePassesAfter: 0, dangerAfter: 0, strideAfter: 0 });
    expect(r.suggestions[0].description).toMatch(/bowing [\d.]+ yd .*; .*bow/);
    await call('repair_apply', { session, suggestion: r.suggestions[0].id });
    expect((await call('drill_lint', { session, set: 2 })).byRule['close-pass']).toBeUndefined();
    // The default mode hands the last few passes to the same search when its own fixes leave them.
    const d = await call('repair_suggest', { session: await drumline(-1.5), set: 2 });
    expect(d.suggestions[0]).toMatchObject({ strategy: 'clear-pass', closePassesAfter: 0 });
    // Re-voiced and sequenced as advised, the advice says so instead of sending the caller round again.
    const again = await drumline(1.5);
    const first = await call('repair_suggest', { session: again, set: 2, strategies: ['revoice', 'sequence'] });
    expect(first.suggestions[0].strategy).toBe('sequence');
    expect(first.structural.join(' ')).toMatch(/place both in one form_place call with assign: "voiced" and sequence: true/);
    await call('repair_apply', { session: again, suggestion: first.suggestions[0].id });
    const second = await call('repair_suggest', { session: again, set: 2, strategies: ['revoice', 'sequence'] });
    expect(second.structural.join(' ')).toMatch(/already voiced against the other's paths and no stagger of their sections helps \(checked here\), so placing both again .* would not change this move: add a set halfway/);
    expect(second.structural.join(' ')).not.toMatch(/: place both in one form_place call/);
    const cleared = await call('repair_suggest', { session: again, set: 2, lint: 'close-pass' });
    expect(cleared.suggestions[0].closePassesAfter).toBe(0);
    await expect(call('repair_suggest', { session: again, set: 2, lint: 'close-pass', pairs: ['CL2/SD1'] })).rejects.toThrow(/None of CL2\/SD1 is in the close-pass warning of the move into Set 2 \(CL1\//);
  }, 90000);
  it('keeps the guard’s feet off its travel, the others’ climax toss a size under the lead’s, and a soloist off the section’s tosses', async () => {
    const { session } = await call('project_create', { title: 'Feet', sections: [{ name: 'Trumpets', count: 8, label: 'T', kind: 'brass' }, { name: 'Flags', count: 8, label: 'G', kind: 'guard' }, { name: 'Rifles', count: 4, label: 'R', kind: 'guard' }] });
    await call('rules_set', { session, profile: 'high-school' });
    await call('timing_import', { session, source: { kind: 'sections', sections: [{ label: 'A', measures: 16, meter: '4/4', tempo: 120 }] } });
    await call('equipment_set', { session, members: 'Flags', equipment: 'flag' });
    await call('equipment_set', { session, members: 'Rifles', equipment: 'rifle' });
    await call('cast_roles', { session, roles: { G1: 'soloist' } });
    const pic = [{ members: 'Trumpets', shape: { type: 'line', from: { x: 35, y: 30 }, to: { x: 65, y: 30 } } }, { members: 'Flags', shape: { type: 'line', from: { x: 40, y: 40 }, to: { x: 60, y: 40 } } }, { members: 'Rifles', shape: { type: 'line', from: { x: 42, y: 20 }, to: { x: 58, y: 20 } } }];
    await call('form_place', { session, set: 1, placements: pic });
    for (const n of [2, 3, 4]) { await call('set_add', { session, counts: 16 }); await call('form_place', { session, set: n, placements: pic }); }
    const sheet = async (set: number) => ((await call('visual_score', { session })).cues as Out[]).filter(c => c.set === set).map(c => `${c.cue} | ${c.performers}`);
    // R1 alone travels into Set 2 (and back into Set 3): the rifles who hold kneel, R1 contracts on the same counts.
    const r1 = (await call('query_positions', { session, set: 2, members: 'R1' })).positions[0];
    await call('dots_set', { session, set: 2, dots: { R1: { x: r1.x - 6, y: r1.y } } });
    const k = await call('guard_phrase', { session, set: 2, members: 'Rifles', phrase: [{ cue: 'kneel', counts: 8 }, { cue: 'spin', counts: 8 }] });
    expect(k.travelling).toEqual([{ set: 2, unit: 'Rifles', cue: 'kneel', instead: 'contract', members: 'R1', counts: '0–8' }]);
    expect(await sheet(2)).toEqual(expect.arrayContaining(['0–8 kneel | R2-R4', '0–8 contract | R1']));
    // The soloist's own double stands alone: the flags hold while it is up; the soloist holds through the flags' tosses.
    await call('visual_cue', { session, set: 3, members: 'G1', cue: 'toss', toss: 'double', start: 8, end: 12 });
    const g = await call('guard_phrase', { session, set: 3, through: 4 });
    const flagTosses = [...await sheet(3), ...await sheet(4)].filter(c => / toss .*\| G/.test(c) && !/\| G1$/.test(c));
    expect(flagTosses.length).toBeGreaterThan(0);
    for (const c of flagTosses) expect(c).toMatch(/\| G2-G8$/);
    expect((await sheet(3)).filter(c => /\| G/.test(c) && / toss /.test(c)).map(c => c.split(' ')[0])).toEqual(['8–12']);
    expect(g.soloists).toEqual(expect.arrayContaining([expect.objectContaining({ set: 3, holds: 'section', soloists: 'G1', counts: '8–12' }), expect.objectContaining({ set: 4, holds: 'soloist', soloists: 'G1' })]));
    // At the climax the rifles throw a size under the flags' arrival toss, as the summary says.
    const [peak] = g.climax, sizes = ['single', 'double', 'triple', 'quad'];
    expect(peak).toMatchObject({ set: 4, lead: 'Flags' });
    expect(sizes.indexOf(peak.others)).toBe(sizes.indexOf(peak.toss) - 1);
    const last = await sheet(4), arrival = (who: RegExp) => last.filter(c => / toss /.test(c) && who.test(c) && /^[\d.]+–16 /.test(c)).map(c => / toss (\w+)/.exec(c)![1]);
    expect(arrival(/\| G2-G8$/)).toEqual([peak.toss]);
    expect(arrival(/\| R/)).toEqual([peak.others]);
    // Rewriting the section keeps the soloist's solo.
    await call('guard_phrase', { session, set: 3, replace: true });
    expect(await sheet(3)).toContain('8–12 toss double | G1');
  }, 60000);
  it('refuses a build in which every group lands on one count, with the ways through it checked', async () => {
    const session = (await call('project_create', { title: 'One count', sections: [{ name: 'Trumpets', count: 3, label: 'T', kind: 'brass' }, { name: 'Mellophones', count: 3, label: 'M', kind: 'brass' }] })).session as string;
    await call('rules_set', { session, profile: 'high-school' });
    await call('dots_set', { session, set: 1, dots: { T1: { x: 50, y: 10 }, T2: { x: 52, y: 10 }, T3: { x: 54, y: 10 }, M1: { x: 38, y: 30 }, M2: { x: 38, y: 32 }, M3: { x: 38, y: 34 } } });
    await call('set_add', { session, counts: 32 });
    // The mellophones cross where the trumpets land: trumpets first would wait for them and land with them.
    await call('dots_set', { session, set: 2, dots: { T1: { x: 50, y: 31 }, T2: { x: 52, y: 31 }, T3: { x: 54, y: 31 }, M1: { x: 62, y: 30 }, M2: { x: 62, y: 32 }, M3: { x: 62, y: 34 } } });
    const order = ['Trumpets', 'Mellophones'];
    const no = await fails('staggered_development', { session, set: 2, members: 'brass', order });
    expect(no.message).toMatch(/would land them all at count 32 \(Trumpets land after their turn: they travel farthest, or wait until no one still travelling will pass their spot\), so there is no build to see; nothing changed\. Ways through \(each checked\): style: "leave" \(2 departures 15 count\(s\) apart, lint close passes 0 → 0\)\. Checked and refused: order: "clear" .*\(all land at count 32: no build\)\.$/);
    expect(no.details.waysThrough.map((w: Out) => w.args)).toEqual([{ style: 'leave' }]);
    expect(no.details.refused[0]).toMatchObject({ args: { order: 'clear' }, result: expect.stringMatching(/no build/) });
    const forced = await server.call('staggered_development', { session, set: 2, members: 'brass', order, force: true }) as Out;
    expect(forced.content[0].text).toMatch(/Every group lands at count 32, so there is no build to see \(forced\)\./);
  }, 30000);

  it('names the most room a change finds for a close pass it cannot clear only when that change widens it', async () => {
    // Two clarinets cross between two lines of standing flutes: no bow or nudge has room to clear them.
    const hemmed = async (off: number, gap: number) => {
      const session = (await call('project_create', { title: 'Hemmed', sections: [{ name: 'Clarinets', count: 2, label: 'CL', kind: 'woodwind' }, { name: 'Flutes', count: 10, label: 'FL', kind: 'woodwind' }] })).session as string;
      await call('rules_set', { session, profile: 'high-school' });
      const fl = Object.fromEntries([0, 1, 2, 3, 4].flatMap(k => [[`FL${k + 1}`, { x: 46 + 2 * k, y: 30 + off + gap }], [`FL${k + 6}`, { x: 46 + 2 * k, y: 30 - gap }]]));
      await call('dots_set', { session, set: 1, dots: { CL1: { x: 46, y: 30 }, CL2: { x: 54, y: 30 + off }, ...fl } });
      await call('set_add', { session, counts: 8 });
      await call('dots_set', { session, set: 2, dots: { CL1: { x: 54, y: 30 }, CL2: { x: 46, y: 30 + off }, ...fl } });
      return (await server.call('repair_suggest', { session, set: 2, lint: 'close-pass' }) as Out).content[0].text as string;
    };
    const level = await hemmed(.3, .9);
    expect(level).toMatch(/^No change tried here clears 1 close pass\(es\) in the move into Set 2 \(CL1\/CL2 0\.3 yd\)/);
    expect(level).not.toMatch(/at best/);
    expect(await hemmed(0, .85)).toMatch(/CL1\/CL2 widens to 0\.1 yd at best, short of 0\.75 \(CL1's dot comes 0\.3 yd back along the travel\)/);
  }, 30000);
});

describe('round 9: builds that read, hits on landings, repairs for every lint rule', () => {
  it('caps backward strides above 150, lets a high school guard run to 3 to 5, and notes big strides at fast tempos', async () => {
    const lintAt = async (tempo: number, yards: number, direction: 'forward' | 'backward') => {
      const session = (await call('project_create', { title: 'Strides', sections: [{ name: 'Trumpets', count: 1, label: 'T', kind: 'brass' }, { name: 'Flags', count: 1, label: 'G', kind: 'guard' }] })).session as string;
      await call('timing_import', { session, source: { kind: 'sections', sections: [{ measures: 4, tempo, meter: '4/4' }] } });
      await call('rules_set', { session, profile: 'high-school' });
      await call('dots_set', { session, set: 1, dots: { T1: { x: 40, y: 30 }, G1: { x: 60, y: 30 } } });
      await call('set_add', { session, counts: 8 });
      // Eight counts: the trumpet covers yards and the flag twice as far.
      await call('dots_set', { session, set: 2, dots: { T1: { x: 40 + yards, y: 30 }, G1: { x: 60, y: 30 - 2 * yards } } });
      await call('directions_set', { session, set: 2, members: 'T1', direction });
      return (await call('drill_lint', { session, sets: [2] })).warnings as Out[];
    };
    const steps = (ws: Out[], who: string) => ws.filter(w => w.rule === 'step-size' && w.performers.includes(who));
    // 7.3 yd in 8 counts is a 5.5 to 5 step: legal backward at 150, over the 6 to 5 allowed above it.
    expect(steps(await lintAt(150, 7.3, 'backward'), 'T1')).toEqual([]);
    const fast = steps(await lintAt(152, 7.3, 'backward'), 'T1');
    expect(fast[0].rationale).toMatch(/Trumpets marching backward take up to 5\.5 to 5 .*allows steps up to 6 to 5/);
    // Forward, 8.9 yd (a 4.5 to 5 step) is legal at any tempo; past 5 to 5 above 160 it is noted, not warned.
    const forward = await lintAt(176, 8.9, 'forward');
    expect(steps(forward, 'T1')).toEqual([]);
    const sound = forward.find(w => w.rule === 'stride-sound');
    expect(sound).toMatchObject({ severity: 'info', performers: ['T1'] });
    expect(sound!.rationale).toMatch(/Trumpets take up to 4\.5 to 5 at 176 steps\/min: within this profile's limits, but past 5 to 5 above 160 the sound suffers/);
    expect((await lintAt(160, 8.9, 'forward')).find(w => w.rule === 'stride-sound')).toBeUndefined();
    // The flag's 17.8 yd in 8 counts (a 2.2 to 5 step) is over; 12 yd (3.3 to 5) is a run a high school guard can take.
    expect(steps(await lintAt(120, 8.9, 'forward'), 'G1')[0].rationale).toMatch(/allows steps up to 3 to 5/);
    expect(steps(await lintAt(120, 6, 'forward'), 'G1')).toEqual([]);
  }, 30000);

  // Three brass sections and two guard sections build into Set 2 a section at a time, four counts apart.
  const building = async () => {
    const session = (await call('project_create', { title: 'Build', sections: [
      { name: 'Trumpets', count: 6, label: 'T', kind: 'brass' }, { name: 'Mellophones', count: 6, label: 'M', kind: 'brass' }, { name: 'Baritones', count: 6, label: 'B', kind: 'brass' },
      { name: 'Flags', count: 6, label: 'F', kind: 'guard' }, { name: 'Rifles', count: 4, label: 'R', kind: 'guard' }] })).session as string;
    await call('rules_set', { session, profile: 'high-school' });
    const one: Record<string, { x: number; y: number }> = {}, two: Record<string, { x: number; y: number }> = {};
    ['T', 'M', 'B'].forEach((l, k) => { for (let j = 0; j < 6; j++) { one[`${l}${j + 1}`] = { x: 35 + 2 * j + 12 * k, y: 12 }; two[`${l}${j + 1}`] = { x: 35 + 2 * j + 12 * k, y: 30 - 4 * k }; } });
    for (let j = 0; j < 6; j++) { one[`F${j + 1}`] = { x: 30 + 3 * j, y: 40 }; two[`F${j + 1}`] = { x: 30 + 3 * j, y: 44 }; }
    for (let j = 0; j < 4; j++) { one[`R${j + 1}`] = { x: 60 + 3 * j, y: 40 }; two[`R${j + 1}`] = { x: 60 + 3 * j, y: 36 }; }
    await call('dots_set', { session, set: 1, dots: one });
    await call('set_add', { session, counts: 32 });
    await call('dots_set', { session, set: 2, dots: two });
    await call('set_add', { session, counts: 16 });
    await call('dots_set', { session, set: 3, dots: two });
    await call('staggered_development', { session, set: 2, members: 'all', by: 'section', order: ['Baritones', 'Mellophones', 'Trumpets', 'Rifles', 'Flags'], gap: 4 });
    return session;
  };
  const hornLines = async (session: string, set: number) => (await call('visual_score', { session, sets: set })).cues.filter((c: Out) => /horns-up/.test(c.cue)).map((c: Out) => `${c.cue} | ${c.performers}`);

  it('puts each group’s horn lift on its own landing in a build, and the guard’s accent on its own', async () => {
    const session = await building();
    const w = await call('wind_phrase', { session, set: 2 });
    // Baritones and mellophones land long before the arrival: they pop on the landing and lift again into it. The trumpets
    // land within two bars of it and hold their horns up from the landing.
    expect(await hornLines(session, 2)).toEqual([
      '15–16 horns-up 25° | B1-B6', '19–20 horns-up 25° | M1-M6', '23–32 horns-up 25° | T1-T6',
      '28–32 horns-up 25° ripple 0.2 ends-in | B1-B6', '28–32 horns-up 25° ripple 0.2 center-out | M1-M6']);
    expect(w.landings).toEqual({ 2: [{ count: 16, members: 'B1-B6' }, { count: 20, members: 'M1-M6' }, { count: 24, members: 'T1-T6' }] });
    const text = (await server.call('wind_phrase', { session, set: 3 }) as Out).content[0].text as string;
    expect(text).not.toMatch(/landing/);
    // Set 3 (the last, so the climax) has nobody travelling: the arrival's lift, as before.
    expect(await hornLines(session, 3)).toEqual(['8–16 horns-up 45° ripple 0.12 center-out | T1-T6, M1-M6, B1-B6']);
    // The rifles land at 28 and the flags at the arrival: the rifles' phrase lands its accent there, the flags catch on the arrival.
    const g = await call('guard_phrase', { session, set: 2 });
    expect(g.landings).toEqual([{ set: 2, unit: 'Rifles', at: 28, how: 'accent' }]);
    expect(g.written.find((x: Out) => x.section === 'Rifles').cues).toContain('28–30 lunge');
    expect(g.written.find((x: Out) => x.section === 'Flags').cues).toContain('27–32 toss quad');
  }, 60000);

  it('stacks the horns 45° on each landing at a climax build, and does not lift horns that just came up', async () => {
    const session = await building();
    const w = (await server.call('wind_phrase', { session, set: 2, climax: 2 }) as Out).content[0].text as string;
    expect(await hornLines(session, 2)).toEqual(['15–32 horns-up 45° | B1-B6', '19–32 horns-up 45° | M1-M6', '23–32 horns-up 45° | T1-T6']);
    expect(w).toMatch(/at the climax \(Set 2\) each group lifts 45° on its landing and holds to the arrival\./);
    // A pop written by hand in the bar before the arrival's lift: those horns have just been up.
    await call('visual_cue', { session, set: 3, members: 'Trumpets', cue: 'horns-up', start: 6, end: 7 });
    await call('wind_phrase', { session, set: 3 });
    expect(await hornLines(session, 3)).toEqual(['6–7 horns-up | T1-T6', '8–16 horns-up 45° ripple 0.18 center-out | M1-M6, B1-B6']);
  }, 60000);

  // Three brass sections of four, each travelling in a line from its block (a search found this one).
  const brass3 = async (tempo?: number) => {
    const session = (await call('project_create', { title: 'Brass', sections: [{ name: 'Trumpets', count: 4, label: 'T', kind: 'brass' }, { name: 'Mellophones', count: 4, label: 'M', kind: 'brass' }, { name: 'Baritones', count: 4, label: 'B', kind: 'brass' }] })).session as string;
    if (tempo) await call('timing_import', { session, source: { kind: 'sections', sections: [{ measures: 8, tempo, meter: '4/4' }] } });
    await call('rules_set', { session, profile: 'high-school' });
    return session;
  };
  it('lands a build at the widest gap that passes when the widest the strides allow is worse', async () => {
    const crossing = async () => {
      const session = await brass3();
      await call('dots_set', { session, set: 1, dots: { T1: { x: 39, y: 11.75 }, T2: { x: 41, y: 11.75 }, T3: { x: 43, y: 11.75 }, T4: { x: 45, y: 11.75 }, M1: { x: 48.75, y: 34.25 }, M2: { x: 50.75, y: 34.25 }, M3: { x: 52.75, y: 34.25 }, M4: { x: 54.75, y: 34.25 }, B1: { x: 45.5, y: 28.5 }, B2: { x: 47.5, y: 28.5 }, B3: { x: 49.5, y: 28.5 }, B4: { x: 51.5, y: 28.5 } } });
      await call('set_add', { session, counts: 32 });
      await call('dots_set', { session, set: 2, dots: { T1: { x: 31.75, y: 12.75 }, T2: { x: 31.75, y: 14.75 }, T3: { x: 31.75, y: 16.75 }, T4: { x: 31.75, y: 18.75 }, M1: { x: 59, y: 25.25 }, M2: { x: 59, y: 27.25 }, M3: { x: 59, y: 29.25 }, M4: { x: 59, y: 31.25 }, B1: { x: 68.5, y: 33 }, B2: { x: 68.5, y: 35 }, B3: { x: 68.5, y: 37 }, B4: { x: 68.5, y: 39 } } });
      return session;
    };
    const args = { set: 2, members: 'all', by: 'section', order: 'side1-to-side2' };
    expect((await fails('staggered_development', { session: await crossing(), ...args, gap: 9 })).message).toMatch(/lint close passes 0 → 3/);
    const r = await server.call('staggered_development', { session: await crossing(), ...args }) as Out;
    expect(r.content[0].text).toMatch(/^Developed in Set 2: Trumpets in at 16, Mellophones in at 24, Baritones land at 32 \(gap 8, the widest that passes: at 9, the widest the strides allow, lint close passes 0 → 3\)\. Lint close passes 0 → 0/);
    expect(r.structuredContent).toMatchObject({ gap: 8, widestPassing: true, closePasses: { lintAfter: 0 } });
  }, 60000);

  it('says when sections landing a count apart will read as one ripple at tempo, with the changes that space them out checked', async () => {
    const lines = async (tempo: number) => {
      const session = (await call('project_create', { title: 'Lines', sections: ['Trumpets', 'Mellophones', 'Baritones', 'Tubas'].map((name, k) => ({ name, count: 4, label: 'TMBU'[k], kind: 'brass' })) })).session as string;
      await call('timing_import', { session, source: { kind: 'sections', sections: [{ measures: 8, tempo, meter: '4/4' }] } });
      await call('rules_set', { session, profile: 'high-school' });
      const at = (y: number) => Object.fromEntries(['T', 'M', 'B', 'U'].flatMap((l, k) => [0, 1, 2, 3].map(j => [`${l}${j + 1}`, { x: 30 + 10 * k + 2 * j, y }])));
      await call('dots_set', { session, set: 1, dots: at(20) });
      await call('set_add', { session, counts: 16 });
      await call('dots_set', { session, set: 2, dots: at(24) });
      return session;
    };
    const args = { set: 2, members: 'all', by: 'section', order: 'side1-to-side2', gap: 1 };
    const fast = await server.call('staggered_development', { session: await lines(180), ...args }) as Out;
    expect(fast.content[0].text).toMatch(/At 180 steps\/min arrivals 1 count\(s\) apart come 0\.33 s apart: from the box the sections landing read as one ripple\. Half a second or more apart \(each checked\): gap: 2 \(4 arrivals 2 count\(s\) apart, lint close passes 0 → 0\); size: 2 with no gap \(2 arrivals 10 count\(s\) apart, lint close passes 0 → 0\)\.\n/);
    expect(fast.structuredContent.readsAsRipple).toMatchObject({ secondsApart: .33, tempo: 180 });
    // At 100 a count is 0.6 s: the landings read.
    expect((await call('staggered_development', { session: await lines(100), ...args })).readsAsRipple).toBeUndefined();
    // Members leaving: the count they go and the order, not a list of labels.
    const leave = await server.call('staggered_development', { session: await lines(100), set: 2, members: ['Trumpets', 'Mellophones'], by: 'member', style: 'leave', order: 'side1-to-side2' }) as Out;
    expect(leave.content[0].text).toMatch(/^Developed in Set 2: 8 members leave one by one in 8 departures 1 count\(s\) apart, from count 0 to 7, side1 to side2, and land together\./);
  }, 60000);

  it('clears guard spacing, step size and phasing as a drill writer would, each fix checked', async () => {
    const line = (y: number) => Object.fromEntries([0, 1, 2, 3].map(k => [`T${k + 1}`, { x: 43.75 + 2.5 * k, y }]));
    // Guard spacing: a flag walks between trumpets 2.5 yd apart, 1.25 yd from each: no close pass, but inside the 1.5 yd
    // a high school guard needs in a move. Timing cannot help a pass through the middle: the trumpets open the lane.
    const g = (await call('project_create', { title: 'Guard', sections: [{ name: 'Trumpets', count: 4, label: 'T', kind: 'brass' }, { name: 'Flags', count: 2, label: 'G', kind: 'guard' }] })).session as string;
    await call('rules_set', { session: g, profile: 'high-school' });
    await call('dots_set', { session: g, set: 1, dots: { ...line(20), G1: { x: 47.5, y: 14 }, G2: { x: 60, y: 14 } } });
    await call('set_add', { session: g, counts: 16 });
    await call('dots_set', { session: g, set: 2, dots: { ...line(22), G1: { x: 47.5, y: 30 }, G2: { x: 60, y: 30 } } });
    const guard = (await call('drill_lint', { session: g, set: 2 })).warnings.filter((w: Out) => w.severity === 'warning');
    expect(guard.map((w: Out) => w.rule)).toEqual(['guard-spacing-move']);
    expect(guard[0].data).toMatchObject({ count: 2, limit: 1.5, pairs: [{ pair: 'G1/T2', yards: 1.25 }, { pair: 'G1/T3', yards: 1.25 }] });
    const gr = await call('repair_suggest', { session: g, set: 2, lint: 'guard-spacing-move' });
    expect(gr.suggestions[0]).toMatchObject({ strategy: 'clear-guard', description: 'T2 bows 0.5 yd to the left of travel; T3 bows 0.5 yd to the right of travel', rule: 'guard-spacing-move', lintBefore: 2, lintAfter: 0, closePassesAfter: 0, dangerAfter: 0, strideAfter: 0 });
    expect(gr.room.map((r: Out) => [r.pair, r.yards, r.need])).toEqual([['G1/T2', 1.25, 1.5], ['G1/T3', 1.25, 1.5]]);
    await call('repair_apply', { session: g, suggestion: gr.suggestions[0].id });
    expect((await call('drill_lint', { session: g, set: 2 })).warnings.filter((w: Out) => w.severity === 'warning')).toEqual([]);
    // Step size: the trumpets hold 8 and go together; T4 travels 12 yd in 8 counts, 3.3 to 5 against the high school's 4.
    // The section leaves earlier together (the landing kept, as it is often the phrase's hit); T4 alone is the next offer.
    const st = (await call('project_create', { title: 'Step', sections: [{ name: 'Trumpets', count: 4, label: 'T', kind: 'brass' }] })).session as string;
    await call('rules_set', { session: st, profile: 'high-school' });
    await call('dots_set', { session: st, set: 1, dots: line(10) });
    await call('set_add', { session: st, counts: 16 });
    await call('dots_set', { session: st, set: 2, dots: { ...line(18), T4: { x: 51.25, y: 22 } } });
    await call('move_schedule', { session: st, set: 2, members: 'Trumpets', pattern: 'late', counts: 8 });
    const sr = await server.call('repair_suggest', { session: st, set: 2, lint: 'step-size' }) as Out;
    expect(sr.content[0].text).toMatch(/^\d validated fix\(es\) for 1 member\(s\) over the step limit in the move into Set 2 \(T4 3\.3 to 5, limit 4\); best: Trumpets \(4\) hold 6 counts instead of 8 \(landing on count 16 as before\) \(T4 3\.3 → 4\.2 to 5, limit 4; members over the step limit 1 → 0; findings 1 → 0\)\. Apply with repair_apply\./);
    expect(sr.structuredContent.suggestions.map((x: Out) => x.description).slice(0, 2)).toEqual(['Trumpets (4) hold 6 counts instead of 8 (landing on count 16 as before)', 'T4 holds 6 counts instead of 8 (landing on count 16 as before)']);
    expect(sr.structuredContent.suggestions[0]).toMatchObject({ strategy: 'clear-step', member: 'T4', stepsPer5: { before: 3.3, after: 4.2, limit: 4 }, lintBefore: 1, lintAfter: 0 });
    await call('repair_apply', { session: st, suggestion: sr.structuredContent.suggestions[0].id });
    expect((await call('drill_lint', { session: st, set: 2 })).warnings.filter((w: Out) => w.severity === 'warning')).toEqual([]);
    // Phasing: at 168 the snares stand 14 yd behind the trumpets (the high school allows 10). The four drummers move up
    // whole steps as a block before the eight trumpets move back; Set 1, with no move in, is judged at the set too.
    const ph = (await call('project_create', { title: 'Phase', sections: [{ name: 'Trumpets', count: 8, label: 'T', kind: 'brass' }, { name: 'Snares', count: 4, label: 'SD', kind: 'battery' }] })).session as string;
    await call('timing_import', { session: ph, source: { kind: 'sections', sections: [{ label: 'A', measures: 16, meter: '4/4', tempo: 168 }] } });
    await call('rules_set', { session: ph, profile: 'high-school' });
    const band = { ...Object.fromEntries([...Array(8)].map((_, k) => [`T${k + 1}`, { x: 41.25 + 2.5 * k, y: 30 }])), ...Object.fromEntries([...Array(4)].map((_, k) => [`SD${k + 1}`, { x: 46.25 + 2.5 * k, y: 16 }])) };
    await call('dots_set', { session: ph, set: 1, dots: band });
    await call('set_add', { session: ph, counts: 16 });
    await call('dots_set', { session: ph, set: 2, dots: band });
    const pr = await server.call('repair_suggest', { session: ph, set: 2, lint: 'phasing' }) as Out;
    expect(pr.content[0].text).toMatch(/^The battery stands 14 yd behind the winds at Set 2 \(limit 10 yd at this tempo\)\. \d validated fix\(es\); best: The battery moves 7 steps forward as a block \(14 → 9\.6 yd apart; findings 0 → 0 in the moves into and out of the set; no other lint warning added\)\. Apply with repair_apply\./);
    await call('repair_apply', { session: ph, suggestion: pr.structuredContent.suggestions[0].id });
    expect((await call('drill_lint', { session: ph })).warnings.filter((w: Out) => w.rule === 'phasing').map((w: Out) => w.set)).toEqual([1]);
    expect((await call('repair_suggest', { session: ph, set: 1, lint: 'phasing' })).suggestions[0].description).toBe('The battery moves 7 steps forward as a block');
    // 10.6 yd apart needs one step; that step brings SD4 within a yard of the clarinet crossing in front, so the pass is fixed with it.
    const pc = (await call('project_create', { title: 'Phase pass', sections: [{ name: 'Trumpets', count: 8, label: 'T', kind: 'brass' }, { name: 'Clarinets', count: 1, label: 'CL', kind: 'woodwind' }, { name: 'Snares', count: 4, label: 'SD', kind: 'battery' }] })).session as string;
    await call('timing_import', { session: pc, source: { kind: 'sections', sections: [{ label: 'A', measures: 16, meter: '4/4', tempo: 168 }] } });
    await call('rules_set', { session: pc, profile: 'high-school' });
    const trumpets = Object.fromEntries([...Array(8)].map((_, k) => [`T${k + 1}`, { x: 41.25 + 2.5 * k, y: 30 }])), snares = (y: number) => Object.fromEntries([...Array(4)].map((_, k) => [`SD${k + 1}`, { x: 46.25 + 2.5 * k, y }]));
    await call('dots_set', { session: pc, set: 1, dots: { ...trumpets, ...snares(16), CL1: { x: 47.5, y: 19.4 } } });
    await call('set_add', { session: pc, counts: 16 });
    await call('dots_set', { session: pc, set: 2, dots: { ...trumpets, ...snares(19.4), CL1: { x: 57.5, y: 19.4 } } });
    const pp = await call('repair_suggest', { session: pc, set: 2, lint: 'phasing' });
    expect(pp.suggestions[0].description).toBe('The battery moves 1 step forward as a block; CL1 arrives 2 counts early in the move into Set 2');
    expect(pp.refused).toContain('The winds move 1 step back as a block: close-pass 0 → 1');
    await call('repair_apply', { session: pc, suggestion: pp.suggestions[0].id });
    expect((await call('drill_lint', { session: pc })).warnings.filter((w: Out) => w.severity === 'warning').map((w: Out) => `${w.rule}@${w.set}`)).toEqual(['phasing@1']);
    // Two flags of a line passing a trumpet: timing them 4 counts off the line would read as a mistake, so the flags bow
    // around it and the line keeps its timing.
    const ln = (await call('project_create', { title: 'Line', sections: [{ name: 'Flags', count: 4, label: 'G', kind: 'guard' }, { name: 'Trumpets', count: 1, label: 'T', kind: 'brass' }] })).session as string;
    await call('timing_import', { session: ln, source: { kind: 'sections', sections: [{ label: 'A', measures: 16, meter: '4/4', tempo: 120 }] } });
    await call('rules_set', { session: ln, profile: 'high-school' });
    const flagLine = (y: number) => ({ members: 'Flags', shape: { type: 'line', from: { x: 46.25, y }, to: { x: 53.75, y } }, name: 'Flag line' });
    await call('dots_set', { session: ln, set: 1, dots: { T1: { x: 48.5, y: 20 } } });
    await call('form_place', { session: ln, set: 1, placements: [flagLine(16)] });
    await call('set_add', { session: ln, counts: 16 });
    await call('dots_set', { session: ln, set: 2, dots: { T1: { x: 51.5, y: 20 } } });
    await call('form_place', { session: ln, set: 2, placements: [flagLine(24)] });
    const bows = await call('repair_suggest', { session: ln, set: 2, lint: 'guard-spacing-move', maxSuggestions: 20 });
    expect(bows.suggestions[0].description).toBe('G2 bows 0.5 yd to the left of travel; G3 bows 0.5 yd to the right of travel');
    expect(bows.suggestions.filter((x: Out) => /holds [4-9] counts|arrives [4-9] counts/.test(x.description))).toEqual([]);
  }, 90000);

  it('keeps a listed ripple in the order given', async () => {
    const session = (await call('project_create', { title: 'Listed', sections: [{ name: 'Trumpets', count: 4, label: 'T', kind: 'brass' }] })).session as string;
    await call('set_add', { session, counts: 16 });
    const cue = await call('visual_cue', { session, set: 2, members: ['T3', 'T1', 'T4', 'T2'], cue: 'horns-up', start: 4, end: 8, ripple: 1, order: 'listed' });
    expect(cue.cue.performers).toBe('T3, T1, T4, T2');
    expect((await call('visual_score', { session, sets: 2 })).cues[0].performers).toBe('T3, T1, T4, T2');
    const rows = (await call('dot_sheets', { session, members: ['T3', 'T2'] })).rows.filter((r: Out) => r.set === 2);
    expect(rows.map((r: Out) => `${r.label} ${r.visual}`)).toEqual(['T2 7–8 horns-up', 'T3 4–5 horns-up']);
  }, 30000);
});
