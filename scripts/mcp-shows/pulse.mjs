// "Pulse": an indoor percussion ensemble (19 battery, 13 front ensemble) on an 84 × 50 ft floor, written only through MCP
// tools, dots only: every set's notes name the music it serves, then the drill. A heart monitor in five scenes: the heart,
// the trace in three leads, arrhythmia in 7/8, the flatline and the shock, then the restart and the drive back to the heart.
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
// Round the heart from its point: the basses at the point, the snares up its sides, the tenors on the lobes, the cymbals either side of the notch.
const HEART = { BD3: 0, BD2: 1, BD1: 2, SD4: 3, SD3: 4, SD2: 5, SD1: 6, TD1: 7, TD2: 8, CY1: 9, CY2: 10, TD3: 11, TD4: 12, SD8: 13, SD7: 14, SD6: 15, SD5: 16, BD5: 17, BD4: 18 };
/** A heart pointing at the audience: centre x, top of the lobes, width and depth in feet. */
const heart = (cx, top, w, d) => {
  const raw = Array.from({ length: 401 }, (_, i) => { const t = Math.PI + 2 * Math.PI * i / 400; return [16 * Math.sin(t) ** 3, 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)]; });
  const hi = Math.max(...raw.map(q => q[1])), lo = Math.min(...raw.map(q => q[1]));
  const dots = along(raw.map(([x, y]) => [cx + x * w / 32, top + (hi - y) * d / (hi - lo)]), 20);
  return Object.fromEntries(Object.entries(HEART).map(([who, k]) => [who, dots[k]]));
};
/** The cymbals either side of the notch stand a little apart, so the notch reads. */
const notched = (plan, gap = 5.6) => { const cx = (plan.CY1[0] + plan.CY2[0]) / 2; return { ...plan, CY1: [cx - gap / 2, plan.CY1[1]], CY2: [cx + gap / 2, plan.CY2[1]] }; };
const scaled = (plan, [px, py], k) => Object.fromEntries(Object.entries(plan).map(([who, [x, y]]) => [who, [px + (x - px) * k, py + (y - py) * k]]));
const shifted = (plan, dx, dy, who = Object.keys(plan)) => Object.fromEntries(Object.entries(plan).map(([w, [x, y]]) => [w, who.includes(w) ? [x + dx, y + dy] : [x, y]]));
const zip = (who, points) => Object.fromEntries(who.map((w, i) => [w, points[i]]));
const perms = n => n <= 1 ? [[0]] : perms(n - 1).flatMap(p => Array.from({ length: n }, (_, k) => [...p.slice(0, k), n - 1, ...p.slice(k)]));
/** Who takes which dot inside a section: least squared travel from where they stand (no one in the section crosses on straight paths). */
const nearest = (from, who, dots) => { let best, cost = Infinity; for (const order of perms(who.length)) { const c = order.reduce((a, k, i) => a + (from[who[i]][0] - dots[k][0]) ** 2 + (from[who[i]][1] - dots[k][1]) ** 2, 0); if (c < cost) { cost = c; best = order; } } return Object.fromEntries(who.map((w, i) => [w, dots[best[i]]])); };
/** A picture given as dots per section: the basses in voice order along theirs, everyone else on the nearest dot of their section. */
const cast = (from, { SD: s, TD: t, BD: b, CY: c }) => ({ ...nearest(from, SD, s), ...nearest(from, TD, t), ...zip(BD, b), ...nearest(from, CY, c) });
/** Closest approach of every pair on straight, simultaneous paths between two plans (a design check while iterating). */
const tight = (a, b, under = 3.4) => {
  const out = [];
  for (let i = 0; i < BATTERY.length; i++) for (let j = i + 1; j < BATTERY.length; j++) {
    const p = BATTERY[i], q = BATTERY[j], d0 = [a[p][0] - a[q][0], a[p][1] - a[q][1]], d1 = [b[p][0] - b[q][0], b[p][1] - b[q][1]], dd = [d1[0] - d0[0], d1[1] - d0[1]];
    const t = Math.max(0, Math.min(1, -(d0[0] * dd[0] + d0[1] * dd[1]) / (dd[0] ** 2 + dd[1] ** 2 || 1))), d = Math.hypot(d0[0] + t * dd[0], d0[1] + t * dd[1]);
    if (d < under) out.push(`${p}/${q} ${d.toFixed(2)}@${t.toFixed(2)}`);
  }
  return out;
};

