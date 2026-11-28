#!/usr/bin/env node
// Squidware MCP server (stdio). Bundles src/mcp with the app's codec, geometry and analysis, then serves on stdin/stdout.
// Client config: { "command": "node", "args": ["<repo>/scripts/squidware-mcp.mjs"] }
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outfile = path.join(root, 'node_modules/.cache/squidware-mcp/server.mjs');
export async function bundle() {
  const require = createRequire(import.meta.url);
  const esbuild = require(require.resolve('esbuild', { paths: [path.dirname(require.resolve('vite/package.json'))] }));
  await esbuild.build({ entryPoints: [path.join(root, 'src/mcp/stdio.ts')], outfile, bundle: true, platform: 'node', format: 'esm', target: 'node22', logLevel: 'silent',
    banner: { js: "import { createRequire as __squidwareRequire } from 'node:module'; const require = __squidwareRequire(import.meta.url);" } });
  return outfile;
}
const newest = dir => fs.readdirSync(dir, { withFileTypes: true }).reduce((t, e) => Math.max(t, e.isDirectory() ? newest(path.join(dir, e.name)) : fs.statSync(path.join(dir, e.name)).mtimeMs), 0);
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const stale = !fs.existsSync(outfile) || fs.statSync(outfile).mtimeMs < newest(path.join(root, 'src')) || process.argv.includes('--rebuild');
  if (stale) await bundle();
  process.env.SQUIDWARE_ROOT ??= root;
  if (!process.argv.includes('--build-only')) await import(pathToFileURL(outfile).href);
}
