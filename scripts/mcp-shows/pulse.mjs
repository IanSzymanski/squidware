// "Pulse": an indoor percussion ensemble (19 battery, 13 front ensemble) on an 84 × 50 ft floor, written only through MCP
// tools, dots only: every set's notes name the music it serves, then the drill. A heart monitor in five scenes: the heart
// beating and squeezing into a knot, one trace that scrolls and races, arrhythmia in 7/8 and the flatline, the shock, then
// the restart, the arrowhead of the drive and the heart again on the final hit.
// Every dot is placed in feet (x from Side 1, y from the back of the floor toward the audience), by section and in order.
import { cleanUp, show, steps } from './common.mjs';

const r2 = v => Math.round(v * 100) / 100;
const F = ([x, y]) => ({ x: r2(x), y: r2(y), unit: 'ft' });
const labels = (k, n) => Array.from({ length: n }, (_, i) => `${k}${i + 1}`);
const SD = labels('SD', 8), TD = labels('TD', 4), BD = labels('BD', 5), CY = labels('CY', 2), BATTERY = [...SD, ...TD, ...BD, ...CY];
const SECTIONS = [['Snares', SD], ['Tenors', TD], ['Bass drums', BD], ['Cymbals', CY]];
/** n points evenly spaced along a polyline of [x, y] feet, ends included. */
const along = (poly, n) => {
  const seg = poly.slice(1).map((q, i) => Math.hypot(q[0] - poly[i][0], q[1] - poly[i][1])), total = seg.reduce((a, b) => a + b, 0);
  return Array.from({ length: n }, (_, k) => {
    let t = n === 1 ? total / 2 : total * k / (n - 1), i = 0;
    while (i < seg.length - 1 && t > seg[i]) { t -= seg[i]; i++; }
    const f = seg[i] ? Math.min(1, t / seg[i]) : 0;
    return [poly[i][0] + (poly[i + 1][0] - poly[i][0]) * f, poly[i][1] + (poly[i + 1][1] - poly[i][1]) * f];
  });
};
/** n dots round a heart pointing at the audience (centre x, top of the lobes, width, depth), from its point toward Side 1. */
const heartDots = (cx, top, w, d, n) => {
  const raw = Array.from({ length: 401 }, (_, i) => { const t = Math.PI + 2 * Math.PI * i / 400; return [16 * Math.sin(t) ** 3, 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)]; });
  const hi = Math.max(...raw.map(q => q[1])), lo = Math.min(...raw.map(q => q[1]));
  return along(raw.map(([x, y]) => [cx + x * w / 32, top + (hi - y) * d / (hi - lo)]), n + 1).slice(0, n);
};
// The opening heart from its point: the basses at the point, the tenors low on its sides, the snares round the lobes, a cymbal crowning each lobe.
const HEART = { BD3: 0, BD2: 1, BD1: 2, TD2: 3, TD1: 4, SD1: 5, SD2: 6, CY1: 7, SD3: 8, SD4: 9, SD5: 10, SD6: 11, CY2: 12, SD7: 13, SD8: 14, TD3: 15, TD4: 16, BD5: 17, BD4: 18 };
// The final heart: the basses at the point, the snares up its sides, the tenors on the outside of the lobes, the cymbals by the notch.
const FINAL = { BD3: 0, BD2: 1, BD1: 2, SD1: 3, SD2: 4, SD3: 5, TD1: 6, TD2: 7, CY1: 8, SD4: 9, SD5: 10, CY2: 11, TD3: 12, TD4: 13, SD6: 14, SD7: 15, SD8: 16, BD5: 17, BD4: 18 };
const heart = (cx, top, w, d, map = HEART) => { const dots = heartDots(cx, top, w, d, 19); return Object.fromEntries(Object.entries(map).map(([who, k]) => [who, dots[k]])); };
/** The two snares either side of the notch stand a little apart, so the notch reads. */
const notched = (plan, gap = 5.6) => { const cx = (plan.SD4[0] + plan.SD5[0]) / 2; return { ...plan, SD4: [cx - gap / 2, plan.SD4[1]], SD5: [cx + gap / 2, plan.SD5[1]] }; };
const scaled = (plan, [px, py], k) => Object.fromEntries(Object.entries(plan).map(([who, [x, y]]) => [who, [px + (x - px) * k, py + (y - py) * k]]));
const zip = (who, points) => Object.fromEntries(who.map((w, i) => [w, points[i]]));
const perms = n => n <= 1 ? [[0]] : perms(n - 1).flatMap(p => Array.from({ length: n }, (_, k) => [...p.slice(0, k), n - 1, ...p.slice(k)]));
/** Who takes which dot inside a section: least squared travel from where they stand (no one in the section crosses on straight paths). */
const nearest = (from, who, dots) => { let best, cost = Infinity; for (const order of perms(who.length)) { const c = order.reduce((a, k, i) => a + (from[who[i]][0] - dots[k][0]) ** 2 + (from[who[i]][1] - dots[k][1]) ** 2, 0); if (c < cost) { cost = c; best = order; } } return Object.fromEntries(who.map((w, i) => [w, dots[best[i]]])); };
const bySection = plan => plan.SD ? plan : { SD: SD.map(w => plan[w]), TD: TD.map(w => plan[w]), BD: BD.map(w => plan[w]), CY: CY.map(w => plan[w]) };
/** A picture cast from the last set: the basses in voice order along their dots, everyone else on the nearest dot of their section. */
const cast = (from, picture) => { const { SD: s, TD: t, BD: b, CY: c } = bySection(picture); return { ...nearest(from, SD, s), ...nearest(from, TD, t), ...zip(BD, b), ...nearest(from, CY, c) }; };
/** Which named spot of a picture each performer takes, by the nearest spots of their section from the last set. */
const relabel = (from, picture) => { const map = {}; for (const who of [SD, TD, BD, CY]) { const spots = who.map(w => picture[w]), got = nearest(from, who, spots); for (const w of who) map[w] = who[spots.indexOf(got[w])]; } return map; };
const via = (map, picture) => Object.fromEntries(Object.keys(map).map(w => [w, picture[map[w]]]));
/** Closest approach of every pair on straight, simultaneous paths between two plans (a design check while iterating). */
const tight = (a, b, under = 3) => {
  const out = [];
  for (let i = 0; i < BATTERY.length; i++) for (let j = i + 1; j < BATTERY.length; j++) {
    const p = BATTERY[i], q = BATTERY[j], d0 = [a[p][0] - a[q][0], a[p][1] - a[q][1]], d1 = [b[p][0] - b[q][0], b[p][1] - b[q][1]], dd = [d1[0] - d0[0], d1[1] - d0[1]];
    const t = Math.max(0, Math.min(1, -(d0[0] * dd[0] + d0[1] * dd[1]) / (dd[0] ** 2 + dd[1] ** 2 || 1))), d = Math.hypot(d0[0] + t * dd[0], d0[1] + t * dd[1]);
    if (d < under) out.push(`${p}/${q} ${d.toFixed(2)}@${t.toFixed(2)}`);
  }
  return out;
};

