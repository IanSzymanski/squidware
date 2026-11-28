// "Fault Lines": a DCI World Class corps (165) in three movements with 7/8, 6/8 and 5/4 passages, written only through MCP tools.
import { show } from './common.mjs';

const C = { x: 50, y: 27 };
const stop = n => Number(process.env.STOP_AT) === n;
/** Side 1 half of an ellipse as a polygon, held `gap` yards off the 50 so mirrored dots keep their spacing. */
const halfEllipse = (c, rx, ry, gap) => Array.from({ length: 9 }, (_, i) => { const a = (90 + 22.5 * i) * Math.PI / 180; return { x: Math.min(c.x - gap, c.x + rx * Math.cos(a)), y: c.y + ry * Math.sin(a) }; });

await show('fault-lines', async call => {
  const { data: p } = await call('project_create', { title: 'Fault Lines', ensemble: 'World Class corps · 165', preset: 'dci-world-class-165' });
  const session = p.session;
  const place = (set, placements, extra = {}) => call('form_place', { session, set, placements, ...extra });
  const add = args => call('set_add', { session, ...args });
  const notes = (set, text) => call('set_update', { session, set, notes: text });
  const transform = (set, members, op, args) => call('move_transform', { session, set, members, op, ...args });
  await call('timing_import', { session, source: { kind: 'sections', sections: [
    { label: 'I. Pangaea', movement: 'I. Pangaea', measures: 8, meter: '4/4', tempo: 72 },
    { label: 'A', measures: 16, tempo: 176 },
    { label: 'Tremor', measures: 8, meter: '7/8', tempo: 352 },
    { label: 'Impact', measures: 6, meter: '4/4', tempo: 176 },
    { mark: false, measures: 2, tempo: 176, endTempo: 132, fermata: 3 },
    { label: 'II. Drift', movement: 'II. Drift', measures: 16, tempo: 60 },
    { mark: false, measures: 2, tempo: 60, endTempo: 50, fermata: 4 },
    { label: 'III. Rupture', movement: 'III. Rupture', measures: 16, meter: '6/8', tempo: 120, tempoUnit: 'dotted-quarter' },
    { label: 'Faultline', measures: 4, meter: '5/4', tempo: 168 },
    { label: 'Convergence', measures: 8, meter: '4/4', tempo: 184 },
    { label: 'Final', measures: 2, tempo: 184 },
  ] } });
  await call('rules_set', { session, defaults: { minimumSpacing: 1, maximumStride: '4 to 5' }, sections: ['Snares', 'Tenors', 'Bass drums', 'Cymbals'].map(section => ({ section, maximumStride: '5 to 5' })) });
  await call('route_create', { session, name: 'West eddy', kind: 'circle', center: { x: 16, y: 27 }, radius: 6.5, startAngle: 270 });
  await call('route_create', { session, name: 'East eddy', kind: 'circle', center: { x: 84, y: 27 }, radius: 6.5, startAngle: 270 });
  await call('route_create', { session, name: 'Fault', kind: 'curve', through: [{ x: 12, y: 44 }, { x: 30, y: 36 }, { x: 50, y: 29 }, { x: 70, y: 22 }, { x: 88, y: 12 }] });

  // ===== I. Pangaea =====
  await place(1, [
    { members: { include: 'brass', exclude: 'S1' }, shape: { type: 'scatter', region: { type: 'polygon', points: halfEllipse(C, 17.5, 7, 2) }, spacing: '2.6 steps', seed: 'pangaea', mirror: true }, assign: 'section-layers', sectionOrder: ['Sopranos', 'Mellophones', 'Trombones', 'Euphoniums', 'Baritones', 'Tubas'], name: 'Pangaea' },
    { members: 'S1', shape: { type: 'points', points: [{ x: 50, y: 36.5 }] } },
    { members: 'battery', shape: { type: 'cluster', center: { x: 50, y: 16.3 }, interval: '2 steps' }, name: 'Core' },
    { members: 'Guard · flags', shape: { type: 'ellipse', center: C, radiusX: 27, radiusY: 16, startAngle: 90 }, name: 'Crust' },
    { members: 'Guard · rifles', shape: { type: 'line', from: { x: 14, y: 20 }, to: { x: 18, y: 34 }, mirror: true }, name: 'Rifles' },
    { members: 'Guard · sabres', shape: { type: 'line', from: { x: 43, y: 7.5 }, to: { x: 57, y: 7.5 } }, name: 'Sabres' },
  ]);
  await notes(1, 'Pangaea: one landmass. Brass scatter in layers (sopranos in front) inside the flag crust; battery core behind; Soprano 1 in front; rifles as sentinels at the sides.');

  await add({ arriveAt: { mark: 'A' }, name: 'Rift' });
  await transform(2, 'brass@side1', 'translate', { side1: 7, back: 2 });
  await transform(2, 'brass@side2', 'translate', { side2: 7, forward: 2 });
  await place(2, [{ members: 'battery', shape: { type: 'line', from: { x: 49.4, y: 15 }, to: { x: 49.4, y: 39 }, ranks: 2, rankInterval: '2 steps' }, name: 'Rift line' }]);
  await transform(2, 'Guard · flags', 'expand', { pivot: C, factor: 1.08 });
  await call('move_schedule', { session, set: 2, members: 'battery', pattern: 'late', counts: 8 });
  await place(2, [{ members: 'Guard · rifles', shape: { type: 'line', from: { x: 14, y: 43 }, to: { x: 24, y: 46 }, mirror: true }, name: 'Rifle posts' }]);
  await notes(2, 'm9: the landmass shears apart on the downbeat of A; battery fills the rift. 32 slow counts: glide.');

  await add({ counts: 16, name: 'Uplift' });
  await place(3, [
    { members: 'brass', shape: { type: 'union', parts: [{ type: 'wedge', apex: { x: 40, y: 27 }, pointing: 0, spread: 64, interval: '2 steps' }, { type: 'wedge', apex: { x: 37.5, y: 27 }, pointing: 0, spread: 64, interval: '2 steps' }], counts: [23, 19], mirror: true }, name: 'Plates' },
    { members: 'battery', shape: { type: 'block', center: C, columns: 6, interval: '2 steps' }, name: 'Battery block' },
    { members: 'Guard · flags@side1', shape: { type: 'arc', center: C, radiusX: 29, radiusY: 16.5, startAngle: 120, endAngle: 240 }, name: 'West flags' },
    { members: 'Guard · flags@side2', shape: { type: 'arc', center: C, radiusX: 29, radiusY: 16.5, startAngle: 60, endAngle: -60 }, name: 'East flags' },
  ]);
  await notes(3, 'm13: two plates lift into chevrons aimed at each other; the battery block holds the fault zone between them.');
  if (stop(3)) return { session, review: { sets: [1, 2, 3] } };

  await add({ counts: 16, name: 'Shear' });
  await transform(4, 'brass@side1', 'rotate', { pivot: { x: 40, y: 27 }, degrees: -22 });
  await transform(4, 'brass@side2', 'rotate', { pivot: { x: 60, y: 27 }, degrees: -22 });
  await transform(4, 'battery', 'rotate', { pivot: C, degrees: -22 });
  await call('move_schedule', { session, set: 4, members: 'brass', pattern: 'ripple', spread: 4, order: 'from-center' });
  await notes(4, 'm17: both plates pinwheel 22° the same way around their apexes, rippling out from the fault.');

  await add({ counts: 16, name: 'Transform' });
  await transform(5, 'brass@side1', 'translate', { forward: 3, side2: 3 });
  await transform(5, 'brass@side2', 'translate', { back: 3, side1: 3 });
  await transform(5, 'battery', 'rotate', { pivot: C, degrees: 22 });
  await notes(5, 'm21: transform fault: the plates slide past each other in opposite directions while the battery squares up.');
  if (stop(5)) return { session, review: { sets: [4, 5] } };

  await add({ arriveAt: { mark: 'Tremor' }, name: 'Fracture' });
  await place(6, [
    { members: 'brass', shape: { type: 'scatter', region: { type: 'polygon', points: [{ x: 21, y: 20 }, { x: 33, y: 17.5 }, { x: 45.5, y: 21 }, { x: 45.5, y: 37 }, { x: 34, y: 40 }, { x: 22, y: 37 }] }, spacing: '3.4 steps', seed: 'fracture', mirror: true }, name: 'Fracture' },
    { members: 'battery', shape: { type: 'line', from: { x: 49.4, y: 15 }, to: { x: 49.4, y: 39 }, ranks: 2, rankInterval: '2 steps' }, name: 'Fault channel' },
    { members: 'Guard · flags', shape: { type: 'scatter', region: { type: 'rectangle', from: { x: 6, y: 13 }, to: { x: 16, y: 39 } }, spacing: 2.4, seed: 'debris', mirror: true }, name: 'Debris' },
  ]);
  await notes(6, 'm25 (7/8): the plates shatter into a fractured field split by the battery channel; flags scatter as debris at the edges.');

  await add({ counts: 28, name: 'Tremor' });
  await transform(7, 'brass', 'scale', { pivot: { x: 50, y: 44 }, factor: .86 });
  await call('move_schedule', { session, set: 7, members: 'brass', pattern: 'stabs', hits: [0, 7, 14, 21], burst: 3 });
  await place(7, [{ members: 'battery', shape: { type: 'line', from: { x: 49.4, y: 19 }, to: { x: 49.4, y: 33 }, ranks: 2, rankInterval: '2 steps' }, name: 'Short channel' }]);
  await notes(7, 'm29: tremors. The field tightens toward the audience in four bursts on each downbeat (stabs), holding between hits: the pressure before the impact.');

  await add({ arriveAt: { mark: 'Impact' }, name: 'Impact' });
  await place(8, [
    { members: 'brass', shape: { type: 'arc', from: 'S1 3 outside 25, 4 behind FH', to: 'S2 3 outside 25, 4 behind FH', bulge: '11 steps', toward: 'front', ranks: 2, rankInterval: '2 steps' }, name: 'Impact arc' },
    { members: 'battery', shape: { type: 'arc', center: { x: 50, y: 24 }, radius: 5.5, startAngle: 205, endAngle: 335, ranks: 2, rankInterval: '2 steps' }, name: 'Battery arc' },
    { members: 'Guard · flags', shape: { type: 'line', from: { x: 13, y: 14 }, to: { x: 20, y: 36 }, mirror: true }, name: 'Flag frame' },
    { members: 'Guard · sabres', shape: { type: 'line', from: { x: 38, y: 12 }, to: { x: 62, y: 12 } }, name: 'Sabre line' },
  ]);
  await notes(8, 'm33 IMPACT (ff): full brass in a two-rank arc pushed to the front hash; battery arc behind the centre; rifles post at the front corners, flags frame the sides, sabres close the back.');

  await add({ counts: 16, name: 'Shockwave' });
  await transform(9, 'brass', 'expand', { pivot: { x: 50, y: 52 }, factor: 1.16 });
  await transform(9, 'battery', 'translate', { back: 3 });
  await notes(9, 'm37: the shockwave: the arc expands outward from a point in front of the field (no one crosses).');

  await add({ counts: 16, name: 'Settle' });
  await place(10, [{ members: 'brass', shape: { type: 'arc', from: 'S1 2 inside 20, 4 behind FH', to: 'S2 2 inside 20, 4 behind FH', bulge: '14 steps', toward: 'front', ranks: 2, rankInterval: '2 steps' }, name: 'Bowl' }]);
  await call('move_schedule', { session, set: 10, members: 'brass', pattern: 'cascade', spread: 6, order: 'from-center' });
  await notes(10, 'm41: rit. and fermata. The arc deepens into a bowl, the centre landing first and the ends cascading in.');
  if (stop(10)) return { session, review: { sets: [6, 7, 8, 9, 10] } };

  // ===== II. Drift =====
  await add({ counts: 16, name: 'Islands' });
  await place(11, [
    { members: { include: 'brass', exclude: 'S1' }, shape: { type: 'union', parts: [{ type: 'cluster', center: { x: 35, y: 24 } }, { type: 'cluster', center: { x: 45, y: 32 } }, { type: 'cluster', center: { x: 55, y: 22 } }, { type: 'cluster', center: { x: 65, y: 30 } }], counts: [21, 21, 20, 21] }, name: 'Islands' },
    { members: 'S1', shape: { type: 'points', points: [{ x: 50, y: 43 }] } },
    { members: 'battery', shape: { type: 'arc', center: { x: 50, y: 14 }, radius: 6, startAngle: 200, endAngle: 340, ranks: 2, rankInterval: '2 steps' }, name: 'Battery back arc' },
    { members: 'Guard · flags@side1', shape: { type: 'route', route: 'West eddy' } },
    { members: 'Guard · flags@side2', shape: { type: 'route', route: 'East eddy' } },
    { members: 'Guard · sabres', shape: { type: 'line', from: { x: 30, y: 6 }, to: { x: 38, y: 6 }, mirror: true }, name: 'Sabre posts' },
  ]);
  await notes(11, 'II. Drift (60): the continents break into four islands; Soprano 1 steps forward for the solo; flags gather into two eddies at the sides.');

  await add({ counts: 16, name: 'Drift I' });
  await transform(12, { include: 'brass', exclude: 'S1' }, 'rotate', { pivot: C, degrees: 18 });
  await call('group_motion', { session, set: 12, mode: 'conveyor', route: 'West eddy', members: 'route:West eddy', speed: .4, direction: 1 });
  await call('group_motion', { session, set: 12, mode: 'conveyor', route: 'East eddy', members: 'route:East eddy', speed: .4, direction: -1 });
  await notes(12, 'm9 of Drift: the islands revolve slowly; the two flag eddies turn in opposite directions.');

  await add({ counts: 16, name: 'Drift II' });
  await place(13, [{ members: { include: 'brass', exclude: 'S1' }, shape: { type: 'wave', from: { x: 26, y: 28 }, to: { x: 74, y: 28 }, amplitude: 3, cycles: 1.5, ranks: 2, rankInterval: '2 steps' }, name: 'Current' }]);
  await call('group_motion', { session, set: 13, mode: 'conveyor', route: 'West eddy', members: 'route:West eddy', speed: .4, direction: 1 });
  await call('group_motion', { session, set: 13, mode: 'conveyor', route: 'East eddy', members: 'route:East eddy', speed: .4, direction: -1 });
  await notes(13, 'The islands join in a current (two-rank wave) behind the soloist; the eddies keep turning.');

  await add({ counts: 16, name: 'Swell' });
  await place(14, [
    { members: { include: 'brass', exclude: 'S1' }, shape: { type: 'arc', from: { x: 22, y: 34 }, to: { x: 78, y: 34 }, bulge: '7 steps', toward: 'back', ranks: 2, rankInterval: '2 steps' }, name: 'Swell' },
    { members: 'Guard · flags', shape: { type: 'arc', from: { x: 11, y: 18 }, to: { x: 19, y: 40 }, bulge: '3 steps', toward: 'side 1', mirror: true }, name: 'Flag wings' },
  ]);
  await notes(14, 'Ballad climax: a wide arc open to the audience frames Soprano 1; flags leave the orbit for wings at the sides.');

  await add({ counts: 8, name: 'Breath' });
  await transform(15, { include: 'brass', exclude: 'S1' }, 'translate', { forward: 2 });
  await notes(15, 'Rit. into the fermata: the arc leans in two steps and holds.');
  if (stop(15)) return { session, review: { sets: [11, 12, 13, 14, 15] } };

  // ===== III. Rupture =====
  await add({ counts: 48, name: 'Fault' });
  await place(16, [
    { members: 'brass', shape: { type: 'union', counts: [40, 22, 22], parts: [{ type: 'route', route: 'Fault', start: 17, interval: '2 steps' }, { type: 'polygon', closed: false, points: [{ x: 18, y: 16 }, { x: 25, y: 22 }, { x: 32, y: 16 }, { x: 39, y: 22 }] }, { type: 'polygon', closed: false, points: [{ x: 61, y: 35 }, { x: 68, y: 41 }, { x: 75, y: 35 }, { x: 82, y: 41 }] }] }, name: 'Rupture' },
    { members: 'battery', shape: { type: 'line', center: { x: 50, y: 13 }, angle: 0, interval: '2 steps', ranks: 2, rankInterval: '2 steps' }, name: 'Battery line' },
    { members: 'Guard · flags', shape: { type: 'cluster', center: { x: 12, y: 30 }, interval: 2.2, mirror: true }, name: 'Flag pods' },
  ]);
  await notes(16, 'III. Rupture (6/8): forty brass lay the fault line diagonally across the field; the rest break into two jagged ridges either side of it (joint minimum travel: nobody crosses).');

  await add({ counts: 24, name: 'Slip' });
  await call('group_motion', { session, set: 17, mode: 'follow', route: 'Fault', members: 'brass & route:Fault', travel: 5, order: 'along-route' });
  await transform(17, { include: 'brass@side1', exclude: 'brass & route:Fault' }, 'rotate', { pivot: { x: 28, y: 19 }, degrees: -20 });
  await transform(17, { include: 'brass@side2', exclude: 'brass & route:Fault' }, 'rotate', { pivot: { x: 72, y: 38 }, degrees: -20 });
  await notes(17, 'The fault slips: high brass follow the leader along it while the ridges grind 20° about their centres.');

  await add({ counts: 24, name: 'Aftershock' });
  await call('group_motion', { session, set: 18, mode: 'follow', route: 'Fault', members: 'brass & route:Fault', travel: 5, order: 'along-route' });
  await transform(18, { include: 'brass@side1', exclude: 'brass & route:Fault' }, 'rotate', { pivot: { x: 28, y: 19 }, degrees: 20 });
  await transform(18, { include: 'brass@side2', exclude: 'brass & route:Fault' }, 'rotate', { pivot: { x: 72, y: 38 }, degrees: 20 });
  await notes(18, 'Aftershock: the line keeps slipping and the ridges grind back.');

  await add({ arriveAt: { mark: 'Convergence' }, name: 'Collision' });
  await place(19, [
    { members: 'brass', shape: { type: 'union', parts: [{ type: 'wedge', apex: { x: 50, y: 41 }, pointing: 'front', spread: 120, interval: '2 steps' }, { type: 'wedge', apex: { x: 50, y: 38.5 }, pointing: 'front', spread: 120, interval: '2 steps' }], counts: [47, 37] }, name: 'Collision' },
    { members: 'battery', shape: { type: 'block', center: { x: 50, y: 26 }, columns: 6, interval: '2 steps' }, name: 'Battery' },
    { members: 'Guard · flags', shape: { type: 'line', from: { x: 6, y: 12 }, to: { x: 26, y: 21 }, mirror: true }, name: 'Flag wings' },
  ]);
  await notes(19, 'Through the 5/4 Faultline into Convergence: the plates collide into a double wedge driving at the audience; battery inside the point.');

  await add({ counts: 16, name: 'Converge' });
  await place(20, [
    { members: 'brass', shape: { type: 'block', center: { x: 40, y: 31 }, columns: 14, interval: '2 steps', rotation: -6, mirror: true }, name: 'Plates' },
    { members: 'battery', shape: { type: 'arc', center: { x: 50, y: 20 }, radius: 6, startAngle: 200, endAngle: 340, ranks: 2, rankInterval: '2 steps' }, name: 'Battery arc' },
  ]);
  await notes(20, 'Convergence (184): two blocks press toward the centre.');

  await add({ counts: 16, name: 'Company front' });
  await place(21, [
    { members: 'brass', shape: { type: 'line', from: 'S1 on the 21, 2 in front of FH', to: 'S2 on the 21, 2 in front of FH', ranks: 2, rankInterval: '2 steps', stagger: true }, name: 'Company front' },
    { members: 'battery', shape: { type: 'arc', center: { x: 50, y: 25 }, radius: 7, startAngle: 205, endAngle: 335, ranks: 2, rankInterval: '2 steps' }, name: 'Battery arc' },
    { members: 'Guard · flags', shape: { type: 'arc', from: { x: 14, y: 26 }, to: { x: 86, y: 26 }, bulge: '18 steps', toward: 'back' }, name: 'Flag horizon' },
    { members: 'Guard · sabres', shape: { type: 'line', from: { x: 14, y: 11 }, to: { x: 20, y: 11 }, mirror: true }, name: 'Sabre posts' },
  ]);
  await notes(21, 'Final impact: company front at the front hash, battery behind, flags on a horizon arc; rifles hold the front corners and sabres the back corners.');

  await add({ counts: 8, name: 'Release' });
  await transform(22, 'brass', 'translate', { forward: 4 });
  await call('move_schedule', { session, set: 22, members: 'brass', pattern: 'early', counts: 2 });
  await notes(22, 'Release: the front steps forward four on the last chord and holds.');
  // Clean-up pass: apply the best validated repair wherever a move still has findings.
  const check = await call('analysis_run', { session });
  for (const set of [...new Set(check.data.findings.map(f => f.move.toSet))]) {
    const r = await call('repair_suggest', { session, set, maxSuggestions: 3 });
    if (r.data.suggestions.length) await call('repair_apply', { session, suggestion: r.data.suggestions[0].id });
  }
  return { session, review: { sets: [1, 3, 6, 8, 11, 14, 16, 19, 21], moves: [7, 8, 17], gifs: [4] } };
}, { profile: 'dci-world-class', features: [{ sets: [11, 12, 13, 14], members: 'S1' }] });
