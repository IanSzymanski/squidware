// The Keeper, round 9 (the reviewer's rebuild from build-r8.mjs): the hand fixes of round 8 are off by default and the
// tools do that work: lint repair for every rule (repair_suggest {lint}) clears what the builds leave, the phrase tools put
// the hits on the builds' landings (HITS=0), ways through are followed from error.details, and the Set 12 build lands in
// readable pairs (size 2), and the landfall front tilts toward the lighthouse (LAND.tilt). ENDING=lamp and TILT=±10 are
// the restagings tried and left (lint the repairs could not clear). Run finish-r9.mjs after it with the same KEEPER_OUT.
// The Keeper, round 8 (the reviewer's rebuild from build-r7.mjs, as returned): member builds into Set 2 (the beam
// grows from Side 2, 5 at a time) and Set 4 (the swell rolls in from Side 1), a centre-out peel into Set 11 and a voiced
// section build into Set 12 (gap 1), each by a way through the tools had checked; the flags timed off the builds;
// repair_suggest {lint: "close-pass"}; horn pops on each group's landing; G1's own solo in Set 9 (the soloist role off
// unless ROLE=1). Run finish-r8.mjs after it with the same KEEPER_OUT. The round 7 header follows.
// The Keeper, round 7 (reviewer's rebuild) from build-r6.mjs: Sets 1-9 as round 6 except the Set 2 development;
// a restaged ending (Sets 10-12: the lamp closes, the storm opens, landfall widest and most forward); wind_phrase and
// guard_phrase in parts write the cue sheet; developments in the tight moves; downstream reports and repairs.
import { open, OUT } from './lib.mjs';
import fs from 'node:fs';
const DEEP9 = (process.env.DEEP9 ?? '1') === '1';
const STOP = Number(process.env.STOP_AT ?? 99), HAND = false, V = (k, d) => process.env[k] ?? d;
const { c, call, log } = await open();
const J = (r, n = 900) => (r.text ?? '').slice(0, n).replace(/\n/g, ' | ');
const parseWays = (text) => { const m = text.match(/Ways through \(each checked\): (.*?)\. (Checked and refused|force: true)/); if (!m) return []; return m[1].split(/\); (?=[a-z]+: )/).map(w => w.slice(0, w.indexOf(' ('))).map(w => { try { return JSON.parse('{' + w.replace(/^([a-z]+):/, '"$1":') + '}'); } catch { return null; } }).filter(Boolean); };
const dev = async (set, tries, base = {}) => { for (const args of tries) { let a = args; for (let hop = 0; hop < 3; hop++) { const sd = await call('staggered_development', { session: globalThis.S, set, members: 'winds', ...base, ...a }, { allowError: true, quiet: true }); console.log(`  DEV${set} ${JSON.stringify(a)} -> ${sd.isError ? 'REFUSED ' : 'OK '}${J(sd, 1400)}`); if (!sd.isError) return { args: a, sd }; const det = sd.data?.error?.details?.waysThrough; const ways = det?.length ? det.map(w => ({ args: w.args, omit: w.omit || [] })) : parseWays(sd.text).map(x => ({ args: x, omit: [] })); if (!ways.length) break; a = { ...a, ...ways[0].args }; for (const k of ways[0].omit) delete a[k]; console.log(`    following the first checked way through (error.details): ${JSON.stringify(ways[0])}`); } } return null; };
const sections = [
  { name: 'Flutes', count: 10, kind: 'woodwind' }, { name: 'Clarinets', count: 12, kind: 'woodwind' }, { name: 'Alto saxes', count: 8, kind: 'woodwind' },
  { name: 'Tenor saxes', count: 4, kind: 'woodwind' }, { name: 'Bari saxes', count: 2, kind: 'woodwind' },
  { name: 'Trumpets', count: 16, kind: 'brass' }, { name: 'Mellophones', count: 10, kind: 'brass' }, { name: 'Trombones', count: 10, kind: 'brass' },
  { name: 'Euphoniums', count: 8, kind: 'brass' }, { name: 'Tubas', count: 8, kind: 'brass' },
  { name: 'Snares', count: 8, kind: 'battery' }, { name: 'Tenors', count: 4, kind: 'battery' }, { name: 'Bass drums', count: 5, kind: 'battery' }, { name: 'Cymbals', count: 3, kind: 'battery' },
  { name: 'Front ensemble', count: 18, kind: 'pit', fixed: true },
  { name: 'Flags', count: 16, kind: 'guard' }, { name: 'Rifles', count: 6, kind: 'guard' }, { name: 'Sabres', count: 4, kind: 'guard' },
];
const WW = ['Flutes', 'Clarinets', 'Alto saxes', 'Tenor saxes', 'Bari saxes'], BR = ['Trumpets', 'Mellophones', 'Trombones', 'Euphoniums', 'Tubas'];
const LH = { x: 76, y: 7 }; // lighthouse
const BAY_FRONT = { type: 'arc', from: { x: 54.5, y: 32 }, to: { x: 77, y: 30 }, bulge: 2, toward: 'front' }, BAY_BACK = { type: 'arc', from: { x: 55.6, y: 30.2 }, to: { x: 77.5, y: 28 }, bulge: 2, toward: 'front' };
const p = await call('project_create', { title: 'The Keeper', ensemble: 'Bands of America-style band, 152', field: 'high-school', sections });
const session = p.data.session;
await call('timing_import', { session, source: { kind: 'sections', sections: [
  { label: 'Fog', measures: 8, meter: '4/4', tempo: 66, movement: 'I. Beacon' },
  { label: 'Beam', measures: 16, meter: '4/4', tempo: 144 },
  { label: 'Undertow', measures: 8, meter: '7/8:2+2+3', tempo: 144, tempoUnit: 'quarter' },
  { label: 'Drums', measures: 8, meter: '6/8', tempo: 112, tempoUnit: 'dotted-quarter' },
  { label: 'Keeper', measures: 8, meter: '4/4', tempo: 60, fermata: 4, movement: 'II. Keeper' },
  { label: 'Storm', measures: 12, meter: '4/4', tempo: 168, endTempo: 176, movement: 'III. Landfall' },
] } });
await call('rules_set', { session, profile: 'high-school' });
if (V('ROLE', '0') === '1') await call('cast_roles', { session, roles: { 'G1': 'soloist' } }, { allowError: true });
await call('pit_layout', { session, rows: 2 });
await call('props_add', { session, name: 'Lighthouse', at: LH, width: 3, depth: 3, height: 9 });
await call('equipment_set', { session, section: 'Flags', equipment: 'flag', flagColor: '#5b6b7a' });
await call('equipment_set', { session, section: 'Rifles', equipment: 'rifle' });
await call('equipment_set', { session, section: 'Sabres', equipment: 'sabre' });
const notes = {};
const TILT10 = (pts) => { const a = Number(V('TILT', '0')) * Math.PI / 180; return pts.map(p => ({ x: +(50 + (p.x - 50) * Math.cos(a) - (p.y - 25) * Math.sin(a)).toFixed(2), y: +(25 + (p.x - 50) * Math.sin(a) + (p.y - 25) * Math.cos(a)).toFixed(2) })); };
const cueQ = [];
const place = (set, placements, extra = {}) => call('form_place', { session, set, placements, ...extra });
const add = (args) => call('set_add', { session, ...args });

