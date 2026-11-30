// Animated GIF encoder: a shared popularity palette (5 bits per channel), nearest-colour mapping and LZW.
import type { Canvas } from './raster';

function palette(frames: Canvas[]): { colors: number[][]; index: (r: number, g: number, b: number) => number } {
  const counts = new Map<number, number>();
  for (const f of frames) for (let i = 0; i < f.data.length; i += 3 * 2) { const k = ((f.data[i] >> 3) << 10) | ((f.data[i + 1] >> 3) << 5) | (f.data[i + 2] >> 3); counts.set(k, (counts.get(k) ?? 0) + 1); }
  const top = [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 256).map(([k]) => [((k >> 10) & 31) * 8 + 4, ((k >> 5) & 31) * 8 + 4, (k & 31) * 8 + 4]);
  while (top.length < 2) top.push([0, 0, 0]);
  const cache = new Map<number, number>();
  return { colors: top, index: (r, g, b) => {
    const k = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3), hit = cache.get(k); if (hit !== undefined) return hit;
    let best = 0, bd = Infinity;
    top.forEach((c, i) => { const d = (c[0] - r) ** 2 + (c[1] - g) ** 2 + (c[2] - b) ** 2; if (d < bd) { bd = d; best = i; } });
    cache.set(k, best); return best;
  } };
}
function lzw(indices: Uint8Array, minCode: number): Uint8Array {
  const out: number[] = [], clear = 1 << minCode, end = clear + 1;
  let size = minCode + 1, next = end + 1, buffer = 0, bits = 0;
  const emit = (code: number) => { buffer |= code << bits; bits += size; while (bits >= 8) { out.push(buffer & 255); buffer >>>= 8; bits -= 8; } };
  let dict = new Map<number, number>();
  emit(clear);
  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i], key = prefix * 4096 + k, found = dict.get(key);
    if (found !== undefined) { prefix = found; continue; }
    emit(prefix);
    if (next < 4096) { dict.set(key, next++); if (next > (1 << size) && size < 12) size++; }
    else { emit(clear); dict = new Map(); size = minCode + 1; next = end + 1; }
    prefix = k;
  }
  emit(prefix);
  // Decoders widen codes after every code read; match that before the end code.
  if (next >= (1 << size) && size < 12) size++;
  emit(end);
  if (bits) out.push(buffer & 255);
  return new Uint8Array(out);
}
/** Encodes frames (same size) as a looping GIF; delay in hundredths of a second. */
export function encodeGif(frames: Canvas[], delay = 8): Uint8Array {
  const { width, height } = frames[0], pal = palette(frames);
  const bytes: number[] = [];
  const word = (v: number) => bytes.push(v & 255, (v >> 8) & 255);
  bytes.push(...[...'GIF89a'].map(c => c.charCodeAt(0)));
  word(width); word(height); bytes.push(0xf7, 0, 0);
  for (let i = 0; i < 256; i++) { const c = pal.colors[i] ?? [0, 0, 0]; bytes.push(c[0] & 255, c[1] & 255, c[2] & 255); }
  bytes.push(0x21, 0xff, 11, ...[...'NETSCAPE2.0'].map(c => c.charCodeAt(0)), 3, 1, 0, 0, 0);
  for (const f of frames) {
    bytes.push(0x21, 0xf9, 4, 0x04); word(delay); bytes.push(0, 0);
    bytes.push(0x2c); word(0); word(0); word(width); word(height); bytes.push(0);
    const idx = new Uint8Array(width * height);
    for (let i = 0; i < idx.length; i++) idx[i] = pal.index(f.data[i * 3], f.data[i * 3 + 1], f.data[i * 3 + 2]);
    bytes.push(8);
    const data = lzw(idx, 8);
    for (let i = 0; i < data.length; i += 255) { const n = Math.min(255, data.length - i); bytes.push(n); for (let k = 0; k < n; k++) bytes.push(data[i + k]); }
    bytes.push(0);
  }
  bytes.push(0x3b);
  return new Uint8Array(bytes);
}
