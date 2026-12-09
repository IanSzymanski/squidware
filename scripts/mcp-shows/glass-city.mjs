// "Glass City": a 72-member high school band on a high school field. The city opens far away in the backfield and surges
// forward when the lights come on. Opener (96, then 168), a ballad at 66 that features
// the woodwinds, and a closer at 176 that accelerates to 192. The band keeps one layering throughout (woodwinds in front,
// brass behind them in mirrored columns with the low brass outside) so moves stay short and sections never cross. The
// battery travels with the visual (off-centre in the traffic, inside the intersection) with its basses together in voice
// order, and the guard is featured front and centre on the Glint fermata, then changes silks for each movement.
import { cleanUp, show, steps, withWays } from './common.mjs';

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

  // Wind work on every phrase: horns on the hits, body work through the transitions.
  const work = async (set, list) => { for (const [members, what, args] of list) await cue(set, members, what, args); };
  const develop = (set, args) => withWays(call, 'staggered_development', { session, set, ...args });

  const complete = await steps([
    // ===== I. Skyline =====
    [1, async () => {
      await place(1, [
        // A real skyline: six towers of different heights on one street, the landmark just Side 2 of the 50, low brass
        // in the outside towers and trumpets inside, as in the mirrored pictures that follow.
        ...[[['BR1', 'BR2', 'SS1', 'SS2'], 31, 1.25], [['MP1', 'MP2', 'MP3', 'TB2', 'TB3', 'TB4'], 37, 1.75], [['TP5', 'TP6', 'TP7', 'TP8', 'TP9'], 43.5, 1.25],
          [['TP1', 'TP2', 'TP3', 'TP4', 'TP10'], 52.5, 1.5], [['MP4', 'MP5', 'MP6', 'TB1', 'TB5', 'TB6'], 58.5, 2.5], [['BR3', 'BR4', 'SS3', 'SS4'], 66, 1.25]]
          .map(([members, x, gap], k) => ({ members, shape: line(P(x, 19.5), P(x, 19.5 - gap * (members.length - 1))), name: `Tower ${k + 1}` })),
        ww(line(P(26, 24), P(74, 24)), { name: 'Street' }),
        ...drums(46.5, 9.5),
        guard(line(P(13, 14), P(19, 24), { mirror: true }), { name: 'Cranes' }),
      ]);
      await face(1, 'all', { face: 'box' });
      await notes(1, 'Skyline: the city seen from far away, deep in the backfield: six brass towers of different heights, the tallest a landmark just Side 2 of the 50 (low brass in the outside towers, trumpets inside), the woodwinds as the street in front, the battery behind the city, the guard as cranes in the back corners.');
    }],
    [2, async () => {
      await add({ arriveAt: { mark: 'A' }, name: 'Lights on' });
      await transform(2, 'brass@side1', 'combined', { ops: [{ op: 'rotate', degrees: 9, pivot: P(38, 19.5) }, { op: 'translate', forward: 7.5, unit: 'yards' }] });
      await transform(2, 'brass@side2', 'combined', { ops: [{ op: 'rotate', degrees: -9, pivot: P(62, 19.5) }, { op: 'translate', forward: 7.5, unit: 'yards' }] });
      await place(2, [ww({ type: 'arc', from: P(29, 32), to: P(71, 32), bulge: '3 steps' }, { name: 'Street' }), ...drums(50, 17.5), guard(line(P(24, 27), P(27.5, 34.5), { mirror: true }), { name: 'Cranes' })]);
      // The towers light up in turn, low brass first, in the order that keeps the paths clear.
      await develop(2, { members: 'brass', order: 'clear' });
      await work(2, [['woodwinds', 'lean', { start: 2, end: 8 }]]);
      await notes(2, 'A (168): the lights come on and the city surges seven yards toward the audience, the towers lighting up one section after another, sousaphones first and trumpets last on 16; the street bows toward the audience; the cranes swing forward and the horns come up.');
    }],
    [3, async () => {
      await add({ counts: 16, name: 'Panes' });
      await place(3, [
        brass({ type: 'box', center: P(36, 23.5), width: 12, depth: 7, mirror: true }, { name: 'Panes', fit: '10.5 to 5' }),
        ww(line(P(31, 31.5), P(46, 31.5), { mirror: true }), { name: 'Plazas' }),
        ...drums(45.5, 18.5, 4),
        guard(line(P(31, 37), P(35, 42.5)), { name: 'Glints 1', members: 'Color guard@side1' }),
        guard(line(P(65, 37), P(69, 42.5)), { name: 'Glints 2', members: 'Color guard@side2' }),
      ], { sequence: true });
      // The plazas stagger: the Side 1 plaza a yard toward the audience, the Side 2 plaza a yard back.
      await call('dots_shift', { session, set: 3, members: 'woodwinds@side1', forward: 1, unit: 'yards' });
      await call('dots_shift', { session, set: 3, members: 'woodwinds@side2', back: 1, unit: 'yards' });
      await call('move_schedule', { session, set: 3, members: 'Mellophones', pattern: 'late', counts: 2 });
      await work(3, [['woodwinds@side1', 'contract', { start: 0, end: 4 }], ['brass', 'horn-swing', { start: 8, end: 12, toward: 'side 2' }]]);
      await notes(3, 'The towers fold into two panes of glass; the street splits into two plazas, staggered so the city reads at an angle, the Side 1 plaza a yard forward and the Side 2 plaza a yard back; the battery drifts in behind the Side 1 pane; the guard catch the light in front of each plaza.');
    }],
    [4, async () => {
      await add({ counts: 16, name: 'Diamonds' });
      await transform(4, 'brass@side1', 'rotate', { degrees: 45, pivot: P(36, 23.5) });
      await transform(4, 'brass@side2', 'rotate', { degrees: -45, pivot: P(64, 23.5) });
      await transform(4, 'woodwinds', 'translate', { forward: 7 });
      await place(4, [...drums(45.5, 20, 4), guard({ type: 'arc', from: P(39, 41), to: P(61, 41), bulge: 1.5 }, { name: 'Glint' })]);
      await face(4, 'Color guard', { face: 'front' });
      await work(4, [['brass', 'horns-up', { start: 12, end: 16, angle: 25 }], ['woodwinds', 'lunge', { start: 6, end: 12, ripple: .2, order: 'side1-to-side2' }]]);
      await notes(4, 'The panes turn 45° into diamonds; the staggered plazas step forward; the battery holds beside the Side 1 diamond; the guard closes in front and centre in an arc of light.');
    }],
    [5, async () => {
      await add({ counts: 16, name: 'Facets' });
      await place(5, [
        brass({ type: 'wedge', apex: P(44, 23.5), pointing: 'side 2', spread: 64, interval: '2.4 steps', mirror: true }, { name: 'Facets', fit: true }),
        ww({ type: 'arc', from: P(30, 33), to: P(70, 33), bulge: '3 steps' }, { name: 'Street' }),
        ...drums(51.5, 20.5),
        guard(line(P(32.5, 36), P(35, 43), { mirror: true }), { name: 'Frames' }),
      ], { sequence: true });
      await face(5, 'all', { face: 'box' });
      await work(5, [['brass', 'horns-up', { start: 12, end: 16, angle: 30, ripple: .1, order: 'ends-in' }], ['woodwinds', 'jump', { start: 14, end: 16 }]]);
      await notes(5, 'The diamonds sharpen into two facets aimed at each other across the 50; the street bows toward the audience; the battery comes back behind the centre of the facets; the guard open out to frame them.');
    }],
    [6, async () => {
      await add({ arriveAt: { mark: 'B' }, name: 'Blocks' });
      await place(6, [
        brass({ type: 'block', center: P(42.5, 24.5), columns: 5, rows: 3, interval: '2.6 steps', mirror: true }, { name: 'Blocks' }),
        ww({ type: 'block', center: P(43.5, 30.2), columns: 6, rows: 2, interval: '2.8 steps', mirror: true }, { name: 'Blocks front' }),
        ...drums(57, 19.5, 2.2),
        guard(line(P(31, 28), P(31, 35.5), { mirror: true }), { name: 'Avenues' }),
      ], { sequence: true });
      await work(6, [['brass', 'horns-down', { start: 0, end: 4 }], ['brass', 'horns-up', { start: 12, end: 16, angle: 25 }]]);
      await notes(6, 'B (168): two city blocks either side of the 50, woodwinds in front, brass behind with the low brass on the outside files; the battery takes cover behind the Side 2 block, the city off-balance toward it; the guard mark the avenues on the 30s.');
    }],
    [7, async () => {
      await add({ counts: 16, name: 'Facade' });
      await place(7, [
        brass(line(P(30, 25), P(46.5, 25), { mirror: true, ranks: 2, rankInterval: '3 steps' }), { name: 'Facade' }),
        ww({ type: 'arc', from: P(30, 31.5), to: P(70, 31.5), bulge: '4 steps' }, { name: 'Awning' }),
        ...drums(50, 20, 2.4),
        guard(line(P(28, 35), P(33, 41), { mirror: true }), { name: 'Columns' }),
      ], { sequence: true });
      await work(7, [['brass', 'horn-swing', { start: 0, end: 8, toward: 'side 2' }], ['woodwinds', 'turn', { start: 8, end: 12, ripple: .15, order: 'side2-to-side1' }]]);
      await notes(7, 'The blocks stretch into one long facade, two ranks of brass across the field with a door at the 50, the woodwinds an awning in front of it; the battery goes back through the door to stand behind it.');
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
        { members: 'woodwinds', shape: { type: 'arc', center: P(53, 44), radius: 14, startAngle: 215, endAngle: 325 }, assign: 'section-runs', order: 'center-out', sectionOrder: WW_CENTER_OUT, name: 'Woodwind arc' },
        { members: 'brass', shape: { type: 'arc', center: P(53, 73), radius: 56, startAngle: 248, endAngle: 292, ranks: 2, rankInterval: '2.6 steps' }, assign: 'section-runs', order: 'outside-in', sectionOrder: BRASS_OUT_IN, name: 'Brass bowl' },
        ...drums(53, 13),
        guard(line(P(33, 42), P(40, 44.5)), { name: 'Reflection 1', members: 'Color guard@side1' }),
        guard(line(P(66, 44.5), P(73, 42)), { name: 'Reflection 2', members: 'Color guard@side2' }),
      ], { sequence: true });
      await face(9, 'all', { face: 'box' });
      await call('equipment_set', { session, members: 'Color guard', flagColor: 'silver', set: 9, at: 8 });
      await work(9, [['brass', 'horns-down', { start: 0, end: 8, angle: 20 }], ['woodwinds', 'lean-back', { start: 12, end: 20 }]]);
      await notes(9, 'Reflection (66), five bars in, silver silks for the second movement, the brass set deep and the battery tacet behind them, the whole picture three yards Side 2 of the 50, the city seen in the water from an angle: the woodwinds feature in an arc cupped toward the audience, flute and clarinet soloists at its centre; the brass hold a long quiet bowl behind it; the guard stand in two short lines in front of the bowl either side of the soloists, the reflection on the water.');
    }],
    [10, async () => {
      await add({ counts: 32, name: 'Ripple' });
      await place(10, [
        ww({ type: 'curve', points: [P(36, 33), P(43, 35.5), P(50, 33), P(57, 35.5), P(64, 33)] }, { name: 'Ripple' }),
        brass({ type: 'curve', points: [P(29, 21.5), P(39.5, 27.5), P(50, 22), P(60.5, 27.5), P(71, 21.5)], ranks: 2, rankInterval: '2.6 steps' }, { name: 'Wave' }),
        ...drums(38, 16, 3.4),
        guard({ type: 'arc', from: P(52, 41.5), to: P(68, 41.5), bulge: 1 }, { name: 'Ripples' }),
      ]);
      await call('dots_shift', { session, set: 10, members: 'brass', side1: 4, unit: 'yards' });
      // The wave runs across the front: the woodwinds land one by one from Side 1 to Side 2.
      await develop(10, { members: 'woodwinds', by: 'member', order: 'side1-to-side2' });
      await work(10, [['brass', 'horns-level', { start: 0, end: 8 }], ['brass', 'lean', { start: 16, end: 28, ripple: .2, order: 'side1-to-side2' }]]);
      await notes(10, 'The woodwind arc ripples into a wave across the front while the brass bowl rises into a wave behind it that drifts four yards toward Side 1, the two layers off-centre against each other; the guard come together in front of the ripple on Side 2, clear of the soloists; the battery drifts back Side 1.');
    }],
    [11, async () => {
      await add({ arriveAt: { mark: 'Still' }, name: 'Glow' });
      await place(11, [
        ww({ type: 'circle', center: P(50, 35.5), radius: 5 }, { name: 'Glow', assign: 'section-runs' }),
        { members: 'brass', shape: { type: 'union', counts: [15, 15], parts: [{ type: 'arc', center: P(52, 35.5), radius: 15, startAngle: 196, endAngle: 246, ranks: 2, rankInterval: '2.6 steps' }, { type: 'arc', center: P(52, 35.5), radius: 15, startAngle: 294, endAngle: 344, ranks: 2, rankInterval: '2.6 steps' }] }, assign: 'section-runs', order: 'outside-in', sectionOrder: BRASS_OUT_IN, name: 'Halo' },
        ...drums(49, 17.5),
        guard({ type: 'arc', from: P(53, 43.5), to: P(69, 43.5), bulge: 1, toward: 'back' }, { name: 'Light' }),
      ], { sequence: true });
      await call('move_schedule', { session, set: 11, members: 'Tenor saxes', pattern: 'late', counts: 2 });
      await work(11, [['brass', 'horns-down', { start: 8, end: 16, angle: 30 }], ['woodwinds', 'contract', { start: 12, end: 16 }]]);
      await notes(11, 'Still (66 → 56, fermata), the horns lowered: the woodwinds close into a glowing ring; the brass halo it from behind, two yards Side 2 of it, open at the back where the battery stands; the guard is the light that falls in front of it on Side 2.');
    }],
    // ===== III. Rush Hour =====
    [12, async () => {
      await add({ arriveAt: { mark: 'III. Rush Hour' }, name: 'Spark' });
      await transform(12, 'brass', 'expand', { factor: 1.12, pivot: P(52, 29) });
      await place(12, [ww({ type: 'arc', center: P(50, 33), radius: 7, startAngle: 200, sweep: -220 }, { name: 'Burst' })]);
      await place(12, [...drums(50, 21.5), guard({ type: 'arc', from: P(44, 44.5), to: P(60, 44.5), bulge: 1 }, { name: 'Spark' })]);
      await face(12, 'Color guard', { face: 'front' });
      await call('equipment_set', { session, members: 'Color guard', flagColor: 'orange', set: 12, at: 0 });
      await work(12, [['brass', 'horns-up', { start: 0, end: 4, angle: 35 }]]);
      await notes(12, 'Rush Hour (176): the glow bursts open on the downbeat into an arc while the halo widens; the guard throws the spark front and centre in orange.');
    }],
    [13, async () => {
      await add({ counts: 16, name: 'Lanes' });
      await place(13, [
        ww(line(P(34, 35.5), P(64, 35.5)), { name: 'Lane 1' }),
        brass({ type: 'union', mirror: true, counts: [8, 7], parts: [line(P(30, 28), P(48.5, 28)), line(P(31.5, 24.5), P(48.5, 24.5))] }, { name: 'Lanes' }),
        ...drums(50.5, 21, 4),
        guard(line(P(34, 38.5), P(39, 43.5), { mirror: true }), { name: 'Signals' }),
      ], { sequence: true });
      await call('dots_shift', { session, set: 13, members: 'brass', side2: 2.5, unit: 'yards' });
      await work(13, [['brass', 'horn-swing', { start: 8, end: 12, toward: 'side 2' }], ['woodwinds', 'lean', { start: 0, end: 6, ripple: .1, order: 'side2-to-side1' }]]);
      await notes(13, 'Three traffic lanes already in motion, the woodwind lane a yard toward Side 1 and the brass lanes two and a half yards toward Side 2; the guard as signals at the ends.');
    }],
    [14, async () => {
      await add({ counts: 16, name: 'Traffic' });
      await transform(14, 'woodwinds', 'translate', { side2: 3 });
      await transform(14, 'battery', 'translate', { side2: 7 });
      await cue(14, 'brass', 'horn-swing', { start: 0, end: 8, toward: 'side 1' });
      await transform(14, 'brass', 'translate', { side1: 8 });
      await call('move_schedule', { session, set: 14, members: 'brass', pattern: 'ripple', order: 'side1-to-side2', spread: 4 });
      await place(14, [guard(line(P(22, 34), P(26, 40), { mirror: true }), { name: 'Signals' })]);
      await work(14, [['woodwinds', 'turn', { start: 8, end: 12 }]]);
      await notes(14, 'Traffic: the lanes slide past each other, woodwinds toward Side 2 and the brass eight steps to Side 1 in a ripple, the brass swinging their bells into the traffic; the battery runs with the woodwinds, five yards off the 50 on Side 2.');
    }],
    [15, async () => {
      await add({ counts: 16, name: 'Intersection' });
      await place(15, [
        ww({ type: 'union', mirror: true, counts: [6, 5], parts: [line(P(33, 35), P(43, 35)), line(P(46.5, 39), P(46.5, 32.5))] }, { name: 'Crosswalks' }),
        // Advice (repair_suggest, Set 15): "Avenues: members of one placement cross each other ... place it again with assign: voiced".
        brass({ type: 'union', mirror: true, counts: [9, 6], parts: [line(P(29, 27.5), P(43.5, 27.5)), line(P(46.5, 29), P(46.5, 22))] }, { name: 'Avenues', assign: 'voiced', sectionOrder: undefined }),
        ...drums(50, 22, 2),
        guard(line(P(20, 36), P(26, 40), { mirror: true }), { name: 'Signals' }),
      ], { sequence: true });
      await call('move_schedule', { session, set: 15, members: 'TP9', pattern: 'early', counts: 2 });
      await face(15, 'all', { face: 'box' });
      await work(15, [['brass', 'horns-up', { start: 12, end: 16, angle: 30, ripple: .1, order: 'ends-in' }]]);
      await notes(15, 'An intersection: avenues of brass meet at the 50 with the woodwinds’ crosswalks in front, and the battery holds the centre behind the crossing.');
    }],
    [16, async () => {
      await add({ arriveAt: { mark: 'Accel' }, name: 'Gridlock' });
      await place(16, [
        { members: 'brass@side1', shape: { type: 'block', center: P(41, 26), columns: 5, rows: 3, interval: '2.6 steps' }, assign: 'section-columns', sectionOrder: BRASS_OUT_IN, name: 'Gridlock 1', fit: true },
        { members: 'brass@side2', shape: { type: 'block', center: P(59, 24), columns: 5, rows: 3, interval: '2.6 steps' }, assign: 'section-columns', sectionOrder: [...BRASS_OUT_IN].reverse(), name: 'Gridlock 2', fit: true },
        // Advice (repair_suggest, Set 16): "Gridlock front: members of one placement cross ... assign: voiced".
        { members: 'woodwinds@side1', shape: { type: 'block', center: P(41.5, 33), columns: 6, rows: 2, interval: '2.8 steps' }, assign: 'voiced', name: 'Gridlock front 1', fit: true },
        { members: 'woodwinds@side2', shape: { type: 'block', center: P(58.5, 31), columns: 6, rows: 2, interval: '2.8 steps' }, assign: 'voiced', name: 'Gridlock front 2', fit: true },
        ...drums(50, 29.5, 2),
        guard(line(P(26, 36), P(31, 40), { mirror: true }), { name: 'Horns' }),
      ], { sequence: true });
      await work(16, [['brass', 'horns-up', { start: 12, end: 16, angle: 30 }], ['woodwinds', 'contract', { start: 12, end: 16 }]]);
      await notes(16, 'Accel (176 → 192): gridlock: the city jams into blocks that no longer line up, the Side 1 blocks a yard forward of the Side 2 blocks, with the battery breaking out between them in front of the brass; the guard honk at the corners.');
    }],
    [17, async () => {
      await add({ arriveAt: { mark: 'Final' }, name: 'Night skyline' });
      await place(17, [
        { members: 'woodwinds', shape: line(P(30, 34), P(70, 34)), assign: 'voiced', name: 'Front' },
        { members: 'brass@side1', shape: { type: 'union', counts: [3, 4, 4, 4], parts: [line(P(31, 29.5), P(31, 26.5)), line(P(35.5, 29.5), P(35.5, 25)), line(P(40, 29.5), P(40, 24.5)), line(P(44.5, 29.5), P(44.5, 23.5))] }, assign: 'section-columns', sectionOrder: BRASS_OUT_IN, name: 'Skyline 1' },
        { members: 'brass@side2', shape: { type: 'union', counts: [4, 4, 4, 3], parts: [line(P(55.5, 29.5), P(55.5, 21.5)), line(P(60, 29.5), P(60, 22.5)), line(P(64.5, 29.5), P(64.5, 24)), line(P(69, 29.5), P(69, 26.5))] }, assign: 'section-columns', sectionOrder: [...BRASS_OUT_IN].reverse(), name: 'Skyline 2' },
        ...drums(50, 22.5, 2.4),
        guard(line(P(38, 39), P(44, 41.5), { mirror: true }), { name: 'Lights' }),
      ]);
      await develop(17, { members: 'brass', order: 'side1-to-side2' });
      await face(17, 'all', { toward: 'box' });
      await work(17, [['woodwinds', 'lean', { start: 0, end: 6 }]]);
      await notes(17, 'Final (192): the skyline returns at night, its towers rising section by section from Side 1, the tallest just past the 50 on Side 2; the woodwinds a company front of lights in front of it and the guard in front of them.');
    }],
    [18, async () => {
      await add({ counts: 16, name: 'Lights out' });
      await transform(18, 'brass', 'translate', { forward: 12 });
      await transform(18, 'battery', 'translate', { forward: 9 });
      await place(18, [{ members: 'woodwinds', shape: line(P(24, 41), P(76, 41)), assign: 'voiced', name: 'Lights out' }, guard({ type: 'arc', from: P(41, 45.5), to: P(59, 45.5), bulge: 1 }, { name: 'Last light' })], { sequence: true });
      await cue(18, 'Color guard', 'toss', { toss: 'double', start: 6, end: 10, ripple: .2, order: 'center-out' });
      await cue(18, 'Color guard', 'flag-up', { start: 11, end: 16 });
      await work(18, [['winds', 'horns-up', { start: 12, end: 16, angle: 35, ripple: .05, order: 'center-out' }], ['woodwinds', 'lunge', { start: 4, end: 8 }]]);
      await notes(18, 'The city drives toward the audience: the skyline twelve steps forward, the woodwind lights spreading into one line from the 24 to the 24 at the front, the battery nine steps behind them; the guard in front of it all; tosses, then flags up on the last chord.');
    }],
  ]);
  if (complete) {
    // Horn and body work in parts for the winds over every phrase, then a written phrase for the guard in every set that
    // catches on the winds' hits: equipment and body work, bigger where the guard is featured.
    await call('wind_phrase', { session, set: 2, through: 18, climax: 18 });
    await call('guard_phrase', { session, set: 2, through: 18 });
  }
  if (complete) await cleanUp(call, session);
  return { session, review: { sets: [1, 3, 4, 6, 7, 10, 12, 15, 17, 18], moves: [2, 14], gifs: [17] } };
}, { profile: 'high-school', features: [{ sets: [9, 10], members: ['Flutes', 'Clarinets'] }, { sets: [11], members: ['Flutes'] }] });
