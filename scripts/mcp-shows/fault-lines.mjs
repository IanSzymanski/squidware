// "Fault Lines": a DCI World Class corps (165) in three movements with 7/8, 6/8 and 5/4 passages, written only through MCP
// tools. The brass keep one layering throughout (mellophones and sopranos in front, low brass behind) so the plates can
// sink into the backfield, surge out of it, collide, shear and slip without sections crossing. The battery opens as the
// molten core behind the landmass, pours forward through the rift, stands in front of the plates in the backfield, then
// slides off the centre line through the 7/8 tremor while the rifles feature front and centre; the sabres take the channel
// between the islands in the ballad, the rifles come in from the corners to the front for the finale, and the flag crust
// fractures, becomes the sea, and re-forms.
import { cleanUp, show, steps } from './common.mjs';

const RANKS = [['Mellophones', 'Sopranos'], ['Tubas', 'Euphoniums', 'Baritones', 'Trombones']];
// The back eddies hold their files (trombones outside, tubas toward the 50), so the fault's back rank keeps that order from the centre out.
const RANKS_END = [RANKS[0], ['Tubas', 'Euphoniums', 'Baritones', 'Trombones']];
const DRUMS = ['Snares', 'Tenors', 'Bass drums', 'Cymbals'];
const P = (x, y) => ({ x, y });
const line = (from, to, extra = {}) => ({ type: 'line', from, to, ...extra });
/** Side 1 half of an ellipse as a polygon, held `gap` yards off the 50 so mirrored dots keep their spacing. */
const ellipse = (c, rx, ry) => Array.from({ length: 16 }, (_, i) => { const a = 22.5 * i * Math.PI / 180; return { x: c.x + rx * Math.cos(a), y: c.y + ry * Math.sin(a) }; });
const halfEllipse = (c, rx, ry, gap) => Array.from({ length: 9 }, (_, i) => { const a = (90 + 22.5 * i) * Math.PI / 180; return { x: Math.min(c.x - gap, c.x + rx * Math.cos(a)), y: c.y + ry * Math.sin(a) }; });

