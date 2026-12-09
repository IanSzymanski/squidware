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
  let calls = 0, cueCalls = 0;
  // Each cue a visual_cue call wrote: its set, kind and performers, checked against the cue sheet at the end.
  const cueKeys = [];
  const call = async (tool, args, opts = {}) => {
    calls++;
    const t = Date.now(), r = await client.call(tool, args, opts);
    if (tool === 'visual_cue' && !r.isError) { cueCalls++; const c = r.data?.cue ?? {}; cueKeys.push({ set: Number(c.set ?? args.set), kind: args.cue, performers: typeof c.performers === 'string' ? c.performers : undefined }); }
    log.push(`- ${tool} (${Date.now() - t} ms): ${r.text.split('\n')[0]}`);
    if (process.env.VERBOSE) console.log(log.at(-1));
    const close = r.data?.incomingMove?.closeCalls;
    if (process.env.VERBOSE === '2' && close?.length) console.log(`    close: ${close.map(c => `${c.pair} ${c.yards}@${c.atCount}`).join(', ')}`);
    return r;
  };
  try {
    const { session, review: wanted = {} } = await build(call);
    // With STOP_AT, only render what has been built.
    const upTo = Number(process.env.STOP_AT ?? Infinity), review = Object.fromEntries(Object.entries(wanted).map(([k, v]) => [k, v.filter(n => n <= upTo)]));
    const save = await call('project_save', { session, path: path.join(out, `${name}.squid`), overwrite: true });
    const analysis = await call('analysis_run', { session });
    const lint = await call('drill_lint', { session, profile, ...(process.env.STOP_AT ? {} : { features, exceptions }) });
    await call('render_contact_sheet', { session, columns: 4, tileWidth: 440, out: path.join(out, 'contact-sheet.png') });
    for (const set of review.sets ?? []) await call('render_set', { session, set, width: 1400, out: path.join(out, `set-${String(set).padStart(2, '0')}.png`) });
    for (const set of review.moves ?? []) await call('render_move', { session, set, format: 'png-strip', out: path.join(out, `move-into-${String(set).padStart(2, '0')}.png`) });
    for (const set of review.gifs ?? []) await call('render_move', { session, set, format: 'gif', width: 720, out: path.join(out, `move-into-${String(set).padStart(2, '0')}.gif`) });
    const summary = await call('project_summary', { session, detail: true });
    // Every visual_cue the script wrote must still be in the score at the end (notes edits used to erase them).
    // Plié, flags up and second may live only in the 3D choreography, so a cue counts once wherever it is stored.
    const score = await call('visual_score', { session }), rows = score.data.cues.map(r => ({ set: r.set, kind: r.cue.replace(/ \(3D\)$/, '').split(' ')[1], performers: r.performers }));
    const lost = cueKeys.filter(k => !rows.some(r => r.set === k.set && r.kind === k.kind && (k.performers === undefined || r.performers === k.performers))).length;
    const report = [`# ${summary.data.title}`, '', `${summary.data.ensemble} · ${summary.data.performers} performers · ${summary.data.sets} sets · ${summary.data.counts} counts · ${summary.data.seconds} s`, '',
      `Analysis: ${analysis.text.split('\n')[0]}`, `Lint (${profile}): ${lint.text.split('\n')[0]}`, `Visual score: ${score.data.cues.length} line(s) on the cue sheet; ${cueCalls - lost} of ${cueCalls} visual_cue call(s) still there.`, `Tool calls: ${calls} · ${((Date.now() - started) / 1000).toFixed(1)} s`, '',
      '## Sets', ...summary.data.setList.map(s => `- Set ${s.number} ${s.name !== String(s.number) ? `“${s.name}” ` : ''}· count ${s.arrivalCount}${s.measure ? ` · m${s.measure}` : ''}${s.counts ? ` · ${s.counts} counts @ ${s.tempo}` : ''}${s.notes ? ` — ${s.notes}` : ''}`),
      '', '## Findings', ...(analysis.data.findings.length ? analysis.data.findings.map(f => `- ${f.id} ${f.type} ${f.severity}: ${f.performers.join('/')} at count ${f.atCount}${f.distanceYards !== undefined ? ` (${f.distanceYards} yd)` : ''}${f.stepSize ? ` (${f.stepSize})` : ''}`) : ['- none']),
      '', '## Lint', ...(lint.data.warnings.length ? lint.data.warnings.map(w => `- [${w.severity}] ${w.rule} · Set ${w.set}: ${w.rationale}`) : ['- clean']),
      ...(lint.data.documentedExceptions?.length ? ['', '## Documented exceptions', ...lint.data.documentedExceptions.map(w => `- ${w.rule} · Set ${w.set}: ${w.reason}`)] : []),
      '', '## Tool log', ...log];
    // Ship gate: no danger, no step-size findings and no lint warnings beyond the documented exceptions; spacing warnings are reported.
    const gate = { findings: analysis.data.total ?? analysis.data.findings.length, danger: analysis.data.counts.danger, strides: analysis.data.counts.stride, lintWarnings: lint.data.warnings.filter(w => w.severity === 'warning').length, cuesLost: lost };
    const passed = gate.danger === 0 && gate.strides === 0 && gate.lintWarnings === 0 && gate.cuesLost === 0;
    report.splice(7, 0, `Gate: ${passed ? 'PASSED' : 'FAILED'} (${gate.danger} danger, ${gate.strides} step-size finding(s), ${gate.lintWarnings} lint warning(s), ${gate.cuesLost} visual cue(s) lost; ${gate.findings} finding(s) in all)`);
    fs.writeFileSync(path.join(out, 'report.md'), report.join('\n'));
    console.log(`${name}: ${save.text.split('\n')[0]} ${analysis.text.split('\n')[0]} ${lint.text.split('\n')[0]} ${score.data.cues.length} cue line(s); ${cueCalls - lost} of ${cueCalls} visual_cue cue(s) kept. Gate ${passed ? 'PASSED' : 'FAILED'}.`);
    if (!passed && process.env.GATE !== '0') process.exitCode = 1;
    return { out, session, call };
  } finally { await client.close(); }
}

