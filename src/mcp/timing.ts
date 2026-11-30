// Music timelines: imported once per session, then applied to the drill as it grows (tempo map, holds, meters,
// rehearsal marks and recording anchors are trimmed to the counts written so far).
import { countToSeconds, totalCounts, setStartCount } from '../domain';
import { PROJECT_LIMITS } from '../projectValidation';
import { parseMeterText } from '../meter';
import { ToolError } from './server';
import type { MusicTimeline } from './session';
import type { Meter, Project } from '../types';

type Region = MusicTimeline['tempo'][number];
const round = (n: number, k = 1e4) => Math.round(n * k) / k;

/** Accent groupings drill writers expect for common meters. */
export function meterOf(text: string | [number, number] | Meter): Meter {
  if (typeof text === 'object' && !Array.isArray(text)) return text;
  // "7/8 (3+2+2)" and "7/8 3+2+2" read as the grouped form "7/8:3+2+2".
  if (typeof text === 'string') { const g = /^\s*(\d+\s*\/\s*\d+)\s*[(\s]\s*(\d+(?:\s*\+\s*\d+)+)\s*\)?\s*$/.exec(text); if (g) text = `${g[1].replace(/\s+/g, '')}:${g[2].replace(/\s+/g, '')}`; }
  const [n, d] = Array.isArray(text) ? text : (() => { const m = /^\s*(\d+)\s*\/\s*(\d+)/.exec(text); if (!m) throw new ToolError(`Meter “${text}” should look like 4/4, 6/8 or 7/8:2+2+3.`); return [Number(m[1]), Number(m[2])]; })();
  if (typeof text === 'string' && text.includes(':')) {
    try { return parseMeterText(text); } catch (e) { throw new ToolError((e as Error).message); }
  }
  const grouping: Record<string, number[]> = { '6/4': [3, 3], '5/4': [3, 2], '7/4': [4, 3], '6/8': [3, 3], '9/8': [3, 3, 3], '12/8': [3, 3, 3, 3], '7/8': [2, 2, 3], '5/8': [3, 2], '10/8': [3, 3, 2, 2], '11/8': [3, 3, 3, 2] };
  const meter = { numerator: n, denominator: d, grouping: grouping[`${n}/${d}`] ?? [n] };
  if (![2, 4, 8, 16].includes(d) || n < 1 || n > 32) throw new ToolError(`Meter ${n}/${d} is not supported (1–32 beats over 2, 4, 8 or 16).`);
  return meter;
}
export const meterLabel = (m: Meter) => `${m.numerator}/${m.denominator}`;

function emptyTimeline(source: string, meter: Meter): MusicTimeline {
  return { source, totalCounts: 0, firstMeasure: 1, pickupCounts: 0, meter, meters: [], tempo: [], holds: [], marks: [], anchors: [], movements: [] };
}
function addRegion(t: MusicTimeline, r: Region) {
  if (r.endCount <= r.startCount) return;
  const last = t.tempo.at(-1);
  if (last && last.endCount === r.startCount && last.startTempo === last.endTempo && r.startTempo === r.endTempo && Math.abs(last.endTempo - r.startTempo) < 1e-9) last.endCount = r.endCount;
  else t.tempo.push({ ...r });
}
function addMark(t: MusicTimeline, count: number, label: string) {
  const clean = label.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 80);
  if (!clean) return;
  const existing = t.marks.find(m => m.count === count);
  if (existing) { if (!existing.label.toLowerCase().includes(clean.toLowerCase())) existing.label = `${existing.label} / ${clean}`.slice(0, 80); return; }
  let unique = clean, n = 2;
  while (t.marks.some(m => m.label.toLowerCase() === unique.toLowerCase())) unique = `${clean} (${n++})`.slice(0, 80);
  t.marks.push({ count, label: unique });
}
function addMeter(t: MusicTimeline, count: number, meter: Meter) {
  const current = [...t.meters].reverse().find(m => m.count <= count)?.meter ?? t.meter;
  if (count === 0) { t.meter = meter; return; }
  if (current.numerator === meter.numerator && current.denominator === meter.denominator && current.grouping.join() === meter.grouping.join()) return;
  t.meters = t.meters.filter(m => m.count !== count);
  t.meters.push({ count, meter });
}

