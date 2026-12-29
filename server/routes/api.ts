import crypto from 'crypto';
import express, { type Request, type Response } from 'express';
import { Modality, ThinkingLevel, Type } from '@google/genai';
import type {
  ApexMetaRule,
  AttachmentPayload,
  CouncilStreamEvent,
  DecisionAuditResult,
  FactoryStreamEvent,
  FrontierStreamEvent,
  FrontierThinkingDepth,
  FrontierToolProfile,
  IntelligenceMode,
  MemoryCategory,
  RecentThreadContext,
  ResponseStyle,
  SearchFocus,
  StreamEvent,
  ToolPreset,
  VoiceCatalogItem,
  YouTubeAssistantContext,
  YouTubeChannelProfile,
  YouTubePromptType,
} from '../../src/types/clavion.ts';
import {
  runAdversarialCouncilStream,
  runOneClickFactoryStream,
} from '../ai/autopilot.ts';
import { runFrontierInteractionStream } from '../ai/frontier.ts';
import { getAuditTrailSummary } from '../ai/cognitiveGuard.ts';
import {
  COMMAND_REGISTRY_VERSION,
  DEFAULT_GLOBAL_MODE_VISUAL_SYSTEM,
  buildModeUiPreviewMarkdown,
  detectInvalidLeadingCommand,
  detectInvalidModeUiSubcommand,
  getCommandRegistrySnapshot,
  parseModeUiCommand,
} from '../../src/lib/commandRegistry.ts';
import {
  buildModeSyncPayload,
  deriveGlobalVisualFromHistory,
  deriveHistoryModeState,
  resolvePersistentModeState,
} from '../../src/lib/persistentMode.ts';
import {
  CLAVION_FALLBACK_MODELS,
  CLAVION_MODELS,
  clampThinkingLevelForModel,
  generateContentWithModelFallback,
  getAiClient,
  getAllModelCircuitStates,
  getDecisionsClient,
  getLiveClient,
  getTranscribeClient,
  getTtsClient,
  supportsBuiltInSearchModel,
  supportsFunctionCallingModel,
  supportsThinkingModel,
} from '../ai/config.ts';
import {
  extractUrls,
  generateConversationTitle,
  runClavionStream,
  type HistoryTurn,
  type MemoryContextItem,
} from '../ai/engine.ts';
import {
  concatWavBuffers,
  convertWavToMp3Buffer,
  splitTextIntoTtsChunks,
  wrapPcmToWavBuffer,
} from '../ai/audioCodec.ts';
import { analyzeCodeAndSecurity, fetchWebpageContent, searchWebSources } from '../ai/tools.ts';
import {
  YouTubeChannelValidationError,
  cloneYouTubeChannelWithAi,
  normalizeYouTubeChannelUrl,
  produceYouTubeVideoPackage,
} from '../ai/youtube.ts';
import { produceAiVideoEditProject } from '../ai/videoEditor.ts';
import {
  compileProjectToHyperframesHtml,
  getHyperframesCatalog,
} from '../ai/hyperframesCompiler.ts';
import {
  auditContentSafety,
  extractMetaLearningLesson,
  generateSyntheticDataset,
  getApexHealthSnapshot,
  healAllCircuits,
  predictNextUserNeeds,
  rankMemoriesWithVectorNetwork,
  runNextGenDagSolve,
} from '../ai/apexCore.ts';
import {
  getApkDistributionStatus,
  getConfiguredExternalApkUrl,
  resolveLocalApkFilePath,
} from '../store/apkDistribution.ts';
import {
  getClientIp,
  requireAuthenticatedUser,
  resolveOptionalUser,
  type AuthenticatedAdminRequest,
} from '../auth/adminMiddleware.ts';
import {
  checkUserAccessAndQuota,
  recordAiUsageEvent,
  recordOperationalEvent,
  upsertVerifiedUserSession,
} from '../store/biStore.ts';

const router = express.Router();

const ALLOWED_MODES = new Set<IntelligenceMode>([
  'auto',
  'deep_think',
  'research',
  'expert',
  'creative',
  'study',
]);

const ALLOWED_TOOL_PRESETS = new Set<ToolPreset>(['auto', 'search', 'python', 'maps']);

const ALLOWED_RESPONSE_STYLES = new Set<ResponseStyle>([
  'balanced',
  'concise',
  'explanatory',
  'formal',
  'direct',
]);

const ALLOWED_SEARCH_FOCUSES = new Set<SearchFocus>([
  'all',
  'academic',
  'code_docs',
  'news',
]);

const ALLOWED_ATTACHMENT_MIMES = new Set<string>([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
]);

const MAX_ATTACHMENTS = 50;
const MAX_SINGLE_FILE_BYTES = 25 * 1024 * 1024;
const MAX_TOTAL_BINARY_BYTES = 250 * 1024 * 1024;
const BASE64_PATTERN = /^[A-Za-z0-9+/=\s]+$/;

// Bounded sliding-window in-memory rate limiter per IP
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const ttsRestCooldownUntilMs = new Map<string, number>();

function checkRateLimit(req: Request, maxRequests: number, windowMs: number): boolean {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const bucketKey = `${ip}:${req.path}`;
  const now = Date.now();

  if (rateBuckets.size > 400) {
    for (const [key, entry] of rateBuckets.entries()) {
      if (now > entry.resetAt) {
        rateBuckets.delete(key);
      }
    }
  }

  const bucket = rateBuckets.get(bucketKey);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(bucketKey, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= maxRequests) {
    recordOperationalEvent({
      category: 'rate_limit',
      severity: 'warning',
      ipAddress: ip,
      endpoint: req.originalUrl,
      message: `In-memory route rate limit exceeded (${maxRequests}/${Math.round(windowMs / 1000)}s).`,
    });
    return false;
  }
  bucket.count += 1;
  return true;
}

function getClientRequestId(req: Request): string {
  const raw = req.headers['x-request-id'];
  if (typeof raw === 'string' && /^[a-zA-Z0-9_-]{8,120}$/.test(raw.trim())) {
    return raw.trim();
  }
  return `req_${crypto.randomUUID()}`;
}

function extractUsageMeta(response: unknown): {
  inputTokens: number | null;
  outputTokens: number | null;
  cachedTokens: number | null;
  thinkingTokens: number | null;
  usageAvailable: boolean;
} {
  const meta = (
    response as {
      usageMetadata?: {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
        cachedContentTokenCount?: number;
        thoughtsTokenCount?: number;
      };
    } | null
  )?.usageMetadata;
  if (!meta) {
    return {
      inputTokens: null,
      outputTokens: null,
      cachedTokens: null,
      thinkingTokens: null,
      usageAvailable: false,
    };
  }
  return {
    inputTokens: typeof meta.promptTokenCount === 'number' ? meta.promptTokenCount : 0,
    outputTokens: typeof meta.candidatesTokenCount === 'number' ? meta.candidatesTokenCount : 0,
    cachedTokens: typeof meta.cachedContentTokenCount === 'number' ? meta.cachedContentTokenCount : 0,
    thinkingTokens: typeof meta.thoughtsTokenCount === 'number' ? meta.thoughtsTokenCount : 0,
    usageAvailable: true,
  };
}

async function prepareAiExecution(
  req: Request,
  model: string,
  mode: string,
): Promise<
  | {
      allowed: true;
      requestId: string;
      userId: string;
      isGuest: boolean;
      ip: string;
    }
  | {
      allowed: false;
      statusCode: number;
      error: string;
    }
> {
  const ip = getClientIp(req);
  const requestId = getClientRequestId(req);
  const resolved = await resolveOptionalUser(req);

  if (resolved.user) {
    upsertVerifiedUserSession(resolved.user, { ipAddress: ip, recordLoginEvent: false });
  }

  const userId = resolved.user ? resolved.user.uid : `guest:${ip}`;
  const isGuest = !resolved.user;

  const access = checkUserAccessAndQuota({
    uid: resolved.user?.uid ?? null,
    guestKey: userId,
    model,
  });

  if (!access.allowed) {
    const status = access.errorCategory === 'quota_exceeded' ? 'quota_blocked' : 'failed';
    recordAiUsageEvent({
      requestId,
      userId,
      isGuest,
      endpoint: req.originalUrl,
      model,
      mode,
      status,
      inputTokens: null,
      outputTokens: null,
      usageAvailable: false,
      durationMs: 0,
      errorCategory: access.errorCategory || 'access_denied',
      errorMessage: access.error,
    });
    recordOperationalEvent({
      category: access.errorCategory === 'quota_exceeded' ? 'rate_limit' : 'auth_failure',
      severity: 'warning',
      userId,
      ipAddress: ip,
      endpoint: req.originalUrl,
      message: access.error || 'Access denied by quota/account policy.',
    });
    return {
      allowed: false,
      statusCode: access.statusCode || 403,
      error: access.error || 'Access denied.',
    };
  }

  return {
    allowed: true,
    requestId,
    userId,
    isGuest,
    ip,
  };
}

function formatGeminiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('GEMINI_API_KEY')) {
    return {
      status: 500,
      message:
        'Server GEMINI_API_KEY is not configured. Add GEMINI_API_KEY in AI Studio Settings > Secrets (or in your host Environment Variables on Render), then redeploy/reload.',
    };
  }
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403')) {
    return {
      status: 403,
      message:
        'API key was rejected by Gemini. Verify GEMINI_API_KEY in AI Studio Settings > Secrets or your host Environment Variables.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    const zeroQuota = /limit:\s*0\b/i.test(raw) || /"quotaValue":\s*"0"/i.test(raw);
    return {
      status: 429,
      message: zeroQuota
        ? 'Gemini API quota exhausted for this key (limit: 0 or billing required). Check your API quota in Google AI Studio / Settings > Secrets.'
        : 'Rate or quota limit reached on Gemini API. Please wait a moment and try again.',
    };
  }
  if (raw.includes('UNAVAILABLE') || raw.includes('503') || raw.includes('high demand')) {
    return {
      status: 503,
      message: 'Gemini servers are experiencing temporary high demand. Please retry in a few seconds.',
    };
  }
  if (raw.includes('timed out') || raw.includes('AbortError')) {
    return {
      status: 504,
      message: 'The intelligence request timed out. Please retry.',
    };
  }
  return {
    status: 500,
    message: raw || 'An unexpected error occurred while contacting Gemini.',
  };
}

function validateAttachments(raw: unknown): {
  attachments: AttachmentPayload[];
  error?: string;
} {
  if (raw === undefined || raw === null) return { attachments: [] };
  if (!Array.isArray(raw)) {
    return { attachments: [], error: 'Attachments must be an array.' };
  }
  if (raw.length > MAX_ATTACHMENTS) {
    return { attachments: [], error: `Maximum ${MAX_ATTACHMENTS} attachments allowed per message.` };
  }

  const validated: AttachmentPayload[] = [];
  let totalBinaryBytes = 0;

  for (const item of raw) {
    if (!item || typeof item !== 'object') {
      return { attachments: [], error: 'Malformed attachment entry.' };
    }
    const att = item as Partial<AttachmentPayload>;
    if (typeof att.name !== 'string' || !att.name.trim()) {
      return { attachments: [], error: 'Attachment name is required.' };
    }
    if (typeof att.mimeType !== 'string' || !att.mimeType.trim()) {
      return { attachments: [], error: 'Attachment mimeType is required.' };
    }
    const cleanMime = att.mimeType.split(';')[0].trim().toLowerCase();

    if (typeof att.textContent === 'string') {
      const byteEstimate = Buffer.byteLength(att.textContent, 'utf8');
      if (byteEstimate > MAX_SINGLE_FILE_BYTES) {
        return { attachments: [], error: `${att.name} exceeds the 25 MB text attachment limit.` };
      }
      validated.push({
        name: att.name.trim().slice(0, 200),
        mimeType: cleanMime.slice(0, 120),
        size:
          typeof att.size === 'number' && att.size >= 0
            ? Math.min(att.size, MAX_SINGLE_FILE_BYTES)
            : byteEstimate,
        textContent: att.textContent.slice(0, 50000),
      });
      continue;
    }

    if (typeof att.dataBase64 === 'string') {
      const compactBase64 = att.dataBase64.replace(/\s+/g, '');
      if (!compactBase64 || !BASE64_PATTERN.test(compactBase64)) {
        return { attachments: [], error: `${att.name} has invalid binary encoding.` };
      }
      const approxBytes = Math.floor((compactBase64.length * 3) / 4);
      const effectiveBytes = Math.max(approxBytes, typeof att.size === 'number' ? att.size : 0);
      if (
        effectiveBytes > MAX_SINGLE_FILE_BYTES ||
        (typeof att.size === 'number' && att.size > MAX_SINGLE_FILE_BYTES)
      ) {
        return { attachments: [], error: `${att.name} exceeds the 25 MB file size limit.` };
      }
      totalBinaryBytes += effectiveBytes;
      if (totalBinaryBytes > MAX_TOTAL_BINARY_BYTES) {
        return {
          attachments: [],
          error: 'Combined binary attachments exceed the 250 MB request limit.',
        };
      }
      validated.push({
        name: att.name.trim().slice(0, 200),
        mimeType: cleanMime,
        size: effectiveBytes,
        dataBase64: compactBase64,
      });
      continue;
    }

    return { attachments: [], error: `Attachment ${att.name} is missing content.` };
  }

  return { attachments: validated };
}

router.get('/health', (_req: Request, res: Response) => {
  res.json({ ok: true, service: 'clavion-ai' });
});

router.post(
  '/session/sync',
  requireAuthenticatedUser,
  (req: AuthenticatedAdminRequest, res: Response) => {
    const user = req.authUser!;
    upsertVerifiedUserSession(user, {
      ipAddress: getClientIp(req),
      recordLoginEvent: true,
    });
    const access = checkUserAccessAndQuota({
      uid: user.uid,
      model: CLAVION_MODELS.primary,
    });
    res.json({
      synced: true,
      uid: user.uid,
      email: user.email,
      emailVerified: user.emailVerified,
      quota: access.quota,
      allowed: access.allowed,
      restrictionReason: access.error ?? null,
    });
  },
);

router.get('/session/quota', async (req: Request, res: Response) => {
  const resolved = await resolveOptionalUser(req);
  const ip = getClientIp(req);
  const guestKey = `guest:${ip}`;
  const access = checkUserAccessAndQuota({
    uid: resolved.user?.uid ?? null,
    guestKey,
    model: CLAVION_MODELS.primary,
  });
  res.json({
    authenticated: Boolean(resolved.user),
    uid: resolved.user?.uid ?? null,
    allowed: access.allowed,
    restrictionReason: access.error ?? null,
    quota: access.quota,
  });
});

router.get('/commands/registry', (_req: Request, res: Response) => {
  res.json({
    version: COMMAND_REGISTRY_VERSION,
    global_visual_enabled: DEFAULT_GLOBAL_MODE_VISUAL_SYSTEM,
    commands: getCommandRegistrySnapshot(),
  });
});

router.get('/models', (req: Request, res: Response) => {
  if (!checkRateLimit(req, 60, 60_000)) {
    res.status(429).json({ error: 'Too many model catalog requests.' });
    return;
  }
  const circuits = new Map(getAllModelCircuitStates().map((entry) => [entry.model, entry]));
  const healthOf = (modelId: string): 'healthy' | 'recovering' | 'degraded' => {
    const state = circuits.get(modelId)?.status;
    if (state === 'open') return 'degraded';
    if (state === 'half_open') return 'recovering';
    return 'healthy';
  };
  const models = [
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
      health: 'healthy' as const,
    },
    {
      id: 'gemini-helium',
      group: 'advanced',
      label: 'Gemini Helium',
      shortLabel: 'Helium',
      badge: 'Gemini 4 Flash',
      description: 'Flagship fast engine with deep thinking, live web search, and code tools',
      capabilities: ['Thinking', 'Web search', 'Code', 'Vision'],
      supportsThinking: supportsThinkingModel('gemini-helium'),
      supportsWebSearch: supportsBuiltInSearchModel('gemini-helium'),
      supportsFunctionCalling: supportsFunctionCallingModel('gemini-helium'),
      health: healthOf('gemini-helium'),
    },
    {
      id: 'gemini-4-hydrogen',
      group: 'advanced',
      label: 'Gemini 4 Hydrogen',
      shortLabel: 'Hydrogen',
      badge: 'Preview',
      description: 'Experimental deep reasoning engine with automatic graceful fallback',
      capabilities: ['Deep think', 'Web search', 'Code'],
      supportsThinking: supportsThinkingModel('gemini-4-hydrogen'),
      supportsWebSearch: supportsBuiltInSearchModel('gemini-4-hydrogen'),
      supportsFunctionCalling: supportsFunctionCallingModel('gemini-4-hydrogen'),
      health: healthOf('gemini-4-hydrogen'),
    },
    {
      id: 'gemini-3.1-flash-lite',
      group: 'fast',
      label: 'Gemini 3.1 Flash-Lite',
      shortLabel: '3.1 Flash-Lite',
      badge: 'Balanced',
      description: 'Fast everyday responses with structured reasoning and code support',
      capabilities: ['Fast', 'Code', 'Vision'],
      supportsThinking: supportsThinkingModel('gemini-3.1-flash-lite'),
      supportsWebSearch: supportsBuiltInSearchModel('gemini-3.1-flash-lite'),
      supportsFunctionCalling: supportsFunctionCallingModel('gemini-3.1-flash-lite'),
      health: healthOf('gemini-3.1-flash-lite'),
    },
    {
      id: 'gemini-3.5-flash-lite',
      group: 'fast',
      label: 'Gemini 3.5 Flash-Lite',
      shortLabel: '3.5 Lite',
      badge: 'Instant',
      description: 'Lowest-latency engine for crisp summaries, drafts, and translations',
      capabilities: ['Fastest', 'Summaries'],
      supportsThinking: supportsThinkingModel('gemini-3.5-flash-lite'),
      supportsWebSearch: supportsBuiltInSearchModel('gemini-3.5-flash-lite'),
      supportsFunctionCalling: supportsFunctionCallingModel('gemini-3.5-flash-lite'),
      health: healthOf('gemini-3.5-flash-lite'),
    },
    {
      id: 'gemma-4-26b-a4b-it',
      group: 'open',
      label: 'Gemma 4 26B',
      shortLabel: 'Gemma 26B',
      badge: 'Open model',
      description: 'Open-weights reasoning model tailored for coding and structured ideas',
      capabilities: ['Open weights', 'Coding'],
      supportsThinking: supportsThinkingModel('gemma-4-26b-a4b-it'),
      supportsWebSearch: supportsBuiltInSearchModel('gemma-4-26b-a4b-it'),
      supportsFunctionCalling: supportsFunctionCallingModel('gemma-4-26b-a4b-it'),
      health: healthOf('gemma-4-26b-a4b-it'),
    },
  ];
  res.json({
    defaultModel: CLAVION_MODELS.primary,
    models,
  });
});

