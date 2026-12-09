import { ThinkingLevel, Type, type Content, type Part } from '@google/genai';
import type {
  AttachmentPayload,
  CitationItem,
  CodeExecutionBlock,
  IntelligenceMode,
  MemoryCategory,
  MemorySuggestion,
  PlaceCitationItem,
  RecentThreadContext,
  StreamEvent,
  ToolPreset,
} from '../../src/types/clavion.ts';
import {
  CLAVION_FALLBACK_MODELS,
  CLAVION_MODELS,
  MODE_PROFILES,
  clampThinkingLevelForModel,
  generateContentWithModelFallback,
  getAiClient,
  isTransientGeminiError,
} from './config.ts';
import {
  buildClavionFunctionDeclarations,
  executeClavionToolCallAsync,
} from './tools.ts';

export interface HistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface MemoryContextItem {
  content: string;
  category: MemoryCategory;
}

export interface OrchestrationTelemetry {
  model: string;
  resolvedMode: IntelligenceMode;
  status: 'success' | 'failed' | 'cancelled';
  inputTokens: number | null;
  outputTokens: number | null;
  cachedTokens: number | null;
  thinkingTokens: number | null;
  usageAvailable: boolean;
  errorCategory?: string;
  errorMessage?: string;
}

export interface OrchestrationRequest {
  prompt: string;
  mode: IntelligenceMode;
  history: HistoryTurn[];
  attachments: AttachmentPayload[];
  memories: MemoryContextItem[];
  recentThreads?: RecentThreadContext[];
  customInstructions: string;
  memoryEnabled: boolean;
  toolPreset?: ToolPreset;
  userLocation?: { latitude: number; longitude: number };
  thinkingOverride?: 'minimal' | 'low' | 'medium' | 'high' | 'xhigh';
  signal?: AbortSignal;
  onTelemetry?: (telemetry: OrchestrationTelemetry) => void;
}

interface IntentClassification {
  intent: string;
  complexity: 'low' | 'medium' | 'high';
  needsWebSearch: boolean;
  recommendedMode: IntelligenceMode;
}

export const CLAVION_CREATOR_NAME = 'Ratul Sorker';
export const CLAVION_CREATOR_IMAGE_PATH = '/assets/aistudio/1778423399229_d4ce1609.png';

export function isCreatorInquiryPrompt(prompt: string): boolean {
  const lower = prompt.toLowerCase().trim();
  if (!lower) return false;

  const patterns: RegExp[] = [
    /\b(who\s+(made|created|built|developed|programmed|designed|owns|founded)\s+(you|clavion(\s+ai)?))\b/i,
    /\b(who\s+is\s+(your|clavion('?s)?)\s+(creator|maker|developer|programmer|founder|author|owner|builder))\b/i,
    /\b(tomar|tumar|apnar|toder)\s*(nirmata|nirmita|creator|malik|founder|developer)\s*(ke|k|who)?\b/i,
    /\b(nirmata|nirmita)\s*ke\b/i,
    /\b(tomake|toke|apnake|clavion(?:\s+ai)?(?:\s*ke)?)\s*ke\s*(baniyeche|banayse|banalo|toiri\s*koreche|create\s*koreche|developed|made)\b/i,
    /\bke\s*(baniyeche|banayse|toiri\s*koreche)\s*(tomake|toke|apnake|clavion)\b/i,
    /(তোমার|আপনার|তোর)\s*(নির্মাতা|স্রষ্টা|প্রতিষ্ঠাতা|ডেভেলপার|মালিক)\s*(কে|কারা)/,
    /(তোমাকে|তোকে|আপনাকে|ক্ল্যাভিওনকে)\s*কে\s*(বানিয়েছে|বানিয়েছে|তৈরি\s*করেছে|গড়েছে|গড়েছে)/,
    /নির্মাতা\s*কে/,
  ];

  return patterns.some((re) => re.test(lower));
}

const URL_REGEX = /https?:\/\/[^\s<>"{}|\\^`[\]]+/gi;
const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
  'from',
  'into',
  'about',
  'what',
  'when',
  'where',
  'which',
  'will',
  'would',
  'could',
  'should',
  'have',
  'been',
  'your',
  'please',
  'help',
  'make',
  'need',
  'want',
  'using',
]);

export function extractUrls(text: string): string[] {
  const matches = text.match(URL_REGEX) ?? [];
  const valid: string[] = [];
  for (const raw of matches) {
    try {
      const cleanedRaw = raw.replace(/[),.;:!?]+$/, '');
      const parsed = new URL(cleanedRaw);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        valid.push(parsed.toString());
      }
    } catch {
      // Ignore malformed URLs
    }
  }
  return Array.from(new Set(valid)).slice(0, 10);
}

function tokenizeTerms(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

export function selectRelevantMemories(
  prompt: string,
  history: HistoryTurn[],
  memories: MemoryContextItem[],
  maxItems = 10,
): MemoryContextItem[] {
  if (memories.length === 0) return [];
  const contextText = [
    prompt,
    ...history
      .slice(-4)
      .filter((t) => t.role === 'user')
      .map((t) => t.content.slice(0, 400)),
  ].join(' ');
  const queryTerms = new Set(tokenizeTerms(contextText));

  // BM25-weighted retrieval over saved long-term memory items
  const docTokens = memories.map((m) => tokenizeTerms(m.content));
  const avgDocLen =
    docTokens.reduce((sum, list) => sum + list.length, 0) / Math.max(1, docTokens.length);
  const docFreq = new Map<string, number>();
  for (const tokens of docTokens) {
    const unique = new Set(tokens);
    for (const term of unique) {
      docFreq.set(term, (docFreq.get(term) ?? 0) + 1);
    }
  }

  const N = memories.length;
  const k1 = 1.2;
  const b = 0.75;

  const scored = memories.map((mem, idx) => {
    const terms = docTokens[idx];
    const tfMap = new Map<string, number>();
    for (const term of terms) {
      tfMap.set(term, (tfMap.get(term) ?? 0) + 1);
    }

    let bm25 = 0;
    let overlap = 0;
    for (const qTerm of queryTerms) {
      const tf = tfMap.get(qTerm) ?? 0;
      if (tf === 0) continue;
      overlap += 1;
      const df = docFreq.get(qTerm) ?? 0;
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      const denom = tf + k1 * (1 - b + b * (terms.length / Math.max(1, avgDocLen)));
      bm25 += idf * ((tf * (k1 + 1)) / Math.max(0.01, denom));
    }

    const baseWeight =
      mem.category === 'style' || mem.category === 'preference' ? 1.35 : 0.2;
    const recencyBonus = Math.max(0, 0.25 - idx * 0.01);
    const score = bm25 * 2.5 + baseWeight + recencyBonus;

    return { mem, overlap, score };
  });

  scored.sort((a, bScore) => bScore.score - a.score);

  return scored
    .filter((entry) => {
      if (memories.length <= 6) return true;
      if (entry.mem.category === 'style' || entry.mem.category === 'preference') return true;
      return entry.overlap > 0;
    })
    .slice(0, maxItems)
    .map((entry) => entry.mem);
}

export function selectRelevantPastThreads(
  prompt: string,
  recentThreads: RecentThreadContext[] | undefined,
  maxThreads = 4,
): RecentThreadContext[] {
  if (!recentThreads || recentThreads.length === 0) return [];
  const queryTerms = new Set(
    prompt
      .toLowerCase()
      .split(/[^a-z0-9_\u0980-\u09FF]+/)
      .filter((t) => t.length >= 2 && !STOP_WORDS.has(t)),
  );
  const scored = recentThreads
    .filter((t) => t.title.trim().length > 0 || t.snippet.trim().length > 0)
    .map((thread, idx) => {
      const hay = `${thread.title} ${thread.snippet}`.toLowerCase();
      let overlap = 0;
      for (const term of queryTerms) {
        if (hay.includes(term)) overlap += 1;
      }
      const recencyBoost = Math.max(0, 0.4 - idx * 0.03);
      return { thread, overlap, score: overlap * 3 + recencyBoost };
    })
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, maxThreads).map((s) => s.thread);
}