await show('fault-lines', async call => {
  const { data: p } = await call('project_create', { title: 'Fault Lines', ensemble: 'World Class corps · 165', preset: 'dci-world-class-165' });
  const session = p.session;
  const place = (set, placements, extra = {}) => call('form_place', { session, set, placements, ...extra });
  const add = args => call('set_add', { session, ...args });
  const notes = (set, text) => call('set_update', { session, set, notes: text });
  const transform = (set, members, op, args) => call('move_transform', { session, set, members, op, ...args });
  const face = (set, members, how) => call('facings_set', { session, set, members, ...how });
  const brass = (shape, extra = {}) => ({ members: 'brass', shape, assign: 'section-ranks', rankSections: RANKS, name: 'Brass', ...extra });
  const drums = (shape, extra = {}) => ({ members: 'battery', shape, assign: 'section-layers', sectionOrder: DRUMS, name: 'Battery', ...extra });
  // Five files wide so each drum section stands in its own rank (snares in two, then tenors, basses, cymbals).
  const drumBlock = (x, y, columns = 5) => drums({ type: 'block', center: P(x, y), columns, interval: '2 steps' });
  const flags = (shape, extra = {}) => ({ members: 'Guard · flags', shape, name: 'Flags', ...extra });
  const cue = (set, members, what, args = {}) => call('visual_cue', { session, set, members, cue: what, ...args });
  const rifles = (shape, extra = {}) => ({ members: 'Guard · rifles', shape, name: 'Rifles', ...extra });
  const sabres = (shape, extra = {}) => ({ members: 'Guard · sabres', shape, name: 'Sabres', ...extra });

  await call('timing_import', { session, source: { kind: 'sections', sections: [
    { label: 'I. Pangaea', movement: 'I. Pangaea', measures: 8, meter: '4/4', tempo: 72 },
    { label: 'A', measures: 16, tempo: 176 },
    { label: 'Tremor', measures: 8, meter: '7/8:2+2+3', tempo: 352 },
    { label: 'Impact', measures: 6, meter: '4/4', tempo: 176 },
    { label: 'Settle', measures: 2, tempo: 176, endTempo: 132, fermata: 3 },
    { label: 'II. Drift', movement: 'II. Drift', measures: 16, tempo: 60 },
    { label: 'Still', measures: 2, tempo: 60, endTempo: 50, fermata: 4 },
    { label: 'III. Rupture', movement: 'III. Rupture', measures: 16, meter: '6/8', tempo: 120, tempoUnit: 'dotted-quarter' },
    { label: 'Faultline', measures: 4, meter: '5/4', tempo: 168 },
    { label: 'Convergence', measures: 8, meter: '4/4', tempo: 184 },
    { label: 'Final', measures: 2, tempo: 184 },
  ] } });
  await call('cast_roles', { session, roles: { S1: 'soloist', TB1: '' } });
  await call('rules_set', { session, profile: 'dci-world-class' });
  await call('pit_layout', { session });
  await call('equipment_set', { session, members: 'Guard · flags', flagColor: '#c8643c' });
  await call('route_create', { session, name: 'Front eddy 1', kind: 'circle', center: P(38.5, 36), radius: 5, startAngle: 90 });
  await call('route_create', { session, name: 'Front eddy 2', kind: 'circle', center: P(61.5, 36), radius: 5, startAngle: 90 });
  await call('route_create', { session, name: 'Back eddy 1', kind: 'circle', center: P(39, 23), radius: 5.5, startAngle: 270 });
  await call('route_create', { session, name: 'Back eddy 2', kind: 'circle', center: P(61, 23), radius: 5.5, startAngle: 270 });

  const complete = await steps([
    // ===== I. Pangaea =====
    [1, async () => {
      await place(1, [
        brass({ type: 'scatter', region: { type: 'polygon', points: halfEllipse(P(50, 27), 17.5, 7.5, 1) }, spacing: '2.6 steps', seed: 'pangaea', mirror: true }, { name: 'Pangaea' }),
        drumBlock(50, 15.5),
        flags({ type: 'ellipse', center: P(50, 27), radiusX: 28, radiusY: 15.5, startAngle: 97.5 }, { name: 'Crust' }),
        rifles(line(P(10, 38), P(16, 46), { mirror: true }), { name: 'Plates' }),
        sabres(line(P(42, 5), P(58, 5)), { name: 'Mantle' }),
      ]);
      await face(1, 'all', { face: 'box' });
      // The crust's front and back halves go their own ways once it tears.
      const ring = (await call('query_positions', { session, set: 1, members: 'Guard · flags' })).data.positions.slice().sort((a, b) => b.y - a.y);
      await call('groups_set', { session, groups: { 'Front flags': ring.slice(0, 12).map(x => x.label).join(', '), 'Back flags': ring.slice(12).map(x => x.label).join(', ') } });
      await notes(1, 'Pangaea (72): one landmass, the brass scattered in two layers (mellophones and sopranos in front, low brass behind) inside a ring of flags; the battery is its molten core behind, rolling; rifles at the front corners, sabres along the back.');
    }],
    [2, async () => {
      await add({ arriveAt: { mark: 'A' }, name: 'Rift' });
      await transform(2, 'brass@side1', 'translate', { side1: 9, back: 2 });
      await transform(2, 'brass@side2', 'translate', { side2: 9, forward: 2 });
      await place(2, [{ members: ['Snares', 'Tenors'], shape: line(P(50, 25.3), P(50, 37), { ranks: 2, rankInterval: '2.4 steps' }), name: 'Rift' }, { members: 'Bass drums', shape: line(P(50, 17.4), P(50, 24.3)), name: 'Rift basses' },
        { members: 'Cymbals', shape: line(P(47.3, 15.6), P(52.7, 15.6)), name: 'Rift cymbals' }, rifles(line(P(12, 32), P(16, 41), { mirror: true }), { name: 'Plates' }), sabres(line(P(40, 5), P(60, 5)), { name: 'Mantle' })]);
      await transform(2, 'Guard · flags@side1', 'translate', { side1: 9, back: 2 });
      await transform(2, 'Guard · flags@side2', 'translate', { side2: 9, forward: 2 });
      await call('move_schedule', { session, set: 2, members: 'battery', pattern: 'late', counts: 16 });
      await cue(2, 'brass', 'horns-up', { start: 24, end: 32, angle: 25 });
      await notes(2, 'A (176): the landmass shears apart, Side 1 back and Side 2 forward; the crust tears with it, each half of the ring riding its own plate; the battery pours forward into the opening rift and the horns rise as it opens.');
    }],
    [3, async () => {
      await add({ counts: 16, name: 'Uplift' });
      await place(3, [
        brass(line(P(26, 23.5), P(46.5, 28.5), { ranks: 2, rankInterval: '2.6 steps', mirror: true }), { name: 'Uplift' }),
        rifles(line(P(14, 30), P(18, 40), { mirror: true }), { name: 'Plates' }),
        sabres(line(P(41, 5), P(59, 5)), { name: 'Mantle' }),
      ]);
      await transform(3, 'battery', 'translate', { forward: 2, unit: 'yards' });
      await place(3, [{ members: 'Front flags', shape: line(P(20, 33), P(32, 37), { mirror: true }), name: 'Scree' }, { members: 'Back flags', shape: line(P(24, 9.5), P(42, 13.5), { mirror: true }), name: 'Strata' }]);
      await notes(3, 'm5 of A: the halves tilt up into one ridge peaking at the 50 toward the audience, high brass along its crest; the battery climbs through the gap at the peak of the ridge and plays in front of it; the torn crust settles as scree down the front slopes and strata behind.');
    }],
    [4, async () => {
      await add({ counts: 16, name: 'Plates' });
      await place(4, [
        brass({ type: 'block', center: P(38, 17), columns: 10, rows: 5, interval: '2.2 steps', mirror: true }, { name: 'Plates' }),
        drums({ type: 'block', center: P(50, 27), columns: 5, interval: '2.3 steps' }),
        rifles(line(P(16, 34), P(22, 42), { mirror: true }), { name: 'Rifles' }),
        sabres(line(P(44, 2.5), P(56, 7)), { name: 'Fissure' }),
      ]);
      await place(4, [{ members: 'Front flags', shape: line(P(30, 35), P(70, 35)), name: 'Horizon' }, { members: 'Back flags', shape: line(P(31, 9.5), P(45, 9.5), { mirror: true }), name: 'Mantle edge' }]);
      await call('move_schedule', { session, set: 4, members: 'Cymbals', pattern: 'late', counts: 2 });
      await call('move_schedule', { session, set: 4, members: 'Trombones', pattern: 'late', counts: 2 });
      await notes(4, 'm9: the plates sink deep into the backfield, two wide slabs behind the back hash, two ranks of high brass along the front of each; the battery settles into a block in the rift between them, still in front of the brass; the front of the crust stretches into one thin horizon of flags across the front, eleven yards ahead of the band, and the sabres crack a fissure along the back.');
    }],
    [5, async () => {
      await add({ counts: 16, name: 'Collide' });
      await transform(5, 'brass@side1', 'translate', { side2: 3.125, forward: 10.5, unit: 'yards' });
      await transform(5, 'brass@side2', 'translate', { side1: 3.125, forward: 10.5, unit: 'yards' });
      await place(5, [drumBlock(50, 19), rifles(line(P(20, 36), P(28, 42), { mirror: true }), { name: 'Rifles' }), sabres(line(P(39, 7), P(61, 7)), { name: 'Mantle' })]);
      await place(5, [{ members: 'Front flags', shape: line(P(30, 37.5), P(45, 33.5), { mirror: true }), name: 'Buckle' }]);
      // The plates set off one after the other, the second seven counts behind the first, and collide together on the
      // arrival (sections a count apart at 176 read from the box as one ripple, not plates setting off).
      await call('staggered_development', { session, set: 5, members: 'brass', by: 'form', order: 'clear', style: 'leave' });
      await notes(5, 'm13: the plates surge ten yards out of the backfield and drive into each other at the 50, the tightest picture of the show so far, while the battery sinks back through the gap behind them; the horizon buckles, both halves bending in toward the collision.');
    }],
    [6, async () => {
      await add({ arriveAt: { mark: 'Tremor' }, name: 'Tremor' });
      await transform(6, RANKS[0], 'translate', { forward: 7 });
      await transform(6, RANKS[1], 'translate', { forward: 3 });
      await call('move_schedule', { session, set: 6, members: 'brass', pattern: 'stabs', hits: [0, 4, 8, 12], burst: 2 });
      await transform(6, 'battery', 'translate', { side2: 10, forward: 6 });
      await place(6, [rifles(line(P(25, 43), P(33, 47.5), { mirror: true }), { name: 'Rifles' }),
        { members: 'Front flags', shape: line(P(27, 36), P(35, 40), { mirror: true }), name: 'Front shards' },
        { members: 'Back flags', shape: line(P(24, 21), P(31, 14), { mirror: true }), name: 'Back shards' }]);
      await notes(6, 'A to Tremor: the collided plates shudder forward in four two-count stabs; the high brass lift seven steps clear of the low brass; the crust shatters into four shards, two thrown to the front corners and two to the back; the battery slides six yards toward Side 2, off the centre line, and presses up right behind the plates, so the whole picture is packed tight before it breaks.');
    }],
    [7, async () => {
      await add({ counts: 28, name: 'Fracture' });
      await place(7, [
        brass({ type: 'scatter', region: { type: 'polygon', points: halfEllipse(P(50, 30.5), 22, 8.5, 1) }, spacing: '2.8 steps', seed: 'fracture', mirror: true }, { name: 'Fracture' }),
        rifles({ type: 'arc', center: P(50, 25), radius: 20, startAngle: 64, endAngle: 116 }, { name: 'Rifle feature' }),
        sabres(line(P(40, 4), P(60, 4)), { name: 'Mantle' }),
      ]);
      await transform(7, 'battery', 'translate', { side2: 1, back: 6.4 });
      await cue(7, 'Guard · rifles', 'toss', { toss: 'triple', start: 14, end: 21 });
      await cue(7, 'Guard · flags', 'spin', { start: 7, end: 14 });
      await call('move_schedule', { session, set: 7, members: RANKS[0], pattern: 'stabs', hits: [0, 7, 14, 21], burst: 5 });
      await notes(7, 'Tremor (7/8, 2+2+3): the plates fracture into rubble, still layered, the high brass moving only on the downbeats of each bar over the low brass flowing beneath, the rubble field opening to twice the footprint of the tremor, while the battery drops back off the centre on Side 2 to give it room; the rifles come through the open front of the crust for their feature, front and centre, a triple toss on the 2+2+3.');
    }],
    [8, async () => {
      await add({ arriveAt: { mark: 'Impact' }, name: 'Impact' });
      await place(8, [
        brass({ type: 'arc', center: P(50, 110), radius: 78, startAngle: 253, endAngle: 287, ranks: 2, rankInterval: '2.6 steps' }, { name: 'Impact' }),
        drumBlock(51, 22),
        rifles(line(P(36, 46), P(44, 48.5), { mirror: true }), { name: 'Rifles' }),
        sabres(line(P(52, 3), P(63, 8)), { name: 'Fissure' }),
      ]);
      // The front shards come to the front of the impact; the back shards widen.
      await place(8, [{ members: 'Front flags', shape: { type: 'arc', from: P(37, 41.5), to: P(63, 41.5), bulge: 1.5 }, name: 'Front plate' }], { sequence: true });
      await transform(8, 'Back flags', 'expand', { pivot: P(50, 27), factor: 1.12 });
      await cue(8, 'Front flags', 'kneel', { start: 20, end: 28, ripple: .3, order: 'center-out' });
      await cue(8, 'brass', 'horns-up', { start: 24, end: 28, angle: 30 });
      await cue(8, 'Guard · sabres', 'toss', { toss: 'double', start: 22, end: 26 });
      await face(8, 'all', { toward: 'box' });
      await notes(8, 'Impact (176): a two-rank arc cupped toward the audience, mellophones and sopranos in front, low brass behind it; the battery right behind the centre; the front shards come together and kneel front and centre in front of the arc while the back shards widen behind.');
    }],
    [9, async () => {
      await add({ arriveAt: { mark: 'II. Drift' }, name: 'Shockwave' });
      await transform(9, 'brass', 'combined', { ops: [{ op: 'rotate', degrees: 5, pivot: P(27, 35) }, { op: 'expand', factor: 1.04, pivot: P(44, 0) }] });
      await place(9, [drumBlock(56, 24.5), rifles(line(P(4, 36), P(8, 44), { mirror: true }), { name: 'Rifles' }), sabres(line(P(40, 2.5), P(60, 2.5)), { name: 'Mantle' })]);
      await transform(9, 'Guard · flags', 'expand', { pivot: P(50, 27), factor: 1.1 });
      await call('visual_cue', { session, set: 9, members: 'Guard · flags', cue: 'flag-up', start: 24, end: 32 });
      await notes(9, 'Impact to the fermata: the arc rolls outward like a shockwave, swinging forward from its Side 1 end so the Side 2 end reaches the audience first, widening as it goes; the battery follows it toward Side 2; flags up on the fermata.');
    }],
    // ===== II. Drift =====
    [10, async () => {
      await add({ counts: 32, name: 'Islands' });
      await place(10, [
        brass({ type: 'union', mirror: true, counts: [20, 22], parts: [{ type: 'cluster', center: P(36, 35), interval: '2.6 steps' }, { type: 'cluster', center: P(38, 24), interval: '2.6 steps' }] }, { name: 'Islands' }),
        drumBlock(38, 15),
        rifles(line(P(5, 38), P(9, 46), { mirror: true }), { name: 'Rifles' }),
        sabres({ type: 'points', points: [P(48.5, 25), P(51.5, 25), P(48.5, 28), P(51.5, 28), P(48.5, 31), P(51.5, 31), P(48.5, 34), P(51.5, 34)] }, { name: 'Channel' }),
        { members: 'Front flags', shape: line(P(22, 38), P(40, 44), { mirror: true }), name: 'Sea' },
        { members: 'Back flags', shape: line(P(26, 6), P(40, 6), { mirror: true }), name: 'Far shore' },
      ]);
      await call('dots_set', { session, set: 10, dots: { S1: P(50, 40.5) } });
      await call('equipment_set', { session, members: 'Guard · flags', flagColor: '#5b7fa6', set: 10, at: 8 });
      await call('move_schedule', { session, set: 10, members: 'battery', pattern: 'early', counts: 12 });
      await call('move_schedule', { session, set: 10, members: 'Guard · sabres', pattern: 'late', counts: 12 });
      await cue(10, 'Guard · sabres', 'lunge', { start: 24, end: 32, ripple: .5, order: 'back-to-front' });
      await face(10, 'all', { face: 'box' });
      await notes(10, 'Drift (60): four islands, two of high brass in front and two of low brass behind; Soprano 1 alone at the front centre. The sabres take the channel between the islands for their feature; the flags become the sea in slate-blue silks, waves in front either side of the soloist and a far shore behind; the battery sits back on Side 1.');
    }],
    [11, async () => {
      await add({ counts: 24, name: 'Archipelago' });
      await transform(11, { include: 'brass@side1', exclude: 'S1' }, 'rotate', { degrees: -12, pivot: P(50, 30) });
      await transform(11, { include: 'brass@side2', exclude: 'S1' }, 'rotate', { degrees: 12, pivot: P(50, 30) });
      await transform(11, 'S1', 'translate', { forward: 2 });
      await place(11, [rifles(line(P(6, 34), P(9, 43), { mirror: true }), { name: 'Rifles' }), sabres(line(P(46, 16.5), P(58, 16.5)), { name: 'Undertow' })]);
      await cue(11, 'brass', 'lean', { start: 4, end: 24, ripple: .1, order: 'center-out' });
      await transform(11, 'Guard · flags', 'rotate', { degrees: 6, pivot: P(50, 27) });
      await notes(11, 'm9 of Drift: the islands drift apart, turning slowly away from the centre, the lean spreading out from the soloist; the sabres flow back out of the channel behind the islands and the sea turns.');
    }],
    [12, async () => {
      await add({ arriveAt: { mark: 'Still' }, name: 'Gather' });
      await transform(12, 'brass', 'scale', { factor: .94, pivot: P(50, 30) });
      await place(12, [drumBlock(44, 16), rifles(line(P(5, 36), P(8, 45), { mirror: true }), { name: 'Rifles' }), sabres(line(P(44, 10), P(56, 10)), { name: 'Sinking' })]);
      await call('move_schedule', { session, set: 12, members: 'Guard · sabres', pattern: 'early', counts: 4 });
      await call('move_schedule', { session, set: 12, members: 'battery', pattern: 'late', counts: 2 });
      await cue(12, 'Guard · sabres', 'kneel', { start: 4, end: 8 });
      await transform(12, 'Guard · flags', 'rotate', { degrees: -6, pivot: P(50, 27) });
      await notes(12, 'Still (60 → 50, fermata): the islands draw in toward one another and hold; the sabres sink back behind them and kneel; the battery starts back toward the centre.');
    }],
    // ===== III. Rupture =====
    [13, async () => {
      await add({ arriveAt: { mark: 'III. Rupture', measure: 5 }, name: 'Rupture' });
      await place(13, [
        brass({ type: 'scatter', region: { type: 'polygon', points: halfEllipse(P(50, 29), 22, 9, 1) }, spacing: '2.8 steps', seed: 'rupture', mirror: true }, { name: 'Rupture' }),
        drumBlock(50, 17.5),
        rifles(line(P(4, 32), P(8, 42), { mirror: true }), { name: 'Rifles' }),
        sabres(line(P(42, 2.5), P(58, 2.5)), { name: 'Mantle' }),
      ]);
      await place(13, [{ members: 'Front flags', shape: line(P(30, 40), P(40, 43), { mirror: true }), name: 'Magma' },
        { members: 'Back flags', shape: { type: 'points', points: [P(22, 13), P(26, 10), P(30, 13), P(34, 10), P(38, 13), P(42, 10), P(58, 10), P(62, 13), P(66, 10), P(70, 13), P(74, 10), P(78, 13)] }, name: 'Rupture line' }]);
      await call('move_schedule', { session, set: 13, members: 'Guard · sabres', pattern: 'early', counts: 16 });
      await call('move_schedule', { session, set: 13, members: 'Guard · flags', pattern: 'late', counts: 8 });
      await call('equipment_set', { session, members: 'Guard · flags', flagColor: '#c8323c', set: 13, at: 0 });
      await notes(13, 'Rupture m5 (6/8): the islands rupture into one wide field of rubble, high brass still forward; the sea turns to magma in red silks, two flows down the front corners, and a jagged rupture opens along the back.');
    }],
    [14, async () => {
      await add({ counts: 24, name: 'Eddies' });
      await place(14, [
        { members: { include: RANKS[0] }, shape: { type: 'union', counts: [20, 20], parts: [{ type: 'route', route: 'Front eddy 1' }, { type: 'route', route: 'Front eddy 2' }] }, assign: 'section-columns', sectionOrder: ['Sopranos', 'Mellophones'], name: 'Front eddies' },
        { members: { include: RANKS[1] }, shape: { type: 'union', counts: [22, 22], parts: [{ type: 'route', route: 'Back eddy 1' }, { type: 'route', route: 'Back eddy 2' }] }, assign: 'section-columns', sectionOrder: ['Trombones', 'Baritones', 'Euphoniums', 'Tubas'], name: 'Back eddies' },
        drumBlock(52.5, 16.5),
        rifles(line(P(5, 30), P(9, 40), { mirror: true }), { name: 'Rifles' }),
        sabres(line(P(47.75, 3.5), P(52.25, 3.5), { ranks: 2, rankInterval: 1.5 }), { name: 'Mantle' }),
      ]);
      await place(14, [{ members: 'Front flags', shape: { type: 'arc', from: P(40.5, 44), to: P(59.5, 44), bulge: 1.5 }, name: 'Spray' }]);
      await transform(14, 'Back flags', 'rotate', { degrees: 8, pivot: P(50, 27) });
      await notes(14, 'm9 (6/8): four eddies, high brass on the front two, low brass on the back two, the battery drifting toward Side 2 behind them; the front plate of flags comes down in front of the front eddies as their spray.');
    }],
    [15, async () => {
      await add({ counts: 24, name: 'Swirl' });
      for (const [route, dir] of [['Front eddy 1', 1], ['Front eddy 2', -1]]) {
        await call('group_motion', { session, set: 15, mode: 'conveyor', route, members: `route:${route}`, travel: '6 steps', direction: dir, prepare: 'source' });
      }
      await place(15, [drumBlock(50, 23.5), rifles(line(P(4, 34), P(8, 44), { mirror: true }), { name: 'Rifles' }), sabres(line(P(47.75, 15.5), P(52.25, 15.5), { ranks: 2, rankInterval: 1.5 }), { name: 'Magma' })]);
      await transform(15, 'Back flags', 'rotate', { degrees: -8, pivot: P(50, 27) });
      await notes(15, 'm13 (6/8): the front eddies turn against each other while the low brass hold their eddies still behind them; the battery comes up between the back eddies into the middle of the four, the molten core between the currents, and the sabres rise off the back sideline behind it; the spray of flags plays in front.');
    }],
    [16, async () => {
      await add({ arriveAt: { mark: 'Faultline' }, name: 'Slip' });
      await transform(16, RANKS[0], 'translate', { side2: 5 });
      await transform(16, RANKS[1], 'translate', { side1: 5 });
      await transform(16, 'battery', 'translate', { side1: 5, back: 4 });
      await place(16, [rifles(line(P(12, 36), P(16, 44), { mirror: true }), { name: 'Rifles' }), sabres(line(P(45.75, 15.5), P(50.25, 15.5), { ranks: 2, rankInterval: 1.5 }), { name: 'Magma' })]);
      await transform(16, 'Back flags', 'expand', { pivot: P(50, 27), factor: 1.06 });
      await cue(16, RANKS[0], 'horn-swing', { start: 0, end: 10, toward: 'side 2' });
      await cue(16, RANKS[1], 'horn-swing', { start: 0, end: 10, toward: 'side 1' });
      await notes(16, 'Faultline (5/4): strike-slip: the front plate (high brass) slides toward Side 2 while the back plate, low brass and battery together, slides toward Side 1; the rifles leave the corners and start in toward the front.');
    }],
    [17, async () => {
      await add({ arriveAt: { mark: 'Convergence' }, name: 'Fault' });
      await place(17, [
        brass({ type: 'curve', points: [P(22, 31), P(32, 34.5), P(41, 29.5), P(51, 34.5), P(59, 30), P(69, 35), P(78, 31.5)], ranks: 2, rankInterval: '2.6 steps' }, { name: 'Fault', rankSections: RANKS_END }),
        drumBlock(44, 21),
        rifles(line(P(16, 43), P(25, 47.5), { mirror: true }), { name: 'Rifles' }),
        sabres(line(P(44, 2.5), P(56, 2.5)), { name: 'Mantle' }),
      ]);
      await call('move_schedule', { session, set: 17, members: 'battery', pattern: 'late', counts: 2 });
      await notes(17, 'Convergence (184): the whole corps lies along one jagged, uneven fault across the field, two ranks deep; the rifles reach the front on both sides.');
    }],
    [18, async () => {
      await add({ counts: 16, name: 'Collision' });
      await place(18, [
        brass({ type: 'arc', from: P(24, 29.5), to: P(80, 33), bulge: '7 steps', toward: 'front', ranks: 2, rankInterval: '2.6 steps' }, { name: 'Collision', rankSections: RANKS_END }),
        drumBlock(50, 23.5),
        rifles(line(P(25, 46), P(35, 48.5), { mirror: true }), { name: 'Rifles' }),
        sabres(line(P(42, 2.5), P(58, 2.5)), { name: 'Mantle' }),
      ]);
      // The arc heaves up Side 2 end first: the sections land in pairs toward Side 1, three counts apart (a count apart at
      // 184 reads from the box as one ripple).
      await call('staggered_development', { session, set: 18, members: 'brass', by: 'section', order: 'side2-to-side1', size: 2 });
      await face(18, 'all', { toward: 'box' });
      await cue(18, 'brass', 'horns-up', { start: 12, end: 16, angle: 30 });
      await cue(18, 'Front flags', 'kneel', { start: 10, end: 16, ripple: .2, order: 'center-out' });
      await notes(18, 'm5 of Convergence: the plates heave up into one arc thrust at the audience, tilted so its Side 2 end leads, horns up as it lands; the spray of flags kneels front and centre and the rifles close in front of it on both sides.');
    }],
    [19, async () => {
      await add({ arriveAt: { mark: 'Final' }, name: 'Summit' });
      await place(19, [
        brass({ type: 'wedge', apex: P(50, 41), pointing: 'front', spread: 140, interval: '2.4 steps', ranks: 2, rankInterval: '2.6 steps' }, { name: 'Summit', rankSections: RANKS_END }),
        drumBlock(50, 29),
        rifles(line(P(39, 46.5), P(61, 46.5)), { name: 'Rifles' }),
        flags({ type: 'union', mirror: true, counts: [6, 6], parts: [line(P(25, 44), P(37, 44)), line(P(24, 22), P(38, 25.5))] }, { name: 'Last crust' }),
      ]);

      await face(19, 'all', { toward: 'box' });
      await cue(19, 'Guard · rifles', 'toss', { toss: 'quad', start: 2, end: 8 });
      await notes(19, 'Final (184): the new mountain: the plates fold up into one wedge driving at the audience, its summit at the front hash and its arms back to the 21s, two ranks; the battery inside the arms under the summit; the front plate of the crust comes forward to frame the front, the sabres hold the back corner and the rifles, one line across the front of the summit, throw quads.');
    }],
    [20, async () => {
      await add({ counts: 8, name: 'Release' });
      await place(20, [brass({ type: 'curve', points: [P(21.8, 30.7), P(35, 39.5), P(50, 36), P(65, 39.5), P(78.2, 30.7)], ranks: 2, rankInterval: '2.6 steps' }, { name: 'Twin peaks', rankSections: RANKS_END })]);
      await call('visual_cue', { session, set: 20, members: 'Guard · flags', cue: 'flag-up', start: 2, end: 8 });
      await notes(20, 'Release: the summit splits into twin peaks, each driving at the audience a step either side of the 30s while the point it stood on sinks back between them over the battery; flags up.');
    }],
  ]);
  if (complete) {
    // Horn and body work in parts for the winds over every phrase (the melody to the box, the accompaniment sweeping, the
    // climax lifted together), then a written guard phrase in every set that catches on the winds' hits.
    await call('wind_phrase', { session, set: 2, through: 20, climax: 19 });
    await call('guard_phrase', { session, set: 2, through: 20 });
    await cleanUp(call, session, 6);
  }
  return { session, review: { sets: [1, 2, 4, 8, 10, 14, 16, 17, 18, 19], moves: [9, 16], gifs: [15] } };
}, { profile: 'dci-world-class', features: [{ sets: [10, 11], members: 'S1' }] });
