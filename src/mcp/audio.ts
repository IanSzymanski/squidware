// Recording analysis: decode PCM (WAV natively, other formats through ffmpeg when present), onset strength and beat tracking.
import { spawnSync } from 'node:child_process';
import { ToolError } from './server';

export interface Pcm { rate: number; samples: Float32Array }

export function decodeWav(bytes: Uint8Array): Pcm {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), tag = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (bytes.length < 44 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new ToolError('Not a RIFF/WAVE file.');
  let at = 12, format = 0, channels = 0, rate = 0, bits = 0, data: Uint8Array | undefined;
  while (at + 8 <= bytes.length) {
    const id = tag(at), size = view.getUint32(at + 4, true), body = at + 8;
    if (id === 'fmt ') { format = view.getUint16(body, true); channels = view.getUint16(body + 2, true); rate = view.getUint32(body + 4, true); bits = view.getUint16(body + 14, true); if (format === 0xfffe && size >= 26) format = view.getUint16(body + 24, true); }
    else if (id === 'data') data = bytes.subarray(body, Math.min(bytes.length, body + size));
    at = body + size + (size & 1);
  }
  if (!data || !channels || !rate) throw new ToolError('The WAV file has no fmt/data chunk.');
  if (!((format === 1 && [8, 16, 24, 32].includes(bits)) || (format === 3 && bits === 32))) throw new ToolError(`Unsupported WAV encoding (format ${format}, ${bits} bits). Use PCM or 32-bit float.`);
  const width = bits / 8, frames = Math.floor(data.length / (width * channels)), out = new Float32Array(frames), dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  for (let i = 0; i < frames; i++) {
    let sum = 0;
    for (let c = 0; c < channels; c++) {
      const o = (i * channels + c) * width;
      sum += format === 3 ? dv.getFloat32(o, true) : bits === 8 ? (dv.getUint8(o) - 128) / 128 : bits === 16 ? dv.getInt16(o, true) / 32768 : bits === 24 ? ((dv.getUint8(o) | (dv.getUint8(o + 1) << 8) | (dv.getInt8(o + 2) << 16)) / 8388608) : dv.getInt32(o, true) / 2147483648;
    }
    out[i] = sum / channels;
  }
  return { rate, samples: out };
}
export function decodeAudio(path: string, bytes: Uint8Array): Pcm {
  if (String.fromCharCode(...bytes.subarray(0, 4)) === 'RIFF') return decodeWav(bytes);
  const run = spawnSync('ffmpeg', ['-v', 'error', '-i', path, '-f', 'f32le', '-ac', '1', '-ar', '22050', '-'], { maxBuffer: 1 << 30 });
  if (run.error || run.status !== 0) throw new ToolError('Only WAV decodes without ffmpeg. Install ffmpeg (on PATH) for MP3, M4A, OGG or FLAC, or export a WAV.');
  const buf = run.stdout as Buffer;
  return { rate: 22050, samples: new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.byteLength / 4)) };
}

/** Onset strength: positive log-energy flux in four bands, 100 frames per second. */
function onsetEnvelope(pcm: Pcm): { env: Float32Array; fps: number } {
  const fps = 100, hop = Math.max(1, Math.round(pcm.rate / fps)), n = Math.floor(pcm.samples.length / hop);
  const env = new Float32Array(n), prev = [0, 0, 0, 0];
  // One-pole filters split the signal into crude bands (low, low-mid, mid, high).
  const state = [0, 0, 0]; const k = [0.02, 0.08, 0.3].map(f => 1 - Math.exp(-2 * Math.PI * f * 1000 / pcm.rate));
  for (let f = 0; f < n; f++) {
    const e = [0, 0, 0, 0];
    for (let i = f * hop; i < (f + 1) * hop && i < pcm.samples.length; i++) {
      const x = pcm.samples[i];
      state[0] += k[0] * (x - state[0]); state[1] += k[1] * (x - state[1]); state[2] += k[2] * (x - state[2]);
      const b = [state[0], state[1] - state[0], state[2] - state[1], x - state[2]];
      for (let j = 0; j < 4; j++) e[j] += b[j] * b[j];
    }
    let flux = 0;
    for (let j = 0; j < 4; j++) { const v = Math.log1p(1000 * e[j] / hop); flux += Math.max(0, v - prev[j]); prev[j] = v; }
    env[f] = flux;
  }
  // Remove the slow trend and normalize.
  const w = 50, out = new Float32Array(n); let acc = 0;
  for (let i = 0; i < n; i++) { acc += env[i]; if (i >= w) acc -= env[i - w]; out[i] = Math.max(0, env[i] - acc / Math.min(i + 1, w)); }
  const max = Math.max(1e-9, ...out); for (let i = 0; i < n; i++) out[i] /= max;
  return { env: out, fps };
}

/** Beat times by tempo autocorrelation and dynamic programming (Ellis 2007). */
export function detectBeats(pcm: Pcm, options: { minBpm?: number; maxBpm?: number; prior?: number } = {}): { bpm: number; beats: number[]; confidence: number } {
  const { env, fps } = onsetEnvelope(pcm);
  if (env.length < fps * 4) throw new ToolError('The recording is shorter than four seconds.');
  const minBpm = options.minBpm ?? 50, maxBpm = options.maxBpm ?? 220, prior = options.prior ?? 120;
  let bestLag = 0, bestScore = -Infinity, total = 0;
  const scores: number[] = [];
  for (let lag = Math.floor(60 * fps / maxBpm); lag <= Math.ceil(60 * fps / minBpm); lag++) {
    let s = 0; for (let i = lag; i < env.length; i++) s += env[i] * env[i - lag];
    const bpm = 60 * fps / lag, weight = Math.exp(-.5 * (Math.log2(bpm / prior) / .9) ** 2);
    const v = s * weight; scores.push(v); total += v;
    if (v > bestScore) { bestScore = v; bestLag = lag; }
  }
  const period = bestLag, alpha = 100;
  const score = new Float64Array(env.length), back = new Int32Array(env.length).fill(-1);
  for (let t = 0; t < env.length; t++) {
    let best = 0, from = -1;
    for (let tau = Math.round(period / 2); tau <= period * 2; tau++) {
      const p = t - tau; if (p < 0) break;
      const v = score[p] - alpha * Math.log(tau / period) ** 2;
      if (from < 0 || v > best) { best = v; from = p; }
    }
    score[t] = env[t] + (from >= 0 ? best : 0); back[t] = from;
  }
  let end = 0; for (let t = Math.max(0, env.length - period * 2); t < env.length; t++) if (score[t] > score[end]) end = t;
  const beats: number[] = [];
  for (let t = end; t >= 0; t = back[t]) { beats.unshift(t / fps); if (back[t] < 0) break; }
  return { bpm: Math.round(60 * fps / period * 10) / 10, beats: beats.map(b => Math.round(b * 1000) / 1000), confidence: Math.round(bestScore / Math.max(1e-9, total) * scores.length * 100) / 100 };
}
