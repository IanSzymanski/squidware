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
// Sections in blocks inside each half of the land, from the sideline in toward the seam.
const LAND_ORDER = { 1: [['Sopranos', 'Mellophones'], ['Trombones', 'Baritones', 'Euphoniums', 'Tubas']] };
LAND_ORDER[2] = LAND_ORDER[1].map(x => [...x].reverse());
/** A zigzag of height h forward of the line, peaking at x0 and every period yards from it. */
const zig = (x0, period, h) => x => { const g = (((x - x0) / period) % 1 + 1) % 1; return h * (1 - 2 * Math.min(g, 1 - g)); };
const TRACE = zig(40.67, 28 / 3, 3), TRACE_FLIP = zig(43, 14, 3);
// The impact and its shockwave are concentric about one point behind the band, so the wave rolls toward the audience.
const EPI = P(50, 6);
// The ballad's rings once the plates have parted (Side 2 two yards farther out), and the soloist's spot in front of the channel.
const DRIFT = { '1low': 24.5, '1high': 27, '2low': 26.5, '2high': 29 }, SOLO = P(50, 41);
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
// The Faultline's slip, and the wedge: each outer stroke folded in front of its inner neighbour (4.6 yd in front of it and 3 yd
// nearer the point), so each arm is four ranks deep along the inner stroke's line.
const SLIP = 3, U_B = P(Math.cos(41 * RAD), Math.sin(41 * RAD)), N_B = P(-Math.sin(41 * RAD), Math.cos(41 * RAD));
const W_OFF = P(4.6 * N_B.x + 3 * U_B.x, 4.6 * N_B.y + 3 * U_B.y);
/** n spots a side along the Side 1 arm's line, ahead of the inner stroke by `ahead` yd, from `from` to `to` yd along it past
 * the arm's back end (shifted by off), and their mirror images. */
