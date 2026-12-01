// Rendering tools: set charts, contact sheets and move animations from the real sampling model.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sampleProject, setStartCount, totalCounts } from '../../domain';
import { tempoAt } from '../../tempo';
import { effectiveMove } from '../../groupMotion';
import { sampleMovement } from '../../movementPaths';
import { S } from '../schema';
import { ToolError, type ImageOut, type Tool } from '../server';
import { contactSheet, drawChart, liveFormationOutlines, type ChartOptions } from '../render/chart';
import { drawBoxView } from '../render/perspective';
import { encodePng, type Canvas } from '../render/raster';
import { encodeGif } from '../render/gif';
import { measureOf, members, sessionOf, type Context } from '../context';
import { point, setIndex } from '../resolve';
import { posesAt, readScore, cueText, labelRanges, scoreTimeline } from '../visualScore';
import type { Point, Project } from '../../types';

const session = S.str('Session ID.');
const setRef = { type: ['integer', 'string'], description: 'Set number (1 = opening), ID or name.' };

/** Tempo of the move into a set as the music has it: "66" or "66→76" through an accelerando or ritardando. */
export function tempoText(project: Project, index: number): string {
  const move = project.moves[index - 1], start = setStartCount(project, index - 1);
  const a = Math.round(tempoAt(project, start + .01)), b = Math.round(tempoAt(project, start + move.counts - .01));
  return a === b ? String(a) : `${a}→${b}`;
}
export function setTitle(project: Project, index: number) {
  const set = project.sets[index], arrival = setStartCount(project, index), m = measureOf(project, arrival), move = index ? project.moves[index - 1] : undefined;
  const title = `Set ${index + 1}${set.name && set.name !== String(index + 1) ? ` · ${set.name}` : ''}`;
  const subtitle = [`count ${arrival}`, m ? `m${m.measure}${m.beat !== 1 ? ` beat ${m.beat}` : ''}${m.mark ? ` (${m.mark})` : ''}` : '', move ? `${move.counts} counts @ ${tempoText(project, index)}` : 'opening', `${project.performers.length} performers`].filter(Boolean).join(' · ');
  return { title, subtitle };
}
/** Sampled travel polylines for the move into a set (curves and group movement included). */
export function incomingPaths(project: Project, index: number, ids?: Set<string>): Record<string, Point[]> {
  if (index === 0) return {};
  const move = effectiveMove(project, index - 1), from = project.sets[index - 1].positions, to = project.sets[index].positions, out: Record<string, Point[]> = {};
  const steps = Math.max(8, Math.min(96, move.counts * 2));
  for (const p of project.performers) {
    if (ids && !ids.has(p.id)) continue;
    const a = from[p.id], b = to[p.id];
    if (!move.paths[p.id] && Math.hypot(a.x - b.x, a.y - b.y) < .05) continue;
    out[p.id] = Array.from({ length: steps + 1 }, (_, k) => sampleMovement(a, b, move.paths[p.id], move.counts * k / steps, move.counts, move.transition));
  }
  return out;
}
export interface SetRenderOptions { facings?: boolean; width?: number; labels?: ChartOptions['labels']; highlight?: string[]; paths?: 'incoming' | 'outgoing' | 'none'; ghosts?: boolean; forms?: boolean; grid?: boolean; markers?: ChartOptions['markers']; compact?: boolean; legend?: boolean }
/** Zoom centre: an explicit point, the centre of a selection, or of every marching performer. */
function focusPoint(s: ReturnType<typeof sessionOf>, positions: Record<string, Point>, input: unknown): Point {
  if (input && typeof input === 'object' && !Array.isArray(input) && 'x' in (input as object)) return input as Point;
  if (typeof input === 'string' && /,/.test(input) && !/^[A-Za-z]+\d/.test(input)) { try { return point(s.project, input as never); } catch { /* a selector */ } }
  const ids = input === undefined ? s.project.performers.filter(x => !s.fixed.has(x.id)).map(x => x.id) : members(s, input).map(x => x.id);
  const pts = ids.map(id => positions[id]).filter(Boolean);
  return { x: pts.reduce((a, q) => a + q.x, 0) / pts.length, y: pts.reduce((a, q) => a + q.y, 0) / pts.length };
}
/** The move's visual cues in one line for chart captions. */
export function cueCaption(project: Project, index: number, max = 3): string {
  if (index === 0) return '';
  const list = readScore(project).filter(c => c.set === index).map(c => `${cueText(c)} (${labelRanges(project, c.performers)})`);
  const core = (project.choreography ?? []).filter(c => c.toSetId === project.sets[index].id).map(c => `${c.start}–${c.end} ${c.preset} (${labelRanges(project, c.performerIds)})`);
  const all = [...list, ...core];
  return all.length ? `Visual: ${all.slice(0, max).join('; ')}${all.length > max ? ` +${all.length - max}` : ''}` : '';
}
export function setCanvas(project: Project, index: number, o: SetRenderOptions = {}): Canvas {
  const { title, subtitle: plain } = setTitle(project, index), caption = o.compact ? '' : cueCaption(project, index), subtitle = caption ? `${plain} · ${caption}` : plain;
  const paths = o.paths === 'outgoing' && index < project.sets.length - 1 ? incomingPaths(project, index + 1) : o.paths !== 'none' ? incomingPaths(project, index) : {};
  const ghosts = o.ghosts !== false && index > 0 && o.paths !== 'none' && o.paths !== 'outgoing' ? Object.fromEntries(Object.keys(paths).map(id => [id, project.sets[index - 1].positions[id]])) : undefined;
  return drawChart(project, { width: o.width, title, subtitle, positions: project.sets[index].positions, labels: o.labels, highlight: o.highlight, paths, ghosts, forms: o.forms === false ? [] : liveFormationOutlines(project, index), grid: o.grid, markers: o.markers, compact: o.compact, legend: o.legend, facings: o.facings === false ? undefined : project.sets[index].facings, props: propsAt(project, index) });
}
/** Visible props at a set with their names. */
export function propsAt(project: Project, index: number) {
  const set = project.sets[index];
  return (project.stagingObjects ?? []).flatMap(o => { const pose = set.staging?.[o.id]; return pose?.visible ? [{ x: pose.x, y: pose.y, width: pose.width, depth: pose.depth, angle: pose.angle, name: o.name }] : []; });
}
export const png = (canvas: Canvas): ImageOut => ({ data: Buffer.from(encodePng(canvas)).toString('base64'), mimeType: 'image/png' });
export async function renderSetImage(project: Project, index: number, o: SetRenderOptions = {}) { return png(setCanvas(project, index, o)); }