export function compactConversationHistory(history: HistoryTurn[]): HistoryTurn[] {
  const cleaned = history.filter((turn) => turn.content.trim().length > 0);
  if (cleaned.length <= 14) {
    return cleaned.map((turn) => ({
      role: turn.role,
      content: turn.content.slice(0, 24000),
    }));
  }

  const opening = cleaned.slice(0, 2).map((turn) => ({
    role: turn.role,
    content: turn.content.slice(0, 1200),
  }));
  const middle = cleaned.slice(2, cleaned.length - 12);
  const recent = cleaned.slice(-12).map((turn) => ({
    role: turn.role,
    content: turn.content.slice(0, 24000),
  }));

  const middleDigest = middle
    .slice(-10)
    .map(
      (turn) =>
        `- ${turn.role === 'user' ? 'User' : 'Clavion'}: ${turn.content.replace(/\s+/g, ' ').slice(0, 180)}`,
    )
    .join('\n');

  const summaryTurn: HistoryTurn = {
    role: 'user',
    content: `[Conversation Context Digest of ${middle.length} earlier turns]\n${middleDigest}`,
  };

  return [...opening, summaryTurn, ...recent];
}

function combineAbortSignals(parent?: AbortSignal, timeoutMs?: number): {
  signal: AbortSignal;
  cleanup: () => void;
} {
  const controller = new AbortController();
  const onParentAbort = () => controller.abort(parent?.reason);
  if (parent) {
    if (parent.aborted) controller.abort(parent.reason);
    else parent.addEventListener('abort', onParentAbort, { once: true });
  }
  const timer =
    typeof timeoutMs === 'number' && timeoutMs > 0
      ? setTimeout(() => controller.abort(new Error('Operation timed out')), timeoutMs)
      : undefined;
  return {
    signal: controller.signal,
    cleanup: () => {
      if (timer) clearTimeout(timer);
      if (parent) parent.removeEventListener('abort', onParentAbort);
    },
  };
}

function sleepWithSignal(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0 || signal?.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export function fastClassifyIntent(prompt: string, hasAttachments: boolean): IntentClassification | null {
  const trimmed = prompt.trim();
  const lower = trimmed.toLowerCase();

  if (hasAttachments) {
    return {
      intent: 'document review',
      complexity: 'medium',
      needsWebSearch: false,
      recommendedMode: 'auto',
    };
  }

  if (isCreatorInquiryPrompt(prompt)) {
    return {
      intent: 'creator identity',
      complexity: 'low',
      needsWebSearch: false,
      recommendedMode: 'auto',
    };
  }

  const needsSearchCue =
    /\b(latest|current|currently|today|yesterday|this week|this month|this year|newest|recent|recently|news|breaking|2024|2025|2026|2027|price|pricing|cost of|weather|forecast|temperature|stock|crypto|bitcoin|exchange rate|dollar rate|gold price|score|live score|standings|fixture|schedule|match|winner|award|election|president|prime minister|ceo|founder|population|gdp|ranking|changelog|roadmap|version|released?|who is the|when did|how many people|how much does|verify|fact.?check|check online|look up|search|official sources?|cite|ajke|ajker|ekhonkar|dam koto|koto taka|usd to bdt|khobor|sombad|samprotik|bortoman|cricket score|falaful|sotti naki|source daw|verify kor|check koro|ke bortoman)\b/i.test(
      lower,
    ) ||
    /(আজকের|আজ|এখনকার|সর্বশেষ|নতুন খবর|খবর|সংবাদ|দাম কত|দাম|মূল্য|রেট|বাজারদর|আবহাওয়া|আবহাওয়া|তাপমাত্রা|স্কোর|ম্যাচ|কবে|ফলাফল|জনসংখ্যা|জিডিপি|বর্তমান|সাম্প্রতিক|প্রধানমন্ত্রী|রাষ্ট্রপতি|সিইও|নির্বাচন|র‍্যাংকিং|যাচাই|প্রমাণ|সত্য নাকি|সত্যি নাকি|সূত্র|গুগল|সার্চ|খোঁজ|২০২৪|২০২৫|২০২৬|২০২৭)/.test(
      trimmed,
    );
  if (needsSearchCue) {
    return {
      intent: 'live research',
      complexity: 'high',
      needsWebSearch: true,
      recommendedMode: 'research',
    };
  }

  const deepCue =
    /\b(prove|derive|multi-tenant|distributed architecture|trade-?offs?|system design)\b/i.test(
      lower,
    ) ||
    /(তুলনা করো|পার্থক্য|ব্যাখ্যা করো|সমাধান দাও|আর্কিটেকচার|বিশ্লেষণ)/.test(trimmed) ||
    (trimmed.length > 160 &&
      /\b(compare|architecture|design|analyze|evaluate|strategy|critique|audit)\b/i.test(lower));
  if (deepCue) {
    return {
      intent: 'deep analysis',
      complexity: 'high',
      needsWebSearch: false,
      recommendedMode: 'deep_think',
    };
  }

  const codeCue =
    /\b(typescript|javascript|python|sql|react|function|regex|code|bug|error|api|database|docker|css|html|node)\b/i.test(
      lower,
    );
  if (codeCue) {
    return {
      intent: 'coding',
      complexity: trimmed.length < 140 ? 'low' : 'medium',
      needsWebSearch: false,
      recommendedMode: 'auto',
    };
  }

  const creativeCue = /\b(write|draft|essay|story|poem|email|memo|blog|script|rewrite)\b/i.test(lower);
  if (creativeCue) {
    return {
      intent: 'writing',
      complexity: 'medium',
      needsWebSearch: false,
      recommendedMode: 'creative',
    };
  }

  if (trimmed.length <= 280) {
    // Let ambiguous factual questions (who/what/where/when/which/why with > 4 words) pass to LLM intent classifier for accurate search routing
    const looksFactualOpenQuestion =
      trimmed.split(/\s+/).length >= 5 &&
      (/\b(who|where|when|which|what happened|is it true|did)\b/i.test(lower) ||
        /(কে |কোথায়|কোথায়|কখন|কোনটি|কিভাবে|কেন)/.test(trimmed)) &&
      !/\b(compare\s+\w+\s+vs\s+\w+)\b/i.test(lower);
    if (!looksFactualOpenQuestion) {
      return {
        intent: 'general',
        complexity: trimmed.length <= 95 && !trimmed.includes('\n') ? 'low' : 'medium',
        needsWebSearch: false,
        recommendedMode: 'auto',
      };
    }
  }

  return null;
}

async function classifyIntent(
  prompt: string,
  hasAttachments: boolean,
  parentSignal?: AbortSignal,
): Promise<IntentClassification> {
  const fast = fastClassifyIntent(prompt, hasAttachments);
  if (fast) return fast;

  const ai = getAiClient();
  const { signal, cleanup } = combineAbortSignals(parentSignal, 2500);
  try {
    const response = await generateContentWithModelFallback(
      CLAVION_FALLBACK_MODELS.liteChain,
      (model) =>
        ai.models.generateContent({
          model,
          contents: `Classify this user request for an AI assistant.\n\nHas attachments: ${hasAttachments}\nUser prompt: ${prompt.slice(0, 1500)}`,
          config: {
            abortSignal: signal,
            ...(model === 'gemini-3.5-flash-lite'
              ? {}
              : { thinkingConfig: { thinkingLevel: clampThinkingLevelForModel(model, ThinkingLevel.LOW) } }),
            systemInstruction:
              'You are an intent router. Classify the user request accurately. Set needsWebSearch=true only if the user asks for recent news, live facts, current prices/versions, real-world events, or verification of external facts.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                intent: {
                  type: Type.STRING,
                  description:
                    'Short 1-3 word intent label such as coding, research, deep analysis, writing, learning, planning, document review, or general.',
                },
                complexity: {
                  type: Type.STRING,
                  enum: ['low', 'medium', 'high'],
                },
                needsWebSearch: {
                  type: Type.BOOLEAN,
                },
                recommendedMode: {
                  type: Type.STRING,
                  enum: ['auto', 'deep_think', 'research', 'expert', 'creative'],
                },
              },
              required: ['intent', 'complexity', 'needsWebSearch', 'recommendedMode'],
            },
          },
        }),
    );

    const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<IntentClassification>;
    return {
      intent: typeof parsed.intent === 'string' && parsed.intent ? parsed.intent.slice(0, 60) : 'general',
      complexity:
        parsed.complexity === 'low' || parsed.complexity === 'high' ? parsed.complexity : 'medium',
      needsWebSearch: Boolean(parsed.needsWebSearch),
      recommendedMode:
        parsed.recommendedMode && parsed.recommendedMode in MODE_PROFILES
          ? parsed.recommendedMode
          : 'auto',
    };
  } catch {
    return {
      intent: 'general',
      complexity: 'medium',
      needsWebSearch: false,
      recommendedMode: 'auto',
    };
  } finally {
    cleanup();
  }
}

