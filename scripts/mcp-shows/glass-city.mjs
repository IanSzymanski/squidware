// "Glass City": a 72-member high school band on a high school field: opener, ballad with fermatas, closer with an accelerando.
import { show } from './common.mjs';

const WINDS = 'winds';
await show('glass-city', async call => {
  const { data: p } = await call('project_create', { title: 'Glass City', ensemble: 'High school band · 72', preset: 'high-school-band-72' });
  const session = p.session;
  const place = (set, placements, extra = {}) => call('form_place', { session, set, placements, ...extra });
  const add = args => call('set_add', { session, ...args });
  const notes = (set, text) => call('set_update', { session, set, notes: text });
  const transform = (set, members, op, args) => call('move_transform', { session, set, members, op, ...args });
  await call('timing_import', { session, source: { kind: 'sections', sections: [
    { label: 'I. Skyline', movement: 'I. Skyline', measures: 4, meter: '4/4', tempo: 96 },
    { label: 'A', measures: 16, tempo: 168 },
    { label: 'B', measures: 8, tempo: 168 },
    { mark: false, measures: 2, tempo: 168, endTempo: 120, fermata: 2 },
    { label: 'II. Reflection', movement: 'II. Reflection', measures: 16, tempo: 66 },
    { mark: false, measures: 2, tempo: 66, endTempo: 56, fermata: 3 },
    { label: 'III. Rush Hour', movement: 'III. Rush Hour', measures: 16, tempo: 176 },
    { label: 'Accel', measures: 4, tempo: 176, endTempo: 192 },
    { label: 'Final', measures: 4, tempo: 192 },
  ] } });
  await call('cast_roles', { session, roles: { FL1: 'soloist', CL1: 'soloist' } });
  await call('rules_set', { session, defaults: { minimumSpacing: 1, maximumStride: '5 to 5' } });

  // ===== I. Skyline =====
  await place(1, [
    { members: WINDS, shape: { type: 'union', parts: [
      { type: 'line', from: { x: 33, y: 33 }, to: { x: 33, y: 24 } }, { type: 'line', from: { x: 38.5, y: 33 }, to: { x: 38.5, y: 18 } }, { type: 'line', from: { x: 44, y: 33 }, to: { x: 44, y: 21 } },
    ], counts: [8, 10, 8], mirror: true }, assign: 'section-columns', sectionOrder: ['Sousaphones', 'Baritones', 'Trombones', 'Mellophones', 'Trumpets', 'Tenor saxes', 'Alto saxes', 'Clarinets', 'Flutes'], name: 'Towers' },
    { members: 'battery', shape: { type: 'arc', center: { x: 50, y: 22 }, radius: 3.5, startAngle: 200, endAngle: 340 }, name: 'Battery' },
    { members: 'Color guard', shape: { type: 'line', from: { x: 41, y: 41 }, to: { x: 59, y: 41 } }, name: 'Guard line' },
  ]);
  await notes(1, 'Skyline: six towers of winds (mirrored, tallest in the middle of each side), battery in the street behind, guard at the front edge. Lights come up on the downbeat.');

  await add({ arriveAt: { mark: 'A' }, name: 'Lights on' });
  await transform(2, `${WINDS}@side1`, 'rotate', { pivot: { x: 38.5, y: 33 }, degrees: -12 });
  await transform(2, `${WINDS}@side2`, 'rotate', { pivot: { x: 61.5, y: 33 }, degrees: 12 });
  await notes(2, 'm5 (A, 168): the towers lean outward, gate-turning about their bases.');

  await add({ counts: 16, name: 'Windows' });
  await place(3, [
    { members: WINDS, shape: { type: 'box', center: { x: 38.5, y: 26 }, width: '14 steps', depth: '14 steps', mirror: true }, name: 'Windows' },
    { members: 'battery', shape: { type: 'block', center: { x: 50, y: 24 }, columns: 4, interval: '2 steps' }, name: 'Battery' },
  ]);
  await notes(3, 'm9: two glass panes: hollow squares mirrored across the 50, battery between them.');

  await add({ counts: 16, name: 'Turn' });
  await transform(4, `${WINDS}@side1`, 'rotate', { pivot: { x: 38.5, y: 26 }, degrees: 45 });
  await transform(4, `${WINDS}@side2`, 'rotate', { pivot: { x: 61.5, y: 26 }, degrees: -45 });
  await place(4, [{ members: 'battery', shape: { type: 'line', center: { x: 50, y: 16 }, angle: 0, interval: '2.5 steps' }, name: 'Battery line' }]);
  await notes(4, 'm13: the panes pinwheel 45° in opposite directions into diamonds.');

  await add({ counts: 16, name: 'Grid' });
  await place(5, [{ members: WINDS, shape: { type: 'block', center: { x: 50, y: 27 }, columns: 13, interval: '3 steps', rankInterval: '3 steps', stagger: true }, name: 'Grid' }]);
  await call('move_schedule', { session, set: 5, members: WINDS, pattern: 'ripple', spread: 4, order: 'from-center' });
  await notes(5, 'm17: the diamonds dissolve into a staggered window grid, rippling outward from the centre.');

  await add({ arriveAt: { mark: 'B' }, name: 'Spire' });
  await place(6, [
    { members: WINDS, shape: { type: 'union', parts: [{ type: 'wedge', apex: { x: 50, y: 40 }, pointing: 'front', spread: 100, interval: '2 steps' }, { type: 'wedge', apex: { x: 50, y: 37.5 }, pointing: 'front', spread: 100, interval: '2 steps' }], counts: [27, 25] }, name: 'Spire' },
    { members: 'battery', shape: { type: 'arc', center: { x: 50, y: 27 }, radius: 3.5, startAngle: 200, endAngle: 340 }, name: 'Battery' },
    { members: 'Color guard', shape: { type: 'line', from: { x: 21, y: 44 }, to: { x: 29, y: 40 }, mirror: true }, name: 'Guard wings' },
  ]);
  await notes(6, 'm21 B (hit): the spire. A double wedge drives at the audience with the point between the hashes and the front edge; battery inside it.');

  await add({ counts: 16, name: 'Beams' });
  await transform(7, `${WINDS}@side1`, 'rotate', { pivot: { x: 50, y: 40 }, degrees: -18 });
  await transform(7, `${WINDS}@side2`, 'rotate', { pivot: { x: 50, y: 40 }, degrees: 18 });
  await notes(7, 'm25: the spire opens like searchlights: each arm gate-turns 18° outward about the point.');

  await add({ counts: 24, name: 'Hold' });
  await transform(8, WINDS, 'scale', { pivot: { x: 50, y: 40 }, factor: .9 });
  await notes(8, 'm25 to the fermata: the beams draw in toward the point through the rit. and hold.');

  // ===== II. Reflection =====
  await add({ counts: 16, name: 'Reflection' });
  await place(9, [
    { members: { include: WINDS, exclude: ['Flutes', 'Clarinets'] }, shape: { type: 'curve', points: [{ x: 24, y: 24 }, { x: 33, y: 31 }, { x: 43, y: 29 }, { x: 48.5, y: 24 }], mirror: true }, name: 'Reflection' },
    { members: ['Flutes', 'Clarinets'], shape: { type: 'arc', from: { x: 41, y: 40 }, to: { x: 59, y: 40 }, bulge: '4 steps', toward: 'back' }, name: 'Woodwind feature' },
    { members: 'battery', shape: { type: 'line', center: { x: 50, y: 15 }, angle: 0, interval: '2 steps' }, name: 'Battery' },
    { members: 'Color guard', shape: { type: 'line', from: { x: 15, y: 36 }, to: { x: 19, y: 24 }, mirror: true }, name: 'Guard sides' },
  ]);
  await notes(9, 'II. Reflection (66): brass and saxes in a curve mirrored on the water line; flutes and clarinets step forward in a small arc for the feature.');

  await add({ counts: 16, name: 'Ripple' });
  await transform(10, { include: WINDS, exclude: ['Flutes', 'Clarinets'] }, 'expand', { pivot: { x: 50, y: 28 }, factor: 1.12 });
  await call('move_schedule', { session, set: 10, members: { include: WINDS, exclude: ['Flutes', 'Clarinets'] }, pattern: 'ripple', spread: 6, order: 'from-center' });
  await notes(10, 'm9 of the ballad: the reflection widens like a ripple from the centre outward.');

  await add({ counts: 16, name: 'Swell' });
  await place(11, [
    { members: { include: WINDS, exclude: ['Flutes', 'Clarinets'] }, shape: { type: 'arc', from: { x: 22, y: 33 }, to: { x: 78, y: 33 }, bulge: '9 steps', toward: 'back' }, name: 'Swell' },
    { members: ['Flutes', 'Clarinets'], shape: { type: 'arc', from: { x: 40, y: 41 }, to: { x: 60, y: 41 }, bulge: '5 steps', toward: 'back' }, name: 'Woodwind feature' },
  ]);
  await notes(11, 'Ballad climax: one wide arc open to the audience; woodwinds stay featured in front.');

  await add({ counts: 16, name: 'Glow' });
  await transform(12, WINDS, 'translate', { forward: 2 });
  await notes(12, 'The arc leans in two steps for the last phrase.');

  await add({ counts: 8, name: 'Still' });
  await transform(13, WINDS, 'expand', { pivot: { x: 50, y: 36 }, factor: .95 });
  await notes(13, 'Rit. and fermata: the arc softens and holds.');

  // ===== III. Rush Hour =====
  await add({ counts: 16, name: 'Traffic' });
  await place(14, [
    { members: WINDS, shape: { type: 'union', parts: [{ type: 'line', from: { x: 22, y: 36 }, to: { x: 40, y: 22 } }, { type: 'line', from: { x: 28, y: 39 }, to: { x: 46, y: 25 } }], counts: [13, 13], mirror: true }, name: 'Lanes' },
    { members: 'battery', shape: { type: 'block', center: { x: 50, y: 20 }, columns: 4, interval: '2 steps' }, name: 'Battery' },
    { members: 'Color guard', shape: { type: 'line', from: { x: 14, y: 18 }, to: { x: 22, y: 15 }, mirror: true }, name: 'Guard' },
  ]);
  await notes(14, 'III. Rush Hour (176): four diagonal lanes of traffic, mirrored.');

  await add({ counts: 16, name: 'Merge' });
  await transform(15, `${WINDS}@side1`, 'translate', { forward: 4, side2: 4 });
  await transform(15, `${WINDS}@side2`, 'translate', { forward: 4, side1: 4 });
  await notes(15, 'm5: the lanes merge toward the centre, everyone gaining four steps forward.');

  await add({ counts: 16, name: 'Intersection' });
  await place(16, [{ members: WINDS, shape: { type: 'union', parts: [{ type: 'line', from: { x: 30, y: 18 }, to: { x: 46, y: 32 } }, { type: 'line', from: { x: 30, y: 38 }, to: { x: 46, y: 24 } }], counts: [13, 13], mirror: true }, name: 'Intersection' }]);
  await notes(16, 'm9: two X intersections, one each side; battery holds the centre.');

  await add({ counts: 16, name: 'Gridlock' });
  await place(17, [{ members: WINDS, shape: { type: 'block', center: { x: 50, y: 29 }, columns: 13, interval: '2 steps', rankInterval: '2.5 steps' }, name: 'Gridlock' }]);
  await notes(17, 'm13: gridlock. The lanes jam into one tight block for the accelerando.');

  await add({ arriveAt: { mark: 'Final' }, name: 'Rush' });
  await transform(18, WINDS, 'translate', { forward: 6 });
  await call('move_schedule', { session, set: 18, members: WINDS, pattern: 'stabs', hits: [0, 4, 8, 12], burst: 2 });
  await notes(18, 'Accelerando: the block surges forward in four pushes.');

  await add({ counts: 16, name: 'Skyline at night' });
  await place(19, [
    { members: WINDS, shape: { type: 'line', from: 'S1 2 inside 25, 2 in front of FH', to: 'S2 2 inside 25, 2 in front of FH', ranks: 2, rankInterval: '2 steps', stagger: true }, name: 'Company front' },
    { members: 'battery', shape: { type: 'arc', center: { x: 50, y: 28 }, radius: 4, startAngle: 200, endAngle: 340 }, name: 'Battery' },
    { members: 'Color guard', shape: { type: 'union', parts: [{ type: 'line', from: { x: 30, y: 24 }, to: { x: 30, y: 16 } }, { type: 'line', from: { x: 38, y: 24 }, to: { x: 38, y: 13 } }], counts: [2, 2], mirror: true }, name: 'Guard towers' },
  ]);
  await notes(19, 'Final (192): company front at the front hash; the guard rebuild the skyline behind it.');
  const check = await call('analysis_run', { session });
  for (const set of [...new Set(check.data.findings.map(f => f.move.toSet))]) {
    const r = await call('repair_suggest', { session, set, maxSuggestions: 3 });
    if (r.data.suggestions.length) await call('repair_apply', { session, suggestion: r.data.suggestions[0].id });
  }
  return { session, review: { sets: [1, 3, 6, 9, 11, 14, 17, 19], moves: [4, 18] } };
}, { profile: 'high-school', features: [{ sets: [9, 10, 11, 12], members: ['Flutes', 'Clarinets'] }] });
