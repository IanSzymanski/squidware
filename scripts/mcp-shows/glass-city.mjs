// "Glass City": a 72-member high school band on a high school field. The city opens far away in the backfield and surges
// forward when the lights come on. Opener (96, then 168), a ballad at 66 that features
// the woodwinds, and a closer at 176 that accelerates to 192. The band keeps one layering throughout (woodwinds in front,
// brass behind them in mirrored columns with the low brass outside) so moves stay short and sections never cross. The
// battery travels with the visual (off-centre in the traffic, inside the intersection) with its basses together in voice
// order, and the guard is featured front and centre on the Glint fermata, then changes silks for each movement.
import { cleanUp, show, steps } from './common.mjs';

const BRASS_OUT_IN = ['Sousaphones', 'Baritones', 'Trombones', 'Mellophones', 'Trumpets'];
const WW_CENTER_OUT = ['Flutes', 'Clarinets', 'Alto saxes', 'Tenor saxes'];
const BAT_CENTER_OUT = ['Snares', 'Tenors', 'Bass drums'];
const P = (x, y) => ({ x, y });
const line = (from, to, extra = {}) => ({ type: 'line', from, to, ...extra });

await show('glass-city', async call => {
  const { data: p } = await call('project_create', { title: 'Glass City', ensemble: 'High school band · 72', preset: 'high-school-band-72' });
  const session = p.session;
  const place = (set, placements, extra = {}) => call('form_place', { session, set, placements, ...extra });
  const add = args => call('set_add', { session, ...args });
  const notes = (set, text) => call('set_update', { session, set, notes: text });
  const transform = (set, members, op, args) => call('move_transform', { session, set, members, op, ...args });
  const face = (set, members, how) => call('facings_set', { session, set, members, ...how });
  const brass = (shape, extra = {}) => ({ members: 'brass', shape, assign: 'section-columns', sectionOrder: BRASS_OUT_IN, name: 'Brass', ...extra });
  const ww = (shape, extra = {}) => ({ members: 'woodwinds', shape, assign: 'section-runs', order: 'center-out', sectionOrder: WW_CENTER_OUT, name: 'Woodwinds', ...extra });
  const bat = (shape, extra = {}) => ({ members: 'battery', shape, assign: 'section-runs', order: 'center-out', sectionOrder: BAT_CENTER_OUT, name: 'Battery', ...extra });
  const guard = (shape, extra = {}) => ({ members: 'Color guard', shape, name: 'Guard', ...extra });
  // The battery as a unit: snares and tenor in front, the bass line just behind them in voice order, so the basses never split.
  const drums = (x, y, wide = 2.6) => [
    { members: ['Snares', 'Tenors'], shape: line(P(x - wide, y), P(x + wide, y)), assign: 'section-runs', order: 'center-out', sectionOrder: ['Snares', 'Tenors'], name: 'Drums' },
    { members: 'Bass drums', shape: line(P(x - 1.6, y - 1.7), P(x + 1.6, y - 1.7)), assign: 'by-label', name: 'Basses' },
  ];
  const cue = (set, members, what, args = {}) => call('visual_cue', { session, set, members, cue: what, ...args });

  await call('timing_import', { session, source: { kind: 'sections', sections: [
    { label: 'I. Skyline', movement: 'I. Skyline', measures: 4, meter: '4/4', tempo: 96 },
    { label: 'A', measures: 16, tempo: 168 },
    { label: 'B', measures: 8, tempo: 168 },
    { label: 'Glint', measures: 2, tempo: 168, endTempo: 120, fermata: 2 },
    { label: 'II. Reflection', movement: 'II. Reflection', measures: 16, tempo: 66 },
    { label: 'Still', measures: 2, tempo: 66, endTempo: 56, fermata: 3 },
    { label: 'III. Rush Hour', movement: 'III. Rush Hour', measures: 16, tempo: 176 },
    { label: 'Accel', measures: 4, tempo: 176, endTempo: 192 },
    { label: 'Final', measures: 4, tempo: 192 },
  ] } });
  await call('cast_roles', { session, roles: { FL1: 'soloist', CL1: 'soloist' } });
  await call('rules_set', { session, profile: 'high-school' });
  await call('pit_layout', { session, instruments: ['timpani', 'marimba', 'vibraphone', 'marimba', 'rack'] });
  await call('equipment_set', { session, members: 'Color guard', equipment: 'flag', flagColor: '#8fd3ff' });

  const complete = await steps([
    // ===== I. Skyline =====
    [1, async () => {
      await place(1, [
        brass({ type: 'union', mirror: true, counts: [4, 6, 5], parts: [line(P(30, 19.5), P(30, 15)), line(P(38, 19.5), P(38, 12)), line(P(46, 19.5), P(46, 13.5))] }, { name: 'Towers' }),
        ww(line(P(26, 24), P(74, 24)), { name: 'Street' }),
        ...drums(50, 10),
        guard(line(P(13, 14), P(19, 24), { mirror: true }), { name: 'Cranes' }),
      ]);
      await face(1, 'all', { face: 'box' });
      await notes(1, 'Skyline: the city seen from far away, deep in the backfield: brass towers of three heights on each side (low brass outside, trumpets inside), the woodwinds as the street in front, battery behind the city, the guard as cranes in the back corners.');
    }],
    [2, async () => {
      await add({ arriveAt: { mark: 'A' }, name: 'Lights on' });
      await transform(2, 'brass@side1', 'combined', { ops: [{ op: 'rotate', degrees: 9, pivot: P(38, 19.5) }, { op: 'translate', forward: 7.5, unit: 'yards' }] });
      await transform(2, 'brass@side2', 'combined', { ops: [{ op: 'rotate', degrees: -9, pivot: P(62, 19.5) }, { op: 'translate', forward: 7.5, unit: 'yards' }] });
      await place(2, [ww({ type: 'arc', from: P(29, 32), to: P(71, 32), bulge: '3 steps' }, { name: 'Street' }), ...drums(50, 17.5), guard(line(P(16, 24), P(20, 33), { mirror: true }), { name: 'Cranes' })]);
      await cue(2, 'brass', 'horns-up', { start: 12, end: 16, angle: 20 });
      await notes(2, 'A (168): the lights come on and the whole city surges seven yards toward the audience: the towers lean out from the centre and the street bows toward the audience; the cranes swing forward and the horns come up.');
    }],
    [3, async () => {
      await add({ counts: 16, name: 'Panes' });
      await place(3, [
        brass({ type: 'box', center: P(36, 23.5), width: 12, depth: 7, mirror: true }, { name: 'Panes', fit: '10.5 to 5' }),
        ww(line(P(27, 31.5), P(46, 31.5), { mirror: true }), { name: 'Plazas' }),
        ...drums(50, 19, 4),
        guard(line(P(18, 33), P(18, 22), { mirror: true }), { name: 'Frames' }),
      ]);
      await call('move_schedule', { session, set: 3, members: 'Mellophones', pattern: 'late', counts: 2 });
      await notes(3, 'm9: the towers fold into two panes of glass; the street splits into two plazas; the guard stand as window frames outside the panes.');
    }],
    [4, async () => {
      await add({ counts: 16, name: 'Diamonds' });
      await transform(4, 'brass@side1', 'rotate', { degrees: 45, pivot: P(36, 23.5) });
      await transform(4, 'brass@side2', 'rotate', { degrees: -45, pivot: P(64, 23.5) });
      await transform(4, 'woodwinds', 'translate', { forward: 7 });
      await place(4, [...drums(50, 21, 4), guard(line(P(14, 34), P(20, 40), { mirror: true }), { name: 'Glints' })]);
      await face(4, 'Color guard', { toward: 'center' });
      await notes(4, 'm13: the panes turn 45° into diamonds; the plazas step seven steps forward toward the audience; the guard flash at the front corners.');
    }],
    [5, async () => {
      await add({ counts: 16, name: 'Facets' });
      await place(5, [
        brass({ type: 'wedge', apex: P(44, 23.5), pointing: 'side 2', spread: 64, interval: '2.4 steps', mirror: true }, { name: 'Facets' }),
        ww({ type: 'arc', from: P(30, 33), to: P(70, 33), bulge: '3 steps' }, { name: 'Street' }),
        ...drums(56, 20.5),
        guard(line(P(16, 22), P(16, 30), { mirror: true }), { name: 'Frames' }),
      ]);
      await face(5, 'all', { face: 'box' });
      await notes(5, 'm17: the diamonds sharpen into two facets aimed at each other across the 50; the street bows toward the audience; the battery slides behind the Side 2 facet.');
    }],
    [6, async () => {
      await add({ arriveAt: { mark: 'B' }, name: 'Blocks' });
      await place(6, [
        brass({ type: 'block', center: P(42.5, 24.5), columns: 5, rows: 3, interval: '2.6 steps', mirror: true }, { name: 'Blocks' }),
        ww({ type: 'block', center: P(43.5, 30.2), columns: 6, rows: 2, interval: '2.8 steps', mirror: true }, { name: 'Blocks front' }),
        ...drums(50, 19.5),
        guard(line(P(30, 23), P(30, 30), { mirror: true }), { name: 'Avenues' }),
      ]);
      await call('move_schedule', { session, set: 6, members: 'Baritones', pattern: 'late', counts: 3 });
      await notes(6, 'B (168): two city blocks either side of the 50, woodwinds in front, brass behind with the low brass on the outside files; the guard mark the avenues on the 30s.');
    }],
    [7, async () => {
      await add({ counts: 16, name: 'Facade' });
      await place(7, [
        brass(line(P(31, 25), P(48.75, 25), { mirror: true, ranks: 2, rankInterval: '3 steps' }), { name: 'Facade' }),
        ww({ type: 'arc', from: P(30, 31.5), to: P(70, 31.5), bulge: '4 steps' }, { name: 'Awning' }),
        ...drums(50, 19.5, 4),
        guard(line(P(28, 36), P(33, 40), { mirror: true }), { name: 'Columns' }),
      ]);
      await notes(7, 'm29: the blocks stretch into one long facade, two ranks of brass across the field, the woodwinds an awning in front of it.');
    }],
    [8, async () => {
      await add({ arriveAt: { mark: 'Glint' }, name: 'Glint' });
      await transform(8, ['brass', 'woodwinds', 'battery'], 'expand', { factor: 1.08, pivot: P(50, 25) });
      await place(8, [guard({ type: 'arc', center: P(50, 22), radius: 19, startAngle: 68, endAngle: 112 }, { name: 'Glint' })]);
      await call('feature_stage', { session, set: 8, members: 'Color guard' });
      await face(8, 'Color guard', { face: 'front' });
      await cue(8, 'Color guard', 'flag-up', { start: 10, end: 16 });
      await cue(8, 'brass', 'horns-up', { start: 12, end: 16, angle: 25 });
      await notes(8, 'Glint (168 → 120, fermata): the facade opens and the guard comes through to the front, a shallow arc of flags centred in front of the band, flags up on the fermata; the horns lift with them.');
    }],
    // ===== II. Reflection =====
    [9, async () => {
      await add({ arriveAt: { mark: 'II. Reflection', measure: 5 }, name: 'Reflection' });
      await place(9, [
        ww({ type: 'arc', center: P(50, 44), radius: 14, startAngle: 215, endAngle: 325 }, { name: 'Woodwind arc' }),
        brass({ type: 'arc', center: P(50, 73), radius: 56, startAngle: 248, endAngle: 292, ranks: 2, rankInterval: '2.6 steps' }, { name: 'Brass bowl' }),
        ...drums(50, 13),
        guard(line(P(30, 42), P(37, 44.5), { mirror: true }), { name: 'Reflection' }),
      ]);
      await face(9, 'all', { face: 'box' });
      await call('equipment_set', { session, members: 'Color guard', flagColor: 'silver', set: 9, at: 8 });
      await notes(9, 'Reflection m5 (66), silver silks for the second movement, the brass set deep and the battery tacet behind them: the woodwinds feature in an arc cupped toward the audience, flute and clarinet soloists at its centre; the brass hold a long quiet bowl behind it; the guard stand in two short lines in front of the bowl either side of the soloists, the reflection on the water.');
    }],
    [10, async () => {
      await add({ counts: 32, name: 'Ripple' });
      await place(10, [
        ww({ type: 'curve', points: [P(36, 33), P(43, 35.5), P(50, 33), P(57, 35.5), P(64, 33)] }, { name: 'Ripple' }),
        brass({ type: 'curve', points: [P(29, 21.5), P(39.5, 27.5), P(50, 22), P(60.5, 27.5), P(71, 21.5)], ranks: 2, rankInterval: '2.6 steps' }, { name: 'Wave' }),
        ...drums(38, 16, 3.4),
        guard({ type: 'arc', center: P(50, 44), radius: 30, startAngle: 196, endAngle: 214, mirror: true }, { name: 'Ripples' }),
      ]);
      await call('dots_shift', { session, set: 10, members: 'brass', side1: 4, unit: 'yards' });
      await cue(10, 'woodwinds', 'lean', { start: 8, end: 30, ripple: .5, order: 'side1-to-side2' });
      await cue(10, 'Color guard', 'spin', { start: 16, end: 24 });
      await notes(10, 'm13 of Reflection: the woodwind arc ripples into a wave across the front while the brass bowl rises into a wave behind it that drifts four yards toward Side 1, the two layers off-centre against each other; the battery drifts back Side 1.');
    }],
    [11, async () => {
      await add({ arriveAt: { mark: 'Still' }, name: 'Glow' });
      await place(11, [
        ww({ type: 'circle', center: P(50, 35.5), radius: 5 }, { name: 'Glow', assign: 'section-runs' }),
        brass({ type: 'arc', center: P(50, 35.5), radius: 15, startAngle: 196, endAngle: 246, ranks: 2, rankInterval: '2.6 steps', mirror: true }, { name: 'Halo' }),
        ...drums(46, 17.5),
        guard(line(P(22, 40), P(30, 43), { mirror: true }), { name: 'Light' }),
      ]);
      await call('move_schedule', { session, set: 11, members: 'Tenor saxes', pattern: 'late', counts: 2 });
      await cue(11, 'brass', 'horns-down', { start: 8, end: 16, angle: 30 });
      await notes(11, 'Still (66 → 56, fermata), the horns lowered: the woodwinds close into a glowing ring; the brass halo it from behind, open at the back where the battery stands.');
    }],
    // ===== III. Rush Hour =====
    [12, async () => {
      await add({ arriveAt: { mark: 'III. Rush Hour' }, name: 'Spark' });
      await transform(12, 'brass', 'expand', { factor: 1.12, pivot: P(50, 29) });
      await place(12, [ww({ type: 'arc', center: P(50, 33), radius: 7, startAngle: 200, sweep: -220 }, { name: 'Burst' })]);
      await place(12, [...drums(50, 21), guard(line(P(16, 34), P(22, 40), { mirror: true }), { name: 'Sparks' })]);
      await face(12, 'Color guard', { face: 'front' });
      await call('equipment_set', { session, members: 'Color guard', flagColor: 'orange', set: 12, at: 0 });
      await notes(12, 'Rush Hour (176): the glow bursts open on the downbeat: the woodwind ring opens at the back into an arc and the halo widens.');
    }],
    [13, async () => {
      await add({ counts: 16, name: 'Lanes' });
      await place(13, [
        ww(line(P(34, 35.5), P(64, 35.5)), { name: 'Lane 1' }),
        brass({ type: 'union', mirror: true, counts: [8, 7], parts: [line(P(30, 28), P(48.5, 28)), line(P(31.5, 24.5), P(48.5, 24.5))] }, { name: 'Lanes' }),
        ...drums(50, 20.5, 4.5),
        guard(line(P(14, 24), P(18, 34), { mirror: true }), { name: 'Signals' }),
      ]);
      await call('dots_shift', { session, set: 13, members: 'brass', side2: 1.5, unit: 'yards' });
      await notes(13, 'm5 (176): three traffic lanes already in motion, the woodwind lane a yard toward Side 1 and the brass lanes a yard and a half toward Side 2; the guard as signals at the ends.');
    }],
    [14, async () => {
      await add({ counts: 16, name: 'Traffic' });
      await transform(14, 'woodwinds', 'translate', { side2: 8 });
      await transform(14, 'battery', 'translate', { side2: 8 });
      await cue(14, 'brass', 'horn-swing', { start: 0, end: 8, toward: 'side 1' });
      await transform(14, 'brass', 'translate', { side1: 8 });
      await call('move_schedule', { session, set: 14, members: 'brass', pattern: 'ripple', order: 'side1-to-side2', spread: 4 });
      await place(14, [guard(line(P(13, 32), P(17, 40), { mirror: true }), { name: 'Signals' })]);
      await notes(14, 'm9: traffic: the lanes slide past each other, woodwinds to Side 2 and the brass to Side 1 in a ripple, the brass swinging their bells into the traffic; the battery runs with the woodwinds, eight steps toward Side 2.');
    }],
    [15, async () => {
      await add({ counts: 16, name: 'Intersection' });
      await place(15, [
        ww({ type: 'union', mirror: true, counts: [6, 5], parts: [line(P(33, 35), P(43, 35)), line(P(46.5, 39), P(46.5, 32.5))] }, { name: 'Crosswalks' }),
        brass({ type: 'union', mirror: true, counts: [9, 6], parts: [line(P(29, 27.5), P(43.5, 27.5)), line(P(46.5, 29), P(46.5, 22))] }, { name: 'Avenues' }),
        ...drums(50, 20.4),
        guard(line(P(16, 36), P(22, 40), { mirror: true }), { name: 'Signals' }),
      ]);
      await call('move_schedule', { session, set: 15, members: 'TP9', pattern: 'early', counts: 2 });
      await face(15, 'all', { face: 'box' });
      await notes(15, 'm13: an intersection: avenues of brass meet at the 50 with the woodwinds’ crosswalks in front, and the battery holds the centre behind the crossing.');
    }],
    [16, async () => {
      await add({ arriveAt: { mark: 'Accel' }, name: 'Gridlock' });
      await place(16, [
        brass({ type: 'block', center: P(41, 25), columns: 5, rows: 3, interval: '2.6 steps', mirror: true }, { name: 'Gridlock', fit: true }),
        ww({ type: 'block', center: P(41.5, 32), columns: 6, rows: 2, interval: '2.8 steps', mirror: true }, { name: 'Gridlock front', fit: true }),
        ...drums(50, 20),
        guard(line(P(15, 31), P(22, 37), { mirror: true }), { name: 'Horns' }),
      ]);
      await call('move_schedule', { session, set: 16, members: ['brass', 'woodwinds'], pattern: 'ripple', order: 'to-center', spread: 4 });
      await notes(16, 'Accel (176 → 192): gridlock: the city jams into two tight blocks from the outside in; the guard honk at the corners.');
    }],
    [17, async () => {
      await add({ arriveAt: { mark: 'Final' }, name: 'Night skyline' });
      await place(17, [
        ww(line(P(28, 34), P(72, 34)), { name: 'Front' }),
        brass({ type: 'union', mirror: true, counts: [3, 4, 4, 4], parts: [line(P(33, 29.5), P(33, 26.5)), line(P(38, 29.5), P(38, 25)), line(P(43, 29.5), P(43, 23.5)), line(P(47.5, 29.5), P(47.5, 22))] }, { name: 'Skyline' }),
        ...drums(44.5, 19.5, 4),
        guard(line(P(27, 39.5), P(34, 41.5), { mirror: true }), { name: 'Lights' }),
      ]);
      await face(17, 'all', { toward: 'box' });
      await cue(17, 'winds', 'horns-up', { start: 12, end: 16, angle: 30 });
      await notes(17, 'Final (192): the skyline returns at night, its towers rising toward the 50; the woodwinds a company front of lights in front of it and the guard in front of them on both sides.');
    }],
    [18, async () => {
      await add({ counts: 16, name: 'Lights out' });
      await transform(18, 'brass', 'translate', { forward: 9 });
      await transform(18, 'battery', 'translate', { forward: 9 });
      await transform(18, 'woodwinds', 'translate', { forward: 7 });
      await call('move_schedule', { session, set: 18, members: ['brass', 'woodwinds', 'battery'], pattern: 'early', counts: 4 });
      await place(18, [guard(line(P(31, 43), P(38, 43), { mirror: true }), { name: 'Lights' })]);
      await cue(18, 'Color guard', 'toss', { toss: 'double', start: 6, end: 10 });
      await cue(18, 'Color guard', 'flag-up', { start: 11, end: 16 });
      await notes(18, 'The city drives toward the audience, the woodwind lights seven steps and the skyline nine, arrives four counts early and holds; the guard comes in front of it; tosses, then flags up on the last chord.');
    }],
  ]);
  if (complete) await cleanUp(call, session);
  return { session, review: { sets: [1, 3, 5, 6, 7, 9, 11, 13, 15, 17], moves: [4, 14], gifs: [16] } };
}, { profile: 'high-school', features: [{ sets: [9, 10], members: ['Flutes', 'Clarinets'] }, { sets: [11], members: ['Flutes'] }] });