export interface SectionSpec { label?: string; mark?: string | false; measures?: number; counts?: number; meter?: string; tempo?: number; endTempo?: number; tempoUnit?: 'count' | 'quarter' | 'dotted-quarter' | 'half' | 'eighth'; fermata?: number; pause?: number; movement?: string }
const unitScale = (unit: SectionSpec['tempoUnit'], meter: Meter) => {
  const quarter = meter.denominator / 4;
  switch (unit ?? 'count') { case 'quarter': return quarter; case 'dotted-quarter': return quarter * 1.5; case 'half': return quarter * 2; case 'eighth': return quarter / 2; default: return 1; }
};
/** A score described in words: sections of measures in a meter at a tempo, with ramps, fermatas and pauses. */
export function fromSections(sections: SectionSpec[], options: { pickupCounts?: number; firstMeasure?: number; title?: string } = {}): MusicTimeline {
  if (!sections.length) throw new ToolError('Describe at least one section of music.');
  const first = sections.find(s => s.meter);
  const t = emptyTimeline(options.title ?? 'sections', meterOf(first?.meter ?? '4/4'));
  t.firstMeasure = options.firstMeasure ?? 1; t.pickupCounts = options.pickupCounts ?? 0;
  let count = 0, meter = t.meter, tempo = sections.find(s => s.tempo)?.tempo ?? 120;
  let movementStart = 0, movementTitle: string | undefined;
  sections.forEach((s, i) => {
    if (s.movement !== undefined) {
      if (movementTitle !== undefined) t.movements.push({ title: movementTitle, startCount: movementStart, counts: count - movementStart });
      movementTitle = s.movement; movementStart = count;
    }
    if (s.pause !== undefined || (s.fermata !== undefined && !s.measures && !s.counts)) {
      const seconds = s.pause ?? s.fermata!;
      if (!(seconds > 0 && seconds <= PROJECT_LIMITS.holdSeconds)) throw new ToolError(`sections[${i}]: fermata/pause seconds must be 0–${PROJECT_LIMITS.holdSeconds}.`);
      t.holds = t.holds.filter(h => h.count !== count); t.holds.push({ count, seconds });
      return;
    }
    if (s.meter) meter = meterOf(s.meter);
    addMeter(t, count, meter);
    const scale = unitScale(s.tempoUnit, meter);
    if (s.tempo !== undefined) tempo = s.tempo * scale;
    const end = s.endTempo !== undefined ? s.endTempo * scale : tempo;
    const counts = s.counts ?? (s.measures ?? 0) * meter.numerator + (i === 0 ? t.pickupCounts : 0);
    if (!Number.isInteger(counts) || counts < 1) throw new ToolError(`sections[${i}] needs measures (or counts) as a positive whole number.`);
    for (const value of [tempo, end]) if (value < PROJECT_LIMITS.tempo.min || value > PROJECT_LIMITS.tempo.max) throw new ToolError(`sections[${i}]: tempo ${value} counts/min is outside ${PROJECT_LIMITS.tempo.min}–${PROJECT_LIMITS.tempo.max}. Counts are the meter's ${meter.denominator === 8 ? 'eighth notes' : 'beats'}.`);
    addRegion(t, { startCount: count, endCount: count + counts, startTempo: tempo, endTempo: end });
    if (s.mark !== false && (s.mark ?? s.label)) addMark(t, count, String(s.mark ?? s.label));
    count += counts; tempo = end;
    if (s.fermata !== undefined) { if (!(s.fermata > 0 && s.fermata <= PROJECT_LIMITS.holdSeconds)) throw new ToolError(`sections[${i}].fermata must be 0–${PROJECT_LIMITS.holdSeconds} seconds.`); t.holds = t.holds.filter(h => h.count !== count); t.holds.push({ count, seconds: s.fermata }); }
  });
  if (movementTitle !== undefined) t.movements.push({ title: movementTitle, startCount: movementStart, counts: count - movementStart });
  t.totalCounts = count;
  t.holds = t.holds.filter(h => h.count < count).sort((a, b) => a.count - b.count);
  return finish(t);
}

