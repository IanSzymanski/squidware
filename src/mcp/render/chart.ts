// Field charts: the football field or custom floor, section-coloured dots, labels, paths, forms and findings.
import { isCustomSurface, yardsInUnit, unitInYards } from '../../surfaces';
import { coordinateReferences } from '../../coordinates';
import { bezierFormationPoints } from '../../bezierFormations';
import { generateFormation } from '../../formationGeometry';
import { Canvas, hex, mixRGB, type RGB } from './raster';
import { textWidth } from './font';
import type { Point, Project } from '../../types';

export interface ChartOptions {
  width?: number; title?: string; subtitle?: string;
  positions: Record<string, Point>;
  labels?: 'auto' | 'all' | 'none' | 'highlight';
  highlight?: string[];
  /** Polylines per performer drawn behind the dots (previous → current travel). */
  paths?: Record<string, Point[]>;
  /** Hollow dots at previous positions. */
  ghosts?: Record<string, Point>;
  /** Fading trail points per performer (oldest first). */
  trails?: Record<string, Point[]>;
  forms?: { points: Point[]; closed: boolean; name: string }[];
  markers?: { at: Point; text: string; color?: string }[];
  legend?: boolean; grid?: boolean; dotScale?: number; compact?: boolean;
  /** Props and instruments: footprints drawn under the dots. */
  props?: { x: number; y: number; width: number; depth: number; angle: number; name: string }[];
  /** Stored facings (0 = front sideline, 90 = Side 2): drawn as a tick from each dot. */
  facings?: Readonly<Record<string, number>>;
}
const GRASS: RGB = [36, 92, 52], GRASS2: RGB = [40, 100, 57], LINE: RGB = [236, 242, 236], INK: RGB = [20, 24, 28], PAPER: RGB = [248, 249, 247];

export function liveFormationOutlines(project: Project, setIndex: number) {
  return (project.sets[setIndex].liveFormations ?? []).flatMap(f => {
    if (f.kind === 'block' || f.scatter) return [];
    const pts = f.bezier ? bezierFormationPoints(f.bezier, Math.max(2, Math.min(200, f.slotCount * 3))) : generateFormation(f.kind, f.slotCount, f.options);
    return [{ points: pts, closed: f.kind === 'circle', name: f.name }];
  });
}

