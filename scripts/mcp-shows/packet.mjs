// Builds a drill review packet from the built shows: renders and plain show sheets of the dots and the music they serve,
// nothing about the tools. Set notes written as "Music: … Drill: …" fill the music and drill columns.
// node scripts/mcp-shows/packet.mjs <out folder>   (SHOWS=fault-lines,glass-city,... picks shows; SHOW_OUT reads builds from there)
import { McpClient } from '../mcp-client.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const builds = process.env.SHOW_OUT ?? path.join(root, 'node_modules/.cache/mcp-shows');
const out = process.argv[2];
if (!out) { console.error('usage: node scripts/mcp-shows/packet.mjs <out folder>'); process.exit(1); }
const shows = (process.env.SHOWS ?? 'fault-lines,glass-city,gridiron-classic,pulse').split(',');

const concepts = {
  'fault-lines': 'A drum corps in three movements about the earth splitting and re-forming. The land mass rests, cracks into plates that sink, surge and collide; a tremor in 7/8 shears them, and an impact sends a shockwave out; a ballad in which the two plates drift apart, swing open round a channel and close to a crack; and a finale in which the crust ruptures into four shards that rise into twin peaks, slip along the fault and fold into one wedge that drives at the audience.',
  'glass-city': 'A high school band show about a city of glass. The city opens far away and surges forward on the downbeat of A (opener at 96, then 168); a ballad at 66 featuring the woodwinds as reflections in the windows; and a closer at 176 that accelerates to 192, from rush-hour traffic into gridlock and back to the skyline of the opening.',
  'gridiron-classic': 'A college show band in the traditional style: fanfare, a march with a drum break, a swing feature with a sax break and a shout chorus, the alma mater, and a fight-song closer that spells STATE.',
  pulse: 'An indoor percussion ensemble (19 battery, 13 front ensemble in one row across the front) on an 84 by 50 ft floor with a heart monitor upstage centre, in five scenes: the resting heart, beating and squeezing into a knot; one monitor trace with all nineteen that scrolls and races; arrhythmia in 7/8, collapsing to a flatline; the frozen flatline and the shock that restarts the heart; then the rings of the restart, the arrowhead of the drive and the heart again on the final hit.',
};

const c = new McpClient({ cwd: root, quiet: true });
await c.initialize();
const call = async (tool, args) => { const r = await c.call(tool, args, { allowError: true }); if (r.isError) console.error(`  ${tool}: ${r.text.split('\n')[0]}`); return r; };
fs.mkdirSync(out, { recursive: true });

for (const show of shows) {
  const file = path.join(builds, show, `${show}.squid`), dir = path.join(out, show);
  fs.mkdirSync(dir, { recursive: true });
  const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
  const session = (await call('project_open', { path: file })).data.session;
  const summary = (await call('project_summary', { session })).data;
  // A move's meter and tempo in musical terms (an eighth-note meter counts eighths), with any change inside it.
  const meters = [{ count: 0, meter: doc.meter }, ...(doc.score?.changes ?? []).filter(x => x.meter)].sort((a, b) => a.count - b.count);
  const meterAt = (count) => [...meters].reverse().find(x => x.count <= count + 1e-9)?.meter ?? doc.meter;
  const meterText = (m) => `${m.numerator}/${m.denominator}${m.grouping?.length > 1 ? ` (${m.grouping.join('+')})` : ''}`;
  const unit = (m) => ({ 2: 'half', 4: 'quarter', 8: 'eighth', 16: 'sixteenth' })[m.denominator] ?? 'beat';
  const music = (from, to) => {
    const regions = (doc.tempoMap?.regions ?? []).filter(r => r.endCount > from + 1e-9 && r.startCount < to - 1e-9);
    const m0 = meterAt(from), inside = meters.filter(x => x.count > from + 1e-9 && x.count < to - 1e-9);
    const t0 = Math.round(regions[0]?.startTempo ?? 0), t1 = Math.round(regions.at(-1)?.endTempo ?? t0);
    const held = (doc.tempoMap?.holds ?? []).some(h => h.count > from + 1e-9 && h.count <= to + 1e-9);
    return `${meterText(m0)}, ${unit(m0)} = ${t0 === t1 ? t0 : `${t0}→${t1}`}${inside.length ? `, then ${inside.map(x => meterText(x.meter)).join(', ')}` : ''}${held ? ', fermata' : ''}`;
  };
  const rows = summary.setList.map((s, k) => {
    const notes = (doc.sets[k]?.notes ?? '').replace(/\s*Visual score:[\s\S]*$/, '').replace(/\s+/g, ' ').replace(/\|/g, '/').trim();
    const [, idea = '', drill = notes] = notes.match(/^Music:\s*(.*?)\s*(?:Drill:\s*(.*))?$/) ?? [];
    const move = k ? `${s.counts} counts; ${music(s.arrivalCount - s.counts, s.arrivalCount)}` : `opens at ${music(0, 1)}`;
    return `| ${s.number} | ${s.name} | m${s.measure ?? ''} | ${move} | ${idea} | ${drill} |`;
  });
  const sections = summary.sections.map(x => `${x.name} ${x.count}`).join(', ');
  const sheet = [
    `# ${summary.title}`,
    '',
    `${summary.ensemble}. ${sections}.`,
    '',
    concepts[show] ?? '',
    '',
    `${summary.sets} sets, ${summary.counts} counts, about ${Math.round(summary.seconds)} s.`,
    '',
    '## Sets',
    '',
    'Each set lands on its measure; "move in" is the move into the set: its counts, meter and tempo. Music is the',
    'moment in the music the set and its move serve; drill is the designer\'s intent for the dots.',
    '',
    '| Set | Name | Measure | Move in | Music | Drill |',
    '|---|---|---|---|---|---|',
    ...rows,
    '',
  ].join('\n');
  fs.writeFileSync(path.join(dir, 'show.md'), sheet);
  await call('render_contact_sheet', { session, columns: 4, tileWidth: 480, out: path.join(dir, 'contact-sheet.png') });
  const pad = (n) => String(n).padStart(2, '0');
  for (const s of summary.setList) {
    await call('render_set', { session, set: s.number, view: 'box', zoom: Number(process.env.BOX_ZOOM ?? 1.4), width: 1100, paths: 'none', out: path.join(dir, `set-${pad(s.number)}-box.png`) });
    if (s.number > 1) await call('render_move', { session, set: s.number, format: 'png-strip', frames: 8, width: 440, out: path.join(dir, `move-${pad(s.number)}.png`) });
  }
  console.log(`${show}: ${summary.sets} sets rendered to ${dir}`);
}

fs.writeFileSync(path.join(out, 'README.md'), [
  '# Drill review packet',
  '',
  'One folder per show. In each:',
  '',
  '- `show.md`: the ensemble, the concept, and every set with its measure, the counts, meter and tempo of the move into',
  '  it, the moment in the music it serves, and the designer\'s intent for the dots.',
  '- `contact-sheet.png`: every set drawn from above, with the paths travelled into it. The audience (front sideline) is',
  '  at the bottom and Side 1 on the left; dots are coloured by section.',
  '- `set-NN-box.png`: set NN as the audience and judges see it from the press box. The figures only mark where each',
  '  performer stands: there is no horn, body or equipment work yet.',
  '- `move-NN.png`: eight moments of the move into set NN drawn from above (audience at the bottom), in order, with each',
  '  performer\'s travel.',
  '',
].join('\n'));
await c.close();