router.post('/chat/stream', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 40, 60_000)) {
    res.status(429).json({ error: 'Too many requests. Please slow down briefly.' });
    return;
  }

  const body = (req.body || {}) as {
    prompt?: unknown;
    mode?: unknown;
    preferredModel?: unknown;
    projectContext?: unknown;
    history?: unknown;
    attachments?: unknown;
    memories?: unknown;
    recentThreads?: unknown;
    customInstructions?: unknown;
    memoryEnabled?: unknown;
    toolPreset?: unknown;
    userLocation?: unknown;
    thinkingOverride?: unknown;
    responseStyle?: unknown;
    searchFocus?: unknown;
    youtubeChannelContext?: unknown;
    metaRules?: unknown;
    sensorContext?: unknown;
    activePlugins?: unknown;
    canvasContext?: unknown;
    conversationId?: unknown;
    globalVisualEnabled?: unknown;
  };

  if (typeof body.prompt !== 'string' || !body.prompt.trim()) {
    res.status(400).json({ error: 'A non-empty prompt is required.' });
    return;
  }

  const { attachments, error: attachmentError } = validateAttachments(body.attachments);
  if (attachmentError) {
    res.status(400).json({ error: attachmentError });
    return;
  }

  const prompt = body.prompt.trim().slice(0, 32000);
  const mode: IntelligenceMode =
    typeof body.mode === 'string' && ALLOWED_MODES.has(body.mode as IntelligenceMode)
      ? (body.mode as IntelligenceMode)
      : 'auto';

  const toolPreset: ToolPreset =
    typeof body.toolPreset === 'string' && ALLOWED_TOOL_PRESETS.has(body.toolPreset as ToolPreset)
      ? (body.toolPreset as ToolPreset)
      : 'auto';

  let userLocation: { latitude: number; longitude: number } | undefined;
  if (body.userLocation && typeof body.userLocation === 'object') {
    const loc = body.userLocation as { latitude?: unknown; longitude?: unknown };
    if (
      typeof loc.latitude === 'number' &&
      typeof loc.longitude === 'number' &&
      Number.isFinite(loc.latitude) &&
      Number.isFinite(loc.longitude) &&
      loc.latitude >= -90 &&
      loc.latitude <= 90 &&
      loc.longitude >= -180 &&
      loc.longitude <= 180
    ) {
      userLocation = { latitude: loc.latitude, longitude: loc.longitude };
    }
  }

  const thinkingOverride =
    body.thinkingOverride === 'minimal' ||
    body.thinkingOverride === 'low' ||
    body.thinkingOverride === 'medium' ||
    body.thinkingOverride === 'high' ||
    body.thinkingOverride === 'xhigh'
      ? body.thinkingOverride
      : undefined;

  const responseStyle: ResponseStyle =
    typeof body.responseStyle === 'string' &&
    ALLOWED_RESPONSE_STYLES.has(body.responseStyle as ResponseStyle)
      ? (body.responseStyle as ResponseStyle)
      : 'balanced';

  const searchFocus: SearchFocus =
    typeof body.searchFocus === 'string' &&
    ALLOWED_SEARCH_FOCUSES.has(body.searchFocus as SearchFocus)
      ? (body.searchFocus as SearchFocus)
      : 'all';

  const history: HistoryTurn[] = Array.isArray(body.history)
    ? body.history
        .filter(
          (item): item is HistoryTurn =>
            Boolean(item) &&
            typeof item === 'object' &&
            (item.role === 'user' || item.role === 'assistant') &&
            typeof item.content === 'string',
        )
        .slice(-32)
    : [];

  const memories: MemoryContextItem[] = Array.isArray(body.memories)
    ? body.memories
        .filter(
          (item): item is MemoryContextItem =>
            Boolean(item) &&
            typeof item === 'object' &&
            typeof item.content === 'string' &&
            (item.category === 'preference' ||
              item.category === 'fact' ||
              item.category === 'project' ||
              item.category === 'style'),
        )
        .slice(0, 120)
    : [];

  const customInstructions =
    typeof body.customInstructions === 'string' ? body.customInstructions.slice(0, 2000) : '';
  const projectContext =
    typeof body.projectContext === 'string' ? body.projectContext.trim().slice(0, 18000) : '';
  const preferredModel =
    typeof body.preferredModel === 'string' &&
    body.preferredModel !== 'auto' &&
    CLAVION_FALLBACK_MODELS.primaryChain.includes(body.preferredModel)
      ? body.preferredModel
      : undefined;
  const memoryEnabled = body.memoryEnabled !== false;

  const recentThreads: RecentThreadContext[] = Array.isArray(body.recentThreads)
    ? body.recentThreads
        .filter(
          (item): item is RecentThreadContext =>
            Boolean(item) &&
            typeof item === 'object' &&
            typeof (item as RecentThreadContext).title === 'string' &&
            typeof (item as RecentThreadContext).snippet === 'string',
        )
        .map((item) => ({
          title: item.title.trim().slice(0, 140),
          snippet: item.snippet.trim().slice(0, 400),
          updatedAtMs:
            typeof item.updatedAtMs === 'number' && Number.isFinite(item.updatedAtMs)
              ? item.updatedAtMs
              : undefined,
        }))
        .slice(0, 16)
    : [];

  let youtubeChannelContext: YouTubeAssistantContext | undefined;
  if (body.youtubeChannelContext && typeof body.youtubeChannelContext === 'object') {
    const rawYt = body.youtubeChannelContext as Record<string, unknown>;
    if (typeof rawYt.channelTitle === 'string' && rawYt.channelTitle.trim()) {
      youtubeChannelContext = {
        channelTitle: rawYt.channelTitle.trim().slice(0, 140),
        channelUrl: typeof rawYt.channelUrl === 'string' ? rawYt.channelUrl.trim().slice(0, 300) : '',
        coreNiche: typeof rawYt.coreNiche === 'string' ? rawYt.coreNiche.trim().slice(0, 140) : '',
        subNiches: Array.isArray(rawYt.subNiches)
          ? rawYt.subNiches.map((x) => String(x).slice(0, 80)).slice(0, 6)
          : [],
        detectedLanguage:
          typeof rawYt.detectedLanguage === 'string' ? rawYt.detectedLanguage.trim().slice(0, 60) : 'English',
        audiencePersona:
          typeof rawYt.audiencePersona === 'string' ? rawYt.audiencePersona.trim().slice(0, 320) : '',
        voiceAndHookSignature:
          typeof rawYt.voiceAndHookSignature === 'string'
            ? rawYt.voiceAndHookSignature.trim().slice(0, 360)
            : '',
        winningPatterns: Array.isArray(rawYt.winningPatterns)
          ? rawYt.winningPatterns.map((x) => String(x).slice(0, 220)).slice(0, 5)
          : [],
        growthBottlenecks: Array.isArray(rawYt.growthBottlenecks)
          ? rawYt.growthBottlenecks.map((x) => String(x).slice(0, 220)).slice(0, 5)
          : [],
        topRecentTitles: Array.isArray(rawYt.topRecentTitles)
          ? rawYt.topRecentTitles.map((x) => String(x).slice(0, 140)).slice(0, 6)
          : [],
      };
    }
  }

  const metaRules: ApexMetaRule[] = Array.isArray(body.metaRules)
    ? body.metaRules
        .filter(
          (r): r is ApexMetaRule =>
            Boolean(r) &&
            typeof r === 'object' &&
            typeof (r as ApexMetaRule).lesson === 'string' &&
            (r as ApexMetaRule).lesson.trim().length >= 6,
        )
        .slice(0, 12)
    : [];

  const sensorContext =
    body.sensorContext && typeof body.sensorContext === 'object' && !Array.isArray(body.sensorContext)
      ? (body.sensorContext as Record<string, unknown>)
      : undefined;

  const activePlugins = Array.isArray(body.activePlugins)
    ? body.activePlugins
        .filter(
          (p): p is { id: string; name: string; directive: string } =>
            Boolean(p) &&
            typeof p === 'object' &&
            typeof (p as { id?: unknown }).id === 'string' &&
            typeof (p as { name?: unknown }).name === 'string' &&
            typeof (p as { directive?: unknown }).directive === 'string',
        )
        .map((p) => ({
          id: p.id.trim().slice(0, 64),
          name: p.name.trim().slice(0, 80),
          directive: p.directive.trim().slice(0, 320),
        }))
        .slice(0, 30)
    : undefined;

  let canvasContext:
    | {
        artifactId?: string;
        title: string;
        kind: 'html' | 'svg' | 'js' | 'csv' | 'json' | 'markdown' | 'code';
        language?: string;
        content: string;
        targetNote?: string;
        activeTabId?: string;
        activeTabTitle?: string;
        tabs?: Array<{
          id: string;
          title: string;
          content: string;
          kind?: 'html' | 'svg' | 'js' | 'csv' | 'json' | 'markdown' | 'code';
          language?: string;
        }>;
      }
    | undefined;
  if (body.canvasContext && typeof body.canvasContext === 'object' && !Array.isArray(body.canvasContext)) {
    const rawCc = body.canvasContext as Record<string, unknown>;
    const allowedKinds = new Set(['html', 'svg', 'js', 'csv', 'json', 'markdown', 'code']);
    if (
      typeof rawCc.title === 'string' &&
      rawCc.title.trim() &&
      typeof rawCc.content === 'string' &&
      rawCc.content.trim()
    ) {
      const kind =
        typeof rawCc.kind === 'string' && allowedKinds.has(rawCc.kind)
          ? (rawCc.kind as 'html' | 'svg' | 'js' | 'csv' | 'json' | 'markdown' | 'code')
          : 'markdown';
      const sanitizedTabs = Array.isArray(rawCc.tabs)
        ? rawCc.tabs
            .filter(
              (t): t is Record<string, unknown> =>
                Boolean(t) &&
                typeof t === 'object' &&
                typeof (t as { title?: unknown }).title === 'string' &&
                typeof (t as { content?: unknown }).content === 'string',
            )
            .slice(0, 8)
            .map((t, idx) => ({
              id:
                typeof t.id === 'string' && t.id.trim()
                  ? t.id.trim().slice(0, 48)
                  : `tab_${idx + 1}`,
              title: (t.title as string).trim().slice(0, 48) || `Tab ${idx + 1}`,
              content: (t.content as string).slice(0, 48_000),
              kind:
                typeof t.kind === 'string' && allowedKinds.has(t.kind)
                  ? (t.kind as 'html' | 'svg' | 'js' | 'csv' | 'json' | 'markdown' | 'code')
                  : kind,
              language: typeof t.language === 'string' ? t.language.trim().slice(0, 32) : undefined,
            }))
        : undefined;
      canvasContext = {
        artifactId: typeof rawCc.artifactId === 'string' ? rawCc.artifactId.trim().slice(0, 80) : undefined,
        title: rawCc.title.trim().slice(0, 140),
        kind,
        language: typeof rawCc.language === 'string' ? rawCc.language.trim().slice(0, 32) : undefined,
        content: rawCc.content.slice(0, 48_000),
        targetNote: typeof rawCc.targetNote === 'string' ? rawCc.targetNote.trim().slice(0, 4000) : undefined,
        activeTabId: typeof rawCc.activeTabId === 'string' ? rawCc.activeTabId.trim().slice(0, 48) : undefined,
        activeTabTitle:
          typeof rawCc.activeTabTitle === 'string' ? rawCc.activeTabTitle.trim().slice(0, 48) : undefined,
        tabs: sanitizedTabs && sanitizedTabs.length > 0 ? sanitizedTabs : undefined,
      };
    }
  }

  const exec = await prepareAiExecution(req, preferredModel || CLAVION_MODELS.primary, mode);
  if (!exec.allowed) {
    res.status(exec.statusCode).json({ error: exec.error });
    return;
  }

  const startedAtMs = Date.now();
  let telemetryPersisted = false;

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.socket?.setNoDelay?.(true);
  res.flushHeaders?.();

  const abortController = new AbortController();
  const timeoutHandle = setTimeout(() => {
    abortController.abort(new Error('Streaming response timed out.'));
  }, 300_000);

  let clientClosed = false;
  const onDisconnect = () => {
    if (res.writableFinished) return;
    clientClosed = true;
    recordOperationalEvent({
      category: 'sse_disconnect',
      severity: 'info',
      userId: exec.userId,
      ipAddress: exec.ip,
      endpoint: '/api/chat/stream',
      message: `Client closed SSE stream after ${Date.now() - startedAtMs}ms.`,
    });
    abortController.abort(new Error('Client disconnected'));
  };
  req.on('aborted', onDisconnect);
  res.on('close', onDisconnect);

  const emit = (event: StreamEvent) => {
    if (clientClosed || res.writableEnded) return;
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  };

  const conversationId =
    typeof body.conversationId === 'string' && body.conversationId.trim()
      ? body.conversationId.trim().slice(0, 128)
      : undefined;
  const fallbackVisual =
    typeof body.globalVisualEnabled === 'boolean'
      ? body.globalVisualEnabled
      : DEFAULT_GLOBAL_MODE_VISUAL_SYSTEM;
  const priorGlobalVisual = deriveGlobalVisualFromHistory(history, fallbackVisual);

  const modeUiAction = parseModeUiCommand(prompt);
  if (modeUiAction) {
    const nextVisual =
      modeUiAction === 'on' || modeUiAction === 'reset'
        ? true
        : modeUiAction === 'off'
          ? false
          : priorGlobalVisual;
    const preservedState = deriveHistoryModeState(history);
    const modeState = buildModeSyncPayload({
      state: preservedState,
      globalVisualEnabled: nextVisual,
      conversationId,
      changed: modeUiAction !== 'preview',
    });
    const text =
      modeUiAction === 'preview'
        ? buildModeUiPreviewMarkdown(nextVisual)
        : modeUiAction === 'off'
          ? 'Global command visual highlighting is now **OFF**. All slash commands and persistent modes remain fully active—use `/modeui on` anytime to restore colors.'
          : modeUiAction === 'reset'
            ? 'Global command visual system has been **reset** to default (**ON**). Your active mode and conversation history are unchanged.'
            : 'Global command visual highlighting is now **ON** for every registered slash command automatically.';
    emit({ type: 'mode_state', modeState });
    emit({ type: 'token', text });
    emit({ type: 'done', modelUsed: `clavion-registry-v${COMMAND_REGISTRY_VERSION}` });
    res.end();
    return;
  }

  const invalidModeUiArg = detectInvalidModeUiSubcommand(prompt);
  if (invalidModeUiArg) {
    const preservedState = deriveHistoryModeState(history);
    const modeState = buildModeSyncPayload({
      state: preservedState,
      globalVisualEnabled: priorGlobalVisual,
      conversationId,
      error: `Invalid /modeui option: ${invalidModeUiArg}`,
    });
    emit({ type: 'mode_state', modeState });
    emit({
      type: 'token',
      text: `Unknown option \`${invalidModeUiArg}\` for \`/modeui\`. Valid commands: \`/modeui on\`, \`/modeui off\`, \`/modeui preview\`, or \`/modeui reset\`. Your active mode and visual state remain unchanged.`,
    });
    emit({ type: 'done', modelUsed: `clavion-registry-v${COMMAND_REGISTRY_VERSION}` });
    res.end();
    return;
  }

  const invalidCmd = detectInvalidLeadingCommand(prompt);
  if (invalidCmd) {
    const preservedState = deriveHistoryModeState(history);
    const modeState = buildModeSyncPayload({
      state: preservedState,
      globalVisualEnabled: priorGlobalVisual,
      conversationId,
      error: `Unknown command: ${invalidCmd}`,
    });
    emit({ type: 'mode_state', modeState });
    emit({
      type: 'token',
      text: `Unknown command \`${invalidCmd}\` — your previous active mode was kept unchanged. Type \`/\` to browse available commands or run \`/modeui preview\` to see the full registry.`,
    });
    emit({ type: 'done', modelUsed: `clavion-registry-v${COMMAND_REGISTRY_VERSION}` });
    res.end();
    return;
  }

  const authoritativeRole = resolvePersistentModeState(prompt, history);
  emit({
    type: 'mode_state',
    modeState: buildModeSyncPayload({
      state: authoritativeRole,
      globalVisualEnabled: priorGlobalVisual,
      conversationId,
      changed: authoritativeRole.source === 'manual',
    }),
  });

  try {
    await runClavionStream(
      {
        prompt,
        mode,
        preferredModel,
        projectContext,
        history,
        attachments,
        memories,
        recentThreads,
        customInstructions,
        memoryEnabled,
        toolPreset,
        userLocation,
        thinkingOverride,
        responseStyle,
        searchFocus,
        youtubeChannelContext,
        metaRules,
        sensorContext,
        activePlugins,
        canvasContext,
        signal: abortController.signal,
        onTelemetry: (telemetry) => {
          telemetryPersisted = true;
          recordAiUsageEvent({
            requestId: exec.requestId,
            userId: exec.userId,
            isGuest: exec.isGuest,
            endpoint: '/api/chat/stream',
            model: telemetry.model,
            mode: telemetry.resolvedMode,
            toolPreset,
            status: telemetry.status,
            inputTokens: telemetry.inputTokens,
            outputTokens: telemetry.outputTokens,
            cachedTokens: telemetry.cachedTokens,
            thinkingTokens: telemetry.thinkingTokens,
            usageAvailable: telemetry.usageAvailable,
            durationMs: Date.now() - startedAtMs,
            errorCategory: telemetry.errorCategory ?? null,
            errorMessage: telemetry.errorMessage ?? null,
            cancelled: telemetry.status === 'cancelled',
          });
          if (telemetry.status === 'failed') {
            recordOperationalEvent({
              category: 'ai_error',
              severity: 'warning',
              userId: exec.userId,
              ipAddress: exec.ip,
              endpoint: '/api/chat/stream',
              message: telemetry.errorMessage || 'Gemini stream failed.',
            });
          }
        },
      },
      emit,
    );
  } catch (error) {
    const formatted = formatGeminiError(error);
    if (!telemetryPersisted) {
      telemetryPersisted = true;
      recordAiUsageEvent({
        requestId: exec.requestId,
        userId: exec.userId,
        isGuest: exec.isGuest,
        endpoint: '/api/chat/stream',
        model: preferredModel || CLAVION_MODELS.primary,
        mode,
        toolPreset,
        status: clientClosed ? 'cancelled' : 'failed',
        inputTokens: null,
        outputTokens: null,
        usageAvailable: false,
        durationMs: Date.now() - startedAtMs,
        errorCategory: clientClosed ? 'client_aborted' : 'stream_error',
        errorMessage: formatted.message,
        cancelled: clientClosed,
      });
    }
    if (!clientClosed) {
      emit({ type: 'error', error: formatted.message });
    }
  } finally {
    if (!telemetryPersisted && clientClosed) {
      telemetryPersisted = true;
      recordAiUsageEvent({
        requestId: exec.requestId,
        userId: exec.userId,
        isGuest: exec.isGuest,
        endpoint: '/api/chat/stream',
        model: preferredModel || CLAVION_MODELS.primary,
        mode,
        toolPreset,
        status: 'cancelled',
        inputTokens: null,
        outputTokens: null,
        usageAvailable: false,
        durationMs: Date.now() - startedAtMs,
        errorCategory: 'client_aborted',
        cancelled: true,
      });
    }
    clearTimeout(timeoutHandle);
    req.off('aborted', onDisconnect);
    res.off('close', onDisconnect);
    if (!clientClosed && !res.writableEnded) {
      res.end();
    }
  }
});

router.post('/chat/title', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 30, 60_000)) {
    res.status(429).json({ error: 'Too many requests.' });
    return;
  }
  const { prompt, reply } = (req.body || {}) as { prompt?: unknown; reply?: unknown };
  if (typeof prompt !== 'string' || !prompt.trim()) {
    res.status(400).json({ error: 'Prompt is required.' });
    return;
  }
  try {
    const title = await generateConversationTitle(
      prompt,
      typeof reply === 'string' ? reply : '',
    );
    res.json({ title });
  } catch {
    res.json({ title: prompt.trim().slice(0, 56) });
  }
});

