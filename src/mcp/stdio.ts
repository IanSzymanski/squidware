// stdio transport: newline-delimited JSON-RPC on stdin/stdout; logs go to stderr only.
import { createServer } from './index';

const server = createServer(process.env.SQUIDWARE_CWD ?? process.cwd(), message => process.stderr.write(`[squidware-mcp] ${message}\n`));
let buffer = '', queue = Promise.resolve();
process.stdin.setEncoding('utf8');
process.stdin.on('data', chunk => {
  buffer += chunk;
  let newline: number;
  while ((newline = buffer.indexOf('\n')) >= 0) {
    const line = buffer.slice(0, newline).trim(); buffer = buffer.slice(newline + 1);
    if (!line) continue;
    // Requests run one at a time so sessions never see interleaved edits.
    queue = queue.then(async () => {
      let message: unknown;
      try { message = JSON.parse(line); } catch { process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error.' } })}\n`); return; }
      const reply = await server.handle(message);
      if (reply !== undefined) process.stdout.write(`${JSON.stringify(reply)}\n`);
    }).catch(e => { process.stderr.write(`[squidware-mcp] ${(e as Error).stack ?? e}\n`); });
  }
});
process.stdin.on('end', () => { void queue.then(() => process.exit(0)); });
