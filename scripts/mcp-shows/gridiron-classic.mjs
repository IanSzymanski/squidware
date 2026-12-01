// "Gridiron Classic": a 220-member college show band in the traditional style: fanfare, march, swing feature, alma mater
// with a letter form, fight-song closer. The winds keep one organisation throughout, mirrored columns from the sidelines
// in (sousaphones outside, the saxophones at the centre), so blocks, fronts and arcs change shape without sections crossing;
// the drumline stays close behind the winds except for its break out front (blocks that only move are translated, so no
// drummer is reassigned) and pinwheels into a column for the alma mater; the guard works the flanks until it comes
// in front of the band for the alma mater, kneeling in white silks.
import { cleanUp, show, steps } from './common.mjs';

const COLUMNS = ['Sousaphones', 'Baritones', 'Trombones', 'Mellophones', 'Trumpets', 'Clarinets', 'Piccolos', 'Tenor saxes', 'Alto saxes'];
const DRUMS = ['Snares', 'Tenors', 'Bass drums', 'Cymbals'];
const P = (x, y) => ({ x, y });
const line = (from, to, extra = {}) => ({ type: 'line', from, to, ...extra });

await show('gridiron-classic', async call => {
  const { data: p } = await call('project_create', { title: 'Gridiron Classic', ensemble: 'College marching band · 220', preset: 'college-band-220' });
  const session = p.session;
  const place = (set, placements, extra = {}) => call('form_place', { session, set, placements, ...extra });
  const add = args => call('set_add', { session, ...args });
  const notes = (set, text) => call('set_update', { session, set, notes: text });
  const transform = (set, members, op, args) => call('move_transform', { session, set, members, op, ...args });
  const face = (set, members, how) => call('facings_set', { session, set, members, ...how });
  const winds = (shape, extra = {}) => ({ members: 'winds', shape, assign: 'section-columns', sectionOrder: COLUMNS, name: 'Band', ...extra });
  const drums = (shape, extra = {}) => ({ members: 'battery', shape, assign: 'section-layers', sectionOrder: DRUMS, name: 'Drumline', ...extra });
  const guard = (shape, extra = {}) => ({ members: 'Color guard', shape, name: 'Guard', ...extra });
  const drumBlock = (x, y) => drums({ type: 'block', center: P(x, y), columns: 7, rows: 4, interval: '2 steps' });
  // The drumline in layers: snares and tenors in front, the bass line behind in voice order, cymbals behind the basses.
  const drumLayers = (y, half = 7.5) => [
    { members: 'Snares', shape: line(P(50 - half, y), P(50 + half, y)), name: 'Snare line' },
    { members: 'Tenors', shape: line(P(47, y - 1.2), P(53, y - 1.2)), name: 'Tenor line' },
    { members: 'Bass drums', shape: line(P(44, y - 2.4), P(56, y - 2.4)), name: 'Basses' },
    { members: 'Cymbals', shape: line(P(43, y - 3.6), P(57, y - 3.6)), name: 'Cymbals' },
  ];
  const cue = (set, members, what, args = {}) => call('visual_cue', { session, set, members, cue: what, ...args });
  const work = async (set, list) => { for (const [members, what, args] of list) await cue(set, members, what, args); };

  await call('timing_import', { session, source: { kind: 'sections', sections: [
    { label: 'Fanfare', measures: 4, meter: '4/4', tempo: 112 },
    { label: 'March', measures: 32, meter: '2/4', tempo: 144 },
    { label: 'Swing', measures: 16, meter: '4/4', tempo: 152 },
    { label: 'Alma Mater', measures: 8, tempo: 76, fermata: 3 },
    { label: 'Fight', measures: 16, tempo: 160 },
    { label: 'Tag', measures: 2, tempo: 160 },
  ] } });
  await call('rules_set', { session, profile: 'college-band' });
  await call('equipment_set', { session, members: 'Color guard', equipment: 'flag', flagColor: 'gold' });

  const complete = await steps([
    [1, async () => {
      await place(1, [
        winds({ type: 'block', center: P(40.6, 26), columns: 12, rows: 7, interval: '2.5 steps', mirror: true }, { name: 'Block band' }),
        drumBlock(50, 17.5),
        guard({ type: 'block', center: P(21, 26), columns: 4, rows: 3, interval: 2.2, mirror: true }, { name: 'Flags' }),
      ]);
      await face(1, 'all', { face: 'box' });
      await notes(1, 'Fanfare (112): one block band across the 50, sousaphones on the outside files, brass then woodwinds toward the centre and the saxophones in the middle; drumline block right behind; two blocks of gold flags framing it.');
    }],
    [2, async () => {
      await add({ arriveAt: { mark: 'March' }, name: 'Step off' });
      await transform(2, ['winds', 'battery'], 'translate', { forward: 6 });
      await transform(2, 'Color guard@side1', 'rotate', { degrees: 45, pivot: P(21, 26) });
      await transform(2, 'Color guard@side2', 'rotate', { degrees: -45, pivot: P(79, 26) });
      await notes(2, 'March (144, 2/4): the band steps off six steps toward the audience; the flag blocks pinwheel 45°.');
    }],
    [3, async () => {
      await add({ counts: 16, name: 'Split' });
      await transform(3, 'winds@side1', 'translate', { side1: 9 });
      await transform(3, 'winds@side2', 'translate', { side2: 9 });
      await transform(3, 'battery', 'translate', { forward: 6, unit: 'yards' });
      await call('move_schedule', { session, set: 3, members: 'winds', pattern: 'early', counts: 4 });
      await call('move_schedule', { session, set: 3, members: 'battery', pattern: 'late', counts: 6 });
      await place(3, [guard(line(P(14, 22), P(14, 36), { mirror: true, ranks: 2, rankInterval: 2.2 }), { name: 'Flag lines' })]);
      await notes(3, 'm9: the block splits into two, nine steps each way, and the drumline climbs six yards up into the gap behind the saxophones as they part; the flags form lines on the flanks.');
    }],
    [4, async () => {
      await add({ counts: 16, name: 'Pinwheel' });
      await transform(4, 'winds@side1', 'rotate', { degrees: -40, pivot: 'centroid' });
      await transform(4, 'winds@side2', 'rotate', { degrees: -40, pivot: 'centroid' });
      await transform(4, 'battery', 'translate', { forward: 4, unit: 'yards' });
      await place(4, [guard(line(P(12, 30), P(18, 40), { mirror: true, ranks: 2, rankInterval: 2.2 }), { name: 'Flag lines' })]);
      await notes(4, 'm17: both blocks pinwheel 40° about their centres the same way, a turning pinwheel rather than a mirror, while the drumline marches up through the gap to the front of them; the flags swing to the front corners.');
    }],
    [5, async () => {
      await add({ counts: 16, name: 'Unwind' });
      await transform(5, 'winds@side1', 'combined', { ops: [{ op: 'rotate', degrees: 40, pivot: 'centroid' }, { op: 'translate', forward: 3 }] });
      await transform(5, 'winds@side2', 'combined', { ops: [{ op: 'rotate', degrees: 40, pivot: 'centroid' }, { op: 'translate', forward: 3 }] });
      await transform(5, 'battery', 'translate', { forward: 7, unit: 'yards' });
      await call('move_schedule', { session, set: 5, members: 'battery', pattern: 'early', counts: 2 });
      await place(5, [guard(line(P(20, 39), P(30, 46), { mirror: true, ranks: 2, rankInterval: 2.2 }), { name: 'Flag lines' })]);
      await call('feature_stage', { session, set: 5, members: 'battery' });
      await call('visual_cue', { session, set: 5, members: 'battery', cue: 'note', start: 8, end: 16, text: 'drum break: stick tricks, basses split-note run' });
      await notes(5, 'm25, the drum break: the blocks wheel back square and drive forward while the drumline comes out through the gap to play its break in front of the band.');
    }],
    [6, async () => {
      await add({ arriveAt: { mark: 'Swing' }, name: 'Company front' });
      await place(6, [
        winds(line(P(19.5, 35), P(45, 35), { mirror: true, ranks: 4, rankInterval: '2.4 steps' }), { name: 'Company front' }),
        guard({ type: 'arc', from: P(37, 42), to: P(63, 42), bulge: 1, toward: 'front', ranks: 2, rankInterval: 2.2 }, { name: 'Flag front' }),
      ]);
      await transform(6, 'battery', 'translate', { back: 4.25, unit: 'yards' });
      await call('move_schedule', { session, set: 6, members: 'Trombones', pattern: 'late', counts: 3 });
      await face(6, 'all', { face: 'box' });
      await notes(6, 'Swing (152): company front, four ranks deep from the 23 to the 23, every section in its own files, the drumline set into its centre a step ahead of the front rank, where the break ended; the flags sweep in from the corners and take the front and centre for the first chorus of the swing.');
    }],
    [7, async () => {
      await add({ counts: 16, name: 'Sax break' });
      await transform(7, ['Alto saxes', 'Tenor saxes'], 'translate', { forward: 5 });
      await place(7, [guard(line(P(22, 41), P(36, 44.5), { mirror: true, ranks: 2, rankInterval: 2.2 }), { name: 'Flag lines' })]);
      await face(7, ['Alto saxes', 'Tenor saxes'], { toward: 'box' });
      await call('visual_cue', { session, set: 7, members: ['Alto saxes', 'Tenor saxes'], cue: 'horn-swing', toward: 'side 1', start: 8, end: 12 });
      await call('visual_cue', { session, set: 7, members: ['Alto saxes', 'Tenor saxes'], cue: 'horn-swing', toward: 'side 2', start: 12, end: 16 });
      await notes(7, 'Swing m5: the saxophones, at the centre of the front, step five steps out for their break; the flags part to the flanks to give them the front.');
    }],
    [8, async () => {
      await add({ counts: 16, name: 'Wedge' });
      await place(8, [
        winds({ type: 'wedge', apex: P(50, 41), pointing: 'front', spread: 150, interval: '2.4 steps', ranks: 4, rankInterval: '2.4 steps' }, { name: 'Wedge' }),
        guard(line(P(12, 38), P(20, 47.5), { mirror: true, ranks: 2, rankInterval: 2.5 }), { name: 'Flag lines' }),
      ]);
      await transform(8, 'battery', 'translate', { back: 9.75, unit: 'yards' });
      await call('move_schedule', { session, set: 8, members: ['Alto saxes', 'Tenor saxes'], pattern: 'late', counts: 4 });
      await face(8, 'all', { face: 'box' });
      await notes(8, 'Swing m9: the front folds into a three-rank wedge aimed at the audience, the trumpets at its point; the drumline inside its arms.');
    }],
    [9, async () => {
      await add({ counts: 16, name: 'Shout' });
      await transform(9, ['winds', 'battery'], 'expand', { factor: 1.12, pivot: P(50, 41) });
      await transform(9, 'battery', 'translate', { side1: 6, unit: 'yards' });
      await place(9, [guard(line(P(23, 39), P(33, 48), { mirror: true, ranks: 2, rankInterval: 2.5 }), { name: 'Flag lines' })]);
      await call('visual_cue', { session, set: 9, members: 'Color guard', cue: 'flag-up', start: 12, end: 16 });
      await call('visual_cue', { session, set: 9, members: 'winds', cue: 'horns-up', start: 12, end: 16, angle: 30 });
      await notes(9, 'Swing m13, the shout chorus: the wedge opens wider and the drumline drives the Side 1 arm from behind; flags up on the last four counts.');
    }],
    [10, async () => {
      await add({ arriveAt: { mark: 'Alma Mater' }, name: 'Dome' });
      await place(10, [
        winds({ type: 'arc', center: P(50, 0), radius: 40, startAngle: 46, endAngle: 134, ranks: 4, rankInterval: '2.4 steps' }, { name: 'Dome' }),
        guard({ type: 'arc', center: P(50, 22), radius: 25, startAngle: 58, endAngle: 122, ranks: 2, rankInterval: 2.5 }, { name: 'Flag arc' }),
      ]);
      await transform(10, 'battery', 'combined', { ops: [{ op: 'rotate', degrees: 90 }, { op: 'translate', side2: 2.5, forward: 1.75, unit: 'yards' }] });
      await face(10, 'all', { face: 'box' });
      await call('equipment_set', { session, members: 'Color guard', flagColor: 'white', set: 10, at: 8 });
      await call('visual_cue', { session, set: 10, members: 'Color guard', cue: 'kneel', start: 12, end: 16 });
      await notes(10, 'Alma Mater (76): the wedge rounds into a four-rank dome; the drumline pinwheels a quarter turn into a column behind it; the flags come in front of it in a low arc, change to white silks on the way and kneel for the hymn.');
    }],
    [11, async () => {
      await add({ arriveAt: { mark: 'Alma Mater', measure: 5 }, name: 'Hymn' });
      await place(11, [
        winds(line(P(23, 36), P(49.3, 36), { mirror: true, ranks: 4, rankInterval: '2.4 steps' }), { name: 'Hymn' }),
        guard({ type: 'arc', center: P(50, 22), radius: 26, startAngle: 57, endAngle: 123, ranks: 2, rankInterval: 2.5 }, { name: 'Flag arc' }),
      ]);
      await call('dots_shift', { session, set: 11, members: ['Piccolos', 'Clarinets', 'Tenor saxes', 'Alto saxes'], forward: 4.5, unit: 'yards' });
      await transform(11, 'battery', 'translate', { side2: 3.5, unit: 'yards' });
      await face(11, 'all', { face: 'box' });
      await call('visual_cue', { session, set: 11, members: 'Color guard', cue: 'flag-up', start: 8, end: 16 });
      await call('visual_cue', { session, set: 11, members: 'winds', cue: 'horns-up', start: 12, end: 16, angle: 20 });
      await notes(11, 'Alma Mater m5 into the fermata: the dome settles into one long line of four ranks, the woodwinds stepping four and a half yards out in front of the brass as a choir for the verse; the flags rise from their knees, white silks up through the fermata.');
    }],
    [12, async () => {
      await add({ arriveAt: { mark: 'Fight' }, name: 'Fight' });
      // Twelve flags a side, by where they stand (one stands on the 50 in the hymn arc).
      const g11 = (await call('query_positions', { session, set: 11, members: 'Color guard' })).data.positions.slice().sort((a, b) => a.x - b.x || b.y - a.y);
      await call('groups_set', { session, groups: { 'Flags side 1': g11.slice(0, 12).map(x => x.label).join(', '), 'Flags side 2': g11.slice(12).map(x => x.label).join(', ') } });
      await place(12, [
        winds({ type: 'wedge', apex: P(50, 43.5), pointing: 'front', spread: 150, interval: '2.4 steps', ranks: 4, rankInterval: '2.4 steps' }, { name: 'Charge' }),
        // The wedge leans toward Side 1, so the Side 1 flags stand forward of its arm, higher than their partners.
        guard(line(P(18, 43.5), P(30, 49.5), { ranks: 2, rankInterval: 2.2 }), { members: 'Flags side 1', name: 'Flag lines' }),
        guard(line(P(82, 40.5), P(70, 48), { ranks: 2, rankInterval: 2.2 }), { members: 'Flags side 2', name: 'Flag lines' }),
      ]);
      await transform(12, 'winds', 'rotate', { degrees: -7, pivot: P(50, 43.5) });
      await transform(12, 'battery', 'combined', { ops: [{ op: 'rotate', degrees: -90 }, { op: 'translate', side2: 2, forward: 2, unit: 'yards' }] });
      await call('equipment_set', { session, members: 'Color guard', flagColor: 'gold', set: 12, at: 0 });
      await notes(12, 'Fight (160): the line folds into the wedge again, two yards closer than in the swing and aimed at the Side 1 corner, and the drumline turns back square behind it; the flags are back in gold.');
    }],
    [13, async () => {
      await add({ counts: 16, name: 'Drive' });
      // The four flags nearest the centre on each side break out to the front.
      const g12 = (await call('query_positions', { session, set: 12, members: 'Color guard' })).data.positions, inner = side => g12.filter(q => side ? q.x > 50 : q.x < 50).sort((a, b) => Math.abs(a.x - 50) - Math.abs(b.x - 50)).slice(0, 4);
      const front = [...inner(0), ...inner(1)].map(x => x.label);
      await call('groups_set', { session, groups: { 'Front flags': front.join(', '), 'Corner flags': g12.filter(q => !front.includes(q.label)).map(x => x.label).join(', ') } });
      await place(13, [
        winds(line(P(23, 39), P(49.3, 39), { mirror: true, ranks: 4, rankInterval: '2.4 steps' }), { name: 'Drive' }),
        { members: 'Front flags', shape: line(P(40, 45), P(60, 45)), name: 'Front flags' },
        { members: 'Corner flags', shape: { type: 'block', center: P(13, 44), columns: 4, rows: 2, interval: 2.2, mirror: true }, name: 'Flag blocks' },
      ]);
      await transform(13, 'battery', 'translate', { side2: 4, forward: 1, unit: 'yards' });
      await call('move_schedule', { session, set: 13, members: 'winds', pattern: 'ripple', order: 'to-center', spread: 6 });
      await call('visual_cue', { session, set: 13, members: 'Color guard', cue: 'toss', toss: 'double', start: 12, end: 15 });
      await notes(13, 'Fight m5: the wedge flattens from the ends in into a front three yards closer; eight flags break out of the lines and take the front and centre, the rest hold the front corners; the drumline slides six yards toward Side 2 behind the front.');
    }],
    [14, async () => {
      await add({ counts: 8, name: 'Gate' });
      await transform(14, 'winds', 'rotate', { degrees: 5, pivot: P(23, 39) });
      await transform(14, 'battery', 'translate', { side1: 3, forward: 1.5, unit: 'yards' });
      await place(14, [{ members: 'Corner flags', shape: line(P(9, 37), P(12, 45), { mirror: true, ranks: 2, rankInterval: 2.2 }), name: 'Flag lines' }]);
      await face(14, 'all', { toward: 'box' });
      await notes(14, 'Fight m7: the whole front swings like a gate from its Side 1 end, the Side 2 end driving five yards toward the audience while the drumline starts back toward the centre behind it; the front flags hold the centre.');
    }],
    [15, async () => {
      await add({ arriveAt: { mark: 'Tag' }, name: 'STATE' });
      await place(15, [
        { members: 'winds', shape: { type: 'text', text: 'STATE', center: P(50, 34), height: 19, letterSpacing: .3 }, name: 'STATE', assign: 'min-travel' },
        ...drumLayers(23.25),
        { members: 'Corner flags', shape: line(P(3, 34), P(5, 46), { mirror: true, ranks: 2, rankInterval: 2.2 }), name: 'Flag lines' },
        { members: 'Front flags', shape: line(P(40, 47.5), P(60, 47.5)), name: 'Front flags' },
      ]);
      await call('move_schedule', { session, set: 15, members: 'Tenors', pattern: 'late', counts: 2 });
      await face(15, 'all', { toward: 'box' });
      await notes(15, 'Fight m9 to the tag: the band spells STATE across the field in nineteen-yard letters, the drumline in two ranks just behind them; the front flags drop in front of the letters.');
    }],
    [16, async () => {
      await add({ counts: 8, name: 'Tag' });
      await place(16, [{ members: 'Corner flags', shape: line(P(3, 36), P(5, 47), { mirror: true, ranks: 2, rankInterval: 2.2 }), name: 'Flag lines' }]);
      await call('visual_cue', { session, set: 16, members: 'Color guard', cue: 'flag-up', start: 2, end: 8 });
      await call('visual_cue', { session, set: 16, members: 'winds', cue: 'horns-up', start: 4, end: 8, angle: 35 });
      await notes(16, 'Tag: the letters hold; the flags rise on the final chord.');
    }],
  ]);
  if (complete) {
    // Horn and body work on every phrase, and a written guard phrase in every set.
    for (const [set, list] of [
      [2, [['winds', 'horns-up', { start: 12, end: 16, angle: 20 }]]], [3, [['winds@side1', 'horn-swing', { toward: 'side 1', start: 8, end: 12 }], ['winds@side2', 'horn-swing', { toward: 'side 2', start: 8, end: 12 }]]],
      [4, [['winds', 'turn', { start: 4, end: 12, spread: 4, order: 'side1-to-side2' }]]], [6, [['winds', 'horns-up', { start: 12, end: 16, angle: 25, spread: 2, order: 'center-out' }]]],
      [8, [['winds', 'lean', { start: 8, end: 16 }]]], [12, [['winds', 'horns-up', { start: 12, end: 16, angle: 30, spread: 2, order: 'side1-to-side2' }]]],
      [13, [['winds', 'lunge', { start: 12, end: 16 }]]], [14, [['winds', 'horn-swing', { toward: 'side 2', start: 0, end: 4 }]]], [15, [['winds', 'horns-up', { start: 12, end: 16, angle: 30 }]]],
    ]) await work(set, list);
    await call('guard_phrase', { session, set: 2, through: 16 });
    await cleanUp(call, session);
  }
  return { session, review: { sets: [1, 3, 4, 6, 7, 8, 10, 12, 14, 15], moves: [5, 15] } };
}, { profile: 'college-band', features: [{ sets: [7], members: ['Alto saxes', 'Tenor saxes'] }], exceptions: [
  { rule: 'section-static', sets: [14], performers: ['PC1', 'CL1', 'TS1'], reason: 'A traditional show band keeps its woodwinds in the centre files of every form, so from the swing through the fight song the forms change around them (wedge, dome, hymn, wedge, front, gate) while they hold the middle; they step out as a choir for the hymn verse and feature in the sax break.' },
] });
