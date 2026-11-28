// "Pulse": a 32-member indoor percussion ensemble on an 84 × 50 ft floor, with 7/8, 6/8 and an accelerando. Coordinates in feet.
import { show } from './common.mjs';

const ft = (x, y) => ({ x, y, unit: 'ft' });
await show('pulse', async call => {
  const { data: p } = await call('project_create', { title: 'Pulse', ensemble: 'Indoor percussion · 32', preset: 'indoor-percussion-32' });
  const session = p.session;
  const place = (set, placements) => call('form_place', { session, set, placements });
  const add = args => call('set_add', { session, ...args });
  const notes = (set, text) => call('set_update', { session, set, notes: text });
  const transform = (set, members, op, args) => call('move_transform', { session, set, members, op, ...args });
  await call('timing_import', { session, source: { kind: 'sections', sections: [
    { label: 'Heartbeat', measures: 8, meter: '4/4', tempo: 72 },
    { label: 'Groove', measures: 16, tempo: 132 },
    { label: 'Asymmetry', measures: 8, meter: '7/8', tempo: 264 },
    { label: 'Lilt', measures: 8, meter: '6/8', tempo: 96, tempoUnit: 'dotted-quarter' },
    { label: 'Drive', measures: 8, meter: '4/4', tempo: 152, endTempo: 168 },
    { label: 'Hit', measures: 2, tempo: 168 },
  ] } });
  await call('rules_set', { session, defaults: { minimumSpacing: '1.5 steps', maximumStride: '5 to 5' } });
  await call('route_create', { session, name: 'Wave', kind: 'curve', through: [ft(8, 34), ft(24, 18), ft(42, 28), ft(60, 14), ft(76, 26)] });
  await call('route_create', { session, name: 'Orbit', kind: 'circle', center: ft(42, 22), radius: '7 steps', startAngle: 90 });

  await place(1, [
    { members: 'Snares', shape: { type: 'arc', center: ft(42, 18), radius: '6 steps', startAngle: 25, endAngle: 155 }, name: 'Heart' },
    { members: 'Bass drums', shape: { type: 'arc', center: ft(42, 18), radius: '4 steps', startAngle: 205, endAngle: 335 }, name: 'Bass arc' },
    { members: 'Tenors', shape: { type: 'line', center: ft(42, 18), angle: 0, interval: '2 steps' }, name: 'Tenors' },
    { members: 'Cymbals', shape: { type: 'points', points: [ft(26, 25), ft(58, 25)] } },
  ]);
  await notes(1, 'Heartbeat (72): the battery as one heart: snares cupped in front, tenors at the centre, basses arching behind, cymbals as the valves.');

  await add({ arriveAt: { mark: 'Groove' }, name: 'Systole' });
  await transform(2, 'battery', 'expand', { pivot: ft(42, 18), factor: 1.6 });
  await notes(2, 'Groove (132): the heart expands on the downbeat, every voice moving straight out from the centre.');

  await add({ counts: 16, name: 'Spin' });
  await transform(3, 'battery', 'rotate', { pivot: ft(42, 18), degrees: 30 });
  await notes(3, 'The expanded heart turns 30° on circular arcs.');

  await add({ counts: 16, name: 'Line' });
  await place(4, [
    { members: 'Snares', shape: { type: 'line', from: ft(24, 30), to: ft(60, 30) }, name: 'Snare line' },
    { members: 'Bass drums', shape: { type: 'arc', center: ft(42, 18), radius: '4 steps', startAngle: 200, endAngle: 340 }, name: 'Bass arc' },
    { members: 'Tenors', shape: { type: 'line', from: ft(36, 22), to: ft(48, 22) }, name: 'Tenors' },
    { members: 'Cymbals', shape: { type: 'points', points: [ft(20, 24), ft(64, 24)] } },
  ]);
  await notes(4, 'm25: snares fan into a line across the floor in front; basses arc behind the tenors.');

  await add({ counts: 16, name: 'Arrow' });
  await place(5, [{ members: 'Snares', shape: { type: 'wedge', apex: ft(42, 36), pointing: 'front', spread: 120, interval: '2.5 steps' }, name: 'Arrow' }]);
  await notes(5, 'm29: the snare line folds into an arrow aimed at the audience.');

  await add({ arriveAt: { mark: 'Asymmetry' }, name: 'Lean' });
  await place(6, [
    { members: ['Snares', 'Tenors'], shape: { type: 'route', route: 'Wave', start: '2 steps', interval: '2.25 steps' }, name: 'Wave line' },
    { members: 'Bass drums', shape: { type: 'cluster', center: ft(24, 9), interval: '2 steps' }, name: 'Bass pod' },
    { members: 'Cymbals', shape: { type: 'points', points: [ft(14, 14), ft(70, 10)] } },
  ]);
  await notes(6, 'Asymmetry (7/8, 2+2+3): snares and tenors string out along a wave; basses pod in the back corner.');

  await add({ counts: 28, name: 'Travel' });
  await call('group_motion', { session, set: 7, mode: 'follow', route: 'Wave', members: 'route:Wave', travel: '10 steps', order: 'along-route' });
  await notes(7, 'm37: follow the leader along the wave, two steps per 7/8 bar.');

  await add({ counts: 28, name: 'Travel II' });
  await call('group_motion', { session, set: 8, mode: 'follow', route: 'Wave', members: 'route:Wave', travel: '10 steps', order: 'along-route' });
  await transform(8, 'Bass drums', 'translate', { side2: 8 });
  await notes(8, 'm41: the line keeps flowing; the bass pod slides toward the centre.');

  await add({ counts: 24, name: 'Orbit' });
  await place(9, [{ members: { include: 'battery', exclude: 'Cymbals' }, shape: { type: 'route', route: 'Orbit' }, name: 'Orbit' }, { members: 'Cymbals', shape: { type: 'points', points: [ft(20, 22), ft(64, 22)] } }]);
  await notes(9, 'Lilt (6/8): everyone but cymbals rides one orbit; cymbals frame it at the sides.');

  await add({ counts: 24, name: 'Turning' });
  await call('group_motion', { session, set: 10, mode: 'conveyor', route: 'Orbit', members: 'route:Orbit', travel: '8 steps', direction: 1 });
  await notes(10, 'The orbit turns, eight steps around in four bars of 6/8.');

  await add({ counts: 16, name: 'Block' });
  await place(11, [{ members: { include: 'battery', exclude: 'Cymbals' }, shape: { type: 'block', center: ft(42, 24), columns: 6, interval: '2 steps' }, name: 'Block' }, { members: 'Cymbals', shape: { type: 'points', points: [ft(30, 26), ft(54, 26)] } }]);
  await notes(11, 'Drive (accelerando): the orbit locks into a block (minimum travel, nobody crosses).');

  await add({ counts: 16, name: 'Front' });
  await place(12, [{ members: 'battery', shape: { type: 'line', from: ft(18, 36), to: ft(66, 36), ranks: 2, rankInterval: '2 steps', stagger: true }, name: 'Front' }]);
  await notes(12, 'Climax: company front of the whole battery.');

  await add({ counts: 8, name: 'Hit' });
  await transform(13, 'battery', 'translate', { forward: 2 });
  await call('move_schedule', { session, set: 13, members: 'battery', pattern: 'early', counts: 4 });
  await notes(13, 'Final hit: two steps forward and freeze.');
  return { session, review: { sets: [1, 2, 4, 6, 9, 11, 12], moves: [7, 10] } };
}, { profile: 'indoor' });
