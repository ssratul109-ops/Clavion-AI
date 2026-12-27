import type {
  ApexMetaRule,
  ApexVectorSearchHit,
  EdgeHardwareCapabilities,
  MemoryItemRecord,
} from '../types/clavion';

const META_RULES_STORAGE_KEY = 'clavion_apex_meta_rules_v1';

export function probeEdgeCapabilities(): EdgeHardwareCapabilities {
  if (typeof window === 'undefined') {
    return {
      webGpuAvailable: false,
      wasmSupported: typeof WebAssembly === 'object',
      hardwareConcurrency: 2,
      deviceMemoryGb: null,
      indexedDbAvailable: false,
      online: true,
      timezone: 'UTC',
      locale: 'en-US',
    };
  }

  const nav = window.navigator as Navigator & {
    gpu?: unknown;
    deviceMemory?: number;
  };

  return {
    webGpuAvailable: Boolean(nav.gpu),
    wasmSupported: typeof WebAssembly === 'object',
    hardwareConcurrency:
      typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency > 0
        ? nav.hardwareConcurrency
        : 2,
    deviceMemoryGb:
      typeof nav.deviceMemory === 'number' && Number.isFinite(nav.deviceMemory)
        ? nav.deviceMemory
        : null,
    indexedDbAvailable: typeof window.indexedDB !== 'undefined',
    online: typeof nav.onLine === 'boolean' ? nav.onLine : true,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    locale: nav.language || 'en-US',
  };
}

/**
 * Deterministic on-device 128-dim character-trigram + word-token dense vector embedding.
 * Zero network latency; works offline and across English/Bengali/Banglish queries.
 */
export function computeEdgeTrigramEmbedding(text: string, dims = 128): number[] {
  const vec = new Float64Array(dims);
  const normalized = text
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalized) {
    return Array.from(vec);
  }

  const hashPush = (token: string, weight: number) => {
    let h1 = 2166136261;
    let h2 = 0x811c9dc5;
    for (let i = 0; i < token.length; i += 1) {
      const code = token.charCodeAt(i);
      h1 ^= code;
      h1 = Math.imul(h1, 16777619);
      h2 = (h2 * 31 + code) | 0;
    }
    const idx = Math.abs(h1) % dims;
    const sign = (h2 & 1) === 0 ? 1 : -1;
    vec[idx] += sign * weight;
  };

  const padded = ` ${normalized} `;
  for (let i = 0; i <= padded.length - 3; i += 1) {
    hashPush(padded.slice(i, i + 3), 1.0);
  }

  const words = normalized.split(/[^\p{L}\p{N}_-]+/u).filter((w) => w.length >= 2);
  for (const word of words) {
    hashPush(`w:${word}`, 1.8);
  }

  let norm = 0;
  for (let i = 0; i < dims; i += 1) {
    norm += vec[i] * vec[i];
  }
  const denom = Math.sqrt(norm) || 1;
  return Array.from(vec, (v) => v / denom);
}

