import type { ClavionEngineId } from '../types/clavion';

export type ModelHealthStatus = 'healthy' | 'recovering' | 'degraded';

export interface EngineCatalogItem {
  id: ClavionEngineId;
  group: 'recommended' | 'advanced' | 'fast' | 'open';
  label: string;
  shortLabel: string;
  badge: string;
  description: string;
  capabilities: string[];
  supportsThinking?: boolean;
  supportsWebSearch?: boolean;
  supportsFunctionCalling?: boolean;
  health?: ModelHealthStatus;
}

export const CLAVION_ENGINE_CATALOG: EngineCatalogItem[] = [
  {
    id: 'auto',
    group: 'recommended',
    label: 'Clavion Auto',
    shortLabel: 'Auto',
    badge: 'Recommended',
    description: 'Automatically matches speed, web search, and reasoning depth per prompt',
    capabilities: ['Adaptive', 'Tools', 'Vision'],
    supportsThinking: true,
    supportsWebSearch: true,
    supportsFunctionCalling: true,
    health: 'healthy',
  },
  {
    id: 'gemini-helium',
    group: 'advanced',
    label: 'Gemini Helium',
    shortLabel: 'Helium',
    badge: 'Gemini 4 Flash',
    description: 'Flagship fast engine with deep thinking, live web search, and code tools',
    capabilities: ['Thinking', 'Web search', 'Code', 'Vision'],
    supportsThinking: true,
    supportsWebSearch: true,
    supportsFunctionCalling: true,
    health: 'healthy',
  },
  {
    id: 'gemini-4-hydrogen',
    group: 'advanced',
    label: 'Gemini 4 Hydrogen',
    shortLabel: 'Hydrogen',
    badge: 'Preview',
    description: 'Experimental deep reasoning engine with automatic graceful fallback',
    capabilities: ['Deep think', 'Web search', 'Code'],
    supportsThinking: true,
    supportsWebSearch: true,
    supportsFunctionCalling: true,
    health: 'healthy',
  },
  {
    id: 'gemini-3.1-flash-lite',
    group: 'fast',
    label: 'Gemini 3.1 Flash-Lite',
    shortLabel: '3.1 Flash-Lite',
    badge: 'Balanced',
    description: 'Fast everyday responses with structured reasoning and code support',
    capabilities: ['Fast', 'Code', 'Vision'],
    supportsThinking: true,
    supportsWebSearch: false,
    supportsFunctionCalling: true,
    health: 'healthy',
  },
  {
    id: 'gemini-3.5-flash-lite',
    group: 'fast',
    label: 'Gemini 3.5 Flash-Lite',
    shortLabel: '3.5 Lite',
    badge: 'Instant',
    description: 'Lowest-latency engine for crisp summaries, drafts, and translations',
    capabilities: ['Fastest', 'Summaries'],
    supportsThinking: false,
    supportsWebSearch: false,
    supportsFunctionCalling: false,
    health: 'healthy',
  },
  {
    id: 'gemma-4-26b-a4b-it',
    group: 'open',
    label: 'Gemma 4 26B',
    shortLabel: 'Gemma 26B',
    badge: 'Open model',
    description: 'Open-weights reasoning model tailored for coding and structured ideas',
    capabilities: ['Open weights', 'Coding'],
    supportsThinking: false,
    supportsWebSearch: false,
    supportsFunctionCalling: false,
    health: 'healthy',
  },
];

export function getEngineCatalogItem(
  id: ClavionEngineId,
  catalog: readonly EngineCatalogItem[] = CLAVION_ENGINE_CATALOG,
): EngineCatalogItem {
  return catalog.find((item) => item.id === id) || catalog[0] || CLAVION_ENGINE_CATALOG[0];
}

let cachedModels: EngineCatalogItem[] | null = null;
let cachedAtMs = 0;
let inflightModels: Promise<EngineCatalogItem[]> | null = null;
const MODELS_CACHE_TTL_MS = 30_000;

export async function fetchLiveModels(options?: { force?: boolean }): Promise<EngineCatalogItem[]> {
  if (!options?.force && cachedModels && Date.now() - cachedAtMs < MODELS_CACHE_TTL_MS) {
    return cachedModels;
  }
  if (!options?.force && inflightModels) {
    return inflightModels;
  }

  inflightModels = fetch('/api/models')
    .then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { models?: unknown };
      if (!Array.isArray(data?.models) || data.models.length === 0) {
        return CLAVION_ENGINE_CATALOG;
      }
      const allowedGroups = new Set(['recommended', 'advanced', 'fast', 'open']);
      const valid = data.models
        .filter((item): item is EngineCatalogItem => {
          if (!item || typeof item !== 'object') return false;
          const obj = item as Partial<EngineCatalogItem>;
          return (
            typeof obj.id === 'string' &&
            typeof obj.label === 'string' &&
            typeof obj.shortLabel === 'string' &&
            typeof obj.badge === 'string' &&
            typeof obj.description === 'string' &&
            Array.isArray(obj.capabilities) &&
            typeof obj.group === 'string' &&
            allowedGroups.has(obj.group)
          );
        });
      if (valid.length === 0) return CLAVION_ENGINE_CATALOG;
      cachedModels = valid;
      cachedAtMs = Date.now();
      return valid;
    })
    .catch(() => cachedModels || CLAVION_ENGINE_CATALOG)
    .finally(() => {
      inflightModels = null;
    });

  return inflightModels;
}