// Universal Multilingual Semantic Memory Conflict & Duplicate Detector
router.post('/memory/check-conflict', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 40, 60_000)) {
    res.status(429).json({ error: 'Too many memory check requests.' });
    return;
  }

  const { candidate, category, memories } = (req.body || {}) as {
    candidate?: unknown;
    category?: unknown;
    memories?: unknown;
  };

  if (typeof candidate !== 'string' || candidate.trim().length < 3 || candidate.length > 600) {
    res.status(400).json({ error: 'Provide a valid candidate memory (3–600 characters).' });
    return;
  }
  if (!Array.isArray(memories) || memories.length === 0) {
    res.json({ conflictId: null, slot: 'semantic', reason: '', isDuplicate: false });
    return;
  }

  const cleanCandidate = candidate.trim();
  const cleanCategory =
    typeof category === 'string' && ['preference', 'project', 'style', 'fact'].includes(category)
      ? category
      : 'fact';

  const sanitizedMemories = memories
    .slice(0, 80)
    .filter(
      (m): m is { id: string; content: string; category?: string } =>
        Boolean(m && typeof m === 'object' && typeof (m as { id?: unknown }).id === 'string' && typeof (m as { content?: unknown }).content === 'string'),
    )
    .map((m) => ({
      id: m.id.slice(0, 128),
      content: m.content.trim().slice(0, 400),
      category: typeof m.category === 'string' ? m.category.slice(0, 32) : 'fact',
    }))
    .filter((m) => m.content.length >= 2);

  if (sanitizedMemories.length === 0) {
    res.json({ conflictId: null, slot: 'semantic', reason: '', isDuplicate: false });
    return;
  }

  const exec = await prepareAiExecution(req, CLAVION_MODELS.lite, 'memory_conflict_check');
  if (!exec.allowed) {
    res.status(exec.statusCode).json({ error: exec.error });
    return;
  }

  const startedAtMs = Date.now();
  let modelUsed: string = CLAVION_MODELS.lite;
  try {
    const ai = getAiClient();
    const memoryListText = sanitizedMemories
      .map((m) => `- [${m.id}] (${m.category}) ${m.content}`)
      .join('\n');

    const response = await generateContentWithModelFallback(
      CLAVION_FALLBACK_MODELS.liteChain,
      (model, attemptSignal) =>
        ai.models.generateContent({
          model,
          contents: [
            `Existing memories:\n${memoryListText}`,
            `Candidate new memory (${cleanCategory}):\n${cleanCandidate}`,
            'Identify whether the candidate duplicates or conflicts with any single existing memory id. Use "" for conflictId if neither. Write a very short English reason (max 8 words, e.g. "Location / city update" or "Preferred language update").',
          ].join('\n\n'),
          config: {
            ...(attemptSignal ? { abortSignal: attemptSignal } : {}),
            systemInstruction:
              'You are a strict multilingual memory conflict detector. You understand EVERY human language (English, Bengali, Banglish/romanized Bengali, Hindi, Urdu, Arabic, Persian, Spanish, French, German, Portuguese, Russian, Chinese, Japanese, Korean, Turkish, Indonesian, etc.) and cross-language meanings. Compare the candidate new memory against the existing memories list. Treat two memories as duplicates ONLY if they mean essentially the same fact/preference (even in different languages, e.g. "Lives in Dhaka" and "আমি ঢাকায় থাকি" or "मैं ढाका में रहता हूँ"). Treat a candidate as a CONFLICT/UPDATE if it updates, replaces, or contradicts an existing memory about the same person/attribute (location, name, job, language, theme, age, channel, favorite, timezone, goal, tool, preference, etc.) — even across different languages. Do NOT flag unrelated memories. Respond strictly in JSON matching the schema.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: 'object',
              properties: {
                isDuplicate: { type: 'boolean', description: 'True if semantically identical to an existing memory.' },
                conflictId: { type: 'string', description: 'Exact id of the contradicted/updated existing memory, or empty string if none.' },
                slot: {
                  type: 'string',
                  description: 'One of: location, name, profession, language, channel, age, theme, semantic',
                },
                reason: { type: 'string', description: 'Short reason (max 8 words) describing what changed.' },
              },
              required: ['isDuplicate', 'conflictId', 'slot', 'reason'],
            },
          },
        }),
      (used) => {
        modelUsed = used;
      },
      10_000,
    );

    const rawText = (response.text ?? '').trim();
    let parsed: {
      isDuplicate?: boolean;
      conflictId?: string;
      slot?: string;
      reason?: string;
    } = {};
    if (rawText) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = {};
      }
    }

    const validIds = new Set(sanitizedMemories.map((m) => m.id));
    const conflictId =
      typeof parsed.conflictId === 'string' && validIds.has(parsed.conflictId)
        ? parsed.conflictId
        : null;
    const allowedSlots = new Set([
      'location',
      'name',
      'profession',
      'language',
      'channel',
      'age',
      'theme',
      'semantic',
    ]);
    const slot =
      typeof parsed.slot === 'string' && allowedSlots.has(parsed.slot) ? parsed.slot : 'semantic';
    const reason =
      typeof parsed.reason === 'string' && parsed.reason.trim()
        ? parsed.reason.trim().slice(0, 80)
        : 'Updated existing memory';

    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/memory/check-conflict',
      model: modelUsed,
      mode: 'memory_conflict_check',
      status: 'success',
      inputTokens: null,
      outputTokens: null,
      usageAvailable: false,
      durationMs: Date.now() - startedAtMs,
    });

    res.json({
      isDuplicate: Boolean(parsed.isDuplicate),
      conflictId: parsed.isDuplicate ? null : conflictId,
      slot,
      reason,
    });
  } catch (err) {
    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/memory/check-conflict',
      model: modelUsed,
      mode: 'memory_conflict_check',
      status: 'failed',
      inputTokens: null,
      outputTokens: null,
      usageAvailable: false,
      errorMessage: err instanceof Error ? err.message : 'Conflict check failed',
      durationMs: Date.now() - startedAtMs,
    });
    res.status(502).json({ error: 'Unable to check memory conflict right now.' });
  }
});

// Project Notebook PDF Page-by-Page Indexing Endpoint
router.post('/project/index-document', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 20, 60_000)) {
    res.status(429).json({ error: 'Too many document indexing requests.' });
    return;
  }

  const { fileName, mimeType, dataBase64 } = (req.body || {}) as {
    fileName?: unknown;
    mimeType?: unknown;
    dataBase64?: unknown;
  };

  if (typeof dataBase64 !== 'string' || dataBase64.length < 32 || dataBase64.length > 25_000_000) {
    res.status(400).json({ error: 'Provide a valid PDF document up to 18 MB.' });
    return;
  }

  const cleanName = typeof fileName === 'string' && fileName.trim() ? fileName.trim().slice(0, 160) : 'document.pdf';
  const cleanMime = typeof mimeType === 'string' && mimeType === 'application/pdf' ? mimeType : 'application/pdf';

  const exec = await prepareAiExecution(req, CLAVION_MODELS.helium, 'project_notebook_index');
  if (!exec.allowed) {
    res.status(exec.statusCode).json({ error: exec.error });
    return;
  }

  const startedAtMs = Date.now();
  try {
    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: CLAVION_MODELS.helium,
      store: false,
      generation_config: { thinking_level: 'low' },
      system_instruction:
        'You are a precise document indexer. Extract faithful, high-signal per-page text summaries and key facts/formulas/definitions preserving the document language (English, Bengali, Hindi, Arabic, etc.) so users can ask cited questions and generate accurate MCQ/flashcard quizzes. Respond strictly in JSON matching the schema.',
      input: [
        {
          type: 'document',
          mime_type: cleanMime,
          data: dataBase64,
        },
        {
          type: 'text',
          text: `Index "${cleanName}" page by page. For each page containing meaningful content (up to 40 pages), return the exact 1-indexed page number and a rich faithful text extract/notes of all headings, definitions, numbers, facts, and examples on that page.`,
        },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            pageCount: { type: 'integer', description: 'Total pages observed in the PDF.' },
            pages: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  page: { type: 'integer', description: '1-indexed page number.' },
                  text: { type: 'string', description: 'Extracted key facts, headings, equations, and faithful content from this page.' },
                },
                required: ['page', 'text'],
              },
            },
          },
          required: ['pageCount', 'pages'],
        },
      },
    });

    const rawText = (interaction.output_text ?? '').trim();
    const parsed = rawText
      ? (JSON.parse(rawText) as { pageCount?: number; pages?: Array<{ page: number; text: string }> })
      : { pageCount: 0, pages: [] };

    const pages = Array.isArray(parsed.pages)
      ? parsed.pages
          .filter((p) => p && typeof p.text === 'string' && p.text.trim().length > 0)
          .slice(0, 60)
          .map((p, idx) => ({
            page: Math.max(1, Math.round(Number(p.page) || idx + 1)),
            text: p.text.trim().slice(0, 1400),
          }))
      : [];

    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/project/index-document',
      model: CLAVION_MODELS.helium,
      mode: 'project_notebook_index',
      status: 'success',
      inputTokens: null,
      outputTokens: null,
      usageAvailable: false,
      durationMs: Date.now() - startedAtMs,
    });

    res.json({
      fileName: cleanName,
      pageCount: Math.max(pages.length, Number(parsed.pageCount) || pages.length),
      pages,
    });
  } catch (error) {
    const formatted = formatGeminiError(error);
    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/project/index-document',
      model: CLAVION_MODELS.helium,
      mode: 'project_notebook_index',
      status: 'failed',
      inputTokens: null,
      outputTokens: null,
      usageAvailable: false,
      durationMs: Date.now() - startedAtMs,
      errorCategory: `http_${formatted.status}`,
      errorMessage: formatted.message,
    });
    res.status(formatted.status || 502).json({ error: formatted.message || 'Unable to index document.' });
  }
});

// 1. Multimodal Semantic Embeddings (gemini-embedding-2)
router.post('/embeddings', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 30, 60_000)) {
    res.status(429).json({ error: 'Too many embedding requests.' });
    return;
  }

  const { texts } = (req.body || {}) as { texts?: unknown };
  if (!Array.isArray(texts) || texts.length === 0 || texts.length > 64) {
    res.status(400).json({ error: 'Provide between 1 and 64 text strings to embed.' });
    return;
  }

  const cleanedTexts: string[] = [];
  for (const item of texts) {
    if (typeof item !== 'string' || !item.trim()) {
      res.status(400).json({ error: 'Every item in texts must be a non-empty string.' });
      return;
    }
    cleanedTexts.push(item.trim().slice(0, 8000));
  }

  const exec = await prepareAiExecution(req, CLAVION_MODELS.embedding, 'embedding');
  if (!exec.allowed) {
    res.status(exec.statusCode).json({ error: exec.error });
    return;
  }

  const startedAtMs = Date.now();
  try {
    const ai = getAiClient();
    const embeddings: number[][] = [];
    for (const text of cleanedTexts) {
      const result = await ai.models.embedContent({
        model: CLAVION_MODELS.embedding,
        contents: text,
      });
      const values = result.embeddings?.[0]?.values ?? [];
      embeddings.push(values);
    }
    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/embeddings',
      model: CLAVION_MODELS.embedding,
      mode: 'embedding',
      status: 'success',
      inputTokens: null,
      outputTokens: null,
      usageAvailable: false,
      durationMs: Date.now() - startedAtMs,
    });
    res.json({ model: CLAVION_MODELS.embedding, embeddings });
  } catch (error) {
    const formatted = formatGeminiError(error);
    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/embeddings',
      model: CLAVION_MODELS.embedding,
      mode: 'embedding',
      status: 'failed',
      inputTokens: null,
      outputTokens: null,
      usageAvailable: false,
      durationMs: Date.now() - startedAtMs,
      errorCategory: `http_${formatted.status}`,
      errorMessage: formatted.message,
    });
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 2. Calibrated Zero-Output-Token Decisions API (gemini-decision-2, v1beta)
router.post('/decisions/analyze', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 25, 60_000)) {
    res.status(429).json({ error: 'Too many decision audit requests.' });
    return;
  }

  const body = (req.body || {}) as {
    mode?: unknown;
    input?: unknown;
    question?: unknown;
    questionType?: unknown;
    options?: unknown;
    rubric?: unknown;
  };

  if (typeof body.input !== 'string' || !body.input.trim()) {
    res.status(400).json({ error: 'Non-empty input text is required for decision analysis.' });
    return;
  }

  const cleanInput = body.input.trim().slice(0, 24000);
  const analysisMode = body.mode === 'custom' ? 'custom' : 'response_audit';

  const exec = await prepareAiExecution(req, CLAVION_MODELS.decision, 'decision');
  if (!exec.allowed) {
    res.status(exec.statusCode).json({ error: exec.error });
    return;
  }

  const startedAtMs = Date.now();
  try {
    const decisionsAi = getDecisionsClient();

    if (analysisMode === 'response_audit') {
      const factualityCriteria = [
        'Unsupported or speculative claims with gaps',
        'Mostly reasonable but lacks concrete grounding',
        'Clear, accurate, well-structured reasoning',
        'Highly rigorous, verified, and directly actionable',
      ];
      const completenessCriteria = [
        'Incomplete or misses the main question',
        'Addresses core question briefly',
        'Thorough coverage with edge cases or context',
      ];

      const result = await decisionsAi.decisions.create({
        model: CLAVION_MODELS.decision,
        input: cleanInput,
        questions: {
          factuality: {
            type: 'score',
            instructions: 'Rate the factual rigor, clarity, and internal consistency of this AI response.',
            criteria: factualityCriteria,
          },
          completeness: {
            type: 'score',
            instructions: 'Rate how completely and helpfully this response resolves complex user needs.',
            criteria: completenessCriteria,
          },
          groundedness: {
            type: 'noul',
            instructions: 'Does this response communicate verified reasoning clearly without unsupported fabrication?',
            criteria: {
              true_description: 'Clear, grounded, and transparent about assumptions or facts.',
              false_description: 'Makes unverified leaps or fabricates unsupported details.',
            },
          },
        },
      });

      const fact = result.answers?.factuality;
      const comp = result.answers?.completeness;
      const ground = result.answers?.groundedness;

      const audit: DecisionAuditResult = {
        factuality:
          fact?.type === 'score'
            ? {
                score: Number(fact.score.toFixed(2)),
                normalized: Number((fact.score / (factualityCriteria.length - 1)).toFixed(2)),
                confidence: Number(fact.confidence.toFixed(2)),
                label:
                  factualityCriteria[
                    Math.min(factualityCriteria.length - 1, Math.max(0, Math.round(fact.score)))
                  ],
              }
            : { score: 0, normalized: 0, confidence: 0, label: 'Unavailable' },
        completeness:
          comp?.type === 'score'
            ? {
                score: Number(comp.score.toFixed(2)),
                normalized: Number((comp.score / (completenessCriteria.length - 1)).toFixed(2)),
                confidence: Number(comp.confidence.toFixed(2)),
                label:
                  completenessCriteria[
                    Math.min(completenessCriteria.length - 1, Math.max(0, Math.round(comp.score)))
                  ],
              }
            : { score: 0, normalized: 0, confidence: 0, label: 'Unavailable' },
        groundedness:
          ground?.type === 'noul'
            ? {
                probability: Number(ground.noul.toFixed(2)),
                confidence: Number(ground.confidence.toFixed(2)),
              }
            : { probability: 0.5, confidence: 0.5 },
      };

      const usage = extractUsageMeta(result);
      recordAiUsageEvent({
        requestId: exec.requestId,
        userId: exec.userId,
        isGuest: exec.isGuest,
        endpoint: '/api/decisions/analyze',
        model: CLAVION_MODELS.decision,
        mode: 'decision_audit',
        ...usage,
        status: 'success',
        durationMs: Date.now() - startedAtMs,
      });

      res.json({ model: CLAVION_MODELS.decision, audit });
      return;
    }

    // Custom Workbench decision mode
    if (typeof body.question !== 'string' || !body.question.trim()) {
      res.status(400).json({ error: 'A question prompt is required for custom decision analysis.' });
      return;
    }
    const qText = body.question.trim().slice(0, 1000);
    const qType =
      body.questionType === 'choice' || body.questionType === 'score' ? body.questionType : 'noul';

    if (qType === 'choice') {
      const rawOpts = Array.isArray(body.options) ? body.options : [];
      const entries: Record<string, string> = {};
      for (const opt of rawOpts.slice(0, 12)) {
        if (typeof opt === 'string' && opt.trim()) {
          const key = opt
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9_]+/g, '_')
            .replace(/^_+|_+$/g, '')
            .slice(0, 48);
          if (key) entries[key] = opt.trim().slice(0, 200);
        }
      }
      if (Object.keys(entries).length < 2) {
        res.status(400).json({ error: 'Choice analysis requires at least 2 distinct options.' });
        return;
      }
      const result = await decisionsAi.decisions.create({
        model: CLAVION_MODELS.decision,
        input: cleanInput,
        questions: {
          decision: {
            type: 'choice',
            instructions: qText,
            criteria: entries,
          },
        },
      });
      recordAiUsageEvent({
        requestId: exec.requestId,
        userId: exec.userId,
        isGuest: exec.isGuest,
        endpoint: '/api/decisions/analyze',
        model: CLAVION_MODELS.decision,
        mode: 'decision_custom',
        ...extractUsageMeta(result),
        status: 'success',
        durationMs: Date.now() - startedAtMs,
      });
      res.json({ model: CLAVION_MODELS.decision, answer: result.answers?.decision ?? null });
      return;
    }

    if (qType === 'score') {
      const rubric = Array.isArray(body.rubric)
        ? body.rubric.filter((r): r is string => typeof r === 'string' && r.trim().length > 0).slice(0, 10)
        : [];
      if (rubric.length < 2) {
        res.status(400).json({ error: 'Rubric scoring requires 2 to 10 ordered level descriptions.' });
        return;
      }
      const result = await decisionsAi.decisions.create({
        model: CLAVION_MODELS.decision,
        input: cleanInput,
        questions: {
          decision: {
            type: 'score',
            instructions: qText,
            criteria: rubric,
          },
        },
      });
      recordAiUsageEvent({
        requestId: exec.requestId,
        userId: exec.userId,
        isGuest: exec.isGuest,
        endpoint: '/api/decisions/analyze',
        model: CLAVION_MODELS.decision,
        mode: 'decision_custom',
        ...extractUsageMeta(result),
        status: 'success',
        durationMs: Date.now() - startedAtMs,
      });
      res.json({ model: CLAVION_MODELS.decision, answer: result.answers?.decision ?? null });
      return;
    }

    const result = await decisionsAi.decisions.create({
      model: CLAVION_MODELS.decision,
      input: cleanInput,
      questions: {
        decision: {
          type: 'noul',
          instructions: qText,
        },
      },
    });
    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/decisions/analyze',
      model: CLAVION_MODELS.decision,
      mode: 'decision_custom',
      ...extractUsageMeta(result),
      status: 'success',
      durationMs: Date.now() - startedAtMs,
    });
    res.json({ model: CLAVION_MODELS.decision, answer: result.answers?.decision ?? null });
  } catch (error) {
    const formatted = formatGeminiError(error);
    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/decisions/analyze',
      model: CLAVION_MODELS.decision,
      mode: analysisMode,
      status: 'failed',
      inputTokens: null,
      outputTokens: null,
      usageAvailable: false,
      durationMs: Date.now() - startedAtMs,
      errorCategory: `http_${formatted.status}`,
      errorMessage: formatted.message,
    });
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 3. Structured JSON Schema Extraction + URL Context (gemini-4-hydrogen)
router.post('/structured', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 20, 60_000)) {
    res.status(429).json({ error: 'Too many structured extraction requests.' });
    return;
  }

  const { input, preset } = (req.body || {}) as { input?: unknown; preset?: unknown };
  if (typeof input !== 'string' || !input.trim()) {
    res.status(400).json({ error: 'Input text or URL is required.' });
    return;
  }

  const cleanInput = input.trim().slice(0, 28000);
  const urls = extractUrls(cleanInput);
  const selectedPreset =
    preset === 'decision_matrix' || preset === 'data_table' || preset === 'code_audit'
      ? preset
      : 'action_plan';

  const schemaByPreset = {
    action_plan: {
      type: Type.OBJECT,
      properties: {
        summary: { type: Type.STRING },
        keyInsights: { type: Type.ARRAY, items: { type: Type.STRING } },
        actionItems: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              step: { type: Type.STRING },
              priority: { type: Type.STRING, enum: ['high', 'medium', 'low'] },
              ownerOrRole: { type: Type.STRING },
            },
            required: ['step', 'priority', 'ownerOrRole'],
          },
        },
        risks: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ['summary', 'keyInsights', 'actionItems', 'risks'],
    },
    decision_matrix: {
      type: Type.OBJECT,
      properties: {
        topic: { type: Type.STRING },
        recommendation: { type: Type.STRING },
        options: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              pros: { type: Type.ARRAY, items: { type: Type.STRING } },
              cons: { type: Type.ARRAY, items: { type: Type.STRING } },
              bestFor: { type: Type.STRING },
            },
            required: ['name', 'pros', 'cons', 'bestFor'],
          },
        },
      },
      required: ['topic', 'recommendation', 'options'],
    },
    data_table: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        columns: { type: Type.ARRAY, items: { type: Type.STRING } },
        rows: {
          type: Type.ARRAY,
          items: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
      },
      required: ['title', 'columns', 'rows'],
    },
    code_audit: {
      type: Type.OBJECT,
      properties: {
        overallRating: { type: Type.STRING, enum: ['strong', 'needs_attention', 'critical'] },
        summary: { type: Type.STRING },
        findings: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              severity: { type: Type.STRING, enum: ['high', 'medium', 'low'] },
              category: { type: Type.STRING },
              issue: { type: Type.STRING },
              fix: { type: Type.STRING },
            },
            required: ['severity', 'category', 'issue', 'fix'],
          },
        },
      },
      required: ['overallRating', 'summary', 'findings'],
    },
  };

  const exec = await prepareAiExecution(req, CLAVION_MODELS.primary, 'structured');
  if (!exec.allowed) {
    res.status(exec.statusCode).json({ error: exec.error });
    return;
  }

  let enrichedInput = cleanInput;
  if (urls.length > 0) {
    const fetched = await Promise.race([
      fetchWebpageContent(urls[0]).catch(() => null),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 3500)),
    ]);
    if (fetched && fetched.ok) {
      enrichedInput = `${cleanInput}\n\n[Fetched Webpage Context for ${urls[0]}]:\n${JSON.stringify(fetched.payload).slice(0, 12000)}`;
    }
  }

  const startedAtMs = Date.now();
  let modelUsed: string = CLAVION_MODELS.primary;
  try {
    const ai = getAiClient();
    const response = await generateContentWithModelFallback(
      CLAVION_FALLBACK_MODELS.structuredChain,
      (model, attemptSignal) =>
        ai.models.generateContent({
          model,
          contents: `Analyze the following content and extract structured output strictly matching the requested schema:\n\n${enrichedInput}`,
          config: {
            ...(attemptSignal ? { abortSignal: attemptSignal } : {}),
            responseMimeType: 'application/json',
            responseSchema: schemaByPreset[selectedPreset],
            ...(supportsThinkingModel(model)
              ? { thinkingConfig: { thinkingLevel: clampThinkingLevelForModel(model, ThinkingLevel.MEDIUM) } }
              : {}),
          },
        }),
      (m) => {
        modelUsed = m;
      },
      14_000,
    );
    const parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/structured',
      model: modelUsed,
      mode: `structured_${selectedPreset}`,
      ...extractUsageMeta(response),
      status: 'success',
      durationMs: Date.now() - startedAtMs,
    });
    res.json({ preset: selectedPreset, data: parsed });
  } catch (error) {
    const formatted = formatGeminiError(error);
    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/structured',
      model: modelUsed,
      mode: `structured_${selectedPreset}`,
      status: 'failed',
      inputTokens: null,
      outputTokens: null,
      usageAvailable: false,
      durationMs: Date.now() - startedAtMs,
      errorCategory: `http_${formatted.status}`,
      errorMessage: formatted.message,
    });
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 4. Dynamic Gemini Preset Voice Directory (liveAi.voices.list — full paginated catalog)
let cachedVoices: { items: VoiceCatalogItem[]; languages: string[]; fetchedAt: number } | null = null;
let inflightVoicesFetch: Promise<{ items: VoiceCatalogItem[]; languages: string[]; fetchedAt: number }> | null = null;

