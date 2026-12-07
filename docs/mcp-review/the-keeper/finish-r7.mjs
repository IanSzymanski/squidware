// The reviewer's round 7 finishing steps (scratchpad/review7/probe/p10, p11 and p12), chained here with their paths
// pointed at KEEPER_OUT: run after build-r7.mjs with the same KEEPER_OUT. Up to four repairs into Set 12; the back rank
// and battery re-voiced with sequence (one more repair if a warning is left); the front rank re-voiced, undone if it
// leaves more than one warning or a danger. Saves keeper-r7-best.squid and the renders.
import { open, OUT } from './lib.mjs';
const { c, call: raw } = await open();
const call = (tool, args, opts = {}) => raw(tool, args, { allowError: true, quiet: !!opts.quiet });
const F = OUT;
{ // p10
  const s = (await call('project_open', { path: `${F}/keeper-r7.squid` }, { quiet: true })).data.session;
  const lint = async () => (await call('drill_lint', { session: s, profile: 'high-school' }, { quiet: true })).data.warnings.filter(w => w.severity === 'warning');
  for (let k = 0; k < 4; k++) {
    const rs = await call('repair_suggest', { session: s, set: 12, maxSuggestions: 3 }, { quiet: true });
    const g = rs.data?.suggestions?.[0]; if (!g) { console.log('no suggestion:', rs.text.slice(0, 200)); break; }
    await call('repair_apply', { session: s, suggestion: g.id }, { quiet: true });
    const w = await lint(); const an = await call('analysis_run', { session: s }, { quiet: true });
    console.log(`round ${k}: applied "${rs.text.split('best: ')[1]?.slice(0, 140)}" -> lint ${w.length} (${w.map(x => (x.rationale || '').slice(0, 90)).join('; ')}), dangers ${an.data.findings.filter(f => f.severity === 'danger').length}`);
    if (!w.length) break;
  }
  await call('project_save', { session: s, path: `${F}/keeper-r7-fixed.squid`, overwrite: true }, { quiet: true });
}
{ // p11
  const s = (await call('project_open', { path: `${F}/keeper-r7-fixed.squid` }, { quiet: true })).data.session;
  const lint = async () => (await call('drill_lint', { session: s, profile: 'high-school' }, { quiet: true })).data.warnings.filter(w => w.severity === 'warning');
  const st = async (tag) => { const w = await lint(); const an = await call('analysis_run', { session: s }, { quiet: true }); console.log(tag, 'lint', w.length, w.map(x => x.rule + ' ' + x.set).join(','), 'dangers', an.data.findings.filter(f => f.severity === 'danger').length, 'stride', an.data.findings.filter(f => f.type === 'stride').length); return w.length; };
  const bat = (await call('query_positions', { session: s, set: 12, members: 'battery' }, { quiet: true })).data.positions; const bx = bat.reduce((a, p) => a + p.x, 0) / bat.length, by = bat.reduce((a, p) => a + p.y, 0) / bat.length;
  console.log('battery centre', bx.toFixed(2), by.toFixed(2));
  const back = ['Tubas', 'Flutes', 'Clarinets', 'Alto saxes', 'Tenor saxes', 'Bari saxes'];
  await call('form_place', { session: s, set: 12, placements: [
    { members: back, shape: { type: 'line', from: { x: 19.5, y: 31.8 }, to: { x: 80.5, y: 31.8 } }, assign: 'voiced', name: 'Landfall back' },
    { members: 'battery', shape: { type: 'block', center: { x: +bx.toFixed(2), y: +by.toFixed(2) }, rows: 4, columns: 5 }, assign: 'battery', name: 'Battery' }], sequence: true });
  const n = await st('after voiced+sequence:');
  if (n) { const rs = await call('repair_suggest', { session: s, set: 12, maxSuggestions: 3 }); const g = rs.data?.suggestions?.[0]; if (g) { await call('repair_apply', { session: s, suggestion: g.id }, { quiet: true }); await st('after one more repair:'); } }
  await call('project_save', { session: s, path: `${F}/keeper-r7-voiced.squid`, overwrite: true }, { quiet: true });
}
{ // p12
  const s = (await call('project_open', { path: `${F}/keeper-r7-voiced.squid` }, { quiet: true })).data.session;
  const lint = async () => (await call('drill_lint', { session: s, profile: 'high-school', features: [{ sets: [9, 10], members: 'G1' }, { sets: [7], members: 'battery' }, { sets: [5], members: 'Rifles' }], exceptions: [{ rule: 'section-static', performers: ['MP1'], reason: 'The mellophones hold the inner end of the bay through the 7/8 and the drum feature.' }] }, { quiet: true })).data.warnings.filter(w => w.severity === 'warning');
  const st = async (tag) => { const w = await lint(); const an = await call('analysis_run', { session: s }, { quiet: true }); const d = an.data.findings.filter(f => f.severity === 'danger').length; console.log(tag, 'lint', w.length, w.map(x => x.rule + ' ' + x.set + ' ' + (x.rationale || '').slice(0, 80)).join(','), 'dangers', d, 'stride', an.data.findings.filter(f => f.type === 'stride').length, 'findings', an.data.findings.length); return [w.length, d]; };
  await call('form_place', { session: s, set: 12, placements: [{ members: ['Trumpets', 'Mellophones', 'Trombones', 'Euphoniums'], shape: { type: 'line', from: { x: 19, y: 34 }, to: { x: 81, y: 34 } }, assign: 'voiced', name: 'Landfall front' }], sequence: true });
  const [n, d] = await st('front voiced:');
  if (n > 1 || d) { await call('history_undo', { session: s }, { quiet: true }); await st('undone:'); }
  await call('project_save', { session: s, path: `${F}/keeper-r7-best.squid`, overwrite: true }, { quiet: true });
  for (const set of [2, 9, 11, 12]) await call('render_set', { session: s, set, view: 'box', width: 1100, paths: 'none', out: `${F}/best-box-${set}.png` }, { quiet: true });
  await call('render_set', { session: s, set: 12, view: 'box', zoom: 2.2, width: 1100, paths: 'none', out: `${F}/best-box-12-zoom.png` }, { quiet: true });
  await call('render_contact_sheet', { session: s, columns: 4, tileWidth: 520, out: `${F}/best-contact.png` }, { quiet: true });
  await call('render_move', { session: s, set: 12, format: 'png-strip', view: 'box', frames: 8, width: 640, out: `${F}/best-move-12-strip.png` }, { quiet: true });
  await call('render_move', { session: s, set: 12, format: 'gif', view: 'box', width: 720, out: `${F}/best-move-12.gif` }, { quiet: true });
  const cr = await call('show_critique', { session: s, climax: 12 }, { quiet: true }); console.log(cr.text.split('\n').slice(0, 9).join(' | ').slice(0, 1500));
  const vs = await call('visual_score', { session: s }, { quiet: true }); console.log('cues', vs.data.cues.length, 'text lines', vs.text.split('\n').length);
}
await c.close();
