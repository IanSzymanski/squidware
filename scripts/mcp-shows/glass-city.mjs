// "Glass City": a 72-member high school band on a high school field. Opener (96, then 168), a ballad at 66 that features
// the woodwinds, and a closer at 176 that accelerates to 192. The opener changes scale and orientation from set to set
// (staggered panes, one large diamond, zigzag facets, a street grid, a facade, a starburst held through the Glint fermata);
// the ballad holds still through the Still and its fermata, so the burst on m49 is the largest change in the show; the
// closer runs lanes, stop-and-go traffic, an intersection with the guard at its centre and a gridlock that rises into a
// solid skyline, which goes dark from the centre out on the release. The battery stands inside every picture, and the
// guard's silk changes are staged: the flags are laid down and new ones picked up from pre-set spots.
import { cleanUp, show, steps, withWays } from './common.mjs';

const OUT_IN = ['Sousaphones', 'Baritones', 'Trombones', 'Mellophones', 'Trumpets'], IN_OUT = [...OUT_IN].reverse();
const WW_CENTER_OUT = ['Flutes', 'Clarinets', 'Alto saxes', 'Tenor saxes'];
const BAT_CENTER_OUT = ['Snares', 'Tenors', 'Bass drums'];
const G = 'Color guard', TP = 'Trumpets', MP = 'Mellophones', TB = 'Trombones', BR = 'Baritones', SS = 'Sousaphones';
const P = (x, y) => ({ x, y });
const line = (from, to, extra = {}) => ({ type: 'line', from, to, ...extra });
const ray = (c, deg, r0, n, gap = 1.25) => { const a = deg * Math.PI / 180, at = r => P(+(c.x + r * Math.cos(a)).toFixed(2), +(c.y + r * Math.sin(a)).toFixed(2)); return line(at(r0 + (n - 1) * gap), at(r0)); };

