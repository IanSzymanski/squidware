// "Gridiron Classic": a 220-member college show band in the traditional style: fanfare, a march with a drum break, a swing
// feature with a sax soli and a shout chorus, the alma mater, and a fight song that spells STATE. Dots only: the winds keep
// one organisation throughout, mirrored columns from the sidelines in (sousaphones outside, the saxophones at the centre), so
// blocks, fronts and wedges change shape without sections crossing. Each set note names the moment in the music it serves.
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
        winds({ type: 'block', center: P(40.6, 26), columns: 12, rows: 7, interval: '2.5 steps', rankInterval: '2.25 steps', mirror: true }, { name: 'Block band' }),
        drumBlock(50, 17.5),
        guard({ type: 'block', center: P(21, 26), columns: 4, rows: 3, interval: 2.2, mirror: true }, { name: 'Flags' }),
      ]);
      await face(1, 'all', { face: 'box' });
      await notes(1, 'Music: the opening chord of the fanfare at 112, full band fortissimo, played in place. Drill: one block band across the 50, two mirrored blocks of twelve files by seven ranks, sousaphones on the outside files, brass then woodwinds toward the centre and the saxophones in the middle; the drumline in a block right behind; two blocks of flags framing it on the 21s.');
    }],
    [2, async () => {
      await add({ arriveAt: { mark: 'March' }, name: 'Step off' });
      await transform(2, ['winds', 'battery'], 'translate', { forward: 6 });
      // The fanfare is played in place; the band steps off on count 8.
      await call('move_schedule', { session, set: 2, members: ['winds', 'battery'], pattern: 'late', counts: 8 });
      await transform(2, 'Color guard@side1', 'rotate', { degrees: 45, pivot: P(21, 26) });
      await transform(2, 'Color guard@side2', 'rotate', { degrees: -45, pivot: P(79, 26) });
      await notes(2, 'Music: the fanfare (m1–4): two bars of brass calls played in place, then two bars of drum roll that launch the march; the set lands on its first downbeat (m5, 2/4 at 144). Drill: the band and the drumline play the first eight counts in place, then march six steps straight toward the audience in the last eight; the two flag blocks turn 45° on the spot, Side 1 and Side 2 in opposite directions.');
    }],
    [3, async () => {
      await add({ counts: 16, name: 'Split' });
      await transform(3, 'winds@side1', 'translate', { side1: 9 });
      await transform(3, 'winds@side2', 'translate', { side2: 9 });
      await transform(3, 'battery', 'translate', { forward: 6, unit: 'yards' });
      await call('move_schedule', { session, set: 3, members: 'winds', pattern: 'early', counts: 4 });
      await call('move_schedule', { session, set: 3, members: 'battery', pattern: 'late', counts: 6 });
      await place(3, [guard(line(P(14, 22), P(14, 36), { mirror: true, ranks: 2, rankInterval: 2.2 }), { name: 'Flag lines' })]);
      await notes(3, 'Music: the march, first strain (m5–12): the melody in the trumpets over the low brass, a passing phrase. Drill: the block splits down the 50 into two blocks, each sliding nine steps out toward its own sideline in the first twelve counts and holding four; the drumline waits six counts, then climbs six yards forward into the gap between them; the flags run out to front-to-back lines on the flanks.');
    }],
    [4, async () => {
      await add({ counts: 16, name: 'Pinwheel' });
      await transform(4, 'winds@side1', 'rotate', { degrees: -40, pivot: 'centroid' });
      await transform(4, 'winds@side2', 'rotate', { degrees: -40, pivot: 'centroid' });
      await transform(4, 'battery', 'translate', { forward: 4, unit: 'yards' });
      await place(4, [guard(line(P(12, 30), P(18, 40), { mirror: true, ranks: 2, rankInterval: 2.2 }), { name: 'Flag lines' })]);
      await notes(4, 'Music: the march, second strain (m13–20): the tune again with the low brass on the melody under a trumpet countermelody, building toward the break. Drill: both blocks turn 40° about their centres the same way, a pinwheel rather than a mirror, while the drumline marches four yards up through the gap between them; the flag lines swing out toward the front corners.');
    }],
    [5, async () => {
      await add({ counts: 16, name: 'Unwind' });
      await transform(5, 'winds@side1', 'combined', { ops: [{ op: 'rotate', degrees: 40, pivot: 'centroid' }, { op: 'translate', forward: 3 }] });
      await transform(5, 'winds@side2', 'combined', { ops: [{ op: 'rotate', degrees: 40, pivot: 'centroid' }, { op: 'translate', forward: 3 }] });
      await transform(5, 'battery', 'translate', { forward: 7, unit: 'yards' });
      await call('move_schedule', { session, set: 5, members: 'battery', pattern: 'early', counts: 2 });
      await place(5, [guard(line(P(20, 39), P(30, 46), { mirror: true, ranks: 2, rankInterval: 2.2 }), { name: 'Flag lines' })]);
      await call('feature_stage', { session, set: 5, members: 'battery' });
      await notes(5, 'Music: the drum break (m21–28): four bars of the full band, then the band drops out and the drumline plays four bars alone (m25–28); the band comes back in on m29. Drill: the blocks turn back square and step forward three steps while the drumline comes out through the gap, seven yards in fourteen counts, and plants in front of the band for the last bar of its break; the flag lines move in to frame the front corners.');
    }],
    [6, async () => {
      await add({ arriveAt: { mark: 'Swing' }, name: 'Company front' });
      await place(6, [
        winds(line(P(19, 35), P(44.5, 35), { mirror: true, ranks: 4, rankInterval: '2.4 steps' }), { name: 'Company front' }),
        guard({ type: 'arc', from: P(37, 42), to: P(63, 42), bulge: 1, toward: 'front', ranks: 2, rankInterval: 2.2 }, { name: 'Flag front' }),
      ]);
      const drums5 = (await call('query_positions', { session, set: 5, members: 'battery' })).data.positions;
      await transform(6, 'battery', 'translate', { back: Math.max(...drums5.map(q => q.y)) - 31.25, unit: 'yards' });
      await call('move_schedule', { session, set: 6, members: 'Trombones', pattern: 'late', counts: 3 });
      await face(6, 'all', { face: 'box' });
      await notes(6, 'Music: the last strain of the march, the grandioso (m29–36): the trio tune at fortissimo, the climax of the march; the set lands on the opening hit of the swing (m37, 4/4 at 152). Drill: company front: the two blocks spread into one front four ranks deep across the field, every section in its own files, with an eleven-yard gap at the centre; the drumline comes back from its break into that gap, level with the back ranks; the flags sweep in from the corners to an arc in front of the centre.');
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
      await notes(7, 'Music: the swing tune, first chorus (m37–40): the brass on the melody with saxophone riffs underneath, setting up the sax soli. Drill: the front holds while all 24 saxophones leave its centre files and gather into one block at the 50, five steps ahead of the front rank, the drumline in the gap behind them; the flags part to the front corners to clear the front for them.');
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
      await notes(8, 'Music: the sax soli (m41–44): the saxophones alone over the drumline, the brass tacet; a feature. Drill: the saxophones hold their block for the first five counts, then slide back into the band; behind them the front swings forward into an S-curve across the field, the Side 1 half bowing back and the Side 2 half forward, crossing at the 50 right where the saxophones land; low brass at the ends of the curve; the drumline holds behind the centre; the flags echo the curve in front.');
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
      await notes(9, 'Music: the shout chorus (m45–48): the full band fortissimo on the brass hits, the climax of the swing. Drill: the curve breaks into a double wedge, two Vs side by side aimed at the audience with the trumpets at both points; the saxophones close the notch between them at the 50 with the drumline four yards behind them; the flags line the front between the two points.');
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
      // Neighbours of two sections sharing a file trade dots rather than walk through each other.
      await uncross(call, session, 10, ['Clarinets', 'Piccolos', 'Tenor saxes', 'Alto saxes']);
      await uncross(call, session, 10, 'brass');
      await face(10, 'all', { face: 'box' });
      await notes(10, 'Music: the last four bars of the swing (m49–52) wind down out of the shout; the set lands on the first chord of the alma mater (m53, 76). Drill: the double wedge rounds into a four-rank dome, the brass on its shoulders and the woodwinds on its crown, the crown deep at the 50 and the ends seven yards forward of it; the drumline drops two yards back behind the crown; the flags form a small dome of their own in front of it.');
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
      await notes(11, 'Music: the alma mater, first phrase (m53–56): the hymn at 76, the woodwinds alone at piano, the drumline tacet. Drill: one slow move: the dome settles into one long line of four ranks, the woodwinds four and a half yards in front of the brass as a choir; the drumline re-forms behind the line in turns, the front-row snares out to the ends first, then the inner tenors, the back row through behind them, the basses and cymbals last; the flags hold their small dome.');
    }],
    [12, async () => {
      await add({ arriveAt: { mark: 'Fight' }, name: 'Amen' });
      await notes(12, 'Music: the alma mater, second phrase (m57–60): the full band joins and swells to the climax, the last chord held under a fermata. Drill: the whole field holds still through the phrase and the fermata: the hymn line with the woodwind choir in front, the drumline behind and the flags in their small dome.');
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
      await face(13, 'all', { face: 'box' });
      await notes(13, 'Music: the fight song intro (m61–64): attacca at 160, the drumline cadence under brass stabs, fortissimo. Drill: the hymn line folds into a true wedge aimed at the audience, four ranks deep, its point at the 50 with the saxophones and the low brass at the ends of its arms; the drumline moves five yards up inside its mouth; the flags run to two short lines in front of the arms near the point.');
    }],
    [14, async () => {
      await add({ counts: 8, name: 'Drive' });
      await transform(14, ['winds', 'battery', 'Color guard'], 'translate', { forward: 4, unit: 'yards' });
      await notes(14, 'Music: a two-bar drum fill under brass hits (m65–66), the push into the melody. Drill: the whole wedge, drumline and flags drive four yards straight at the audience in eight counts.');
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
      await notes(15, 'Music: the fight song (m67–76): the melody at fortissimo over a driving drumline, ten bars building to the tag. Drill: the drumline goes first, straight back to just behind where the tops of the letters will be, and lands sixteen counts early; the sections peel off two at a time, from the ends of the arms to the point, and spell STATE across the field in nineteen-yard letters, the word landing whole on the tag; the flags run out into one line that underlines it.');
    }],
    [16, async () => {
      await add({ counts: 8, name: 'Tag' });
      await notes(16, 'Music: the tag (m77–78): the final chord, held to the cutoff. Drill: STATE holds to the end.');
    }],
  ]);
  if (complete) await cleanUp(call, session);
  return { session, review: { sets: [1, 3, 4, 6, 7, 8, 9, 10, 13, 15], moves: [5, 15] } };
}, { profile: 'college-band', features: [{ sets: [7, 8], members: ['Alto saxes', 'Tenor saxes'] }], exceptions: [
  { rule: 'section-static', sets: [14], performers: ['PC1', 'CL1', 'TS1'], reason: 'A traditional show band keeps its woodwinds in the centre files of every form, so from the swing through the fight song the forms change around them (curve, double wedge, dome, hymn line, wedge, letters) while they hold the middle; they step out as a choir for the hymn verse and feature in the sax break.' },
] });
