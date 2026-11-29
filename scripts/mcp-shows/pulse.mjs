// "Pulse": a 32-member indoor percussion ensemble on an 84 × 50 ft floor. A heart monitor in five scenes: the resting heart,
// three leads of trace, arrhythmia in 7/8, the flatline and the shock that restarts it, then the drive to the hit.
// The battery keeps its layering throughout (snares in front, tenors in the middle, basses behind, cymbals on the flanks),
// so sections never cross each other. Coordinates in feet.
import { cleanUp, show } from './common.mjs';

const ft = (x, y) => ({ x, y, unit: 'ft' });
/** n points evenly spaced along a polyline (feet). */
function along(poly, n) {
  const seg = poly.slice(1).map((p, i) => Math.hypot(p[0] - poly[i][0], p[1] - poly[i][1])), L = seg.reduce((a, b) => a + b, 0);
  return Array.from({ length: n }, (_, k) => {
    let d = L * k / (n - 1), i = 0;
    while (i < seg.length - 1 && d > seg[i]) d -= seg[i++];
    const t = seg[i] ? d / seg[i] : 0, a = poly[i], b = poly[i + 1];
    return ft(Math.round((a[0] + (b[0] - a[0]) * t) * 100) / 100, Math.round((a[1] + (b[1] - a[1]) * t) * 100) / 100);
  });
}
/** A heart outline pointing at the audience, sampled from its point so the point and the notch between the lobes both get a dot (even n). */
const heart = (cx, cy, k, n) => along(Array.from({ length: 81 }, (_, i) => { const t = Math.PI + Math.PI * 2 * i / 80; return [cx + k * 16 * Math.sin(t) ** 3, cy - k * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]; }), n + 1).slice(0, n);
const arc = (cx, cy, r, a0, a1, n) => Array.from({ length: n }, (_, k) => { const a = (a0 + (a1 - a0) * k / (n - 1)) * Math.PI / 180; return ft(Math.round((cx + r * Math.cos(a)) * 100) / 100, Math.round((cy + r * Math.sin(a)) * 100) / 100); });
const flanks = (y1, y2 = y1, x1 = 10, x2 = 74) => ({ members: 'Cymbals', shape: { type: 'points', points: [ft(x1, y1), ft(x2, y2)] }, name: 'Flanks' });
const drums = ['Snares', 'Tenors', 'Bass drums'];

