// Recordings and portable packages: attach audio, find beats, check alignment and build .squidpack files.
import fs from 'node:fs';
import path from 'node:path';
import { countToSeconds, serializeProject, setStartCount } from '../../domain';
import { audioInfo, decodePackage, encodePackage } from '../../../electron/audio-package.cjs';
import { S } from '../schema';
import { ToolError, type Tool } from '../server';
import { edit, sessionOf, type Context } from '../context';
import { decodeAudio, detectBeats } from '../audio';
import { fromBeats } from '../timing';

const session = S.str('Session ID.');
const resolve = (ctx: Context, file: unknown) => { const full = path.resolve(ctx.cwd, String(file)); if (!fs.existsSync(full)) throw new ToolError(`No file at ${full}.`); return full; };

export const audioTools: Tool<Context>[] = [
  {
    name: 'audio_attach', title: 'Attach a recording',
    description: 'Associates a recording (WAV, MP3, OGG, M4A or FLAC, up to 200 MiB) with the session for package_build and alignment checks, and optionally sets the recording offset (seconds of audio before count 0).',
    inputSchema: S.obj({ session, path: S.str('Audio file.'), offsetSeconds: S.num('Seconds before count 0 (stored in the project).') }, ['session', 'path']),
    run(args, ctx) {
      const s = sessionOf(ctx, args), full = resolve(ctx, args.path), bytes = fs.readFileSync(full);
      let info; try { info = audioInfo(path.basename(full), bytes); } catch (e) { throw new ToolError((e as Error).message); }
      s.audio = { path: full, name: info.name, size: info.size };
      if (args.offsetSeconds !== undefined) edit(s, 'Set recording offset', draft => { draft.audioOffsetSeconds = Number(args.offsetSeconds); });
      return { summary: `Attached ${info.name} (${(info.size / 1048576).toFixed(1)} MiB, ${info.type}).`, data: { ...info, offsetSeconds: s.project.audioOffsetSeconds } };
    },
  },
  {
    name: 'audio_detect_beats', title: 'Detect beats',
    description: 'Finds the beat grid of a recording (onset strength, tempo autocorrelation and dynamic-programming beat tracking). WAV decodes natively; other formats need ffmpeg on PATH. With session and apply: true, imports the beats as the music timeline (tempo per bar plus exact recording times) starting at firstBeat.',
    inputSchema: S.obj({ path: S.str('Audio file.'), session: S.str('Session to apply the beats to.'), minBpm: S.num(), maxBpm: S.num(), expectedBpm: S.num('Prior tempo guess (default 120).'), apply: S.bool('Import as the session’s music timeline.'), meter: S.str('Meter for apply (default 4/4).'), firstBeat: S.int('Index of the beat that is count 0 (default 0).') }, ['path']),
    run(args, ctx) {
      const full = resolve(ctx, args.path), pcm = decodeAudio(full, new Uint8Array(fs.readFileSync(full)));
      const found = detectBeats(pcm, { minBpm: args.minBpm as number | undefined, maxBpm: args.maxBpm as number | undefined, prior: args.expectedBpm as number | undefined });
      let applied = false;
      if (args.apply) {
        const s = sessionOf(ctx, args), first = Number(args.firstBeat ?? 0);
        s.music = fromBeats(found.beats, { meter: args.meter as string | undefined, firstDownbeat: first });
        s.music.anchors = [];
        edit(s, 'Import detected beats', draft => { draft.audioOffsetSeconds = found.beats[first] ?? 0; });
        applied = true;
      }
      return { summary: `${found.beats.length} beats at about ${found.bpm} BPM (confidence ${found.confidence})${applied ? '; imported as the music timeline' : ''}.`, data: { bpm: found.bpm, confidence: found.confidence, seconds: Math.round(pcm.samples.length / pcm.rate * 100) / 100, beats: found.beats } };
    },
  },
  {
    name: 'audio_check_alignment', title: 'Check alignment',
    description: 'Compares every set arrival (tempo map + recording offset) with the nearest detected beat in the attached (or given) recording and reports per-set drift and the worst case. Use anchors_fit with the reported times to correct drift.',
    inputSchema: S.obj({ session, path: S.str('Recording (default: the attached one).'), expectedBpm: S.num() }, ['session']),
    annotations: { readOnlyHint: true },
    run(args, ctx) {
      const s = sessionOf(ctx, args), file = args.path ? resolve(ctx, args.path) : s.audio?.path;
      if (!file) throw new ToolError('Attach a recording with audio_attach or pass path.');
      const pcm = decodeAudio(file, new Uint8Array(fs.readFileSync(file))), { beats, bpm } = detectBeats(pcm, { prior: args.expectedBpm as number | undefined });
      const rows = s.project.sets.map((set, i) => {
        const count = setStartCount(s.project, i), predicted = countToSeconds(s.project, count) + s.project.audioOffsetSeconds;
        const nearest = beats.reduce((b, t) => Math.abs(t - predicted) < Math.abs(b - predicted) ? t : b, beats[0]);
        return { set: i + 1, name: set.name, count, predictedSeconds: Math.round(predicted * 1000) / 1000, nearestBeat: nearest, driftMs: Math.round((nearest - predicted) * 1000) };
      });
      const worst = rows.reduce((w, r) => Math.abs(r.driftMs) > Math.abs(w.driftMs) ? r : w, rows[0]);
      return { summary: `Worst drift ${worst.driftMs} ms at Set ${worst.set}; detected tempo about ${bpm} BPM.`, data: { bpm, sets: rows, worst, fix: rows.filter(r => r.count > 0 && Math.abs(r.driftMs) > 20).map(r => ({ count: r.count, seconds: Math.round((r.nearestBeat - s.project.audioOffsetSeconds) * 1000) / 1000 })) } };
    },
  },
  {
    name: 'package_build', title: 'Build a .squidpack',
    description: 'Writes a portable production package with the attached (or given) recording bundled inside, or referenced by a relative path, using the desktop app’s package format. Verifies the package decodes back to the same project.',
    inputSchema: S.obj({ session, out: S.str('Output .squidpack path.'), audio: S.str('Recording (default: the attached one).'), mode: S.enum(['bundle', 'reference']), overwrite: S.bool() }, ['session', 'out']),
    annotations: { destructiveHint: true },
    run(args, ctx) {
      const s = sessionOf(ctx, args), audioPath = args.audio ? resolve(ctx, args.audio) : s.audio?.path;
      if (!audioPath) throw new ToolError('Attach a recording first (audio_attach) or pass audio.');
      const out = path.resolve(ctx.cwd, String(args.out));
      if (fs.existsSync(out) && !args.overwrite) throw new ToolError(`${out} exists. Pass overwrite: true.`);
      const content = serializeProject(s.project), mode = (args.mode as 'bundle' | 'reference') ?? 'bundle', bytes = fs.readFileSync(audioPath);
      const reference = mode === 'reference' ? path.relative(path.dirname(out), audioPath).split(path.sep).join('/') : undefined;
      let pack: Uint8Array;
      try { pack = encodePackage(content, { name: path.basename(audioPath), bytes }, mode, reference); } catch (e) { throw new ToolError((e as Error).message); }
      const check = decodePackage(Buffer.from(pack));
      if (JSON.stringify(JSON.parse(check.content)) !== JSON.stringify(JSON.parse(content))) throw new ToolError('Package round trip changed the project; nothing was written.');
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, pack);
      return { summary: `Wrote ${path.basename(out)} (${(pack.length / 1048576).toFixed(1)} MiB, audio ${mode === 'bundle' ? 'bundled' : `referenced as ${reference}`}).`, data: { file: out, bytes: pack.length, audio: check.audio } };
    },
  },
];
