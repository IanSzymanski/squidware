// "Fault Lines": a DCI World Class corps (165) in three movements with 7/8, 6/8 and 5/4 passages, written only through MCP
// tools, dots only: every set's notes name the music it serves, then the drill. The brass are two plates (half of every
// section each) that part, collide, drift and rupture; the battery is the molten core inside the forms, the guard the
// crust, crack and ridges round them. Moves are list-order maps, translations, turns and arcs, so nobody crosses.
import { cleanUp, show, steps } from './common.mjs';

const RANKS = [['Mellophones', 'Sopranos'], ['Tubas', 'Euphoniums', 'Baritones', 'Trombones']];
const [HIGH, LOW] = RANKS;
const DRUMS = ['Snares', 'Tenors', 'Bass drums', 'Cymbals'];
const RAD = Math.PI / 180, r2 = v => Math.round(v * 100) / 100;
const P = (x, y) => ({ x: r2(x), y: r2(y) });
const line = (from, to, extra = {}) => ({ type: 'line', from, to, ...extra });
const dots = points => ({ type: 'points', points });
/** n dots evenly spaced along a polyline, ends included. */
const along = (path, n) => {
  const seg = path.slice(1).map((p, i) => Math.hypot(p.x - path[i].x, p.y - path[i].y)), total = seg.reduce((a, b) => a + b, 0);
  return Array.from({ length: n }, (_, k) => {
    let t = n === 1 ? total / 2 : total * k / (n - 1), i = 0;
    while (i < seg.length - 1 && t > seg[i]) { t -= seg[i]; i++; }
    const f = seg[i] ? Math.min(1, t / seg[i]) : 0;
    return P(path[i].x + (path[i + 1].x - path[i].x) * f, path[i].y + (path[i + 1].y - path[i].y) * f);
  });
};
/** n dots spaced round a closed outline. */
const around = (outline, n) => along([...outline, outline[0]], n + 1).slice(0, n);
/** n dots on an arc about c from angle a0 to a1 (degrees: 0 toward Side 2, 90 toward the front). */
const polar = (c, r, deg) => P(c.x + r * Math.cos(deg * RAD), c.y + r * Math.sin(deg * RAD));
const arc = (c, r, a0, a1, n) => Array.from({ length: n }, (_, k) => { const a = (a0 + (a1 - a0) * (n === 1 ? .5 : k / (n - 1))) * RAD; return P(c.x + r * Math.cos(a), c.y + r * Math.sin(a)); });
const inPoly = (poly, p) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) c = !c; } return c; };
const segDist = (p, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy); };
const pathDist = (p, path) => Math.min(...path.slice(1).map((q, i) => segDist(p, path[i], q)));
/** A staggered lattice filling a polygon (alternate rows offset half a dot), minus `skip`: the interval shrinks until n
 * dots fit, then the extras farthest from the centre go. */
const fill = (poly, n, { skip = () => false, ratio = .87, start = 3.2 } = {}) => {
  const xs = poly.map(p => p.x), ys = poly.map(p => p.y), cx = xs.reduce((a, b) => a + b) / xs.length, cy = ys.reduce((a, b) => a + b) / ys.length;
  for (let dx = start; dx > .8; dx *= .985) {
    const dy = dx * ratio, out = [];
    for (let row = 0, y = Math.min(...ys) + dy / 2; y < Math.max(...ys); y += dy, row++) for (let x = Math.min(...xs) + (row % 2 ? .75 : .25) * dx; x < Math.max(...xs); x += dx) { const p = P(x, y); if (inPoly(poly, p) && !skip(p)) out.push(p); }
    if (out.length >= n) return out.sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy)).slice(0, n);
  }
  throw new Error(`fill: ${n} dots do not fit`);
};
/** The seam's x at a given depth (the 50 beyond its ends). */
const seamX = (seam, y) => { for (let i = 1; i < seam.length; i++) { const a = seam[i - 1], b = seam[i]; if ((y - a.y) * (y - b.y) <= 0 && a.y !== b.y) return a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y); } return 50; };

// Pangaea, three yards forward of the back hash: the crust round the land, the sabres a jagged seam through it.
const lift = pts => pts.map(q => P(q.x, q.y + 3));
const CRUST = lift([P(31.6, 21), P(34.6, 14.8), P(40, 11.6), P(46, 10.5), P(50, 10.3), P(54, 10.5), P(60, 11.3), P(65.4, 14.2), P(68.4, 19.4), P(68.9, 24.6), P(65.7, 29.5), P(59, 32.6), P(52.5, 34.2), P(46.5, 34.4), P(40, 33), P(35.1, 29.7), P(31.9, 25.6)]);
const SEAM = lift([P(50, 20.6), P(49, 23.8), P(51, 27), P(49.2, 30.2), P(50.3, 32)]);
// The land either side of the seam, the battery's notch at the back.
const LEFT = lift([P(34, 21), P(36.5, 16.5), P(41, 14), P(46, 13.2), P(46, 19.6), P(50, 19.6), P(50, 20.6), P(49, 23.8), P(51, 27), P(49.2, 30.2), P(49.24, 30.27), P(46.5, 30.5), P(40.5, 29.8), P(36.5, 27.6), P(34.2, 24.5)]);
const RIGHT = lift([P(50, 19.6), P(54, 19.6), P(54, 13), P(59, 13.8), P(63.5, 16.2), P(66, 20), P(66.5, 24), P(64, 27.5), P(58.5, 29.5), P(52.5, 30), P(49.24, 30.27), P(49.2, 30.2), P(51, 27), P(49, 23.8), P(50, 20.6)]);
const nearSeam = q => pathDist(q, SEAM) < 1.65;
// Each plate's brass: half of every section, so the plates stay matched when they part and meet again.
const BRASS = [['S', 24], ['M', 16], ['TB', 8], ['BR', 8], ['E', 12], ['T', 16]];
const brassOf = side => BRASS.map(([k, n]) => side === 1 ? `${k}1-${k}${n / 2}` : `${k}${n / 2 + 1}-${k}${n}`);
const part = (side, k) => { const n = Object.fromEntries(BRASS)[k]; return side === 1 ? `${k}1-${k}${n / 2}` : `${k}${n / 2 + 1}-${k}${n}`; };
// Sections in blocks inside each half of the land from Side 1, both halves alike, so the plates carry their sections in step.
const LAND_ORDER = { 1: [['Sopranos', 'Mellophones'], ['Trombones', 'Baritones', 'Euphoniums', 'Tubas']] };
LAND_ORDER[2] = LAND_ORDER[1];
// The Tremor's seismograph: one trace a side on a baseline just behind the front hash, from the 21 to a break at the 50,
// small tremors at the ends and spikes up to 8.5 yd either way near the middle; each big spike has a flat tip a yard and a half wide.
const BASE = 31, TRACES = [[P(21, 31), P(24, 29.5), P(27, 33.5), P(30, 26.5), P(31.5, 26.5), P(34.5, 38.5), P(36, 38.5), P(40.5, 22.5), P(42, 22.5), P(44, 31)],
  [P(56, 31), P(58.3, 39.5), P(59.8, 39.5), P(64.3, 24), P(65.8, 24), P(69, 35.5), P(70.5, 35.5), P(73.5, 28.5), P(76.5, 32), P(79, 31)]];