const FALLBACK_SIGNATURE_VOICES: VoiceCatalogItem[] = [
  { id: 'kore', display_name: 'Kore', gender: 'female', language_code: 'en-US', accent: 'General American', persona: 'News & Podcast Host', description: 'Firm, direct, and authoritative studio voice.' },
  { id: 'puck', display_name: 'Puck', gender: 'male', language_code: 'en-US', accent: 'General American', persona: 'Upbeat Conversationalist', description: 'Lively, expressive, and clear conversational voice.' },
  { id: 'charon', display_name: 'Charon', gender: 'male', language_code: 'en-US', accent: 'General American', persona: 'Informative Narrator', description: 'Steady, deep, composed studio voice.' },
  { id: 'fenrir', display_name: 'Fenrir', gender: 'male', language_code: 'en-US', accent: 'General American', persona: 'Dramatic Storyteller', description: 'Bold, resonant, and cinematic presence.' },
  { id: 'zephyr', display_name: 'Zephyr', gender: 'female', language_code: 'en-US', accent: 'General American', persona: 'Bright Assistant', description: 'Warm, luminous, and welcoming tone.' },
  { id: 'aoede', display_name: 'Aoede', gender: 'female', language_code: 'en-US', accent: 'General American', persona: 'Breezy Presenter', description: 'Natural, smooth, and articulate delivery.' },
  { id: 'achernar', display_name: 'Achernar', gender: 'female', language_code: 'en-US', accent: 'General American', persona: 'Soft Narrator', description: 'Gentle, refined, and calm.' },
  { id: 'orus', display_name: 'Orus', gender: 'male', language_code: 'en-US', accent: 'General American', persona: 'Firm Advisor', description: 'Crisp, grounded, and decisive.' },
];

async function loadVoicesCatalog(): Promise<{ items: VoiceCatalogItem[]; languages: string[]; fetchedAt: number }> {
  const now = Date.now();
  if (cachedVoices && now - cachedVoices.fetchedAt <= 30 * 60_000) {
    return cachedVoices;
  }
  if (inflightVoicesFetch) {
    return inflightVoicesFetch;
  }
  inflightVoicesFetch = (async () => {
    try {
      const liveAi = getLiveClient();
      const byId = new Map<string, VoiceCatalogItem>();
      let pageToken: string | undefined;

      for (let page = 0; page < 30; page += 1) {
        const resp = await liveAi.voices.list({
          type: ['prebuilt'],
          page_size: 100,
          ...(pageToken ? { page_token: pageToken } : {}),
        });

        for (const v of resp.voices ?? []) {
          const id = String(v.id || v.display_name || '').trim();
          if (!id || byId.has(id)) continue;
          const extra = v as unknown as { persona?: unknown; pitch?: unknown };
          byId.set(id, {
            id,
            display_name: String(v.display_name || id),
            description: v.description ? String(v.description) : undefined,
            gender: v.gender ? String(v.gender) : undefined,
            language_code: v.language_code ? String(v.language_code) : undefined,
            accent: v.accent ? String(v.accent) : undefined,
            persona: extra.persona ? String(extra.persona) : undefined,
            pitch: extra.pitch ? String(extra.pitch) : undefined,
          });
        }

        pageToken = resp.next_page_token || undefined;
        if (!pageToken) break;
      }

      const sorted = Array.from(byId.values()).sort((a, b) => {
        const aSig = !a.id.includes('-');
        const bSig = !b.id.includes('-');
        if (aSig !== bSig) return aSig ? -1 : 1;
        if (aSig && bSig) return a.display_name.localeCompare(b.display_name);
        const langCmp = (a.language_code || '').localeCompare(b.language_code || '');
        if (langCmp !== 0) return langCmp;
        return a.display_name.localeCompare(b.display_name);
      });

      const languages = Array.from(
        new Set(sorted.map((v) => v.language_code).filter((c): c is string => Boolean(c))),
      ).sort((a, b) => a.localeCompare(b));

      const next = {
        items: sorted.length > 0 ? sorted : FALLBACK_SIGNATURE_VOICES,
        languages: languages.length > 0 ? languages : ['en-US'],
        fetchedAt: Date.now(),
      };
      cachedVoices = next;
      return next;
    } catch {
      if (cachedVoices) return cachedVoices;
      return {
        items: FALLBACK_SIGNATURE_VOICES,
        languages: ['en-US'],
        fetchedAt: Date.now(),
      };
    } finally {
      inflightVoicesFetch = null;
    }
  })();
  return inflightVoicesFetch;
}