await show('pulse', async call => {
  const { data: p } = await call('project_create', { title: 'Pulse', ensemble: 'Indoor percussion · 32', preset: 'indoor-percussion-32' });
  const session = p.session;
  const place = (set, placements) => call('form_place', { session, set, placements });
  const add = args => call('set_add', { session, ...args });
  const notes = (set, text) => call('set_update', { session, set, notes: text });
  const transform = (set, members, op, args) => call('move_transform', { session, set, members, op, ...args });
  const face = (set, members, how, extra = {}) => call('facings_set', { session, set, members, ...how, ...extra });
  await call('timing_import', { session, source: { kind: 'sections', sections: [
    { label: 'Heartbeat', measures: 8, meter: '4/4', tempo: 72 },
    { label: 'Groove', measures: 16, tempo: 132 },
    { label: 'Arrhythmia', measures: 8, meter: '7/8:2+2+3', tempo: 264 },
    { label: 'Flatline', measures: 2, meter: '4/4', tempo: 60, fermata: 3 },
    { label: 'Restart', measures: 8, meter: '6/8', tempo: 96, tempoUnit: 'dotted-quarter' },
    { label: 'Drive', measures: 8, meter: '4/4', tempo: 152, endTempo: 168 },
    { label: 'Hit', measures: 2, tempo: 168 },
  ] } });
  await call('rules_set', { session, profile: 'indoor' });
  // The front ensemble across the front of the floor: keyboards in the middle, timpani and auxiliary at the ends.
  await call('pit_layout', { session, members: ['FE13', 'FE9', 'FE10', 'FE5', 'FE1', 'FE6', 'FE2', 'FE8', 'FE3', 'FE7', 'FE4', 'FE11', 'FE12'], instruments: ['rack', 'timpani', 'synth', 'vibraphone', 'marimba', 'vibraphone', 'marimba', 'xylophone', 'marimba', 'vibraphone', 'marimba', 'synth', 'rack'], gap: '0.1 yd' });
  await call('props_add', { session, name: 'Monitor', at: ft(42, 2), width: '6 yd', depth: '0.4 yd', height: '2.5 yd' });

  // 1–3. The heart: snares draw its point, tenors its sides, basses its lobes; it contracts and fills on the groove.
  await place(1, [{ members: { include: drums, exclude: 'BD3' }, shape: { type: 'points', points: heart(42, 19, .85, 16) }, name: 'Heart', assign: 'section-layers', sectionOrder: drums }, { members: 'BD3', shape: { type: 'points', points: [ft(42, 20)] }, name: 'Core' }, flanks(10, 10, 24, 60)]);
  await face(1, 'battery', { toward: 'center' });
  await notes(1, 'Heartbeat (72): a heart drawn by the battery, its point to the audience: snares at the point, tenors on the sides, basses in the lobes and one bass beating at its core. Cymbals hang over the lobes. Everyone faces in.');

  await add({ arriveAt: { mark: 'Groove' }, name: 'Systole' });
  await transform(2, drums, 'scale', { factor: .82, pivot: ft(42, 21) });
  await place(2, [flanks(15, 15, 22, 62)]);
  await call('move_schedule', { session, set: 2, members: drums, pattern: 'stabs', hits: [0, 8, 16, 24], burst: 2 });
  await face(2, 'battery', { face: 'front' });
  await notes(2, 'Groove (132): the heart contracts in four stabs of two counts and turns to the audience.');

  await add({ counts: 16, name: 'Diastole' });
  await transform(3, drums, 'scale', { factor: 1.45, pivot: ft(42, 21) });
  await place(3, [flanks(20, 20, 16, 68)]);
  await notes(3, 'The heart fills past its first size, everyone opening straight out from the centre.');

  // 4–5. Three leads of trace, staggered like a monitor: snares in front, tenors, basses behind.
  await add({ counts: 16, name: 'Leads' });
  await place(4, [
    { members: 'Snares', shape: { type: 'points', points: along([[12, 33], [22, 33], [25, 31], [28, 33], [31, 33], [33, 35], [36, 27], [39, 36], [42, 33], [56, 33]], 8) }, name: 'Lead I' },
    { members: 'Tenors', shape: { type: 'points', points: [ft(30, 24), ft(39, 24), ft(43, 18), ft(51, 24)] }, name: 'Lead II' },
    { members: 'Bass drums', shape: { type: 'points', points: [ft(34, 12), ft(43, 12), ft(52, 12), ft(56, 6), ft(63, 12)] }, name: 'Lead III' },
    flanks(24, 24, 8, 76),
  ]);
  await face(4, 'battery', { face: 'front' });
  await notes(4, 'm17: the heart unrolls into three leads of an ECG, each spike a beat later than the one in front.');

  await add({ counts: 16, name: 'Scroll' });
  await transform(5, drums, 'translate', { side2: 3, unit: 'steps' });
  await place(5, [flanks(26, 26, 9, 80)]);
  await call('move_schedule', { session, set: 5, members: drums, pattern: 'ripple', order: 'side2-to-side1', spread: 6 });
  await notes(5, 'm21: the traces scroll toward Side 2, rippling from the leading edge.');

  // 6–7. Arrhythmia (7/8): each lead breaks into its own uneven band, then the whole picture lurches.
  await add({ arriveAt: { mark: 'Arrhythmia' }, name: 'Fracture' });
  await place(6, [
    { members: 'Snares', shape: { type: 'scatter', region: { type: 'ellipse', center: ft(46, 33), radiusX: '5.5 yd', radiusY: '1.4 yd' }, spacing: '2.2 steps', seed: 'snare beat' }, name: 'Fracture I' },
    { members: 'Tenors', shape: { type: 'scatter', region: { type: 'ellipse', center: ft(40, 24), radiusX: '3.5 yd', radiusY: '1.2 yd' }, spacing: '2.2 steps', seed: 'tenor beat' }, name: 'Fracture II' },
    { members: 'Bass drums', shape: { type: 'scatter', region: { type: 'ellipse', center: ft(50, 14), radiusX: '4.5 yd', radiusY: '1.3 yd' }, spacing: '2.2 steps', seed: 'bass beat' }, name: 'Fracture III' },
    flanks(12, 30, 14, 78),
  ]);
  await notes(6, 'Arrhythmia (7/8, 2+2+3): each lead breaks into its own uneven band, the bands sliding apart.');

  await add({ counts: 28, name: 'Lurch' });
  await transform(7, drums, 'combined', { ops: [{ op: 'rotate', degrees: -14, pivot: ft(46, 22) }, { op: 'translate', side1: 2, unit: 'steps' }] });
  await place(7, [flanks(8, 34, 20, 76)]);
  await call('move_schedule', { session, set: 7, members: drums, pattern: 'stabs', hits: [0, 7, 14, 21], burst: 4 });
  await notes(7, 'm29: the bands lurch in 7/8 bursts, tilting and drifting back toward Side 1.');

  // 8. Flatline: three flat lines, everyone turned to the monitor through the fermata.
  await add({ arriveAt: { mark: 'Flatline' }, name: 'Flatline' });
  await place(8, [
    { members: 'Snares', shape: { type: 'line', from: ft(18, 32), to: ft(66, 32) }, name: 'Flat I' },
    { members: 'Tenors', shape: { type: 'line', from: ft(28, 24), to: ft(56, 24) }, name: 'Flat II' },
    { members: 'Bass drums', shape: { type: 'line', from: ft(24, 15), to: ft(60, 15) }, name: 'Flat III' },
    flanks(24, 24, 8, 76),
  ]);
  await face(8, 'battery', { face: 'back' });
  await notes(8, 'Flatline (60, fermata): three flat lines; everyone turns to the monitor. Silence.');

  // 9–11. The shock, the restart (6/8) and the bloom.
  await add({ arriveAt: { mark: 'Restart' }, name: 'Shock' });
  await place(9, [
    { members: 'Snares', shape: { type: 'points', points: arc(42, 12, 24, 58, 122, 8) }, name: 'Shock I' },
    { members: 'Tenors', shape: { type: 'points', points: arc(42, 12, 17, 66, 114, 4) }, name: 'Shock II' },
    { members: 'Bass drums', shape: { type: 'points', points: arc(42, 12, 10, 30, 150, 5) }, name: 'Shock III' },
    flanks(22, 22, 14, 70),
  ]);
  await face(9, 'battery', { face: 'front' });
  await call('visual_cue', { session, set: 9, members: 'battery', cue: 'plie', start: 4, end: 8, transition: 1 });
  await notes(9, 'Restart (6/8): the shock: everyone snaps into three tight arcs around one centre and drops into a plié.');

  await add({ counts: 24, name: 'Rhythm' });
  await transform(10, 'Snares', 'rotate', { degrees: 18, pivot: ft(42, 12) });
  await transform(10, 'Tenors', 'rotate', { degrees: -10, pivot: ft(42, 12) });
  await transform(10, 'Bass drums', 'rotate', { degrees: -24, pivot: ft(42, 12) });
  await place(10, [flanks(26, 18, 16, 72)]);
  await notes(10, 'The rhythm returns: the arcs counter-rotate around their common centre.');

  await add({ counts: 24, name: 'Bloom' });
  await place(11, [
    { members: 'Snares', shape: { type: 'points', points: arc(42, 10, 27, 60, 120, 8) }, name: 'Bloom I' },
    { members: 'Tenors', shape: { type: 'points', points: arc(42, 10, 19.5, 64, 116, 4) }, name: 'Bloom II' },
    { members: 'Bass drums', shape: { type: 'points', points: arc(42, 10, 12, 25, 155, 5) }, name: 'Bloom III' },
    flanks(30, 30, 10, 74),
  ]);
  await face(11, 'battery', { face: 'front' });
  await notes(11, 'Drive begins (152): the arcs bloom outward toward the audience, symmetric again.');

  // 12–14. Drive and hit.
  await add({ counts: 16, name: 'Engine' });
  await place(12, [{ members: drums, shape: { type: 'block', center: ft(42, 22), columns: 6, interval: '2.2 steps' }, name: 'Engine', assign: 'section-layers', sectionOrder: drums }, flanks(22, 22, 20, 64)]);
  await notes(12, 'm56 (accelerating): a block, snares in front, tenors then basses behind.');

  await add({ arriveAt: { mark: 'Hit' }, name: 'Arrow' });
  await place(13, [{ members: drums, shape: { type: 'wedge', apex: ft(42, 34), pointing: 'front', spread: 110, interval: '2.4 steps' }, name: 'Arrow', assign: 'section-layers', sectionOrder: drums }, flanks(20, 20, 16, 68)]);
  await face(13, 'battery', { toward: 'box' });
  await notes(13, 'Hit (168): the block sharpens into an arrow at the audience.');

  await add({ counts: 8, name: 'Hit' });
  await transform(14, drums, 'combined', { ops: [{ op: 'scale', factor: 1.18, pivot: ft(42, 34) }, { op: 'translate', forward: 2, unit: 'steps' }] });
  await place(14, [flanks(26, 26, 14, 70)]);
  await call('move_schedule', { session, set: 14, members: 'battery', pattern: 'early', counts: 2 });
  await face(14, 'battery', { toward: 'box' });
  await call('visual_cue', { session, set: 14, members: 'battery', cue: 'second', start: 6, end: 8, transition: .5 });
  await notes(14, 'Final hit: the arrow opens and drives two steps at the audience, cymbals flaring at its tips; arrive two counts early, feet in second, and freeze.');

  await cleanUp(call, session);
  return { session, review: { sets: [1, 4, 6, 8, 9, 11, 13, 14], moves: [2, 7, 10], gifs: [5] } };
}, { profile: 'indoor' });