/** Applies validated repairs move by move, only while they lower the dangers or the findings. By default only moves with
 * dangers or step-size findings are repaired (what the gate checks); `all` also works on moves with spacing warnings. */
export async function cleanUp(call, session, rounds = 3, { all = false } = {}) {
  // NO_REPAIR=1 skips the repair pass while iterating on geometry; the gate build runs it.
  if (process.env.NO_REPAIR) return undefined;
  for (let round = 0; round < rounds; round++) {
    const check = await call('analysis_run', { session });
    const serious = check.data.findings.filter(f => all || f.severity === 'danger' || f.type === 'stride');
    // Close passes are lint warnings the gate counts, and spacing findings repairs can fix.
    const lint = await call('drill_lint', { session });
    const passes = lint.data.warnings.filter(w => w.rule === 'close-pass' || w.rule === 'guard-spacing-move').map(w => w.set);
    const sets = [...new Set([...serious.map(f => f.move.toSet), ...passes])].sort((a, b) => a - b);
    if (!sets.length) break;
    let applied = 0;
    for (const set of sets) {
      const r = await call('repair_suggest', { session, set, maxSuggestions: 4 });
      const best = r.data.suggestions?.[0];
      if (best && (best.dangerAfter < best.dangerBefore || best.closePassesAfter < best.closePassesBefore || best.findingsAfter < best.findingsBefore)) { await call('repair_apply', { session, suggestion: best.id }); applied++; }
    }
    if (!applied) break;
  }
  await clearLint(call, session, rounds);
  return (await call('analysis_run', { session })).data.total;
}

/** Clears the lint warnings repair_suggest can name (close-pass, guard-spacing-move, step-size, phasing): each of its
 * suggestions is checked to lower that warning without adding another, so the first one is applied. */