// Set 1: Fog. The band hidden in the fog, a small dense scatter deep Side 1 of the 50; the lighthouse dark at back Side 2.
await place(1, [
  { members: ['Trumpets', 'Mellophones', 'Trombones', 'Euphoniums'], shape: { type: 'scatter', region: { type: 'ellipse', center: { x: 41, y: 14.2 }, radiusX: 15, radiusY: 3.4 }, spacing: '2.2 steps', seed: 'fog-front' }, assign: 'section-columns', sectionOrder: ['Euphoniums', 'Trombones', 'Mellophones', 'Trumpets'], name: 'Fog front' },
  { members: ['Tubas', 'Flutes', 'Clarinets', 'Alto saxes', 'Tenor saxes', 'Bari saxes'], shape: { type: 'scatter', region: { type: 'ellipse', center: { x: 39, y: 6.5 }, radiusX: 15, radiusY: 3.3 }, spacing: '2.2 steps', seed: 'fog-back' }, assign: 'section-columns', sectionOrder: ['Flutes', 'Clarinets', 'Alto saxes', 'Tenor saxes', 'Bari saxes', 'Tubas'], name: 'Fog back' },
  // Advice (feature_stage, Set 7): "Snares and Tenors, Tenors and Bass drums stand mixed in the same rows ... voice the form
  // they come from first (... assign: \"battery\" ...) and on a block enough files that sections stop sharing rows".
  { members: 'battery', shape: { type: 'block', center: { x: 60, y: 4.5 }, rows: 4, columns: 6 }, assign: 'battery', name: 'Battery' },
  { members: 'Flags', shape: { type: 'arc', from: { x: 24, y: 38 }, to: { x: 76, y: 38 }, bulge: 3, interval: '5 steps' }, name: 'Searchers' },
  { members: 'Rifles', shape: { type: 'line', from: { x: 56, y: 44.5 }, angle: 0, length: 12 }, name: 'Rifles' },
  { members: 'Sabres', shape: { type: 'arc', center: LH, radius: 3.5, startAngle: 120, endAngle: 240 }, name: 'Keepers' },
]);
await call('facings_set', { session, set: 1, members: 'winds', toward: LH });
await call('facings_set', { session, set: 1, members: 'Flags', face: 'back' });
notes[1] = 'Fog (66): the band hidden in a small dense bank of fog deep Side 1, facing the dark lighthouse at back Side 2; the flags search the front in grey silks, backs to the audience.';

