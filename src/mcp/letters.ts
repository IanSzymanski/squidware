// Block letters for script and letter forms: single-stroke polylines on a 4 × 6 grid (x to the right, y up), spaced into
// evenly placed dots so a band can spell a word that reads from the press box.
import { ToolError } from './server';
import type { Point } from '../types';

type Stroke = [number, number][];
const O: Stroke = [[1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5], [4, 1], [3, 0], [1, 0]];
const P_: Stroke[] = [[[0, 0], [0, 6], [3, 6], [4, 5], [4, 4], [3, 3], [0, 3]]];
export const STROKES: Record<string, Stroke[]> = {
  A: [[[0, 0], [2, 6], [4, 0]], [[1, 3], [3, 3]]],
  B: [[[0, 0], [0, 6], [3, 6], [4, 5], [4, 4], [3, 3], [0, 3]], [[3, 3], [4, 2], [4, 1], [3, 0], [0, 0]]],
  C: [[[4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0], [3, 0], [4, 1]]],
  D: [[[0, 0], [0, 6], [3, 6], [4, 5], [4, 1], [3, 0], [0, 0]]],
  E: [[[4, 6], [0, 6], [0, 0], [4, 0]], [[0, 3], [3, 3]]],
  F: [[[4, 6], [0, 6], [0, 0]], [[0, 3], [3, 3]]],
  G: [[[4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0], [3, 0], [4, 1], [4, 3], [2, 3]]],
  H: [[[0, 0], [0, 6]], [[4, 0], [4, 6]], [[0, 3], [4, 3]]],
  I: [[[1, 6], [3, 6]], [[2, 6], [2, 0]], [[1, 0], [3, 0]]],
  J: [[[4, 6], [4, 1], [3, 0], [1, 0], [0, 1]]],
  K: [[[0, 0], [0, 6]], [[4, 6], [0, 2]], [[1.4, 3.4], [4, 0]]],
  L: [[[0, 6], [0, 0], [4, 0]]],
  M: [[[0, 0], [0, 6], [2, 3], [4, 6], [4, 0]]],
  N: [[[0, 0], [0, 6], [4, 0], [4, 6]]],
  O: [O],
  P: P_,
  Q: [O, [[2.5, 1.5], [4, 0]]],
  R: [...P_, [[2, 3], [4, 0]]],
  S: [[[4, 5], [3, 6], [1, 6], [0, 5], [0, 4], [1, 3], [3, 3], [4, 2], [4, 1], [3, 0], [1, 0], [0, 1]]],
  T: [[[0, 6], [4, 6]], [[2, 6], [2, 0]]],
  U: [[[0, 6], [0, 1], [1, 0], [3, 0], [4, 1], [4, 6]]],
  V: [[[0, 6], [2, 0], [4, 6]]],
  W: [[[0, 6], [1, 0], [2, 4], [3, 0], [4, 6]]],
  X: [[[0, 0], [4, 6]], [[0, 6], [4, 0]]],
  Y: [[[0, 6], [2, 3], [4, 6]], [[2, 3], [2, 0]]],
  Z: [[[0, 6], [4, 6], [0, 0], [4, 0]]],
  '0': [O, [[0.6, 1], [3.4, 5]]],
  '1': [[[1, 5], [2, 6], [2, 0]], [[1, 0], [3, 0]]],
  '2': [[[0, 5], [1, 6], [3, 6], [4, 5], [4, 4], [0, 0], [4, 0]]],
  '3': [[[0, 5], [1, 6], [3, 6], [4, 5], [4, 4], [3, 3], [4, 2], [4, 1], [3, 0], [1, 0], [0, 1]], [[1.5, 3], [3, 3]]],
  '4': [[[3, 0], [3, 6], [0, 2], [4, 2]]],
  '5': [[[4, 6], [0, 6], [0, 3], [3, 3], [4, 2], [4, 1], [3, 0], [0, 0]]],
  '6': [[[4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0], [3, 0], [4, 1], [4, 2], [3, 3], [0, 3]]],
  '7': [[[0, 6], [4, 6], [1.5, 0]]],
  '8': [[[1, 3], [0, 4], [0, 5], [1, 6], [3, 6], [4, 5], [4, 4], [3, 3], [1, 3], [0, 2], [0, 1], [1, 0], [3, 0], [4, 1], [4, 2], [3, 3]]],
  '9': [[[0, 1], [1, 0], [3, 0], [4, 1], [4, 5], [3, 6], [1, 6], [0, 5], [0, 4], [1, 3], [4, 3]]],
  '!': [[[2, 6], [2, 2]], [[2, 0.2], [2, 0]]],
  '&': [[[4, 0], [1, 4.5], [1, 5.5], [1.5, 6], [2.5, 6], [3, 5.5], [3, 4.5], [0, 2], [0, 1], [1, 0], [2.5, 0], [4, 2]]],
};