// The baseline of the monitor trace, 28 ft from the back.
const B = 28;
// The systole: the heart squeezed solid, 22 ft wide, fourteen round its outline and five snares packed inside, 3.4 ft apart.
const KNOT = (() => {
  const o = heartDots(42, 10, 22, 12, 14);
  return { SD: [o[5], o[7], o[9], [35, 13.5], [38.25, 14.5], [42, 16.75], [45.75, 14.5], [49, 13.5]], TD: [o[3], o[4], o[10], o[11]], BD: [o[2], o[1], o[0], o[13], o[12]], CY: [o[6], o[8]] };
})();
/** One beat of the trace: the snares' spike at A, H tall, four up and four down, the cymbals at its tip; the tenors lead in and trail
 * along the baseline; the basses' dip D below it and the small rise after. */
const beat = (A, H, D, b0 = 3.5, b1 = 2.5, t = 1) => {
  const up = Array.from({ length: 4 }, (_, k) => [A - 3.4 + .4 * k, B - b0 - (H - 3.5 - b0) * k / 3]);
  const down = Array.from({ length: 4 }, (_, k) => [A + 2.2 + .4 * k, B - H + 4.5 + (H - 4.5 - b1) * k / 3]);
  return {
    TD: [[A - 13, B], [A - 8, B + 3.2], [A + 24.5, B - 1.5], [A + 29, B]],
    SD: [...up, ...down], CY: [[A - 1.7, B - H], [A + 1.7, B - H + 1]],
    BD: [[A + 5.6, B + 3.4], [A + 8.8, B + D], [A + 12.2, B + 3], [A + 16, B - t], [A + 20, B - 2 * t]],
  };
};
/** Four snares and a cymbal in a file rising from the baseline: a narrow spike. */
const file = (A, top, bottom, lean = 1) => Array.from({ length: 5 }, (_, k) => [A - 1.2 * lean + .6 * lean * k, bottom - (bottom - top) * k / 4]);
/** The heart racing: two beats, the basses' dip and rise between them. */
const racing = (A1, A2) => {
  const f1 = file(A1, 8, 24.5), f2 = file(A2, 8, 22.5, -1);
  return {
    TD: [[A1 - 12, B], [A1 - 7.5, B + 3.2], [A2 + 5, B + 3.4], [A2 + 9.5, B + .5]],
    SD: [...f1.slice(0, 4), ...f2.slice(0, 4)], CY: [f1[4], f2[4]],
    BD: [[A1 + 4.4, B + 3.6], [A1 + 7.8, B + 7], [A1 + 11.2, B + 3.6], [A1 + 14.8, B + .5], [A1 + 18.6, B - 1]],
  };
};
// The fracture: the snares fall forward either side of centre for their feature, the basses fold back into a V behind them, the ends splinter.
const FRACTURE = {
  TD: [[6, 22], [10, 30], [74, 30], [78, 22]], CY: [[14, 19], [70, 19]],
  SD: [[19, 34], [23.5, 32.4], [28, 31.8], [32.5, 32.8], [51.5, 32.8], [56, 31.8], [60.5, 32.4], [65, 34]],
  BD: [[34, 16], [38, 19.5], [42, 23], [46, 19.5], [50, 16]],
};
// From the 7/8 to the shock: one order across the floor, four feet apart, the basses in the middle.
const X7 = Array.from({ length: 19 }, (_, k) => 6 + 4 * k), ORDER7 = ['TD1', 'TD2', 'CY1', 'SD1', 'SD2', 'SD3', 'SD4', ...BD, 'SD5', 'SD6', 'SD7', 'SD8', 'CY2', 'TD3', 'TD4'];
const trace7 = y => Object.fromEntries(ORDER7.map((w, k) => [w, [X7[k], y(X7[k], k)]]));
// Each zag its own height: the snares forward of the line, the basses behind it.
const ZAGS = [27, 20, 31, 23, 33, 26, 35, 20, 27.5, 18.5, 25, 21, 33, 24, 35.5, 27, 31, 20, 26];
const FIBRILLATION = trace7((x, k) => ZAGS[k]), FLAT = trace7(() => 28);
// The shock: the line thrown toward the audience, the basses at its centre recoiling into one peak toward the monitor.
const SHOCK = trace7(x => ({ 42: 23.5, 38: 27, 46: 27, 34: 30.5, 50: 30.5 })[x] ?? 33.4);
/** Dots on an arc about c: radius r, at angles in degrees (180 toward Side 1, 270 toward the back). */
const ring = ([cx, cy], r, angles) => angles.map(a => [cx + r * Math.cos(a * Math.PI / 180), cy + r * Math.sin(a * Math.PI / 180)]);
const SNARE_ANGLES = Array.from({ length: 8 }, (_, k) => 205 + k * 130 / 7);
// The restart: the basses in a tight arc at the front for their feature, the snares in a ring round them, the tenors and cymbals in an outer ring.
const RINGS = {
  BD: [[36, 35.4], [39, 36.6], [42, 37], [45, 36.6], [48, 35.4]], SD: ring([42, 36], 13.5, SNARE_ANGLES),
  TD: ring([42, 36], 24, [190, 205, 335, 350]), CY: ring([42, 36], 24, [220, 320]),
};
// The bloom: the snares' ring opens while the outer ring turns up toward the back.
const BLOOM = { ...RINGS, SD: ring([42, 36], 20, SNARE_ANGLES), TD: ring([42, 36], 25, [220, 240, 300, 320]), CY: ring([42, 36], 25, [258, 282]) };
// The engine: an arrowhead two ranks deep, 3.3 ft apart, pointing at the audience: the basses its point, the snares its leading
// edges; behind them two snares, the cymbals and the tenors. Each pair stands mirrored about the centre.
const ENGINE = (() => {
  const s = 3.3, c = Math.cos(Math.PI / 6), sn = Math.sin(Math.PI / 6), h = s * Math.sqrt(3) / 2, tip = 28;
  const front = k => side => [42 + side * k * s * c, tip - k * s * sn], back = k => side => [42 + side * ((k + .5) * s * c - h * sn), tip - (k + .5) * s * sn - h * c];
  const pair = (l, r, at) => ({ [l]: at(-1), [r]: at(1) });
  return {
    BD3: [42, tip], ...pair('BD2', 'BD4', front(1)), ...pair('BD1', 'BD5', front(2)), ...pair('SD1', 'SD8', front(3)), ...pair('SD2', 'SD7', front(4)), ...pair('SD3', 'SD6', front(5)),
    ...pair('SD4', 'SD5', back(1)), ...pair('CY1', 'CY2', back(2)), ...pair('TD2', 'TD3', back(3)), ...pair('TD1', 'TD4', back(4)),
  };
})();

