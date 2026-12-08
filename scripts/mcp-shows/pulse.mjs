// "Pulse": a 32-member indoor percussion ensemble on an 84 × 50 ft floor. A heart monitor in five scenes: the resting heart,
// three leads of trace, arrhythmia in 7/8, the flatline and the shock that restarts it, then the drive to the hit.
// The battery keeps its layering throughout (snares in front, tenors in the middle, basses behind, cymbals on the flanks),
// so sections never cross each other. Coordinates in feet.
import { cleanUp, show } from './common.mjs';

// Design depth 0–40 ft maps onto the 2–29 ft upstage of the two-row front ensemble.
const ft = (x, y) => ({ x, y: Math.round((2 + y * .68) * 100) / 100, unit: 'ft' });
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
const drums = ['Snares', 'Tenors', 'Bass drums'];
/** Basses always in voice order (BD1 to BD5) along their line or arc. */
const basses = (points, name = 'Basses') => ({ members: 'Bass drums', shape: { type: 'points', points }, assign: 'by-label', name });
const line = (x1, y1, x2, y2, n) => along([[x1, y1], [x2, y2]], n);

await show('pulse', async call => {
  const { data: p } = await call('project_create', { title: 'Pulse', ensemble: 'Indoor percussion · 32', preset: 'indoor-percussion-32' });
  const session = p.session;
  const place = (set, placements) => call('form_place', { session, set, placements });
  const add = args => call('set_add', { session, ...args });
  const notes = (set, text) => call('set_update', { session, set, notes: text });
  const transform = (set, members, op, args) => call('move_transform', { session, set, members, op, ...args });
  const face = (set, members, how, extra = {}) => call('facings_set', { session, set, members, ...how, ...extra });
  const cue = (set, members, what, args = {}) => call('visual_cue', { session, set, members, cue: what, ...args });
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
  // Front ensemble in two rows: keyboards graduated from the marimbas in the middle, timpani, synths and auxiliary behind.
  await call('pit_layout', { session, rows: 2, members: ['FE13', 'FE9', 'FE10', 'FE5', 'FE1', 'FE6', 'FE2', 'FE8', 'FE3', 'FE7', 'FE4', 'FE11', 'FE12'], instruments: ['rack', 'timpani', 'synth', 'vibraphone', 'marimba', 'vibraphone', 'marimba', 'xylophone', 'marimba', 'vibraphone', 'marimba', 'synth', 'rack'], gap: '0.1 yd' });
  await call('props_add', { session, name: 'Monitor', at: ft(42, 2), width: '6 yd', depth: '0.4 yd', height: '2.5 yd' });

  // 1. The heart small and deep, Side 1 of centre; the bass line alone downstage beats it, cymbals beside them.
  await place(1, [
    { members: ['Snares', 'Tenors'], shape: { type: 'points', points: heart(34, 13, .55, 12) }, name: 'Heart', assign: 'section-layers', sectionOrder: ['Snares', 'Tenors'] },
    basses(arc(46, 24, 11, 130, 50, 5), 'Pulse'),
    { members: 'Cymbals', shape: { type: 'points', points: [ft(34, 31), ft(58, 31)] }, name: 'Sparks' },
  ]);
  await face(1, ['Snares', 'Tenors'], { toward: ft(46, 34) });
  await face(1, ['Bass drums', 'Cymbals'], { face: 'front' });
  await notes(1, 'Heartbeat (72): the heart is drawn small and deep by snares and tenors, upstage Side 1 of centre, facing the bass line. The basses, in voice order downstage, play the heartbeat alone; the cymbals spark beside them.');

  // 2–3. The heart comes forward until its point holds the pulse, then fills toward Side 1.
  await add({ arriveAt: { mark: 'Groove' }, name: 'Systole' });
  await place(2, [
    { members: ['Snares', 'Tenors'], shape: { type: 'points', points: heart(42, 14, .75, 12) }, name: 'Heart', assign: 'section-layers', sectionOrder: ['Snares', 'Tenors'] },
    basses(arc(42, 24, 10, 140, 40, 5), 'Pulse'),
    { members: 'Cymbals', shape: { type: 'points', points: [ft(20, 22), ft(64, 22)] }, name: 'Frame' },
  ]);
  await face(2, 'battery', { face: 'front' });
  for (const at of [4, 12, 20, 28]) await cue(2, ['Snares', 'Tenors'], 'contract', { start: at, end: at + 2 });
  await notes(2, 'Groove (132): the heart walks forward until its point holds the bass line, the outline contracting on every second downbeat; the cymbals open to frame it.');

  await add({ counts: 16, name: 'Diastole' });
  await transform(3, 'battery', 'combined', { ops: [{ op: 'scale', factor: 1.25, pivot: ft(42, 16) }, { op: 'translate', side1: 6, unit: 'steps' }] });
  await cue(3, 'battery', 'lean', { start: 4, end: 16, ripple: .25, order: 'side1-to-side2' });
  await notes(3, 'The heart fills and drifts toward Side 1; the lean ripples across it like blood through a chamber.');

  // 4–5. Three leads of an ECG stacked on a diagonal: basses in front from Side 1, snares, tenors upstage toward Side 2.
  await add({ counts: 16, name: 'Leads' });
  await place(4, [
    basses(along([[6, 37], [14, 37], [18, 33], [22, 40], [26, 37], [40, 37]], 5), 'Lead I'),
    { members: 'Snares', shape: { type: 'points', points: along([[18, 27], [30, 27], [33, 25], [36, 27], [39, 27], [41, 29], [44, 21], [47, 30], [50, 27], [62, 27]], 8) }, name: 'Lead II' },
    { members: 'Tenors', shape: { type: 'points', points: along([[40, 16], [52, 16], [56, 10], [64, 16], [72, 16]], 4) }, name: 'Lead III' },
    { members: 'Cymbals', shape: { type: 'points', points: [ft(4, 31), ft(74, 20)] }, name: 'Cursors' },
  ]);
  // The leads unroll in turn from the front: the bass line lands first, the tenors last.
  await call('staggered_development', { session, set: 4, members: 'all', by: 'section', order: 'front-to-back' });
  await cue(4, 'Snares', 'lean', { start: 6, end: 14, ripple: .5, order: 'side1-to-side2' });
  await notes(4, 'm17: the heart unrolls into three leads of an ECG stacked on a diagonal: the basses in front from Side 1 (voice order), the snares in the middle, the tenors upstage toward Side 2. The cymbals are the cursors at the ends.');

  await add({ counts: 16, name: 'Scroll' });
  await transform(5, 'battery', 'translate', { side2: 4, unit: 'steps' });
  await call('move_schedule', { session, set: 5, members: 'battery', pattern: 'ripple', order: 'side2-to-side1', spread: 6 });
  await cue(5, ['Snares', 'Tenors'], 'turn', { start: 6, end: 14, ripple: .3, order: 'side2-to-side1' });
  await cue(5, 'Bass drums', 'lean', { start: 8, end: 16 });
  await notes(5, 'm21: the traces scroll toward Side 2, rippling from the leading edge; the upper leads turn in a wave from Side 2 as they settle and the bass line leans into the scroll.');

  // 6–7. Arrhythmia (7/8): the snares come down for their feature Side 2 of centre; then one jagged trace.
  await add({ arriveAt: { mark: 'Arrhythmia' }, name: 'Fracture' });
  await place(6, [
    { members: 'Snares', shape: { type: 'points', points: arc(52, 20, 14, 145, 35, 8) }, name: 'Snare feature' },
    basses(line(10, 22, 30, 18, 5), 'Fracture'),
    { members: 'Tenors', shape: { type: 'points', points: [ft(58, 12), ft(64, 9), ft(70, 12), ft(64, 15)] }, name: 'Diamond' },
    { members: 'Cymbals', shape: { type: 'points', points: [ft(36, 36), ft(68, 34)] }, name: 'Frame' },
  ]);
  await call('feature_stage', { session, set: 6, members: 'Snares' });
  await face(6, 'Snares', { face: 'front' });
  await cue(6, 'Snares', 'note', { start: 8, end: 16, text: 'snare feature: back-sticking, heads up' });
  await notes(6, 'Arrhythmia (7/8, 2+2+3): the snares come down Side 2 of centre in an arc for their feature; the basses skew into a line upstage Side 1 and the tenors close into a diamond upstage Side 2.');

  await add({ counts: 28, name: 'Fibrillation' });
  const trace = along([[72, 8], [66, 14], [60, 10], [54, 18], [48, 14], [42, 23], [36, 19], [29, 28], [23, 25], [16, 34]], 17);
  await place(7, [
    { members: ['Tenors', 'Snares'], shape: { type: 'points', points: trace.slice(0, 12) }, name: 'Fibrillation', assign: 'section-runs', sectionOrder: ['Tenors', 'Snares'] },
    basses(trace.slice(12).reverse(), 'Fibrillation tail'),
    { members: 'Cymbals', shape: { type: 'points', points: [ft(12, 38), ft(74, 12)] }, name: 'Ends' },
  ]);
  await call('move_schedule', { session, set: 7, members: 'Tenors', pattern: 'late', counts: 14 });
  await cue(7, 'Tenors', 'note', { start: 0, end: 14, text: 'tenor sweeps and crossovers in place' });
  await cue(7, ['Snares', 'Bass drums'], 'contract', { start: 0, end: 2 });
  await cue(7, ['Snares', 'Bass drums'], 'contract', { start: 7, end: 9 });
  await notes(7, 'm29: one jagged trace from upstage Side 2 to downstage Side 1: tenors at the top (after their sweeps in place), snares, then the basses in voice order; the cymbals close both ends.');

  // 8. Flatline: three flat lines upstage, everyone turned to the monitor through the fermata.
  await add({ arriveAt: { mark: 'Flatline' }, name: 'Flatline' });
  await place(8, [
    { members: 'Tenors', shape: { type: 'line', from: ft(44, 7), to: ft(66, 7) }, name: 'Flat III' },
    { members: 'Snares', shape: { type: 'line', from: ft(20, 13), to: ft(64, 13) }, name: 'Flat II' },
    basses(line(20, 19, 48, 19, 5), 'Flat I'),
    { members: 'Cymbals', shape: { type: 'points', points: [ft(12, 15), ft(72, 15)] }, name: 'Flat ends' },
  ]);
  await face(8, 'battery', { face: 'back' });
  await cue(8, 'battery', 'contract', { start: 24, end: 28 });
  await notes(8, 'Flatline (60, fermata): three flat lines upstage, everyone turned to the monitor and folded over. Silence.');

  // 9–11. The shock (6/8), the bass feature and the bloom; the basses stay the front layer to the end.
  await add({ arriveAt: { mark: 'Restart' }, name: 'Shock' });
  await place(9, [
    basses(arc(42, 12, 22, 130, 50, 5), 'Shock I'),
    { members: 'Snares', shape: { type: 'points', points: arc(42, 12, 15, 140, 40, 8) }, name: 'Shock II' },
    { members: 'Tenors', shape: { type: 'points', points: arc(42, 12, 9, 120, 60, 4) }, name: 'Shock III' },
    { members: 'Cymbals', shape: { type: 'points', points: [ft(16, 30), ft(68, 30)] }, name: 'Flash' },
  ]);
  await face(9, 'battery', { face: 'front' });
  await cue(9, 'battery', 'jump', { start: 5, end: 7 });
  await cue(9, 'Cymbals', 'note', { start: 7, end: 8, text: 'crash, plates high' });
  await call('visual_cue', { session, set: 9, members: drums, cue: 'plie', start: 7, end: 8, transition: .5 });
  await notes(9, 'Restart (6/8): the shock: everyone leaps forward into three arcs around one centre, basses outside, and lands in a plié; the cymbals flash.');

  await add({ counts: 24, name: 'Basses' });
  await place(10, [
    basses(arc(42, 24, 9, 140, 40, 5), 'Bass feature'),
    { members: 'Snares', shape: { type: 'points', points: arc(42, 12, 15, 160, 20, 8) }, name: 'Restart II' },
    { members: 'Tenors', shape: { type: 'line', from: ft(36, 9), to: ft(48, 9) }, name: 'Restart III' },
    { members: 'Cymbals', shape: { type: 'points', points: [ft(24, 33), ft(60, 33)] }, name: 'Frame' },
  ]);
  await call('feature_stage', { session, set: 10, members: 'Bass drums' });
  await cue(10, ['Snares', 'Tenors'], 'turn', { start: 12, end: 24, ripple: .5, order: 'center-out' });
  await notes(10, 'The bass line tightens forward for its split-note feature, in voice order, a clear lane in front of it; the snares open their arc behind and the tenors draw back, turning in a ripple from the centre.');

  await add({ counts: 24, name: 'Bloom' });
  await place(11, [
    basses(arc(50, 4, 29, 122, 58, 5), 'Bloom I'),
    { members: 'Snares', shape: { type: 'points', points: arc(50, 4, 21, 140, 40, 8) }, name: 'Bloom II' },
    { members: 'Tenors', shape: { type: 'points', points: arc(50, 4, 13, 135, 45, 4) }, name: 'Bloom III' },
    { members: 'Cymbals', shape: { type: 'points', points: [ft(20, 30), ft(74, 28)] }, name: 'Bloom ends' },
  ]);
  await face(11, 'battery', { face: 'front' });
  await cue(11, drums, 'lean-back', { start: 14, end: 24, ripple: .2, order: 'center-out' });
  await notes(11, 'Drive begins (152): the arcs bloom outward toward the audience and swing open toward Side 2, everyone opening back from the centre out as the bloom lands.');

  // 12–14. Drive and hit.
  await add({ counts: 16, name: 'Engine' });
  await place(12, [basses(line(31, 33.5, 49, 33.5, 5), 'Engine front'),
    { members: ['Snares', 'Tenors'], shape: { type: 'block', center: ft(40, 20), columns: 4, interval: '2.6 steps' }, name: 'Engine', assign: 'section-layers', sectionOrder: ['Snares', 'Tenors'] },
    { members: 'Cymbals', shape: { type: 'points', points: [ft(16, 28), ft(56, 28)] }, name: 'Sparks' }]);
  await cue(12, ['Snares', 'Tenors'], 'note', { start: 8, end: 16, text: 'back-sticking, heads down' });
  await notes(12, 'Accelerating (152 → 168): an engine block just Side 1 of centre, the basses a line across its front in voice order, snares then tenors behind; the cymbals flank it.');

  await add({ arriveAt: { mark: 'Hit' }, name: 'Arrow' });
  // A blunt arrowhead: the bass line is the head, the snares and tenors its swept-back arms.
  const arm = (k, side) => ft(Math.round((42 + side * (8 + 3.45 * k)) * 100) / 100, Math.round((34 - 2.89 * k) * 100) / 100);
  await place(13, [basses(line(34, 34, 50, 34, 5), 'Arrowhead'),
    { members: 'Snares', shape: { type: 'points', points: [1, 2, 3, 4].flatMap(k => [arm(k, -1), arm(k, 1)]) }, name: 'Arms' },
    { members: 'Tenors', shape: { type: 'points', points: [5, 6].flatMap(k => [arm(k, -1), arm(k, 1)]) }, name: 'Barbs' },
    { members: 'Cymbals', shape: { type: 'points', points: [ft(9, 26), ft(75, 26)] }, name: 'Tips' }]);
  await face(13, 'battery', { toward: 'box' });
  await cue(13, ['Snares', 'Tenors'], 'lean', { start: 8, end: 16, ripple: .25, order: 'center-out' });
  await cue(13, 'Bass drums', 'contract', { start: 12, end: 16 });
  await notes(13, 'Hit (168): the engine sharpens into a blunt arrowhead at the audience, the bass line its head in voice order, snares and tenors its swept-back arms; the cymbals at its tips.');

  await add({ counts: 8, name: 'Hit' });
  await transform(14, 'battery', 'combined', { ops: [{ op: 'scale', factor: 1.12, pivot: ft(42, 34) }, { op: 'translate', forward: 2, unit: 'steps' }] });
  await call('move_schedule', { session, set: 14, members: 'battery', pattern: 'early', counts: 2 });
  await face(14, 'battery', { toward: 'box' });
  await cue(14, drums, 'lunge', { start: 6, end: 8 });
  await cue(14, 'Cymbals', 'note', { start: 7, end: 8, text: 'crash, plates to the box' });
  await notes(14, 'Final hit: the arrow opens and drives two steps at the audience, arrives two counts early and lunges on the last note.');

  await cleanUp(call, session, 3, { all: true });
  return { session, review: { sets: [1, 4, 6, 7, 8, 10, 13, 14], moves: [2, 7, 10], gifs: [9] } };
}, { profile: 'indoor' });
