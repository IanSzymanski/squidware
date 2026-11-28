// "Gridiron Classic": a 220-member college show band in the traditional high-step style: fanfare, march, swing feature, alma mater, fight-song closer.
import { show } from './common.mjs';

const WINDS = 'winds';
await show('gridiron-classic', async call => {
  const { data: p } = await call('project_create', { title: 'Gridiron Classic', ensemble: 'College marching band · 220', preset: 'college-band-220' });
  const session = p.session;
  const place = (set, placements) => call('form_place', { session, set, placements });
  const add = args => call('set_add', { session, ...args });
  const notes = (set, text) => call('set_update', { session, set, notes: text });
  const transform = (set, members, op, args) => call('move_transform', { session, set, members, op, ...args });
  await call('timing_import', { session, source: { kind: 'sections', sections: [
    { label: 'Fanfare', measures: 4, meter: '4/4', tempo: 112 },
    { label: 'March', measures: 32, meter: '2/4', tempo: 144 },
    { label: 'Swing', measures: 16, meter: '4/4', tempo: 152 },
    { label: 'Alma Mater', measures: 8, tempo: 76, fermata: 3 },
    { label: 'Fight', measures: 16, tempo: 160 },
    { label: 'Tag', measures: 2, tempo: 160 },
  ] } });
  await call('rules_set', { session, defaults: { minimumSpacing: 1, maximumStride: '5 to 5' }, sections: [{ section: 'Color guard', minimumSpacing: 1.25, maximumStride: 1.6 }] });
  const LAYERS = ['Trumpets', 'Mellophones', 'Trombones', 'Baritones', 'Alto saxes', 'Tenor saxes', 'Clarinets', 'Piccolos', 'Sousaphones'];

  await place(1, [
    { members: WINDS, shape: { type: 'block', center: '50, 4 behind FH', columns: 21, interval: '3 steps', rankInterval: '3 steps' }, assign: 'section-layers', sectionOrder: LAYERS, name: 'Block band' },
    { members: 'battery', shape: { type: 'block', center: '50, on BH', columns: 7, interval: '2 steps' }, assign: 'section-layers', sectionOrder: ['Snares', 'Tenors', 'Bass drums', 'Cymbals'], name: 'Drumline' },
    { members: 'Color guard', shape: { type: 'line', from: 'S1 on the 30, 17 in front of FH', to: 'S2 on the 30, 17 in front of FH' }, name: 'Guard front' },
  ]);
  await notes(1, 'Fanfare: block band at the 50, trumpets in the front rank and sousaphones in the back; drumline block behind; guard across the front.');

  await add({ arriveAt: { mark: 'March' }, name: 'Step off' });
  await transform(2, [WINDS, 'battery'], 'translate', { back: 4 });
  await notes(2, 'Step off in high step: everyone backfields four steps on the last fanfare bar.');

  await add({ counts: 16, name: 'Split' });
  await transform(3, `${WINDS}@side1`, 'translate', { side1: 8 });
  await transform(3, `${WINDS}@side2`, 'translate', { side2: 8 });
  await notes(3, 'm5 of the march: the block splits down the 50 into two blocks sliding eight steps apart.');

  await add({ counts: 16, name: 'Pinwheel' });
  await transform(4, `${WINDS}@side1`, 'rotate', { pivot: 'S1 2 outside 40, 4 behind FH', degrees: -20 });
  await transform(4, `${WINDS}@side2`, 'rotate', { pivot: 'S2 2 outside 40, 4 behind FH', degrees: 20 });
  await notes(4, 'm13: the two blocks pinwheel 20° about their inside front corners (the outside files take big steps, the inside files nearly mark time).');

  await add({ counts: 16, name: 'Company front' });
  await place(5, [
    { members: WINDS, shape: { type: 'line', from: 'S1 on the 15, 4 behind FH', to: 'S2 on the 15, 4 behind FH', ranks: 3, rankInterval: '2 steps', stagger: true }, name: 'Front' },
    { members: 'battery', shape: { type: 'line', from: 'S1 on the 40, 4 in front of BH', to: 'S2 on the 40, 4 in front of BH', ranks: 2, rankInterval: '2 steps' }, name: 'Drums' },
  ]);
  await notes(5, 'm21: the blocks unfold into a three-rank company front goal line to goal line style (15 to 15).');

  await add({ counts: 16, name: 'Push' });
  await transform(6, WINDS, 'translate', { forward: 6 });
  await call('move_schedule', { session, set: 6, members: WINDS, pattern: 'ripple', spread: 6, order: 'from-center' });
  await notes(6, 'm29: the front pushes forward six steps, rippling out from the 50.');

  await add({ counts: 16, name: 'Swing wedge' });
  await place(7, [{ members: 'Color guard', shape: { type: 'line', from: { x: 9, y: 44 }, to: { x: 25, y: 44 }, mirror: true }, name: 'Guard sides' }, { members: WINDS, shape: { type: 'union', parts: [{ type: 'wedge', apex: '50, 4 in front of FH', pointing: 'front', spread: 140, interval: '2 steps' }, { type: 'wedge', apex: '50, on FH', pointing: 'front', spread: 140, interval: '2 steps' }, { type: 'wedge', apex: '50, 2 behind FH', pointing: 'front', spread: 140, interval: '2 steps' }], counts: [61, 57, 50] }, name: 'Swing wedge' }]);
  await notes(7, 'Swing (152), m5: a triple wedge points at the press box.');

  await add({ counts: 16, name: 'Shuffle' });
  await transform(8, WINDS, 'expand', { pivot: '50, 4 in front of FH', factor: 1.12 });
  await notes(8, 'The wedge opens out, growing 12% from its point.');

  await add({ counts: 32, name: 'Shout' });
  await place(9, [{ members: WINDS, shape: { type: 'block', center: '50, 4 behind FH', columns: 22, interval: '3 steps', rankInterval: '2.5 steps', stagger: true }, name: 'Shout block' }]);
  await notes(9, 'The shout chorus: a staggered block with trumpets in front.');

  await add({ counts: 16, name: 'Concert arc' });
  await place(10, [
    { members: WINDS, shape: { type: 'arc', from: 'S1 on the 22, 6 behind FH', to: 'S2 on the 22, 6 behind FH', bulge: '12 steps', toward: 'front', ranks: 4, rankInterval: '2 steps' }, name: 'Concert arc' },
    { members: 'battery', shape: { type: 'arc', center: '50, 4 in front of BH', radius: '10 steps', startAngle: 205, endAngle: 335, ranks: 2, rankInterval: '2 steps' }, name: 'Drum arc' },
    { members: 'Color guard', shape: { type: 'line', from: { x: 2, y: 40 }, to: { x: 16, y: 47 }, mirror: true }, name: 'Guard corners' },
  ]);
  await notes(10, 'Alma Mater (76), m5: the concert arc faces the stands in four ranks; drums arc behind; guard to the front corners.');

  await add({ counts: 16, name: 'Alma Mater hold' });
  await transform(11, WINDS, 'translate', { forward: 2 });
  await notes(11, 'The arc leans in two steps over the last phrase and holds through the fermata.');

  await add({ counts: 16, name: 'Block again' });
  await place(12, [{ members: WINDS, shape: { type: 'block', center: '50, 4 behind FH', columns: 21, interval: '3 steps', rankInterval: '3 steps' }, name: 'Fight block' }]);
  await notes(12, 'Fight (160), m5: back to block band for the fight song.');

  await add({ counts: 32, name: 'Target' });
  await place(13, [{ members: WINDS, shape: { type: 'union', parts: [{ type: 'circle', center: '50, on FH', radius: 14 }, { type: 'circle', center: '50, on FH', radius: 11.5 }, { type: 'circle', center: '50, on FH', radius: 9 }], counts: [68, 56, 44] }, name: 'Target' }, { members: 'battery', shape: { type: 'arc', center: '50, 10 behind BH', radius: '10 steps', startAngle: 205, endAngle: 335, ranks: 2, rankInterval: '2 steps' }, name: 'Drum arc' }]);
  await notes(13, 'm9 of the fight song: the target, three concentric rings centred on the 50 at the front hash; drums arc behind.');

  await add({ counts: 16, name: 'Final front' });
  await place(14, [
    { members: WINDS, shape: { type: 'line', from: 'S1 on the 18, 2 in front of FH', to: 'S2 on the 18, 2 in front of FH', ranks: 4, rankInterval: '2 steps', stagger: true }, name: 'Final front' },
  ]);
  await notes(14, 'Final chorus: four-rank company front from the 18 to the 18 at the front hash; guard flags at the front corners.');

  await add({ counts: 8, name: 'Tag' });
  await transform(15, WINDS, 'translate', { forward: 4 });
  await notes(15, 'Tag: four steps forward on the button.');
  return { session, review: { sets: [1, 5, 7, 10, 13, 14], moves: [4] } };
}, { profile: 'college-band' });
