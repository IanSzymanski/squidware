// The picture as the audience and judges see it: a perspective view from the press box above the 50.
import { coordinateReferences } from '../../coordinates';
import { isCustomSurface } from '../../surfaces';
import { Canvas, hex, mixRGB, type RGB } from './raster';
import type { Point, Project } from '../../types';
import type { StagingSample } from '../../staging';
import type { Pose } from '../visualScore';

const GRASS: RGB = [36, 92, 52], GRASS2: RGB = [40, 100, 57], LINE: RGB = [236, 242, 236], INK: RGB = [20, 24, 28], PAPER: RGB = [248, 249, 247];
type V3 = [number, number, number];
const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot3 = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit3 = (a: V3): V3 => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };

export interface BoxViewOptions {
  width?: number; title?: string; subtitle?: string; positions: Record<string, Point>; highlight?: string[];
  /** Yards behind the front sideline and above the field (defaults scale with the surface: 48 and 40 on a football field). */
  distance?: number; elevation?: number; legend?: boolean;
  /** Zoom toward focus (default the centre of the performers): 1 shows the whole field, 2 about half of it. */
  zoom?: number; focus?: Point;
  /** Facings, horn angles, body work, equipment and silks per performer (visualScore.posesAt). */
  poses?: Record<string, Pose>;
  /** Props and front-ensemble instruments where they stand at this moment (hidden ones are skipped). */
  props?: StagingSample[];
}
// Instruments in their own colours; anything else as a neutral prop.
const PROP_COLOURS: Record<string, RGB> = { marimba: [128, 84, 46], xylophone: [150, 98, 54], vibraphone: [150, 158, 168], timpani: [176, 112, 60], rack: [70, 74, 80], synth: [52, 56, 62] };
const SILK: RGB = [235, 70, 120], METAL: RGB = [224, 196, 120], POLE: RGB = [235, 235, 230];
const parseHex = (h?: string): RGB | undefined => h && /^#[0-9a-f]{6}$/i.test(h) ? hex(h) : undefined;

