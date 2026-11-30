// Transport-agnostic Model Context Protocol server: JSON-RPC 2.0 requests in, responses out.
import { check, type JsonSchema } from './schema';

export const SUPPORTED_PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05'] as const;
export interface ImageOut { data: string; mimeType: string }
export interface ToolOutput { summary: string; data?: unknown; images?: ImageOut[] }
export interface ToolAnnotations { readOnlyHint?: boolean; destructiveHint?: boolean; idempotentHint?: boolean; openWorldHint?: boolean }
export interface Tool<C = unknown> {
  name: string; title: string; description: string; inputSchema: JsonSchema; annotations?: ToolAnnotations;
  run(args: Record<string, unknown>, context: C): Promise<ToolOutput> | ToolOutput;
}
export interface Resource { uri: string; name: string; title?: string; description: string; mimeType: string; read(): string }
export interface Prompt { name: string; title?: string; description: string; arguments?: { name: string; description: string; required?: boolean }[]; messages(args: Record<string, string>): { role: 'user' | 'assistant'; content: { type: 'text'; text: string } }[] }

/** A tool failure the agent can act on: the message says what to change; details carry structured paths. */
export class ToolError extends Error {
  constructor(message: string, readonly details?: unknown) { super(message); }
}
type Message = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };
const error = (id: Message['id'], code: number, message: string, data?: unknown) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message, ...(data === undefined ? {} : { data }) } });

export class McpServer<C> {
  private protocol: string = SUPPORTED_PROTOCOLS[0];
  private readonly byName: Map<string, Tool<C>>;
  constructor(private readonly info: { name: string; title: string; version: string; instructions: string },
    readonly tools: Tool<C>[], private readonly resources: Resource[], private readonly prompts: Prompt[], private readonly context: C,
    private readonly log: (message: string) => void = () => {}) {
    this.byName = new Map(tools.map(t => [t.name, t]));
    if (this.byName.size !== tools.length) throw new Error('Duplicate tool names.');
  }

  async handle(input: unknown): Promise<unknown> {
    if (Array.isArray(input)) {
      const out = (await Promise.all(input.map(item => this.handle(item)))).filter(r => r !== undefined);
      return out.length ? out : undefined;
    }
    const msg = input as Message;
    if (!msg || typeof msg !== 'object' || typeof msg.method !== 'string') {
      return msg && typeof msg === 'object' && ('result' in msg || 'error' in msg) ? undefined : error(msg?.id, -32600, 'Invalid request.');
    }
    const notification = msg.id === undefined;
    try {
      const result = await this.dispatch(msg.method, msg.params ?? {});
      return notification ? undefined : { jsonrpc: '2.0', id: msg.id, result };
    } catch (e) {
      if (notification) return undefined;
      if (e instanceof RpcError) return error(msg.id, e.code, e.message, e.data);
      this.log(`internal error in ${msg.method}: ${(e as Error).stack ?? e}`);
      return error(msg.id, -32603, (e as Error).message ?? 'Internal error.');
    }
  }

  private async dispatch(method: string, params: Record<string, unknown>): Promise<unknown> {
    switch (method) {
      case 'initialize': {
        const requested = String(params.protocolVersion ?? '');
        this.protocol = (SUPPORTED_PROTOCOLS as readonly string[]).includes(requested) ? requested : SUPPORTED_PROTOCOLS[0];
        return { protocolVersion: this.protocol, capabilities: { tools: { listChanged: false }, resources: { listChanged: false, subscribe: false }, prompts: { listChanged: false }, logging: {} },
          serverInfo: { name: this.info.name, title: this.info.title, version: this.info.version }, instructions: this.info.instructions };
      }
      case 'notifications/initialized': case 'notifications/cancelled': case 'notifications/roots/list_changed': return {};
      case 'ping': return {};
      case 'logging/setLevel': return {};
      case 'tools/list': return { tools: this.tools.map(t => ({ name: t.name, title: t.title, description: t.description, inputSchema: t.inputSchema, ...(t.annotations ? { annotations: { title: t.title, ...t.annotations } } : {}) })) };
      case 'tools/call': return this.call(String(params.name ?? ''), (params.arguments ?? {}) as Record<string, unknown>);
      case 'resources/list': return { resources: this.resources.map(({ uri, name, title, description, mimeType }) => ({ uri, name, title, description, mimeType })) };
      case 'resources/templates/list': return { resourceTemplates: [] };
      case 'resources/read': {
        const resource = this.resources.find(r => r.uri === params.uri);
        if (!resource) throw new RpcError(-32002, `Unknown resource ${String(params.uri)}. Use resources/list.`);
        return { contents: [{ uri: resource.uri, mimeType: resource.mimeType, text: resource.read() }] };
      }
      case 'prompts/list': return { prompts: this.prompts.map(({ name, title, description, arguments: args }) => ({ name, title, description, ...(args ? { arguments: args } : {}) })) };
      case 'prompts/get': {
        const prompt = this.prompts.find(p => p.name === params.name);
        if (!prompt) throw new RpcError(-32602, `Unknown prompt ${String(params.name)}.`);
        return { description: prompt.description, messages: prompt.messages((params.arguments ?? {}) as Record<string, string>) };
      }
      default: throw new RpcError(-32601, `Method not found: ${method}`);
    }
  }

  /** Tool problems come back as results with isError, so the agent can read them and retry. */
  async call(name: string, args: Record<string, unknown>) {
    const tool = this.byName.get(name);
    if (!tool) throw new RpcError(-32602, `Unknown tool ${name}. Call tools/list for the ${this.tools.length} available tools.`);
    const problems = check(tool.inputSchema, args);
    if (problems.length) return this.failure(`Invalid arguments for ${name}: ${problems.slice(0, 8).map(p => `${p.path} ${p.message}`).join('; ')}`, { problems });
    try {
      const out = await tool.run(args, this.context);
      const content: unknown[] = [{ type: 'text', text: out.data === undefined ? out.summary : `${out.summary}\n${JSON.stringify(out.data)}` }];
      for (const image of out.images ?? []) content.push({ type: 'image', data: image.data, mimeType: image.mimeType });
      return { content, ...(out.data !== undefined && typeof out.data === 'object' && !Array.isArray(out.data) ? { structuredContent: out.data } : {}) };
    } catch (e) {
      if (e instanceof ToolError) return this.failure(e.message, e.details);
      this.log(`tool ${name} failed: ${(e as Error).stack ?? e}`);
      return this.failure(`${name} failed: ${(e as Error).message}`);
    }
  }
  private failure(message: string, details?: unknown) {
    const data = { error: { message, ...(details === undefined ? {} : { details }) } };
    return { content: [{ type: 'text', text: details === undefined ? message : `${message}\n${JSON.stringify(details)}` }], structuredContent: data, isError: true };
  }
}
export class RpcError extends Error { constructor(readonly code: number, message: string, readonly data?: unknown) { super(message); } }
