// Session helpers for the reviewer's segment; outputs go to node_modules/.cache/mcp-review/the-keeper (or KEEPER_OUT).
import { McpClient } from '../../../scripts/mcp-client.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
export const OUT = process.env.KEEPER_OUT ?? path.join(ROOT, 'node_modules/.cache/mcp-review/the-keeper');
fs.mkdirSync(OUT, { recursive: true });
export async function open() {
  const c = new McpClient({ cwd: ROOT, quiet: true }); await c.initialize();
  const log = [];
  const call = async (tool, args, { allowError = false, quiet = false } = {}) => {
    const t = Date.now(); const r = await c.call(tool, args, { allowError: true }); const ms = Date.now() - t;
    const line = `${r.isError ? 'ERROR ' : ''}${tool} (${ms} ms): ${r.text.split('\n')[0]}`;
    log.push(line); if (!quiet || r.isError) console.log(line.slice(0, 900));
    if (r.isError && !allowError) throw Object.assign(new Error(`${tool}: ${r.text}`), { result: r });
    r.ms = ms; return r;
  };
  const img = (r, file) => { (r.images || []).forEach((im, k) => fs.writeFileSync(`${OUT}/${file}${k ? '-' + k : ''}.${im.mimeType === 'image/gif' ? 'gif' : 'png'}`, Buffer.from(im.data, 'base64'))); };
  return { c, call, log, img };
}