router.get('/audio/voices', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 40, 60_000)) {
    res.status(429).json({ error: 'Too many voice catalog requests.' });
    return;
  }

  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const gender = typeof req.query.gender === 'string' ? req.query.gender.trim().toLowerCase() : '';
  const lang = typeof req.query.lang === 'string' ? req.query.lang.trim().toLowerCase() : '';

  try {
    const catalog = await loadVoicesCatalog();

    const filtered = catalog.items.filter((v) => {
      if (gender && (v.gender || '').toLowerCase() !== gender) return false;
      if (lang === 'signature') {
        if (v.id.includes('-')) return false;
      } else if (lang && (v.language_code || '').toLowerCase() !== lang) {
        return false;
      }
      if (search) {
        const hay = `${v.id} ${v.display_name} ${v.description || ''} ${v.accent || ''} ${v.language_code || ''} ${v.persona || ''}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
    res.json({
      voices: filtered,
      total: catalog.items.length,
      languages: catalog.languages,
    });
  } catch (error) {
    const formatted = formatGeminiError(error);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 5. Recorded Audio Transcription (gemini-3.5-transcribe)
router.post('/audio/transcribe', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 20, 60_000)) {
    res.status(429).json({ error: 'Too many audio requests.' });
    return;
  }

  const { audioBase64, mimeType } = (req.body || {}) as {
    audioBase64?: unknown;
    mimeType?: unknown;
  };

  if (typeof audioBase64 !== 'string' || !audioBase64.trim() || typeof mimeType !== 'string') {
    res.status(400).json({ error: 'Audio payload and mimeType are required.' });
    return;
  }

  const normalizedMime = mimeType.split(';')[0].trim().toLowerCase();
  const allowedAudioMimes = new Set([
    'audio/webm',
    'audio/mp4',
    'audio/mpeg',
    'audio/mp3',
    'audio/wav',
    'audio/ogg',
  ]);

  if (!allowedAudioMimes.has(normalizedMime)) {
    res.status(400).json({ error: `Unsupported audio format: ${normalizedMime}` });
    return;
  }

  const compactAudio = audioBase64.replace(/\s+/g, '');
  if (!BASE64_PATTERN.test(compactAudio)) {
    res.status(400).json({ error: 'Malformed audio encoding.' });
    return;
  }

  if (compactAudio.length > 12 * 1024 * 1024) {
    res.status(400).json({ error: 'Audio recording is too large.' });
    return;
  }

  const exec = await prepareAiExecution(req, CLAVION_MODELS.transcribe, 'audio_transcribe');
  if (!exec.allowed) {
    res.status(exec.statusCode).json({ error: exec.error });
    return;
  }

  const startedAtMs = Date.now();
  let modelUsed: string = CLAVION_MODELS.transcribe;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('Transcription timed out')), 25_000);
  try {
    const transcribeAi = getTranscribeClient();
    const response = await generateContentWithModelFallback(
      CLAVION_FALLBACK_MODELS.transcribeChain,
      (model) =>
        transcribeAi.models.generateContent({
          model,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: normalizedMime,
                  data: compactAudio,
                },
              },
              {
                text: 'Transcribe this spoken audio verbatim into clean plain text. Preserve the speaker’s exact language accurately—including Bengali (বাংলা script), Banglish/English code-switching, numbers, punctuation, and technical terms—without translating or adding commentary.',
              },
            ],
          },
          config: {
            abortSignal: controller.signal,
          },
        }),
      (m) => {
        modelUsed = m;
      },
    );

    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/audio/transcribe',
      model: modelUsed,
      mode: 'audio_transcribe',
      ...extractUsageMeta(response),
      status: 'success',
      durationMs: Date.now() - startedAtMs,
    });
    res.json({ text: (response.text ?? '').trim() });
  } catch (error) {
    const formatted = formatGeminiError(error);
    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/audio/transcribe',
      model: modelUsed,
      mode: 'audio_transcribe',
      status: 'failed',
      inputTokens: null,
      outputTokens: null,
      usageAvailable: false,
      durationMs: Date.now() - startedAtMs,
      errorCategory: `http_${formatted.status}`,
      errorMessage: formatted.message,
    });
    res.status(formatted.status).json({ error: formatted.message });
  } finally {
    clearTimeout(timer);
  }
});

interface SynthesizeSpeechOptions {
  spokenText: string;
  selectedVoice: string;
  deliveryStyle: string;
  requestedFormat: 'mp3' | 'wav';
  signal: AbortSignal;
  onProgress?: (info: {
    completed: number;
    total: number;
    percent: number;
    stage: string;
    modelUsed: string;
  }) => void;
}

async function synthesizeSpeechScript(opts: SynthesizeSpeechOptions) {
  const { spokenText, selectedVoice, deliveryStyle, requestedFormat, signal, onProgress } = opts;
  const wordCount = spokenText.split(/\s+/).filter(Boolean).length;
  const chunks = splitTextIntoTtsChunks(spokenText, 850);
  const ttsAi = getTtsClient();
  const liveAi = getLiveClient();
  const ttsModels = [CLAVION_MODELS.tts, CLAVION_MODELS.podcastTts];
  const wavChunks = new Array<Buffer>(chunks.length);

  let totalIn = 0;
  let totalOut = 0;
  let totalCached = 0;
  let totalThinking = 0;
  let hasUsage = false;
  let modelUsed: string = CLAVION_MODELS.tts;
  let completedChunks = 0;

  onProgress?.({
    completed: 0,
    total: chunks.length,
    percent: 2,
    stage:
      chunks.length > 1
        ? `Preparing ${chunks.length} audio segments (${wordCount.toLocaleString()} words)…`
        : 'Connecting to voice engine…',
    modelUsed,
  });

  const synthesizeChunkViaLiveApi = async (chunkText: string, voiceId: string): Promise<Buffer> => {
    const attemptLive = async (targetVoice: string): Promise<Buffer> => {
      const pcmParts: Buffer[] = [];
      let sampleRate = 24000;
      let sessionRef: { close: () => void } | null = null;
      let settled = false;
      const closeLiveSession = () => {
        const active = sessionRef;
        sessionRef = null;
        if (active) {
          try {
            active.close();
          } catch {
            // Ignore close errors
          }
        }
      };

      try {
        await new Promise<void>((resolve, reject) => {
          let idleTimer: ReturnType<typeof setTimeout> | undefined;
          let maxTimer: ReturnType<typeof setTimeout> | undefined;

          const clearTimers = () => {
            if (idleTimer) clearTimeout(idleTimer);
            if (maxTimer) clearTimeout(maxTimer);
          };

          const resetIdleTimer = () => {
            if (idleTimer) clearTimeout(idleTimer);
            idleTimer = setTimeout(() => {
              if (!settled) {
                settled = true;
                clearTimers();
                signal.removeEventListener('abort', onAbort);
                closeLiveSession();
                reject(new Error('Live TTS chunk stalled waiting for audio stream'));
              }
            }, 25_000);
          };

          const onAbort = () => {
            if (!settled) {
              settled = true;
              clearTimers();
              closeLiveSession();
              reject(signal.reason || new Error('Speech synthesis aborted.'));
            }
          };
          signal.addEventListener('abort', onAbort, { once: true });

          maxTimer = setTimeout(() => {
            if (!settled) {
              settled = true;
              clearTimers();
              signal.removeEventListener('abort', onAbort);
              closeLiveSession();
              reject(new Error('Live TTS chunk exceeded 180s ceiling'));
            }
          }, 180_000);

          resetIdleTimer();

          liveAi.live
            .connect({
              model: CLAVION_MODELS.live,
              config: {
                responseModalities: [Modality.AUDIO],
                systemInstruction:
                  'You are a studio voice narrator. Read the exact user script aloud verbatim with natural clarity and pacing. Do not add commentary, greetings, or translations.',
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: targetVoice },
                  },
                },
              },
              callbacks: {
                onmessage: (msg) => {
                  resetIdleTimer();
                  const parts = msg?.serverContent?.modelTurn?.parts || [];
                  for (const p of parts) {
                    if (p?.inlineData?.data) {
                      const rateMatch = p.inlineData.mimeType?.match(/rate=(\d+)/i);
                      if (rateMatch) {
                        sampleRate = Number(rateMatch[1]) || 24000;
                      }
                      pcmParts.push(Buffer.from(p.inlineData.data, 'base64'));
                    }
                  }
                  if (msg?.serverContent?.turnComplete && !settled) {
                    settled = true;
                    clearTimers();
                    signal.removeEventListener('abort', onAbort);
                    closeLiveSession();
                    resolve();
                  }
                },
                onerror: (err) => {
                  if (!settled) {
                    settled = true;
                    clearTimers();
                    signal.removeEventListener('abort', onAbort);
                    closeLiveSession();
                    reject(err instanceof Error ? err : new Error(String(err)));
                  }
                },
                onclose: () => {
                  if (!settled) {
                    settled = true;
                    clearTimers();
                    signal.removeEventListener('abort', onAbort);
                    resolve();
                  }
                },
              },
            })
            .then((session) => {
              if (settled || signal.aborted) {
                try {
                  session.close();
                } catch {
                  // Ignore close errors
                }
                return;
              }
              sessionRef = session;
              resetIdleTimer();
              session.sendClientContent({
                turns: [
                  {
                    role: 'user',
                    parts: [
                      {
                        text: `Delivery style: ${deliveryStyle}.\nRead verbatim:\n${chunkText}`,
                      },
                    ],
                  },
                ],
                turnComplete: true,
              });
            })
            .catch((err) => {
              if (!settled) {
                settled = true;
                clearTimers();
                signal.removeEventListener('abort', onAbort);
                reject(err);
              }
            });
        });
      } finally {
        closeLiveSession();
      }

      const pcmBuffer = Buffer.concat(pcmParts);
      if (pcmBuffer.length === 0) {
        throw new Error('Live TTS returned empty audio stream.');
      }
      return wrapPcmToWavBuffer(pcmBuffer, sampleRate, 1, 16);
    };

    try {
      return await attemptLive(voiceId);
    } catch (err) {
      if (signal.aborted) throw err;
      if (voiceId !== 'Kore' && /voice|invalid|not found|unsupported/i.test(String(err))) {
        return await attemptLive('Kore');
      }
      // Retry once on transient WebSocket/idle glitch
      return await attemptLive(voiceId);
    }
  };

  const synthesizeChunk = async (chunkText: string): Promise<Buffer> => {
    let lastErr: unknown;
    const now = Date.now();
    for (const modelName of ttsModels) {
      const cooledUntil = ttsRestCooldownUntilMs.get(modelName) ?? 0;
      if (now < cooledUntil) {
        continue;
      }
      for (let attempt = 0; attempt < 2; attempt += 1) {
        if (signal.aborted) {
          throw signal.reason || new Error('Speech synthesis aborted.');
        }
        const chunkAbort = new AbortController();
        const chunkTimer = setTimeout(
          () => chunkAbort.abort(new Error(`Chunk TTS timeout (${modelName})`)),
          45_000,
        );
        try {
          const resp = await ttsAi.models.generateContent({
            model: modelName,
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: chunkText,
                    speechMetadata: {
                      style: deliveryStyle,
                    },
                  },
                ],
              },
            ],
            config: {
              abortSignal: AbortSignal.any([signal, chunkAbort.signal]),
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: selectedVoice },
                },
              },
            },
          });
          const meta = extractUsageMeta(resp);
          if (meta.usageAvailable) {
            hasUsage = true;
            totalIn += meta.inputTokens ?? 0;
            totalOut += meta.outputTokens ?? 0;
            totalCached += meta.cachedTokens ?? 0;
            totalThinking += meta.thinkingTokens ?? 0;
          }
          const b64 = resp.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
          if (b64) {
            modelUsed = modelName;
            return Buffer.from(b64, 'base64');
          }
          lastErr = new Error('Speech synthesis returned empty audio chunk.');
        } catch (err) {
          lastErr = err;
          const msg = err instanceof Error ? err.message : String(err);
          if (/429|RESOURCE_EXHAUSTED/i.test(msg)) {
            const isDaily = /PerDay|requests per day/i.test(msg);
            ttsRestCooldownUntilMs.set(modelName, Date.now() + (isDaily ? 10 * 60_000 : 45_000));
            break;
          }
        } finally {
          clearTimeout(chunkTimer);
        }
      }
    }

    if (!signal.aborted) {
      const wav = await synthesizeChunkViaLiveApi(chunkText, selectedVoice);
      modelUsed = CLAVION_MODELS.live;
      return wav;
    }

    throw lastErr || new Error('Speech synthesis failed for script segment.');
  };

  const concurrency = Math.min(4, chunks.length);
  let nextIndex = 0;
  const workers = Array.from({ length: concurrency }, async () => {
    while (true) {
      const idx = nextIndex;
      nextIndex += 1;
      if (idx >= chunks.length) break;
      wavChunks[idx] = await synthesizeChunk(chunks[idx]);
      completedChunks += 1;
      const pct = Math.min(92, Math.max(5, Math.round((completedChunks / chunks.length) * 90)));
      onProgress?.({
        completed: completedChunks,
        total: chunks.length,
        percent: pct,
        stage:
          chunks.length > 1
            ? `Synthesized segment ${completedChunks} of ${chunks.length}…`
            : 'Audio synthesized, encoding…',
        modelUsed,
      });
    }
  });
  await Promise.all(workers);

  if (wavChunks.some((buf) => !buf || buf.length === 0)) {
    throw new Error('Speech synthesis returned empty audio.');
  }

  onProgress?.({
    completed: chunks.length,
    total: chunks.length,
    percent: 95,
    stage: requestedFormat === 'mp3' ? 'Stitching & encoding MP3…' : 'Stitching WAV…',
    modelUsed,
  });

  const combinedWav = concatWavBuffers(wavChunks);
  const encoded =
    requestedFormat === 'mp3'
      ? await convertWavToMp3Buffer(combinedWav)
      : { buffer: combinedWav, mimeType: 'audio/wav' as const, format: 'wav' as const };

  return {
    encoded,
    modelUsed,
    chunksCount: chunks.length,
    wordCount,
    charCount: spokenText.length,
    usage: {
      hasUsage,
      totalIn,
      totalOut,
      totalCached,
      totalThinking,
    },
  };
}

function parseTtsRequestParams(body: unknown):
  | {
      ok: true;
      selectedVoice: string;
      deliveryStyle: string;
      requestedFormat: 'mp3' | 'wav';
      spokenText: string;
      chunkCount: number;
    }
  | { ok: false; status: number; error: string } {
  const { text, voiceName, style, format } = (body || {}) as {
    text?: unknown;
    voiceName?: unknown;
    style?: unknown;
    format?: unknown;
  };
  if (typeof text !== 'string' || !text.trim()) {
    return { ok: false, status: 400, error: 'Text is required for speech synthesis.' };
  }

  const selectedVoice =
    typeof voiceName === 'string' && /^[A-Za-z0-9_-]{2,100}$/.test(voiceName.trim())
      ? voiceName.trim()
      : 'Kore';

  const deliveryStyle =
    typeof style === 'string' && style.trim().length > 0
      ? style.trim().slice(0, 200)
      : 'Clear, calm, articulate studio voice';

  const requestedFormat: 'mp3' | 'wav' = format === 'wav' ? 'wav' : 'mp3';

  const spokenText = text
    .replace(/```[\s\S]*?```/g, ' Code block omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[#*_>[\]]/g, '')
    .trim();

  if (!spokenText) {
    return { ok: false, status: 400, error: 'No speakable text found.' };
  }

  const MAX_TTS_CHARS = 250_000;
  if (spokenText.length > MAX_TTS_CHARS) {
    return {
      ok: false,
      status: 400,
      error: `Speech script exceeds maximum supported size (${MAX_TTS_CHARS.toLocaleString()} characters). Split into smaller chapters.`,
    };
  }

  const chunkCount = splitTextIntoTtsChunks(spokenText, 850).length;
  return {
    ok: true,
    selectedVoice,
    deliveryStyle,
    requestedFormat,
    spokenText,
    chunkCount,
  };
}

// 6. Single-Speaker Read-Aloud & Studio TTS (gemini-3.8-flash-lite-tts / gemini-4-live -> MP3/WAV)
router.post('/audio/tts', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 20, 60_000)) {
    res.status(429).json({ error: 'Too many speech synthesis requests.' });
    return;
  }

  const parsed = parseTtsRequestParams(req.body);
  if (!parsed.ok) {
    res.status(parsed.status).json({ error: parsed.error });
    return;
  }

  const exec = await prepareAiExecution(req, CLAVION_MODELS.tts, 'audio_tts');
  if (!exec.allowed) {
    res.status(exec.statusCode).json({ error: exec.error });
    return;
  }

  const startedAtMs = Date.now();
  const controller = new AbortController();
  const totalTimeoutMs = Math.min(1_200_000, Math.max(150_000, parsed.chunkCount * 35_000));
  const timer = setTimeout(
    () => controller.abort(new Error('Speech synthesis timed out')),
    totalTimeoutMs,
  );
  const onClientClose = () => {
    if (!res.writableFinished) {
      controller.abort(new Error('Client disconnected'));
    }
  };
  req.on('aborted', onClientClose);
  res.on('close', onClientClose);

  try {
    const result = await synthesizeSpeechScript({
      spokenText: parsed.spokenText,
      selectedVoice: parsed.selectedVoice,
      deliveryStyle: parsed.deliveryStyle,
      requestedFormat: parsed.requestedFormat,
      signal: controller.signal,
    });

    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/audio/tts',
      model: result.modelUsed,
      mode: 'audio_tts',
      inputTokens: result.usage.hasUsage ? result.usage.totalIn : null,
      outputTokens: result.usage.hasUsage ? result.usage.totalOut : null,
      cachedTokens: result.usage.hasUsage ? result.usage.totalCached : null,
      thinkingTokens: result.usage.hasUsage ? result.usage.totalThinking : null,
      usageAvailable: result.usage.hasUsage,
      status: 'success',
      durationMs: Date.now() - startedAtMs,
    });
    res.json({
      audioBase64: result.encoded.buffer.toString('base64'),
      mimeType: result.encoded.mimeType,
      format: result.encoded.format,
      voiceName: parsed.selectedVoice,
      modelUsed: result.modelUsed,
      chunksSynthesized: result.chunksCount,
      wordCount: result.wordCount,
      charCount: result.charCount,
    });
  } catch (error) {
    const formatted = formatGeminiError(error);
    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/audio/tts',
      model: CLAVION_MODELS.tts,
      mode: 'audio_tts',
      status: 'failed',
      inputTokens: null,
      outputTokens: null,
      usageAvailable: false,
      durationMs: Date.now() - startedAtMs,
      errorCategory: `http_${formatted.status}`,
      errorMessage: formatted.message,
    });
    res.status(formatted.status).json({ error: formatted.message });
  } finally {
    clearTimeout(timer);
    req.off('aborted', onClientClose);
    res.off('close', onClientClose);
  }
});

// 6b. SSE Streaming Studio TTS (supports arbitrary 10,000+ word scripts with zero proxy timeout)
router.post('/audio/tts/stream', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 20, 60_000)) {
    res.status(429).json({ error: 'Too many speech synthesis requests.' });
    return;
  }

  const parsed = parseTtsRequestParams(req.body);
  if (!parsed.ok) {
    res.status(parsed.status).json({ error: parsed.error });
    return;
  }

  const exec = await prepareAiExecution(req, CLAVION_MODELS.tts, 'audio_tts_stream');
  if (!exec.allowed) {
    res.status(exec.statusCode).json({ error: exec.error });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const startedAtMs = Date.now();
  const controller = new AbortController();
  const totalTimeoutMs = Math.min(1_200_000, Math.max(180_000, parsed.chunkCount * 35_000));
  const timer = setTimeout(
    () => controller.abort(new Error('Speech synthesis timed out')),
    totalTimeoutMs,
  );

  let clientClosed = false;
  const onClientClose = () => {
    if (res.writableFinished) return;
    clientClosed = true;
    controller.abort(new Error('Client disconnected'));
  };
  req.on('aborted', onClientClose);
  res.on('close', onClientClose);

  const sendSse = (payload: Record<string, unknown>) => {
    if (clientClosed || res.writableEnded) return;
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  let lastProgressState = {
    completed: 0,
    total: parsed.chunkCount,
    percent: 2,
    stage: 'Starting speech synthesis…',
    modelUsed: CLAVION_MODELS.tts as string,
  };

  const heartbeat = setInterval(() => {
    sendSse({ type: 'progress', ...lastProgressState });
  }, 4_500);

  try {
    const result = await synthesizeSpeechScript({
      spokenText: parsed.spokenText,
      selectedVoice: parsed.selectedVoice,
      deliveryStyle: parsed.deliveryStyle,
      requestedFormat: parsed.requestedFormat,
      signal: controller.signal,
      onProgress: (info) => {
        lastProgressState = info;
        sendSse({ type: 'progress', ...info });
      },
    });

    clearInterval(heartbeat);
    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/audio/tts/stream',
      model: result.modelUsed,
      mode: 'audio_tts',
      inputTokens: result.usage.hasUsage ? result.usage.totalIn : null,
      outputTokens: result.usage.hasUsage ? result.usage.totalOut : null,
      cachedTokens: result.usage.hasUsage ? result.usage.totalCached : null,
      thinkingTokens: result.usage.hasUsage ? result.usage.totalThinking : null,
      usageAvailable: result.usage.hasUsage,
      status: 'success',
      durationMs: Date.now() - startedAtMs,
    });
    sendSse({
      type: 'done',
      audioBase64: result.encoded.buffer.toString('base64'),
      mimeType: result.encoded.mimeType,
      format: result.encoded.format,
      voiceName: parsed.selectedVoice,
      modelUsed: result.modelUsed,
      chunksSynthesized: result.chunksCount,
      wordCount: result.wordCount,
      charCount: result.charCount,
    });
  } catch (error) {
    clearInterval(heartbeat);
    const formatted = formatGeminiError(error);
    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/audio/tts/stream',
      model: CLAVION_MODELS.tts,
      mode: 'audio_tts',
      status: clientClosed ? 'cancelled' : 'failed',
      inputTokens: null,
      outputTokens: null,
      usageAvailable: false,
      durationMs: Date.now() - startedAtMs,
      errorCategory: clientClosed ? 'client_aborted' : `http_${formatted.status}`,
      errorMessage: formatted.message,
      cancelled: clientClosed,
    });
    if (!clientClosed) {
      sendSse({ type: 'error', error: formatted.message });
    }
  } finally {
    clearInterval(heartbeat);
    clearTimeout(timer);
    req.off('aborted', onClientClose);
    res.off('close', onClientClose);
    if (!clientClosed && !res.writableEnded) {
      res.end();
    }
  }
});

// 7. Dual-Speaker Podcast / Audio Overview (gemini-3.8-flash-tts, v1beta multiSpeakerVoiceConfig)
router.post('/audio/podcast', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 12, 60_000)) {
    res.status(429).json({ error: 'Too many podcast generation requests.' });
    return;
  }

  const { text, hostVoice, coHostVoice, format } = (req.body || {}) as {
    text?: unknown;
    hostVoice?: unknown;
    coHostVoice?: unknown;
    format?: unknown;
  };
  if (typeof text !== 'string' || !text.trim()) {
    res.status(400).json({ error: 'Source text is required to generate an audio overview.' });
    return;
  }

  const voiceA =
    typeof hostVoice === 'string' && /^[A-Za-z0-9_-]{2,100}$/.test(hostVoice.trim())
      ? hostVoice.trim()
      : 'Puck';
  const voiceB =
    typeof coHostVoice === 'string' && /^[A-Za-z0-9_-]{2,100}$/.test(coHostVoice.trim())
      ? coHostVoice.trim()
      : 'Kore';
  const requestedFormat: 'mp3' | 'wav' = format === 'wav' ? 'wav' : 'mp3';

  const cleanSource = text
    .replace(/```[\s\S]*?```/g, ' [code omitted] ')
    .replace(/[#*_>[\]]/g, '')
    .trim()
    .slice(0, 8000);

  if (!cleanSource) {
    res.status(400).json({ error: 'No speakable content found.' });
    return;
  }

  const exec = await prepareAiExecution(req, CLAVION_MODELS.podcastTts, 'audio_podcast');
  if (!exec.allowed) {
    res.status(exec.statusCode).json({ error: exec.error });
    return;
  }

  const startedAtMs = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('Podcast generation timed out')), 45_000);

  try {
    const ai = getAiClient();
    const scriptResp = await generateContentWithModelFallback(
      CLAVION_FALLBACK_MODELS.liteChain,
      (model) =>
        ai.models.generateContent({
          model,
          contents: `Convert the following material into a crisp, engaging 4 to 6 turn two-host audio overview dialogue between "Alex" and "Sam". Keep each turn 1-2 sentences, conversational, insightful, and natural. Output strict JSON.`,
          config: {
            abortSignal: controller.signal,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                turns: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      speaker: { type: Type.STRING, enum: ['Alex', 'Sam'] },
                      line: { type: Type.STRING },
                    },
                    required: ['speaker', 'line'],
                  },
                },
              },
              required: ['turns'],
            },
            systemInstruction: `Source material:\n${cleanSource}`,
          },
        }),
    );

    const parsedScript = JSON.parse((scriptResp.text ?? '{}').trim()) as {
      turns?: Array<{ speaker?: string; line?: string }>;
    };
    const validTurns = (parsedScript.turns ?? [])
      .filter(
        (t): t is { speaker: 'Alex' | 'Sam'; line: string } =>
          (t.speaker === 'Alex' || t.speaker === 'Sam') &&
          typeof t.line === 'string' &&
          t.line.trim().length > 0,
      )
      .slice(0, 8);

    if (validTurns.length < 2) {
      recordAiUsageEvent({
        requestId: exec.requestId,
        userId: exec.userId,
        isGuest: exec.isGuest,
        endpoint: '/api/audio/podcast',
        model: CLAVION_MODELS.podcastTts,
        mode: 'audio_podcast',
        status: 'failed',
        inputTokens: null,
        outputTokens: null,
        usageAvailable: false,
        durationMs: Date.now() - startedAtMs,
        errorCategory: 'script_structure_error',
        errorMessage: 'Failed to structure podcast dialogue script.',
      });
      res.status(500).json({ error: 'Failed to structure podcast dialogue script.' });
      return;
    }

    const ttsAi = getTtsClient();
    const ttsResp = await ttsAi.models.generateContent({
      model: CLAVION_MODELS.podcastTts,
      contents: [
        {
          role: 'user',
          parts: validTurns.map((turn) => ({
            text: `${turn.speaker}: ${turn.line.trim()}`,
            speechMetadata: {
              speaker: turn.speaker,
              style:
                turn.speaker === 'Alex'
                  ? 'Enthusiastic, insightful podcast host'
                  : 'Curious, articulate analytical co-host',
            },
          })),
        },
      ],
      config: {
        abortSignal: controller.signal,
        responseModalities: ['AUDIO'],
        speechConfig: {
          multiSpeakerVoiceConfig: {
            speakerVoiceConfigs: [
              {
                speaker: 'Alex',
                voiceConfig: { prebuiltVoiceConfig: { voiceName: voiceA } },
              },
              {
                speaker: 'Sam',
                voiceConfig: { prebuiltVoiceConfig: { voiceName: voiceB } },
              },
            ],
          },
        },
      },
    });

    const base64Audio = ttsResp.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      recordAiUsageEvent({
        requestId: exec.requestId,
        userId: exec.userId,
        isGuest: exec.isGuest,
        endpoint: '/api/audio/podcast',
        model: CLAVION_MODELS.podcastTts,
        mode: 'audio_podcast',
        ...extractUsageMeta(ttsResp),
        status: 'failed',
        durationMs: Date.now() - startedAtMs,
        errorCategory: 'empty_audio',
        errorMessage: 'Podcast synthesis returned empty audio.',
      });
      res.status(500).json({ error: 'Podcast synthesis returned empty audio.' });
      return;
    }

    const wavBuffer = Buffer.from(base64Audio, 'base64');
    const encoded =
      requestedFormat === 'mp3'
        ? await convertWavToMp3Buffer(wavBuffer)
        : { buffer: wavBuffer, mimeType: 'audio/wav' as const, format: 'wav' as const };

    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/audio/podcast',
      model: CLAVION_MODELS.podcastTts,
      mode: 'audio_podcast',
      ...extractUsageMeta(ttsResp),
      status: 'success',
      durationMs: Date.now() - startedAtMs,
    });
    res.json({
      audioBase64: encoded.buffer.toString('base64'),
      mimeType: encoded.mimeType,
      format: encoded.format,
      script: validTurns,
    });
  } catch (error) {
    const formatted = formatGeminiError(error);
    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/audio/podcast',
      model: CLAVION_MODELS.podcastTts,
      mode: 'audio_podcast',
      status: 'failed',
      inputTokens: null,
      outputTokens: null,
      usageAvailable: false,
      durationMs: Date.now() - startedAtMs,
      errorCategory: `http_${formatted.status}`,
      errorMessage: formatted.message,
    });
    res.status(formatted.status).json({ error: formatted.message });
  } finally {
    clearTimeout(timer);
  }
});

// 8. Multi-Agent Orchestration Pipeline (Researcher -> Architect/Coder -> Reviewer -> Synthesizer)
router.post('/agent/orchestrate', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 10, 60_000)) {
    res.status(429).json({ error: 'Too many multi-agent pipeline requests. Please wait a moment.' });
    return;
  }

  const { goal, enableWebResearch } = (req.body || {}) as {
    goal?: unknown;
    enableWebResearch?: unknown;
  };
  if (typeof goal !== 'string' || !goal.trim() || goal.length > 6000) {
    res.status(400).json({ error: 'Provide a task goal (1–6000 characters).' });
    return;
  }

  const exec = await prepareAiExecution(req, CLAVION_MODELS.primary, 'multi_agent');
  if (!exec.allowed) {
    res.status(exec.statusCode).json({ error: exec.error });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const sendSse = (payload: Record<string, unknown>) => {
    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    }
  };

  const controller = new AbortController();
  const startedAtMs = Date.now();
  let clientClosed = false;
  req.on('close', () => {
    if (!res.writableEnded) {
      clientClosed = true;
      controller.abort(new Error('Client disconnected'));
    }
  });

  const ai = getAiClient();
  let totalIn = 0;
  let totalOut = 0;
  let hasUsage = false;
  let modelUsed: string = CLAVION_MODELS.primary;

  const trackMeta = (resp: unknown) => {
    const meta = extractUsageMeta(resp);
    if (meta.usageAvailable) {
      hasUsage = true;
      totalIn += meta.inputTokens ?? 0;
      totalOut += meta.outputTokens ?? 0;
    }
  };

  try {
    // Agent 1: Researcher
    sendSse({ type: 'agent_stage', agent: 'Researcher', status: 'running' });
    let citations: Array<{ title: string; url: string }> = [];
    let preGroundedWebContext = '';
    if (enableWebResearch) {
      try {
        const webRes = await searchWebSources(goal.trim());
        citations = webRes.citations.slice(0, 8);
        if (webRes.ok) {
          preGroundedWebContext = `\n\nPre-Grounded Live Web Results:\n${JSON.stringify(webRes.payload).slice(0, 6000)}`;
        }
      } catch {
        // Proceed with model knowledge
      }
    }
    const callResearcher = () =>
      generateContentWithModelFallback(
        CLAVION_FALLBACK_MODELS.primaryChain,
        (model, attemptSignal) =>
          ai.models.generateContent({
            model,
            contents: `Task Goal:\n${goal.trim()}${preGroundedWebContext}\n\nExtract key facts, technical constraints, security/concurrency boundaries, proven patterns, and open risks in crisp bullet points.`,
            config: {
              abortSignal: attemptSignal
                ? AbortSignal.any([controller.signal, attemptSignal])
                : controller.signal,
              systemInstruction:
                'You are the Researcher Agent in a 4-agent team. Gather accurate facts, technical constraints, and edge cases concisely.',
              ...(supportsThinkingModel(model)
                ? { thinkingConfig: { thinkingLevel: clampThinkingLevelForModel(model, ThinkingLevel.MEDIUM) } }
                : {}),
            },
          }),
        (m) => {
          modelUsed = m;
        },
        14_000,
      );

    const researchResp = await callResearcher();
    trackMeta(researchResp);
    const researchText = (researchResp.text ?? '').trim();
    const modelCitations = extractCitationsFromUrls(researchResp);
    if (modelCitations.length > 0) {
      const seen = new Set(citations.map((c) => c.url));
      for (const c of modelCitations) {
        if (!seen.has(c.url)) {
          seen.add(c.url);
          citations.push(c);
        }
      }
    }
    sendSse({ type: 'agent_output', agent: 'Researcher', output: researchText, citations: citations.slice(0, 8) });

    if (clientClosed) return;

    // Agent 2: Coder & Architect (Principal Engineer depth)
    sendSse({ type: 'agent_stage', agent: 'Architect', status: 'running' });
    const buildResp = await generateContentWithModelFallback(
      CLAVION_FALLBACK_MODELS.primaryChain,
      (model, attemptSignal) =>
        ai.models.generateContent({
          model,
          contents: `Task Goal:\n${goal.trim()}\n\nResearch Findings:\n${researchText.slice(0, 6000)}\n\nProduce a complete, zero-placeholder, production-ready technical architecture, implementation, or deliverable with explicit error handling, type safety, and security invariants.`,
          config: {
            abortSignal: attemptSignal
              ? AbortSignal.any([controller.signal, attemptSignal])
              : controller.signal,
            systemInstruction:
              'You are the Principal Architect & Coder Agent. Trace data flows end-to-end (storage -> API -> UI), write complete runnable code without placeholders or TODOs, enforce security-by-default rules, and state trade-offs clearly.',
            ...(supportsThinkingModel(model)
              ? { thinkingConfig: { thinkingLevel: clampThinkingLevelForModel(model, ThinkingLevel.HIGH) } }
              : {}),
          },
        }),
      (m) => {
        modelUsed = m;
      },
      18_000,
    );
    trackMeta(buildResp);
    const buildText = (buildResp.text ?? '').trim();
    sendSse({ type: 'agent_output', agent: 'Architect', output: buildText });

    if (clientClosed) return;

    // Agent 3: Reviewer (Deterministic Static Security/Syntax Audit + Adversarial Principal Review)
    sendSse({ type: 'agent_stage', agent: 'Reviewer', status: 'running' });
    const fencedBlocks: Array<{ language: string; code: string }> = [];
    const fenceRe = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
    let fenceMatch: RegExpExecArray | null;
    while ((fenceMatch = fenceRe.exec(buildText)) !== null && fencedBlocks.length < 4) {
      const codeBody = fenceMatch[2]?.trim();
      if (codeBody && codeBody.length >= 20) {
        fencedBlocks.push({
          language: fenceMatch[1]?.trim() || 'typescript',
          code: codeBody,
        });
      }
    }
    const staticAuditReports = fencedBlocks.map((block, idx) => {
      const audit = analyzeCodeAndSecurity({ code: block.code, language: block.language });
      return { blockIndex: idx + 1, language: block.language, summary: audit.summary, payload: audit.payload };
    });
    const staticAuditContext =
      staticAuditReports.length > 0
        ? `\n\nDeterministic Static Security & Delimiter Scan Results:\n${JSON.stringify(staticAuditReports).slice(0, 3500)}`
        : '';

    const reviewResp = await generateContentWithModelFallback(
      CLAVION_FALLBACK_MODELS.primaryChain,
      (model, attemptSignal) =>
        ai.models.generateContent({
          model,
          contents: `Goal:\n${goal.trim()}\n\nDraft Solution:\n${buildText.slice(0, 9000)}${staticAuditContext}\n\nAudit strictly for bugs, race conditions, security risks (XSS, SQLi, SSRF, hardcoded secrets, auth bypass), ungrounded claims, missing edge cases, and unbalanced syntax. Provide exact actionable fixes.`,
          config: {
            abortSignal: attemptSignal
              ? AbortSignal.any([controller.signal, attemptSignal])
              : controller.signal,
            systemInstruction:
              'You are an adversarial Principal Security & Code Reviewer Agent. Catch concrete flaws, delimiter mismatches, missing error paths, and edge cases concisely.',
            ...(supportsThinkingModel(model)
              ? { thinkingConfig: { thinkingLevel: clampThinkingLevelForModel(model, ThinkingLevel.HIGH) } }
              : {}),
          },
        }),
      (m) => {
        modelUsed = m;
      },
      16_000,
    );
    trackMeta(reviewResp);
    const reviewText = (reviewResp.text ?? '').trim();
    sendSse({
      type: 'agent_output',
      agent: 'Reviewer',
      output: reviewText,
      ...(staticAuditReports.length > 0
        ? { staticAuditSummary: staticAuditReports.map((r) => `Block #${r.blockIndex} (${r.language}): ${r.summary}`) }
        : {}),
    });

    if (clientClosed) return;

    // Agent 4: Synthesizer
    sendSse({ type: 'agent_stage', agent: 'Synthesizer', status: 'running' });
    const synthResp = await generateContentWithModelFallback(
      CLAVION_FALLBACK_MODELS.primaryChain,
      (model, attemptSignal) =>
        ai.models.generateContent({
          model,
          contents: `Original Goal:\n${goal.trim()}\n\nResearcher Notes:\n${researchText.slice(0, 4000)}\n\nArchitect Solution:\n${buildText.slice(0, 7000)}\n\nReviewer Critique & Static Audit:\n${reviewText.slice(0, 4000)}\n\nSynthesize the final polished, corrected, verified deliverable incorporating every valid reviewer and security-audit fix with zero placeholders.`,
          config: {
            abortSignal: attemptSignal
              ? AbortSignal.any([controller.signal, attemptSignal])
              : controller.signal,
            systemInstruction:
              'You are the Principal Synthesizer Agent. Merge the engineering, security, and research passes into one authoritative, verified Markdown deliverable.',
            ...(supportsThinkingModel(model)
              ? { thinkingConfig: { thinkingLevel: clampThinkingLevelForModel(model, ThinkingLevel.HIGH) } }
              : {}),
          },
        }),
      (m) => {
        modelUsed = m;
      },
      18_000,
    );
    trackMeta(synthResp);
    const finalText = (synthResp.text ?? '').trim();

    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/agent/orchestrate',
      model: modelUsed,
      mode: 'multi_agent',
      status: 'success',
      inputTokens: hasUsage ? totalIn : null,
      outputTokens: hasUsage ? totalOut : null,
      usageAvailable: hasUsage,
      durationMs: Date.now() - startedAtMs,
    });

    sendSse({
      type: 'agent_done',
      finalOutput: finalText,
      citations,
      usage: hasUsage ? { inputTokens: totalIn, outputTokens: totalOut } : null,
    });
  } catch (error) {
    const formatted = formatGeminiError(error);
    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/agent/orchestrate',
      model: modelUsed,
      mode: 'multi_agent',
      status: clientClosed ? 'cancelled' : 'failed',
      inputTokens: hasUsage ? totalIn : null,
      outputTokens: hasUsage ? totalOut : null,
      usageAvailable: hasUsage,
      durationMs: Date.now() - startedAtMs,
      errorCategory: clientClosed ? 'client_aborted' : `http_${formatted.status}`,
      errorMessage: formatted.message,
    });
    if (!clientClosed) {
      sendSse({ type: 'agent_error', error: formatted.message });
    }
  } finally {
    res.end();
  }
});