await show('glass-city', async call => {
  const { data: p } = await call('project_create', { title: 'Glass City', ensemble: 'High school band · 72', preset: 'high-school-band-72' });
  const session = p.session;
  const place = (set, placements, extra = {}) => call('form_place', { session, set, placements, ...extra });
  const add = args => call('set_add', { session, ...args });
  const notes = (set, text) => call('set_update', { session, set, notes: text });
  const transform = (set, members, op, args) => call('move_transform', { session, set, members, op, ...args });
  const face = (set, members, how) => call('facings_set', { session, set, members, ...how });
  const schedule = (set, members, pattern, args = {}) => call('move_schedule', { session, set, members, pattern, ...args });
  const brass = (shape, extra = {}) => ({ members: 'brass', shape, assign: 'section-columns', sectionOrder: OUT_IN, name: 'Brass', ...extra });
  const ww = (shape, extra = {}) => ({ members: 'woodwinds', shape, assign: 'section-runs', order: 'center-out', sectionOrder: WW_CENTER_OUT, name: 'Woodwinds', ...extra });
  // One side's brass or woodwinds, low voices (and tenor saxes) toward the sideline.
  const sideBrass = (side, shape, extra = {}) => ({ members: `brass@side${side}`, shape, assign: 'section-columns', sectionOrder: side === 1 ? OUT_IN : IN_OUT, name: `Brass ${side}`, ...extra });
  const sideWw = (side, shape, extra = {}) => ({ members: `woodwinds@side${side}`, shape, assign: 'section-columns', sectionOrder: side === 1 ? [...WW_CENTER_OUT].reverse() : WW_CENTER_OUT, name: `Woodwinds ${side}`, ...extra });
  const guard = (shape, extra = {}) => ({ members: G, shape, name: 'Guard', ...extra });
  // The battery as a unit: snares and tenor in front, the bass line just behind them in voice order, so the basses never split.
  const drums = (x, y, wide = 2) => [
    { members: ['Snares', 'Tenors'], shape: line(P(x - wide, y), P(x + wide, y)), assign: 'section-runs', order: 'center-out', sectionOrder: ['Snares', 'Tenors'], name: 'Drums' },
    { members: 'Bass drums', shape: line(P(x - 1.6, y - 1.7), P(x + 1.6, y - 1.7)), assign: 'by-label', name: 'Basses' },
  ];
  const develop = (set, args) => withWays(call, 'staggered_development', { session, set, ...args });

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
  await call('cast_roles', { session, roles: { FL1: 'soloist', CL2: 'soloist' } });
  await call('rules_set', { session, profile: 'high-school' });
  await call('pit_layout', { session, instruments: ['timpani', 'marimba', 'vibraphone', 'marimba', 'rack'] });
  await call('equipment_set', { session, members: G, equipment: 'flag', flagColor: '#8fd3ff' });

  const complete = await steps([
    // ===== I. Skyline =====
    [1, async () => {
      await place(1, [
        // Six towers of different heights on one street, the landmark just Side 2 of the 50, low brass in the outside towers.
        ...[[['BR1', 'BR2', 'SS1', 'SS2'], 31, 1.25], [['MP1', 'MP2', 'MP3', 'TB2', 'TB3', 'TB4'], 37, 1.75], [['TP5', 'TP6', 'TP7', 'TP8', 'TP9'], 43.5, 1.25],
          [['TP1', 'TP2', 'TP3', 'TP4', 'TP10'], 52.5, 1.5], [['MP4', 'MP5', 'MP6', 'TB1', 'TB5', 'TB6'], 58.5, 2.5], [['BR3', 'BR4', 'SS3', 'SS4'], 66, 1.25]]
          .map(([members, x, gap], k) => ({ members, shape: line(P(x, 19.5), P(x, 19.5 - gap * (members.length - 1))), name: `Tower ${k + 1}` })),
        ww(line(P(26, 24), P(74, 24)), { name: 'Street' }),
        ...drums(48, 19.5),
        guard(line(P(13, 14), P(19, 24), { mirror: true }), { name: 'Cranes' }),
      ]);
      await face(1, 'all', { face: 'box' });
      await notes(1, 'Skyline, the city dark and far away in the backfield: six brass towers of different heights on one street, the tallest a landmark just Side 2 of the 50, low brass in the outside towers and trumpets in the middle two; the battery stands in the gap between the trumpet towers at the foot of the skyline; the woodwinds are the street in front; the guard are cranes in the back corners. Horns down: no lights yet.');
    }],
    [2, async () => {
      await add({ arriveAt: { mark: 'A' }, name: 'Lights on' });
      await transform(2, 'brass@side1', 'combined', { ops: [{ op: 'rotate', degrees: 9, pivot: P(38, 19.5) }, { op: 'translate', forward: 7.5, unit: 'yards' }] });
      await transform(2, 'brass@side2', 'combined', { ops: [{ op: 'rotate', degrees: -9, pivot: P(62, 19.5) }, { op: 'translate', forward: 7.5, unit: 'yards' }] });
      await transform(2, 'battery', 'translate', { forward: 7.5, unit: 'yards' });
      await place(2, [ww({ type: 'arc', from: P(29, 32), to: P(71, 32), bulge: '3 steps' }, { name: 'Street' }), guard(line(P(24, 34.5), P(28, 39), { mirror: true }), { name: 'Cranes' })]);
      await notes(2, 'I. Skyline (96) into A: the city surges seven and a half yards toward the audience with the battery in its gap, and the lights come on from the centre out: trumpet towers first, then mellophones, trombones, baritones and sousaphones, two counts apart, then the street lights run along the woodwinds from Side 1 to Side 2; the cranes swing forward to the front corners of the street.');
    }],
    [3, async () => {
      await add({ counts: 16, name: 'Panes' });
      await place(3, [
        sideBrass(1, { type: 'box', center: P(35, 29), width: 12, depth: 6 }, { name: 'Pane 1' }),
        sideBrass(2, { type: 'box', center: P(65, 23), width: 12, depth: 6 }, { name: 'Pane 2' }),
        sideWw(1, line(P(28, 35.5), P(42, 35.5)), { name: 'Sill 1' }),
        sideWw(2, line(P(58, 29.5), P(72, 29.5)), { name: 'Sill 2' }),
        ...drums(50, 27.5),
        guard(line(P(31, 39.5), P(39, 39.5)), { members: `${G}@side1`, name: 'Glint 1' }),
        guard(line(P(61, 33.5), P(69, 33.5)), { members: `${G}@side2`, name: 'Glint 2' }),
      ], { sequence: true });
      await notes(3, 'Panes: two panes of glass, hollow brass boxes twelve by six yards, staggered six yards in depth, the Side 1 pane forward and the Side 2 pane back; each has its woodwind sill in front and its guard glint in front of that, so each side is one unit; the battery stands between them on the 50.');
    }],
    [4, async () => {
      await add({ counts: 16, name: 'Diamond' });
      await place(4, [
        sideBrass(1, line(P(31.5, 27), P(48.5, 18.5)), { name: 'Back edge 1' }),
        sideBrass(2, line(P(51.5, 18.5), P(68.5, 27)), { name: 'Back edge 2' }),
        sideWw(1, line(P(33.5, 28), P(48.5, 35.5)), { name: 'Front edge 1' }),
        sideWw(2, line(P(51.5, 35.5), P(66.5, 28)), { name: 'Front edge 2' }),
        ...drums(50, 27.5),
        guard({ type: 'polygon', points: [P(50, 38), P(53, 41), P(50, 44), P(47, 41)] }, { name: 'Small diamond' }),
      ], { sequence: true });
      await notes(4, 'Diamond: the whole band becomes one large diamond, thirty-seven yards wide and seventeen deep, with real corners: brass on the two back edges, trumpets meeting at the back corner, woodwinds on the two front edges, flutes meeting at the front corner; the battery at its heart; the guard a small diamond of flags just off its front point.');
    }],
    [5, async () => {
      await add({ counts: 16, name: 'Facets' });
      await place(5, [
        brass({ type: 'polygon', closed: false, points: [P(29, 30), P(35.5, 23), P(42, 30), P(49, 21.5)], mirror: true }, { name: 'Facets' }),
        ww({ type: 'polygon', closed: false, points: [P(33, 35), P(41.5, 40), P(50, 35), P(58.5, 40), P(67, 35)] }, { name: 'Facets front' }),
        ...drums(50, 27.5),
        guard(line(P(46.5, 43), P(53.5, 43), { ranks: 2, rankInterval: 2.5 }), { name: 'Bright facet' }),
      ], { sequence: true });
      await notes(5, 'Facets: the diamond breaks into two zigzags across forty-two yards, the brass zigzag behind with a V at the 50 that opens to the audience, the woodwind zigzag in front of it, offset half a facet; the battery stands in the mouth of the brass V; the guard, a block of flags in front of the centre, is the bright facet.');
    }],
    [6, async () => {
      await add({ arriveAt: { mark: 'B' }, name: 'Blocks' });
      await place(6, [
        brass({ type: 'block', center: P(42, 22), columns: 5, rows: 3, interval: 2, mirror: true }, { name: 'Blocks' }),
        ww({ type: 'block', center: P(43, 32), columns: 4, rows: 3, interval: 2, mirror: true }, { name: 'Blocks front' }),
        { members: 'battery', shape: { type: 'block', center: P(50, 22), columns: 4, rows: 2, interval: 1.25, rankInterval: 2 }, assign: 'battery', name: 'Battery block' },
        guard(line(P(48.5, 32), P(48.5, 26), { mirror: true }), { name: 'Avenue' }),
      ], { sequence: true });
      await notes(6, 'B (168), Blocks: the city tightens into a street grid four blocks around the 50: two brass blocks behind with the battery block in line between them, two woodwind blocks in front, the guard lining the avenue on the 50 that runs back to the battery; a compact picture after the wide facets.');
    }],
    [7, async () => {
      await add({ counts: 16, name: 'Facade' });
      await place(7, [
        brass(line(P(30, 25), P(46.5, 25), { mirror: true, ranks: 2, rankInterval: '3 steps' }), { name: 'Facade' }),
        ww({ type: 'arc', from: P(30, 35), to: P(70, 35), bulge: '4 steps' }, { name: 'Awning' }),
        ...drums(50, 25),
        guard(line(P(36, 28.25), P(64, 28.25)), { name: 'Windows' }),
      ], { sequence: true });
      await notes(7, 'Facade: the blocks stretch into one long building front, two ranks of brass across thirty-three yards with the battery in its door on the 50, the woodwinds an awning bowed toward the audience, the guard the lit windows between them.');
    }],
    [8, async () => {
      await add({ arriveAt: { mark: 'II. Reflection' }, name: 'Glint' });
      const C = P(50, 31), WW_OUT_IN = ['Tenor saxes', 'Alto saxes', 'Clarinets', 'Flutes'];
      await place(8, [
        guard({ type: 'circle', center: C, radius: 2.8, startAngle: 247.5 }, { name: 'Glint' }),
        { members: 'woodwinds@side1', shape: ray(C, 180, 6, 11, 1.1), assign: 'section-runs', sectionOrder: WW_OUT_IN, name: 'Ray 1' },
        { members: ['Sousaphones@side1', 'Baritones@side1', 'Trombones@side1'], shape: ray(C, 210, 6, 7), assign: 'section-runs', sectionOrder: [SS, BR, TB], name: 'Ray 2' },
        { members: ['Mellophones@side1', 'Trumpets@side1'], shape: ray(C, 245, 6, 8), assign: 'section-runs', sectionOrder: [MP, TP], name: 'Ray 3' },
        { members: ['Mellophones@side2', 'Trumpets@side2'], shape: ray(C, 295, 6, 8), assign: 'section-runs', sectionOrder: [MP, TP], name: 'Ray 4' },
        { members: ['Sousaphones@side2', 'Baritones@side2', 'Trombones@side2'], shape: ray(C, 330, 6, 7), assign: 'section-runs', sectionOrder: [SS, BR, TB], name: 'Ray 5' },
        { members: 'woodwinds@side2', shape: ray(C, 0, 6, 11, 1.1), assign: 'section-runs', sectionOrder: WW_OUT_IN, name: 'Ray 6' },
        ...drums(50, 21),
      ], { sequence: true });
      // The starburst forms by the end of B and holds still through the Glint and its fermata; the guard reach the hub first.
      await schedule(8, 'all', 'early', { counts: 8 });
      await schedule(8, G, 'early', { counts: 12 });
      await schedule(8, 'woodwinds', 'window', { start: 3, end: 16 });
      await face(8, 'all', { face: 'box' });
      await notes(8, 'Glint (168 → 120, fermata): the facade explodes into a burst of light around the guard: six rays fan out from them, the woodwinds straight out to either side with the flutes nearest the centre, the brass rays fanning back toward the corners and the battery closing the back between them; the front is left open, so the guard at the hub are the flash the rays come from. The guard reach the hub first, the band lands by the end of B and stands still through the Glint, while the guard throw and hold flags up through the fermata.');
    }],
    // ===== II. Reflection =====
    [9, async () => {
      await add({ arriveAt: { mark: 'II. Reflection', measure: 5 }, name: 'Reflection' });
      await place(9, [
        { members: 'woodwinds', shape: { type: 'arc', center: P(53, 48), radius: 20, startAngle: 230, endAngle: 310 }, assign: 'section-runs', order: 'center-out', sectionOrder: WW_CENTER_OUT, name: 'Woodwind arc' },
        { members: 'brass', shape: { type: 'union', counts: [15, 15], parts: [{ type: 'arc', center: P(53, 76), radius: 56, startAngle: 250, endAngle: 264.5, ranks: 2, rankInterval: '2.6 steps' }, { type: 'arc', center: P(53, 76), radius: 56, startAngle: 275.5, endAngle: 290, ranks: 2, rankInterval: '2.6 steps' }] }, assign: 'section-runs', order: 'outside-in', sectionOrder: OUT_IN, name: 'Brass bowl' },
        ...drums(53, 20.3),
        guard({ type: 'union', counts: [4, 4], parts: [line(P(44, 42.5), P(48.5, 38.5)), line(P(57.5, 38.5), P(62, 42.5))] }, { name: 'Reflections' }),
      ], { sequence: true });
      // The guard clear the hub before the woodwinds come through it.
      await schedule(9, G, 'window', { start: 0, end: 12 });
      await schedule(9, 'woodwinds', 'window', { start: 3, end: 16 });
      await face(9, 'all', { face: 'box' });
      await notes(9, 'II. Reflection (66), five bars in: the city seen in the water from an angle, the whole picture three yards Side 2 of the 50. The woodwinds feature in a shallow arc cupped toward the audience, the flute soloist (FL1) at its centre and the clarinet soloist (CL2) at the inside of the clarinets beside the flutes; the brass hold a long quiet bowl behind it with the tacet battery in line at its deepest point; the guard leave the hub before the woodwinds close in behind them, for two short lines either side of the soloists, angled in toward them like reflections, where the silver flags lie pre-set.');
    }],
    [10, async () => {
      await add({ counts: 32, name: 'Ripple' });
      await place(10, [
        ww({ type: 'curve', points: [P(36, 33), P(43, 35.5), P(50, 33), P(57, 35.5), P(64, 33)] }, { name: 'Ripple' }),
        brass({ type: 'curve', points: [P(29, 21.5), P(39.5, 27.5), P(50, 22), P(60.5, 27.5), P(71, 21.5)], ranks: 2, rankInterval: '2.6 steps' }, { name: 'Wave' }),
        ...drums(46, 26.5),
        guard({ type: 'arc', from: P(52, 41.5), to: P(68, 41.5), bulge: 1 }, { name: 'Ripples' }),
      ]);
      await call('dots_shift', { session, set: 10, members: 'brass', side1: 4, unit: 'yards' });
      // The guard change silks where they stand before they move.
      await schedule(10, G, 'late', { counts: 6 });
      // The wave runs across the front: the woodwinds land one by one from Side 1 to Side 2.
      await develop(10, { members: 'woodwinds', by: 'member', order: 'side1-to-side2' });
      await notes(10, 'Ripple: the woodwind arc ripples into a wave across the front, landing one player at a time from Side 1 to Side 2 while their horns come up one at a time behind it, like windows lighting; the brass bowl rises into a wave behind that drifts four yards toward Side 1, the battery standing in the pocket of its centre trough; as the soloists begin, the guard lay the blue flags down, kneel and come up with the silver flags pre-set at their spots, then ripple across to Side 2 in front, clear of the soloists.');
    }],
    [11, async () => {
      await add({ arriveAt: { mark: 'Still' }, name: 'Glow' });
      await place(11, [
        ww({ type: 'circle', center: P(50, 35.5), radius: 5 }, { name: 'Glow', assign: 'section-runs' }),
        { members: 'brass', shape: { type: 'union', counts: [15, 15], parts: [{ type: 'arc', center: P(52, 35.5), radius: 15, startAngle: 196, endAngle: 246, ranks: 2, rankInterval: '2.6 steps' }, { type: 'arc', center: P(52, 35.5), radius: 15, startAngle: 294, endAngle: 344, ranks: 2, rankInterval: '2.6 steps' }] }, assign: 'section-runs', order: 'outside-in', sectionOrder: OUT_IN, name: 'Halo' },
        ...drums(52, 21.5),
        guard({ type: 'arc', from: P(53, 43.5), to: P(69, 43.5), bulge: 1, toward: 'back' }, { name: 'Light' }),
      ], { sequence: true });
      // The guard arrive early to change flags: the orange flags lie furled at these spots.
      await schedule(11, G, 'window', { start: 0, end: 8 });
      await notes(11, 'Glow (66): the woodwinds close into a glowing ring; the brass halo it from behind, two yards Side 2 of it, open at the back where the battery stands in line; the guard are the light that falls in front on Side 2. They arrive by count 8, lay the silver flags down and pick up the orange flags lying furled at their spots, so no orange shows yet.');
    }],
    [12, async () => {
      await add({ arriveAt: { mark: 'III. Rush Hour' }, name: 'Still' });
      await notes(12, 'Still (66 → 56, fermata): nobody moves for two bars and the fermata; the brass lower their horns, the woodwind ring holds the last chord, the guard hold the furled orange flags low.');
    }],
    // ===== III. Rush Hour =====
    [13, async () => {
      await add({ counts: 16, name: 'Burst' });
      await place(13, [
        { members: 'woodwinds', shape: { type: 'scatter', region: { from: P(34, 34.5), to: P(66, 44.5) }, spacing: 2.5, seed: 'burst' }, assign: 'min-travel', name: 'Sparks' },
        brass({ type: 'arc', center: P(50, 64), radius: 37, startAngle: 240, endAngle: 263, ranks: 2, rankInterval: '3 steps', mirror: true }, { name: 'Burst', assign: 'min-travel' }),
        ...drums(50, 27.5),
        guard(line(P(38, 47), P(62, 47)), { name: 'Flare' }),
      ], { sequence: true });
      // Everything happens on the downbeat: the travel is front-loaded and the picture holds for the last four counts.
      await schedule(13, ['brass', 'battery', G], 'early', { counts: 4 });
      await schedule(13, 'woodwinds', 'early', { counts: 2 });
      await face(13, 'all', { face: 'box' });
      await notes(13, 'III. Rush Hour (176), the burst on the downbeat after the fermata: the woodwind ring blows apart into sparks across the front, the brass snap forward and out from the halo into a wide arc that opens to the audience with the battery in its centre, and the guard unfurl orange at the front on count 1 into a double toss. The brass, battery and guard are set by count 12, the sparks by count 14.');
    }],
    [14, async () => {
      await add({ counts: 16, name: 'Lanes' });
      await place(14, [
        ww(line(P(32, 38.5), P(68, 38.5)), { name: 'Lane 1', assign: 'min-travel' }),
        brass(line(P(29, 32.5), P(46, 32.5), { mirror: true, ranks: 2, rankInterval: 4 }), { name: 'Lanes 2–3' }),
        ...drums(50, 28.5),
        guard(line(P(46.5, 44), P(53.5, 44), { ranks: 2, rankInterval: 2.5 }), { name: 'Signals' }),
      ], { sequence: true });
      await notes(14, 'Lanes: the burst settles into lanes of traffic across the field: the woodwind lane in front, then two brass lanes, the battery running in the back lane between the brass; the guard stand at the front centre as the signals.');
    }],
    [15, async () => {
      await add({ counts: 16, name: 'Traffic' });
      const at = (await call('query_positions', { session, set: 14, members: 'brass' })).data.positions;
      const front = at.filter(q => q.y > 30).map(q => q.label), back = at.filter(q => q.y <= 30).map(q => q.label);
      await transform(15, 'woodwinds@side1', 'translate', { side1: 4, unit: 'yards' });
      await transform(15, 'woodwinds@side2', 'translate', { side2: 4, unit: 'yards' });
      await transform(15, front, 'translate', { side1: 8, unit: 'yards' });
      await transform(15, [...back, 'battery'], 'translate', { side2: 5, unit: 'yards' });
      // Stop and go: the woodwind lane and the back lane move on counts 1–4 and 9–12, the front brass lane on 5–8 and 13–16.
      await schedule(15, 'woodwinds', 'stabs', { hits: [0, 8], burst: 4 });
      await schedule(15, [...back, 'battery'], 'stabs', { hits: [0, 8], burst: 4 });
      await schedule(15, front, 'stabs', { hits: [4, 12], burst: 4 });
      await notes(15, 'Traffic: stop and go. The two brass lanes slide past each other in turns, the back lane with the battery five yards toward Side 2 on counts 1–4 and 9–12, the front lane eight yards toward Side 1 on counts 5–8 and 13–16, each freezing while the other goes; the woodwind lane parts at the centre on the same counts as the back lane, each half four yards out, opening the street the guard will take; the guard signal each change.');
    }],
    [16, async () => {
      await add({ counts: 16, name: 'Intersection' });
      await place(16, [
        brass({ type: 'union', mirror: true, counts: [9, 6], parts: [line(P(27, 27.5), P(39.5, 27.5)), line(P(44.5, 29.5), P(44.5, 22))] }, { name: 'Corners back', assign: 'section-runs' }),
        ww({ type: 'union', mirror: true, counts: [6, 5], parts: [line(P(30, 35), P(40, 35)), line(P(43.5, 33), P(43.5, 39))] }, { name: 'Corners front', assign: 'min-travel', sectionOrder: undefined, order: undefined }),
        ...drums(50, 25.5),
        guard({ type: 'circle', center: P(50, 31.5), radius: 3.2, startAngle: 247.5 }, { name: 'Centre' }),
      ], { sequence: true });
      // The woodwinds clear the street first; the guard come straight down it to the centre.
      await schedule(16, 'woodwinds', 'window', { start: 0, end: 10 });
      await schedule(16, G, 'window', { start: 4, end: 16 });
      await face(16, 'all', { face: 'box' });
      await notes(16, 'Intersection: the lanes turn into the four corners of a wide crossing, brass at the back corners and woodwinds at the front, with the battery in the back street; the woodwinds clear the street first and the guard come straight down it to the very centre, a ring of orange flags where the streets meet.');
    }],
    [17, async () => {
      await add({ arriveAt: { mark: 'Final' }, name: 'Gridlock' });
      const car = (members, x, y, columns, rows, name) => ({ members, shape: { type: 'block', center: P(x, y), columns, rows, interval: 1.75 }, assign: 'min-travel', name });
      await place(17, [
        // Each corner of the crossing jams into cars, one per section group, out of line front and back in turn.
        car(['Sousaphones@side1', 'Baritones@side1'], 29.5, 29.75, 2, 2, 'Car 1'),
        car(['Mellophones@side1', 'Trombones@side1'], 37.5, 26.5, 3, 2, 'Car 2'),
        car('Trumpets@side1', 43.5, 29, 2, 3, 'Car 3'),
        { members: 'battery', shape: { type: 'block', center: P(50, 31), columns: 4, rows: 2, interval: 1.25, rankInterval: 1.75 }, assign: 'battery', name: 'Battery' },
        car('Trumpets@side2', 56.5, 26.5, 2, 3, 'Car 4'),
        car(['Mellophones@side2', 'Trombones@side2'], 62.5, 29.5, 3, 2, 'Car 5'),
        car(['Sousaphones@side2', 'Baritones@side2'], 70.5, 26.5, 2, 2, 'Car 6'),
        { members: 'woodwinds@side1', shape: { type: 'union', counts: [6, 5], parts: [{ type: 'block', center: P(33, 37), columns: 3, rows: 2, interval: 1.75 }, { type: 'block', center: P(41.5, 36), columns: 2, rows: 3, interval: 1.75 }] }, assign: 'min-travel', name: 'Woodwind cars 1' },
        { members: 'woodwinds@side2', shape: { type: 'union', counts: [5, 6], parts: [{ type: 'block', center: P(58.5, 36), columns: 2, rows: 3, interval: 1.75 }, { type: 'block', center: P(67, 37), columns: 3, rows: 2, interval: 1.75 }] }, assign: 'min-travel', name: 'Woodwind cars 2' },
        guard({ type: 'points', points: [P(45, 40.5), P(46.5, 42.5), P(48, 40.5), P(49.5, 42.5), P(51, 40.5), P(52.5, 42.5), P(54, 40.5), P(55.5, 42.5)] }, { name: 'Signals' }),
      ], { sequence: true });
      // Stop and go: the cars move three counts and freeze on the fourth; the guard leave the centre before the battery fills it.
      await schedule(17, 'brass', 'stabs', { hits: [0, 4, 8, 12], burst: 3 });
      await schedule(17, 'woodwinds', 'stabs', { hits: [2, 6, 10], burst: 2 });
      await schedule(17, G, 'window', { start: 0, end: 10 });
      await schedule(17, 'battery', 'window', { start: 4, end: 16 });
      await notes(17, 'Accel (176 → 192), Gridlock: the crossing jams. Each corner packs into cars, one for each section group: the low brass, the mellophones with the trombones and the trumpets on each side, out of line with each other front and back in turn, and the woodwinds in two smaller cars on each side in front of them. The brass move three counts and freeze on the fourth and the woodwinds go on the off-beats of that, so the jam lurches as the tempo climbs; the guard leave the centre for the front first and the battery moves up into the middle of the jam.');
    }],
    [18, async () => {
      await add({ counts: 8, name: 'Night skyline' });
      const tower = (members, x, rows, gap, name) => ({ members, shape: { type: 'block', center: P(x, 30.5 - gap * (rows - 1) / 2), columns: 2, rows, interval: 1.75, rankInterval: gap }, assign: 'min-travel', name });
      await place(18, [
        tower(['Sousaphones@side1', 'Baritones@side1'], 29.5, 2, 2, 'Tower 1'),
        tower(['Mellophones@side1', 'Trombones@side1'], 37, 3, 2, 'Tower 2'),
        tower('Trumpets@side1', 43.5, 3, 2, 'Tower 3'),
        { members: 'battery', shape: { type: 'block', center: P(50, 29.625), columns: 4, rows: 2, interval: 1.25, rankInterval: 1.75 }, assign: 'battery', name: 'Battery' },
        tower('Trumpets@side2', 56.5, 3, 2, 'Tower 4'),
        tower(['Mellophones@side2', 'Trombones@side2'], 63, 3, 2.75, 'Tower 5'),
        tower(['Sousaphones@side2', 'Baritones@side2'], 70.5, 2, 2, 'Tower 6'),
        { members: 'woodwinds', shape: line(P(28, 35), P(46, 35), { mirror: true }), assign: 'min-travel', name: 'Street' },
        guard(line(P(38, 41.5), P(62, 41.5)), { name: 'Lights' }),
      ], { sequence: true });
      await face(18, 'all', { face: 'box' });
      await notes(18, 'Final (192), Night skyline: the jam clears into the skyline of the opening, eleven yards closer and lit: six brass towers on one base line, each section its own tower, the landmark again the mellophone and trombone tower Side 2 of the 50, the battery in line between the trumpet towers as in the opening; the woodwinds are the street in front and the guard the lights along it. Final chord.');
    }],
    [19, async () => {
      await add({ counts: 8, name: 'Lights out' });
      await notes(19, 'Lights out: the band holds the last chord, then on the release the city goes dark from the centre out, one count apart: trumpet towers, then mellophone and trombone towers, then the outside towers, then the street; horns snap down and bodies fold, the battery last with sticks down, and the guard drop their flags.');
    }],
  ]);
  if (complete) {
    // The visual score, written for the music of each section: [set, members, cue, start, end, args].
    const lowBrass = [TB, BR, SS], highBrass = [TP, MP], winds = 'winds', WW = 'woodwinds';
    const score = [
      // I. Skyline (96): the city dark, then the lights come on from the centre out as it surges forward.
      [2, winds, 'horns-down', 0, 1, { angle: 30 }],
      [2, TP, 'horns-up', 4, 5, { angle: 15 }], [2, MP, 'horns-up', 6, 7, { angle: 15 }], [2, TB, 'horns-up', 8, 9, { angle: 15 }], [2, BR, 'horns-up', 10, 11, { angle: 15 }], [2, SS, 'horns-up', 12, 13, { angle: 15 }],
      [2, WW, 'horns-up', 12, 16, { angle: 10, spread: 3, order: 'side1-to-side2' }],
      [2, G, 'flag-up', 0, 4], [2, G, 'lean', 6, 10], [2, G, 'toss', 12, 15, { toss: 'single' }],
      [2, 'battery', 'note', 12, 16, { text: 'sticks up on 13, in on 16' }],
      // A (168): glass, sharp edges. Hits land on the arrivals.
      [3, winds, 'horns-level', 0, 1], [3, 'brass@side1', 'horn-swing', 7, 8, { toward: 'side 2' }], [3, 'brass@side2', 'horn-swing', 7, 8, { toward: 'side 1' }], [3, winds, 'horns-up', 15, 16, { angle: 20 }],
      [3, G, 'spin', 0, 8], [3, G, 'toss', 9, 12.5, { toss: 'single' }], [3, G, 'flag-up', 14, 16],
      [4, winds, 'horns-level', 0, 1], [4, WW, 'turn', 4, 8, { spread: 3, order: 'center-out' }], [4, 'brass', 'horns-up', 12, 16, { angle: 25, spread: 3, order: 'ends-in' }],
      [4, G, 'note', 0, 8, { text: 'flags circle low, travelling' }], [4, G, 'toss', 10, 14.5, { toss: 'double' }], [4, G, 'lunge', 14.5, 16],
      [5, winds, 'horns-level', 0, 1], [5, 'brass', 'lean', 6, 10, { spread: 3, order: 'side1-to-side2' }], [5, WW, 'jump', 14, 16], [5, winds, 'horns-up', 15, 16, { angle: 25 }],
      [5, 'battery', 'turn', 8, 12],
      [5, G, 'spin', 0, 6], [5, G, 'toss', 7, 10.5, { toss: 'single', spread: 1, order: 'side1-to-side2' }], [5, G, 'flag-up', 12, 16],
      // B (168): blocks and a facade, square and heavy.
      [6, winds, 'horns-down', 0, 1, { angle: 20 }], [6, winds, 'note', 1, 8, { text: 'mark time, square body, horns down' }], [6, 'brass', 'horns-up', 12, 13, { angle: 25 }], [6, WW, 'horns-up', 14, 15, { angle: 20 }],
      [6, 'battery', 'note', 0, 8, { text: 'stick visual: rim clicks over the head' }],
      [6, G, 'drop', 0, 2], [6, G, 'contract', 2, 6], [6, G, 'note', 6, 8, { text: 'pick up the flags' }], [6, G, 'toss', 9, 12.5, { toss: 'single' }], [6, G, 'flag-up', 13, 16],
      [7, winds, 'horns-level', 0, 1], [7, 'brass', 'horn-swing', 4, 6, { toward: 'side 2' }], [7, 'brass', 'horn-swing', 10, 12, { toward: 'box' }], [7, WW, 'lean-back', 12, 16],
      [7, G, 'spin', 0, 8], [7, G, 'toss', 9, 14, { toss: 'double', spread: 1.5, order: 'center-out' }], [7, G, 'flag-up', 14, 16],
      // Into the Glint: everyone lands by count 14 and stands still; the guard at the centre carry the Glint and the fermata.
      [8, winds, 'horns-level', 0, 1], [8, winds, 'horns-up', 13, 14, { angle: 30 }], [8, winds, 'note', 14, 24, { text: 'still: horns up through the fermata' }],
      [8, 'battery', 'note', 14, 24, { text: 'still, sticks up through the fermata' }],
      [8, G, 'spin', 0, 12], [8, G, 'toss', 14, 19.5, { toss: 'double' }], [8, G, 'spin', 19.5, 21], [8, G, 'flag-up', 21, 24],
      // II. Reflection (66): smooth, one gesture at a time.
      [9, winds, 'horns-down', 0, 4, { angle: 15 }], [9, 'brass', 'note', 4, 16, { text: 'glide step, horns low' }], [9, WW, 'lean-back', 10, 16],
      [9, 'battery', 'note', 0, 16, { text: 'tacet: sticks at rest' }],
      [9, G, 'spin', 0, 10], [9, G, 'flag-up', 12, 16],
      [10, WW, 'horns-up', 10, 32, { angle: 15, spread: 20, order: 'side1-to-side2' }], [10, 'brass', 'lean', 16, 28, { spread: 8, order: 'side1-to-side2' }], [10, 'brass', 'horns-level', 28, 30],
      [10, G, 'drop', 0, 3], [10, G, 'kneel', .5, 3], [10, G, 'note', 3, 4.5, { text: 'pick up the silver flags' }], [10, G, 'silk', 4.5, 4.5, { color: 'silver' }], [10, G, 'flag-up', 4.5, 6],
      [10, G, 'spin', 6, 12], [10, G, 'toss', 14, 16, { toss: 'single', spread: .5, order: 'side1-to-side2' }], [10, G, 'lean', 18, 24], [10, G, 'flag-up', 26, 32],
      [11, 'brass', 'horns-down', 8, 12, { angle: 20 }], [11, WW, 'contract', 12, 16],
      [11, G, 'drop', 8, 11], [11, G, 'note', 11, 13, { text: 'pick up the furled orange flags' }], [11, G, 'note', 13, 16, { text: 'flags held low and furled' }],
      // The Still: nothing moves. Horns low, the woodwinds hold the chord.
      [12, 'brass', 'note', 0, 8, { text: 'still, horns down: tacet' }], [12, WW, 'note', 0, 8, { text: 'still: the last chord' }], [12, G, 'note', 0, 8, { text: 'still, furled flags low' }],
      // III. Rush Hour (176): everything on the downbeat.
      [13, 'brass', 'horns-up', 0, 1, { angle: 30 }], [13, WW, 'horns-up', 0, 1, { angle: 20 }], [13, 'battery', 'jump', 0, 1],
      [13, G, 'silk', 0, 0, { color: 'orange' }], [13, G, 'toss', 0, 5, { toss: 'double' }], [13, G, 'spin', 5, 12], [13, G, 'flag-up', 12, 16],
      [13, winds, 'horns-level', 12, 13], [13, WW, 'lunge', 12, 16],
      [14, 'brass', 'horn-swing', 0, 2, { toward: 'side 1' }], [14, 'brass', 'horn-swing', 6, 8, { toward: 'box' }], [14, WW, 'lean', 8, 12, { spread: 3, order: 'side2-to-side1' }], [14, winds, 'horns-up', 15, 16, { angle: 25 }],
      [14, G, 'spin', 0, 6], [14, G, 'toss', 7, 10.5, { toss: 'single' }], [14, G, 'flag-up', 12, 16],
      // Traffic: each lane snaps its horns on its own go and freezes on its stop.
      [15, 'woodwinds@side1', 'horn-swing', 0, 1, { toward: 'side 1' }], [15, 'woodwinds@side2', 'horn-swing', 0, 1, { toward: 'side 2' }], [15, WW, 'horn-swing', 4, 5, { toward: 'box' }],
      [15, 'woodwinds@side1', 'horn-swing', 8, 9, { toward: 'side 1' }], [15, 'woodwinds@side2', 'horn-swing', 8, 9, { toward: 'side 2' }], [15, WW, 'horn-swing', 12, 13, { toward: 'box' }],
      [15, 'brass', 'note', 0, 16, { text: 'front lane goes on 5 and 13, back lane on 1 and 9; freeze in between' }],
      [15, 'battery', 'lean', 0, 4], [15, 'battery', 'lean', 8, 12],
      [15, G, 'flag-up', 0, 2], [15, G, 'lean', 3, 5], [15, G, 'flag-up', 7, 9], [15, G, 'lean', 11, 13], [15, G, 'toss', 13, 16, { toss: 'flat' }],
      [16, winds, 'horns-level', 0, 1], [16, 'brass', 'horns-up', 12, 16, { angle: 30, spread: 3, order: 'ends-in' }], [16, WW, 'horns-up', 14, 16, { angle: 25 }],
      [16, G, 'spin', 0, 8], [16, G, 'toss', 10, 15, { toss: 'double' }], [16, G, 'flag-up', 15, 16],
      // Accel into the gridlock: travel and freezes, the freezes shorter as the tempo climbs.
      [17, 'brass', 'note', 0, 16, { text: 'jam: go 1–3, freeze 4; go 5–7, freeze 8; go 9–11, freeze 12; go 13–15, hit 16' }], [17, WW, 'note', 0, 16, { text: 'go on 3–4, 7–8 and 11–12, frozen while the brass go' }],
      [17, 'brass', 'horns-down', 3, 4, { angle: 15 }], [17, 'brass', 'horns-up', 7, 8, { angle: 20 }], [17, 'brass', 'horns-down', 11, 12, { angle: 15 }], [17, winds, 'horns-up', 15, 16, { angle: 30 }],
      [17, WW, 'lean', 2, 4], [17, WW, 'lean', 6, 8], [17, WW, 'lean', 10, 12],
      [17, 'battery', 'jump', 15, 16],
      [17, G, 'spin', 0, 3], [17, G, 'flag-up', 3, 5], [17, G, 'spin', 5, 7], [17, G, 'flag-up', 7, 9], [17, G, 'toss', 9, 13, { toss: 'single' }], [17, G, 'flag-up', 13, 16],
      // Final: the skyline rises, then lights out from the centre out on the release.
      [18, 'brass', 'horns-up', 6, 8, { angle: 35, spread: 1.5, order: 'center-out' }], [18, WW, 'horns-up', 7, 8, { angle: 30 }],
      [18, G, 'toss', 0, 4, { toss: 'double', spread: 1, order: 'center-out' }], [18, G, 'flag-up', 4, 8],
      [19, TP, 'horns-down', 4, 4.5, { angle: 45 }], [19, TP, 'contract', 4, 5],
      [19, [MP, TB], 'horns-down', 5, 5.5, { angle: 45 }], [19, [MP, TB], 'contract', 5, 6],
      [19, [BR, SS], 'horns-down', 6, 6.5, { angle: 45 }], [19, [BR, SS], 'contract', 6, 7],
      [19, WW, 'horns-down', 7, 7.5, { angle: 45 }], [19, WW, 'contract', 7, 8],
      [19, 'battery', 'contract', 7.5, 8],
      [19, G, 'drop', 7, 8],
    ];
    for (const [set, members, cue, start, end, args = {}] of score) await call('visual_cue', { session, set, members, cue, start, end, ...args });
  }
  if (complete) await cleanUp(call, session);
  return { session, review: { sets: [1, 3, 4, 5, 6, 8, 9, 13, 16, 17, 18], moves: [2, 13, 15], gifs: [19] } };
}, { profile: 'high-school', features: [{ sets: [9, 10], members: ['Flutes', 'Clarinets'] }, { sets: [11, 12], members: ['Flutes'] }, { sets: [8, 16], members: ['Color guard'] }] });
