// The Keeper as the reviewer rebuilt it in round 6 (its v6), from build-r5.mjs (round 5, v7), which came from build-advised.mjs;
// round 5 changes are marked "Advice:" with the message that called for them. Run with REPAIR=4.
import { open, OUT } from './lib.mjs';
import fs from 'node:fs';
const STOP = Number(process.env.STOP_AT ?? 99), HAND = process.env.HAND === '1', V = (k, d) => process.env[k] ?? d;
const { c, call, log, img } = await open();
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
await call('cast_roles', { session, roles: { 'G1': 'soloist' } }, { allowError: true });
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
  // R6: the beam grows out of the lamp toward Side 1, member by member (round 5's section-by-section build is now refused).
  for (const args of JSON.parse(V('DEV2', '[{"by":"member","style":"grow","order":"side2-to-side1"},{"by":"form","style":"arrive","order":"side2-to-side1"}]'))) {
    const sd = await call('staggered_development', { session, set: 2, members: 'winds', ...args }, { allowError: true }); console.log('  DEV2', JSON.stringify(args), sd.text.slice(0, 900).replace(/\n/g, ' | '));
    if (!sd.isError) { for (let k = 0; k < 3; k++) { const rs = await call('repair_suggest', { session, set: 12, maxSuggestions: 3 }, { allowError: true }); console.log('  FIX12', rs.text.split('\n')[0].slice(0, 300)); const b = rs.data?.suggestions?.[0]; if (!b || /no local fix/.test(rs.text)) break; await call('repair_apply', { session, suggestion: b.id }, { allowError: true }); } break; }
  }
  notes[2] = 'Beam (144) arrives: the fog becomes a beam of light, two long arms opening from the lighthouse toward the Side 1 end, high brass on the front arm, woodwinds and tubas on the back arm, the battery behind the lamp end; the flags a halo in front of it, turning to the audience in gold; horns rise from the lamp outward.';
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
  cueQ.push(['visual_cue', { session, set: 4, members: 'brass', cue: 'horns-up', start: 28, end: 32, angle: 30 }]);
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
  HAND && cueQ.push(['visual_cue', { session, set: 5, members: 'Rifles', cue: 'spin', start: 14, end: 18 }]);
  HAND && cueQ.push(['visual_cue', { session, set: 5, members: 'Rifles', cue: 'toss', toss: 'triple', start: 21, end: 28, ripple: 0.5, order: 'side1-to-side2' }]);
  cueQ.push(['visual_cue', { session, set: 5, members: 'winds', cue: 'lean-back', start: 0, end: 7 }]);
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
  cueQ.push(['visual_cue', { session, set: 6, members: 'winds', cue: 'horns-down', start: 21, end: 28 }]);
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
  cueQ.push(['visual_cue', { session, set: 7, members: 'winds', cue: 'contract', start: 0, end: 3 }]);
  HAND && cueQ.push(['visual_cue', { session, set: 7, members: 'Flags', cue: 'kneel', start: 18, end: 24 }]);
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
    { members: ['Trumpets', 'Mellophones', 'Trombones', 'Euphoniums'], shape: { type: 'curve', points: [{ x: 24, y: 38 }, { x: 34.5, y: 30.5 }, { x: 50, y: 26 }, { x: 65.5, y: 30.5 }, { x: 76, y: 38 }] }, name: 'Reflector front' },
    { members: ['Tubas', 'Flutes', 'Clarinets', 'Alto saxes', 'Tenor saxes', 'Bari saxes'], shape: { type: 'curve', points: [{ x: 22.7, y: 36.2 }, { x: 33.6, y: 28.5 }, { x: 50, y: 23.8 }, { x: 66.4, y: 28.5 }, { x: 77.3, y: 36.2 }] }, name: 'Reflector back' },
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
  cueQ.push(['visual_cue', { session, set: 9, members: 'winds', cue: 'horns-level', start: 0, end: 4 }]);
  HAND && cueQ.push(['visual_cue', { session, set: 9, members: 'Flags', cue: 'flag-up', start: 8, end: 16, spread: 6, order: 'center-out' }]);
  HAND && cueQ.push(['visual_cue', { session, set: 9, members: 'G1', cue: 'toss', toss: 'single', start: 12, end: 16 }]);
  cueQ.push(['visual_cue', { session, set: 9, members: 'winds', cue: 'lean', start: 8, end: 16, ripple: 0.08, order: 'center-out' }]);
  notes[9] = 'Keeper m5 (60): the guard feature. The bay closes into the reflector of the lamp, a two-rank bowl opening to the audience with the battery at its focus; in its mouth the flags in a soft arc turned toward the keeper on the rock front and centre, horns level, the lean spreading from the centre.';
}
if (STOP >= 10) {
  // Set 10: Lamp. The lens closes into a ring around the sabres; horns up through the fermata.
  await add({ arriveAt: { mark: 'Storm' }, name: 'Lamp' });
  await place(10, [
    { members: ['Trumpets', 'Mellophones', 'Trombones', 'Euphoniums'], shape: { type: 'curve', points: TILT10([{ x: 29, y: 40 }, { x: 37, y: 30 }, { x: 50, y: 25 }, { x: 63, y: 30 }, { x: 71, y: 40 }], 'x') }, name: 'Reflector front' },
    { members: ['Tubas', 'Flutes', 'Clarinets', 'Alto saxes', 'Tenor saxes', 'Bari saxes'], shape: { type: 'curve', points: TILT10([{ x: 27.3, y: 38.6 }, { x: 35.7, y: 28.2 }, { x: 50, y: 22.8 }, { x: 64.3, y: 28.2 }, { x: 72.7, y: 38.6 }], 'x') }, name: 'Reflector back' },
    { members: 'Sabres', shape: { type: 'line', from: { x: 46.75, y: 17 }, angle: 0, length: 6.5 }, name: 'Sabres', fit: true },
  ]);
  cueQ.push(['visual_cue', { session, set: 10, members: 'winds', cue: 'horns-up', start: 12, end: 16, angle: 35 }]);
  HAND && cueQ.push(['visual_cue', { session, set: 10, members: 'Flags', cue: 'flag-up', start: 12, end: 16 }]);
  HAND && cueQ.push(['visual_cue', { session, set: 10, members: 'Sabres', cue: 'toss', toss: 'double', start: 12, end: 16 }]);
  notes[10] = 'Storm downbeat after the fermata: the reflector draws in around its focus, the battery, and the guard in its mouth; horns up and flags up through the fermata.';
}
if (STOP >= 11) {
  // Set 11: Storm (168). The reflector breaks open at its top into the silhouette of the tower; the battery drives back through the gap.
  await add({ arriveAt: { measure: 55 }, name: 'Storm' });
  await call('move_transform', { session, set: 11, members: 'winds@side1', op: 'rotate', degrees: -16, pivot: { x: 29, y: 40 } });
  await call('move_transform', { session, set: 11, members: 'winds@side2', op: 'rotate', degrees: 16, pivot: { x: 71, y: 40 } });
  // Advice (repair_suggest, Set 11): "place it again with assign: \"voiced\" ... and sequence: true".
  await place(11, [
    { members: 'battery', shape: { type: 'block', center: { x: 50, y: 22.5 }, rows: 4, columns: 5 }, assign: 'battery', name: 'Battery' },
    { members: 'Sabres', shape: { type: 'line', from: { x: 46.75, y: 15 }, angle: 0, length: 6.5 }, name: 'Sabres', fit: true },
    { members: 'Rifles', shape: { type: 'line', from: { x: 8, y: 37 }, angle: 35, length: 11 }, name: 'Rifle storm' },
  ], { sequence: true });
  await place(11, [{ members: { include: 'Flags', exclude: 'G1' }, shape: { type: 'wedge', apex: { x: 50, y: 39 }, angle: 'back', length: 17 }, name: 'Beam' }, { members: 'G1', shape: { type: 'points', points: [{ x: 50, y: 42 }] }, name: 'Lamp' }]);
  const sh = await call('dots_shift', { session, set: 11, members: { include: 'all', exclude: 'Rifles' }, side2: 5 }); console.log(sh.text.slice(0, 600));
  await call('feature_stage', { session, set: 11, members: 'Flags' });
  await call('facings_set', { session, set: 11, members: 'all', face: 'front' });
  HAND && cueQ.push(['visual_cue', { session, set: 11, members: 'Rifles', cue: 'toss', toss: 'double', start: 20, end: 24 }]);
  cueQ.push(['visual_cue', { session, set: 11, members: 'brass', cue: 'horn-swing', toward: 'box', start: 16, end: 20 }]);
  HAND && cueQ.push(['visual_cue', { session, set: 11, members: 'Flags', cue: 'spin', start: 8, end: 16, ripple: 0.5, order: 'center-out' }]);
  notes[11] = 'Storm m7 (168): the reflector breaks open at its top into the silhouette of the tower, the two halves swinging back from their front ends while the battery drives back through the gap; the flags pour out of the gap as the beam of the lamp, a wedge aimed at the audience; the rifles storm the Side 1 corner with doubles; horns swing to the box.';
}
if (STOP >= 12) {
  // Set 12: Landfall. Two-rank company front across the front hash, brass in front; battery behind it; the guard low in front.
  await add({ arriveAt: { measure: 61 }, name: 'Landfall' });
  const at11 = async sel => (await call('query_positions', { session, set: 11, members: sel }, { quiet: true })).data.positions.slice().sort((a, b) => a.x - b.x).map(p => p.label);
  const frontOrder = await at11(['Trumpets', 'Mellophones', 'Trombones', 'Euphoniums']), backOrder = await at11(['Tubas', 'Flutes', 'Clarinets', 'Alto saxes', 'Tenor saxes', 'Bari saxes']);
  await place(12, [
    { members: frontOrder, shape: { type: 'arc', from: { x: 20, y: 32 }, to: { x: 80, y: 32 }, bulge: 2 }, assign: 'list-order', name: 'Landfall front', fit: true },
    { members: backOrder, shape: { type: 'arc', from: { x: 20.5, y: 29.8 }, to: { x: 79.5, y: 29.8 }, bulge: 2 }, assign: 'list-order', name: 'Landfall back', fit: true },
    { members: 'G2-G8', shape: { type: 'arc', from: { x: 26, y: 43.5 }, to: { x: 44, y: 41.5 }, bulge: 1, toward: 'back' }, name: 'Flags S1', fit: true },
    { members: 'G9-G16', shape: { type: 'arc', from: { x: 56, y: 41.5 }, to: { x: 76, y: 43.5 }, bulge: 1, toward: 'back' }, name: 'Flags S2', fit: true },
    { members: 'G1', shape: { type: 'points', points: [{ x: 50, y: 44 }] }, name: 'Keeper' },
    { members: 'Rifles', shape: { type: 'line', from: { x: 12, y: 43 }, angle: 0, length: 11 }, name: 'Rifles' },
      ]);
  await place(12, [{ members: 'Sabres', shape: { type: 'line', from: { x: 46.75, y: 16.5 }, angle: 0, length: 6.5 }, name: 'Sabres', fit: true }]);
  await call('move_transform', { session, set: 12, members: 'battery', op: 'translate', side1: 5 });
  await call('facings_set', { session, set: 12, members: 'all', face: 'front' });
  // R6: the company front zips out from the centre and lands whole on the final hit, with counts borrowed from the storm.
  for (let k = 0; k < 3; k++) { const rs = await call('repair_suggest', { session, set: 12, strategies: ['nudge', 'stagger'], maxSuggestions: 3 }, { allowError: true }); console.log('  NUDGE12', rs.text.split('\n')[0].slice(0, 300)); const b = rs.data?.suggestions?.[0]; if (!b) break; await call('repair_apply', { session, suggestion: b.id }, { allowError: true }); }
  if (V('DEV12', '0') !== '0') for (const args of JSON.parse(V('DEV12ARGS', '[{"by":"member","style":"grow","order":"center-out","borrow":3},{"by":"member","style":"grow","order":"center-out","borrow":2},{"by":"member","style":"grow","order":"center-out"}]'))) {
    const sd = await call('staggered_development', { session, set: 12, members: 'winds', ...args }, { allowError: true }); console.log('  DEV12', JSON.stringify(args), sd.text.slice(0, 900).replace(/\n/g, ' | '));
    if (!sd.isError) { for (let k = 0; k < 3; k++) { const rs = await call('repair_suggest', { session, set: 12, maxSuggestions: 3 }, { allowError: true }); console.log('  FIX12', rs.text.split('\n')[0].slice(0, 300)); const b = rs.data?.suggestions?.[0]; if (!b || /no local fix/.test(rs.text)) break; await call('repair_apply', { session, suggestion: b.id }, { allowError: true }); } break; }
  }
  cueQ.push(['visual_cue', { session, set: 12, members: 'winds', cue: 'horns-up', start: 20, end: 24, angle: 35 }]);
  HAND && cueQ.push(['visual_cue', { session, set: 12, members: 'Flags', cue: 'flag-up', start: 20, end: 24 }]);
  HAND && cueQ.push(['visual_cue', { session, set: 12, members: ['Rifles', 'Sabres'], cue: 'toss', toss: 'quad', start: 18, end: 24 }]);
  HAND && cueQ.push(['visual_cue', { session, set: 12, members: { include: 'Flags', exclude: 'G1' }, cue: 'kneel', start: 16, end: 20 }]);
  notes[12] = 'Landfall (168 to 176): the final hit. The tower swings shut into a two-rank company front across the front hash, brass in front, horns up; the battery holds behind its centre; the flags kneel low in front with flags up around the keeper on the rock; rifle and sabre quads.';
}
for (const [set, text] of Object.entries(notes)) await call('set_update', { session, set: Number(set), notes: text });
const gp0 = await call('guard_phrase', { session, set: 2, through: 12 }, { allowError: true }); console.log('GP', gp0.text.slice(0, 600));
if (V('IMPACT12', '1') === '1') { const gi = await call('guard_phrase', { session, set: 12, style: 'impact', replace: true }, { allowError: true }); console.log('GP12', gi.text.slice(0, 600)); }
if (V('LAYER', '1') === '1') {
  // R6: counterpoint the guard: rifles and sabres frame the flag feature with body work only, and the final hit layers the tosses.
  const L9 = await call('guard_phrase', { session, set: 9, members: ['Rifles', 'Sabres'], phrase: [{ cue: 'lean', counts: 8 }, { cue: 'kneel', counts: 8 }], replace: true }, { allowError: true }); console.log('L9', L9.text.slice(0, 300));
  const L12r = await call('guard_phrase', { session, set: 12, members: 'Rifles', phrase: [{ cue: 'spin', counts: 4 }, { cue: 'lunge', counts: 4 }, { cue: 'toss', toss: 'double', counts: 4 }, { cue: 'contract', counts: 4 }, { cue: 'spin', counts: 2 }, { cue: 'toss', toss: 'quad', counts: 6, ripple: 'center-out', spread: 1 }], replace: true }, { allowError: true }); console.log('L12r', L12r.text.slice(0, 300));
  const L12s = await call('guard_phrase', { session, set: 12, members: 'Sabres', phrase: [{ cue: 'turn', counts: 4 }, { cue: 'spin', counts: 4 }, { cue: 'lean', counts: 8 }, { cue: 'spin', counts: 3 }, { cue: 'toss', toss: 'triple', counts: 5 }], replace: true }, { allowError: true }); console.log('L12s', L12s.text.slice(0, 300));
}
for (const [tool, args] of cueQ) await call(tool, args, { allowError: true });
for (const [set, cue, start, end, extra] of [[3, 'lean', 8, 16, { spread: 4, order: 'side2-to-side1' }], [6, 'contract', 0, 4, {}], [8, 'lean-back', 0, 8, {}], [11, 'jump', 0, 2, {}], [12, 'lunge', 14, 20, { spread: 2, order: 'center-out' }]]) await call('visual_cue', { session, set, members: 'winds', cue, start, end, ...extra }, { allowError: true });
const gp = await call('guard_phrase', { session, set: 2, through: 12 }, { allowError: true });
console.log(gp.text.slice(0, 1500));
for (const set of [5, 9, 12]) { const v = await call('visual_score', { session, set: undefined, sets: set, members: 'guard' }, { quiet: true }); fs.writeFileSync(`${OUT}/score-guard-${set}.txt`, v.text); }
if (process.env.REPAIR) {
  for (let round = 0; round < Number(process.env.REPAIR); round++) {
    const lintNow = await call('drill_lint', { session, profile: 'high-school' }, { quiet: true });
    const an0 = await call('analysis_run', { session }, { quiet: true });
    const bad = new Set([...lintNow.data.warnings.filter(w => w.severity === 'warning' && w.set).map(w => w.set), ...an0.data.findings.filter(f => f.severity === 'danger' || f.type === 'stride').map(f => f.move.toSet)]);
    if (!bad.size) break;
    for (const set of [...bad].sort((a, b) => a - b)) {
      const sug = await call('repair_suggest', { session, set, maxSuggestions: 4 }, { allowError: true });
      const best = sug.data?.suggestions?.[0];
      console.log(`  repair set ${set}: ${sug.text.split('\n')[0].slice(0, 300)}`);
      if (best) await call('repair_apply', { session, suggestion: best.id }, { allowError: true });
    }
  }
}
let OFF = 0;
if (V('SETS2', '0') === '1') { const sd = await call('staggered_development', { session, set: 2, members: 'winds', by: 'form', style: 'arrive', order: 'side2-to-side1', sets: true, name: 'Beam' }, { allowError: true }); console.log('  SETS2', sd.text.slice(0, 700).replace(/\n/g, ' | ')); const sm = await call('project_summary', { session }, { quiet: true }); OFF = (sm.data?.sets?.length ?? sm.data?.setCount ?? 12) - 12; console.log('  OFF', OFF, JSON.stringify(sm.data).slice(0, 200)); }
await call('project_save', { session, path: `${OUT}/keeper-r6.squid`, overwrite: true });
const sheet = await call('render_contact_sheet', { session, columns: 4, tileWidth: 520, out: `${OUT}/r6-contact.png` });
const an = await call('analysis_run', { session });
console.log(an.text.split('\n')[0]); const byMove = {}; for (const f of an.data.findings) { const k = f.move.toSet + ':' + f.severity + ':' + f.type; byMove[k] = (byMove[k] ?? 0) + 1; } console.log(JSON.stringify(byMove));
const li = await call('drill_lint', { session, profile: 'high-school', features: [{ sets: [9 + OFF, 10 + OFF], members: 'G1' }, { sets: [7 + OFF], members: 'battery' }, { sets: [5 + OFF], members: 'Rifles' }], exceptions: [{ rule: 'section-static', performers: ['MP1'], reason: 'The mellophones hold the inner end of the bay through the 7/8 and the drum feature (Sets 5 to 8) while the bay re-shapes around them; they move again into the reflector.' }] });
for (const w of li.data.warnings.filter(w => w.severity === 'warning')) console.log(`  [lint] ${w.rule} set ${w.set}: ${w.rationale}`.slice(0, 260) + ' | ' + (w.performers||[]).slice(0,8).join(','));
const cr = await call('show_critique', { session, climax: 12 + OFF }, { quiet: true }); console.log('CRITIQUE', cr.text.slice(0, 1400).replace(/\n/g, ' | '));
for (const set of JSON.parse(V('BOX', '[2, 9, 11, 12]'))) await call('render_set', { session, set, view: 'box', width: 1100, paths: 'none', out: `${OUT}/r6-box-${set}.png` }, { quiet: true });
const vs = await call('visual_score', { session }, { quiet: true }); console.log('visual score lines', vs.text.split('\n').length);
if (V('MOVE12', '1') === '1') { await call('render_move', { session, set: 12 + OFF, format: 'png-strip', view: 'box', frames: 8, width: 700, out: `${OUT}/r6-move-12-box-strip.png` }, { allowError: true }); await call('render_move', { session, set: 12 + OFF, format: 'gif', view: 'box', width: 720, out: `${OUT}/r6-move-12-box.gif` }, { allowError: true }); }
fs.writeFileSync(`${OUT}/r6-log.txt`, log.join('\n'));
await c.close();
