import { Behavior, Type, type FunctionDeclaration } from '@google/genai';
import type { MemoryCategory } from '../../src/types/clavion.ts';

export interface ToolMemoryItem {
  content: string;
  category: MemoryCategory;
}

export function isSafePublicHttpUrl(rawUrl: string): { ok: true; url: URL } | { ok: false; error: string } {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { ok: false, error: 'Only http:// and https:// URLs are supported.' };
    }
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (
      !host ||
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === '::1' ||
      host === '0.0.0.0' ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      /^fc00:|^fd00:|^fe80:/i.test(host)
    ) {
      return { ok: false, error: 'Private, loopback, and link-local hosts are blocked.' };
    }
    return { ok: true, url: parsed };
  } catch {
    return { ok: false, error: 'Invalid URL format.' };
  }
}

export async function fetchWebpageContent(rawUrl: string): Promise<{
  ok: boolean;
  summary: string;
  payload: Record<string, unknown>;
}> {
  const initialCheck = isSafePublicHttpUrl(rawUrl);
  if (!initialCheck.ok) {
    return { ok: false, summary: `Blocked URL: ${initialCheck.error}`, payload: { error: initialCheck.error } };
  }

  let currentUrl = initialCheck.url;
  try {
    let res: Response | null = null;
    for (let hop = 0; hop < 4; hop++) {
      res = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(6000),
        headers: {
          'User-Agent': 'ClavionAI-WebReader/1.0',
          Accept: 'text/html,application/json,text/plain;q=0.9,*/*;q=0.5',
        },
      });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        if (!loc) break;
        const nextResolved = new URL(loc, currentUrl).toString();
        const hopCheck = isSafePublicHttpUrl(nextResolved);
        if (!hopCheck.ok) {
          return {
            ok: false,
            summary: `Blocked unsafe redirect: ${hopCheck.error}`,
            payload: { url: currentUrl.toString(), error: hopCheck.error },
          };
        }
        currentUrl = hopCheck.url;
        continue;
      }
      break;
    }

    if (!res) {
      return { ok: false, summary: 'No HTTP response received', payload: { error: 'No response' } };
    }

    const contentType = res.headers.get('content-type') || 'text/plain';
    if (!res.ok) {
      return {
        ok: false,
        summary: `HTTP ${res.status} from ${currentUrl.hostname}`,
        payload: { url: currentUrl.toString(), status: res.status, error: `HTTP ${res.status}` },
      };
    }

    let rawBody = '';
    if (res.body) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8', { fatal: false });
      let receivedBytes = 0;
      const MAX_BYTES = 260_000;
      while (receivedBytes < MAX_BYTES) {
        const { done, value } = await reader.read();
        if (done || !value) break;
        receivedBytes += value.byteLength;
        rawBody += decoder.decode(value, { stream: true });
      }
      rawBody += decoder.decode();
      await reader.cancel().catch(() => undefined);
    } else {
      rawBody = (await res.text()).slice(0, 260_000);
    }
    rawBody = rawBody.slice(0, 220_000);

    const titleMatch = rawBody.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch?.[1]?.replace(/\s+/g, ' ').trim().slice(0, 180) || currentUrl.hostname;
    const pubDateMatch =
      rawBody.match(/property=["']article:published_time["'][^>]*content=["']([^"']{4,60})["']/i) ||
      rawBody.match(/name=["'](?:publish-?date|date|dc\.date)["'][^>]*content=["']([^"']{4,60})["']/i);
    const publishedTime = pubDateMatch?.[1]?.trim() || undefined;

    const stripTags = (html: string) =>
      html
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
        .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
        .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
        .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
        .replace(/<aside[\s\S]*?<\/aside>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&#x27;/gi, "'")
        .replace(/&mdash;|&ndash;/gi, '-')
        .replace(/\s+/g, ' ')
        .trim();

    let cleanText = '';
    if (contentType.includes('html')) {
      const articleMatch = rawBody.match(/<article[^>]*>([\s\S]*?)<\/article>/i);
      const mainMatch = rawBody.match(/<main[^>]*>([\s\S]*?)<\/main>/i);
      const primaryHtml = articleMatch?.[1] || mainMatch?.[1];
      const primaryText = primaryHtml ? stripTags(primaryHtml) : '';
      cleanText = primaryText.length >= 280 ? primaryText : stripTags(rawBody);
    } else {
      cleanText = rawBody.replace(/\s+/g, ' ').trim();
    }

    const excerpt = cleanText.slice(0, 9500);
    return {
      ok: true,
      summary: `Fetched ${currentUrl.hostname} (${excerpt.length} chars)`,
      payload: {
        url: currentUrl.toString(),
        status: res.status,
        title,
        ...(publishedTime ? { publishedTime } : {}),
        contentType,
        text: excerpt,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to fetch webpage.';
    return { ok: false, summary: `Fetch failed: ${msg}`, payload: { url: currentUrl.toString(), error: msg } };
  }
}

async function searchWikimediaImagesFallback(
  query: string,
  limit: number,
): Promise<
  Array<{
    title: string;
    imageUrl: string;
    thumbnailUrl: string;
    sourcePage: string;
    creator: string;
    license: string;
    dimensions?: string;
  }>
> {
  const endpoint = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
    `${query} filetype:bitmap`,
  )}&gsrnamespace=6&gsrlimit=${limit}&prop=imageinfo&iiprop=url|extmetadata|dimensions&iiurlwidth=1200&format=json&origin=*`;
  const res = await fetch(endpoint, {
    signal: AbortSignal.timeout(5500),
    headers: { 'User-Agent': 'ClavionAI-ImageSearch/1.0' },
  });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    query?: {
      pages?: Record<
        string,
        {
          title?: string;
          imageinfo?: Array<{
            thumburl?: string;
            url?: string;
            descriptionurl?: string;
            width?: number;
            height?: number;
            extmetadata?: {
              Artist?: { value?: string };
              LicenseShortName?: { value?: string };
            };
          }>;
        }
      >;
    };
  };
  const pages = Object.values(data.query?.pages || {});
  const items: Array<{
    title: string;
    imageUrl: string;
    thumbnailUrl: string;
    sourcePage: string;
    creator: string;
    license: string;
    dimensions?: string;
  }> = [];

  for (const page of pages) {
    const info = page.imageinfo?.[0];
    const url = info?.thumburl || info?.url;
    if (!url || !url.startsWith('https://')) continue;
    const rawArtist = (info?.extmetadata?.Artist?.value || 'Wikimedia contributor')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const license = info?.extmetadata?.LicenseShortName?.value || 'CC';
    items.push({
      title: (page.title || query).replace(/^File:/i, '').slice(0, 120),
      imageUrl: url,
      thumbnailUrl: url,
      sourcePage: info?.descriptionurl || url,
      creator: rawArtist.slice(0, 80) || 'Wikimedia contributor',
      license: license.slice(0, 40),
      dimensions: info?.width && info?.height ? `${info.width}x${info.height}` : undefined,
    });
    if (items.length >= limit) break;
  }
  return items;
}

export async function searchStockImages(
  rawQuery: string,
  count = 4,
): Promise<{
  ok: boolean;
  summary: string;
  payload: Record<string, unknown>;
  citations: Array<{ title: string; url: string; snippet?: string; source?: string; imageUrl?: string }>;
}> {
  const cleanedTokens = rawQuery
    .trim()
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
    .split(/\s+/)
    .filter(
      (w) =>
        w.length >= 2 &&
        !/^(show|give|find|send|get|make|create|draw|generate|research|investigate|tell|explain|describe|about|overview|what|who|where|when|why|how|are|was|were|me|please|the|for|with|and|from|real|actual|hd|4k|high|quality|photo|photos|photograph|photographs|picture|pictures|pic|pics|image|images|stock|wallpaper|ekta|ektu|dao|dekhao|chobi|ছবি|ফটো|দাও|দেখাও|আসল|গবেষণা|সম্পর্কে)$/i.test(
          w,
        ),
    );
  const query = (cleanedTokens.length > 0 ? cleanedTokens.join(' ') : rawQuery.trim()).slice(0, 160);
  if (!query) {
    return { ok: false, summary: 'Empty image query', payload: { error: 'Query required.' }, citations: [] };
  }
  const limit = Math.min(6, Math.max(1, count));
  try {
    let items: Array<{
      title: string;
      imageUrl: string;
      thumbnailUrl: string;
      sourcePage: string;
      creator: string;
      license: string;
      dimensions?: string;
    }> = [];
    let sourceName = 'openverse.org';

    try {
      const endpoint = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}&page_size=${limit}`;
      const res = await fetch(endpoint, {
        signal: AbortSignal.timeout(5000),
        headers: { 'User-Agent': 'ClavionAI-ImageSearch/1.0' },
      });
      if (res.ok) {
        const data = (await res.json()) as {
          results?: Array<{
            title?: string;
            url?: string;
            thumbnail?: string;
            foreign_landing_url?: string;
            creator?: string;
            license?: string;
            width?: number;
            height?: number;
          }>;
        };
        items = (data.results || [])
          .filter((r) => typeof r.url === 'string' && r.url.startsWith('https://'))
          .slice(0, limit)
          .map((r) => ({
            title: (r.title || query).slice(0, 120),
            imageUrl: r.url!,
            thumbnailUrl: r.thumbnail || r.url!,
            sourcePage: r.foreign_landing_url || r.url!,
            creator: r.creator || 'Openverse contributor',
            license: r.license || 'CC',
            dimensions: r.width && r.height ? `${r.width}x${r.height}` : undefined,
          }));
      }
    } catch {
      // Fall through to Wikimedia Commons fallback
    }

    if (items.length === 0) {
      sourceName = 'commons.wikimedia.org';
      items = await searchWikimediaImagesFallback(query, limit);
    }

    if (items.length === 0 && query.split(/\s+/).length > 2) {
      const shorterQuery = query.split(/\s+/).slice(0, 2).join(' ');
      items = await searchWikimediaImagesFallback(shorterQuery, limit);
    }

    if (items.length === 0) {
      return { ok: false, summary: `No free stock images found for "${query}"`, payload: { query, images: [] }, citations: [] };
    }
    return {
      ok: true,
      summary: `Found ${items.length} free CC-licensed photos for "${query}"`,
      payload: { query, images: items },
      citations: items.map((item) => ({
        title: `${item.title} (${item.license})`,
        url: item.sourcePage,
        snippet: `${sourceName} ${item.license.toUpperCase()} image by ${item.creator}${item.dimensions ? ` (${item.dimensions})` : ''}.`,
        source: sourceName,
        imageUrl: item.imageUrl,
      })),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Stock image search failed.';
    return { ok: false, summary: `Image search failed: ${msg}`, payload: { query, error: msg }, citations: [] };
  }
}

export async function searchWebSources(
  rawQuery: string,
  locationHint?: string,
): Promise<{
  ok: boolean;
  summary: string;
  payload: Record<string, unknown>;
  citations: Array<{ title: string; url: string; snippet?: string; source?: string; imageUrl?: string }>;
}> {
  const query = rawQuery.trim().slice(0, 300);
  if (!query) {
    return { ok: false, summary: 'Empty search query', payload: { error: 'Query is required.' }, citations: [] };
  }

  const lower = query.toLowerCase();
  const hasBengali = /[\u0980-\u09FF]/.test(query);
  const results: Array<{ title: string; url: string; snippet: string; source: string }> = [];
  const liveData: Record<string, unknown> = {};
  const seenUrls = new Set<string>();
  const citations: Array<{ title: string; url: string; snippet?: string; source?: string; imageUrl?: string }> = [];

  const pushCite = (title: string, url: string, snippet?: string, source?: string, imageUrl?: string) => {
    if (!url) return;
    const cleanUrl = url.slice(0, 500);
    if (seenUrls.has(cleanUrl)) {
      const existing = citations.find((c) => c.url === cleanUrl);
      if (existing) {
        if (snippet && (!existing.snippet || snippet.length > existing.snippet.length)) {
          existing.snippet = snippet.slice(0, 320);
        }
        if (imageUrl && !existing.imageUrl) {
          existing.imageUrl = imageUrl;
        }
      }
      return;
    }
    seenUrls.add(cleanUrl);
    citations.push({
      title: title.slice(0, 200),
      url: cleanUrl,
      ...(snippet ? { snippet: snippet.slice(0, 320) } : {}),
      ...(source ? { source: source.slice(0, 80) } : {}),
      ...(imageUrl ? { imageUrl: imageUrl.slice(0, 500) } : {}),
    });
  };

  const tasks: Array<Promise<void>> = [];

  // 1) Live Currency Exchange Rate lookup (free Open ER-API)
  if (
    /\b(usd|bdt|eur|gbp|inr|taka|dollar|euro|pound|rupee|exchange rate|fx|currency|rate)\b/i.test(lower) ||
    /(ডলার|টাকা|রেট|মুদ্রা|ইউরো|পাউন্ড|রুপি)/.test(query)
  ) {
    tasks.push(
      (async () => {
        const res = await fetch('https://open.er-api.com/v6/latest/USD', {
          signal: AbortSignal.timeout(4000),
          headers: { 'User-Agent': 'ClavionAI-WebReader/1.0' },
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          result?: string;
          time_last_update_utc?: string;
          rates?: Record<string, number>;
        };
        if (data.result === 'success' && data.rates) {
          liveData.exchangeRatesBaseUsd = {
            updatedUtc: data.time_last_update_utc,
            BDT: data.rates.BDT,
            EUR: data.rates.EUR,
            GBP: data.rates.GBP,
            INR: data.rates.INR,
            SAR: data.rates.SAR,
            AED: data.rates.AED,
          };
          const url = 'https://www.exchangerate-api.com/docs/free';
          pushCite('ExchangeRate-API Live USD Rates', url);
          results.push({
            title: 'Live Foreign Exchange Rates (Base: 1 USD)',
            url,
            snippet: `1 USD = ${data.rates.BDT} BDT | EUR ${data.rates.EUR} | GBP ${data.rates.GBP} | INR ${data.rates.INR} (Updated: ${data.time_last_update_utc || 'latest'})`,
            source: 'open.er-api.com',
          });
        }
      })().catch(() => undefined),
    );
  }

  // 2) Live Weather & Forecast lookup (free Open-Meteo Geocoding + Forecast)
  if (
    /\b(weather|forecast|temperature|rain|humidity|wind|abohawa|tapmatra)\b/i.test(lower) ||
    /(আবহাওয়া|আবহাওয়া|তাপমাত্রা|বৃষ্টি)/.test(query)
  ) {
    tasks.push(
      (async () => {
        const cityMatch = query.match(/\b(?:in|at|for)\s+([a-zA-Z\s]{2,32})/i);
        const cityGuess =
          locationHint?.trim() ||
          (/dhaka|ঢাকা/i.test(query)
            ? 'Dhaka'
            : /chittagong|chattogram|চট্টগ্রাম/i.test(query)
              ? 'Chittagong'
              : /sylhet|সিলেট/i.test(query)
                ? 'Sylhet'
                : /london/i.test(query)
                  ? 'London'
                  : /new york/i.test(query)
                    ? 'New York'
                    : cityMatch?.[1]?.trim() || 'Dhaka');
        const geoRes = await fetch(
          `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityGuess)}&count=1`,
          { signal: AbortSignal.timeout(4000), headers: { 'User-Agent': 'ClavionAI-WebReader/1.0' } },
        );
        if (!geoRes.ok) return;
        const geo = (await geoRes.json()) as {
          results?: Array<{ name: string; country?: string; latitude: number; longitude: number; timezone?: string }>;
        };
        const place = geo.results?.[0];
        if (!place) return;
        const wxRes = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=3&timezone=auto`,
          { signal: AbortSignal.timeout(4000), headers: { 'User-Agent': 'ClavionAI-WebReader/1.0' } },
        );
        if (!wxRes.ok) return;
        const wx = (await wxRes.json()) as {
          current?: Record<string, unknown>;
          daily?: Record<string, unknown>;
        };
        liveData.weather = { city: place.name, country: place.country, current: wx.current, daily: wx.daily };
        const url = `https://open-meteo.com/en/docs`;
        pushCite(`Open-Meteo Live Weather (${place.name})`, url);
        results.push({
          title: `Live Weather for ${place.name}${place.country ? `, ${place.country}` : ''}`,
          url,
          snippet: `Current: ${JSON.stringify(wx.current || {})} | 3-Day: ${JSON.stringify(wx.daily || {})}`,
          source: 'open-meteo.com',
        });
      })().catch(() => undefined),
    );
  }

  // 3) Live npm package registry check for software release queries
  const npmCandidates = ['typescript', 'react', 'next', 'vite', 'three', 'tailwindcss', 'express', 'chart.js'];
  const matchedPkgs = npmCandidates.filter((pkg) => new RegExp(`\\b${pkg.replace('.', '\\.')}\\b`, 'i').test(lower)).slice(0, 2);
  if (matchedPkgs.length > 0 && /\b(version|release|released|latest|feature|changelog|update|new)\b/i.test(lower)) {
    for (const pkg of matchedPkgs) {
      tasks.push(
        (async () => {
          const res = await fetch(`https://registry.npmjs.org/${encodeURIComponent(pkg)}/latest`, {
            signal: AbortSignal.timeout(4000),
            headers: { 'User-Agent': 'ClavionAI-WebReader/1.0' },
          });
          if (!res.ok) return;
          const info = (await res.json()) as { name?: string; version?: string; description?: string; homepage?: string };
          if (info.version) {
            const url = info.homepage || `https://www.npmjs.com/package/${pkg}`;
            liveData[`npm_${pkg}`] = { name: info.name, latestVersion: info.version, description: info.description };
            pushCite(`${pkg} v${info.version} (npm registry)`, url);
            results.push({
              title: `${pkg} Latest Release: v${info.version}`,
              url,
              snippet: `${info.name || pkg} latest stable version on npm is ${info.version}. ${info.description || ''}`,
              source: 'registry.npmjs.org',
            });
          }
        })().catch(() => undefined),
      );
    }
  }

  // 4) Wikipedia Live Search (English + Bengali) + full intro extract on top hit
  const wikiHosts = hasBengali ? ['bn.wikipedia.org', 'en.wikipedia.org'] : ['en.wikipedia.org'];
  for (const host of wikiHosts) {
    tasks.push(
      (async () => {
        const res = await fetch(
          `https://${host}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=3&utf8=1&format=json`,
          { signal: AbortSignal.timeout(4500), headers: { 'User-Agent': 'ClavionAI-WebReader/1.0' } },
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          query?: { search?: Array<{ title: string; snippet: string }> };
        };
        const rawHits = data.query?.search ?? [];
        const qTokens = lower
          .replace(/[^a-z0-9\u0980-\u09FF\s]/g, ' ')
          .split(/\s+/)
          .filter((w) => w.length >= 3 && !/^(what|where|when|which|who|how|the|and|for|with|from|into|are|was|were|is|latest|official|sources|cite|reply|short|sentence)$/.test(w));
        const relevantHits =
          qTokens.length > 0
            ? rawHits.filter((item) => {
                const titleLower = item.title.toLowerCase();
                return qTokens.some((tok) => titleLower.includes(tok));
              })
            : rawHits;
        const hits = (relevantHits.length > 0 ? relevantHits : rawHits.slice(0, 1)).slice(0, 3);
        for (const item of hits) {
          const cleanSnippet = item.snippet.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
          const pageUrl = `https://${host}/wiki/${encodeURIComponent(item.title.replace(/ /g, '_'))}`;
          pushCite(`${item.title} — Wikipedia`, pageUrl, cleanSnippet, host);
          results.push({
            title: item.title,
            url: pageUrl,
            snippet: cleanSnippet,
            source: host,
          });
        }
        if (hits[0]?.title) {
          try {
            const extRes = await fetch(
              `https://${host}/w/api.php?action=query&prop=extracts|pageimages&exintro=1&explaintext=1&exchars=1400&pithumbsize=640&titles=${encodeURIComponent(hits[0].title)}&format=json`,
              { signal: AbortSignal.timeout(3500), headers: { 'User-Agent': 'ClavionAI-WebReader/1.0' } },
            );
            if (extRes.ok) {
              const extJson = (await extRes.json()) as {
                query?: { pages?: Record<string, { title?: string; extract?: string; thumbnail?: { source?: string } }> };
              };
              const pageObj = extJson.query?.pages ? Object.values(extJson.query.pages)[0] : undefined;
              const topUrl = `https://${host}/wiki/${encodeURIComponent((pageObj?.title || hits[0].title).replace(/ /g, '_'))}`;
              const thumbUrl =
                pageObj?.thumbnail?.source && pageObj.thumbnail.source.startsWith('https://')
                  ? pageObj.thumbnail.source
                  : undefined;
              if (pageObj?.extract && pageObj.extract.trim().length > 80) {
                const cleanExt = pageObj.extract.trim();
                pushCite(`${pageObj.title || hits[0].title} — Wikipedia`, topUrl, cleanExt.slice(0, 320), host, thumbUrl);
                results.unshift({
                  title: `${pageObj.title || hits[0].title} (Full Summary)`,
                  url: topUrl,
                  snippet: cleanExt.slice(0, 1400),
                  source: host,
                });
              } else if (thumbUrl) {
                pushCite(`${pageObj?.title || hits[0].title} — Wikipedia`, topUrl, undefined, host, thumbUrl);
              }
            }
          } catch {
            // Keep search snippets
          }
        }
      })().catch(() => undefined),
    );
  }

  // 5) DuckDuckGo Instant Answer API
  tasks.push(
    (async () => {
      const res = await fetch(
        `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`,
        { signal: AbortSignal.timeout(4000), headers: { 'User-Agent': 'ClavionAI-WebReader/1.0' } },
      );
      if (!res.ok) return;
      const ddg = (await res.json()) as {
        Heading?: string;
        AbstractText?: string;
        AbstractURL?: string;
        RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
      };
      if (ddg.AbstractText && ddg.AbstractURL) {
        const cleanAbs = ddg.AbstractText.slice(0, 700);
        pushCite(ddg.Heading || 'DuckDuckGo Reference', ddg.AbstractURL, cleanAbs, 'duckduckgo.com');
        results.push({
          title: ddg.Heading || query,
          url: ddg.AbstractURL,
          snippet: cleanAbs,
          source: 'duckduckgo.com',
        });
      }
      for (const rel of (ddg.RelatedTopics ?? []).slice(0, 2)) {
        if (rel.Text && rel.FirstURL) {
          pushCite(rel.Text.slice(0, 80), rel.FirstURL, rel.Text.slice(0, 320), 'duckduckgo.com');
          results.push({
            title: rel.Text.slice(0, 80),
            url: rel.FirstURL,
            snippet: rel.Text.slice(0, 350),
            source: 'duckduckgo.com',
          });
        }
      }
    })().catch(() => undefined),
  );

  // 6) Verified Quotations (Wikiquote) when quote/sayings are requested
  if (/\b(quote|quotes|said|saying|proverb|ukti|bani)\b/i.test(lower) || /(উক্তি|বাণী|বলেছেন)/.test(query)) {
    tasks.push(
      (async () => {
        const res = await fetch(
          `https://en.wikiquote.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=3&utf8=1&format=json`,
          { signal: AbortSignal.timeout(4000), headers: { 'User-Agent': 'ClavionAI-WebReader/1.0' } },
        );
        if (!res.ok) return;
        const data = (await res.json()) as { query?: { search?: Array<{ title: string; snippet: string }> } };
        for (const item of data.query?.search ?? []) {
          const url = `https://en.wikiquote.org/wiki/${encodeURIComponent(item.title.replace(/ /g, '_'))}`;
          pushCite(`${item.title} — Wikiquote`, url);
          results.push({
            title: `${item.title} (Wikiquote)`,
            url,
            snippet: item.snippet.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(),
            source: 'en.wikiquote.org',
          });
        }
      })().catch(() => undefined),
    );
  }

  // 7) Verified Peer-Reviewed Research (Crossref) for policy, history, economics, science, or academic queries
  if (
    /\b(study|research|paper|journal|evidence|policy|geopolitics|economics|treaty|philosophy|history|politics|theology|climate|medical|clinical)\b/i.test(
      lower,
    ) ||
    /(গবেষণা|ইতিহাস|রাজনীতি|অর্থনীতি|দর্শন|প্রবন্ধ)/.test(query)
  ) {
    tasks.push(
      (async () => {
        const res = await fetch(
          `https://api.crossref.org/works?query=${encodeURIComponent(query)}&rows=2&select=DOI,title,author,published-print,URL`,
          { signal: AbortSignal.timeout(4500), headers: { 'User-Agent': 'ClavionAI-WebReader/1.0' } },
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          message?: {
            items?: Array<{
              DOI?: string;
              URL?: string;
              title?: string[];
              author?: Array<{ given?: string; family?: string }>;
              'published-print'?: { 'date-parts'?: number[][] };
            }>;
          };
        };
        for (const item of data.message?.items ?? []) {
          const title = item.title?.[0];
          const url = item.URL || (item.DOI ? `https://doi.org/${item.DOI}` : '');
          if (!title || !url) continue;
          const authors = (item.author ?? [])
            .slice(0, 2)
            .map((a) => `${a.given || ''} ${a.family || ''}`.trim())
            .filter(Boolean)
            .join(', ');
          const year = item['published-print']?.['date-parts']?.[0]?.[0];
          const snippetText = `Academic source${authors ? ` by ${authors}` : ''}${year ? ` (${year})` : ''} — DOI: ${item.DOI || url}`;
          pushCite(`${title.slice(0, 120)} (Crossref)`, url, snippetText, 'api.crossref.org');
          results.push({
            title,
            url,
            snippet: snippetText,
            source: 'api.crossref.org',
          });
        }
      })().catch(() => undefined),
    );
  }

  // 8) Verified Spiritual / Scriptural Open APIs (AlQuran Cloud & Bhagavad Gita)
  if (/\b(quran|surah|ayah|ayat|hadith)\b/i.test(lower) || /(কুরআন|কোরআন|সূরা|আয়াত|আয়াত)/.test(query)) {
    tasks.push(
      (async () => {
        const refMatch = query.match(/\b(\d{1,3}):(\d{1,3})\b/);
        if (refMatch) {
          const res = await fetch(
            `https://api.alquran.cloud/v1/ayah/${refMatch[1]}:${refMatch[2]}/en.asad`,
            { signal: AbortSignal.timeout(4000), headers: { 'User-Agent': 'ClavionAI-WebReader/1.0' } },
          );
          if (res.ok) {
            const json = (await res.json()) as {
              data?: { text?: string; surah?: { englishName?: string; number?: number }; numberInSurah?: number };
            };
            if (json.data?.text) {
              const citeUrl = `https://quran.com/${refMatch[1]}/${refMatch[2]}`;
              pushCite(`Quran ${refMatch[1]}:${refMatch[2]} (${json.data.surah?.englishName || 'Surah'})`, citeUrl);
              results.push({
                title: `Quran ${refMatch[1]}:${refMatch[2]} — ${json.data.surah?.englishName || ''}`,
                url: citeUrl,
                snippet: json.data.text,
                source: 'api.alquran.cloud',
              });
            }
          }
        } else {
          const cleanKeyword = query.replace(/quran|surah|ayah|কুরআন|কোরআন|সূরা|আয়াত/gi, '').trim() || 'mercy';
          const res = await fetch(
            `https://api.alquran.cloud/v1/search/${encodeURIComponent(cleanKeyword.slice(0, 60))}/all/en.asad`,
            { signal: AbortSignal.timeout(4500), headers: { 'User-Agent': 'ClavionAI-WebReader/1.0' } },
          );
          if (res.ok) {
            const json = (await res.json()) as {
              data?: { matches?: Array<{ text?: string; surah?: { englishName?: string; number?: number }; numberInSurah?: number }> };
            };
            for (const m of (json.data?.matches ?? []).slice(0, 2)) {
              if (!m.text || !m.surah?.number || !m.numberInSurah) continue;
              const citeUrl = `https://quran.com/${m.surah.number}/${m.numberInSurah}`;
              pushCite(`Quran ${m.surah.number}:${m.numberInSurah}`, citeUrl);
              results.push({
                title: `Quran ${m.surah.number}:${m.numberInSurah} (${m.surah.englishName || ''})`,
                url: citeUrl,
                snippet: m.text.slice(0, 500),
                source: 'api.alquran.cloud',
              });
            }
          }
        }
      })().catch(() => undefined),
    );
  }

  if (/\b(gita|bhagavad|slok|shloka)\b/i.test(lower) || /(গীতা|ভগবদ্গীতা|শ্লোক)/.test(query)) {
    tasks.push(
      (async () => {
        const gMatch = query.match(/\b(\d{1,2})[:.](\d{1,2})\b/);
        const ch = gMatch ? Number(gMatch[1]) : 2;
        const vr = gMatch ? Number(gMatch[2]) : 47;
        const res = await fetch(`https://vedicscriptures.github.io/slok/${ch}/${vr}`, {
          signal: AbortSignal.timeout(4000),
          headers: { 'User-Agent': 'ClavionAI-WebReader/1.0' },
        });
        if (res.ok) {
          const slok = (await res.json()) as {
            slok?: string;
            siva?: { et?: string };
            purohit?: { et?: string };
          };
          const trans = slok.siva?.et || slok.purohit?.et || slok.slok;
          if (trans) {
            const url = `https://vedicscriptures.github.io/slok/${ch}/${vr}`;
            pushCite(`Bhagavad Gita ${ch}.${vr}`, url);
            results.push({
              title: `Bhagavad Gita ${ch}:${vr}`,
              url,
              snippet: trans.slice(0, 600),
              source: 'vedicscriptures.github.io',
            });
          }
        }
      })().catch(() => undefined),
    );
  }

  await Promise.allSettled(tasks);

  return {
    ok: results.length > 0 || Object.keys(liveData).length > 0,
    summary: `Retrieved ${results.length} live web source(s)`,
    payload: {
      query,
      fetchedAtUtc: new Date().toISOString(),
      ...(Object.keys(liveData).length > 0 ? { liveData } : {}),
      results: results.slice(0, 10),
      citations: citations.slice(0, 10),
    },
    citations: citations.slice(0, 10),
  };
}

export async function searchFreeBooks(
  rawQuery: string,
  category?: string,
): Promise<{
  ok: boolean;
  summary: string;
  payload: Record<string, unknown>;
  citations: Array<{ title: string; url: string }>;
}> {
  const query = rawQuery.trim().slice(0, 240);
  if (!query) {
    return { ok: false, summary: 'Empty book query', payload: { error: 'Query is required.' }, citations: [] };
  }

  const hasBengali = /[\u0980-\u09FF]/.test(query);
  const effectiveQuery = category && category !== 'all' ? `${query} ${category}` : query;
  const queryTerms = effectiveQuery
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
  // Split multi-book/multi-topic queries cleanly so Lucene/OpenLibrary doesn't require all books inside one record
  const archiveQuery =
    queryTerms.length > 3
      ? `mediatype:texts AND ((${queryTerms[0]} AND ${queryTerms[1]}) OR (${queryTerms[2]} AND ${queryTerms[3] ?? queryTerms[2]}))`
      : `mediatype:texts AND (${effectiveQuery.replace(/[()]/g, ' ')})`;
  const catalogSubQueries =
    queryTerms.length > 3
      ? [queryTerms.slice(0, 2).join(' '), queryTerms.slice(2, 4).join(' ')]
      : [effectiveQuery];

  const books: Array<{
    title: string;
    author: string;
    year?: string | number;
    url: string;
    fullTextUrl?: string;
    summary: string;
    library: string;
  }> = [];
  const seenUrls = new Set<string>();
  const citations: Array<{ title: string; url: string }> = [];

  const pushCite = (title: string, url: string) => {
    if (!url || seenUrls.has(url)) return;
    seenUrls.add(url);
    citations.push({ title: title.slice(0, 200), url: url.slice(0, 500) });
  };

  const tasks: Array<Promise<void>> = [];

  // 1) Internet Archive (free published public books across politics, history, philosophy, theology & spirituality)
  tasks.push(
    (async () => {
      const url = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(archiveQuery)}&fl[]=identifier,title,creator,year,subject,description&rows=6&output=json${queryTerms.length <= 3 ? '&sort[]=downloads+desc' : ''}`;
      const res = await fetch(url, {
        signal: AbortSignal.timeout(5500),
        headers: { 'User-Agent': 'ClavionAI-BookLibrarian/1.0' },
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        response?: {
          docs?: Array<{
            identifier?: string;
            title?: string;
            creator?: string | string[];
            year?: string | number;
            subject?: string | string[];
            description?: string | string[];
          }>;
        };
      };
      for (const doc of data.response?.docs ?? []) {
        if (!doc.identifier || !doc.title) continue;
        const pageUrl = `https://archive.org/details/${encodeURIComponent(doc.identifier)}`;
        const creator = Array.isArray(doc.creator) ? doc.creator.join(', ') : doc.creator || 'Unknown author';
        const rawDesc = Array.isArray(doc.description) ? doc.description[0] : doc.description || '';
        const rawSubj = Array.isArray(doc.subject) ? doc.subject.slice(0, 5).join(', ') : doc.subject || '';
        const cleanDesc = String(rawDesc).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
        pushCite(`${doc.title} — Internet Archive`, pageUrl);
        books.push({
          title: doc.title,
          author: creator,
          year: doc.year,
          url: pageUrl,
          fullTextUrl: `https://archive.org/stream/${encodeURIComponent(doc.identifier)}/${encodeURIComponent(doc.identifier)}_djvu.txt`,
          summary: cleanDesc.slice(0, 500) || (rawSubj ? `Subjects: ${rawSubj}` : 'Publicly published text on Internet Archive.'),
          library: 'Internet Archive',
        });
      }
    })().catch(() => undefined),
  );

  // 2) Open Library Free Catalog Search
  for (const subQ of catalogSubQueries) {
    tasks.push(
      (async () => {
        const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(subQ)}&limit=3&fields=key,title,author_name,first_publish_year,subject,ia`;
        const res = await fetch(url, {
          signal: AbortSignal.timeout(6500),
          headers: { 'User-Agent': 'ClavionAI-BookLibrarian/1.0' },
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          docs?: Array<{
            key?: string;
            title?: string;
            author_name?: string[];
            first_publish_year?: number;
            subject?: string[];
            ia?: string[];
          }>;
        };
        for (const doc of data.docs ?? []) {
          if (!doc.title || !doc.key) continue;
          const pageUrl = `https://openlibrary.org${doc.key}`;
          const iaId = doc.ia?.[0];
          pushCite(`${doc.title} — Open Library`, pageUrl);
          books.push({
            title: doc.title,
            author: doc.author_name?.slice(0, 3).join(', ') || 'Unknown author',
            year: doc.first_publish_year,
            url: pageUrl,
            ...(iaId ? { fullTextUrl: `https://archive.org/details/${encodeURIComponent(iaId)}` } : {}),
            summary: doc.subject?.slice(0, 6).join(', ') || 'Cataloged on Open Library.',
            library: 'Open Library',
          });
        }
      })().catch(() => undefined),
    );
  }

  // 3) Wikisource (English + Bengali) full published historical, political & spiritual texts
  const wsHosts = hasBengali ? ['bn.wikisource.org', 'en.wikisource.org'] : ['en.wikisource.org'];
  for (const host of wsHosts) {
    for (const subQ of catalogSubQueries) {
      tasks.push(
        (async () => {
          const res = await fetch(
            `https://${host}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(subQ)}&srlimit=2&utf8=1&format=json`,
            { signal: AbortSignal.timeout(4500), headers: { 'User-Agent': 'ClavionAI-BookLibrarian/1.0' } },
          );
          if (!res.ok) return;
          const data = (await res.json()) as {
            query?: { search?: Array<{ title: string; snippet: string }> };
          };
          for (const item of data.query?.search ?? []) {
            const pageUrl = `https://${host}/wiki/${encodeURIComponent(item.title.replace(/ /g, '_'))}`;
            pushCite(`${item.title} — Wikisource`, pageUrl);
            books.push({
              title: item.title,
              author: 'Published Source Text',
              url: pageUrl,
              fullTextUrl: pageUrl,
              summary: item.snippet.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(),
              library: host,
            });
          }
        })().catch(() => undefined),
      );
    }
  }

  await Promise.allSettled(tasks);

  return {
    ok: books.length > 0,
    summary: `Found ${books.length} free published book/text source(s)`,
    payload: {
      query,
      category: category || 'all',
      fetchedAtUtc: new Date().toISOString(),
      books: books.slice(0, 10),
      note: 'Use fetch_webpage on any fullTextUrl or Wikisource URL above to read exact chapters/excerpts before quoting.',
    },
    citations: citations.slice(0, 10),
  };
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;|&#x27;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export async function inspectChannelOrBusiness(rawUrl: string): Promise<{
  ok: boolean;
  summary: string;
  payload: Record<string, unknown>;
  citations: Array<{ title: string; url: string }>;
}> {
  const urlCheck = isSafePublicHttpUrl(rawUrl);
  if (!urlCheck.ok) {
    return {
      ok: false,
      summary: `Blocked URL: ${urlCheck.error}`,
      payload: { error: urlCheck.error },
      citations: [],
    };
  }

  let currentUrl = urlCheck.url;
  const hostLower = currentUrl.hostname.toLowerCase();
  const isYouTube = /(^|\.)(youtube\.com|youtu\.be)$/.test(hostLower);
  const isFacebook = /(^|\.)(facebook\.com|fb\.com|m\.facebook\.com)$/.test(hostLower);
  const citations: Array<{ title: string; url: string }> = [];
  const seenUrls = new Set<string>();
  const pushCite = (title: string, url: string) => {
    if (!url || seenUrls.has(url)) return;
    seenUrls.add(url);
    citations.push({ title: title.slice(0, 200), url: url.slice(0, 500) });
  };

  try {
    let res: Response | null = null;
    for (let hop = 0; hop < 4; hop++) {
      res = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(7000),
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9,bn;q=0.8',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          ...(isYouTube ? { Cookie: 'CONSENT=YES+cb.20210328-17-p0.en+FX+678;' } : {}),
        },
      });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        if (!loc) break;
        const nextUrl = new URL(loc, currentUrl).toString();
        const hopCheck = isSafePublicHttpUrl(nextUrl);
        if (!hopCheck.ok) break;
        currentUrl = hopCheck.url;
        continue;
      }
      break;
    }

    const html = res ? (await res.text()).slice(0, isYouTube ? 1_800_000 : 900_000) : '';
    const httpStatus = res?.status ?? 0;

    if (isYouTube) {
      let channelId: string | undefined;
      const pathChannelMatch = currentUrl.pathname.match(/\/channel\/(UC[a-zA-Z0-9_-]{18,})/);
      if (pathChannelMatch) channelId = pathChannelMatch[1];

      if (!channelId) {
        const htmlCidMatch =
          html.match(/https:\/\/www\.youtube\.com\/feeds\/videos\.xml\?channel_id=(UC[a-zA-Z0-9_-]{18,})/) ||
          html.match(/"browseId"\s*:\s*"(UC[a-zA-Z0-9_-]{18,})"/) ||
          html.match(/"channelId"\s*:\s*"(UC[a-zA-Z0-9_-]{18,})"/) ||
          html.match(/"externalId"\s*:\s*"(UC[a-zA-Z0-9_-]{18,})"/) ||
          html.match(/channel_id=(UC[a-zA-Z0-9_-]{18,})/);
        if (htmlCidMatch) channelId = htmlCidMatch[1];
      }

      const ogTitleMatch = html.match(/property=["']og:title["'][^>]*content=["']([^"']+)["']/i);
      const titleTagMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      const metaDescMatch =
        html.match(/property=["']og:description["'][^>]*content=["']([^"']*)["']/i) ||
        html.match(/name=["']description["'][^>]*content=["']([^"']*)["']/i);
      const keywordsMatch = html.match(/name=["']keywords["'][^>]*content=["']([^"']*)["']/i);

      let oembedInfo: Record<string, unknown> | undefined;
      if (currentUrl.pathname.includes('/watch') || hostLower.includes('youtu.be')) {
        try {
          const oeRes = await fetch(
            `https://www.youtube.com/oembed?url=${encodeURIComponent(currentUrl.toString())}&format=json`,
            { signal: AbortSignal.timeout(4000) },
          );
          if (oeRes.ok) {
            const oe = (await oeRes.json()) as { title?: string; author_name?: string; author_url?: string };
            oembedInfo = oe;
            if (!channelId && oe.author_url) {
              let safeAuthorUrl: string | null = null;
              try {
                const authorParsed = new URL(oe.author_url);
                const authorHost = authorParsed.hostname.toLowerCase();
                if (
                  (authorParsed.protocol === 'https:' || authorParsed.protocol === 'http:') &&
                  (authorHost === 'www.youtube.com' ||
                    authorHost === 'youtube.com' ||
                    authorHost === 'm.youtube.com')
                ) {
                  safeAuthorUrl = authorParsed.toString();
                }
              } catch {
                safeAuthorUrl = null;
              }
              if (safeAuthorUrl) {
                const chHtmlRes = await fetch(safeAuthorUrl, {
                  signal: AbortSignal.timeout(5000),
                  redirect: 'manual',
                  headers: { 'User-Agent': 'Mozilla/5.0' },
                });
                if (chHtmlRes.ok) {
                  const chHtml = (await chHtmlRes.text()).slice(0, 600_000);
                  const m =
                    chHtml.match(/"externalId":"(UC[a-zA-Z0-9_-]{18,})"/) ||
                    chHtml.match(/"channelId":"(UC[a-zA-Z0-9_-]{18,})"/) ||
                    chHtml.match(/channel_id=(UC[a-zA-Z0-9_-]{18,})/);
                  if (m) channelId = m[1];
                }
              }
            }
          }
        } catch {
          // Ignore oEmbed failure
        }
      }

      const videos: Array<{
        title: string;
        videoId: string;
        url: string;
        publishedAt: string;
        views: number | null;
        descriptionExcerpt: string;
      }> = [];
      let feedChannelName: string | undefined;

      if (channelId) {
        const rssUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`;
        try {
          const rssRes = await fetch(rssUrl, { signal: AbortSignal.timeout(5000) });
          if (rssRes.ok) {
            const xml = await rssRes.text();
            const authorMatch = xml.match(/<author>\s*<name>([\s\S]*?)<\/name>/i);
            feedChannelName = authorMatch ? decodeXmlEntities(authorMatch[1]) : undefined;

            const entryRegex = /<entry>([\s\S]*?)<\/entry>/gi;
            let m: RegExpExecArray | null;
            while ((m = entryRegex.exec(xml)) !== null && videos.length < 15) {
              const block = m[1];
              const vid = block.match(/<yt:videoId>([^<]+)<\/yt:videoId>/i)?.[1]?.trim() || '';
              const titleRaw = block.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || '';
              const pub = block.match(/<published>([^<]+)<\/published>/i)?.[1]?.trim() || '';
              const viewsStr = block.match(/<media:statistics[^>]*views=["'](\d+)["']/i)?.[1];
              const descRaw = block.match(/<media:description>([\s\S]*?)<\/media:description>/i)?.[1] || '';
              const linkUrl = vid ? `https://www.youtube.com/watch?v=${vid}` : '';
              const cleanTitle = decodeXmlEntities(titleRaw);
              if (cleanTitle && linkUrl) {
                videos.push({
                  title: cleanTitle,
                  videoId: vid,
                  url: linkUrl,
                  publishedAt: pub,
                  views: viewsStr ? Number(viewsStr) : null,
                  descriptionExcerpt: decodeXmlEntities(descRaw).slice(0, 260),
                });
                pushCite(cleanTitle, linkUrl);
              }
            }
          }
        } catch {
          // Keep HTML extracted profile
        }
      }

      const channelTitle =
        feedChannelName ||
        (ogTitleMatch?.[1] ? decodeXmlEntities(ogTitleMatch[1]) : undefined) ||
        (oembedInfo?.author_name as string | undefined) ||
        (titleTagMatch?.[1] ? decodeXmlEntities(titleTagMatch[1]).replace(/\s*-\s*YouTube$/i, '') : undefined) ||
        currentUrl.pathname;

      pushCite(`${channelTitle} — YouTube`, currentUrl.toString());

      const validViews = videos.map((v) => v.views).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
      const sortedByViews = [...videos]
        .filter((v) => typeof v.views === 'number')
        .sort((a, b) => (b.views ?? 0) - (a.views ?? 0));
      const avgViews = validViews.length > 0 ? Math.round(validViews.reduce((s, x) => s + x, 0) / validViews.length) : null;
      const sortedNums = [...validViews].sort((a, b) => a - b);
      const medianViews =
        sortedNums.length > 0 ? sortedNums[Math.floor(sortedNums.length / 2)] : null;

      let avgUploadIntervalDays: number | null = null;
      if (videos.length >= 2) {
        const timestamps = videos
          .map((v) => Date.parse(v.publishedAt))
          .filter((ms) => Number.isFinite(ms))
          .sort((a, b) => b - a);
        if (timestamps.length >= 2) {
          const spanDays = (timestamps[0] - timestamps[timestamps.length - 1]) / (1000 * 60 * 60 * 24);
          avgUploadIntervalDays = Number((spanDays / (timestamps.length - 1)).toFixed(1));
        }
      }

      return {
        ok: Boolean(channelId || videos.length > 0 || oembedInfo || httpStatus === 200),
        summary: `Inspected YouTube ${channelTitle} (${videos.length} recent uploads retrieved)`,
        payload: {
          platform: 'youtube',
          url: currentUrl.toString(),
          httpStatus,
          channelId: channelId || null,
          channelTitle,
          description: metaDescMatch?.[1] ? decodeXmlEntities(metaDescMatch[1]).slice(0, 600) : '',
          keywords: keywordsMatch?.[1] ? decodeXmlEntities(keywordsMatch[1]).slice(0, 350) : '',
          ...(oembedInfo ? { videoOEmbed: oembedInfo } : {}),
          recentPerformanceObserved: {
            videosAnalyzed: videos.length,
            avgViewsRecentUploads: avgViews,
            medianViewsRecentUploads: medianViews,
            avgUploadIntervalDays,
            topPerformingRecent: sortedByViews.slice(0, 4).map((v) => ({
              title: v.title,
              views: v.views,
              publishedAt: v.publishedAt,
              url: v.url,
            })),
            lowestPerformingRecent: sortedByViews.slice(-3).map((v) => ({
              title: v.title,
              views: v.views,
              publishedAt: v.publishedAt,
              url: v.url,
            })),
          },
          recentVideos: videos.slice(0, 12),
          privateStudioMetricsNotPublic: [
            'Click-Through Rate (CTR)',
            'Average View Duration & Audience Retention Curve',
            'Traffic Sources, Search Terms & Revenue (RPM/CPM)',
          ],
        },
        citations: citations.slice(0, 10),
      };
    }

    // Facebook Page or Business / Product Website deep extraction
    const title = decodeXmlEntities(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || currentUrl.hostname);
    const ogTitle = decodeXmlEntities(html.match(/property=["']og:title["'][^>]*content=["']([^"']*)["']/i)?.[1] || '');
    const ogDesc = decodeXmlEntities(
      html.match(/property=["']og:description["'][^>]*content=["']([^"']*)["']/i)?.[1] ||
        html.match(/name=["']description["'][^>]*content=["']([^"']*)["']/i)?.[1] ||
        '',
    );
    const headings = Array.from(html.matchAll(/<h[12][^>]*>([\s\S]*?)<\/h[12]>/gi))
      .map((m) => decodeXmlEntities(m[1].replace(/<[^>]+>/g, '')))
      .filter((h) => h.length >= 3)
      .slice(0, 12);

    const jsonLdBlocks: unknown[] = [];
    for (const m of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
      try {
        jsonLdBlocks.push(JSON.parse(m[1]));
      } catch {
        // Ignore invalid JSON-LD
      }
      if (jsonLdBlocks.length >= 4) break;
    }

    const bodyExcerpt = decodeXmlEntities(
      html
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
        .replace(/<[^>]+>/g, ' '),
    ).slice(0, 4500);

    const loginWallDetected =
      isFacebook &&
      (httpStatus >= 400 ||
        /log in|login|sign up|create new account/i.test(title) ||
        bodyExcerpt.length < 220);

    let brandSearchFallback: Array<{ title: string; url: string; snippet: string }> = [];
    if (loginWallDetected || bodyExcerpt.length < 300) {
      const slugGuess = currentUrl.pathname
        .replace(/^\/+/, '')
        .split('/')[0]
        ?.replace(/[._-]+/g, ' ')
        .trim();
      const lookupName = ogTitle && !/facebook/i.test(ogTitle) ? ogTitle : slugGuess || currentUrl.hostname;
      if (lookupName) {
        const searchRes = await searchWebSources(lookupName);
        brandSearchFallback = ((searchRes.payload.results as Array<{ title: string; url: string; snippet: string }>) ?? []).slice(0, 4);
        for (const c of searchRes.citations) pushCite(c.title, c.url);
      }
    }

    pushCite(ogTitle || title, currentUrl.toString());

    return {
      ok: httpStatus > 0 && httpStatus < 500,
      summary: `Inspected ${isFacebook ? 'Facebook Page' : 'Business Website'}: ${ogTitle || title}`,
      payload: {
        platform: isFacebook ? 'facebook' : 'business_website',
        url: currentUrl.toString(),
        httpStatus,
        title: ogTitle || title,
        metaDescription: ogDesc,
        headings,
        structuredData: jsonLdBlocks,
        bodyExcerpt,
        accessLimitations: loginWallDetected
          ? 'Facebook blocked unauthenticated scraping (login wall / anti-bot). Only public metadata and cross-web brand search were retrieved; ask user for page insights, recent post captions, or niche context for private metrics.'
          : undefined,
        ...(brandSearchFallback.length > 0 ? { publicBrandReferences: brandSearchFallback } : {}),
      },
      citations: citations.slice(0, 10),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to inspect URL.';
    return {
      ok: false,
      summary: `Inspection failed: ${msg}`,
      payload: { url: rawUrl, error: msg },
      citations: [],
    };
  }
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

export function solveFinanceMath(params: {
  operation: string;
  principal?: number;
  annualRatePercent?: number;
  years?: number;
  compoundsPerYear?: number;
  monthlyContribution?: number;
  startValue?: number;
  endValue?: number;
  arpaMonthly?: number;
  grossMarginPercent?: number;
  monthlyChurnPercent?: number;
  cac?: number;
}): { ok: boolean; summary?: string; result?: Record<string, number | string>; error?: string } {
  const op = params.operation.trim().toLowerCase();
  const round2 = (n: number) => Number(n.toFixed(2));
  const round4 = (n: number) => Number(n.toFixed(4));

  if (op === 'compound_interest') {
    const P = Number(params.principal ?? 0);
    const r = Number(params.annualRatePercent ?? 0) / 100;
    const t = Number(params.years ?? 0);
    const n = Math.max(1, Math.min(365, Math.round(Number(params.compoundsPerYear ?? 12))));
    const pmt = Number(params.monthlyContribution ?? 0);
    if (!Number.isFinite(P) || !Number.isFinite(r) || !Number.isFinite(t) || P < 0 || t <= 0 || t > 100) {
      return { ok: false, error: 'Provide valid non-negative principal, annual rate, and years (0 < years <= 100).' };
    }
    const baseFuture = P * Math.pow(1 + r / n, n * t);
    const totalMonths = Math.round(t * 12);
    const monthlyRate = r / 12;
    let contribFuture = 0;
    if (pmt > 0 && totalMonths > 0) {
      contribFuture =
        monthlyRate === 0
          ? pmt * totalMonths
          : pmt * ((Math.pow(1 + monthlyRate, totalMonths) - 1) / monthlyRate);
    }
    const finalBalance = baseFuture + contribFuture;
    const totalContributed = P + pmt * totalMonths;
    const totalInterest = finalBalance - totalContributed;
    return {
      ok: true,
      summary: `Final balance: ${round2(finalBalance)} (contributed ${round2(totalContributed)}, interest ${round2(totalInterest)})`,
      result: {
        finalBalance: round2(finalBalance),
        totalContributed: round2(totalContributed),
        totalInterest: round2(totalInterest),
        effectiveAnnualYieldPercent: round4((Math.pow(1 + r / n, n) - 1) * 100),
      },
    };
  }

  if (op === 'loan_emi') {
    const P = Number(params.principal ?? 0);
    const annualRate = Number(params.annualRatePercent ?? 0);
    const years = Number(params.years ?? 0);
    if (!Number.isFinite(P) || !Number.isFinite(annualRate) || !Number.isFinite(years) || P <= 0 || years <= 0 || years > 50) {
      return { ok: false, error: 'Provide positive principal, non-negative rate, and years (0 < years <= 50).' };
    }
    const months = Math.round(years * 12);
    const r = annualRate / 100 / 12;
    const emi = r === 0 ? P / months : (P * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1);
    const totalPaid = emi * months;
    const totalInterest = totalPaid - P;
    return {
      ok: true,
      summary: `Monthly EMI: ${round2(emi)} over ${months} months (total interest ${round2(totalInterest)})`,
      result: {
        monthlyPayment: round2(emi),
        months,
        totalPaid: round2(totalPaid),
        totalInterest: round2(totalInterest),
      },
    };
  }

  if (op === 'cagr') {
    const startVal = Number(params.startValue ?? 0);
    const endVal = Number(params.endValue ?? 0);
    const years = Number(params.years ?? 0);
    if (!Number.isFinite(startVal) || !Number.isFinite(endVal) || !Number.isFinite(years) || startVal <= 0 || endVal <= 0 || years <= 0) {
      return { ok: false, error: 'CAGR requires positive startValue, endValue, and years.' };
    }
    const cagr = (Math.pow(endVal / startVal, 1 / years) - 1) * 100;
    const totalGrowth = ((endVal - startVal) / startVal) * 100;
    return {
      ok: true,
      summary: `CAGR: ${round2(cagr)}% per year (total growth ${round2(totalGrowth)}%)`,
      result: {
        cagrPercent: round4(cagr),
        totalGrowthPercent: round2(totalGrowth),
      },
    };
  }

  if (op === 'saas_unit_economics') {
    const arpa = Number(params.arpaMonthly ?? 0);
    const margin = Number(params.grossMarginPercent ?? 80) / 100;
    const churn = Number(params.monthlyChurnPercent ?? 0) / 100;
    const cac = Number(params.cac ?? 0);
    if (!Number.isFinite(arpa) || arpa <= 0 || !Number.isFinite(churn) || churn <= 0 || margin <= 0 || margin > 1) {
      return { ok: false, error: 'SaaS metrics require positive arpaMonthly, monthlyChurnPercent, and 0 < grossMarginPercent <= 100.' };
    }
    const grossMonthlyProfit = arpa * margin;
    const avgLifetimeMonths = 1 / churn;
    const ltv = grossMonthlyProfit * avgLifetimeMonths;
    const ltvCacRatio = cac > 0 ? ltv / cac : 0;
    const paybackMonths = cac > 0 ? cac / grossMonthlyProfit : 0;
    return {
      ok: true,
      summary: `LTV: ${round2(ltv)}, LTV:CAC ${cac > 0 ? round2(ltvCacRatio) : 'N/A'}x, Payback ${cac > 0 ? round2(paybackMonths) : 'N/A'} mo`,
      result: {
        ltv: round2(ltv),
        avgLifetimeMonths: round2(avgLifetimeMonths),
        grossMonthlyProfit: round2(grossMonthlyProfit),
        ltvCacRatio: round2(ltvCacRatio),
        paybackMonths: round2(paybackMonths),
      },
    };
  }

  return { ok: false, error: `Unsupported finance operation: ${params.operation}` };
}

export function validateRegexAndDiff(params: {
  mode: 'regex' | 'diff';
  pattern?: string;
  flags?: string;
  sampleText?: string;
  textA?: string;
  textB?: string;
}): { ok: boolean; summary?: string; payload: Record<string, unknown> } {
  if (params.mode === 'regex') {
    const pattern = typeof params.pattern === 'string' ? params.pattern.slice(0, 240) : '';
    const sample = typeof params.sampleText === 'string' ? params.sampleText.slice(0, 8000) : '';
    const rawFlags = typeof params.flags === 'string' ? params.flags.replace(/[^gimsuy]/g, '') : 'g';
    const uniqueFlags = Array.from(new Set(rawFlags.split(''))).join('');
    if (!pattern) {
      return { ok: false, summary: 'Empty regex pattern', payload: { error: 'Pattern is required.' } };
    }
    // Reject obvious nested catastrophic quantifier shapes to guard against ReDoS
    if (/(\([^)]*[+*][^)]*\))[+*]/.test(pattern)) {
      return {
        ok: false,
        summary: 'Unsafe nested quantifier rejected',
        payload: { error: 'Nested quantifiers are blocked to avoid catastrophic backtracking.' },
      };
    }
    try {
      const re = new RegExp(pattern, uniqueFlags.includes('g') ? uniqueFlags : `${uniqueFlags}g`);
      const matches: Array<{ match: string; index: number; groups: string[] }> = [];
      let m: RegExpExecArray | null;
      let guard = 0;
      while ((m = re.exec(sample)) !== null && guard < 50) {
        guard += 1;
        matches.push({ match: m[0], index: m.index, groups: m.slice(1).map((g) => g ?? '') });
        if (m[0] === '') re.lastIndex += 1;
      }
      return {
        ok: true,
        summary: `Regex valid: ${matches.length} match(es)`,
        payload: { valid: true, pattern, flags: uniqueFlags, matchCount: matches.length, matches: matches.slice(0, 20) },
      };
    } catch (err) {
      return {
        ok: false,
        summary: 'Invalid regex syntax',
        payload: { valid: false, error: err instanceof Error ? err.message : 'Invalid RegExp' },
      };
    }
  }

  const linesA = (params.textA ?? '').slice(0, 16000).split(/\r?\n/);
  const linesB = (params.textB ?? '').slice(0, 16000).split(/\r?\n/);
  const setA = new Set(linesA);
  const setB = new Set(linesB);
  const added = linesB.filter((line) => !setA.has(line));
  const removed = linesA.filter((line) => !setB.has(line));
  const unchangedCount = linesA.filter((line) => setB.has(line)).length;
  return {
    ok: true,
    summary: `Diff: +${added.length} added, -${removed.length} removed, ${unchangedCount} unchanged`,
    payload: {
      linesA: linesA.length,
      linesB: linesB.length,
      addedCount: added.length,
      removedCount: removed.length,
      unchangedCount,
      addedPreview: added.slice(0, 15),
      removedPreview: removed.slice(0, 15),
    },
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

export async function searchPackageRegistry(
  registry: 'npm' | 'pypi',
  rawPackageName: string,
): Promise<{
  ok: boolean;
  summary: string;
  payload: Record<string, unknown>;
  citations: Array<{ title: string; url: string }>;
}> {
  const pkg = rawPackageName.trim().slice(0, 120);
  if (!pkg || !/^(@[a-z0-9._-]+\/)?[a-z0-9._-]+$/i.test(pkg)) {
    return {
      ok: false,
      summary: 'Invalid package name format.',
      payload: { error: 'Package name contains unsupported characters.' },
      citations: [],
    };
  }

  try {
    if (registry === 'pypi') {
      const apiUrl = `https://pypi.org/pypi/${encodeURIComponent(pkg)}/json`;
      const res = await fetch(apiUrl, {
        signal: AbortSignal.timeout(5000),
        headers: { 'User-Agent': 'ClavionAI-PackageInspector/1.0' },
      });
      if (!res.ok) {
        return {
          ok: false,
          summary: `PyPI package '${pkg}' returned HTTP ${res.status}`,
          payload: { registry: 'pypi', packageName: pkg, status: res.status, error: `HTTP ${res.status}` },
          citations: [],
        };
      }
      const data = (await res.json()) as {
        info?: {
          name?: string;
          version?: string;
          summary?: string;
          license?: string;
          requires_python?: string;
          home_page?: string;
          project_url?: string;
          package_url?: string;
          requires_dist?: string[];
        };
      };
      const info = data.info ?? {};
      const pageUrl = info.package_url || info.project_url || `https://pypi.org/project/${encodeURIComponent(pkg)}/`;
      return {
        ok: true,
        summary: `PyPI ${info.name || pkg} v${info.version || 'unknown'}`,
        payload: {
          registry: 'pypi',
          name: info.name || pkg,
          latestVersion: info.version,
          summary: info.summary,
          license: info.license,
          requiresPython: info.requires_python,
          homepage: info.home_page || pageUrl,
          dependenciesSample: (info.requires_dist ?? []).slice(0, 15),
        },
        citations: [{ title: `${info.name || pkg} (${info.version || 'latest'}) — PyPI`, url: pageUrl }],
      };
    }

    const encodedNpm = pkg.startsWith('@')
      ? `@${encodeURIComponent(pkg.slice(1).split('/')[0])}/${encodeURIComponent(pkg.split('/')[1] || '')}`
      : encodeURIComponent(pkg);
    const res = await fetch(`https://registry.npmjs.org/${encodedNpm}/latest`, {
      signal: AbortSignal.timeout(5000),
      headers: { 'User-Agent': 'ClavionAI-PackageInspector/1.0' },
    });
    if (!res.ok) {
      return {
        ok: false,
        summary: `npm package '${pkg}' returned HTTP ${res.status}`,
        payload: { registry: 'npm', packageName: pkg, status: res.status, error: `HTTP ${res.status}` },
        citations: [],
      };
    }
    const info = (await res.json()) as {
      name?: string;
      version?: string;
      description?: string;
      license?: string;
      homepage?: string;
      repository?: { url?: string } | string;
      dependencies?: Record<string, string>;
      peerDependencies?: Record<string, string>;
      engines?: Record<string, string>;
    };
    const pageUrl = `https://www.npmjs.com/package/${pkg}`;
    const repoUrl = typeof info.repository === 'string' ? info.repository : info.repository?.url;
    return {
      ok: true,
      summary: `npm ${info.name || pkg} v${info.version || 'unknown'}`,
      payload: {
        registry: 'npm',
        name: info.name || pkg,
        latestVersion: info.version,
        description: info.description,
        license: info.license,
        homepage: info.homepage || pageUrl,
        repository: repoUrl,
        engines: info.engines,
        dependencies: Object.keys(info.dependencies ?? {}).slice(0, 20),
        peerDependencies: Object.keys(info.peerDependencies ?? {}).slice(0, 15),
      },
      citations: [{ title: `${info.name || pkg} v${info.version || 'latest'} — npm`, url: pageUrl }],
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Package registry lookup failed.';
    return {
      ok: false,
      summary: `Registry lookup failed: ${msg}`,
      payload: { registry, packageName: pkg, error: msg },
      citations: [],
    };
  }
}

export async function inspectGithubRepo(
  rawOwner: string,
  rawRepo: string,
): Promise<{
  ok: boolean;
  summary: string;
  payload: Record<string, unknown>;
  citations: Array<{ title: string; url: string }>;
}> {
  const owner = rawOwner.trim().replace(/^@/, '');
  const repo = rawRepo.trim().replace(/\.git$/i, '');
  if (!/^[a-zA-Z0-9._-]{1,100}$/.test(owner) || !/^[a-zA-Z0-9._-]{1,100}$/.test(repo)) {
    return {
      ok: false,
      summary: 'Invalid GitHub owner or repository name.',
      payload: { error: 'Owner and repo must be valid GitHub identifiers.' },
      citations: [],
    };
  }

  const repoApi = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  const headers = {
    'User-Agent': 'ClavionAI-RepoInspector/1.0',
    Accept: 'application/vnd.github+json',
  };

  try {
    const [repoRes, readmeRes] = await Promise.allSettled([
      fetch(repoApi, { signal: AbortSignal.timeout(5500), headers }),
      fetch(`${repoApi}/readme`, {
        signal: AbortSignal.timeout(5500),
        headers: { ...headers, Accept: 'application/vnd.github.raw+json' },
      }),
    ]);

    if (repoRes.status !== 'fulfilled' || !repoRes.value.ok) {
      const status = repoRes.status === 'fulfilled' ? repoRes.value.status : 0;
      return {
        ok: false,
        summary: `GitHub repo ${owner}/${repo} unavailable (HTTP ${status || 'network error'})`,
        payload: { owner, repo, status, error: `Unable to fetch GitHub repo ${owner}/${repo}` },
        citations: [],
      };
    }

    const meta = (await repoRes.value.json()) as {
      full_name?: string;
      html_url?: string;
      description?: string;
      language?: string;
      stargazers_count?: number;
      forks_count?: number;
      open_issues_count?: number;
      default_branch?: string;
      topics?: string[];
      license?: { spdx_id?: string; name?: string } | null;
      pushed_at?: string;
    };

    let readmeExcerpt = '';
    if (readmeRes.status === 'fulfilled' && readmeRes.value.ok) {
      readmeExcerpt = (await readmeRes.value.text()).replace(/\s+/g, ' ').trim().slice(0, 3500);
    }

    const htmlUrl = meta.html_url || `https://github.com/${owner}/${repo}`;
    return {
      ok: true,
      summary: `GitHub ${meta.full_name || `${owner}/${repo}`} (${meta.stargazers_count ?? 0} stars, ${meta.language || 'multi-lang'})`,
      payload: {
        fullName: meta.full_name || `${owner}/${repo}`,
        url: htmlUrl,
        description: meta.description,
        primaryLanguage: meta.language,
        stars: meta.stargazers_count,
        forks: meta.forks_count,
        openIssues: meta.open_issues_count,
        defaultBranch: meta.default_branch,
        license: meta.license?.spdx_id || meta.license?.name || null,
        topics: (meta.topics ?? []).slice(0, 12),
        pushedAt: meta.pushed_at,
        ...(readmeExcerpt ? { readmeExcerpt } : {}),
      },
      citations: [{ title: `${meta.full_name || `${owner}/${repo}`} — GitHub`, url: htmlUrl }],
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'GitHub lookup failed.';
    return {
      ok: false,
      summary: `GitHub lookup failed: ${msg}`,
      payload: { owner, repo, error: msg },
      citations: [],
    };
  }
}

export function analyzeCodeAndSecurity(params: {
  code: string;
  language?: string;
}): {
  ok: boolean;
  summary: string;
  payload: Record<string, unknown>;
} {
  const code = (params.code || '').slice(0, 60_000);
  const language = (params.language || 'typescript').trim().slice(0, 40);
  if (!code.trim()) {
    return { ok: false, summary: 'Empty code snippet provided.', payload: { error: 'Code input is required.' } };
  }

  const lines = code.split(/\r?\n/);
  const findings: Array<{ severity: 'critical' | 'high' | 'medium' | 'info'; category: string; line: number; detail: string; fix: string }> = [];

  const rules: Array<{
    regex: RegExp;
    severity: 'critical' | 'high' | 'medium' | 'info';
    category: string;
    detail: string;
    fix: string;
  }> = [
    {
      regex: /(?:AIza[0-9A-Za-z-_]{25,}|sk-[A-Za-z0-9]{18,}|ghp_[A-Za-z0-9]{20,}|-----BEGIN\s+(?:RSA\s+|EC\s+|OPENSSH\s+)?PRIVATE\s+KEY-----)/,
      severity: 'critical',
      category: 'Hardcoded Secret',
      detail: 'Literal credential, API key, or private key detected in source code.',
      fix: 'Move secrets strictly into server-side process.env variables.',
    },
    {
      regex: /(?:innerHTML|outerHTML)\s*=|document\.write\s*\(|dangerouslySetInnerHTML/,
      severity: 'high',
      category: 'XSS Sink',
      detail: 'Direct raw HTML injection sink detected.',
      fix: 'Use safe framework text bindings or sanitize untrusted HTML strictly before rendering.',
    },
    {
      regex: /(?:SELECT|INSERT|UPDATE|DELETE)\b[\s\S]{0,80}(?:\$\{[^}]+\}|['"]\s*\+\s*[a-zA-Z_$])/i,
      severity: 'critical',
      category: 'SQL Injection Risk',
      detail: 'Dynamic string interpolation inside SQL statement detected.',
      fix: 'Use parameterized queries / prepared statements with bound parameters.',
    },
    {
      regex: /\b(?:exec|execSync)\s*\(|\bspawn\s*\([^)]*shell\s*:\s*true/,
      severity: 'high',
      category: 'Command Injection Risk',
      detail: 'Shell command execution detected; unsafe if reached by untrusted input.',
      fix: 'Use execFile/spawn with an argument array and shell: false, validating inputs strictly.',
    },
    {
      regex: /\beval\s*\(|\bnew\s+Function\s*\(/,
      severity: 'high',
      category: 'Dynamic Code Execution',
      detail: 'Dynamic eval / Function constructor detected.',
      fix: 'Replace with a safe parser, AST evaluator, or structured lookup table.',
    },
    {
      regex: /\bfetch\s*\(\s*(?:req\.|params\.|query\.|body\.|userUrl|url\b)/,
      severity: 'medium',
      category: 'Potential SSRF',
      detail: 'Outbound fetch() using a dynamic or request-derived URL without visible allowlist guard.',
      fix: 'Validate scheme (http/https) and block private/loopback/link-local IP ranges before fetching.',
    },
    {
      regex: /__proto__|constructor\.prototype/,
      severity: 'medium',
      category: 'Prototype Pollution Vector',
      detail: 'Direct prototype property access/assignment detected.',
      fix: 'Reject __proto__, constructor, and prototype keys or use Map / Object.create(null).',
    },
    {
      regex: /Access-Control-Allow-Origin['"`\s:=]+\*[\s\S]{0,120}(?:credentials\s*:\s*true|Authorization)/i,
      severity: 'high',
      category: 'CORS Misconfiguration',
      detail: 'Wildcard CORS combined with credentials/authorization detected.',
      fix: 'Explicitly allowlist trusted origins instead of using wildcard *.',
    },
    {
      regex: /\b(?:TODO|FIXME|PLACEHOLDER)\b/,
      severity: 'info',
      category: 'Incomplete Marker',
      detail: 'Unfinished TODO/placeholder marker detected.',
      fix: 'Complete all production logic paths before shipping.',
    },
  ];

  lines.forEach((lineText, idx) => {
    for (const rule of rules) {
      if (rule.regex.test(lineText) && findings.length < 30) {
        findings.push({
          severity: rule.severity,
          category: rule.category,
          line: idx + 1,
          detail: rule.detail,
          fix: rule.fix,
        });
      }
    }
  });

  // Lightweight delimiter balance diagnostic for JS/TS/CSS/JSON/C-like code
  let parens = 0;
  let braces = 0;
  let brackets = 0;
  for (const ch of code) {
    if (ch === '(') parens++;
    else if (ch === ')') parens--;
    else if (ch === '{') braces++;
    else if (ch === '}') braces--;
    else if (ch === '[') brackets++;
    else if (ch === ']') brackets--;
  }
  const delimiterWarnings: string[] = [];
  if (parens !== 0) delimiterWarnings.push(`Unbalanced parentheses delta: ${parens}`);
  if (braces !== 0) delimiterWarnings.push(`Unbalanced curly braces delta: ${braces}`);
  if (brackets !== 0) delimiterWarnings.push(`Unbalanced square brackets delta: ${brackets}`);

  const criticalOrHigh = findings.filter((f) => f.severity === 'critical' || f.severity === 'high').length;
  return {
    ok: true,
    summary: `Audited ${lines.length} lines (${language}): ${findings.length} finding(s), ${criticalOrHigh} high/critical`,
    payload: {
      language,
      lineCount: lines.length,
      findingCount: findings.length,
      highOrCriticalCount: criticalOrHigh,
      delimiterWarnings,
      findings,
    },
  };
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
    {
      name: 'solve_finance_math',
      description:
        'Computes exact financial formulas: compound_interest (final balance & yield), loan_emi (monthly payment & total interest), cagr (annualized growth rate), or saas_unit_economics (LTV, LTV:CAC, payback months).',
      ...behaviorProp,
      parameters: {
        type: Type.OBJECT,
        properties: {
          operation: {
            type: Type.STRING,
            enum: ['compound_interest', 'loan_emi', 'cagr', 'saas_unit_economics'],
          },
          principal: { type: Type.NUMBER },
          annualRatePercent: { type: Type.NUMBER },
          years: { type: Type.NUMBER },
          compoundsPerYear: { type: Type.NUMBER },
          monthlyContribution: { type: Type.NUMBER },
          startValue: { type: Type.NUMBER },
          endValue: { type: Type.NUMBER },
          arpaMonthly: { type: Type.NUMBER },
          grossMarginPercent: { type: Type.NUMBER },
          monthlyChurnPercent: { type: Type.NUMBER },
          cac: { type: Type.NUMBER },
        },
        required: ['operation'],
      },
    },
    {
      name: 'validate_regex_and_diff',
      description:
        'Tests regular expressions safely against sample text or compares two text/code snippets returning exact added/removed line diffs.',
      ...behaviorProp,
      parameters: {
        type: Type.OBJECT,
        properties: {
          mode: { type: Type.STRING, enum: ['regex', 'diff'] },
          pattern: { type: Type.STRING },
          flags: { type: Type.STRING },
          sampleText: { type: Type.STRING },
          textA: { type: Type.STRING },
          textB: { type: Type.STRING },
        },
        required: ['mode'],
      },
    },
    {
      name: 'fetch_webpage',
      description:
        'Fetches and extracts readable text from a public HTTP/HTTPS webpage, documentation link, or JSON endpoint directly.',
      ...behaviorProp,
      parameters: {
        type: Type.OBJECT,
        properties: {
          url: {
            type: Type.STRING,
            description: 'Public http:// or https:// URL to fetch and read.',
          },
        },
        required: ['url'],
      },
    },
    {
      name: 'search_web_sources',
      description:
        'Searches live public web sources directly (live currency FX rates, Open-Meteo weather, npm latest versions, Wikipedia EN/BN full summaries, Wikiquote, Crossref academic papers, AlQuran/Bhagavad Gita scriptures, and DuckDuckGo knowledge) and returns verified snippets with clickable URLs.',
      ...behaviorProp,
      parameters: {
        type: Type.OBJECT,
        properties: {
          query: {
            type: Type.STRING,
            description: 'Concise search keywords in English or Bengali.',
          },
          locationHint: {
            type: Type.STRING,
            description: 'Optional city name for weather queries (e.g. "Dhaka").',
          },
        },
        required: ['query'],
      },
    },
    {
      name: 'search_free_books',
      description:
        'Searches free published public-domain & open books across Internet Archive, Open Library, and Wikisource (EN/BN) covering politics, history, philosophy, theology, spiritual classics, and world literature, returning authors, summaries, and full-text URLs.',
      ...behaviorProp,
      parameters: {
        type: Type.OBJECT,
        properties: {
          query: {
            type: Type.STRING,
            description: 'Book title, author, or topic in politics, history, philosophy, or spirituality.',
          },
          category: {
            type: Type.STRING,
            enum: ['all', 'politics', 'history', 'philosophy', 'spiritual', 'economics'],
            description: 'Optional domain focus.',
          },
        },
        required: ['query'],
      },
    },
    {
      name: 'inspect_channel_or_business',
      description:
        'Deeply inspects a YouTube channel/video URL (extracting channelId, description, official RSS latest 15 videos, exact view counts, upload cadence, top/weak titles), Facebook Page URL, or Business Website URL for data-backed growth auditing.',
      ...behaviorProp,
      parameters: {
        type: Type.OBJECT,
        properties: {
          url: {
            type: Type.STRING,
            description: 'Public https:// URL of a YouTube channel/video, Facebook page, or business website.',
          },
        },
        required: ['url'],
      },
    },
    {
      name: 'search_package_registry',
      description:
        'Queries live npm or PyPI package registries directly to verify exact latest versions, license, dependencies, and repository URLs before writing code.',
      ...behaviorProp,
      parameters: {
        type: Type.OBJECT,
        properties: {
          registry: {
            type: Type.STRING,
            enum: ['npm', 'pypi'],
            description: 'Target package ecosystem.',
          },
          packageName: {
            type: Type.STRING,
            description: 'Exact npm or PyPI package name (e.g. "@google/genai", "three", "fastapi").',
          },
        },
        required: ['registry', 'packageName'],
      },
    },
    {
      name: 'inspect_github_repo',
      description:
        'Inspects a public GitHub repository via GitHub REST API, returning live stars, language, license, topics, pushed timestamp, and README overview.',
      ...behaviorProp,
      parameters: {
        type: Type.OBJECT,
        properties: {
          owner: { type: Type.STRING, description: 'GitHub username or org (e.g. "heygen-com").' },
          repo: { type: Type.STRING, description: 'GitHub repository name (e.g. "hyperframes").' },
        },
        required: ['owner', 'repo'],
      },
    },
    {
      name: 'analyze_code_and_security',
      description:
        'Runs a static security, vulnerability, and delimiter-balance audit on code (detecting XSS sinks, SQLi concatenation, command injection, hardcoded secrets, SSRF, prototype pollution, incomplete TODOs, and unbalanced braces).',
      ...behaviorProp,
      parameters: {
        type: Type.OBJECT,
        properties: {
          code: { type: Type.STRING, description: 'Source code snippet to audit (up to 60,000 chars).' },
          language: { type: Type.STRING, description: 'Language identifier (e.g. "typescript", "python", "html").' },
        },
        required: ['code'],
      },
    },
    {
      name: 'search_stock_images',
      description:
        'Searches free Creative Commons & public stock photographs via Openverse (zero API key required). Returns verified HTTPS imageUrl links that can be embedded directly in Markdown ![title](imageUrl) along with creator & license attribution.',
      ...behaviorProp,
      parameters: {
        type: Type.OBJECT,
        properties: {
          query: {
            type: Type.STRING,
            description: 'Concise English keywords describing the photo subject (e.g. "Coxs Bazar beach sunset", "bengal tiger portrait").',
          },
          count: {
            type: Type.NUMBER,
            description: 'Number of curated image results (1 to 4).',
          },
        },
        required: ['query'],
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

  if (name === 'solve_finance_math') {
    const res = solveFinanceMath({
      operation: typeof safeArgs.operation === 'string' ? safeArgs.operation : '',
      principal: typeof safeArgs.principal === 'number' ? safeArgs.principal : undefined,
      annualRatePercent:
        typeof safeArgs.annualRatePercent === 'number' ? safeArgs.annualRatePercent : undefined,
      years: typeof safeArgs.years === 'number' ? safeArgs.years : undefined,
      compoundsPerYear:
        typeof safeArgs.compoundsPerYear === 'number' ? safeArgs.compoundsPerYear : undefined,
      monthlyContribution:
        typeof safeArgs.monthlyContribution === 'number' ? safeArgs.monthlyContribution : undefined,
      startValue: typeof safeArgs.startValue === 'number' ? safeArgs.startValue : undefined,
      endValue: typeof safeArgs.endValue === 'number' ? safeArgs.endValue : undefined,
      arpaMonthly: typeof safeArgs.arpaMonthly === 'number' ? safeArgs.arpaMonthly : undefined,
      grossMarginPercent:
        typeof safeArgs.grossMarginPercent === 'number' ? safeArgs.grossMarginPercent : undefined,
      monthlyChurnPercent:
        typeof safeArgs.monthlyChurnPercent === 'number' ? safeArgs.monthlyChurnPercent : undefined,
      cac: typeof safeArgs.cac === 'number' ? safeArgs.cac : undefined,
    });
    if (res.ok && res.result) {
      return { summary: res.summary || 'Financial calculation complete', payload: res.result };
    }
    return {
      summary: `Finance calculation error: ${res.error}`,
      payload: { error: res.error },
    };
  }

  if (name === 'validate_regex_and_diff') {
    const mode = safeArgs.mode === 'diff' ? 'diff' : 'regex';
    const res = validateRegexAndDiff({
      mode,
      pattern: typeof safeArgs.pattern === 'string' ? safeArgs.pattern : undefined,
      flags: typeof safeArgs.flags === 'string' ? safeArgs.flags : undefined,
      sampleText: typeof safeArgs.sampleText === 'string' ? safeArgs.sampleText : undefined,
      textA: typeof safeArgs.textA === 'string' ? safeArgs.textA : undefined,
      textB: typeof safeArgs.textB === 'string' ? safeArgs.textB : undefined,
    });
    return { summary: res.summary || 'Validation complete', payload: res.payload };
  }

  return {
    summary: `Unknown tool: ${name}`,
    payload: { error: `Tool '${name}' is not supported.` },
  };
}

export async function executeClavionToolCallAsync(
  name: string,
  args: Record<string, unknown> | undefined,
  memories: ToolMemoryItem[],
): Promise<{
  summary: string;
  payload: Record<string, unknown>;
  citations?: Array<{ title: string; url: string; snippet?: string; source?: string; imageUrl?: string }>;
}> {
  if (name === 'fetch_webpage') {
    const url = typeof args?.url === 'string' ? args.url : '';
    const res = await fetchWebpageContent(url);
    const title = typeof res.payload.title === 'string' ? res.payload.title : url;
    const cleanUrl = typeof res.payload.url === 'string' ? res.payload.url : '';
    const excerpt = typeof res.payload.text === 'string' ? res.payload.text.slice(0, 260) : undefined;
    return {
      summary: res.summary,
      payload: res.payload,
      citations: res.ok && cleanUrl ? [{ title, url: cleanUrl, snippet: excerpt }] : undefined,
    };
  }
  if (name === 'search_web_sources') {
    const query = typeof args?.query === 'string' ? args.query : '';
    const locationHint = typeof args?.locationHint === 'string' ? args.locationHint : undefined;
    const res = await searchWebSources(query, locationHint);
    return {
      summary: res.summary,
      payload: res.payload,
      citations: res.citations,
    };
  }
  if (name === 'search_free_books') {
    const query = typeof args?.query === 'string' ? args.query : '';
    const category = typeof args?.category === 'string' ? args.category : undefined;
    const res = await searchFreeBooks(query, category);
    return {
      summary: res.summary,
      payload: res.payload,
      citations: res.citations,
    };
  }
  if (name === 'inspect_channel_or_business') {
    const url = typeof args?.url === 'string' ? args.url : '';
    const res = await inspectChannelOrBusiness(url);
    return {
      summary: res.summary,
      payload: res.payload,
      citations: res.citations,
    };
  }
  if (name === 'search_package_registry') {
    const registry = args?.registry === 'pypi' ? 'pypi' : 'npm';
    const packageName = typeof args?.packageName === 'string' ? args.packageName : '';
    const res = await searchPackageRegistry(registry, packageName);
    return {
      summary: res.summary,
      payload: res.payload,
      citations: res.citations,
    };
  }
  if (name === 'inspect_github_repo') {
    const owner = typeof args?.owner === 'string' ? args.owner : '';
    const repo = typeof args?.repo === 'string' ? args.repo : '';
    const res = await inspectGithubRepo(owner, repo);
    return {
      summary: res.summary,
      payload: res.payload,
      citations: res.citations,
    };
  }
  if (name === 'analyze_code_and_security') {
    const code = typeof args?.code === 'string' ? args.code : '';
    const language = typeof args?.language === 'string' ? args.language : 'typescript';
    const res = analyzeCodeAndSecurity({ code, language });
    return {
      summary: res.summary,
      payload: res.payload,
    };
  }
  if (name === 'search_stock_images') {
    const query = typeof args?.query === 'string' ? args.query : '';
    const count = typeof args?.count === 'number' ? args.count : 3;
    const res = await searchStockImages(query, count);
    return {
      summary: res.summary,
      payload: res.payload,
      citations: res.citations,
    };
  }
  return executeClavionToolCall(name, args, memories);
}

export async function searchPlacesAndMaps(
  rawQuery: string,
  userLocation?: { latitude: number; longitude: number },
): Promise<{
  ok: boolean;
  summary: string;
  places: Array<{ title: string; url: string; snippets: string[] }>;
  rawRecords: Array<Record<string, unknown>>;
}> {
  const cleaned = rawQuery
    .replace(/\b(find|top|best|near me|around me|nearby|show|list|recommend|directions to|map of|places|where|are|the|in|at|on|for|of|with|good|great)\b/gi, ' ')
    .replace(/\bshops\b/gi, 'shop')
    .replace(/\bcafes\b/gi, 'cafe')
    .replace(/\brestaurants\b/gi, 'restaurant')
    .replace(/\bhotels\b/gi, 'hotel')
    .replace(/\bhospitals\b/gi, 'hospital')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 220);
  const query = cleaned || rawQuery.trim().slice(0, 220);
  if (!query) {
    return { ok: false, summary: 'Empty place query', places: [], rawRecords: [] };
  }

  const places: Array<{ title: string; url: string; snippets: string[] }> = [];
  const rawRecords: Array<Record<string, unknown>> = [];

  try {
    const viewboxParam =
      userLocation && Number.isFinite(userLocation.latitude) && Number.isFinite(userLocation.longitude)
        ? `&viewbox=${userLocation.longitude - 0.15},${userLocation.latitude + 0.15},${userLocation.longitude + 0.15},${userLocation.latitude - 0.15}`
        : '';

    const runNominatim = async (q: string) => {
      const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=6${viewboxParam}&q=${encodeURIComponent(q)}`;
      const res = await fetch(url, {
        signal: AbortSignal.timeout(4500),
        headers: {
          'User-Agent': 'ClavionAI-Places/1.0 (https://clavion.ai)',
          Accept: 'application/json',
        },
      });
      if (!res.ok) return [];
      return (await res.json()) as Array<{
        name?: string;
        display_name?: string;
        lat?: string;
        lon?: string;
        type?: string;
        class?: string;
        address?: Record<string, string>;
      }>;
    };

    let items = await runNominatim(query);
    if (items.length === 0) {
      const tokens = query.split(/\s+/).filter(Boolean);
      if (tokens.length >= 3) {
        items = await runNominatim(`${tokens[0]} ${tokens[tokens.length - 1]}`);
      }
    }
    if (items.length > 0) {
      for (const item of items.slice(0, 6)) {
        const displayName = item.display_name || item.name || 'Place';
        const title = (item.name && item.name.trim()) || displayName.split(',')[0].trim() || 'Place';
        const mapUrl =
          item.lat && item.lon
            ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${title} ${item.lat},${item.lon}`)}`
            : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(displayName)}`;
        const category = [item.class, item.type].filter(Boolean).join(' / ');
        const snippets = [
          displayName.slice(0, 240),
          ...(category ? [`Category: ${category}`] : []),
          ...(item.lat && item.lon ? [`Coordinates: ${Number(item.lat).toFixed(4)}, ${Number(item.lon).toFixed(4)}`] : []),
        ];
        places.push({ title: title.slice(0, 180), url: mapUrl.slice(0, 500), snippets });
        rawRecords.push({
          name: title,
          address: displayName,
          category,
          lat: item.lat,
          lon: item.lon,
          mapsUrl: mapUrl,
        });
      }
    }
  } catch {
    // Best-effort Nominatim fallback
  }

  return {
    ok: places.length > 0,
    summary: places.length > 0 ? `Found ${places.length} live map place(s)` : 'No direct OpenStreetMap matches; using geographic synthesis',
    places,
    rawRecords,
  };
}

