// Round 9 finish: open the build's keeper-r9.squid, report the gate (dangers, step-size findings, lint warnings with the
// segment's features), save keeper-r9-best.squid and render the contact sheet, box views and the builds as strips and GIFs.
import { open, OUT } from './lib.mjs';
const { c, call: raw } = await open();
const call = (tool, args, opts = {}) => raw(tool, args, { allowError: true, quiet: !!opts.quiet });
const F = OUT, RENDER = (process.env.RENDER ?? '1') === '1';
const s = (await call('project_open', { path: `${F}/keeper-r9.squid` }, { quiet: true })).data.session;
const lintArgs = { session: s, profile: 'high-school', features: [{ sets: [9, 10], members: 'G1' }, { sets: [7], members: 'battery' }, { sets: [5], members: 'Rifles' }], exceptions: [{ rule: 'section-static', performers: ['MP1'], reason: 'The mellophones hold the inner end of the bay through the 7/8 and the drum feature.' }] };
const li = await call('drill_lint', lintArgs, { quiet: true }); const ws = li.data.warnings.filter(w => w.severity === 'warning');
const an = await call('analysis_run', { session: s }, { quiet: true });
console.log(`GATE lint warnings ${ws.length} [${ws.map(w => `${w.rule} set ${w.set} ${(w.performers || []).slice(0, 4).join('/')}: ${(w.rationale || '').slice(0, 120)}`).join(' || ')}] dangers ${an.data.findings.filter(f => f.severity === 'danger').length} step-size ${an.data.findings.filter(f => f.type === 'stride').length} findings ${an.data.findings.length}`);
await call('project_save', { session: s, path: `${F}/keeper-r9-best.squid`, overwrite: true }, { quiet: true });
const cr = await call('show_critique', { session: s, climax: 12 }, { quiet: true }); console.log('CRITIQUE', cr.text.split('\n').slice(0, 8).join(' | ').slice(0, 1400));
const vs = await call('visual_score', { session: s }, { quiet: true }); console.log('cues', vs.data.cues.length);
if (RENDER) {
  await call('render_contact_sheet', { session: s, columns: 4, tileWidth: 520, out: `${F}/r9-contact.png` }, { quiet: true });
  for (const set of [2, 4, 9, 12]) await call('render_set', { session: s, set, view: 'box', zoom: set === 12 ? 2.2 : 1.6, width: 1100, paths: 'none', out: `${F}/r9-box-${set}.png` }, { quiet: true });
  for (const set of (process.env.STRIPS ?? '2,4,12').split(',').map(Number)) {
    await call('render_move', { session: s, set, format: 'png-strip', view: 'box', frames: 8, width: 560, out: `${F}/r9-move-${set}-strip.png` }, { quiet: true });
    await call('render_move', { session: s, set, format: 'gif', view: 'box', width: 720, out: `${F}/r9-move-${set}.gif` }, { quiet: true });
  }
}
await c.close();
