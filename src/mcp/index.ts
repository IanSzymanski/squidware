// Assembles the Squidware MCP server: tools, resources and prompts over one session store.
import fs from 'node:fs';
import path from 'node:path';
import { PROJECT_LIMITS } from '../projectValidation';
import { GROUP_LIMITS } from '../groupMotion';
import { SURFACE_LIMITS } from '../surfaces';
import { McpServer, type Prompt, type Resource, type Tool } from './server';
import { createContext, type Context } from './context';
import { GLOSSARY, GUIDE, INSTRUCTIONS } from './guide';
import { PRESETS } from './cast';
import { PROFILES } from './tools/lint';
import { projectTools } from './tools/project';
import { formTools } from './tools/forms';
import { motionTools } from './tools/motion';
import { renderTools } from './tools/render';
import { analysisTools } from './tools/analysis';
import { lintTools } from './tools/lint';
import { queryTools } from './tools/query';
import { audioTools } from './tools/audio';
import { visualTools } from './tools/visual';
import { critiqueTools } from './tools/critique';
import { phraseTools } from './tools/phrase';
import { windTools } from './tools/winds';
import { withDownstream } from './downstream';
import { parameterAdvice } from './advice';

export const VERSION = '0.6.0';
// Undo and redo restore a state the agent chose; every other call that moves dots reports what it did to the move after.
const OWN_STATE = new Set(['history_undo', 'history_redo']);
export const allTools: Tool<Context>[] = [...projectTools, ...formTools, ...motionTools, ...renderTools, ...analysisTools, ...lintTools, ...queryTools, ...visualTools, ...phraseTools, ...windTools, ...critiqueTools, ...audioTools].map(t => OWN_STATE.has(t.name) ? t : withDownstream(t));

function root() { return process.env.SQUIDWARE_ROOT ?? process.cwd(); }
export function resources(): Resource[] {
  const json = (v: unknown) => JSON.stringify(v, null, 2);
  return [
    { uri: 'squidware://guide', name: 'guide', title: 'Drill-writing workflow and design checklist', description: 'Conventions, the per-set loop and what expert designers check.', mimeType: 'text/markdown', read: () => GUIDE },
    { uri: 'squidware://glossary', name: 'glossary', title: 'Drill terms ↔ fields', description: 'How drill vocabulary maps onto the .squid format.', mimeType: 'text/markdown', read: () => GLOSSARY },
    { uri: 'squidware://format', name: 'format', title: 'The .squid format', description: 'format/FORMAT.md: the versioned project format.', mimeType: 'text/markdown', read: () => { const file = path.join(root(), 'format/FORMAT.md'); return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : 'FORMAT.md was not found next to this server. Set SQUIDWARE_ROOT to the repository.'; } },
    { uri: 'squidware://limits', name: 'limits', title: 'Project limits', description: 'Performer, set, count, tempo, path, route and group-movement limits.', mimeType: 'application/json', read: () => json({ project: PROJECT_LIMITS, groupMovement: GROUP_LIMITS, surface: SURFACE_LIMITS }) },
    { uri: 'squidware://presets', name: 'presets', title: 'Cast presets', description: 'Ensemble presets for project_create and cast_create.', mimeType: 'application/json', read: () => json(PRESETS) },
    ...Object.values(PROFILES).map(p => ({ uri: `squidware://profiles/${p.name}`, name: `profile-${p.name}`, title: p.title, description: `drill_lint profile ${p.name} (editable JSON; pass a copy with profilePath).`, mimeType: 'application/json', read: () => json(p) })),
  ];
}
export const prompts: Prompt[] = [
  {
    name: 'write-show', title: 'Write a show', description: 'Plan and write a production from an ensemble and a description of the music.',
    arguments: [{ name: 'ensemble', description: 'Preset or description of the cast.', required: true }, { name: 'music', description: 'Form, meters, tempos and hits of the music.', required: true }, { name: 'concept', description: 'Show concept or visual ideas.' }],
    messages: a => [{ role: 'user', content: { type: 'text', text: `Write drill for ${a.ensemble}. Music: ${a.music}.${a.concept ? ` Concept: ${a.concept}.` : ''}\n\nRead squidware://guide first. Import the music with timing_import, list music_cues, then plan sets on its phrases before placing forms. After every set render it and check the move report; run analysis_run and drill_lint at the end of each section of music and fix what they find. Save with project_save.` } }],
  },
  {
    name: 'review-show', title: 'Review a show', description: 'Audit an open session: analysis, lint and a contact sheet, with prioritized fixes.',
    arguments: [{ name: 'session', description: 'Session ID.', required: true }],
    messages: a => [{ role: 'user', content: { type: 'text', text: `Review session ${a.session}: run analysis_run and drill_lint (pick the profile that fits the ensemble), render_contact_sheet for flow and variety, and render_set for any set with findings. Report the most important problems first with the tool call that fixes each.` } }],
  },
];

export function createServer(cwd = process.cwd(), log: (m: string) => void = () => {}) {
  return new McpServer({ name: 'squidware-mcp', title: 'Squidware drill writing', version: VERSION, instructions: INSTRUCTIONS }, allTools, resources(), prompts, createContext(cwd), log, parameterAdvice());
}