/** n dots along a polyline with one on every corner, the rest shared out by segment length (a flat tip gets one step). */
const traceDots = (path, n) => {
  const len = path.slice(1).map((p, i) => Math.hypot(p.x - path[i].x, p.y - path[i].y)), flat = len.map(l => l <= 1.5);
  const free = n - 1 - flat.filter(Boolean).length, total = len.reduce((a, l, i) => a + (flat[i] ? 0 : l), 0);
  const share = len.map((l, i) => flat[i] ? 1 : free * l / total), steps = share.map(v => Math.max(1, Math.floor(v)));
  let left = n - 1 - steps.reduce((a, b) => a + b, 0);
  share.map((v, i) => [v - Math.floor(v), i]).filter(([, i]) => !flat[i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { steps[i]++; left--; } });
  return [path[0], ...path.slice(1).flatMap((q, i) => Array.from({ length: steps[i] }, (_, k) => P(path[i].x + (q.x - path[i].x) * (k + 1) / steps[i], path[i].y + (q.y - path[i].y) * (k + 1) / steps[i])))];
};
// The impact's crescent and its shockwave are concentric about one point behind the field, so the wave rolls toward the
// audience: four arcs (the plates' ranks alternating from the inside out), each side from its horn in to the crown.
const EPI = P(50, 3), ARCS = { '1low': 29, '2low': 30.5, '1high': 32, '2high': 33.5 }, MID = 31.25, HORN = [140, 98.5];
// The horns taper to a point: each arc out stops a degree shorter.
const TAPER = { '1low': 0, '2low': 1, '1high': 2, '2high': 3 };
/** Where a point of the trace stands once its baseline has bent the fraction f of the way onto the crescent's middle arc and
 * its height off the baseline has scaled by k (kBack behind the baseline), the height turning with the arc. */
