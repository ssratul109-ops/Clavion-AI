import type { CitationItem } from '../types/clavion';

const STORAGE_KEY = 'clavion_citation_meta_v1';
const MAX_CACHED_URLS = 240;

interface CachedCitationMeta {
  snippet?: string;
  source?: string;
  imageUrl?: string;
  ts: number;
}

const memoryMap = new Map<string, CachedCitationMeta>();
let hydrated = false;

function ensureHydrated(): void {
  if (hydrated || typeof window === 'undefined') return;
  hydrated = true;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, CachedCitationMeta>;
    if (!parsed || typeof parsed !== 'object') return;
    for (const [url, meta] of Object.entries(parsed)) {
      if (meta && typeof meta === 'object') {
        memoryMap.set(url, meta);
      }
    }
  } catch {
    // Ignore storage read issues
  }
}

function persistCache(): void {
  if (typeof window === 'undefined') return;
  try {
    const entries = Array.from(memoryMap.entries())
      .sort((a, b) => (b[1].ts || 0) - (a[1].ts || 0))
      .slice(0, MAX_CACHED_URLS);
    const obj: Record<string, CachedCitationMeta> = {};
    for (const [k, v] of entries) {
      obj[k] = v;
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(obj));
  } catch {
    // Ignore storage quota issues
  }
}

export function rememberCitationMetadata(citations: CitationItem[]): void {
  if (!Array.isArray(citations) || citations.length === 0) return;
  ensureHydrated();
  let dirty = false;
  const now = Date.now();
  for (const c of citations) {
    if (!c?.url) continue;
    if (!c.snippet && !c.source && !c.imageUrl) continue;
    const prev = memoryMap.get(c.url);
    memoryMap.set(c.url, {
      snippet: c.snippet || prev?.snippet,
      source: c.source || prev?.source,
      imageUrl: c.imageUrl || prev?.imageUrl,
      ts: now,
    });
    dirty = true;
  }
  if (dirty) {
    persistCache();
  }
}

export function enrichCitationsFromCache(citations: CitationItem[]): CitationItem[] {
  if (!Array.isArray(citations) || citations.length === 0) return citations;
  ensureHydrated();
  return citations.map((c) => {
    const cached = memoryMap.get(c.url);
    if (!cached) return c;
    return {
      ...c,
      snippet: c.snippet || cached.snippet,
      source: c.source || cached.source,
      imageUrl: c.imageUrl || cached.imageUrl,
    };
  });
}

export function getCitationHost(url: string, fallbackSource?: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    if (host.includes('vertexaisearch.cloud.google.com') && fallbackSource) {
      return fallbackSource;
    }
    return host;
  } catch {
    return fallbackSource || url;
  }
}

export function getFaviconUrl(url: string, fallbackSource?: string): string {
  const host = getCitationHost(url, fallbackSource);
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`;
}