if (STOP >= 2) {
  // Set 2: First light. The beam: two long arms opening from the lamp toward the Side 1 end, flags as a halo in front of it, battery inside it.
  await add({ arriveAt: { mark: 'Beam' }, name: 'First light' });
  await place(2, [
    { members: ['Trumpets', 'Mellophones', 'Trombones', 'Euphoniums'], shape: { type: 'line', from: { x: 66.7, y: 12.4 }, angle: 162, length: 54 }, assign: 'section-runs', name: 'Beam front' },
    { members: ['Tubas', 'Flutes', 'Clarinets', 'Alto saxes', 'Tenor saxes', 'Bari saxes'], shape: { type: 'line', from: { x: 66.5, y: 11.2 }, angle: 178, length: 54 }, assign: 'section-runs', name: 'Beam back' },
    { members: 'battery', shape: { type: 'block', center: { x: 59, y: 4.3 }, rows: 4, columns: 6 }, assign: 'battery', name: 'Battery' },
    { members: 'Flags', shape: { type: 'line', from: { x: 58, y: 19.5 }, angle: 162, length: 37.5 }, name: 'Halo' },
    { members: 'Rifles', shape: { type: 'line', from: { x: 56, y: 44.5 }, angle: 0, length: 12 }, name: 'Rifles' },
  ]);
  await call('facings_set', { session, set: 2, members: 'all', face: 'front' });
  cueQ.push(['visual_cue', { session, set: 2, members: 'winds', cue: 'horns-up', start: 24, end: 32, angle: 25, ripple: 0.05, order: 'back-to-front' }]);
  HAND && cueQ.push(['visual_cue', { session, set: 2, members: 'Flags', cue: 'turn', start: 24, end: 28 }]);
  cueQ.push(['equipment_set', { session, section: 'Flags', set: 2, at: 24, flagColor: '#f2c14e' }]);
  globalThis.S = session;
  // R7: the beam grows out of the lamp; the tools refuse member-by-member (it adds dangers), so follow their advice in turn.
  if (process.env.CKPT) await call('project_save', { session, path: `${OUT}/ck2.squid`, overwrite: true }, { quiet: true });
  const d2 = globalThis.D2 = await dev(2, JSON.parse(V('DEV2', '[{"by":"member","style":"grow","order":"side2-to-side1","size":5},{"by":"member","style":"grow","order":"side2-to-side1"}]')));
  notes[2] = 'Beam (144) arrives: the fog becomes a beam of light, two long arms opening from the lighthouse toward the Side 1 end, high brass on the front arm, woodwinds and tubas on the back arm, the battery behind the lamp end; the flags a halo in front of it, turning to the audience in gold.';
}
if (STOP >= 3) {
  // Set 3: Sweep. The beam, its battery and halo sweep about the lamp toward the audience.
  await add({ arriveAt: { measure: 17 }, name: 'Sweep' });
  await call('move_transform', { session, set: 3, members: ['winds', 'Flags'], op: 'rotate', degrees: -15, pivot: { x: 71, y: 11 } });
  await place(3, [
    { members: 'Rifles', shape: { type: 'line', from: { x: 36, y: 45.3 }, angle: 0, length: 12 }, name: 'Rifles' },
    { members: 'battery', shape: { type: 'block', center: { x: 57.5, y: 10.5 }, rows: 4, columns: 6 }, assign: 'battery', name: 'Battery' },
  ]);
  await call('group_motion', { session, set: 3, mode: 'conveyor', route: { kind: 'circle', center: LH, radius: 3.5 }, members: 'Sabres', speed: '8 to 5', name: 'Lamp keepers' }, { allowError: true });
  notes[3] = 'm17: the beam sweeps toward the audience about the lamp, the battery and the halo riding with it.';
}
if (STOP >= 4) {
  // Set 4: Swell, the impact into the 7/8: a two-rank diagonal wave, brass in front.
  await add({ arriveAt: { mark: 'Undertow' }, name: 'Swell' });
  await place(4, [
    { members: ['Trumpets', 'Mellophones', 'Trombones', 'Euphoniums'], shape: { type: 'wave', from: { x: 24, y: 39 }, to: { x: 74, y: 22 }, amplitude: 2.5, cycles: 1.5 }, name: 'Swell front' },
    { members: ['Tubas', 'Flutes', 'Clarinets', 'Alto saxes', 'Tenor saxes', 'Bari saxes'], shape: { type: 'wave', from: { x: 23.4, y: 37.2 }, to: { x: 73.4, y: 20.2 }, amplitude: 2.5, cycles: 1.5 }, name: 'Swell back' },
        { members: 'Sabres', shape: { type: 'line', from: { x: 84, y: 12 }, angle: 'front', length: 6.5 }, name: 'Sabres', fit: true },
    { members: 'Flags', shape: { type: 'scatter', region: { type: 'rectangle', from: { x: 56, y: 30 }, to: { x: 80, y: 44 } }, spacing: '3.5 steps', seed: 'spray' }, name: 'Spray' },
  ]);
  await call('move_transform', { session, set: 4, members: 'battery', op: 'combined', ops: [{ op: 'rotate', degrees: -19 }, { op: 'translate', side1: 12, forward: 18 }] });
  await call('facings_set', { session, set: 4, members: 'all', face: 'front' });
  { const t4 = JSON.parse(V('DEV4', '[{"by":"member","style":"arrive","order":"side1-to-side2"}]')); if (t4.length) globalThis.D4 = await dev(4, t4); }
  // R8: the spray of flags leaves 4 counts early so it clears the swell's front rank (guard-spacing-move G7/MP8 1.36 yd).
  if (V('FIX4', '0') === '1') console.log('  FIX4', J(await call('move_schedule', { session, set: 4, members: 'Flags', pattern: 'early', counts: 4 }, { quiet: true }), 200));
  notes[4] = 'Undertow (7/8) downbeat: the impact. The beam breaks into a two-rank swell across the field from the front Side 1 to the Side 2 hashes, brass in front; the battery block turned with it, right behind its centre; the flags spray off its Side 2 end at the front.';
}
if (STOP >= 4) {
}
if (STOP >= 5) {
  // Set 5: Undertow (7/8). The swell parts at the 50 and the battery steps up into the opening; rifle feature front Side 1.
  await add({ arriveAt: { measure: 29 }, name: 'Undertow' });
  await call('move_transform', { session, set: 5, members: 'winds@side1', op: 'translate', side1: 6, back: 2 });
  await call('move_transform', { session, set: 5, members: 'winds@side2', op: 'translate', side2: 6, back: 2 });
  await place(5, [
    { members: 'Rifles', shape: { type: 'arc', center: { x: 34, y: 52.5 }, radius: 9.5, startAngle: 235, endAngle: 305 }, name: 'Rifle feature' },
  ]);
  await place(5, [{ members: 'Flags', shape: { type: 'scatter', region: { type: 'rectangle', from: { x: 64, y: 38 }, to: { x: 88, y: 45.3 } }, spacing: '3.5 steps', seed: 'drift' }, name: 'Drift', fit: true }]);
  await call('move_transform', { session, set: 5, members: 'battery', op: 'combined', ops: [{ op: 'rotate', degrees: 19 }, { op: 'translate', forward: 5 }] });
  notes[5] = 'Undertow m5 (7/8, 2+2+3): the swell parts at the 50 and pulls back a step on each side while the battery steps up into the opening; the rifles feature in front of the band Side 1 of centre, spins on the third bar, a rippled triple on the last 2+2+3.';
}
if (STOP >= 6) {
  // Set 6: Rip (7/8). The battery pushes through to the front; the two halves fold back into a V behind it.
  await add({ arriveAt: { mark: 'Drums' }, name: 'Rip' });
  await place(6, [
    { members: { include: 'brass@side1', exclude: 'Tubas' }, shape: { type: 'arc', from: { x: 21.5, y: 42.5 }, to: { x: 45.5, y: 31 }, bulge: 3, toward: 'front' }, name: 'Shore front', fit: true },
    { members: ['woodwinds@side1', 'Tubas@side1'], shape: { type: 'arc', from: { x: 20.4, y: 40.7 }, to: { x: 44.4, y: 29.2 }, bulge: 3, toward: 'front' }, name: 'Shore back', fit: true },
  ]);
  await place(6, [
    // Advice (form_place fit, Set 6): "Here it needs about 38 counts; what would work: lengthen the move to 38 counts | a
    // halfway picture: each member as far toward their dot as their stride allows; the form lands in the next set".
    // Set 6 lands on the Drums downbeat, so the bay forms over two sets: halfway here, as drawn in Set 7.
    { members: { include: 'brass@side2', exclude: 'Tubas' }, shape: BAY_FRONT, name: 'Bay front', fit: 'halfway' },
    { members: ['woodwinds@side2', 'Tubas@side2'], shape: BAY_BACK, name: 'Bay back', fit: 'halfway' },
  ]);
  await call('move_transform', { session, set: 6, members: 'battery', op: 'translate', forward: 11 });
  await place(6, [{ members: 'Sabres', shape: { type: 'line', from: { x: 75, y: 9 }, angle: 0, length: 6.5 }, name: 'Sabres', fit: true }]);
  notes[6] = 'Drums (6/8) downbeat: the rip current. The battery drives through the opening to stand in front of the band; both halves swing forward so the band opens into a bay around it, horns dropping on the last group.';
}
if (STOP >= 7) {
  // Set 7: Drumline (6/8). Battery feature front and centre: the block opens into a wedge at the audience; the V deepens.
  await add({ arriveAt: { measure: 37 }, name: 'Drumline' });
  // Advice (analysis_run, step-size findings): "bring the destination closer (form_place fit)": every sabre line below fits.
  await place(7, [{ members: 'Sabres', shape: { type: 'line', from: { x: 65, y: 8 }, angle: 0, length: 6.5 }, name: 'Sabres', fit: true }]);
  // Advice (fitOptions, Set 6): the form as asked lands in the next set.
  await place(7, [{ members: { include: 'brass@side2', exclude: 'Tubas' }, shape: BAY_FRONT, name: 'Bay front' }, { members: ['woodwinds@side2', 'Tubas@side2'], shape: BAY_BACK, name: 'Bay back' }]);
  await call('feature_stage', { session, set: 7, members: ['Snares', 'Tenors', 'Bass drums'], shape: { type: 'arc', from: { x: 44, y: 35 }, to: { x: 56, y: 35 }, bulge: 1.5, toward: 'front', ranks: 2, rankInterval: 2, name: 'Drum arc' }, assign: 'section-ranks', rankSections: [['Snares'], ['Bass drums', 'Tenors']], margin: 2 });
  await place(7, [{ members: 'Cymbals', shape: { type: 'line', from: { x: 48, y: 30.5 }, to: { x: 52, y: 30.5 } }, name: 'Cymbals' }]);
  await call('move_transform', { session, set: 7, members: 'winds@side1', op: 'rotate', degrees: 6, pivot: { x: 45, y: 30 } });
  await place(7, [{ members: 'Flags', shape: { type: 'line', from: { x: 58, y: 45.3 }, angle: -8, length: 30 }, pins: { G1: 1 }, name: 'Flag line' }]);
  notes[7] = 'Drums m5: the battery feature front and centre. The drum block opens into a voiced arc at the front, basses together, snares beside them; the arms of the bay close in around it and contract on the first hit; the flags kneel.';
}
if (STOP >= 8) {
  // Set 8: Shore. The drum break ends; the battery folds back into the point of the V; the flags rise and start for the front.
  await add({ arriveAt: { mark: 'Keeper' }, name: 'Shore' });
  await place(8, [{ members: 'battery', shape: { type: 'block', center: { x: 50, y: 32.4 }, rows: 4, columns: 6 }, assign: 'battery', name: 'Battery' }]);
  await call('move_transform', { session, set: 8, members: 'Flags', op: 'translate', side1: 6 });
  await place(8, [
    { members: 'Sabres', shape: { type: 'line', from: { x: 56, y: 8 }, angle: 0, length: 6.5 }, name: 'Sabres', fit: true },
  ]);
  cueQ.push(['equipment_set', { session, section: 'Flags', set: 8, at: 12, flagColor: '#e8eef2' }]);
  notes[8] = 'Keeper (60) downbeat: the break ends; the battery steps back into the mouth of the bay and the flags drift in toward the centre; the flags change to white silks.';
}
if (STOP >= 9) {
  // Set 9: Keeper (60). Guard feature: the flags in a soft arc front and centre, the soloist on the rock; the band a deep lens behind.
  await add({ arriveAt: { measure: 45 }, name: 'Keeper' });
  await place(9, [
    { members: ['Trumpets', 'Mellophones', 'Trombones', 'Euphoniums'], shape: { type: 'curve', points: DEEP9 ? [{ x: 23, y: 40 }, { x: 34, y: 30.5 }, { x: 50, y: 25 }, { x: 66, y: 30.5 }, { x: 77, y: 40 }] : [{ x: 24, y: 38 }, { x: 34.5, y: 30.5 }, { x: 50, y: 26 }, { x: 65.5, y: 30.5 }, { x: 76, y: 38 }] }, name: 'Reflector front' },
    { members: ['Tubas', 'Flutes', 'Clarinets', 'Alto saxes', 'Tenor saxes', 'Bari saxes'], shape: { type: 'curve', points: DEEP9 ? [{ x: 21.7, y: 38.2 }, { x: 33.1, y: 28.5 }, { x: 50, y: 22.8 }, { x: 66.9, y: 28.5 }, { x: 78.3, y: 38.2 }] : [{ x: 22.7, y: 36.2 }, { x: 33.6, y: 28.5 }, { x: 50, y: 23.8 }, { x: 66.4, y: 28.5 }, { x: 77.3, y: 36.2 }] }, name: 'Reflector back' },
    { members: { include: 'Flags', exclude: 'G1' }, shape: { type: 'arc', from: { x: 36, y: 39.5 }, to: { x: 64, y: 39.5 }, bulge: 2, toward: 'front' }, name: 'Flag arc' },
    { members: 'G1', shape: { type: 'points', points: [{ x: 50, y: 44 }] }, name: 'Soloist' },
    { members: 'Rifles', shape: { type: 'line', from: { x: 6, y: 44 }, angle: 0, length: 11 }, name: 'Rifles' },
    { members: 'Sabres', shape: { type: 'line', from: { x: 46.75, y: 19 }, angle: 0, length: 6.5 }, name: 'Sabres', fit: true },
  ]);
  await call('props_add', { session, name: 'Rock', at: { x: 50, y: 44.5 }, width: 3, depth: 2, height: 0.6, firstSet: 9 });
  await call('move_transform', { session, set: 9, members: 'battery', op: 'translate', back: 3 });
  await call('feature_stage', { session, set: 9, members: 'Flags', margin: 2 }, { allowError: true });
  await call('path_curve', { session, set: 9, members: 'G1', bulge: -2.2 });
  await call('facings_set', { session, set: 9, members: { include: 'Flags', exclude: 'G1' }, toward: { x: 50, y: 44 } }, { allowError: true });
  await call('facings_set', { session, set: 9, members: 'G1', face: 'front' }, { allowError: true });
  notes[9] = 'Keeper m5 (60): the guard feature. The bay closes into the reflector of the lamp, a two-rank bowl opening to the audience with the battery at its focus; in its mouth the flags in a soft arc turned toward the keeper on the rock front and centre, horns level, the lean spreading from the centre.';
}
const W = { front: ['Trumpets', 'Mellophones', 'Trombones', 'Euphoniums'], back: ['Tubas', 'Flutes', 'Clarinets', 'Alto saxes', 'Tenor saxes', 'Bari saxes'] };
const P = (o) => JSON.parse(V(o.k, JSON.stringify(o.d)));
const ENDING = V('ENDING', 'v0land');
if (STOP >= 10 && ENDING !== 'lamp') {
  // Set 10: Lamp. The lens closes into a ring around the sabres; horns up through the fermata.
  await add({ arriveAt: { mark: 'Storm' }, name: 'Lamp' });
  await place(10, [
    { members: ['Trumpets', 'Mellophones', 'Trombones', 'Euphoniums'], shape: { type: 'curve', points: TILT10([{ x: 29, y: 40 }, { x: 37, y: 30 }, { x: 50, y: 25 }, { x: 63, y: 30 }, { x: 71, y: 40 }], 'x') }, name: 'Reflector front' },
    { members: ['Tubas', 'Flutes', 'Clarinets', 'Alto saxes', 'Tenor saxes', 'Bari saxes'], shape: { type: 'curve', points: TILT10([{ x: 27.3, y: 38.6 }, { x: 35.7, y: 28.2 }, { x: 50, y: 22.8 }, { x: 64.3, y: 28.2 }, { x: 72.7, y: 38.6 }], 'x') }, name: 'Reflector back' },
    { members: 'Sabres', shape: { type: 'line', from: { x: 46.75, y: 17 }, angle: 0, length: 6.5 }, name: 'Sabres', fit: true },
  ]);
  notes[10] = 'Storm downbeat after the fermata: the reflector draws in around its focus, the battery, and the guard in its mouth; horns up and flags up through the fermata.';
}
if (STOP >= 11 && ENDING !== 'lamp') {
  // Set 11: Storm (168). The reflector breaks open at its top into the silhouette of the tower; the battery drives back through the gap.
  await add({ arriveAt: { measure: 55 }, name: 'Storm' });
  await call('move_transform', { session, set: 11, members: 'winds@side1', op: 'rotate', degrees: -16, pivot: { x: 29, y: 40 } });
  await call('move_transform', { session, set: 11, members: 'winds@side2', op: 'rotate', degrees: 16, pivot: { x: 71, y: 40 } });
  // Advice (repair_suggest, Set 11): "place it again with assign: \"voiced\" ... and sequence: true".
  await place(11, [
    { members: 'battery', shape: { type: 'block', center: { x: 50, y: Number(V('BAT11Y', '24')) }, rows: 4, columns: 5 }, assign: 'battery', name: 'Battery' },
    { members: 'Sabres', shape: { type: 'line', from: { x: 46.75, y: 15 }, angle: 0, length: 6.5 }, name: 'Sabres', fit: true },
    { members: 'Rifles', shape: { type: 'line', from: { x: 8, y: 37 }, angle: 35, length: 11 }, name: 'Rifle storm' },
  ], { sequence: true });
  await place(11, [{ members: { include: 'Flags', exclude: 'G1' }, shape: { type: 'wedge', apex: { x: 50, y: 39 }, angle: 'back', length: 17 }, name: 'Beam' }, { members: 'G1', shape: { type: 'points', points: [{ x: 50, y: 42 }] }, name: 'Lamp' }]);
  const sh = await call('dots_shift', { session, set: 11, members: { include: 'all', exclude: 'Rifles' }, side2: 5 }); console.log(sh.text.slice(0, 600));
  await call('feature_stage', { session, set: 11, members: 'Flags' });
  await call('facings_set', { session, set: 11, members: 'all', face: 'front' });
  { const t11 = JSON.parse(V('DEV11', '[{"by":"member","style":"leave","order":"center-out"}]')); if (t11.length) globalThis.D11 = await dev(11, t11); }
  notes[11] = 'Storm m7 (168): the reflector breaks open at its top into the silhouette of the tower, the two halves swinging back from their front ends while the battery drives back through the gap; the flags pour out of the gap as the beam of the lamp, a wedge aimed at the audience; the rifles storm the Side 1 corner with doubles; horns swing to the box.';
}
if (STOP >= 10 && ENDING === 'lamp') {
  // R7 Set 10: Lamp. At the fermata the reflector closes into the lamp itself: three dense layers, brass in front, the battery as the flame, woodwinds behind.
  await add({ arriveAt: { mark: 'Storm' }, name: 'Lamp' });
  const L = P({ k: 'LAMP', d: { cx: 50, fy: 31.5, by: 21.5, iv: '2.5 steps', cols: 15 } });
  const r10 = await place(10, [
    { members: W.front, shape: { type: 'block', center: { x: L.cx, y: L.fy }, rows: 3, columns: L.cols, interval: L.iv }, assign: 'section-columns', name: 'Lamp front', fit: true },
    { members: W.back, shape: { type: 'block', center: { x: L.cx, y: L.by }, rows: 3, columns: L.cols, interval: L.iv }, assign: 'section-columns', name: 'Lamp back', fit: true },
    { members: 'battery', shape: { type: 'block', center: { x: L.cx, y: (L.fy + L.by) / 2 }, rows: 4, columns: 5 }, assign: 'battery', name: 'Flame' },
    { members: 'Sabres', shape: { type: 'line', from: { x: 46.75, y: 15 }, angle: 0, length: 6.5 }, name: 'Sabres', fit: true },
  ], {}); console.log('  SET10', J(r10, 1400));
  notes[10] = 'Storm downbeat after the fermata: the reflector closes into the lamp itself, three dense layers (brass in front, the battery as the flame, woodwinds behind); the keeper alone on the rock.';
}
if (STOP >= 11 && ENDING === 'lamp') {
  // R7 Set 11: Storm. The lamp bursts into a two-armed hurricane spinning off-centre toward the lighthouse, the battery in its eye.
  await add({ arriveAt: { measure: 55 }, name: 'Storm' });
  const H = P({ k: 'STORM', d: { cx: 54, cy: 25, r0: 6, r1: 17, turns: 0.85 } });
  const r11 = await place(11, [
    { members: W.front, shape: { type: 'spiral', center: { x: H.cx, y: H.cy }, startRadius: H.r0, endRadius: H.r1, turns: H.turns, startAngle: 90 }, assign: 'voiced', name: 'Storm front arm', fit: true },
    { members: W.back, shape: { type: 'spiral', center: { x: H.cx, y: H.cy }, startRadius: H.r0, endRadius: H.r1, turns: H.turns, startAngle: 270 }, assign: 'voiced', name: 'Storm back arm', fit: true },
    { members: 'battery', shape: { type: 'block', center: { x: H.cx, y: H.cy }, rows: 4, columns: 5 }, assign: 'battery', name: 'Eye' },
    { members: 'Sabres', shape: { type: 'line', from: { x: 58, y: 4 }, angle: 0, length: 6.5 }, name: 'Sabres', fit: true },
    { members: 'Rifles', shape: { type: 'line', from: { x: 8, y: 37 }, angle: 35, length: 11 }, name: 'Rifle storm' },
    { members: 'G2-G8', shape: { type: 'wave', from: { x: 16, y: 44.5 }, to: { x: 42, y: 44.5 }, amplitude: 1.2, cycles: 1.5 }, name: 'Sea S1', fit: true },
    { members: 'G9-G16', shape: { type: 'wave', from: { x: 58, y: 44.5 }, to: { x: 84, y: 44.5 }, amplitude: 1.2, cycles: 1.5 }, name: 'Sea S2', fit: true },
  ], { sequence: true }); console.log('  SET11', J(r11, 1400));
  await call('facings_set', { session, set: 11, members: 'all', face: 'front' });
  notes[11] = 'Storm m7 (168): the lamp bursts into a two-armed hurricane spinning off-centre toward the lighthouse, the battery in its eye; the flags a breaking sea along the front, the rifles storm the Side 1 corner, the sabres run for the lighthouse.';
}
if (STOP >= 12) {
  // R7 Set 12: Landfall. The hurricane makes landfall as a two-rank company front on the front hash, the widest and most forward picture; the battery an arc behind it.
  await add({ arriveAt: { measure: 61 }, name: 'Landfall' });
  const F = { tilt: 0, ...P({ k: 'LAND', d: { x0: 19, x1: 81, fy: 34, gap: 2.2, assign: 'voiced', tilt: -3 } }) }; // R9: the landfall front tilts, its Side 1 end 6 yd nearer the audience than its Side 2 end
  const at11 = async sel => (await call('query_positions', { session, set: 11, members: sel }, { quiet: true })).data.positions.slice().sort((a, b) => a.x - b.x).map(p => p.label);
  if (F.assign === 'list-order') { W.front = await at11(W.front); W.back = await at11(W.back); }
  const r12 = await place(12, [
    { members: W.front, shape: { type: 'line', from: { x: F.x0, y: F.fy - F.tilt }, to: { x: F.x1, y: F.fy + F.tilt } }, assign: F.assign, name: 'Landfall front', fit: true },
    { members: W.back, shape: { type: 'line', from: { x: F.x0 + 0.5, y: F.fy - F.gap - F.tilt }, to: { x: F.x1 - 0.5, y: F.fy - F.gap + F.tilt } }, assign: F.assign, name: 'Landfall back', fit: true },
    ...(ENDING === 'lamp' ? [{ members: 'battery', shape: { type: 'arc', from: { x: 39, y: F.fy - 8 }, to: { x: 61, y: F.fy - 8 }, bulge: 1.5, toward: 'front' }, assign: 'voiced', name: 'Battery arc' }] : []),
    { members: 'G2-G8', shape: { type: 'arc', from: { x: 26, y: 43.5 }, to: { x: 44, y: 41.5 }, bulge: 1, toward: 'back' }, name: 'Flags S1', fit: true },
    { members: 'G9-G16', shape: { type: 'arc', from: { x: 56, y: 41.5 }, to: { x: 76, y: 43.5 }, bulge: 1, toward: 'back' }, name: 'Flags S2', fit: true },
    { members: 'Rifles', shape: { type: 'line', from: { x: 12, y: 43 }, angle: 0, length: 11 }, name: 'Rifles' },
    { members: 'Sabres', shape: { type: 'line', from: { x: 46.75, y: 16.5 }, angle: 0, length: 6.5 }, name: 'Sabres', fit: true },
  ]); console.log('  SET12', J(r12, 1400));
  if (ENDING !== 'lamp' && (Number(V('BAT12X', '5')) || Number(V('BAT12B', '1')))) { const bt = await call('move_transform', { session, set: 12, members: 'battery', op: 'translate', side1: Number(V('BAT12X', '5')), back: Number(V('BAT12B', '1')) }, { quiet: true }); console.log('  BAT12', J(bt, 500)); }
  await call('facings_set', { session, set: 12, members: 'all', face: 'front' });
  notes[12] = 'Landfall (168 to 176): the final hit. The hurricane makes landfall as a two-rank company front on the front hash, the widest and most forward picture of the segment, building in from the ends; the battery an arc behind it; the flags low in front around the keeper on the rock.';
  // R7: build the company front in turn (the tools say how, and check the borrowed counts in the storm).
  if (process.env.CKPT) await call('project_save', { session, path: `${OUT}/ck12.squid`, overwrite: true }, { quiet: true });
  const d12 = globalThis.D12 = await dev(12, P({ k: 'DEV12', d: [{ by: 'section', order: 'outside-in', size: 2 }, { by: 'section', order: 'outside-in', gap: 1 }] }));
  // R8: the Side 2 flags cross the front rank on their way to the front: they arrive 8 counts early (guard-spacing-move G12/TP3).
  if (V('FIX12', '0') === '1') console.log('  FIX12', J(await call('move_schedule', { session, set: 12, members: 'G9-G16', pattern: 'early', counts: 8 }, { quiet: true }), 200));
}
for (const [set, text] of Object.entries(notes)) await call('set_update', { session, set: Number(set), notes: text }, { quiet: true });
// Repairs first, so the phrases see the final timing (holds and early arrivals).
const repairRound = async (label) => {
  for (let round = 0; round < Number(V('REPAIR', '4')); round++) {
    const lintNow = await call('drill_lint', { session, profile: 'high-school' }, { quiet: true });
    const an0 = await call('analysis_run', { session }, { quiet: true });
    const bad = new Set([...lintNow.data.warnings.filter(w => w.severity === 'warning' && w.set).map(w => w.set), ...an0.data.findings.filter(f => f.severity === 'danger' || f.type === 'stride').map(f => f.move.toSet)]);
    console.log(`  ${label} round ${round}: lint warnings ${lintNow.data.warnings.filter(w => w.severity === 'warning').length}, dangers ${an0.data.findings.filter(f => f.severity === 'danger').length}, stride ${an0.data.findings.filter(f => f.type === 'stride').length} in sets ${[...bad].join(',')}`);
    if (!bad.size) break;
    for (const set of [...bad].sort((a, b) => a - b)) {
      const sug = await call('repair_suggest', { session, set, maxSuggestions: 4 }, { allowError: true, quiet: true });
      const best = sug.data?.suggestions?.[0];
      console.log(`    repair set ${set}: ${J(sug, 420)}`);
      if (best) { const ap = await call('repair_apply', { session, suggestion: best.id }, { allowError: true, quiet: true }); if (/Downstream/.test(ap.text)) console.log('    APPLY', J(ap, 600)); }
    }
  }
};
await repairRound('REPAIR');
// R7: where repair_suggest says "no local fix helps", try small shifts of the battery and keep the one lint likes best (each reports its downstream cost).
const lintCount = async () => (await call('drill_lint', { session, profile: 'high-school' }, { quiet: true })).data.warnings.filter(w => w.severity === 'warning').length;
const dangerCount = async () => (await call('analysis_run', { session }, { quiet: true })).data.findings.filter(f => f.severity === 'danger').length;
if (V('FINALFIX', '0') === '1') {
  let best = await lintCount();
  for (const shift of [{ back: 2 }, { back: 4 }, { side1: 2 }, { side2: 2 }, { forward: 2 }]) {
    if (!best) break;
    const r = await call('dots_shift', { session, set: 12, members: 'battery', ...shift }, { quiet: true });
    const n = await lintCount(), d = await dangerCount();
    console.log(`  FINALFIX battery ${JSON.stringify(shift)}: lint warnings ${best} -> ${n}, dangers ${d} ${/Downstream/.test(r.text) ? '| ' + J(r, 300) : ''}`);
    if (n < best && d === 0) best = n; else await call('history_undo', { session }, { quiet: true });
  }
}
// R8: clear the named lint warning with the repair mode aimed at it.
const lintRepair = async (label) => { for (let k = 0; k < Number(V('LINTREPAIR', '3')); k++) {
  const ws = (await call('drill_lint', { session, profile: 'high-school' }, { quiet: true })).data.warnings.filter(w => w.severity === 'warning' && w.rule === 'close-pass');
  if (!ws.length) { console.log(`  ${label}: no close-pass warning left`); break; }
  let applied = 0;
  for (const w of ws) { const rs = await call('repair_suggest', { session, set: w.set, lint: 'close-pass' }, { allowError: true, quiet: true }); console.log(`  ${label} ${k} set ${w.set} (${(w.performers || []).join('/')}): ${J(rs, 700)} [${rs.ms} ms]`);
    const g = rs.data?.suggestions?.[0]; if (g) { const ap = await call('repair_apply', { session, suggestion: g.id }, { allowError: true, quiet: true }); console.log(`    APPLY ${J(ap, 400)}`); applied++; } }
  if (!applied) break; } };