const length = (s: Stroke) => s.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - s[i][0], p[1] - s[i][1]), 0);
/** Dots every `step` along each stroke, with a dot on every corner (so corners stay crisp and never pinch two dots together), merging dots closer than 0.8 of a step. */
function sample(strokes: Stroke[], step: number): Point[] {
  const out: Point[] = [];
  const add = (p: Point) => { if (!out.some(q => Math.hypot(q.x - p.x, q.y - p.y) < step * .8)) out.push(p); };
  for (const s of strokes) for (let i = 1; i < s.length; i++) {
    const a = s[i - 1], b = s[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.floor(L / step + 1e-9));
    for (let k = 0; k <= n; k++) add({ x: a[0] + (b[0] - a[0]) * k / n, y: a[1] + (b[1] - a[1]) * k / n });
  }
  return out;
}
/** Exactly n dots on one letter's strokes, as evenly as the strokes allow. */
function letterDots(strokes: Stroke[], n: number): Point[] {
  if (n < 1) return [];
  const total = strokes.reduce((a, s) => a + length(s), 0);
  let lo = total / (n * 4), hi = total, best = sample(strokes, total / n);
  for (let k = 0; k < 40; k++) {
    const mid = (lo + hi) / 2, pts = sample(strokes, mid);
    if (pts.length >= n) { best = pts; lo = mid; } else hi = mid;
  }
  // Drop the dots with the closest neighbours until the count is exact.
  while (best.length > n) {
    let worst = 0, wd = Infinity;
    best.forEach((p, i) => { const d = Math.min(...best.filter((_, j) => j !== i).map(q => Math.hypot(q.x - p.x, q.y - p.y))); if (d < wd) { wd = d; worst = i; } });
    best.splice(worst, 1);
  }
  return best;
}

/** A word as dots: letters `height` yards tall (front to back), reading from the audience, centred on `center`. */
export function textDots(text: string, count: number, center: Point, height: number, spacingRatio = .45): Point[] {
  const word = text.toUpperCase().replace(/\s+/g, ' ');
  const letters = [...word].map(ch => ch === ' ' ? null : STROKES[ch] ?? (() => { throw new ToolError(`No letter form for “${ch}”. Letters A–Z, digits, ! and & are available.`); })());
  const glyphs = letters.filter((l): l is Stroke[] => !!l);
  if (!glyphs.length) throw new ToolError('text needs at least one letter.');
  const lengths = glyphs.map(g => g.reduce((a, s) => a + length(s), 0)), total = lengths.reduce((a, b) => a + b, 0);
  // Members per letter in proportion to stroke length, at least two each.
  const per = lengths.map(L => Math.max(2, Math.floor(count * L / total)));
  let short = count - per.reduce((a, b) => a + b, 0);
  const order = lengths.map((L, i) => ({ i, r: count * L / total - per[i] })).sort((a, b) => b.r - a.r);
  for (let k = 0; short > 0; k++, short--) per[order[k % order.length].i]++;
  for (let k = 0; short < 0; k++) { const i = order[order.length - 1 - (k % order.length)].i; if (per[i] > 2) { per[i]--; short++; } }
  const unit = height / 6, advance = 4 * unit * (1 + spacingRatio), space = advance * .6;
  const widths = letters.map(l => l ? advance : space), span = widths.reduce((a, b) => a + b, 0) - advance * spacingRatio / (1 + spacingRatio);
  let x0 = center.x - span / 2, g = 0;
  const out: Point[] = [];
  letters.forEach((l, i) => {
    if (l) { for (const p of letterDots(l, per[g++])) out.push({ x: x0 + p.x * unit, y: center.y + (3 - p.y) * unit }); }
    x0 += widths[i];
  });
  return out;
}