const initials = (title: string) => { const words = title.split(/\s+/).filter(Boolean); return (words.length > 1 ? words.map(w => w[0]) .join('') : title.slice(0, 2)).toUpperCase(); };
interface SquidwriterMovement { title?: string; offsetCount?: number; offsetSeconds?: number; counts?: number; seconds?: number; gapAfter?: number; bars: { bar: number; count: number; meter: [number, number] }[]; tempo: { count: number; bpm: number; ramp?: boolean }[]; rehearsal?: Record<string, string>; times?: number[] }
/** Squidwriter timing exports: one movement {bars, tempo, rehearsal, times} or {movements: [...]}. Fractional ramp
 * points round to whole counts; exact per-count times become available for recording anchors. */
export function fromSquidwriter(input: unknown): MusicTimeline {
  const data = input as { movements?: SquidwriterMovement[] } & SquidwriterMovement;
  const movements: SquidwriterMovement[] = Array.isArray(data?.movements) ? data.movements : data && Array.isArray(data.bars) ? [{ ...data, offsetCount: 0, offsetSeconds: 0 }] : [];
  if (!movements.length) throw new ToolError('Squidwriter timing needs {bars, tempo, rehearsal, times} or {movements: [...]}.');
  const t = emptyTimeline('squidwriter', meterOf([4, 4]));
  let meterKey = '4,4', offset = 0, seconds = 0;
  const times: number[] = [];
  movements.forEach((m, mi) => {
    const counts = m.counts ?? (m.times ? m.times.length - 1 : m.bars.reduce((n, b) => Math.max(n, b.count + b.meter[0]), 0));
    const start = m.offsetCount ?? offset, startSeconds = m.offsetSeconds ?? seconds;
    const title = m.title ?? `Movement ${mi + 1}`;
    t.movements.push({ title, startCount: start, counts });
    m.tempo.forEach((e, i) => {
      const next = m.tempo[i + 1], a = start + Math.round(e.count), b = start + Math.round(next?.count ?? counts);
      if (b > a) t.tempo.push({ startCount: a, endCount: b, startTempo: e.bpm, endTempo: e.ramp && next ? next.bpm : e.bpm });
    });
    for (const bar of m.bars) {
      const g = start + bar.count, key = bar.meter.join(',');
      if (key !== meterKey && g > 0) t.meters.push({ count: g, meter: meterOf(bar.meter) });
      else if (g === 0 && key !== '4,4') t.meter = meterOf(bar.meter);
      meterKey = key;
      const reh = m.rehearsal?.[String(bar.bar)];
      if (bar.bar === 1) t.marks.push({ count: g, label: title });
      else if (reh) t.marks.push({ count: g, label: `${initials(title)} ${reh} (m${bar.bar})` });
    }
    if (m.times) for (let i = 0; i <= counts; i++) if (m.times[i] !== undefined && (i > 0 || times[start] === undefined)) times[start + i] = startSeconds + m.times[i];
    if (mi < movements.length - 1 && (m.gapAfter ?? 0) > 0) t.holds.push({ count: start + counts, seconds: m.gapAfter! });
    offset = start + counts; seconds = startSeconds + (m.seconds ?? (m.times ? m.times[counts] : 0)) + (m.gapAfter ?? 0);
  });
  t.totalCounts = offset;
  if (times.length === offset + 1 && times.every(v => Number.isFinite(v))) t.times = times;
  return finish(t);
}

/** A tap or beat list (seconds of each counted beat) becomes a tempo map plus exact recording anchors at downbeats. */
export function fromBeats(beats: number[], options: { meter?: string; firstDownbeat?: number; marks?: { beat: number; label: string }[] } = {}): MusicTimeline {
  if (!Array.isArray(beats) || beats.length < 3) throw new ToolError('Give at least three beat times in seconds.');
  for (let i = 1; i < beats.length; i++) if (!(beats[i] > beats[i - 1])) throw new ToolError(`Beat times must increase (beat ${i + 1}).`);
  const meter = meterOf(options.meter ?? '4/4'), t = emptyTimeline('beats', meter);
  const start = options.firstDownbeat ?? 0;
  const counted = beats.slice(start), counts = counted.length - 1;
  t.totalCounts = counts;
  // One region per bar at the bar's mean tempo, merged where steady.
  for (let c = 0; c < counts; c += meter.numerator) {
    const end = Math.min(counts, c + meter.numerator), bpm = 60 * (end - c) / (counted[end] - counted[c]);
    addRegion(t, { startCount: c, endCount: end, startTempo: round(bpm, 100), endTempo: round(bpm, 100) });
  }
  if (t.tempo.length > PROJECT_LIMITS.tempoEvents) {
    const k = Math.ceil(t.tempo.length / PROJECT_LIMITS.tempoEvents);
    const merged: Region[] = [];
    for (let i = 0; i < t.tempo.length; i += k) { const group = t.tempo.slice(i, i + k), a = group[0].startCount, b = group.at(-1)!.endCount, bpm = 60 * (b - a) / (counted[b] - counted[a]); merged.push({ startCount: a, endCount: b, startTempo: round(bpm, 100), endTempo: round(bpm, 100) }); }
    t.tempo = merged;
  }
  t.times = counted.map(s => s - counted[0]);
  for (const m of options.marks ?? []) addMark(t, m.beat - start, m.label);
  return finish(t);
}

