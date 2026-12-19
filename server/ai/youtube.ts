import { ThinkingLevel, Type } from '@google/genai';
import type {
  YouTubeChannelProfile,
  YouTubeMetadataPackage,
  YouTubeProductionPackage,
  YouTubeProductionScene,
  YouTubePromptType,
  YouTubeRecentVideo,
  YouTubeViralTopic,
} from '../../src/types/clavion.ts';
import {
  CLAVION_FALLBACK_MODELS,
  CLAVION_MODELS,
  clampThinkingLevelForModel,
  generateContentWithModelFallback,
  getAiClient,
  supportsThinkingModel,
} from './config.ts';
import { isSafePublicHttpUrl, searchWebSources } from './tools.ts';

export class YouTubeChannelValidationError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'YouTubeChannelValidationError';
    this.statusCode = statusCode;
  }
}

const RESERVED_YT_PATHS = new Set([
  '',
  '/',
  '/feed',
  '/results',
  '/gaming',
  '/premium',
  '/account',
  '/shorts',
  '/live',
  '/playlists',
]);

function decodeEntities(raw: string): string {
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

export function normalizeYouTubeChannelUrl(rawInput: string): {
  ok: true;
  url: string;
  handle?: string;
} | {
  ok: false;
  error: string;
} {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length > 500) {
    return { ok: false, error: 'Please paste a valid YouTube channel link or @handle.' };
  }

  let candidate = trimmed;
  if (/^@[a-zA-Z0-9._-]{2,80}$/.test(trimmed)) {
    candidate = `https://www.youtube.com/${trimmed}`;
  } else if (/^UC[a-zA-Z0-9_-]{18,}$/.test(trimmed)) {
    candidate = `https://www.youtube.com/channel/${trimmed}`;
  } else if (!/^https?:\/\//i.test(trimmed)) {
    if (/^(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(trimmed)) {
      candidate = `https://${trimmed}`;
    } else {
      return {
        ok: false,
        error: 'Enter a valid YouTube URL (e.g. https://www.youtube.com/@handle or /channel/UC...) or @handle.',
      };
    }
  }

  const safety = isSafePublicHttpUrl(candidate);
  if (!safety.ok) {
    return { ok: false, error: safety.error };
  }

  const parsed = safety.url;
  const host = parsed.hostname.toLowerCase();
  if (!/(^|\.)(youtube\.com|youtu\.be)$/.test(host)) {
    return {
      ok: false,
      error: 'Only official YouTube channel or video links (youtube.com / youtu.be) are supported.',
    };
  }

  const cleanPath = parsed.pathname.replace(/\/+$/, '') || '/';
  if (host !== 'youtu.be' && RESERVED_YT_PATHS.has(cleanPath.toLowerCase())) {
    return {
      ok: false,
      error: 'Include a specific YouTube channel path (@handle, /channel/UC..., /c/..., or video URL).',
    };
  }

  const handleMatch = cleanPath.match(/^\/(@[a-zA-Z0-9._-]{2,80})(?:\/.*)?$/);
  const canonicalUrl = handleMatch
    ? `https://www.youtube.com/${handleMatch[1]}`
    : parsed.toString();

  return {
    ok: true,
    url: canonicalUrl,
    handle: handleMatch ? handleMatch[1] : undefined,
  };
}

export function parseYouTubeAtomFeed(xml: string): {
  feedChannelName?: string;
  videos: YouTubeRecentVideo[];
} {
  const authorMatch = xml.match(/<author>\s*<name>([\s\S]*?)<\/name>/i);
  const feedChannelName = authorMatch ? decodeEntities(authorMatch[1]) : undefined;
  const videos: YouTubeRecentVideo[] = [];
  const entryRegex = /<entry>([\s\S]*?)<\/entry>/gi;
  let match: RegExpExecArray | null;

  while ((match = entryRegex.exec(xml)) !== null && videos.length < 15) {
    const block = match[1];
    const vid = block.match(/<yt:videoId>([^<]+)<\/yt:videoId>/i)?.[1]?.trim() || '';
    const titleRaw = block.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || '';
    const pub = block.match(/<published>([^<]+)<\/published>/i)?.[1]?.trim() || '';
    const viewsStr = block.match(/<media:statistics[^>]*views=["'](\d+)["']/i)?.[1];
    const descRaw = block.match(/<media:description>([\s\S]*?)<\/media:description>/i)?.[1] || '';
    const linkHref = block.match(/<link[^>]*href=["']([^"']+)["']/i)?.[1] || '';
    const cleanTitle = decodeEntities(titleRaw);
    const cleanDesc = decodeEntities(descRaw);
    const isShort =
      /\/shorts\//i.test(linkHref) ||
      /#shorts\b/i.test(`${cleanTitle} ${cleanDesc}`);
    const linkUrl = vid
      ? isShort
        ? `https://www.youtube.com/shorts/${vid}`
        : `https://www.youtube.com/watch?v=${vid}`
      : linkHref;

    if (cleanTitle && linkUrl) {
      videos.push({
        title: cleanTitle,
        videoId: vid,
        url: linkUrl,
        publishedAt: pub,
        views: viewsStr ? Number(viewsStr) : null,
        descriptionExcerpt: cleanDesc.slice(0, 260),
        isShort,
      });
    }
  }

  return { feedChannelName, videos };
}

export interface YouTubeChannelSnapshot {
  channelId: string | null;
  channelTitle: string;
  channelUrl: string;
  handle?: string;
  description: string;
  keywords: string;
  avatarUrl?: string;
  recentVideos: YouTubeRecentVideo[];
  avgViewsRecentUploads: number | null;
  avgUploadIntervalDays: number | null;
  dominantFormatGuess: 'shorts' | 'long' | 'hybrid';
}

export async function fetchYouTubeChannelSnapshot(
  rawInput: string,
): Promise<YouTubeChannelSnapshot> {
  const normalized = normalizeYouTubeChannelUrl(rawInput);
  if (!normalized.ok) {
    throw new YouTubeChannelValidationError(normalized.error, 400);
  }

  let currentUrl = new URL(normalized.url);
  let res: Response | null = null;

  for (let hop = 0; hop < 4; hop++) {
    res = await fetch(currentUrl.toString(), {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9,bn;q=0.8',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        Cookie: 'CONSENT=YES+cb.20210328-17-p0.en+FX+678;',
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

  if (!res) {
    throw new YouTubeChannelValidationError('Could not reach YouTube to inspect this channel.', 502);
  }
  if (res.status === 404) {
    throw new YouTubeChannelValidationError(
      'YouTube returned 404 — verify the channel URL or @handle exists and is public.',
      404,
    );
  }

  const html = (await res.text()).slice(0, 1_800_000);
  let channelId: string | null = null;

  const pathChannelMatch = currentUrl.pathname.match(/\/channel\/(UC[a-zA-Z0-9_-]{18,})/);
  if (pathChannelMatch) {
    channelId = pathChannelMatch[1];
  }
  if (!channelId) {
    const cidMatch =
      html.match(/https:\/\/www\.youtube\.com\/feeds\/videos\.xml\?channel_id=(UC[a-zA-Z0-9_-]{18,})/) ||
      html.match(/"browseId"\s*:\s*"(UC[a-zA-Z0-9_-]{18,})"/) ||
      html.match(/"channelId"\s*:\s*"(UC[a-zA-Z0-9_-]{18,})"/) ||
      html.match(/"externalId"\s*:\s*"(UC[a-zA-Z0-9_-]{18,})"/) ||
      html.match(/channel_id=(UC[a-zA-Z0-9_-]{18,})/);
    if (cidMatch) channelId = cidMatch[1];
  }

  let oembedAuthorName: string | undefined;
  let oembedAuthorUrl: string | undefined;
  if (
    currentUrl.pathname.includes('/watch') ||
    currentUrl.pathname.includes('/shorts/') ||
    currentUrl.hostname.includes('youtu.be')
  ) {
    try {
      const oeRes = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(currentUrl.toString())}&format=json`,
        { signal: AbortSignal.timeout(4500) },
      );
      if (oeRes.ok) {
        const oe = (await oeRes.json()) as { author_name?: string; author_url?: string };
        oembedAuthorName = oe.author_name;
        oembedAuthorUrl = oe.author_url;
        if (!channelId && oe.author_url) {
          const chCheck = isSafePublicHttpUrl(oe.author_url);
          if (chCheck.ok) {
            const chRes = await fetch(chCheck.url.toString(), {
              signal: AbortSignal.timeout(5000),
              headers: { 'User-Agent': 'Mozilla/5.0' },
            });
            if (chRes.ok) {
              const chHtml = (await chRes.text()).slice(0, 700_000);
              const m =
                chHtml.match(/"externalId"\s*:\s*"(UC[a-zA-Z0-9_-]{18,})"/) ||
                chHtml.match(/"channelId"\s*:\s*"(UC[a-zA-Z0-9_-]{18,})"/) ||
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

  let feedChannelName: string | undefined;
  let videos: YouTubeRecentVideo[] = [];

  if (channelId) {
    try {
      const rssRes = await fetch(
        `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`,
        { signal: AbortSignal.timeout(5500) },
      );
      if (rssRes.ok) {
        const xml = await rssRes.text();
        const parsedFeed = parseYouTubeAtomFeed(xml);
        feedChannelName = parsedFeed.feedChannelName;
        videos = parsedFeed.videos;
      }
    } catch {
      // Keep HTML extracted metadata
    }
  }

  const ogTitle = html.match(/property=["']og:title["'][^>]*content=["']([^"']+)["']/i)?.[1];
  const titleTag = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  const metaDesc =
    html.match(/property=["']og:description["'][^>]*content=["']([^"']*)["']/i)?.[1] ||
    html.match(/name=["']description["'][^>]*content=["']([^"']*)["']/i)?.[1] ||
    '';
  const keywords = html.match(/name=["']keywords["'][^>]*content=["']([^"']*)["']/i)?.[1] || '';
  const ogImage = html.match(/property=["']og:image["'][^>]*content=["']([^"']+)["']/i)?.[1];
  const canonicalMatch = html.match(/<link[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["']/i)?.[1];
  const vanityMatch = html.match(/"vanityChannelUrl"\s*:\s*"https?:\/\/www\.youtube\.com\/(@[^"]+)"/i)?.[1];

  const resolvedTitle =
    feedChannelName ||
    (ogTitle ? decodeEntities(ogTitle) : undefined) ||
    oembedAuthorName ||
    (titleTag ? decodeEntities(titleTag).replace(/\s*-\s*YouTube$/i, '') : undefined) ||
    normalized.handle ||
    '';

  if (
    !channelId &&
    videos.length === 0 &&
    (!resolvedTitle || /^youtube$/i.test(resolvedTitle) || /404 not found/i.test(resolvedTitle))
  ) {
    throw new YouTubeChannelValidationError(
      'Unable to locate a public YouTube channel from that link. Try the direct @handle or /channel/UC... URL.',
      404,
    );
  }

  const validViews = videos
    .map((v) => v.views)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const avgViewsRecentUploads =
    validViews.length > 0
      ? Math.round(validViews.reduce((sum, n) => sum + n, 0) / validViews.length)
      : null;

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

  const shortsCount = videos.filter((v) => v.isShort).length;
  const dominantFormatGuess: 'shorts' | 'long' | 'hybrid' =
    videos.length === 0
      ? 'hybrid'
      : shortsCount / videos.length >= 0.65
        ? 'shorts'
        : shortsCount === 0
          ? 'long'
          : 'hybrid';

  const resolvedChannelUrl =
    oembedAuthorUrl ||
    (vanityMatch ? `https://www.youtube.com/${vanityMatch}` : undefined) ||
    (normalized.handle ? `https://www.youtube.com/${normalized.handle}` : undefined) ||
    (channelId ? `https://www.youtube.com/channel/${channelId}` : canonicalMatch || normalized.url);

  let safeAvatarUrl: string | undefined;
  if (ogImage) {
    const imgCheck = isSafePublicHttpUrl(ogImage);
    if (imgCheck.ok) safeAvatarUrl = imgCheck.url.toString();
  }

  return {
    channelId,
    channelTitle: resolvedTitle.slice(0, 140),
    channelUrl: resolvedChannelUrl,
    handle: normalized.handle || vanityMatch,
    description: decodeEntities(metaDesc).slice(0, 900),
    keywords: decodeEntities(keywords).slice(0, 400),
    avatarUrl: safeAvatarUrl,
    recentVideos: videos,
    avgViewsRecentUploads,
    avgUploadIntervalDays,
    dominantFormatGuess,
  };
}

function parseModelJson<T>(rawText: string): T {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  return JSON.parse(cleaned) as T;
}

export async function cloneYouTubeChannelWithAi(
  rawUrl: string,
  signal?: AbortSignal,
): Promise<{
  profile: YouTubeChannelProfile;
  modelUsed: string;
  usage: { inputTokens: number | null; outputTokens: number | null };
}> {
  const snapshot = await fetchYouTubeChannelSnapshot(rawUrl);

  // Pull fast live trend signals related to the channel & its top keywords in parallel
  const trendQuery = [snapshot.channelTitle, snapshot.keywords.split(',').slice(0, 3).join(' ')]
    .filter(Boolean)
    .join(' ')
    .slice(0, 140);
  const liveTrends = await Promise.race([
    searchWebSources(trendQuery || snapshot.channelTitle),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 3200)),
  ]).catch(() => null);

  const videosDigest = snapshot.recentVideos
    .map(
      (v, idx) =>
        `${idx + 1}. "${v.title}" (${v.isShort ? 'Short' : 'Video'}, views: ${v.views ?? 'N/A'}, date: ${v.publishedAt.slice(0, 10)}) — ${v.descriptionExcerpt.slice(0, 120)}`,
    )
    .join('\n');

  const prompt = [
    `Analyze and CLONE this real YouTube channel into an actionable Growth DNA Profile & Viral Niche Radar.`,
    `Channel Title: ${snapshot.channelTitle}`,
    `Channel Handle/URL: ${snapshot.handle || snapshot.channelUrl}`,
    `Channel Description: ${snapshot.description || 'Not provided in channel bio.'}`,
    `Meta Keywords: ${snapshot.keywords || 'None listed'}`,
    `Observed Avg Views (recent uploads): ${snapshot.avgViewsRecentUploads ?? 'Unavailable'}`,
    `Observed Upload Interval (days): ${snapshot.avgUploadIntervalDays ?? 'Unavailable'}`,
    `Format Mix Hint: ${snapshot.dominantFormatGuess}`,
    snapshot.recentVideos.length > 0
      ? `Latest Observed Uploads (real feed):\n${videosDigest}`
      : 'No public RSS upload items exposed; infer carefully from channel title, description, handle, and web context without fabricating past video stats.',
    liveTrends?.ok
      ? `Live Web / Niche Context:\n${JSON.stringify(liveTrends.payload).slice(0, 3500)}`
      : '',
    `Requirements:`,
    `1. Deeply reverse-engineer the creator's exact Voice, Pacing, Hook Signature, Target Audience Persona, and Language (if Bengali/Banglish creator, detect Bengali/Banglish naturally).`,
    `2. Identify 3–4 concrete Winning Patterns from what they already publish, and 3–4 Growth Bottlenecks holding back CTR/AVD/viral breakout.`,
    `3. Discover 6 HIGHEST-VIRAL-POTENTIAL Topic Opportunities inside this exact niche (mix of 'shorts' and 'long' prioritized for explosive algorithm discovery, curiosity gaps, emotional stakes, and trend momentum right now in ${new Date().getFullYear()}).`,
    `4. Never invent fake subscriber metrics. Keep every viral topic hyper-specific, clickable, and tailored to this channel's DNA.`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const ai = getAiClient();
  let modelUsed: string = CLAVION_MODELS.primary;

  const response = await generateContentWithModelFallback(
    CLAVION_FALLBACK_MODELS.structuredChain,
    (model, attemptSignal) =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          abortSignal:
            signal && attemptSignal
              ? AbortSignal.any([signal, attemptSignal])
              : attemptSignal || signal,
          systemInstruction:
            'You are an Elite YouTube Growth Architect & Algorithm Strategist (MrBeast/Veritasium-tier retention analyst). Return strict JSON matching the schema.',
          ...(supportsThinkingModel(model)
            ? { thinkingConfig: { thinkingLevel: clampThinkingLevelForModel(model, ThinkingLevel.MEDIUM) } }
            : {}),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              coreNiche: { type: Type.STRING },
              subNiches: { type: Type.ARRAY, items: { type: Type.STRING } },
              detectedLanguage: { type: Type.STRING },
              audiencePersona: { type: Type.STRING },
              voiceAndHookSignature: { type: Type.STRING },
              winningPatterns: { type: Type.ARRAY, items: { type: Type.STRING } },
              growthBottlenecks: { type: Type.ARRAY, items: { type: Type.STRING } },
              dominantFormat: { type: Type.STRING, enum: ['shorts', 'long', 'hybrid'] },
              viralTopics: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    subNiche: { type: Type.STRING },
                    recommendedFormat: { type: Type.STRING, enum: ['shorts', 'long'] },
                    viralScore: { type: Type.INTEGER },
                    hookAngle: { type: Type.STRING },
                    whyItWorks: { type: Type.STRING },
                    searchKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                  required: [
                    'title',
                    'subNiche',
                    'recommendedFormat',
                    'viralScore',
                    'hookAngle',
                    'whyItWorks',
                    'searchKeywords',
                  ],
                },
              },
            },
            required: [
              'coreNiche',
              'subNiches',
              'detectedLanguage',
              'audiencePersona',
              'voiceAndHookSignature',
              'winningPatterns',
              'growthBottlenecks',
              'dominantFormat',
              'viralTopics',
            ],
          },
        },
      }),
    (m) => {
      modelUsed = m;
    },
    16_000,
  );

  const parsed = parseModelJson<{
    coreNiche?: string;
    subNiches?: string[];
    detectedLanguage?: string;
    audiencePersona?: string;
    voiceAndHookSignature?: string;
    winningPatterns?: string[];
    growthBottlenecks?: string[];
    dominantFormat?: 'shorts' | 'long' | 'hybrid';
    viralTopics?: Array<{
      title?: string;
      subNiche?: string;
      recommendedFormat?: 'shorts' | 'long';
      viralScore?: number;
      hookAngle?: string;
      whyItWorks?: string;
      searchKeywords?: string[];
    }>;
  }>(response.text ?? '{}');

  const viralTopics: YouTubeViralTopic[] = (parsed.viralTopics ?? [])
    .slice(0, 8)
    .map((t, idx) => ({
      id: `vt_${idx + 1}`,
      title: String(t.title || `Viral Angle ${idx + 1}`).slice(0, 160),
      subNiche: String(t.subNiche || parsed.coreNiche || 'Core Niche').slice(0, 80),
      recommendedFormat: t.recommendedFormat === 'shorts' ? 'shorts' : 'long',
      viralScore: Math.max(60, Math.min(99, Math.round(Number(t.viralScore ?? 88)))),
      hookAngle: String(t.hookAngle || '').slice(0, 260),
      whyItWorks: String(t.whyItWorks || '').slice(0, 340),
      searchKeywords: Array.isArray(t.searchKeywords)
        ? t.searchKeywords.map((k) => String(k)).slice(0, 6)
        : [],
    }));

  const profile: YouTubeChannelProfile = {
    channelId: snapshot.channelId,
    channelTitle: snapshot.channelTitle,
    channelUrl: snapshot.channelUrl,
    handle: snapshot.handle,
    description: snapshot.description,
    avatarUrl: snapshot.avatarUrl,
    coreNiche: String(parsed.coreNiche || 'Creator & Digital Storytelling').slice(0, 140),
    subNiches: (parsed.subNiches ?? []).map((s) => String(s).slice(0, 80)).slice(0, 6),
    detectedLanguage: String(parsed.detectedLanguage || 'English').slice(0, 60),
    audiencePersona: String(parsed.audiencePersona || '').slice(0, 320),
    voiceAndHookSignature: String(parsed.voiceAndHookSignature || '').slice(0, 360),
    winningPatterns: (parsed.winningPatterns ?? []).map((s) => String(s).slice(0, 220)).slice(0, 5),
    growthBottlenecks: (parsed.growthBottlenecks ?? []).map((s) => String(s).slice(0, 220)).slice(0, 5),
    dominantFormat:
      parsed.dominantFormat === 'shorts' || parsed.dominantFormat === 'long'
        ? parsed.dominantFormat
        : snapshot.dominantFormatGuess,
    recentVideos: snapshot.recentVideos.slice(0, 12),
    avgViewsRecentUploads: snapshot.avgViewsRecentUploads,
    avgUploadIntervalDays: snapshot.avgUploadIntervalDays,
    viralTopics,
    clonedAtMs: Date.now(),
  };

  const usageMeta = (response as { usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number } }).usageMetadata;
  return {
    profile,
    modelUsed,
    usage: {
      inputTokens: typeof usageMeta?.promptTokenCount === 'number' ? usageMeta.promptTokenCount : null,
      outputTokens: typeof usageMeta?.candidatesTokenCount === 'number' ? usageMeta.candidatesTokenCount : null,
    },
  };
}

