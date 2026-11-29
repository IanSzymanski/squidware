// A small JSON Schema subset: tool inputs are validated against the same schemas tools/list publishes.
export type JsonSchema = {
  type?: string | string[]; description?: string; enum?: readonly unknown[]; const?: unknown; default?: unknown;
  properties?: Record<string, JsonSchema>; required?: readonly string[]; additionalProperties?: boolean | JsonSchema;
  items?: JsonSchema; minItems?: number; maxItems?: number; minimum?: number; maximum?: number;
  minLength?: number; maxLength?: number; oneOf?: readonly JsonSchema[]; anyOf?: readonly JsonSchema[];
  [key: string]: unknown;
};

const typeOf = (v: unknown) => v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v;
const matches = (t: string, v: unknown) => t === 'number' ? typeof v === 'number' && Number.isFinite(v) : t === 'integer' ? Number.isInteger(v) : typeOf(v) === t || (t === 'number' && typeOf(v) === 'integer');

/** Returns problems as {path, message}; an empty list means the value conforms. */
export function check(schema: JsonSchema, value: unknown, path = ''): { path: string; message: string }[] {
  const at = path || '(input)';
  if (schema.oneOf || schema.anyOf) {
    const options = (schema.oneOf ?? schema.anyOf)!;
    const results = options.map(option => check(option, value, path));
    if (results.some(r => !r.length)) return [];
    const best = results.reduce((a, b) => a.length <= b.length ? a : b);
    return options.length > 1 && best.length && best[0].path === at ? [{ path: at, message: `does not match any allowed form (${options.map(o => o.description ?? (Array.isArray(o.type) ? o.type.join('/') : o.type) ?? 'value').join(' | ')}).` }] : best;
  }
  if (schema.type) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.some(t => matches(t, value))) {
      // Lengths and angles say which text forms they take, e.g. {value: 30, unit: "ft"} should be "30 ft".
      const hint = schema.description && schema.description.length <= 160 ? ` ${schema.description}` : '';
      const asText = typeOf(value) === 'object' && types.includes('string') && typeof (value as { value?: unknown }).value === 'number' ? ` Write it as "${(value as { value: number }).value} ${(value as { unit?: string }).unit ?? 'yd'}".` : '';
      return [{ path: at, message: `must be ${types.join(' or ')}, got ${typeOf(value)}.${asText}${hint}` }];
    }
  }
  if (schema.const !== undefined && value !== schema.const) return [{ path: at, message: `must be ${JSON.stringify(schema.const)}.` }];
  if (schema.enum && !schema.enum.includes(value)) return [{ path: at, message: `must be one of ${schema.enum.map(v => JSON.stringify(v)).join(', ')}.` }];
  const problems: { path: string; message: string }[] = [];
  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) problems.push({ path: at, message: `must be at least ${schema.minimum}.` });
    if (schema.maximum !== undefined && value > schema.maximum) problems.push({ path: at, message: `must be at most ${schema.maximum}.` });
  }
  if (typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) problems.push({ path: at, message: `must have at least ${schema.minLength} characters.` });
    if (schema.maxLength !== undefined && value.length > schema.maxLength) problems.push({ path: at, message: `must have at most ${schema.maxLength} characters.` });
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) problems.push({ path: at, message: `needs at least ${schema.minItems} items.` });
    if (schema.maxItems !== undefined && value.length > schema.maxItems) problems.push({ path: at, message: `allows at most ${schema.maxItems} items.` });
    if (schema.items) value.forEach((item, i) => problems.push(...check(schema.items!, item, `${path}[${i}]`)));
  }
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    for (const key of schema.required ?? []) if (record[key] === undefined) problems.push({ path: path ? `${path}.${key}` : key, message: 'is required.' });
    for (const [key, item] of Object.entries(record)) {
      const child = schema.properties?.[key], sub = path ? `${path}.${key}` : key;
      if (child) { if (item !== undefined) problems.push(...check(child, item, sub)); }
      else if (schema.additionalProperties === false) problems.push({ path: sub, message: `is not a known parameter${schema.properties ? ` (use ${Object.keys(schema.properties).join(', ')})` : ''}.` });
      else if (typeof schema.additionalProperties === 'object') problems.push(...check(schema.additionalProperties, item, sub));
    }
  }
  return problems;
}

// Schema builders keep tool definitions short and consistent.
export const S = {
  str: (description?: string, extra: Partial<JsonSchema> = {}): JsonSchema => ({ type: 'string', ...(description ? { description } : {}), ...extra }),
  num: (description?: string, extra: Partial<JsonSchema> = {}): JsonSchema => ({ type: 'number', ...(description ? { description } : {}), ...extra }),
  int: (description?: string, extra: Partial<JsonSchema> = {}): JsonSchema => ({ type: 'integer', ...(description ? { description } : {}), ...extra }),
  bool: (description?: string): JsonSchema => ({ type: 'boolean', ...(description ? { description } : {}) }),
  enum: (values: readonly string[], description?: string): JsonSchema => ({ type: 'string', enum: values, ...(description ? { description } : {}) }),
  arr: (items: JsonSchema, description?: string, extra: Partial<JsonSchema> = {}): JsonSchema => ({ type: 'array', items, ...(description ? { description } : {}), ...extra }),
  obj: (properties: Record<string, JsonSchema>, required: string[] = [], description?: string, open = false): JsonSchema => ({ type: 'object', properties, ...(required.length ? { required } : {}), ...(open ? {} : { additionalProperties: false }), ...(description ? { description } : {}) }),
  any: (description?: string): JsonSchema => ({ ...(description ? { description } : {}) }),
};
