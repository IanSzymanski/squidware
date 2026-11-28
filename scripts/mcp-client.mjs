#!/usr/bin/env node
// Minimal MCP client for the Squidware server: run a JSON script of tool calls, or call one tool from the shell.
//   node scripts/mcp-client.mjs list                      # tool names and titles
//   node scripts/mcp-client.mjs call <tool> '<json args>' # one call (a fresh server; sessions do not persist)
//   node scripts/mcp-client.mjs run script.json [--images dir]  # [{tool, args, as?}] with "$name.path" references to earlier results
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export class McpClient {
  constructor(options = {}) {
    this.child = spawn(process.execPath, [path.join(root, 'scripts/squidware-mcp.mjs')], { cwd: options.cwd ?? process.cwd(), stdio: ['pipe', 'pipe', options.quiet ? 'ignore' : 'inherit'] });
    this.pending = new Map(); this.next = 1; let buffer = '';
    this.child.stdout.setEncoding('utf8');
    this.child.stdout.on('data', chunk => { buffer += chunk; let i; while ((i = buffer.indexOf('\n')) >= 0) { const line = buffer.slice(0, i); buffer = buffer.slice(i + 1); if (!line.trim()) continue; const msg = JSON.parse(line); const p = this.pending.get(msg.id); if (p) { this.pending.delete(msg.id); msg.error ? p.reject(Object.assign(new Error(msg.error.message), { data: msg.error.data })) : p.resolve(msg.result); } } });
  }
  request(method, params = {}) { const id = this.next++; this.child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`); return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject })); }
  async initialize() { const r = await this.request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'squidware-mcp-client', version: '1' } }); this.child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`); return r; }
  /** Calls a tool; throws on tool errors unless allowError. Returns {text, data, images}. */
  async call(name, args = {}, { allowError = false } = {}) {
    const r = await this.request('tools/call', { name, arguments: args });
    const text = r.content.filter(c => c.type === 'text').map(c => c.text).join('\n');
    const out = { text, data: r.structuredContent, images: r.content.filter(c => c.type === 'image'), isError: !!r.isError };
    if (r.isError && !allowError) throw Object.assign(new Error(`${name}: ${text}`), { result: out });
    return out;
  }
  close() { this.child.stdin.end(); return new Promise(resolve => this.child.on('exit', resolve)); }
}
const lookup = (vars, ref) => ref.split('.').reduce((v, k) => v?.[k], vars);
const substitute = (value, vars) => typeof value === 'string' && /^\$[\w.]+$/.test(value) ? lookup(vars, value.slice(1)) : Array.isArray(value) ? value.map(v => substitute(v, vars)) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, substitute(v, vars)])) : value;

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, ...rest] = process.argv.slice(2);
  const client = new McpClient({ quiet: false });
  await client.initialize();
  try {
    if (command === 'list') { const { tools } = await client.request('tools/list'); for (const t of tools) console.log(`${t.name.padEnd(24)} ${t.title}`); }
    else if (command === 'call') { const r = await client.call(rest[0], rest[1] ? JSON.parse(rest[1]) : {}, { allowError: true }); console.log(r.text); }
    else if (command === 'run') {
      const script = JSON.parse(fs.readFileSync(rest[0], 'utf8')), vars = {}, imageDir = rest.includes('--images') ? rest[rest.indexOf('--images') + 1] : undefined;
      for (const [i, step] of script.entries()) {
        const started = Date.now(), r = await client.call(step.tool, substitute(step.args ?? {}, vars), { allowError: !!step.allowError });
        if (step.as) vars[step.as] = r.data;
        console.log(`#${i + 1} ${step.tool} (${Date.now() - started} ms): ${r.text.split('\n')[0]}`);
        if (imageDir) r.images.forEach((img, k) => { fs.mkdirSync(imageDir, { recursive: true }); fs.writeFileSync(path.join(imageDir, `${String(i + 1).padStart(3, '0')}-${step.tool}${k ? `-${k}` : ''}.${img.mimeType === 'image/gif' ? 'gif' : 'png'}`), Buffer.from(img.data, 'base64')); });
      }
    } else console.log('Usage: mcp-client.mjs list | call <tool> <json> | run <script.json> [--images dir]');
  } finally { await client.close(); }
}