await lintRepair('LINTREPAIR');
// R9: every remaining lint warning through repair_suggest {lint: rule}, judged with the gate's lint arguments.
const gateLint = { session, profile: 'high-school', features: [{ sets: [9, 10], members: 'G1' }, { sets: [7], members: 'battery' }, { sets: [5], members: 'Rifles' }], exceptions: [{ rule: 'section-static', performers: ['MP1'], reason: 'The mellophones hold the inner end of the bay through the 7/8 and the drum feature.' }] };
if (V('LINTALL', '1') === '1') { const tried = new Set(); for (let k = 0; k < 10; k++) {
  const ws = (await call('drill_lint', gateLint, { quiet: true })).data.warnings.filter(w => w.severity === 'warning' && !tried.has(w.rule + '@' + w.set));
  console.log(`  LINTALL ${k}: ${ws.map(w => w.rule + '@' + w.set).join(', ') || 'none'}`); if (!ws.length) break;
  const w = ws[0]; const rs = await call('repair_suggest', { session, set: w.set, lint: w.rule }, { allowError: true, quiet: true });
  console.log(`    repair_suggest {set: ${w.set}, lint: "${w.rule}"} [${rs.ms} ms]: ${J(rs, 600)}`);
  const g = rs.data?.suggestions?.[0]; if (!g) { tried.add(w.rule + '@' + w.set); continue; }
  const ap = await call('repair_apply', { session, suggestion: g.id }, { allowError: true, quiet: true }); console.log(`    APPLY ${J(ap, 300)}`); } }