export async function produceYouTubeVideoPackage(params: {
  channelProfile?: Partial<YouTubeChannelProfile>;
  topic: string;
  format: 'shorts' | 'long';
  promptType: YouTubePromptType;
  visualStyle: string;
  language: string;
  customDemand?: string;
  signal?: AbortSignal;
}): Promise<{
  production: YouTubeProductionPackage;
  modelUsed: string;
  usage: { inputTokens: number | null; outputTokens: number | null };
}> {
  const format = params.format === 'shorts' ? 'shorts' : 'long';
  const promptType: YouTubePromptType =
    params.promptType === 'image' || params.promptType === 'video' ? params.promptType : 'both';
  const aspectRatio = format === 'shorts' ? '9:16 vertical' : '16:9 widescreen cinematic';
  const targetLanguage =
    params.language && params.language !== 'auto'
      ? params.language
      : params.channelProfile?.detectedLanguage || 'English';

  const channelSummary = params.channelProfile?.channelTitle
    ? [
        `Cloned Channel: ${params.channelProfile.channelTitle} (${params.channelProfile.channelUrl || ''})`,
        `Core Niche: ${params.channelProfile.coreNiche || 'N/A'}`,
        `Voice & Hook Signature: ${params.channelProfile.voiceAndHookSignature || 'High-tension engaging storytelling'}`,
        `Target Audience: ${params.channelProfile.audiencePersona || 'General curious viewers'}`,
        params.channelProfile.recentVideos?.length
          ? `Recent Channel Titles: ${params.channelProfile.recentVideos
              .slice(0, 5)
              .map((v) => `"${v.title}"`)
              .join(', ')}`
          : '',
      ]
        .filter(Boolean)
        .join('\n')
    : 'Standalone Creator Channel — engineer maximum retention and clarity.';

  const sceneCountSpec =
    format === 'shorts'
      ? '6 to 8 fast-paced, kinetic scenes totaling 45–58 seconds (~115–155 spoken words), ending with a seamless loop bridge back to the very first word of Scene 1.'
      : '8 to 12 full storyboard scenes spanning an 8–12 minute high-retention YouTube video (~1,200–1,600 spoken words across fullScriptMarkdown, with rich concrete proof, micro-cliffhangers between chapters, and dramatic payoff).';

  const promptSpec =
    promptType === 'image'
      ? `USER DEMAND = IMAGE PROMPTS ONLY: Populate imagePrompt on every single scene with ultra-detailed AI still generation directions (subject, pose/expression, atmosphere, lighting, lens focal length, texture, color grade, ${aspectRatio}, no text inside image). Leave videoPrompt as empty string "".`
      : promptType === 'video'
        ? `USER DEMAND = AI VIDEO PROMPTS ONLY: Populate videoPrompt on every single scene with cinematic AI motion video directions for Veo/Kling/Runway/Sora (exact camera motion like dolly-in/whip-pan/tracking shot, physical motion, particle/fog/light shifts, 24fps film cadence, ${aspectRatio}). Leave imagePrompt as empty string "".`
        : `USER DEMAND = BOTH IMAGE + VIDEO PROMPTS: Populate BOTH imagePrompt (anchor keyframe still) AND videoPrompt (motion trajectory for Veo/Kling/Runway) cleanly on every scene calibrated to ${aspectRatio}.`;

  const prompt = [
    channelSummary,
    `TARGET TOPIC: ${params.topic}`,
    `FORMAT: ${format === 'shorts' ? 'YouTube Shorts (Vertical High-Velocity Retention)' : 'YouTube Long-Form (Deep High-Retention Documentary/Story)'}`,
    `SCRIPT SPOKEN LANGUAGE: ${targetLanguage} (If Bengali/বাংলা, write natural idiomatic conversational spoken Bangla — NOT stiff bookish translation; if Banglish, write natural spoken creator Banglish; if English, write punchy cinematic spoken English).`,
    `VISUAL ART DIRECTION: ${params.visualStyle}`,
    params.customDemand ? `CREATOR SPECIAL DEMANDS: ${params.customDemand}` : '',
    `SCRIPT CRAFT MANDATE (EXCEED GENERIC AI WRITING):`,
    `- ZERO AI FLUFF: Strictly forbid generic openers ("In today's video", "Have you ever wondered", "Welcome back", "আজকের ভিডিওতে আমরা জানবো"). Start Scene 1 mid-action with a visceral contradiction, shocking fact, or unresolved tension inside the first 2.5 seconds.`,
    `- Provide 3 alternative Scroll-Stopper Hook styles in hookVariations (Curiosity Gap, Extreme Stakes/Shock, Uncomfortable Truth).`,
    `- Scene Pacing: ${sceneCountSpec}`,
    `- Put ONLY pure speakable words inside each scene's voiceoverLine (NO bracketed SFX, NO labels like "Narrator:") so the user can send it directly to Text-to-Speech MP3.`,
    `- Put delivery pacing, sound design ([WHOOSH], [SUB BASS], [BEAT PAUSE]), and visual direction in deliveryAndSfxCue, plus punchy 2-5 word kinetic captions in onScreenText.`,
    `- Build fullScriptMarkdown as the complete master script (for Long-Form, include the full expanded word-for-word spoken paragraphs + chapter headers + production cues — never abbreviate or say "[continue here]").`,
    promptSpec,
    `METADATA PACKAGE MANDATE:`,
    `- 5 viral high-CTR titles (curiosity, contrast, authority, urgency, story angles) — written in ${targetLanguage} or channel's title script.`,
    `- Compelling SEO Description (first 150 chars hook above fold, natural keyword density, timestamps).`,
    `- 15–20 high-intent YouTube search Tags + 4–5 Hashtags.`,
    `- 1 algorithm-boosting Pinned Comment sparking viewer debate/replies.`,
    `- Timestamped Chapters matching the script.`,
    `- 2 High-CTR Thumbnail Concepts with focal visual layout, max 3-word bold overlay text, and ready-to-paste Thumbnail Image Prompt.`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const ai = getAiClient();
  let modelUsed: string = CLAVION_MODELS.primary;

  const response = await generateContentWithModelFallback(
    CLAVION_FALLBACK_MODELS.structuredChain,
    (model, attemptSignal) =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          abortSignal:
            params.signal && attemptSignal
              ? AbortSignal.any([params.signal, attemptSignal])
              : attemptSignal || params.signal,
          systemInstruction:
            'You are the Chief Scriptwriter, Showrunner, AI Cinematographer, and YouTube Packaging Strategist for top 0.1% viral creators. Return strictly valid JSON matching the schema with zero generic filler.',
          ...(supportsThinkingModel(model)
            ? { thinkingConfig: { thinkingLevel: clampThinkingLevelForModel(model, ThinkingLevel.HIGH) } }
            : {}),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              estimatedDuration: { type: Type.STRING },
              hookVariations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    style: { type: Type.STRING },
                    hookLine: { type: Type.STRING },
                  },
                  required: ['style', 'hookLine'],
                },
              },
              fullScriptMarkdown: { type: Type.STRING },
              scenes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    sceneNumber: { type: Type.INTEGER },
                    timecode: { type: Type.STRING },
                    sectionLabel: { type: Type.STRING },
                    voiceoverLine: { type: Type.STRING },
                    deliveryAndSfxCue: { type: Type.STRING },
                    onScreenText: { type: Type.STRING },
                    imagePrompt: { type: Type.STRING },
                    videoPrompt: { type: Type.STRING },
                  },
                  required: [
                    'sceneNumber',
                    'timecode',
                    'sectionLabel',
                    'voiceoverLine',
                    'deliveryAndSfxCue',
                    'onScreenText',
                  ],
                },
              },
              metadata: {
                type: Type.OBJECT,
                properties: {
                  viralTitles: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING },
                        angle: { type: Type.STRING },
                        ctrReason: { type: Type.STRING },
                      },
                      required: ['title', 'angle', 'ctrReason'],
                    },
                  },
                  seoDescription: { type: Type.STRING },
                  tags: { type: Type.ARRAY, items: { type: Type.STRING } },
                  hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
                  pinnedComment: { type: Type.STRING },
                  chapters: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        timestamp: { type: Type.STRING },
                        label: { type: Type.STRING },
                      },
                      required: ['timestamp', 'label'],
                    },
                  },
                  thumbnailConcepts: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        conceptTitle: { type: Type.STRING },
                        overlayText: { type: Type.STRING },
                        composition: { type: Type.STRING },
                        thumbnailImagePrompt: { type: Type.STRING },
                      },
                      required: [
                        'conceptTitle',
                        'overlayText',
                        'composition',
                        'thumbnailImagePrompt',
                      ],
                    },
                  },
                },
                required: [
                  'viralTitles',
                  'seoDescription',
                  'tags',
                  'hashtags',
                  'pinnedComment',
                  'chapters',
                  'thumbnailConcepts',
                ],
              },
            },
            required: ['estimatedDuration', 'hookVariations', 'fullScriptMarkdown', 'scenes', 'metadata'],
          },
        },
      }),
    (m) => {
      modelUsed = m;
    },
    20_000,
  );

  const parsed = parseModelJson<{
    estimatedDuration?: string;
    hookVariations?: Array<{ style?: string; hookLine?: string }>;
    fullScriptMarkdown?: string;
    scenes?: Array<Partial<YouTubeProductionScene>>;
    metadata?: Partial<YouTubeMetadataPackage>;
  }>(response.text ?? '{}');

  const scenes: YouTubeProductionScene[] = (parsed.scenes ?? []).map((sc, idx) => {
    const cleanImg = typeof sc.imagePrompt === 'string' ? sc.imagePrompt.trim() : '';
    const cleanVid = typeof sc.videoPrompt === 'string' ? sc.videoPrompt.trim() : '';
    return {
      sceneNumber: typeof sc.sceneNumber === 'number' ? sc.sceneNumber : idx + 1,
      timecode: String(sc.timecode || `00:${String(idx * 6).padStart(2, '0')}`).slice(0, 32),
      sectionLabel: String(sc.sectionLabel || `Scene ${idx + 1}`).slice(0, 80),
      voiceoverLine: String(sc.voiceoverLine || '').trim(),
      deliveryAndSfxCue: String(sc.deliveryAndSfxCue || '').trim(),
      onScreenText: String(sc.onScreenText || '').trim(),
      ...(promptType === 'image' || promptType === 'both' ? { imagePrompt: cleanImg } : {}),
      ...(promptType === 'video' || promptType === 'both' ? { videoPrompt: cleanVid } : {}),
    };
  });

  const cleanVoiceoverText = scenes
    .map((s) => s.voiceoverLine.replace(/\[[^\]]+\]/g, '').trim())
    .filter(Boolean)
    .join(' ')
    .slice(0, 4450);

  const metaRaw = parsed.metadata ?? {};
  const metadata: YouTubeMetadataPackage = {
    viralTitles: (metaRaw.viralTitles ?? []).slice(0, 6).map((t) => ({
      title: String(t?.title || '').trim(),
      angle: String(t?.angle || 'Curiosity').trim(),
      ctrReason: String(t?.ctrReason || '').trim(),
    })),
    seoDescription: String(metaRaw.seoDescription || '').trim(),
    tags: (metaRaw.tags ?? []).map((tag) => String(tag).trim()).filter(Boolean).slice(0, 25),
    hashtags: (metaRaw.hashtags ?? [])
      .map((h) => {
        const s = String(h).trim().replace(/\s+/g, '');
        return s.startsWith('#') ? s : `#${s}`;
      })
      .filter((h) => h.length > 1)
      .slice(0, 8),
    pinnedComment: String(metaRaw.pinnedComment || '').trim(),
    chapters: (metaRaw.chapters ?? []).slice(0, 20).map((c) => ({
      timestamp: String(c?.timestamp || '00:00').trim(),
      label: String(c?.label || '').trim(),
    })),
    thumbnailConcepts: (metaRaw.thumbnailConcepts ?? []).slice(0, 3).map((th) => ({
      conceptTitle: String(th?.conceptTitle || 'Thumbnail Concept').trim(),
      overlayText: String(th?.overlayText || '').trim(),
      composition: String(th?.composition || '').trim(),
      thumbnailImagePrompt: String(th?.thumbnailImagePrompt || '').trim(),
    })),
  };

  const production: YouTubeProductionPackage = {
    topic: params.topic,
    format,
    promptType,
    language: targetLanguage,
    visualStyle: params.visualStyle,
    estimatedDuration: String(parsed.estimatedDuration || (format === 'shorts' ? '52 sec' : '9 min')).slice(0, 40),
    hookVariations: (parsed.hookVariations ?? []).slice(0, 4).map((h) => ({
      style: String(h?.style || 'Hook').trim(),
      hookLine: String(h?.hookLine || '').trim(),
    })),
    fullScriptMarkdown: String(parsed.fullScriptMarkdown || '').trim(),
    cleanVoiceoverText,
    scenes,
    metadata,
    generatedAtMs: Date.now(),
  };

  const usageMeta = (response as { usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number } }).usageMetadata;
  return {
    production,
    modelUsed,
    usage: {
      inputTokens: typeof usageMeta?.promptTokenCount === 'number' ? usageMeta.promptTokenCount : null,
      outputTokens: typeof usageMeta?.candidatesTokenCount === 'number' ? usageMeta.candidatesTokenCount : null,
    },
  };
}
