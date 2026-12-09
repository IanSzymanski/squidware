// "Gridiron Classic": a 220-member college show band in the traditional style: fanfare, a march with a drum break, a swing
// feature with a sax break and a shout chorus, the alma mater with the guard kneeling in white silks, and a fight song that
// spells STATE. The winds keep one organisation throughout, mirrored columns from the sidelines in (sousaphones outside,
// the saxophones at the centre), so blocks, fronts and wedges change shape without sections crossing. The visual score is
// written for each style: high step and horn snaps in the march, glide step and swung horn hits in the swing, stillness in
// the alma mater, high step and horn flashes in the fight song. The guard stages its silk changes with real exchange counts.
import { cleanUp, show, steps, uncross } from './common.mjs';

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
  // The drumline as a line: tenors centred in the front rank with the snares either side, the basses centred behind them and the
  // cymbals behind the basses.
  const drumRanks = y => [
    { members: ['Snares', 'Tenors'], shape: line(P(41.25, y), P(58.75, y)), assign: 'section-runs', order: 'center-out', sectionOrder: ['Tenors', 'Snares'], name: 'Drums front' },
    { members: 'Bass drums', shape: line(P(46.75, y - 1.5), P(53.25, y - 1.5)), assign: 'by-label', name: 'Basses' },
    { members: 'Cymbals', shape: line(P(46.25, y - 3), P(53.75, y - 3)), name: 'Cymbals' },
  ];
  const drumLayers = (y, half = 7.5) => [
    { members: 'Snares', shape: line(P(50 - half, y), P(50 + half, y)), name: 'Snare line' },
    { members: 'Tenors', shape: line(P(47, y - 1.2), P(53, y - 1.2)), name: 'Tenor line' },
    { members: 'Bass drums', shape: line(P(44, y - 2.4), P(56, y - 2.4)), name: 'Basses' },
    { members: 'Cymbals', shape: line(P(43, y - 3.6), P(57, y - 3.6)), name: 'Cymbals' },
  ];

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
      // The fanfare is played in place; the band steps off on count 8.
      await call('move_schedule', { session, set: 2, members: ['winds', 'battery'], pattern: 'late', counts: 8 });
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
      await notes(3, 'The block splits into two, nine steps each way, and the drumline climbs six yards up into the gap behind the saxophones as they part; the flags form lines on the flanks.');
    }],
    [4, async () => {
      await add({ counts: 16, name: 'Pinwheel' });
      await transform(4, 'winds@side1', 'rotate', { degrees: -40, pivot: 'centroid' });
      await transform(4, 'winds@side2', 'rotate', { degrees: -40, pivot: 'centroid' });
      await transform(4, 'battery', 'translate', { forward: 4, unit: 'yards' });
      await place(4, [guard(line(P(12, 30), P(18, 40), { mirror: true, ranks: 2, rankInterval: 2.2 }), { name: 'Flag lines' })]);
      await notes(4, 'Both blocks pinwheel 40° about their centres the same way, a turning pinwheel rather than a mirror, while the drumline marches up through the gap to the front of them; the flags swing to the front corners.');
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
      await notes(5, 'The drum break: the blocks wheel back square and drive forward while the drumline comes out through the gap to play its break in front of the band.');
    }],
    [6, async () => {
      await add({ arriveAt: { mark: 'Swing' }, name: 'Company front' });
      await place(6, [
        winds(line(P(19.5, 35), P(45, 35), { mirror: true, ranks: 4, rankInterval: '2.4 steps' }), { name: 'Company front' }),
        guard({ type: 'arc', from: P(37, 42), to: P(63, 42), bulge: 1, toward: 'front', ranks: 2, rankInterval: 2.2 }, { name: 'Flag front' }),
      ]);
      const drums5 = (await call('query_positions', { session, set: 5, members: 'battery' })).data.positions;
      await transform(6, 'battery', 'translate', { back: Math.max(...drums5.map(q => q.y)) - 31.25, unit: 'yards' });
      await call('move_schedule', { session, set: 6, members: 'Trombones', pattern: 'late', counts: 3 });
      await face(6, 'all', { face: 'box' });
      await notes(6, 'Swing (152): company front, four ranks deep from the 23 to the 23, every section in its own files, the drumline back from its break into the gap at the centre, flush with the back rank; the flags sweep in from the corners to an arc in front of the centre.');
    }],
    [7, async () => {
      await add({ counts: 16, name: 'Sax break' });
      // All 24 saxophones step out to the 50 as one block, five steps ahead of the front, in front of the drumline in the gap.
      await place(7, [
        { members: ['Alto saxes', 'Tenor saxes'], shape: { type: 'block', center: P(50, 39.6), columns: 8, rows: 3, interval: '2.3 steps' }, assign: 'min-travel', name: 'Sax block' },
        guard(line(P(22, 41), P(36, 44.5), { mirror: true, ranks: 2, rankInterval: 2.2 }), { name: 'Flag lines' }),
      ]);
      await uncross(call, session, 7, ['Alto saxes', 'Tenor saxes']);
      await face(7, ['Alto saxes', 'Tenor saxes'], { toward: 'box' });
      await notes(7, 'Swing, into the sax break: all 24 saxophones leave the centre files of the front and gather as one block at the 50, five steps ahead of the band, in front of the drumline in the gap behind them; the flags part to the front corners to give them the front.');
    }],
    [8, async () => {
      await add({ counts: 16, name: 'Swing curve' });
      // An S-curve across the field: the Side 1 half bows back, the Side 2 half forward, crossing at the 50.
      const wave = (x0, x1, y, amp, extra = {}) => ({ type: 'curve', points: Array.from({ length: 9 }, (_, i) => { const x = x0 + (x1 - x0) * i / 8; return P(x, y - amp * Math.sin(2 * Math.PI * (x - 19.5) / 61)); }), ...extra });
      await place(8, [
        { members: 'winds@side1', shape: wave(19.5, 49.25, 40.5, 3.5, { ranks: 4, rankInterval: '2.4 steps' }), assign: 'section-columns', sectionOrder: COLUMNS, name: 'Curve 1' },
        { members: 'winds@side2', shape: wave(50.75, 80.5, 40.5, 3.5, { ranks: 4, rankInterval: '2.4 steps' }), assign: 'section-columns', sectionOrder: [...COLUMNS].reverse(), name: 'Curve 2' },
        guard(wave(26, 74, 48, 1.5), { name: 'Flag curve' }),
      ]);
      await uncross(call, session, 8, ['Piccolos', 'Clarinets', 'Trumpets', 'Mellophones', 'Trombones', 'Baritones', 'Sousaphones']);
      // The saxophones play their break on the spot, then settle back into the crossing point.
      await call('move_schedule', { session, set: 8, members: ['Alto saxes', 'Tenor saxes'], pattern: 'late', counts: 5 });
      await face(8, 'all', { face: 'box' });
      await notes(8, 'The sax break (m41–44): the saxophones play it on their spot at the 50 while the front behind them swings forward into an S-curve across the field, the Side 1 half bowing back and the Side 2 half forward, crossing at the 50 right where they stand; on count 5 they settle back into the crossing point, low brass at the ends of the curve; the drumline holds behind the centre; the flags echo the curve in front of the band.');
    }],
    [9, async () => {
      await add({ counts: 16, name: 'Shout' });
      await place(9, [
        // A double wedge with the trumpets at both points.
        winds({ type: 'wedge', apex: P(36, 43), pointing: 'front', spread: 120, interval: '2.2 steps', ranks: 4, rankInterval: '2.2 steps', mirror: true }, { name: 'Double wedge' }),
        guard({ type: 'arc', from: P(38, 47), to: P(62, 47), bulge: 1, toward: 'front', ranks: 2, rankInterval: 2.5 }, { name: 'Flag front' }),
      ]);
      await transform(9, 'battery', 'translate', { back: 4, unit: 'yards' });
      await face(9, 'all', { face: 'box' });
      await notes(9, 'The shout chorus (m45–48): the curve snaps into a double wedge, two Vs side by side with the trumpets at both points, aimed at the audience from the 36s; the saxophones close the notch between them at the 50 with the drumline right behind; the flags fill the front between the two points.');
    }],
    [10, async () => {
      await add({ arriveAt: { mark: 'Alma Mater' }, name: 'Dome' });
      await place(10, [
        // The brass on the shoulders and the woodwinds on the crown as separate arcs, so their files do not mix.
        winds({ type: 'arc', center: P(50, 92), radius: 58, startAngle: 241, endAngle: 259.6, ranks: 4, rankInterval: '2.4 steps', mirror: true }, { members: 'brass', sectionOrder: COLUMNS.slice(0, 5), name: 'Dome brass' }),
        winds({ type: 'arc', center: P(50, 92), radius: 58, startAngle: 261.1, endAngle: 278.9, ranks: 4, rankInterval: '2.4 steps' }, { members: ['Clarinets', 'Piccolos', 'Tenor saxes', 'Alto saxes'], sectionOrder: COLUMNS.slice(5), name: 'Dome crown' }),
        guard({ type: 'arc', center: P(50, 70), radius: 24, startAngle: 240, endAngle: 300, ranks: 2, rankInterval: 2.5 }, { name: 'Small dome' }),
      ]);
      await transform(10, 'battery', 'translate', { back: 2, unit: 'yards' });
      // The guard reaches the small dome by count 8 to change silks there: gold flags laid down, white silks picked up.
      await call('move_schedule', { session, set: 10, members: 'Color guard', pattern: 'early', counts: 8 });
      await call('equipment_set', { session, members: 'Color guard', flagColor: 'white', set: 10, at: 11 });
      // Neighbours of two sections sharing a file trade dots rather than walk through each other.
      await uncross(call, session, 10, ['Clarinets', 'Piccolos', 'Tenor saxes', 'Alto saxes']);
      await uncross(call, session, 10, 'brass');
      await face(10, 'all', { face: 'box' });
      await notes(10, 'Alma Mater (76): the double wedge rounds into a four-rank dome, its crown deep at the 50 and its ends seven yards forward of it on the 22s; the drumline drops back behind the crown; the guard reaches a small dome of its own in front by count 8, lays the gold flags at its feet, picks up the white silks pre-set there and kneels.');
    }],
    [11, async () => {
      await add({ arriveAt: { mark: 'Alma Mater', measure: 5 }, name: 'Hymn' });
      await place(11, [
        winds(line(P(23, 34), P(40.1, 34), { mirror: true, ranks: 4, rankInterval: '2.4 steps' }), { members: 'brass', sectionOrder: COLUMNS.slice(0, 5), name: 'Hymn brass' }),
        winds(line(P(41.4, 38.5), P(49.3, 38.5), { mirror: true, ranks: 4, rankInterval: '2.4 steps' }), { members: ['Clarinets', 'Piccolos', 'Tenor saxes', 'Alto saxes'], sectionOrder: COLUMNS.slice(5), name: 'Hymn choir' }),
        ...drumRanks(27),
      ]);
      await uncross(call, session, 11, ['Clarinets', 'Piccolos', 'Tenor saxes', 'Alto saxes']);
      await uncross(call, session, 11, 'brass');
      // The tacet drumline re-forms in turns: front-row snares out to the ends, the inner tenors up, the back-row snares through behind them, then the rest.
      const block = (await call('query_positions', { session, set: 10, members: 'Snares' })).data.positions, spots = (await call('query_positions', { session, set: 11, members: 'Snares' })).data.positions;
      const out = q => Math.abs(q.x - 50), front = Math.max(...block.map(q => q.y)), dots = {};
      for (const side of [-1, 1]) {
        const mine = spots.filter(q => Math.sign(q.x - 50) === side).sort((m, n) => out(n) - out(m));
        const who = block.filter(q => mine.some(r => r.label === q.label)).sort((m, n) => (n.y === front) - (m.y === front) || out(n) - out(m));
        mine.forEach((q, k) => { dots[who[k].label] = P(q.x, q.y); });
      }
      await call('dots_set', { session, set: 11, dots });
      const win = (members, start, end) => call('move_schedule', { session, set: 11, members, pattern: 'window', start, end });
      await win(block.filter(q => q.y === front).map(q => q.label), 0, 8);
      await win(['TD2', 'TD4'], 2, 8);
      await win(block.filter(q => q.y < front).map(q => q.label), 4, 12);
      await win(['TD3', 'BD2', 'BD3', 'BD4', 'BD5'], 8, 16);
      await win(['TD1', 'TD5'], 10, 16);
      await win(['BD1', 'BD6', 'Cymbals'], 12, 16);
      await face(11, 'all', { face: 'box' });
      await notes(11, 'Alma Mater, the verse: one slow move in the first phrase, the dome settling into one long line of four ranks with the woodwinds four and a half yards in front of the brass as a choir; the guard stays kneeling in white in front of them and the drumline re-forms behind it in turns, front row first, snares and tenors in a line with the basses and cymbals behind.');
    }],
    [12, async () => {
      await add({ arriveAt: { mark: 'Fight' }, name: 'Amen' });
      await notes(12, 'Alma Mater, the second phrase and the fermata: the band stands still; the guard rises and lifts the white flags on count 4 and holds them up through the fermata.');
    }],
    [13, async () => {
      await add({ counts: 16, name: 'Fight' });
      // The flags in two ranks five yards in front of each arm of the wedge, near its point.
      const d = [Math.cos(205 * Math.PI / 180), Math.sin(205 * Math.PI / 180)], front = [-d[1], d[0]].map(v => -v);
      const along = r => P(50 + d[0] * r + front[0] * 5, 44.5 + d[1] * r + front[1] * 5);
      await place(13, [
        winds({ type: 'wedge', apex: P(50, 44.5), pointing: 'front', spread: 130, interval: '2.4 steps', ranks: 4, rankInterval: '2.4 steps' }, { name: 'Wedge' }),
        guard(line(along(5), along(17), { mirror: true, ranks: 2, rankInterval: 2 }), { name: 'Flag lines' }),
      ]);
      await transform(13, 'battery', 'translate', { forward: 5, unit: 'yards' });
      await uncross(call, session, 13, 'winds');
      // The guard changes back to gold on the spot (white silks dropped, the gold flags picked up), then runs to its lines.
      await call('move_schedule', { session, set: 13, members: 'Color guard', pattern: 'late', counts: 4 });
      await call('equipment_set', { session, members: 'Color guard', flagColor: 'gold', set: 13, at: 2.5 });
      await face(13, 'all', { face: 'box' });
      await notes(13, 'Fight (160): the hymn line snaps into a true wedge aimed at the box, four ranks deep, its point at the 50 with the saxophones, the low brass at the ends of its arms on the 23s; the drumline drives the wedge from inside its mouth; the guard drops the white silks at the kneeling spots, picks up the gold flags laid there and runs to two short lines that echo the arms in front of them.');
    }],
    [14, async () => {
      await add({ counts: 8, name: 'Drive' });
      await transform(14, ['winds', 'battery', 'Color guard'], 'translate', { forward: 4, unit: 'yards' });
      await notes(14, 'Fight: the whole wedge drives eight steps at the box, the flag lines driving with it.');
    }],
    [15, async () => {
      await add({ arriveAt: { mark: 'Tag' }, name: 'STATE' });
      await place(15, [
        { members: 'winds', shape: { type: 'text', text: 'STATE', center: P(50, 34.5), height: 19, letterSpacing: .2 }, name: 'STATE', assign: 'min-travel' },
        guard(line(P(16, 47.5), P(84, 47.5)), { name: 'Underline' }),
      ]);
      // The drumline keeps its shape and moves straight back to just over two yards behind the letter tops, clearing the middle before the A forms.
      const drums14 = (await call('query_positions', { session, set: 14, members: 'battery' })).data.positions;
      await transform(15, 'battery', 'translate', { back: Math.max(...drums14.map(q => q.y)) - 22.75, unit: 'yards' });
      await call('move_schedule', { session, set: 15, members: 'battery', pattern: 'early', counts: 16 });
      // The sections peel off toward the letters from the ends of the arms to the point, and STATE lands whole on the tag.
      await call('staggered_development', { session, set: 15, members: 'winds', by: 'section', style: 'leave', order: COLUMNS, size: 2 });
      await face(15, 'all', { toward: 'box' });
      await notes(15, 'Fight, to the tag: the sections peel off two at a time, from the ends of the arms to the point, and spell STATE across the field in nineteen-yard letters; the drumline goes first and lands in its line just behind the tops of the letters; the flags run out into one gold line that underlines the word.');
    }],
    [16, async () => {
      await add({ counts: 8, name: 'Tag' });
      // The letters as groups, by the gaps between them, for the horn flash letter by letter.
      const w = (await call('query_positions', { session, set: 15, members: 'winds' })).data.positions.slice().sort((a, b) => a.x - b.x);
      const cuts = w.slice(1).map((q, k) => ({ k: k + 1, gap: q.x - w[k].x })).sort((a, b) => b.gap - a.gap).slice(0, 4).map(c => c.k).sort((a, b) => a - b);
      const letters = [0, ...cuts, w.length].slice(0, -1).map((from, k) => w.slice(from, [...cuts, w.length][k]).map(q => q.label).join(', '));
      await call('groups_set', { session, groups: { 'Letter S': letters[0], 'Letter T': letters[1], 'Letter A': letters[2], 'Letter T2': letters[3], 'Letter E': letters[4] } });
      await notes(16, 'Tag: the word holds; on the last four counts the horns flash up letter by letter, S-T-A-T-E, and the flags rise on the final chord.');
    }],
  ]);
  if (complete) {
    // The visual score, written for each style of music rather than stamped phrase by phrase.
    const notWinds = ['Piccolos', 'Clarinets', 'Trumpets', 'Mellophones', 'Trombones', 'Baritones', 'Sousaphones'];
    const saxes = ['Alto saxes', 'Tenor saxes'], lowBrass = ['Trombones', 'Baritones', 'Sousaphones'], highBrass = ['Trumpets', 'Mellophones'];
    const G = 'Color guard';
    const score = [
      // Fanfare (112): played in place, horns up; step off on 8.
      [2, 'winds', 'horns-up', 0, 1, { angle: 40 }], [2, 'winds', 'horns-level', 7, 8], [2, 'winds', 'note', 8, 16, { text: 'step off on 8: high step, horns level' }],
      [2, 'battery', 'note', 0, 1, { text: 'sticks snap up to the fanfare chord' }],
      [2, G, 'flag-up', 0, 2], [2, G, 'toss', 3, 6.5, { toss: 'single' }], [2, G, 'spin', 8, 12], [2, G, 'flag-up', 14, 16],
      // March (144, 2/4): high step; bells lead the split, horn snaps on the stingers.
      [3, 'winds', 'note', 0, 16, { text: 'high step at 144, horns carried level' }],
      [3, 'winds@side1', 'horn-swing', 0, 1, { toward: 'side 1' }], [3, 'winds@side2', 'horn-swing', 0, 1, { toward: 'side 2' }], [3, 'winds', 'horn-swing', 7, 8, { toward: 'box' }],
      [3, highBrass, 'horns-up', 11, 11.5, { angle: 20 }], [3, highBrass, 'horns-level', 12, 12.5], [3, 'winds', 'horns-up', 15, 15.5, { angle: 30 }],
      [3, 'battery', 'note', 6, 16, { text: 'climbing into the gap: stick clicks on the and of 2' }],
      [3, G, 'note', 0, 8, { text: 'drill-down: flag swings on 1 of each bar' }], [3, G, 'toss', 8, 11.5, { toss: 'single' }], [3, G, 'flag-up', 15, 16],
      [4, 'winds', 'horns-level', 0, 1], [4, 'winds', 'note', 0, 16, { text: 'high step through the wheel' }],
      [4, lowBrass, 'horns-up', 3, 3.5, { angle: 20 }], [4, lowBrass, 'horns-level', 4, 4.5], [4, highBrass, 'horns-up', 7, 7.5, { angle: 20 }], [4, highBrass, 'horns-level', 8, 8.5],
      [4, 'winds', 'horns-up', 15, 15.5, { angle: 30 }],
      [4, 'battery', 'note', 0, 16, { text: 'marching up through the gap: back-sticking on the and of 1' }],
      [4, G, 'spin', 0, 4], [4, G, 'toss', 8, 13.5, { toss: 'double' }], [4, G, 'flag-up', 14, 16],
      // The drum break: horns at parade rest, eyes on the drumline.
      [5, 'winds', 'horns-level', 0, 1], [5, 'winds', 'note', 0, 8, { text: 'high step, driving forward' }],
      [5, 'winds', 'horns-down', 8, 9, { angle: 45 }], [5, 'winds', 'note', 8, 15, { text: 'horns at parade rest through the break, heads to the drumline' }], [5, 'winds', 'horns-up', 15, 16, { angle: 30 }],
      [5, 'Snares', 'note', 9, 12, { text: 'stick flips on 9 and 11' }], [5, 'Bass drums', 'turn', 12, 14], [5, 'Cymbals', 'note', 15, 16, { text: 'plates flashed overhead' }],
      [5, G, 'note', 8, 15, { text: 'flags lowered across the body for the break' }], [5, G, 'flag-up', 15, 16],
      [6, 'winds', 'horns-level', 0, 1], [6, 'winds', 'note', 0, 12, { text: 'high step into the company front' }],
      [6, 'winds', 'horns-up', 12, 16, { angle: 35, spread: 2, order: 'center-out' }],
      [6, G, 'note', 0, 8, { text: 'flags sweep in low from the corners' }], [6, G, 'toss', 12, 15.5, { toss: 'single' }],
      // Swing (152): glide step, bells swung only on the swung hits.
      [7, 'winds', 'horns-level', 0, 1], [7, 'winds', 'note', 0, 16, { text: 'glide step (roll step) in swing time' }],
      [7, [...highBrass, 'Trombones'], 'horn-swing', 3.5, 4, { toward: 'side 1' }], [7, [...highBrass, 'Trombones'], 'horn-swing', 7.5, 8, { toward: 'box' }],
      [7, ['Baritones', 'Sousaphones'], 'horn-swing', 11.5, 12, { toward: 'side 2' }], [7, ['Baritones', 'Sousaphones'], 'horn-swing', 13.5, 14, { toward: 'box' }],
      [7, saxes, 'horns-up', 14, 16, { angle: 30 }],
      [7, G, 'note', 0, 8, { text: 'slow figure-eights in swing time' }], [7, G, 'spin', 8, 12], [7, G, 'toss', 12, 15.5, { toss: 'single' }],
      // The sax break, played on the spot.
      [8, saxes, 'lean-back', 0, 2], [8, saxes, 'horn-swing', 2, 3, { toward: 'side 1' }], [8, saxes, 'horn-swing', 4, 5, { toward: 'side 2' }],
      [8, saxes, 'horns-up', 5.5, 6, { angle: 45 }], [8, saxes, 'note', 6, 16, { text: 'slide into the crossing point, swaying with the backbeat' }], [8, saxes, 'horns-level', 8, 9],
      [8, notWinds, 'horns-down', 0, 1, { angle: 30 }], [8, notWinds, 'note', 0, 14, { text: 'glide into the curve, horns down, heads to the saxophones' }], [8, notWinds, 'horns-up', 14, 16, { angle: 30 }],
      [8, 'battery', 'note', 0, 16, { text: 'rim clicks and ride pattern under the break' }],
      [8, G, 'note', 0, 12, { text: 'flags low, slow swings toward the saxophones' }], [8, G, 'flag-up', 14, 16],
      // The shout: horn flashes and lean-backs on the hits.
      [9, 'winds', 'note', 0, 16, { text: 'glide step; horn flashes on the shout hits' }],
      [9, 'winds', 'horns-up', 0, 0.5, { angle: 45 }], [9, 'winds', 'lean-back', 0, 1],
      [9, 'Trumpets', 'horn-swing', 3.5, 4, { toward: 'side 1' }], [9, 'Trumpets', 'horn-swing', 4, 4.5, { toward: 'box' }],
      [9, 'Trombones', 'horn-swing', 7.5, 8, { toward: 'side 2' }], [9, 'Trombones', 'horn-swing', 8, 8.5, { toward: 'box' }],
      [9, 'winds', 'horns-up', 12, 12.5, { angle: 50 }], [9, 'winds', 'lean-back', 12, 13],
      [9, 'battery', 'note', 12, 13, { text: 'stick flash overhead with the band' }],
      [9, G, 'toss', 0, 5.5, { toss: 'double' }], [9, G, 'spin', 8, 12], [9, G, 'flag-up', 12, 16],
      [10, 'winds', 'horns-level', 0, 1], [10, 'winds', 'note', 0, 12, { text: 'glide step into the dome' }],
      [10, 'winds', 'horns-up', 11.5, 12, { angle: 35 }], [10, 'winds', 'horns-level', 15, 16],
      [10, G, 'drop', 8, 9], [10, G, 'note', 9, 11, { text: 'pick up the white silks pre-set on the small dome' }], [10, G, 'kneel', 12, 16],
      // Alma Mater (76): stillness.
      [11, 'winds', 'horns-up', 0, 4, { angle: 15 }], [11, 'winds', 'note', 0, 16, { text: 'slow glide; horns held at 15°, no other horn or body work through the alma mater' }],
      [11, 'battery', 'note', 0, 16, { text: 'tacet, sticks at rest' }], [11, G, 'note', 0, 16, { text: 'kneeling, white silks furled across the body' }],
      [12, 'winds', 'note', 0, 16, { text: 'standing still through the fermata' }],
      [12, G, 'note', 0, 4, { text: 'rise slowly' }], [12, G, 'flag-up', 4, 8],
      // Fight (160): the silk exchange on the spot, then high step and horn flashes.
      [13, G, 'drop', 0, 1], [13, G, 'note', 1, 3, { text: 'pick up the gold flags laid at the kneeling spots' }], [13, G, 'flag-up', 14, 16],
      [13, 'winds', 'horns-up', 0, 0.5, { angle: 30 }], [13, 'winds', 'note', 0, 16, { text: 'high step at 160, horns at 30°' }],
      [13, 'Trumpets', 'horn-swing', 7.5, 8, { toward: 'side 1' }], [13, 'Trumpets', 'horn-swing', 8, 8.5, { toward: 'box' }], [13, 'winds', 'horns-up', 15, 15.5, { angle: 45 }],
      [13, 'battery', 'note', 0, 1, { text: 'stick flash on the downbeat' }],
      [14, lowBrass, 'horn-swing', 3.5, 4, { toward: 'side 1' }], [14, lowBrass, 'horn-swing', 4, 4.5, { toward: 'box' }], [14, 'winds', 'lean-back', 6, 7],
      [14, G, 'spin', 0, 4], [14, G, 'flag-up', 6, 8],
      [15, 'winds', 'horns-level', 0, 1], [15, 'winds', 'note', 0, 34, { text: 'high step; the sections peel off to their letters' }],
      [15, 'winds', 'horns-up', 32, 36, { angle: 30, spread: 3, order: 'side1-to-side2' }],
      [15, 'battery', 'note', 0, 36, { text: 'driving the peel-off; stick flash on 36' }],
      [15, G, 'spin', 8, 12], [15, G, 'toss', 16, 19.5, { toss: 'single' }], [15, G, 'flag-up', 36, 40],
      // The tag: a horn flash letter by letter, S-T-A-T-E.
      [16, 'Letter S', 'horns-up', 4, 4.5, { angle: 45 }], [16, 'Letter T', 'horns-up', 4.5, 5, { angle: 45 }], [16, 'Letter A', 'horns-up', 5, 5.5, { angle: 45 }],
      [16, 'Letter T2', 'horns-up', 5.5, 6, { angle: 45 }], [16, 'Letter E', 'horns-up', 6, 6.5, { angle: 45 }],
      [16, G, 'toss', 0, 5.5, { toss: 'double' }], [16, G, 'flag-up', 6, 8], [16, 'battery', 'note', 7, 8, { text: 'sticks flashed overhead on the cutoff' }],
    ];
    for (const [set, members, cue, start, end, args = {}] of score) await call('visual_cue', { session, set, members, cue, start, end, ...args });
    await cleanUp(call, session);
  }
  return { session, review: { sets: [1, 3, 4, 6, 7, 8, 9, 10, 13, 15], moves: [5, 15] } };
}, { profile: 'college-band', features: [{ sets: [7, 8], members: ['Alto saxes', 'Tenor saxes'] }], exceptions: [
  { rule: 'section-static', sets: [14], performers: ['PC1', 'CL1', 'TS1'], reason: 'A traditional show band keeps its woodwinds in the centre files of every form, so from the swing through the fight song the forms change around them (curve, double wedge, dome, hymn line, wedge, letters) while they hold the middle; they step out as a choir for the hymn verse and feature in the sax break.' },
] });
