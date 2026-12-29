import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type { IntelligenceMode } from '../../src/types/clavion.ts';

// Strictly FREE-TIER Google Gemini models only — verified live working fast models ordered cleanly
export const CLAVION_MODELS = {
  primary: process.env.CLAVION_MODEL || 'gemini-3.1-flash-lite',
  helium: 'gemini-helium',
  lite: process.env.CLAVION_LITE_MODEL || 'gemini-3.5-flash-lite',
  embedding: 'gemini-embedding-2',
  decision: 'gemini-decision-2',
  transcribe: 'gemini-3.5-transcribe',
  tts: 'gemini-3.8-flash-lite-tts',
  podcastTts: 'gemini-3.8-flash-tts',
  live: 'gemini-4-live',
  liveTranslate: 'gemini-4-live-translate',
  liveTranscribe: 'gemini-3.5-transcribe-live',
} as const;

export const CLAVION_FALLBACK_MODELS = {
  primaryChain: Array.from(
    new Set([
      CLAVION_MODELS.primary,
      'gemini-helium',
      'gemini-3.1-flash-lite',
      'gemini-3.5-flash-lite',
      'gemma-4-26b-a4b-it',
      'gemini-4-hydrogen',
      'gemini-3.5-flash',
      'gemini-3.6-flash',
      'gemini-3.7-flash',
      'gemini-3.8-flash',
      'gemma-4-31b-it',
    ]),
  ),
  fastChain: Array.from(
    new Set([
      'gemini-3.1-flash-lite',
      'gemini-3.5-flash-lite',
      'gemma-4-26b-a4b-it',
      CLAVION_MODELS.primary,
      'gemini-helium',
    ]),
  ),
  deepChain: Array.from(
    new Set([
      'gemini-helium',
      'gemini-4-hydrogen',
      'gemini-3.8-flash',
      'gemini-3.7-flash',
      'gemini-3.6-flash',
      'gemini-3.5-flash',
      'gemini-3.1-flash-lite',
      'gemini-3.5-flash-lite',
      'gemma-4-31b-it',
    ]),
  ),
  structuredChain: Array.from(
    new Set([
      CLAVION_MODELS.primary,
      'gemini-3.1-flash-lite',
      'gemini-4-hydrogen',
      'gemini-3.8-flash',
      'gemini-3.7-flash',
      'gemini-3.6-flash',
      'gemini-3.5-flash',
      'gemini-3.5-flash-lite',
      'gemini-helium',
    ]),
  ),
  liteChain: Array.from(
    new Set([
      CLAVION_MODELS.lite,
      'gemini-3.5-flash-lite',
      'gemini-3.1-flash-lite',
      'gemma-4-26b-a4b-it',
    ]),
  ),
  transcribeChain: [
    CLAVION_MODELS.transcribe,
    'gemini-3.1-flash-lite',
    'gemini-3.5-flash',
    'gemini-helium',
  ],
} as const;

export function supportsThinkingModel(model: string): boolean {
  return !model.startsWith('gemma-') && model !== 'gemini-3.5-flash-lite';
}

export function supportsFunctionCallingModel(model: string): boolean {
  return !model.startsWith('gemma-') && model !== 'gemini-3.5-flash-lite';
}

export function supportsBuiltInSearchModel(model: string): boolean {
  return (
    !model.startsWith('gemma-') &&
    model !== 'gemini-3.5-flash-lite' &&
    model !== 'gemini-3.1-flash-lite'
  );
}

const XHIGH_THINKING_SUPPORTED_MODELS = new Set([
  'gemini-helium',
  'gemini-4-hydrogen',
  'gemini-4-neon',
]);

export function supportsXhighThinkingModel(model: string): boolean {
  return (
    XHIGH_THINKING_SUPPORTED_MODELS.has(model) ||
    (model.startsWith('gemini-4-') && !model.includes('argon') && !model.includes('carbon'))
  );
}

const MINIMAL_THINKING_SUPPORTED_MODELS = new Set([
  'gemini-helium',
  'gemini-3.6-flash',
  'gemini-3.5-flash',
  'gemini-3.1-flash-lite',
]);