/** Every set's dots, by performer. */
const design = () => {
  const plans = { 1: notched(heart(42, 9, 40, 24)) };
  plans[2] = scaled(plans[1], [42, 21], 1.25);
  const pictures = { 3: KNOT, 4: beat(46, 18, 7), 5: beat(28, 22, 9, 4, 4, -.25), 6: racing(26, 52), 7: FRACTURE, 8: FIBRILLATION, 9: FLAT, 10: SHOCK, 11: RINGS, 12: BLOOM };
  for (let s = 3; s <= 12; s++) plans[s] = cast(plans[s - 1], pictures[s]);
  // The ending keeps one casting from the arrowhead on, so the burst and the swell travel as designed.
  const map = relabel(plans[12], ENGINE);
  plans[13] = via(map, ENGINE);
  plans[14] = via(map, notched(heart(42, 10, 54, 26, FINAL)));
  plans[15] = via(map, notched(heart(42, 5, 64, 32, FINAL), 7));
  return plans;
};

await show('pulse', async call => {
  const { data: p } = await call('project_create', { title: 'Pulse', ensemble: 'Indoor percussion · 32', preset: 'indoor-percussion-32' });
  const session = p.session;
  const add = args => call('set_add', { session, ...args });
  const notes = (set, text) => call('set_update', { session, set, notes: text });
  const schedule = (set, members, pattern, args = {}) => call('move_schedule', { session, set, members, pattern, ...args });
  const plans = design();
  /** Places every section of the battery on its own dots, in the order given (one live form per section). */
  const put = async set => {
    const plan = plans[set];
    await call('form_place', { session, set, placements: SECTIONS.map(([section, who]) => ({ members: who, shape: { type: 'points', points: who.map(w => F(plan[w])) }, assign: 'list-order', name: section })) });
    if (process.env.DEV && plans[set - 1]) { const t = tight(plans[set - 1], plan); if (t.length) console.log(`  Set ${set} tight: ${t.join(', ')}`); }
  };
  await call('timing_import', { session, source: { kind: 'sections', sections: [
    { label: 'Heartbeat', measures: 8, meter: '4/4', tempo: 72 },
    { label: 'Groove', measures: 16, tempo: 132 },
    { label: 'Arrhythmia', measures: 8, meter: '7/8:2+2+3', tempo: 264 },
    { label: 'Flatline', measures: 2, meter: '4/4', tempo: 60, fermata: 3 },
    { label: 'Restart', measures: 8, meter: '6/8', tempo: 96, tempoUnit: 'dotted-quarter' },
    { label: 'Drive', measures: 8, meter: '4/4', tempo: 152, endTempo: 168 },
    { label: 'Hit', measures: 2, tempo: 168 },
  ] } });
  await call('rules_set', { session, profile: 'indoor' });
  // The front ensemble in one row across the front of the floor, keyboards in the middle, so the battery has the depth.
  await call('pit_layout', { session, members: ['FE13', 'FE9', 'FE10', 'FE5', 'FE1', 'FE6', 'FE2', 'FE8', 'FE3', 'FE7', 'FE4', 'FE11', 'FE12'], instruments: ['rack', 'timpani', 'synth', 'vibraphone', 'marimba', 'vibraphone', 'marimba', 'xylophone', 'marimba', 'vibraphone', 'marimba', 'synth', 'rack'], gap: '0.1 yd' });
  await call('props_add', { session, name: 'Monitor', at: F([42, 2]), width: '6 yd', depth: '0.4 yd', height: '2.5 yd' });
  // The snares on the 2+2 of each 7/8 bar, the basses on the 3, the tenors and cymbals a beat behind the snares.
  const stutter = async set => {
    await schedule(set, 'Snares', 'stabs', { hits: [0, 7, 14, 21], burst: 4 });
    await schedule(set, 'Bass drums', 'stabs', { hits: [4, 11, 18, 25], burst: 3 });
    await schedule(set, ['Tenors', 'Cymbals'], 'stabs', { hits: [2, 9, 16, 23], burst: 4 });
  };

  const complete = await steps([
    // ===== Heartbeat =====
    [1, async () => {
      await put(1);
      await notes(1, 'Music: the heartbeat at 72: the bass drums alone, lub-dub, pianissimo, under a low synth pad (m1–4). Drill: a heart 40 ft wide pointing at the audience in the middle of the floor: the basses its point, the tenors low on its sides, the snares round the lobes with a cymbal crowning each lobe, the notch open between the two centre snares.');
    }],
    [2, async () => {
      await add({ counts: 16, name: 'Lub-dub' });
      await put(2);
      // Each lub-dub is a jolt outward: travel on counts 1–2 of every bar, frozen on 3–4.
      await schedule(2, 'battery', 'stabs', { hits: [0, 4, 8, 12], burst: 2 });
      await notes(2, 'Music: m1–4: four lub-dubs on the bass drums, each a little louder. Drill: the heart beats: on every lub-dub (counts 1–2 of each bar) the whole heart jolts outward together, the lobes about a foot and a quarter, and freezes on counts 3–4; four beats grow it from 40 to 50 ft wide.');
    }],
    [3, async () => {
      await add({ arriveAt: { mark: 'Groove' }, name: 'Systole' });
      await put(3);
      // The squeeze travels up the heart from its point: basses, then snares and cymbals, then tenors.
      await schedule(3, 'Bass drums', 'window', { start: 0, end: 8 });
      await schedule(3, ['Snares', 'Cymbals'], 'window', { start: 4, end: 16 });
      await schedule(3, 'Tenors', 'window', { start: 8, end: 16 });
      await notes(3, 'Music: m5–8: the snares enter at m6 and the tenors at m7 over the basses\' heartbeat, a crescendo into the groove at 132 on the downbeat of m9. Drill: the heart squeezes from its point up: the basses close in over m5–6, the snares and cymbals pull in as they enter at m6, the tenors as they enter at m7; on the groove downbeat the heart is a solid knot 22 ft wide, fourteen round its outline and five snares packed inside it, about 3.4 ft apart.');
    }],
    // ===== Groove =====
    [4, async () => {
      await add({ counts: 16, name: 'Trace' });
      await put(4);
      await notes(4, 'Music: the groove at 132 (m9–12), forte: the snares\' rhythm on top, the basses\' line underneath. Drill: the knot bursts into one monitor trace with all nineteen, right of centre: two tenors lead in along the baseline; the snares stand in a spike 18 ft tall, four up and four down, with the cymbals at its tip; the basses draw the dip 7 ft below the line and the small rise after it; the other two tenors trail the baseline out toward Side 2.');
    }],
    [5, async () => {
      await add({ counts: 16, name: 'Scroll' });
      await put(5);
      await notes(5, 'Music: m13–16: the groove again, louder, the tenors answering the snares across the bar. Drill: the whole trace scrolls 18 ft toward Side 1, as a monitor trace does, and grows as it goes: the spike to 22 ft, the basses\' dip to 9 ft below the line.');
    }],
    [6, async () => {
      await add({ counts: 16, name: 'Racing' });
      await put(6);
      await notes(6, 'Music: m17–20: the pit takes the melody and the battery doubles its rhythm: the heart racing. Drill: the trace beats twice: the up-stroke snares narrow into a file at the left with a cymbal on top while the down-stroke snares and the other cymbal run behind the basses to stand a second spike at the right; the basses drift the other way, toward Side 1, and draw their dip and rise between the two spikes; the tenors frame both ends.');
    }],
    [7, async () => {
      await add({ arriveAt: { mark: 'Arrhythmia' }, name: 'Fracture' });
      await put(7);
      // The basses fold back first, then the snares fall forward through the space they leave.
      await schedule(7, 'Bass drums', 'window', { start: 0, end: 12 });
      await schedule(7, 'Snares', 'window', { start: 4, end: 16 });
      await schedule(7, ['SD8'], 'window', { start: 4, end: 14 });
      await schedule(7, ['CY1'], 'window', { start: 6, end: 16 });
      await schedule(7, ['CY2'], 'window', { start: 4, end: 16 });
      await notes(7, 'Music: m21–24 build into the arrhythmia with a stuttered fill in m24; the 7/8 (2+2+3) starts at m25 with the snare feature. Drill: the trace breaks apart: the basses fold back first into a V behind the centre, its point at the audience; from m22 the snares fall forward into two shallow arcs either side of centre for their feature; the tenors and cymbals splinter out to both ends of the floor.');
    }],
    // ===== Arrhythmia =====
    [8, async () => {
      await add({ counts: 28, name: 'Fibrillation' });
      await put(8);
      await stutter(8);
      await notes(8, 'Music: the snare feature in 7/8 (m25–28), 2+2+3, the rest of the battery answering off the beat. Drill: the pieces jolt together into one jagged trace across the floor, 4 ft apart (tenors, cymbal, four snares, the five basses, four snares, cymbal, tenors), each zag a different height: the snares travel only on the 2+2 and freeze on the 3, the basses only on the 3, the tenors and cymbals a beat behind the snares, so the trace twitches into place a bar at a time.');
    }],
    [9, async () => {
      await add({ arriveAt: { mark: 'Flatline' }, name: 'Flatline' });
      await put(9);
      await stutter(9);
      await notes(9, 'Music: fibrillation (m29–32): the whole battery in 7/8, louder each bar, cut off dead at m33, where one synth tone sounds alone at 60. Drill: in the same stutters the jagged trace collapses to one flat line across the floor, nineteen dots 4 ft apart, on the downbeat of m33.');
    }],
    // ===== Flatline and shock =====
    [10, async () => {
      await add({ arriveAt: { mark: 'Restart' }, name: 'Shock' });
      await put(10);
      // Frozen for six counts, then the jolt in two.
      await schedule(10, 'battery', 'late', { counts: 6 });
      await notes(10, 'Music: the flatline (m33–34): the synth tone alone and the battery silent, until a two-beat roll into the shock, one hit for the whole ensemble on the fermata that ends m34. Drill: the flat line stands frozen for six counts; then, in two counts, it is thrown 5 ft toward the audience while the basses at its centre recoil into one peak 10 ft tall toward the monitor: the first heartbeat, held through the fermata.');
    }],
    // ===== Restart =====
    [11, async () => {
      await add({ counts: 24, name: 'Rings' });
      await put(11);
      // The basses come forward over three bars; the snares leave a beat later and curve in behind them.
      await schedule(11, 'Bass drums', 'window', { start: 0, end: 18 });
      await schedule(11, 'Snares', 'window', { start: 3, end: 24 });
      await notes(11, 'Music: the restart in 6/8 at 96 (m35–38): the basses bring back the heartbeat, then the snares and tenors layer in one part at a time; the bass feature starts at m39. Drill: the line re-forms as rings round a heartbeat: the basses come forward over three bars into a tight arc at the front, 3 ft apart, for their feature; the snares leave a beat later and curve into a ring round them, the tenors and cymbals into an outer ring.');
    }],
    [12, async () => {
      await add({ counts: 24, name: 'Bloom' });
      await put(12);
      await notes(12, 'Music: the bass feature (m39–42), a split-note run in 6/8 that hands over to the drive at m43. Drill: the basses hold their arc through the whole feature while the snares\' ring opens outward round them and the outer ring turns up toward the back, the tenors and cymbals gathering upstage.');
    }],
    // ===== Drive =====
    [13, async () => {
      await add({ counts: 16, name: 'Engine' });
      await put(13);
      await notes(13, 'Music: the drive at 152 (m43–46): snares and tenors in unison sixteenths, crescendo, the tempo starting to push. Drill: everyone closes into an arrowhead pointing at the audience, two ranks deep and 3.3 ft apart, the tightest shape of the show: the basses its point, the snares its leading edges, and behind them a second rank of two snares, the cymbals and the tenors.');
    }],
    [14, async () => {
      await add({ arriveAt: { mark: 'Hit' }, name: 'Heart' });
      await put(14);
      // Coiled for two bars, then the burst in eight counts.
      await schedule(14, 'battery', 'late', { counts: 8 });
      await notes(14, 'Music: m47–50 accelerate from 160 to 168 and crescendo into the hit at m51, fortissimo. Drill: the arrowhead holds, coiled, for two bars; then in the last eight counts it bursts open into the heart, 54 ft wide: the basses drive down to its point, the snares fan out along its sides, the back rank swings up into the lobes, tenors on the outside and cymbals by the notch; the heart lands on the hit.');
    }],
    [15, async () => {
      await add({ counts: 8, name: 'Swell' });
      await put(15);
      // The hit bar held, then the swell in four.
      await schedule(15, 'battery', 'late', { counts: 4 });
      await notes(15, 'Music: the last two bars (m51–52): the hit, then one swell to the last note. Drill: the heart holds through the hit bar, then swells in four counts to fill the floor, 64 ft wide, its point held at the front and its lobes reaching for the back corners: the biggest picture of the show, arriving with the last note.');
    }],
  ]);
  if (complete) await cleanUp(call, session, 3, { all: true });
  return { session, review: { sets: [1, 3, 4, 6, 7, 8, 10, 11, 13, 14, 15], moves: [2, 3, 4, 6, 11, 13, 14, 15], gifs: [] } };
}, { profile: 'indoor' });