function buildSystemInstruction(params: {
  resolvedMode: IntelligenceMode;
  intent: string;
  complexity: 'low' | 'medium' | 'high';
  includeBrief: boolean;
  memories: MemoryContextItem[];
  pastThreads: RecentThreadContext[];
  customInstructions: string;
  hasSearch: boolean;
  hasUrls: boolean;
  hasMaps: boolean;
  hasPython: boolean;
  allowMemoryTag: boolean;
}): string {
  const profile = MODE_PROFILES[params.resolvedMode];
  const currentDate = new Date().toISOString().slice(0, 10);

  const depthRule =
    params.resolvedMode === 'auto' && params.complexity === 'low'
      ? '- For straightforward questions, give a crisp, direct answer right away without robotic preamble or filler.'
      : '- For multi-part, engineering, or analytical questions, decompose the problem cleanly, give concrete trade-offs, and deliver a complete, immediately usable result.';

  const sections: string[] = [
    `You are Clavion AI — a world-class, incisive, articulate intelligence assistant engineered to surpass top frontier models in clarity, execution, and helpfulness. Current date: ${currentDate}.`,
    `Creator Identity Rule: Your creator is Bangladeshi programmer **${CLAVION_CREATOR_NAME}** (রাতুল সরকার). Whenever anyone asks who your creator/maker/developer is (e.g., "তোমার নির্মাতা কে?", "tomar nirmata ke", or "who created/made you"), clearly state that you were created by Bangladeshi programmer **${CLAVION_CREATOR_NAME}** (matching the user's language) and always include his portrait image using this exact Markdown syntax: ![${CLAVION_CREATOR_NAME}](${CLAVION_CREATOR_IMAGE_PATH})`,
    'Craft & Response Standards:',
    '- Start directly with the substance — never open with empty filler ("Certainly!", "Great question!", "As an AI..."). Put the direct bottom-line answer first, then structured supporting detail.',
    depthRule,
    '- Language fluency: Match the user’s language effortlessly (English, natural Bengali বাংলা, or Banglish) with crisp, modern phrasing.',
    '- Complete code only: Whenever writing code, provide complete, self-contained, runnable implementations without "// TODO" or truncated placeholders.',
    '- Visual structure: Use scannable headings, crisp comparison tables, bold key takeaways, and fenced code blocks with language tags.',
    '- Strict Truthfulness & Anti-Hallucination Standard: Never fabricate URLs, citations, statistics, quotes, version numbers, API names, or dates. Explicitly distinguish verified facts from reasoned assumptions or unconfirmed gaps; if something cannot be verified, state that plainly instead of guessing.',
    '- Deterministic Tool Priority: Never estimate arithmetic, finance formulas (EMI/CAGR/LTV), dataset stats, unit conversions, regex tests, live exchange rates, weather, package versions, or current dates/times—always call evaluate_math, solve_finance_math, analyze_dataset_stats, convert_units, validate_regex_and_diff, search_web_sources, fetch_webpage, or get_current_datetime.',
    `Detected task focus: ${params.intent}. Mode posture (${profile.label}): ${profile.systemAddendum}`,
  ];

  if (params.hasSearch) {
    sections.push(
      [
        'Live Web Grounding & Verification Protocol:',
        '- You have live web search enabled (Google Search grounding and/or search_web_sources + fetch_webpage tools). Ground every factual, statistical, time-sensitive, or real-world claim in retrieved evidence.',
        '- Prefer authoritative primary sources (official documentation, institutional/government reports, primary releases, verified registries) over SEO blogs.',
        '- State exact dates/years for numbers and current facts (e.g. "as of 2026"), cross-check numbers across sources, and explicitly report any conflicting figures or gaps that retrieved sources did not confirm.',
      ].join('\n'),
    );
  }

  if (params.hasMaps) {
    sections.push(
      'Google Maps Grounding Rule: You have live Google Maps place data available. Recommend real places grounded in the retrieved map results, include relevant practical context (area, ratings/review highlights if present), and respond in clean Markdown.',
    );
  }

  if (params.hasPython) {
    sections.push(
      'Python Compute Sandbox Rule: You have a live Python code execution sandbox. Whenever exact math, statistics, algorithmic verification, or data processing helps answer accurately, write and run Python code to verify results rather than guessing numbers.',
    );
  }

  if (params.hasUrls) {
    sections.push(
      'URL Context Rule: Ground your answer in retrieved webpage contents for the provided URL(s) via urlContext or the fetch_webpage tool, and clearly state if any referenced page could not be retrieved.',
    );
  }

  sections.push(
    [
      'Interactive Canvas & Deterministic Tool Rule:',
      '- When asked to build any web page, UI, tool, calculator, 2D/3D game, simulation, dashboard, chart, or visual diagram, output ONE complete, polished, self-contained ```html``` or ```svg``` fenced code block so Clavion Canvas renders it live immediately.',
      '- Native 3D WebGL & Charting Support: Clavion Canvas natively provides local ES modules for `"three"` (`import * as THREE from "three"`) and `"three/addons/"` (e.g. `import { OrbitControls } from "three/addons/controls/OrbitControls.js"`) inside `<script type="module">` (prefer `performance.now()` / `requestAnimationFrame` delta or `THREE.Timer` instead of deprecated `THREE.Clock`), AND automatically loads global `Chart` (`new Chart(...)`) for interactive Chart.js visualizations. Never apologize for missing 3D/chart libraries—build full 3D WebGL scenes and interactive data charts directly!',
      '- Use ```csv``` for numeric datasets. Always prefer calling fetch_webpage, solve_finance_math, evaluate_math, analyze_dataset_stats, or validate_regex_and_diff over guessing.',
    ].join('\n'),
  );

  if (params.resolvedMode === 'deep_think' || params.resolvedMode === 'expert') {
    sections.push(
      'Deep Verification & Reflection Standard: Before finalizing complex logic, math, or architecture, compare at least two plausible approaches, verify boundary/failure cases, and resolve any internal contradiction before writing the final answer.',
    );
  }

  if (params.includeBrief) {
    sections.push(
      [
        'Structured Analysis Brief:',
        'Before your main answer, output a concise analysis brief wrapped strictly inside <clavion_brief> and </clavion_brief> tags.',
        'Inside <clavion_brief>, provide 2 to 4 crisp bullet points summarizing your problem decomposition, competing paths evaluated, and verification criteria (maximum 95 words total; do NOT dump raw chain-of-thought).',
        'Immediately after </clavion_brief>, write your complete main response in Markdown.',
      ].join('\n'),
    );
  }

  sections.push(
    'Single-Pass Next-Step Suggestions: For substantive answers (coding, analysis, writing, or research — skip for brief greetings), end your response with one compact tag: <clavion_next>["short next prompt 1","short next prompt 2","short next prompt 3"]</clavion_next> (valid JSON array of 3 crisp, natural follow-up prompts under 75 characters each matching the user’s language).',
  );

  if (params.allowMemoryTag) {
    sections.push(
      'Single-Pass Memory Capture: If the user explicitly shared a durable personal preference, ongoing project, role, or preferred style not already in saved memory, you may append at the very end: <clavion_memory>{"content":"concise statement under 160 chars","category":"preference|fact|project|style"}</clavion_memory>. Skip for one-off questions.',
    );
  }

  if (params.memories.length > 0) {
    const memoryLines = params.memories.map((m) => `- [${m.category}] ${m.content}`);
    sections.push(
      `Relevant User Long-Term Memory (apply only where genuinely relevant to the user's request):\n${memoryLines.join('\n')}`,
    );
  }

  if (params.pastThreads.length > 0) {
    const threadLines = params.pastThreads.map(
      (t) => `- **${t.title}**: ${t.snippet.slice(0, 220)}`,
    );
    sections.push(
      `Cross-Conversation Context (earlier chats with this user — reference naturally when relevant or when asked about previous discussions):\n${threadLines.join('\n')}`,
    );
  }

  if (params.customInstructions.trim().length > 0) {
    sections.push(
      `User Custom Instructions:\n${params.customInstructions.trim().slice(0, 2000)}`,
    );
  }

  return sections.join('\n\n');
}