const armLine = (ahead, from, to, n, off = P(0, 0)) => {
  const at = t => P(B_TOP.x + off.x + ahead * N_B.x + t * U_B.x, B_TOP.y + off.y + ahead * N_B.y + t * U_B.y);
  const side = along([at(from), at(to)], n);
  return [...side, ...side.map(mirror)];
};
// The ridge's Side 1 crest from its outer end to the peak; Side 2 mirrors it. Its low rank stands 2.5 yd behind.
const RIDGE = [P(24.6, 23.2), P(46.5, 28.5)], TILT = Math.atan2(RIDGE[1].y - RIDGE[0].y, RIDGE[1].x - RIDGE[0].x) / RAD;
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
  /** The wedge: the inner strokes on their lines in the M, each outer stroke folded in front of its neighbour, ranks in the
   * order they stood (each outer stroke's foot goes to the back end of its new place, its peak end to the point). */
  const wedge = async () => {
    const { members, shape: { points } } = await shardsAt(1), at = Object.fromEntries(members.map((m, i) => [m, points[i]]));
    const g = await Promise.all([1, 2, 3, 4].map(k => where(13, `Shard ${k}`)));
    g.forEach((shard, k) => {
      if (k === 1 || k === 2) return;
      const [a, b] = k === 0 ? [B_TOP, VALLEY].map(q => P(q.x + W_OFF.x, q.y + W_OFF.y)) : [VALLEY, B_TOP].map(q => mirror(P(q.x + W_OFF.x, q.y + W_OFF.y)));
      const back = behind(k === 0 ? 41 : -41), rank = r => shard.filter(q => rankOf(q.label).endsWith(r)).sort((p, q) => p.x - q.x);
      along([a, b], rank('high').length).forEach((q, i) => { at[rank('high')[i].label] = q; });
      along([P(a.x + back.x, a.y + back.y), P(b.x + back.x, b.y + back.y)], rank('low').length).forEach((q, i) => { at[rank('low')[i].label] = q; });
    });
    return { members, shape: dots(members.map(m => at[m])), assign: 'list-order', name: 'Wedge' };
  };
  /** The guard on one side of the 50 in a set. */
  const westOf = async (set, west = true) => (await where(set, ['Guard · flags', 'Guard · rifles'])).filter(q => west ? q.x < 50 : q.x > 50).map(q => q.label);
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
    { label: 'Final', measures: 2, tempo: 184 },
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
      const BACK = P(.59, -2.43);
      const ridge = async (side, from, to) => {
        const people = await where(2, brassOf(side)), kind = q => /^(S|M)\d/.test(q.label) ? 'high' : 'low';
        // Sections in blocks from the sideline in, each section in the order its people stand.
        const rank = side === 1 ? { S: 0, M: 1, TB: 0, BR: 1, E: 2, T: 3 } : { M: 0, S: 1, T: 0, E: 1, BR: 2, TB: 3 };
        const byX = (a, b) => a.x - b.x, bySection = (a, b) => rank[a.label.replace(/\d+$/, '')] - rank[b.label.replace(/\d+$/, '')] || byX(a, b);
        const high = people.filter(q => kind(q) === 'high').sort(bySection), low = people.filter(q => kind(q) === 'low').sort(bySection);
        const back = q => P(q.x + (side === 1 ? BACK.x : -BACK.x), q.y + BACK.y);
        return [{ members: high.map(q => q.label), shape: dots(along([from, to], high.length).sort(byX)), assign: 'list-order', name: `Ridge ${side}` },
          { members: low.map(q => q.label), shape: dots(along([back(from), back(to)], low.length).sort(byX)), assign: 'list-order', name: `Ridge ${side}` }];
      };
      await place(3, [
        ...await ridge(1, RIDGE[0], RIDGE[1]),
        ...await ridge(2, mirror(RIDGE[1]), mirror(RIDGE[0])),
        drums({ type: 'block', center: P(50, 22), columns: 5, interval: '2 steps' }, { assign: 'battery', name: 'Core' }),
        sabres(dots([31, 33, 35, 37].flatMap(y => [P(46.5, y), P(53.5, y)])), { name: 'Crack' }),
        rifles(line(P(34, 35.5), P(42, 38.5), { mirror: true }), { name: 'Scree' }),
        { members: 'Front flags', shape: line(P(21, 28), P(31.5, 32), { mirror: true }), name: 'Scree' },
        { members: 'Back flags', shape: line(P(24, 9.5), P(42, 13.5), { mirror: true }), name: 'Strata' },
      ]);
      // The crack and the crust's slide open first, then the rifles drop in behind it.
      await schedule(3, ['Front flags', 'Guard · sabres'], 'window', { start: 0, end: 9 });
      await schedule(3, 'Guard · rifles', 'window', { start: 8, end: 16 });
      await notes(3, 'Music: the A theme, first phrase: the brass melody at forte over a driving battery, a passing phrase. Drill: each plate tilts up into one side of a ridge two ranks deep (mellophones and sopranos along the crest, low brass behind), the two sides rising to a peak at the 50 toward the audience; the battery gathers in a block behind the peak, each drum section in its own rank, and the sabres carry the gap between the two sides on toward the audience as an open crack; the torn crust slides down the front slopes as scree (flags first, then the rifles nearer the peak) and settles as strata behind.');
    }],
    [4, async () => {
      await add({ counts: 16, name: 'Plates' });
      // Each half of the ridge lies down flat about its outer end and sinks back as one slab; Side 2 a little less, so the
      // two slabs' ranks sit half a rank apart for the collision.
      await transform(4, 'Brass 1', 'combined', { ops: [{ op: 'rotate', degrees: -TILT, pivot: RIDGE[0] }, { op: 'translate', back: 4, unit: 'yards' }] });
      await transform(4, 'Brass 2', 'combined', { ops: [{ op: 'rotate', degrees: TILT, pivot: mirror(RIDGE[0]) }, { op: 'translate', back: 2.75, unit: 'yards' }] });
      await transform(4, 'battery', 'translate', { back: 9.5, unit: 'yards' });
      await place(4, [
        sabres(dots([26, 28, 30, 32].flatMap(y => [P(49, y), P(51, y)])), { name: 'Rift line' }),
        rifles(line(P(39, 41.5), P(61, 41.5)), { name: 'Horizon' }),
        { members: 'Front flags', shape: { type: 'union', mirror: true, counts: [6], parts: [line(P(26, 41.5), P(36, 41.5))] }, name: 'Horizon' },
        { members: 'Back flags', shape: line(P(27, 6.5), P(45, 6.5), { mirror: true }), name: 'Mantle edge' },
      ]);
      await notes(4, 'Music: the A theme, second phrase: subito piano, the low brass and battery in a quiet groove; a 16-count build starts underneath. Drill: the ridge collapses: each side lies down flat about its outer end and sinks back into a slab at the back hash, the two slabs apart with an open rift between them; the rift runs on as one line through the field, the battery in a block behind it and the sabres in front of it; the rifles and the front of the crust stretch into a horizon across the front, the back of the crust holds the mantle edge behind.');
    }],
    [5, async () => {
      await add({ counts: 16, name: 'Collide' });
      // The slabs' ranks sit half a rank apart, so they drive through each other rank between rank until they lie exactly across each other.
      const drive = Math.round((50 - (RIDGE[0].x + RIDGE_SPAN / 2)) * 100) / 100;
      await transform(5, 'Brass 1', 'translate', { side2: drive, forward: 4, unit: 'yards' });
      await transform(5, 'Brass 2', 'translate', { side1: drive, forward: 4, unit: 'yards' });
      await transform(5, 'battery', 'translate', { forward: 4, unit: 'yards' });
      await transform(5, 'Back flags', 'translate', { forward: 6, unit: 'yards' });
      await place(5, [
        sabres(dots(arc(P(50, 18), 11.5, 60, 120, 8)), { name: 'Spray' }),
        rifles(dots(along([P(39, 41.5), P(50, 39.5), P(61, 41.5)], 12)), { name: 'Buckle' }),
        { members: 'Front flags', shape: { type: 'union', mirror: true, counts: [6], parts: [line(P(27, 43), P(37.5, 42))] }, name: 'Buckle' },
      ]);
      await schedule(5, 'battery', 'late', { counts: 6 });
      await schedule(5, 'Guard · sabres', 'window', { start: 0, end: 8 });
      await notes(5, 'Music: the climax of A, fortissimo on beat 1 after the 16-count build. Drill: the plates slam into each other in contrary motion, fourteen yards each across the field and four forward, the fastest move of the opener, and do not stop when they meet: their ranks sit half a rank apart, so they drive on through each other until the two plates lie exactly across each other, one solid band four ranks deep between the 40s. The battery comes up behind once the plates have closed over the rift, the sabres are thrown up in front, the horizon buckles back toward the band, and the back of the crust follows it up.');
    }],
    [6, async () => {
      await add({ arriveAt: { mark: 'Tremor' }, name: 'Tremor' });
      // Every file moves forward together, so the four ranks stay a rank apart while the band buckles.
      const band = await where(5, 'brass');
      await place(6, [
        { members: band.map(q => q.label), shape: dots(band.map(q => P(q.x, q.y + 3 + TRACE(q.x)))), assign: 'list-order', name: 'Trace' },
        sabres(dots(along([P(44.75, 33), P(55.25, 33)], 8)), { name: 'Fissure' }),
        rifles(dots([...along([P(31, 39), P(41, 42)], 6), ...along([P(69, 39), P(59, 42)], 6)]), { name: 'Front shards' }),
        { members: 'Front flags', shape: line(P(23, 36.5), P(31, 41.5), { mirror: true }), name: 'Corner shards' },
        { members: 'Back flags', shape: line(P(23, 21), P(29, 14), { mirror: true }), name: 'Back shards' },
      ]);
      await transform(6, 'battery', 'translate', { forward: 3, unit: 'yards' });
      await notes(6, 'Music: the low brass rumble under a 16-count battery build into the meter change, landing on the first bar of the Tremor in 7/8 (2+2+3). Drill: the band surges three yards toward the audience and buckles as it comes: every file lands forward by its own amount, so the band becomes a jagged trace of three peaks across the field, like a seismograph; the battery follows it up; the crust is flung outward, rifle shards to the front corners, flags to all four corners, and the sabres split the field across the front.');
    }],
    [7, async () => {
      await add({ counts: 28, name: 'Fracture' });
      const band = await where(6, 'brass'), core = await where(6, 'battery');
      await place(7, [
        { members: band.map(q => q.label), shape: dots(band.map(q => P(q.x, q.y - TRACE(q.x) + TRACE_FLIP(q.x)))), assign: 'list-order', name: 'Trace' },
        { members: core.map(q => q.label), shape: dots(core.map(q => P(50 + (q.x - 50) * 1.3, q.y))), assign: 'list-order', name: 'Core' },
        rifles(dots(arc(P(50, 26), 17, 60, 120, 12)), { name: 'Rifle feature' }),
      ]);
      await schedule(7, 'brass', 'stabs', { hits: [0, 7, 14, 21], burst: 5 });
      await notes(7, 'Music: the Tremor, second phrase: a rifle feature over the battery\'s 7/8 ostinato, the brass stabbing on the downbeat of each bar. Drill: the trace shudders into a new shape in four jolts, one on each downbeat: the three peaks drop back and two new ones rise between them, the middle of the band falling as its flanks climb, while the battery widens under it; the rifle shards converge from both corners into an arc front and centre for their feature.');
    }],
    [8, async () => {
      await add({ arriveAt: { mark: 'Impact' }, name: 'Impact' });
      // Each rank bends onto its own arc round the point of impact, every file keeping its place across the field, so ranks never cross.
      const band = await where(7, 'brass'), x0 = Math.min(...band.map(q => q.x)), x1 = Math.max(...band.map(q => q.x));
      const radius = { '1low': 19, '2low': 20.5, '1high': 22, '2high': 23.5 };
      const angle = x => 130 - 80 * (x - x0) / (x1 - x0);
      // The battery's five ranks fan out round the same point, snares outermost.
      const core = (await where(7, 'battery')).sort((a, b) => b.y - a.y), fan = [16.5, 15, 13.5, 12, 10.5];
      const ranks = [0, 5, 10, 15, 20].map((k, i) => core.slice(k, i < 4 ? k + 5 : undefined).sort((a, b) => a.x - b.x));
      await place(8, [
        { members: band.map(q => q.label), shape: dots(band.map(q => polar(EPI, radius[rankOf(q.label)], angle(q.x)))), assign: 'list-order', name: 'Impact' },
        { members: ranks.flat().map(q => q.label), shape: dots(ranks.flatMap((rank, i) => arc(EPI, fan[i], 104, 76, rank.length))), assign: 'list-order', name: 'Core' },
        sabres(dots(arc(EPI, 26.5, 106, 74, 8)), { name: 'Rim' }),
        rifles(dots(arc(EPI, 30, 110, 70, 12)), { name: 'Ground' }),
        { members: 'Front flags', shape: dots([...arc(EPI, 29, 140, 122, 6), ...arc(EPI, 29, 58, 40, 6)]), name: 'Front plate' },
        { members: 'Back flags', shape: dots([16, 17.8, 19.6, 21.4, 23.2, 25].flatMap(r => [polar(EPI, r, 138), polar(EPI, r, 42)])), name: 'Edges' },
      ]);
      await notes(8, 'Music: the Impact: back to 4/4 at 176, the full ensemble fortissimo on beat 1. Drill: the trace snaps into four concentric arcs round one point behind the band, the two plates\' ranks still alternating (Side 1, Side 2, Side 1, Side 2 from the inside out), every file keeping its place across the field so the arcs read as one thick crescent; the battery fans out inside it, five short arcs round the same point with the snares outermost; the sabres and the rifles in arcs in front, the front of the crust on the crescent\'s front corners and the back of the crust along its two edges.');
    }],
    [9, async () => {
      await add({ arriveAt: { mark: 'II. Drift' }, name: 'Shockwave' });
      const edges = await where(8, 'Back flags'), drums = await where(8, 'battery');
      // The battery's fan opens wider as it rolls out, each rank keeping its order across the field.
      const core = [16.5, 15, 13.5, 12, 10.5].map(r => drums.filter(q => Math.abs(Math.hypot(q.x - EPI.x, q.y - EPI.y) - r) < .5).sort((a, b) => a.x - b.x));
      await place(9, [
        await outward(8, 'brass', EPI, { 19: 22, 20.5: 24.5, 22: 27.5, 23.5: 30.5 }, 'Shockwave'),
        { members: core.flat().map(q => q.label), shape: dots(core.flatMap((rank, i) => arc(EPI, [19.5, 18, 16.5, 15, 13.5][i], 108, 72, rank.length))), assign: 'list-order', name: 'Core' },
        sabres(dots(arc(EPI, 33.5, 104, 76, 8)), { name: 'Rim' }),
        rifles(dots(arc(EPI, 37, 108, 72, 12)), { name: 'Ground' }),
        { members: 'Front flags', shape: dots([...arc(EPI, 36, 140, 124, 6), ...arc(EPI, 36, 56, 40, 6)]), name: 'Front plate' },
        { members: edges.map(q => q.label), shape: dots(edges.map(q => P(EPI.x + (q.x - EPI.x) * 1.3, EPI.y + (q.y - EPI.y) * 1.3))), assign: 'list-order', name: 'Edges' },
      ]);
      // The wave runs outward from the point of impact: the core moves first, each ring just after the one inside it.
      await schedule(9, 'battery', 'window', { start: 0, end: 10 });
      await schedule(9, LOW, 'window', { start: 1, end: 12 });
      await schedule(9, [...HIGH, 'Back flags'], 'window', { start: 2, end: 14 });
      await schedule(9, ['Front flags', 'Guard · rifles', 'Guard · sabres'], 'window', { start: 3, end: 16 });
      await notes(9, 'Music: the Impact chord rings for six bars and decays, then the Settle: a ritardando from 176 to 132 and a fermata (measures 39 and 40). Drill: the shockwave: every arc rolls straight outward from the point of impact, toward the audience and the sidelines, the battery first and each arc a count after the one inside it, the gaps between the arcs opening from a yard and a half to three yards as they go; all of it lands within 16 counts, and the field holds still through the rest of the Impact, the Settle and the fermata.');
    }],
    // ===== II. Drift =====
    [10, async () => {
      await add({ counts: 32, name: 'Drift' });
      // Each plate turns along its rings away from the other, the two in contrary motion, until they part at the 50.
      const ring = await where(9, 'brass'), at = q => Math.atan2(q.y - EPI.y, q.x - EPI.x) / RAD;
      const spot = q => { const k = rankOf(q.label), f = (130 - at(q)) / 80; return polar(EPI, DRIFT[k], k[0] === '1' ? 155 - 58 * f : 83 - 58 * f); };
      await place(10, [
        { members: ring.map(q => q.label), shape: dots(ring.map(spot)), assign: 'list-order', name: 'Drift' },
        { ...blockOf(ranksOf(await where(9, 'battery'), q => Math.hypot(q.x - EPI.x, q.y - EPI.y)), P(50, 14)), name: 'Core' },
        sabres(dots([...along([P(48, 43), P(45.5, 47.5)], 4), ...along([P(52, 43), P(54.5, 47.5)], 4)]), { name: 'Funnel' }),
        rifles(dots([...along([P(30, 42), P(37, 45)], 6), ...along([P(70, 42), P(63, 45)], 6)]), { name: 'Shore' }),
        { members: 'Front flags', shape: line(P(16, 37), P(28, 41.5), { mirror: true }), name: 'Sea' },
        { members: 'Back flags', shape: line(P(26, 8), P(42, 8), { mirror: true }), name: 'Far shore' },
      ]);
      await call('dots_set', { session, set: 10, dots: { M15: SOLO } });
      await schedule(10, 'Back flags', 'window', { start: 0, end: 12 });
      await schedule(10, 'Guard · rifles', 'window', { start: 0, end: 12 });
      await schedule(10, 'Guard · sabres', 'window', { start: 10, end: 24 });
      await notes(10, 'Music: the ballad at 60, first phrase: a mellophone solo, pianissimo, over held low brass and the pit. Drill: the rings drift apart in contrary motion, slowly: the Side 1 plate\'s two rings turn toward Side 1 and the Side 2 plate\'s toward Side 2, so the plates slide out from across each other and part at the 50, leaving a channel between them, the Side 2 half standing two yards farther out, offset along the fault; the soloist rides the outer ring from the Side 1 end and steps out of the channel\'s mouth to the front, framed by the sabres; the battery draws back into a block behind the channel, the flags lie out as the sea in front and the far shore behind.');
    }],
    [11, async () => {
      await add({ counts: 24, name: 'Open' });
      // The two plates swing open about their ends at the channel like a pair of doors, their outer ends coming forward.
      const now = await where(10, 'brass'), pivot1 = polar(EPI, 25.75, 97), pivot2 = polar(EPI, 27.75, 83);
      const swing = q => q.label === 'M15' ? turn(polar(EPI, DRIFT['2high'], 83), pivot2, 35) : rankOf(q.label)[0] === '1' ? turn(q, pivot1, -35) : turn(q, pivot2, 35);
      await place(11, [
        { members: now.map(q => q.label), shape: dots(now.map(swing)), assign: 'list-order', name: 'Open' },
        // The funnel's mouth leads the file in, so each leg turns straight down the channel without cutting a corner.
        { members: (await where(10, 'Guard · sabres')).sort((a, b) => Math.abs(a.x - 50) - Math.abs(b.x - 50) || a.x - b.x).map(q => q.label), assign: 'list-order', name: 'Channel',
          shape: dots([26.5, 29, 31.5, 34].flatMap(y => [P(49.25, y), P(50.75, y)])) },
      ]);
      await schedule(11, 'M15', 'window', { start: 0, end: 8 });
      await schedule(11, 'Guard · sabres', 'window', { start: 8, end: 24 });
      await transform(11, 'battery', 'translate', { forward: 8, unit: 'yards' });
      await notes(11, 'Music: the ballad\'s second phrase: the full brass take the melody and swell to the climax of the ballad, forte, then ease. Drill: the two plates swing open about their ends at the channel like a pair of doors, in contrary motion, their outer ends sweeping fifteen yards forward from the back corners, until each plate is a bow curving toward the audience from the sideline to the channel; the soloist steps back into the outer ring first, then the sabres file down the channel between the two bows for their feature, and the battery moves up behind it.');
    }],
    [12, async () => {
      await add({ arriveAt: { mark: 'Still' }, name: 'Still' });
      await transform(12, 'Brass 1', 'translate', { side2: 1, unit: 'yards' });
      await transform(12, 'Brass 2', 'translate', { side1: 1, unit: 'yards' });
      await place(12, [sabres(dots(along([P(50, 26.5), P(50, 37)], 8)), { name: 'Last crack' })]);
      await notes(12, 'Music: the end of the ballad: a diminuendo into the Still, a ritardando from 60 to 50 and a fermata on the last chord. Drill: the two bows drift a yard toward each other and close the channel down to one file of sabres, then the whole field holds, still, through the ritardando and the fermata: one land again, two bows joined at the 50 with a thin crack between them.');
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
        sabres(dots(arc(P(50, 29), 5.5, 10, 170, 8)), { name: 'Magma rim' }),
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
      await transform(17, 'West', 'translate', { back: SLIP, unit: 'yards' });
      await transform(17, 'East', 'translate', { forward: SLIP, unit: 'yards' });
      // The far ridges slip with their halves and drift apart toward the sidelines.
      await transform(17, 'West ridge', 'translate', { back: SLIP, side1: 5, unit: 'yards' });
      await transform(17, 'East ridge', 'translate', { forward: SLIP, side2: 5, unit: 'yards' });
      await transform(17, 'battery', 'translate', { back: 4.5, unit: 'yards' });
      await notes(17, 'Music: the Faultline, four bars of 5/4 at 168: a grinding ostinato in the low brass and battery under brass stabs, building. Drill: strike-slip: the M tears at the valley and its two halves grind past each other in contrary motion, slowly and evenly, the Side 1 half three yards back and the Side 2 half three yards forward, every guard member riding with its half, so the two files of sabres in the crack shear apart, while the far ridges of flags drift apart toward the sidelines; the battery drops back between the peaks.');
    }],
    [18, async () => {
      await add({ counts: 24, name: 'Fold' });
      await place(18, [
        await wedge(),
        { ...blockOf(ranksOf(await where(17, 'battery'), q => q.y), CORE), name: 'Core' },
        sabres(dots([41.5, 43].flatMap(y => [47.75, 49.25, 50.75, 52.25].map(x => P(x, y)))), { name: 'Spearhead' }),
        rifles(dots(armLine(2.5, 0, 9.6, 6, W_OFF)), { name: 'Arm front' }),
        { members: 'Front flags', shape: dots(armLine(0, -1.9, -11.4, 6, W_OFF)), name: 'Arm tails' },
        { members: 'Back flags', shape: dots(armLine(0, -1.9, -11.4, 6)), name: 'Arm tails' },
      ]);
      // The front flags wait for the outer strokes to fold past.
      await schedule(18, 'Front flags', 'window', { start: 8, end: 24 });
      await notes(18, 'Music: Convergence at 184: the full ensemble in a six-bar crescendo, the opening chorale returning in the brass over the battery. Drill: the halves grind back into line and the twin peaks fold: each outer stroke swings forward and in round the front of its neighbour until the two lie side by side as one arm of a wedge driving at the audience, four ranks deep with the high brass in front of each pair; the battery comes up inside the wedge behind its point, the sabres gather at the point, the rifles line the front of each arm and the flags run the arms on toward the back corners, so the wedge spans the field.');
    }],
    [19, async () => {
      await add({ arriveAt: { mark: 'Final' }, name: 'Drive' });
      await transform(19, ['brass', 'battery', 'Guard · flags', 'Guard · rifles'], 'translate', { forward: 6, unit: 'yards' });
      await place(19, [sabres(dots(Array.from({ length: 8 }, (_, i) => P(44.75 + 1.5 * i, 47.5))), { name: 'Spearhead' })]);
      await notes(19, 'Music: the Final: two bars of push to the last chord, fortissimo. Drill: the whole wedge drives six yards at the audience, everyone together, and the sabres fan out into one line across the front of its point.');
    }],
    [20, async () => {
      await add({ counts: 8, name: 'Release' });
      await transform(20, ['Shard 1', 'Shard 2', ...await westOf(19)], 'rotate', { degrees: -8, pivot: P(50, 45) });
      await transform(20, ['Shard 3', 'Shard 4', ...await westOf(19, false)], 'rotate', { degrees: 8, pivot: P(50, 45) });
      await notes(20, 'Music: the last chord, held and swelling to the cutoff. Drill: the wedge opens: both arms swing wider about its point, the far ends travelling most, while the point, the sabres and the battery hold; the picture freezes on the cutoff.');
    }],
  ]);
  if (complete) await cleanUp(call, session, 6);
  return { session, review: { sets: [1, 3, 5, 8, 10, 13, 16, 19], moves: [5, 8, 13, 18], gifs: [18] } };
}, { profile: 'dci-world-class', features: [{ sets: [10], members: 'M15' }] });