function extractCitationsFromUrls(response: unknown): Array<{ title: string; url: string }> {
  const c = response as {
    candidates?: Array<{
      groundingMetadata?: {
        groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
      };
    }>;
  };
  const chunks = c?.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const seen = new Set<string>();
  const out: Array<{ title: string; url: string }> = [];
  for (const item of chunks) {
    const uri = item?.web?.uri;
    if (!uri || !/^https?:\/\//i.test(uri) || seen.has(uri)) continue;
    seen.add(uri);
    out.push({
      title: (item.web?.title || uri).slice(0, 180),
      url: uri.slice(0, 500),
    });
  }
  return out.slice(0, 8);
}

// 9. Prompt Enhancer (100% free-tier gemini-3.1-flash-lite)
router.post('/prompt/enhance', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 30, 60_000)) {
    res.status(429).json({ error: 'Too many prompt enhancement requests.' });
    return;
  }

  const { prompt, mode } = (req.body || {}) as { prompt?: unknown; mode?: unknown };
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 4000) {
    res.status(400).json({ error: 'Provide a prompt between 1 and 4000 characters.' });
    return;
  }

  const cleanPrompt = prompt.trim();
  const targetMode =
    typeof mode === 'string' && ALLOWED_MODES.has(mode as IntelligenceMode) ? mode : 'auto';

  const exec = await prepareAiExecution(req, CLAVION_MODELS.lite, 'prompt_enhance');
  if (!exec.allowed) {
    res.status(exec.statusCode).json({ error: exec.error });
    return;
  }

  const startedAtMs = Date.now();
  let modelUsed: string = CLAVION_MODELS.lite;
  try {
    const ai = getAiClient();
    const response = await generateContentWithModelFallback(
      CLAVION_FALLBACK_MODELS.liteChain,
      (model) =>
        ai.models.generateContent({
          model,
          contents: [
            `Selected Intelligence Mode: ${targetMode}`,
            `Original User Prompt:\n${cleanPrompt}`,
            'Rewrite and upgrade this prompt so it produces the highest quality, clearest, most actionable AI output possible. Preserve the exact language and script of the user (English, Bengali, Banglish, Hindi, Arabic, Urdu, Spanish, French, German, Japanese, Chinese, Korean, or any other language). Do NOT invent new requirements unrelated to the user intent. Return ONLY the upgraded prompt text without quotes or commentary.',
          ].join('\n\n'),
          config: {
            systemInstruction:
              'You are a Prompt Engineering Specialist. Transform rough prompts into sharp, well-scoped, context-rich prompts while staying faithful to user intent and language.',
          },
        }),
      (m) => {
        modelUsed = m;
      },
    );

    const enhancedPrompt = (response.text ?? '').trim() || cleanPrompt;
    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/prompt/enhance',
      model: modelUsed,
      mode: 'prompt_enhance',
      ...extractUsageMeta(response),
      status: 'success',
      durationMs: Date.now() - startedAtMs,
    });
    res.json({ enhancedPrompt });
  } catch (error) {
    const formatted = formatGeminiError(error);
    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/prompt/enhance',
      model: modelUsed,
      mode: 'prompt_enhance',
      status: 'failed',
      inputTokens: null,
      outputTokens: null,
      usageAvailable: false,
      durationMs: Date.now() - startedAtMs,
      errorCategory: `http_${formatted.status}`,
      errorMessage: formatted.message,
    });
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 10. Smart Follow-Up Suggestions (free-tier gemini-3.1-flash-lite structured output)
router.post('/chat/followups', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 40, 60_000)) {
    res.status(429).json({ error: 'Too many follow-up generation requests.' });
    return;
  }

  const { prompt, reply } = (req.body || {}) as { prompt?: unknown; reply?: unknown };
  if (typeof prompt !== 'string' || !prompt.trim() || typeof reply !== 'string' || !reply.trim()) {
    res.status(400).json({ error: 'Both prompt and reply strings are required.' });
    return;
  }

  const exec = await prepareAiExecution(req, CLAVION_MODELS.lite, 'chat_followups');
  if (!exec.allowed) {
    res.status(exec.statusCode).json({ error: exec.error });
    return;
  }

  const startedAtMs = Date.now();
  let modelUsed: string = CLAVION_MODELS.lite;
  try {
    const ai = getAiClient();
    const response = await generateContentWithModelFallback(
      CLAVION_FALLBACK_MODELS.liteChain,
      (model) =>
        ai.models.generateContent({
          model,
          contents: [
            `User Prompt: ${prompt.trim().slice(0, 1200)}`,
            `Assistant Answer Snippet: ${reply.trim().slice(0, 2200)}`,
            'Generate 3 crisp, high-value, non-redundant follow-up prompts the user would naturally ask next (matching the user language). Keep each under 85 characters.',
          ].join('\n\n'),
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                followUps: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: ['followUps'],
            },
          },
        }),
      (m) => {
        modelUsed = m;
      },
    );

    const parsed = JSON.parse((response.text ?? '{}').trim()) as { followUps?: unknown };
    const followUps = Array.isArray(parsed.followUps)
      ? parsed.followUps
          .filter((item): item is string => typeof item === 'string' && item.trim().length >= 4)
          .map((item) => item.trim().slice(0, 100))
          .slice(0, 3)
      : [];

    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/chat/followups',
      model: modelUsed,
      mode: 'chat_followups',
      ...extractUsageMeta(response),
      status: 'success',
      durationMs: Date.now() - startedAtMs,
    });
    res.json({ followUps });
  } catch (error) {
    const formatted = formatGeminiError(error);
    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/chat/followups',
      model: modelUsed,
      mode: 'chat_followups',
      status: 'failed',
      inputTokens: null,
      outputTokens: null,
      usageAvailable: false,
      durationMs: Date.now() - startedAtMs,
      errorCategory: `http_${formatted.status}`,
      errorMessage: formatted.message,
    });
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 11. Multi-Wave Deep Research Report Pipeline (100% Free-Tier Parallel Web Search + High Thinking Synthesis)
router.post('/research/deep', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 8, 60_000)) {
    res.status(429).json({ error: 'Too many deep research requests. Please wait briefly.' });
    return;
  }

  const { topic } = (req.body || {}) as { topic?: unknown };
  if (typeof topic !== 'string' || !topic.trim() || topic.length > 3000) {
    res.status(400).json({ error: 'Provide a research topic between 1 and 3000 characters.' });
    return;
  }

  const cleanTopic = topic.trim();
  const exec = await prepareAiExecution(req, CLAVION_MODELS.primary, 'deep_research');
  if (!exec.allowed) {
    res.status(exec.statusCode).json({ error: exec.error });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const sendSse = (payload: Record<string, unknown>) => {
    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    }
  };

  const controller = new AbortController();
  const startedAtMs = Date.now();
  let clientClosed = false;
  req.on('close', () => {
    if (!res.writableEnded) {
      clientClosed = true;
      controller.abort(new Error('Client disconnected'));
    }
  });

  const ai = getAiClient();
  let totalIn = 0;
  let totalOut = 0;
  let hasUsage = false;
  let modelUsed: string = CLAVION_MODELS.primary;

  const trackMeta = (resp: unknown) => {
    const meta = extractUsageMeta(resp);
    if (meta.usageAvailable) {
      hasUsage = true;
      totalIn += meta.inputTokens ?? 0;
      totalOut += meta.outputTokens ?? 0;
    }
  };

  try {
    // Wave 1: Query Decomposition Planner
    const currentYear = new Date().getUTCFullYear();
    sendSse({ type: 'research_stage', stage: 'Planning 3 verification-focused research angles…' });
    const planResp = await generateContentWithModelFallback(
      CLAVION_FALLBACK_MODELS.liteChain,
      (model) =>
        ai.models.generateContent({
          model,
          contents: `Research Topic: "${cleanTopic}"\nCurrent year: ${currentYear}\n\nBreak this into 3 distinct, specific web-search sub-queries covering:\n1. Primary authoritative sources & current ${currentYear} facts/state\n2. Quantitative data, benchmarks, pricing, or official dates\n3. Counter-evidence, risks, limitations, or conflicting reports\nKeep each query focused and high-signal.`,
          config: {
            abortSignal: controller.signal,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                queries: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      angle: { type: Type.STRING },
                      query: { type: Type.STRING },
                    },
                    required: ['angle', 'query'],
                  },
                },
              },
              required: ['queries'],
            },
          },
        }),
    );
    trackMeta(planResp);

    const parsedPlan = JSON.parse((planResp.text ?? '{}').trim()) as {
      queries?: Array<{ angle?: string; query?: string }>;
    };
    const queries = (parsedPlan.queries ?? [])
      .filter((q) => typeof q?.query === 'string' && q.query.trim())
      .slice(0, 3)
      .map((q, idx) => ({
        angle: (q.angle || `Angle ${idx + 1}`).trim().slice(0, 80),
        query: q.query!.trim().slice(0, 220),
      }));

    if (queries.length === 0) {
      queries.push({ angle: 'Primary Research', query: cleanTopic.slice(0, 220) });
    }

    sendSse({ type: 'research_plan', queries });
    if (clientClosed) return;

    // Wave 2: Parallel Live Web Grounded Investigation (built-in Google Search + live web search fallback)
    sendSse({ type: 'research_stage', stage: `Searching live sources across ${queries.length} tracks…` });
    const searchResults = await Promise.allSettled(
      queries.map(async (item) => {
        const webGround = await searchWebSources(item.query).catch(() => ({
          ok: false,
          summary: '',
          payload: {},
          citations: [] as Array<{ title: string; url: string }>,
        }));
        const webContextBlock = webGround.ok
          ? `\n\nRetrieved Live Web Sources:\n${JSON.stringify(webGround.payload).slice(0, 5000)}`
          : '';

        const resp = await generateContentWithModelFallback(
          CLAVION_FALLBACK_MODELS.primaryChain,
          (model, attemptSignal) =>
            ai.models.generateContent({
              model,
              contents: `Investigate rigorously from the verified retrieved sources.${webContextBlock}\nTopic: ${cleanTopic}\nAngle: ${item.angle}\nResearch Query: ${item.query}\n\nRules:\n- Synthesize concrete numbers, dates, versions, and engineering trade-offs concisely.\n- Flag unverified or missing details explicitly instead of guessing.`,
              config: {
                abortSignal: attemptSignal
                  ? AbortSignal.any([controller.signal, attemptSignal])
                  : controller.signal,
                ...(supportsThinkingModel(model)
                  ? { thinkingConfig: { thinkingLevel: clampThinkingLevelForModel(model, ThinkingLevel.MEDIUM) } }
                  : {}),
              },
            }),
          (m) => {
            modelUsed = m;
          },
          14_000,
        );
        trackMeta(resp);
        const text = (resp.text ?? '').trim();
        const modelCites = extractCitationsFromUrls(resp);
        const seenTrack = new Set<string>();
        const cites: Array<{ title: string; url: string }> = [];
        for (const c of [...modelCites, ...webGround.citations]) {
          if (c.url && !seenTrack.has(c.url)) {
            seenTrack.add(c.url);
            cites.push(c);
          }
        }
        sendSse({
          type: 'research_finding',
          angle: item.angle,
          summary: text.slice(0, 600),
          citations: cites.slice(0, 8),
        });
        return { angle: item.angle, text, citations: cites.slice(0, 8) };
      }),
    );

    if (clientClosed) return;

    const mergedFindings: string[] = [];
    const seenCites = new Set<string>();
    const allCitations: Array<{ title: string; url: string }> = [];

    for (const outcome of searchResults) {
      if (outcome.status === 'fulfilled') {
        mergedFindings.push(`### ${outcome.value.angle}\n${outcome.value.text}`);
        for (const c of outcome.value.citations) {
          if (!seenCites.has(c.url)) {
            seenCites.add(c.url);
            allCitations.push(c);
          }
        }
      }
    }

    // Wave 3: Executive Research Synthesis
    sendSse({ type: 'research_stage', stage: 'Synthesizing fact-checked Markdown report…' });
    const synthResp = await generateContentWithModelFallback(
      CLAVION_FALLBACK_MODELS.primaryChain,
      (model, attemptSignal) =>
        ai.models.generateContent({
          model,
          contents: [
            `Research Topic: ${cleanTopic}`,
            `Collected Multi-Angle Research (${new Date().toISOString().slice(0, 10)}):\n${mergedFindings.join('\n\n').slice(0, 18_000)}`,
            'Synthesize an authoritative, strictly fact-checked Markdown research report with:\n1. **Bottom-Line Executive Summary** (direct answer upfront)\n2. **Verified Evidence & Comparison Table** (with exact dates/figures from the retrieved tracks)\n3. **Conflicting Reports, Risks & Unverified Gaps** (explicitly distinguish verified claims from unconfirmed details—zero fabrication)\n4. **Concrete Actionable Recommendations**\nMatch the language of the research topic (Bengali, Banglish, or English).',
          ].join('\n\n'),
          config: {
            abortSignal: attemptSignal
              ? AbortSignal.any([controller.signal, attemptSignal])
              : controller.signal,
            ...(supportsThinkingModel(model)
              ? { thinkingConfig: { thinkingLevel: clampThinkingLevelForModel(model, ThinkingLevel.XHIGH) } }
              : {}),
          },
        }),
      (m) => {
        modelUsed = m;
      },
      18_000,
    );
    trackMeta(synthResp);
    const reportMarkdown = (synthResp.text ?? '').trim();

    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/research/deep',
      model: modelUsed,
      mode: 'deep_research',
      status: 'success',
      inputTokens: hasUsage ? totalIn : null,
      outputTokens: hasUsage ? totalOut : null,
      usageAvailable: hasUsage,
      durationMs: Date.now() - startedAtMs,
    });

    sendSse({
      type: 'research_done',
      reportMarkdown,
      citations: allCitations.slice(0, 12),
      usage: hasUsage ? { inputTokens: totalIn, outputTokens: totalOut } : null,
    });
  } catch (error) {
    const formatted = formatGeminiError(error);
    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/research/deep',
      model: modelUsed,
      mode: 'deep_research',
      status: clientClosed ? 'cancelled' : 'failed',
      inputTokens: hasUsage ? totalIn : null,
      outputTokens: hasUsage ? totalOut : null,
      usageAvailable: hasUsage,
      durationMs: Date.now() - startedAtMs,
      errorCategory: clientClosed ? 'client_aborted' : `http_${formatted.status}`,
      errorMessage: formatted.message,
    });
    if (!clientClosed) {
      sendSse({ type: 'research_error', error: formatted.message });
    }
  } finally {
    res.end();
  }
});

// 12. Clavion Visual Studio — Free-Tier Text-to-SVG Artwork, Diagrams & Thumbnails
function sanitizeGeneratedSvg(raw: string): string {
  const fenced = /```(?:svg|xml|html)?\s*([\s\S]*?)```/i.exec(raw);
  const candidate = (fenced ? fenced[1] : raw).trim();
  const svgStart = candidate.search(/<svg\b/i);
  const svgEnd = candidate.toLowerCase().lastIndexOf('</svg>');
  if (svgStart === -1 || svgEnd === -1) return '';
  let svg = candidate.slice(svgStart, svgEnd + 6);
  svg = svg
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(['"])[\s\S]*?\1/gi, '')
    .replace(/javascript:/gi, '');
  return svg.trim();
}

router.post('/studio/visual', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 20, 60_000)) {
    res.status(429).json({ error: 'Too many visual studio requests. Please wait briefly.' });
    return;
  }

  const { prompt, style, aspect } = (req.body || {}) as {
    prompt?: unknown;
    style?: unknown;
    aspect?: unknown;
  };

  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 2000) {
    res.status(400).json({ error: 'Provide a visual description between 1 and 2000 characters.' });
    return;
  }

  const cleanPrompt = prompt.trim();
  const cleanStyle =
    style === 'diagram' ||
    style === 'thumbnail' ||
    style === 'icon' ||
    style === 'poster' ||
    style === 'illustration'
      ? style
      : 'illustration';
  const viewBox =
    aspect === '1:1'
      ? '0 0 800 800'
      : aspect === '4:3'
        ? '0 0 960 720'
        : '0 0 1280 720';

  const exec = await prepareAiExecution(req, CLAVION_MODELS.primary, 'visual_studio');
  if (!exec.allowed) {
    res.status(exec.statusCode).json({ error: exec.error });
    return;
  }

  const startedAtMs = Date.now();
  let modelUsed: string = CLAVION_MODELS.primary;
  try {
    const ai = getAiClient();
    const response = await generateContentWithModelFallback(
      CLAVION_FALLBACK_MODELS.primaryChain,
      (model, attemptSignal) =>
        ai.models.generateContent({
          model,
          contents: [
            `Design a crisp, high-craft standalone SVG graphic.`,
            `Visual Prompt: ${cleanPrompt}`,
            `Target Style: ${cleanStyle}`,
            `Exact viewBox="${viewBox}" width="100%" height="auto" xmlns="http://www.w3.org/2000/svg".`,
            `Requirements:`,
            `- Rich layered vector composition with defs/linearGradient/radialGradient, subtle glow/shadows, crisp typography (system-ui, sans-serif), balanced whitespace, and zero overlapping text.`,
            `- Support Bengali/English text cleanly if requested in the prompt.`,
            `- Self-contained SVG only: no external <image href>, no <script>, no inline event handlers.`,
            `- Return ONLY the raw <svg ...>...</svg> markup.`,
          ].join('\n'),
          config: {
            ...(attemptSignal ? { abortSignal: attemptSignal } : {}),
            systemInstruction:
              'You are a Principal Brand & Vector Graphics Designer. Output only clean, rich, production-grade standalone <svg> artwork.',
            ...(supportsThinkingModel(model)
              ? { thinkingConfig: { thinkingLevel: clampThinkingLevelForModel(model, ThinkingLevel.MEDIUM) } }
              : {}),
          },
        }),
      (m) => {
        modelUsed = m;
      },
      26_000,
    );

    const svg = sanitizeGeneratedSvg(response.text ?? '');
    if (!svg) {
      throw new Error('Visual generator could not synthesize valid SVG markup. Try refining your prompt.');
    }

    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/studio/visual',
      model: modelUsed,
      mode: 'visual_studio',
      ...extractUsageMeta(response),
      status: 'success',
      durationMs: Date.now() - startedAtMs,
    });

    res.json({ svg, modelUsed });
  } catch (error) {
    const formatted = formatGeminiError(error);
    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/studio/visual',
      model: modelUsed,
      mode: 'visual_studio',
      status: 'failed',
      inputTokens: null,
      outputTokens: null,
      usageAvailable: false,
      durationMs: Date.now() - startedAtMs,
      errorCategory: `http_${formatted.status}`,
      errorMessage: formatted.message,
    });
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 13. Clavion YouTube Channel Cloner & Viral Script/Prompt/Metadata Studio
router.post('/youtube/clone', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 15, 60_000)) {
    res.status(429).json({ error: 'Too many YouTube channel clone requests. Please wait briefly.' });
    return;
  }

  const { channelUrl } = (req.body || {}) as { channelUrl?: unknown };
  if (typeof channelUrl !== 'string' || !channelUrl.trim()) {
    res.status(400).json({ error: 'Paste a YouTube channel URL or @handle to clone.' });
    return;
  }

  const normalized = normalizeYouTubeChannelUrl(channelUrl);
  if (!normalized.ok) {
    res.status(400).json({ error: normalized.error });
    return;
  }

  const exec = await prepareAiExecution(req, CLAVION_MODELS.primary, 'youtube_clone');
  if (!exec.allowed) {
    res.status(exec.statusCode).json({ error: exec.error });
    return;
  }

  const startedAtMs = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('YouTube clone timed out.')), 45_000);
  req.on('close', () => {
    if (!res.writableFinished) controller.abort();
  });

  let modelUsed: string = CLAVION_MODELS.primary;
  try {
    const result = await cloneYouTubeChannelWithAi(normalized.url, controller.signal);
    modelUsed = result.modelUsed;

    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/youtube/clone',
      model: modelUsed,
      mode: 'youtube_clone',
      inputTokens: result.usage.inputTokens,
      outputTokens: result.usage.outputTokens,
      usageAvailable: result.usage.inputTokens !== null,
      status: 'success',
      durationMs: Date.now() - startedAtMs,
    });

    res.json({ profile: result.profile, modelUsed });
  } catch (error) {
    if (error instanceof YouTubeChannelValidationError) {
      res.status(error.statusCode).json({ error: error.message });
      return;
    }
    const formatted = formatGeminiError(error);
    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/youtube/clone',
      model: modelUsed,
      mode: 'youtube_clone',
      status: 'failed',
      inputTokens: null,
      outputTokens: null,
      usageAvailable: false,
      durationMs: Date.now() - startedAtMs,
      errorCategory: `http_${formatted.status}`,
      errorMessage: formatted.message,
    });
    res.status(formatted.status).json({ error: formatted.message });
  } finally {
    clearTimeout(timer);
  }
});