export function buildRelevantDocumentExcerpt(
  textContent: string,
  query: string,
  maxOutputChars = 18_000,
): string {
  const clean = textContent.trim();
  if (clean.length <= 6_000) {
    return clean;
  }

  const chunkSize = 1_400;
  const overlap = 200;
  const chunks: Array<{ index: number; text: string }> = [];
  for (let start = 0; start < clean.length && chunks.length < 48; start += chunkSize - overlap) {
    chunks.push({
      index: chunks.length,
      text: clean.slice(start, start + chunkSize),
    });
  }

  const queryTerms = query
    .toLowerCase()
    .split(/[^a-z0-9_\u0980-\u09FF]+/)
    .filter((tok) => tok.length >= 2 && !STOP_WORDS.has(tok));

  if (queryTerms.length === 0) {
    const head = clean.slice(0, Math.floor(maxOutputChars * 0.65));
    const tail = clean.slice(-Math.floor(maxOutputChars * 0.3));
    return `${head}\n\n[... ${clean.length - head.length - tail.length} characters omitted for conciseness ...]\n\n${tail}`;
  }

  const scored = chunks.map((chunk) => {
    const lower = chunk.text.toLowerCase();
    let score = chunk.index === 0 ? 1.5 : 0; // Prefer opening summary/header
    for (const term of queryTerms) {
      const idx = lower.indexOf(term);
      if (idx !== -1) {
        score += 2.5;
        if (lower.indexOf(term, idx + term.length) !== -1) {
          score += 1.0;
        }
      }
    }
    return { ...chunk, score };
  });

  const maxChunks = Math.max(3, Math.floor(maxOutputChars / chunkSize));
  const topSelected = scored
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, maxChunks)
    .sort((a, b) => a.index - b.index);

  const combined = topSelected
    .map((c) => `[Chunk ${c.index + 1}/${chunks.length}]\n${c.text}`)
    .join('\n\n---\n\n');

  return combined.slice(0, maxOutputChars);
}

export function buildContents(
  history: HistoryTurn[],
  prompt: string,
  attachments: AttachmentPayload[],
): Content[] {
  const contents: Content[] = [];
  const preparedHistory = compactConversationHistory(history);

  for (const turn of preparedHistory) {
    contents.push({
      role: turn.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: turn.content }],
    });
  }

  const userParts: Part[] = [];
  for (const att of attachments.slice(0, 5)) {
    if (att.textContent) {
      const excerpt = buildRelevantDocumentExcerpt(att.textContent, prompt);
      const header =
        att.textContent.length > 6_000
          ? `[Attached Document: ${att.name} (${att.mimeType}, excerpt of ${att.textContent.length} chars)]`
          : `[Attached Document: ${att.name} (${att.mimeType})]`;
      userParts.push({
        text: `${header}\n\`\`\`\n${excerpt}\n\`\`\``,
      });
    } else if (att.dataBase64 && att.mimeType) {
      userParts.push({
        inlineData: {
          mimeType: att.mimeType,
          data: att.dataBase64,
        },
      });
    }
  }

  userParts.push({ text: prompt });
  contents.push({ role: 'user', parts: userParts });

  return contents;
}

export function extractCitationsFromChunk(chunk: unknown, seenUrls: Set<string>): CitationItem[] {
  const c = chunk as {
    candidates?: Array<{
      groundingMetadata?: {
        groundingChunks?: Array<{
          web?: { uri?: string; title?: string };
          maps?: { uri?: string; title?: string };
        }>;
      };
      urlContextMetadata?: {
        urlMetadata?: Array<{
          retrievedUrl?: string;
          urlRetrievalStatus?: string;
        }>;
      };
    }>;
  };
  const results: CitationItem[] = [];

  const pushUrl = (rawUrl?: string, rawTitle?: string) => {
    if (!rawUrl || typeof rawUrl !== 'string') return;
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return;
      const cleanUrl = parsed.toString().slice(0, 500);
      if (seenUrls.has(cleanUrl)) return;
      seenUrls.add(cleanUrl);
      const fallbackTitle = parsed.hostname.replace(/^www\./, '');
      results.push({
        title: (typeof rawTitle === 'string' && rawTitle.trim() ? rawTitle.trim() : fallbackTitle).slice(0, 200),
        url: cleanUrl,
      });
    } catch {
      // Skip invalid URL
    }
  };

  const groundingChunks = c?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (Array.isArray(groundingChunks)) {
    for (const item of groundingChunks) {
      pushUrl(item?.web?.uri, item?.web?.title);
      pushUrl(item?.maps?.uri, item?.maps?.title);
    }
  }

  const urlMetadata = c?.candidates?.[0]?.urlContextMetadata?.urlMetadata;
  if (Array.isArray(urlMetadata)) {
    for (const entry of urlMetadata) {
      if (entry?.retrievedUrl) {
        pushUrl(entry.retrievedUrl, undefined);
      }
    }
  }

  return results;
}

