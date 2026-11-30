// JSON-patch-style edits (RFC 6902 operations on RFC 6901 pointers) with exact inverses, and stable project diffs.
import { dist } from '../authoring/geometry';
import { countToSeconds, setStartCount } from '../domain';
import { ToolError } from './server';
import type { Project } from '../types';

export interface PatchOp { op: 'add' | 'remove' | 'replace' | 'move' | 'copy' | 'test'; path: string; value?: unknown; from?: string }

export function pointer(path: string): string[] {
  if (path === '') return [];
  if (!path.startsWith('/')) throw new ToolError(`Patch path “${path}” must start with / (for example /sets/2/name).`);
  return path.slice(1).split('/').map(t => t.replace(/~1/g, '/').replace(/~0/g, '~'));
}
const encode = (tokens: string[]) => tokens.length ? '/' + tokens.map(t => t.replace(/~/g, '~0').replace(/\//g, '~1')).join('/') : '';
function parentOf(doc: unknown, tokens: string[], path: string): { parent: Record<string, unknown> | unknown[]; key: string } {
  let node: unknown = doc;
  for (const t of tokens.slice(0, -1)) {
    if (Array.isArray(node)) { const i = Number(t); if (!Number.isInteger(i) || i < 0 || i >= node.length) throw new ToolError(`${path}: index ${t} is outside the array.`); node = node[i]; }
    else if (node && typeof node === 'object') { if (!Object.hasOwn(node, t)) throw new ToolError(`${path}: “${t}” does not exist.`); node = (node as Record<string, unknown>)[t]; }
    else throw new ToolError(`${path}: cannot descend into a ${typeof node}.`);
  }
  if (!node || typeof node !== 'object') throw new ToolError(`${path}: parent is not an object or array.`);
  return { parent: node as Record<string, unknown>, key: tokens.at(-1)! };
}
function get(doc: unknown, path: string): unknown {
  let node = doc;
  for (const t of pointer(path)) {
    if (Array.isArray(node)) { const i = Number(t); if (!Number.isInteger(i) || i < 0 || i >= node.length) throw new ToolError(`${path}: index ${t} is outside the array.`); node = node[i]; }
    else if (node && typeof node === 'object' && Object.hasOwn(node, t)) node = (node as Record<string, unknown>)[t];
    else throw new ToolError(`${path} does not exist.`);
  }
  return node;
}
const has = (doc: unknown, path: string) => { try { get(doc, path); return true; } catch { return false; } };
const clone = <T>(v: T): T => v === undefined ? v : structuredClone(v);

/** Applies operations in order to a copy. Returns the new document and the inverse operations (in apply order). */
export function applyPatch<T>(doc: T, ops: PatchOp[]): { doc: T; inverse: PatchOp[] } {
  const out = structuredClone(doc) as unknown as Record<string, unknown>;
  const inverse: PatchOp[] = [];
  ops.forEach((op, index) => {
    const at = `operations[${index}] (${op.op} ${op.path})`;
    if (op.path === '') throw new ToolError(`${at}: replacing the whole project is not allowed; patch its members.`);
    const tokens = pointer(op.path);
    const set = (path: string, toks: string[], value: unknown, insert: boolean) => {
      const { parent, key } = parentOf(out, toks, path);
      if (Array.isArray(parent)) {
        const i = key === '-' ? parent.length : Number(key);
        if (!Number.isInteger(i) || i < 0 || i > parent.length || (!insert && i >= parent.length)) throw new ToolError(`${at}: index ${key} is outside the array.`);
        if (insert) parent.splice(i, 0, value); else parent[i] = value;
        return key === '-' ? encode([...toks.slice(0, -1), String(i)]) : path;
      }
      if (!insert && !Object.hasOwn(parent, key)) throw new ToolError(`${at}: “${key}” does not exist; use add.`);
      parent[key] = value;
      return path;
    };
    const remove = (path: string, toks: string[]) => {
      const { parent, key } = parentOf(out, toks, path);
      if (Array.isArray(parent)) { const i = Number(key); if (!Number.isInteger(i) || i < 0 || i >= parent.length) throw new ToolError(`${at}: index ${key} is outside the array.`); return parent.splice(i, 1)[0]; }
      if (!Object.hasOwn(parent, key)) throw new ToolError(`${at}: “${key}” does not exist.`);
      const old = parent[key]; delete parent[key]; return old;
    };
    switch (op.op) {
      case 'add': {
        const { parent, key } = parentOf(out, tokens, op.path);
        const existed = !Array.isArray(parent) && Object.hasOwn(parent, key), old = existed ? clone((parent as Record<string, unknown>)[key]) : undefined;
        const where = set(op.path, tokens, clone(op.value), Array.isArray(parent));
        inverse.unshift(existed ? { op: 'replace', path: where, value: old } : { op: 'remove', path: where });
        break;
      }
      case 'remove': { const old = remove(op.path, tokens); inverse.unshift({ op: 'add', path: op.path, value: clone(old) }); break; }
      case 'replace': { const old = clone(get(out, op.path)); set(op.path, tokens, clone(op.value), false); inverse.unshift({ op: 'replace', path: op.path, value: old }); break; }
      case 'move': case 'copy': {
        if (op.from === undefined) throw new ToolError(`${at}: ${op.op} needs from.`);
        const value = clone(get(out, op.from));
        if (op.op === 'move') { if (op.path.startsWith(`${op.from}/`)) throw new ToolError(`${at}: cannot move a value into itself.`); remove(op.from, pointer(op.from)); }
        const existed = has(out, op.path) && !Array.isArray(parentOf(out, tokens, op.path).parent), old = existed ? clone(get(out, op.path)) : undefined;
        const { parent } = parentOf(out, tokens, op.path);
        const where = set(op.path, tokens, value, Array.isArray(parent) || !existed);
        inverse.unshift(...(op.op === 'move' ? [{ op: 'move' as const, from: where, path: op.from }, ...(existed ? [{ op: 'add' as const, path: where, value: old }] : [])] : [existed ? { op: 'replace' as const, path: where, value: old } : { op: 'remove' as const, path: where }]));
        break;
      }
      case 'test': if (JSON.stringify(get(out, op.path)) !== JSON.stringify(op.value)) throw new ToolError(`${at}: test failed; the current value differs.`); break;
      default: throw new ToolError(`${at}: unknown op ${(op as PatchOp).op}.`);
    }
  });
  return { doc: out as unknown as T, inverse };
}

export interface ProjectDiff {
  title?: [string, string]; performers: { added: string[]; removed: string[]; relabeled: string[] };
  sets: { added: string[]; removed: string[]; renamed: string[]; reordered: boolean; moved: { set: string; dots: number; maxYards: number; performers: string[] }[]; forms: { set: string; added: string[]; removed: string[] }[] };
  moves: { set: string; changes: string[] }[]; timing: { set: string; driftSeconds: number }[]; unchanged: boolean;
  /** Everything else that changed: groups, rules, facings, notes and the visual score, appearance, props, routes, cues. */
  other: string[];
}
/** Differences from `before` to `after`: what a reviewer needs, sorted by set order. */
export function diffProjects(before: Project, after: Project, epsilon = .01): ProjectDiff {
  const label = (p: Project, id: string) => p.performers.find(x => x.id === id)?.label ?? id;
  const ids = (p: Project) => new Set(p.performers.map(x => x.id));
  const A = ids(before), B = ids(after);
  const performers = { added: after.performers.filter(p => !A.has(p.id)).map(p => p.label), removed: before.performers.filter(p => !B.has(p.id)).map(p => p.label),
    relabeled: after.performers.filter(p => A.has(p.id) && label(before, p.id) !== p.label).map(p => `${label(before, p.id)} → ${p.label}`) };
  const name = (p: Project, i: number) => `Set ${i + 1} ${p.sets[i].name}`.trim();
  const beforeIndex = new Map(before.sets.map((s, i) => [s.id, i]));
  const sets: ProjectDiff['sets'] = { added: [], removed: [], renamed: [], reordered: false, moved: [], forms: [] };
  const moves: ProjectDiff['moves'] = [], timing: ProjectDiff['timing'] = [];
  after.sets.forEach((s, i) => {
    const j = beforeIndex.get(s.id);
    if (j === undefined) { sets.added.push(name(after, i)); return; }
    if (j !== i) sets.reordered = true;
    const old = before.sets[j];
    if (old.name !== s.name) sets.renamed.push(`Set ${i + 1}: “${old.name}” → “${s.name}”`);
    const moved = Object.keys(s.positions).filter(id => old.positions[id] && dist(old.positions[id], s.positions[id]) > epsilon);
    if (moved.length) sets.moved.push({ set: name(after, i), dots: moved.length, maxYards: Math.round(Math.max(...moved.map(id => dist(old.positions[id], s.positions[id]))) * 1000) / 1000, performers: moved.map(id => label(after, id)).slice(0, 40) });
    const fa = new Map((s.liveFormations ?? []).map(f => [f.name, JSON.stringify(f)])), fb = new Map((old.liveFormations ?? []).map(f => [f.name, JSON.stringify(f)]));
    const addedForms = [...fa.keys()].filter(k => fb.get(k) !== fa.get(k)), removedForms = [...fb.keys()].filter(k => !fa.has(k));
    if (addedForms.length || removedForms.length) sets.forms.push({ set: name(after, i), added: addedForms, removed: removedForms });
    if (i > 0 && j > 0) {
      const m = after.moves[i - 1], o = before.moves.find(x => x.toSetId === s.id);
      const changes: string[] = [];
      if (!o) changes.push('new incoming move');
      else {
        if (o.counts !== m.counts) changes.push(`counts ${o.counts} → ${m.counts}`);
        if (o.tempo !== m.tempo) changes.push(`tempo ${o.tempo} → ${m.tempo}`);
        if (o.transition !== m.transition) changes.push(`transition ${o.transition} → ${m.transition}`);
        const pathIds = new Set([...Object.keys(o.paths), ...Object.keys(m.paths)]), changed = [...pathIds].filter(id => JSON.stringify(o.paths[id]) !== JSON.stringify(m.paths[id]));
        if (changed.length) changes.push(`${changed.length} path(s): ${changed.map(id => label(after, id)).slice(0, 12).join(', ')}`);
        if (JSON.stringify(o.groupMotions ?? []) !== JSON.stringify(m.groupMotions ?? [])) changes.push(`group movement ${(o.groupMotions ?? []).map(g => g.name).join(', ') || 'none'} → ${(m.groupMotions ?? []).map(g => g.name).join(', ') || 'none'}`);
        if (JSON.stringify(o.marchingDirections ?? {}) !== JSON.stringify(m.marchingDirections ?? {})) changes.push('marching directions');
      }
      if (changes.length) moves.push({ set: name(after, i), changes });
      const drift = countToSeconds(after, setStartCount(after, i)) - countToSeconds(before, setStartCount(before, j));
      if (Math.abs(drift) > .001) timing.push({ set: name(after, i), driftSeconds: Math.round(drift * 1000) / 1000 });
    }
  });
  const afterIds = new Set(after.sets.map(s => s.id));
  before.sets.forEach((s, i) => { if (!afterIds.has(s.id)) sets.removed.push(name(before, i)); });
  const title = before.title !== after.title ? [before.title, after.title] as [string, string] : undefined;
  const other: string[] = [], json = (v: unknown) => JSON.stringify(v ?? null);
  const groupsA = new Map((before.selectionGroups ?? []).map(g => [g.name, g])), groupsB = new Map((after.selectionGroups ?? []).map(g => [g.name, g]));
  for (const [n, g] of groupsB) { const o = groupsA.get(n); if (!o) other.push(`group added: ${n} (${g.performerIds.length})`); else if (json(o.performerIds) !== json(g.performerIds)) other.push(`group changed: ${n} (${o.performerIds.length} → ${g.performerIds.length})`); }
  for (const n of groupsA.keys()) if (!groupsB.has(n)) other.push(`group removed: ${n}`);
  if (json(before.analysisRules) !== json(after.analysisRules)) other.push('analysis rules');
  if (json(before.choreography) !== json(after.choreography)) other.push(`3D cues ${(before.choreography ?? []).length} → ${(after.choreography ?? []).length}`);
  if (json(before.stagingObjects) !== json(after.stagingObjects)) other.push('props');
  if (json(before.sharedRoutes) !== json(after.sharedRoutes)) other.push(`routes ${(before.sharedRoutes ?? []).length} → ${(after.sharedRoutes ?? []).length}`);
  if (json(before.sections) !== json(after.sections)) other.push('sections (names, colours or equipment)');
  const looks = after.performers.filter(p => A.has(p.id) && json(before.performers.find(x => x.id === p.id)!.appearance) !== json(p.appearance)).length;
  if (looks) other.push(`appearance of ${looks} performer(s)`);
  after.sets.forEach((s, i) => {
    const j = beforeIndex.get(s.id); if (j === undefined) return; const old = before.sets[j];
    if (old.notes !== s.notes) other.push(`${name(after, i)}: notes${/Visual score:/.test(old.notes + s.notes) ? ' (visual score)' : ''}`);
    if (json(old.facings) !== json(s.facings)) other.push(`${name(after, i)}: facings`);
    if (json(old.staging) !== json(s.staging)) other.push(`${name(after, i)}: prop poses`);
  });
  const unchanged = !other.length && !title && !performers.added.length && !performers.removed.length && !performers.relabeled.length && !sets.added.length && !sets.removed.length && !sets.renamed.length && !sets.moved.length && !sets.forms.length && !moves.length && !timing.length && !sets.reordered;
  return { ...(title ? { title } : {}), performers, sets, moves, timing, unchanged, other };
}
export function diffMarkdown(d: ProjectDiff): string {
  if (d.unchanged) return 'No changes.';
  const lines: string[] = [];
  if (d.title) lines.push(`- Title: “${d.title[0]}” → “${d.title[1]}”`);
  if (d.performers.added.length) lines.push(`- Performers added: ${d.performers.added.join(', ')}`);
  if (d.performers.removed.length) lines.push(`- Performers removed: ${d.performers.removed.join(', ')}`);
  if (d.performers.relabeled.length) lines.push(`- Relabeled: ${d.performers.relabeled.join(', ')}`);
  if (d.sets.added.length) lines.push(`- Sets added: ${d.sets.added.join(', ')}`);
  if (d.sets.removed.length) lines.push(`- Sets removed: ${d.sets.removed.join(', ')}`);
  for (const r of d.sets.renamed) lines.push(`- Renamed ${r}`);
  for (const m of d.sets.moved) lines.push(`- ${m.set}: ${m.dots} dot(s) moved, up to ${m.maxYards} yd (${m.performers.slice(0, 12).join(', ')}${m.performers.length > 12 ? ', …' : ''})`);
  for (const f of d.sets.forms) lines.push(`- ${f.set}: forms ${f.added.length ? `added/changed ${f.added.join(', ')}` : ''}${f.added.length && f.removed.length ? '; ' : ''}${f.removed.length ? `removed ${f.removed.join(', ')}` : ''}`);
  for (const m of d.moves) lines.push(`- Move into ${m.set}: ${m.changes.join('; ')}`);
  for (const t of d.timing) lines.push(`- ${t.set} arrives ${t.driftSeconds > 0 ? '+' : ''}${t.driftSeconds} s`);
  for (const o of d.other ?? []) lines.push(`- ${o}`);
  return lines.join('\n');
}