export function cosineVectorSimilarity(a: readonly number[], b: readonly number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

export function rankMemoriesOnEdge(
  query: string,
  memories: Array<Pick<MemoryItemRecord, 'content' | 'category'>>,
  limit = 8,
): ApexVectorSearchHit[] {
  if (!query.trim() || memories.length === 0) return [];
  const qVec = computeEdgeTrigramEmbedding(query);

  const scored = memories.map((mem) => {
    const mVec = computeEdgeTrigramEmbedding(mem.content);
    const sim = cosineVectorSimilarity(qVec, mVec);
    return {
      content: mem.content,
      category: mem.category,
      similarity: Number(Math.max(0, Math.min(1, (sim + 1) / 2)).toFixed(3)),
      rawSim: sim,
      method: 'edge-trigram' as const,
    };
  });

  return scored
    .sort((a, b) => b.rawSim - a.rawSim)
    .slice(0, limit)
    .map(({ rawSim: _raw, ...rest }) => rest);
}

function tryEvaluateLocalMath(input: string): number | null {
  const cleaned = input.trim().replace(/^calculate\s+|^eval\s+|=\s*$/gi, '').trim();
  if (!cleaned || cleaned.length > 160) return null;
  if (!/^[0-9+\-*/().%\s^]+$/.test(cleaned)) return null;
  if (!/\d/.test(cleaned) || !/[+\-*/%^]/.test(cleaned)) return null;

  const expCount = (cleaned.match(/\^/g) || []).length;
  if (expCount > 1) return null;

  // Tokenize numbers, operators, and parentheses safely (no dynamic code execution)
  const tokens: Array<{ type: 'num'; value: number } | { type: 'op'; value: string }> = [];
  let i = 0;
  while (i < cleaned.length) {
    const ch = cleaned[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      let dots = 0;
      while (i < cleaned.length && /[0-9.]/.test(cleaned[i])) {
        if (cleaned[i] === '.') dots += 1;
        if (dots > 1) return null;
        numStr += cleaned[i];
        i += 1;
      }
      const numVal = Number(numStr);
      if (!Number.isFinite(numVal)) return null;
      tokens.push({ type: 'num', value: numVal });
      continue;
    }
    if ('+-*/()%^'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i += 1;
      continue;
    }
    return null;
  }

  if (tokens.length === 0) return null;
  let pos = 0;
  let depth = 0;
  const MAX_DEPTH = 24;

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const parseExpression = (): number | null => {
    let left = parseTerm();
    if (left === null) return null;
    while (peek()?.type === 'op' && (peek()!.value === '+' || peek()!.value === '-')) {
      const op = consume()!.value;
      const right = parseTerm();
      if (right === null) return null;
      left = op === '+' ? left + right : left - right;
      if (!Number.isFinite(left)) return null;
    }
    return left;
  };

  const parseTerm = (): number | null => {
    let left = parsePower();
    if (left === null) return null;
    while (
      peek()?.type === 'op' &&
      (peek()!.value === '*' || peek()!.value === '/' || peek()!.value === '%')
    ) {
      const op = consume()!.value;
      const right = parsePower();
      if (right === null) return null;
      if (op === '*') left *= right;
      else if (op === '/') {
        if (right === 0) return null;
        left /= right;
      } else {
        if (right === 0) return null;
        left %= right;
      }
      if (!Number.isFinite(left)) return null;
    }
    return left;
  };

  const parsePower = (): number | null => {
    const base = parseUnary();
    if (base === null) return null;
    if (peek()?.type === 'op' && peek()!.value === '^') {
      consume();
      const exp = parseUnary();
      if (exp === null || Math.abs(exp) > 1000) return null;
      const powered = Math.pow(base, exp);
      return Number.isFinite(powered) ? powered : null;
    }
    return base;
  };

  const parseUnary = (): number | null => {
    const tok = peek();
    if (tok?.type === 'op' && tok.value === '+') {
      consume();
      return parseUnary();
    }
    if (tok?.type === 'op' && tok.value === '-') {
      consume();
      const v = parseUnary();
      return v === null ? null : -v;
    }
    return parsePrimary();
  };

  const parsePrimary = (): number | null => {
    const tok = peek();
    if (!tok) return null;
    if (tok.type === 'num') {
      consume();
      return tok.value;
    }
    if (tok.type === 'op' && tok.value === '(') {
      depth += 1;
      if (depth > MAX_DEPTH) return null;
      consume();
      const val = parseExpression();
      depth -= 1;
      if (val === null) return null;
      const closing = consume();
      if (!closing || closing.type !== 'op' || closing.value !== ')') return null;
      return val;
    }
    return null;
  };

  const result = parseExpression();
  if (result === null || pos !== tokens.length || !Number.isFinite(result)) {
    return null;
  }
  return Number(result.toFixed(6));
}

/**
 * Genuine deterministic on-device compute for offline / local diagnostics:
 * - Evaluates safe numeric expressions locally
 * - Runs 128-dim trigram vector similarity over saved user memories
 * - Computes exact text & token statistics without calling cloud APIs
 */
export function runEdgeLocalInference(
  prompt: string,
  memories: Array<Pick<MemoryItemRecord, 'content' | 'category'>>,
): {
  replyMarkdown: string;
  latencyMs: number;
  matchedMemories: ApexVectorSearchHit[];
  deviceTier: 'webgpu-capable' | 'wasm-simd-cpu';
} {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const caps = probeEdgeCapabilities();
  const hits = rankMemoriesOnEdge(prompt, memories, 5).filter((h) => h.similarity >= 0.45);
  const mathResult = tryEvaluateLocalMath(prompt);

  const trimmed = prompt.trim();
  const wordCount = trimmed ? trimmed.split(/\s+/).length : 0;
  const charCount = trimmed.length;
  const estTokens = Math.max(1, Math.ceil(charCount / 4));

  const sections: string[] = [
    `### On-Device Local Diagnostics (${caps.online ? 'Cloud Available · Local Sandbox' : 'Offline Mode'})`,
  ];

  if (mathResult !== null) {
    sections.push(`- **Local Arithmetic Result:** \`${trimmed}\` = **${mathResult}**`);
  }

  sections.push(
    `- **Input Metrics:** ${wordCount} words · ${charCount} chars · ~${estTokens} est. tokens`,
    `- **Device Environment:** ${caps.hardwareConcurrency} CPU threads · WASM ${caps.wasmSupported ? 'Ready' : 'No'} · WebGPU API ${caps.webGpuAvailable ? 'Detected' : 'Unavailable'} · IndexedDB ${caps.indexedDbAvailable ? 'Ready' : 'No'}`,
  );

  if (hits.length > 0) {
    sections.push(
      `\n### Local 128-Dim Vector Memory Recall (${hits.length} match${hits.length === 1 ? '' : 'es'})\n` +
        hits
          .map((h) => `- **[${h.category}]** ${h.content} *(cosine ${(h.similarity * 100).toFixed(0)}%)*`)
          .join('\n'),
    );
  } else {
    sections.push(`\n*No local saved memory matched "${trimmed.slice(0, 80)}" above threshold (45%).*`);
  }

  sections.push(
    `\n> *Honest Note: Full generative LLM inference runs via cloud Gemini models when online; this local module executes real arithmetic evaluation, text telemetry, and 128-dim vector memory search directly in your browser.*`,
  );

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    replyMarkdown: sections.join('\n'),
    latencyMs: Math.max(1, Math.round((t1 - t0) * 10) / 10),
    matchedMemories: hits,
    deviceTier: caps.webGpuAvailable ? 'webgpu-capable' : 'wasm-simd-cpu',
  };
}