async function clearLint(call, session, rounds) {
  const named = ['close-pass', 'guard-spacing-move', 'step-size', 'phasing'];
  for (let round = 0; round < rounds; round++) {
    const warnings = (await call('drill_lint', { session })).data.warnings.filter(w => named.includes(w.rule));
    let applied = 0;
    for (const key of [...new Set(warnings.map(w => `${w.set}|${w.rule}`))]) {
      const [set, rule] = key.split('|');
      const r = await call('repair_suggest', { session, set: Number(set), lint: rule }, { allowError: true });
      const best = r.isError ? undefined : r.data?.suggestions?.[0];
      if (best) { await call('repair_apply', { session, suggestion: best.id }); applied++; }
    }
    if (!applied) return;
  }
}

/** Calls a tool and, when it refuses with checked ways through, takes the first one that passes, as an agent following
 * the message would. Returns the result and the arguments that were used. */
/** Swaps the dots of neighbours whose straight paths into `set` pass closer than `min` yards, when the swap clears the
 * pass: one dot each, usually at the boundary of two sections' files, so the picture keeps its shape. Only for members
 * who travel the whole move (no late or early timing). With `before`, the two trade dots in the set before instead (so
 * each keeps its section's place in `set`), when that clears the pass without adding one in the move before.
 * Returns the swapped labels. */
export async function uncross(call, session, set, members, { min = .9, before = false } = {}) {
  const at = async s => Object.fromEntries((await call('query_positions', { session, set: s, members })).data.positions.map(q => [q.label, q]));
  const closest = (p0, p1, q0, q1) => {
    const dx = p0.x - q0.x, dy = p0.y - q0.y, vx = p1.x - p0.x - (q1.x - q0.x), vy = p1.y - p0.y - (q1.y - q0.y), vv = vx * vx + vy * vy;
    const t = vv ? Math.max(0, Math.min(1, -(dx * vx + dy * vy) / vv)) : 0;
    return Math.hypot(dx + vx * t, dy + vy * t);
  };
  const o = before ? await at(set - 2) : undefined, a = await at(set - 1), b = await at(set);
  const labels = Object.keys(b), dots = {};
  for (let i = 0; i < labels.length; i++) for (let j = i + 1; j < labels.length; j++) {
    const m = labels[i], n = labels[j];
    if (dots[m] || dots[n] || Math.hypot(a[m].x - a[n].x, a[m].y - a[n].y) > 3 || closest(a[m], b[m], a[n], b[n]) >= min) continue;
    if (before) {
      if (closest(a[n], b[m], a[m], b[n]) < min || closest(o[m], a[n], o[n], a[m]) < min) continue;
      dots[m] = { x: a[n].x, y: a[n].y }; dots[n] = { x: a[m].x, y: a[m].y };
    } else {
      if (closest(a[m], b[n], a[n], b[m]) < min) continue;
      dots[m] = { x: b[n].x, y: b[n].y }; dots[n] = { x: b[m].x, y: b[m].y };
    }
  }
  if (Object.keys(dots).length) await call('dots_set', { session, set: before ? set - 1 : set, dots });
  return Object.keys(dots);
}

export async function withWays(call, tool, args) {
  const first = await call(tool, args, { allowError: true });
  if (!first.isError) return { result: first, args };
  const details = first.data?.waysThrough ? first.data : first.data?.details ?? (() => { const line = first.text.split('\n').find(l => l.trim().startsWith('{"waysThrough"')); return line ? JSON.parse(line) : {}; })();
  for (const way of details.waysThrough ?? []) {
    const next = { ...args, ...way.args };
    for (const key of way.omit ?? []) delete next[key];
    const r = await call(tool, next, { allowError: true });
    if (!r.isError) return { result: r, args: next };
  }
  throw new Error(`${tool}: ${first.text.split('\n')[0]}`);
}

/** Runs the steps of a show in order; STOP_AT=n stops after the step that builds Set n (for designing set by set). */
export async function steps(list) {
  const stop = Number(process.env.STOP_AT ?? Infinity);
  for (const [set, run] of list) { if (set > stop) return false; await run(); }
  return true;
}