router.post('/youtube/produce', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 15, 60_000)) {
    res.status(429).json({ error: 'Too many YouTube production requests. Please wait briefly.' });
    return;
  }

  const body = (req.body || {}) as {
    channelProfile?: unknown;
    topic?: unknown;
    format?: unknown;
    promptType?: unknown;
    visualStyle?: unknown;
    language?: unknown;
    customDemand?: unknown;
  };

  if (typeof body.topic !== 'string' || body.topic.trim().length < 3 || body.topic.length > 500) {
    res.status(400).json({ error: 'Provide a clear video topic (3 to 500 characters).' });
    return;
  }

  const format: 'shorts' | 'long' = body.format === 'shorts' ? 'shorts' : 'long';
  const promptType: YouTubePromptType =
    body.promptType === 'image' || body.promptType === 'video' || body.promptType === 'both'
      ? body.promptType
      : 'both';
  const visualStyle =
    typeof body.visualStyle === 'string' && body.visualStyle.trim()
      ? body.visualStyle.trim().slice(0, 120)
      : 'Cinematic High-Contrast Storytelling';
  const language =
    typeof body.language === 'string' && body.language.trim()
      ? body.language.trim().slice(0, 60)
      : 'auto';
  const customDemand =
    typeof body.customDemand === 'string' ? body.customDemand.trim().slice(0, 800) : '';

  const channelProfile: Partial<YouTubeChannelProfile> | undefined =
    body.channelProfile && typeof body.channelProfile === 'object'
      ? (body.channelProfile as Partial<YouTubeChannelProfile>)
      : undefined;

  const exec = await prepareAiExecution(req, CLAVION_MODELS.primary, 'youtube_produce');
  if (!exec.allowed) {
    res.status(exec.statusCode).json({ error: exec.error });
    return;
  }

  const startedAtMs = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('YouTube production timed out.')), 55_000);
  req.on('close', () => {
    if (!res.writableFinished) controller.abort();
  });

  let modelUsed: string = CLAVION_MODELS.primary;
  try {
    const result = await produceYouTubeVideoPackage({
      channelProfile,
      topic: body.topic.trim(),
      format,
      promptType,
      visualStyle,
      language,
      customDemand,
      signal: controller.signal,
    });
    modelUsed = result.modelUsed;

    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/youtube/produce',
      model: modelUsed,
      mode: 'youtube_produce',
      inputTokens: result.usage.inputTokens,
      outputTokens: result.usage.outputTokens,
      usageAvailable: result.usage.inputTokens !== null,
      status: 'success',
      durationMs: Date.now() - startedAtMs,
    });

    res.json({ production: result.production, modelUsed });
  } catch (error) {
    const formatted = formatGeminiError(error);
    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/youtube/produce',
      model: modelUsed,
      mode: 'youtube_produce',
      status: 'failed',
      inputTokens: null,
      outputTokens: null,
      usageAvailable: false,
      durationMs: Date.now() - startedAtMs,
      errorCategory: `http_${formatted.status}`,
      errorMessage: formatted.message,
    });
    res.status(formatted.status).json({ error: formatted.message });
  } finally {
    clearTimeout(timer);
  }
});

router.post('/video/edit', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 15, 60_000)) {
    res.status(429).json({ error: 'Too many video editing requests. Please wait briefly.' });
    return;
  }

  const body = (req.body || {}) as {
    script?: unknown;
    voiceoverInfo?: unknown;
    instructions?: unknown;
    images?: unknown;
    videos?: unknown;
    aspectRatio?: unknown;
    styleVibe?: unknown;
    gradingPreset?: unknown;
    vfxId?: unknown;
  };

  if (typeof body.script !== 'string' || body.script.trim().length < 5 || body.script.length > 20000) {
    res.status(400).json({ error: 'Provide a valid script or voiceover narration (5 to 20,000 characters).' });
    return;
  }

  const script = body.script.trim();
  const voiceoverInfo = typeof body.voiceoverInfo === 'string' ? body.voiceoverInfo.trim().slice(0, 1000) : '';
  const instructions = typeof body.instructions === 'string' ? body.instructions.trim().slice(0, 1500) : '';
  const aspectRatio = typeof body.aspectRatio === 'string' ? body.aspectRatio.trim().slice(0, 60) : '16:9';
  const styleVibe = typeof body.styleVibe === 'string' ? body.styleVibe.trim().slice(0, 100) : 'Cinematic High-Retention';
  const gradingPreset = typeof body.gradingPreset === 'string' ? body.gradingPreset.trim().slice(0, 60) : undefined;
  const vfxId = typeof body.vfxId === 'string' ? body.vfxId.trim().slice(0, 60) : undefined;

  const images = Array.isArray(body.images)
    ? body.images.map((img: any) => ({
        name: String(img?.name || 'Image').slice(0, 120),
        url: typeof img?.url === 'string' ? img.url.slice(0, 400) : undefined,
        description: typeof img?.description === 'string' ? img.description.slice(0, 200) : undefined,
      })).slice(0, 50)
    : [];

  const videos = Array.isArray(body.videos)
    ? body.videos.map((vid: any) => ({
        name: String(vid?.name || 'Video Clip').slice(0, 120),
        url: typeof vid?.url === 'string' ? vid.url.slice(0, 400) : undefined,
        durationSec: typeof vid?.durationSec === 'number' ? vid.durationSec : undefined,
      })).slice(0, 50)
    : [];

  const exec = await prepareAiExecution(req, CLAVION_MODELS.primary, 'video_edit');
  if (!exec.allowed) {
    res.status(exec.statusCode).json({ error: exec.error });
    return;
  }

  const startedAtMs = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('Video editing timed out.')), 60_000);
  req.on('close', () => {
    if (!res.writableFinished) controller.abort();
  });

  let modelUsed: string = CLAVION_MODELS.primary;
  try {
    const result = await produceAiVideoEditProject({
      script,
      voiceoverInfo,
      instructions,
      images,
      videos,
      aspectRatio,
      styleVibe,
      gradingPreset,
      vfxId,
    });
    modelUsed = result.modelUsed;

    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/video/edit',
      model: modelUsed,
      mode: 'video_edit',
      inputTokens: null,
      outputTokens: null,
      usageAvailable: false,
      status: 'success',
      durationMs: Date.now() - startedAtMs,
    });

    res.json({ project: result.project, modelUsed });
  } catch (error) {
    const formatted = formatGeminiError(error);
    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/video/edit',
      model: modelUsed,
      mode: 'video_edit',
      status: 'failed',
      inputTokens: null,
      outputTokens: null,
      usageAvailable: false,
      durationMs: Date.now() - startedAtMs,
      errorCategory: `http_${formatted.status}`,
      errorMessage: formatted.message,
    });
    res.status(formatted.status).json({ error: formatted.message });
  } finally {
    clearTimeout(timer);
  }
});

router.get('/video/hyperframes/presets', (_req: Request, res: Response) => {
  res.json(getHyperframesCatalog());
});

router.post('/video/hyperframes/compile', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 30, 60_000)) {
    res.status(429).json({ error: 'Too many HyperFrames compile requests.' });
    return;
  }
  const { project, gradingPreset, vfxId } = (req.body || {}) as {
    project?: any;
    gradingPreset?: unknown;
    vfxId?: unknown;
  };
  if (!project || typeof project !== 'object' || !Array.isArray(project.scenes)) {
    res.status(400).json({ error: 'Valid video editing project with scenes array is required.' });
    return;
  }
  try {
    const compiled = await compileProjectToHyperframesHtml(project, {
      gradingPreset: typeof gradingPreset === 'string' ? gradingPreset.trim().slice(0, 60) : undefined,
      vfxId: typeof vfxId === 'string' && vfxId.trim() ? vfxId.trim().slice(0, 60) : undefined,
    });
    res.json({
      hyperframesHtml: compiled.html,
      hyperframesStats: compiled.stats,
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to compile HyperFrames composition.',
    });
  }
});

// ---------------------------------------------------------------------------
// 14. Clavion 8-Pillar Apex Core Endpoints (/api/apex/*)
// ---------------------------------------------------------------------------
router.get('/apex/health', (req: Request, res: Response) => {
  if (!checkRateLimit(req, 40, 60_000)) {
    res.status(429).json({ error: 'Too many health check requests.' });
    return;
  }
  res.json(getApexHealthSnapshot());
});

router.post('/apex/heal', (req: Request, res: Response) => {
  if (!checkRateLimit(req, 10, 60_000)) {
    res.status(429).json({ error: 'Too many circuit reset requests. Please wait briefly.' });
    return;
  }
  const circuits = healAllCircuits();
  res.json({ healed: true, circuits, snapshot: getApexHealthSnapshot() });
});

router.post('/apex/solve', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 15, 60_000)) {
    res.status(429).json({ error: 'Too many Next-Gen DAG solve requests. Please wait briefly.' });
    return;
  }
  const { problem, context } = (req.body || {}) as { problem?: unknown; context?: unknown };
  if (typeof problem !== 'string' || problem.trim().length < 6) {
    res.status(400).json({ error: 'Provide a clear problem statement (at least 6 characters).' });
    return;
  }
  const exec = await prepareAiExecution(req, CLAVION_MODELS.primary, 'apex_dag_solve');
  if (!exec.allowed) {
    res.status(exec.statusCode).json({ error: exec.error });
    return;
  }
  try {
    const result = await runNextGenDagSolve({
      problem: problem.trim(),
      context: typeof context === 'string' ? context.trim() : undefined,
    });
    res.json(result);
  } catch (error) {
    const formatted = formatGeminiError(error);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

router.post('/apex/synthetic', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 12, 60_000)) {
    res.status(429).json({ error: 'Too many synthetic data generation requests.' });
    return;
  }
  const { domain, count, difficulty } = (req.body || {}) as {
    domain?: unknown;
    count?: unknown;
    difficulty?: unknown;
  };
  if (typeof domain !== 'string' || domain.trim().length < 3) {
    res.status(400).json({ error: 'Provide a valid domain or task description.' });
    return;
  }
  const tier =
    difficulty === 'hard' || difficulty === 'adversarial' ? difficulty : 'standard';
  const exec = await prepareAiExecution(req, CLAVION_MODELS.primary, 'apex_synthetic');
  if (!exec.allowed) {
    res.status(exec.statusCode).json({ error: exec.error });
    return;
  }
  try {
    const result = await generateSyntheticDataset({
      domain: domain.trim(),
      count: typeof count === 'number' ? count : 5,
      difficulty: tier,
    });
    res.json(result);
  } catch (error) {
    const formatted = formatGeminiError(error);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

router.post('/apex/memory-search', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 30, 60_000)) {
    res.status(429).json({ error: 'Too many vector memory search requests.' });
    return;
  }
  const { query, memories } = (req.body || {}) as {
    query?: unknown;
    memories?: unknown;
  };
  if (typeof query !== 'string' || !query.trim()) {
    res.status(400).json({ error: 'Search query is required.' });
    return;
  }
  const parsedMems: Array<{ content: string; category: MemoryCategory }> = Array.isArray(memories)
    ? memories
        .filter(
          (m): m is { content: string; category: MemoryCategory } =>
            Boolean(m) &&
            typeof m === 'object' &&
            typeof (m as { content?: unknown }).content === 'string',
        )
        .slice(0, 40)
    : [];
  const hits = await rankMemoriesWithVectorNetwork(query.trim(), parsedMems, 10);
  res.json({ hits });
});

router.post('/apex/predict', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 25, 60_000)) {
    res.status(429).json({ error: 'Too many predictive synthesis requests.' });
    return;
  }
  const { recentTurns, activeYoutubeContext } = (req.body || {}) as {
    recentTurns?: unknown;
    activeYoutubeContext?: unknown;
  };
  const cleanTurns = Array.isArray(recentTurns)
    ? recentTurns
        .filter(
          (t): t is { role: 'user' | 'assistant'; content: string } =>
            Boolean(t) &&
            typeof t === 'object' &&
            ((t as { role?: unknown }).role === 'user' || (t as { role?: unknown }).role === 'assistant') &&
            typeof (t as { content?: unknown }).content === 'string',
        )
        .slice(-6)
    : [];

  const prediction = await predictNextUserNeeds({
    recentTurns: cleanTurns,
    activeYoutubeContext:
      activeYoutubeContext && typeof activeYoutubeContext === 'object'
        ? (activeYoutubeContext as YouTubeAssistantContext)
        : undefined,
  });
  res.json(prediction);
});

router.post('/apex/safety-audit', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 25, 60_000)) {
    res.status(429).json({ error: 'Too many safety audit requests.' });
    return;
  }
  const { input, deepCheck } = (req.body || {}) as { input?: unknown; deepCheck?: unknown };
  if (typeof input !== 'string' || !input.trim()) {
    res.status(400).json({ error: 'Text input is required for autonomous safety auditing.' });
    return;
  }
  const report = await auditContentSafety(input, { useDeepPolicyCheck: Boolean(deepCheck) });
  res.json(report);
});

router.get('/system/audit-summary', (req: Request, res: Response) => {
  if (!checkRateLimit(req, 40, 60_000)) {
    res.status(429).json({ error: 'Too many audit summary requests.' });
    return;
  }
  const rawLimit = Number(req.query.limit);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(100, Math.floor(rawLimit)) : 25;
  res.json(getAuditTrailSummary(limit));
});

router.post('/apex/meta-learn', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 25, 60_000)) {
    res.status(429).json({ error: 'Too many meta-learning requests.' });
    return;
  }
  const { prompt, previousAnswer, feedbackNote } = (req.body || {}) as {
    prompt?: unknown;
    previousAnswer?: unknown;
    feedbackNote?: unknown;
  };
  if (typeof prompt !== 'string' || !prompt.trim() || typeof feedbackNote !== 'string' || !feedbackNote.trim()) {
    res.status(400).json({ error: 'Prompt and feedbackNote are required to extract a meta-learning rule.' });
    return;
  }
  const rule = await extractMetaLearningLesson({
    prompt: prompt.trim(),
    previousAnswer: typeof previousAnswer === 'string' ? previousAnswer : undefined,
    feedbackNote: feedbackNote.trim(),
  });
  res.json(rule);
});

// ---------------------------------------------------------------------------
// 15. Clavion Frontier Stateful Interactions API (/api/frontier/interact)
// ---------------------------------------------------------------------------
router.post('/frontier/interact', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 30, 60_000)) {
    res.status(429).json({ error: 'Too many Frontier Chain requests. Please slow down briefly.' });
    return;
  }

  const body = (req.body || {}) as {
    prompt?: unknown;
    preferredModel?: unknown;
    previousInteractionId?: unknown;
    toolProfile?: unknown;
    thinkingDepth?: unknown;
    memories?: unknown;
    customInstructions?: unknown;
    userLocation?: unknown;
  };

  if (typeof body.prompt !== 'string' || !body.prompt.trim()) {
    res.status(400).json({ error: 'Prompt is required.' });
    return;
  }

  const prompt = body.prompt.trim().slice(0, 32000);
  const preferredModel =
    typeof body.preferredModel === 'string' &&
    body.preferredModel !== 'auto' &&
    supportsThinkingModel(body.preferredModel) &&
    CLAVION_FALLBACK_MODELS.primaryChain.includes(body.preferredModel)
      ? body.preferredModel
      : undefined;
  const previousInteractionId =
    typeof body.previousInteractionId === 'string' && body.previousInteractionId.trim()
      ? body.previousInteractionId.trim().slice(0, 200)
      : undefined;

  const toolProfile: FrontierToolProfile =
    body.toolProfile === 'python' ||
    body.toolProfile === 'maps' ||
    body.toolProfile === 'none'
      ? body.toolProfile
      : 'fusion';

  const thinkingDepth: FrontierThinkingDepth =
    body.thinkingDepth === 'low' ||
    body.thinkingDepth === 'medium' ||
    body.thinkingDepth === 'high' ||
    body.thinkingDepth === 'xhigh'
      ? body.thinkingDepth
      : 'high';

  const memories: MemoryContextItem[] = Array.isArray(body.memories)
    ? body.memories
        .filter(
          (item): item is MemoryContextItem =>
            Boolean(item) &&
            typeof item === 'object' &&
            typeof item.content === 'string' &&
            (item.category === 'preference' ||
              item.category === 'fact' ||
              item.category === 'project' ||
              item.category === 'style'),
        )
        .slice(0, 25)
    : [];

  let userLocation: { latitude: number; longitude: number } | undefined;
  if (body.userLocation && typeof body.userLocation === 'object') {
    const loc = body.userLocation as { latitude?: unknown; longitude?: unknown };
    if (
      typeof loc.latitude === 'number' &&
      typeof loc.longitude === 'number' &&
      Number.isFinite(loc.latitude) &&
      Number.isFinite(loc.longitude) &&
      loc.latitude >= -90 &&
      loc.latitude <= 90 &&
      loc.longitude >= -180 &&
      loc.longitude <= 180
    ) {
      userLocation = { latitude: loc.latitude, longitude: loc.longitude };
    }
  }

  const customInstructions =
    typeof body.customInstructions === 'string' ? body.customInstructions.slice(0, 2000) : '';

  const exec = await prepareAiExecution(req, preferredModel || CLAVION_MODELS.helium, 'frontier_interact');
  if (!exec.allowed) {
    res.status(exec.statusCode).json({ error: exec.error });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const startedAtMs = Date.now();
  const abortController = new AbortController();
  const timeoutHandle = setTimeout(() => {
    abortController.abort(new Error('Frontier interaction timed out.'));
  }, 140_000);

  let clientClosed = false;
  const onDisconnect = () => {
    if (res.writableFinished) return;
    clientClosed = true;
    abortController.abort(new Error('Client disconnected'));
  };
  req.on('aborted', onDisconnect);
  res.on('close', onDisconnect);

  const emit = (event: FrontierStreamEvent) => {
    if (clientClosed || res.writableEnded) return;
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  };

  let modelUsed: string = preferredModel || CLAVION_MODELS.helium;
  try {
    const result = await runFrontierInteractionStream({
      prompt,
      preferredModel,
      previousInteractionId,
      toolProfile,
      thinkingDepth,
      memories,
      customInstructions,
      userLocation,
      signal: abortController.signal,
      onEvent: emit,
    });
    modelUsed = result.modelUsed;
    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/frontier/interact',
      model: modelUsed,
      mode: `frontier_${toolProfile}`,
      status: 'success',
      inputTokens: result.inputTokens || null,
      outputTokens: result.outputTokens || null,
      thinkingTokens: result.thoughtTokens || 0,
      usageAvailable: result.inputTokens > 0 || result.outputTokens > 0,
      durationMs: Date.now() - startedAtMs,
    });
  } catch (error) {
    const formatted = formatGeminiError(error);
    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/frontier/interact',
      model: modelUsed,
      mode: `frontier_${toolProfile}`,
      status: clientClosed ? 'cancelled' : 'failed',
      inputTokens: null,
      outputTokens: null,
      usageAvailable: false,
      durationMs: Date.now() - startedAtMs,
      errorCategory: clientClosed ? 'client_aborted' : `http_${formatted.status}`,
      errorMessage: formatted.message,
      cancelled: clientClosed,
    });
    if (!clientClosed) {
      emit({ type: 'error', error: formatted.message });
    }
  } finally {
    clearTimeout(timeoutHandle);
    req.off('aborted', onDisconnect);
    res.off('close', onDisconnect);
    if (!clientClosed && !res.writableEnded) {
      res.end();
    }
  }
});

