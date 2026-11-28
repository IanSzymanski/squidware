// Shared harness for the MCP test shows: every edit goes through the Squidware MCP server over stdio.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpClient } from '../mcp-client.mjs';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export async function show(name, build, { profile, features = [], exceptions = [] } = {}) {
  const out = path.join(process.env.SHOW_OUT ?? path.join(root, 'node_modules/.cache/mcp-shows'), name);
  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
  const client = new McpClient({ quiet: false, cwd: root });
  await client.initialize();
  const log = [], started = Date.now();
  let calls = 0;
  const call = async (tool, args, opts = {}) => {
    calls++;
    const t = Date.now(), r = await client.call(tool, args, opts);
    log.push(`- ${tool} (${Date.now() - t} ms): ${r.text.split('\n')[0]}`);
    if (process.env.VERBOSE) console.log(log.at(-1));
    const close = r.data?.incomingMove?.closeCalls;
    if (process.env.VERBOSE === '2' && close?.length) console.log(`    close: ${close.map(c => `${c.pair} ${c.yards}@${c.atCount}`).join(', ')}`);
    return r;
  };
  try {
    const { session, review = {} } = await build(call);
    const save = await call('project_save', { session, path: path.join(out, `${name}.squid`), overwrite: true });
    const analysis = await call('analysis_run', { session });
    const lint = await call('drill_lint', { session, profile, ...(process.env.STOP_AT ? {} : { features, exceptions }) });
    await call('render_contact_sheet', { session, columns: 4, tileWidth: 440, out: path.join(out, 'contact-sheet.png') });
    for (const set of review.sets ?? []) await call('render_set', { session, set, width: 1400, out: path.join(out, `set-${String(set).padStart(2, '0')}.png`) });
    for (const set of review.moves ?? []) await call('render_move', { session, set, format: 'png-strip', out: path.join(out, `move-into-${String(set).padStart(2, '0')}.png`) });
    for (const set of review.gifs ?? []) await call('render_move', { session, set, format: 'gif', width: 720, out: path.join(out, `move-into-${String(set).padStart(2, '0')}.gif`) });
    const summary = await call('project_summary', { session, detail: true });
    const report = [`# ${summary.data.title}`, '', `${summary.data.ensemble} · ${summary.data.performers} performers · ${summary.data.sets} sets · ${summary.data.counts} counts · ${summary.data.seconds} s`, '',
      `Analysis: ${analysis.text.split('\n')[0]}`, `Lint (${profile}): ${lint.text.split('\n')[0]}`, `Tool calls: ${calls} · ${((Date.now() - started) / 1000).toFixed(1)} s`, '',
      '## Sets', ...summary.data.setList.map(s => `- Set ${s.number} ${s.name !== String(s.number) ? `“${s.name}” ` : ''}· count ${s.arrivalCount}${s.measure ? ` · m${s.measure}` : ''}${s.counts ? ` · ${s.counts} counts @ ${s.tempo}` : ''}${s.notes ? ` — ${s.notes}` : ''}`),
      '', '## Findings', ...(analysis.data.findings.length ? analysis.data.findings.map(f => `- ${f.id} ${f.type} ${f.severity}: ${f.performers.join('/')} at count ${f.atCount}${f.distanceYards !== undefined ? ` (${f.distanceYards} yd)` : ''}${f.stepSize ? ` (${f.stepSize})` : ''}`) : ['- none']),
      '', '## Lint', ...(lint.data.warnings.length ? lint.data.warnings.map(w => `- [${w.severity}] ${w.rule} · Set ${w.set}: ${w.rationale}`) : ['- clean']),
      ...(lint.data.documentedExceptions?.length ? ['', '## Documented exceptions', ...lint.data.documentedExceptions.map(w => `- ${w.rule} · Set ${w.set}: ${w.reason}`)] : []),
      '', '## Tool log', ...log];
    fs.writeFileSync(path.join(out, 'report.md'), report.join('\n'));
    console.log(`${name}: ${save.text.split('\n')[0]} ${analysis.text.split('\n')[0]} ${lint.text.split('\n')[0]}`);
    return { out, session, call };
  } finally { await client.close(); }
}