// Recently drawn empty fields, by camera and frame.
const FIELDS = new Map<string, Canvas>();
/** Field coordinates are x to Side 2, y toward the audience, z up; the camera sits behind the front sideline at the 50. */
export function drawBoxView(project: Project, o: BoxViewOptions): Canvas {
  const field = project.field, fw = field.width, fh = field.height, custom = isCustomSurface(field);
  const zoom = Math.max(1, Math.min(6, o.zoom ?? 1)), fx = o.focus?.x ?? fw / 2, fy = o.focus?.y ?? fh * .42;
  const target: V3 = zoom > 1 ? [fx, fy, 0] : [fw / 2, fh * .42, 0];
  const cam: V3 = zoom > 1 ? [fw / 2 + (fx - fw / 2) * .6, fy + (fh * 1.4 - fh * .42) / zoom + (fh - fy) * .3, (o.elevation ?? fh * .75) / zoom] : [fw / 2, fh + (o.distance ?? fh * .9), o.elevation ?? fh * .75];
  const f = unit3(sub3(target, cam)), r = unit3(cross3([0, 0, 1], f)), u = cross3(f, r);
  const raw = (x: number, y: number, z = 0) => { const d = sub3([x, y, z], cam), zc = dot3(d, f); return { x: dot3(d, r) / zc, y: -dot3(d, u) / zc, depth: zc }; };
  const pad = custom ? 1.5 : 3;
  // Framing: the whole field, or when zoomed a window around the focus.
  const half = fw / 2 / zoom, depthHalf = fh / 2 / zoom;
  const frame = zoom > 1 ? [raw(fx - half, fy - depthHalf, 2.5), raw(fx + half, fy - depthHalf, 2.5), raw(fx - half, fy + depthHalf), raw(fx + half, fy + depthHalf)].filter(p => p.depth > 1) : [raw(-pad, -pad, 2.2), raw(fw + pad, -pad, 2.2), raw(-pad, fh + pad), raw(fw + pad, fh + pad)];
  const minX = Math.min(...frame.map(p => p.x)), maxX = Math.max(...frame.map(p => p.x)), minY = Math.min(...frame.map(p => p.y)), maxY = Math.max(...frame.map(p => p.y));
  const width = Math.max(320, Math.min(4000, Math.round(o.width ?? 1200))), margin = 16, title = o.title ? 30 + (o.subtitle ? 16 : 0) : 0;
  const s = (width - 2 * margin) / (maxX - minX);
  const legendRows = o.legend === false ? 0 : Math.ceil(project.sections.length / Math.max(1, Math.floor(width / 170)));
  const height = Math.round(title + (maxY - minY) * s + 2 * margin + legendRows * 16 + (legendRows ? 6 : 0));
  // The field depends only on the camera and the frame, so frames of one animation start from a copy of it.
  const fieldKey = JSON.stringify([field, zoom, fx, fy, width, height, title, o.distance, o.elevation]), cached = FIELDS.get(fieldKey);
  const c = cached ? cached.copy() : new Canvas(width, height, PAPER);
  const at = (x: number, y: number, z = 0): [number, number] => { const p = raw(x, y, z); return [margin + (p.x - minX) * s, title + margin + (p.y - minY) * s]; };
  // Nothing at or behind the camera's own depth is drawn (a zoomed camera stands over the front of the field).
  const yLimit = cam[1] - 2, clampY = (y: number) => Math.min(y, yLimit);
  const quad = (x0: number, y0: number, x1: number, y1: number, col: RGB, alpha = 1) => { y0 = clampY(y0); y1 = clampY(y1); const a = at(x0, y0), b = at(x1, y0), d = at(x1, y1), e = at(x0, y1); c.triangle(a, b, d, col, alpha); c.triangle(a, d, e, col, alpha); };
  // Line widths shrink with distance; scale is pixels per yard at that depth.
  const pxPerYard = (y: number) => s / raw(fw / 2, y).depth;
  const seg = (x0: number, y0: number, x1: number, y1: number, w: number, alpha: number) => { if (y0 > yLimit && y1 > yLimit) return; y0 = clampY(y0); y1 = clampY(y1); const a = at(x0, y0), b = at(x1, y1); c.line(a[0], a[1], b[0], b[1], Math.max(.8, w * pxPerYard((y0 + y1) / 2)), LINE, alpha); };
  if (!cached) drawField();
  function drawField() {
  quad(-pad, -pad, fw + pad, fh + pad, mixRGB(GRASS, INK, .25));
  quad(0, 0, fw, fh, GRASS);
  if (!custom) {
    for (let x = 0; x < 100; x += 10) quad(x + 5, 0, x + 10, fh, GRASS2);
    for (let x = 0; x <= 100; x += 5) seg(x, 0, x, fh, x % 50 === 0 ? .22 : .13, x === 0 || x === 100 ? .95 : .75);
    for (const ref of coordinateReferences(field).filter(q => q.name.endsWith('hash'))) for (let x = 1; x < 100; x++) if (x % 5) seg(x, ref.y - .35, x, ref.y + .35, .09, .55);
    seg(0, 0, 100, 0, .2, .95); seg(0, fh, 100, fh, .2, .95);
    for (let x = 10; x <= 90; x += 10) {
      if (fh - 9.5 > yLimit) continue;
      const [tx, ty] = at(x, fh - 9.5), k = Math.max(1, Math.round(pxPerYard(fh - 9.5) / 5));
      c.text(tx, ty - 4 * k, String(x <= 50 ? x : 100 - x), k, LINE, 'center', .5);
    }
  } else {
    seg(0, 0, fw, 0, .15, .9); seg(0, fh, fw, fh, .15, .9); seg(0, 0, 0, fh, .15, .9); seg(fw, 0, fw, fh, .15, .9); seg(fw / 2, 0, fw / 2, fh, .1, .5);
  }
  FIELDS.set(fieldKey, c.copy());
  if (FIELDS.size > 8) FIELDS.delete(FIELDS.keys().next().value!);
  }
  // Performers back to front: a body stroke from the feet to the shoulders and a head, sized by distance.
  const color = new Map(project.sections.map(x => [x.id, hex(x.color)])), sectionOf = new Map(project.performers.map(p => [p.id, p.sectionId]));
  const highlight = new Set(o.highlight ?? []);
  const order = project.performers.filter(p => o.positions[p.id] && o.positions[p.id].y < yLimit).map(p => ({ id: p.id, q: o.positions[p.id], depth: raw(o.positions[p.id].x, o.positions[p.id].y).depth })).sort((a, b) => b.depth - a.depth);
  // Props are boxes on the field, drawn in depth order with the performers so people stand in front of them or behind.
  const props = (o.props ?? []).filter(pr => pr.visible && pr.y < yLimit).map(pr => ({ pr, depth: raw(pr.x, pr.y).depth })).sort((a, b) => b.depth - a.depth);
  let nextProp = 0;
  const drawProp = (pr: StagingSample) => {
    const a = (pr.angle ?? 0) * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a), base = pr.model ? PROP_COLOURS[pr.model] ?? [168, 160, 148] as RGB : [168, 160, 148] as RGB;
    const corner = (sx: number, sy: number): Point => ({ x: pr.x + cos * sx * pr.width / 2 - sin * sy * pr.depth / 2, y: pr.y + sin * sx * pr.width / 2 + cos * sy * pr.depth / 2 });
    const foot = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)], h = Math.max(.05, pr.height);
    const faces = foot.map((q, k) => { const n = foot[(k + 1) % 4]; return { pts: [at(q.x, q.y), at(n.x, n.y), at(n.x, n.y, h), at(q.x, q.y, h)], depth: raw((q.x + n.x) / 2, (q.y + n.y) / 2, h / 2).depth }; }).sort((u, v) => v.depth - u.depth);
    for (const f of faces) { c.triangle(f.pts[0], f.pts[1], f.pts[2], mixRGB(base, INK, .35), 1); c.triangle(f.pts[0], f.pts[2], f.pts[3], mixRGB(base, INK, .35), 1); }
    const top = foot.map(q => at(q.x, q.y, h));
    c.triangle(top[0], top[1], top[2], base, 1); c.triangle(top[0], top[2], top[3], base, 1);
    for (let k = 0; k < 4; k++) c.line(top[k][0], top[k][1], top[(k + 1) % 4][0], top[(k + 1) % 4][1], 1, INK, .5);
  };
  for (const { id, q, depth } of order) {
    while (nextProp < props.length && props[nextProp].depth >= depth) drawProp(props[nextProp++].pr);
    const col = color.get(sectionOf.get(id) ?? '') ?? LINE, k = pxPerYard(q.y), pose = o.poses?.[id];
    const body = pose?.body, amount = body?.amount ?? 0, lift = body?.kind === 'jump' ? .35 * amount : 0;
    // Facing as a field vector (stored facing 0 = front sideline, 90 = Side 2); a turn spins it through the cue.
    const facing = (pose?.facing ?? 0) + (body?.kind === 'turn' ? 360 * amount : 0), fr = facing * Math.PI / 180, v = { x: Math.sin(fr), y: Math.cos(fr) };
    const tilt = body ? ({ lunge: .38, lean: .3, 'lean-back': -.3, contract: .12 } as Record<string, number>)[body.kind] ?? 0 : 0;
    const drop = body ? ({ kneel: .55, lunge: .25, contract: .2, plie: .15, second: .03 } as Record<string, number>)[body.kind] ?? 0 : 0;
    const height = 1.45 - drop * amount, sx = q.x + v.x * tilt * amount, sy = q.y + v.y * tilt * amount;
    const foot = at(q.x, q.y, lift), shoulder = at(sx, sy, height + lift), head = at(sx, sy, height + .27 + lift);
    c.disc(at(q.x, q.y)[0], at(q.x, q.y)[1], Math.max(1, .28 * k), INK, .35);
    c.line(foot[0], foot[1], shoulder[0], shoulder[1], Math.max(1.6, .5 * k) + 1.2, INK, .8);
    c.line(foot[0], foot[1], shoulder[0], shoulder[1], Math.max(1.2, .5 * k), col);
    c.disc(head[0], head[1], Math.max(1.2, .17 * k), mixRGB(col, [255, 255, 255], .35));
    if (pose && (pose.kind === 'brass' || pose.kind === 'woodwind')) {
      // The horn: a short bell line from the chest toward the facing (plus any swing), raised or lowered by the horn angle.
      const yaw = (facing + (pose.yaw ?? 0)) * Math.PI / 180, e = (pose.horn ?? 0) * Math.PI / 180, L = .6, h = height - .1 + lift;
      const a = at(sx, sy, h), b = at(sx + Math.sin(yaw) * Math.cos(e) * L, sy + Math.cos(yaw) * Math.cos(e) * L, h + Math.sin(e) * L);
      c.line(a[0], a[1], b[0], b[1], Math.max(1, .16 * k), METAL, .95);
      c.disc(b[0], b[1], Math.max(1, .1 * k), METAL);
    }
    if (pose && pose.kind === 'guard') {
      const eq = pose.equipment ?? 'flag', flag = /flag/.test(eq), long = flag ? 2.1 : /rifle/.test(eq) ? 1.05 : .85, hand = height - .25 + lift, silk = parseHex(pose.silk) ?? SILK;
      const side = { x: v.y, y: -v.x };
      if (pose.drop) { const a = at(q.x - side.x * long / 2 + v.x * .5, q.y - side.y * long / 2 + v.y * .5, .04), b = at(q.x + side.x * long / 2 + v.x * .5, q.y + side.y * long / 2 + v.y * .5, .04); c.line(a[0], a[1], b[0], b[1], Math.max(1, .08 * k), flag ? POLE : METAL, .9); }
      else {
        // Equipment in the hand, spinning, or in the air at the toss height, turning as it flies.
        const air = pose.toss?.height ?? 0, turn = (pose.toss?.turns ?? pose.spin ?? 0) * 2 * Math.PI;
        const up = pose.flagUp ? 1 : 0, rest = flag ? (Math.PI / 2) * (.55 + .45 * up) : Math.PI / 4, th = air > 0 || pose.spin !== undefined ? rest + turn : rest;
        const cx = sx + v.x * .15, cy = sy + v.y * .15, cz = hand + air;
        const tip = { x: cx + side.x * Math.cos(th) * long * (air ? .5 : 1) * .35, y: cy + side.y * Math.cos(th) * long * (air ? .5 : 1) * .35, z: cz + Math.sin(th) * long * (air ? .5 : 1) };
        const base = air ? { x: cx - (tip.x - cx), y: cy - (tip.y - cy), z: cz - (tip.z - cz) } : { x: cx, y: cy, z: cz };
        const a = at(base.x, base.y, base.z), b = at(tip.x, tip.y, tip.z);
        c.line(a[0], a[1], b[0], b[1], Math.max(1, .07 * k), flag ? POLE : METAL, .95);
        if (flag) {
          // The silk flies off the pole's top half.
          const top = b, mid = at(base.x + (tip.x - base.x) * .62, base.y + (tip.y - base.y) * .62, base.z + (tip.z - base.z) * .62);
          const fly = (pt: { x: number; y: number; z: number }) => at(pt.x + side.x * .75, pt.y + side.y * .75, pt.z - .1);
          const t2 = fly(tip), m2 = fly({ x: base.x + (tip.x - base.x) * .62, y: base.y + (tip.y - base.y) * .62, z: base.z + (tip.z - base.z) * .62 });
          c.triangle(top, mid, m2, silk, .9); c.triangle(top, m2, t2, silk, .9);
        }
      }
    }
    if (highlight.has(id)) c.ring(head[0], head[1] + (foot[1] - head[1]) / 2, Math.max(4, .9 * k), Math.max(1.2, .14 * k), [255, 236, 64], .95);
  }
  while (nextProp < props.length) drawProp(props[nextProp++].pr);
  // Clear the title band and the legend band of anything a zoomed field spilled into them.
  if (title) c.fillRect(0, 0, width, title + 4, PAPER);
  if (legendRows) c.fillRect(0, height - legendRows * 16 - 8, width, height, PAPER);
  if (o.poses) {
    // What the visual score is doing at this moment, by cue.
    const tally = new Map<string, number>();
    for (const pose of Object.values(o.poses)) for (const l of pose.labels ?? []) tally.set(l, (tally.get(l) ?? 0) + 1);
    const text = [...tally].map(([l, n]) => `${l} (${n})`).join(' · ');
    if (text) c.text(width - 16, 22, text.slice(0, 140), 1, mixRGB(INK, PAPER, .2), 'right');
  }
  if (o.title) { c.text(16, 8, o.title, 2, INK); if (o.subtitle) c.text(16, 30, o.subtitle, 1, mixRGB(INK, PAPER, .35)); }
  c.text(width - 16, 8, 'PRESS BOX VIEW', 1, mixRGB(INK, PAPER, .45), 'right');
  if (legendRows) {
    const per = Math.max(1, Math.floor(width / 170)), base = height - legendRows * 16 - 4;
    project.sections.forEach((sec, i) => { const x = 16 + (i % per) * 170, y = base + Math.floor(i / per) * 16; c.disc(x + 5, y + 5, 5, INK); c.disc(x + 5, y + 5, 4, hex(sec.color)); c.text(x + 14, y + 1, `${sec.name} (${project.performers.filter(p => p.sectionId === sec.id).length})`, 1, INK); });
  }
  return c;
}
