// The picture as the audience and judges see it: a perspective view from the press box above the 50.
import { coordinateReferences } from '../../coordinates';
import { isCustomSurface } from '../../surfaces';
import { Canvas, hex, mixRGB, type RGB } from './raster';
import type { Point, Project } from '../../types';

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
}

/** Field coordinates are x to Side 2, y toward the audience, z up; the camera sits behind the front sideline at the 50. */
export function drawBoxView(project: Project, o: BoxViewOptions): Canvas {
  const field = project.field, fw = field.width, fh = field.height, custom = isCustomSurface(field);
  const cam: V3 = [fw / 2, fh + (o.distance ?? fh * .9), o.elevation ?? fh * .75], target: V3 = [fw / 2, fh * .42, 0];
  const f = unit3(sub3(target, cam)), r = unit3(cross3([0, 0, 1], f)), u = cross3(f, r);
  const raw = (x: number, y: number, z = 0) => { const d = sub3([x, y, z], cam), zc = dot3(d, f); return { x: dot3(d, r) / zc, y: -dot3(d, u) / zc, depth: zc }; };
  const pad = custom ? 1.5 : 3;
  const frame = [raw(-pad, -pad, 2.2), raw(fw + pad, -pad, 2.2), raw(-pad, fh + pad), raw(fw + pad, fh + pad)];
  const minX = Math.min(...frame.map(p => p.x)), maxX = Math.max(...frame.map(p => p.x)), minY = Math.min(...frame.map(p => p.y)), maxY = Math.max(...frame.map(p => p.y));
  const width = Math.max(320, Math.min(4000, Math.round(o.width ?? 1200))), margin = 16, title = o.title ? 30 + (o.subtitle ? 16 : 0) : 0;
  const s = (width - 2 * margin) / (maxX - minX);
  const legendRows = o.legend === false ? 0 : Math.ceil(project.sections.length / Math.max(1, Math.floor(width / 170)));
  const height = Math.round(title + (maxY - minY) * s + 2 * margin + legendRows * 16 + (legendRows ? 6 : 0));
  const c = new Canvas(width, height, PAPER);
  const at = (x: number, y: number, z = 0): [number, number] => { const p = raw(x, y, z); return [margin + (p.x - minX) * s, title + margin + (p.y - minY) * s]; };
  const quad = (x0: number, y0: number, x1: number, y1: number, col: RGB, alpha = 1) => { const a = at(x0, y0), b = at(x1, y0), d = at(x1, y1), e = at(x0, y1); c.triangle(a, b, d, col, alpha); c.triangle(a, d, e, col, alpha); };
  // Line widths shrink with distance; scale is pixels per yard at that depth.
  const pxPerYard = (y: number) => s / raw(fw / 2, y).depth;
  const seg = (x0: number, y0: number, x1: number, y1: number, w: number, alpha: number) => { const a = at(x0, y0), b = at(x1, y1); c.line(a[0], a[1], b[0], b[1], Math.max(.8, w * pxPerYard((y0 + y1) / 2)), LINE, alpha); };
  quad(-pad, -pad, fw + pad, fh + pad, mixRGB(GRASS, INK, .25));
  quad(0, 0, fw, fh, GRASS);
  if (!custom) {
    for (let x = 0; x < 100; x += 10) quad(x + 5, 0, x + 10, fh, GRASS2);
    for (let x = 0; x <= 100; x += 5) seg(x, 0, x, fh, x % 50 === 0 ? .22 : .13, x === 0 || x === 100 ? .95 : .75);
    for (const ref of coordinateReferences(field).filter(q => q.name.endsWith('hash'))) for (let x = 1; x < 100; x++) if (x % 5) seg(x, ref.y - .35, x, ref.y + .35, .09, .55);
    seg(0, 0, 100, 0, .2, .95); seg(0, fh, 100, fh, .2, .95);
    for (let x = 10; x <= 90; x += 10) {
      const [tx, ty] = at(x, fh - 9.5), k = Math.max(1, Math.round(pxPerYard(fh - 9.5) / 5));
      c.text(tx, ty - 4 * k, String(x <= 50 ? x : 100 - x), k, LINE, 'center', .5);
    }
  } else {
    seg(0, 0, fw, 0, .15, .9); seg(0, fh, fw, fh, .15, .9); seg(0, 0, 0, fh, .15, .9); seg(fw, 0, fw, fh, .15, .9); seg(fw / 2, 0, fw / 2, fh, .1, .5);
  }
  // Performers back to front: a body stroke from the feet to the shoulders and a head, sized by distance.
  const color = new Map(project.sections.map(x => [x.id, hex(x.color)])), sectionOf = new Map(project.performers.map(p => [p.id, p.sectionId]));
  const highlight = new Set(o.highlight ?? []);
  const order = project.performers.filter(p => o.positions[p.id]).map(p => ({ id: p.id, q: o.positions[p.id], depth: raw(o.positions[p.id].x, o.positions[p.id].y).depth })).sort((a, b) => b.depth - a.depth);
  for (const { id, q } of order) {
    const col = color.get(sectionOf.get(id) ?? '') ?? LINE, k = pxPerYard(q.y), foot = at(q.x, q.y), shoulder = at(q.x, q.y, 1.45), head = at(q.x, q.y, 1.72);
    c.disc(foot[0], foot[1], Math.max(1, .28 * k), INK, .35);
    c.line(foot[0], foot[1], shoulder[0], shoulder[1], Math.max(1.6, .5 * k) + 1.2, INK, .8);
    c.line(foot[0], foot[1], shoulder[0], shoulder[1], Math.max(1.2, .5 * k), col);
    c.disc(head[0], head[1], Math.max(1.2, .17 * k), mixRGB(col, [255, 255, 255], .35));
    if (highlight.has(id)) c.ring(head[0], head[1] + (foot[1] - head[1]) / 2, Math.max(4, .9 * k), Math.max(1.2, .14 * k), [255, 236, 64], .95);
  }
  if (o.title) { c.text(16, 8, o.title, 2, INK); if (o.subtitle) c.text(16, 30, o.subtitle, 1, mixRGB(INK, PAPER, .35)); }
  c.text(width - 16, 8, 'PRESS BOX VIEW', 1, mixRGB(INK, PAPER, .45), 'right');
  if (legendRows) {
    const per = Math.max(1, Math.floor(width / 170)), base = height - legendRows * 16 - 4;
    project.sections.forEach((sec, i) => { const x = 16 + (i % per) * 170, y = base + Math.floor(i / per) * 16; c.disc(x + 5, y + 5, 5, INK); c.disc(x + 5, y + 5, 4, hex(sec.color)); c.text(x + 14, y + 1, `${sec.name} (${project.performers.filter(p => p.sectionId === sec.id).length})`, 1, INK); });
  }
  return c;
}