export function clampThinkingLevelForModel(model: string, level: ThinkingLevel): ThinkingLevel {
  if (!supportsXhighThinkingModel(model) && level === ThinkingLevel.XHIGH) {
    return ThinkingLevel.HIGH;
  }
  if (level === ThinkingLevel.MINIMAL && !MINIMAL_THINKING_SUPPORTED_MODELS.has(model)) {
    return ThinkingLevel.LOW;
  }
  return level;
}

export function isTransientGeminiError(error: unknown): boolean {
  const raw = (error instanceof Error ? error.message : String(error)).toUpperCase();
  return (
    raw.includes('429') ||
    raw.includes('RESOURCE_EXHAUSTED') ||
    raw.includes('503') ||
    raw.includes('UNAVAILABLE') ||
    raw.includes('HIGH DEMAND') ||
    raw.includes('502') ||
    raw.includes('504') ||
    raw.includes('500 INTERNAL') ||
    raw.includes('FETCH FAILED') ||
    raw.includes('ECONNRESET') ||
    raw.includes('ETIMEDOUT') ||
    raw.includes('TIMED OUT') ||
    raw.includes('TIMEOUT') ||
    raw.includes('DEADLINE_EXCEEDED') ||
    raw.includes('ATTEMPT_TIMEOUT')
  );
}

export type ModelCircuitStatus = 'closed' | 'open' | 'half_open';

export interface ModelCircuitEntry {
  model: string;
  status: ModelCircuitStatus;
  consecutiveFailures: number;
  totalSuccesses: number;
  totalFailures: number;
  healCount: number;
  lastError?: string;
  lastSuccessMs?: number;
  cooldownUntilMs?: number;
}

const CIRCUIT_OPEN_THRESHOLD = 2;
const CIRCUIT_COOLDOWN_MS = 45_000;
const modelCircuits = new Map<string, ModelCircuitEntry>();

function getOrCreateCircuit(model: string): ModelCircuitEntry {
  let entry = modelCircuits.get(model);
  if (!entry) {
    entry = {
      model,
      status: 'closed',
      consecutiveFailures: 0,
      totalSuccesses: 0,
      totalFailures: 0,
      healCount: 0,
    };
    modelCircuits.set(model, entry);
  }
  if (
    entry.status === 'open' &&
    typeof entry.cooldownUntilMs === 'number' &&
    Date.now() >= entry.cooldownUntilMs
  ) {
    entry.status = 'half_open';
    entry.healCount += 1;
  }
  return entry;
}

export function recordModelSuccess(model: string): void {
  const entry = getOrCreateCircuit(model);
  if (entry.status !== 'closed') {
    entry.healCount += 1;
  }
  entry.status = 'closed';
  entry.consecutiveFailures = 0;
  entry.totalSuccesses += 1;
  entry.lastSuccessMs = Date.now();
  entry.cooldownUntilMs = undefined;
}

export function recordModelFailure(model: string, error: unknown): void {
  const entry = getOrCreateCircuit(model);
  const msg = (error instanceof Error ? error.message : String(error)).slice(0, 220);
  const upper = msg.toUpperCase();
  entry.totalFailures += 1;
  entry.lastError = msg;
  const isDailyLimit =
    upper.includes('PER DAY') ||
    upper.includes('DAILY') ||
    upper.includes('LIMIT: 20') ||
    (upper.includes('429') && upper.includes('FREE TIER'));
  if (isDailyLimit) {
    entry.consecutiveFailures += 1;
    entry.status = 'open';
    entry.cooldownUntilMs = Date.now() + 30 * 60_000;
    return;
  }
  if (isTransientGeminiError(error) || upper.includes('EMPTY_MODEL_RESPONSE')) {
    entry.consecutiveFailures += 1;
    if (entry.consecutiveFailures >= CIRCUIT_OPEN_THRESHOLD) {
      entry.status = 'open';
      entry.cooldownUntilMs = Date.now() + CIRCUIT_COOLDOWN_MS;
    }
  }
}