function output(ctx: Context, file: unknown, bytes: Uint8Array): string | undefined {
  if (!file) return undefined;
  const full = path.resolve(ctx.cwd, String(file));
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, bytes);
  return full;
}
const sets = (project: Project, input: unknown): number[] => {
  if (input === undefined || input === 'all') return project.sets.map((_, i) => i);
  if (typeof input === 'string' && /^\s*\d+\s*-\s*\d+\s*$/.test(input)) { const [a, b] = input.split('-').map(Number); return Array.from({ length: Math.abs(b - a) + 1 }, (_, k) => setIndex(project, Math.min(a, b) + k)); }
  if (!Array.isArray(input)) return [setIndex(project, input)];
  return input.map(v => setIndex(project, v));
};

export const renderTools: Tool<Context>[] = [
  {
    name: 'render_set', title: 'Render a set',
    description: 'PNG chart of a set (or any count with count): field markings, section-coloured dots, labels, live-formation outlines, facing ticks, the incoming travel with ghost dots at the previous set (paths: "incoming"), or the outgoing move. view: "box" draws the picture in perspective from the press box, as the audience and judges read it. Highlight performers by selector. Optionally writes the file to out.',
    inputSchema: S.obj({ session, set: setRef, view: S.enum(['chart', 'box'], 'chart (default, top-down) or box (perspective from the press box).'), zoom: S.num('Box view: 1 shows the whole field (default); 2–4 come closer to see horns, bodies and equipment.'), focus: { description: 'Box view zoom centre: a point or a performer selector (default the centre of the selected or all performers).' }, count: S.num('Render the picture at this show count instead (mid-move pictures use the real paths).'), width: S.int('Pixels (default 1200).', { minimum: 320, maximum: 4000 }), labels: S.enum(['auto', 'all', 'none', 'highlight']), highlight: { description: 'Performer selector to ring in yellow.' }, paths: { type: ['string', 'boolean'], enum: ['incoming', 'outgoing', 'none', true, false], description: 'incoming (default), outgoing, none; true means incoming and false none.' }, forms: S.bool('Outline live formations (default true).'), grid: S.bool('Faint 4-step grid.'), out: S.str('Also write the PNG to this path.') }, ['session']),
    annotations: { readOnlyHint: true },
    run(args, ctx) {
      const s = sessionOf(ctx, args), p = s.project, highlight = args.highlight === undefined ? undefined : members(s, args.highlight).map(x => x.id);
      let canvas: Canvas;
      if (args.view === 'box') {
        const count = args.count === undefined ? undefined : Math.max(0, Math.min(totalCounts(p), Number(args.count)));
        const index = args.set === undefined ? p.sets.length - 1 : setIndex(p, args.set);
        const positions = count === undefined ? p.sets[index].positions : sampleProject(p, count).positions, t = count === undefined ? setTitle(p, index) : { title: `Count ${Math.round(count * 100) / 100}`, subtitle: '' };
        const at = count ?? setStartCount(p, index), facings = count === undefined ? p.sets[index].facings : sampleProject(p, count).facings;
        const zoom = args.zoom === undefined ? 1 : Number(args.zoom), focus = zoom > 1 ? focusPoint(s, positions, args.focus) : undefined;
        const props = count === undefined ? (p.stagingObjects ?? []).flatMap(obj => { const pose = p.sets[index].staging?.[obj.id]; return pose ? [{ ...obj, ...pose }] : []; }) : sampleProject(p, count).staging;
        canvas = drawBoxView(p, { width: Number(args.width ?? 1200), title: t.title, subtitle: t.subtitle, positions, highlight, poses: posesAt(p, at, facings), zoom, focus, props });
      } else if (args.count !== undefined) {
        const count = Math.max(0, Math.min(totalCounts(p), Number(args.count))), sample = sampleProject(p, count), m = measureOf(p, count);
        canvas = drawChart(p, { width: Number(args.width ?? 1200), title: `Count ${Math.round(count * 100) / 100}${m ? ` · m${m.measure} beat ${m.beat}` : ''}`, subtitle: sample.setIndex ? `Move into Set ${sample.setIndex + 1}, count ${Math.round(sample.localCount * 100) / 100} of ${p.moves[sample.setIndex - 1].counts}` : 'Opening set', positions: sample.positions, labels: args.labels as never, highlight, grid: !!args.grid, facings: sample.facings });
      } else {
        const index = args.set === undefined ? p.sets.length - 1 : setIndex(p, args.set);
        canvas = setCanvas(p, index, { width: Number(args.width ?? 1200), labels: args.labels as never, highlight, paths: (args.paths === true ? 'incoming' : args.paths === false ? 'none' : args.paths as never) ?? 'incoming', forms: args.forms as boolean | undefined, grid: !!args.grid });
      }
      const image = png(canvas), file = output(ctx, args.out, Buffer.from(image.data, 'base64'));
      return { summary: `Rendered ${canvas.width}×${canvas.height}${file ? ` to ${file}` : ''}.`, data: { width: canvas.width, height: canvas.height, ...(file ? { file } : {}) }, images: [image] };
    },
  },
  {
    name: 'render_contact_sheet', title: 'Contact sheet',
    description: 'One PNG of many sets (default all) in a grid, each with its number, name, count and measure and its incoming paths, for reviewing flow and variety at a glance.',
    inputSchema: S.obj({ session, sets: { description: 'Set list, "all" or a range "5-12".' }, columns: S.int('Tiles per row (default 4).', { minimum: 1, maximum: 12 }), tileWidth: S.int('Pixels per tile (default 420).', { minimum: 240, maximum: 1200 }), paths: S.bool('Show incoming travel (default true).'), out: S.str('Also write the PNG here.') }, ['session']),
    annotations: { readOnlyHint: true },
    run(args, ctx) {
      const s = sessionOf(ctx, args), list = sets(s.project, args.sets);
      if (list.length > 128) throw new ToolError('At most 128 tiles.');
      const tiles = list.map(i => setCanvas(s.project, i, { width: Number(args.tileWidth ?? 420), compact: true, labels: 'none', paths: args.paths === false ? 'none' : 'incoming', legend: false }));
      const sheet = contactSheet(tiles, Number(args.columns ?? 4), 8, [226, 229, 226], `${s.project.title} · sets ${list[0] + 1}–${list.at(-1)! + 1}`);
      const image = png(sheet), file = output(ctx, args.out, Buffer.from(image.data, 'base64'));
      return { summary: `Contact sheet of ${list.length} set(s), ${sheet.width}×${sheet.height}${file ? `, written to ${file}` : ''}.`, data: { sets: list.map(i => i + 1), width: sheet.width, height: sheet.height, ...(file ? { file } : {}) }, images: [image] };
    },
  },
  {
    name: 'render_move', title: 'Render a move',
    description: 'Animates the move into a set using the real sampling (curves, holds, group movement): png-strip (frames in a grid with counts; best for reviewing in chat), gif (looping animation), or mp4 (needs ffmpeg on PATH). trails shows fading previous positions.',
    inputSchema: S.obj({ session, set: setRef, format: S.enum(['png-strip', 'gif', 'mp4']), frames: S.int('Frames (default: one per 2 counts for strips, 4 per count for animations).', { minimum: 2, maximum: 400 }), view: S.enum(['chart', 'box'], 'chart (default) or box (press box perspective, with horns, bodies and equipment).'), zoom: S.num('Box view zoom (1 = whole field).'), focus: { description: 'Box view zoom centre: a point or performer selector.' }, width: S.int('Frame width in pixels.'), trails: S.bool(), highlight: { description: 'Performer selector.' }, out: S.str('Output file (required for gif/mp4 unless you want inline base64).') }, ['session', 'set']),
    annotations: { readOnlyHint: true },
    run(args, ctx) {
      const s = sessionOf(ctx, args), p = s.project, index = setIndex(p, args.set);
      if (index === 0) throw new ToolError('Set 1 has no incoming move; render the move into a later set.');
      const format = String(args.format ?? 'png-strip'), move = p.moves[index - 1], start = setStartCount(p, index - 1);
      const strip = format === 'png-strip';
      const n = Number(args.frames ?? (strip ? Math.min(12, Math.max(4, Math.round(move.counts / 2) + 1)) : Math.min(240, move.counts * 4 + 1)));
      const width = Number(args.width ?? (strip ? 520 : 900));
      const highlight = args.highlight === undefined ? undefined : members(s, args.highlight).map(x => x.id);
      // Strips land on whole counts (beats a reader can count); animations keep their even spacing.
      const counts = Array.from({ length: n }, (_, k) => { const t = move.counts * k / (n - 1); return strip && k > 0 && k < n - 1 ? Math.round(t) : t; });
      const boxZoom = args.zoom === undefined ? 1 : Number(args.zoom), boxFocus = boxZoom > 1 ? focusPoint(s, p.sets[index].positions, args.focus) : undefined;
      const history: Record<string, Point[]> = {}, timeline = args.view === 'box' ? scoreTimeline(p) : undefined;
      const frames = counts.map((local, k) => {
        const sample = sampleProject(p, start + local), m = measureOf(p, start + local);
        const trails = args.trails ? Object.fromEntries(Object.entries(history).map(([id, pts]) => [id, pts.slice(-6)])) : undefined;
        for (const [id, q] of Object.entries(sample.positions)) (history[id] ??= []).push(q);
        const heading = `Set ${index + 1} · ct ${Math.round(local * 100) / 100}/${move.counts}${m ? ` · m${m.measure}.${m.beat}` : ''}`;
        if (args.view === 'box') return drawBoxView(p, { width, title: heading, subtitle: k === 0 ? 'start' : k === n - 1 ? 'arrival' : ' ', positions: sample.positions, highlight, legend: !strip, poses: posesAt(p, start + local, sample.facings, timeline), zoom: boxZoom, focus: boxFocus, props: sample.staging });
        return drawChart(p, { width, compact: strip, title: heading, subtitle: k === 0 ? 'start' : k === n - 1 ? 'arrival' : ' ', positions: sample.positions, labels: strip ? 'none' : 'auto', highlight, trails, legend: !strip, facings: sample.facings });
      });
      let bytes: Uint8Array, mime = 'image/png';
      if (strip) bytes = encodePng(contactSheet(frames, Math.min(4, frames.length), 6, [226, 229, 226], `${p.title} · move into Set ${index + 1} (${move.counts} counts)`));
      else if (format === 'gif') { bytes = encodeGif(frames, Math.max(2, Math.round(100 * 60 / move.tempo * move.counts / (n - 1)))); mime = 'image/gif'; }
      else {
        if (!args.out) throw new ToolError('mp4 output needs out.');
        const probe = spawnSync('ffmpeg', ['-version']);
        if (probe.status !== 0) throw new ToolError('ffmpeg is not on PATH. Use format "gif" or "png-strip".');
        const fps = Math.max(1, Math.round((n - 1) / (move.counts * 60 / move.tempo)));
        const raw = Buffer.concat(frames.map(f => Buffer.from(f.data)));
        const full = path.resolve(ctx.cwd, String(args.out));
        fs.mkdirSync(path.dirname(full), { recursive: true });
        const run = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${frames[0].width}x${frames[0].height}`, '-r', String(fps), '-i', '-', '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', full], { input: raw });
        if (run.status !== 0) throw new ToolError(`ffmpeg failed: ${run.stderr?.toString().slice(0, 300)}`);
        return { summary: `Wrote ${full} (${frames.length} frames at ${fps} fps).`, data: { file: full, frames: frames.length, fps } };
      }
      const file = output(ctx, args.out, bytes);
      const image = { data: Buffer.from(bytes).toString('base64'), mimeType: mime };
      return { summary: `${format} of the move into Set ${index + 1}: ${frames.length} frame(s)${file ? `, written to ${file}` : ''}.`, data: { frames: frames.length, counts: counts.map(c => Math.round(c * 100) / 100), ...(file ? { file } : {}) }, images: strip || !file ? [image] : [] };
    },
  },
];
