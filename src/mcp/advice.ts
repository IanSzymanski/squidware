// Notices about a call's parameters: values whose meaning changed in a server update (shown once per connection), and
// parameters the call gives but the tool does not read for the options chosen (shown every time).

interface MeaningChange { key: string; tools: string[]; param: string; value: unknown; note: string }
const MEANING_CHANGES: MeaningChange[] = [
  { key: 'assign:keep-order', tools: ['form_place', 'form_preview'], param: 'assign', value: 'keep-order',
    note: 'assign "keep-order" changed meaning in the 2026-11-29 update: ranks fill in the order people stand front to back, then minimum travel inside each rank, so sections may share a rank; calls written before then assign differently. Use "voiced" or "section-runs" to keep sections together.' },
  { key: 'assign:battery', tools: ['form_place', 'form_preview'], param: 'assign', value: 'battery',
    note: 'assign "battery" changed meaning in server 0.5.0: it is a voiced drumline (basses together in voice order, snares, tenors, cymbals at the ends; layered on blocks), mirrored halves on forms centred on the 50, chosen by the fewest close passes from where the drums stand; earlier it laid a fixed pattern without judging the move.' },
  { key: 'fit:true', tools: ['form_place', 'form_preview'], param: 'fit', value: true,
    note: 'fit: true changed meaning in server 0.5.0: it slides the shape at most about 3 yd; when that is not enough the shape stays where asked and the result offers the counts the move needs and a halfway picture (fit: "halfway") instead of moving the shape far.' },
];

/** Where a placement-level parameter can appear: the call itself, or any of its placements. */
const valuesOf = (args: Record<string, unknown>, param: string): unknown[] => [args[param], ...(Array.isArray(args.placements) ? (args.placements as Record<string, unknown>[]).map(p => p?.[param]) : [])];

const ORDERLESS = new Set(['min-travel', 'keep-order', 'list-order', 'by-label', 'reverse-label']);
const RANKLESS = new Set([...ORDERLESS, 'section-runs', 'section-layers', 'section-columns']);
const OP_PARAMS: Record<string, string[]> = {
  rotate: ['degrees'], spiral: ['degrees', 'factor', 'preserveIntervals'], translate: ['forward', 'back', 'side1', 'side2', 'unit'],
  scale: ['factor', 'preserveIntervals'], expand: ['factor', 'preserveIntervals'], 'mirror-sides': [], 'mirror-front-back': [], combined: ['ops'],
};
const PATTERN_PARAMS: Record<string, string[]> = {
  late: ['counts'], early: ['counts'], window: ['start', 'end'], ripple: ['counts', 'spread', 'order'], cascade: ['counts', 'spread', 'order'],
  canon: ['counts', 'spread', 'order', 'travel'], stabs: ['hits', 'burst'], hold: [], clear: [], sequence: ['sections', 'counts'],
};
const unread = (given: string[], used: string[]) => given.filter(k => !used.includes(k));
const list = (keys: string[]) => keys.map(k => `"${k}"`).join(', ');

function ignored(name: string, args: Record<string, unknown>): string[] {
  const out: string[] = [];
  if (name === 'move_transform' && typeof args.op === 'string' && OP_PARAMS[args.op]) {
    const all = [...new Set(Object.values(OP_PARAMS).flat())], extra = unread(all.filter(k => args[k] !== undefined), OP_PARAMS[args.op]);
    if (extra.length) out.push(`op "${args.op}" does not read ${list(extra)}; ${extra.length > 1 ? 'they were' : 'it was'} ignored${args.op !== 'combined' ? ' (use op "combined" with ops to apply several)' : ' (give each op its own fields inside ops)'}.`);
  }
  if (name === 'move_schedule' && typeof args.pattern === 'string' && PATTERN_PARAMS[args.pattern]) {
    const all = [...new Set(Object.values(PATTERN_PARAMS).flat())], extra = unread(all.filter(k => args[k] !== undefined), PATTERN_PARAMS[args.pattern]);
    if (extra.length) out.push(`pattern "${args.pattern}" does not read ${list(extra)}; ignored.`);
    if (['ripple', 'cascade', 'canon'].includes(args.pattern) && args.spread !== undefined && args.counts !== undefined) out.push(`counts and spread both given: spread (${args.spread} counts across the group) was used and counts ignored.`);
  }
  if ((name === 'form_place' || name === 'form_preview') && Array.isArray(args.placements)) (args.placements as Record<string, unknown>[]).forEach((pl, n) => {
    if (!pl || typeof pl !== 'object') return;
    const assign = String(pl.assign ?? 'min-travel'), extra = [...(ORDERLESS.has(assign) ? ['sectionOrder', 'order'] : []), ...(RANKLESS.has(assign) ? ['rankSections'] : [])].filter(k => pl[k] !== undefined);
    if (extra.length) out.push(`placements[${n}]: assign "${assign}" does not read ${list(extra)}; ignored (section-runs, section-layers and section-columns read sectionOrder; section-ranks and voiced read rankSections and order).`);
  });
  return out;
}

/** A fresh adviser for one connection: meaning changes are told once, ignored parameters every time. */
export function parameterAdvice(): (name: string, args: Record<string, unknown>) => string[] {
  const told = new Set<string>();
  return (name, args) => {
    const out: string[] = [];
    for (const c of MEANING_CHANGES) if (c.tools.includes(name) && !told.has(c.key) && valuesOf(args, c.param).some(v => v === c.value)) { told.add(c.key); out.push(c.note); }
    return [...out, ...ignored(name, args)];
  };
}