export function drawChart(project: Project, o: ChartOptions): Canvas {
  const field = project.field, custom = isCustomSurface(field);
  const width = Math.max(320, Math.min(4000, Math.round(o.width ?? 1200)));
  const compact = o.compact ?? width < 700;
  const pad = custom ? 1.5 : 3, title = o.title ? (compact ? 14 : 30) + (o.subtitle && !compact ? 16 : 0) : 0;
  const scale = (width - 2 * (compact ? 6 : 16)) / (field.width + 2 * pad);
  const legendRows = o.legend === false || compact ? 0 : Math.ceil(project.sections.length / Math.max(1, Math.floor(width / 170)));
  const height = Math.round(title + (field.height + 2 * pad) * scale + (compact ? 6 : 16) + legendRows * 16 + (legendRows ? 6 : 0));
  const c = new Canvas(width, height, PAPER);
  const ox = (compact ? 6 : 16) + pad * scale, oy = title + pad * scale + (compact ? 2 : 6);
  const X = (x: number) => ox + x * scale, Y = (y: number) => oy + y * scale;
  // Turf, stripes every 5 yards and the surrounding border.
  c.fillRect(X(-pad), Y(-pad), X(field.width + pad), Y(field.height + pad), mixRGB(GRASS, INK, .25));
  c.fillRect(X(0), Y(0), X(field.width), Y(field.height), GRASS);
  const lineW = Math.max(1, scale * .12);
  if (!custom) {
    for (let x = 0; x < 100; x += 10) c.fillRect(X(x + 5), Y(0), X(x + 10), Y(field.height), GRASS2);
    if (o.grid) for (let x = 2.5; x < 100; x += 5) c.line(X(x), Y(0), X(x), Y(field.height), 1, LINE, .12);
    for (let x = 0; x <= 100; x += 5) c.line(X(x), Y(0), X(x), Y(field.height), x % 50 === 0 ? lineW * 1.8 : lineW, LINE, x === 0 || x === 100 ? .95 : .75);
    const refs = coordinateReferences(field);
    for (const ref of refs.filter(r => r.name.endsWith('hash'))) {
      for (let x = 1; x < 100; x++) if (x % 5) c.line(X(x), Y(ref.y) - scale * .35, X(x), Y(ref.y) + scale * .35, Math.max(1, lineW * .7), LINE, .55);
      for (let x = 0; x <= 100; x += 5) c.line(X(x) - scale * .6, Y(ref.y), X(x) + scale * .6, Y(ref.y), Math.max(1, lineW), LINE, .7);
    }
    c.line(X(0), Y(0), X(100), Y(0), lineW * 1.5, LINE, .95); c.line(X(0), Y(field.height), X(100), Y(field.height), lineW * 1.5, LINE, .95);
    const numScale = Math.max(1, Math.round(scale / 6));
    for (let x = 10; x <= 90; x += 10) {
      const n = String(x <= 50 ? x : 100 - x);
      c.text(X(x), Y(field.height - 9.5), n, numScale, LINE, 'center', .55);
      c.text(X(x), Y(9.5) - 8 * numScale, n, numScale, LINE, 'center', .55);
    }
    if (!compact) {
      c.text(X(0) + 4, Y(field.height + pad) - 11, 'SIDE 1', 1, LINE, 'left', .8);
      c.text(X(100) - 4, Y(field.height + pad) - 11, 'SIDE 2', 1, LINE, 'right', .8);
      c.text(X(50), Y(field.height + pad) - 11, 'FRONT (AUDIENCE)', 1, LINE, 'center', .8);
      c.text(X(50), Y(-pad) + 3, 'BACK', 1, LINE, 'center', .6);
    }
  } else {
    const step = unitInYards(field.referenceInterval, field.unit);
    for (let x = step, k = 1; x < field.width - 1e-6; x += step, k++) c.line(X(x), Y(0), X(x), Y(field.height), Math.max(1, lineW * .6), LINE, k % 5 ? .25 : .5);
    for (let y = step, k = 1; y < field.height - 1e-6; y += step, k++) c.line(X(0), Y(y), X(field.width), Y(y), Math.max(1, lineW * .6), LINE, k % 5 ? .25 : .5);
    c.line(X(0), Y(0), X(field.width), Y(0), lineW * 2, LINE, .9); c.line(X(0), Y(field.height), X(field.width), Y(field.height), lineW * 2, LINE, .9);
    c.line(X(0), Y(0), X(0), Y(field.height), lineW * 2, LINE, .9); c.line(X(field.width), Y(0), X(field.width), Y(field.height), lineW * 2, LINE, .9);
    c.line(X(field.width / 2), Y(0), X(field.width / 2), Y(field.height), Math.max(1, lineW), LINE, .5);
    if (!compact) {
      for (let x = 0; x <= field.width + 1e-6; x += step * 2) c.text(X(x), Y(field.height) + 3, `${Math.round(yardsInUnit(x, field.unit))}`, 1, LINE, 'center', .7);
      c.text(X(field.width / 2), Y(field.height + pad) - 11, `FRONT (AUDIENCE) · ${field.unit}`, 1, LINE, 'center', .8);
    }
  }
  const color = new Map(project.sections.map(s => [s.id, hex(s.color)]));
  const sectionOf = new Map(project.performers.map(p => [p.id, p.sectionId]));
  const dotR = Math.max(2, scale * .42 * (o.dotScale ?? 1));
  for (const pr of o.props ?? []) {
    const a = pr.angle * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), hw = pr.width / 2, hd = pr.depth / 2;
    const corner = (sx: number, sy: number): [number, number] => [X(pr.x + ux * hw * sx - uy * hd * sy), Y(pr.y + uy * hw * sx + ux * hd * sy)];
    const q = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
    c.triangle(q[0], q[1], q[2], [176, 168, 150], .9); c.triangle(q[0], q[2], q[3], [176, 168, 150], .9);
    c.polyline([...q, q[0]], 1, INK, .5);
  }
  for (const f of o.forms ?? []) {
    const pts = f.points.map(p => [X(p.x), Y(p.y)] as [number, number]);
    if (f.closed && pts.length) pts.push(pts[0]);
    c.polyline(pts, Math.max(1, scale * .12), [255, 255, 255], .22);
  }
  for (const [id, pts] of Object.entries(o.paths ?? {})) {
    if (pts.length < 2) continue;
    const col = mixRGB(color.get(sectionOf.get(id) ?? '') ?? LINE, [255, 255, 255], .25);
    c.polyline(pts.map(p => [X(p.x), Y(p.y)]), Math.max(1, scale * .1), col, .55);
    const a = pts.at(-2)!, b = pts.at(-1)!, dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy);
    if (l > 1e-6 && pts.length >= 2) {
      const ux = dx / l, uy = dy / l, tip: [number, number] = [X(b.x) - ux * dotR, Y(b.y) - uy * dotR], s = Math.max(3, dotR * 1.1);
      c.triangle(tip, [tip[0] - ux * s * 1.6 - uy * s * .8, tip[1] - uy * s * 1.6 + ux * s * .8], [tip[0] - ux * s * 1.6 + uy * s * .8, tip[1] - uy * s * 1.6 - ux * s * .8], col, .65);
    }
  }
  for (const [id, p] of Object.entries(o.ghosts ?? {})) c.ring(X(p.x), Y(p.y), dotR * .8, Math.max(1, dotR * .25), color.get(sectionOf.get(id) ?? '') ?? LINE, .45);
  for (const [id, pts] of Object.entries(o.trails ?? {})) pts.forEach((p, i) => c.disc(X(p.x), Y(p.y), dotR * .45, color.get(sectionOf.get(id) ?? '') ?? LINE, .15 + .35 * (i + 1) / pts.length));
  const highlight = new Set(o.highlight ?? []);
  const ids = project.performers.map(p => p.id).filter(id => o.positions[id]);
  for (const id of ids) {
    const p = o.positions[id], col = color.get(sectionOf.get(id) ?? '') ?? LINE;
    c.disc(X(p.x), Y(p.y), dotR + Math.max(.8, dotR * .22), INK, .85);
    c.disc(X(p.x), Y(p.y), dotR, col);
    if (highlight.has(id)) c.ring(X(p.x), Y(p.y), dotR * 1.9, Math.max(1.5, dotR * .35), [255, 236, 64], .95);
    const f = o.facings?.[id];
    if (f !== undefined) { const a = f * Math.PI / 180, ux = Math.sin(a), uy = Math.cos(a); c.line(X(p.x) + ux * dotR * .2, Y(p.y) + uy * dotR * .2, X(p.x) + ux * dotR * 2.3, Y(p.y) + uy * dotR * 2.3, Math.max(1.2, dotR * .42), INK, .9); }
  }
  const mode = o.labels ?? 'auto';
  const show = mode === 'none' || compact ? [] : mode === 'all' || (mode === 'auto' && ids.length <= 90) ? ids : ids.filter(id => highlight.has(id));
  const boxes: [number, number, number, number][] = [];
  const label = new Map(project.performers.map(p => [p.id, p.label]));
  for (const id of show) {
    const p = o.positions[id], text = label.get(id)!, w = textWidth(text, 1);
    const candidates: [number, number][] = [[X(p.x) + dotR + 2, Y(p.y) - dotR - 7], [X(p.x) - dotR - 2 - w, Y(p.y) - dotR - 7], [X(p.x) + dotR + 2, Y(p.y) + dotR], [X(p.x) - dotR - 2 - w, Y(p.y) + dotR]];
    const spot = candidates.find(([x, y]) => !boxes.some(b => x < b[2] && x + w > b[0] && y < b[3] && y + 8 > b[1]));
    if (!spot) continue;
    boxes.push([spot[0] - 1, spot[1] - 1, spot[0] + w + 1, spot[1] + 9]);
    c.text(spot[0], spot[1], text, 1, [255, 255, 255], 'left', 1, INK);
  }
  for (const m of o.markers ?? []) {
    const col = hex(m.color ?? '#ff3b30'), x = X(m.at.x), y = Y(m.at.y), r = Math.max(6, dotR * 2.4);
    c.ring(x, y, r, 2.2, col, .95);
    c.line(x - r * .6, y - r * .6, x + r * .6, y + r * .6, 2, col, .9); c.line(x - r * .6, y + r * .6, x + r * .6, y - r * .6, 2, col, .9);
    if (!compact && m.text) c.text(x + r + 3, y - 4, m.text, 1, [255, 255, 255], 'left', 1, [120, 0, 0]);
  }
  if (o.title) {
    c.text(compact ? 6 : 16, compact ? 3 : 7, o.title.slice(0, Math.floor((width - 24) / (compact ? 6 : 12))), compact ? 1 : 2, INK);
    if (o.subtitle && !compact) c.text(16, 30, o.subtitle.slice(0, Math.floor((width - 24) / 6)), 1, [70, 76, 84]);
  }
  if (legendRows) {
    const per = Math.max(1, Math.floor(width / 170)), base = height - legendRows * 16 - 4;
    project.sections.forEach((s, i) => {
      const n = project.performers.filter(p => p.sectionId === s.id).length, x = 16 + (i % per) * 170, y = base + Math.floor(i / per) * 16;
      c.disc(x + 5, y + 5, 5, INK); c.disc(x + 5, y + 5, 4, hex(s.color));
      c.text(x + 14, y + 1, `${s.name} (${n})`.slice(0, 26), 1, INK);
    });
  }
  return c;
}

/** Lays out tiles in a grid with a small caption strip. */
export function contactSheet(tiles: Canvas[], columns: number, gap = 8, background: RGB = [226, 229, 226], header?: string): Canvas {
  const w = Math.max(...tiles.map(t => t.width)), h = Math.max(...tiles.map(t => t.height)), rows = Math.ceil(tiles.length / columns), top = header ? 26 : 0;
  const sheet = new Canvas(columns * w + (columns + 1) * gap, top + rows * h + (rows + 1) * gap, background);
  if (header) sheet.text(gap, 8, header.slice(0, Math.floor(sheet.width / 12)), 2, [20, 24, 28]);
  tiles.forEach((t, i) => sheet.draw(t, gap + (i % columns) * (w + gap), top + gap + Math.floor(i / columns) * (h + gap)));
  return sheet;
}