// 13. 3-AI Adversarial Council & Synthesis Stream
router.post('/autopilot/council/stream', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 15, 60_000)) {
    res.status(429).json({ error: 'Too many multi-AI council requests. Please wait a moment.' });
    return;
  }

  const body = (req.body ?? {}) as {
    prompt?: unknown;
    enableWebGrounding?: unknown;
    languageHint?: unknown;
  };
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  if (prompt.length < 4 || prompt.length > 16_000) {
    res.status(400).json({ error: 'Please enter a challenge or question between 4 and 16,000 characters.' });
    return;
  }

  const exec = await prepareAiExecution(req, CLAVION_MODELS.helium, 'autopilot_council');
  if (!exec.allowed) {
    res.status(exec.statusCode).json({ error: exec.error });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const startedAtMs = Date.now();
  const abortController = new AbortController();
  const timeoutHandle = setTimeout(() => {
    abortController.abort(new Error('Multi-AI council timed out after 180s'));
  }, 180_000);

  let clientClosed = false;
  const onDisconnect = () => {
    if (res.writableFinished) return;
    clientClosed = true;
    abortController.abort(new Error('Client disconnected'));
  };
  req.on('aborted', onDisconnect);
  res.on('close', onDisconnect);

  const emit = (event: CouncilStreamEvent) => {
    if (clientClosed || res.writableEnded) return;
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  };

  let modelUsed: string = CLAVION_MODELS.helium;
  try {
    const result = await runAdversarialCouncilStream({
      prompt,
      enableWebGrounding: body.enableWebGrounding !== false,
      languageHint: typeof body.languageHint === 'string' ? body.languageHint.trim().slice(0, 40) : undefined,
      signal: abortController.signal,
      onEvent: emit,
    });
    modelUsed = result.modelUsed;
    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/autopilot/council/stream',
      model: modelUsed,
      mode: 'autopilot_council',
      status: 'success',
      inputTokens: result.inputTokens || null,
      outputTokens: result.outputTokens || null,
      usageAvailable: result.inputTokens > 0 || result.outputTokens > 0,
      durationMs: Date.now() - startedAtMs,
    });
  } catch (error) {
    const formatted = formatGeminiError(error);
    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/autopilot/council/stream',
      model: modelUsed,
      mode: 'autopilot_council',
      status: clientClosed ? 'cancelled' : 'failed',
      inputTokens: null,
      outputTokens: null,
      usageAvailable: false,
      durationMs: Date.now() - startedAtMs,
      errorCategory: clientClosed ? 'client_aborted' : `http_${formatted.status}`,
      errorMessage: formatted.message,
      cancelled: clientClosed,
    });
    if (!clientClosed) {
      emit({ type: 'error', error: formatted.message });
    }
  } finally {
    clearTimeout(timeoutHandle);
    req.off('aborted', onDisconnect);
    res.off('close', onDisconnect);
    if (!clientClosed && !res.writableEnded) {
      res.end();
    }
  }
});

// 14. 1-Click Complete Creation Factory Stream (Research -> Script -> Video/SRT/MP3 -> Audit)
router.post('/autopilot/factory/stream', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 12, 60_000)) {
    res.status(429).json({ error: 'Too many creation factory requests. Please wait a moment.' });
    return;
  }

  const body = (req.body ?? {}) as {
    goal?: unknown;
    language?: unknown;
    aspectRatio?: unknown;
    styleVibe?: unknown;
    voiceName?: unknown;
    generateVoiceover?: unknown;
  };
  const goal = typeof body.goal === 'string' ? body.goal.trim() : '';
  if (goal.length < 4 || goal.length > 8_000) {
    res.status(400).json({ error: 'Please describe your goal or video topic (4 to 8,000 characters).' });
    return;
  }

  const exec = await prepareAiExecution(req, CLAVION_MODELS.helium, 'autopilot_factory');
  if (!exec.allowed) {
    res.status(exec.statusCode).json({ error: exec.error });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const startedAtMs = Date.now();
  const abortController = new AbortController();
  const timeoutHandle = setTimeout(() => {
    abortController.abort(new Error('One-click creation factory timed out after 240s'));
  }, 240_000);

  let clientClosed = false;
  const onDisconnect = () => {
    if (res.writableFinished) return;
    clientClosed = true;
    abortController.abort(new Error('Client disconnected'));
  };
  req.on('aborted', onDisconnect);
  res.on('close', onDisconnect);

  const emit = (event: FactoryStreamEvent) => {
    if (clientClosed || res.writableEnded) return;
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  };

  let modelUsed: string = CLAVION_MODELS.helium;
  try {
    const result = await runOneClickFactoryStream({
      goal,
      language: typeof body.language === 'string' && body.language.trim() ? body.language.trim().slice(0, 40) : 'English',
      aspectRatio: typeof body.aspectRatio === 'string' && body.aspectRatio.trim() ? body.aspectRatio.trim().slice(0, 40) : '9:16 (Shorts / Reels)',
      styleVibe: typeof body.styleVibe === 'string' && body.styleVibe.trim() ? body.styleVibe.trim().slice(0, 80) : 'Cinematic & High Retention',
      voiceName: typeof body.voiceName === 'string' && body.voiceName.trim() ? body.voiceName.trim().slice(0, 40) : 'Kore',
      generateVoiceover: body.generateVoiceover !== false,
      signal: abortController.signal,
      onEvent: emit,
      synthesizeVoiceover: (ttsOpts) => synthesizeSpeechScript(ttsOpts),
    });
    modelUsed = result.modelUsed;
    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/autopilot/factory/stream',
      model: modelUsed,
      mode: 'autopilot_factory',
      status: 'success',
      inputTokens: result.inputTokens || null,
      outputTokens: result.outputTokens || null,
      usageAvailable: result.inputTokens > 0 || result.outputTokens > 0,
      durationMs: Date.now() - startedAtMs,
    });
  } catch (error) {
    const formatted = formatGeminiError(error);
    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/autopilot/factory/stream',
      model: modelUsed,
      mode: 'autopilot_factory',
      status: clientClosed ? 'cancelled' : 'failed',
      inputTokens: null,
      outputTokens: null,
      usageAvailable: false,
      durationMs: Date.now() - startedAtMs,
      errorCategory: clientClosed ? 'client_aborted' : `http_${formatted.status}`,
      errorMessage: formatted.message,
      cancelled: clientClosed,
    });
    if (!clientClosed) {
      emit({ type: 'error', error: formatted.message });
    }
  } finally {
    clearTimeout(timeoutHandle);
    req.off('aborted', onDisconnect);
    res.off('close', onDisconnect);
    if (!clientClosed && !res.writableEnded) {
      res.end();
    }
  }
});

export function handleApkDownloadRequest(_req: Request, res: Response): void {
  const localApk = resolveLocalApkFilePath();
  if (localApk) {
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', 'attachment; filename="Clavion-AI.apk"');
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(localApk.filePath, (err) => {
      if (err && !res.headersSent) {
        res.status(404).json({
          error: 'Clavion-AI.apk is temporarily unavailable. Please retry in a moment.',
        });
      }
    });
    return;
  }

  const externalUrl = getConfiguredExternalApkUrl();
  if (externalUrl) {
    res.redirect(302, externalUrl);
    return;
  }

  res.status(404).json({
    error: 'Clavion-AI.apk has not been published by the site owner yet.',
  });
}

router.get('/app/apk-status', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.json(getApkDistributionStatus());
});

router.get('/app/download-apk', handleApkDownloadRequest);

router.post('/studio/slides', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 16, 60_000)) {
    res.status(429).json({ error: 'Too many slide deck requests. Please wait briefly.' });
    return;
  }

  const { topic, slideCount, audience, tone, theme } = (req.body || {}) as {
    topic?: unknown;
    slideCount?: unknown;
    audience?: unknown;
    tone?: unknown;
    theme?: unknown;
  };

  if (typeof topic !== 'string' || !topic.trim() || topic.length > 1500) {
    res.status(400).json({ error: 'Provide a presentation topic between 1 and 1500 characters.' });
    return;
  }

  const count = Math.min(12, Math.max(4, Number.isFinite(Number(slideCount)) ? Math.round(Number(slideCount)) : 7));
  const cleanTopic = topic.trim();
  const cleanAudience = typeof audience === 'string' ? audience.trim().slice(0, 120) : '';
  const cleanTone = typeof tone === 'string' ? tone.trim().slice(0, 80) : 'executive';
  const cleanTheme =
    theme === 'obsidian_gold' ||
    theme === 'editorial_cream' ||
    theme === 'royal_cobalt' ||
    theme === 'forest_emerald'
      ? theme
      : 'royal_cobalt';

  const exec = await prepareAiExecution(req, CLAVION_MODELS.primary, 'slide_studio');
  if (!exec.allowed) {
    res.status(exec.statusCode).json({ error: exec.error });
    return;
  }

  const slideSchema = {
    type: Type.OBJECT,
    properties: {
      title: { type: Type.STRING },
      subtitle: { type: Type.STRING },
      slides: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            layout: {
              type: Type.STRING,
              enum: ['cover', 'bullets', 'stat', 'two_column', 'timeline', 'quote', 'cta'],
            },
            title: { type: Type.STRING },
            subtitle: { type: Type.STRING },
            bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
            statValue: { type: Type.STRING },
            statLabel: { type: Type.STRING },
            leftHeading: { type: Type.STRING },
            leftItems: { type: Type.ARRAY, items: { type: Type.STRING } },
            rightHeading: { type: Type.STRING },
            rightItems: { type: Type.ARRAY, items: { type: Type.STRING } },
            speakerNotes: { type: Type.STRING },
          },
          required: ['layout', 'title', 'speakerNotes'],
        },
      },
    },
    required: ['title', 'subtitle', 'slides'],
  };

  const startedAtMs = Date.now();
  let modelUsed: string = CLAVION_MODELS.primary;
  try {
    const ai = getAiClient();
    const response = await generateContentWithModelFallback(
      CLAVION_FALLBACK_MODELS.structuredChain,
      (model, attemptSignal) =>
        ai.models.generateContent({
          model,
          contents: [
            `Create an executive, visually varied ${count}-slide presentation deck.`,
            `Topic: ${cleanTopic}`,
            cleanAudience ? `Audience: ${cleanAudience}` : '',
            `Tone: ${cleanTone}`,
            `Requirements:`,
            `- Slide 1 MUST use layout "cover".`,
            `- Final slide MUST use layout "cta".`,
            `- Vary middle slide layouts across "bullets", "stat", "two_column", "timeline", and "quote".`,
            `- Keep slide copy crisp, scannable, and concrete (no filler walls of text; 3-5 short bullets max per slide).`,
            `- Include realistic, insightful speakerNotes for every slide.`,
            `- Match the language of the topic (English, Bengali, or Banglish).`,
            `- Return strictly valid JSON matching the schema.`,
          ]
            .filter(Boolean)
            .join('\n'),
          config: {
            ...(attemptSignal ? { abortSignal: attemptSignal } : {}),
            responseMimeType: 'application/json',
            responseSchema: slideSchema,
            systemInstruction:
              'You are a Principal Presentation Designer & Management Consultant. Produce sharp, high-impact slide decks structured strictly to schema.',
            ...(supportsThinkingModel(model)
              ? { thinkingConfig: { thinkingLevel: clampThinkingLevelForModel(model, ThinkingLevel.MEDIUM) } }
              : {}),
          },
        }),
      (m) => {
        modelUsed = m;
      },
      22_000,
    );

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      title?: string;
      subtitle?: string;
      slides?: Array<Record<string, unknown>>;
    };

    const allowedLayouts = new Set(['cover', 'bullets', 'stat', 'two_column', 'timeline', 'quote', 'cta']);
    const cleanSlides = Array.isArray(parsed.slides)
      ? parsed.slides.slice(0, 14).map((s, idx) => ({
          id: `slide_${idx + 1}_${crypto.randomBytes(3).toString('hex')}`,
          layout:
            typeof s.layout === 'string' && allowedLayouts.has(s.layout)
              ? s.layout
              : idx === 0
                ? 'cover'
                : 'bullets',
          title: typeof s.title === 'string' && s.title.trim() ? s.title.trim() : `Slide ${idx + 1}`,
          subtitle: typeof s.subtitle === 'string' ? s.subtitle.trim() : '',
          bullets: Array.isArray(s.bullets)
            ? s.bullets.map((b) => String(b).trim()).filter(Boolean).slice(0, 7)
            : [],
          statValue: typeof s.statValue === 'string' ? s.statValue.trim() : '',
          statLabel: typeof s.statLabel === 'string' ? s.statLabel.trim() : '',
          leftHeading: typeof s.leftHeading === 'string' ? s.leftHeading.trim() : '',
          leftItems: Array.isArray(s.leftItems)
            ? s.leftItems.map((b) => String(b).trim()).filter(Boolean).slice(0, 6)
            : [],
          rightHeading: typeof s.rightHeading === 'string' ? s.rightHeading.trim() : '',
          rightItems: Array.isArray(s.rightItems)
            ? s.rightItems.map((b) => String(b).trim()).filter(Boolean).slice(0, 6)
            : [],
          speakerNotes: typeof s.speakerNotes === 'string' ? s.speakerNotes.trim() : '',
        }))
      : [];

    if (cleanSlides.length === 0) {
      throw new Error('Could not generate valid slides. Please try refining your topic.');
    }

    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/studio/slides',
      model: modelUsed,
      mode: 'slide_studio',
      ...extractUsageMeta(response),
      status: 'success',
      durationMs: Date.now() - startedAtMs,
    });

    res.json({
      title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim() : cleanTopic.slice(0, 80),
      subtitle: typeof parsed.subtitle === 'string' ? parsed.subtitle.trim() : '',
      theme: cleanTheme,
      slides: cleanSlides,
      modelUsed,
    });
  } catch (error) {
    const formatted = formatGeminiError(error);
    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/studio/slides',
      model: modelUsed,
      mode: 'slide_studio',
      status: 'failed',
      inputTokens: null,
      outputTokens: null,
      usageAvailable: false,
      durationMs: Date.now() - startedAtMs,
      errorCategory: `http_${formatted.status}`,
      errorMessage: formatted.message,
    });
    res.status(formatted.status).json({ error: formatted.message });
  }
});

router.post('/studio/data-insights', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 20, 60_000)) {
    res.status(429).json({ error: 'Too many data analysis requests. Please wait briefly.' });
    return;
  }

  const { datasetName, rowCount, columns, sampleRows, anomalies } = (req.body || {}) as {
    datasetName?: unknown;
    rowCount?: unknown;
    columns?: unknown;
    sampleRows?: unknown;
    anomalies?: unknown;
  };

  if (!Array.isArray(columns) || columns.length === 0) {
    res.status(400).json({ error: 'Provide at least one profiled column for AI analysis.' });
    return;
  }

  const cleanName = typeof datasetName === 'string' ? datasetName.trim().slice(0, 120) : 'Uploaded Dataset';
  const cleanRowCount = Number.isFinite(Number(rowCount)) ? Math.max(0, Math.round(Number(rowCount))) : 0;
  const trimmedCols = columns.slice(0, 30);
  const trimmedRows = Array.isArray(sampleRows) ? sampleRows.slice(0, 25) : [];
  const trimmedAnomalies = Array.isArray(anomalies) ? anomalies.slice(0, 20) : [];

  const exec = await prepareAiExecution(req, CLAVION_MODELS.primary, 'data_lab');
  if (!exec.allowed) {
    res.status(exec.statusCode).json({ error: exec.error });
    return;
  }

  const insightSchema = {
    type: Type.OBJECT,
    properties: {
      executiveSummary: { type: Type.STRING },
      keyFindings: { type: Type.ARRAY, items: { type: Type.STRING } },
      anomaliesExplained: { type: Type.ARRAY, items: { type: Type.STRING } },
      recommendedActions: { type: Type.ARRAY, items: { type: Type.STRING } },
      suggestedChart: { type: Type.STRING },
    },
    required: ['executiveSummary', 'keyFindings', 'anomaliesExplained', 'recommendedActions', 'suggestedChart'],
  };

  const startedAtMs = Date.now();
  let modelUsed: string = CLAVION_MODELS.primary;
  try {
    const ai = getAiClient();
    const response = await generateContentWithModelFallback(
      CLAVION_FALLBACK_MODELS.structuredChain,
      (model, attemptSignal) =>
        ai.models.generateContent({
          model,
          contents: [
            `Analyze this dataset profile and return crisp, decision-ready business/data insights.`,
            `Dataset: ${cleanName} (${cleanRowCount} rows)`,
            `Column Profiles:\n${JSON.stringify(trimmedCols).slice(0, 6000)}`,
            trimmedAnomalies.length > 0
              ? `Detected IQR Anomalies:\n${JSON.stringify(trimmedAnomalies).slice(0, 2500)}`
              : 'Detected IQR Anomalies: None',
            trimmedRows.length > 0
              ? `Sample Rows:\n${JSON.stringify(trimmedRows).slice(0, 4500)}`
              : '',
            `Rules: Base every finding strictly on the supplied stats/rows. Never fabricate numbers.`,
          ]
            .filter(Boolean)
            .join('\n\n'),
          config: {
            ...(attemptSignal ? { abortSignal: attemptSignal } : {}),
            responseMimeType: 'application/json',
            responseSchema: insightSchema,
            systemInstruction:
              'You are a Principal Data Analyst. Deliver sharp, evidence-grounded quantitative insights with zero hallucinated metrics.',
            ...(supportsThinkingModel(model)
              ? { thinkingConfig: { thinkingLevel: clampThinkingLevelForModel(model, ThinkingLevel.MEDIUM) } }
              : {}),
          },
        }),
      (m) => {
        modelUsed = m;
      },
      18_000,
    );

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      executiveSummary?: string;
      keyFindings?: string[];
      anomaliesExplained?: string[];
      recommendedActions?: string[];
      suggestedChart?: string;
    };

    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/studio/data-insights',
      model: modelUsed,
      mode: 'data_lab',
      ...extractUsageMeta(response),
      status: 'success',
      durationMs: Date.now() - startedAtMs,
    });

    res.json({
      executiveSummary: parsed.executiveSummary || 'Analysis completed.',
      keyFindings: Array.isArray(parsed.keyFindings) ? parsed.keyFindings.slice(0, 6) : [],
      anomaliesExplained: Array.isArray(parsed.anomaliesExplained) ? parsed.anomaliesExplained.slice(0, 6) : [],
      recommendedActions: Array.isArray(parsed.recommendedActions) ? parsed.recommendedActions.slice(0, 6) : [],
      suggestedChart: parsed.suggestedChart || '',
      modelUsed,
    });
  } catch (error) {
    const formatted = formatGeminiError(error);
    recordAiUsageEvent({
      requestId: exec.requestId,
      userId: exec.userId,
      isGuest: exec.isGuest,
      endpoint: '/api/studio/data-insights',
      model: modelUsed,
      mode: 'data_lab',
      status: 'failed',
      inputTokens: null,
      outputTokens: null,
      usageAvailable: false,
      durationMs: Date.now() - startedAtMs,
      errorCategory: `http_${formatted.status}`,
      errorMessage: formatted.message,
    });
    res.status(formatted.status).json({ error: formatted.message });
  }
});

export default router;
