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
    const rawBody = (await res.text()).slice(0, 220_000);
    if (!res.ok) {
      return {
        ok: false,
        summary: `HTTP ${res.status} from ${currentUrl.hostname}`,
        payload: { url: currentUrl.toString(), status: res.status, error: `HTTP ${res.status}` },
      };
    }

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

export async function searchWebSources(
  rawQuery: string,
  locationHint?: string,
): Promise<{
  ok: boolean;
  summary: string;
  payload: Record<string, unknown>;
  citations: Array<{ title: string; url: string }>;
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
  const citations: Array<{ title: string; url: string }> = [];

  const pushCite = (title: string, url: string) => {
    if (!url || seenUrls.has(url)) return;
    seenUrls.add(url);
    citations.push({ title: title.slice(0, 200), url: url.slice(0, 500) });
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

  // 4) Wikipedia Live Search (English + Bengali when appropriate)
  const wikiHosts = hasBengali ? ['bn.wikipedia.org', 'en.wikipedia.org'] : ['en.wikipedia.org'];
  for (const host of wikiHosts) {
    tasks.push(
      (async () => {
        const res = await fetch(
          `https://${host}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=3&utf8=1&format=json`,
          { signal: AbortSignal.timeout(4000), headers: { 'User-Agent': 'ClavionAI-WebReader/1.0' } },
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          query?: { search?: Array<{ title: string; snippet: string }> };
        };
        for (const item of data.query?.search ?? []) {
          const cleanSnippet = item.snippet.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
          const pageUrl = `https://${host}/wiki/${encodeURIComponent(item.title.replace(/ /g, '_'))}`;
          pushCite(`${item.title} — Wikipedia`, pageUrl);
          results.push({
            title: item.title,
            url: pageUrl,
            snippet: cleanSnippet,
            source: host,
          });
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
        pushCite(ddg.Heading || 'DuckDuckGo Reference', ddg.AbstractURL);
        results.push({
          title: ddg.Heading || query,
          url: ddg.AbstractURL,
          snippet: ddg.AbstractText.slice(0, 600),
          source: 'duckduckgo.com',
        });
      }
      for (const rel of (ddg.RelatedTopics ?? []).slice(0, 2)) {
        if (rel.Text && rel.FirstURL) {
          pushCite(rel.Text.slice(0, 80), rel.FirstURL);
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

  await Promise.allSettled(tasks);

  return {
    ok: results.length > 0 || Object.keys(liveData).length > 0,
    summary: `Retrieved ${results.length} live web source(s)`,
    payload: {
      query,
      fetchedAtUtc: new Date().toISOString(),
      ...(Object.keys(liveData).length > 0 ? { liveData } : {}),
      results: results.slice(0, 8),
      citations: citations.slice(0, 8),
    },
    citations: citations.slice(0, 8),
  };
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
        'Searches live public web sources directly (live USD/BDT/currency FX rates, Open-Meteo weather, npm latest versions, Wikipedia EN/BN, and DuckDuckGo knowledge) and returns verified snippets with clickable URLs.',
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
  citations?: Array<{ title: string; url: string }>;
}> {
  if (name === 'fetch_webpage') {
    const url = typeof args?.url === 'string' ? args.url : '';
    const res = await fetchWebpageContent(url);
    const title = typeof res.payload.title === 'string' ? res.payload.title : url;
    const cleanUrl = typeof res.payload.url === 'string' ? res.payload.url : '';
    return {
      summary: res.summary,
      payload: res.payload,
      citations: res.ok && cleanUrl ? [{ title, url: cleanUrl }] : undefined,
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
  return executeClavionToolCall(name, args, memories);
}