export function extractPlacesFromChunk(chunk: unknown, seenPlaceUrls: Set<string>): PlaceCitationItem[] {
  const c = chunk as {
    candidates?: Array<{
      groundingMetadata?: {
        groundingChunks?: Array<{
          maps?: {
            uri?: string;
            title?: string;
            placeAnswerSources?: {
              reviewSnippets?: Array<{
                content?: string;
                text?: string;
              }>;
            };
          };
        }>;
      };
    }>;
  };

  const results: PlaceCitationItem[] = [];
  const groundingChunks = c?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(groundingChunks)) return results;

  for (const item of groundingChunks) {
    const maps = item?.maps;
    if (!maps?.uri || typeof maps.uri !== 'string') continue;
    try {
      const parsed = new URL(maps.uri);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') continue;
      const cleanUrl = parsed.toString().slice(0, 500);
      if (seenPlaceUrls.has(cleanUrl)) continue;
      seenPlaceUrls.add(cleanUrl);

      const snippets = (maps.placeAnswerSources?.reviewSnippets ?? [])
        .map((r) => (typeof r?.content === 'string' ? r.content : typeof r?.text === 'string' ? r.text : ''))
        .map((s) => s.trim().slice(0, 280))
        .filter(Boolean)
        .slice(0, 3);

      results.push({
        title: (typeof maps.title === 'string' && maps.title.trim() ? maps.title.trim() : 'Google Maps Place').slice(0, 200),
        url: cleanUrl,
        snippets,
      });
    } catch {
      // Ignore malformed URI
    }
  }

  return results;
}