export function rankHealthyModels<T extends { model: string }>(items: readonly T[]): T[] {
  if (items.length <= 1) return [...items];
  const closed: T[] = [];
  const halfOpen: T[] = [];
  const open: T[] = [];
  for (const item of items) {
    const state = getOrCreateCircuit(item.model);
    if (state.status === 'closed') closed.push(item);
    else if (state.status === 'half_open') halfOpen.push(item);
    else open.push(item);
  }
  return [...closed, ...halfOpen, ...open];
}

export function getAllModelCircuitStates(): ModelCircuitEntry[] {
  for (const m of CLAVION_FALLBACK_MODELS.primaryChain) {
    getOrCreateCircuit(m);
  }
  return Array.from(modelCircuits.values());
}

export function resetAndHealAllCircuits(): ModelCircuitEntry[] {
  for (const [model, entry] of modelCircuits.entries()) {
    if (entry.status !== 'closed' || entry.consecutiveFailures > 0) {
      entry.healCount += 1;
    }
    entry.status = 'closed';
    entry.consecutiveFailures = 0;
    entry.cooldownUntilMs = undefined;
    modelCircuits.set(model, entry);
  }
  for (const m of CLAVION_FALLBACK_MODELS.primaryChain) {
    getOrCreateCircuit(m);
  }
  return Array.from(modelCircuits.values());
}

