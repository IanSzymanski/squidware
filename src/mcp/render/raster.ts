// A small anti-aliased software rasterizer (coverage from signed distances) with PNG output. Deterministic output.
import { deflateSync } from 'node:zlib';
import { ADVANCE, GLYPH_H, GLYPH_W, glyph, textWidth } from './font';

export type RGB = [number, number, number];
export function hex(color: string): RGB {
  const m = /^#?([0-9a-f]{6})$/i.exec(color.trim());
  if (!m) return [255, 255, 255];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const mixRGB = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp01 = (v: number) => v < 0 ? 0 : v > 1 ? 1 : v;

export class Canvas {
  readonly data: Uint8Array;
  constructor(readonly width: number, readonly height: number, background: RGB = [255, 255, 255], from?: Uint8Array) {
    this.data = new Uint8Array(width * height * 3);
    if (from) { this.data.set(from); return; }
    for (let i = 0; i < width * height; i++) { this.data[i * 3] = background[0]; this.data[i * 3 + 1] = background[1]; this.data[i * 3 + 2] = background[2]; }
  }
  /** A copy of this canvas. */
  copy(): Canvas { return new Canvas(this.width, this.height, undefined, this.data); }
  blend(x: number, y: number, c: RGB, a: number) {
    if (a <= 0 || x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const i = (y * this.width + x) * 3, d = this.data;
    if (a >= 1) { d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; return; }
    d[i] = d[i] + (c[0] - d[i]) * a; d[i + 1] = d[i + 1] + (c[1] - d[i + 1]) * a; d[i + 2] = d[i + 2] + (c[2] - d[i + 2]) * a;
  }
  fillRect(x0: number, y0: number, x1: number, y1: number, c: RGB, alpha = 1) {
    const ax = Math.max(0, Math.floor(x0)), bx = Math.min(this.width - 1, Math.ceil(x1)), ay = Math.max(0, Math.floor(y0)), by = Math.min(this.height - 1, Math.ceil(y1));
    for (let y = ay; y <= by; y++) {
      const cy = clamp01(Math.min(y + 1, y1) - Math.max(y, y0));
      for (let x = ax; x <= bx; x++) { const cx = clamp01(Math.min(x + 1, x1) - Math.max(x, x0)); this.blend(x, y, c, cx * cy * alpha); }
    }
  }
  disc(cx: number, cy: number, r: number, c: RGB, alpha = 1) {
    const ax = Math.floor(cx - r - 1), bx = Math.ceil(cx + r + 1), ay = Math.floor(cy - r - 1), by = Math.ceil(cy + r + 1);
    for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) {
      const d = Math.hypot(x + .5 - cx, y + .5 - cy) - r;
      if (d < .5) this.blend(x, y, c, clamp01(.5 - d) * alpha);
    }
  }
  ring(cx: number, cy: number, r: number, width: number, c: RGB, alpha = 1) {
    const ax = Math.floor(cx - r - width), bx = Math.ceil(cx + r + width), ay = Math.floor(cy - r - width), by = Math.ceil(cy + r + width);
    for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) {
      const d = Math.abs(Math.hypot(x + .5 - cx, y + .5 - cy) - r) - width / 2;
      if (d < .5) this.blend(x, y, c, clamp01(.5 - d) * alpha);
    }
  }
  line(x0: number, y0: number, x1: number, y1: number, width: number, c: RGB, alpha = 1) {
    const h = width / 2, ax = Math.floor(Math.min(x0, x1) - h - 1), bx = Math.ceil(Math.max(x0, x1) + h + 1), ay = Math.floor(Math.min(y0, y1) - h - 1), by = Math.ceil(Math.max(y0, y1) + h + 1);
    const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy;
    for (let y = Math.max(0, ay); y <= Math.min(this.height - 1, by); y++) for (let x = Math.max(0, ax); x <= Math.min(this.width - 1, bx); x++) {
      const px = x + .5 - x0, py = y + .5 - y0, t = l2 < 1e-9 ? 0 : clamp01((px * dx + py * dy) / l2);
      const d = Math.hypot(px - t * dx, py - t * dy) - h;
      if (d < .5) this.blend(x, y, c, clamp01(.5 - d) * alpha);
    }
  }
  polyline(points: [number, number][], width: number, c: RGB, alpha = 1, dash?: [number, number]) {
    if (!dash) { for (let i = 1; i < points.length; i++) this.line(points[i - 1][0], points[i - 1][1], points[i][0], points[i][1], width, c, alpha); return; }
    let on = true, left = dash[0];
    for (let i = 1; i < points.length; i++) {
      let [x0, y0] = points[i - 1]; const [x1, y1] = points[i];
      let seg = Math.hypot(x1 - x0, y1 - y0);
      while (seg > 1e-9) {
        const step = Math.min(seg, left), t = step / seg, xm = x0 + (x1 - x0) * t, ym = y0 + (y1 - y0) * t;
        if (on) this.line(x0, y0, xm, ym, width, c, alpha);
        x0 = xm; y0 = ym; seg -= step; left -= step;
        if (left <= 1e-9) { on = !on; left = on ? dash[0] : dash[1]; }
      }
    }
  }
  triangle(a: [number, number], b: [number, number], c3: [number, number], c: RGB, alpha = 1) {
    const ax = Math.max(0, Math.floor(Math.min(a[0], b[0], c3[0]))), bx = Math.min(this.width - 1, Math.ceil(Math.max(a[0], b[0], c3[0])));
    const ay = Math.max(0, Math.floor(Math.min(a[1], b[1], c3[1]))), by = Math.min(this.height - 1, Math.ceil(Math.max(a[1], b[1], c3[1])));
    const edge = (p: [number, number], q: [number, number], x: number, y: number) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]);
    const area = edge(a, b, c3[0], c3[1]);
    if (Math.abs(area) < 1e-9) return;
    // Four samples per pixel; a sample counts when it is on the inner side of all three edges.
    const inside = (px: number, py: number) => { const w0 = edge(b, c3, px, py), w1 = edge(c3, a, px, py), w2 = edge(a, b, px, py); return area > 0 ? w0 >= 0 && w1 >= 0 && w2 >= 0 : w0 <= 0 && w1 <= 0 && w2 <= 0; };
    for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) {
      const hits = (inside(x + .25, y + .25) ? 1 : 0) + (inside(x + .75, y + .25) ? 1 : 0) + (inside(x + .25, y + .75) ? 1 : 0) + (inside(x + .75, y + .75) ? 1 : 0);
      if (hits) this.blend(x, y, c, hits / 4 * alpha);
    }
  }
  /** Bitmap text; returns the width drawn. Anchor: left, center or right of x; y is the top. */
  text(x: number, y: number, text: string, scale: number, c: RGB, align: 'left' | 'center' | 'right' = 'left', alpha = 1, halo?: RGB): number {
    const w = textWidth(text, scale), x0 = Math.round(align === 'left' ? x : align === 'center' ? x - w / 2 : x - w), y0 = Math.round(y);
    if (halo) this.fillRect(x0 - scale, y0 - scale, x0 + w + scale, y0 + (GLYPH_H - 1) * scale + scale, halo, .72 * alpha);
    [...text].forEach((ch, i) => {
      const bits = glyph(ch), gx = x0 + i * ADVANCE * scale;
      for (let r = 0; r < GLYPH_H; r++) for (let col = 0; col < GLYPH_W; col++) if (bits[r * GLYPH_W + col] === '#') this.fillRect(gx + col * scale, y0 + r * scale, gx + (col + 1) * scale, y0 + (r + 1) * scale, c, alpha);
    });
    return w;
  }
  /** Copies another canvas at (x, y). */
  draw(src: Canvas, x: number, y: number) {
    for (let j = 0; j < src.height; j++) {
      const ty = y + j; if (ty < 0 || ty >= this.height) continue;
      for (let i = 0; i < src.width; i++) {
        const tx = x + i; if (tx < 0 || tx >= this.width) continue;
        const s = (j * src.width + i) * 3, d = (ty * this.width + tx) * 3;
        this.data[d] = src.data[s]; this.data[d + 1] = src.data[s + 1]; this.data[d + 2] = src.data[s + 2];
      }
    }
  }
}

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(bytes: Uint8Array) { let c = 0xffffffff; for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function chunk(type: string, body: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + body.length), view = new DataView(out.buffer);
  view.setUint32(0, body.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(body, 8);
  view.setUint32(8 + body.length, crc32(out.subarray(4, 8 + body.length)));
  return out;
}
/** RGB PNG with Sub filtering (compact for flat charts). */
export function encodePng(canvas: Canvas): Uint8Array {
  const { width, height, data } = canvas, stride = width * 3, raw = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 1;
    for (let x = 0; x < stride; x++) { const v = data[y * stride + x], left = x >= 3 ? data[y * stride + x - 3] : 0; raw[y * (stride + 1) + 1 + x] = (v - left) & 255; }
  }
  const header = new Uint8Array(13), hv = new DataView(header.buffer);
  hv.setUint32(0, width); hv.setUint32(4, height); header[8] = 8; header[9] = 2; header[10] = 0; header[11] = 0; header[12] = 0;
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', new Uint8Array(deflateSync(raw, { level: 9 }))), chunk('IEND', new Uint8Array())];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0; for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