export function loadLocalMetaRules(): ApexMetaRule[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(META_RULES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (r): r is ApexMetaRule =>
          Boolean(r) &&
          typeof r === 'object' &&
          typeof (r as ApexMetaRule).id === 'string' &&
          typeof (r as ApexMetaRule).lesson === 'string',
      )
      .slice(0, 25);
  } catch {
    return [];
  }
}

export function saveLocalMetaRules(rules: ApexMetaRule[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(META_RULES_STORAGE_KEY, JSON.stringify(rules.slice(0, 25)));
  } catch {
    // Ignore storage quota errors
  }
}

export function upsertLocalMetaRule(rule: Omit<ApexMetaRule, 'id' | 'createdAtMs' | 'appliedCount'>): ApexMetaRule[] {
  const existing = loadLocalMetaRules();
  const cleanLesson = rule.lesson.trim().slice(0, 240);
  if (cleanLesson.length < 6) return existing;

  const dupIdx = existing.findIndex(
    (item) => item.lesson.toLowerCase() === cleanLesson.toLowerCase(),
  );

  let next: ApexMetaRule[];
  if (dupIdx !== -1) {
    next = existing.map((item, idx) =>
      idx === dupIdx
        ? {
            ...item,
            confidence: Math.min(1, Math.max(item.confidence, rule.confidence)),
            appliedCount: item.appliedCount + 1,
          }
        : item,
    );
  } else {
    const created: ApexMetaRule = {
      id: `meta_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      lesson: cleanLesson,
      category: rule.category,
      confidence: Math.max(0.4, Math.min(1, rule.confidence)),
      appliedCount: 1,
      createdAtMs: Date.now(),
    };
    next = [created, ...existing].slice(0, 25);
  }

  saveLocalMetaRules(next);
  return next;
}

export function deleteLocalMetaRule(id: string): ApexMetaRule[] {
  const next = loadLocalMetaRules().filter((r) => r.id !== id);
  saveLocalMetaRules(next);
  return next;
}

export function clearLocalMetaRules(): ApexMetaRule[] {
  saveLocalMetaRules([]);
  return [];
}