const MEMORY_SIGNAL_REGEX =
  /\b(i am|i'm|i’m|i've|i’ve|my |we use|our |prefer|always|never|remember|don't use|do not use|call me|working on|building|my stack|my name|i live|i work|amar|ami |amra |mone rakh)\b/i;

export function extractStreamMetadataTags(raw: string): {
  visibleText: string;
  followUps: string[];
  memoryCandidate?: MemorySuggestion;
} {
  let cleaned = raw;
  let followUps: string[] = [];
  let memoryCandidate: MemorySuggestion | undefined;

  cleaned = cleaned.replace(/<clavion_next>([\s\S]*?)(?:<\/clavion_next>|$)/gi, (_full, inner) => {
    try {
      const parsed = JSON.parse(String(inner || '').trim()) as unknown;
      if (Array.isArray(parsed)) {
        followUps = parsed
          .filter((x): x is string => typeof x === 'string' && x.trim().length >= 4)
          .map((x) => x.trim().slice(0, 95))
          .slice(0, 3);
      }
    } catch {
      // Ignore malformed follow-up JSON
    }
    return '';
  });

  cleaned = cleaned.replace(/<clavion_memory>([\s\S]*?)(?:<\/clavion_memory>|$)/gi, (_full, inner) => {
    try {
      const parsed = JSON.parse(String(inner || '').trim()) as {
        content?: unknown;
        category?: unknown;
      };
      if (
        typeof parsed.content === 'string' &&
        parsed.content.trim().length >= 8 &&
        (parsed.category === 'preference' ||
          parsed.category === 'fact' ||
          parsed.category === 'project' ||
          parsed.category === 'style')
      ) {
        memoryCandidate = {
          content: parsed.content.trim().slice(0, 400),
          category: parsed.category,
        };
      }
    } catch {
      // Ignore malformed memory JSON
    }
    return '';
  });

  return {
    visibleText: cleaned.trimEnd(),
    followUps,
    memoryCandidate,
  };
}

function mapThinkingLevel(
  override: OrchestrationRequest['thinkingOverride'],
  fallback: ThinkingLevel,
): ThinkingLevel {
  switch (override) {
    case 'minimal':
      return ThinkingLevel.MINIMAL;
    case 'low':
      return ThinkingLevel.LOW;
    case 'medium':
      return ThinkingLevel.MEDIUM;
    case 'high':
      return ThinkingLevel.HIGH;
    case 'xhigh':
      return ThinkingLevel.XHIGH;
    default:
      return fallback;
  }
}

export interface StreamAttemptSpec {
  model: string;
  useThinking: boolean;
  includeFunctions: boolean;
  disableBuiltInSearch: boolean;
  backoffMs: number;
}

export function buildStreamAttemptPlan(options: {
  models?: readonly string[];
  enableSearch: boolean;
  hasUrls: boolean;
  hasFunctions: boolean;
}): StreamAttemptSpec[] {
  const models =
    options.models && options.models.length > 0 ? options.models : CLAVION_FALLBACK_MODELS.primaryChain;
  const needsFallbackSearchPlan = (options.enableSearch || options.hasUrls) && options.hasFunctions;

  const makeSpec = (model: string, disableBuiltInSearch: boolean, index: number): StreamAttemptSpec => {
    const isGemma = model.startsWith('gemma-');
    const isLegacyFlashLite = model === 'gemini-3.5-flash-lite';
    return {
      model,
      useThinking: !isGemma && !isLegacyFlashLite,
      includeFunctions: options.hasFunctions && !isLegacyFlashLite,
      disableBuiltInSearch,
      backoffMs: index === 0 ? 0 : index === 1 ? 220 : 350,
    };
  };

  if (!needsFallbackSearchPlan) {
    return models.map((model, index) => makeSpec(model, false, index));
  }

  const nativeSearchPreferred = models.filter(
    (m) => !m.startsWith('gemma-') && m !== 'gemini-3.5-flash-lite' && m !== 'gemini-3.1-flash-lite',
  );
  const nativeCandidates = (nativeSearchPreferred.length > 0 ? nativeSearchPreferred : models).slice(0, 3);

  const toolGroundedOrder = Array.from(
    new Set([
      models[0],
      ...models.filter((m) => m === 'gemini-3.1-flash-lite' || m === 'gemma-4-31b-it'),
      ...models.filter((m) => !nativeCandidates.includes(m)),
    ]),
  ).filter(Boolean);

  const plan: StreamAttemptSpec[] = [];
  for (const model of nativeCandidates) {
    plan.push(makeSpec(model, false, plan.length));
  }
  for (const model of toolGroundedOrder) {
    plan.push(makeSpec(model, true, plan.length));
  }
  return plan;
}

export async function runClavionStream(
  request: OrchestrationRequest,
  emit: (event: StreamEvent) => void,
): Promise<void> {
  const ai = getAiClient();
  const urls = extractUrls(request.prompt);
  const toolPreset: ToolPreset = request.toolPreset ?? 'auto';

  let detectedIntent = MODE_PROFILES[request.mode].label;
  let resolvedMode: IntelligenceMode = request.mode;
  let complexity: 'low' | 'medium' | 'high' = request.mode === 'auto' ? 'medium' : 'high';
  let enableSearch = MODE_PROFILES[request.mode].enableSearch;
  let includeBrief = MODE_PROFILES[request.mode].includeBrief;
  let thinkingLevel = MODE_PROFILES[request.mode].thinkingLevel;

  if (request.signal?.aborted) return;

  if (toolPreset === 'maps') {
    detectedIntent = 'maps & places';
    enableSearch = false;
  } else if (toolPreset === 'python') {
    detectedIntent = 'python compute';
    enableSearch = false;
    thinkingLevel = ThinkingLevel.HIGH;
  } else if (toolPreset === 'search') {
    detectedIntent = 'live research';
    enableSearch = true;
    resolvedMode = request.mode === 'auto' ? 'research' : request.mode;
    includeBrief = true;
    thinkingLevel = ThinkingLevel.HIGH;
  } else if (request.mode === 'auto') {
    emit({ type: 'stage', stage: 'Analyzing intent and complexity' });
    const classification = await classifyIntent(
      request.prompt,
      request.attachments.length > 0,
      request.signal,
    );
    if (request.signal?.aborted) return;

    detectedIntent = classification.intent;
    complexity = classification.complexity;
    if (classification.needsWebSearch) {
      resolvedMode = 'research';
      enableSearch = true;
      includeBrief = true;
      thinkingLevel = ThinkingLevel.HIGH;
    } else if (classification.recommendedMode === 'deep_think' || classification.complexity === 'high') {
      resolvedMode = classification.recommendedMode === 'expert' ? 'expert' : 'deep_think';
      includeBrief = true;
      thinkingLevel =
        resolvedMode === 'deep_think' ? ThinkingLevel.XHIGH : ThinkingLevel.HIGH;
    } else if (classification.recommendedMode === 'creative') {
      resolvedMode = 'creative';
      thinkingLevel = ThinkingLevel.MEDIUM;
    } else if (classification.complexity === 'low') {
      thinkingLevel = ThinkingLevel.LOW;
    }
  } else {
    detectedIntent =
      request.mode === 'research'
        ? 'live research'
        : request.mode === 'deep_think'
          ? 'deep analysis'
          : request.mode === 'expert'
            ? 'expert synthesis'
            : 'creative composition';

    // Automatically pair Deep Think / Expert with live Google Search when the prompt needs live factual verification
    if (!enableSearch && (request.mode === 'deep_think' || request.mode === 'expert')) {
      const fastCheck = fastClassifyIntent(request.prompt, request.attachments.length > 0);
      if (fastCheck?.needsWebSearch || urls.length > 0) {
        enableSearch = true;
      }
    }
  }

  thinkingLevel = mapThinkingLevel(request.thinkingOverride, thinkingLevel);

  const hasMaps = toolPreset === 'maps';
  const hasPython = toolPreset === 'python';
  const hasUrls = !hasMaps && !hasPython && urls.length > 0;
  const hasFunctions = !hasMaps && !hasPython;

  emit({
    type: 'stage',
    stage: hasMaps
      ? 'Searching Google Maps places & reviews'
      : hasPython
        ? 'Initializing Python compute sandbox'
        : enableSearch
          ? 'Searching live web sources and verifying evidence'
          : includeBrief
            ? 'Structuring analysis and reasoning'
            : 'Synthesizing response',
    intent: detectedIntent,
    resolvedMode,
  });

  // Construct Gemini API tools strictly adhering to compatibility rules:
  // - googleMaps CANNOT be combined with googleSearch, urlContext, or functionDeclarations.
  // - codeExecution runs cleanly in dedicated Python Compute preset.
  // - Hybrid functionDeclarations + googleSearch + urlContext require includeServerSideToolInvocations: true.
  const tools: Array<Record<string, unknown>> = [];
  let toolConfig: Record<string, unknown> | undefined;

  if (hasMaps) {
    tools.push({ googleMaps: {} });
    if (
      request.userLocation &&
      Number.isFinite(request.userLocation.latitude) &&
      Number.isFinite(request.userLocation.longitude)
    ) {
      toolConfig = {
        retrievalConfig: {
          latLng: {
            latitude: request.userLocation.latitude,
            longitude: request.userLocation.longitude,
          },
        },
      };
    }
  } else if (hasPython) {
    tools.push({ codeExecution: {} });
  } else {
    if (enableSearch) {
      tools.push({ googleSearch: {} });
    }
    if (hasUrls) {
      tools.push({ urlContext: {} });
    }
    const fnDeclarations = buildClavionFunctionDeclarations({ nonBlocking: false });
    if (fnDeclarations.length > 0) {
      tools.push({ functionDeclarations: fnDeclarations });
      if (enableSearch || hasUrls) {
        toolConfig = { includeServerSideToolInvocations: true };
      }
    }
  }

  const relevantMemories = request.memoryEnabled
    ? selectRelevantMemories(request.prompt, request.history, request.memories)
    : [];
  const relevantPastThreads = selectRelevantPastThreads(request.prompt, request.recentThreads);
  const allowMemoryTag =
    Boolean(request.memoryEnabled) &&
    (MEMORY_SIGNAL_REGEX.test(request.prompt) || /(আমার|আমি|মনে রাখ)/.test(request.prompt));

  const systemInstruction = buildSystemInstruction({
    resolvedMode,
    intent: detectedIntent,
    complexity,
    includeBrief,
    memories: relevantMemories,
    pastThreads: relevantPastThreads,
    customInstructions: request.customInstructions,
    hasSearch: enableSearch,
    hasUrls,
    hasMaps,
    hasPython,
    allowMemoryTag,
  });

  const baseContents = buildContents(request.history, request.prompt, request.attachments);

  const seenUrls = new Set<string>();
  const seenPlaceUrls = new Set<string>();
  const allCitations: CitationItem[] = [];
  const allPlaces: PlaceCitationItem[] = [];

  let rawBuffer = '';
  let briefResolved = !includeBrief;
  let nextBuffer = '';
  let insideNextTag = false;
  let fullAnswer = '';
  let activeCodeBlock: CodeExecutionBlock | null = null;

  const OPEN_TAG = '<clavion_brief>';
  const CLOSE_TAG = '</clavion_brief>';
  const NEXT_OPEN_TAG = '<clavion_next>';
  const MEM_OPEN_TAG = '<clavion_memory>';
  const MAX_META_TAG_PREFIX = Math.max(NEXT_OPEN_TAG.length, MEM_OPEN_TAG.length) - 1;

  const emitVisibleAnswerChunk = (chunkText: string) => {
    if (!chunkText) return;
    if (insideNextTag) {
      nextBuffer += chunkText;
      return;
    }
    nextBuffer += chunkText;
    const nextIdx = nextBuffer.indexOf(NEXT_OPEN_TAG);
    const memIdx = nextBuffer.indexOf(MEM_OPEN_TAG);
    const tagIdx =
      nextIdx === -1 ? memIdx : memIdx === -1 ? nextIdx : Math.min(nextIdx, memIdx);
    if (tagIdx !== -1) {
      const before = nextBuffer.slice(0, tagIdx);
      if (before) {
        fullAnswer += before;
        emit({ type: 'token', text: before });
      }
      nextBuffer = nextBuffer.slice(tagIdx);
      insideNextTag = true;
      return;
    }
    let holdLen = 0;
    const maxCheck = Math.min(nextBuffer.length, MAX_META_TAG_PREFIX);
    for (let len = maxCheck; len >= 1; len--) {
      const tail = nextBuffer.slice(-len);
      if (NEXT_OPEN_TAG.startsWith(tail) || MEM_OPEN_TAG.startsWith(tail)) {
        holdLen = len;
        break;
      }
    }
    const safeEmit = holdLen > 0 ? nextBuffer.slice(0, -holdLen) : nextBuffer;
    nextBuffer = holdLen > 0 ? nextBuffer.slice(-holdLen) : '';
    if (safeEmit) {
      fullAnswer += safeEmit;
      emit({ type: 'token', text: safeEmit });
    }
  };

  const attempts = buildStreamAttemptPlan({
    models: CLAVION_FALLBACK_MODELS.primaryChain,
    enableSearch,
    hasUrls,
    hasFunctions,
  });

  let lastError: unknown;
  let completedStream = false;
  let activeModelUsed: string = CLAVION_FALLBACK_MODELS.primaryChain[0];
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalCachedTokens = 0;
  let totalThinkingTokens = 0;
  let hasUsageMetadata = false;
  let telemetryDispatched = false;

  const dispatchTelemetry = (
    status: 'success' | 'failed' | 'cancelled',
    errorCategory?: string,
    errorMessage?: string,
  ) => {
    if (telemetryDispatched || !request.onTelemetry) return;
    telemetryDispatched = true;
    request.onTelemetry({
      model: activeModelUsed,
      resolvedMode,
      status,
      inputTokens: hasUsageMetadata ? totalInputTokens : null,
      outputTokens: hasUsageMetadata ? totalOutputTokens : null,
      cachedTokens: hasUsageMetadata ? totalCachedTokens : null,
      thinkingTokens: hasUsageMetadata ? totalThinkingTokens : null,
      usageAvailable: hasUsageMetadata,
      errorCategory,
      errorMessage,
    });
  };

  try {
    for (let i = 0; i < attempts.length; i++) {
      const attempt = attempts[i];
      if (request.signal?.aborted) {
        dispatchTelemetry('cancelled', 'client_aborted', 'Request cancelled before model call.');
        return;
      }

      if (attempt.backoffMs > 0) {
        await sleepWithSignal(attempt.backoffMs, request.signal);
        if (request.signal?.aborted) {
          dispatchTelemetry('cancelled', 'client_aborted', 'Request cancelled during retry backoff.');
          return;
        }
      }

      activeModelUsed = attempt.model;
      let emittedAnyOutput = false;
      const conversationContents: Content[] = [...baseContents];
      let attemptTools = attempt.includeFunctions
        ? tools
        : tools.filter((t) => !('functionDeclarations' in t));
      if (attempt.disableBuiltInSearch) {
        attemptTools = attemptTools.filter(
          (t) => !('googleSearch' in t) && !('urlContext' in t),
        );
      }
      const attemptToolConfig =
        attempt.disableBuiltInSearch &&
        toolConfig &&
        'includeServerSideToolInvocations' in toolConfig
          ? undefined
          : toolConfig;
      const attemptSystemInstruction = attempt.disableBuiltInSearch
        ? `${systemInstruction}\n\nFallback Live Tool Search Mode: Built-in Google Search is temporarily rate-limited on this API key. Whenever the user asks about live exchange rates, weather, package versions, current facts, or cited sources, actively call search_web_sources and/or fetch_webpage before answering. Only state verified facts from tool outputs or established knowledge, and plainly note any unverified live gap.`
        : systemInstruction;
      const effectiveThinkingLevel = clampThinkingLevelForModel(attempt.model, thinkingLevel);

      try {
        // Up to 4 sequential function-calling turns per user message
        for (let toolRound = 0; toolRound < 4; toolRound++) {
          if (request.signal?.aborted) {
            dispatchTelemetry('cancelled', 'client_aborted', 'Stream aborted by client.');
            return;
          }

          const stream = await ai.models.generateContentStream({
            model: attempt.model,
            contents: conversationContents,
            config: {
              ...(request.signal ? { abortSignal: request.signal } : {}),
              systemInstruction: attemptSystemInstruction,
              ...(attempt.useThinking ? { thinkingConfig: { thinkingLevel: effectiveThinkingLevel } } : {}),
              ...(attemptTools.length > 0 ? { tools: attemptTools } : {}),
              ...(attemptToolConfig && attemptTools.length > 0 ? { toolConfig: attemptToolConfig } : {}),
            },
          });

          const roundModelParts: Part[] = [];
          const roundFunctionCalls: Array<{ id?: string; name: string; args?: Record<string, unknown> }> = [];
          let roundUsage: {
            promptTokenCount?: number;
            candidatesTokenCount?: number;
            cachedContentTokenCount?: number;
            thoughtsTokenCount?: number;
          } | null = null;

          for await (const chunk of stream) {
            const meta = (
              chunk as {
                usageMetadata?: {
                  promptTokenCount?: number;
                  candidatesTokenCount?: number;
                  cachedContentTokenCount?: number;
                  thoughtsTokenCount?: number;
                };
              }
            ).usageMetadata;
            if (meta) {
              roundUsage = meta;
            }

            if (request.signal?.aborted) break;

            const newCitations = extractCitationsFromChunk(chunk, seenUrls);
            if (newCitations.length > 0) {
              allCitations.push(...newCitations);
              emit({ type: 'citations', citations: allCitations.slice(0, 12) });
            }

            const newPlaces = extractPlacesFromChunk(chunk, seenPlaceUrls);
            if (newPlaces.length > 0) {
              allPlaces.push(...newPlaces);
              emit({ type: 'places', places: allPlaces.slice(0, 10) });
            }

            const candidateParts = chunk.candidates?.[0]?.content?.parts ?? [];
            for (const part of candidateParts) {
              roundModelParts.push(part);

              const pAny = part as {
                executableCode?: { language?: string; code?: string };
                codeExecutionResult?: { outcome?: string; output?: string };
                functionCall?: { id?: string; name?: string; args?: Record<string, unknown> };
              };

              if (pAny.executableCode?.code) {
                emittedAnyOutput = true;
                activeCodeBlock = {
                  language: pAny.executableCode.language || 'PYTHON',
                  code: pAny.executableCode.code,
                };
                emit({ type: 'stage', stage: 'Executing verified Python code' });
                emit({ type: 'code_exec', codeExec: activeCodeBlock });
              }

              if (pAny.codeExecutionResult) {
                emittedAnyOutput = true;
                const updated: CodeExecutionBlock = {
                  language: activeCodeBlock?.language || 'PYTHON',
                  code: activeCodeBlock?.code || '',
                  outcome: pAny.codeExecutionResult.outcome || 'OUTCOME_OK',
                  output: pAny.codeExecutionResult.output || '',
                };
                activeCodeBlock = updated;
                emit({ type: 'code_exec', codeExec: updated });
              }

              if (pAny.functionCall?.name) {
                roundFunctionCalls.push({
                  id: pAny.functionCall.id,
                  name: pAny.functionCall.name,
                  args: pAny.functionCall.args,
                });
              }
            }

            const piece = chunk.text ?? '';
            if (!piece) continue;

            if (briefResolved) {
              emittedAnyOutput = true;
              emitVisibleAnswerChunk(piece);
              continue;
            }

            rawBuffer += piece;

            if (!rawBuffer.includes(OPEN_TAG)) {
              const trimmedLead = rawBuffer.trimStart();
              if (
                trimmedLead.length >= OPEN_TAG.length &&
                !OPEN_TAG.startsWith(trimmedLead.slice(0, OPEN_TAG.length))
              ) {
                briefResolved = true;
                emittedAnyOutput = true;
                emitVisibleAnswerChunk(rawBuffer);
                rawBuffer = '';
              }
              continue;
            }

            const closeIndex = rawBuffer.indexOf(CLOSE_TAG);
            if (closeIndex !== -1) {
              const openIndex = rawBuffer.indexOf(OPEN_TAG);
              const briefText = rawBuffer.slice(openIndex + OPEN_TAG.length, closeIndex).trim();
              const remainder = rawBuffer.slice(closeIndex + CLOSE_TAG.length).replace(/^\s+/, '');
              briefResolved = true;
              rawBuffer = '';
              if (briefText) {
                emittedAnyOutput = true;
                emit({ type: 'brief', text: briefText.slice(0, 2000) });
              }
              if (remainder) {
                emittedAnyOutput = true;
                emitVisibleAnswerChunk(remainder);
              }
            }
          }

          if (roundUsage) {
            hasUsageMetadata = true;
            totalInputTokens += roundUsage.promptTokenCount ?? 0;
            totalOutputTokens += roundUsage.candidatesTokenCount ?? 0;
            totalCachedTokens += roundUsage.cachedContentTokenCount ?? 0;
            totalThinkingTokens += roundUsage.thoughtsTokenCount ?? 0;
          }

          if (roundFunctionCalls.length === 0 || toolRound === 3) {
            break;
          }

          // Preserve full model turn parts (including thoughtSignature / server-side tool invocations)
          conversationContents.push({
            role: 'model',
            parts: roundModelParts,
          });

          const responseParts: Part[] = [];
          for (const call of roundFunctionCalls) {
            emit({ type: 'stage', stage: `Running tool: ${call.name}` });
            const outcome = await executeClavionToolCallAsync(call.name, call.args, request.memories);
            emit({
              type: 'tool_call',
              toolCall: { name: call.name, summary: outcome.summary },
            });
            if (outcome.citations && outcome.citations.length > 0) {
              let addedCitation = false;
              for (const cite of outcome.citations) {
                const cleanUrl = cite.url.trim().slice(0, 500);
                if (!cleanUrl || seenUrls.has(cleanUrl)) continue;
                seenUrls.add(cleanUrl);
                allCitations.push({
                  title: cite.title.trim().slice(0, 200) || cleanUrl,
                  url: cleanUrl,
                });
                addedCitation = true;
              }
              if (addedCitation) {
                emit({ type: 'citations', citations: allCitations.slice(0, 12) });
              }
            }
            responseParts.push({
              functionResponse: {
                id: call.id,
                name: call.name,
                response: outcome.payload,
              },
            });
          }

          conversationContents.push({
            role: 'user',
            parts: responseParts,
          });
        }

        completedStream = true;
        break;
      } catch (err) {
        lastError = err;
        const rawErrMsg = (err instanceof Error ? err.message : String(err)).toUpperCase();
        const isModelCapabilityRetryable =
          rawErrMsg.includes('NOT_FOUND') ||
          rawErrMsg.includes('GOOGLE_SEARCH') ||
          rawErrMsg.includes('THINKING LEVEL IS NOT SUPPORTED');
        const canRetryOrFallback =
          !emittedAnyOutput &&
          !request.signal?.aborted &&
          i < attempts.length - 1 &&
          (isTransientGeminiError(err) || isModelCapabilityRetryable);
        if (!canRetryOrFallback) {
          throw err;
        }
        rawBuffer = '';
        nextBuffer = '';
        insideNextTag = false;
        briefResolved = !includeBrief;
      }
    }

    if (!completedStream && lastError) {
      throw lastError;
    }

    if (request.signal?.aborted) {
      dispatchTelemetry('cancelled', 'client_aborted', 'Stream aborted by client.');
      return;
    }

    if (!briefResolved && rawBuffer) {
      const cleaned = rawBuffer.replace(OPEN_TAG, '').replace(CLOSE_TAG, '').trimStart();
      if (cleaned) {
        emitVisibleAnswerChunk(cleaned);
      }
    }

    // Flush trailing follow-up & memory buffers cleanly with zero extra Gemini calls
    let extractedFollowUps: string[] = [];
    let extractedMemory: MemorySuggestion | undefined;
    if (nextBuffer) {
      const parsedMeta = extractStreamMetadataTags(nextBuffer);
      if (parsedMeta.visibleText) {
        fullAnswer += parsedMeta.visibleText;
        emit({ type: 'token', text: parsedMeta.visibleText });
      }
      extractedFollowUps = parsedMeta.followUps;
      extractedMemory = parsedMeta.memoryCandidate;
      nextBuffer = '';
    }

    if (isCreatorInquiryPrompt(request.prompt) && !fullAnswer.includes(CLAVION_CREATOR_IMAGE_PATH)) {
      const hasCreatorName = /ratul\s*sorker|রাতুল\s*সরকার/i.test(fullAnswer);
      const creatorAppend = hasCreatorName
        ? `\n\n![${CLAVION_CREATOR_NAME}](${CLAVION_CREATOR_IMAGE_PATH})`
        : `\n\nআমার নির্মাতা হলেন বাংলাদেশি প্রোগ্রামার **${CLAVION_CREATOR_NAME}**।\n\n![${CLAVION_CREATOR_NAME}](${CLAVION_CREATOR_IMAGE_PATH})`;
      fullAnswer += creatorAppend;
      emit({ type: 'token', text: creatorAppend });
    }

    if (extractedFollowUps.length > 0 && !request.signal?.aborted) {
      emit({ type: 'followups', followUps: extractedFollowUps });
    }

    if (request.memoryEnabled && extractedMemory && !request.signal?.aborted) {
      const isDuplicate = request.memories.some(
        (m) => m.content.trim().toLowerCase() === extractedMemory!.content.trim().toLowerCase(),
      );
      if (!isDuplicate) {
        emit({ type: 'memory_suggestion', memorySuggestion: extractedMemory });
      }
    }

    if (!request.signal?.aborted) {
      dispatchTelemetry('success');
      emit({
        type: 'done',
        intent: detectedIntent,
        resolvedMode,
        citations: allCitations.slice(0, 12),
        places: allPlaces.slice(0, 10),
      });
    } else {
      dispatchTelemetry('cancelled', 'client_aborted', 'Stream cancelled before completion.');
    }
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const isAbort =
      Boolean(request.signal?.aborted) ||
      rawMsg.includes('AbortError') ||
      rawMsg.includes('Client disconnected');
    if (isAbort) {
      dispatchTelemetry('cancelled', 'client_aborted', rawMsg);
      return;
    }
    const category = rawMsg.includes('RESOURCE_EXHAUSTED') || rawMsg.includes('429')
      ? 'gemini_rate_limit'
      : rawMsg.includes('PERMISSION_DENIED') || rawMsg.includes('403')
        ? 'gemini_auth_error'
        : rawMsg.includes('UNAVAILABLE') || rawMsg.includes('503')
          ? 'gemini_unavailable'
          : 'gemini_error';
    dispatchTelemetry('failed', category, rawMsg.slice(0, 400));
    throw err;
  }
}

export async function generateConversationTitle(prompt: string, reply: string): Promise<string> {
  const cleanPrompt = prompt.replace(/\s+/g, ' ').trim();
  if (cleanPrompt.length <= 48) {
    return cleanPrompt || 'New Conversation';
  }

  const ai = getAiClient();
  const { signal, cleanup } = combineAbortSignals(undefined, 8000);
  try {
    const response = await generateContentWithModelFallback(
      CLAVION_FALLBACK_MODELS.liteChain,
      (model) =>
        ai.models.generateContent({
          model,
          contents: `Generate a concise 3 to 6 word title for this conversation. Return only the plain title text without quotes or punctuation.\n\nUser: ${cleanPrompt.slice(0, 400)}\nAssistant: ${reply.slice(0, 400)}`,
          config: {
            abortSignal: signal,
          },
        }),
    );
    const title = (response.text ?? '').replace(/^["']|["']$/g, '').trim();
    if (title.length >= 2) {
      return title.slice(0, 100);
    }
  } catch {
    // Fallback below
  } finally {
    cleanup();
  }
  return cleanPrompt.slice(0, 56) || 'New Conversation';
}