// Silks are work already written for the guard: the phrases go around them.
await call('equipment_set', { session, section: 'Flags', set: 2, at: 24, flagColor: '#f2c14e' }, { quiet: true });
await call('equipment_set', { session, section: 'Flags', set: 8, at: 12, flagColor: '#e8eef2' }, { quiet: true });
await call('equipment_set', { session, section: 'Flags', set: 11, at: 0, flagColor: '#24476b' }, { quiet: true });
// R7: the winds in parts, by section of the music, then the guard in parts catching on the wind hits.
// R8: each group's horns pop on its own landing in the builds (the phrase tools put the hits on the set's arrival).
if (V('HITS', '0') === '1') for (const [set, d, angle] of [[2, globalThis.D2, 25], [4, globalThis.D4, 25], [12, globalThis.D12, 45]]) {
  const groups = d?.sd?.data?.groups; if (!groups) continue;
  const byCount = new Map(); for (const g of groups) { const land = Number(String(g.travels).split(/[–-]/)[1]); if (!byCount.has(land)) byCount.set(land, []); byCount.get(land).push(g.group); }
  let n = 0; for (const [land, who] of [...byCount].sort((a, b) => a[0] - b[0])) { const r = await call('visual_cue', { session, set, members: who, cue: 'horns-up', angle, start: Math.max(0, land - 1), end: land }, { allowError: true, quiet: true }); if (r.isError) console.log('  HIT ERR', J(r, 200)); else n++; }
  console.log(`  HITS set ${set}: ${n} horn pops on the build's landings (${[...byCount.keys()].sort((a, b) => a - b).join(',')})`);
}
const WP = P({ k: 'WP', d: [
  { set: 2, through: 3, melody: ['Trumpets', 'Mellophones'] },
  { set: 4, through: 6, melody: ['Trombones', 'Euphoniums', 'Tubas'], style: 'drive' },
  { set: 7, through: 8, tacet: 'winds' },
  { set: 9, through: 10, melody: ['Mellophones', 'Euphoniums'], style: 'ballad' },
  { set: 11, through: 12, melody: ['Trumpets', 'Mellophones'], climax: 12 },
] });
for (const a of WP) { const w = await call('wind_phrase', { session, ...a }, { allowError: true, quiet: true }); console.log(`  WIND ${a.set}-${a.through}: ${J(w, 700)}`); }
// The keeper's solo on the rock at the fermata, written first; the guard is phrased around it.
await call('visual_cue', { session, set: 10, members: 'G1', cue: 'note', text: 'solo on the rock: slow silk swings', start: 0, end: 8 }, { quiet: true });
await call('visual_cue', { session, set: 10, members: 'G1', cue: 'toss', toss: 'double', start: 8, end: 12 }, { quiet: true });
await call('visual_cue', { session, set: 10, members: 'G1', cue: 'kneel', start: 12, end: 16 }, { quiet: true });
if (V('SOLO9', '1') === '1') {
  await call('visual_cue', { session, set: 9, members: 'G1', cue: 'note', text: 'solo: the keeper walks to the rock, slow figure-eights with the lantern silk', start: 0, end: 6 }, { quiet: true });
  await call('visual_cue', { session, set: 9, members: 'G1', cue: 'turn', start: 6, end: 8 }, { quiet: true });
  await call('visual_cue', { session, set: 9, members: 'G1', cue: 'toss', toss: 'double', start: 8, end: 12 }, { quiet: true });
  await call('visual_cue', { session, set: 9, members: 'G1', cue: 'flag-up', start: 12, end: 16 }, { quiet: true });
}
const gp = await call('guard_phrase', { session, set: 2, through: 12, climax: 12 }, { allowError: true, quiet: true }); console.log('  GUARD', J(gp, 1400));
for (const set of [5, 10, 12]) { const v = await call('visual_score', { session, sets: set }, { quiet: true }); fs.writeFileSync(`${OUT}/score-${set}.txt`, v.text); }
let OFF = 0;
if (V('SETS2', '0') === '1') { const vb = await call('visual_score', { session }, { quiet: true }); console.log('  CUES before sets:true', vb.data?.cues?.length); const sd = await call('staggered_development', { session, set: 2, members: 'winds', ...globalThis.D2?.args, sets: true, name: 'Beam' }, { allowError: true }); console.log('  SETS2', J(sd, 1500)); const va = await call('visual_score', { session }, { quiet: true }); console.log('  CUES after sets:true', va.data?.cues?.length); const sm = await call('project_summary', { session }, { quiet: true }); OFF = (sm.data?.sets?.length ?? 12) - 12; }
await call('project_save', { session, path: `${OUT}/keeper-r9.squid`, overwrite: true });
await call('render_contact_sheet', { session, columns: 4, tileWidth: 520, out: `${OUT}/r9-contact.png` });
const an = await call('analysis_run', { session });
const byMove = {}; for (const f of an.data.findings) { const k = f.move.toSet + ':' + f.severity + ':' + f.type; byMove[k] = (byMove[k] ?? 0) + 1; } console.log(JSON.stringify(byMove));
const li = await call('drill_lint', { session, profile: 'high-school', features: [{ sets: [9 + OFF, 10 + OFF], members: 'G1' }, { sets: [7 + OFF], members: 'battery' }, { sets: [5 + OFF], members: 'Rifles' }], exceptions: [{ rule: 'section-static', performers: ['MP1'], reason: 'The mellophones hold the inner end of the bay through the 7/8 and the drum feature (Sets 5 to 8) while the bay re-shapes around them.' }] });
for (const w of li.data.warnings.filter(w => w.severity === 'warning')) console.log(`  [lint] ${w.rule} set ${w.set}: ${w.rationale}`.slice(0, 260) + ' | ' + (w.performers || []).slice(0, 8).join(','));
const cr = await call('show_critique', { session, climax: 12 + OFF }, { quiet: true }); console.log('CRITIQUE', J(cr, 1800));
console.log('PERSET', cr.data.sets.map(p => `${p.set}:${p.footprint}/${p.width}w/${p.frontness}f/b${p.batteryX}`).join(' '));
for (const set of JSON.parse(V('BOX', '[10, 11, 12]'))) await call('render_set', { session, set: set + OFF, view: 'box', width: 1100, paths: 'none', out: `${OUT}/r9-box-${set}.png` }, { quiet: true });
const vs = await call('visual_score', { session }, { quiet: true }); console.log('visual score lines', vs.text.split('\n').length, 'cues', vs.data?.cues?.length);
if (V('MOVES', '1') === '1') for (const set of [11, 12]) await call('render_move', { session, set: set + OFF, format: 'png-strip', view: 'box', frames: 8, width: 640, out: `${OUT}/r9-move-${set}-strip.png` }, { allowError: true, quiet: true });
fs.writeFileSync(`${OUT}/r9-log.txt`, log.join('\n'));
const ds = log.filter(l => /Downstream/.test(l)); console.log('DOWNSTREAM notes', ds.length); ds.slice(0, 6).forEach(l => console.log('  ' + l.slice(0, 500)));
await c.close();
