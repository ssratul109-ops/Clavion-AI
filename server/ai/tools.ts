import { Behavior, Type, type FunctionDeclaration } from '@google/genai';
import type { MemoryCategory } from '../../src/types/clavion.ts';

export interface ToolMemoryItem {
  content: string;
  category: MemoryCategory;
}

// Safe recursive-descent arithmetic parser (NO eval / Function constructor)
export function evaluateSafeMathExpression(rawExpression: string): {
  ok: boolean;
  result?: number;
  formatted?: string;
  error?: string;
} {
  const expr = rawExpression.trim();
  if (!expr || expr.length > 240) {
    return { ok: false, error: 'Expression must be 1–240 characters.' };
  }

  let pos = 0;

  const skipWs = () => {
    while (pos < expr.length && /\s/.test(expr[pos])) pos += 1;
  };

  const peek = () => {
    skipWs();
    return expr[pos] ?? '';
  };

  const parseExpression = (): number => {
    let val = parseTerm();
    while (true) {
      const ch = peek();
      if (ch === '+') {
        pos += 1;
        val += parseTerm();
      } else if (ch === '-') {
        pos += 1;
        val -= parseTerm();
      } else {
        break;
      }
    }
    return val;
  };

  const parseTerm = (): number => {
    let val = parsePower();
    while (true) {
      const ch = peek();
      if (ch === '*') {
        pos += 1;
        val *= parsePower();
      } else if (ch === '/') {
        pos += 1;
        const divisor = parsePower();
        if (divisor === 0) throw new Error('Division by zero');
        val /= divisor;
      } else if (ch === '%') {
        pos += 1;
        const divisor = parsePower();
        if (divisor === 0) throw new Error('Modulo by zero');
        val %= divisor;
      } else {
        break;
      }
    }
    return val;
  };

  const parsePower = (): number => {
    const base = parseUnary();
    if (peek() === '^') {
      pos += 1;
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  };

  const parseUnary = (): number => {
    const ch = peek();
    if (ch === '+') {
      pos += 1;
      return parseUnary();
    }
    if (ch === '-') {
      pos += 1;
      return -parseUnary();
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    const ch = peek();
    if (ch === '(') {
      pos += 1;
      const val = parseExpression();
      if (peek() !== ')') throw new Error('Unbalanced parentheses');
      pos += 1;
      return val;
    }

    // Identifiers (functions & constants)
    if (/[a-zA-Z_]/.test(ch)) {
      const start = pos;
      while (pos < expr.length && /[a-zA-Z0-9_]/.test(expr[pos])) pos += 1;
      const ident = expr.slice(start, pos).toLowerCase();

      if (ident === 'pi') return Math.PI;
      if (ident === 'e') return Math.E;

      if (peek() !== '(') {
        throw new Error(`Unknown identifier: ${ident}`);
      }
      pos += 1; // consume '('
      const args: number[] = [];
      if (peek() !== ')') {
        args.push(parseExpression());
        while (peek() === ',') {
          pos += 1;
          args.push(parseExpression());
        }
      }
      if (peek() !== ')') throw new Error(`Expected ')' after ${ident} arguments`);
      pos += 1;

      const arg0 = args[0];
      switch (ident) {
        case 'sqrt':
          if (args.length !== 1 || arg0 < 0) throw new Error('Invalid sqrt input');
          return Math.sqrt(arg0);
        case 'abs':
          if (args.length !== 1) throw new Error('abs takes 1 argument');
          return Math.abs(arg0);
        case 'round':
          if (args.length !== 1) throw new Error('round takes 1 argument');
          return Math.round(arg0);
        case 'floor':
          if (args.length !== 1) throw new Error('floor takes 1 argument');
          return Math.floor(arg0);
        case 'ceil':
          if (args.length !== 1) throw new Error('ceil takes 1 argument');
          return Math.ceil(arg0);
        case 'sin':
          if (args.length !== 1) throw new Error('sin takes 1 argument');
          return Math.sin(arg0);
        case 'cos':
          if (args.length !== 1) throw new Error('cos takes 1 argument');
          return Math.cos(arg0);
        case 'tan':
          if (args.length !== 1) throw new Error('tan takes 1 argument');
          return Math.tan(arg0);
        case 'log':
          if (args.length !== 1 || arg0 <= 0) throw new Error('Invalid log input');
          return Math.log10(arg0);
        case 'ln':
          if (args.length !== 1 || arg0 <= 0) throw new Error('Invalid ln input');
          return Math.log(arg0);
        case 'pow':
          if (args.length !== 2) throw new Error('pow takes 2 arguments');
          return Math.pow(args[0], args[1]);
        case 'min':
          if (args.length === 0) throw new Error('min takes at least 1 argument');
          return Math.min(...args);
        case 'max':
          if (args.length === 0) throw new Error('max takes at least 1 argument');
          return Math.max(...args);
        default:
          throw new Error(`Unsupported function: ${ident}`);
      }
    }

    // Number literal
    if (/[0-9.]/.test(ch)) {
      const start = pos;
      let sawDot = false;
      while (pos < expr.length && (/[0-9]/.test(expr[pos]) || expr[pos] === '.')) {
        if (expr[pos] === '.') {
          if (sawDot) throw new Error('Invalid decimal number');
          sawDot = true;
        }
        pos += 1;
      }
      const num = Number(expr.slice(start, pos));
      if (!Number.isFinite(num)) throw new Error('Invalid numeric literal');
      return num;
    }

    throw new Error(`Unexpected token '${ch || 'EOF'}'`);
  };

  try {
    const value = parseExpression();
    skipWs();
    if (pos < expr.length) {
      return { ok: false, error: `Unexpected trailing characters near '${expr.slice(pos)}'` };
    }
    if (!Number.isFinite(value)) {
      return { ok: false, error: 'Result is not finite.' };
    }
    const clean = Number.isInteger(value) ? value : Number(value.toPrecision(12));
    return { ok: true, result: clean, formatted: String(clean) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Invalid math expression' };
  }
}

const UNIT_FACTORS: Record<string, { group: string; toBase: number }> = {
  // Length -> meters
  mm: { group: 'length', toBase: 0.001 },
  cm: { group: 'length', toBase: 0.01 },
  m: { group: 'length', toBase: 1 },
  km: { group: 'length', toBase: 1000 },
  in: { group: 'length', toBase: 0.0254 },
  ft: { group: 'length', toBase: 0.3048 },
  yd: { group: 'length', toBase: 0.9144 },
  mi: { group: 'length', toBase: 1609.344 },
  // Mass -> grams
  mg: { group: 'mass', toBase: 0.001 },
  g: { group: 'mass', toBase: 1 },
  kg: { group: 'mass', toBase: 1000 },
  oz: { group: 'mass', toBase: 28.349523125 },
  lb: { group: 'mass', toBase: 453.59237 },
  // Digital storage -> bytes
  b: { group: 'data', toBase: 1 },
  kb: { group: 'data', toBase: 1024 },
  mb: { group: 'data', toBase: 1024 ** 2 },
  gb: { group: 'data', toBase: 1024 ** 3 },
  tb: { group: 'data', toBase: 1024 ** 4 },
  // Time -> seconds
  ms: { group: 'time', toBase: 0.001 },
  s: { group: 'time', toBase: 1 },
  min: { group: 'time', toBase: 60 },
  hr: { group: 'time', toBase: 3600 },
  day: { group: 'time', toBase: 86400 },
  // Speed -> m/s
  mps: { group: 'speed', toBase: 1 },
  kmh: { group: 'speed', toBase: 1000 / 3600 },
  mph: { group: 'speed', toBase: 1609.344 / 3600 },
};

export function convertUnitValue(
  value: number,
  fromUnitRaw: string,
  toUnitRaw: string,
): { ok: boolean; value?: number; summary?: string; error?: string } {
  if (!Number.isFinite(value)) {
    return { ok: false, error: 'Value must be a finite number.' };
  }
  const fromUnit = fromUnitRaw.trim().toLowerCase();
  const toUnit = toUnitRaw.trim().toLowerCase();

  // Temperature special handling
  const tempSet = new Set(['c', 'celsius', 'f', 'fahrenheit', 'k', 'kelvin']);
  const normalizeTemp = (u: string) =>
    u.startsWith('c') ? 'c' : u.startsWith('f') ? 'f' : u.startsWith('k') ? 'k' : '';
  if (tempSet.has(fromUnit) && tempSet.has(toUnit)) {
    const f = normalizeTemp(fromUnit);
    const t = normalizeTemp(toUnit);
    const celsius = f === 'c' ? value : f === 'f' ? ((value - 32) * 5) / 9 : value - 273.15;
    const output = t === 'c' ? celsius : t === 'f' ? (celsius * 9) / 5 + 32 : celsius + 273.15;
    const rounded = Number(output.toFixed(4));
    return {
      ok: true,
      value: rounded,
      summary: `${value} ${fromUnitRaw} = ${rounded} ${toUnitRaw}`,
    };
  }

  const fromSpec = UNIT_FACTORS[fromUnit];
  const toSpec = UNIT_FACTORS[toUnit];
  if (!fromSpec || !toSpec) {
    return { ok: false, error: `Unsupported unit conversion: ${fromUnitRaw} -> ${toUnitRaw}` };
  }
  if (fromSpec.group !== toSpec.group) {
    return {
      ok: false,
      error: `Cannot convert between ${fromSpec.group} (${fromUnitRaw}) and ${toSpec.group} (${toUnitRaw}).`,
    };
  }

  const baseVal = value * fromSpec.toBase;
  const converted = baseVal / toSpec.toBase;
  const rounded = Number(converted.toPrecision(10));
  return {
    ok: true,
    value: rounded,
    summary: `${value} ${fromUnitRaw} = ${rounded} ${toUnitRaw}`,
  };
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    const va = a[i];
    const vb = b[i];
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function buildClavionFunctionDeclarations(options?: {
  nonBlocking?: boolean;
}): FunctionDeclaration[] {
  const behaviorProp = options?.nonBlocking ? { behavior: Behavior.NON_BLOCKING } : {};

  return [
    {
      name: 'evaluate_math',
      description:
        'Evaluates exact mathematical expressions (arithmetic, exponents, sqrt, sin, cos, tan, log, ln, min, max, pi, e) deterministically.',
      ...behaviorProp,
      parameters: {
        type: Type.OBJECT,
        properties: {
          expression: {
            type: Type.STRING,
            description: 'Mathematical expression, e.g. "(1450 * 1.18) / 12 + sqrt(144)"',
          },
        },
        required: ['expression'],
      },
    },
    {
      name: 'convert_units',
      description:
        'Converts measurements across length (mm, cm, m, km, in, ft, yd, mi), mass (mg, g, kg, oz, lb), data (b, kb, mb, gb, tb), time (ms, s, min, hr, day), speed (mps, kmh, mph), and temperature (c, f, k).',
      ...behaviorProp,
      parameters: {
        type: Type.OBJECT,
        properties: {
          value: { type: Type.NUMBER, description: 'Numeric value to convert.' },
          fromUnit: { type: Type.STRING, description: 'Source unit symbol.' },
          toUnit: { type: Type.STRING, description: 'Target unit symbol.' },
        },
        required: ['value', 'fromUnit', 'toUnit'],
      },
    },
    {
      name: 'get_current_datetime',
      description:
        'Returns the exact current date, UTC timestamp, and formatted local time for an optional IANA timezone (e.g., "Asia/Dhaka", "America/New_York").',
      ...behaviorProp,
      parameters: {
        type: Type.OBJECT,
        properties: {
          timeZone: {
            type: Type.STRING,
            description: 'Optional IANA timezone name, defaults to UTC.',
          },
        },
      },
    },
    {
      name: 'search_saved_memories',
      description:
        "Searches the user's saved long-term memory items for matching preferences, projects, style rules, or facts.",
      ...behaviorProp,
      parameters: {
        type: Type.OBJECT,
        properties: {
          query: {
            type: Type.STRING,
            description: 'Keywords or topic to match against saved user memories.',
          },
        },
        required: ['query'],
      },
    },
    {
      name: 'analyze_dataset_stats',
      description:
        'Computes exact descriptive statistics (count, sum, mean, median, min, max, stdDev, p25, p75) over an array of numbers without estimation.',
      ...behaviorProp,
      parameters: {
        type: Type.OBJECT,
        properties: {
          values: {
            type: Type.ARRAY,
            items: { type: Type.NUMBER },
            description: 'Array of finite numbers to analyze (max 500 values).',
          },
          label: {
            type: Type.STRING,
            description: 'Optional dataset metric label.',
          },
        },
        required: ['values'],
      },
    },
    {
      name: 'inspect_json_spec',
      description:
        'Safely parses and inspects a JSON payload or OpenAPI specification string, returning top-level structure, item counts, and endpoint routes if OpenAPI.',
      ...behaviorProp,
      parameters: {
        type: Type.OBJECT,
        properties: {
          jsonText: {
            type: Type.STRING,
            description: 'Valid JSON string (up to 40,000 characters).',
          },
        },
        required: ['jsonText'],
      },
    },
  ];
}

export function executeClavionToolCall(
  name: string,
  args: Record<string, unknown> | undefined,
  memories: ToolMemoryItem[],
): { summary: string; payload: Record<string, unknown> } {
  const safeArgs = args ?? {};

  if (name === 'evaluate_math') {
    const expr = typeof safeArgs.expression === 'string' ? safeArgs.expression : '';
    const res = evaluateSafeMathExpression(expr);
    if (res.ok) {
      return {
        summary: `${expr} = ${res.formatted}`,
        payload: { expression: expr, result: res.result, formatted: res.formatted },
      };
    }
    return {
      summary: `Math error: ${res.error}`,
      payload: { error: res.error },
    };
  }

  if (name === 'convert_units') {
    const value = Number(safeArgs.value);
    const fromUnit = typeof safeArgs.fromUnit === 'string' ? safeArgs.fromUnit : '';
    const toUnit = typeof safeArgs.toUnit === 'string' ? safeArgs.toUnit : '';
    const res = convertUnitValue(value, fromUnit, toUnit);
    if (res.ok) {
      return {
        summary: res.summary || String(res.value),
        payload: { value: res.value, summary: res.summary },
      };
    }
    return {
      summary: `Conversion error: ${res.error}`,
      payload: { error: res.error },
    };
  }

  if (name === 'get_current_datetime') {
    const tzRaw = typeof safeArgs.timeZone === 'string' && safeArgs.timeZone.trim()
      ? safeArgs.timeZone.trim()
      : 'UTC';
    const now = new Date();
    try {
      const formatted = new Intl.DateTimeFormat('en-US', {
        timeZone: tzRaw,
        dateStyle: 'full',
        timeStyle: 'long',
      }).format(now);
      return {
        summary: `${tzRaw}: ${formatted}`,
        payload: {
          isoUtc: now.toISOString(),
          timeZone: tzRaw,
          formatted,
        },
      };
    } catch {
      return {
        summary: `UTC: ${now.toISOString()} (invalid timezone '${tzRaw}')`,
        payload: {
          isoUtc: now.toISOString(),
          timeZone: 'UTC',
          warning: `Invalid timezone '${tzRaw}', defaulted to UTC.`,
        },
      };
    }
  }

  if (name === 'search_saved_memories') {
    const q = typeof safeArgs.query === 'string' ? safeArgs.query.toLowerCase().trim() : '';
    const tokens = q.split(/\s+/).filter((t) => t.length >= 2);
    const matches = memories.filter((m) => {
      const lower = m.content.toLowerCase();
      return tokens.length === 0 || tokens.some((tok) => lower.includes(tok));
    });
    return {
      summary: `Matched ${matches.length} memory item(s)`,
      payload: {
        count: matches.length,
        memories: matches.slice(0, 8),
      },
    };
  }

  if (name === 'analyze_dataset_stats') {
    const rawValues = Array.isArray(safeArgs.values) ? safeArgs.values : [];
    const nums = rawValues
      .slice(0, 500)
      .map((v) => Number(v))
      .filter((v) => Number.isFinite(v))
      .sort((a, b) => a - b);
    if (nums.length === 0) {
      return {
        summary: 'Dataset stats error: no valid numbers provided.',
        payload: { error: 'No finite numeric values provided.' },
      };
    }
    const count = nums.length;
    const sum = nums.reduce((acc, v) => acc + v, 0);
    const mean = sum / count;
    const min = nums[0];
    const max = nums[count - 1];
    const median =
      count % 2 === 1 ? nums[(count - 1) / 2] : (nums[count / 2 - 1] + nums[count / 2]) / 2;
    const variance = nums.reduce((acc, v) => acc + (v - mean) ** 2, 0) / count;
    const stdDev = Math.sqrt(variance);
    const percentile = (p: number) => {
      const idx = Math.min(count - 1, Math.max(0, Math.floor((count - 1) * p)));
      return Number(nums[idx].toFixed(6));
    };
    const label = typeof safeArgs.label === 'string' && safeArgs.label.trim() ? safeArgs.label.trim() : 'dataset';
    const round = (n: number) => Number(n.toFixed(6));
    return {
      summary: `${label}: n=${count}, mean=${round(mean)}, median=${round(median)}, min=${min}, max=${max}`,
      payload: {
        label,
        count,
        sum: round(sum),
        mean: round(mean),
        median: round(median),
        min: round(min),
        max: round(max),
        stdDev: round(stdDev),
        p25: percentile(0.25),
        p75: percentile(0.75),
      },
    };
  }

  if (name === 'inspect_json_spec') {
    const raw = typeof safeArgs.jsonText === 'string' ? safeArgs.jsonText.slice(0, 40_000) : '';
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        const sampleKeys =
          parsed[0] && typeof parsed[0] === 'object' && !Array.isArray(parsed[0])
            ? Object.keys(parsed[0] as Record<string, unknown>).slice(0, 20)
            : [];
        return {
          summary: `JSON Array (${parsed.length} items)`,
          payload: { type: 'array', length: parsed.length, sampleItemKeys: sampleKeys },
        };
      }
      if (parsed && typeof parsed === 'object') {
        const obj = parsed as Record<string, unknown>;
        const keys = Object.keys(obj).slice(0, 30);
        const pathsObj = obj.paths && typeof obj.paths === 'object' ? (obj.paths as Record<string, unknown>) : null;
        const openApiRoutes = pathsObj ? Object.keys(pathsObj).slice(0, 25) : [];
        return {
          summary: pathsObj
            ? `OpenAPI Spec (${openApiRoutes.length} routes)`
            : `JSON Object (${keys.length} keys)`,
          payload: {
            type: pathsObj ? 'openapi_spec' : 'object',
            keys,
            openApiRoutes,
          },
        };
      }
      return {
        summary: `JSON primitive (${typeof parsed})`,
        payload: { type: typeof parsed, value: parsed },
      };
    } catch (err) {
      return {
        summary: 'Invalid JSON payload',
        payload: { error: err instanceof Error ? err.message : 'Unable to parse JSON.' },
      };
    }
  }

  return {
    summary: `Unknown tool: ${name}`,
    payload: { error: `Tool '${name}' is not supported.` },
  };
}
