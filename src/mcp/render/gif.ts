// Animated GIF encoder: a shared popularity palette (5 bits per channel), nearest-colour mapping and LZW. After the first
// frame only the rectangle that changed is written, with unchanged pixels transparent, so a mostly static field is cheap.
import type { Canvas } from './raster';

const TRANSPARENT = 255;
const key = (r: number, g: number, b: number) => ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);

function palette(frames: Canvas[]): { colors: number[][]; lut: Int16Array; index: (r: number, g: number, b: number) => number } {
  const counts = new Uint32Array(32768);
  for (const f of frames) { const d = f.data; for (let i = 0; i < d.length; i += 3 * 2) counts[key(d[i], d[i + 1], d[i + 2])]++; }
  const used: number[] = []; for (let k = 0; k < counts.length; k++) if (counts[k]) used.push(k);
  // One slot stays free for transparency.
  const top = used.sort((a, b) => counts[b] - counts[a] || a - b).slice(0, TRANSPARENT).map(k => [((k >> 10) & 31) * 8 + 4, ((k >> 5) & 31) * 8 + 4, (k & 31) * 8 + 4]);
  while (top.length < 2) top.push([0, 0, 0]);
  const lut = new Int16Array(32768).fill(-1);
  return { colors: top, lut, index: (r, g, b) => {
    const k = key(r, g, b), hit = lut[k]; if (hit >= 0) return hit;
    let best = 0, bd = Infinity;
    for (let i = 0; i < top.length; i++) { const c = top[i], d = (c[0] - r) ** 2 + (c[1] - g) ** 2 + (c[2] - b) ** 2; if (d < bd) { bd = d; best = i; } }
    lut[k] = best; return best;
  } };
}

// The LZW dictionary as typed arrays: code for (prefix, next index), valid only while its stamp matches the current table.
let CODES: Int16Array | undefined, STAMPS: Uint16Array | undefined, stamp = 0;
const freshTable = () => { CODES ??= new Int16Array(4096 * 256); STAMPS ??= new Uint16Array(4096 * 256); if (++stamp > 65535) { STAMPS.fill(0); stamp = 1; } };

function lzw(indices: Uint8Array, minCode: number, out: Bytes): void {
  const clear = 1 << minCode, end = clear + 1;
  let size = minCode + 1, next = end + 1, buffer = 0, bits = 0, fill = 0;
  const block = new Uint8Array(255);
  const flushBlock = () => { if (fill) { out.byte(fill); out.bytes(block.subarray(0, fill)); fill = 0; } };
  const emit = (code: number) => { buffer |= code << bits; bits += size; while (bits >= 8) { block[fill++] = buffer & 255; if (fill === 255) flushBlock(); buffer >>>= 8; bits -= 8; } };
  freshTable();
  const codes = CODES!, stamps = STAMPS!;
  emit(clear);
  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i], slot = prefix * 256 + k;
    if (stamps[slot] === stamp) { prefix = codes[slot]; continue; }
    emit(prefix);
    if (next < 4096) { codes[slot] = next++; stamps[slot] = stamp; if (next > (1 << size) && size < 12) size++; }
    else { emit(clear); freshTable(); size = minCode + 1; next = end + 1; }
    prefix = k;
  }
  emit(prefix);
  // Decoders widen codes after every code read; match that before the end code.
  if (next >= (1 << size) && size < 12) size++;
  emit(end);
  if (bits) { block[fill++] = buffer & 255; if (fill === 255) flushBlock(); }
  flushBlock();
}

/** A growable byte buffer. */
class Bytes {
  private buf = new Uint8Array(1 << 16); length = 0;
  private room(n: number) { if (this.length + n <= this.buf.length) return; let size = this.buf.length; while (size < this.length + n) size *= 2; const b = new Uint8Array(size); b.set(this.buf.subarray(0, this.length)); this.buf = b; }
  byte(v: number) { this.room(1); this.buf[this.length++] = v & 255; }
  word(v: number) { this.room(2); this.buf[this.length++] = v & 255; this.buf[this.length++] = (v >> 8) & 255; }
  bytes(v: ArrayLike<number>) { this.room(v.length); this.buf.set(v, this.length); this.length += v.length; }
  result() { return this.buf.slice(0, this.length); }
}

/** Encodes frames (same size) as a looping GIF; delay in hundredths of a second. */
export function encodeGif(frames: Canvas[], delay = 8): Uint8Array {
  const { width, height } = frames[0], pal = palette(frames), out = new Bytes();
  out.bytes([...'GIF89a'].map(c => c.charCodeAt(0)));
  out.word(width); out.word(height); out.bytes([0xf7, 0, 0]);
  for (let i = 0; i < 256; i++) { const c = pal.colors[i] ?? [0, 0, 0]; out.bytes([c[0] & 255, c[1] & 255, c[2] & 255]); }
  out.bytes([0x21, 0xff, 11, ...[...'NETSCAPE2.0'].map(c => c.charCodeAt(0)), 3, 1, 0, 0, 0]);
  let previous: Uint8Array | undefined;
  for (const f of frames) {
    const idx = new Uint8Array(width * height), d = f.data;
    const lut = pal.lut;
    for (let i = 0, j = 0; i < idx.length; i++, j += 3) { const hit = lut[key(d[j], d[j + 1], d[j + 2])]; idx[i] = hit >= 0 ? hit : pal.index(d[j], d[j + 1], d[j + 2]); }
    // The rectangle that changed since the last frame (the whole frame first); unchanged pixels inside it are transparent.
    let x0 = 0, y0 = 0, x1 = width - 1, y1 = height - 1;
    if (previous) {
      x0 = width; y0 = height; x1 = -1; y1 = -1;
      for (let y = 0; y < height; y++) for (let x = 0, i = y * width; x < width; x++, i++) if (idx[i] !== previous[i]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 < 0) { x0 = 0; y0 = 0; x1 = 0; y1 = 0; }
    }
    const w = x1 - x0 + 1, h = y1 - y0 + 1, part = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y + y0) * width + x + x0; part[y * w + x] = previous && idx[i] === previous[i] ? TRANSPARENT : idx[i]; }
    out.bytes([0x21, 0xf9, 4, previous ? 0x05 : 0x04]); out.word(delay); out.bytes([TRANSPARENT, 0]);
    out.byte(0x2c); out.word(x0); out.word(y0); out.word(w); out.word(h); out.byte(0);
    out.byte(8);
    lzw(part, 8, out);
    out.byte(0);
    previous = idx;
  }
  out.byte(0x3b);
  return out.result();
}