const bend = (q, f, k, kBack = k) => {
  const th = (q.x < 50 ? HORN[0] - (HORN[0] - HORN[1]) * (q.x - 21) / 24 : 180 - HORN[1] - (HORN[0] - HORN[1]) * (q.x - 55) / 24) * RAD;
  const a = P(EPI.x + MID * Math.cos(th), EPI.y + MID * Math.sin(th)), nx = f * Math.cos(th), ny = 1 + f * (Math.sin(th) - 1), nl = Math.hypot(nx, ny), d = (q.y > BASE ? k : kBack) * (q.y - BASE);
  return P(q.x + f * (a.x - q.x) + d * nx / nl, BASE + f * (a.y - BASE) + d * ny / nl);
};
// The ballad's rings once the plates have parted (Side 2 a yard and a half farther out), round a point three yards in front of
// the impact's, and the soloist's spot in front of the channel.
const DRIFT = { '1low': 24.5, '2low': 26, '1high': 27.5, '2high': 29 }, SHORE = P(50, 6), SOLO = P(50, 41);
/** p turned about c by deg degrees (positive turns Side 2 toward the front). */
const turn = (p, c, deg) => { const a = deg * RAD, dx = p.x - c.x, dy = p.y - c.y; return P(c.x + dx * Math.cos(a) - dy * Math.sin(a), c.y + dx * Math.sin(a) + dy * Math.cos(a)); };
const centroid = pts => P(pts.reduce((a, q) => a + q.x, 0) / pts.length, pts.reduce((a, q) => a + q.y, 0) / pts.length);
// The twin peaks: an M of four strokes from Side 1 (foot to peak, peak to valley, valley to peak, peak to foot), each one
// shard's high brass with its low brass 2.4 yd behind; a crack at the valley and a step between strokes at each peak.
const STROKE = 12.6, VALLEY = P(47.6, 33.5), B_TOP = P(VALLEY.x - STROKE * Math.cos(41 * RAD), VALLEY.y - STROKE * Math.sin(41 * RAD));
const A_TOP = P(B_TOP.x - 1.8, B_TOP.y + .8), A_FOOT = P(A_TOP.x - STROKE * Math.cos(52 * RAD), A_TOP.y + STROKE * Math.sin(52 * RAD));
const M_STROKES = [[A_FOOT, A_TOP, -52], [B_TOP, VALLEY, 41], [P(100 - VALLEY.x, VALLEY.y), P(100 - B_TOP.x, B_TOP.y), -41], [P(100 - A_TOP.x, A_TOP.y), P(100 - A_FOOT.x, A_FOOT.y), 52]];
/** Where a stroke's low rank stands: 2.4 yd behind the high rank, square to the stroke. */
const behind = deg => P(2.4 * Math.sin(deg * RAD), -2.4 * Math.cos(deg * RAD));
// The core under the valley, and the far ridge of flags behind the Side 1 peak.
const CORE = P(50, 24.5), RANGE = along([P(31, 20), P(37.5, 15.5), P(44, 20)], 6);
// The wedge: its point on the 50 nearly six yards in front of the front hash and each arm running back toward a back corner at
// 30 degrees; t is yards from the point along the Side 1 arm and off yards inside it (Side 2 mirrors it).
const W_PT = P(50, 39), W_DEG = 30, W_U = P(-Math.cos(W_DEG * RAD), -Math.sin(W_DEG * RAD)), W_N = P(Math.sin(W_DEG * RAD), -Math.cos(W_DEG * RAD));
const onArm = (t, off = 0) => P(W_PT.x + t * W_U.x + off * W_N.x, W_PT.y + t * W_U.y + off * W_N.y);
const spots = (n, t0, gap, off = 0) => Array.from({ length: n }, (_, i) => onArm(t0 + gap * i, off));
// The ridge's Side 1 crest from its outer end (forward) up to the peak (upfield); Side 2 mirrors it. Its low rank stands 2.5 yd behind.
const RIDGE = [P(21.5, 32), P(46, 24.5)], TILT = Math.atan2(RIDGE[1].y - RIDGE[0].y, RIDGE[1].x - RIDGE[0].x) / RAD;
const RIDGE_SPAN = Math.hypot(RIDGE[1].x - RIDGE[0].x, RIDGE[1].y - RIDGE[0].y);
const mirror = q => P(100 - q.x, q.y);
/** Which rank of which plate a brass label stands in: '1high', '2low' and so on. */
const rankOf = label => { const [, k, n] = label.match(/^([A-Z]+)(\d+)$/); return `${Number(n) <= Object.fromEntries(BRASS)[k] / 2 ? 1 : 2}${k === 'S' || k === 'M' ? 'high' : 'low'}`; };
await show('fault-lines', async call => {
  const { data: p } = await call('project_create', { title: 'Fault Lines', ensemble: 'World Class corps · 165', preset: 'dci-world-class-165' });
  const session = p.session;
  const place = (set, placements, extra = {}) => call('form_place', { session, set, placements, ...extra });
  const add = args => call('set_add', { session, ...args });
  const notes = (set, text) => call('set_update', { session, set, notes: text });
  const transform = (set, members, op, args) => call('move_transform', { session, set, members, op, ...args });
  const face = (set, members, how) => call('facings_set', { session, set, members, ...how });
  const schedule = (set, members, pattern, args = {}) => call('move_schedule', { session, set, members, pattern, ...args });
  const drums = (shape, extra = {}) => ({ members: 'battery', shape, assign: 'section-layers', sectionOrder: DRUMS, name: 'Battery', ...extra });
  // Five files wide so each drum section stands in its own rank (snares in two, then tenors, basses, cymbals).
  const drumBlock = (x, y, columns = 5) => drums({ type: 'block', center: P(x, y), columns, interval: '2 steps' });
  const flags = (shape, extra = {}) => ({ members: 'Guard · flags', shape, name: 'Flags', ...extra });
  const rifles = (shape, extra = {}) => ({ members: 'Guard · rifles', shape, name: 'Rifles', ...extra });
  const sabres = (shape, extra = {}) => ({ members: 'Guard · sabres', shape, name: 'Sabres', ...extra });
  const where = async (set, members) => (await call('query_positions', { session, set, members })).data.positions;
  /** Everyone in members straight out from c: each stays on its own line from c, its distance taken from the nearest key of radii. */
  const outward = async (from, members, c, radii, name) => {
    const people = await where(from, members), keys = Object.keys(radii).map(Number);
    return { members: people.map(q => q.label), assign: 'list-order', name, shape: dots(people.map(q => {
      const r = Math.hypot(q.x - c.x, q.y - c.y), k = keys.reduce((a, b) => Math.abs(b - r) < Math.abs(a - r) ? b : a);
      return P(c.x + (q.x - c.x) * radii[k] / r, c.y + (q.y - c.y) * radii[k] / r);
    })) };
  };
  /** The battery's ranks: sorted by key (largest first) into four ranks of five and the cymbals' four, each from Side 1. */
  const ranksOf = (people, key) => { const d = [...people].sort((a, b) => key(b) - key(a)); return [0, 5, 10, 15, 20].map((k, i) => d.slice(k, i < 4 ? k + 5 : 24).sort((a, b) => a.x - b.x)); };
  /** Those ranks as a block centred on c, front rank first, a rank and a file every two steps. */
  const blockOf = (ranks, c, gap = 1.25) => ({ members: ranks.flat().map(q => q.label), assign: 'list-order',
    shape: dots(ranks.flatMap((rank, i) => rank.map((_, j) => P(c.x + (j - (rank.length - 1) / 2) * gap, c.y + (2 - i) * gap)))) });
  /** The shards on the M's strokes, each still (1 - f) of the way back toward its place at the rupture (mirrored about the 50,
   * so the two sides match): f = 0 is each shard turned in place, f = 1 the M. Ranks keep the order they stood in. */
  const shardsAt = async f => {
    const g = await Promise.all([1, 2, 3, 4].map(k => where(13, `Shard ${k}`))), home = [centroid(g[0]), centroid(g[1])];
    home.push(mirror(home[1]), mirror(home[0]));
    const members = [], points = [];
    g.forEach((shard, k) => {
      const [a, b, deg] = M_STROKES[k], back = behind(deg), rank = r => shard.filter(q => rankOf(q.label).endsWith(r)).sort((p, q) => p.x - q.x);
      const [hi, lo] = [rank('high'), rank('low')];
      const spots = [...along([a, b], hi.length), ...along([P(a.x + back.x, a.y + back.y), P(b.x + back.x, b.y + back.y)], lo.length)];
      const c = centroid(spots), d = P((1 - f) * (home[k].x - c.x), (1 - f) * (home[k].y - c.y));
      members.push(...hi, ...lo); points.push(...spots.map(q => P(q.x + d.x, q.y + d.y)));
    });
    return { members: members.map(q => q.label), shape: dots(points), assign: 'list-order', name: f === 1 ? 'Twin peaks' : 'Strokes' };
  };
  /** One side's people on that side's arm of the wedge, in the order they stand along it, onto Side 1 spots (mirrored for Side 2). */
  const armOf = (people, side, at, name) => {
    const t = q => { const m = side === 1 ? q : mirror(q); return (m.x - W_PT.x) * W_U.x + (m.y - W_PT.y) * W_U.y; };
    const ms = people.filter(q => side === 1 ? q.x < 50 : q.x > 50).sort((a, b) => t(a) - t(b));
    return { members: ms.map(q => q.label), assign: 'list-order', name, shape: dots(ms.map((_, i) => side === 1 ? at[i] : mirror(at[i]))) };
  };
  /** The foothills: six flags a side running on from the foot of each outer stroke toward the front corners, moving with it. */
  const foothills = async f => {
    const { shape: { points: [foot] } } = await shardsAt(f), u = P(Math.cos(52 * RAD), -Math.sin(52 * RAD));
    const side = Array.from({ length: 6 }, (_, i) => P(foot.x - (2.2 + 1.7 * i) * u.x, foot.y - (2.2 + 1.7 * i) * u.y));
    return [...side, ...side.map(mirror)];
  };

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
    { label: 'Final', measures: 4, tempo: 184 },
  ] } });
  await call('cast_roles', { session, roles: { M15: 'soloist', S1: '', TB1: '' } });
  await call('rules_set', { session, profile: 'dci-world-class' });
  await call('pit_layout', { session });
  await call('equipment_set', { session, members: 'Guard · flags', flagColor: '#c8643c' });

  const complete = await steps([
    // ===== I. Pangaea =====
    [1, async () => {
      await call('groups_set', { session, groups: { 'Brass 1': brassOf(1).join(', '), 'Brass 2': brassOf(2).join(', ') } });
      // Each half of the land: the high brass in its front twenty dots, the low brass behind, each section in a block.
      const land = side => {
        const spots = fill(side === 1 ? LEFT : RIGHT, 42, { skip: nearSeam }).sort((a, b) => b.y - a.y);
        return [[HIGH, spots.slice(0, 20)], [LOW, spots.slice(20)]].map(([secs, pts], k) => ({ members: secs.map(x => ({ Sopranos: 'S', Mellophones: 'M', Tubas: 'T', Euphoniums: 'E', Baritones: 'BR', Trombones: 'TB' })[x]).map(x => part(side, x)), shape: dots(pts), assign: 'section-columns', sectionOrder: LAND_ORDER[side][k], name: `Land ${side}` }));
      };
      await place(1, [
        ...land(1), ...land(2),
        drumBlock(50, 19.2),
        flags(dots(around(CRUST, 24)), { name: 'Crust' }),
        rifles(dots(along([P(40.5, 38.2), P(50, 39.2), P(59.5, 38.2)], 12)), { name: 'Shelf' }),
        sabres(dots(along(SEAM, 8)), { name: 'Seam' }),
      ]);
      await face(1, 'all', { face: 'box' });
      // The crust's front and back halves go their own ways once it tears; each plate is its brass and the crust and shelf on its side of the seam.
      const crust = (await where(1, 'Guard · flags')).slice().sort((a, b) => b.y - a.y);
      const edge = await where(1, ['Guard · flags', 'Guard · rifles']);
      const plate = side => [...brassOf(side), ...edge.filter(q => (q.x < seamX(SEAM, q.y)) === (side === 1)).map(q => q.label)].join(', ');
      await call('groups_set', { session, groups: { 'Front flags': crust.slice(0, 12).map(x => x.label).join(', '), 'Back flags': crust.slice(12).map(x => x.label).join(', '), 'Plate 1': plate(1), 'Plate 2': plate(2) } });
      await notes(1, 'Music: the opening chorale at 72, pianissimo: a low brass pedal under a slow, sustained wash from the pit. Drill: one landmass at rest, built in layers: the brass the land, each section in its own block (mellophones and sopranos along the front coast, low brass behind), the flags the crust round its coast, the battery the core in a notch at its back, a shelf of rifles off the front coast, and the sabres a jagged seam through the middle, the fault waiting to open.');
    }],
    [2, async () => {
      await add({ arriveAt: { mark: 'A' }, name: 'Rift' });
      await transform(2, 'Plate 1', 'translate', { side1: 7, back: 1.5, unit: 'yards' });
      await transform(2, 'Plate 2', 'translate', { side2: 7, forward: 1.5, unit: 'yards' });
      await place(2, [{ members: ['Snares', 'Tenors'], shape: line(P(48.25, 25.3), P(48.25, 35), { ranks: 3, rankInterval: '2.8 steps' }), name: 'Rift' }, { members: 'Bass drums', shape: line(P(47.5, 22), P(52.5, 22)), name: 'Rift basses' },
        { members: 'Cymbals', shape: line(P(47.3, 15.6), P(52.7, 15.6)), name: 'Rift cymbals' },
        sabres(dots([...along([P(45.6, 24), P(45, 34)], 4), ...along([P(54.4, 26), P(55, 36)], 4)]), { name: 'Rift edges' })]);
      await schedule(2, 'battery', 'late', { counts: 16 });
      await schedule(2, 'Guard · sabres', 'window', { start: 8, end: 16 });
      await notes(2, 'Music: the chorale swells for 32 counts from pianissimo to fortissimo, the battery joining with a roll in the last 16, and lands on the downbeat of A at 176: the first impact. Drill: the land splits along the seam in contrary motion, Side 1 sliding away and back, Side 2 away and forward, each plate carrying its own crust and rifles; the seam opens into a rift with the sabres on its two edges, and the battery pours forward out of the core through the rift in the last 16 counts, landing on the downbeat.');
    }],
    [3, async () => {
      await add({ counts: 16, name: 'Uplift' });
      // Each side of the ridge: high brass along the crest, low brass a rank behind, everyone in the order they stand from Side 1.
      const BACK = P(2.5 * Math.sin(TILT * RAD), -2.5 * Math.cos(TILT * RAD));
      const ridge = async (side, from, to) => {
        const people = await where(2, brassOf(side)), kind = q => /^(S|M)\d/.test(q.label) ? 'high' : 'low';
        // Sections in blocks from Side 1 on both sides, each section in the order its people stand.
        const rank = { S: 0, M: 1, TB: 0, BR: 1, E: 2, T: 3 };
        const byX = (a, b) => a.x - b.x, bySection = (a, b) => rank[a.label.replace(/\d+$/, '')] - rank[b.label.replace(/\d+$/, '')] || byX(a, b);
        const high = people.filter(q => kind(q) === 'high').sort(bySection), low = people.filter(q => kind(q) === 'low').sort(bySection);
        const back = q => P(q.x + (side === 1 ? BACK.x : -BACK.x), q.y + BACK.y);
        return [{ members: high.map(q => q.label), shape: dots(along([from, to], high.length).sort(byX)), assign: 'list-order', name: `Ridge ${side}` },
          { members: low.map(q => q.label), shape: dots(along([back(from), back(to)], low.length).sort(byX)), assign: 'list-order', name: `Ridge ${side}` }];
      };
      await place(3, [
        ...await ridge(1, RIDGE[0], RIDGE[1]),
        ...await ridge(2, mirror(RIDGE[1]), mirror(RIDGE[0])),
        drums({ type: 'block', center: P(50, 29), columns: 5, interval: '2 steps' }, { assign: 'battery', name: 'Core' }),
        sabres(dots([33, 35, 37, 39].flatMap(y => [P(46.5, y), P(53.5, y)])), { name: 'Crack' }),
        rifles(line(P(34, 39), P(42, 41), { mirror: true }), { name: 'Scree' }),
        { members: 'Front flags', shape: line(P(12, 31), P(20, 35.5), { mirror: true }), name: 'Scree' },
        { members: 'Back flags', shape: line(P(24, 9.5), P(42, 13.5), { mirror: true }), name: 'Strata' },
      ]);
      // The crack and the rifles go first; the crust's front slides out past the ends of the ridge all set long.
      await schedule(3, 'Guard · sabres', 'window', { start: 0, end: 9 });
      await schedule(3, 'Guard · rifles', 'window', { start: 0, end: 8 });
      await notes(3, 'Music: the A theme, first phrase: the brass melody at forte over a driving battery, a passing phrase. Drill: each plate tilts up into one side of a ridge two ranks deep (mellophones and sopranos along the crest, low brass behind), the two sides climbing from their outer ends at the front hash to a peak upfield at the 50, so from the box the land rises into a mountain from the 21 to the 79; the battery gathers in a block under the peak, between the two sides, and the sabres carry the gap on toward the audience as an open crack; the rifles drop first, as scree in front of each side near the crack, while the front of the torn crust slides all the way out past the ridge\'s two ends and the back of it settles as strata behind.');
    }],
    [4, async () => {
      await add({ counts: 16, name: 'Plates' });
      // Each half of the ridge lies down flat about its outer end and settles back as one slab; Side 2 a little less, so the
      // two slabs' ranks sit half a rank apart for the collision.
      await transform(4, 'Brass 1', 'combined', { ops: [{ op: 'rotate', degrees: -TILT, pivot: RIDGE[0] }, { op: 'translate', back: 2.5, unit: 'yards' }] });
      await transform(4, 'Brass 2', 'combined', { ops: [{ op: 'rotate', degrees: TILT, pivot: mirror(RIDGE[0]) }, { op: 'translate', back: 1.25, unit: 'yards' }] });
      await transform(4, 'battery', 'translate', { back: 8.5, unit: 'yards' });
      // The battery drops back between the peaks before they swing down.
      await schedule(4, 'battery', 'window', { start: 0, end: 14 });
      await schedule(4, ['Brass 1', 'Brass 2'], 'window', { start: 6, end: 16 });
      await place(4, [
        sabres(dots([33, 35, 37, 39].flatMap(y => [P(49, y), P(51, y)])), { name: 'Rift line' }),
        rifles(line(P(39, 43.5), P(61, 43.5)), { name: 'Horizon' }),
        { members: 'Front flags', shape: { type: 'union', mirror: true, counts: [6], parts: [line(P(24, 43.5), P(34, 43.5))] }, name: 'Horizon' },
        { members: 'Back flags', shape: line(P(27, 6.5), P(45, 6.5), { mirror: true }), name: 'Mantle edge' },
      ]);
      await notes(4, 'Music: the A theme, second phrase: subito piano, the low brass and battery in a quiet groove; a 16-count build starts underneath. Drill: the ridge collapses: each side lies down flat about its outer end, its peak swinging down toward the audience, and settles back into a slab, the two slabs apart with an open rift between them at the 50; the rift runs on as one line through the field, the battery in a block behind it and the sabres in two files in front of it; the rifles and the front of the crust stretch into a horizon across the front, the back of the crust holds the mantle edge behind.');
    }],
    [5, async () => {
      await add({ counts: 16, name: 'Collide' });
      // The slabs' ranks sit half a rank apart, so they drive through each other rank between rank until they lie exactly across each other.
      const drive = Math.round((50 - (RIDGE[0].x + RIDGE_SPAN / 2)) * 100) / 100;
      await transform(5, 'Brass 1', 'translate', { side2: drive, forward: 7, unit: 'yards' });
      await transform(5, 'Brass 2', 'translate', { side1: drive, forward: 7, unit: 'yards' });
      await transform(5, 'battery', 'translate', { forward: 8, unit: 'yards' });
      await transform(5, 'Back flags', 'translate', { forward: 6, unit: 'yards' });
      await place(5, [
        sabres(dots([...along([P(47.5, 40.5), P(42.5, 42)], 4), ...along([P(52.5, 40.5), P(57.5, 42)], 4)]), { name: 'Spray' }),
        rifles(dots(along([P(39, 45.5), P(50, 44), P(61, 45.5)], 12)), { name: 'Buckle' }),
        { members: 'Front flags', shape: { type: 'union', mirror: true, counts: [6], parts: [line(P(25, 45.5), P(35.5, 44.5))] }, name: 'Buckle' },
      ]);
      await schedule(5, 'battery', 'late', { counts: 6 });
      await schedule(5, 'Guard · sabres', 'window', { start: 0, end: 8 });
      await notes(5, 'Music: the climax of A, fortissimo on beat 1 after the 16-count build. Drill: the plates slam into each other in contrary motion, fifteen yards each across the field and seven forward, the fastest move of the opener, and do not stop when they meet: their ranks sit half a rank apart, so they drive on through each other until the two plates lie exactly across each other, one solid band four ranks deep on the front hash from the 37 to the 63. The battery comes up behind once the plates have closed over the rift, the sabres are thrown out of the crack ahead of the band and splash open in front of it, the horizon buckles toward the audience, and the back of the crust follows the band up.');
    }],
    [6, async () => {
      await add({ arriveAt: { mark: 'Tremor' }, name: 'Tremor' });
      // The fused band springs apart into a seismograph across the field, one trace a side, each member to the nearest spot;
      // the battery steps back into the break.
      const band = await where(5, 'brass');
      const trace = side => {
        const who = band.filter(q => side === 1 ? q.x < 50 : q.x >= 50);
        return { members: who.map(q => q.label), shape: dots(traceDots(TRACES[side - 1], who.length)), assign: 'min-travel', name: `Trace ${side}` };
      };
      const tail = along([P(8, 31), P(10.5, 30), P(13, 32), P(15.5, 30.5), P(18.5, 31)], 6);
      await place(6, [
        trace(1), trace(2),
        sabres(line(P(44.75, 42.5), P(55.25, 42.5)), { name: 'Needle' }),
        rifles(line(P(20, 40.5), P(28, 43.5), { mirror: true }), { name: 'Frame' }),
        { members: 'Front flags', shape: dots([...tail, ...tail.map(mirror)]), name: 'Tails' },
        { members: 'Back flags', shape: line(P(23, 21), P(29, 14), { mirror: true }), name: 'Back shards' },
      ]);
      await transform(6, 'battery', 'translate', { back: 2, unit: 'yards' });
      await schedule(6, 'battery', 'window', { start: 0, end: 6 });
      await schedule(6, 'Guard · sabres', 'window', { start: 6, end: 16 });
      await notes(6, 'Music: the low brass rumble under a 16-count battery build into the meter change, landing on the first bar of the Tremor in 7/8 (2+2+3). Drill: the fused band springs apart in contrary motion, each half racing out toward its own side, and draws a seismograph across the field: one rank of brass in a jagged trace from the 21 to the 79 just behind the front hash, small tremors at the ends and spikes eight yards either way near the middle, broken at the 50, where the battery steps back into the break behind the line; the front flags run the trace on as flat tails out to the 8s, the rifles fan out to frame its two ends from the front, the sabres close into a short line in front of the break, and the back of the crust is flung back to the corners.');
    }],
    [7, async () => {
      await add({ counts: 28, name: 'Fracture' });
      // On each downbeat the line bends further toward the crescent to come (its ends curling back), its back spikes stretching deeper.
      const band = await where(6, 'brass'), tails = await where(6, 'Front flags');
      await place(7, [
        { members: band.map(q => q.label), shape: dots(band.map(q => bend(q, .6, .85, 1.3))), assign: 'list-order', name: 'Trace' },
        { members: tails.map(q => q.label), shape: dots(tails.map(q => bend(q, .6, .85, 1.3))), assign: 'list-order', name: 'Tails' },
        { ...blockOf(ranksOf(await where(6, 'battery'), q => q.y), P(50, 35.5)), name: 'Core' },
      ]);
      await schedule(7, 'brass', 'stabs', { hits: [0, 7, 14, 21], burst: 5 });
      await notes(7, 'Music: the Tremor, second phrase: the battery\'s 7/8 ostinato, featured, the brass stabbing on the downbeat of each bar. Drill: the battery steps forward through the break, in front of the brass either side of it, for its ostinato; round it the seismograph jolts on each downbeat, four bursts of five counts: the whole line bends a little further each time, its ends curling back toward the back corners, its back spikes stretching deeper and its forward spikes sinking toward the line, the flag tails curling with it; the rifles hold the corners and the sabres the front.');
    }],
    [8, async () => {
      await add({ arriveAt: { mark: 'Impact' }, name: 'Impact' });
      // Each rank spreads evenly along its own arc in the order it stood along the trace, Side 1 from the horn in to the crown
      // and Side 2 on out; the crown stays open for the battery.
      const band = await where(7, 'brass'), was = Object.fromEntries((await where(6, 'brass')).map(q => [q.label, q.x])), at = {};
      for (const k of Object.keys(ARCS)) for (const side of [1, 2]) {
        const rank = band.filter(q => rankOf(q.label) === k && (side === 1) === (was[q.label] < 50)).sort((a, b) => was[a.label] - was[b.label]);
        arc(EPI, ARCS[k], side === 1 ? HORN[0] - TAPER[k] : 180 - HORN[1], side === 1 ? HORN[1] : 180 - HORN[0] + TAPER[k], rank.length).forEach((pt, i) => { at[rank[i].label] = pt; });
      }
      await place(8, [
        { members: band.map(q => q.label), shape: dots(band.map(q => at[q.label])), assign: 'list-order', name: 'Impact' },
        { ...blockOf(ranksOf(await where(7, 'battery'), q => q.y), P(50, 34)), name: 'Core' },
        sabres(dots(arc(EPI, 36.5, 106, 74, 8)), { name: 'Rim' }),
        rifles(dots([...arc(EPI, 44, 140, 125, 6), ...arc(EPI, 44, 55, 40, 6)]), { name: 'Horn rim' }),
        { members: 'Front flags', shape: dots([...arc(EPI, 38.5, 146, 128, 6), ...arc(EPI, 38.5, 52, 34, 6)]), name: 'Front plate' },
        { members: 'Back flags', shape: dots([24, 25.6, 27.2, 28.8, 30.4, 32].flatMap(r => [polar(EPI, r, 146), polar(EPI, r, 34)])), name: 'Edges' },
      ]);
      await notes(8, 'Music: the Impact: back to 4/4 at 176, the full ensemble fortissimo on beat 1. Drill: the bent line snaps into four concentric arcs round one point behind the field, one thick crescent from the 24 to the 76, its horns tapering to points toward the back corners and its crown on the front hash, the two plates\' ranks alternating from the inside out; the battery drops back two steps into the crown and stands in it as the keystone, the brass either side of it; the sabres in an arc in front of the crown, the front of the crust and the rifles in two rims round the horns and the back of the crust along their ends.');
    }],
    [9, async () => {
      await add({ arriveAt: { mark: 'II. Drift' }, name: 'Shockwave' });
      const edges = await where(8, 'Back flags');
      // The keystone sinks back inside the wave and fans out, its front rank outermost, each rank keeping its order across the field.
      const core = ranksOf(await where(8, 'battery'), q => q.y);
      await place(9, [
        await outward(8, 'brass', EPI, { 29: 32, 30.5: 34.5, 32: 37.5, 33.5: 40.5 }, 'Shockwave'),
        { members: core.flat().map(q => q.label), shape: dots(core.flatMap((rank, i) => arc(EPI, [27, 25.5, 24, 22.5, 21][i], 97.5, 82.5, rank.length))), assign: 'list-order', name: 'Core' },
        sabres(dots(arc(EPI, 42.5, 104, 76, 8)), { name: 'Rim' }),
        rifles(dots([...arc(EPI, 49, 140, 125, 6), ...arc(EPI, 49, 55, 40, 6)]), { name: 'Horn rim' }),
        { members: 'Front flags', shape: dots([...arc(EPI, 44, 148, 132, 6), ...arc(EPI, 44, 48, 32, 6)]), name: 'Front plate' },
        { members: edges.map(q => q.label), shape: dots(edges.map(q => P(EPI.x + (q.x - EPI.x) * 1.2, EPI.y + (q.y - EPI.y) * 1.2))), assign: 'list-order', name: 'Edges' },
      ]);
      // The wave runs outward from the point of impact, each ring just after the one inside it.
      await schedule(9, 'battery', 'window', { start: 0, end: 13 });
      await schedule(9, LOW, 'window', { start: 1, end: 12 });
      await schedule(9, [...HIGH, 'Back flags'], 'window', { start: 2, end: 14 });
      await schedule(9, ['Front flags', 'Guard · rifles', 'Guard · sabres'], 'window', { start: 3, end: 16 });
      await notes(9, 'Music: the Impact chord rings for six bars and decays, then the Settle: a ritardando from 176 to 132 and a fermata (measures 39 and 40). Drill: the shockwave: every arc rolls straight outward from the point of impact, toward the audience and the sidelines, each arc a count after the one inside it, while the battery sinks back out of the crown and fans open inside the wave, the gaps between the arcs opening from a yard and a half to three yards as they go, until the outer arc\'s crown stands ten yards in front of the front hash; all of it lands within 16 counts, and the field holds still through the rest of the Impact, the Settle and the fermata.');
    }],
    // ===== II. Drift =====
    [10, async () => {
      await add({ counts: 32, name: 'Drift' });
      // Each plate turns along its rings away from the other, the two in contrary motion, until they part at the 50.
      // Each rank's place along its new ring follows its order round the crescent, Side 1 end first.
      const ring = await where(9, 'brass'), at = q => Math.atan2(q.y - EPI.y, q.x - EPI.x) / RAD, f = {};
      // The soloist's place is kept open at its ring's end by the channel, for its return.
      for (const k of Object.keys(DRIFT)) ring.filter(q => rankOf(q.label) === k && q.label !== 'M15').sort((a, b) => at(b) - at(a)).forEach((q, i, r) => { f[q.label] = k === rankOf('M15') ? (i + 1) / r.length : i / (r.length - 1); });
      f.M15 = 0;
      const spot = q => { const k = rankOf(q.label); return polar(SHORE, DRIFT[k], k[0] === '1' ? 155 - 58 * f[q.label] : 83 - 58 * f[q.label]); };
      await place(10, [
        { members: ring.map(q => q.label), shape: dots(ring.map(spot)), assign: 'list-order', name: 'Drift' },
        { ...blockOf(ranksOf(await where(9, 'battery'), q => Math.hypot(q.x - EPI.x, q.y - EPI.y)), P(50, 14)), name: 'Core' },
        sabres(dots([...along([P(48, 43), P(45.5, 47.5)], 4), ...along([P(52, 43), P(54.5, 47.5)], 4)]), { name: 'Funnel' }),
        rifles(dots([...along([P(30, 42), P(37, 45)], 6), ...along([P(70, 42), P(63, 45)], 6)]), { name: 'Shore' }),
        { members: 'Front flags', shape: line(P(16, 37), P(28, 41.5), { mirror: true }), name: 'Sea' },
        { members: 'Back flags', shape: line(P(26, 8), P(42, 8), { mirror: true }), name: 'Far shore' },
      ]);
      await call('dots_set', { session, set: 10, dots: { M15: SOLO } });
      // Each ring follows its arc in to its new radius instead of cutting the chord across the rings inside it.
      const after = Object.fromEntries((await where(10, 'brass')).map(q => [q.label, q])), bulges = {};
      for (const q of ring) {
        const b = after[q.label], len = Math.hypot(b.x - q.x, b.y - q.y);
        if (q.label === 'M15' || len < .5) continue;
        const r = (Math.hypot(q.x - EPI.x, q.y - EPI.y) + Math.hypot(b.x - EPI.x, b.y - EPI.y)) / 2, v = polar(EPI, r, (at(q) + at(b)) / 2);
        const k = Math.round(((v.x - (q.x + b.x) / 2) * -(b.y - q.y) + (v.y - (q.y + b.y) / 2) * (b.x - q.x)) / len * 2) / 2;
        if (k) (bulges[k] ??= []).push(q.label);
      }
      for (const [k, who] of Object.entries(bulges)) await call('path_curve', { session, set: 10, members: who.join(', '), bulge: Number(k) });
      await schedule(10, 'Back flags', 'window', { start: 0, end: 12 });
      await schedule(10, 'Guard · rifles', 'window', { start: 0, end: 20 });
      await schedule(10, 'Guard · sabres', 'window', { start: 10, end: 24 });
      // The soloist rides its ring out only once the rings round it are under way.
      await schedule(10, 'M15', 'window', { start: 8, end: 24 });
      await notes(10, 'Music: the ballad at 60, first phrase: a mellophone solo, pianissimo, over held low brass and the pit. Drill: the rings drift apart in contrary motion, slowly: the Side 1 plate\'s two rings turn toward Side 1 and the Side 2 plate\'s toward Side 2, so the plates slide out from across each other and part at the 50, each ring following its arc as it settles in toward the point, leaving a channel between them, the Side 2 half standing a yard and a half farther out, offset along the fault; the soloist rides the outer ring from the Side 1 end and steps out of the channel\'s mouth to the front, framed by the sabres; the battery draws back into a block behind the channel, the flags lie out as the sea in front and the far shore behind.');
    }],
    [11, async () => {
      await add({ counts: 24, name: 'Open' });
      // The two plates swing open about their ends at the channel like a pair of doors, their outer ends coming forward.
      const now = await where(10, 'brass'), pivot1 = polar(SHORE, 26, 97), pivot2 = polar(SHORE, 27.5, 83);
      const swing = q => q.label === 'M15' ? turn(polar(SHORE, DRIFT['2high'], 83), pivot2, 35) : rankOf(q.label)[0] === '1' ? turn(q, pivot1, -35) : turn(q, pivot2, 35);
      await place(11, [
        { members: now.map(q => q.label), shape: dots(now.map(swing)), assign: 'list-order', name: 'Open' },
        // The funnel's two legs swing up into one arc across the channel's mouth, facing the box.
        { members: (await where(10, 'Guard · sabres')).sort((a, b) => a.x - b.x).map(q => q.label), assign: 'list-order', name: 'Channel mouth', shape: dots(arc(P(50, 27), 14, 113, 67, 8)) },
      ]);
      await schedule(11, 'M15', 'window', { start: 0, end: 8 });
      await schedule(11, 'Guard · sabres', 'window', { start: 8, end: 24 });
      await transform(11, 'battery', 'translate', { forward: 8, unit: 'yards' });
      await notes(11, 'Music: the ballad\'s second phrase: the full brass take the melody and swell to the climax of the ballad, forte, then ease. Drill: the two plates swing open about their ends at the channel like a pair of doors, in contrary motion, their outer ends sweeping fifteen yards forward from the back corners, until each plate is a bow curving toward the audience from the sideline to the channel; the soloist steps back into the outer ring first, then the sabres sweep up into one arc across the mouth of the channel, facing the box, for their feature, and the battery moves up behind the channel.');
    }],
    [12, async () => {
      await add({ arriveAt: { mark: 'Still' }, name: 'Still' });
      await transform(12, 'Brass 1', 'translate', { side2: 1, unit: 'yards' });
      await transform(12, 'Brass 2', 'translate', { side1: 1, unit: 'yards' });
      // The arc files back into the channel from its middle out, the innermost pair deepest, down the middle of the channel.
      const mouth = (await where(11, 'Guard · sabres')).sort((a, b) => Math.abs(a.x - 50) - Math.abs(b.x - 50) || a.x - b.x);
      await place(12, [{ members: mouth.map(q => q.label), assign: 'list-order', name: 'Crack', shape: dots(along([P(50, 31), P(50, 41.5)], 8)) }]);
      await notes(12, 'Music: the end of the ballad: a diminuendo into the Still, a ritardando from 60 to 50 and a fermata on the last chord. Drill: the two bows drift a yard toward each other and close the channel down to a crack, one file of sabres, as the sabres\' arc folds back into it from its middle out; then the whole field holds, still, through the ritardando and the fermata: one land again, two bows joined at the 50.');
    }],
    // ===== III. Rupture =====
    [13, async () => {
      await add({ arriveAt: { mark: 'III. Rupture', measure: 5 }, name: 'Rupture' });
      // Each bow tears at its middle into an outer and an inner shard, every shard keeping its two ranks.
      const shards = [[], [], [], []];
      for (const side of [1, 2]) {
        const people = await where(12, brassOf(side));
        for (const row of ['high', 'low']) {
          const r = people.filter(q => rankOf(q.label) === `${side}${row}`).sort((a, b) => a.x - b.x), h = r.length / 2;
          shards[side === 1 ? 0 : 2].push(...r.slice(0, h));
          shards[side === 1 ? 1 : 3].push(...r.slice(h));
        }
      }
      await call('groups_set', { session, groups: Object.fromEntries(shards.map((g, k) => [`Shard ${k + 1}`, g.map(q => q.label).join(', ')])) });
      // The outer shards fall back toward the back corners, the inner ones are thrown forward to the front corners, each tipping away from the tear.
      const throws = [[-15, P(-2.5, -4.5)], [15, P(-4, 6.5)], [-15, P(4, 6.5)], [15, P(2.5, -4.5)]];
      const moved = shards.flatMap((g, k) => { const c = centroid(g), [deg, d] = throws[k]; return g.map(q => { const t = turn(q, c, deg); return { label: q.label, at: P(t.x + d.x, t.y + d.y) }; }); });
      await place(13, [
        { members: moved.map(q => q.label), shape: dots(moved.map(q => q.at)), assign: 'list-order', name: 'Shards' },
        { ...blockOf(ranksOf(await where(12, 'battery'), q => q.y), P(50, 29)), name: 'Core' },
        // The file fans round the front of the core, its front members to the middle of the rim and its back ones to the ends.
        { members: (await where(12, 'Guard · sabres')).sort((a, b) => b.y - a.y).map(q => q.label), assign: 'list-order', name: 'Magma rim',
          shape: dots([3, 4, 2, 5, 1, 6, 0, 7].map(i => arc(P(50, 29), 5.5, 10, 170, 8)[i])) },
        rifles(line(P(27, 47), P(37, 48.5), { mirror: true }), { name: 'Front edge' }),
        { members: 'Back flags', shape: line(P(44, 21), P(36, 11), { mirror: true }), name: 'Magma' },
      ]);
      await schedule(13, 'all', 'late', { counts: 8 });
      await schedule(13, 'Guard · sabres', 'window', { start: 8, end: 23 });
      await notes(13, 'Music: the Rupture: the held chord breaks into 6/8 at 120 (dotted quarter), the battery erupting under brass hits, four bars of build landing on measure 63, fortissimo. Drill: the field holds through the fermata, then the land ruptures in eight steps: each bow tears at its middle, the outer halves falling back toward the back corners and the inner halves thrown forward and out, every shard tipping away from the tear, so the four shards fly apart in an X; the battery bursts up through the tear into the centre, the molten core, the sabres ring the front of it and the back of the crust pours down behind it as magma.');
    }],
    [14, async () => {
      await add({ counts: 24, name: 'Tumble' });
      await place(14, [
        await shardsAt(0),
        { ...blockOf(ranksOf(await where(13, 'battery'), q => q.y), CORE), name: 'Core' },
        sabres(dots(arc(CORE, 6.5, 10, 170, 8)), { name: 'Magma rim' }),
        { members: 'Back flags', shape: dots([...RANGE, ...RANGE.map(mirror)]), name: 'Far range' },
        { members: 'Front flags', shape: dots(await foothills(0)), name: 'Foothills' },
      ]);
      await notes(14, 'Music: the Rupture, second phrase: the 6/8 groove locks in, the brass trading hits with the battery, forte. Drill: the four shards tumble in place in contrary motion, each turning about its own centre and each turning the opposite way to its neighbour: the outer shards tip up toward the middle, the inner ones tip down toward the audience, so four slanted strokes stand where the X was; the core sinks back into the tear with the sabres wrapped round its front, the back flags gather into a ridge far behind each side and the front flags run on from the foot of each outer stroke toward the front corners.');
    }],
    [15, async () => {
      await add({ counts: 24, name: 'Drift' });
      // The sabres open the crack ahead of the strokes (outer ones to its back, inner ones to its front), so the strokes close behind them.
      const rim = (await where(14, 'Guard · sabres')).sort((a, b) => Math.abs(b.x - 50) - Math.abs(a.x - 50));
      const crack = side => rim.filter(q => side ? q.x < 50 : q.x > 50).map((q, i) => ({ label: q.label, at: P(side ? 49.25 : 50.75, 36 + 1.5 * i) }));
      const files = [...crack(true), ...crack(false)];
      await place(15, [await shardsAt(.45), { members: 'Front flags', shape: dots(await foothills(.45)), name: 'Foothills' },
        { members: files.map(q => q.label), shape: dots(files.map(q => q.at)), assign: 'list-order', name: 'Crack' }]);
      await notes(15, 'Music: the Rupture, third phrase: the build to the Faultline starts, a long crescendo over a battery ostinato. Drill: the four strokes slide toward each other without turning, the inner ones drawing back from the audience and in, the outer ones in from the corners, closing nearly half the gaps between them; the sabres run forward off the core and open a crack at the 50 in front of where the valley will be, two files, ahead of the strokes; the foothill flags travel with the outer strokes, and the battery and the ridges hold.');
    }],
    [16, async () => {
      await add({ arriveAt: { mark: 'Faultline' }, name: 'Twin peaks' });
      await place(16, [
        await shardsAt(1),
        { members: 'Front flags', shape: dots(await foothills(1)), name: 'Foothills' },
        rifles(line(P(32.5, 40), P(44, 40), { mirror: true }), { name: 'Front of the peaks' }),
      ]);
      await notes(16, 'Music: the Faultline: the 5/4 at 168 breaks in on a fortissimo downbeat. Drill: the four strokes slam together into twin peaks, an M across the field: the outer strokes climb from the front to the two peaks, the inner ones fall from the peaks to a crack at the 50, the high brass on the audience side of every stroke; the slide finishes faster than it began (the second half of the travel in the same eight steps), so it lands on the downbeat; the battery holds behind the valley between the peaks, the two files of sabres hold the crack in front of it, the rifles step in across the front of each peak and the foothill flags run down to the front corners, a ridge of flags behind each peak.');
    }],
    [17, async () => {
      await add({ arriveAt: { mark: 'Convergence' }, name: 'Slip' });
      // Each half of the M with every guard member on its side of the fault.
      const guard = await where(16, ['Front flags', 'Guard · rifles', 'Guard · sabres']), side = w => guard.filter(q => w ? q.x < 50 : q.x > 50).map(q => q.label);
      const ridge = await where(16, 'Back flags'), far = w => ridge.filter(q => w ? q.x < 50 : q.x > 50).map(q => q.label).join(', ');
      await call('groups_set', { session, groups: { West: ['Shard 1', 'Shard 2', ...side(true)].join(', '), East: ['Shard 3', 'Shard 4', ...side(false)].join(', '), 'West ridge': far(true), 'East ridge': far(false) } });
      await transform(17, 'West', 'translate', { back: 6, unit: 'yards' });
      await transform(17, 'East', 'translate', { forward: 4, unit: 'yards' });
      // The far ridges slip with their halves and drift apart toward the sidelines.
      await transform(17, 'West ridge', 'translate', { back: 6, side1: 5, unit: 'yards' });
      await transform(17, 'East ridge', 'translate', { forward: 4, side2: 5, unit: 'yards' });
      await transform(17, 'battery', 'translate', { back: 4.5, unit: 'yards' });
      // Everyone moves only on the four stabs, three counts on each downbeat, and freezes for the rest of the bar.
      await schedule(17, 'all', 'stabs', { hits: [0, 5, 10, 15], burst: 3 });
      await notes(17, 'Music: the Faultline, four bars of 5/4 at 168: a grinding ostinato in the low brass and battery under a brass stab on each downbeat, building bar by bar. Drill: strike-slip: the M tears at the valley and its two halves grind past each other in contrary motion, moving only on the stabs, three counts on each downbeat, frozen through the rest of the bar: over the four stabs the Side 1 half slides six yards back and the Side 2 half four yards forward, ten yards of shear along the fault, every guard member riding with its half, so the two files of sabres in the crack shear apart; the far ridges of flags drift apart toward the sidelines on the same stabs and the battery drops back between the peaks.');
    }],
    [18, async () => {
      await add({ counts: 24, name: 'Wedge' });
      // High brass on each arm's line and low brass a rank inside it; the rifles at the point, the sabres a rank behind them,
      // the front flags running each arm on past the brass and the back flags lining its inside.
      const [brass, rif, sab, front, back] = await Promise.all(['brass', 'Guard · rifles', 'Guard · sabres', 'Front flags', 'Back flags'].map(g => where(17, g)));
      const rank = r => brass.filter(q => rankOf(q.label).endsWith(r));
      await place(18, [1, 2].flatMap(side => [
        armOf(rank('high'), side, spots(20, 9.9, 1.25), 'Wedge'),
        armOf(rank('low'), side, spots(22, 8.35, 1.25, 2.4), 'Wedge'),
        armOf(rif, side, spots(6, .9, 1.5), 'Spearhead'),
        armOf(sab, side, spots(4, 2.35, 1.5, 2.4), 'Spearhead'),
        armOf(front, side, spots(6, 35.15, 1.5), 'Arm ends'),
        armOf(back, side, spots(6, 16, 2.5, 5.4), 'Lining'),
      ]).concat({ ...blockOf(ranksOf(await where(17, 'battery'), q => q.y), P(50, 28)), name: 'Core' }));
      await notes(18, 'Music: Convergence at 184: the full ensemble in a six-bar crescendo, the opening chorale returning in the brass over the battery. Drill: the two halves converge into one wedge aimed at the audience: each half of the M swings round into one arm, the point on the 50 nearly six yards in front of the front hash and the arms running back toward the back corners at thirty degrees, out to the 13s; the high brass stand on each arm\'s line with the low brass a rank inside it, the rifles form the point itself with the sabres a rank behind them, the front flags run on from the brass to the end of each arm, the back flags line the inside of the arms and the battery stands inside the wedge behind its point.');
    }],
    [19, async () => {
      await add({ arriveAt: { mark: 'Final' }, name: 'Drive' });
      await transform(19, ['brass', 'Guard · flags', 'Guard · rifles', 'Guard · sabres'], 'translate', { forward: 8, unit: 'yards' });
      await transform(19, 'battery', 'translate', { forward: 7.5, unit: 'yards' });
      await notes(19, 'Music: the last two bars of the Convergence, fortissimo, the push into the Final. Drill: the whole wedge drives eight yards at the audience in eight counts, everyone together (the battery seven and a half), its point stopping six and a half yards from the front sideline.');
    }],
    [20, async () => {
      await add({ counts: 16, name: 'Release' });
      // Each arm, guard and all, turns forward about the point until it lies along the front.
      const arm = async west => (await where(19, ['brass', 'Guard · flags', 'Guard · rifles', 'Guard · sabres'])).filter(q => west ? q.x < 50 : q.x > 50).map(q => q.label);
      const pivot = P(W_PT.x, W_PT.y + 8);
      await transform(20, await arm(true), 'rotate', { degrees: -W_DEG, pivot });
      await transform(20, await arm(false), 'rotate', { degrees: W_DEG, pivot });
      await notes(20, 'Music: the Final, four bars: the chorale\'s last phrase broadens over a battery crescendo into the last chord, which lands at the end of the fourth bar and is held to the cutoff. Drill: the release: both arms swing forward thirty degrees about the point together, the far ends travelling twenty-two yards in the sixteen counts, until the wedge has opened into one company front from the 7 to the 7, six yards from the front sideline: high brass in front and low brass behind, the rifles and sabres at its centre and the front flags at its ends, the back flags a rank behind the brass and the battery holding behind the centre; the line lands on the last chord and freezes through the cutoff.');
    }],
  ]);
  if (complete) await cleanUp(call, session, 6);
  return { session, review: { sets: [1, 3, 5, 8, 10, 13, 16, 19], moves: [5, 8, 13, 18], gifs: [18] } };
}, { profile: 'dci-world-class', features: [{ sets: [10], members: 'M15' }] });
