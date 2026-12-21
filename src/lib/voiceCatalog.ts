import type { VoiceCatalogItem } from '../types/clavion';

interface VoiceCatalogResponse {
  voices: VoiceCatalogItem[];
  languages: string[];
}

let cachedCatalog: VoiceCatalogResponse | null = null;
let inflightCatalog: Promise<VoiceCatalogResponse | null> | null = null;

/**
 * Fetches and caches the voice catalog for the current browser session so
 * opening Settings, Live Studio, or Workbench does not re-download ~720 KB.
 */
export async function fetchVoiceCatalogCached(): Promise<VoiceCatalogResponse | null> {
  if (cachedCatalog && cachedCatalog.voices.length > 0) {
    return cachedCatalog;
  }
  if (inflightCatalog) {
    return inflightCatalog;
  }
  inflightCatalog = fetch('/api/audio/voices')
    .then(async (res) => {
      if (!res.ok) return null;
      const data = (await res.json().catch(() => null)) as {
        voices?: VoiceCatalogItem[];
        languages?: string[];
      } | null;
      if (!data?.voices || data.voices.length === 0) return null;
      const resolved: VoiceCatalogResponse = {
        voices: data.voices,
        languages: data.languages && data.languages.length > 0 ? data.languages : ['en-US'],
      };
      cachedCatalog = resolved;
      return resolved;
    })
    .catch(() => null)
    .finally(() => {
      inflightCatalog = null;
    });
  return inflightCatalog;
}