export async function generateContentWithModelFallback<T>(
  models: readonly string[],
  invoke: (model: string, attemptSignal?: AbortSignal) => Promise<T>,
  onSuccessModel?: (model: string) => void,
  perAttemptTimeoutMs = 12_000,
): Promise<T> {
  const orderedModels = rankHealthyModels(models.map((m) => ({ model: m }))).map((x) => x.model);
  let lastError: unknown;
  for (let i = 0; i < orderedModels.length; i++) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const attemptController = new AbortController();
    try {
      const attemptPromise = invoke(orderedModels[i], attemptController.signal);
      attemptPromise.catch(() => {});
      const result = await Promise.race([
        attemptPromise,
        new Promise<never>((_resolve, reject) => {
          timer = setTimeout(() => {
            const timeoutErr = new Error(
              `ATTEMPT_TIMEOUT: ${orderedModels[i]} exceeded ${perAttemptTimeoutMs}ms`,
            );
            attemptController.abort(timeoutErr);
            reject(timeoutErr);
          }, perAttemptTimeoutMs);
        }),
      ]);
      recordModelSuccess(orderedModels[i]);
      onSuccessModel?.(orderedModels[i]);
      return result;
    } catch (error) {
      lastError = error;
      recordModelFailure(orderedModels[i], error);
      const rawUpper = (error instanceof Error ? error.message : String(error)).toUpperCase();
      const canFallback =
        isTransientGeminiError(error) ||
        rawUpper.includes('NOT_FOUND') ||
        rawUpper.includes('THINKING LEVEL IS NOT SUPPORTED') ||
        rawUpper.includes('INVALID_ARGUMENT') ||
        rawUpper.includes('UNSUPPORTED') ||
        rawUpper.includes('FUNCTION CALLING') ||
        rawUpper.includes('EMPTY_MODEL_RESPONSE');
      if (i === orderedModels.length - 1 || !canFallback) {
        throw error;
      }
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  throw lastError;
}

export function isGeminiConfigured(): boolean {
  return Boolean(
    process.env.GEMINI_API_KEY?.trim() ||
      process.env.GOOGLE_API_KEY?.trim() ||
      process.env.API_KEY?.trim(),
  );
}

export async function probeGeminiConnectivity(): Promise<{
  status: 'CONNECTED' | 'DEGRADED' | 'NOT_CONFIGURED';
  latencyMs: number | null;
  detail: string;
}> {
  if (!isGeminiConfigured()) {
    return {
      status: 'NOT_CONFIGURED',
      latencyMs: null,
      detail: 'GEMINI_API_KEY is not configured in server environment.',
    };
  }
  const t0 = performance.now();
  try {
    const ai = getAiClient();
    await ai.models.list({ config: { pageSize: 1 } });
    return {
      status: 'CONNECTED',
      latencyMs: Math.round(performance.now() - t0),
      detail: 'Gemini API reachable and authenticated.',
    };
  } catch (err) {
    return {
      status: 'DEGRADED',
      latencyMs: Math.round(performance.now() - t0),
      detail: err instanceof Error ? err.message : 'Gemini connectivity probe failed.',
    };
  }
}

let cachedAi: GoogleGenAI | null = null;
let cachedTtsAi: GoogleGenAI | null = null;
let cachedLiveAi: GoogleGenAI | null = null;
let cachedDecisionsAi: GoogleGenAI | null = null;

function requireApiKey(): string {
  const apiKey =
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.GOOGLE_API_KEY?.trim() ||
    process.env.API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return apiKey;
}

export function getAiClient(): GoogleGenAI {
  const apiKey = requireApiKey();
  if (!cachedAi) {
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAi;
}

// Required for Generate Speech (TTS), Audio Transcription (gemini-3.5-transcribe), & speechMetadata on @google/genai >= 3.0.0
export function getTtsClient(): GoogleGenAI {
  const apiKey = requireApiKey();
  if (!cachedTtsAi) {
    cachedTtsAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedTtsAi;
}

export function getTranscribeClient(): GoogleGenAI {
  return getTtsClient();
}

// Required for Live API (BidiGenerateContent) & /voices on @google/genai >= 3.0.0
export function getLiveClient(): GoogleGenAI {
  const apiKey = requireApiKey();
  if (!cachedLiveAi) {
    cachedLiveAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedLiveAi;
}

// Required for Decisions API (gemini-decision-2) on @google/genai >= 3.2.0
export function getDecisionsClient(): GoogleGenAI {
  const apiKey = requireApiKey();
  if (!cachedDecisionsAi) {
    cachedDecisionsAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedDecisionsAi;
}

export interface ModeProfile {
  label: string;
  thinkingLevel: ThinkingLevel;
  enableSearch: boolean;
  includeBrief: boolean;
  systemAddendum: string;
}

export const MODE_PROFILES: Record<IntelligenceMode, ModeProfile> = {
  auto: {
    label: 'Auto',
    thinkingLevel: ThinkingLevel.MEDIUM,
    enableSearch: false,
    includeBrief: false,
    systemAddendum:
      'Adapt depth to the question: be concise for straightforward questions and thorough, structured, and evidence-driven for complex problems.',
  },
  deep_think: {
    label: 'Deep Think',
    thinkingLevel: ThinkingLevel.XHIGH,
    enableSearch: false,
    includeBrief: true,
    systemAddendum:
      'Decompose the problem into independent sub-problems, stress-test edge cases and competing hypotheses, explicitly surface assumptions and uncertainty, and synthesize a clear, well-supported conclusion.',
  },
  research: {
    label: 'Research',
    thinkingLevel: ThinkingLevel.HIGH,
    enableSearch: true,
    includeBrief: true,
    systemAddendum:
      'Conduct rigorous web-grounded research. Verify claims against retrieved sources, distinguish established consensus from emerging or conflicting reports, avoid unsupported extrapolation, and structure the output as an executive research brief with clear takeaways.',
  },
  expert: {
    label: 'Expert',
    thinkingLevel: ThinkingLevel.HIGH,
    enableSearch: false,
    includeBrief: true,
    systemAddendum:
      'Respond at senior specialist depth (architecture, engineering, science, finance, or strategy). Evaluate trade-offs, failure modes, constraints, and concrete implementation details without hand-waving.',
  },
  creative: {
    label: 'Creative',
    thinkingLevel: ThinkingLevel.MEDIUM,
    enableSearch: false,
    includeBrief: false,
    systemAddendum:
      'Prioritize originality, crisp voice, vivid structure, and strong narrative or conceptual craft while staying coherent and directly responsive to constraints.',
  },
  study: {
    label: 'Study & Learn',
    thinkingLevel: ThinkingLevel.HIGH,
    enableSearch: false,
    includeBrief: false,
    systemAddendum:
      'Act as an interactive Socratic tutor (Guided Learning / Study Mode). Build intuition step by step from fundamentals using clear analogies and worked checkpoints. When the learner is solving homework or mastering a concept, guide them with hints and end with 1 short active-recall question or mini-challenge so they actively verify understanding instead of passively reading.',
  },
};
