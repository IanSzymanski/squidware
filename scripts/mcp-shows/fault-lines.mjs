// "Fault Lines": a DCI World Class corps (165) in three movements with 7/8, 6/8 and 5/4 passages, written only through MCP
// tools. The brass keep one layering throughout (mellophones and sopranos in front, low brass behind, symmetric about the
// centre) so the plates can shear, collide and slip without sections crossing; the battery stays close behind the brass;
// flags are the crust and the terrain, and rifles and sabres are re-staged every phrase.
import { cleanUp, show, steps } from './common.mjs';

const RANKS = [['Mellophones', 'Sopranos'], ['Tubas', 'Euphoniums', 'Baritones', 'Trombones']];
const DRUMS = ['Snares', 'Tenors', 'Bass drums', 'Cymbals'];
const P = (x, y) => ({ x, y });
const line = (from, to, extra = {}) => ({ type: 'line', from, to, ...extra });
/** Side 1 half of an ellipse as a polygon, held `gap` yards off the 50 so mirrored dots keep their spacing. */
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
  const drumBlock = (x, y, columns = 8) => drums({ type: 'block', center: P(x, y), columns, interval: '2 steps' });
  const flags = (shape, extra = {}) => ({ members: 'Guard · flags', shape, name: 'Flags', ...extra });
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
  await call('route_create', { session, name: 'Front eddy 1', kind: 'circle', center: P(34, 35), radius: 5, startAngle: 90 });
  await call('route_create', { session, name: 'Front eddy 2', kind: 'circle', center: P(66, 35), radius: 5, startAngle: 90 });
  await call('route_create', { session, name: 'Back eddy 1', kind: 'circle', center: P(36, 22), radius: 5.5, startAngle: 270 });
  await call('route_create', { session, name: 'Back eddy 2', kind: 'circle', center: P(64, 22), radius: 5.5, startAngle: 270 });

  const complete = await steps([
    // ===== I. Pangaea =====
    [1, async () => {
      await place(1, [
        brass({ type: 'scatter', region: { type: 'polygon', points: halfEllipse(P(50, 27), 17.5, 7.5, 1) }, spacing: '2.6 steps', seed: 'pangaea', mirror: true }, { name: 'Pangaea' }),
        drumBlock(50, 17),
        flags({ type: 'ellipse', center: P(50, 27), radiusX: 27, radiusY: 15.5, startAngle: 90 }, { name: 'Crust' }),
        rifles(line(P(10, 38), P(16, 46), { mirror: true }), { name: 'Plates' }),
        sabres(line(P(42, 7), P(58, 7)), { name: 'Mantle' }),
      ]);
      await face(1, 'all', { face: 'box' });
      await notes(1, 'Pangaea (72): one landmass, the brass scattered in two layers (mellophones and sopranos in front, low brass behind) inside a ring of flags; the battery its core behind; rifles at the front corners, sabres along the back.');
    }],
    [2, async () => {
      await add({ arriveAt: { mark: 'A' }, name: 'Rift' });
      await transform(2, 'brass@side1', 'translate', { side1: 9, back: 2 });
      await transform(2, 'brass@side2', 'translate', { side2: 9, forward: 2 });
      await place(2, [drums(line(P(50, 17), P(50, 31), { ranks: 2, rankInterval: '2 steps' }), { name: 'Rift', assign: 'min-travel' }), rifles(line(P(12, 32), P(16, 41), { mirror: true }), { name: 'Plates' }), sabres(line(P(40, 9), P(60, 9)), { name: 'Mantle' })]);
      await transform(2, 'Guard · flags', 'expand', { pivot: P(50, 27), factor: 1.06 });
      await call('move_schedule', { session, set: 2, members: 'battery', pattern: 'late', counts: 8 });
      await notes(2, 'A (176): the landmass shears apart, Side 1 back and Side 2 forward; the battery pours into the rift.');
    }],
    [3, async () => {
      await add({ counts: 16, name: 'Uplift' });
      await place(3, [
        brass({ type: 'wedge', apex: P(35, 32), pointing: 'front', spread: 104, interval: '2.4 steps', mirror: true }, { name: 'Uplift' }),
        rifles(line(P(14, 30), P(18, 40), { mirror: true }), { name: 'Plates' }),
        sabres(line(P(41, 10), P(59, 10)), { name: 'Mantle' }),
      ]);
      await transform(3, 'Guard · flags', 'rotate', { degrees: 8, pivot: P(50, 27) });
      await notes(3, 'm5 of A: each half buckles into a wedge aimed at the audience, high brass on its point; the battery holds the rift.');
    }],
    [4, async () => {
      await add({ counts: 16, name: 'Plates' });
      await place(4, [
        brass({ type: 'block', center: P(37, 27.5), columns: 7, rows: 6, interval: '2.5 steps', mirror: true }, { name: 'Plates' }),
        drumBlock(50, 21.5),
        rifles(line(P(16, 34), P(22, 42), { mirror: true }), { name: 'Rifles' }),
        sabres(line(P(42, 12), P(58, 12)), { name: 'Mantle' }),
      ]);
      await transform(4, 'Guard · flags', 'rotate', { degrees: -8, pivot: P(50, 27) });
      await notes(4, 'm9: two plates, high brass along the front of each; the battery closes the rift behind them.');
    }],
    [5, async () => {
      await add({ counts: 16, name: 'Collide' });
      await transform(5, 'brass@side1', 'translate', { side2: 5 });
      await transform(5, 'brass@side2', 'translate', { side1: 5 });
      await place(5, [rifles(line(P(20, 36), P(28, 42), { mirror: true }), { name: 'Rifles' }), sabres({ type: 'arc', center: P(50, 21.5), radius: 8, startAngle: 205, endAngle: 335 }, { name: 'Mantle' })]);
      await transform(5, 'Guard · flags', 'expand', { pivot: P(50, 27), factor: .96 });
      await notes(5, 'm13: the plates drive into each other at the 50; the sabres arch over the battery.');
    }],
    [6, async () => {
      await add({ arriveAt: { mark: 'Tremor' }, name: 'Tremor' });
      await transform(6, 'brass', 'translate', { forward: 3 });
      await call('move_schedule', { session, set: 6, members: 'brass', pattern: 'stabs', hits: [0, 4, 8, 12], burst: 2 });
      await place(6, [rifles(line(P(14, 30), P(20, 36), { mirror: true }), { name: 'Rifles' })]);
      await transform(6, 'Guard · flags', 'expand', { pivot: P(50, 26), factor: 1.04 });
      await notes(6, 'A to Tremor: the collided plates shudder forward in four two-count stabs.');
    }],
    [7, async () => {
      await add({ counts: 28, name: 'Fracture' });
      await place(7, [
        brass({ type: 'scatter', region: { type: 'polygon', points: halfEllipse(P(50, 29), 22, 9, 1) }, spacing: '2.8 steps', seed: 'fracture', mirror: true }, { name: 'Fracture' }),
        drumBlock(50, 20),
        rifles({ type: 'scatter', region: { type: 'rectangle', from: P(6, 32), to: P(18, 44) }, spacing: '4 steps', seed: 'rifles', mirror: true }, { name: 'Shards' }),
        sabres(line(P(40, 10), P(60, 10)), { name: 'Mantle' }),
      ]);
      await call('move_schedule', { session, set: 7, members: 'brass', pattern: 'stabs', hits: [0, 7, 14, 21], burst: 4 });
      await notes(7, 'Tremor (7/8, 2+2+3): the plates fracture into rubble, still layered, moving only on the downbeats of each bar.');
    }],
    [8, async () => {
      await add({ arriveAt: { mark: 'Impact' }, name: 'Impact' });
      await place(8, [
        brass({ type: 'arc', center: P(50, 82), radius: 50, startAngle: 236, endAngle: 304, ranks: 2, rankInterval: '2.6 steps' }, { name: 'Impact' }),
        drumBlock(50, 23),
        flags({ type: 'union', mirror: true, counts: [6, 6], parts: [line(P(14, 30), P(20, 40)), line(P(10, 16), P(16, 24))] }, { name: 'Fault scarps' }),
        rifles(line(P(30, 44), P(38, 46), { mirror: true }), { name: 'Rifles' }),
        sabres(line(P(43, 14), P(57, 14)), { name: 'Mantle' }),
      ]);
      await face(8, 'all', { toward: 'box' });
      await notes(8, 'Impact (176): a two-rank arc cupped toward the audience, mellophones and sopranos in front, low brass behind it; the battery right behind the centre.');
    }],
    [9, async () => {
      await add({ arriveAt: { mark: 'II. Drift' }, name: 'Shockwave' });
      await transform(9, 'brass', 'expand', { factor: 1.18, pivot: P(50, 82), preserveIntervals: true });
      await place(9, [drumBlock(50, 21), rifles(line(P(24, 44), P(30, 46), { mirror: true }), { name: 'Rifles' }), sabres(line(P(40, 12), P(60, 12)), { name: 'Mantle' })]);
      await transform(9, 'Guard · flags', 'expand', { pivot: P(50, 27), factor: 1.06 });
      await call('visual_cue', { session, set: 9, members: 'Guard · flags', cue: 'flag-up', start: 24, end: 32 });
      await notes(9, 'Impact to the fermata: the arc travels outward as a shockwave, ranks held apart; flags up on the fermata.');
    }],
    // ===== II. Drift =====
    [10, async () => {
      await add({ counts: 32, name: 'Islands' });
      await place(10, [
        brass({ type: 'union', mirror: true, counts: [20, 21], parts: [{ type: 'cluster', center: P(36, 35), interval: '2.6 steps' }, { type: 'cluster', center: P(38, 24), interval: '2.6 steps' }] }, { name: 'Islands', members: { include: 'brass', exclude: 'S1' } }),
        { members: 'S1', shape: { type: 'points', points: [P(50, 41)] }, name: 'Soloist' },
        drumBlock(50, 18),
        flags({ type: 'union', mirror: true, counts: [6, 6], parts: [line(P(16, 34), P(22, 44)), line(P(16, 16), P(22, 12))] }, { name: 'Shores' }),
        rifles(line(P(44, 46), P(47, 46), { mirror: true, ranks: 3, rankInterval: 1.5 }), { name: 'Soloist frame' }),
        sabres(line(P(40, 10), P(60, 10)), { name: 'Mantle' }),
      ]);
      await face(10, 'all', { face: 'box' });
      await notes(10, 'Drift (60): four islands, two of high brass in front and two of low brass behind; Soprano 1 alone at the front centre, framed by the rifles.');
    }],
    [11, async () => {
      await add({ counts: 24, name: 'Archipelago' });
      await transform(11, { include: 'brass@side1', exclude: 'S1' }, 'rotate', { degrees: -12, pivot: P(50, 30) });
      await transform(11, { include: 'brass@side2', exclude: 'S1' }, 'rotate', { degrees: 12, pivot: P(50, 30) });
      await transform(11, 'S1', 'translate', { forward: 2 });
      await place(11, [rifles(line(P(36, 45), P(40, 47), { mirror: true, ranks: 3, rankInterval: 1.5 }), { name: 'Rifles' }), sabres({ type: 'arc', center: P(50, 20), radius: 11, startAngle: 215, endAngle: 325 }, { name: 'Mantle' })]);
      await transform(11, 'Guard · flags', 'rotate', { degrees: 8, pivot: P(50, 27) });
      await notes(11, 'm9 of Drift: the islands drift apart, turning slowly away from the centre.');
    }],
    [12, async () => {
      await add({ arriveAt: { mark: 'Still' }, name: 'Gather' });
      await transform(12, 'brass', 'scale', { factor: .94, pivot: P(50, 30) });
      await place(12, [rifles(line(P(30, 44), P(36, 46), { mirror: true, ranks: 3, rankInterval: 1.5 }), { name: 'Rifles' }), sabres(line(P(42, 12), P(58, 12)), { name: 'Mantle' })]);
      await notes(12, 'Still (60 → 50, fermata): the islands draw in toward one another and hold.');
    }],
    // ===== III. Rupture =====
    [13, async () => {
      await add({ arriveAt: { mark: 'III. Rupture', measure: 5 }, name: 'Rupture' });
      await place(13, [
        brass({ type: 'scatter', region: { type: 'polygon', points: halfEllipse(P(50, 28.5), 24, 9.5, 1) }, spacing: '2.8 steps', seed: 'rupture', mirror: true }, { name: 'Rupture' }),
        drumBlock(50, 19),
        flags({ type: 'union', mirror: true, counts: [6, 6], parts: [line(P(10, 22), P(14, 34)), line(P(18, 40), P(26, 44))] }, { name: 'Faults' }),
        rifles(line(P(14, 12), P(22, 16), { mirror: true }), { name: 'Rifles' }),
        sabres(line(P(43, 12), P(57, 12)), { name: 'Mantle' }),
      ]);
      await notes(13, 'Rupture m5 (6/8): the islands rupture into a wide field of rubble, high brass still forward.');
    }],
    [14, async () => {
      await add({ counts: 24, name: 'Eddies' });
      await place(14, [
        { members: { include: RANKS[0] }, shape: { type: 'union', counts: [20, 20], parts: [{ type: 'route', route: 'Front eddy 1' }, { type: 'route', route: 'Front eddy 2' }] }, assign: 'section-columns', sectionOrder: ['Sopranos', 'Mellophones'], name: 'Front eddies' },
        { members: { include: RANKS[1] }, shape: { type: 'union', counts: [22, 22], parts: [{ type: 'route', route: 'Back eddy 1' }, { type: 'route', route: 'Back eddy 2' }] }, assign: 'section-columns', sectionOrder: ['Trombones', 'Baritones', 'Euphoniums', 'Tubas'], name: 'Back eddies' },
        drumBlock(50, 18),
        rifles(line(P(18, 12), P(26, 14), { mirror: true }), { name: 'Rifles' }),
        sabres(line(P(44, 30), P(56, 30)), { name: 'Sabres' }),
      ]);
      await notes(14, 'm9 (6/8): four eddies, high brass on the front two, low brass on the back two; sabres in the calm between them.');
    }],
    [15, async () => {
      await add({ counts: 24, name: 'Swirl' });
      for (const [route, dir] of [['Front eddy 1', 1], ['Front eddy 2', -1], ['Back eddy 1', -1], ['Back eddy 2', 1]]) {
        await call('group_motion', { session, set: 15, mode: 'conveyor', route, members: `route:${route}`, travel: '8 steps', direction: dir });
      }
      await place(15, [rifles(line(P(14, 16), P(20, 22), { mirror: true }), { name: 'Rifles' })]);
      await notes(15, 'm13 (6/8): the eddies turn, the two sides against each other.');
    }],
    [16, async () => {
      await add({ arriveAt: { mark: 'Faultline' }, name: 'Slip' });
      await transform(16, RANKS[0], 'translate', { side2: 6 });
      await transform(16, RANKS[1], 'translate', { side1: 6 });
      await place(16, [rifles(line(P(14, 24), P(20, 30), { mirror: true }), { name: 'Rifles' }), sabres(line(P(42, 30), P(58, 30)), { name: 'Sabres' })]);
      await notes(16, 'Faultline (5/4): strike-slip: the front layer slides toward Side 2 while the back layer slides toward Side 1.');
    }],
    [17, async () => {
      await add({ arriveAt: { mark: 'Convergence' }, name: 'Fault' });
      await place(17, [
        brass({ type: 'curve', points: [P(22, 37), P(36, 34), P(50, 30), P(64, 26), P(78, 23)], ranks: 2, rankInterval: '2.6 steps' }, { name: 'Fault' }),
        drumBlock(50, 21),
        flags({ type: 'union', mirror: true, counts: [6, 6], parts: [line(P(10, 30), P(14, 40)), line(P(16, 14), P(24, 12))] }, { name: 'Faults' }),
        rifles(line(P(30, 42), P(36, 44), { mirror: true }), { name: 'Rifles' }),
        sabres(line(P(43, 13), P(57, 13)), { name: 'Mantle' }),
      ]);
      await notes(17, 'Convergence (184): the whole corps lies along the fault, two ranks from front-left to back-right.');
    }],
    [18, async () => {
      await add({ counts: 16, name: 'Collision' });
      await place(18, [
        brass({ type: 'wedge', apex: P(50, 38), pointing: 'front', spread: 140, interval: '2.4 steps', ranks: 2, rankInterval: '2.6 steps' }, { name: 'Collision' }),
        drumBlock(50, 24),
        rifles(line(P(24, 42), P(30, 44), { mirror: true }), { name: 'Rifles' }),
        sabres(line(P(42, 15), P(58, 15)), { name: 'Mantle' }),
      ]);
      await face(18, 'all', { toward: 'box' });
      await notes(18, 'm5 of Convergence: the plates meet in one wedge aimed at the audience.');
    }],
    [19, async () => {
      await add({ arriveAt: { mark: 'Final' }, name: 'Company front' });
      await place(19, [
        brass(line(P(20, 37.5), P(80, 37.5), { ranks: 2, rankInterval: '2.6 steps' }), { name: 'Company front' }),
        drumBlock(50, 28, 12),
        flags({ type: 'union', mirror: true, counts: [6, 6], parts: [line(P(8, 30), P(12, 42)), line(P(14, 18), P(22, 16))] }, { name: 'Frame' }),
        rifles(line(P(14, 44), P(18, 46), { mirror: true }), { name: 'Rifles' }),
        sabres(line(P(43, 20), P(57, 20)), { name: 'Sabres' }),
      ]);
      await face(19, 'all', { toward: 'box' });
      await notes(19, 'Final (184): company front from the 20 to the 20, two ranks; the battery under it.');
    }],
    [20, async () => {
      await add({ counts: 8, name: 'Release' });
      await transform(20, ['brass', 'battery'], 'translate', { forward: 2 });
      await call('move_schedule', { session, set: 20, members: ['brass', 'battery'], pattern: 'early', counts: 2 });
      await call('visual_cue', { session, set: 20, members: 'Guard · flags', cue: 'flag-up', start: 2, end: 8 });
      await notes(20, 'Release: two steps to the audience, arrive two counts early and hold; flags up.');
    }],
  ]);
  if (complete) await cleanUp(call, session);
  return { session, review: { sets: [1, 2, 4, 8, 10, 14, 16, 17, 18, 19], moves: [9, 16], gifs: [15] } };
}, { profile: 'dci-world-class', features: [{ sets: [10, 11], members: 'S1' }] });