/** Minimal XML element reader: enough of MusicXML partwise scores for timing. */
interface XmlNode { name: string; attrs: Record<string, string>; children: XmlNode[]; text: string }
function parseXml(text: string): XmlNode {
  const root: XmlNode = { name: '#root', attrs: {}, children: [], text: '' }, stack = [root];
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[\s\S]*?>|<\/([\w:.-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const top = stack.at(-1)!;
    if (m[2]) { if (stack.length > 1) stack.pop(); }
    else if (m[3]) {
      const attrs: Record<string, string> = {};
      for (const a of m[4].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[a[1]] = a[2] ?? a[3];
      const node: XmlNode = { name: m[3], attrs, children: [], text: '' };
      top.children.push(node);
      if (!m[5]) stack.push(node);
    } else if (m[6] !== undefined) top.text += m[6];
    else if (m[1] !== undefined) top.text += m[1];
  }
  return root;
}
const find = (n: XmlNode, name: string): XmlNode | undefined => { for (const c of n.children) { if (c.name === name) return c; const d = find(c, name); if (d) return d; } return undefined; };
const all = (n: XmlNode, name: string, out: XmlNode[] = []): XmlNode[] => { for (const c of n.children) { if (c.name === name) out.push(c); all(c, name, out); } return out; };
const child = (n: XmlNode | undefined, name: string) => n?.children.find(c => c.name === name);
const textOf = (n: XmlNode | undefined) => n?.text.trim() ?? '';

/** MusicXML (partwise): measures, time signatures, tempo marks (sound/metronome), rit./accel. ramps, rehearsal marks, fermatas. */
export function fromMusicXml(xml: string, options: { fermataSeconds?: number } = {}): MusicTimeline {
  const doc = parseXml(xml);
  const part = find(doc, 'part');
  if (!part) throw new ToolError('This MusicXML has no <part>. Export an uncompressed partwise .musicxml file.');
  const t = emptyTimeline('musicxml', meterOf([4, 4]));
  let divisions = 1, meter: Meter = t.meter, count = 0, tempo: number | undefined;
  const tempoMarks: { count: number; bpm: number }[] = [], rampWords: { count: number; kind: 'rit' | 'accel' }[] = [];
  const measures = part.children.filter(c => c.name === 'measure');
  if (!measures.length) throw new ToolError('This MusicXML part has no measures.');
  measures.forEach((measure, mi) => {
    let position = 0, longest = 0, lastNoteStart = 0;
    const countAt = (pos: number) => count + Math.round(pos / divisions * meter.denominator / 4 * 1e6) / 1e6;
    for (const el of measure.children) {
      if (el.name === 'attributes') {
        const d = Number(textOf(child(el, 'divisions'))); if (d > 0) divisions = d;
        const time = child(el, 'time');
        if (time) { const beats = Number(textOf(child(time, 'beats'))), type = Number(textOf(child(time, 'beat-type'))); if (beats > 0 && type > 0) { meter = meterOf([beats, type]); addMeter(t, count, meter); } }
      } else if (el.name === 'direction' || el.name === 'sound') {
        const sound = el.name === 'sound' ? el : find(el, 'sound');
        const at = countAt(position + Number(textOf(child(el, 'offset')) || 0));
        if (sound?.attrs.tempo) { const quarter = Number(sound.attrs.tempo); if (quarter > 0) tempoMarks.push({ count: Math.round(at), bpm: quarter * meter.denominator / 4 }); }
        else {
          const metronome = find(el, 'metronome');
          if (metronome) {
            const unit = textOf(child(metronome, 'beat-unit')), dotted = !!child(metronome, 'beat-unit-dot'), per = Number(textOf(child(metronome, 'per-minute')));
            const quarters: Record<string, number> = { whole: 4, half: 2, quarter: 1, eighth: .5, '16th': .25 };
            if (per > 0 && quarters[unit]) tempoMarks.push({ count: Math.round(at), bpm: per * quarters[unit] * (dotted ? 1.5 : 1) * meter.denominator / 4 });
          }
        }
        const reh = find(el, 'rehearsal'); if (reh && textOf(reh)) addMark(t, Math.round(at), textOf(reh));
        for (const w of all(el, 'words')) {
          const word = textOf(w).toLowerCase();
          if (/\b(rit|ritard|ritardando|rall|rallentando|allarg)/.test(word)) rampWords.push({ count: Math.round(at), kind: 'rit' });
          else if (/\b(accel|accelerando|stringendo)/.test(word)) rampWords.push({ count: Math.round(at), kind: 'accel' });
        }
      } else if (el.name === 'note') {
        const duration = Number(textOf(child(el, 'duration'))) || 0, chord = !!child(el, 'chord');
        const start = chord ? lastNoteStart : position;
        if (!chord) { lastNoteStart = position; position += duration; }
        if (find(el, 'fermata')) { const c = Math.round(countAt(start)); t.holds = t.holds.filter(h => h.count !== c); t.holds.push({ count: c, seconds: options.fermataSeconds ?? 2.5 }); }
      } else if (el.name === 'backup') position -= Number(textOf(child(el, 'duration'))) || 0;
      else if (el.name === 'forward') position += Number(textOf(child(el, 'duration'))) || 0;
      longest = Math.max(longest, position);
    }
    const written = meter.numerator, actual = Math.round(longest / divisions * meter.denominator / 4);
    const counts = measure.attrs.implicit === 'yes' && actual > 0 && actual < written ? actual : written;
    if (mi === 0 && measure.attrs.implicit === 'yes' && counts < written) { t.pickupCounts = counts; t.firstMeasure = 1; }
    count += counts;
  });
  t.totalCounts = count;
  if (!tempoMarks.length) tempoMarks.push({ count: 0, bpm: 120 * t.meter.denominator / 4 });
  tempoMarks.sort((a, b) => a.count - b.count);
  if (tempoMarks[0].count > 0) tempoMarks.unshift({ count: 0, bpm: tempoMarks[0].bpm });
  tempoMarks.forEach((mark, i) => {
    const next = tempoMarks[i + 1], end = next?.count ?? count;
    const ramp = rampWords.find(r => r.count >= mark.count && r.count < end && next && (r.kind === 'rit' ? next.bpm < mark.bpm : next.bpm > mark.bpm));
    if (ramp && ramp.count > mark.count) { addRegion(t, { startCount: mark.count, endCount: ramp.count, startTempo: mark.bpm, endTempo: mark.bpm }); addRegion(t, { startCount: ramp.count, endCount: end, startTempo: mark.bpm, endTempo: next!.bpm }); }
    else if (ramp) addRegion(t, { startCount: mark.count, endCount: end, startTempo: mark.bpm, endTempo: next!.bpm });
    else addRegion(t, { startCount: mark.count, endCount: end, startTempo: mark.bpm, endTempo: mark.bpm });
    tempo = mark.bpm;
  });
  void tempo;
  t.holds = t.holds.filter(h => h.count < count).sort((a, b) => a.count - b.count);
  return finish(t);
}

/** Standard MIDI files: tempo, time signature and marker meta events. */
export function fromMidi(bytes: Uint8Array): MusicTimeline {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (bytes.length < 14 || tag(0) !== 'MThd') throw new ToolError('This is not a standard MIDI file (missing MThd).');
  const division = view.getUint16(12);
  if (division & 0x8000) throw new ToolError('SMPTE-timed MIDI files are not supported; export with ticks per quarter note.');
  const tracks = view.getUint16(10);
  const events: { tick: number; kind: 'tempo' | 'meter' | 'mark' | 'end'; value: number | number[] | string }[] = [];
  let at = 8 + view.getUint32(4);
  for (let tr = 0; tr < tracks && at + 8 <= bytes.length; tr++) {
    if (tag(at) !== 'MTrk') throw new ToolError('Malformed MIDI track header.');
    const end = at + 8 + view.getUint32(at + 4); let p = at + 8, tick = 0, status = 0;
    const vlq = () => { let v = 0, b; do { b = bytes[p++]; v = (v << 7) | (b & 0x7f); } while (b & 0x80 && p < end); return v; };
    while (p < end) {
      tick += vlq();
      let s = bytes[p];
      if (s & 0x80) { status = s; p++; } else s = status;
      if (s === 0xff) {
        const type = bytes[p++], len = vlq(), data = bytes.subarray(p, p + len); p += len;
        if (type === 0x51 && len === 3) events.push({ tick, kind: 'tempo', value: (data[0] << 16) | (data[1] << 8) | data[2] });
        else if (type === 0x58 && len >= 2) events.push({ tick, kind: 'meter', value: [data[0], 2 ** data[1]] });
        else if (type === 0x06 || type === 0x01) { const text = new TextDecoder().decode(data).trim(); if (text && type === 0x06) events.push({ tick, kind: 'mark', value: text }); }
        else if (type === 0x2f) events.push({ tick, kind: 'end', value: 0 });
      } else if (s === 0xf0 || s === 0xf7) { const len = vlq(); p += len; }
      else { const hi = s & 0xf0; p += hi === 0xc0 || hi === 0xd0 ? 1 : 2; }
    }
    at = end;
  }
  events.sort((a, b) => a.tick - b.tick);
  const endTick = Math.max(0, ...events.map(e => e.tick));
  const t = emptyTimeline('midi', meterOf([4, 4]));
  // Count positions follow the active time signature's denominator.
  const meterEvents = events.filter(e => e.kind === 'meter') as { tick: number; value: number[] }[];
  if (!meterEvents.length || meterEvents[0].tick > 0) meterEvents.unshift({ tick: 0, value: [4, 4] });
  const countOf = (tick: number) => {
    let count = 0;
    for (let i = 0; i < meterEvents.length; i++) {
      const a = meterEvents[i].tick, b = meterEvents[i + 1]?.tick ?? Infinity, per = division * 4 / meterEvents[i].value[1];
      if (tick <= b) return count + (tick - a) / per;
      count += (b - a) / per;
    }
    return count;
  };
  for (const e of meterEvents) addMeter(t, Math.round(countOf(e.tick)), meterOf(e.value as [number, number]));
  const total = Math.max(1, Math.round(countOf(endTick)));
  const tempos = (events.filter(e => e.kind === 'tempo') as { tick: number; value: number }[]).map(e => ({ count: Math.round(countOf(e.tick)), usq: e.value, tick: e.tick }));
  if (!tempos.length || tempos[0].count > 0) tempos.unshift({ count: 0, usq: 500000, tick: 0 });
  const denominatorAt = (tick: number) => [...meterEvents].reverse().find(m => m.tick <= tick)!.value[1];
  tempos.forEach((e, i) => { const end = tempos[i + 1]?.count ?? total, bpm = round(60e6 / e.usq * denominatorAt(e.tick) / 4, 100); addRegion(t, { startCount: e.count, endCount: end, startTempo: bpm, endTempo: bpm }); });
  for (const e of events) if (e.kind === 'mark') addMark(t, Math.round(countOf(e.tick)), String(e.value));
  t.totalCounts = total;
  return finish(t);
}

function finish(t: MusicTimeline): MusicTimeline {
  t.tempo = t.tempo.filter(r => r.endCount > r.startCount && r.startCount < t.totalCounts).map(r => ({ ...r, endCount: Math.min(r.endCount, t.totalCounts) }));
  t.marks.sort((a, b) => a.count - b.count); t.meters.sort((a, b) => a.count - b.count);
  if (t.tempo.length > PROJECT_LIMITS.tempoEvents) throw new ToolError(`This music needs ${t.tempo.length} tempo regions; Squidware stores at most ${PROJECT_LIMITS.tempoEvents}. Simplify tempo changes or import a shorter excerpt.`);
  if (t.holds.length > PROJECT_LIMITS.tempoEvents) throw new ToolError(`This music has ${t.holds.length} fermatas; at most ${PROJECT_LIMITS.tempoEvents} are supported.`);
  if (t.meters.length > PROJECT_LIMITS.scoreEvents || t.marks.length > PROJECT_LIMITS.scoreEvents) throw new ToolError(`This music has ${t.meters.length} meter changes and ${t.marks.length} rehearsal marks; at most ${PROJECT_LIMITS.scoreEvents} of each are supported.`);
  for (const r of t.tempo) for (const v of [r.startTempo, r.endTempo]) if (v < PROJECT_LIMITS.tempo.min || v > PROJECT_LIMITS.tempo.max) throw new ToolError(`Tempo ${v} counts/min at count ${r.startCount} is outside ${PROJECT_LIMITS.tempo.min}–${PROJECT_LIMITS.tempo.max}.`);
  return t;
}

/** Tempo (counts per minute) of the music at a count. */
export function musicTempo(t: MusicTimeline, count: number): number {
  const r = t.tempo.find(r => count >= r.startCount && count < r.endCount) ?? (count >= t.totalCounts ? t.tempo.at(-1) : undefined);
  if (!r) return t.tempo[0]?.startTempo ?? 120;
  const f = r.endCount > r.startCount ? Math.min(1, (count - r.startCount) / (r.endCount - r.startCount)) : 0;
  return r.startTempo + (r.endTempo - r.startTempo) * f;
}
/** Measure and beat of a count on the music's own bar lines (including bars the drill has not reached yet). */
export function musicPosition(t: MusicTimeline, count: number): { measure: number; beat: number; meter: Meter; mark: string } {
  const spans = [{ count: 0, barStart: t.pickupCounts ? t.pickupCounts - t.meter.numerator : 0, measure: t.firstMeasure - (t.pickupCounts ? 1 : 0), meter: t.meter }];
  for (const change of t.meters) {
    const prev = spans.at(-1)!, offset = change.count - prev.barStart;
    spans.push({ count: change.count, barStart: change.count, measure: prev.measure + Math.floor(offset / prev.meter.numerator), meter: change.meter });
  }
  const span = [...spans].reverse().find(s => s.count <= count + 1e-9) ?? spans[0], offset = count - span.barStart;
  return { measure: span.measure + Math.floor(offset / span.meter.numerator + 1e-9), beat: Math.round((offset - Math.floor(offset / span.meter.numerator + 1e-9) * span.meter.numerator + 1) * 1000) / 1000, meter: span.meter, mark: t.marks.filter(m => m.count <= count).at(-1)?.label ?? '' };
}
export function measureCount(t: MusicTimeline, measure: number, beat = 1): number {
  for (let c = 0; c <= t.totalCounts; c++) { const p = musicPosition(t, c); if (p.measure === measure && Math.abs(p.beat - beat) < 1e-9) return c; if (p.measure > measure) break; }
  throw new ToolError(`Measure ${measure} beat ${beat} is not in the imported music (${t.totalCounts} counts, measures ${t.firstMeasure}–${musicPosition(t, Math.max(0, t.totalCounts - 1)).measure}).`);
}
/** Recording time of a music count when the source gives exact times. */
export function musicSeconds(t: MusicTimeline, count: number): number | undefined {
  if (!t.times) return undefined;
  const i = Math.floor(count), f = count - i;
  if (i >= t.times.length - 1) return t.times.at(-1);
  return f ? t.times[i] + (t.times[i + 1] - t.times[i]) * f : t.times[i];
}

/** Applies the music to a candidate project, trimmed to the counts written so far. */
export function syncMusic(project: Project, t: MusicTimeline): Project {
  const total = totalCounts(project);
  const regions = t.tempo.filter(r => r.startCount < total).map(r => r.endCount <= total ? { ...r } : { ...r, endCount: total, endTempo: round(r.startTempo + (r.endTempo - r.startTempo) * (total - r.startCount) / (r.endCount - r.startCount), 1e6) });
  const holds = t.holds.filter(h => h.count < total);
  const next: Project = { ...project, meter: t.meter, score: { firstMeasure: t.firstMeasure, pickupCounts: t.pickupCounts, changes: t.meters.filter(c => c.count > 0 && c.count < total), marks: t.marks.filter(m => m.count <= total) }, tempoMap: { version: 1, regions, holds } };
  const anchors = t.anchors.filter(a => a.count >= 1 && a.count <= total);
  if (anchors.length) next.audioAnchors = anchors; else delete next.audioAnchors;
  let at = 0;
  next.openingTiming = { ...project.openingTiming, tempo: clampTempo(musicTempo(t, 0)) };
  next.moves = project.moves.map(m => { const tempo = clampTempo(musicTempo(t, at)); at += m.counts; return { ...m, tempo }; });
  return next;
}
const clampTempo = (v: number) => Math.min(PROJECT_LIMITS.tempo.max, Math.max(PROJECT_LIMITS.tempo.min, Math.round(v * 100) / 100));

/** Musical events for planning set boundaries. */
export function musicCues(t: MusicTimeline, project?: Project) {
  const events: { count: number; kind: string; label: string }[] = [];
  for (const m of t.movements) events.push({ count: m.startCount, kind: 'movement', label: m.title });
  for (const m of t.marks) events.push({ count: m.count, kind: 'rehearsal', label: m.label });
  for (const c of t.meters) events.push({ count: c.count, kind: 'meter', label: meterLabel(c.meter) });
  if (t.meters.length || t.marks.length) events.push({ count: 0, kind: 'meter', label: meterLabel(t.meter) });
  t.tempo.forEach((r, i) => {
    const prev = t.tempo[i - 1];
    if (r.startTempo !== r.endTempo) events.push({ count: r.startCount, kind: r.endTempo < r.startTempo ? 'ritardando' : 'accelerando', label: `${round(r.startTempo, 100)}→${round(r.endTempo, 100)} over ${r.endCount - r.startCount} counts` });
    else if (!prev || Math.abs(prev.endTempo - r.startTempo) > 1e-9) events.push({ count: r.startCount, kind: 'tempo', label: `${round(r.startTempo, 100)} counts/min` });
  });
  for (const h of t.holds) events.push({ count: h.count, kind: 'fermata', label: `${h.seconds} s hold` });
  events.sort((a, b) => a.count - b.count || a.kind.localeCompare(b.kind));
  const nominal = nominalSeconds(t);
  return events.map(e => ({ ...e, ...musicPosition(t, e.count), meter: meterLabel(musicPosition(t, e.count).meter), seconds: round(musicSeconds(t, e.count) ?? nominal(e.count), 1000), ...(project ? { drillCounts: totalCounts(project) } : {}) }));
}
/** Seconds from count 0 using the tempo regions and holds (no recording). */
export function nominalSeconds(t: MusicTimeline): (count: number) => number {
  return (count: number) => {
    let s = 0;
    for (const r of t.tempo) {
      if (count <= r.startCount) break;
      const c = Math.min(count, r.endCount) - r.startCount, slope = (r.endTempo - r.startTempo) / (r.endCount - r.startCount);
      s += Math.abs(slope) < 1e-12 ? c * 60 / r.startTempo : 60 / slope * Math.log1p(slope * c / r.startTempo);
    }
    for (const h of t.holds) if (h.count < count) s += h.seconds;
    return s;
  };
}

/** Recording anchors only where the tempo map misses a set arrival (or a requested count) by more than the tolerance. */
export function fitAnchors(project: Project, _music: MusicTimeline, times: (count: number) => number | undefined, tolerance: number, extra: number[] = []) {
  const total = totalCounts(project);
  const arrivals = project.sets.map((_, i) => setStartCount(project, i)).filter(c => c > 0);
  const nominal = { ...project, audioAnchors: undefined } as Project;
  const counts = new Set<number>(extra.filter(c => Number.isInteger(c) && c > 0 && c <= total));
  let worstBefore = 0;
  for (const c of arrivals) {
    const want = times(c); if (want === undefined) continue;
    const miss = Math.abs(countToSeconds(nominal, c) - want);
    worstBefore = Math.max(worstBefore, miss);
    if (miss > tolerance) counts.add(c);
  }
  const anchors = [...counts].sort((a, b) => a - b).flatMap(c => { const s = times(c); return s === undefined || s <= 0 ? [] : [{ count: c, seconds: round(s) }]; });
  if (anchors.length > PROJECT_LIMITS.tempoEvents) throw new ToolError(`Fitting needs ${anchors.length} anchors; at most ${PROJECT_LIMITS.tempoEvents} are allowed. Raise the tolerance.`);
  return { anchors, worstBefore };
}