await show('pulse', async call => {
  const { data: p } = await call('project_create', { title: 'Pulse', ensemble: 'Indoor percussion · 32', preset: 'indoor-percussion-32' });
  const session = p.session;
  const add = args => call('set_add', { session, ...args });
  const notes = (set, text) => call('set_update', { session, set, notes: text });
  const schedule = (set, members, pattern, args = {}) => call('move_schedule', { session, set, members, pattern, ...args });
  const plans = {};
  /** Places every section of the battery on its own dots, in the order given (one live form per section). */
  const put = async (set, picture, names = {}) => {
    const plan = picture.SD ? cast(plans[set - 1], picture) : picture;
    plans[set] = plan;
    await call('form_place', { session, set, placements: SECTIONS.map(([section, who]) => ({ members: who, shape: { type: 'points', points: who.map(w => F(plan[w])) }, assign: 'list-order', name: names[section] ?? section })) });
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

  // Lead I is the bass line, lead II the snares, lead III the tenors with the cymbals; each lead keeps to its own depth band.
  const LEADS = {
    BD: [[6, 37], [12, 37], [17, 29], [22, 37], [28, 37]],
    SD: [[26, 22], [30, 22], [33, 18], [36, 13.5], [39, 18.5], [42.5, 24.5], [50, 23], [58, 16.5]],
    TD: [[52, 9], [57, 9], [70.5, 9], [75.5, 9]], CY: [[61.5, 5], [66, 5]],
  };
  // The leads scrolled until their spikes stand one above another at the centre.
  const IN_PHASE = {
    BD: [[32, 37], [38, 37], [43, 29], [48, 37], [54, 37]],
    SD: [[26, 22], [31.5, 22.5], [35.5, 22.5], [39, 18], [42.5, 13.5], [46, 18.5], [49.5, 24.5], [56, 22]],
    TD: [[30, 9], [35, 9], [48.5, 9], [53.5, 9]], CY: [[39.5, 5.5], [44, 5.5]],
  };
  // Racing: lead I on to Side 2; lead III parts, half to each side; the snares' trace drops toward the audience and beats twice.
  const RACING = {
    BD: [[56, 37], [61.5, 37], [66.5, 29], [71.5, 37], [77, 37]],
    SD: [[22, 29], [27, 29], [31, 18], [34.5, 30], [38, 18], [41.5, 30], [46, 29], [51, 29]],
    TD: [[6, 9], [11, 9], [73, 9], [78, 9]], CY: [[15.5, 5.5], [68.5, 5.5]],
  };
  // From the 7/8 on, one trace across the floor from Side 1: tenors, cymbal, snares, basses, cymbal, tenors, four feet apart.
  const X7 = Array.from({ length: 19 }, (_, k) => 6 + 4 * k), ORDER7 = ['TD1', 'TD2', 'CY1', ...SD, ...BD, 'CY2', 'TD3', 'TD4'];
  const trace7 = y => { const at = w => [X7[ORDER7.indexOf(w)], y(X7[ORDER7.indexOf(w)], w)]; return { SD: SD.map(at), TD: TD.map(at), BD: BD.map(at), CY: CY.map(at) }; };
  /** Height of a polyline of [x, y] at x. */
  const yAt = (poly, x) => { const i = Math.max(0, poly.findIndex((q, k) => k > 0 && x <= q[0]) - 1), [a, b] = [poly[i], poly[i + 1]]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); };
  const JAGS = [[6, 28], [14, 19], [26, 35], [34, 21], [46, 35], [54, 21], [66, 34], [78, 24]];
  const FIBRILLATION = trace7(x => yAt(JAGS, x)), FLAT = trace7(() => 28);
  // The shock: the line thrown toward the audience, its centre recoiling into one peak toward the monitor.
  const SHOCK = trace7(x => ({ 42: 23.5, 38: 27, 46: 27, 34: 30.5, 50: 30.5 })[x] ?? 33.4);
  // The snares' feature arc, shallow and concave to the audience, four feet apart.
  const ARC = Array.from({ length: 8 }, (_, k) => { const a = (k - 3.5) * 4 / 27; return [36 + 27 * Math.sin(a), 55 - 27 * Math.cos(a)]; });
  const FRACTURE = {
    SD: ARC, BD: [[54, 22], [58, 24], [62, 26], [66, 28.5], [70, 31]],
    TD: [[6, 20], [10, 29], [74, 33], [78, 28]], CY: [[14, 22], [70, 23]],
  };
  /** Dots on an arc about c: radius r, from angle a0 to a1 in degrees (180 toward Side 1, 270 toward the back). */
  const ring = ([cx, cy], r, angles) => angles.map(a => [cx + r * Math.cos(a * Math.PI / 180), cy + r * Math.sin(a * Math.PI / 180)]);
  const SNARE_ANGLES = Array.from({ length: 8 }, (_, k) => 205 + k * 130 / 7);
  // The restart: the bass line at the front for its feature, the snares in a ring round it, the tenors and cymbals in an outer ring.
  const RINGS = {
    BD: [[34, 36], [38, 36.8], [42, 37], [46, 36.8], [50, 36]], SD: ring([42, 36], 14, SNARE_ANGLES),
    TD: ring([42, 36], 24, [190, 205, 335, 350]), CY: ring([42, 36], 24, [220, 320]),
  };
  // The bloom: the snares' ring opens while the outer ring turns up toward the back.
  const BLOOM = { ...RINGS, SD: ring([42, 36], 20, SNARE_ANGLES), TD: ring([42, 36], 25, [220, 240, 300, 320]), CY: ring([42, 36], 25, [258, 282]) };
  // The engine: an arrowhead upstage pointing at the audience, the basses its point, the snares its arms, the tenors and cymbals filling its back.
  const ENGINE = {
    BD: [[35, 22], [38.5, 24.5], [42, 27], [45.5, 24.5], [49, 22]],
    SD: [[30.5, 11.5], [33.5, 14], [36.5, 16.5], [39.5, 19], [44.5, 19], [47.5, 16.5], [50.5, 14], [53.5, 11.5]],
    TD: [[26, 6], [31, 6.5], [53, 6.5], [58, 6]], CY: [[39, 11], [45, 11]],
  };
  const byHeart = plan => ({ SD: SD.map(w => plan[w]), TD: TD.map(w => plan[w]), BD: BD.map(w => plan[w]), CY: CY.map(w => plan[w]) });

  const complete = await steps([
    // ===== Heartbeat =====
    [1, async () => {
      await put(1, notched(heart(42, 7, 46, 28)));
      await notes(1, 'Music: the heartbeat at 72: the bass drums alone, lub-dub, pianissimo, under a low synth pad (m1–4). Drill: a heart pointing at the audience fills the middle of the floor: the bass line, in voice order, is its point nearest the audience; the snares run up its sides, the tenors draw the lobes and the cymbals stand either side of the notch.');
    }],
    [2, async () => {
      await add({ arriveAt: { mark: 'Groove' }, name: 'Systole' });
      await put(2, scaled(plans[1], [42, 28], .64));
      // The heart holds through the bass heartbeat, then squeezes.
      await schedule(2, 'battery', 'late', { counts: 16 });
      await notes(2, 'Music: m5–8: the snares and tenors join on rims and the marimbas enter, a four-bar crescendo that lands on the downbeat of the groove at 132 (m9). Drill: the heart holds through the bass heartbeat, then squeezes: everyone closes toward its centre at once, so on the downbeat the heart is a third smaller and tight, the systole.');
    }],
    // ===== Groove =====
    [3, async () => {
      await add({ counts: 16, name: 'Leads' });
      // Each side of the heart unrolls along its own half of lead II; the snare at the back of Side 2 steps forward out of lead III's way.
      await put(3, { ...cast(plans[2], LEADS), ...zip(['SD3', 'SD4', 'SD2', 'SD1', 'SD5', 'SD6', 'SD8', 'SD7'], LEADS.SD) }, { 'Bass drums': 'Lead I', Snares: 'Lead II', Tenors: 'Lead III', Cymbals: 'Lead III' });
      await schedule(3, ['Tenors', 'Cymbals'], 'late', { counts: 2 });
      await notes(3, 'Music: the groove at 132 (m9–12), forte: the snares and basses lock in on the downbeat under the marimbas and the tenors and cymbals answer two counts later. Drill: the heart pumps out into the three leads of a monitor, stacked on a diagonal: lead I, the bass line, downstage Side 1 with an eight-foot spike; lead II, the snares, across the centre, a spike eight and a half feet tall, the dip below the line and a small rise at its end; lead III, the tenors with the cymbals as its bump, upstage Side 2, peeling off the back of the heart two counts after the others. Each spike stands further toward Side 2 than the one below it.');
    }],
    [4, async () => {
      await add({ counts: 16, name: 'In phase' });
      await put(4, IN_PHASE);
      await notes(4, 'Music: m13–16: the groove again, the tenors answering the snares across the bar. Drill: the leads scroll in contrary motion, the bass line toward Side 2 and lead III toward Side 1, while the snares\' spike travels along their trace, until the three spikes stand one above another at the centre: in phase, as a monitor shows one beat in every lead.');
    }],
    [5, async () => {
      await add({ counts: 16, name: 'Racing' });
      await put(5, RACING);
      await notes(5, 'Music: m17–20: the pit takes the melody and the battery doubles its rhythm, the heart racing. Drill: the scroll carries on: the bass line out to Side 2 while lead III parts, half to each side; the snares\' trace drops toward the audience and beats twice, two spikes side by side.');
    }],
    [6, async () => {
      await add({ arriveAt: { mark: 'Arrhythmia' }, name: 'Fracture' });
      await put(6, FRACTURE);
      await notes(6, 'Music: m21–24 build into the arrhythmia with a stuttered fill in m24; the 7/8 (2+2+3) starts at m25 with the snare feature. Drill: the trace breaks apart: the snares drop out of it into a shallow arc in front of centre for their feature, the bass line skews into a diagonal Side 2 of centre, and the tenors and cymbals splinter into jagged threes at both ends of the floor.');
    }],
    // ===== Arrhythmia =====
    [7, async () => {
      await add({ counts: 28, name: 'Fibrillation' });
      await put(7, FIBRILLATION);
      // Each section travels on its own part of the bar: the snares on the 2+2, the basses on the 3, the tenors and cymbals a beat late.
      await schedule(7, 'Snares', 'stabs', { hits: [0, 7, 14, 21], burst: 4 });
      await schedule(7, 'Bass drums', 'stabs', { hits: [4, 11, 18, 25], burst: 3 });
      await schedule(7, ['Tenors', 'Cymbals'], 'stabs', { hits: [2, 9, 16, 23], burst: 4 });
      await notes(7, 'Music: the snare feature in 7/8 (m25–28), the rest of the battery answering off the beat. Drill: the pieces jolt together into one jagged trace across the floor (tenors, cymbal, snares, basses, cymbal, tenors), each zag a different height: the snares travel only on the 2+2 and freeze on the 3, the basses travel only on the 3, the tenors and cymbals a beat behind the snares, so the trace twitches into place a bar at a time.');
    }],
    [8, async () => {
      await add({ arriveAt: { mark: 'Flatline' }, name: 'Flatline' });
      await put(8, FLAT);
      await schedule(8, 'Snares', 'stabs', { hits: [0, 7, 14, 21], burst: 4 });
      await schedule(8, 'Bass drums', 'stabs', { hits: [4, 11, 18, 25], burst: 3 });
      await schedule(8, ['Tenors', 'Cymbals'], 'stabs', { hits: [2, 9, 16, 23], burst: 4 });
      await notes(8, 'Music: fibrillation (m29–32): the whole battery in 7/8, louder each bar, cut off dead at m33, where one synth tone sounds alone at 60. Drill: in the same stutters the jagged trace collapses to one flat line across the floor, nineteen dots four feet apart, on the downbeat of m33.');
    }],
    // ===== Flatline and shock =====
    [9, async () => {
      await add({ arriveAt: { mark: 'Restart' }, name: 'Shock' });
      await put(9, SHOCK);
      // Frozen for six counts, then the jolt in two.
      await schedule(9, 'battery', 'late', { counts: 6 });
      await notes(9, 'Music: the flatline (m33–34): the synth tone alone and the battery silent, until a two-beat roll into the shock, one hit for the whole ensemble on the fermata that ends m34. Drill: the flat line stands frozen for six counts; then, in two counts, it is thrown five feet toward the audience while its centre recoils four and a half feet toward the monitor, one peak: the first heartbeat, held through the fermata.');
    }],
    // ===== Restart =====
    [10, async () => {
      await add({ counts: 24, name: 'Rings' });
      await put(10, RINGS);
      await notes(10, 'Music: the restart in 6/8 at 96 (m35–38): the basses bring back the heartbeat, then the snares and tenors layer in one part at a time; the bass feature starts at m39. Drill: the trace re-forms as rings round a heartbeat: the bass line comes forward to the front, in voice order, for its feature; the snares curve into a ring round it and the tenors and cymbals into an outer ring.');
    }],
    [11, async () => {
      await add({ counts: 24, name: 'Bloom' });
      await put(11, BLOOM);
      await notes(11, 'Music: the bass feature (m39–42), a split-note run in 6/8 that hands over to the drive at m43. Drill: the basses hold their spot through the whole feature while the snares\' ring opens outward round them and the outer ring turns up toward the back, the tenors and cymbals gathering upstage.');
    }],
    // ===== Drive =====
    [12, async () => {
      await add({ counts: 16, name: 'Engine' });
      await put(12, ENGINE);
      await notes(12, 'Music: the drive at 152 (m43–46): snares and tenors in unison sixteenths, crescendo. Drill: everyone gathers upstage into an arrowhead pointing at the audience: the bass line its point, the snares its arms, the tenors behind the ends of its arms and the cymbals inside it; the coil before the hit.');
    }],
    [13, async () => {
      await add({ arriveAt: { mark: 'Hit' }, name: 'Heart' });
      await put(13, byHeart(notched(heart(42, 9, 54, 28))));
      await notes(13, 'Music: m47–50 accelerate from 160 to 168 and crescendo into the hit at m51, fortissimo. Drill: the arrowhead bursts open into the heart: the basses drive forward to its point, the snares swing out and down its sides, the tenors open the lobes and the cymbals settle at the notch; the heart lands on the hit, wider and further downstage than the opening heart.');
    }],
    [14, async () => {
      await add({ counts: 8, name: 'Swell' });
      await put(14, byHeart(notched(heart(42, 4, 70, 33), 7)));
      await notes(14, 'Music: the last two bars (m51–52): one unison drive to the last note, on the final downbeat. Drill: the heart swells to fill the floor, its point held at the front, its lobes reaching for the back corners and the monitor standing in its notch, arriving with the last note.');
    }],
  ]);
  if (complete) await cleanUp(call, session, 3, { all: true });
  return { session, review: { sets: [1, 3, 4, 7, 8, 9, 10, 12, 13, 14], moves: [2, 7, 9, 13], gifs: [9] } };
}, { profile: 'indoor' });
